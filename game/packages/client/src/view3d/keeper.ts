/**
 * The water well's keeper (sim basin.ts): she stands safe on the old ward stone while the well burns round her, shakes
 * her wrench at whoever comes and points out what is wrong; once the well is steady and the fire is dead she walks round
 * to the chain of buckets and goes back to work on it. Read from w.basin; only where she has walked to is kept here.
 */
import * as THREE from 'three';
import { BASIN, BASIN_PHASE, BTAG, EL, KIND, MAX_SEATS, N_EL, T, basinPhase, basinSite, basinTicks, saying, type World } from '@wizard-sim/sim';
import { instance, litLook, model, pose, type Inst } from '../art/model-pose';
import { BODY_SCALE } from './bodies';
import { OldStone, SLAB } from './old-stone';
import type { Warded } from './fx/ward';

const SLUG = 'well-keeper';
/** The ward stone's middle and where she stands on it, counted from the well, u. */
const STONE = BASIN.stone, STANDS = BASIN.keeper;
/** Her way to the chain once the fire is dead, counted from the well, the way she faces there (rad), and u/s she walks. */
const WAY = [[7.6, 3], [11.7, 0.7]] as const, WORKS = -0.9, WALK = 1.9;
/** s she shakes her wrench at you, and then points; the way her arm points from the way she faces, rad. */
const SHAKES = 4.84, POINTS = 4.84, ARM = -0.75;
const BLEND = 0.12;
/** The stone's ward (sim old-stone.ts), and how tall she stands in it, u. */
const WARDED = new Uint8Array(N_EL), TALL = 1.75;
WARDED[EL.fire - 1] = 1;
const NOBODY: readonly Warded[] = [];

type Ground = (x: number, y: number) => THREE.Vector3;

export class Keeper {
  readonly group = new THREE.Group();
  private stone = new OldStone(['shield', 'fire']);
  private holder = new THREE.Group();
  private inst: Inst | null = null;
  private face = Math.PI / 2;
  /** Which leg of WAY she is on, and where she is (counted from the well). */
  private leg = 0;
  private at: [number, number] = [STANDS[0], STANDS[1]];
  private last = -Infinity;
  private skin: Warded['mesh'] | undefined;
  /** Herself in the stone's ward, while it is lit and she is on it. */
  warded: readonly Warded[] = NOBODY;

  constructor() {
    this.holder.scale.setScalar(BODY_SCALE);
    this.group.add(this.stone.group, this.holder);
  }

  /** `lit`: how lit the stone is, 0 to 1. */
  sync(w: World, t: number, ground: Ground, lit: number): void {
    const o = basinSite(w.def)!, p = basinPhase(w), away = Math.abs(t - this.last) > 1, dt = Math.min(0.1, Math.max(0, t - this.last));
    this.last = t;
    this.stone.group.position.copy(ground(o.well[0] + STONE[0], o.well[1] + STONE[1]));
    this.stone.group.rotation.y = 0.05;
    this.stone.sync(lit, t);
    const m = model(SLUG);
    if (!m) return;
    if (!this.inst) {
      this.inst = instance(SLUG, m, litLook);
      this.inst.root.traverse((q) => { if ((q as THREE.Mesh).isMesh) q.castShadow = q.receiveShadow = true; });
      this.skin = this.inst.root.getObjectByProperty('isSkinnedMesh', true) as THREE.SkinnedMesh | undefined;
      this.holder.add(this.inst.root);
    }
    const free = p > BASIN_PHASE.calm || (p === BASIN_PHASE.calm && basinTicks(w) > T(BASIN.leaves));
    // whoever comes by long after finds her at work
    if (away && p > BASIN_PHASE.calm) { this.leg = WAY.length; this.at = [...WAY[WAY.length - 1]]; }
    let move = 'idle', at = t, face = Math.PI / 2;
    if (!free) {
      this.leg = 0; this.at = [STANDS[0], STANDS[1]];
      const x = o.well[0] + STANDS[0], y = o.well[1] + STANDS[1], you = nearest(w, x, y, (i) => i < MAX_SEATS && w.bodies.kind[i] === KIND.wizard);
      const foe = nearest(w, x, y, (i) => w.basin!.tag[i] === BTAG.pack && w.bodies.kind[i] === KIND.enemy);
      if (you !== undefined) face = you;
      if (p === BASIN_PHASE.well) {
        const c = t % (SHAKES + POINTS);
        move = foe === undefined && !saying(w, 'nowTheWell') ? 'say' : 'shake';
        if (foe !== undefined && c > SHAKES) { move = 'point'; face = foe - ARM; }
      } else if (p === BASIN_PHASE.calm) move = 'idle';
    } else if (this.leg < WAY.length) {
      const [tx, ty] = WAY[this.leg], dx = tx - this.at[0], dy = ty - this.at[1], left = Math.hypot(dx, dy), go = Math.min(left, WALK * dt);
      if (left < 0.05) this.leg++; else { this.at[0] += (dx / left) * go; this.at[1] += (dy / left) * go; }
      face = left < 0.05 ? this.face : Math.atan2(dy, dx); move = 'walk';
    } else { face = WORKS; move = 'mend'; }
    const pos = ground(o.well[0] + this.at[0], o.well[1] + this.at[1]);
    this.holder.position.copy(pos);
    if (Math.abs(this.at[0] - STONE[0]) < SLAB.w / 2 && Math.abs(this.at[1] - STONE[1]) < SLAB.d / 2) this.holder.position.y += SLAB.h;
    this.face += Math.atan2(Math.sin(face - this.face), Math.cos(face - this.face)) * (1 - Math.exp(-dt * 8));
    this.holder.updateMatrixWorld(true);
    const c = m.meta.clips[move], dur = c?.duration ?? 1;
    if (move === 'walk') at = (t * WALK / ((c.stride ?? 1) * BODY_SCALE)) * dur;
    if (!this.skin || !lit || free) this.warded = NOBODY;
    else if (this.warded === NOBODY) this.warded = [{ mesh: this.skin, x: o.well[0] + STANDS[0], z: o.well[1] + STANDS[1], h: TALL, els: WARDED }];
    pose(this.inst, m, { move, t: at % dur, face: this.face, flash: false, hl: BLEND, now: t }, SLUG);
  }
}

/** The way (rad) from (x, y) to the nearest body that `is` what is meant, or undefined where there is none. */
function nearest(w: World, x: number, y: number, is: (i: number) => boolean): number | undefined {
  const b = w.bodies;
  let best = Infinity, way: number | undefined;
  for (let i = 0; i < b.kind.length; i++) {
    if (!b.kind[i] || !is(i)) continue;
    const d = Math.hypot(b.x[i] - x, b.y[i] - y);
    if (d < best) { best = d; way = Math.atan2(b.y[i] - y, b.x[i] - x); }
  }
  return way;
}
