/**
 * Missiles in flight: spawning them, their per-tick update (seeking, arcing, coating, hitting) and the splash an
 * Earth rock carrying an element makes where it ends.
 */
import { ARMS, SHAPES, T, grown } from './config';
import { EL, N_EL, cancelOpposed } from './elements';
import { len } from './geom';
import { ARCH, ARCHETYPES } from './archetypes';
import { WALL } from './compile';
import { underWater } from './lake';
import { HIT_KIND, addKnock, setHitKind } from './hit';
import { friendShare, sparedBy } from './friendly';
import { hamLands } from './chair';
import { burstPot } from './jobs';
import { walledOff } from './indoors';
import { TERRAIN_HIT, disruptOf, magicOf, fieldAt, wallAt, wallDamage } from './walls';
import { batterWall } from './wallblow';
import { guardMissile, throughFriend } from './guards';
import { DT, EV, KIND, MAX_MISSILES, MAX_SEATS, MISSILE, PF, alive, type World, hopSafe } from './world';
import { flagsOf, hit, hitOpts, modId, type Payload, stored } from './payload';
import { burstEvent, disc, jumpTarget, quenchSplash, zap } from './effects';
import { FLASH, kindle } from './blazes';
import { passesTear } from './enemy-magic';
import { castOnBay } from './ice';
import { floorDisc } from './surfaces';
import { coolSteam } from './zones';
import { arcTurn } from './stream-lanes';
import { shotLands, shotSteers } from './gear-blows';

export function spawnMissile(w: World, src: number, p: Payload, dx: number, dy: number, type: number, scale: number, tx: number, ty: number, ox?: number, oy?: number): number {
  const m = w.missiles, b = w.bodies;
  for (let j = 0; j < MAX_MISSILES; j++) {
    if (m.alive[j]) continue;
    m.alive[j] = 1; m.type[j] = type; m.owner[j] = src; m.scale[j] = scale; m.pierce[j] = 0; m.lastHit[j] = -1; m.wait[j] = 0;
    m.x[j] = (ox ?? b.x[src]) + dx * (b.r[src] + 0.25); m.y[j] = (oy ?? b.y[src]) + dy * (b.r[src] + 0.25);
    if (walledOff(w, ox ?? b.x[src], oy ?? b.y[src], m.x[j], m.y[j])) { m.x[j] = ox ?? b.x[src]; m.y[j] = oy ?? b.y[src]; } // (not from beyond a wall you stand against)
    m.vx[j] = dx * SHAPES.missileSpeed; m.vy[j] = dy * SHAPES.missileSpeed;
    m.r[j] = type === 2 ? 0.15 : SHAPES.missileRadius;
    m.life[j] = T(type === 2 ? SHAPES.shardRange / SHAPES.missileSpeed : SHAPES.missileLife);
    m.look[j] = p.look; m.flags[j] = flagsOf(p); m.mod[j] = modId(p.mod);
    m.els.set(p.counts.subarray(p.at * N_EL, p.at * N_EL + N_EL), j * N_EL);
    if (type === 3) { // a lobbed heal-stone: flies to its target point over everything
      const ddx = tx - m.x[j], ddy = ty - m.y[j], d = len(ddx, ddy);
      const flight = Math.max(T(0.35), Math.round((d / 9) * 60));
      m.vx[j] = (ddx / flight) * 60; m.vy[j] = (ddy / flight) * 60; m.life[j] = flight;
    }
    return j;
  }
  return -1;
}

