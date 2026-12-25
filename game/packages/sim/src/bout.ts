/**
 * The sergeant in the guards' yard: her body, who counts as being at her lesson, and how a blow of hers and a hop meet.
 * What she does with them is yard-lesson.ts. All of it lives in w.bout and her body, and runs inside step().
 * why: code/2026-12-22-four-steps-in-the-yard
 */
import { ARCH } from './archetypes';
import { T } from './config';
import { drumAt } from './drum';
import { EL } from './elements';
import { len } from './geom';
import type { PlayerInput } from './input';
import { addKnock } from './hit';
import { spawnEnemy } from './spawn';
import { atan2Turns } from './trig';
import { EV, KIND, MAX_SEATS, hopSafe, type Bout, type World } from './world';

export const BOUT = {
  /** u: the yard's floor reaches this far from the drum's middle. */
  floorR: 14,
  /** s: a wizard counts if on the floor this recently, and with input this recently. */
  floorFor: 15, inputFor: 30,
  /** s the maul takes to fall, in which a hop beats it, and u it reaches from her. */
  swing: 0.6, reach: 4.5,
  /** hp a swing takes, never the last, and the shove away from her (u/s). */
  dmg: 4, knock: 26,
  /** s a blow that rang off her shows. */
  glance: 0.25,
} as const;

/** What she is doing (yard-lesson.ts says when). */
export const BOUT_PHASE = { wait: 0, spin: 1, raise: 2, swing: 3, lean: 4, lower: 5 } as const;
/** w.bout.state slots. */
export const BS = {
  phase: 0,
  /** Ticks in this phase, and how long it lasts (the timed ones). */
  t: 1, dur: 2,
  /** Her body's slot, or -1: not laid yet, or gone to the battery. */
  her: 3,
  /** 1 once she has shown the Sweep. */
  shown: 4,
  /** Ticks she has held off: for room to spin, or with the maul up and nobody under it. */
  held: 5,
  /** Ticks left of a glance. */
  glanceT: 6,
  /** What the old soldier is doing (BRAM) and for how many ticks. */
  bram: 7, bramT: 8,
  /** Ticks since the first wizard at it made a blade, struck a goblin, hopped her blows (0: nobody yet): yard-lesson.ts stepOver. */
  firstBlade: 9, firstStrike: 10, firstHop: 11,
} as const;
const BS_LEN = 12;
/** w.bout.seat bits. */
export const BOUT_SEAT = {
  /** Seen in this seat. */
  in: 1,
  /** Has been asked for a rune, or found one: their keys panel shows (yard-lesson.ts unasked). */
  asked: 2,
  /** She has raised the maul at them before. */
  swung: 4,
  /** Has hopped a blow of hers, and a second. */
  once: 8, twice: 16,
  /** Has hopped while the maul fell: it misses them. */
  dodged: 32,
  /** Was under the maul as it began to fall, so a hop that took them clear counts. */
  under: 64,
} as const;

export function newBout(): Bout {
  const state = new Int32Array(BS_LEN);
  state[BS.her] = -1;
  return { state, seat: new Uint8Array(MAX_SEATS), idleT: new Int32Array(MAX_SEATS), offT: new Int32Array(MAX_SEATS), at: new Float64Array(2) };
}

/** Her body at (x, y), once the drum is laid. */
export function layHer(w: World, x: number, y: number): void {
  w.bout!.state[BS.her] = spawnEnemy(w, ARCH.sergeant, x, y, { face: 0.6 });
}

/** Is wizard i on the floor now. */
export const onFloor = (w: World, i: number): boolean => {
  const [cx, cy] = drumAt(w);
  return w.bodies.kind[i] === KIND.wizard && len(w.bodies.x[i] - cx, w.bodies.y[i] - cy) <= BOUT.floorR;
};
/** Has seat i been on the floor lately. */
export const boutHere = (w: World, i: number): boolean => !!(w.bout!.seat[i] & BOUT_SEAT.in) && w.bout!.offT[i] <= T(BOUT.floorFor);
/** Does the lesson count seat i: on the floor and with input, both lately. */
export const boutCounts = (w: World, i: number): boolean => boutHere(w, i) && w.bout!.idleT[i] <= T(BOUT.inputFor);

