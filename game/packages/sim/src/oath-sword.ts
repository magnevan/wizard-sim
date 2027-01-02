/**
 * How King Sverre fights (oath-king.ts), one thing at a time, by where the wizards are:
 *
 * - `over`: somebody stands close before his ring, or in it before him. He brings his sword down over the doors, after a wind-up.
 * - `round`: somebody is inside his ring. He drops what he was doing and swings all the way round before him, sooner and harder.
 * - `hands`: everybody is well away. A short blast on his horn, and the chalk cracks under each of them; a second later bony hands come
 *   up there and hold whoever hasn't moved. Moving off by any means lets go, and nothing holds a Bulldozer.
 * - `cut`, `back`, `cleave`: his ring is broken. He comes for the nearest himself, with two blows and a third that is heavier.
 *
 * He turns with whoever he means to hit until shortly before a blow falls (`sets`), so stepping aside then is what saves you. A cast wall
 * takes the blow for whoever is behind it, and is gone. why: design/2026-12-29-doors-the-dead-carry
 */
import { bulldozes } from './auras';
import { solidWall } from './compile';
import { BODY, T } from './config';
import { FORM, formNow, heaveOver, insideRing, ringR } from './doors';
import { EL } from './elements';
import { strike } from './enemies';
import { angleDiff, inCone, len } from './geom';
import { chillSlowOf } from './hit';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { isField, rayHitsSeg, segLen } from './walls';
import { AI, EV, KIND, MAX_SEATS, MAX_WALLS, TERRAIN, type World } from './world';

export interface Move { /** s of wind-up, and s after the blow. */ winds: number; after: number; /** u from his middle, and turns to either side. */ reach: number; half: number; hurts: number; /** u/s. */ throws: number }
export const SWORD = {
  over: { winds: 0.95, after: 0.6, reach: 4.6, half: 0.1, hurts: 22, throws: 9 },
  round: { winds: 0.85, after: 0.45, reach: 4.2, half: 0.31, hurts: 30, throws: 9 },
  cut: { winds: 0.6, after: 0.25, reach: 3.3, half: 0.16, hurts: 15, throws: 4 },
  back: { winds: 0.5, after: 0.3, reach: 3.3, half: 0.16, hurts: 15, throws: 4 },
  cleave: { winds: 0.85, after: 0.8, reach: 3.7, half: 0.085, hurts: 26, throws: 9 },
  /** s before a blow falls that he no longer turns with whoever he means it for, and turns a second that he turns till then. */
  sets: 0.3, turns: 0.9,
  /** s between two blows over the doors, between two all round, and after a cleave; and s that somebody is inside before he turns on them. */
  rests: 1.5, again: 0.5, breath: 0.7, sees: 0.12,
  /** u/s: in his ring, at somebody inside it, and after somebody once it is broken; and u he keeps between himself and them. */
  walks: 2, turnsOn: 3, comes: 3.6, keeps: 0.5,
  /** u he keeps from the ring's own line, so that nobody is ever caught between him and a door. */
  clear: 2.3,
} as const satisfies Record<string, Move | number>;
export const HANDS = {
  /** s of the blast, s into it that the ground cracks, s from then until they burst up, s they hold on, and s they are seen. */
  blast: 1, cracks: 0.4, bursts: 1.05, holds: 1, stays: 1.3,
  /** u round the spot, damage, and u that whoever is held has to be moved for them to let go. */
  r: 1.15, hurts: 14, slips: 0.6,
  /** s until the first after he sets out, and s between two; u past his doors that is far off. */
  first: 4, rests: 7, far: 2.2,
} as const;
/** The size of the ring he keeps to while he has none, round the middle of the hollow. */
const NO_RING = 8;
export const MOVE = { none: 0, over: 1, round: 2, cut: 3, back: 4, cleave: 5, hands: 6 } as const;
const MOVES: readonly (Move | null)[] = [null, SWORD.over, SWORD.round, SWORD.cut, SWORD.back, SWORD.cleave, null];

