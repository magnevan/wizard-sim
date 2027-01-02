/**
 * The floating light (sim lights.ts: Sigil alone on Force): a small ball of light that hangs at about shoulder height, with colours turning
 * slowly inside it and two sparks going round. It wears the colours of the spell that last went through it, and a new one runs over it as a
 * flare. Drawn from w.lights alone, but for the puff of one that goes out, which is remembered here.
 */
import * as THREE from 'three';
import { DT, EL, MAX_LIGHTS, N_EL, type World } from '@wizard-sim/sim';
import type { HeightAt } from './decal';
import { HASH, NOISE } from './glsl';
import type { SpellLights } from './lights';

/** u over the ground, how far it bobs, and how far across its square is (the ball itself is a fifth of that). */
const UP = 1.4, BOB = 0.11, SIZE = 2.6;
/** s: it grows in the hand, leaves with a puff, and takes on a new colour. */
const GROWS = 0.3, LEAVES = 0.4, TURNS = 0.3;
/** What it asks of the spells' pool (fx/lights.ts) by day; how many of them at most, the nearest to the middle of the picture; and how far outside it (1 its edge). */
const LAMP = { strength: 4.8, reach: 6, most: 3, edge: 1.7 };

/** Each element's two colours in the ball, and the one it lights the ground with. */
const LOOKS: Record<number, [number, number, number]> = {
  0: [0xa44bff, 0xffb0f4, 0xe8c4ff],
  [EL.water]: [0x0a5cff, 0x58c8ff, 0x62b4ff], [EL.life]: [0x2fae24, 0xc8f25a, 0xb4f07a], [EL.cold]: [0x3cc4ff, 0xe8fbff, 0xa8ecff],
  [EL.lightning]: [0x2348ff, 0xa8dcff, 0x90b0ff], [EL.arcane]: [0xe0006c, 0xff5ad8, 0xff4cb4], [EL.fire]: [0xff3200, 0xffc030, 0xff8a3a],
  [EL.earth]: [0xa85a14, 0xf2c070, 0xf0b060], [EL.ice]: [0x5a9cff, 0xd8f0ff, 0xb4d8ff],
};
const STEAM: [number, number, number] = [0xb8a8a0, 0xffffff, 0xffe6d2];
const LINEAR = new Map<number, THREE.Color>();
const lin = (hex: number): THREE.Color => { let c = LINEAR.get(hex); if (!c) LINEAR.set(hex, c = new THREE.Color(hex)); return c; };

/** The colours of a light that a spell with runes `els` (at k) went through: its first two elements each lend one, Water with Fire is steam's. */
export function lightLook(els: Uint8Array, k: number): [number, number, number] {
  const has = (e: number): boolean => els[k * N_EL + e - 1] > 0;
  const steam = has(EL.water) && has(EL.fire), on: [number, number, number][] = steam ? [STEAM] : [];
  // (the most runes first)
  const order = Object.keys(LOOKS).map(Number).filter((e) => e > 0 && has(e) && !(steam && (e === EL.water || e === EL.fire))).sort((a, b) => els[k * N_EL + b - 1] - els[k * N_EL + a - 1] || a - b);
  for (const e of order) on.push(LOOKS[e]);
  if (!on.length) return LOOKS[0];
  return on.length === 1 ? on[0] : [on[0][0], on[1][1], on[0][2]];
}

