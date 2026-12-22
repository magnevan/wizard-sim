/**
 * The sergeant's bout (docs/explorations/2026-12-21-first-stage.md, "1:45 The bout"): what comes between the
 * straw and the drum breaking loose.
 *
 *   WAIT   she stands by until a pair has been felled, or BOUT.startAfter s after the first lit blade.
 *   WALK   to the nearest wizard who still has to show a Heavy.
 *   RAISE  the maul is up and she follows: walking doesn't get you out. SWING: it falls, on everyone near her. A hop
 *          pressed while it falls (or in a thrust's last moments, hopNow) avoids it, however early in that.
 *   OPEN   the maul's head is on the ground: a Heavy with the plain blade rocks her. Anything else glances off.
 *   STALK, THRUST  one quick thrust at a wizard who has landed one, at most one between swings. Hopped: open again.
 *   RECOVER  the thrust landed.
 *   KNEEL, RISE, LIFT  everyone has landed one (or a limit ran out): the drum breaks loose with the maul up.
 *   CLEAR  the drum is loose: she stands clear and can't be hit. When it is calm again the bout starts over.
 *
 * All of it lives in w.bout and her body, and runs inside step(). why: code/2026-12-22-sergeant-bout
 * The practice room has the exercise meant to replace this one, on the same state: line-bout.ts.
 */
import { ARCH } from './archetypes';
import type { Blow } from './blows';
import { T } from './config';
import { DID, DRUM, DRUM_PHASE, DS, breakLoose, drumAt, practiceDrum } from './drum';
import { EL } from './elements';
import { len } from './geom';
import type { PlayerInput } from './input';
import { spawnEnemy } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { EV, KIND, MAX_SEATS, hopSafe, type Bout, type World } from './world';

export const BOUT = {
  /** u: the yard's floor reaches this far from the drum's middle. */
  floorR: 14,
  /** u: in a world of several places a wall stands round the floor, and she keeps this near the drum's middle. */
  keepR: 12.5,
  /** s: a wizard counts if on the floor this recently, and with input this recently; with none for aimIdle she doesn't aim at them. */
  floorFor: 15, inputFor: 30, aimIdle: 10,
  /** s after the first lit blade that she starts, pair or no pair. */
  startAfter: 25,
  /** u from the drum's middle: where she stands by and stands clear (south-east, outside the ring). */
  standX: 7, standY: 8,
  /** u/s she walks and follows (a wizard walks 4.2), and u from her target she comes to before she raises. */
  walk: 5, close: 1.8,
  /**
   * s the maul is up (the first time she goes for a wizard: raiseFirst), then s it takes to fall, and u it reaches from
   * her. `swing` is also the last s of a thrust in which a hop beats it.
   */
  raise: 1.2, raiseFirst: 3.5, swing: 0.6, reach: 4.5,
  /** s the opening lasts while its target has not landed a Heavy, and after. */
  openLong: 2.8, openShort: 1.5,
  /** s from a thrust's first move to its hit, less `thrustStep` for each one that wizard has hopped, never under thrustMin. */
  thrust: 0.8, thrustStep: 0.12, thrustMin: 0.45,
  /** s at the end of a thrust in which its line no longer turns. u: its length, half its width, and how near she comes first. */
  jab: 0.15, thrustReach: 4, thrustHalf: 0.7, thrustFrom: 3,
  /** s she takes to draw back after a thrust that landed. */
  recover: 0.9,
  /** hp a swing or a thrust takes. */
  dmg: 6,
  /** s: on one knee, getting up, and the maul up before the drum breaks. */
  kneel: 2, rise: 0.7, lift: 0.9,
  /** s she spars on for a friend still on the way; s after the first finisher, and after the first lit blade, that cut her short. */
  sparFor: 30, afterFirst: 45, afterBlade: 150,
  /** s a Heavy that counted rocks her, and a blow that didn't shows. */
  rock: 0.5, glance: 0.25,
} as const;

export const BOUT_PHASE = { wait: 0, walk: 1, raise: 2, swing: 3, open: 4, stalk: 5, thrust: 6, recover: 7, kneel: 8, rise: 9, lift: 10, clear: 11,
  /** line-bout.ts only: to her place, her foot on the line, sliding back from a Heavy. */
  back: 12, tap: 13, thrown: 14 } as const;