export function tickMissiles(w: World): void {
  const m = w.missiles, b = w.bodies;
  for (let j = 0; j < MAX_MISSILES; j++) {
    if (!m.alive[j]) continue;
    if (m.wait[j] > 0) {
      // not launched yet: held at the staff, following its caster
      m.wait[j]--;
      const o = m.owner[j], sp = len(m.vx[j], m.vy[j]) || 1;
      m.x[j] = b.x[o] + (m.vx[j] / sp) * (b.r[o] + 0.25); m.y[j] = b.y[o] + (m.vy[j] / sp) * (b.r[o] + 0.25);
      continue;
    }
    if (m.type[j] === 2 && m.flags[j] & PF.arc) steerArc(w, j);
    m.x[j] += m.vx[j] * DT; m.y[j] += m.vy[j] * DT;
    if (!(m.flags[j] & PF.heal) && (m.els[j * N_EL + EL.cold - 1] || m.els[j * N_EL + EL.ice - 1])) coolSteam(w, m.x[j], m.y[j], m.r[j]); // Cold through steam: drizzle
    const out = Math.abs(m.x[j]) > w.dims.w / 2 || Math.abs(m.y[j]) > w.dims.h / 2;
    const p = stored(m.els, j, m.flags[j], m.mod[j], m.look[j]);
    if (m.type[j] === 3) { // heal-stone: lands, bursts
      // more Earth lent to the heal, a bigger splash
      const r = 2 + 0.6 * Math.max(0, m.els[j * N_EL + EL.earth - 1] - 1);
      if (--m.life[j] <= 0 || out) { m.alive[j] = 0; disc(w, p, m.owner[j], m.x[j], m.y[j], r, m.scale[j], -1); burstEvent(w, m.owner[j], m.x[j], m.y[j], r, m.look[j]); }
      continue;
    }
    if (m.type[j] === MISSILE.ham) { if (--m.life[j] <= 0 || out) { m.alive[j] = 0; hamLands(w, m.owner[j], m.x[j], m.y[j], m.scale[j]); } continue; }
    if (m.type[j] === MISSILE.pot) { // over everything, to where it lands
      if (--m.life[j] <= 0 || out) { m.alive[j] = 0; burstPot(w, m.owner[j], m.x[j], m.y[j], ARCHETYPES[ARCH.firepot].lob!.radius, m.scale[j]); }
      continue;
    }
    if (m.type[j] === MISSILE.shot) { // a wizard's arrow, over everything, onto the one it was loosed at
      if (--m.life[j] <= 0 || out) { m.alive[j] = 0; shotLands(w, j); } else shotSteers(w, j);
      continue;
    }
    let dead = out || --m.life[j] <= 0;
    // A Shard stream shard lands on its landing point (tx, ty) once it's heading for it (done floating and turning) and has
    // reached or passed it: it ends there on the ground instead of flying on through the others.
    if (!dead && m.flags[j] & PF.land && (!(m.flags[j] & PF.arc) || m.arcL[j] < 0)) {
      const ex = m.tx[j] - m.x[j], ey = m.ty[j] - m.y[j];
      if (ex * m.vx[j] + ey * m.vy[j] <= 0 || len(ex, ey) < m.r[j]) dead = true;
    }
    // Rock and barriers stop shots; nothing turns back (the parry's job)
    const wk = dead ? -1 : wallAt(w, m.x[j], m.y[j], m.r[j], b.team[m.owner[j]]);
    if (wk >= 0) {
      // (asked first: the shot may break it) stone, not ice nor a hedge of Life
      const stone = wk === TERRAIN_HIT || (w.walls.type[wk] === WALL.rock && !w.walls.els[wk * N_EL + EL.life - 1]);
      batterWall(w, wk, wallDamage(w, wk, m.els, j, m.scale[j], p.spell), m.els[j * N_EL + EL.fire - 1], m.x[j], m.y[j], disruptOf(m.els, j, m.scale[j], p.spell), m.owner[j], magicOf(m.els, j, m.scale[j], p.spell));
      dead = true;
      if (m.type[j] !== MISSILE.arrow && !underWater(w, m.x[j], m.y[j]) && stone) w.events.push({ tick: w.clock[0], kind: 'note', who: m.owner[j], x: m.x[j], y: m.y[j], x2: m.x[j] + m.vx[j], y2: m.y[j] + m.vy[j], ev: EV.shotStopped, look: m.look[j] });
    }
    // Passing out through your team's coated force field, a shot picks up its elements, once (not a heal's, and never Life or Shield)
    if (!dead && !(m.flags[j] & (PF.coated | PF.heal)) && m.owner[j] >= 0) {
      const fk = fieldAt(w, m.x[j], m.y[j], m.r[j], b.team[m.owner[j]]);
      if (fk >= 0 && !coatMissile(w, j, fk)) dead = true;
    }
    if (!dead) {
      const sp = len(m.vx[j], m.vy[j]) || 1, ux = m.vx[j] / sp, uy = m.vy[j] / sp;
      for (let i = 0; i < b.kind.length && !dead; i++) {
        // yours passes you by, but for the shards of a heal your turret looses (one from your own hands starts with you as its lastHit)
        if (!alive(w, i) || i === m.lastHit[j] || (i === m.owner[j] && !(m.flags[j] & PF.heal && m.flags[j] & PF.land))) continue;
        // Enemy bolts pass through other enemies.
        if (b.kind[m.owner[j]] === KIND.enemy && b.team[i] === b.team[m.owner[j]]) continue;
        if (len(b.x[i] - m.x[j], b.y[i] - m.y[j]) > b.r[i] + m.r[j]) continue;
        if (hopSafe(w, i) || passesTear(w, i, m.els, j)) continue; // it flies past a wizard mid-hop, and through a portal with no Arcane in it
        if (!(m.flags[j] & PF.heal) && throughFriend(w, m.owner[j], i, m.els, j, ux, uy)) continue;
        // A conjured guard held up blocks shots from the front; a parry sets off its own effect (guards.ts).
        if (i < MAX_SEATS) {
          const g = guardMissile(w, i, j, ux, uy);
          if (g === 2) break;
          if (g === 1) { dead = true; break; }
        }
        setHitKind(HIT_KIND.missile);
        const dealt = hit(w, i, p, hitOpts(p, m.owner[j], m.scale[j], ux, uy, 1, true));
        if (m.type[j] === MISSILE.great && dealt > 0) addKnock(w, i, ux, uy, ARCHETYPES[ARCH.boltcart].knockback);
        setHitKind(HIT_KIND.other);
        if (b.kind[m.owner[j]] === KIND.enemy && b.kind[i] === KIND.enemy) w.mode.enemies?.strayed?.(w, m.owner[j], i);
        m.lastHit[j] = i;
        if (splashes(w, j) && !carriedRunes(w, j)) { m.x[j] = b.x[i]; m.y[j] = b.y[i]; } // a plain rock's splash is even round whoever it struck
        // The spear's javelin pins what it hits and frosts the ground there.
        if (m.flags[j] & PF.pin) { b.root[i] = Math.max(b.root[i], T(ARMS.pin * friendShare(w, m.owner[j], i).control)); floorDisc(w, m.x[j], m.y[j], ARMS.frostRadius, EL.cold); }
        if (p.mod === 'burst' && !splashes(w, j)) disc(w, p, m.owner[j], m.x[j], m.y[j], SHAPES.burstRadius, 0.4 * m.scale[j], i);
        if (p.mod === 'chain') { const n2 = jumpTarget(w, b.x[i], b.y[i], SHAPES.arcJump, [i, m.owner[j], ...sparedBy(w, m.owner[j])], 0); if (n2 >= 0) zap(w, i, n2, p, 0.4 * m.scale[j], m.owner[j]); }
        if (!m.pierce[j]) dead = true;
        else if (m.pierce[j] === PIERCE_ONE) { // a stream shard goes on through, past where it was to land, to one more body
          m.pierce[j] = 0; m.scale[j] *= SHAPES.icePierce; m.flags[j] &= ~(PF.arc | PF.land); m.life[j] = T(SHAPES.icePast / sp);
          break;
        }
      }
    }
    if (dead) {
      m.alive[j] = 0;
      if (m.els[j * N_EL + EL.fire - 1] && !p.heal && !p.scald) kindle(w, m.x[j], m.y[j], 1, FLASH);
      castOnBay(w, m.els, j, m.x[j], m.y[j], 0.8, (px, py) => len(px - m.x[j], py - m.y[j]) <= 0.8, undefined, m.type[j] === 2 ? Math.min(1, m.scale[j]) : 1); // (a stream's shard is a small part of a cast)
      quenchSplash(w, m.owner[j], p, m.els, j, m.x[j], m.y[j], splashes(w, j) ? splashRadius(w, j) : 0.8);
      // a carried or fully charged rock splashes wherever it ends (Cold's frost puff, Arcane's burst and the rest)
      if (splashes(w, j)) splash(w, j, p);
      w.events.push({ tick: w.clock[0], kind: 'fizzle', who: m.owner[j], x: m.x[j], y: m.y[j], look: m.look[j] });
    }
  }
}

