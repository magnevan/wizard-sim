/**
 * The ground under King Sverre's blows and his hands (sim oath-sword.ts), in the chalk's own colours: the scuffed turf where a blow is
 * about to fall, darker from him outwards as it comes; and cracks under whoever he calls the hands to, until they come up in a
 * ring of broken earth, close on what is there, and go down again; and the dust, the clods and the blade's trail of a blow that falls. Read from the world each frame. why: design/2026-12-29-doors-the-dead-carry
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HANDS, MAX_SEATS, MOVE, kingNow, oathNow, type World } from '@wizard-sim/sim';
import { moodLit } from '../world/mood';
import { clearOf } from '../world/relief-map';
import { hash } from './fx/math';
import { inColour } from './oath-people';

type Ground = (x: number, y: number) => THREE.Vector3;
const TAU = Math.PI * 2, clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
/** Points across a blow's mark and out along it, and how dark its whole ground is, and what the blow has come to. */
const ACROSS = 28, ALONG = 7, FAINT = 0.62, COMES = 0.6;
/** Arms to a spot. */
const ARMS = 6;
/** The blows that end in the ground. */
const LANDS: readonly number[] = [MOVE.over, MOVE.cleave];

/** Scuffed ground: streaked outwards, darkest where it ends. u: across, v: out from him. */
function scuffMap(): THREE.DataTexture {
  const w = 128, h = 64, px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / (w - 1), v = y / (h - 1), n = 0.6 + 0.4 * (0.6 * hash(Math.floor(u * 40) * 1.7) + 0.4 * hash(Math.floor(u * 90) * 3.1 + Math.floor(v * 9)));
    const a = clamp(u / 0.07) * clamp((1 - u) / 0.07) * clamp((1 - v) / 0.03) * clamp((v - 0.12) / 0.2) * n * (0.56 + 0.75 * clamp((v - 0.84) / 0.05) + 0.22 * clamp((0.13 - Math.min(u, 1 - u)) / 0.04)), o = (y * w + x) * 4;
    px[o] = px[o + 1] = px[o + 2] = 255; px[o + 3] = Math.round(255 * clamp(a));
  }
  const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
