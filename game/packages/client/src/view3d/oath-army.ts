/**
 * The army that marches through the hollow, drawn (sim oath-march.ts): the forks in its hands, its drummers' drums, and the gravestones
 * the king throws from the top of his barrow. A block that comes on has its forks level, and one that stands has them up: that and the way it
 * walks tell which lanes are open, with nothing painted on the ground. Each of the levy wears an iron hat and a dark rag, or it would be lost
 * against the sunlit chalk; the drummers' rags are red, and a crest stands on their hats. The bodies are the dead's own models (oath-people.ts poses them).
 * why: design/2026-12-29-the-army-marches
 */
import * as THREE from 'three';
import { BODY, ARCH, KIND, MARCH, MAX_BODIES, MAX_SEATS, OATH_PHASE, landDrum, marchNow, oathNow, oathSite, type MarchNow, type World } from '@wizard-sim/sim';
import drumUrl from '../../../../content/assets/goblins/wardrum.glb?url';
import { modelLoader } from '../world/gltf';
import { moodLit } from '../world/mood';
import { clearOf } from '../world/relief-map';
import { hash } from './fx/math';
import type { Thuds } from './oath-dust';
import { crestShape, forkShape, helmShape, ragShape, stoneShape } from './oath-props';

type Ground = (x: number, y: number) => THREE.Vector3;
const TAU = Math.PI * 2, clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
/** Per body how far its fork is down: 0 upright, 1 level, eased from frame to frame. */
export const LOWERED = new Float64Array(MAX_BODIES);
/** u from the butt of a fork that its right hand holds it. */
const HELD = 0.9;
/** A drum before whoever beats it: u ahead of them. */
export const DRUM_AHEAD = 1.15;
/** u up the top of the barrow is, where he stands and throws, and u up his hands are as a stone leaves them. */
export const PERCH = 5.15;
const HANDS_UP = 4.5;
/** u over the straight line that a stone goes. */
const ARC = 2.6;

