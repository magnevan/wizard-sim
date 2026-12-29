/**
 * The ground under King Sverre's blows and his hands (sim oath-sword.ts), in the chalk's own colours: the scuffed turf where a blow is
 * about to fall, darker from him outwards as it comes; and cracks under whoever he calls the hands to, until they come up, five to a
 * spot, close on what is there, and go down again. Read from the world each frame. why: design/2026-12-29-doors-the-dead-carry
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HANDS, MAX_SEATS, kingNow, oathNow, type World } from '@wizard-sim/sim';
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

/** Scuffed ground: streaked outwards, darkest where it ends. u: across, v: out from him. */
function scuffMap(): THREE.DataTexture {
  const w = 128, h = 64, px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / (w - 1), v = y / (h - 1), n = 0.6 + 0.4 * (0.6 * hash(Math.floor(u * 40) * 1.7) + 0.4 * hash(Math.floor(u * 90) * 3.1 + Math.floor(v * 9)));
    const a = clamp(u / 0.07) * clamp((1 - u) / 0.07) * clamp((1 - v) / 0.09) * clamp((v - 0.12) / 0.2) * n * (0.62 + 0.6 * clamp((v - 0.76) / 0.06) + 0.35 * clamp((0.16 - Math.min(u, 1 - u)) / 0.05)), o = (y * w + x) * 4;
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
/** A bony forearm out of the ground, its elbow in the origin, 1.35 u tall, with four long fingers and a thumb bent over to +x. */
function armShape(): THREE.BufferGeometry {
  const bone = '#e6dcc0', parts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.055, 0.075, 0.9, 6).translate(0, 0.45, 0.06), new THREE.CylinderGeometry(0.045, 0.06, 0.9, 6).translate(0, 0.45, -0.07), new THREE.BoxGeometry(0.1, 0.24, 0.32).translate(0.02, 0.98, 0)];
  for (let k = 0; k < 4; k++) {
    const z = (k - 1.5) * 0.09, long = 0.26 - Math.abs(k - 1.4) * 0.03;
    parts.push(new THREE.CylinderGeometry(0.028, 0.036, long, 5).translate(0, long / 2, 0).rotateZ(-0.45).translate(0.03, 1.08, z), new THREE.CylinderGeometry(0.016, 0.03, long, 5).translate(0, long / 2, 0).rotateZ(-1.75).translate(0.03 + Math.sin(0.45) * long, 1.08 + Math.cos(0.45) * long, z));
  }
  parts.push(new THREE.CylinderGeometry(0.02, 0.036, 0.26, 5).translate(0, 0.13, 0).rotateZ(-0.95).translate(0.05, 0.94, 0.2));
  return mergeGeometries(parts.map((g) => inColour(g, bone)))!;
}

export class OathMarks {
  readonly group = new THREE.Group();
  private readonly blows: THREE.Mesh[] = [];
  private readonly cracks: THREE.Mesh[] = [];
  private readonly arms: THREE.InstancedMesh;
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
    for (const m of [...this.blows, ...this.cracks, this.arms]) { m.raycast = () => {}; m.frustumCulled = false; if (m !== this.arms) { m.visible = false; m.renderOrder = 2; } this.group.add(m); }
  }
  sync(w: World, alpha: number, drawnAt: (i: number) => readonly [number, number], ground: Ground): void {
    const k = kingNow(w)!, king = oathNow(w)!.king, how = k.how, t = k.t + alpha / 60, on = !!how && king >= 0 && t < how.winds + 0.18;
    for (const m of this.blows) m.visible = on;
    if (on && how) {
      const [x, y] = drawnAt(king), face = w.bodies.face[king] * TAU, u = clamp(t / how.winds), gone = clamp((how.winds + 0.18 - t) / 0.18);
      this.blows.forEach((m, n) => {
        const far = (how.reach + 0.25) * (n ? 0.25 + 0.75 * u * u : 1), at = m.geometry.attributes.position as THREE.BufferAttribute;
        for (let j = 0, q = 0; j <= ALONG; j++) for (let i = 0; i <= ACROSS; i++, q++) { const a = face + (i / ACROSS - 0.5) * 2 * how.half * TAU, r = (far * j) / ALONG, g = ground(x + Math.cos(a) * r, y + Math.sin(a) * r); at.setXYZ(q, g.x, g.y + clearOf(g.x, g.z) + 0.05, g.z); }
        at.needsUpdate = true; (m.material as THREE.MeshBasicMaterial).opacity = (n ? COMES * u + 0.25 * clamp((t - how.winds) / 0.03) : FAINT * clamp(t / 0.15)) * gone;
      });
    }
    let n = 0;
    for (let s = 0; s < this.cracks.length; s++) {
      const m = this.cracks[s], h = k.hands[s], age = h ? h.t + alpha / 60 : 0;
      m.visible = !!h;
      if (!h) continue;
      const g = ground(h.x, h.y).clone(), up = age - HANDS.bursts, sinks = clamp((HANDS.stays - up) / 0.35);
      m.position.set(g.x, g.y + clearOf(g.x, g.z) + 0.06, g.z); m.scale.setScalar(HANDS.r * 1.35 * (0.25 + 0.75 * Math.min(1, age / HANDS.bursts) ** 0.6)); (m.material as THREE.MeshBasicMaterial).opacity = 0.8 * Math.min(1, age * 6) * sinks;
      if (up < -0.12) continue;
      for (let j = 0; j < ARMS; j++) {
        // (up round whoever is there, in on them, and down again)
        const a = ((j + 0.3 * hash(j * 3.1 + s)) / ARMS) * TAU, rise = clamp((up + 0.12 - hash(j * 7.7) * 0.05) / 0.14), out = HANDS.r * (j % 2 ? 1 : 0.8), hold = clamp(up / 0.25), tall = (0.95 + 0.4 * hash(j * 2.9 + s)) * (h.holds ? 1.1 : 1);
        this.o.position.set(g.x + Math.cos(a) * out, g.y - 1.5 * (1 - rise * sinks), g.z + Math.sin(a) * out); this.o.rotation.set(0, Math.PI - a, 0.12 - 0.36 * hold + 0.07 * Math.sin(age * 13 + j * 2), 'YXZ'); this.o.scale.setScalar(tall); this.o.updateMatrix(); this.arms.setMatrixAt(n++, this.o.matrix);
      }
    }
    this.arms.count = n; this.arms.instanceMatrix.needsUpdate = true;
  }
}
