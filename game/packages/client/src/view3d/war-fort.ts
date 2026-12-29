/**
 * What stands on the small fort's wall (sim sledge.ts, tools/kit/buildings/war-fort.building.json): the timber that holds its walk, the snow that
 * lies on it, and the few soldiers who are left to keep it. They are scenery: they watch the slope, cheer when the wagon falls to pieces, and block
 * nothing. The stone is the building system's.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAX_SEATS, SLEDGE_DOES, SLEDGE_PHASE, type WarNow, type World } from '@wizard-sim/sim';
import { instance, litLook, model, pose, type Inst } from '../art/model-pose';
import { tag } from '../census';
import { moodLit } from '../world/mood';
import { BODY_SCALE } from './bodies';
import { hash } from './fx/math';

type Ground = (x: number, y: number) => THREE.Vector3;
/** u, from the gate's middle and the wall's: the walk's height, its inner edge, the parapet's top and its middle; from the gate that the wall begins, and that it ends. */
const WALK = 2.5, INNER = 2.5, PARAPET = { top: 3.75, at: -0.83, deep: 0.67 }, FROM = 5.8, TO = 29;
/** Who keeps the wall: a model, where (u east of the gate, u south of the wall's middle), and what they do while they wait and when they are glad. */
const SOLDIERS: readonly { slug: string; at: readonly [number, number]; move: string; glad: string }[] = [
  { slug: 'guard', at: [-17.5, 0.5], move: 'idle', glad: 'wave' },
  { slug: 'young-soldier~gate', at: [-13.6, 0.75], move: 'idle', glad: 'wave' },
  { slug: 'old-soldier', at: [-8.4, 0.5], move: 'idle', glad: 'point' },
  { slug: 'young-soldier~guard', at: [8.6, 0.6], move: 'idle', glad: 'wave' },
  { slug: 'guard', at: [12.4, 0.5], move: 'idle', glad: 'wave' },
  { slug: 'young-soldier', at: [18.2, 0.7], move: 'idle', glad: 'wave' },
];

/** Beams, posts and rails, in one mesh; `y` up, `z` south. */
function timber(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], box = (w: number, h: number, d: number, x: number, y: number, z: number, turn = 0): void => { parts.push(new THREE.BoxGeometry(w, h, d).rotateZ(turn).translate(x, y, z)); };
  for (const s of [-1, 1]) {
    const mid = s * (FROM + TO) / 2, long = TO - FROM;
    box(long, 0.34, 0.42, mid, WALK - 0.05, INNER + 0.1);   // the beam the walk's boards end on
    box(long, 0.22, 0.95, mid, PARAPET.top + 0.1, PARAPET.at);   // and the board on the parapet
    for (let k = 0; k * 3.3 < long; k++) {
      const x = s * (FROM + 0.45 + k * 3.3), lean = (hash(k * 3.7 + s) - 0.5) * 0.05;
      box(0.46, WALK + 1.15, 0.46, x, (WALK + 1.15) / 2, INNER + 0.24, lean);
      box(0.4, 1.7, 0.3, x, PARAPET.top - 0.55, PARAPET.at + 0.5, -lean);
    }
    box(long, 0.2, 0.2, mid, WALK + 0.92, INNER + 0.24);   // the rail on the inside
  }
  const g = mergeGeometries(parts)!; for (const p of parts) p.dispose();
  return g;
}
/** Iron plates where the posts meet the beams. */
function plates(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) for (let k = 0; k * 3.3 < TO - FROM; k++) parts.push(new THREE.BoxGeometry(0.56, 0.42, 0.1).translate(s * (FROM + 0.45 + k * 3.3), WALK - 0.05, INNER + 0.49));
  const g = mergeGeometries(parts)!; for (const p of parts) p.dispose();
  return g;
}
/** Snow where nobody walks: along the parapet, on the posts by the gate and the heads of the inner posts. */
function snow(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], heap = (x: number, y: number, z: number, w: number, h: number, d: number): void => {
    const g = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position as THREE.BufferAttribute;
    // (a sphere's half, squared off toward the board it lies on)
    for (let k = 0; k < p.count; k++) { const a = p.getX(k), c = p.getZ(k), q = Math.max(Math.abs(a), Math.abs(c)) || 1, r = Math.hypot(a, c) / q || 1, m = 1 + (r - 1) * 0.65; p.setXYZ(k, a * m * w, p.getY(k) * h, c * m * d); }
    g.computeVertexNormals(); parts.push(g.translate(x, y, z));
  };
  for (const s of [-1, 1]) {
    for (let x = FROM + 0.7, k = 0; x < TO; k++) { const w = 0.8 + 1.5 * hash(k * 2.9 + s); if (hash(k * 7.3 + s * 2) > 0.14) heap(s * (x + w), PARAPET.top + 0.2, PARAPET.at, w * 1.06, 0.16 + 0.16 * hash(k + s), 0.5); x += w * 2; }
    for (let k = 0; k * 3.3 < TO - FROM; k++) if (hash(k * 5.1 + s) > 0.25) heap(s * (FROM + 0.45 + k * 3.3), WALK + 1.15, INNER + 0.24, 0.27, 0.16, 0.27);
    for (const [z, w, h] of [[-0.75, 0.86, 0.42], [0.5, 0.8, 0.3]]) heap(s * (4.92 + 0.1 * z), 4.36, z, w, h, 0.85);
  }
  const g = mergeGeometries(parts)!; for (const p of parts) p.dispose();
  return g;
}

