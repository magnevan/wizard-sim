/**
 * Small cues at the caster that say what happened to a spell's resources, so a partner sees it too:
 *   - a Binding back from its cooldown (EV.bindingBack): a violet four-pointed star winks over the wizard's head;
 *   - a Sigil refused (kind 'dry', look Sigil: no free Binding): violet smoke curls out of the hands and thins away;
 *   - a Shield refused (kind 'dry', look Shield: Concentration under the reserve, or no Binding): a pane of the force
 *     field's gold glass starts in front of the hands, stutters and falls apart.
 * Records are keyed by tick (TickList), so a replayed step adds none twice and a rewind drops what it undid. Everything
 * is one mesh of camera-facing quads and strips, rebuilt while a record lives. why: code/2026-12-21-cast-cues
 */
import * as THREE from 'three';
import { EL, EV, MAX_SEATS, type World } from '@wizard-sim/sim';
import type { SpellLights } from './lights';
import { premulMaterial } from './particles';
import { TickList } from './tick-list';

type Kind = 'back' | 'sigil' | 'shield';
/** Seconds each cue lasts. */
const LIFE: Record<Kind, number> = { back: 0.9, sigil: 0.85, shield: 0.55 };
/** Heights (u) over the floor: the hands when the model isn't drawn, and the spark over the hat. */
const HANDS_H = 1.35, SPARK_H = 3.35;
interface Cue { tick: number; kind: Kind; who: number; ax: number; ay: number }
type V3 = [number, number, number];
type RGB = readonly [number, number, number];
const VIOLET: RGB = [0.3, 0.02, 0.85], LILAC: RGB = [0.85, 0.35, 1.7];
const GOLD: RGB = [1.0, 0.4, 0.0], PEARL: RGB = [1.5, 1.05, 0.3];

/** Which way a fragment is shaded (aData.z). */
const STAR = 0, DOT = 1, SMOKE = 2, GLASS = 3;