const K = { move: 0, t: 1, rest: 2, next: 3, inside: 4, hands: 5, seat: 6, size: 14 } as const, KA = { x: 0, y: 1, face: 2, seat: 3, size: 11 } as const;
/** `sword`: the slots above, then two a seat: ticks since the ground cracked under it, and ticks the hands hold on yet. `swordAt`: where he stands from his ring's middle and the way he looks, then where each seat's hands are. */
export interface Sword { sword: Int32Array; swordAt: Float64Array }
export const newSword = (): Sword => ({ sword: new Int32Array(K.size), swordAt: new Float64Array(KA.size) });

export interface HandsNow { x: number; y: number; /** s since the ground cracked. */ t: number; holds: boolean }
export interface KingNow { /** u from his ring's middle. */ x: number; y: number; move: number; /** s into it. */ t: number; how: Move | null; /** The blow fell on this tick. */ struck: boolean; hands: readonly HandsNow[] }
export function kingNow(w: World): KingNow | null {
  if (!w.oath) return null;
  const { sword: n, swordAt: at } = w.oath, how = MOVES[n[K.move]], hands: HandsNow[] = [];
  for (let s = 0; s < MAX_SEATS; s++) { const t = n[K.seat + s * 2]; if (t) hands.push({ x: at[KA.seat + s * 2], y: at[KA.seat + s * 2 + 1], t: t / 60, holds: n[K.seat + s * 2 + 1] > 0 }); }
  return { x: at[KA.x], y: at[KA.y], move: n[K.move], t: n[K.t] / 60, how, struck: !!how && n[K.t] === T(how.winds), hands };
}

const up = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard && !w.bodies.downed[s];
function begin(w: World, king: number, move: number): void { const n = w.oath!.sword, b = w.bodies; n[K.move] = move; n[K.t] = 0; b.ai[king] = MOVES[move] ? AI.windup : AI.approach; b.aiT[king] = 0; }
/** He lets be what he was doing, and rests `s`. */
export function kingStops(w: World, king: number, s: number): void { const n = w.oath!.sword; if (n[K.move]) begin(w, king, MOVE.none); n[K.rest] = Math.max(n[K.rest], T(s)); }
/** Nothing is left of his fight: no blow begun, and the hands let go of whoever they hold. */
export function kingDone(w: World): void { const { sword: n, swordAt: at } = w.oath!; for (let s = 0; s < MAX_SEATS; s++) if (n[K.seat + s * 2 + 1]) w.bodies.root[s] = 0; n.fill(0); at.fill(0); }
/** He stands in the middle of his ring, looking `face`, with nothing begun. */
export function kingWaits(w: World, face: number): void { const { sword: n, swordAt: at } = w.oath!; kingDone(w); at[KA.face] = face; n[K.hands] = T(HANDS.first); }
/** He looks `face`, whatever else he did. */
export function kingFaces(w: World, face: number): void { w.oath!.swordAt[KA.face] = face; }
/** His ring closes round him where he is: its middle is `x, y` from where it was. */
export function kingShifts(w: World, x: number, y: number): void { const at = w.oath!.swordAt; at[KA.x] -= x; at[KA.y] -= y; }

/** The cast wall between (x, y) and (x2, y2), or -1. */
export function wallBetween(w: World, x: number, y: number, x2: number, y2: number): number {
  const wl = w.walls, dx = x2 - x, dy = y2 - y, l = len(dx, dy);
  if (l < 1e-6) return -1;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!solidWall(wl.type[k]) && !isField(w, k)) continue;
    const t = rayHitsSeg(x, y, dx / l, dy / l, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
    if (t >= 0 && t <= l) return k;
  }
  return -1;
}
export function blow(w: World, king: number, how: Move, face: number): void {
  const b = w.bodies, x = b.x[king], y = b.y[king], c = cosTurns(face), s = sinTurns(face), met: number[] = [];
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!up(w, i) || !inCone(x, y, face, how.half, how.reach, b.x[i], b.y[i], b.r[i])) continue;
    const k = wallBetween(w, x, y, b.x[i], b.y[i]);
    if (k >= 0) { if (!met.includes(k)) met.push(k); continue; }
    const dx = b.x[i] - x, dy = b.y[i] - y, l = len(dx, dy) || 1;
    strike(w, king, i, how.hurts, how.throws, l > 0.1 ? dx / l : c, l > 0.1 ? dy / l : s);
  }
  for (const k of met) heaveOver(w, k); // (after them all: a wall takes the blow for everybody behind it)
  w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: x + c * how.reach * 0.7, y: y + s * how.reach * 0.7, amount: 0.7 + how.hurts / 40, look: EL.earth });
}

