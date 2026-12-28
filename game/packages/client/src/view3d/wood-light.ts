/**
 * The sun coming down through the crowns of an old wood (tools/wilds/old-wood.mjs), which are out of the picture: slanting beams between the
 * trunks, and where each one lands a bright, leaf-edged pool on the ground. Strongest in the gold hours, faint in the mist of the first
 * sun, none without a sun. why: design/2026-12-26-the-old-wood
 */
import * as THREE from 'three';
import { HOUR, MAX_SEATS } from '@wizard-sim/sim';
import { tag } from '../census';
import type { Mood } from '../world/mood';
import { clearOf, reliefAt, riseBetween } from '../world/relief-map';

/** How strongly the sun comes through at each hour, 0 to 1; between two of them, between their two. */
const THROUGH: readonly (readonly [number, number])[] = [[HOUR.dark, 0], [HOUR.sunrise, 0.7], [HOUR.gold, 1], [HOUR.gold + 0.4, 1], [HOUR.storm, 0], [HOUR.clear, 1], [HOUR.sunset, 0.6], [HOUR.dusk, 0]];
/** u: how far apart the gaps in the crowns lie, how far from an old tree, and how clear of a trunk's middle; the share of the gaps that let sun in; a beam's length. */
const GAP = { apart: 11, out: 14, clear: 4.2, share: 0.85, long: 24 } as const;
/** How bright the beams are, and how much brighter the ground is where they land. */
const BEAM = 0.135, POOL = 2.0;
/** u from a wizard, across the picture: nearer than the first a beam leaves them their own colours, past the second it is whole. */
const CLEAR = [2, 7] as const;

/** Soft noise read from a picture of dice, made once: worked out for every point it was most of the light's cost (four times a point, a dozen beams deep). */
const DICE = 64;
let dice: THREE.DataTexture | null = null;
function diceMap(): THREE.DataTexture {
  if (dice) return dice;
  const d = new Uint8Array(DICE * DICE); let s = 7;
  for (let i = 0; i < d.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; d[i] = s >>> 24; }
  dice = new THREE.DataTexture(d, DICE, DICE, THREE.RedFormat); dice.wrapS = dice.wrapT = THREE.RepeatWrapping; dice.magFilter = dice.minFilter = THREE.LinearFilter; dice.needsUpdate = true;
  return dice;
}
const NOISE_GLSL = `uniform sampler2D lDice;
float clN(vec2 x) { vec2 i = floor(x), f = fract(x); return texture2D(lDice, (i + f * f * (3.0 - 2.0 * f) + 0.5) / ${DICE}.0).r; }`;

export function sunThrough(hour: number): number {
  let i = 0;
  while (i < THROUGH.length - 1 && THROUGH[i + 1][0] <= hour) i++;
  const [a, from] = THROUGH[i], [b, to] = THROUGH[Math.min(i + 1, THROUGH.length - 1)];
  return b > a ? from + (to - from) * Math.max(0, Math.min(1, (hour - a) / (b - a))) : from;
}

interface Scene { instances: readonly { p: string; x: number; y: number; scale?: number }[] }
type Lights = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
/** u between a pool's corners, and how long it is along the sun for its breadth. */
const STEP = 1, LONG = 1.5;

export class WoodLight {
  private of: Scene | null = null;
  private all: Lights[] = [];
  private laid = false;
  private u = { lDice: { value: diceMap() }, lTime: { value: 0 }, lCol: { value: new THREE.Color() }, lK: { value: 0 }, lSun: { value: new THREE.Vector3(0, 1, 0) }, lWho: { value: Array.from({ length: MAX_SEATS }, () => new THREE.Vector4()) } };
  constructor(private parent: THREE.Object3D) {}

  hide(): void { for (const s of this.all) s.removeFromParent(); }