/** Jagged cracks out of the middle to 1 u from it, some of them forked, on the ground. */
function cracksShape(seed: number): THREE.BufferGeometry {
  const at: number[] = [];
  const line = (x: number, z: number, a: number, long: number, wide: number, k: number): void => {
    const steps = 5; let px = x, pz = z;
    for (let j = 0; j < steps; j++) {
      const b = a + (hash(seed + k * 7.1 + j * 3.3) - 0.5) * 1.1, l = long / steps, qx = px + Math.cos(b) * l, qz = pz + Math.sin(b) * l, w0 = wide * (1 - j / steps), w1 = wide * (1 - (j + 1) / steps), nx = -Math.sin(b), nz = Math.cos(b);
      at.push(px - nx * w0, 0, pz - nz * w0, qx - nx * w1, 0, qz - nz * w1, px + nx * w0, 0, pz + nz * w0, px + nx * w0, 0, pz + nz * w0, qx - nx * w1, 0, qz - nz * w1, qx + nx * w1, 0, qz + nz * w1);
      if (j === 2 && k < 20) line(qx, qz, b + (hash(seed + k) > 0.5 ? 0.8 : -0.8), long * 0.42, wide * 0.6, k + 20);
      px = qx; pz = qz;
    }
  };
  for (let k = 0; k < 7; k++) line(0, 0, (k / 7) * TAU + hash(seed + k * 1.9) * 0.6, 0.8 + hash(seed + k * 5.3) * 0.35, 0.11, k);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); return g;
}
/** A bone from a to b, thick at both ends, `ra` and `rb` u round there. */
function boneShape(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, colour: string): THREE.BufferGeometry[] {
  const d = b.clone().sub(a), long = d.length(), turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  const shaft = new THREE.LatheGeometry([[ra, 0], [ra * 0.62, 0.22], [Math.min(ra, rb) * 0.6, 0.55], [rb * 0.72, 0.85], [rb, 1]].map(([r, y]) => new THREE.Vector2(r, y * long)), 6).applyQuaternion(turn).translate(a.x, a.y, a.z);
  return [inColour(shaft, colour), inColour(new THREE.IcosahedronGeometry(rb * 1.12, 0).translate(b.x, b.y, b.z), colour)];
}
/** A dead man's forearm out of the ground, its elbow in the origin and about 1.45 u tall: two bones, a dark wrist, and a broad hand whose fingers curl over to +x as claws. */
function armShape(): THREE.BufferGeometry {
  const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z), parts: THREE.BufferGeometry[] = [];
  parts.push(...boneShape(v(0, -0.1, 0.09), v(0, 0.86, 0.055), 0.1, 0.062, '#b3a07a'), ...boneShape(v(-0.02, -0.1, -0.1), v(0, 0.85, -0.07), 0.08, 0.066, '#a28e68'));
  for (let k = 0; k < 5; k++) parts.push(inColour(new THREE.IcosahedronGeometry(0.066, 0).translate(0.015 * (k % 2), 0.93 + (k % 2) * 0.045, (k - 2) * 0.055), '#86714f'));
  for (let k = 0; k < 4; k++) {
    // from the wrist to a knuckle, and three joints on, each bent further over than the one before
    const z = (k - 1.5) * 0.105, long = [0.2, 0.235, 0.225, 0.175][k], curl = 0.3 + 0.1 * hash(k * 9.1);
    let p = v(0.02, 0.98, (k - 1.5) * 0.055), q = v(0.075, 1.2 - Math.abs(k - 1.4) * 0.025, z); parts.push(...boneShape(p, q, 0.036, 0.052, '#b9a67f'));
    for (let j = 0; j < 3; j++) { const a = curl + [0.35, 1.25, 2.05][j], l = long * [1, 0.72, 0.62][j]; p = q; q = v(p.x + Math.sin(a) * l, p.y + Math.cos(a) * l, p.z + (k - 1.5) * 0.022); parts.push(...boneShape(p, q, [0.046, 0.04, 0.034][j], [0.04, 0.034, 0.012][j], ['#d3c39c', '#e0d3b0', '#e9dfc4'][j])); }
  }
  const t = [v(0.02, 0.96, 0.09), v(0.12, 1.06, 0.22), v(0.25, 1.13, 0.25), v(0.35, 1.08, 0.21)];
  for (let j = 0; j < 3; j++) parts.push(...boneShape(t[j], t[j + 1], [0.045, 0.045, 0.036][j], [0.045, 0.036, 0.012][j], ['#b9a67f', '#d3c39c', '#e9dfc4'][j]));
  return mergeGeometries(parts)!;
}
/** A clod of broken ground, about 1 u across: dark earth with the pale chalk on one side of it. */
export function clodShape(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.5, 0).toNonIndexed(), at = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < at.count; i++) { const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)], k = 0.72 + 0.5 * hash(x * 13.1 + y * 7.7 + z * 3.3); at.setXYZ(i, x * k, y * k * 0.75, z * k); }
  const q = inColour(g, '#5d4632'), c = q.attributes.color as THREE.BufferAttribute, pale = new THREE.Color('#8d7c62'); q.computeVertexNormals();
  for (let i = 0; i < c.count; i++) if (Math.floor(i / 3) % 4 === 0) c.setXYZ(i, pale.r, pale.g, pale.b);
  return q;
}
/** Clods round an arm, and clods a blow throws up. */
const CLODS = 5, THROWN = 16;
/** The blade's trail: how long (s) it hangs in the air, from how long before a blow lands to how long after, the most frames it is drawn from, and steps between two of them. */
const TRAIL = { lasts: 0.13, from: 0.2, to: 0.12, most: 24, steps: 4 } as const;
/** Where it runs along the sword, as that is modelled (grip in the origin, its point up +y). */
const BLADE = { from: 0.42, to: 0.93 } as const;
/** s that the dust of a blow on the ground takes, and u it goes. */
const DUST = { lasts: 0.7, far: 2.3 } as const;
const PUFFS = 12;
/** A round, soft, lumpy puff. */
export function puffMap(): THREE.DataTexture {
  const w = 48, px = new Uint8Array(w * w * 4);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const u = (x + 0.5) / w * 2 - 1, v = (y + 0.5) / w * 2 - 1, a = Math.atan2(v, u), edge = 0.8 + 0.12 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 7 + 2), o = (y * w + x) * 4;
    px[o] = px[o + 1] = px[o + 2] = 215 + Math.round(40 * clamp(v * 0.7 + 0.4)); px[o + 3] = Math.round(255 * clamp((edge - Math.hypot(u, v)) / 0.4) * 0.9);
  }
  const t = new THREE.DataTexture(px, w, w, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

export class OathMarks {
  readonly group = new THREE.Group();
  private readonly blows: THREE.Mesh[] = [];
  private readonly cracks: THREE.Mesh[] = [];
  private readonly arms: THREE.InstancedMesh;
  private readonly clods: THREE.InstancedMesh;
  private readonly dust: THREE.Sprite[] = [];
  private readonly trail: THREE.Mesh;
  /** Where the blade was in the last frames: when (s), and its two ends. */
  private swung: { t: number; a: THREE.Vector3; b: THREE.Vector3 }[] = [];
  private readonly o = new THREE.Object3D();
  constructor() {
    const map = scuffMap(), index: number[] = [], uv: number[] = [];
    for (let j = 0; j <= ALONG; j++) for (let i = 0; i <= ACROSS; i++) uv.push(i / ACROSS, j / ALONG);
    for (let j = 0; j < ALONG; j++) for (let i = 0; i < ACROSS; i++) { const k = j * (ACROSS + 1) + i; index.push(k, k + 1, k + ACROSS + 1, k + 1, k + ACROSS + 2, k + ACROSS + 1); }
    const flat = (o: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, ...o });
    for (let k = 0; k < 2; k++) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(uv.length / 2 * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
      this.blows.push(new THREE.Mesh(g, flat({ map, color: '#4a2712' })));
    }
    for (let s = 0; s < MAX_SEATS; s++) this.cracks.push(new THREE.Mesh(cracksShape(s * 11.7 + 3), flat({ color: '#2a2018' })));
    const bone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }); moodLit(bone);
    this.arms = new THREE.InstancedMesh(armShape(), bone, MAX_SEATS * ARMS); this.arms.castShadow = true; this.arms.count = 0;
    this.clods = new THREE.InstancedMesh(clodShape(), bone, MAX_SEATS * ARMS * CLODS + THROWN); this.clods.castShadow = true; this.clods.count = 0;
    const puff = puffMap();
    for (let j = 0; j < PUFFS; j++) this.dust.push(new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: j % 3 ? '#a8957a' : '#7d6a54', transparent: true, depthWrite: false, rotation: hash(j * 4.7) * TAU })));
    const strip = new THREE.BufferGeometry(), most = TRAIL.most * TRAIL.steps * 2; strip.setAttribute('position', new THREE.BufferAttribute(new Float32Array(most * 3), 3)); strip.setAttribute('color', new THREE.BufferAttribute(new Float32Array(most * 4), 4));
    strip.setIndex(Array.from({ length: most / 2 - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
    this.trail = new THREE.Mesh(strip, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    for (const m of [...this.blows, ...this.cracks, this.arms, this.clods, ...this.dust, this.trail]) { m.raycast = () => {}; m.frustumCulled = false; if (m !== this.arms && m !== this.clods) { m.visible = false; m.renderOrder = 2; } this.group.add(m); }
  }
  sync(w: World, alpha: number, drawnAt: (i: number) => readonly [number, number], ground: Ground, held: (i: number, name: string) => THREE.Object3D | null): void {
    const k = kingNow(w)!, king = oathNow(w)!.king, how = k.how, t = k.t + alpha / 60, on = !!how && king >= 0 && t < how.winds + 0.18;
    for (const m of this.blows) m.visible = on;
    if (on && how) {
      const [x, y] = drawnAt(king), face = w.bodies.face[king] * TAU, u = clamp(t / how.winds), gone = clamp((how.winds + 0.18 - t) / 0.18);
      this.blows.forEach((m, n) => {
        const far = how.reach * (n ? 0.25 + 0.75 * u * u : 1), at = m.geometry.attributes.position as THREE.BufferAttribute;
        for (let j = 0, q = 0; j <= ALONG; j++) for (let i = 0; i <= ACROSS; i++, q++) { const a = face + (i / ACROSS - 0.5) * 2 * how.half * TAU, r = (far * j) / ALONG, g = ground(x + Math.cos(a) * r, y + Math.sin(a) * r); at.setXYZ(q, g.x, g.y + clearOf(g.x, g.z) + 0.05, g.z); }
        at.needsUpdate = true; (m.material as THREE.MeshBasicMaterial).opacity = (n ? COMES * u + 0.25 * clamp((t - how.winds) / 0.03) : FAINT * clamp(t / 0.15)) * gone;
      });
    }
    let n = 0, c = 0;
    const clod = (x: number, y: number, z: number, big: number, seed: number, spin = 0): void => { this.o.position.set(x, y, z); this.o.rotation.set(seed * 5 + spin, seed * 9, seed * 3 + spin * 0.7); this.o.scale.set(big, big * (0.7 + 0.5 * hash(seed * 7)), big * (0.8 + 0.5 * hash(seed * 3))); this.o.updateMatrix(); this.clods.setMatrixAt(c++, this.o.matrix); };
    // a blow that ends in the ground throws up dust and clods where the blade came down
    const since = how && LANDS.includes(k.move) ? t - how.winds : -1, falls = since >= 0 && since < DUST.lasts && king >= 0;
    if (falls && how) {
      const [x, y] = drawnAt(king), face = w.bodies.face[king] * TAU, g = ground(x + Math.cos(face) * how.reach * 0.72, y + Math.sin(face) * how.reach * 0.72).clone(), u = since / DUST.lasts;
      this.dust.forEach((p, j) => {
        const a = ((j + 0.7 * hash(j * 6.1)) / PUFFS) * TAU, far = (0.25 + DUST.far * (0.5 + 0.5 * hash(j * 2.9))) * (1 - (1 - u) ** 2.6), big = (0.95 + 0.8 * hash(j * 8.7)) * (0.55 + 1.1 * Math.sqrt(u));
        p.position.set(g.x + Math.cos(a) * far, g.y + big * 0.3 + 1.1 * u * hash(j * 1.9), g.z + Math.sin(a) * far); p.scale.setScalar(big); p.material.opacity = 0.85 * (1 - u) ** 1.4 * Math.min(1, since * 30);
      });
      for (let j = 0; j < THROWN; j++) { const a = hash(j * 3.7) * TAU, fast = 1.8 + 3.6 * hash(j * 5.1), up = 3.2 + 3.4 * hash(j * 8.3), h = up * since - 11 * since * since; if (h > -0.1) clod(g.x + Math.cos(a) * fast * since, g.y + h, g.z + Math.sin(a) * fast * since, 0.18 + 0.3 * hash(j * 2.3), j * 1.31, since * 9); }
    }
    for (const p of this.dust) p.visible = falls;
    this.swings(w.clock[0] / 60 + alpha / 60, how && king >= 0 && t > how.winds - TRAIL.from && t < how.winds + TRAIL.to ? held(king, 'king-sword') : null);
    for (let s = 0; s < this.cracks.length; s++) {
      const m = this.cracks[s], h = k.hands[s], age = h ? h.t + alpha / 60 : 0;
      m.visible = !!h;
      if (!h) continue;
      const g = ground(h.x, h.y).clone(), up = age - HANDS.bursts, sinks = clamp((HANDS.stays - up) / 0.35);
      m.position.set(g.x, g.y + clearOf(g.x, g.z) + 0.06, g.z); m.scale.setScalar(HANDS.r * 1.35 * (0.25 + 0.75 * Math.min(1, age / HANDS.bursts) ** 0.6)); (m.material as THREE.MeshBasicMaterial).opacity = 0.8 * Math.min(1, age * 6) * sinks;
      if (up < -0.12) continue;
      for (let j = 0; j < ARMS; j++) {
        // (up round whoever is there, each its own height and lean, in on them, and down again)
        const own = (q: number): number => hash(j * 3.1 + s * 5.3 + q), a = ((j + 0.55 * own(0)) / ARMS) * TAU, rise = clamp((up + 0.12 - own(1) * 0.08) / 0.14), out = HANDS.r * (0.74 + 0.36 * own(2)), hold = clamp(up / 0.25), tall = (0.72 + 0.6 * own(3)) * (h.holds ? 1.1 : 1);
        const x = g.x + Math.cos(a) * out, z = g.z + Math.sin(a) * out, shows = rise * sinks;
        this.o.position.set(x, g.y - 1.7 * (1 - shows), z); this.o.rotation.set((own(4) - 0.5) * 0.6, Math.PI - a + (own(5) - 0.5) * 0.7, 0.16 - (0.3 + 0.22 * own(6)) * hold + 0.07 * Math.sin(age * 13 + j * 2), 'YXZ'); this.o.scale.setScalar(tall); this.o.updateMatrix(); this.arms.setMatrixAt(n++, this.o.matrix);
        for (let q = 0; q < CLODS; q++) { const e = (q / CLODS) * TAU + own(q + 7), far = 0.17 + 0.13 * own(q + 13), big = (0.13 + 0.17 * own(q + 19)) * (0.3 + 0.7 * shows); clod(x + Math.cos(e) * far, g.y + clearOf(g.x, g.z) + big * 0.22 - 0.25 * (1 - shows), z + Math.sin(e) * far, big, j + q * 0.37 + s); }
      }
    }
    this.clods.count = c; this.clods.instanceMatrix.needsUpdate = true;
    this.arms.count = n; this.arms.instanceMatrix.needsUpdate = true;
  }
  /** The air behind his blade as a blow falls: a strip through where it was in the last frames, thinning out with its age. */
  private swings(t: number, sword: THREE.Object3D | null): void {
    if (!sword || (this.swung.length && (t < this.swung[0].t || t - this.swung[0].t > 0.2))) this.swung = [];
    if (sword && this.swung[0]?.t !== t) this.swung.unshift({ t, a: sword.localToWorld(new THREE.Vector3(0, BLADE.from, 0)), b: sword.localToWorld(new THREE.Vector3(0, BLADE.to, 0)) });
    this.swung = this.swung.filter((q) => t - q.t < TRAIL.lasts).slice(0, TRAIL.most);
    this.trail.visible = this.swung.length > 1;
    if (!this.trail.visible) return;
    const at = this.trail.geometry.attributes.position as THREE.BufferAttribute, c = this.trail.geometry.attributes.color as THREE.BufferAttribute, base = new THREE.CatmullRomCurve3(this.swung.map((q) => q.a)), tip = new THREE.CatmullRomCurve3(this.swung.map((q) => q.b)), many = (this.swung.length - 1) * TRAIL.steps;
    for (let i = 0; i <= many; i++) {
      const u = i / many, a = base.getPoint(u), b = tip.getPoint(u), k = (1 - u) ** 1.5;
      at.setXYZ(i * 2, a.x, a.y, a.z); at.setXYZ(i * 2 + 1, b.x, b.y, b.z); c.setXYZW(i * 2, 1, 0.86, 0.66, 0); c.setXYZW(i * 2 + 1, 1, 0.95, 0.82, 0.62 * k);
    }
    at.needsUpdate = c.needsUpdate = true; this.trail.geometry.setDrawRange(0, many * 6);
  }
}
