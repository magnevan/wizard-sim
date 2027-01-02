/**
 * Which body the cursor is on, as drawn: the cursor's ray against each body near it, limb by limb, so a head, a raised
 * arm or somebody lying down is that body and the ground seen between two of them isn't. input.ts aims at the feet of the
 * one it names. Only the picture on this screen is asked: nothing here is in the sim or on the wire.
 * why: design/2026-12-22-aim-at-the-body-under-the-cursor
 */
import * as THREE from 'three';
import { ARCH, CARTER, KIND, MAX_LAMPS, carterNow, glowsNow, townLamp, townLampFails, townLampLit, type World } from '@wizard-sim/sim';

/** One limb: a thick line from a to b (scene u), `r` thick. */
export type Limb = (a: THREE.Vector3, b: THREE.Vector3, r: number) => void;

/** u: how far off its drawn shape the cursor may be and still mean a body, when it is squarely on nobody. A small body is given more. */
const NEAR = 0.2, NEAR_SMALL = 0.35, SMALL_R = 0.4;
/** u along the ray: a body this far behind the ground the cursor meets is hidden under it (a terrace, a bridge). */
const BURIED = 1.5;

/** Bodies drawn as something other than a posed model (bodies.ts leaves them out): how high off the ground they start and end, and how thick (u). */
const SHAPES: Partial<Record<number, readonly [from: number, to: number, r: number]>> = {
  [ARCH.vine]: [0.3, 1.5, 0.65],
  [ARCH.thorns]: [0.2, 1.1, 0.55],
  [ARCH.hung]: [0.3, 1.5, 0.35],
  [ARCH.drum]: [0.8, 1.9, 0.95],
  [ARCH.wardrum]: [0.5, 0.95, 0.75],
  [ARCH.rootwalker]: [0.5, 1.9, 0.8],
  [ARCH.pod]: [0.3, 0.6, 0.5],
  [ARCH.rootling]: [0.3, 0.9, 0.45],
  [ARCH.boar]: [0.7, 1.1, 0.85],
  [ARCH.greatBoar]: [1.1, 1.9, 1.4],
  [ARCH.stag]: [0.9, 2.2, 1.3],
  [ARCH.wolf]: [0.7, 1.3, 0.7], [ARCH.greyWolf]: [0.7, 1.3, 0.7],
  [ARCH.iceWall]: [1.1, 2.6, 0.9],
  [ARCH.mirror]: [0.6, 3.4, 1.35],
  [ARCH.yoke]: [3.2, 7, 2.3],
  [ARCH.yokeRoot]: [0.4, 1.6, 0.9],
  [ARCH.fern]: [0.2, 1.4, 0.8],
  [ARCH.door]: [0.4, 2.6, 0.6],
  [ARCH.bellGate]: [0.4, 2.8, 1], [ARCH.bellLeg]: [0.3, 2.2, 0.45], [ARCH.bellLink]: [0.8, 4, 1],
  [ARCH.heap]: [0.5, 0.8, 1],
  [ARCH.bale]: [0.3, 1, 1],
  [ARCH.crystal]: [0.5, 5, 1.1],
  [ARCH.tear]: [0.3, 3, 0.6],
  [ARCH.ring]: [0.3, 3.2, 0.9],
  // (its lantern hangs beside the post)
  [ARCH.lamp]: [0.3, 2.9, 0.85],
};
/** Would Fire do anything for the lamp at x, y (the old stones', the town's, Bo's)? One that burns well is nothing to aim at, and is in front of who is; one the town's shades are putting out is. */
function unlit(w: World, x: number, y: number): boolean {
  const on = (m?: { x: number; y: number }): boolean => !!m && Math.hypot(m.x - x, m.y - y) < 0.5, bo = w.carter && carterNow(w);
  return (!!w.stag && glowsNow(w).some((g) => !g.lit && on(g))) || (!!bo && bo.k < 1 && Math.hypot(bo.x - x, bo.y - y) < CARTER.pulls)
    || (!!w.trip && Array.from({ length: MAX_LAMPS }, (_, n) => n).some((n) => (!townLampLit(w, n) || townLampFails(w, n) > 0) && on(townLamp(w, n))));
}
/** The upright shape of body i if it has one of those, else null. */
export const uprightOf = (w: World, i: number): readonly [number, number, number] | null => (w.bodies.kind[i] === KIND.enemy && (w.bodies.arch[i] !== ARCH.lamp || unlit(w, w.bodies.x[i], w.bodies.y[i])) && SHAPES[w.bodies.arch[i]]) || null;

const TOWARD = new THREE.Vector3();

/** How far (u) `ray` passes from the limbs `draw` hands out: 0 or less on them, Infinity when there are none. */
export function offLimbs(ray: THREE.Ray, draw: (limb: Limb) => void): number {
  let miss = Infinity;
  draw((a, b, thick) => { miss = Math.min(miss, Math.sqrt(Math.max(0, ray.distanceSqToSegment(a, b))) - thick); });
  return miss;
}

/** One question: offer it each body near the ray, then read `best`. */
export class Pick {
  /** The body the cursor is on, or -1. */
  best = -1;
  private on = false;
  private depth = Infinity;
  private miss = Infinity;

  /** `groundAt`: how far along the ray (u) the ground under the cursor is; `square`: a near miss is a miss. */
  constructor(private ray: THREE.Ray, private groundAt: number, private square = false) {}

  /** Body i, `r` u round in the sim, as the limbs `draw` hands out. */
  offer(i: number, r: number, draw: (limb: Limb) => void): void {
    let miss = Infinity, depth = Infinity;
    draw((a, b, thick) => {
      // (three's square comes out a hair below 0 dead centre)
      const d = Math.sqrt(Math.max(0, this.ray.distanceSqToSegment(a, b, TOWARD))) - thick, at = TOWARD.distanceTo(this.ray.origin);
      // squarely on it: its nearest limb there; else the limb it misses by least
      if (d <= 0 ? miss > 0 || at < depth : d < miss) { miss = Math.min(miss, d); depth = at; }
    });
    if (depth > this.groundAt + BURIED || miss > (this.square ? 0 : r < SMALL_R ? NEAR_SMALL : NEAR)) return;
    const on = miss <= 0;
    // squarely on a body beats near one; of two squarely on, the one in front; of two near, the nearer to the cursor
    if (on ? !this.on || depth < this.depth : !this.on && miss < this.miss) { this.best = i; this.on = on; this.depth = depth; this.miss = miss; }
  }
}
