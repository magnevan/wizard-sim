/**
 * The hedge boar. It keeps a run-up away from you, paws the ground with its head down while it marks a straight line (enemies.ts
 * markCharge), and runs that line to its end: whoever is on it is thrown aside, and thorns come up behind it.
 *
 * The thorns are living hedges nobody cast (thorns.ts, WALL.rock with Life in it, owner WILD), so everything that is true of those
 * is true here: nobody walks through, they stop shots, and Fire opens them. Unlike a ring's they wither: the tick they do is in
 * `walls.bit`, which such a hedge has no other use for, and is how the two are told apart. A run tears open whatever hedge is in its way.
 *
 * None come up in water, on burning ground, where a body stands, or behind a boar that is on fire. Rock stops it: the room's own, a
 * wall somebody raised, or a wizard under the Earth aura. It hurts itself and stands there dazed. A force field stops it
 * without that, and pays for it as for any blow.
 *
 * On the boar: slamX, slamY is where the next stretch of thorns starts. why: design/2026-12-29-a-boar-that-draws-a-line
 */
import { ARCHETYPES } from './archetypes';
import { bulldozes } from './auras';
import { keepOut } from './body-ticks';
import { WALL } from './compile';
import { BODY, T } from './config';
import { EL, N_EL } from './elements';
import { len } from './geom';
import { HIT_KIND, addKnock, chillSlowOf } from './hit';
import { cellAt } from './surfaces';
import { wadePace } from './wade';
import { batterWall } from './wallblow';
import { terrainAlong } from './terrain';
import { clipRay, damageWall, isField, rayHitsSeg, segDist } from './walls';
import { EV, KIND, MAX_WALLS, SLAMS, SURF, TEAM, WILD, alive, isApart, sweep, sweptBy, type World } from './world';

export const BOAR = {
  /** A stretch of thorns: u long, what it can take (Fire counts STRUCT.hedgeBurn times), s it stands, and u from its line that a body keeps it from coming up. */
  piece: 2.4, hp: 45, stands: 11, room: 0.7,
  /** The most stretches there are at once; past that the oldest wither. */
  most: 40,
  /** Run into rock: s dazed, the share of its health it costs, u/s it is thrown back, and × its charge's damage that a raised wall takes. */
  dazed: 2.6, hurts: 0.2, back: 6, breaks: 2.5,
} as const;

/** Is wall k thorns that a boar left? */
export const boarThorns = (w: World, k: number): boolean => { const wl = w.walls; return wl.type[k] === WALL.rock && wl.owner[k] === WILD && wl.bit[k] > 0; };
/** Is it any hedge that nobody cast? */
const wild = (w: World, k: number): boolean => k < MAX_WALLS && w.walls.type[k] === WALL.rock && w.walls.owner[k] === WILD;

/** Can nothing grow at (x, y): water, wadable or spilt, ice on it, or fire? */
function barren(w: World, x: number, y: number): boolean {
  const c = cellAt(w, x, y);
  return c < 0 || (w.terrain.depth.length > 0 && w.terrain.depth[c] > 0) || (w.surf.kind[c] !== SURF.none && w.surf.life[c] > 0);
}

/** Is the way from (ax, ay) to (bx, by) free of rock, a boar's way being also through hedges? */
export function boarsWay(w: World, i: number, ax: number, ay: number, bx: number, by: number): boolean {
  const d = len(bx - ax, by - ay);
  if (d < 1e-6) return true;
  const ux = (bx - ax) / d, uy = (by - ay) / d, wl = w.walls;
  const hit = clipRay(w, ax, ay, ux, uy, d, w.bodies.team[i], true)[1];
  if (hit < 0) return true;
  if (!wild(w, hit)) return false;
  // past the hedge there may be rock: ask about the room's, and about every wall that isn't one
  const tr = w.terrain, meets = (s: { x1: Float64Array; y1: Float64Array; x2: Float64Array; y2: Float64Array }, k: number): boolean => { const t = rayHitsSeg(ax, ay, ux, uy, s.x1[k], s.y1[k], s.x2[k], s.y2[k]); return t >= 0 && t < d; };
  for (let k = 0; k < MAX_WALLS; k++) if (wl.type[k] && !wild(w, k) && meets(wl, k)) return false;
  for (let q = 0, n = terrainAlong(tr, ax, ay, bx, by, 0); q < n; q++) if (meets(tr, tr.out[q])) return false;
  return true;
}

