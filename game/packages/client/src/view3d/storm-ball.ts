/**
 * What hangs in the Lightning source: a thundercloud rolled into a ball. Its inside is walked through from front to back, boils,
 * and is lit from wherever a flash goes off in it; arcs crawl over its skin, spring off in loops, and leap to the two copper
 * coils beside it, where they wind down to the ground turn by turn. An arc never moves once it has fired: it flashes, then
 * fades, and the next one takes another way. The arcs go into the batch the lighthouse's own bolts are drawn in, so the cloud
 * is the only shader here.
 *
 * All of it stands on the ball's middle, in u. The sim reads none of it. why: design/2026-12-25-five-sources-in-motion
 */
import * as THREE from 'three';
import { workAdd } from '@wizard-sim/sim';
import { rng } from '../world/foliage';
import { PITCH } from './camera3d';
import { channel, segsFor, type BoltBatch } from './fx/lightning';
import type { V3 } from './fx/math';
import { TAU, noisePicture } from './source-kit';

/** The ball's radius; the coils: u from its middle to each, u from there up to the knob's middle, down to the winding's top and down to the ground, and the winding's radius. */
export const BALL = 0.92, COILS = { out: 1.72, knob: 0.62, top: 0.2, foot: 1.72, r: 0.33 } as const;
const FLASHES = 5, STEP = 1 / 60;
const rnd = rng(11), some = (a: number, b: number): number => a + rnd() * (b - a);

