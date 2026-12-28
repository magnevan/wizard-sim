/**
 * The main gate between the courtyard and the guards' yard (docs/campaign/canon.md), once the harbor's cold has got loose.
 *
 *   OPEN   as you find it on the way to the yard.
 *   SHUT   the guards have shut it: while the wizards are away at the shield fight and nobody is near it, and at the latest as
 *          the yard's fire is called. It stops bodies, not spells. Whoever is inside and comes up to it is let out.
 *   PUSH   the old soldier has his shoulder to the north leaf (yard-fire.ts). The snow starts with it (gateSnow).
 *   WIDE   both leaves are back along the road, for good.
 *
 * The leaves turn on w.mainGate.at, 0 shut to 1 open. The room's own walls have them open. why: code/2026-12-23-the-gate-shuts
 */
import { T } from './config';
import { flameOn } from './flame';
import { len } from './geom';
import type { Checkpoint, Mode } from './mode';
import { markerOf, type RoomDef } from './room';
import { cosTurns, sinTurns } from './trig';
import { KIND, MAX_BODIES, MAX_SEATS, type MainGate, type World } from './world';
import { fireBram, yardFireCalled, yardSaved } from './yard-fire';

export const MAIN_GATE = {
  marker: 'court--gate-battery',
  /** The line the leaves shut along, u from the marker, and each hinge's y: the north one's and the south one's. */
  x: -2, north: -2.15, south: 6.4,
  /** s a leaf takes to be swung to, or open for somebody; how near (u) they come to be let out, and how far past it they are through. */
  swings: 1.2, lets: 5, clear: 2.5,
  /** u with nobody in it as the guards shut it. */
  away: 45,
  /** s of the push: a first heave, a breath, and then it goes; the share the first heave moves it. The other leaf, off the latch, swings back ahead of it. */
  heave: 0.9, rest: 0.4, go: 2.2, first: 0.12, loose: 0.35, looseGo: 1.9,
  /** How far open lets a body through. */
  passes: 0.55,
  /** u from the hinge that he sets his shoulder, and u out from the leaf that he stands. */
  shoulder: 2.7, stands: 1,
} as const;

export const MAIN_PHASE = { open: 0, shut: 1, push: 2, wide: 3 } as const;
/** w.mainGate.state: the phase, ticks in it, and ticks since the snow set in (0: not yet). */
const MG = { phase: 0, t: 1, snow: 2 } as const;
const SNOW_MAX = T(3600);

export const newMainGate = (): MainGate => ({ state: new Int32Array(3), at: new Float64Array([1, 1]) });
const hasMainGate = (def: RoomDef): boolean => def.id === 'opening' && !!markerOf(def, MAIN_GATE.marker);
export const mainPhase = (w: World): number => (w.mainGate ? w.mainGate.state[MG.phase] : MAIN_PHASE.open);
/** s since the snow set in, up to an hour; -1 before. */
export const gateSnow = (w: World): number => (w.mainGate && w.mainGate.state[MG.snow] ? (w.mainGate.state[MG.snow] - 1) / T(1) : -1);
/** The middle of the opening, in the world. */
export function mainGateAt(def: RoomDef): [number, number] {
  const m = markerOf(def, MAIN_GATE.marker)!;
  return [m.x + MAIN_GATE.x, m.y + (MAIN_GATE.north + MAIN_GATE.south) / 2];
}

const smooth = (u: number): number => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c); };
const go = (w: World, phase: number): void => { w.mainGate!.state[MG.phase] = phase; w.mainGate!.state[MG.t] = 0; };

/** The old soldier sets his shoulder to it. */
export function pushGate(w: World): void { if (mainPhase(w) === MAIN_PHASE.shut || mainPhase(w) === MAIN_PHASE.open) go(w, MAIN_PHASE.push); }
/** Shut already, for a start at the yard. */
export function gateShut(w: World): void { if (w.mainGate) { go(w, MAIN_PHASE.shut); w.mainGate.at.fill(0); } }
/** Open for good, for a start past it: it has snowed a while. */
export function gateWide(w: World): void {
  if (!w.mainGate) return;
  go(w, MAIN_PHASE.wide);
  w.mainGate.at.fill(1); w.mainGate.state[MG.snow] = T(60);
}
/** Where he stands with his shoulder to the north leaf, `share` of the way open. */
export function shoulderAt(w: World, share = w.mainGate?.at[0] ?? 0): [number, number] {
  const m = markerOf(w.def, MAIN_GATE.marker)!, a = share * 0.25, s = sinTurns(a), c = cosTurns(a), { shoulder, stands } = MAIN_GATE;
  return [m.x + MAIN_GATE.x - s * shoulder + c * stands, m.y + MAIN_GATE.north + c * shoulder + s * stands];
}

