/**
 * The ox (sim ox.ts), drawn with his own model and moves (tools/kit/fit_ox.py). His front hooves stand under his chest's point of the trail and
 * his hind ones under his hind part's; his back bends between them by turning two bones, `middle` and `chest`, about the world's up after the
 * move has posed them. Which move, and where in it, is read from the sim, so everybody sees him take the same step.
 * why: code/2026-12-29-the-ox-gets-his-body
 */
import * as THREE from 'three';
import { OX, OX_DOES, T, type OxNow } from '@wizard-sim/sim';
import oxUrl from '../../../../content/assets/ox/ox.glb?url';
import yokeUrl from '../../../../content/assets/ox/yoke.glb?url';
import { modelLoader } from '../world/gltf';
import { moodLit } from '../world/mood';

/** Where the middle of his hind hooves is as he stands, in his model's own units (+z is his nose); his front ones are OX.long before it. */
const HOOVES = -2.69;
/** The most either joint of his back turns (radians: past this his coat creases), how much more than the trail's own bend each takes, and how quickly it follows it (1/s). */
const BENDS = 0.44, TAKES = 1.35, FOLLOWS = 7;
/** The most his neck turns toward where he is going (radians), and how quickly (1/s). */
const LOOKS = 0.5, TURNS_HEAD = 2.5;
/** s one move takes to go over into the next, and into a shake of the head, which can't wait. */
const BLEND = 0.35, QUICK = 0.12;
/** How solid he is while somebody he would hide is behind him. */
const THIN = 0.6;
/** Where the yoke hangs from the bone of its name: its beam lies on his neck. */
export const YOKE_AT = [0, -1.55, -0.45] as const;
const UP = new THREE.Vector3(0, 1, 0);

/** How quickly he treads as he strains against what holds him, of the walk's own pace: his hooves slip. */
const SCRABBLES = 0.7;

type Move = 'walk' | 'back' | 'stand' | 'shake' | 'bellow' | 'lie-down' | 'sleep';
const MOVES: readonly Move[] = ['walk', 'back', 'stand', 'shake', 'bellow', 'lie-down', 'sleep'];

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (a: number, most: number): number => Math.max(-most, Math.min(most, a));

/**
 * How his back lies over three points of the ground, chest first (x east, y down the screen): the way his hips point (radians about the scene's
 * up), and how far each joint before them turns. Never more than BENDS each, so in a trail bent sharper than he can bend he cuts the corner.
 */
export function backOver(chest: readonly [number, number], middle: readonly [number, number], hind: readonly [number, number]): { hips: number; middle: number; chest: number } {
  const turn = (a: readonly [number, number], b: readonly [number, number]): number => Math.atan2(a[0] - b[0], a[1] - b[1]);
  const along = turn(chest, hind), each = clamp((wrap(turn(chest, middle) - turn(middle, hind)) / 2) * TAKES, BENDS);
  return { hips: along - each, middle: each, chest: each };
}

/** The move the sim has him in, and s into it. `since`: how much of a tick the picture is behind the sim's newest. */
export function oxMove(o: OxNow, since: number, scale: number, strides: Record<string, number>, lengths: Record<string, number>, t: number): [Move, number] {
  const loop = (s: number, m: Move): number => { const l = lengths[m]; return ((s % l) + l) % l; };
  if (o.does === OX_DOES.lies) { const s = Math.max(0, o.t - 1 + since) / 60; return s < lengths['lie-down'] ? ['lie-down', s] : ['sleep', loop(s - lengths['lie-down'], 'sleep')]; }
  if (o.shakes) return ['shake', Math.min(lengths.shake, (T(OX.shakes) - o.shakes + 1 - since) / 60)];
  if (o.does === OX_DOES.walks || o.does === OX_DOES.backs) {
    const m = o.does === OX_DOES.walks ? 'walk' : 'back';
    return [m, loop(((o.went - (o.speed / 60) * since) / (strides[m] * scale)) * lengths[m], m)];
  }
  if (o.does === OX_DOES.strains) return ['walk', loop(t * SCRABBLES, 'walk')];
  const called = (o.t % T(OX.bellows)) / 60;
  if (o.does === OX_DOES.bellows && called < lengths.bellow) return ['bellow', called];
  return ['stand', loop(t, 'stand')];
}