const VERT = /* glsl */ `
attribute vec3 aAt; attribute vec3 aA; attribute vec3 aB; attribute vec4 aK;
varying vec2 vP; varying vec3 vA, vB; varying vec4 vK;
void main() {
  vP = position.xy * 2.0; vA = aA; vB = aB; vK = aK;
  vec4 at = viewMatrix * vec4(aAt, 1.0);
  gl_Position = projectionMatrix * (at + vec4(position.xy * aK.x * ${SIZE.toFixed(2)}, 0.0, 0.0));
}`;
const FRAG = /* glsl */ `
uniform float uT;
varying vec2 vP; varying vec3 vA, vB;
varying vec4 vK;   // size, strength 0..1, flare 0..1 (1 the moment it is struck), its own number
${HASH}${NOISE}
const float R = 0.2;   // the ball, in half-squares
void main() {
  float r = length(vP), t = uT + vK.w * 7.3, on = vK.y, hit = vK.z;
  if (r > 1.0) discard;
  float edge = fwidth(r);
  // the ball: two colours winding round each other, bright rim, a hot heart
  float in_ = 1.0 - smoothstep(R - edge, R + edge, r), z = sqrt(max(0.0, 1.0 - (r * r) / (R * R)));
  vec3 q = vec3(vP / R, z);
  float c = cos(t * 0.5), s = sin(t * 0.5);
  q.xz = mat2(c, -s, s, c) * q.xz;
  float swirl = fbm3(q * 1.5 + vec3(0.0, -t * 0.35, vK.w * 11.0));
  float mixd = smoothstep(0.36, 0.64, swirl);
  vec3 ball = mix(vA * 1.1, vB * 1.15, mixd) + mix(vA, vB, 0.4) * pow(1.0 - z, 2.0) * 0.7;
  float heart = exp(-pow(r / (R * 0.3), 2.0));
  ball = mix(ball, mix(vB, vec3(1.0), 0.5) * 1.6, heart * 0.5);
  // its glow: close and strong, then wide and faint
  float near = exp(-max(0.0, r - R) * 11.0), far = pow(1.0 - r, 2.5);
  vec3 glow = mix(vA, vB, 0.35) * (near * 0.75 + far * 0.2);
  // two sparks going round it, each with a tail
  vec3 sparks = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    float a = t * (i == 0 ? 1.7 : -1.25) + float(i) * 2.4, tilt = i == 0 ? 0.55 : -0.7;
    vec2 p = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * vP;
    p.y /= 0.42;
    float d = abs(length(p) - R * 2.0), back = mod((i == 0 ? a - atan(p.y, p.x) : atan(p.y, p.x) - a), 6.2831853);
    float hid = (1.0 - in_) + in_ * step(p.y, 0.0);   // (behind the ball on the far half)
    float ahead = 6.2831853 - back, wide = ahead < back ? 0.0 : back, along = max(exp(-back * 2.2), exp(-ahead * ahead * 30.0));   // (a round head, a tail that thins out)
    sparks += mix(vB, vec3(1.0), 0.2) * exp(-d * d * 700.0 * (1.0 + wide * 1.6)) * along * 1.5 * hid;
  }
  // struck: a ring runs out and all of it flares
  float ring = exp(-pow((r - mix(0.9, R, hit)) * 16.0, 2.0)) * hit * step(0.001, hit);
  vec3 col = ball * in_ + glow * (1.0 - in_) + sparks + vB * ring * 1.6;
  col *= 1.0 + hit * 0.9;
  float a = max(in_ * 0.94, clamp(near * 0.3, 0.0, 1.0) * (1.0 - in_));
  gl_FragColor = vec4(col * on, a * on);
}`;

/** One that went out, puffing away. */
interface Gone { x: number; y: number; h: number; t: number; look: [number, number, number]; n: number }
/** What slot k drew last: for its puff, and for the colours it turns from. */
interface Seen { born: number; x: number; y: number; h: number; t: number; look: [number, number, number]; struck: number }

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const ease = (u: number): number => { const x = clamp(u); return x * x * (3 - 2 * x); };
const CAP = MAX_LIGHTS * 2;

export class FloatingLights {
  readonly mesh: THREE.Mesh;
  private readonly geo = new THREE.InstancedBufferGeometry();
  private readonly U = { uT: { value: 0 } };
  private readonly at = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
  private readonly a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
  private readonly b = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
  private readonly k = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private readonly seen = new Array<Seen | undefined>(MAX_LIGHTS);
  /** The colours each had before the last hit that changed them. */
  private readonly was = new Array<[number, number, number] | undefined>(MAX_LIGHTS);
  private gone: Gone[] = [];
  private readonly p = new THREE.Vector3(); private readonly ca = new THREE.Color(); private readonly cb = new THREE.Color();

