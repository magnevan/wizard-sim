/**
 * The cinders (sim archetypes.ts `cinder`): small burning creatures, knee-high, a lump of dark coal with two bright eyes, and
 * flame streaming off the back. They run with their arms up, sit in the flame that drew them and look about, crouch and
 * spring to bite. Water beats their flame down as it soaks them; soaked through, one goes out in a hiss of steam and leaves a
 * small black lump, and one that is struck down falls apart in coals.
 *
 * Every creature is drawn in the same four calls (coal, eyes, flame, steam), whatever their number, and all of it is read from the
 * world, but for the dead: those come from the deaths of the last few seconds.
 */
import * as THREE from 'three';
import { AI, ARCH, ARCHETYPES, EL, EV, KIND, MAX_BODIES, MAX_SEATS, STATUS_BIT, baskingIn, soakOf, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { onCart } from './flame';
import { ParticleBatch } from './fx/particles';
import { TickList } from './fx/tick-list';

/** Drawn at once, alive and dead; what one is made of, and how many flames and puffs of steam it has. */
const MAX = 34, MAX_DEAD = 12, PARTS = 8, FLAMES = 16, PUFFS = 14;
/** s a dead one lies there, over the last of which it shrinks away; s its steam rises. */
const LIES = 5, GOES = 0.8, STEAM = 1.5;
/** u a stride covers; s a turn takes to ease in. */
const STRIDE = 1.5, TURNS = 0.09;
/** What the figure below, 0.95 u tall, is drawn times. The sim's radius is wider than the body, so that blows are easy to land. */
const SIZE = 1.15;
const TAU = Math.PI * 2;
const COAL = new THREE.Color(1, 1, 1), DOUSED = new THREE.Color(0.55, 0.6, 0.66), COLD = new THREE.Color(1.5, 2.1, 2.8), STRUCK = new THREE.Color(7, 5, 3.4);

/** A lump of coal, 1 u in radius: facets pushed in and out, dark, with ember in the deep places. */
function lump(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position as THREE.BufferAttribute, col = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 5.1 + 1.3) * Math.sin(v.y * 4.7 + 0.4) * Math.sin(v.z * 5.5 + 2.1) + 0.35 * Math.sin(v.x * 11 + v.y * 9 - v.z * 8), deep = v.y > 0.1 ? 0 : Math.max(0, Math.min(1, (-n - 0.5) * 4));   // (none on top, where one looked like a third eye)
    v.multiplyScalar(1 + 0.12 * n);
    p.setXYZ(i, v.x, v.y, v.z);
    col.set([0.02 + 1.5 * deep, 0.016 + 0.2 * deep, 0.018 + 0.01 * deep], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** How a cinder holds itself: hips and lean, and the swing of each limb. */
export interface CinderPose { hip: number; lean: number; legs: readonly [number, number]; arms: readonly [number, number]; headYaw: number; headTilt: number; on: number }

/** Its pose: `run` 0..1 with its place in the stride, `sit` 0..1, `wind` 0..1 into a bite's wind-up, `bite` 1 falling to 0 after it, at time t (s) with its own `seed`. */
export function cinderPose(run: number, stride: number, sit: number, wind: number, bite: number, t: number, seed: number): CinderPose {
  const s = Math.sin(stride * TAU), idle = Math.sin(t * 5 + seed * 3), mix = (a: number, b: number, k: number): number => a + (b - a) * k;
  const up = 0.31 + run * 0.09 * Math.abs(Math.cos(stride * TAU)) + 0.012 * idle - 0.09 * wind + 0.14 * bite;
  const look = Math.sin(t * 0.9 + seed * 5) * Math.sin(t * 0.37 + seed);
  return {
    hip: mix(up, 0.13 + 0.02 * Math.sin(t * 3 + seed * 4), sit),
    lean: mix(0.1 + 0.4 * run - 0.35 * wind + 0.7 * bite, -0.18 + 0.07 * Math.sin(t * 2.1 + seed), sit),
    legs: [mix(s * 1.05 * run, 1.35 + 0.18 * Math.sin(t * 4 + seed), sit), mix(-s * 1.05 * run, 1.3 + 0.18 * Math.sin(t * 4 + seed + 1.6), sit)],
    arms: [mix(0.5 + 1.5 * run + 0.5 * s * run + 1.7 * wind, 0.6 + 0.2 * idle, sit), mix(0.5 + 1.5 * run - 0.5 * s * run + 1.7 * wind, 0.6 - 0.2 * idle, sit)],
    headYaw: look * mix(0.25 * (1 - run), 0.8, sit), headTilt: -0.3 * run + 0.2 * wind - 0.25 * bite, on: 0.3 * bite,
  };
}

const FLAME_MOTION = /* glsl */ `
uniform vec4 uAt[${MAX}];    // the back of each: x, y, z, how strong its flame is
uniform vec4 uBack[${MAX}];  // which way it streams (x, z), how fast it goes (u/s), its seed
uniform float uTime;
Particle emitParticle(float k, float back) {
  Particle o = P0();
  int i = int(k) / ${FLAMES};
  float n = mod(k, ${FLAMES}.0), s = uAt[i].w, seed = uBack[i].w * 7.0 + n;
  if (s < 0.04) return o;
  float life = 0.34 + 0.2 * rnd(seed, 1.0), at = uTime / life + rnd(seed, 2.0), q = max(0.0, fract(at) - back / life), turn = floor(at);
  float a = rnd(seed + turn * 3.1, 3.0) * 6.2831853, r = 0.17 * sqrt(rnd(seed + turn * 1.7, 4.0));
  // up off the back, and left behind as it runs
  float t = q * life, rise = (1.7 + 1.3 * rnd(seed + turn, 5.0)) * (0.5 + 0.5 * s);
  o.pos = uAt[i].xyz + vec3(cos(a) * r, -0.16 + rise * t, sin(a) * r) + vec3(uBack[i].x, 0.0, uBack[i].y) * (uBack[i].z * 0.42 * t - 0.03);
  o.pos += vec3(sin(uTime * 15.0 + seed * 2.3), 0.4 * sin(uTime * 19.0 + seed * 1.3), cos(uTime * 17.0 + seed * 1.7)) * 0.1 * q;
  o.size = (0.25 + 0.1 * rnd(seed, 6.0)) * (1.0 - 0.8 * q) * smoothstep(-0.1, 0.12, q) * (0.35 + 0.65 * s); o.aspect = 0.9; o.stretch = 0.055;
  if (n > float(${FLAMES - 4})) {   // the last three are sparks: small, and thrown further
    o.pos.y += 0.9 * t; o.pos += vec3(cos(a), 0.0, sin(a)) * 0.9 * t; o.size = 0.045 * s * (1.0 - q); o.stretch = 0.02;
  }
  o.col = vec4(q, rnd(seed, 7.0), s, 0.0); o.alive = true;
  return o;
}`;
const FLAME_LOOK = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  // a tongue: round at its foot, drawn to a point where it is going (uv.y 1)
  float w = 0.9 * sqrt(max(0.0, 1.0 - uv.y * uv.y)) * mix(1.0, 0.45, smoothstep(-0.6, 0.9, uv.y)), e = 1.0 - smoothstep(w * 0.3, w + 0.02, abs(uv.x));
  float n = vnoise3(vec3(uv.x * 2.2 + col.y * 40.0, uv.y * 2.0 - col.x * 3.0, col.y * 17.0));
  float a = e * smoothstep(1.0, 0.6, abs(uv.y)) * (1.0 - smoothstep(0.6, 1.0, col.x)) * smoothstep(0.0, 0.22, n - 0.5 * smoothstep(-0.5, 1.0, uv.y) - 0.25 * col.x + 0.26);
  // yellow at the heart, orange, red where it goes out: deeper than the kit's fireRamp, which a small flame on pale paving washes out
  float h = 0.75 * col.x + 0.45 * (1.0 - e) + 0.2 * col.y;
  vec3 c = mix(mix(vec3(2.2, 0.95, 0.03), vec3(1.5, 0.27, 0.006), smoothstep(0.05, 0.36, h)), vec3(0.7, 0.045, 0.002), smoothstep(0.4, 0.95, h));
  return vec4(c * a, a);
}`;
const STEAM_MOTION = /* glsl */ `
uniform vec4 uPuff[${MAX + MAX_DEAD}];  // x, y, z, and s since it went out; below 0, how hard it is being sprayed (0..-1)
uniform float uTime;
Particle emitParticle(float k, float back) {
  Particle o = P0();
  int i = int(k) / ${PUFFS};
  float n = mod(k, ${PUFFS}.0), seed = float(i) * 31.0 + n, age = uPuff[i].w, q, s = 1.0;
  if (age < 0.0) { q = fract(uTime / 0.7 + rnd(seed, 1.0)); s = -age * step(n, 5.0) * 0.55; }
  else { q = (age - 0.12 * rnd(seed, 1.0)) / (${STEAM.toFixed(1)} * (0.55 + 0.45 * rnd(seed, 2.0))); }
  if (q <= 0.0 || q >= 1.0 || s <= 0.0) return o;
  float a = rnd(seed, 3.0) * 6.2831853, out1 = (0.12 + 0.5 * rnd(seed, 4.0)) * sqrt(q);
  o.pos = uPuff[i].xyz + vec3(cos(a) * out1, 0.15 + (0.8 + 1.1 * rnd(seed, 5.0)) * (1.0 - (1.0 - q) * (1.0 - q)), sin(a) * out1);
  o.size = (0.16 + 0.32 * sqrt(q)) * (0.7 + 0.5 * rnd(seed, 6.0)) * s; o.rot = rnd(seed, 7.0) * 6.28 + q;
  o.col = vec4(q, rnd(seed, 8.0), 0.0, min(1.0, s * 1.5)); o.alive = true;
  return o;
}`;
const STEAM_LOOK = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float n = fbm3(vec3(uv * 1.7 + col.y * 9.0, col.x * 1.6)), a = (1.0 - smoothstep(0.25, 1.0, length(uv) + (n - 0.5) * 0.9)) * (1.0 - smoothstep(0.35, 1.0, col.x)) * 0.75 * col.w;
  return vec4(mix(vec3(0.78, 0.8, 0.82), vec3(1.08), 0.5 + 0.5 * uv.y) * a, a);
}`;

interface Dead { tick: number; who: number; x: number; y: number; face: number; out: boolean; dx: number; dy: number }

const M = new THREE.Matrix4(), HEAD = new THREE.Matrix4(), HIP = new THREE.Matrix4(), SHOULDER = new THREE.Matrix4(), ROOT = new THREE.Matrix4(), TORSO = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler();
const place = (m: THREE.Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy = sx, sz = sx): THREE.Matrix4 => m.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz));