/** The mode's press: who is still at the keys (the sim sees inputs nowhere else). A mouse only moved is not input. */
export function boutPress(w: World, inputs: readonly PlayerInput[]): void {
  const bt = w.bout!;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i]) { bt.seat[i] = 0; continue; }
    if (!(bt.seat[i] & BOUT_SEAT.in)) { bt.seat[i] |= BOUT_SEAT.in; bt.idleT[i] = 0; bt.offT[i] = T(BOUT.floorFor) + 1; }
    const p = inputs[i];
    if (p && (p.buttons || p.press0 || p.press1 || p.moveX || p.moveY)) bt.idleT[i] = 0;
    else bt.idleT[i]++;
  }
}

/** Does a hop pressed now beat the maul: while it falls. */
export const hopNow = (w: World): boolean => w.bout!.state[BS.phase] === BOUT_PHASE.swing;
export const dodged = (w: World, i: number): boolean => hopSafe(w, i) || !!(w.bout!.seat[i] & BOUT_SEAT.dodged);

export function go(w: World, phase: number, seconds = 0): void {
  const bt = w.bout!, st = bt.state;
  if (phase === BOUT_PHASE.raise) for (let i = 0; i < MAX_SEATS; i++) bt.seat[i] &= ~BOUT_SEAT.dodged;
  st[BS.phase] = phase; st[BS.t] = 0; st[BS.dur] = T(seconds);
}

export const faceHer = (w: World, x: number, y: number): void => {
  const b = w.bodies, her = w.bout!.state[BS.her];
  if (len(x - b.x[her], y - b.y[her]) > 1e-6) b.face[her] = atan2Turns(y - b.y[her], x - b.x[her]);
};

/** A swing meets wizard i: it shoves them back from her, and costs a little. */
export function meet(w: World, i: number): void {
  const b = w.bodies, her = w.bout!.state[BS.her], dx = b.x[i] - b.x[her], dy = b.y[i] - b.y[her], d = len(dx, dy);
  b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
  if (d > 1e-6) addKnock(w, i, dx / d, dy / d, BOUT.knock);
  b.hp[i] = Math.max(1, b.hp[i] - BOUT.dmg); b.lastHit[i] = w.clock[0];
  w.events.push({ tick: w.clock[0], kind: 'hit', who: i, src: -1, x: b.x[i], y: b.y[i], amount: BOUT.dmg, look: EL.earth });
}

/** Each tick, before the lesson and the drum: how long since each seat was on the floor. */
export function boutPresence(w: World): void {
  const bt = w.bout!;
  for (let i = 0; i < MAX_SEATS; i++) if (bt.seat[i] & BOUT_SEAT.in) bt.offT[i] = onFloor(w, i) ? 0 : bt.offT[i] + 1;
}

/** Each tick: nothing hurts or moves her, and her glance runs out. */
export function steady(w: World): void {
  const st = w.bout!.state, b = w.bodies, her = st[BS.her];
  b.hp[her] = b.maxHp[her];
  b.vx[her] = b.vy[her] = b.kx[her] = b.ky[her] = 0;
  if (st[BS.glanceT] > 0) st[BS.glanceT]--;
}

/** Each tick: a hop under way while a press beats the blow she is in answers it. */
export function markHops(w: World): void {
  if (hopNow(w)) for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && w.seats.hopT[i] > 0) w.bout!.seat[i] |= BOUT_SEAT.dodged;
}

/** The blow rang off her: grey ring, no harm. */
export function glance(w: World, src: number): void {
  const st = w.bout!.state, her = st[BS.her];
  st[BS.glanceT] = T(BOUT.glance);
  w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.boutRing, who: src, x: w.bodies.x[her], y: w.bodies.y[her] });
}