/** w.bout.state slots. */
export const BS = {
  phase: 0,
  /** Ticks in this phase, and how long it lasts (the timed ones). */
  t: 1, dur: 2,
  /** Her body's slot. */
  her: 3,
  /** The seat she is going for, or -1. */
  target: 4,
  /** 1: she has thrust since the last swing. */
  thrusted: 5,
  /** Ticks since the first lit blade, the first finisher, and all finished with a friend on the way (0: not yet). Only while somebody is at it. */
  lit: 6, finished: 7, spar: 8,
  /** Ticks left of a rock and of a glance. */
  rockT: 9, glanceT: 10,
  /** 1: this is the line's exercise (line-bout.ts), and the slots from here on are its own. */
  line: 11,
  /** 1: she and the old soldier are showing it. */
  show: 12,
  /** Throws and taps so far (in the show: this round's). */
  throws: 13, taps: 14,
  /** Ticks since the first straw pair fell and since her first raise at a wizard (0: not yet). Only while somebody is at it. */
  felled: 15, raised: 16,
  /** Ticks left of the line that says why; 1: this raise is at somebody new to it. */
  brief: 17, fresh: 18,
  /** What the old soldier is doing (BRAM) and for how many ticks. */
  bram: 19, bramT: 20,
} as const;
const BS_LEN = 21;
/** w.bout.seat bits. */
export const BOUT_SEAT = {
  /** Seen in this seat. */
  in: 1,
  /** Has landed a clean Heavy. */
  done: 2,
  /** She has raised the maul at them before. */
  swung: 4,
  /** The hop, and the Heavy, last worked: their prompts stay away until the move fails. */
  hopOk: 8, heavyOk: 16,
  /** Has hopped while the blow she is in could be hopped (hopNow): it misses them. */
  dodged: 32,
  /** line-bout.ts: her swing met them, so they don't bar her way again until she has tapped the line or been thrown. */
  beaten: 64,
} as const;

export function newBout(): Bout {
  return {
    state: new Int32Array(BS_LEN), seat: new Uint8Array(MAX_SEATS), idleT: new Int32Array(MAX_SEATS), offT: new Int32Array(MAX_SEATS),
    hopped: new Int32Array(MAX_SEATS), aim: new Float64Array(2), at: new Float64Array(2),
  };
}

/** Her bout over where it stands, for a yard ended early: no blow, target or ring left hanging. */
export function quietBout(w: World): void {
  const st = w.bout!.state;
  st[BS.phase] = BOUT_PHASE.clear; st[BS.t] = 0; st[BS.dur] = 0; st[BS.target] = -1; st[BS.rockT] = 0; st[BS.glanceT] = 0;
}

/** Where she stands by. */
const standSpot = (w: World): [number, number] => { const [x, y] = drumAt(w); return [x + BOUT.standX, y + BOUT.standY]; };

/** Is she there, and not on her way? */
export const atStand = (w: World): boolean => { const [x, y] = standSpot(w), her = w.bout!.state[BS.her]; return len(w.bodies.x[her] - x, w.bodies.y[her] - y) < 0.2; };

/** Her body, once the drum is laid. */
export function layBout(w: World): void {
  const [x, y] = standSpot(w);
  w.bout!.state[BS.her] = spawnEnemy(w, ARCH.sergeant, x, y, { face: 0.6 });
  w.bout!.state[BS.target] = -1;
}

/** Is wizard i on the floor now. */
export const onFloor = (w: World, i: number): boolean => {
  const [cx, cy] = drumAt(w);
  return w.bodies.kind[i] === KIND.wizard && len(w.bodies.x[i] - cx, w.bodies.y[i] - cy) <= BOUT.floorR;
};
/** Has seat i been on the floor lately. */
export const boutHere = (w: World, i: number): boolean => !!(w.bout!.seat[i] & BOUT_SEAT.in) && w.bout!.offT[i] <= T(BOUT.floorFor);
/** Does the bout count seat i: on the floor and with input, both lately. */
export const boutCounts = (w: World, i: number): boolean => boutHere(w, i) && w.bout!.idleT[i] <= T(BOUT.inputFor);
/** Somebody she may swing at: counted, on the floor now, and with input lately. */
const awake = (w: World, i: number): boolean => boutCounts(w, i) && w.bout!.offT[i] === 0 && w.bout!.idleT[i] <= T(BOUT.aimIdle);