  sync(scene: Scene, floor: (x: number, z: number) => number, t: number, hour: number, mood: Mood, wizards: readonly THREE.Vector3[]): void {
    if (this.of !== scene) { this.drop(); this.of = scene; }
    const k = sunThrough(hour);
    if (k <= 0.01) { this.hide(); return; }
    if (!this.laid) this.lay(scene, floor);
    for (const s of this.all) if (!s.parent) this.parent.add(s);
    // (from the sun's side, but never as flat as a low sun: it has come over the crowns)
    const [x, y, z] = mood.sunAt, flat = Math.hypot(x, z) || 1;
    this.u.lSun.value.set(x / flat, Math.max(y / flat, 1.25), z / flat).normalize();
    this.u.lWho.value.forEach((v, i) => { const at = wizards[i]; if (at) v.set(at.x, at.y + 1, at.z, 1); else v.w = 0; });
    this.u.lTime.value = t % 3600; this.u.lK.value = k; this.u.lCol.value.setHex(mood.sunCol);
  }

  private drop(): void {
    this.hide();
    for (const s of this.all) { s.geometry.dispose(); s.material.dispose(); if (s instanceof THREE.InstancedMesh) s.dispose(); }
    this.all = []; this.laid = false;
  }

  private lay(scene: Scene, floor: (x: number, z: number) => number): void {
    this.laid = true;
    const trunks = scene.instances.filter((it) => /^setpiece\.tree-(old|tall)/.test(it.p)), A = GAP.apart, spots = new Map<string, [number, number]>();
    for (const it of trunks) if (it.p.startsWith('setpiece.tree-old')) {
      const r = Math.ceil(GAP.out / A), i = Math.round(it.x / A), j = Math.round(it.y / A);
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) spots.set(`${i + a},${j + b}`, [i + a, j + b]);
    }
    const chance = (i: number, j: number, n: number): number => { const s = Math.sin(i * 127.1 + j * 311.7 + n * 74.7) * 43758.5453; return s - Math.floor(s); };
    const groups = new Map<string, { at: [number, number, number]; wide: number; dice: number }[]>();
    for (const [i, j] of spots.values()) {
      if (chance(i, j, 5) > GAP.share) continue;
      // (a big gap and one or two small ones beside it)
      for (let q = 0; q < 1 + Math.floor(chance(i, j, 6) * 3); q++) {
        const x = (i + (chance(i, j, 1) - 0.5) * 0.7) * A + (q ? (chance(i, j, 7 + q) - 0.5) * 9 : 0), z = (j + (chance(i, j, 2) - 0.5) * 0.7) * A + (q ? (chance(i, j, 9 + q) - 0.5) * 7 : 0), h = floor(x, z);
        if (Number.isNaN(h) || trunks.some((t) => Math.hypot(t.x - x, t.y - z) < GAP.clear * (t.p === 'setpiece.tree-tall' ? 0.5 : 1))) continue;
        const g = `${Math.floor(i / 5)},${Math.floor(j / 5)}`;
        (groups.get(g) ?? groups.set(g, []).get(g)!).push({ at: [x, h, z], wide: q ? 1.2 + chance(i, j, 11 + q) * 1.3 : 2.6 + chance(i, j, 3) * 2.2, dice: chance(i, j, 13 + q) });
      }
    }
    if (!groups.size) return;
    const beam = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 foot; attribute float dice; uniform vec3 lSun; uniform vec4 lWho[${MAX_SEATS}]; varying vec2 vB; varying float vD, vW, vClear;
        void main() {
          vec3 to = normalize(cameraPosition - foot.xyz), side = normalize(cross(lSun, to));
          float up = position.y + 0.5;
          vec3 w = foot.xyz + lSun * up * ${GAP.long.toFixed(1)} + side * position.x * 2.0 * foot.w * (1.0 + 0.25 * up);
          vB = vec2(position.x * 2.0, up); vD = dice; vW = foot.w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
          vec3 look = normalize(w - cameraPosition); vClear = 1.0;   // (the beam is cut fine enough to work this out at its corners)
          for (int i = 0; i < ${MAX_SEATS}; i++) if (lWho[i].w > 0.5) vClear = min(vClear, smoothstep(${CLEAR[0].toFixed(1)}, ${CLEAR[1].toFixed(1)}, length(cross(look, lWho[i].xyz - cameraPosition)))); }`,
      fragmentShader: /* glsl */ `
        uniform float lTime, lK; uniform vec3 lCol; varying vec2 vB; varying float vD, vW, vClear;
        ${NOISE_GLSL}
        void main() {
          // finer rays inside the beam, coming and going as the leaves move
          float ray = clN(vec2(vB.x * vW * 1.3 + vD * 40.0, lTime * 0.12 + vD * 9.0)) * 0.7 + clN(vec2(vB.x * vW * 3.7 + vD * 90.0, lTime * 0.2)) * 0.3;
          float a = smoothstep(1.0, 0.35, abs(vB.x)) * smoothstep(0.25, 0.8, ray) * smoothstep(0.0, 0.1, vB.y) * smoothstep(1.0, 0.3, vB.y);
          if (a < 0.01) discard;
          gl_FragColor = vec4(lCol * a * mix(0.12, 1.0, vClear) * lK * ${BEAM.toFixed(3)} * (0.75 + 0.5 * vD), 1.0);
        }`,
    });
    const pool = new THREE.ShaderMaterial({
      // (what is there times 1 + pool: the light shows the ground's own colours)
      uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor,
      vertexShader: /* glsl */ `
        attribute vec3 foot; attribute float dice; uniform vec3 lSun; varying vec2 vP, vAt; varying float vD;
        void main() {
          vec2 along = normalize(lSun.xz), q = (position.xz - foot.xy) / foot.z;
          vP = vec2(dot(q, along) / ${LONG.toFixed(1)}, dot(q, vec2(-along.y, along.x))); vD = dice; vAt = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float lTime, lK; uniform vec3 lCol; varying vec2 vP, vAt; varying float vD;
        ${NOISE_GLSL}
        void main() {
          if (dot(vP, vP) > 1.0) discard;
          vec2 q = vAt + vec2(sin(lTime * 0.5 + vD * 6.0), cos(lTime * 0.4)) * 0.12;
          float leaf = clN(q * 0.9) * 0.5 + clN(q * 2.3 + 7.0) * 0.5, r = length(vP);
          float a = smoothstep(0.4, 0.66, leaf + 0.42 * (0.62 - r)) * smoothstep(1.0, 0.8, r);
          gl_FragColor = vec4(lCol * a * lK * ${POOL.toFixed(2)}, 1.0);
        }`,
    });
    for (const list of groups.values()) {
      const beams = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1, 4, 12), beam, list.length), m4 = new THREE.Matrix4();
      beams.geometry.setAttribute('foot', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => [...l.at, l.wide])), 4));
      beams.geometry.setAttribute('dice', new THREE.InstancedBufferAttribute(new Float32Array(list.map((l) => l.dice)), 1));
      list.forEach((l, n) => beams.setMatrixAt(n, m4.makeTranslation(...l.at)));
      for (const [s, name, order, more] of [[new THREE.Mesh(poolSheets(list), pool), 'wood-pool', 2, 12], [beams, 'wood-beam', 4, GAP.long]] as const) {
        s.name = name; s.renderOrder = order; s.raycast = () => {};
        const box = new THREE.Box3().setFromPoints(list.map((l) => new THREE.Vector3(...l.at))); box.expandByScalar(more);
        const round = box.getBoundingSphere(new THREE.Sphere()); if (s instanceof THREE.InstancedMesh) s.boundingSphere = round; else s.geometry.boundingSphere = round;
        this.all.push(tag(s as Lights, 'effects'));
      }
    }
  }
}

/** The pools of light as sheets over the ground's rise and fall, or a bank cuts one off in a straight line; square, since the sun they lie along turns with the hour. why: code/2026-12-27-foot-shade-on-bent-ground */
function poolSheets(list: readonly { at: [number, number, number]; wide: number; dice: number }[]): THREE.BufferGeometry {
  const pos: number[] = [], foot: number[] = [], dice: number[] = [], tris: number[] = [];
  for (const { at: [x, y, z], wide, dice: d } of list) {
    const r = wide * 1.25, half = r * LONG, n = Math.ceil(half * 2 / STEP), first = pos.length / 3, mid = reliefAt(x, z);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const px = x + (i / n * 2 - 1) * half, pz = z + (j / n * 2 - 1) * half;
      pos.push(px, y + riseBetween(px, pz, x, z) - mid + Math.max(0.12, clearOf(px, pz)), pz); foot.push(x, z, r); dice.push(d);
      if (i < n && j < n) { const q = first + j * (n + 1) + i; tris.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('foot', new THREE.Float32BufferAttribute(foot, 3)); g.setAttribute('dice', new THREE.Float32BufferAttribute(dice, 1)); g.setIndex(tris);
  return g;
}
