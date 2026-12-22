/**
 * A small cue at the caster that a partner sees too: a Binding back from its cooldown (EV.bindingBack) winks a violet
 * four-pointed star over the wizard's head. A refused cast draws nothing here, whatever its element: a 'dry' event is
 * its sound and the flash on its HUD cap.
 * Records are keyed by tick (TickList), so a replayed step adds none twice and a rewind drops what it undid. Everything
 * is one mesh of camera-facing quads, rebuilt while a record lives. why: code/2026-12-21-cast-cues
 */
import * as THREE from 'three';
import { EV, MAX_SEATS, type World } from '@wizard-sim/sim';
import type { SpellLights } from './lights';
import { premulMaterial } from './particles';
import { TickList } from './tick-list';

/** Seconds the star lasts, and its height (u) over the floor: above the hat. */
const LIFE = 0.9, SPARK_H = 3.35;
interface Cue { tick: number; who: number }
type V3 = [number, number, number];
type RGB = readonly [number, number, number];
const VIOLET: RGB = [0.3, 0.02, 0.85], LILAC: RGB = [0.85, 0.35, 1.7];

/** Which way a fragment is shaded (aData.z). */
const STAR = 0, DOT = 1;

const VERT = /* glsl */ `
attribute vec4 aColor;
attribute vec3 aData;   // uv, shade kind
varying vec4 vColor;
varying vec3 vData;
void main() { vColor = aColor; vData = aData; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;

const FRAG = /* glsl */ `
varying vec4 vColor;   // rgb (linear), strength
varying vec3 vData;
void main() {
  vec2 p = vData.xy;
  float k = vData.z, s = vColor.a;
  vec3 c = vColor.rgb;
  float light = 0.0, cover = 0.0;
  if (k < ${STAR}.5) {
    // four needle rays off a small hot heart, a soft halo behind
    float r = length(p);
    float rays = max(exp(-abs(p.x) * 26.0 - abs(p.y) * 1.6), exp(-abs(p.y) * 26.0 - abs(p.x) * 2.2)) * (1.0 - smoothstep(0.7, 1.0, r));
    float heart = exp(-r * r * 40.0), halo = exp(-r * r * 9.0) * 0.3;
    cover = min(1.0, rays + heart + halo);
    light = rays * 0.9 + heart * 1.6;
  } else {
    float r = length(p);
    cover = exp(-r * r * 6.0) * (1.0 - smoothstep(0.8, 1.0, r));
    light = exp(-r * r * 30.0);
  }
  float a = clamp(cover * s, 0.0, 1.0);
  gl_FragColor = vec4(c * a + mix(c, vec3(1.0), 0.4) * light * s, a * 0.85);
}`;

const hash = (a: number, b: number): number => {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

export class CastCues {
  readonly group = new THREE.Group();
  private readonly list = new TickList<Cue>((c) => c, () => LIFE + 0.1);
  private readonly mesh: THREE.Mesh;
  private readonly geo = new THREE.BufferGeometry();
  private cap = 0;
  private P: number[] = []; private C: number[] = []; private D: number[] = []; private I: number[] = [];
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();

  constructor(private readonly heightAt: (x: number, z: number) => number) {
    const m = premulMaterial(new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.mesh = new THREE.Mesh(this.geo, m);
    this.mesh.name = 'cues'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
    this.group.add(this.mesh);
    this.upload();   // (empty: which attributes there are is part of the program's key, so the warm-up must see them)
    this.group.visible = false;
  }

  afterStep(w: World): void {
    for (const e of w.events) {
      if (e.kind !== 'note' || e.ev !== EV.bindingBack) continue;
      // no star over the fallen
      if (e.who < 0 || e.who >= MAX_SEATS || w.bodies.downed[e.who] || this.list.some((c) => c.tick === e.tick && c.who === e.who)) continue;
      this.list.push({ tick: e.tick, who: e.who });
    }
    if (this.list.length) this.list.prune(w.clock[0]);
  }

  rewind(tick: number): void { this.list.rewind(tick); }

  reset(): void { this.list.reset(); this.group.visible = false; }

  /** Draw at time t (s, the sim clock). */
  update(t: number, cam: THREE.Camera, bodyAt: (i: number) => [number, number], lights: SpellLights | null): void {
    this.P.length = this.C.length = this.D.length = this.I.length = 0;
    this.right.setFromMatrixColumn(cam.matrixWorld, 0);
    this.up.setFromMatrixColumn(cam.matrixWorld, 1);
    for (const c of this.list.items) {
      const age = t - c.tick / 60;
      if (age < 0 || age >= LIFE) continue;
      const [bx, by] = bodyAt(c.who);
      this.back(c, age, bx, by, lights);
    }
    this.group.visible = this.I.length > 0;
    if (this.group.visible) this.upload();
  }

  private back(c: Cue, age: number, bx: number, by: number, lights: SpellLights | null): void {
    const k = age / LIFE;
    // pops past its size, twinkles, then draws in to a point
    const pop = age < 0.14 ? 1.35 * (age / 0.14) : 1 + 0.35 * Math.max(0, 1 - (age - 0.14) / 0.12);
    const size = 1.25 * pop * (1 - clamp01((k - 0.45) / 0.55) ** 2) * (0.92 + 0.08 * Math.sin(age * 38));
    // over the hat, a little to the screen's right
    const h = this.heightAt(bx, by) + SPARK_H + age * 0.35;
    const x = bx + this.right.x * 0.55, z = by + this.right.z * 0.55;
    const fade = 1 - clamp01((k - 0.75) / 0.25);
    this.sprite([x, h, z], size, VIOLET, fade, STAR, age * 0.5);
    this.sprite([x, h, z], size * 0.6, VIOLET, fade, DOT);   // a deep violet bloom, so it reads at the game's zoom on pale stone
    this.sprite([x, h, z], size * 0.35, LILAC, fade * 0.8, STAR, Math.PI / 4);
    for (let i = 0; i < 5; i++) {
      const r = (n: number) => hash(c.tick + i * 31, c.who * 7 + n);
      const a = r(1) * Math.PI * 2, out = 0.25 + (0.6 + r(2) * 0.7) * (1 - (1 - clamp01(age / 0.5)) ** 2);
      const u = Math.cos(a) * out, v = Math.sin(a) * out * 0.8 - age * age * 0.9;
      const p: V3 = [x + this.right.x * u + this.up.x * v, h + this.up.y * v, z + this.right.z * u + this.up.z * v];
      this.sprite(p, 0.13 * (1 - k) + 0.03, LILAC, 1 - k, i % 2 ? DOT : STAR);
    }
    lights?.add(x, h, z, 0x9b4dff, 1.4 * fade * Math.min(1, age / 0.1), 4);
  }

  /** A camera-facing quad of half-size r at p, turned `rot` on screen. */
  private sprite(p: V3, r: number, c: RGB, a: number, shade: number, rot = 0): void {
    if (r <= 0 || a <= 0) return;
    const base = this.P.length / 3, ca = Math.cos(rot) * r, sa = Math.sin(rot) * r, R = this.right, U = this.up;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = u * ca - v * sa, y = u * sa + v * ca;
      this.P.push(p[0] + R.x * x + U.x * y, p[1] + R.y * x + U.y * y, p[2] + R.z * x + U.z * y);
      this.C.push(c[0], c[1], c[2], a);
      this.D.push(u, v, shade);
    }
    this.I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  private upload(): void {
    const verts = this.P.length / 3, need = Math.max(verts, this.I.length / 1.5);
    if (!this.cap || need > this.cap) {
      this.cap = 1 << Math.ceil(Math.log2(Math.max(256, need)));
      const dyn = (a: THREE.TypedArray, size: number) => new THREE.BufferAttribute(a, size).setUsage(THREE.DynamicDrawUsage);
      this.geo.dispose();
      this.geo.setAttribute('position', dyn(new Float32Array(this.cap * 3), 3));
      this.geo.setAttribute('aColor', dyn(new Float32Array(this.cap * 4), 4));
      this.geo.setAttribute('aData', dyn(new Float32Array(this.cap * 3), 3));
      this.geo.setIndex(dyn(new Uint32Array(this.cap * 2), 1));
    }
    for (const [name, data] of [['position', this.P], ['aColor', this.C], ['aData', this.D]] as const) {
      const at = this.geo.getAttribute(name) as THREE.BufferAttribute;
      at.array.set(data); at.needsUpdate = true;
    }
    this.geo.index!.array.set(this.I); this.geo.index!.needsUpdate = true;
    this.geo.setDrawRange(0, this.I.length);
  }

  dispose(): void { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