const cloud = (): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uK: { value: 1 }, uG: { value: 0 }, uN: { value: noisePicture() }, uF: { value: Array.from({ length: FLASHES }, () => new THREE.Vector4()) } },
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: 'varying vec2 q; void main() { q = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float uT, uK, uG; uniform sampler2D uN; uniform vec4 uF[${FLASHES}]; varying vec2 q;
    float n3(vec3 x) { vec3 i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f); vec2 r = textureLod(uN, (i.xy + vec2(37.0, 17.0) * i.z + f.xy + 0.5) / 64.0, 0.0).rg; return mix(r.x, r.y, f.z); }
    float n2(vec2 p) { return n3(vec3(p, 3.5)); }
    void main() {
      float r = length(q); vec2 dir = q / max(r, 1e-4);
      float e = r + 0.05 + 0.26 * (n2(dir * 1.7 + vec2(uT * 0.7, -uT * 0.5)) - 0.5) + 0.17 * (n2(dir * 4.1 + vec2(-uT * 1.1, uT * 0.9)) - 0.5) + 0.08 * (n2(dir * 9.0 + vec2(uT * 2.0, uT * 1.6)) - 0.5);
      vec3 lit = vec3(0.0); float left = 1.0;
      if (e < 1.0) {
        float deep = sqrt(1.0 - e * e), ds = deep / 6.0, ca = cos(uT * 0.33), sa = sin(uT * 0.33), dither = 0.4 * (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - 0.5);
        for (int i = 0; i < 12; i++) {
          vec3 p = vec3(q, deep - ds * (float(i) + 0.5 + dither)), b = vec3(p.x * ca + p.z * sa, p.y, p.z * ca - p.x * sa);
          vec3 w = vec3(n3(b * 1.9 + vec3(0.0, uT * 0.55, 3.0)), n3(b * 1.9 + vec3(7.0, -uT * 0.48, uT * 0.3)), n3(b * 1.9 + vec3(-uT * 0.5, 4.0, 9.0))) - 0.5, m = b * 2.7 + w * 2.6;
          float n = n3(m + vec3(0.0, -uT * 0.6, 0.0)) * 0.62 + n3(m * 2.3 + vec3(uT * 0.7, 0.0, -uT * 0.5)) * 0.28 + n3(m * 5.1 - vec3(0.0, uT * 1.1, 0.0)) * 0.13;
          float thick = smoothstep(0.44, 0.64, n + 0.06 * (length(p) - 0.5)), rise = smoothstep(0.47, 0.72, n), flash = 0.0;
          for (int k = 0; k < ${FLASHES}; k++) { vec3 d = p - uF[k].xyz; flash += uF[k].w * exp(-dot(d, d) * 13.0); }
          vec3 c = mix(vec3(0.008, 0.006, 0.026), vec3(0.066, 0.054, 0.17), rise * rise * clamp(0.55 + 0.55 * p.y - 0.25 * p.x + 0.25 * p.z, 0.12, 1.2)) + vec3(0.46, 0.40, 1.6) * flash * (0.45 + 0.95 * rise);
          float a = 1.0 - exp(-thick * ds * 5.0);
          lit += left * (c * a + vec3(0.5, 0.42, 1.9) * flash * ds * 0.55); left *= 1.0 - a;
          if (left < 0.02) break;
        }
        lit += left * vec3(0.016, 0.012, 0.09);
      }
      // the thin bright skin, and the haze that frays off it
      float body = smoothstep(1.0, 0.93, e), flare = smoothstep(0.52, 0.86, n2(dir * 1.9 + vec2(uT * 1.3, -uT * 0.9))), off = (e - 0.97) * mix(34.0, 15.0, flare), skin = exp(-off * off) * (0.22 + 1.9 * flare);
      float haze = exp(-max(0.0, e - 0.96) * 5.5) * step(0.96, e) * (0.12 + 0.45 * n2(dir * 4.0 + vec2(e * 3.0 - uT * 2.0, uT)) + 0.5 * flare) * smoothstep(1.5, 1.1, r);
      // what it throws on the wall behind it, brighter as it flashes
      float wall = (1.0 - body) * uG * pow(max(0.0, 1.0 - r / 2.4), 2.0);
      gl_FragColor = vec4(lit * body * 0.93 + vec3(0.95, 0.90, 2.0) * skin + vec3(0.30, 0.25, 1.1) * haze * 0.55 + vec3(0.16, 0.11, 0.42) * wall, clamp(body * 0.93 + skin * 0.3, 0.0, 1.0)) * uK;
    }`,
});

/** An arc; `with`: where the ball had strayed to when it fired, if it goes with the ball. */
interface Arc { pts: V3[]; half: number; life: number; amp: number; age: number; with: V3 | null }
/** What runs down a coil: which (−1 or 1), u under the middle, how fast, how far round, which way, and where it gives out. */
interface Run { side: number; y: number; pace: number; turn: number; way: number; stop: number; amp: number }

/** The two ends of the piece being drawn, so that none is made anew. */
const ENDS: [V3, V3] = [[0, 0, 0], [0, 0, 0]];

export class StormBall {
  /** The cloud, in the effects' scene, its middle where the source hangs. */
  readonly card = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 4.8), cloud());
  private u = this.card.material.uniforms;
  private arcs: Arc[] = [];
  private runs: Run[] = [];
  private flashes = Array.from({ length: FLASHES }, () => ({ fall: 8, again: 0, next: 0 }));
  private last = -1; private crawl = 0; private loop = 0; private leap = 0.4; private due = 0;
  private stray: V3 = [0, 0, 0]; private to: V3 = [0, 0, 0]; private shift = 0;
  /** How bright the flash of its last leap still is. */
  flash = 0;

  constructor() { this.card.rotation.x = -PITCH; this.card.renderOrder = 3; this.card.visible = false; }

  /**
   * `size`: how much of the ball there is, 0 (none) to over 1 (swollen); `wild`: how restless, 0 to 1, and up to 3 as it flares; `coils`: how much leaps between
   * the coils with no ball there, 0 to 1. `c`: its middle in the effects' scene; t: s.
   */
  sync(size: number, wild: number, coils: number, c: V3, t: number): void {
    const dt = this.last < 0 || t < this.last ? 1 / 60 : Math.min(0.1, t - this.last), u = this.u;
    this.last = t;
    this.card.visible = size > 0.03;
    this.flash *= Math.exp(-dt * 9);
    if ((this.shift -= dt) < 0) { this.shift = some(0.25, 0.9); const far = 0.12 + 0.12 * wild; this.to = [some(-far, far), some(-far, far), 0]; }
    for (let i = 0; i < 2; i++) this.stray[i] += (this.to[i] - this.stray[i]) * (1 - Math.exp(-dt * 5));
    const R = BALL * size * (1 + 0.05 * this.flash), [x, y] = this.stray;
    this.card.position.set(c[0] + x, c[1] + y * Math.cos(PITCH), c[2] - y * Math.sin(PITCH)); this.card.scale.setScalar(Math.max(0.01, R));
    u.uT.value = t % 3600; u.uK.value = Math.min(1, size * 3); u.uG.value = 0.55 + 0.9 * this.flash + 0.12 * Math.min(4, this.flashes.reduce((sum, _, i) => sum + (u.uF.value[i] as THREE.Vector4).w, 0));
    this.flashes.forEach((f, i) => {
      const v = u.uF.value[i] as THREE.Vector4;
      v.w *= Math.exp(-dt * f.fall);
      if ((f.next -= dt * (1 + 1.5 * wild)) > 0) return;
      if (f.again > 0) f.again--;
      else { const a = some(0, TAU), h = some(-1, 1), r = Math.cbrt(rnd()) * 0.78, s = Math.sqrt(1 - h * h); v.set(r * s * Math.cos(a), r * h, r * s * Math.sin(a) * 0.8 + 0.15, 0); f.again = rnd() < 0.5 ? Math.floor(some(1, 4)) : 0; }
      v.w = some(0.7, 2.3); f.fall = some(4, 16); f.next = f.again ? some(0.04, 0.11) : some(0.12, 1.1);
    });
    let kept = 0;
    for (const a of this.arcs) if ((a.age += dt) < a.life) this.arcs[kept++] = a;
    this.arcs.length = kept;
    if (size > 0.03) this.skin(dt, R, wild);
    this.leaps(dt, size, R, wild, coils);
    // (in even steps, so that a trail is as bright at any frame rate, and none is left while time stands still)
    for (this.due = Math.min(0.1, this.due + dt); this.due >= STEP; this.due -= STEP) this.ground(STEP);
  }

  /** A point in the ball's own flat measure (right, up, 1 at its edge), laid on its near side. */
  private on(x: number, y: number, R: number): V3 {
    const l = Math.hypot(x, y), k = l > 1.02 ? 1.02 / l : 1, z = Math.sqrt(Math.max(0, 1.04 - (l * k) ** 2)), X = x * k * R + this.stray[0], Y = y * k * R + this.stray[1], Z = z * R;
    return [X, Y * Math.cos(PITCH) + Z * Math.sin(PITCH), Z * Math.cos(PITCH) - Y * Math.sin(PITCH)];
  }
  /** The other way about: where in that measure a point laid on it is. */
  private back(p: V3, R: number): [number, number] { return [(p[0] - this.stray[0]) / R, (p[1] * Math.cos(PITCH) - p[2] * Math.sin(PITCH) - this.stray[1]) / R]; }
  /** u beside and above the ball's middle, as the screen shows it. */
  private flat(x: number, y: number): V3 { return [x, y * Math.cos(PITCH), -y * Math.sin(PITCH)]; }
  private fire(pts: V3[], half: number, life: number, amp: number, own = false): void { if (this.arcs.length < 150) this.arcs.push({ pts, half, life, amp, age: 0, with: own ? [this.stray[0], this.stray[1], 0] : null }); }
  private bolt(a: V3, b: V3, rough = 0.2): V3[] { return channel(a, b, some(0, 999), segsFor(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 3, 4, 12), rough); }

  /** The arcs that crawl over it, a few long-lived ones among many quick ones, and the loops that spring off and fall back. */
  private skin(dt: number, R: number, wild: number): void {
    for (this.crawl -= dt; this.crawl < 0; this.crawl += some(0.012, 0.035) / (1 + wild)) {
      const u = some(0, TAU), r = rnd() ** 0.38 * 0.97, d = some(0, TAU), long = some(0.45, 1.5), big = rnd() < 0.22, a = [Math.cos(u) * r, Math.sin(u) * r], n = big ? 15 : 9, pts: V3[] = [];
      for (let i = 0, x = a[0], y = a[1], turn = d; i <= n; i++) { pts.push(this.on(x, y, R)); turn += some(-0.6, 0.6); const kink = turn + (i % 2 ? 0.55 : -0.55) * some(0.3, 1.4); x += (Math.cos(kink) * long) / n; y += (Math.sin(kink) * long) / n; }
      const life = big ? some(0.25, 0.5) : some(0.12, 0.3);
      this.fire(pts, (big ? 0.017 : 0.014) * R, life, big ? 0.9 : 0.8, true);
      // (thick where it starts, and forked)
      if (big) { this.fire(pts.slice(0, 7), 0.027 * R, life, 0.9, true); const k = 5 + Math.floor(some(0, 5)), [px, py] = this.back(pts[k], R), l = some(0.2, 0.45), q = some(0, TAU); this.fire(Array.from({ length: 6 }, (_, i) => this.on(px + (Math.cos(q) * l * i) / 5 + (i ? some(-0.04, 0.04) : 0), py + (Math.sin(q) * l * i) / 5 + (i ? some(-0.04, 0.04) : 0), R)), 0.012 * R, life * 0.8, 0.8, true); }
    }
    if ((this.loop -= dt * (1 + wild)) < 0) {
      this.loop = some(0.05, 0.18);
      const a = some(0, TAU), w = some(0.35, 0.85) * (rnd() < 0.5 ? -1 : 1), h = some(1.18, 1.5 + 0.4 * wild), at = (q: number, k: number): V3 => { const p = this.flat(Math.cos(q) * R * k + this.stray[0], Math.sin(q) * R * k + this.stray[1]); return p; };
      this.fire([...this.bolt(at(a, 1), at(a + w / 2, h)), ...this.bolt(at(a + w / 2, h), at(a + w, 1)).slice(1)], 0.022 * R, some(0.18, 0.4), 1, true);
    }
  }

  /** What leaps to a knob; with no ball there, from knob to knob, and not always the whole way. */
  private leaps(dt: number, size: number, R: number, wild: number, coils: number): void {
    const ball = size > 0.25;
    if ((!ball && coils <= 0) || (this.leap -= dt * (ball ? 1 + 1.4 * wild : 0.5 + 2 * coils)) > 0) return;
    this.leap = rnd() < 0.3 ? 0.07 : some(0.3, 1);
    const side = rnd() < 0.5 ? -1 : 1, knob: V3 = [side * (COILS.out - 0.2), COILS.knob + some(-0.08, 0.08), 0.1];
    const from: V3 = ball ? this.flat(side * R * 0.92 + this.stray[0], some(-0.3, 0.3) * R + this.stray[1]) : [-side * (COILS.out - 0.2) * (rnd() < coils ? 1 : some(-0.3, 0.6)), COILS.knob + some(-0.1, 0.1), 0.1];
    const pts = this.bolt(from, knob, 0.17);
    this.fire(pts, 0.05, some(0.22, 0.34), 1.3);
    for (let i = 0; i < 2; i++) { const p = pts[1 + Math.floor(rnd() * (pts.length - 2))], b = some(-1.2, 1.2), l = some(0.3, 0.75); this.fire(this.bolt(p, [p[0] + side * Math.cos(b) * l, p[1] + Math.sin(b) * l, p[2]]), 0.022, 0.2, 0.9); }
    this.flash = 1;
    const run = (): void => { this.runs.push({ side, y: COILS.top, pace: some(3.2, 6), turn: some(0, TAU), way: rnd() < 0.5 ? -1 : 1, stop: rnd() < 0.22 ? -some(0.6, 1.3) : -COILS.foot, amp: some(0.8, 1.25) }); };
    run(); if (rnd() < 0.4) run();
  }

  /** What lands on a knob goes to ground: it winds down the copper turn by turn, and bites the stone at the foot. */
  private ground(dt: number): void {
    const round = (q: Run, turn: number, y: number): V3 => [q.side * COILS.out + COILS.r * Math.sin(turn), y, COILS.r * Math.cos(turn)];
    this.runs = this.runs.filter((q) => {
      const y0 = q.y, turn0 = q.turn;
      q.pace *= 1 + dt * some(-0.6, 1.8); q.y = Math.max(q.stop, q.y - q.pace * dt); q.turn += q.way * (y0 - q.y) * 24;
      const from = turn0 - q.way * some(1.6, 3.4), up = Math.min(COILS.top, y0 + 0.12);
      this.fire(Array.from({ length: 9 }, (_, i) => round(q, from + ((q.turn - from) * i) / 8, up + ((q.y - up) * i) / 8)), 0.032 * q.amp, some(0.14, 0.34), some(0.4, 0.62) * q.amp);
      if (q.y > q.stop) return true;
      if (q.stop === -COILS.foot) for (let n = 0; n < 3; n++) { const g = some(-0.3, Math.PI + 0.3), l = some(0.35, 0.8), x = q.side * COILS.out; this.fire(this.bolt([x + Math.cos(g) * COILS.r, q.y + 0.05, Math.sin(g) * COILS.r], [x + Math.cos(g) * (COILS.r + l), q.y + 0.05, Math.sin(g) * (COILS.r + l)]), 0.026, some(0.14, 0.3), 1); }
      return false;
    });
  }

  /** Its arcs, into the batch the caller is filling. */
  draw(B: BoltBatch, c: V3): void {
    workAdd('storm arcs', this.arcs.length);
    for (const a of this.arcs) {
      const h = a.age / a.life, dx = a.with ? this.stray[0] - a.with[0] : 0, up = a.with ? this.stray[1] - a.with[1] : 0, y = c[1] + up * Math.cos(PITCH), z = c[2] - up * Math.sin(PITCH);
      const half = a.half * 0.7, amp = a.amp * (h < 0.22 ? 1 : 0.55 * (1 - h) ** 1.3 + 0.06), p = a.pts;
      for (let k = 0; k < p.length; k++) {
        const q = ENDS[k & 1]; q[0] = p[k][0] + c[0] + dx; q[1] = p[k][1] + y; q[2] = p[k][2] + z;
        if (k) B.seg(ENDS[(k - 1) & 1], q, half, amp);
      }
    }
  }

  hide(): void { this.card.visible = false; this.arcs.length = this.runs.length = 0; this.last = -1; }
}