export class CindersView {
  private group = tag(new THREE.Group(), 'bodies');
  private coal: THREE.InstancedMesh;
  private eyes: THREE.InstancedMesh;
  private at = Array.from({ length: MAX }, () => new THREE.Vector4());
  private back = Array.from({ length: MAX }, () => new THREE.Vector4());
  private puff = Array.from({ length: MAX + MAX_DEAD }, () => new THREE.Vector4());
  private flames: ParticleBatch;
  private steam: ParticleBatch;
  private dead = new TickList<Dead>((d) => d, () => LIES + 0.1);
  /** Per body, for the eye alone: strides run, which way it is drawn facing, how far it has sat down, and when it was last drawn. */
  private stride = new Float64Array(MAX_BODIES);
  private yaw = new Float64Array(MAX_BODIES);
  private sat = new Float64Array(MAX_BODIES);
  private seen = new Float64Array(MAX_BODIES).fill(-1);
  private parts = 0;
  private sockets = 0;

  /** `parent`: the scene; `fx`: the effects' scene (fx/stage.ts), where a place is the sim's own x and y and the scene's height. */
  constructor(parent: THREE.Object3D, private fx: THREE.Object3D) {
    this.coal = new THREE.InstancedMesh(lump(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), (MAX + MAX_DEAD) * PARTS);
    this.eyes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 0.66, 0) }), MAX * 2);
    this.coal.setColorAt(0, COAL);
    this.coal.castShadow = this.coal.receiveShadow = true;
    this.coal.frustumCulled = this.eyes.frustumCulled = false;
    this.coal.count = this.eyes.count = 0;
    this.flames = new ParticleBatch({ motion: FLAME_MOTION, look: FLAME_LOOK, uniforms: { uAt: { value: this.at }, uBack: { value: this.back }, uTime: { value: 0 } }, cap: MAX * FLAMES, soft: 0.08, order: 3 });
    this.steam = new ParticleBatch({ motion: STEAM_MOTION, look: STEAM_LOOK, uniforms: { uPuff: { value: this.puff }, uTime: { value: 0 } }, cap: (MAX + MAX_DEAD) * PUFFS, soft: 0.25, order: 4 });
    this.flames.mesh.name = 'cinders.flame'; this.steam.mesh.name = 'cinders.steam';
    this.flames.count = this.steam.count = 0;
    this.group.add(this.coal, this.eyes);
    parent.add(this.group);
    fx.add(this.flames.mesh, this.steam.mesh);
  }

  /** After each step, a replayed one too: what this tick brings replaces what was kept of it, so a kill a rewind took back leaves nothing. */
  afterStep(w: World): void {
    const tick = w.clock[0];
    if (this.dead.length) this.dead.items = this.dead.items.filter((d) => d.tick !== tick);
    for (const e of w.events) {
      if (e.kind !== 'fizzle' || e.ev !== EV.death || e.look !== ARCH.cinder) continue;
      this.dead.push({ tick, who: e.who, x: e.x, y: e.y, face: w.bodies.face[e.who], out: !!((e.status ?? 0) & STATUS_BIT.wet) || e.el === EL.water, dx: e.x2 ?? 0, dy: e.y2 ?? 0 });
    }
    if (this.dead.length) this.dead.prune(tick);
  }

  rewind(tick: number): void { this.dead.rewind(tick); }

  hide(): void { this.group.visible = false; this.flames.count = this.steam.count = 0; }

  /** `t` is the sim's clock (s), `drawnAt` where body i is drawn (sim u), `ground` the scene point of the ground there. */
  sync(w: World, t: number, drawnAt: (i: number) => [number, number], ground: (x: number, y: number) => THREE.Vector3, leap?: (i: number) => { x: number; y: number; up: number } | null): void {
    const b = w.bodies, a = ARCHETYPES[ARCH.cinder];
    let n = 0;
    this.parts = this.sockets = 0;
    for (const p of this.puff) p.w = 99;
    for (let i = MAX_SEATS; i < MAX_BODIES && n < MAX; i++) {
      if (b.kind[i] !== KIND.enemy || b.arch[i] !== ARCH.cinder) continue;
      const by = this.seen[i] >= 0 && t >= this.seen[i] && t - this.seen[i] < 0.5 ? t - this.seen[i] : -1, seed = i * 1.37;
      this.seen[i] = t;
      const still = b.frozen[i] > 0 || b.stun[i] > 0 || b.down[i] > 0, speed = still ? 0 : Math.hypot(b.vx[i], b.vy[i]), ai = b.ai[i], age = b.aiT[i] / 60;
      const sits = !still && speed < 0.2 && baskingIn(w, i) >= 0;
      // sitting, it looks out of the fire toward the camera
      const want = sits ? Math.PI / 2 + 1.1 * Math.sin(seed * 9) : b.face[i] * TAU, turn = by < 0 ? 1 : 1 - Math.exp(-by / TURNS);
      this.yaw[i] += Math.atan2(Math.sin(want - this.yaw[i]), Math.cos(want - this.yaw[i])) * turn;
      this.sat[i] = by < 0 ? Number(sits) : Math.max(0, Math.min(1, this.sat[i] + (sits ? by : -by * 2) / 0.35));
      this.stride[i] = by < 0 ? seed % 1 : (this.stride[i] + (speed * by) / STRIDE) % 1;
      const pose = cinderPose(Math.min(1, speed / 3), this.stride[i], this.sat[i], ai === AI.windup ? Math.min(1, age / a.windup) : 0, ai === AI.cooldown ? Math.max(0, 1 - age / 0.3) : 0, still ? seed : t, seed);
      const soaked = soakOf(w, i), struck = b.lastHit[i] > 0 && t - b.lastHit[i] / 60 < 0.09, [x0, at] = drawnAt(i), over = leap?.(i), [up, south] = onCart(w, i, at), x = x0 + (over?.x ?? 0), y = at + south + (over?.y ?? 0), foot = ground(x, y);
      foot.y += up + (over?.up ?? 0);
      this.body(foot, this.yaw[i], pose, b.down[i] > 0, struck ? STRUCK : b.frozen[i] || b.chill[i] > 0.4 ? COLD : soaked > 0.25 ? DOUSED : COAL);
      const c = Math.cos(this.yaw[i]), s = Math.sin(this.yaw[i]);
      this.at[n].set(x - c * 0.13, foot.y + (pose.hip + 0.32) * SIZE, y - s * 0.13, b.frozen[i] ? 0 : Math.max(0.12, 1 - 0.95 * soaked));
      this.back[n].set(-c, -s, speed, seed);
      this.puff[n].set(x, foot.y + 0.4, y, soaked > 0.05 && !b.frozen[i] ? -Math.min(1, 0.4 + soaked) : 99);
      n++;
    }
    this.dead.items.slice(-MAX_DEAD).forEach((d, k) => {
      const age = t - d.tick / 60, foot = ground(d.x, d.y);
      if (age < 0 || age > LIES) return;
      this.remains(d, age, foot);
      if (d.out) this.puff[MAX + k].set(d.x, foot.y, d.y, age);
    });
    this.group.visible = this.parts > 0;
    this.coal.count = this.parts; this.eyes.count = this.sockets;
    this.coal.instanceMatrix.needsUpdate = this.eyes.instanceMatrix.needsUpdate = true;
    if (this.coal.instanceColor) this.coal.instanceColor.needsUpdate = true;
    this.flames.count = n * FLAMES;
    this.steam.count = this.puff.some((p) => p.w < STEAM) ? (MAX + MAX_DEAD) * PUFFS : 0;
    this.flames.u.uTime.value = this.steam.u.uTime.value = t;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.fx.remove(this.flames.mesh, this.steam.mesh);
    for (const m of [this.coal, this.eyes]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); }
    this.flames.dispose(); this.steam.dispose();
  }

  private part(m: THREE.Matrix4, tint: THREE.Color): void { this.coal.setMatrixAt(this.parts, m); this.coal.setColorAt(this.parts++, tint); }

  /** One standing (or sitting) cinder: local x is the way it faces, y up. */
  private body(foot: THREE.Vector3, yaw: number, p: CinderPose, flat: boolean, tint: THREE.Color): void {
    place(ROOT, foot.x + Math.cos(yaw) * p.on, foot.y + (flat ? 0.12 : 0), foot.z + Math.sin(yaw) * p.on, 0, -yaw, flat ? 1.4 : 0, SIZE);
    // about the hips: the trunk leans forward (down +x) by `lean`
    TORSO.copy(ROOT).multiply(place(M, 0, p.hip, 0, 0, 0, -p.lean, 1));
    this.part(M.copy(TORSO).multiply(place(N, 0, 0.15, 0, 0, 0, 0, 0.17, 0.2, 0.18)), tint);
    const head = HEAD.copy(TORSO).multiply(place(M, 0.05, 0.47, 0, 0, p.headYaw, -p.headTilt, 1));
    this.part(M.copy(head).multiply(place(N, 0, 0, 0, 0, 0, 0, 0.24, 0.225, 0.25)), tint);
    for (const side of [-1, 1]) {
      this.eyes.setMatrixAt(this.sockets++, M.copy(head).multiply(place(N, 0.212, 0.03, side * 0.088, 0, 0, 0, 0.055, 0.078, 0.065)));
      const k = side < 0 ? 0 : 1;
      const leg = HIP.copy(ROOT).multiply(limb(p.hip, side * 0.09, p.legs[k])), arm = SHOULDER.copy(TORSO).multiply(limb(0.28, side * 0.17, p.arms[k], side * 0.5));
      this.part(M.copy(leg).multiply(place(N, 0, -0.14, 0, 0, 0, 0, 0.08, 0.16, 0.08)), tint);
      this.part(M.copy(leg).multiply(place(N, 0.035, -0.29, 0, 0, 0, 0, 0.13, 0.065, 0.095)), tint);
      this.part(M.copy(arm).multiply(place(N, 0, -0.16, 0, 0, 0, 0, 0.068, 0.19, 0.068)), tint);
    }
  }

  /** What is left of one: a curled black lump where Water put it out, coals thrown the way of the blow otherwise. */
  private remains(d: Dead, age: number, foot: THREE.Vector3): void {
    const k = Math.min(1, (LIES - age) / GOES), a = d.face * TAU;
    if (d.out) {
      const down = Math.min(1, age / 0.25), sag = 1 - 0.35 * down;
      for (const [x, y, z, r] of [[0, 0.17, 0, 0.21], [0.2, 0.14, 0.05, 0.17], [-0.12, 0.1, 0.16, 0.12], [0.08, 0.09, -0.18, 0.11]]) {
        this.part(place(M, foot.x + (Math.cos(a) * x - Math.sin(a) * z) * k, foot.y + (y + 0.4 * (1 - down)) * sag * k, foot.z + (Math.sin(a) * x + Math.cos(a) * z) * k, x * 9, a, z * 7, r * k, r * 0.85 * k, r * k), DEAD);
      }
      return;
    }
    for (let q = 0; q < PARTS; q++) {
      const g = q * 2.39996 + d.who, v = 0.9 + 0.5 * ((q * 0.618) % 1), at = Math.min(age, 0.45), r = 0.07 + 0.08 * ((q * 0.377 + 0.2) % 1);
      const y = Math.max(r * 0.7, 0.4 + 2.6 * v * age - 9 * age * age);
      this.part(place(M, foot.x + (Math.cos(g) * v * 1.1 + d.dx * 1.6) * at, foot.y + (age > 0.45 ? r * 0.7 : y) * k, foot.z + (Math.sin(g) * v * 1.1 + d.dy * 1.6) * at, g + at * 9, g, at * 7, r * k), age < 0.35 ? COAL : DEAD);
    }
  }
}
/** Does a cinder live in this world? */
export function anyCinder(w: World): boolean {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.cinder) return true;
  return false;
}
const DEAD = new THREE.Color(0.25, 0.6, 0.7);   // (little red: the ember in it is out)

const L = new THREE.Matrix4(), N = new THREE.Matrix4();
/** A limb's own frame at (0, y, z): it hangs down its -y, swung forward by `swing` and out by `splay`. */
const limb = (y: number, z: number, swing: number, splay = 0): THREE.Matrix4 => L.compose(P.set(0, y, z), Q.setFromEuler(E.set(-splay, 0, swing, 'XYZ')), S.set(1, 1, 1));
