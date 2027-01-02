/**
 * Spell shapes in the world: what each Shape does when it fires (fireSpell), and each tick of a channel (channelTick).
 * The cast state machine (cast.ts) decides when. Missiles, zones, surfaces and blows have their own files.
 */
import { spared, sparedBy } from './friendly';
import { walledOff } from './indoors';
import { burstOnMine, facesMine } from './mine';
import { thornsClip } from './thorns';
import { possessed, possession } from './possess';
import type { SpellSpec } from './compile';
import { CASTING, CELL, CHARGE, COMBAT, SHAPES, STRUCT, SURFACE, T, grown, sprayShape } from './config';
import { EL, N_EL, formCurve, queueFromCounts } from './elements';
import { inCone, inDrop, len, rayCircle } from './geom';
import { HIT_KIND, applyHit, setHitKind, soakOf } from './hit';
import { cosTurns, sinTurns } from './trig';
import { disruptDevices, dispel } from './held';
import { clipRay, disruptOf, fieldAlong, isEnemyGlass, isRockHit, magicOf, payloadDamage, segLen, stopAlong, wallAt, wallDamage } from './walls';
import { batterWall } from './wallblow';
import { compile, imbueHalf, imbueLine, imbueLineHalf, imbueReach, imbueStretch, palmHalf, palmReach } from './compile';
import { grounded, throughFriend } from './guards';
import { ARCHETYPES } from './archetypes';
import { behindWheel, coverFor } from './jobs';
import { isRival, inSeat, DT, KIND, MAX_SEATS, PF, SURF, ZONE, alive, mendable, lingerLife, lingerSize, type World } from './world';
import { hit, hitEvent, hitOpts, type Payload, spellPayload } from './payload';
import { FLASH, SPRAYED, kindle } from './blazes';
import { conjureLight, nearestLight, touchLights } from './lights';
import { disruptPanes, isTear, passesTear } from './enemy-magic';
import { castOnBay, castOnCore } from './ice';
import { castOnFloes, heldHeat } from './floes';
import { castOnStraw } from './straw';
import { cellAt, floorDisc, surfAt, touchFloor, putsOut, quenchDrop, quenchRing } from './surfaces';
import { blowOf, weaponBlow } from './blows';
import { PIERCE_ONE, rockSplash, spawnMissile, withCoat } from './missiles';
import { arcRadius, shotHash, streamAimD, streamLane, streamLaneOf } from './stream-lanes';
import { coolSteam, coolSteamAlong, spawnZone } from './zones';

/** A placed spell's radius at one rune of its lead, u (a patch's is SHAPES.patchRadius, read live for Tune). */
const PLACED: Partial<Record<SpellSpec['shape'], number>> = { blast: 2.4, geyser: 2, spring: 2.2, strike: 0.9 };

/** The placed spells a fixture's extra runes widen. */
const FIXED_GROWS: readonly SpellSpec['shape'][] = ['patch', 'blast', 'geyser', 'spring'];

/** What SHAPES.placeWide widens: placed spells that harm, but for caltrops, which already beat a burst. */
const widens = (spec: SpellSpec): boolean => !spec.heal && (spec.shape !== 'patch' || (!spec.scald && spec.form !== EL.ice));

/** Does a player's wizard place it? Only theirs get SHAPES.placeWide, SHAPES.patchHit and STRUCT.glyphWake, not an enemy's, one in a seat included. */
export const yours = (w: World, src: number): boolean => src >= 0 && src < MAX_SEATS && !isRival(w, src);

/** How wide a placed spell lands, u, by its shape and its lead's `n` runes, as a player's wizard casts it (`wide`) or anybody else. */
export function placeReach(spec: SpellSpec, n = spec.formN, wide = true): number {
  const one = spec.shape === 'patch' ? SHAPES.patchRadius : PLACED[spec.shape];
  return (one === undefined ? 1.4 : grown(one, n)) * (wide && widens(spec) ? SHAPES.placeWide : 1);
}

/** The same as `src` lands it here: a fixture's grow its own way, and Survive's Lingering makes patches and springs wider. The client's Place marker draws this same size. */
export function placeRadius(w: World, src: number, spec: SpellSpec): number {
  const r = !possessed(w, src) ? placeReach(spec, spec.formN, yours(w, src)) : placeReach(spec, 1, false) + (FIXED_GROWS.includes(spec.shape) ? possession(w).perRune.place * (spec.formN - 1) : 0);
  return r * (spec.shape === 'patch' || spec.shape === 'spring' ? lingerSize(w, src) : 1);
}

/** How far a ring cast on yourself reaches, u, by its shape and its lead's runes: the nova, the Earthquake (1 u more), the Discharge (0.8 more). */
export const ringReach = (spec: SpellSpec): number =>
  grown(SHAPES.novaRadius, spec.formN) + (spec.shape === 'quake' ? 1 : spec.shape === 'discharge' ? 0.8 : 0);

/** The same as `src` casts it here (a fixture has its own ring), at the `share` it was charged to. */
export function ringRadius(w: World, src: number, spec: SpellSpec, share = 1): number {
  if (spec.shape === 'discharge') return ringReach(spec);
  return (possessed(w, src) ? possession(w).ring + possession(w).perRune.ring * (spec.formN - 1) : ringReach(spec)) * chargeReach(share);
}

/** A charged cast's reach at the `share` it was charged to: CHARGE.minReach of it at the least. */
export const chargeReach = (share: number): number => (share < 1 ? CHARGE.minReach + (1 - CHARGE.minReach) * share : 1);

/** Lightning on water surges through everyone standing in water nearby. */
function surge(w: World, x: number, y: number, p: Payload, src: number): void {
  const b = w.bodies;
  if (surfAt(w, x, y) !== SURF.water) return;
  w.events.push({ tick: w.clock[0], kind: 'surge', who: src, x, y });
  for (let i = 0; i < b.kind.length; i++) {
    if (!alive(w, i)) continue;
    if (len(b.x[i] - x, b.y[i] - y) < 6 && surfAt(w, b.x[i], b.y[i]) === SURF.water && !walledOff(w, x, y, b.x[i], b.y[i])) hit(w, i, p, hitOpts(p, src, 0.6));
  }
}

// ---- instant shapes -------------------------------------------------------------------------

/**
 * Every body within `r` of (x, y), except `skip`, gets the payload, pushed away from the centre.
 * `push` multiplies its push, which doesn't go by the scale.
 * `struck`, when given, collects the bodies hit, in body order. `wave`: it runs out from its caster (HitOpts). */
export function disc(w: World, p: Payload, src: number, x: number, y: number, r: number, scale: number, skip: number, northOf?: number, push = 1, struck?: number[], wave = false): void {
  const b = w.bodies, arc = disruptOf(p.counts, p.at, scale, p.spell);
  touchLights(w, p.counts, p.at, x, y, (px, py, pr) => (northOf === undefined || py <= northOf) && len(px - x, py - y) <= r + pr && !walledOff(w, x, y, px, py));
  if (arc > 0 && w.magic) struck ??= [];
  setHitKind(HIT_KIND.burst);
  for (let i = 0; i < b.kind.length; i++) {
    if (!alive(w, i) || i === skip || (northOf !== undefined && b.y[i] > northOf)) continue;
    const dx = b.x[i] - x, dy = b.y[i] - y, d = len(dx, dy);
    if (d > r + b.r[i] || walledOff(w, x, y, b.x[i], b.y[i])) continue;
    const o = hitOpts(p, src, scale, d > 1e-6 ? dx / d : 1, d > 1e-6 ? dy / d : 0);
    o.push *= push; o.wave = wave;
    hit(w, i, p, o);
    struck?.push(i);
  }
  if (w.mine && !p.heal) burstOnMine(w, src, x, y, payloadDamage(p.counts, p.at, scale, p.spell), p.counts[p.at * N_EL + EL.fire - 1], (px, py) => len(px - x, py - y) <= r);
  if (arc > 0 && !p.heal) {
    disruptDevices(w, src, x, y, r, arc); // an Arcane burst strips the devices it catches
    disruptPanes(w, src, arc, struck ?? [], (px, py) => len(px - x, py - y) <= r); // and enemies' glass
  }
  if (!p.heal && (p.counts[p.at * N_EL + EL.cold - 1] || p.counts[p.at * N_EL + EL.ice - 1])) coolSteam(w, x, y, r); // Cold through steam: drizzle
}

