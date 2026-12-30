/**
 * How two of the long furrow's foes are drawn away from where they stand (sim furrow-land.ts): the archers up on the load, who jump off it
 * as it burns, and the rootwalkers that lean back from the power source's arms as they pull at them.
 * why: design/2026-12-29-the-long-furrow
 */
import { AI, isFurrowLand, loadBurnt, markerOf, offLoad, onLoad, wellArm, type World } from '@wizard-sim/sim';
import type { BodyFx } from './fx/infusion';

/** u over the ground that the load's top is, and u to each side of the cart's middle that they stand on it. */
const TOP = 2.6, APART = 0.85;
/** s that the jump down takes, and how much higher than the load it goes, u. */
const JUMP = 0.5, SPRINGS = 0.8;
/** The power source: how much larger than its model it stands (tools/wilds/furrow-land.mjs), and its arms' ends: u from its middle, and over the ground. */
export const WELL = { size: 1.45, arm: 3.4, high: 2.75 } as const;
/** u from an arm's end within which one has hold of it. */
const HOLDS = 4;

/** The place on the load of whoever stands at its place `n` (0 or 1), sim u. */
function perch(w: World, n: number): readonly [number, number] | null {
  const m = markerOf(w.def, 'loading-load'), a = markerOf(w.def, 'loading-0'), b = markerOf(w.def, 'loading-1');
  if (!m || !a || !b) return null;
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, s = n ? APART : -APART;
  return [m.x + ((b.x - a.x) / l) * s, m.y + ((b.y - a.y) / l) * s];
}

/** The end of the arm that walker i pulls at, sim u, or null: it has hold of none, or has let go to strike. */
export function pullsAt(w: World, i: number): readonly [number, number] | null {
  const m = w.bodies.ai[i] !== AI.windup && wellArm(w, i) && markerOf(w.def, 'springwell-at-0');
  if (!m) return null;
  const x = w.bodies.x[i], y = w.bodies.y[i], a = (Math.round(Math.atan2(y - m.y, x - m.x) / (Math.PI / 2)) * Math.PI) / 2, tip = [m.x + Math.cos(a) * WELL.arm, m.y + Math.sin(a) * WELL.arm] as const;
  return Math.hypot(tip[0] - x, tip[1] - y) < HOLDS ? tip : null;
}

export function furrowBodyFx(w: World, i: number, alpha: number): BodyFx | null {
  if (!w.furrow || !isFurrowLand(w)) return null;
  const x = w.bodies.x[i], y = w.bodies.y[i], up = onLoad(w, i), u = up ? 0 : offLoad(w, i) ? (w.clock[0] + alpha - loadBurnt(w)) / 60 / JUMP : 1;
  if (u < 1) {
    const at = perch(w, w.trip!.place[i]);
    return at && { lift: TOP * (1 - u * u) + SPRINGS * 4 * u * (1 - u), off: [(at[0] - x) * (1 - u), (at[1] - y) * (1 - u)], lean: 0, away: [1, 0], flash: 0 };
  }
  const tip = pullsAt(w, i);
  if (!tip) return null;
  const l = Math.hypot(x - tip[0], y - tip[1]) || 1, t = (w.clock[0] + alpha) / 60;
  return { lift: 0, lean: 0.36 + 0.12 * Math.sin(t * 3.1 + i * 1.7), away: [(x - tip[0]) / l, (y - tip[1]) / l], flash: 0 };
}