/** The hands that are on their way or out, and those they hold. */
function tickHands(w: World, king: number): void {
  const { sword: n, swordAt: at } = w.oath!, b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) {
    const q = K.seat + s * 2, x = at[KA.seat + s * 2], y = at[KA.seat + s * 2 + 1];
    if (!n[q]) continue;
    if (++n[q] === T(HANDS.bursts)) {
      w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x, y, amount: 1, look: EL.earth });
      if (up(w, s) && king >= 0 && len(b.x[s] - x, b.y[s] - y) < HANDS.r + b.r[s] * 0.5) {
        const was = b.hp[s];
        strike(w, king, s, HANDS.hurts, 0, 0, 1);
        if (b.hp[s] < was && !bulldozes(w, s)) { n[q + 1] = b.root[s] = T(HANDS.holds); at[KA.seat + s * 2] = b.x[s]; at[KA.seat + s * 2 + 1] = b.y[s]; }
      }
    }
    if (n[q + 1]) {
      // (blinked, thrown or walked off with: they have lost hold)
      if (!up(w, s) || bulldozes(w, s) || len(b.x[s] - x, b.y[s] - y) > HANDS.slips) { if (n[q] !== T(HANDS.bursts)) n[q + 1] = b.root[s] = 0; }
      else n[q + 1]--;
    }
    if (n[q] >= T(HANDS.bursts + HANDS.stays)) n[q] = n[q + 1] = 0;
  }
}

/**
 * Once a tick, with his ring where it now is. `loose`: it is broken, and he goes where he likes, no further than `far` u from (mx, my); from further off he goes back there at a run.
 * `near`: u from his ring's middle that he keeps within, back to there at a walk. `rests`: he is thrown about, reels, or walks out for good. `calls`: he may call the hands.
 */