/** An Ice-led ring or burst carrying Cold or Water marks each body it strikes for the view, which draws that extra's
 * shard landing there; nothing spreads past the hit. A ring or burst carries no Chain or Burst, Ice's included.
 * why: design/2026-12-10-ice-rings-no-spread */
const carriesOnHit = (spec: SpellSpec): boolean => spec.form === EL.ice && !spec.heal && spec.mod !== null;

function carryOnHit(w: World, p: Payload, src: number, struck: readonly number[]): void {
  const b = w.bodies;
  for (const i of struck) {
    // src the body struck, x2/y2 the heading from the caster
    const dx = b.x[i] - b.x[src], dy = b.y[i] - b.y[src], d = len(dx, dy);
    w.events.push({ tick: w.clock[0], kind: 'move', who: src, src: i, x: b.x[i], y: b.y[i], x2: d > 1e-6 ? dx / d : 1, y2: d > 1e-6 ? dy / d : 0, text: 'pop', look: p.look });
  }
}

export const burstEvent = (w: World, src: number, x: number, y: number, r: number, look: number) =>
  w.events.push({ tick: w.clock[0], kind: 'burst', who: src, x, y, amount: r, look });

/** Extra options when a spell is fired by a device or the Echo rather than from your staff. */
export interface FireExtra {
  /** Fire from here instead of the caster's body (turrets, glyphs). */
  ox?: number; oy?: number;
  /** Power multiplier (a glyph's glyphPower, the Echo's share). */
  scale?: number;
  /** How long what it leaves behind lasts, times the cast's own (a glyph's glyphLasts). */
  lasts?: number;
  /** A charged Arcane nova or burst: the share of its runes it was charged with (CHARGE), which sets its strength and size. Absent, nobody charged it (a fixture's, a Blink's): it hits as any element's. */
  share?: number;
  /** A Self cast's target seat (an Arcane dispel on an ally); you, when absent. */
  on?: number;
}

/** The share of a charged cast's runes spent (and of its strength) at `charge` 0..1 held: CHARGE.minShare at a tap, all of them at full. */
export const chargeShare = (charge: number): number => CHARGE.minShare + (1 - CHARGE.minShare) * Math.max(0, Math.min(1, charge));

/** A ring's number (SHAPES), or a burst's: one for every element, but Arcane's goes by the `share` it was charged to. */
export function closePower(spec: SpellSpec, burst: boolean, share?: number): number {
  if (spec.form !== EL.arcane || spec.heal || share === undefined) return burst ? SHAPES.burstPower : SHAPES.ringPower;
  const full = Math.max(0, (share - CHARGE.minShare) / Math.max(0.01, 1 - CHARGE.minShare));
  return (SHAPES.arcaneTap + (SHAPES.arcaneFull - SHAPES.arcaneTap) * full) * (burst ? SHAPES.arcaneBurst : 1);
}

/** How far src's burst stretches, 0..1: aimed further out it grows longer and narrower (a seat's own aim; anything else casts it unstretched). */
const stretchOf = (w: World, src: number): number => (src < MAX_SEATS && inSeat(w, src) ? imbueStretch(len(w.seats.aimX[src], w.seats.aimY[src])) : 0);

/** src's imbued burst: how far it reaches (u) at the `share` it was charged to, and its half-angle (turns). A fixture's has its own shape, whatever the aim's distance. */
export function burstShape(w: World, src: number, spec: SpellSpec, share = 1): { reach: number; half: number } {
  const open = possessed(w, src) ? possession(w).open : undefined;
  if (open) return { reach: open.reach + open.perRune * Math.max(0, spec.power - 1), half: open.half };
  const st = stretchOf(w, src);
  return { reach: imbueReach(spec, st) * chargeReach(share), half: imbueHalf(st, spec.power) };
}

/** Half the width (u) of src's burst when Earth makes it a line; a fixture's keeps its own. */
export const burstLineHalf = (w: World, src: number, spec: SpellSpec): number => imbueLineHalf(spec.power, possessed(w, src) ? possession(w).open?.line : undefined);

/** The imbued burst: every queued element at full power in a short cone in front of you, as Magicka's imbue-and-release. Nothing stays in hand. `k` is the caster's scale. */
function imbue(w: World, src: number, p: Payload, spec: SpellSpec, x: number, y: number, face: number, dx: number, dy: number, k: number, share?: number): void {
  const b = w.bodies, { reach, half } = burstShape(w, src, spec, share);
  if (spec.form === EL.lightning) fork(w, src, spec, face, reach, k, half);
  else {
    setHitKind(HIT_KIND.burst);
    const line = imbueLine(spec), lineHalf = burstLineHalf(w, src, spec), struck: number[] = [];
    /** Does it reach something `r` u round at (px, py)? */
    const reaches = (px: number, py: number, r: number): boolean => {
      if (!line) return inCone(x, y, face, half, reach, px, py, r);
      // along the line: how far out, and how far to the side
      const rx = px - x, ry = py - y, along = rx * dx + ry * dy, side = Math.abs(rx * dy - ry * dx);
      return along >= -r && along <= reach + r && side <= lineHalf + r;
    };
    for (let i = 0; i < b.kind.length; i++) {
      if (!alive(w, i) || i === src || !reaches(b.x[i], b.y[i], b.r[i]) || walledOff(w, x, y, b.x[i], b.y[i])) continue;
      const power = spec.heal ? 1 : closePower(spec, true, share), ho = hitOpts(p, src, k * power, dx, dy);
      ho.push *= power; ho.wave = spec.form !== EL.earth; // (a Stone burst comes up out of the ground)
      hit(w, i, p, ho);
      struck.push(i);
    }
    touchLights(w, spec.counts, 0, x, y, (px, py, pr) => reaches(px, py, pr) && !walledOff(w, x, y, px, py));
    if (carriesOnHit(spec)) carryOnHit(w, p, src, struck);
    if (w.mine && !spec.heal) burstOnMine(w, src, x, y, payloadDamage(p.counts, p.at, k * closePower(spec, true, share), p.spell), spec.counts[EL.fire - 1], (px, py) => reaches(px, py, 0));
    if (!spec.heal) disruptPanes(w, src, disruptOf(p.counts, p.at, k * closePower(spec, true, share), p.spell), struck, (px, py) => reaches(px, py, 0));
    castOnBay(w, spec.counts, 0, x, y, reach, (px, py) => reaches(px, py, 0));
    if (quenches(spec)) quenchRing(w, src, x, y, reach, (px, py) => reaches(px, py, 0));
    sweeps(w, spec, (px, py) => reaches(px, py, 0));
  }
  if (flames(spec)) kindle(w, x + dx * reach * 0.6, y + dy * reach * 0.6, 1, FLASH);
  let mask = 0;
  for (let e = 1; e <= N_EL; e++) if (spec.counts[e - 1]) mask |= 1 << e;
  w.events.push({ tick: w.clock[0], kind: 'move', who: src, x, y, x2: x + dx * reach, y2: y + dy * reach, text: 'imbue', look: spec.look, amount: reach, half, els: mask });
}

/** Does this spell burn: Fire in it that neither heals nor turns to steam? */
const flames = (spec: SpellSpec): boolean => spec.counts[EL.fire - 1] > 0 && !spec.heal && !spec.scald;

/** Does this spell put out burning floor it passes over: Water, Cold or Ice in it, and no steam? why: design/2026-12-30-cold-puts-out-fire */
const quenches = (spec: SpellSpec): boolean => putsOut(spec.counts, 0) && !spec.scald;
/** What ends on the ground in a splash of r u, with the runes of counts c at `at`: it puts out what burns there, and the mode hears of it. */
export function quenchSplash(w: World, src: number, p: Payload, c: Uint8Array, at: number, x: number, y: number, r: number): void {
  if (putsOut(c, at) && !p.scald) quenchRing(w, src, x, y, r);
  sweeps(w, { counts: c.subarray(at * N_EL, (at + 1) * N_EL), heal: p.heal, scald: p.scald }, (px, py) => len(px - x, py - y) <= r);
}