/** Thorns between two points, unless something keeps them from growing there. */
function growThorns(w: World, x1: number, y1: number, x2: number, y2: number): void {
  const b = w.bodies, wl = w.walls, mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  if (barren(w, x1, y1) || barren(w, mx, my) || barren(w, x2, y2) || w.mode.thornsMay?.(w, x1, y1, x2, y2) === false) return;
  for (let i = 0; i < b.kind.length; i++) if (b.kind[i] !== KIND.none && alive(w, i) && segDist(b.x[i], b.y[i], x1, y1, x2, y2)[0] < b.r[i] + BOAR.room / 2) return;
  let free = -1, n = 0, oldest = -1;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (boarThorns(w, k)) { n++; if (oldest < 0 || wl.bit[k] < wl.bit[oldest]) oldest = k; } else if (free < 0 && !wl.type[k] && !(wl.charge[k] > 0)) free = k;
  }
  const k = n >= BOAR.most ? oldest : free;
  if (k < 0) return;
  wl.type[k] = WALL.rock; wl.owner[k] = WILD; wl.x1[k] = x1; wl.y1[k] = y1; wl.x2[k] = x2; wl.y2[k] = y2;
  wl.hp[k] = wl.maxHp[k] = BOAR.hp; wl.born[k] = w.clock[0]; wl.charge[k] = 0; wl.bit[k] = w.clock[0] + T(BOAR.stands);
  wl.els.fill(0, k * N_EL, (k + 1) * N_EL); wl.els[k * N_EL + EL.earth - 1] = wl.els[k * N_EL + EL.life - 1] = 1;
}

/** Every tick: thorns that have stood long enough wither. */
export function tickBoarThorns(w: World): void {
  const wl = w.walls, c = w.clock[0];
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!boarThorns(w, k) || c < wl.bit[k]) continue;
    w.events.push({ tick: c, kind: 'burst', who: WILD, x: (wl.x1[k] + wl.x2[k]) / 2, y: (wl.y1[k] + wl.y2[k]) / 2, amount: 0.5, look: EL.earth, ev: EV.wallExpired });
    wl.type[k] = WALL.none;
  }
}

/** How many stretches stand now. */
export function countThorns(w: World): number { let n = 0; for (let k = 0; k < MAX_WALLS; k++) if (boarThorns(w, k)) n++; return n; }
/** Those that `goes` picks wither at once. */
export function witherThorns(w: World, goes: (x1: number, y1: number, x2: number, y2: number) => boolean): void {
  const wl = w.walls;
  for (let k = 0; k < MAX_WALLS; k++) if (boarThorns(w, k) && goes(wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k])) wl.bit[k] = Math.min(wl.bit[k], w.clock[0] + 1);
}

/** All of them at once, without a sound: a fight is set out afresh. */
export function clearBoarThorns(w: World): void {
  for (let k = 0; k < MAX_WALLS; k++) if (boarThorns(w, k)) w.walls.type[k] = WALL.none;
}

type Strike = (w: World, src: number, t: number, dmg: number, knock: number, dx: number, dy: number) => void;

/** Boar i has run head first into something as hard as it is: it is hurt, thrown back and stands there dazed. */
function crash(w: World, i: number, ux: number, uy: number, on: number): true {
  const b = w.bodies, hurt = b.maxHp[i] * BOAR.hurts;
  addKnock(w, i, -ux, -uy, BOAR.back);
  b.stun[i] = Math.max(b.stun[i], T(BOAR.dazed));
  b.slamBy[i * SLAMS] = i; b.slamAt[i * SLAMS] = w.clock[0];
  b.hp[i] -= hurt; b.lastHit[i] = w.clock[0]; b.lastEl[i] = EL.earth; b.lastMix[i] = 0; b.lastKind[i] = HIT_KIND.melee; b.lastDX[i] = -ux; b.lastDY[i] = -uy;
  w.events.push({ tick: w.clock[0], kind: 'hit', who: i, x: b.x[i], y: b.y[i], amount: hurt, look: EL.earth });
  w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.crash, who: i, src: on, x: b.x[i] + ux * b.r[i], y: b.y[i] + uy * b.r[i] });
  return true;
}

