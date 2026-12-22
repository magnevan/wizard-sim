/**
 * The scene's people: scenery characters (the infirmary's wounded, nurses, guard and groundskeeper, the guards' yard's soldiers), drawn by the client
 * only. The sim doesn't know them: they block nothing, take no hits and are the same on every peer because they follow
 * the clock, not the game. Each stands, sits or lies by a named piece of the room's kit scene (its `src`), in that
 * piece's frame, and loops one clip of its live model (tools/sprites-3d/export.sh) from its own start, so a ward doesn't
 * breathe in step.
 *
 * ?folk=0 leaves them out.
 */
import * as THREE from 'three';
import { instance, litLook, model, pose, type Inst } from '../art/model-pose';
import { yOf, type KitData } from '../world/kit-render';
import { BODY_SCALE } from './bodies';
import { optOn } from '../dev-options';

/**
 * One person: by piece `at` (its src in the compiled scene), `along` u toward the piece's front and `side` u to its
 * right, `up` u over the ground (a cot's canvas), turned `turn` radians from the piece's front (clockwise on screen).
 * `move` is a clip of the model's; `hold` stops it at that time (a still pose), `from` starts its loop that far in, `rest`
 * waits that long (s) on its last pose before it goes again.
 */
interface Person { slug: string; at: string; move: string; along?: number; side?: number; up?: number; turn?: number; hold?: number; from?: number; rest?: number }

/** u from the ground to a cot's canvas, where a lying body's back is. */
const COT_TOP = yOf(0.5);
/** u toward a cot's head from its middle, where a lying body's hips go (its head then reaches the pillow). */
const COT_HIPS = -0.25;

const lying = (slug: string, at: string, move: string, from = 0, turn = 0): Person =>
  ({ slug, at, move, along: COT_HIPS * (turn ? -1 : 1), up: COT_TOP, turn, from });

/** By room: who is there. */
const FOLK: Record<string, Person[]> = {
  infirmary: [
    // the west tents: most cots taken, a few empty
    lying('wounded', 'cot-w1-1', 'sleep', 0.4),
    lying('wounded2', 'cot-w1-2', 'groan', 1.1),
    lying('wounded', 'cot-w1-3', 'toss', 3, Math.PI),   // the toss lies the other way round (sprites-3d README)
    lying('wounded2', 'cot-w2-1', 'sleep', 0.9),
    lying('wounded', 'cot-w2-2', 'groan', 0.3),   // not sitlie: it lies down with both arms flung out past the cot
    lying('wounded2', 'cot-w2-4', 'toss', 7, Math.PI),
    lying('wounded2', 'cot-n1-1', 'sleep', 0.2),
    lying('wounded', 'cot-n1-2', 'groan', 0.6),
    lying('wounded', 'cot-n1-4', 'sleep', 1.3),
    lying('wounded2', 'cot-e1-2', 'sleep', 0.7),
    lying('wounded', 'cot-e1-3', 'groan', 1.7),
    lying('wounded', 'cot-e2-1', 'toss', 11, Math.PI),
    lying('wounded2', 'cot-e2-3', 'sleep', 1.5),
    // nurses: one kneels at a cot's side, one fetches by the triage stool, one stands looking over the east ward
    { slug: 'nurse', at: 'cot-w1-2', move: 'kneel', side: 1.9, turn: -Math.PI / 2, hold: 0.25 },
    { slug: 'nurse', at: 'triage-stool-n1', move: 'fetch', side: 1.4, from: 2 },
    { slug: 'nurse', at: 'cot-e1-2', move: 'look', along: 3, turn: Math.PI, from: 4 },
    // the groundskeeper weeding the near field
    { slug: 'groundskeeper', at: 'field-5', move: 'weed', along: 4.2, turn: Math.PI },
    // the guard at the road out, on the paving's edge by the last lamp, facing back along the road
    { slug: 'guard', at: 'road-lamp-4', move: 'wave', along: 1.6, turn: Math.PI / 2, from: 1 },
  ],
};
// the one world has the infirmary's scene set into it, its pieces named `infirmary.<src>` (tools/kit/compose.py)
FOLK.opening = FOLK.infirmary.map((p) => ({ ...p, at: `infirmary.${p.at}` }));
// the guards' yard's three soldiers, by the wall across from the orderly and well off the drum's ring: the young one at his
// sword cut by the weapon rack (as near the wall as his swing clears it), the old one teaching him, the one with his arm
// in a sling watching from the bench. At the edge of her walk (BOUT.keepR) the sergeant can brush past them
FOLK.opening.push(
  { slug: 'sling-soldier', at: 'guards-bench-3', move: 'sit', along: 0.36, up: 0.1 },
  { slug: 'young-soldier', at: 'guards-rack-1', move: 'practise', along: 2, side: -3.6, turn: 0.9, rest: 1.3 },
  { slug: 'old-soldier', at: 'guards-rack-1', move: 'teach', along: 2.5, side: -6.5, turn: 1.7, from: 1 },
);