/** The mode's press: who is still at the keys (the sim sees inputs nowhere else). A mouse only moved is not input. */
export function boutPress(w: World, inputs: readonly PlayerInput[]): void {
  const bt = w.bout!;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i]) { bt.seat[i] = 0; continue; }
    if (!(bt.seat[i] & BOUT_SEAT.in)) { bt.seat[i] = BOUT_SEAT.in; bt.idleT[i] = 0; bt.offT[i] = T(BOUT.floorFor) + 1; bt.hopped[i] = 0; }
    const p = inputs[i];
    if (p && (p.buttons || p.press0 || p.press1 || p.moveX || p.moveY)) bt.idleT[i] = 0;
    else bt.idleT[i]++;
  }
}

/** Does a hop pressed now beat the blow she is in: while the maul falls, and at the end of a thrust. */
export function hopNow(w: World): boolean {
  const st = w.bout!.state, p = st[BS.phase];
  return p === BOUT_PHASE.swing || (p === BOUT_PHASE.thrust && st[BS.dur] - st[BS.t] <= T(BOUT.swing));
}
export const dodged = (w: World, i: number): boolean => hopSafe(w, i) || !!(w.bout!.seat[i] & BOUT_SEAT.dodged);

export function go(w: World, phase: number, seconds = 0): void {
  const bt = w.bout!, st = bt.state;
  if (phase === BOUT_PHASE.raise || phase === BOUT_PHASE.thrust) for (let i = 0; i < MAX_SEATS; i++) bt.seat[i] &= ~BOUT_SEAT.dodged;
  st[BS.phase] = phase; st[BS.t] = 0; st[BS.dur] = T(seconds);
}

/** The nearest awake wizard still up who passes `want`, or -1. */
function nearest(w: World, want: (i: number) => boolean): number {
  const b = w.bodies, her = w.bout!.state[BS.her];
  let best = -1, bd = Infinity;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!awake(w, i) || b.down[i] > 0 || !want(i)) continue;
    const d = len(b.x[i] - b.x[her], b.y[i] - b.y[her]);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

/** Whoever still has to show a Heavy, nearest first; with none of those, anyone. */
const swingAt = (w: World): number => { const i = nearest(w, (s) => !(w.bout!.seat[s] & BOUT_SEAT.done)); return i >= 0 ? i : nearest(w, () => true); };
/** Who is owed a thrust: the nearest who has landed one. */
const thrustAt = (w: World): number => nearest(w, (s) => !!(w.bout!.seat[s] & BOUT_SEAT.done));

export const faceHer = (w: World, x: number, y: number): void => {
  const b = w.bodies, her = w.bout!.state[BS.her];
  if (len(x - b.x[her], y - b.y[her]) > 1e-6) b.face[her] = atan2Turns(y - b.y[her], x - b.x[her]);
};

/** A step toward (x, y), to `near` u from it: round the drum, never off the floor. */
function walk(w: World, x: number, y: number, near: number): void {
  const b = w.bodies, her = w.bout!.state[BS.her], [cx, cy] = drumAt(w);
  faceHer(w, x, y);
  const dx = x - b.x[her], dy = y - b.y[her], d = len(dx, dy), step = Math.min(BOUT.walk / 60, d - near);
  if (step <= 0) return;
  let nx = b.x[her] + (dx / d) * step, ny = b.y[her] + (dy / d) * step;
  const keep = DRUM.core + b.r[her] + 0.2;
  let rx = nx - cx, ry = ny - cy, r = len(rx, ry);
  if (r < keep) { // the drum is in the way: slide round it, the shorter way
    const ox = b.x[her] - cx, oy = b.y[her] - cy, o = len(ox, oy) || 1, side = ox * (y - cy) - oy * (x - cx) < 0 ? -1 : 1;
    rx = ox / o - (side * oy / o) * (step / keep); ry = oy / o + (side * ox / o) * (step / keep); r = len(rx, ry);
    nx = cx + (rx / r) * keep; ny = cy + (ry / r) * keep;
  } else if (practiceDrum(w) && r > BOUT.floorR) { nx = cx + (rx / r) * BOUT.floorR; ny = cy + (ry / r) * BOUT.floorR; }
  b.x[her] = nx; b.y[her] = ny;
  if (!practiceDrum(w)) keepHer(w);
}

