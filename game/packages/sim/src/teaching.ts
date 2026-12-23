/**
 * Graduation morning, where the opening starts (docs/explorations/2026-12-22-opening-made-clear.md): each graduate walks up
 * to their lantern on the bench and it lights for them; then the lanterns surge and take the court's lamps with them.
 * Nobody makes a blade here: the first one is made in the guards' yard (yard-lesson.ts).
 *
 *   ON     LESSON.first: the first graduate has walked up to hers. LESSON.call: the teacher calls you up. Until every wizard
 *          in the court has lit theirs or LESSON.after s after the first of them; or someone walks out.
 *   DYING  LESSON.dies s: the lit lanterns brighten and whine, then at LESSON.burst burst.
 *   DEAD   for good: the teacher, the young guard's news (guide.ts), and she sends you; the graduates run ahead (LESSON.run).
 *          A start anywhere past the court begins here, with all of that long over.
 *
 * All of it lives in w.teach and runs inside step(). why: code/2026-12-22-teaching-court
 */
import { T } from './config';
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
  /** s into the morning before which no wizard's lantern answers them: the first graduate has had her moment by then. */
  shown: 5.5,
  /** u from the bench's marker: the lanterns along it, the first graduate's and then one for each seat, and where the ground in front of them ends. */
  lamps: [-2.3, -1.39, -0.48, 0.43, 1.34], front: -3.4,
  /** u from their own that a wizard's lantern lights. */
  light: 2.2,
  /** u from the bench to the middle of the star in the floor. */
  star: [-10.8, 3.2],
  /** s after the first wizard's lantern that they fail anyway; s until they burst, and s from failing to dead. */
  after: 15, burst: 2.2, dies: 3.6,
  /** s after that: she sends them to the gate, the graduates run, and the last of it is over. */
  go: 7, run: 7.5, over: 40,
  /** s the clock runs to. */
  never: 3600,
} as const;

export const LESSON_PHASE = { on: 0, dying: 1, dead: 2 } as const;
/** w.teach.state slots: the phase, ticks in it, ticks since the wizards' first lantern (0: none yet), and ticks since a wizard was first in the court. */
export const TS = { phase: 0, t: 1, first: 2, clock: 3 } as const;
/** w.teach.seat bits. */
export const LESSON_SEAT = { in: 1, lit: 2 } as const;

/** w.teach.lit: the tick of the clock each seat's lantern was lit at (0: not yet). */
export const newTeach = (): Teach => ({ state: new Int32Array(4), seat: new Uint8Array(MAX_SEATS), lit: new Int32Array(MAX_SEATS) });

/** Has the teacher called the wizards up to their lanterns? */
export const called = (w: World): boolean => !!w.teach && w.teach.state[TS.clock] >= T(LESSON.call);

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
  const st = c.state, chime = (who: number) => w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.benchChime, who, x: at.x, y: at.y });
  if (st[TS.clock] && st[TS.clock] < T(LESSON.never)) {
    st[TS.clock]++;
    if (st[TS.clock] === T(LESSON.first) && st[TS.phase] === LESSON_PHASE.on) chime(-1);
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
    c.seat[i] |= LESSON_SEAT.in;
    here++;
    if (st[TS.clock] >= T(LESSON.shown) && !(c.seat[i] & LESSON_SEAT.lit) && len(b.x[i] - at.x - LESSON.lamps[i + 1], b.y[i] - at.y - LESSON.front) < LESSON.light) {
      c.seat[i] |= LESSON_SEAT.lit;
      if (!st[TS.first]) st[TS.first] = 1;
      c.lit[i] = st[TS.clock];
      chime(i);
    }
    if (c.seat[i] & LESSON_SEAT.lit) lit++;
  }
  if (here && !st[TS.clock]) { st[TS.clock] = 1; say(w, 'academy', 2); }
  if (st[TS.clock] === T(LESSON.call) && lit < here) say(w, 'yourTurn', 5);
  if (st[TS.first]) st[TS.first]++;
  if (left || (here > 0 && lit === here) || st[TS.first] > T(LESSON.after)) end(w, at.x, at.y);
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
