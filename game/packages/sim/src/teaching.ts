/**
 * Graduation morning, where the opening starts (docs/explorations/2026-12-22-opening-made-clear.md): each graduate lights
 * a blade, and the blade lights their lantern on the bench; then the lanterns surge and take the court's lamps with them.
 *
 *   ON     LESSON.first: the first graduate lights hers. LESSON.call: the teacher calls you up. Until every wizard in the
 *          court has lit a blade or LESSON.after s after their first, though not before LESSON.shown; or someone walks out.
 *   DYING  LESSON.dies s: the lit lanterns brighten and whine, then at LESSON.burst burst, and every blade flares.
 *   DEAD   for good: the teacher, the young guard's news (guide.ts), and she sends you; the graduates run ahead (LESSON.run).
 *          A start anywhere past the court begins here, with all of that long over.
 *
 * All of it lives in w.teach and runs inside step(). why: code/2026-12-22-teaching-court
 */
import { T } from './config';
import { EL } from './elements';
import { len } from './geom';
import type { Checkpoint, Mode } from './mode';
import { markerOf } from './room';
import { say } from './talk';
import { EV, KIND, MAX_SEATS, type Teach, type World } from './world';

export const LESSON = {
  /** u round the bench that is the court, and u south of it where the passage out begins. */
  reach: 34, out: 16,
  /** s into the morning that the first graduate lights her lantern, and that the teacher calls the wizards up. */
  first: 3, call: 7,
  /** s into the morning before which quick casters don't end it: the first graduate has had her moment by then. */
  shown: 5.5,
  /** u from the bench to the middle of the star in the floor. */
  star: [-10.8, 3.2],
  /** s a blade's light takes to reach its lantern. */
  fly: 0.35,
  /** s after the first blade that they fail anyway; s until they burst, and s from failing to dead. */
  after: 15, burst: 2.2, dies: 3.6,
  /** s after that: she sends them to the gate, the graduates run, and the last of it is over. */
  go: 7, run: 7.5, over: 40,
  /** s the clock runs to. */
  never: 3600,
  /** u a wizard has moved before Walk is learned. */
  walked: 1.5,
} as const;

export const LESSON_PHASE = { on: 0, dying: 1, dead: 2 } as const;
/** w.teach.state slots: the phase, ticks in it, ticks since the wizards' first blade (0: none yet), and ticks since a wizard was first in the court. */
export const TS = { phase: 0, t: 1, first: 2, clock: 3 } as const;
/** w.teach.seat bits. */
export const LESSON_SEAT = { in: 1, walked: 2, lit: 4 } as const;

/** w.teach.lit: the tick of the clock each seat's blade was lit at (0: not yet). */
export const newTeach = (): Teach => ({ state: new Int32Array(4), seat: new Uint8Array(MAX_SEATS), from: new Float64Array(MAX_SEATS * 2), lit: new Int32Array(MAX_SEATS) });

/** Has the teacher called the wizards up to the star? */
export const called = (w: World): boolean => !!w.teach && w.teach.state[TS.clock] >= T(LESSON.call);

/** Is seat i in the court and yet to be asked for anything, or yet to walk? The client keeps its keys panel away until then. */
export function unasked(w: World, i: number): boolean {
  const c = w.teach;
  if (!c || c.state[TS.phase] !== LESSON_PHASE.on || w.seats.queueLen[i] || !(c.seat[i] & LESSON_SEAT.in)) return false;
  return !(c.seat[i] & LESSON_SEAT.lit) && !readyForRune(w, i);
}
/** Is seat i to be shown the first rune: called up, and has walked? Wherever in the court that has brought them. */
export function readyForRune(w: World, i: number): boolean {
  return called(w) && !!(w.teach!.seat[i] & LESSON_SEAT.walked);
}

/** The bench: the room's marker, in a room that has the court. */
export const benchAt = (w: World): { x: number; y: number } | undefined => markerOf(w.def, 'start--bench');

