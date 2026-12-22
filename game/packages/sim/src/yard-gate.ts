/**
 * The drill in the guards' yard, in a world of several places: the drum (drum.ts), the sergeant's exercise (line-bout.ts) and the
 * orderly (orderly.ts) round the `drum` marker, wrapped round the world's own mode (withDrill).
 *
 *   ASLEEP  nobody within GATE_YARD.wake of the drum: nothing but that distance check.
 *   AWAKE   its bodies are laid; it counts only wizards on its floor lately. With none the drum waits, arms turning, and
 *           the sergeant and the old soldier go on showing their exercise to whoever is coming, or she waits at her place.
 *   OVER    stopped, once: it stays so. A start at the infirmary or later begins here.
 *
 * One beat at a time: the infirmary's well stays shut while a drill someone has entered runs; a wizard there ends an
 * empty, idle or never-entered yard, and leaves a running exercise 30 s and the whole drill GATE_YARD.wait. why: code/2026-12-22-drill-in-the-one-world
 */
import { sergeantCame } from './battery-guard';
import { BOUT, BS, boutCounts, boutPresence, boutPress, keepHer, newBout, onFloor } from './bout';
import { T } from './config';
import { DRUM, DRUM_PHASE, DS, drumAt, drumOver, drumSlack, drumStruck, endDrum, idleDrum, layDrum, newDrum, tickDrum } from './drum';
import { len } from './geom';
import { atInfirmary, wellKnot } from './infirmary';
import { LINE, layLine, lineStruck, quietLine, tickLine } from './line-bout';
import type { Checkpoint, Mode } from './mode';
import { lateOrderly, tickOrderly } from './orderly';
import { markerOf } from './room';
import { MAX_SEATS, type World } from './world';

export const GATE_YARD = {
  /** u from the drum: a wizard this near wakes the yard. */
  wake: 45,
  /** s the exercise has left once someone is waiting at the infirmary. */
  hurry: 30,
  /** s someone may wait at the infirmary before the drill ends, whatever is going on in it. */
  wait: 45,
} as const;

/** The steps down to the floor: the room's `yard-steps` marker, else straight south of the drum. */
export const yardSteps = (w: World): readonly [number, number] => {
  const m = markerOf(w.def, 'yard-steps'), [x, y] = drumAt(w);
  return m ? [m.x, m.y] : [x, y + BOUT.floorR];
};

/** Is anyone near enough to wake the yard (and for it to be drawn)? */
export function yardNear(w: World): boolean {
  const [x, y] = drumAt(w);
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && len(w.bodies.x[i] - x, w.bodies.y[i] - y) < GATE_YARD.wake) return true;
  return false;
}

/** Is nobody at it: on the floor and at the keys, both lately? Asleep, the seats' clocks stand, so the time slept is added. */
function deserted(w: World): boolean {
  const st = w.drum!.state, slept = st[DS.slept] ? w.clock[0] + 1 - st[DS.slept] : 0;
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && boutCounts(w, i) && w.bout!.offT[i] + slept <= T(BOUT.floorFor)) return false;
  return true;
}

/** Does an entered drill hold the infirmary's well shut? */
export const wellHeld = (w: World): boolean => !!w.drum && !!w.drum.state[DS.entered] && w.drum.state[DS.phase] !== DRUM_PHASE.done;

function lay(w: World): void {
  if (w.drum!.state[DS.laid]) return;
  layDrum(w);
  if (sergeantCame(w) && !drumOver(w)) endDrum(w); // nobody left to run it
  layLine(w, drumOver(w), sergeantCame(w));
  w.drum!.state[DS.laid] = 1;
}

/** The drill each tick. */
function tickYardGate(w: World): void {
  if (drumOver(w)) { if (!w.drum!.state[DS.laid] && yardNear(w)) lay(w); return; } // stopped before anyone came
  const st = w.drum!.state, waiting = atInfirmary(w);
  if (waiting && st[DS.phase] !== DRUM_PHASE.done) {
    if (!st[DS.entered] || deserted(w) || ++st[DS.waited] > T(GATE_YARD.wait)) { endDrum(w); quietLine(w); return; }
    const bs = w.bout!.state;
    bs[BS.raised] = Math.max(bs[BS.raised], T(LINE.limit - GATE_YARD.hurry));
  }
  if (!yardNear(w)) {
    if (!st[DS.slept]) st[DS.slept] = w.clock[0] + 1;
    return;
  }
  if (st[DS.slept]) {
    const slept = w.clock[0] + 1 - st[DS.slept];
    for (let i = 0; i < MAX_SEATS; i++) w.bout!.offT[i] += slept;
    st[DS.slept] = 0;
  }
  lay(w);
  if (drumOver(w)) return;
  boutPresence(w);
  let counted = false;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (w.seats.active[i] && onFloor(w, i)) st[DS.entered] = 1;
    counted ||= w.seats.active[i] !== 0 && boutCounts(w, i);
  }
  tickLine(w);
  if (st[DS.phase] === DRUM_PHASE.done || counted) tickDrum(w); else idleDrum(w);
  tickOrderly(w);
}

/** The yard over from the start, for a checkpoint past it: the drum stopped, its bodies laid when someone comes near. */
export function yardOver(w: World): void {
  if (!w.drum) return;
  w.drum.state[DS.entered] = 1;
  w.drum.state[DS.phase] = DRUM_PHASE.done; w.drum.state[DS.t] = T(DRUM.replay);
  quietLine(w);
}

/** The party at the foot of the steps, two by two. */
function toSteps(w: World): void {
  const [x, y] = yardSteps(w);
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) { w.bodies.x[i] = x - 0.6 + (i % 2) * 1.2; w.bodies.y[i] = y + 0.6 + Math.floor(i / 2) * 1.2; }
}

/** The starts past the yard. */
const past = (c: Checkpoint): boolean => /^(infirmary|ambush|battery)/.test(c.id);

/** A world with the drill among its places, round the `drum` marker. Outside the yard the world's own rules hold. */
export function withDrill(m: Mode): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); w.drum = newDrum(); w.bout = newBout(); },
    press: (w, inputs) => { m.press?.(w, inputs); if (!drumOver(w) && yardNear(w)) boutPress(w, inputs); },
    director: (w) => { tickYardGate(w); m.director(w); },
    late: (w) => {
      m.late?.(w);
      const st = w.drum!.state;
      if (st[DS.laid] && !st[DS.slept] && !drumOver(w)) { keepHer(w); lateOrderly(w); }
    },
    sheltered: (w, i) => (m.sheltered?.(w, i) ?? false) || (!drumOver(w) && onFloor(w, i)),
    struck: (w, src, t, o) => {
      if (wellHeld(w) && wellKnot(w, t)) return 'skip';
      return lineStruck(w, src, t, o) ?? drumStruck(w, src, t, o) ?? m.struck?.(w, src, t, o);
    },
    slack: (w, t, o) => drumSlack(w, t, o) + (m.slack?.(w, t, o) ?? 0),
    pools: (w) => [...(m.pools?.(w) ?? []), w.drum!, w.bout!],
    checkpoints: (m.checkpoints ?? []).map((c): Checkpoint => (c.id === 'yard' ? { ...c, apply: toSteps }
      : past(c) ? { ...c, apply: (w) => { c.apply(w); yardOver(w); } } : c)),
  };
}