/** Tells the mode of Water, Cold (Ice counts as Cold) or Fire that has gone over the ground. */
function sweeps(w: World, spec: Pick<SpellSpec, 'counts' | 'heal' | 'scald'>, reaches: (x: number, y: number) => boolean): void {
  if (w.mode.swept && !spec.heal && !spec.scald) for (const el of [EL.water, EL.cold, EL.fire]) if (spec.counts[el - 1] || (el === EL.cold && spec.counts[EL.ice - 1])) w.mode.swept(w, el, reaches);
}

/** A rock's hit scale at `charge` (0..1). */
const rockScale = (charge: number): number => SHAPES.rockTap + (SHAPES.rockFull - SHAPES.rockTap) * charge;

/** A rock's radius in flight, by its lead's runes. */
const rockSize = (n: number): number => 0.22 + 0.08 * n;

/** Where a held rock would splash if thrown now: the spot it would end at, its flight's direction, and the splash's rings (missiles.ts rockSplash). */
export interface HeldSplash { x: number; y: number; dx: number; dy: number; rings: [number, number, number] }

/**
 * Where seat i's charging rock (`spec`) would splash at `charge` (0..1): round the first body or wall on its way. Null when
 * nothing stands in its way, or it wouldn't splash: a plain rock not fully charged, a heal-stone, ice shards. For the view's aim mark.
 */
export function heldSplash(w: World, i: number, spec: SpellSpec, charge: number): HeldSplash | null {
  const earth = spec.counts[EL.earth - 1];
  if (spec.shape !== 'missile' || spec.heal || spec.freeze || !earth) return null;
  let c = 0;
  for (let e = 0; e < N_EL; e++) if (e !== EL.earth - 1) c += spec.counts[e];
  if (!c && charge < 1) return null;
  const b = w.bodies, s = w.seats, aim = len(s.aimX[i], s.aimY[i]);
  if (aim < 1e-6) return null;
  const dx = s.aimX[i] / aim, dy = s.aimY[i] / aim, r = rockSize(spec.formN);
  const x = b.x[i] + dx * (b.r[i] + 0.25), y = b.y[i] + dy * (b.r[i] + 0.25);   // where it leaves the hands (spawnMissile): past whoever stands at your shoulder
  let reach = SHAPES.rockRange, on = -1;
  for (let j = 0; j < b.kind.length; j++) {
    if (j === i || !alive(w, j) || passesTear(w, j, spec.counts, 0) || throughFriend(w, i, j, spec.counts, 0, dx, dy)) continue;
    const d = rayCircle(x, y, dx, dy, b.x[j], b.y[j], b.r[j] + r);
    if (d >= 0 && d < reach) { reach = d; on = j; }
  }
  // step by step as it flies (tickMissiles), since it is wide enough to catch a corner that a line past it clears
  const met = stopAlong(w, x, y, dx, dy, r, SHAPES.rockSpeed / 60, reach, b.team[i]);
  if (met >= 0) { reach = met; on = -1; } else if (on < 0) return null;
  // a plain rock's splash is even round whoever it struck
  const round = on >= 0 && !c;
  return { x: round ? b.x[on] : x + dx * reach, y: round ? b.y[on] : y + dy * reach, dx, dy, rings: rockSplash(earth, c, rockScale(charge)) };
}