const eased = (x: number): number => { const k = clamp(x); return k * k * (3 - 2 * k); };
/** Straight up from a point on the ground, a dark spot 1 u round with a soft rim: wide enough to show round the feet of whoever stands in it. */
function shadeMap(): THREE.DataTexture {
  const w = 48, px = new Uint8Array(w * w * 4);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const r = Math.hypot(x - w / 2 + 0.5, y - w / 2 + 0.5) / (w / 2), o = (y * w + x) * 4; px[o + 3] = Math.round(255 * eased((1 - r) / 0.55)); }
  const t = new THREE.DataTexture(px, w, w, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
/** A thigh bone to beat a drum with, along +y from the hand. */
const boneShape = (): THREE.BufferGeometry => new THREE.LatheGeometry([[0, -0.2], [0.1, -0.16], [0.09, -0.08], [0.045, 0], [0.045, 0.62], [0.1, 0.7], [0.12, 0.8], [0.07, 0.88], [0, 0.9]].map(([x, y]) => new THREE.Vector2(x, y)), 7);

/** How dark the levy's rags are, each its own, and the drummers' red. */
const RAGS = ['#2f2a2c', '#3b322b', '#2b3032', '#40322f'].map((c) => new THREE.Color(c)), RED = new THREE.Color('#9c2a1c');
/** u over the wearer's feet that its hat's brim is. */
const HAT_AT = 2;
/** A hat that has come off: s until it lies still, s it lies there, s it takes to go into the ground, and how many lie there at once. */
const HATS = { falls: 0.45, lies: 5, sinks: 0.8, most: 16 } as const;
interface Hat { at: THREE.Vector3; way: THREE.Quaternion; scale: number; ends: THREE.Vector3; turn: number; crest: boolean }
/** From the model as it was bound to its bones into the space of bone `b`: what is shaped round the model standing still goes along with that bone. */
function fromBone(b: THREE.Object3D, out: THREE.Matrix4): THREE.Matrix4 {
  const kept = BOUND.get(b); if (kept) return out.copy(kept);
  let skin: THREE.SkinnedMesh | undefined;
  for (let up: THREE.Object3D | null = b.parent; up && !skin; up = up.parent) up.traverse((o) => { if (!skin && o instanceof THREE.SkinnedMesh && o.skeleton.bones.includes(b as THREE.Bone)) skin = o; });
  if (!skin) return out.identity();
  out.multiplyMatrices(skin.skeleton.boneInverses[skin.skeleton.bones.indexOf(b as THREE.Bone)], skin.bindMatrix); BOUND.set(b, out.clone());
  return out;
}
const BOUND = new WeakMap<THREE.Object3D, THREE.Matrix4>();

export class OathArmy {
  readonly group = new THREE.Group();
  private readonly forks: THREE.InstancedMesh;
  private readonly stones: THREE.InstancedMesh;
  private readonly sticks: THREE.InstancedMesh;
  private readonly helms: THREE.InstancedMesh;
  private readonly rags: THREE.InstancedMesh;
  private readonly crests: THREE.InstancedMesh;
  /** Per body the hat it wore in the last frame; and those that have come off, with when (s). */
  private readonly worn = new Map<number, Hat>();
  private loose: (Hat & { t: number })[] = [];
  private drums: THREE.InstancedMesh | null = null;
  private readonly shades: THREE.Mesh[] = [];
  private readonly o = new THREE.Object3D();
  private eased = 0;
  /** The stones that were in the air in the last frame, and whether he was on his way down. */
  private flew: { x2: number; y2: number; k: number }[] = [];
  private leapt = false;

  constructor(private readonly thuds: Thuds) {
    const many = (g: THREE.BufferGeometry, m: THREE.MeshStandardMaterial, n: number): THREE.InstancedMesh => { moodLit(m); const i = new THREE.InstancedMesh(g, m, n); i.castShadow = i.receiveShadow = true; i.frustumCulled = false; i.raycast = () => {}; i.count = 0; this.group.add(i); return i; };
    this.forks = many(forkShape(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), 40);
    this.stones = many(stoneShape(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), 8);
    this.sticks = many(boneShape(), new THREE.MeshStandardMaterial({ color: '#d8cba8', roughness: 0.85 }), 4);
    const cloth = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    this.helms = many(helmShape(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.25 }), MAX_BODIES);
    this.rags = many(ragShape(), cloth(), MAX_BODIES); this.rags.setColorAt(0, RED);
    this.crests = many(crestShape(), cloth(), HATS.most);
    void modelLoader().loadAsync(drumUrl).then(({ scene }) => {
      scene.updateMatrixWorld(true);
      scene.traverse((o) => { if (!this.drums && o instanceof THREE.Mesh) { this.drums = new THREE.InstancedMesh((o.geometry as THREE.BufferGeometry).clone().applyMatrix4(o.matrixWorld), o.material as THREE.Material, 2); this.drums.castShadow = this.drums.receiveShadow = true; this.drums.frustumCulled = false; this.drums.raycast = () => {}; this.group.add(this.drums); } });
    }).catch((e) => console.warn('no drums for the levy', e));
    const map = shadeMap(), flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map, color: '#1c130c', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.visible = false; m.raycast = () => {}; m.renderOrder = 2; this.shades.push(m); this.group.add(m); }
  }

  /** `held`: the thing the king has in both hands. */
  sync(w: World, alpha: number, drawnAt: (i: number) => readonly [number, number], ground: Ground, palm: (i: number, left?: boolean) => THREE.Vector3 | null, slab: THREE.Object3D | null, bone: (i: number, name: string) => THREE.Object3D | null): void {
    const m = marchNow(w), t = (w.clock[0] + alpha) / 60, o = this.o, b = w.bodies, now = oathNow(w)!;
    const ease = 1 - Math.exp(-clamp(t - this.eased, 0, 0.1) * 9); this.eased = t;
    let f = 0, d = 0, q = 0;
    const alone = landDrum(w);
    for (const block of [...(m?.blocks ?? []), ...(alone ? [{ ...alone, members: [] as number[], turning: 0, halted: false }] : [])]) {
      const level = block.on && !block.turning ? 1 : 0;
      for (const i of block.members) {
        if (b.hp[i] <= 0 || f >= 40) continue;
        if (b.down[i] > 0) { LOWERED[i] = 0; continue; }
        const low = (LOWERED[i] += ((b.frozen[i] || b.stun[i] ? LOWERED[i] : level) - LOWERED[i]) * ease), hand = palm(i);
        if (!hand) continue;
        // (it dips on every beat of the drum)
        const face = b.face[i] * TAU, beat = block.on ? 0.05 * Math.exp(-block.beat * 7) : 0;
        o.rotation.set(0, -face, (Math.PI / 2 - 0.06) * (1 - low) + low * (0.03 - beat) + 0.02 * Math.sin(t * 2 + i * 1.7), 'YXZ'); o.scale.setScalar(1);
        o.position.copy(hand).addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(o.quaternion), -HELD);
        const under = ground(...drawnAt(i)).y + 0.04; if (o.position.y < under) o.position.y = under;
        o.updateMatrix(); this.forks.setMatrixAt(f++, o.matrix);
      }
      const i = block.drummer;
      if (i < 0 || b.hp[i] <= 0 || b.down[i] > 0 || d >= 2) continue;
      const [x, y] = drawnAt(i), face = b.face[i] * TAU, jump = block.on && !block.halted ? 0.08 * Math.exp(-block.beat * 9) * Math.cos(block.beat * 40) : 0;
      if (this.drums) { o.position.copy(ground(x + Math.cos(face) * DRUM_AHEAD, y + Math.sin(face) * DRUM_AHEAD)); o.rotation.set(0, i, 0); o.scale.set(1 + jump / 2, 1 - jump, 1 + jump / 2); o.updateMatrix(); this.drums.setMatrixAt(d++, o.matrix); }
      for (const left of [false, true]) {
        const hand = palm(i, left);
        if (!hand) continue;
        const to = ground(x + Math.cos(face) * DRUM_AHEAD, y + Math.sin(face) * DRUM_AHEAD).clone(); to.y = hand.y - 0.15;
        o.position.copy(hand); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(hand).normalize()); o.scale.setScalar(1); o.updateMatrix(); this.sticks.setMatrixAt(q++, o.matrix);
      }
    }
    this.forks.count = f; this.sticks.count = q; if (this.drums) { this.drums.count = d; this.drums.instanceMatrix.needsUpdate = true; }
    this.forks.instanceMatrix.needsUpdate = this.sticks.instanceMatrix.needsUpdate = true;
    this.throws(m, alpha, t, ground, slab);
    this.dress(w, t, drawnAt, ground, bone);
    // he lands
    const lands = now.phase === OATH_PHASE.down && now.stage === 0;
    if (this.leapt && now.phase === OATH_PHASE.down && now.stage === 1 && now.t < 20) { const { barrow } = oathSite(w); this.thuds.add(ground(barrow.x, barrow.y + 5.9).clone(), t, 1.7); }
    this.leapt = lands;
  }

  /** What each of the levy has on its head and shoulders, by the bones they hang from; and the hats of those that fell. */
  private dress(w: World, t: number, drawnAt: (i: number) => readonly [number, number], ground: Ground, bone: (i: number, name: string) => THREE.Object3D | null): void {
    const b = w.bodies, o = this.o, M = new THREE.Matrix4(); let h = 0, c = 0, r = 0;
    const hat = (crest: boolean): void => { if (h < MAX_BODIES) this.helms.setMatrixAt(h++, o.matrix); if (crest && c < HATS.most) this.crests.setMatrixAt(c++, o.matrix); };
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      const crest = b.arch[i] === ARCH.deadDrummer, lives = b.kind[i] === KIND.enemy && b.hp[i] > 0 && (crest || b.arch[i] === ARCH.skeleton), had = this.worn.get(i);
      if (!lives) { if (had) { this.worn.delete(i); if (this.loose.length < HATS.most) this.loose.push({ ...had, t }); } continue; }
      const head = bone(i, 'Head'), chest = bone(i, 'Spine02');
      if (!head || !chest) continue;
      o.matrix.multiplyMatrices(head.matrixWorld, fromBone(head, M)); hat(crest);
      const at = new THREE.Vector3(0, HAT_AT, 0).applyMatrix4(o.matrix), way = new THREE.Quaternion(), size = new THREE.Vector3(), [x, y] = drawnAt(i), a = hash(i * 3.1 + 1) * TAU;
      o.matrix.decompose(new THREE.Vector3(), way, size);
      this.worn.set(i, { at, way, scale: size.x, ends: ground(x + Math.cos(a) * 0.9, y + Math.sin(a) * 0.9).clone(), turn: a, crest });
      o.matrix.multiplyMatrices(chest.matrixWorld, fromBone(chest, M)); this.rags.setColorAt(r, crest ? RED : RAGS[i % RAGS.length]); this.rags.setMatrixAt(r++, o.matrix);
    }
    this.loose = this.loose.filter((q) => t >= q.t && t - q.t < HATS.lies);
    for (const q of this.loose) {
      const s = t - q.t, k = clamp(s / HATS.falls), sinks = clamp((s - HATS.lies + HATS.sinks) / HATS.sinks), rest = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, q.turn, 0.2));
      // (its brim goes there; the shape's origin is at the wearer's feet)
      o.quaternion.copy(q.way).slerp(rest, k); o.scale.setScalar(q.scale);
      o.position.lerpVectors(q.at, q.ends, k); o.position.y = q.at.y + (q.ends.y + 0.12 - q.at.y) * k * k + 1.2 * k * (1 - k) - 0.5 * sinks;
      o.translateY(-HAT_AT * q.scale); o.updateMatrix(); hat(q.crest);
    }
    this.helms.count = h; this.crests.count = c; this.rags.count = r;
    this.helms.instanceMatrix.needsUpdate = this.crests.instanceMatrix.needsUpdate = this.rags.instanceMatrix.needsUpdate = true; if (this.rags.instanceColor) this.rags.instanceColor.needsUpdate = true;
  }

  private throws(m: MarchNow | null, alpha: number, t: number, ground: Ground, slab: THREE.Object3D | null): void {
    const o = this.o; let n = 0;
    // the one in his hands: up out of the hill, and away as he throws
    if (m && m.throws >= 0 && slab) {
      const s = m.throws + alpha / 60, up = clamp((s - 0.16) / 0.2);
      if (up > 0) { slab.matrixWorld.decompose(o.position, o.quaternion, new THREE.Vector3()); o.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2)); o.scale.setScalar(1); o.translateY(-1.2 - 1.6 * (1 - up)); o.updateMatrix(); this.stones.setMatrixAt(n++, o.matrix); }
    }
    const all = m?.stones ?? [];
    all.forEach((q) => {
      const k = clamp(q.k + (alpha / 60 / MARCH.stones.flies) * BODY.pace), from = ground(q.x, q.y).clone(), to = ground(q.x2, q.y2), a = from.y + PERCH + HANDS_UP, seed = q.x2 * 3.1 + q.y2;
      const y = a + (to.y + 0.5 - a) * k + 4 * ARC * k * (1 - k), way = Math.atan2(q.y2 - q.y, q.x2 - q.x);
      o.rotation.set(0, -way, -k * (5.2 + 1.4 * hash(seed)), 'YXZ'); o.scale.setScalar(1);
      o.position.lerpVectors(from, to, k); o.position.y = y; o.translateY(-1.2); o.updateMatrix(); if (n < 8) this.stones.setMatrixAt(n++, o.matrix);
    });
    this.shades.forEach((s, j) => {
      const q = all[j]; s.visible = !!q;
      if (!q) return;
      const k = clamp(q.k), g = ground(q.x2, q.y2);
      s.position.set(g.x, g.y + clearOf(g.x, g.z) + 0.05, g.z); s.scale.setScalar(MARCH.stones.r * (0.85 + 0.3 * k)); (s.material as THREE.MeshBasicMaterial).opacity = 0.88 * clamp(k * 2.2) * (0.5 + 0.5 * k);
    });
    // (one that was nearly there and is gone has landed)
    for (const p of this.flew) if (p.k > 0.8 && !all.some((q) => q.x2 === p.x2 && q.y2 === p.y2)) this.thuds.add(ground(p.x2, p.y2).clone(), t, 1.25, true);
    this.flew = all.map(({ x2, y2, k }) => ({ x2, y2, k }));
    this.stones.count = n; this.stones.instanceMatrix.needsUpdate = true;
  }
}