/** In a world of several places: back inside her ground, whether she walked or was pushed out of it. */
export function keepHer(w: World): void {
  const b = w.bodies, her = w.bout!.state[BS.her], [cx, cy] = drumAt(w), x = b.x[her] - cx, y = b.y[her] - cy, r = len(x, y);
  if (r > BOUT.keepR) { b.x[her] = cx + (x / r) * BOUT.keepR; b.y[her] = cy + (y / r) * BOUT.keepR; }
}

/** A swing or a thrust meets wizard i: a hop takes them past it, else they're put down for `down` s. True: it landed. */
export function meet(w: World, i: number, down: number): boolean {
  const b = w.bodies, bt = w.bout!;
  if (dodged(w, i)) return false;
  bt.seat[i] &= ~BOUT_SEAT.hopOk;
  b.hp[i] -= BOUT.dmg; b.lastHit[i] = w.clock[0];
  b.down[i] = Math.max(b.down[i], T(down));
  b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
  w.events.push({ tick: w.clock[0], kind: 'hit', who: i, src: -1, x: b.x[i], y: b.y[i], amount: BOUT.dmg, look: EL.earth });
  return true;
}

/** s her next thrust at seat i takes: quicker for each one they have hopped (w.bout.hopped). */
export const thrustTime = (w: World, i: number): number => Math.max(BOUT.thrustMin, BOUT.thrust - BOUT.thrustStep * w.bout!.hopped[i]);

/** The swing lands: everyone near. Then the maul's head is on the ground. */
function swung(w: World): void {
  const b = w.bodies, bt = w.bout!, st = bt.state, her = st[BS.her], t = st[BS.target];
  const open = t >= 0 && bt.seat[t] & BOUT_SEAT.done ? BOUT.openShort : BOUT.openLong;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (b.kind[i] !== KIND.wizard || b.down[i] > 0) continue;
    const near = len(b.x[i] - b.x[her], b.y[i] - b.y[her]) <= BOUT.reach;
    if (dodged(w, i) && (near || i === t)) bt.seat[i] |= BOUT_SEAT.hopOk;
    else if (near) meet(w, i, open);
  }
  st[BS.thrusted] = 0;
  go(w, BOUT_PHASE.open, open);
}

/** The thrust lands, on its one target only. */
function thrusted(w: World): void {
  const b = w.bodies, bt = w.bout!, st = bt.state, her = st[BS.her], t = st[BS.target];
  st[BS.thrusted] = 1;
  if (t >= 0 && b.kind[t] === KIND.wizard && !(b.down[t] > 0)) {
    const dx = b.x[t] - b.x[her], dy = b.y[t] - b.y[her], along = dx * bt.aim[0] + dy * bt.aim[1], off = Math.abs(dy * bt.aim[0] - dx * bt.aim[1]);
    if (dodged(w, t)) { bt.seat[t] |= BOUT_SEAT.hopOk; bt.hopped[t]++; go(w, BOUT_PHASE.open, BOUT.openShort); return; }
    if (along > 0 && along <= BOUT.thrustReach + b.r[t] && off <= BOUT.thrustHalf + b.r[t]) meet(w, t, BOUT.recover);
  }
  go(w, BOUT_PHASE.recover, BOUT.recover);
}

/** Everyone who counts has landed a Heavy, and nobody worth waiting for is on the way. */
function allShown(w: World): boolean {
  const bt = w.bout!;
  let counted = 0, coming = false;
  for (let i = 0; i < MAX_SEATS; i++) {
    const done = !!(bt.seat[i] & BOUT_SEAT.done);
    if (boutCounts(w, i)) { if (!done) return false; counted++; }
    else if (bt.seat[i] & BOUT_SEAT.in && !done && bt.idleT[i] <= T(BOUT.inputFor)) coming = true;
  }
  return counted > 0 && (!coming || bt.state[BS.spar] >= T(BOUT.sparFor));
}