/** Fires a one-shot spell. `face` is the aim in turns, (tx, ty) the clamped target point, `charge` 0..1. */
export function fireSpell(w: World, src: number, spec: SpellSpec, face: number, tx: number, ty: number, charge: number, ex: FireExtra = {}): void {
  const b = w.bodies, x = ex.ox ?? b.x[src], y = ex.oy ?? b.y[src];
  const dx = cosTurns(face), dy = sinTurns(face);
  const n = spec.formN, p = spellPayload(spec), k = ex.scale ?? 1, rock = rockScale(charge) * k;
  switch (spec.shape) {
    case 'missile': {
      if (spec.heal) { spawnMissile(w, src, p, dx, dy, 3, (0.7 + 0.3 * charge) * k, tx, ty, ex.ox, ex.oy); break; }
      if (p.freeze) {
        // Earth + Water + Cold: three ice shards launched one after another, fanned a little, much faster than other
        // missiles for their shape. Together they hit iceShardShare x 3 of the rock: the third
        // rune pays like any other. They don't split again where they hit.
        const sp = SHAPES.iceShardSpeed;
        for (let q = 0; q < 3; q++) {
          const a = face + (q === 0 ? 0 : q === 1 ? -SHAPES.iceShardFan : SHAPES.iceShardFan), ddx = cosTurns(a), ddy = sinTurns(a);
          const m = spawnMissile(w, src, p, ddx, ddy, 1, rock * SHAPES.iceShardShare, 0, 0, ex.ox, ex.oy);
          if (m < 0) break;
          w.missiles.wait[m] = ex.ox === undefined ? q * SHAPES.iceShardGap : 0; // a device's volley leaves together: a wait holds a shard at its caster
          w.missiles.vx[m] = ddx * sp; w.missiles.vy[m] = ddy * sp;
          w.missiles.r[m] = 0.16 + 0.04 * n;
          w.missiles.pierce[m] = charge >= 1 ? 1 : 0;
          w.missiles.mod[m] = 0;
        }
        break;
      }
      const m = spawnMissile(w, src, p, dx, dy, 1, rock, 0, 0, ex.ox, ex.oy);
      if (m >= 0) {
        const sp = SHAPES.rockSpeed;
        w.missiles.vx[m] = dx * sp; w.missiles.vy[m] = dy * sp;
        w.missiles.life[m] = T(SHAPES.rockRange / sp);
        w.missiles.r[m] = rockSize(n);
        // no rock pierces, however charged: piercing is Ice's (why: design/2026-12-03-carried-rocks-stop)
        w.missiles.pierce[m] = 0;
        if (charge >= 1) w.missiles.flags[m] |= PF.charged;
      }
      break;
    }
    case 'imbue': case 'nova': case 'quake': {
      // a wall's fixture has one close-range blast: the Weapon's burst and the Area ring both make its half-ring (the battery's defences)
      const fixed = possessed(w, src);
      const sh = ex.share ?? 1;
      if (spec.shape === 'imbue' && (!fixed || possession(w).open)) { imbue(w, src, p, spec, x, y, face, dx, dy, k, ex.share); break; }
      const r = ringRadius(w, src, spec, sh);
      // Lays nothing on the floor: a floor laid round you soaks or burns you, the caster (Place is for floors). Water's and
      // Cold's put out what burns there. why: design/2026-12-26-water-rings-and-bursts-put-out-fire
      const struck: number[] | undefined = carriesOnHit(spec) ? [] : undefined, power = spec.heal ? SHAPES.healRingPower : closePower(spec, false, ex.share), scale = k * power;
      disc(w, p, src, x, y, r, scale, spec.heal ? -1 : src, fixed && !possession(w).open ? y : undefined, spec.heal ? 1 : power, struck, spec.shape === 'nova'); // the Healing ring heals you too; a wall fixture covers only the field
      if (struck) carryOnHit(w, p, src, struck);
      castOnBay(w, spec.counts, 0, x, y, r, (px, py) => len(px - x, py - y) <= r);
      if (quenches(spec)) quenchRing(w, src, x, y, r, fixed && !possession(w).open ? (_, py) => py <= y : undefined);
      sweeps(w, spec, (px, py) => len(px - x, py - y) <= r);
      if (flames(spec)) kindle(w, x, y, 1, FLASH);
      burstEvent(w, src, x, y, r, spec.look);
      break;
    }
    case 'light': conjureLight(w, src, tx, ty); break;
    case 'discharge':
      touchLights(w, spec.counts, 0, x, y, (px, py, pr) => len(px - x, py - y) <= ringRadius(w, src, spec) + pr && !walledOff(w, x, y, px, py));
      castOnFloes(w, spec.counts, 0, (px, py) => len(px - x, py - y) <= ringRadius(w, src, spec));
      for (let i = 0; i < b.kind.length; i++) {
        if (alive(w, i) && i !== src && len(b.x[i] - x, b.y[i] - y) <= ringRadius(w, src, spec) && coverFor(w, i, src, b.x[i] - x, b.y[i] - y) < 0 && !walledOff(w, x, y, b.x[i], b.y[i])) zap(w, src, i, p, SHAPES.ringPower * k, src, true);
      }
      break;
    case 'patch': {
      // placeRadius says how wide; steam and caltrops also last SHAPES.lingerPerRune longer
      // Lingering (Survive) makes the whole patch wider and what it leaves last longer
      const r = placeRadius(w, src, spec), lasts = lingerLife(w, src) * (ex.lasts ?? 1), longer = (1 + SHAPES.lingerPerRune * (n - 1)) * lasts;
      // Cold without Water is a freezing fog, not ice: it chills
      // whoever stands in it and leaves the floor alone, but for the fire on it. Water + Cold is still the ice sheet.
      const fog = !spec.scald && !spec.freeze && spec.counts[EL.cold - 1] > 0;
      if (quenches(spec) && (fog || spec.form === EL.ice)) { quenchRing(w, src, tx, ty, r); sweeps(w, spec, (px, py) => len(px - tx, py - ty) <= r); }
      // Ice is caltrops: a trap of spikes, with no hit when it lands
      if (spec.form === EL.ice) {
        spawnZone(w, ZONE.caltrops, src, p, tx, ty, r, T(SHAPES.caltropLife * longer), 0);
        // extra Water and Cold also place their own Place over the field, as if cast alone with those runes: Rain, Freezing fog
        // why: design/2026-12-04-caltrops-rain-fog
        const only = (el: number, n: number): Payload => {
          const c = new Uint8Array(N_EL); c[el - 1] = n;
          return { counts: c, at: 0, heal: false, scald: false, freeze: false, mod: spec.mod, look: el, formN: n };
        };
        const nw = spec.counts[EL.water - 1], nc = spec.counts[EL.cold - 1];
        if (nw) spawnZone(w, ZONE.rain, src, only(EL.water, nw), tx, ty, r, Math.round(T(SHAPES.rainLife + SHAPES.rainPerRune * (nw - 1)) * lasts), 0);
        if (nc) {
          spawnZone(w, ZONE.frost, src, only(EL.cold, nc), tx, ty, r, T(SHAPES.patchLife * lasts), 0);
          for (let gy = -r; gy <= r; gy += CELL) for (let gx = -r; gx <= r; gx += CELL) {
            const c = gx * gx + gy * gy <= r * r ? cellAt(w, tx + gx, ty + gy) : -1;
            if (c >= 0 && w.surf.kind[c] === SURF.water) touchFloor(w, c, EL.cold, lasts);
          }
        }
        castOnBay(w, spec.counts, 0, tx, ty, r, (px, py) => len(px - tx, py - ty) <= r);
        burstEvent(w, src, tx, ty, r, spec.look);
        break;
      }
      if (spec.scald) spawnZone(w, ZONE.steam, src, p, tx, ty, r, T(SHAPES.patchLife * longer), 0);
      else if (fog) {
        spawnZone(w, ZONE.frost, src, p, tx, ty, r, T(SHAPES.patchLife * lasts), 0);
        // the fog freezes standing water under it into ice; dry floor stays dry
        for (let gy = -r; gy <= r; gy += CELL) for (let gx = -r; gx <= r; gx += CELL) {
          const c = gx * gx + gy * gy <= r * r ? cellAt(w, tx + gx, ty + gy) : -1;
          if (c >= 0 && w.surf.kind[c] === SURF.water) touchFloor(w, c, EL.cold, lasts);
        }
      }
      else {
        for (const el of [EL.water, EL.cold, EL.fire]) if (spec.counts[el - 1]) floorDisc(w, tx, ty, r, el, el === EL.water ? longer : lasts, spec.counts[EL.fire - 1], src); // a fire floor burns by its Fire
        if (w.floes) castOnFloes(w, spec.counts, 0, (px, py) => len(px - tx, py - ty) <= r);
        if (w.straw) castOnStraw(w, spec.counts, 0, (px, py) => len(px - tx, py - ty) <= r);
      }
      if (fog) castOnBay(w, spec.counts, 0, tx, ty, r, (px, py) => len(px - tx, py - ty) <= r);
      if (flames(spec)) kindle(w, tx, ty, r, SURFACE.fire * lasts, { floor: true });
      // Rain: Water Place keeps falling for a while.
      if (spec.form === EL.water && !spec.scald && !spec.freeze) spawnZone(w, ZONE.rain, src, p, tx, ty, r, Math.round(T(SHAPES.rainLife + SHAPES.rainPerRune * (n - 1)) * lasts), 0);
      if (!spec.scald) disc(w, p, src, tx, ty, r, (spec.form === EL.fire && yours(w, src) ? SHAPES.patchHit : 0.5) * k, -1); // a steam cloud is cover: it harms nobody (why: design/2026-12-23-steam-cloud-harmless)
      else touchLights(w, spec.counts, 0, tx, ty, (px, py, pr) => len(px - tx, py - ty) <= r + pr);
      burstEvent(w, src, tx, ty, r, spec.look);
      break;
    }
    case 'blast': { const z = spawnZone(w, ZONE.blast, src, p, tx, ty, placeRadius(w, src, spec), T(SHAPES.delayedBlast), T(SHAPES.delayedBlast)); if (z >= 0) w.zones.scale[z] = k * SHAPES.blastPower; break; } // the delayed blast keeps its cast's scale (a glyph's power)
    case 'geyser': { const z = spawnZone(w, ZONE.geyser, src, p, tx, ty, placeRadius(w, src, spec), T(SHAPES.delayedBlast), T(SHAPES.delayedBlast)); if (z >= 0) w.zones.scale[z] = k * SHAPES.blastPower; break; }
    case 'spring': touchLights(w, spec.counts, 0, tx, ty, (px, py, pr) => len(px - tx, py - ty) <= placeRadius(w, src, spec) + pr); spawnZone(w, ZONE.spring, src, p, tx, ty, placeRadius(w, src, spec), Math.round(T(SHAPES.springLife) * lingerLife(w, src) * (ex.lasts ?? 1)), 0); castOnBay(w, spec.counts, 0, tx, ty, placeRadius(w, src, spec), (px, py) => len(px - tx, py - ty) <= placeRadius(w, src, spec)); break;
    case 'strike':
      w.events.push({ tick: w.clock[0], kind: 'zap', who: src, x: tx, y: ty - 6, x2: tx, y2: ty, look: spec.look });
      if (spec.heal) { healStrike(w, src, spec, p, tx, ty, k); break; }
      disc(w, p, src, tx, ty, placeRadius(w, src, spec), SHAPES.strikePower * k, -1);
      castOnFloes(w, spec.counts, 0, (px, py) => len(px - tx, py - ty) <= placeRadius(w, src, spec)); castOnStraw(w, spec.counts, 0, (px, py) => len(px - tx, py - ty) <= placeRadius(w, src, spec));
      surge(w, tx, ty, p, src);
      break;
    case 'swing': // an empty Weapon cast: the bare staff's shove (your hands' moves go through heldBlow)
      weaponBlow(w, src, face, { ...blowOf('staff'), scale: k, look: 0, p: null, move: 'strike', ox: ex.ox, oy: ex.oy });
      break;
    case 'palm': {
      // aimed further out it stretches, as the other bursts do. The event marks its middle: `amount` half its reach, `half` its half-angle
      const st = stretchOf(w, src), reach = palmReach(spec, st), half = palmHalf(st, spec.power);
      for (let i = 0; i < b.kind.length; i++) {
        if (alive(w, i) && i !== src && inCone(x, y, face, half, reach, b.x[i], b.y[i], b.r[i]) && !walledOff(w, x, y, b.x[i], b.y[i])) hit(w, i, p, { ...hitOpts(p, src, SHAPES.palmPower * k, dx, dy), wave: true });
      }
      touchLights(w, spec.counts, 0, x, y, (px, py, pr) => inCone(x, y, face, half, reach, px, py, pr) && !walledOff(w, x, y, px, py));
      w.events.push({ tick: w.clock[0], kind: 'burst', who: src, x: x + dx * reach / 2, y: y + dy * reach / 2, amount: reach / 2, half, look: EL.life });
      break;
    }
    case 'self': selfHit(w, src, spec, ex.on ?? src); break;
    case 'blink': {
      // To the cursor (tx, ty), or the nearest free spot short of it.
      const [nx, ny] = blinkLands(w, src, tx, ty);
      w.events.push({ tick: w.clock[0], kind: 'blink', who: src, x, y, x2: nx, y2: ny });
      b.x[src] = nx; b.y[src] = ny;
      b.heldBy[src] = -1; // out of a grabber's claws, however short the way (enemies.ts grab)
      if (w.ice) w.ice.wetT[src] = 0; // out of the water, unless you land in it
      // Shield + elements: the parting gift, the elements' own Area spell on the spot you left, for whoever chased you there
      // (where you land, in the trial of a Blink to charge with: CASTING.blinkCharge).
      // Cast after you've gone, so it never catches you. Life lands with you instead: a rescue blink,
      // its Healing ring heals the partners you blink to, and you.
      if (spec.form === EL.shield) {
        const rest = spec.counts.slice(); rest[EL.shield - 1] = 0;
        if (rest.some((c) => c > 0)) {
          const at = rest[EL.life - 1] || CASTING.blinkCharge > 0 ? [nx, ny] : [x, y];
          fireSpell(w, src, compile(queueFromCounts(rest), 'area'), face, at[0], at[1], 0, { ox: at[0], oy: at[1], scale: k * (rest[EL.life - 1] ? STRUCT.partingPower : blinkPower(len(nx - x, ny - y))) }); // (a heal is no stronger for coming from afar: that would pay whoever flees)
        }
      }
      break;
    }
    case 'todo': w.events.push({ tick: w.clock[0], kind: 'todo', who: src, x, y, text: spec.title }); break;
    default: break;
  }
}

