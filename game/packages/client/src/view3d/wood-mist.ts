/**
 * The mist in an old wood (tools/wilds/old-wood.mjs): low sheets that drift between the trunks. It comes and goes with the hour: thick
 * before sunrise and at night, going as the sun gets through, back at dusk and in the storm's rain, none in the gold. It lies under the
 * knees, thin enough to read a fight through. why: design/2026-12-26-the-old-wood
 */
import * as THREE from 'three';
import { HOUR } from '@wizard-sim/sim';
import { tag } from '../census';
import { NOISE_GLSL } from '../world/drift-shade';
import type { Mood } from '../world/mood';

/** How thick it lies at each hour, 0 to 1; between two of them, between their two. */
const THICK: readonly (readonly [number, number])[] = [[HOUR.night, 0.85], [HOUR.dark, 1], [HOUR.sunrise, 0.7], [HOUR.gold, 0], [HOUR.gold + 0.4, 0], [HOUR.storm, 0.6], [HOUR.clear, 0], [HOUR.sunset, 0.25], [HOUR.dusk, 0.8]];
/** u: a sheet's width, how far apart they lie, how far from an old tree, how high over the ground, and how far from the middle of a trunk it is gone and is whole. */
const SHEET = { w: 17, apart: 9.5, out: 9, up: [0.15, 0.7], trunk: [2.0, 6.0] } as const;
/** The most of the ground it hides where it is thickest. */
const HIDES = 0.27;

/** How thick the mist lies at `hour`. */
export function mistAt(hour: number): number {
  let i = 0;
  while (i < THICK.length - 1 && THICK[i + 1][0] <= hour) i++;
  const [a, from] = THICK[i], [b, to] = THICK[Math.min(i + 1, THICK.length - 1)];
  return b > a ? from + (to - from) * Math.max(0, Math.min(1, (hour - a) / (b - a))) : from;
}

interface Scene { instances: readonly { p: string; x: number; y: number; scale?: number }[] }
type Sheets = THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

/** u from a giant trunk that still counts as in the old wood. */
const AMONG = 16;
let olds: { of: Scene; at: [number, number][] } | null = null;
/** Does (x, z) lie among the giant trees of an old wood? */
export function inOldWood(scene: Scene, x: number, z: number): boolean {
  if (olds?.of !== scene) olds = { of: scene, at: scene.instances.filter((it) => it.p.startsWith('setpiece.tree-old')).map((it) => [it.x, it.y]) };
  return olds.at.some(([a, b]) => Math.hypot(a - x, b - z) < AMONG);
}

export class WoodMist {
  private of: Scene | null = null;
  private sheets: Sheets[] = [];
  private laid = false;
  private u = { mTime: { value: 0 }, mCol: { value: new THREE.Color() }, mK: { value: 0 } };
  private sun = new THREE.Color();
  constructor(private parent: THREE.Object3D) {}

  /** (out of the scene, not only unseen: an effect that rests there still counts on every walk of it) */
  hide(): void { for (const s of this.sheets) s.removeFromParent(); }

  sync(scene: Scene, floor: (x: number, z: number) => number, t: number, hour: number, mood: Mood): void {
    if (this.of !== scene) { this.drop(); this.of = scene; }
    const k = mistAt(hour);
    if (k <= 0.01) { this.hide(); return; }
    if (!this.laid) this.lay(scene, floor);
    for (const s of this.sheets) if (!s.parent) this.parent.add(s);
    this.u.mTime.value = t % 3600; this.u.mK.value = k * HIDES;
    // lit as everything round it is: the sky's light, and a little of a low sun
    this.u.mCol.value.setHex(mood.sky).multiplyScalar(0.42 * mood.hemi).add(this.sun.setHex(mood.sunCol).multiplyScalar(0.045 * mood.sun));
  }

  private drop(): void {
    this.hide();
    for (const s of this.sheets) { s.geometry.dispose(); s.dispose(); }
    this.sheets[0]?.material.dispose();
    this.sheets = []; this.laid = false;
  }