/** Between blows: kneel if it is over, else a thrust if one is owed, else the next swing. */
function next(w: World): void {
  const st = w.bout!.state;
  if (allShown(w)) { go(w, BOUT_PHASE.kneel, BOUT.kneel); return; }
  const t = st[BS.thrusted] ? -1 : thrustAt(w);
  st[BS.target] = t;
  go(w, t >= 0 ? BOUT_PHASE.stalk : BOUT_PHASE.walk);
}

/** Each tick, before the bout and the drum: how long since each seat was on the floor. */
export function boutPresence(w: World): void {
  const bt = w.bout!;
  for (let i = 0; i < MAX_SEATS; i++) if (bt.seat[i] & BOUT_SEAT.in) bt.offT[i] = onFloor(w, i) ? 0 : bt.offT[i] + 1;
}

/** The yard's clocks, which stand still while nobody is at it. */
function clocks(w: World): void {
  const bt = w.bout!, st = bt.state;
  let busy = false, lit = false, done = false, allDone = true, coming = false;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!(bt.seat[i] & BOUT_SEAT.in)) continue;
    const d = !!(bt.seat[i] & BOUT_SEAT.done);
    done ||= d;
    if (boutCounts(w, i)) { busy ||= bt.idleT[i] <= T(BOUT.aimIdle); allDone &&= d; lit ||= w.seats.weapon[i] === EL.sigil; }
    else if (!d && bt.idleT[i] <= T(BOUT.inputFor)) coming = true;
  }
  if (!busy) return;
  if (lit || st[BS.lit]) st[BS.lit]++; // both limits wait for a blade: without one there is no bout to cut short
  if (done) st[BS.finished]++;
  if (done && allDone && coming) st[BS.spar]++;
}

/** Each tick, whichever exercise: nothing hurts or moves her but the bout, and her rock and glance run out. */
export function steady(w: World): void {
  const st = w.bout!.state, b = w.bodies, her = st[BS.her];
  b.hp[her] = b.maxHp[her];
  b.vx[her] = b.vy[her] = b.kx[her] = b.ky[her] = 0;
  if (st[BS.rockT] > 0) st[BS.rockT]--;
  if (st[BS.glanceT] > 0) st[BS.glanceT]--;
}

/** Each tick: a hop under way while a press beats the blow she is in answers it. */
export function markHops(w: World): void {
  if (hopNow(w)) for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && w.seats.hopT[i] > 0) w.bout!.seat[i] |= BOUT_SEAT.dodged;
}