const VERT = /* glsl */ `
attribute vec4 aColor;
attribute vec4 aData;   // uv (or along, across), shade kind, seed
varying vec4 vColor;
varying vec4 vData;
void main() { vColor = aColor; vData = aData; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;

const FRAG = /* glsl */ `
varying vec4 vColor;   // rgb (linear), strength
varying vec4 vData;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 p = vData.xy;
  float k = vData.z, seed = vData.w, s = vColor.a;
  vec3 c = vColor.rgb;
  float light = 0.0, cover = 0.0;
  if (k < ${STAR}.5) {
    // four needle rays off a small hot heart, a soft halo behind
    float r = length(p);
    float rays = max(exp(-abs(p.x) * 26.0 - abs(p.y) * 1.6), exp(-abs(p.y) * 26.0 - abs(p.x) * 2.2)) * (1.0 - smoothstep(0.7, 1.0, r));
    float heart = exp(-r * r * 40.0), halo = exp(-r * r * 9.0) * 0.3;
    cover = min(1.0, rays + heart + halo);
    light = rays * 0.9 + heart * 1.6;
  } else if (k < ${DOT}.5) {
    float r = length(p);
    cover = exp(-r * r * 6.0) * (1.0 - smoothstep(0.8, 1.0, r));
    light = exp(-r * r * 30.0);
  } else if (k < ${SMOKE}.5) {
    // a curl of smoke: p.x along it (0 tail .. 1 head), p.y across (-1..1); noise eats its edges, a bright thread runs in it
    float n = vnoise(vec2(p.x * 7.0 + seed * 9.0, p.y * 1.7)) * 0.65 + vnoise(vec2(p.x * 17.0, p.y * 4.0 + seed)) * 0.35;
    float body = 1.0 - smoothstep(0.25, 1.0, abs(p.y) + (n - 0.5) * 0.9);
    float ends = smoothstep(0.0, 0.18, p.x) * (1.0 - smoothstep(0.82, 1.0, p.x));
    float thread = exp(-abs(p.y + (n - 0.5) * 0.8) * 4.0) * smoothstep(0.45, 0.8, n);
    cover = body * ends * (0.55 + 0.45 * n);
    light = thread * ends * 0.35;
  } else {
    // the refused field: p.x along the arc (0..1), p.y up it (0..1); s falls as it dies and the gaps grow with it
    float hole = vnoise(vec2(p.x * 6.0, p.y * 4.0) + seed * 7.0);
    float gone = (1.0 - s) * 1.1 - 0.15;
    float there = smoothstep(gone, gone + 0.12, hole);
    float top = exp(-abs(p.y - 0.93) / 0.045), foot = exp(-abs(p.y - 0.06) / 0.05) * 0.5;
    float ink = exp(-abs(p.y - 0.91) / 0.11);   // a dark amber bed under the bright line: gold alone is lost on the pale stone
    float ends = exp(-min(p.x, 1.0 - p.x) / 0.035) * 0.9;
    float dash = step(0.32, vnoise(vec2(p.x * 14.0 + seed, p.y * 9.0)));
    float edge = max(top, max(ends, foot)) * dash;
    float glint = smoothstep(0.55, 1.0, sin(p.x * 7.0 - p.y * 4.0 + seed * 6.0)) * 0.12;
    float body = (0.75 + glint) * smoothstep(0.0, 0.5, p.y);
    float on = mix(1.0, there, 0.9) * smoothstep(0.0, 0.25, s);
    cover = min(1.0, body + max(edge, ink * dash * 0.8)) * on;
    c = mix(c * vec3(0.55, 0.45, 0.4), c * 1.3, clamp(edge + glint * 4.0, 0.0, 1.0));
    light = (top + ends) * dash * 1.1 * on;
    s = min(1.0, s * 1.8);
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
  private readonly list = new TickList<Cue>((c) => c, (c) => LIFE[c.kind] + 0.1);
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
    this.group.visible = false;
  }

  afterStep(w: World): void {
    for (const e of w.events) {
      let kind: Kind;
      if (e.kind === 'note' && e.ev === EV.bindingBack) kind = 'back';
      else if (e.kind === 'dry' && e.look === EL.sigil) kind = 'sigil';
      else if (e.kind === 'dry' && e.look === EL.shield) kind = 'shield';
      else continue;
      // choosing a Survive power-up refuses Shield and Sigil with a dry too, but no spell failed; no star over the fallen
      if (e.who < 0 || e.who >= MAX_SEATS || w.run?.choose[e.who] || w.bodies.downed[e.who] || this.list.some((c) => c.tick === e.tick && c.who === e.who && c.kind === kind)) continue;
      const x = w.seats.aimX[e.who], y = w.seats.aimY[e.who], l = Math.hypot(x, y);
      this.list.push({ tick: e.tick, kind, who: e.who, ax: l > 1e-3 ? x / l : 0, ay: l > 1e-3 ? y / l : -1 });
    }
    if (this.list.length) this.list.prune(w.clock[0]);
  }

  rewind(tick: number): void { this.list.rewind(tick); }

  reset(): void { this.list.reset(); this.group.visible = false; }

  /** Draw at time t (s, the sim clock). `castAt`: where the drawn model's hands are (effects space). */
  update(t: number, cam: THREE.Camera, bodyAt: (i: number) => [number, number], castAt: ((i: number) => [number, number, number] | null) | undefined, lights: SpellLights | null): void {
    this.P.length = this.C.length = this.D.length = this.I.length = 0;
    this.right.setFromMatrixColumn(cam.matrixWorld, 0);
    this.up.setFromMatrixColumn(cam.matrixWorld, 1);
    for (const c of this.list.items) {
      const age = t - c.tick / 60;
      if (age < 0 || age >= LIFE[c.kind]) continue;
      const [bx, by] = bodyAt(c.who);
      if (c.kind === 'back') this.back(c, age, bx, by, lights);
      else {
        const hands: V3 = castAt?.(c.who) ?? [bx + c.ax * 0.7, this.heightAt(bx, by) + HANDS_H, by + c.ay * 0.7];
        if (c.kind === 'sigil') this.smoke(c, age, hands, lights);
        else this.glass(c, age, bx, by, hands, lights);
      }
    }
    this.group.visible = this.I.length > 0;
    if (this.group.visible) this.upload();
  }

  private back(c: Cue, age: number, bx: number, by: number, lights: SpellLights | null): void {
    const k = age / LIFE.back;
    // pops past its size, twinkles, then draws in to a point
    const pop = age < 0.14 ? 1.35 * (age / 0.14) : 1 + 0.35 * Math.max(0, 1 - (age - 0.14) / 0.12);
    const size = 1.25 * pop * (1 - clamp01((k - 0.45) / 0.55) ** 2) * (0.92 + 0.08 * Math.sin(age * 38));
    // over the hat, a little to the screen's right
    const h = this.heightAt(bx, by) + SPARK_H + age * 0.35;
    const x = bx + this.right.x * 0.55, z = by + this.right.z * 0.55;
    const fade = 1 - clamp01((k - 0.75) / 0.25);
    this.sprite([x, h, z], size, VIOLET, fade, STAR, 0, age * 0.5);
    this.sprite([x, h, z], size * 0.6, VIOLET, fade, DOT, 0);   // a deep violet bloom, so it reads at the game's zoom on pale stone
    this.sprite([x, h, z], size * 0.35, LILAC, fade * 0.8, STAR, 0, Math.PI / 4);
    for (let i = 0; i < 5; i++) {
      const r = (n: number) => hash(c.tick + i * 31, c.who * 7 + n);
      const a = r(1) * Math.PI * 2, out = 0.25 + (0.6 + r(2) * 0.7) * (1 - (1 - clamp01(age / 0.5)) ** 2);
      const u = Math.cos(a) * out, v = Math.sin(a) * out * 0.8 - age * age * 0.9;
      const p: V3 = [x + this.right.x * u + this.up.x * v, h + this.up.y * v, z + this.right.z * u + this.up.z * v];
      this.sprite(p, 0.13 * (1 - k) + 0.03, LILAC, 1 - k, i % 2 ? DOT : STAR, i);
    }
    lights?.add(x, h, z, 0x9b4dff, 1.4 * fade * Math.min(1, age / 0.1), 4);
  }

  private smoke(c: Cue, age: number, from: V3, lights: SpellLights | null): void {
    const fx = c.ax, fz = c.ay, sx = -c.ay, sz = c.ax;
    for (let i = 0; i < 3; i++) {
      const r = (n: number) => hash(c.tick + i * 53, c.who * 11 + n);
      // each curl runs out along its own path: its head races, its tail follows, then both are gone
      const late = i * 0.07, head = clamp01((age - late) / 0.38), tail = clamp01((age - late - 0.24) / 0.5);
      if (head <= tail) continue;
      const reach = 1.0 + r(1) * 0.6, rise = 0.8 + i * 0.7, spread = (i - 1) * 0.85, ph = r(3) * 6.3;
      const at = (s: number): V3 => {
        const curl = Math.sin(s * 9 + ph + age * 5) * 0.42 * s, bob = Math.cos(s * 9 + ph + age * 5) * 0.36 * s;
        const o = 1 - (1 - s) * (1 - s);
        return [from[0] + fx * reach * o + sx * (spread * s + curl), from[1] + rise * s * s + bob, from[2] + fz * reach * o + sz * (spread * s + curl)];
      };
      const n = 26, path: V3[] = [], widths: number[] = [];
      for (let j = 0; j <= n; j++) {
        const s = tail + (head - tail) * (j / n);
        path.push(at(s)); widths.push(0.08 + 0.3 * s * Math.sin(Math.PI * Math.min(1, s * 0.9 + 0.08)));
      }
      this.strip(path, widths, VIOLET, 1 - clamp01((age - 0.55) / 0.3), SMOKE, r(4));
    }
    // the spell that didn't take: a knot of light at the hands, gone at once, and a few sparks dropping out of it
    const puff = 1 - clamp01(age / 0.22);
    if (puff > 0) this.sprite(from, 0.45 + age * 2, VIOLET, puff, DOT, 0);
    for (let i = 0; i < 7; i++) {
      const r = (n: number) => hash(c.tick + i * 17, c.who * 13 + n);
      const life = 0.35 + r(1) * 0.4, k = age / life;
      if (k >= 1) continue;
      const out = (0.8 + r(2) * 1.4) * age, side = (r(3) - 0.5) * 2.2 * age, fall = (1.4 * r(4)) * age - 3 * age * age;
      this.sprite([from[0] + fx * out + sx * side, from[1] + fall, from[2] + fz * out + sz * side], 0.09 * (1 - k * 0.5), LILAC, 1 - k, DOT, i);
    }
    lights?.add(from[0], from[1], from[2], 0x8a3dff, 1.8 * (1 - clamp01(age / 0.5)), 3);
  }

  private glass(c: Cue, age: number, bx: number, by: number, hands: V3, lights: SpellLights | null): void {
    const k = age / LIFE.shield;
    // it lights, drops out, catches again weaker, and is gone
    const beat = age < 0.05 ? age / 0.05 : age < 0.14 ? 1 : age < 0.19 ? 0.4 : age < 0.3 ? 0.8 : 0.75 * (1 - clamp01((age - 0.3) / 0.25));
    const g = this.heightAt(bx, by), R = 1.5, mid = Math.atan2(c.ay, c.ax), half = 0.95;
    const cols = 16;
    const base = this.P.length / 3, seed = hash(c.tick, c.who);
    for (let i = 0; i <= cols; i++) {
      const f = i / cols, a = mid + (f - 0.5) * 2 * half;
      // tallest in the middle: a low pointed pane, not yet the full field
      const top = 1.1 + 1.8 * Math.sin(Math.PI * f) ** 0.6 * Math.min(1, age / 0.08);
      const x = bx + Math.cos(a) * R, z = by + Math.sin(a) * R;
      for (let j = 0; j < 2; j++) {
        this.P.push(x, g + (j ? top : 0.45), z);
        this.C.push(GOLD[0], GOLD[1], GOLD[2], beat);
        this.D.push(f, j, GLASS, seed);
      }
      if (i < cols) { const v = base + i * 2; this.I.push(v, v + 2, v + 3, v, v + 3, v + 1); }
    }
    // splinters of it dropping away once it gives
    const fallen = age - 0.17;
    if (fallen > 0) for (let i = 0; i < 14; i++) {
      const r = (n: number) => hash(c.tick + i * 41, c.who * 5 + n);
      const a = mid + (r(1) - 0.5) * 2 * half, y = 0.7 + r(2) * 1.5 + (r(3) - 0.3) * fallen - 3.4 * fallen * fallen;
      const out = R + (r(4) - 0.3) * fallen * 1.8, fade = (1 - clamp01((age - 0.3) / 0.25)) * clamp01(y / 0.3);
      if (fade <= 0.01) continue;
      this.sprite([bx + Math.cos(a) * out, g + y, by + Math.sin(a) * out], 0.07 + r(5) * 0.08, i % 3 ? GOLD : PEARL, fade, i % 3 ? DOT : STAR, i, r(6) * 3 + age * 9);
    }
    const flash = 1 - clamp01(age / 0.16);
    if (flash > 0) this.sprite(hands, 0.6, GOLD, flash, STAR, 0);
    lights?.add(hands[0], hands[1], hands[2], 0xffd38a, 2 * beat * (1 - k), 3.5);
  }

  /** A camera-facing quad of half-size r at p, turned `rot` on screen. */
  private sprite(p: V3, r: number, c: RGB, a: number, shade: number, seed: number, rot = 0): void {
    if (r <= 0 || a <= 0) return;
    const base = this.P.length / 3, ca = Math.cos(rot) * r, sa = Math.sin(rot) * r, R = this.right, U = this.up;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = u * ca - v * sa, y = u * sa + v * ca;
      this.P.push(p[0] + R.x * x + U.x * y, p[1] + R.y * x + U.y * y, p[2] + R.z * x + U.z * y);
      this.C.push(c[0], c[1], c[2], a);
      this.D.push(u, v, shade, seed);
    }
    this.I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** A ribbon along `path`, turned to the camera, `widths` its half-width at each point. */
  private strip(path: V3[], widths: number[], c: RGB, a: number, shade: number, seed: number): void {
    if (a <= 0) return;
    const base = this.P.length / 3, R = this.right, U = this.up, n = path.length;
    for (let i = 0; i < n; i++) {
      const p = path[Math.max(0, i - 1)], q = path[Math.min(n - 1, i + 1)];
      // the path's run on screen, and the screen direction across it
      const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2];
      const su = dx * R.x + dy * R.y + dz * R.z, sv = dx * U.x + dy * U.y + dz * U.z, l = Math.hypot(su, sv) || 1;
      const nu = -sv / l * widths[i], nv = su / l * widths[i];
      for (const side of [-1, 1]) {
        this.P.push(path[i][0] + (R.x * nu + U.x * nv) * side, path[i][1] + (R.y * nu + U.y * nv) * side, path[i][2] + (R.z * nu + U.z * nv) * side);
        this.C.push(c[0], c[1], c[2], a);
        this.D.push(i / (n - 1), side, shade, seed);
      }
      if (i < n - 1) { const v = base + i * 2; this.I.push(v, v + 2, v + 3, v, v + 3, v + 1); }
    }
  }

  private upload(): void {
    const verts = this.P.length / 3, need = Math.max(verts, this.I.length / 1.5);
    if (need > this.cap) {
      this.cap = 1 << Math.ceil(Math.log2(Math.max(256, need)));
      const dyn = (a: THREE.TypedArray, size: number) => new THREE.BufferAttribute(a, size).setUsage(THREE.DynamicDrawUsage);
      this.geo.dispose();
      this.geo.setAttribute('position', dyn(new Float32Array(this.cap * 3), 3));
      this.geo.setAttribute('aColor', dyn(new Float32Array(this.cap * 4), 4));
      this.geo.setAttribute('aData', dyn(new Float32Array(this.cap * 4), 4));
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