export function kingFights(w: World, king: number, o: { loose: boolean; rests: boolean; calls: boolean; near: number; mx: number; my: number; far: number }): void {
  const { sword: n, swordAt: at } = w.oath!, b = w.bodies, f = formNow(w, FORM.ring) ?? { x: o.mx, y: o.my, n: NO_RING }, held = b.stun[king] > 0 || b.frozen[king] > 0 || b.down[king] > 0;
  tickHands(w, king);
  if (o.loose) { at[KA.x] = b.x[king] - f.x; at[KA.y] = b.y[king] - f.y; } // (loose, the rock and the barrow stop him like anybody)
  let x = f.x + at[KA.x], y = f.y + at[KA.y], inside = false, who = -1, near = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) inside ||= !o.loose && insideRing(w, s);
  for (let s = 0; s < MAX_SEATS; s++) if (up(w, s) && (!inside || insideRing(w, s))) { const d = len(b.x[s] - x, b.y[s] - y) - b.r[s]; if (d < near) { near = d; who = s; } }
  n[K.inside] = inside ? n[K.inside] + 1 : 0;
  if (n[K.rest]) n[K.rest]--;
  if (n[K.hands] && o.calls) n[K.hands]--;
  if (held || o.rests) kingStops(w, king, 0.2);
  else if (who >= 0) {
    const tx = b.x[who] - x, ty = b.y[who] - y, l = len(tx, ty) || 1, aim = atan2Turns(ty, tx), move = n[K.move], how = MOVES[move];
    // whoever comes in: he drops everything else for them
    if (n[K.inside] === T(SWORD.sees) && move !== MOVE.round) { begin(w, king, MOVE.round); n[K.rest] = 0; }
    else if (!move && !n[K.rest]) {
      if (o.loose) { if (near < SWORD.cut.reach - 0.6) begin(w, king, n[K.next] ? MOVE.cleave : MOVE.cut); }
      else if (inside) { if (n[K.inside] > T(SWORD.sees)) begin(w, king, MOVE.round); }
      else if (near < SWORD.over.reach - 0.3 && Math.abs(angleDiff(aim, at[KA.face])) < 0.12) begin(w, king, MOVE.over);
      else if (o.calls && !n[K.hands] && near >= SWORD.over.reach) { begin(w, king, MOVE.hands); w.events.push({ tick: w.clock[0], kind: 'note', who: king, x, y, ev: EV.kingCalls }); }
    }
    // he turns to them, until a blow is about to fall
    const sets = how && n[K.t] >= T(how.winds - SWORD.sets), after = how && n[K.t] >= T(how.winds);
    if (!sets) { const d = angleDiff(aim, at[KA.face]), most = (SWORD.turns * BODY.pace) / 60; at[KA.face] += Math.max(-most, Math.min(most, d)); at[KA.face] -= Math.floor(at[KA.face]); }
    // and goes to them, in his ring no further than its clear ground
    if (!n[K.move] || (o.loose && how && !sets && !after)) {
      const u = Math.min(((o.loose ? SWORD.comes : inside ? SWORD.turnsOn : SWORD.walks) * BODY.pace / 60) * (n[K.move] ? 0.5 : 1) * (1 - chillSlowOf(b.chill[king])), Math.max(0, l - b.r[king] - b.r[who] - SWORD.keeps));
      const nx = x + (tx / l) * u, ny = y + (ty / l) * u, k = u > 1e-6 ? wallBetween(w, x, y, nx + (tx / l) * b.r[king], ny + (ty / l) * b.r[king]) : -1;
      if (k < 0) { x = nx; y = ny; } else if (!n[K.move] && !n[K.rest]) begin(w, king, o.loose ? MOVE.cut : MOVE.over);
    }
  }
  const move = n[K.move], how = MOVES[move];
  if (move) { n[K.t]++; b.aiT[king]++; }
  if (how && n[K.t] === T(how.winds)) { blow(w, king, how, at[KA.face]); w.bodies.ai[king] = AI.cooldown; b.aiT[king] = 0; }
  else if (how && n[K.t] >= T(how.winds + how.after)) {
    n[K.next] = move === MOVE.back ? 1 : 0;
    begin(w, king, move === MOVE.cut ? MOVE.back : MOVE.none);
    n[K.rest] = T(move === MOVE.over ? SWORD.rests : move === MOVE.round ? SWORD.again : move === MOVE.cleave ? SWORD.breath : 0);
  } else if (move === MOVE.hands) {
    if (n[K.t] === T(HANDS.cracks)) for (let s = 0; s < MAX_SEATS; s++) if (up(w, s) && len(b.x[s] - f.x, b.y[s] - f.y) > ringR(f.n) + HANDS.far) { n[K.seat + s * 2] = 1; n[K.seat + s * 2 + 1] = 0; at[KA.seat + s * 2] = b.x[s]; at[KA.seat + s * 2 + 1] = b.y[s]; }
    if (n[K.t] >= T(HANDS.blast)) { begin(w, king, MOVE.none); n[K.hands] = T(HANDS.rests); n[K.rest] = T(0.4); }
  }
  // where he may be: in his ring, or with it broken on the hollow's floor
  const step = ((o.loose ? SWORD.comes : SWORD.walks) * BODY.pace) / 60, clear = ringR(f.n) - SWORD.clear, had = len(at[KA.x], at[KA.y]);
  const [cx, cy, most] = o.loose ? [o.mx, o.my, Math.max(o.far, len(f.x + at[KA.x] - o.mx, f.y + at[KA.y] - o.my) - step)] : [f.x, f.y, Math.min(clear, Math.max(o.near, had - step))], dx = x - cx, dy = y - cy, d = len(dx, dy);
  if (d > most) { x = cx + (dx / d) * most; y = cy + (dy / d) * most; }
  at[KA.x] = x - f.x; at[KA.y] = y - f.y;
  if (!o.loose) for (let k = 0; k < MAX_WALLS; k++) if ((solidWall(w.walls.type[k]) || isField(w, k)) && segLen(x, y, w.walls.x1[k], w.walls.y1[k], w.walls.x2[k], w.walls.y2[k]) < b.r[king]) heaveOver(w, k); // (his ring takes him along, whatever was raised in it)
  b.x[king] = x; b.y[king] = y; b.face[king] = at[KA.face];
}