/** One tick of boar i's run down its line. True once it is over. */
export function runBoar(w: World, i: number, strike: Strike): boolean {
  const b = w.bodies, a = ARCHETYPES[b.arch[i]], c = a.charge!, dx = b.lockX[i] - b.x[i], dy = b.lockY[i] - b.y[i], d = len(dx, dy);
  if (b.aiT[i] <= 1) { b.slamX[i] = b.x[i]; b.slamY[i] = b.y[i]; }
  if (b.root[i] > 0 || d <= 0.1) return true;
  const ux = dx / d, uy = dy / d, step = Math.min(d, (c.speed * b.speedMult[i] * BODY.pace * (1 - chillSlowOf(b.chill[i])) * wadePace(w, i)) / 60);
  // what is in front of its head; hedges give way to it
  for (let tries = 0; tries < 8; tries++) {
    const [free, k] = clipRay(w, b.x[i], b.y[i], ux, uy, b.r[i] + step + 0.05, b.team[i]);
    if (k < 0 || free > b.r[i] + step + 0.05) break;
    if (wild(w, k)) { damageWall(w, k, w.walls.hp[k], 0, b.x[i], b.y[i]); continue; }
    if (k < MAX_WALLS && isField(w, k)) { batterWall(w, k, c.damage * b.dmgMult[i], 0, b.x[i], b.y[i], 0, i, 0); addKnock(w, i, -ux, -uy, BOAR.back); return true; }
    if (k < MAX_WALLS) damageWall(w, k, c.damage * b.dmgMult[i] * BOAR.breaks, 0, b.x[i], b.y[i], 0, 0, i);
    return crash(w, i, ux, uy, -1);
  }
  for (let k = 0; k < MAX_WALLS; k++) if (wild(w, k) && segDist(b.x[i] + ux * step, b.y[i] + uy * step, w.walls.x1[k], w.walls.y1[k], w.walls.x2[k], w.walls.y2[k])[0] < b.r[i] + 0.25 && ahead(w, k, i, ux, uy)) damageWall(w, k, w.walls.hp[k], 0, b.x[i], b.y[i]);
  b.x[i] += ux * step; b.y[i] += uy * step;
  const began = w.clock[0] - b.aiT[i];
  for (let s = 0; s < b.kind.length; s++) {
    if (b.team[s] !== TEAM.players || !alive(w, s) || b.downed[s] || isApart(w, s) || sweptBy(w, s, i, began)) continue;
    const ox = b.x[s] - b.x[i], oy = b.y[s] - b.y[i];
    if (len(ox, oy) > b.r[i] + keepOut(w, s) + 0.2) continue;
    if (bulldozes(w, s)) return crash(w, i, ux, uy, s);
    sweep(w, s, i, began);
    // thrown out of the way, to the side they stood on
    const side = ox * -uy + oy * ux >= 0 ? 1 : -1, kx = ux * 0.5 - uy * side, ky = uy * 0.5 + ux * side, kl = len(kx, ky);
    strike(w, i, s, c.damage * b.dmgMult[i], a.knockback, kx / kl, ky / kl);
  }
  // the thorns come up a length behind it
  const lx = b.x[i] - b.slamX[i], ly = b.y[i] - b.slamY[i], l = len(lx, ly);
  if (l >= BOAR.piece + b.r[i] + 0.6) {
    const ex = b.slamX[i] + (lx / l) * BOAR.piece, ey = b.slamY[i] + (ly / l) * BOAR.piece;
    if (!b.burn[i]) growThorns(w, b.slamX[i], b.slamY[i], ex, ey);
    b.slamX[i] = ex; b.slamY[i] = ey;
  }
  return b.aiT[i] >= T(c.time / BODY.pace);
}
/** Is some of hedge k still in front of boar i? (Its own line starts right behind it.) */
function ahead(w: World, k: number, i: number, ux: number, uy: number): boolean {
  const b = w.bodies, wl = w.walls, along = (x: number, y: number): number => (x - b.x[i]) * ux + (y - b.y[i]) * uy;
  return Math.max(along(wl.x1[k], wl.y1[k]), along(wl.x2[k], wl.y2[k])) > 0;
}