/**
 * Life + Lightning placed: the bolt heals whoever it lands on, you too, then leaps on from there to the nearest hurt ally and from
 * ally to ally as Chain heal does (arcJumps, one more an extra Lightning), each leap at 80 %. Landing beside somebody is enough to reach them.
 */
function healStrike(w: World, src: number, spec: SpellSpec, p: Payload, x: number, y: number, k: number): void {
  const b = w.bodies, team = b.team[src], done: number[] = [];
  disc(w, p, src, x, y, placeRadius(w, src, spec), SHAPES.healStrikePower * k, -1, undefined, 1, done);
  for (let j = SHAPES.arcJumps + spec.counts[EL.lightning - 1]; j > 0; j--) {
    const next = jumpTarget(w, x, y, SHAPES.arcJump, done, team, team);
    if (next < 0) return;
    const dx = b.x[next] - x, dy = b.y[next] - y, d = len(dx, dy) || 1;
    w.events.push({ tick: w.clock[0], kind: 'zap', who: -1, x, y, x2: b.x[next], y2: b.y[next], look: p.look });
    setHitKind(HIT_KIND.arc);
    hit(w, next, p, hitOpts(p, src, SHAPES.healStrikePower * k * 0.8, dx / d, dy / d));
    done.push(next);
    x = b.x[next]; y = b.y[next];
  }
}

/** How far a Blink of `d` u is charged, 0..1 (CASTING.blinkCharge; 0 with that trial off). */
export const blinkCharged = (d: number): number => (CASTING.blinkCharge > 0 ? Math.max(0, Math.min(1, (d - CASTING.blinkChargeNear) / Math.max(1, CASTING.blinkChargeFar - CASTING.blinkChargeNear))) : 0);
/** How strong the elements of a Blink of `d` u go off, against their Area cast. */
const blinkPower = (d: number): number => STRUCT.partingPower + (CASTING.blinkCharge - STRUCT.partingPower) * blinkCharged(d);

/** Where a Blink of body src aimed at (tx, ty) lands: there, or the nearest free spot short of it, inside the room and not over a ring of thorns. */
export function blinkLands(w: World, src: number, tx: number, ty: number): [number, number] {
  const b = w.bodies, x = b.x[src], y = b.y[src], r = b.r[src];
  const nx = Math.max(-w.dims.w / 2 + r, Math.min(w.dims.w / 2 - r, tx)), ny = Math.max(-w.dims.h / 2 + r, Math.min(w.dims.h / 2 - r, ty));
  const free = thornsClip(w, x, y, nx, ny);
  return freeSpot(w, src, x + (nx - x) * free, y + (ny - y) * free);
}

/** (nx, ny), or the nearest spot short of it, on the way from body src, that it can stand on. */
export function freeSpot(w: World, src: number, nx: number, ny: number): [number, number] {
  const x = w.bodies.x[src], y = w.bodies.y[src], bx = x - nx, by = y - ny, bl = len(bx, by);
  for (let k = 0; k < 200 && !standable(w, src, nx, ny); k++) {
    if (bl < 1e-6) break;
    nx += (bx / bl) * 0.25; ny += (by / bl) * 0.25;
    if ((x - nx) * bx + (y - ny) * by < 0) return [x, y]; // walked back past where we stood
  }
  return [nx, ny];
}

/** Can seat `self`'s wizard stand at (x, y): the room's own floor or water to wade in, clear of rock and of every other body? */
export function standable(w: World, self: number, x: number, y: number): boolean {
  const b = w.bodies;
  const at = w.def.terrain[Math.floor((y + w.def.h / 2) / CELL)]?.[Math.floor((x + w.def.w / 2) / CELL)];
  if (at !== '.' && !(at === '~' && w.terrain.depth.length)) return false;
  if (isRockHit(w, wallAt(w, x, y, b.r[self], -1, true))) return false;
  for (let i = 0; i < b.kind.length; i++) {
    if (i === self || !alive(w, i) || isTear(w, i)) continue;
    if (len(b.x[i] - x, b.y[i] - y) < b.r[i] + b.r[self]) return false;
  }
  return true;
}

const SELF_TMP = new Uint8Array(N_EL); // scratch, never kept

/** Self casts without Shield or Sigil: a heal (Life, imbued by the rest), the Arcane dispel (on you, or an ally when it is pure Arcane: `on`), or the other elements hit you, as in Magicka (Douse...). */
export function selfHit(w: World, i: number, spec: SpellSpec, on = i): void {
  const c = spec.counts;
  const life = c[EL.life - 1], arcane = c[EL.arcane - 1];
  // With Life in it, it's a heal: the other elements imbue you (resist), as any heal's do, rather than hurt you. The
  // mistake elements hurt only in a cast without Life.
  if (life) { hitEvent(w, i, applyHit(w, i, c, 0, { scale: 1.5, heal: true, scald: false, freeze: false, source: i, dirX: 0, dirY: 0, push: 0 }), EL.life, i); return; }
  if (arcane) dispel(w, on, arcane, i); // the dispel: held magic goes by amount (held.ts); no damage, no regen

  SELF_TMP.set(c); SELF_TMP[EL.life - 1] = 0; SELF_TMP[EL.arcane - 1] = 0;
  let any = false;
  for (let k = 0; k < N_EL; k++) if (SELF_TMP[k]) any = true;
  if (any) hitEvent(w, i, applyHit(w, i, SELF_TMP, 0, { scale: 0.6, heal: false, scald: spec.scald, freeze: spec.freeze, source: i, dirX: 0, dirY: 0, push: 0, down: false }), spec.look);
  // Fire on yourself dries you through, however soaked (after the hit, so it dries you instead of lighting you). Steam's is vapour.
  if (SELF_TMP[EL.fire - 1] && !SELF_TMP[EL.water - 1]) w.bodies.wet[i] = w.bodies.soak[i] = 0;
}

// ---- lightning ---------------------------------------------------------------------------------

/** One arc from body `from` to body `to`, carrying the payload, credited to `source`. Life arcs heal. */
export function zap(w: World, from: number, to: number, p: Payload, scale: number, source = from, wave = false): void {
  const b = w.bodies;
  setHitKind(HIT_KIND.arc);
  w.events.push({ tick: w.clock[0], kind: 'zap', who: from, x: b.x[from], y: b.y[from], x2: b.x[to], y2: b.y[to], look: p.look });
  const dx = b.x[to] - b.x[from], dy = b.y[to] - b.y[from], d = len(dx, dy) || 1;
  touchLights(w, p.counts, p.at, b.x[from], b.y[from], (px, py, pr) => segLen(px, py, b.x[from], b.y[from], b.x[to], b.y[to]) <= pr);
  const stopped = wave && behindWheel(w, to, source, dx, dy); // a wheel's bearer passes nothing on through the water he stands in
  hit(w, to, p, { ...hitOpts(p, source, scale, dx / d, dy / d), wave });
  if (!stopped) surge(w, b.x[to], b.y[to], p, source);
}