function end(w: World, x: number, y: number): void {
  const st = w.teach!.state;
  st[TS.phase] = LESSON_PHASE.dying; st[TS.t] = 0;
  w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.benchDie, who: -1, x, y });
}

/** The court's lesson each tick. */
export function tickTeach(w: World): void {
  const c = w.teach;
  const at = c && benchAt(w);
  if (!c || !at) return;
  const st = c.state;
  if (st[TS.clock] && st[TS.clock] < T(LESSON.never)) {
    st[TS.clock]++;
    // the first graduate's lantern, and each wizard's as the light from their blade reaches it
    const chime = (who: number) => w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.benchChime, who, x: at.x, y: at.y });
    if (st[TS.clock] === T(LESSON.first) && st[TS.phase] === LESSON_PHASE.on) chime(-1);
    for (let i = 0; i < MAX_SEATS; i++) if (c.lit[i] && st[TS.clock] === c.lit[i] + T(LESSON.fly)) chime(i);
  }
  if (st[TS.phase] === LESSON_PHASE.dead) {
    if (st[TS.t] >= T(LESSON.over)) return;
    if (++st[TS.t] === T(LESSON.go)) say(w, 'postings', 12);
    return;
  }
  if (st[TS.phase] === LESSON_PHASE.dying) {
    if (++st[TS.t] === T(LESSON.burst)) w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.benchBurst, who: -1, x: at.x, y: at.y });
    if (st[TS.t] >= T(LESSON.dies)) { st[TS.phase] = LESSON_PHASE.dead; st[TS.t] = 0; say(w, 'notYourFault', 30); }
    return;
  }
  const b = w.bodies;
  let here = 0, lit = 0, left = false;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i] || b.kind[i] !== KIND.wizard) { c.seat[i] = c.lit[i] = 0; continue; }
    const out = b.y[i] >= at.y + LESSON.out, inside = !out && len(b.x[i] - at.x, b.y[i] - at.y) < LESSON.reach;
    if (!inside) { left ||= out && !!(c.seat[i] & LESSON_SEAT.in); continue; }
    if (!(c.seat[i] & LESSON_SEAT.in)) { c.seat[i] |= LESSON_SEAT.in; c.from[i * 2] = b.x[i]; c.from[i * 2 + 1] = b.y[i]; }
    else if (len(b.x[i] - c.from[i * 2], b.y[i] - c.from[i * 2 + 1]) > LESSON.walked) c.seat[i] |= LESSON_SEAT.walked;
    here++;
    if (w.seats.weapon[i] === EL.sigil && !(c.seat[i] & LESSON_SEAT.lit)) {
      c.seat[i] |= LESSON_SEAT.lit;
      if (!st[TS.first]) st[TS.first] = 1;
      c.lit[i] = Math.max(1, st[TS.clock]);
    }
    if (c.seat[i] & LESSON_SEAT.lit) lit++;
  }
  if (here && !st[TS.clock]) { st[TS.clock] = 1; say(w, 'academy', 2); }
  if (st[TS.clock] === T(LESSON.call) && lit < here) say(w, 'yourTurn', 5);
  if (st[TS.first]) st[TS.first]++;
  const shown = st[TS.clock] >= T(LESSON.shown);
  if (left || (shown && ((here > 0 && lit === here) || st[TS.first] > T(LESSON.after)))) end(w, at.x, at.y);
}

/** The lanterns long dead, for a start past the court. */
function benchDead(w: World): void {
  if (!w.teach) return;
  w.teach.state[TS.phase] = LESSON_PHASE.dead;
  w.teach.state[TS.t] = T(LESSON.over);
}

/** A world with the teaching court in it: every checkpoint but the start is past it. */
export function withTeach(m: Mode): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); w.teach = newTeach(); },
    director: (w) => { tickTeach(w); m.director(w); },
    pools: (w) => [...(m.pools?.(w) ?? []), w.teach!],
    checkpoints: (m.checkpoints ?? []).map((c): Checkpoint => (c.id === 'start' ? c : { ...c, apply: (w) => { c.apply(w); benchDead(w); } })),
  };
}