/** `pierce` of a shard that goes through one body and no more (1 goes through them all). */
export const PIERCE_ONE = 2;

/**
 * An arcing shard of the Shard stream, each tick: it floats at streamArcStart of its speed straight out (arcL u), then
 * turns on its radius (arcR) at that speed until it faces the cursor, then races up to full speed over streamArcBoost s
 * and flies on straight. The front lanes turn less, so they race sooner.
 */
function steerArc(w: World, j: number): void {
  const m = w.missiles, full = SHAPES.missileSpeed * SHAPES.iceFlight, float = full * SHAPES.streamArcStart;
  const sp0 = len(m.vx[j], m.vy[j]) || 1, ux = m.vx[j] / sp0, uy = m.vy[j] / sp0;
  if (m.arcL[j] < 0) {
    const sp = Math.min(full, sp0 + (full - float) / T(Math.max(0.01, SHAPES.streamArcBoost)));
    if (sp >= full) m.flags[j] &= ~PF.arc;
    m.vx[j] = ux * sp; m.vy[j] = uy * sp;
    return;
  }
  if (m.arcL[j] > 0) { m.arcL[j] = Math.max(0, m.arcL[j] - float / 60); m.vx[j] = ux * float; m.vy[j] = uy * float; return; }
  const [nx, ny, done] = arcTurn(ux, uy, m.tx[j] - m.x[j], m.ty[j] - m.y[j], float / 60, m.arcR[j]);
  if (done) m.arcL[j] = -1;
  m.vx[j] = nx * float; m.vy[j] = ny * float;
}

