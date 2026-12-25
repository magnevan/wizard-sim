/**
 * The leafy arms round the infirmary's well can't be cut, but a blow at one is answered: it springs back and loses a few
 * leaves, and the tremor runs along the vines to the knots that can be, which jerk, throw off petals and glint as it gets there. So the
 * blow itself says where it should have gone. Seen only: the sim knows nothing of it.
 * why: design/2026-12-25-a-blow-at-the-wrong-vine
 */
import * as THREE from 'three';
import { MAX_SEATS, infirmaryWell, wellHeld, wellKnots, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { TREMORS, limbsOf, overgrowthLevel, shakeOvergrowth, tremble, type Limb } from '../world/overgrowth';
import type { Cuttings } from './cuttings';

type Ground = (x: number, y: number) => THREE.Vector3;

/** u from the well: where any of its vines are. */
const NEAR = 16;
/** u a blow reaches past its own reach (an arm is thick with leaves), and how high over the wizard's feet; how far to a side of where it goes it still meets one (the cosine). */
const LEAF = 0.45, HIGH = 3.4, SIDE = 0.25;
/** u of a knot's own rim: a blow that can reach one is the knot's to answer. */
const RIM = 0.9;
/** m a knot is thrown as the tremor gets to it. */
const THROWN = 0.3;
/** s after a blow that the nearest knots answer at the soonest: once the blow itself has been seen, and while they still look that way. */
const SOONEST = 0.45;
/** Glints on a knot: how many, s from one to the next, s each lasts, and u across at its widest. */
const GLINT = { many: 3, apart: 0.13, lasts: 0.55, wide: 2.3 } as const;
const MOVES = new Set(['strike', 'sweep', 'heavy']);

/** A knot the tremor is on its way to: `at` s by the clock it gets there. */
interface Coming { id: string; x: number; y: number; at: number; glints: boolean; shook: boolean }

/** The limb a blow from (x, y) towards the unit (dx, dy) meets, out to `reach` u, standing now: the nearest; `round`: it goes all the way round. */
export function limbMet(limbs: readonly Limb[], stands: (l: Limb) => boolean, x: number, y: number, floor: number, dx: number, dy: number, reach: number, round: boolean): Limb | undefined {
  let best: Limb | undefined, bd = reach + LEAF;
  for (const l of limbs) {
    const ax = l.x - x, ay = l.z - y, d = Math.hypot(ax, ay);
    if (d >= bd || l.y - floor > HIGH || (!round && ax * dx + ay * dy < SIDE * d) || !stands(l)) continue;
    bd = d; best = l;
  }
  return best;
}

export class VineArms {
  private limbs: Limb[] | null = null;
  private root: THREE.Object3D | null = null;
  private struck: { x: number; y: number; dx: number; dy: number; reach: number; round: boolean }[] = [];
  private coming: Coming[] = [];
  private stars: THREE.InstancedMesh | null = null;

  constructor(private scene: THREE.Object3D, private cuttings: Cuttings) {}

  /** After each shown step: the wizards' blows by the well. */
  afterStep(w: World): void {
    const well = w.inf && infirmaryWell(w.def);
    if (!well) return;
    for (const e of w.events) {
      if (e.kind !== 'move' || e.who < 0 || e.who >= MAX_SEATS || !e.amount || !MOVES.has(e.text ?? '') || Math.hypot(e.x - well.x, e.y - well.y) > NEAR) continue;
      const dx = (e.x2! - e.x) / e.amount, dy = (e.y2! - e.y) / e.amount;
      this.struck.push({ x: e.x, y: e.y, dx, dy, reach: e.amount, round: e.text === 'sweep' });
    }
  }

  hide(): void { this.struck.length = this.coming.length = 0; this.stars?.removeFromParent(); }

  /** `t`: s by the clock the view runs on. `ground`: a place of the sim as it lies in the scene, on its floor. */
  sync(w: World, root: THREE.Object3D, t: number, ground: Ground): void {
    if (root !== this.root) { this.root = root; this.limbs = null; this.hide(); }
    for (const s of this.struck.splice(0)) this.answer(w, root, t, ground, s);
    if (!this.coming.length) { this.stars?.removeFromParent(); return; }
    for (const c of this.coming) if (!c.shook && t >= c.at) { c.shook = true; shakeOvergrowth(c.id, THROWN); if (c.glints) { const g = ground(c.x, c.y); this.cuttings.puff(g, g.y); } }
    this.coming = this.coming.filter((c) => t < c.at + GLINT.many * GLINT.apart + GLINT.lasts && t > c.at - 5);
    this.glint(t, ground);
  }

  private answer(w: World, root: THREE.Object3D, t: number, ground: Ground, s: VineArms['struck'][number]): void {
    const knots = wellKnots(w).map((k, i) => ({ ...k, i })).filter((k) => k.left > 0);
    if (knots.some((k) => Math.hypot(k.x - s.x, k.y - s.y) < s.reach + RIM)) return;
    this.limbs ??= limbsOf(root);
    const from = ground(s.x, s.y).clone(), off = { x: from.x - s.x, z: from.z - s.y };
    const met = limbMet(this.limbs, (l) => { const k = overgrowthLevel(l.id) ?? 0, q = Math.max(0, Math.min(1, (k - l.lag) / (1 - l.lag))); return l.s < (l.len + 0.3) * q * q * (3 - 2 * q); }, from.x, from.z, from.y, s.dx, s.dy, s.reach, s.round);
    if (!met) return;
    const l = Math.hypot(met.x - from.x, met.z - from.z) || 1, dx = (met.x - from.x) / l, dz = (met.z - from.z) / l;
    tremble(met.x, met.z, dx, dz);
    this.cuttings.rustle(new THREE.Vector3(met.x, met.y, met.z), Math.min(from.y, met.y), dx, dz);
    const pre = `${infirmaryWell(w.def)!.id === 'well' ? '' : 'infirmary.'}knot-well-`;
    const next: Coming[] = knots.map((k) => ({ id: `${pre}${k.i}`, x: k.x, y: k.y, at: t + Math.max(SOONEST, Math.hypot(k.x + off.x - met.x, k.y + off.z - met.z) / TREMORS.runs), glints: !wellHeld(w), shook: false }));
    // (one that is on its way already, or glinting, has its turn first: whoever keeps swinging still sees it get to the far ones)
    this.coming = next.map((c) => this.coming.find((o) => o.id === c.id && o.at <= c.at) ?? c);
  }

  private glint(t: number, ground: Ground): void {
    const m = (this.stars ??= stars()), o = POSE;
    let n = 0;
    for (const c of this.coming) if (c.glints) for (let k = 0; k < GLINT.many; k++) {
      const q = (t - c.at - k * GLINT.apart) / GLINT.lasts;
      if (q <= 0 || q >= 1 || n >= m.instanceMatrix.count) continue;
      // on the side of it the camera sees: left, right and top of the ball
      const g = ground(c.x, c.y), a = [-0.55, 0.6, 0.05][k], up = [1.35, 1.1, 1.85][k];
      o.position.set(g.x + a, g.y + up, g.z + 0.35);
      o.rotation.set(0, 0, 0.3 * k + 0.5 * q); o.scale.setScalar(GLINT.wide * Math.sin(Math.PI * Math.sqrt(q)));
      o.updateMatrix(); m.setMatrixAt(n++, o.matrix);
    }
    m.count = n; m.instanceMatrix.needsUpdate = true;
    if (n && !m.parent) this.scene.add(m); else if (!n) m.removeFromParent();
  }
}
const POSE = new THREE.Object3D();

/** Four-pointed stars that turn to the camera, white in the middle and rose at the tips. */
function stars(): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy * 2.; vec4 p = modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.); p.xy += (instanceMatrix * vec4(position, 0.)).xy; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec2 vP; void main() { vec2 p = abs(vP); float r = length(p), s = max(0., 1. - r), k = s * s * (.022 / (.012 + p.x * p.y * 9. + .035 * r)) + 1.1 * (1. - smoothstep(0., .17, r)); gl_FragColor = vec4(mix(vec3(1., .45, .8), vec3(1., .97, .9), clamp(k, 0., 1.)) * min(k, 1.6), 1.); }',
  }), 4 * GLINT.many);
  m.count = 0; m.frustumCulled = false; m.renderOrder = 6;
  return tag(m, 'effects');
}
