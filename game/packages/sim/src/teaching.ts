/**
 * The teaching court where the opening starts (docs/explorations/2026-12-21-first-stage.md, "0:00 The teaching court"):
 * the bench machine chimes for each plain blade conjured in the court, then fails and takes the court's lamps with it.
 *
 *   ON     until every wizard in the court has lit a blade, LESSON.after s after the first, or someone walks out.
 *   DYING  LESSON.dies s: the bench chokes, then at LESSON.burst bursts, and every blade flares.
 *   DEAD   for good. A start anywhere past the court begins here.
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
  reach: 26, out: 12,
  /** s after the first blade that it fails anyway; s it chokes before it bursts, and s from failing to dead. */
  after: 15, burst: 1.8, dies: 3.2,
  /** u a wizard has moved before Walk is learned. */
  walked: 1.5,
} as const;

export const LESSON_PHASE = { on: 0, dying: 1, dead: 2 } as const;
/** w.teach.state slots: the phase, ticks in it, and ticks since the first blade (0: none yet). */
export const TS = { phase: 0, t: 1, first: 2 } as const;
/** w.teach.seat bits. */
export const LESSON_SEAT = { in: 1, walked: 2, lit: 4 } as const;

export const newTeach = (): Teach => ({ state: new Int32Array(3), seat: new Uint8Array(MAX_SEATS), from: new Float64Array(MAX_SEATS * 2) });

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
  if (!c || c.state[TS.phase] === LESSON_PHASE.dead) return;
  const at = benchAt(w);
  if (!at) return;
  const st = c.state;
  if (st[TS.phase] === LESSON_PHASE.dying) {
    if (++st[TS.t] === T(LESSON.burst)) w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.benchBurst, who: -1, x: at.x, y: at.y });
    if (st[TS.t] >= T(LESSON.dies)) { st[TS.phase] = LESSON_PHASE.dead; st[TS.t] = 0; say(w, 'postings', 30); }
    return;
  }
  const b = w.bodies;
  let here = 0, lit = 0, left = false;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i] || b.kind[i] !== KIND.wizard) { c.seat[i] = 0; continue; }
    const out = b.y[i] >= at.y + LESSON.out, inside = !out && len(b.x[i] - at.x, b.y[i] - at.y) < LESSON.reach;
    if (!inside) { left ||= out && !!(c.seat[i] & LESSON_SEAT.in); continue; }
    if (!(c.seat[i] & LESSON_SEAT.in)) { c.seat[i] |= LESSON_SEAT.in; c.from[i * 2] = b.x[i]; c.from[i * 2 + 1] = b.y[i]; }
    else if (len(b.x[i] - c.from[i * 2], b.y[i] - c.from[i * 2 + 1]) > LESSON.walked) c.seat[i] |= LESSON_SEAT.walked;
    here++;
    if (w.seats.weapon[i] === EL.sigil && !(c.seat[i] & LESSON_SEAT.lit)) {
      c.seat[i] |= LESSON_SEAT.lit;
      if (!st[TS.first]) st[TS.first] = 1;
      w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.benchChime, who: i, x: at.x, y: at.y });
    }
    if (c.seat[i] & LESSON_SEAT.lit) lit++;
  }
  if (st[TS.first]) st[TS.first]++;
  if (left || (here > 0 && lit === here) || st[TS.first] > T(LESSON.after)) end(w, at.x, at.y);
}

/** The bench long dead, for a start past the court. */
function benchDead(w: World): void {
  if (!w.teach) return;
  w.teach.state[TS.phase] = LESSON_PHASE.dead;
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