/** How far from what the camera looks at people are drawn, in heights of the view (Camera3D.viewH): past the screen's corners, and their shadows. */
const REACH = 2;

interface Shown { p: Person; inst: Inst; holder: THREE.Group; face: number }

export class Townsfolk {
  readonly group = new THREE.Group();
  private shown: Shown[] = [];
  private waiting: { p: Person; x: number; y: number; z: number; face: number }[] = [];
  private built: KitData | null = null;

  constructor(parent: THREE.Object3D) {
    this.group.name = 'townsfolk';
    parent.add(this.group);
  }

  /** Place the people of the scene built now (once per built scene). `ground` is the floor's height at a scene point. */
  sync(room: string, data: KitData | undefined, ground: (x: number, z: number) => number): void {
    if (!data || data === this.built) return;
    this.clear();
    this.built = data;
    if (!optOn('folk')) return;
    const bySrc = new Map(data.instances.filter((i) => i.src).map((i) => [i.src!, i]));
    for (const p of FOLK[room] ?? []) {
      const it = bySrc.get(p.at);
      if (!it) { console.warn('townsfolk: no piece', p.at, 'in', room); continue; }
      const fx = Math.cos(it.rot), fz = Math.sin(it.rot);   // the piece's front, in scene x and z
      const x = it.x + fx * (p.along ?? 0) - fz * (p.side ?? 0), z = it.y + fz * (p.along ?? 0) + fx * (p.side ?? 0);
      const g = ground(x, z);
      this.waiting.push({ p, x, y: (Number.isNaN(g) ? yOf(it.h) : g) + (p.up ?? 0), z, face: it.rot + (p.turn ?? 0) });
    }
  }

  /**
   * Pose everyone near the view for this moment (s, the page's clock); people whose model hasn't loaded yet join when it
   * has. Those out of reach leave the scene, so a place across the map costs nothing. `at` is what the camera looks at.
   */
  update(now: number, at: { x: number; z: number }, viewH: number): void {
    const reach2 = (REACH * viewH) ** 2, near = (x: number, z: number) => (x - at.x) ** 2 + (z - at.z) ** 2 < reach2;
    for (let k = this.waiting.length - 1; k >= 0; k--) {
      const w = this.waiting[k];
      if (!near(w.x, w.z)) continue;
      const m = model(w.p.slug);
      if (!m) continue;
      const inst = instance(w.p.slug, m, litLook);
      inst.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      const holder = new THREE.Group();
      holder.position.set(w.x, w.y, w.z);
      holder.scale.setScalar(BODY_SCALE);
      holder.add(inst.root);
      this.shown.push({ p: w.p, inst, holder, face: w.face });
      this.waiting.splice(k, 1);
    }
    for (const s of this.shown) {
      if (!near(s.holder.position.x, s.holder.position.z)) { s.holder.removeFromParent(); continue; }
      if (!s.holder.parent) this.group.add(s.holder);
      const m = model(s.p.slug)!, dur = m.meta.clips[s.p.move]?.duration ?? 1;
      const t = s.p.hold ?? Math.min((now + (s.p.from ?? 0)) % (dur + (s.p.rest ?? 0)), dur - 1e-3);
      s.holder.updateMatrixWorld(true);
      pose(s.inst, m, { move: s.p.move, t, face: s.face, flash: false });
    }
  }

  private clear(): void {
    for (const s of this.shown) s.inst.root.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.isMesh) for (const mat of [mesh.material].flat()) mat.dispose(); });
    this.group.clear();
    this.shown = []; this.waiting = []; this.built = null;
  }
}