/**
 * A payload with coated field k's elements added (not Shield or Life), opposites cancelled rune for rune as in the queue
 * (Fire against Cold and Ice, Water against Lightning...), or the same payload without one. Steam and Ice lose what
 * cancels them.
 */
export function withCoat(w: World, p: Payload, k: number): Payload {
  if (k < 0) return p;
  const c = p.counts.slice(p.at * N_EL, p.at * N_EL + N_EL);
  for (let e = 0; e < N_EL; e++) if (e !== EL.shield - 1 && e !== EL.life - 1) c[e] = Math.min(9, c[e] + w.walls.els[k * N_EL + e]);
  cancelOpposed(c);
  return { ...p, counts: c, at: 0, scald: p.scald && c[EL.fire - 1] > 0 && c[EL.water - 1] > 0, freeze: p.freeze && c[EL.ice - 1] > 0 };
}

/**
 * Missile j picks up coated field k's elements (not Shield or Life), opposites cancelled rune for rune as in the queue.
 * Returns false when nothing is left: the shot is spent at the field, as an emptied queue casts nothing.
 */
function coatMissile(w: World, j: number, k: number): boolean {
  const m = w.missiles, o = j * N_EL;
  m.flags[j] |= PF.coated;
  for (let e = 0; e < N_EL; e++) if (e !== EL.shield - 1 && e !== EL.life - 1) m.els[o + e] = Math.min(9, m.els[o + e] + w.walls.els[k * N_EL + e]);
  const left = cancelOpposed(m.els, j);
  if (!(m.els[o + EL.fire - 1] && m.els[o + EL.water - 1])) m.flags[j] &= ~PF.scald;
  if (!m.els[o + EL.ice - 1]) m.flags[j] &= ~PF.freeze;
  return left;
}

/** The runes besides Earth that missile j carries: its splash grows with them. */
export function carriedRunes(w: World, j: number): number {
  const m = w.missiles;
  let n = 0;
  for (let e = 0; e < N_EL; e++) if (e !== EL.earth - 1) n += m.els[j * N_EL + e];
  return n;
}