const here = (w: World, s: number): boolean => w.seats.active[s] !== 0 && w.bodies.kind[s] === KIND.wizard;

function nobodyNear(w: World): boolean {
  const [x, y] = mainGateAt(w.def);
  for (let s = 0; s < MAX_SEATS; s++) if (here(w, s) && len(w.bodies.x[s] - x, w.bodies.y[s] - y) < MAIN_GATE.away) return false;
  return true;
}
/** Is a wizard inside, up against it, or on their way through from there (it is open that far already)? */
function wantsOut(w: World): boolean {
  const [x, y] = mainGateAt(w.def), b = w.bodies, opened = w.mainGate!.at[0] > 0;
  for (let s = 0; s < MAX_SEATS; s++) if (here(w, s) && Math.abs(b.y[s] - y) < 6 && b.x[s] > x - MAIN_GATE.lets && b.x[s] < x + (opened ? MAIN_GATE.clear : 0)) return true;
  return false;
}

export function tickMainGate(w: World): void {
  const st = w.mainGate!.state, at = w.mainGate!.at;
  st[MG.t]++;
  if (st[MG.snow] && st[MG.snow] < SNOW_MAX) st[MG.snow]++;
  switch (st[MG.phase]) {
    case MAIN_PHASE.open:
      if (yardFireCalled(w) || (flameOn(w) && nobodyNear(w))) go(w, MAIN_PHASE.shut);
      return;
    case MAIN_PHASE.shut: {
      const step = 1 / T(MAIN_GATE.swings), to = wantsOut(w) ? 1 : 0;
      for (const k of [0, 1]) at[k] += Math.max(-step, Math.min(step, to - at[k]));
      return;
    }
    case MAIN_PHASE.push: {
      const t = st[MG.t] / T(1), { heave, rest, go: goes, first, loose, looseGo } = MAIN_GATE;
      if (!st[MG.snow]) st[MG.snow] = 1;
      // (never back towards shut, if it stood open for somebody)
      at[0] = Math.max(at[0], first * smooth(t / heave) + (1 - first) * smooth((t - heave - rest) / goes));
      at[1] = Math.max(at[1], smooth((t - loose) / looseGo));
      if (at[0] >= 1 && at[1] >= 1) go(w, MAIN_PHASE.wide);
    }
  }
}

/** The line [x1, y1, x2, y2] nobody gets past while the leaves are shut, or undefined. */
export function gateLine(w: World): [number, number, number, number] | undefined {
  const p = mainPhase(w);
  if ((p !== MAIN_PHASE.shut && p !== MAIN_PHASE.push) || w.mainGate!.at[0] >= MAIN_GATE.passes) return undefined;
  const m = markerOf(w.def, MAIN_GATE.marker)!, x = m.x + MAIN_GATE.x;
  return [x, m.y + MAIN_GATE.north, x, m.y + MAIN_GATE.south];
}

/** Last in the tick: nobody walks through a leaf that is shut, but for the one who has his shoulder to it. */
export function holdGate(w: World): void {
  const p = mainPhase(w), b = w.bodies, line = gateLine(w);
  if (!line) return;
  const [x, y0, , y1] = line;
  for (let i = 0; i < MAX_BODIES; i++) {
    if (b.kind[i] === KIND.none || b.y[i] < y0 - 1 || b.y[i] > y1 + 1 || (p === MAIN_PHASE.push && i === fireBram(w))) continue;
    const off = b.x[i] - x, r = b.r[i] + 0.15;
    if (Math.abs(off) < r) b.x[i] = x + (off < 0 ? -r : r);
  }
}

/** A world whose courtyard has the main gate. */
export function withMainGate(m: Mode): Mode {
  return {
    ...m,
    checkpoints: (m.checkpoints ?? []).flatMap((c): Checkpoint[] => (c.id !== 'yard-fire' ? [c] : [
      { ...c, apply: (w) => { c.apply(w); gateShut(w); } },
      { id: 'gate', name: 'The main gate: the last fire in the yard is out', apply: (w) => { c.apply(w); gateShut(w); yardSaved(w); } },
    ])),
    state: (w, opts) => { m.state?.(w, opts); if (w.yardFire && hasMainGate(w.def)) w.mainGate = newMainGate(); },
    director: (w) => { m.director(w); if (w.mainGate) tickMainGate(w); },
    late: (w) => { m.late?.(w); if (w.mainGate) holdGate(w); },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.mainGate ? [w.mainGate] : [])],
  };
}