/** The bout each tick, before the drum's. */
export function tickBout(w: World): void {
  const bt = w.bout!, st = bt.state, b = w.bodies, her = st[BS.her], drum = w.drum!;
  if (her < 0) return; // she has gone to the battery (battery-guard.ts)
  steady(w);
  const loose = drum.state[DS.phase];
  if (loose !== DRUM_PHASE.calm) {
    if (st[BS.phase] !== BOUT_PHASE.clear) { go(w, BOUT_PHASE.clear); st[BS.target] = -1; }
    if (loose !== DRUM_PHASE.still) walk(w, ...standSpot(w), 0); // she stops with everything else in the stillness
    return;
  }
  if (st[BS.phase] === BOUT_PHASE.clear) { // calm again: from the top
    st.fill(0, BS.thrusted);
    bt.hopped.fill(0);
    for (let i = 0; i < MAX_SEATS; i++) bt.seat[i] &= BOUT_SEAT.in;
    go(w, BOUT_PHASE.wait);
  }
  clocks(w);
  st[BS.t]++;
  const phase = st[BS.phase];
  markHops(w);
  const ending = phase === BOUT_PHASE.kneel || phase === BOUT_PHASE.rise || phase === BOUT_PHASE.lift;
  const out = st[BS.finished] >= T(BOUT.afterFirst) || st[BS.lit] >= T(BOUT.afterBlade);
  if (out && !ending) { go(w, BOUT_PHASE.lift, BOUT.lift); return; }
  const t = st[BS.target], over = st[BS.t] >= st[BS.dur];
  switch (phase) {
    case BOUT_PHASE.wait: {
      const felled = drum.did.some((d) => d & DID.fold);
      if (felled || st[BS.lit] >= T(BOUT.startAfter)) go(w, BOUT_PHASE.walk);
      break;
    }
    case BOUT_PHASE.walk: {
      if (allShown(w)) { go(w, BOUT_PHASE.kneel, BOUT.kneel); break; }
      const s = swingAt(w);
      st[BS.target] = s;
      if (s < 0) break;
      walk(w, b.x[s], b.y[s], BOUT.close);
      if (len(b.x[s] - b.x[her], b.y[s] - b.y[her]) <= BOUT.close + 0.05) {
        go(w, BOUT_PHASE.raise, bt.seat[s] & BOUT_SEAT.swung ? BOUT.raise : BOUT.raiseFirst);
        bt.seat[s] |= BOUT_SEAT.swung;
      }
      break;
    }
    case BOUT_PHASE.raise:
      if (t >= 0 && b.kind[t] === KIND.wizard) walk(w, b.x[t], b.y[t], BOUT.close);
      if (over) go(w, BOUT_PHASE.swing, BOUT.swing);
      break;
    case BOUT_PHASE.swing:
      if (over) swung(w);
      break;
    case BOUT_PHASE.open:
      if (over) next(w);
      break;
    case BOUT_PHASE.stalk:
      if (t < 0 || !awake(w, t) || b.down[t] > 0) { st[BS.target] = -1; go(w, BOUT_PHASE.walk); break; }
      walk(w, b.x[t], b.y[t], BOUT.thrustFrom);
      if (len(b.x[t] - b.x[her], b.y[t] - b.y[her]) <= BOUT.thrustFrom + 0.05) go(w, BOUT_PHASE.thrust, thrustTime(w, t));
      break;
    case BOUT_PHASE.thrust:
      // the line follows them until the jab itself
      if (t >= 0 && b.kind[t] === KIND.wizard && st[BS.dur] - st[BS.t] >= T(BOUT.jab)) {
        faceHer(w, b.x[t], b.y[t]);
        bt.aim[0] = cosTurns(b.face[her]); bt.aim[1] = sinTurns(b.face[her]);
      }
      if (over) thrusted(w);
      break;
    case BOUT_PHASE.recover:
      if (over) next(w);
      break;
    case BOUT_PHASE.kneel:
      if (over) go(w, BOUT_PHASE.rise, BOUT.rise);
      break;
    case BOUT_PHASE.rise:
      if (over) go(w, BOUT_PHASE.lift, BOUT.lift);
      break;
    case BOUT_PHASE.lift:
      if (over) { go(w, BOUT_PHASE.clear); st[BS.target] = -1; breakLoose(w); }
      break;
  }
}

/** The blow rang off her: grey ring, no harm. */
export function glance(w: World, src: number): void {
  const st = w.bout!.state, her = st[BS.her];
  st[BS.glanceT] = T(BOUT.glance);
  w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.boutRing, who: src, x: w.bodies.x[her], y: w.bodies.y[her] });
}

/** mode.ts struck: a blow at the sergeant. Only a Heavy with the plain blade into an opening counts; nothing hurts her. */
export function boutStruck(w: World, src: number, t: number, o: Blow): 'skip' | undefined {
  const bt = w.bout!, st = bt.state;
  if (t !== st[BS.her] || w.bodies.arch[t] !== ARCH.sergeant) return undefined;
  if (src >= MAX_SEATS || st[BS.phase] === BOUT_PHASE.clear) return 'skip';
  const opening = st[BS.phase] === BOUT_PHASE.open, x = w.bodies.x[t], y = w.bodies.y[t];
  if (opening && o.heavy && o.look === EL.sigil) {
    bt.seat[src] |= BOUT_SEAT.done | BOUT_SEAT.heavyOk;
    st[BS.rockT] = T(BOUT.rock);
    w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.boutRock, who: src, x, y });
  } else {
    if (opening) bt.seat[src] &= ~BOUT_SEAT.heavyOk;
    glance(w, src);
  }
  return 'skip';
}