export class OxModel {
  readonly group = new THREE.Group();
  private mixer: THREE.AnimationMixer | null = null;
  private readonly actions = new Map<Move, THREE.AnimationAction>();
  private readonly lengths: Record<string, number> = {};
  private strides: Record<string, number> = {};
  private scale = 1;
  /** The bones the code turns, and how the move itself left each: the mixer only writes what has changed since its last write. */
  private bones: Record<'hind' | 'middle' | 'chest' | 'neck', THREE.Object3D> | null = null;
  private readonly posed = { middle: new THREE.Quaternion(), chest: new THREE.Quaternion(), neck: new THREE.Quaternion() };
  /** What his yoke hangs in, on the bone of its name: the fight for it (furrow-yard.ts) moves it there. */
  readonly yokeAt = new THREE.Group();
  /** What the yoke is painted with, once it is there. */
  readonly yokeMats: THREE.MeshStandardMaterial[] = [];
  private yoke: Promise<THREE.Object3D> | null = null;
  private yoked = false;
  private readonly mats: THREE.Material[] = [];
  private readonly q = new THREE.Quaternion();
  private readonly r = new THREE.Quaternion();
  private readonly v = new THREE.Vector3();
  /** Joints and neck as drawn now; null until he is first drawn. */
  private now: { bend: number; look: number } | null = null;
  private solid = 1;

  /** Has his model come, and does he stand where he is? Until then `yokeAt` lies at the scene's origin. */
  get drawn(): boolean { return !!this.now; }

  constructor() {
    this.yokeAt.position.set(...YOKE_AT);
    void modelLoader().loadAsync(oxUrl).then((g) => {
      const { scale, strides } = g.asset.extras as { scale: number; strides: Record<string, number> };
      this.scale = scale; this.strides = strides;
      this.dress(g.scene, this.mats);
      const bone = (n: string): THREE.Object3D => g.scene.getObjectByName(n)!;
      this.bones = { hind: bone('hind'), middle: bone('middle'), chest: bone('chest'), neck: bone('neck') };
      for (const k of ['middle', 'chest', 'neck'] as const) this.posed[k].copy(this.bones[k].quaternion);
      bone('yoke').add(this.yokeAt);
      this.mixer = new THREE.AnimationMixer(g.scene);
      for (const m of MOVES) {
        const a = this.mixer.clipAction(g.animations.find((c) => c.name === m)!);
        a.setEffectiveTimeScale(0).setEffectiveWeight(m === 'stand' ? 1 : 0).play();
        this.actions.set(m, a); this.lengths[m] = a.getClip().duration;
      }
      g.scene.scale.setScalar(scale);
      this.group.add(g.scene);
    }).catch((e) => console.warn('no ox to draw', e));
  }