/** Nearest body to (x, y) within r that isn't in `skip`; with `team`, only hurt bodies of that team. */
export function nearest(w: World, x: number, y: number, r: number, skip: readonly number[], team: number): number {
  const b = w.bodies;
  let best = -1, bd = r;
  for (let i = 0; i < b.kind.length; i++) {
    if (!alive(w, i) || skip.includes(i)) continue;
    if (team && (b.team[i] !== team || b.hp[i] >= b.maxHp[i] || !mendable(w, i))) continue;
    const d = len(b.x[i] - x, b.y[i] - y) - b.r[i];
    if (d < bd && !walledOff(w, x, y, b.x[i], b.y[i])) { bd = d; best = i; }
  }
  return best;
}

/**
 * The body a Lightning jump goes to: the wettest within `r` of (x, y) (edge to edge), then the nearest. Skips `skip` and
 * grounded bodies; with `team`, `side` 0 takes only hurt bodies of that team (Chain heal), 1 its living, standing
 * friends and -1 its foes; with `sight` (the caster's team), needs a line clear for that team. One picker for every jump: chain, fork, beam, lash, aura.
 * why: code/2026-12-21-lightning-d
 */
export function jumpTarget(w: World, x: number, y: number, r: number, skip: readonly number[], team: number, sight?: number, side = 0): number {
  const b = w.bodies;
  let best = -1, bw = -1, bd = r;
  for (let i = 0; i < b.kind.length; i++) {
    if (!alive(w, i) || skip.includes(i) || grounded(w, i) || (b.kind[i] === KIND.enemy && (ARCHETYPES[b.arch[i]].onlyArcane || ARCHETYPES[b.arch[i]].onlyEarth))) continue;
    if (team) {
      if (side === 0 ? b.team[i] !== team || b.hp[i] >= b.maxHp[i] || !mendable(w, i) : side > 0 ? b.team[i] !== team || b.downed[i] : b.team[i] === team) continue;
    }
    const d = len(b.x[i] - x, b.y[i] - y) - b.r[i];
    if (d >= r) continue;
    const wet = team && side === 0 ? 0 : soakOf(w, i) >= SHAPES.arcWetPick ? 1 : 0; // Chain heal goes by distance alone
    if ((wet > bw || (wet === bw && d < bd)) && (sight === undefined ? !walledOff(w, x, y, b.x[i], b.y[i]) : clearTo(w, x, y, i, sight))) { best = i; bw = wet; bd = d; }
  }
  return best;
}

/** No rock or barrier on the straight line between two points, for something of `team`: its own side's force fields let it through. */
export function clearLine(w: World, ax: number, ay: number, bx: number, by: number, team: number): boolean {
  const d = len(bx - ax, by - ay);
  return d < 1e-6 || clipRay(w, ax, ay, (bx - ax) / d, (by - ay) / d, d, team)[1] < 0;
}

/** The same as far as body i; as far as the edge of one that stands in stone. */
function clearTo(w: World, x: number, y: number, i: number, team: number): boolean {
  const b = w.bodies, bx = b.x[i], by = b.y[i];
  if (b.kind[i] !== KIND.enemy || !ARCHETYPES[b.arch[i]].inStone) return clearLine(w, x, y, bx, by, team);
  const d = len(bx - x, by - y), k = d > b.r[i] ? (d - b.r[i]) / d : 0;
  return clearLine(w, x, y, x + (bx - x) * k, y + (by - y) * k, team);
}

/** A chain: the first target in front of the caster, then jumps (more with more lightning, further through wet). */
export function chain(w: World, src: number, spec: SpellSpec, face: number, scale: number): void {
  const b = w.bodies, x = b.x[src], y = b.y[src], p = spellPayload(spec);
  const team = spec.heal ? b.team[src] : 0; // Chain heal looks for hurt allies
  let first = -1, bd = SHAPES.arcRange;
  for (let i = 0; i < b.kind.length; i++) {
    if (!alive(w, i) || i === src || grounded(w, i) || (!team && spared(w, src, i)) || passesTear(w, i, spec.counts, 0)) continue; // Grounded (Spark ring): chain lightning skips you
    if (team && (b.team[i] !== team || b.hp[i] >= b.maxHp[i] || !mendable(w, i))) continue;
    if (!inCone(x, y, face, team ? 0.25 : 0.12, SHAPES.arcRange, b.x[i], b.y[i], b.r[i])) continue;
    const d = len(b.x[i] - x, b.y[i] - y);
    if (d < bd && clearTo(w, x, y, i, b.team[src])) { bd = d; first = i; }
  }
  if (first < 0) { // a short crackle into the air, or against the wall in the way; an enemy's glass it reaches for, and wears
    const [far, pane] = clipRay(w, x, y, cosTurns(face), sinTurns(face), SHAPES.arcRange, b.team[src]), glass = !spec.heal && (isEnemyGlass(w, pane) || facesMine(w, pane, x)), air = glass ? far : Math.min(far, 2.5);
    if (glass) batterWall(w, pane, wallDamage(w, pane, spec.counts, 0, scale, true), spec.counts[EL.fire - 1], x + cosTurns(face) * air, y + sinTurns(face) * air, disruptOf(spec.counts, 0, scale, true), src, 0);
    // with nobody to strike, it leaps to a floating light
    const lit = glass ? -1 : nearestLight(w, x, y, (px, py, pr) => inCone(x, y, face, 0.12, SHAPES.arcRange, px, py, pr) && clearLine(w, x, y, px, py, b.team[src])), l = w.lights;
    if (lit >= 0) {
      w.events.push({ tick: w.clock[0], kind: 'zap', who: src, x, y, x2: l.x[lit], y2: l.y[lit], look: spec.look });
      touchLights(w, spec.counts, 0, x, y, (px, py) => px === l.x[lit] && py === l.y[lit]);
      return;
    }
    w.events.push({ tick: w.clock[0], kind: 'zap', who: src, x, y, x2: x + cosTurns(face) * air, y2: y + sinTurns(face) * air, look: spec.look });
    return;
  }
  const jumps = SHAPES.arcJumps + Math.max(0, spec.counts[EL.lightning - 1] - 1) + (spec.mod === 'chain' ? 1 : 0);
  const visited = [src, first, ...(team ? [] : sparedBy(w, src))];
  for (let g = 0; g < MAX_SEATS; g++) if (grounded(w, g)) visited.push(g);
  zap(w, src, first, p, scale);
  let cur = first;
  for (let j = 0; j < jumps; j++) {
    const next = jumpTarget(w, b.x[cur], b.y[cur], SHAPES.arcJump * (1 + 0.5 * soakOf(w, cur)), visited, team, b.team[src]); // further through the soaked
    if (next < 0) break;
    zap(w, cur, next, p, scale * 0.8, src);
    visited.push(next);
    cur = next;
  }
  boltsOnFloes(w, spec, visited, heldHeat(T(SHAPES.arcInterval)));
}

/** Fire that rides on bolts reaches the harbor's floes where they strike. */
function boltsOnFloes(w: World, spec: SpellSpec, struck: readonly number[], share = 1): void {
  if (!w.floes || !spec.counts[EL.fire - 1]) return;
  const b = w.bodies, hit = struck.filter((i) => i >= MAX_SEATS || isRival(w, i));
  castOnFloes(w, spec.counts, 0, (px, py) => hit.some((i) => len(px - b.x[i], py - b.y[i]) <= 0.6), share);
}

/**
 * The Lightning-led burst: bolts from the staff to the nearest targets in the cone at once (one more per extra Lightning),
 * each jumping on to one more body near it. With nothing in reach, a few bolts fork into the air.
 */