  /** One spot in every square of a grid that has a trunk near it, in groups small enough that those out of the picture aren't drawn. */
  private lay(scene: Scene, floor: (x: number, z: number) => number): void {
    this.laid = true;
    const trunks = scene.instances.filter((it) => /^setpiece\.tree-(old|tall)/.test(it.p)).map((it) => [it.x, it.y, (it.p === 'setpiece.tree-tall' ? 0.45 : 1) * (it.scale ?? 1)]);
    const spots = new Map<string, [number, number]>(), A = SHEET.apart;
    for (const it of scene.instances) if (it.p.startsWith('setpiece.tree-old')) {
      const r = Math.ceil(SHEET.out / A), i = Math.round(it.x / A), j = Math.round(it.y / A);
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) spots.set(`${i + a},${j + b}`, [i + a, j + b]);
    }
    const groups = new Map<string, [number, number, number][]>(), chance = (i: number, j: number, n: number): number => { const s = Math.sin(i * 127.1 + j * 311.7 + n * 74.7) * 43758.5453; return s - Math.floor(s); };
    for (const [i, j] of spots.values()) {
      const x = (i + chance(i, j, 1) - 0.5) * A, z = (j + chance(i, j, 2) - 0.5) * A, h = floor(x, z);
      if (Number.isNaN(h)) continue;
      const g = `${Math.floor(i / 5)},${Math.floor(j / 5)}`;
      (groups.get(g) ?? groups.set(g, []).get(g)!).push([x, h + SHEET.up[0] + (SHEET.up[1] - SHEET.up[0]) * chance(i, j, 3), z]);
    }
    if (!groups.size) return;
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec3 trunk0, trunk1, trunk2, trunk3;
        varying vec2 vAt, vUv0, vXz; varying vec3 vT0, vT1, vT2, vT3;
        void main() { vT0 = trunk0; vT1 = trunk1; vT2 = trunk2; vT3 = trunk3; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vAt = w.xz + w.y * 3.0; vXz = w.xz; vUv0 = position.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform float mTime, mK; uniform vec3 mCol;
        varying vec2 vAt, vUv0, vXz; varying vec3 vT0, vT1, vT2, vT3;
        ${NOISE_GLSL}
        // it thins out toward a trunk (its place, and how thick it is), or the sheet cuts it at one hard line
        float open(vec3 t) { return smoothstep(${SHEET.trunk[0].toFixed(1)}, ${SHEET.trunk[1].toFixed(1)}, distance(vXz, t.xy) / t.z); }
        void main() {
          float r = length(vUv0) * 2.0;
          vec2 q = vAt + vec2(mTime * 0.5, mTime * 0.13);
          float n = clN(q * vec2(0.11, 0.17)) * 0.65 + clN(q * vec2(0.31, 0.42) - mTime * 0.06) * 0.35;
          float a = mK * (1.0 - smoothstep(0.25, 1.0, r)) * smoothstep(0.36, 0.74, n) * open(vT0) * open(vT1) * open(vT2) * open(vT3);
          if (a < 0.004) discard;
          gl_FragColor = vec4(mCol * (0.85 + 0.3 * n), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const m4 = new THREE.Matrix4();
    for (const at of groups.values()) {
      const s: Sheets = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, at.length);
      at.forEach(([x, y, z], n) => s.setMatrixAt(n, m4.makeScale(SHEET.w, 1, SHEET.w).setPosition(x, y, z)));
      const near = at.map(([x, , z]) => trunks.map((t) => ({ t, d: Math.hypot(t[0] - x, t[1] - z) / t[2] })).sort((a, b) => a.d - b.d).slice(0, 4));
      for (let q = 0; q < 4; q++) s.geometry.setAttribute(`trunk${q}`, new THREE.InstancedBufferAttribute(new Float32Array(near.flatMap((l) => l[q]?.t ?? [1e6, 1e6, 1])), 3));
      s.name = 'wood-mist'; s.renderOrder = 3; s.raycast = () => {};
      s.computeBoundingSphere();
      this.sheets.push(tag(s, 'effects'));
    }
  }
}