  /** `to`: the materials that go thin with him. */
  private dress(o: THREE.Object3D, to: THREE.Material[]): void {
    o.traverse((x) => {
      const m = x as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = true; m.raycast = () => {};
      if (m.isSkinnedMesh) m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2.4, 0), 6.5); // (holds every move and bend)
      const mat = m.material as THREE.Material; moodLit(mat);
      if (!to.includes(mat)) to.push(mat);
    });
  }

  /** Puts his yoke on him, or takes it off. It is fetched when he first wears it, and stays solid while he is thin. */
  wear(yoke: boolean): void {
    this.yoked = yoke;
    if (yoke) this.yoke ??= modelLoader().loadAsync(yokeUrl).then(({ scene }) => { this.dress(scene, this.yokeMats); return scene; });
    void this.yoke?.then((y) => { if (this.yoked) this.yokeAt.add(y); else y.removeFromParent(); }).catch((e) => { this.yoke = null; console.warn('no yoke to draw', e); });
  }

  /** Stands him over the three scene points along his back, chest first. `alpha`: how far the picture is from the sim's last tick to its newest; `t`: s; `seen`: somebody he would hide is behind him, so he is drawn thin. `bellows`: s into the bellow he gives while the world stands still (sim moment.ts), whatever else he is at. */
  pose(o: OxNow, at: readonly THREE.Vector3[], alpha: number, t: number, dt: number, seen: boolean, bellows?: number): void {
    if (!this.bones || !this.mixer) return;
    dt = Math.max(0, Math.min(0.1, dt)); // (the clock can jump, also back)
    const [c, m, h] = at, b = this.bones, fresh = !this.now, ease = (rate: number): number => (fresh ? 1 : 1 - Math.exp(-dt * rate));
    const [move, s]: [Move, number] = bellows === undefined ? oxMove(o, 1 - alpha, this.scale, this.strides, this.lengths, t) : ['bellow', Math.min(bellows, this.lengths.bellow - 1e-3)];
    const step = fresh ? 1 : dt / (move === 'shake' ? QUICK : BLEND);
    let all = 0;
    for (const [k, a] of this.actions) { const to = k === move ? 1 : 0; a.weight += clamp(to - a.weight, step); all += a.weight; }
    for (const [k, a] of this.actions) { if (k === move) a.time = s; a.setEffectiveWeight(a.weight / all); }
    for (const k of ['middle', 'chest', 'neck'] as const) b[k].quaternion.copy(this.posed[k]);
    this.mixer.update(0);
    for (const k of ['middle', 'chest', 'neck'] as const) this.posed[k].copy(b[k].quaternion);

    const lies = backOver([c.x, c.z], [m.x, m.z], [h.x, h.z]);
    this.now ??= { bend: 0, look: 0 };
    this.now.bend += (lies.middle - this.now.bend) * ease(FOLLOWS);
    const bend = this.now.bend, hips = lies.hips + lies.middle - bend, face = Math.PI / 2 - o.face * Math.PI * 2;
    // (standing he keeps his head as the move has it)
    const goes = o.does === OX_DOES.walks || o.does === OX_DOES.backs;
    this.now.look += ((goes ? clamp(wrap(face - hips - bend * 2), LOOKS) : 0) - this.now.look) * ease(TURNS_HEAD);
    this.q.copy(b.hind.quaternion);
    this.turn(b.middle, bend); this.turn(b.chest, bend); this.turn(b.neck, this.now.look);

    // hips first, then the whole of him moved along so that what his bent back falls short by is shared between his front and hind hooves
    const g = this.group, k = this.scale, joint = (z: number): number => (z - HOOVES) * k;
    const parts = [[hips, joint(-1.58)], [hips + bend, 1.4 * k], [hips + bend * 2, OX.long - joint(-0.18)]] as const;
    let x = 0, z = 0;
    for (const [a, l] of parts) { x += Math.sin(a) * l; z += Math.cos(a) * l; }
    const sx = (c.x - h.x - x) / 2, sz = (c.z - h.z - z) / 2, far = Math.hypot(c.x - h.x, c.z - h.z) || 1;
    g.rotation.set(-Math.atan2(c.y - h.y, far), hips, 0, 'YXZ');
    g.position.set(h.x + sx, h.y, h.z + sz).sub(this.v.set(0, 0, HOOVES * k).applyEuler(g.rotation));

    this.solid += ((seen ? THIN : 1) - this.solid) * ease(9);
    const thin = this.solid < 0.985;
    for (const mat of this.mats) { if (mat.transparent !== thin) { mat.transparent = thin; mat.needsUpdate = true; } mat.opacity = thin ? this.solid : 1; }
  }

  /** Turns a bone `a` radians about the model's up; `q` is how its parent lies in the model, and then how it does. */
  private turn(bone: THREE.Object3D, a: number): void {
    this.r.copy(this.q).invert().multiply(this.v4.setFromAxisAngle(UP, a)).multiply(this.q);
    bone.quaternion.premultiply(this.r);
    this.q.multiply(bone.quaternion);
  }
  private readonly v4 = new THREE.Quaternion();
}