/** Whether missile j is an Earth rock carrying an element, or fully charged, which splashes where it ends (not a heal-stone, not the Ice volley's shards). */
export function splashes(w: World, j: number): boolean {
  const m = w.missiles;
  return m.type[j] === 1 && !(m.flags[j] & (PF.heal | PF.freeze)) && m.els[j * N_EL + EL.earth - 1] > 0 && (carriedRunes(w, j) > 0 || !!(m.flags[j] & PF.charged));
}

/**
 * Missile j's splash rings, u: [the impact (part of the whole hit), the reduced ring, the status-only ring], each its outer radius,
 * grown by the charge (the hit's scale). The impact is centred where it ended, the outer two splashAhead of their radius on.
 */
export const splashRings = (w: World, j: number): [number, number, number] =>
  rockSplash(w.missiles.els[j * N_EL + EL.earth - 1], carriedRunes(w, j), w.missiles.scale[j]);

/** The same rings for a rock not thrown yet: `earth` Earth runes, `c` carried ones, and the hit's `scale` its charge gives it. */
export function rockSplash(earth: number, c: number, scale: number): [number, number, number] {
  const S = SHAPES, f = Math.max(0.4, Math.min(1.6, S.splashCharge0 + S.splashChargeK * scale / S.rockFull));
  const r1 = grown(S.splashCore + S.splashCoreEarth, earth) * f;
  if (!c) return [r1, r1, r1]; // a plain rock carries nothing further
  const r2 = r1 + (S.splashMid + S.splashMidRune * c) * f;
  return [r1, r2, r2 + S.splashOuterRune * c * f];
}

/** The outer radius of missile j's splash, u (splashRings' last). */
export function splashRadius(w: World, j: number): number { return splashRings(w, j)[2]; }

/**
 * A carried rock's splash where it ends, in three rings (splashRings): splashPower of the hit's damage and status
 * all through, the whole of it at the impact (though nobody there is floored), then only what it carries (no Earth), then the status alone. The outer two
 * wash on along the flight (a cloud sitting on the impact would break its momentum). Water keeps its push. The body it
 * struck has had its hit.
 */
function splash(w: World, j: number, p: Payload): void {
  const m = w.missiles, b = w.bodies, src = m.owner[j];
  const counts = new Uint8Array(N_EL);
  counts.set(p.counts.subarray(p.at * N_EL, p.at * N_EL + N_EL));
  counts[EL.earth - 1] = 0;
  const q: Payload = { ...p, counts, at: 0, mod: p.mod === 'push' ? 'push' : null };
  const [r1, r2, r3] = splashRings(w, j);
  const sp = len(m.vx[j], m.vy[j]) || 1, ux = m.vx[j] / sp, uy = m.vy[j] / sp, x0 = m.x[j], y0 = m.y[j];
  const a2 = r2 * SHAPES.splashAhead, a3 = r3 * SHAPES.splashAhead;
  setHitKind(HIT_KIND.burst);
  for (let i = 0; i < b.kind.length; i++) {
    // (indoors walls stop it; seen from a little before the impact, which may be on a wall)
    if (!alive(w, i) || i === m.lastHit[j] || i === src || walledOff(w, x0 - ux * 0.3, y0 - uy * 0.3, b.x[i], b.y[i])) continue;
    const dx = b.x[i] - x0, dy = b.y[i] - y0, d = len(dx, dy), br = b.r[i];
    const nx = d > 1e-6 ? dx / d : ux, ny = d > 1e-6 ? dy / d : uy;
    if (d <= r1 + br) { hit(w, i, p, { ...hitOpts(p, src, SHAPES.splashPower * m.scale[j], nx, ny), down: false }); continue; }
    if (!carriedRunes(w, j)) continue;
    if (len(b.x[i] - (x0 + ux * a2), b.y[i] - (y0 + uy * a2)) <= r2 + br) { hit(w, i, q, hitOpts(q, src, SHAPES.splashPower * m.scale[j], nx, ny)); continue; }
    if (len(b.x[i] - (x0 + ux * a3), b.y[i] - (y0 + uy * a3)) <= r3 + br) hit(w, i, q, { ...hitOpts(q, src, SHAPES.splashPower * m.scale[j], nx, ny), noDamage: true });
  }
}
