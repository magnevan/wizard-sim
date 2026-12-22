/**
 * The knots a blade can cut, drawn: the infirmary's (sim infirmary.ts) as balls of thick green cane with big pink flowers, which nothing else
 * that grows has, and what every blow on one does. It shakes and throws leaves, petals and splinters, each blow cuts one of its loops
 * right out, and the last leaves dry stumps. The thorn clumps on the way there are grown by road.ts and answer the same way.
 * why: code/2026-12-22-a-knot-answers-every-blow
 */
import * as THREE from 'three';
import { MAX_SEATS, infirmaryScenePrefix, infirmaryWell, lineKnots, vineSceneId, wellKnots, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { M } from '../world/kit-render';
import { knotVines, overgrowthSlot, setOvergrowth, shakeOvergrowth, thicketOvergrowth, type Vine } from '../world/overgrowth';
import type { Cuttings } from './cuttings';
import { freeze } from './kit-batch';

type Ground = (x: number, y: number) => THREE.Vector3;

/** u from the well: the knots are grown once a wizard is this near. */
const NEAR = 60;
/** m: how high a knot stands at the well, and on a line. s: how fast a blow's loop goes. */
const SIZE = 0.85, LINE_SIZE = 1.15;
export const KNOT_FADE = 0.22;
/** m: how far a blow throws the knot aside, the vines it holds, and the well's own. */
export const KNOT_THROW = 0.16;
const ARM_THROW = 0.1, WELL_THROW = 0.05;

/** What is left of each knot as last seen, so the frame a blow lands on it is known. A knot that grows back (a new world, a rollback) says nothing. */
export class Bitten {
  private left = new Map<string, number>();
  reset(): void { this.left.clear(); }
  /** What `id` has left now: was it bitten since last asked? */
  by(id: string, left: number): boolean {
    const was = this.left.get(id);
    this.left.set(id, left);
    return was !== undefined && left < was - 0.02;
  }
}

/** Which way a blow on something at (x, y) throws it: away from the nearest wizard (a unit). */
export function thrownFrom(w: World, x: number, y: number): [number, number] {
  let best = Infinity, dx = 0, dy = -1;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s]) continue;
    const ax = x - w.bodies.x[s], ay = y - w.bodies.y[s], d = Math.hypot(ax, ay);
    if (d < best && d > 0.01) { best = d; dx = ax / d; dy = ay / d; }
  }
  return [dx, dy];
}

interface Knot { id: string; holds: string; x: number; y: number; left: number; size: number; hold: number }

export class VineKnots {
  private group = tag(new THREE.Group(), 'foliage');
  private world: World | null = null;
  private bitten = new Bitten();

  constructor(private cuttings: Cuttings) {}

  hide(): void { this.group.removeFromParent(); this.world = null; }

  sync(w: World, root: THREE.Object3D, ground: Ground): void {
    const well = infirmaryWell(w.def);
    if (!well) { this.hide(); return; }
    // a new world, or a scene rebuilt under us (its overgrowth groups forgotten): grown afresh
    if (w !== this.world || this.group.parent !== root) {
      if (!near(w, well)) return;
      this.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
      this.group.clear(); this.bitten.reset(); this.world = w; root.add(this.group);
      this.grow(knotsOf(w), ground);
    }
    this.group.visible = near(w, well);
    if (!this.group.visible) return;
    for (const k of knotsOf(w)) {
      setOvergrowth(k.id, k.left, KNOT_FADE);
      if (!this.bitten.by(k.id, k.left)) continue;
      shakeOvergrowth(k.id, KNOT_THROW);
      shakeOvergrowth(k.holds, k.hold);
      const at = ground(k.x, k.y), floor = at.y, [dx, dz] = thrownFrom(w, k.x, k.y);
      this.cuttings.burst(new THREE.Vector3(at.x, floor + k.size * M * 0.5, at.z), floor, dx, dz, k.size * M * 0.6, k.left <= 0);
    }
  }

  /** All of them as one mesh, each in an overgrowth group of its own. */
  private grow(knots: Knot[], ground: Ground): void {
    if (!knots.length) return;
    const from = ground(knots[0].x, knots[0].y).clone(), vines: Vine[] = [];
    knots.forEach((k, j) => {
      const slot = overgrowthSlot(k.id), p = ground(k.x, k.y);
      if (slot === undefined) return;
      setOvergrowth(k.id, k.left, 0);
      vines.push(...knotVines([(p.x - from.x) / M, (p.y - from.y) / M, (p.z - from.z) / M], slot, 301 + j, k.size));
    });
    if (!vines.length) return;
    const g = thicketOvergrowth(vines, 311, 0);
    g.scale.setScalar(M); g.position.copy(from); g.userData.noFade = true;
    this.group.add(g); g.updateWorldMatrix(true, true); freeze(g);
  }
}

/** Every knot of the infirmary: `holds` is the overgrowth it holds up, thrown `hold` m by a blow on it. */
function knotsOf(w: World): Knot[] {
  const pre = `${infirmaryScenePrefix(w.def)}knot-`;
  return [
    ...wellKnots(w).map((k, i) => ({ id: `${pre}well-${i}`, holds: vineSceneId(w.def, k.arm ?? 'well'), x: k.x, y: k.y, left: k.left, size: SIZE, hold: k.arm ? ARM_THROW : WELL_THROW })),
    ...lineKnots(w).map((k) => ({ id: `${pre}${k.group}`, holds: vineSceneId(w.def, k.group), x: k.x, y: k.y, left: k.left, size: LINE_SIZE, hold: ARM_THROW })),
  ];
}

function near(w: World, m: { x: number; y: number }): boolean {
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && Math.hypot(w.bodies.x[s] - m.x, w.bodies.y[s] - m.y) < NEAR) return true;
  return false;
}