function fork(w: World, src: number, spec: SpellSpec, face: number, reach: number, k: number, half = SHAPES.imbueHalf): void {
  const b = w.bodies, x = b.x[src], y = b.y[src], p = spellPayload(spec);
  const n = SHAPES.forkTargets + Math.max(0, spec.counts[EL.lightning - 1] - 1);
  const hitList = [src, ...(spec.heal ? [] : sparedBy(w, src))];
  for (let g = 0; g < MAX_SEATS; g++) if (grounded(w, g)) hitList.push(g);
  const firsts: number[] = [];
  for (let m = 0; m < n; m++) {
    let best = -1, bd = Infinity;
    for (let i = 0; i < b.kind.length; i++) {
      if (!alive(w, i) || hitList.includes(i) || passesTear(w, i, spec.counts, 0) || !inCone(x, y, face, half, reach, b.x[i], b.y[i], b.r[i]) || coverFor(w, i, src, b.x[i] - x, b.y[i] - y) >= 0) continue;
      const d = len(b.x[i] - x, b.y[i] - y);
      if (d < bd && clearTo(w, x, y, i, b.team[src])) { bd = d; best = i; }
    }
    if (best < 0) break;
    hitList.push(best); firsts.push(best);
  }
  const stopped = firsts.filter((t) => behindWheel(w, t, src, b.x[t] - x, b.y[t] - y)); // a wheel lets nothing jump on from it
  for (const t of firsts) zap(w, src, t, p, k * SHAPES.burstPower, src, true);
  for (const t of firsts) {
    if (stopped.includes(t)) continue;
    const next = jumpTarget(w, b.x[t], b.y[t], SHAPES.arcJump * (1 + 0.5 * soakOf(w, t)), hitList, 0, b.team[src]);
    if (next < 0) continue;
    zap(w, t, next, p, k * SHAPES.forkJump, src);
    hitList.push(next);
  }
  boltsOnFloes(w, spec, hitList);
  // bolts into the air where there was no one to take them
  for (let m = firsts.length; m < Math.min(n, 3); m++) {
    const a = face + (m - 1) * half * 0.6, d = clipRay(w, x, y, cosTurns(a), sinTurns(a), reach * 0.7, w.bodies.team[src])[0];
    w.events.push({ tick: w.clock[0], kind: 'zap', who: src, x, y, x2: x + cosTurns(a) * d, y2: y + sinTurns(a) * d, look: spec.look });
  }
}

// ---- channels (beams, sprays, arcs) -------------------------------------------------------------

/** A spray reaches the bay under it once in this many ticks, this far past its own edge (u): a path you can walk, though it leaves your hand narrow. */
const SPRAY_BAY = 6, SPRAY_WIDE = 0.8;

/**
 * One tick of a channel (beam, spray, arc) from body `src`, aimed at `face`. With `from`, it runs from a
 * turret's spot (or the Echo's): the hits are still `src`'s, but the channel keeps its own clock and its own far end. A
 * turret also gives how far off its target is (`aimD`). `power`: a share of its strength.
 */