  constructor() {
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [name, v] of [['aAt', this.at], ['aA', this.a], ['aB', this.b], ['aK', this.k]] as const) { v.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute(name, v); }
    this.geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      uniforms: this.U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }

  reset(): void { this.seen.fill(undefined); this.was.fill(undefined); this.gone = []; }

  /** Draws them at effect time `t`; whether there is anything to draw. */
  update(w: World, t: number, alpha: number, cam: THREE.Camera, height: HeightAt, lights: SpellLights): boolean {
    const l = w.lights, asks: [number, number, number, number, number, number][] = [];
    let n = 0;
    t += alpha * DT;
    const put = (x: number, h: number, y: number, a: THREE.Color, b: THREE.Color, size: number, on: number, flare: number, own: number): void => {
      if (n >= CAP) return;
      this.at.setXYZ(n, x, h, y); this.a.setXYZ(n, a.r, a.g, a.b); this.b.setXYZ(n, b.r, b.g, b.b); this.k.setXYZW(n, size, on, flare, own); n++;
    };
    for (let k = 0; k < MAX_LIGHTS; k++) {
      const s = this.seen[k];
      if (s && t < s.t - 0.25) { this.seen[k] = this.was[k] = undefined; this.gone = []; }   // (gone back in time)
      else if (s && (!l.on[k] || l.born[k] !== s.born)) { this.gone.push({ x: s.x, y: s.y, h: s.h, t, look: s.look, n: k }); this.seen[k] = this.was[k] = undefined; }
      if (!l.on[k]) continue;
      const age = t - l.born[k] * DT, up = ease(age / GROWS), x = l.x[k] + l.vx[k] * DT * alpha, y = l.y[k] + l.vy[k] * DT * alpha;
      const h = height(x, y) + 1.1 + (UP - 1.1) * ease(age / 0.8) + BOB * Math.sin(t * 1.9 + k * 2.1);
      const look = lightLook(l.els, k), last = this.seen[k];
      if (last && last.struck !== l.struck[k]) this.was[k] = last.look;   // (each hit turns it from what it was, the same colour too)
      this.seen[k] = { born: l.born[k], x, y, h, t, look, struck: l.struck[k] };
      const since = l.struck[k] < 0 ? Infinity : t - l.struck[k] * DT, turn = ease(since / TURNS), from = this.was[k] ?? LOOKS[0];
      const ca = this.ca.copy(lin(from[0])).lerp(lin(look[0]), turn), cb = this.cb.copy(lin(from[1])).lerp(lin(look[1]), turn);
      const flare = since < 0.5 ? (1 - since / 0.5) ** 2 : 0;
      // Fire's burns unsteadily and Lightning's crackles
      const fire = l.els[k * N_EL + EL.fire - 1] > 0 && !l.els[k * N_EL + EL.water - 1], bolt = l.els[k * N_EL + EL.lightning - 1] > 0;
      const live = 1 + (fire ? 0.08 * Math.sin(t * 17 + k) + 0.06 * Math.sin(t * 29.3) : 0) + (bolt && Math.sin(t * 7.1 + k * 3) * Math.sin(t * 23.7) > 0.72 ? 0.55 : 0);
      put(x, h, y, ca, cb, up * (1 + 0.16 * flare), live, flare, k);
      this.p.set(x, h, y).project(cam);
      const off = Math.hypot(this.p.x, this.p.y);
      if (Math.abs(this.p.x) < LAMP.edge && Math.abs(this.p.y) < LAMP.edge) asks.push([off, x, h, y, look[2], LAMP.strength * up * live * (1 + 1.5 * flare)]);
    }
    for (const [, x, h, y, color, strength] of asks.sort((p, q) => p[0] - q[0]).slice(0, LAMP.most)) lights.add(x, h + 0.6, y, color, strength, LAMP.reach);
    this.gone = this.gone.filter((g) => t - g.t < LEAVES && t >= g.t);
    for (const g of this.gone) { const u = (t - g.t) / LEAVES; put(g.x, g.h + 0.35 * u, g.y, lin(g.look[0]), lin(g.look[1]), 1 - 0.55 * ease(u), (1 - u) ** 1.5, 0, g.n); }
    this.U.uT.value = t;
    this.geo.instanceCount = n;
    if (n) for (const v of [this.at, this.a, this.b, this.k]) { v.clearUpdateRanges(); v.addUpdateRange(0, n * v.itemSize); v.needsUpdate = true; }
    return n > 0;
  }

  dispose(): void { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