export class WarFort {
  readonly group = new THREE.Group();
  private readonly people: ({ holder: THREE.Group; inst: Inst } | null)[] = SOLDIERS.map(() => null);
  constructor() {
    this.group.name = 'war-fort';
    const put = (geo: THREE.BufferGeometry, color: string, roughness: number): void => { const mat = new THREE.MeshStandardMaterial({ color, roughness }), m = new THREE.Mesh(geo, mat); moodLit(mat); m.castShadow = m.receiveShadow = true; m.raycast = () => {}; this.group.add(m); };
    put(timber(), '#74502f', 0.95); put(plates(), '#5b616b', 0.6); put(snow(), '#eef3ff', 0.95);
  }
  /** `x`, `y`: the middle of the gate, in the wall. */
  sync(w: World, q: WarNow, x: number, y: number, t: number, ground: Ground): void {
    this.group.position.copy(ground(x, y));
    const glad = q.does === SLEDGE_DOES.wreck && q.phase !== SLEDGE_PHASE.lines ? (q.phase === SLEDGE_PHASE.won ? 9 : q.t / 60) : -1;
    SOLDIERS.forEach((p, n) => {
      const m = model(p.slug);
      if (!m) return;   // (still loading)
      let e = this.people[n];
      if (!e) {
        const inst = instance(p.slug, m, litLook), holder = tag(new THREE.Group(), 'bodies');
        inst.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = o.receiveShadow = true; o.raycast = () => {}; } });
        holder.scale.setScalar(BODY_SCALE); holder.add(inst.root); holder.position.set(p.at[0], WALK, p.at[1]); this.group.add(holder);
        e = this.people[n] = { holder, inst };
      }
      e.holder.updateMatrixWorld(true);
      // they look at the wagon, or at whoever leads the party when there is nothing left of it
      let to = [q.x, q.y];
      if (q.phase === SLEDGE_PHASE.waits) for (let s = MAX_SEATS - 1; s >= 0; s--) if (w.seats.active[s]) to = [w.bodies.x[s], w.bodies.y[s]];
      const move = glad >= 0 && glad < 7 + n * 0.4 && m.meta.clips[p.glad] ? p.glad : p.move, long = m.meta.clips[move]?.duration ?? 1;
      const face = Math.atan2(to[1] - (y + p.at[1]), to[0] - (x + p.at[0]));
      pose(e.inst, m, { move, t: (t + n * 1.37) % long, face, flash: false, hl: 0.12, now: t, props: [] }, `fort ${p.slug}`);
    });
  }
}