export function channelTick(w: World, src: number, spec: SpellSpec, face: number, from?: { x: number; y: number; t: number; aimD?: number; power?: number; end: (ex: number, ey: number) => void }): void {
  const mends = spec.heal && from?.aimD !== undefined; // a healing turret mends its owner too; your own hands and your Echo never do
  const b = w.bodies, s = w.seats, x = from ? from.x : b.x[src], y = from ? from.y : b.y[src], p = spellPayload(spec);
  const dx = cosTurns(face), dy = sinTurns(face);
  const rate = COMBAT.channelRate * DT * (from?.power ?? 1) * (spec.heal ? 1 : spec.shape === 'beam' ? SHAPES.beamPower : SHAPES.sprayPower);
  const t = from ? from.t : s.chanTicks[src];
  setHitKind(HIT_KIND.channel);
  const cools = !spec.heal && (spec.counts[EL.cold - 1] > 0 || spec.counts[EL.ice - 1] > 0); // Cold through steam condenses it
  const setEnd = (ex: number, ey: number) => { if (from) from.end(ex, ey); else { s.chanEndX[src] = ex; s.chanEndY[src] = ey; } };
  if (spec.shape === 'beam') {
    // A wizard's Life beam passes by the other side untouched, on to the friend behind; a goblin's mending beam stops at whoever steps in.
    // why: design/2026-12-29-life-beam-through-enemies
    const passesFoes = spec.heal && (b.kind[src] === KIND.wizard || isRival(w, src));
    let reach = SHAPES.beamRange, target = -1;
    for (let i = 0; i < b.kind.length; i++) {
      if (!alive(w, i) || (i === src && !mends) || (passesFoes && b.team[i] !== b.team[src]) || passesTear(w, i, spec.counts, 0) || (!spec.heal && throughFriend(w, src, i, spec.counts, 0, dx, dy))) continue;
      const d = rayCircle(x, y, dx, dy, b.x[i], b.y[i], b.r[i] + SHAPES.beamWidth / 2);
      if (d >= 0 && d < reach) { reach = d; target = i; }
    }
    // Rock and the other team's barriers stop the beam first if they're closer.
    const [wallD, wk] = clipRay(w, x, y, dx, dy, reach, b.team[src]);
    if (wk >= 0) { reach = wallD; target = -1; batterWall(w, wk, wallDamage(w, wk, spec.counts, 0, rate, true), spec.counts[EL.fire - 1], x + dx * wallD, y + dy * wallD, disruptOf(spec.counts, 0, rate, true), src, magicOf(spec.counts, 0, rate, true)); }
    setEnd(x + dx * reach, y + dy * reach);
    touchLights(w, spec.counts, 0, x, y, (px, py, pr) => { const d = rayCircle(x, y, dx, dy, px, py, pr); return d >= 0 && d <= reach; }, true);
    if (flames(spec)) kindle(w, x + dx * reach, y + dy * reach, 0.8, SPRAYED, { src });
    if (cools) coolSteamAlong(w, x, y, dx, dy, reach);
    if (t % SPRAY_BAY === 0) castOnCore(w, spec.counts, 0, (px, py) => len(px - x - dx * reach, py - y - dy * reach) <= SPRAY_WIDE, undefined, heldHeat(SPRAY_BAY));
    const pc = spec.heal ? p : withCoat(w, p, fieldAlong(w, x, y, dx, dy, reach, b.team[src])[1]); // your coated field lends the beam its elements
    if (target >= 0) {
      const dealt = hit(w, target, pc, hitOpts(pc, src, rate * (spec.heal ? SHAPES.lifeBeamPower : 1), dx, dy, COMBAT.channelStatus * DT, true), false);
      if (t % 12 === 0) hitEvent(w, target, dealt * 12, spec.look, src);
      // its carried shape pops at the target every beamModEvery: Arcane bursts round it, Lightning jumps on to the nearest other body
      // why: design/2026-12-10-beam-lightning-chains
      if (t % Math.max(1, T(SHAPES.beamModEvery)) === 0) {
        if (spec.mod === 'burst') disc(w, p, src, b.x[target], b.y[target], SHAPES.burstRadius, SHAPES.beamModPower, src);
        else if (spec.mod === 'chain') { const n2 = jumpTarget(w, b.x[target], b.y[target], SHAPES.arcJump, spec.heal ? [target, src] : [target, src, ...sparedBy(w, src)], 0, b.team[src]); if (n2 >= 0) zap(w, target, n2, p, SHAPES.beamModPower, src); }
      }
    }
    return;
  }
  if (spec.shape === 'spray') {
    const { range, rb } = possessed(w, src) ? sprayShape(spec.sizeN, possession(w).spray(w, src).range, possession(w).perRune.spray) : sprayShape(spec.sizeN);
    // Rock and barriers stop a spray like a beam: it ends at the wall and wears it down (healing doesn't).
    const [wallD, wk] = clipRay(w, x, y, dx, dy, range, b.team[src]);
    if (wk >= 0 && !spec.heal) batterWall(w, wk, wallDamage(w, wk, spec.counts, 0, rate, true), spec.counts[EL.fire - 1], x + dx * wallD, y + dy * wallD, disruptOf(spec.counts, 0, rate, true), src, magicOf(spec.counts, 0, rate, true));
    setEnd(x + dx * wallD, y + dy * wallD);
    touchLights(w, spec.counts, 0, x, y, (px, py, pr) => inDrop(x, y, dx, dy, range, rb, px, py, pr) && (px - x) * dx + (py - y) * dy <= wallD, true);
    if (flames(spec)) kindle(w, x + dx * wallD * 0.8, y + dy * wallD * 0.8, 1, SPRAYED, { src });
    if (cools) coolSteamAlong(w, x, y, dx, dy, wallD);
    if (t % SPRAY_BAY === 0) {
      const wets = (wide: number) => (px: number, py: number): boolean => inDrop(x, y, dx, dy, range, rb, px, py, wide) && (px - x) * dx + (py - y) * dy <= wallD;
      castOnBay(w, spec.counts, 0, x, y, range, wets(SPRAY_WIDE), wets(0), heldHeat(SPRAY_BAY)); // (the cold store's crystal, close by, is touched only by the flame itself, not from behind its nozzle)
    }
    const [fd, fk] = spec.heal ? [0, -1] : fieldAlong(w, x, y, dx, dy, wallD, b.team[src]), pc = withCoat(w, p, fk); // beyond your coated field, the spray carries its elements
    // Falloff (combat.sprayFalloff): the nearest body takes it all, each one behind takes a share less.
    const inside: number[] = [];
    // a fixture's stream may also splash round where it lands (a defence's: what's at the foot of the wall burns, battery.ts)
    const splash = possessed(w, src) ? possession(w).splash : 0, lx = x + dx * wallD, ly = y + dy * wallD;
    for (let i = 0; i < b.kind.length; i++) {
      if (!alive(w, i) || (i === src && !mends) || passesTear(w, i, spec.counts, 0)) continue;
      const near = splash > 0 && len(b.x[i] - lx, b.y[i] - ly) <= splash + b.r[i];
      if ((near || inDrop(x, y, dx, dy, range, rb, b.x[i], b.y[i], b.r[i])) && clearTo(w, x, y, i, b.team[src])) inside.push(i);
    }
    if (COMBAT.sprayFalloff < 1) inside.sort((a, c) => len(b.x[a] - x, b.y[a] - y) - len(b.x[c] - x, b.y[c] - y) || a - c);
    let first = true; // (a friend it goes through takes nothing from those behind)
    inside.forEach((i) => {
      const share = first || (spec.counts[EL.water - 1] > 0 && !spec.counts[EL.fire - 1] && b.kind[i] === KIND.enemy && ARCHETYPES[b.arch[i]].soaksThrough) ? 1 : COMBAT.sprayFalloff;
      if (spec.heal || !throughFriend(w, src, i, spec.counts, 0, dx, dy)) first = false;
      const q = fk >= 0 && len(b.x[i] - x, b.y[i] - y) > fd ? pc : p;
      const dealt = hit(w, i, q, hitOpts(q, src, rate * share, dx, dy, COMBAT.channelStatus * DT, true), false);
      if (t % 12 === 0) hitEvent(w, i, dealt * 12, spec.look, src);
    });
    // Sprays lay nothing on the floor (walking forward into your own spray's puddle or fire is awkward): floors come from
    // Place patches. Water's and Cold's put out what burns there; Steam's (a scald) does not. why: design/2026-12-24-water-spray-puts-out-fire
    if (quenches(spec)) quenchDrop(w, src, x, y, dx, dy, range, rb, wallD);
    sweeps(w, spec, (px, py) => (px - x) * dx + (py - y) * dy <= wallD && inDrop(x, y, dx, dy, range, rb, px, py));
    return;
  }
  if (spec.shape === 'stream') {
    // The Shard stream: streamRate shards a second at one Ice, faster with each extra Ice (Ice's form curve) and each
    // shard lighter to match, timed by the channel's own clock (a turret and the Echo keep their own cadence).
    // The aim wanders over a spread that settles as you hold: a low-discrepancy walk, no rng. Each shot leaves off the
    // beat by up to half of streamJitter of the gap between shots (a hash of its number), so the beat doesn't show
    // (the first leaves at once).
    setEnd(x + dx * SHAPES.streamRange, y + dy * SHAPES.streamRange);
    // A heal's (Life + Ice) lanes and rate go by the Ice lent to it, and each shard heals the same, so more Ice heals more.
    const ice = Math.max(1, spec.sizeN);
    const grow = formCurve(EL.ice, ice, COMBAT.formScaling), rate = SHAPES.streamRate * grow;
    const fire = (shot: number): void => {
    const settle = Math.min(1, t / T(SHAPES.streamSettle));
    const spread = SHAPES.streamSpread + (SHAPES.streamSettled - SHAPES.streamSpread) * settle;
    const a = face + spread * (2 * ((shot * 0.618034) % 1) - 1);
    const scale = (COMBAT.channelRate * (spec.heal ? SHAPES.healStreamPower / SHAPES.streamRate : SHAPES.streamPower / rate));
    const full = SHAPES.missileSpeed * SHAPES.iceFlight;
    // Each shard comes down on the ground round the aim point and ends there, rather than
    // flying on and crossing over
    // each other: its landing point is the aim, scattered up to streamLandAlong u past it and streamLandAcross u across
    // it by a hash of the shot (pure, no rng; never short of the aim, so what you aim at is hit), and it steers onto that point (tickMissiles: PF.land ends it there).
    const aimD = !from && src < MAX_SEATS ? streamAimD(w, src) : from?.aimD ?? 6; // a turret: its target; the Echo: a mid-range bow
    const ax = cosTurns(a), ay = sinTurns(a);
    const along = aimD + SHAPES.streamLandAlong * shotHash(shot, 3), across = SHAPES.streamLandAcross * (2 * shotHash(shot, 4) - 1);
    const tx = x + ax * along - ay * across, ty = y + ay * along + ax * across;
    if (!SHAPES.streamArc) {
      const m = spawnMissile(w, src, p, ax, ay, 2, scale, 0, 0, from?.x, from?.y);
      if (m >= 0) {
        const mm = w.missiles;
        if (!mends) mm.lastHit[m] = src;
        if (!spec.heal) mm.pierce[m] = PIERCE_ONE;
        mm.vx[m] = ax * full; mm.vy[m] = ay * full; mm.life[m] = T(SHAPES.streamRange / full);
        mm.tx[m] = tx; mm.ty[m] = ty; mm.arcL[m] = -1; mm.flags[m] |= PF.land;
      }
      return;
    }
    // The arc: out from your side in the lane's direction (the outer lanes behind you), a float straight on, then a turn
    // of at least streamArcRadius round onto the cursor, then a race to it (tickMissiles: steerArc). The shards take
    // turns across 2, 4 or 6 lanes by the Ice in the spell.
    const lane = streamLane(ice, streamLaneOf(ice, shot), aimD), { out, radius } = lane, turn = lane.turn + SHAPES.streamArcJitter * (2 * shotHash(shot, 2) - 1);
    const hx = ax * cosTurns(turn) - ay * sinTurns(turn), hy = ax * sinTurns(turn) + ay * cosTurns(turn);
    const m = spawnMissile(w, src, p, hx, hy, 2, scale, 0, 0, from?.x, from?.y);
    if (m >= 0) {
      const mm = w.missiles, v0 = full * SHAPES.streamArcStart;
      if (!mends) mm.lastHit[m] = src;
      if (!spec.heal) mm.pierce[m] = PIERCE_ONE;
      mm.tx[m] = tx; mm.ty[m] = ty; mm.arcL[m] = out; mm.arcR[m] = arcRadius(mm.x[m], mm.y[m], hx, hy, tx, ty, out, radius);
      mm.flags[m] |= PF.arc | PF.land; mm.life[m] = T(SHAPES.streamRange / full + 2); // the float and the turn (behind you, for the outer lanes)
      mm.vx[m] = hx * v0; mm.vy[m] = hy * v0;
    }
    };
    const lo = ((t - 1) * rate) / 60, hi = (t * rate) / 60, J = Math.min(0.9, SHAPES.streamJitter);
    for (let shot = Math.max(0, Math.floor(hi) - 1); shot <= Math.floor(hi) + 1; shot++) {
      const at = shot + (shot ? J * (shotHash(shot, 1) - 0.5) : 0);
      if (at > lo && at <= hi) fire(shot);
    }
    return;
  }
  if (spec.shape === 'arc') {
    if (s.chanTimer[src] > 0) { s.chanTimer[src]--; return; }
    s.chanTimer[src] = T(SHAPES.arcInterval);
    chain(w, src, spec, face, spec.heal ? SHAPES.chainHealPower : SHAPES.arcPower); // the arc aims itself and chains, so each zap is weaker than an aimed beam's tick
  }
}
