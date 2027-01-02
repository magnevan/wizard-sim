/**
 * The shadow town's shades (sim trip.ts): figures of smoke, hooded, their arms too long, with two pale eyes, that fray into
 * black fog toward the ground. The fog stays hanging in the air they came through, so one that runs drags a tail. A new one
 * thickens out of nothing; beaten, it comes apart into a last swell of fog and leaves no body.
 *
 * A goblin's bones move it (bodies.ts poses the goblin and hides it), so its walk and its blows are where the sim has them.
 * Each is one instanced box, drawn in one go: smoke, ray marched as a burning body's flames are (fx/body-burn.ts) and
 * thickest within a distance field on those bones, and the eyes a glow on it. The tail is three points that lag behind the
 * shade, each later than the last, and the fog's noise stands still in the world: that is what makes it look left behind.
 * The effects' scene stands in sim space (scene-map.ts), the bodies in the kit scene's. Look only: the lag points are kept
 * from frame to frame and nothing reads them back. why: code/2026-12-26-shades-of-smoke
 */
import * as THREE from 'three';
import { ARCH, KIND, MAX_BODIES, isShade, markerOf, smoky, sunk, type World } from '@wizard-sim/sim';
import type { Inst } from '../art/model-pose';
import { SHADE_GONE, type Bodies3D } from './bodies';
import { DEPTH, HASH, MARCH, NOISE_TEX } from './fx/glsl';
import { NOISE_U } from './fx/noise-tex';
import { premulMaterial } from './fx/particles';
import { FX_U } from './fx/stage';
import { simX, simY } from './scene-map';
import { ShadeGround } from './shade-ground';

/** Shades drawn at once (those off the screen don't count), and march steps through one. */
const MAX = 40, STEPS = 22;
/** How far behind the shade its tail's points are, s. */
const LAG = [0.12, 0.34, 0.75] as const;
/** u the fog stands over the ground, how much taller than its goblin the figure is, and how much further it reaches. */
const TALL = 2.7, GROWN = 1.25, REACH = 1.9;
/** How much bigger than a shade the others are, all of them. */
const SIZE: Readonly<Partial<Record<number, number>>> = { [ARCH.follower]: 1.08, [ARCH.tallShade]: 1.95 };
/** How low one lies that goes as smoke, as a share of its height; s it takes to go down into it, and to stand up. */
const LOW = 0.3, SINKS = 0.35, RISES = 0.3;
/** s one takes to thicken out of nothing. */
const COMES = 0.6;
const KINDS = [ARCH.shade, ARCH.follower, ARCH.tallShade] as const;
/** The bones the figure hangs on, as figure() has them in vB; the hips stand for the foot of its robe. */
const BONES = ['Head', 'neck', 'Hips', 'LeftForeArm', 'LeftHand', 'RightForeArm', 'RightHand'] as const;

/** Whether this is a town of theirs (there it is made with the room, so its shader is built behind the loading screen), or one is about (the Tools panel puts one anywhere). */
export const hasShades = (w: World): boolean => {
  if (w.trip && markerOf(w.def, 'shade-0')) return true;
  const b = w.bodies;
  for (let i = 0; i < MAX_BODIES; i++) if (isShade(b.arch[i]) && b.kind[i] === KIND.enemy) return true;
  return false;
};

const VERT = /* glsl */ `
in vec4 aAt, aQ1, aQ2, aQ3, aLo, aHi, aB0, aB1, aB2, aB3, aB4, aB5, aB6;
out vec3 vWorld; flat out vec4 vAt, vQ1, vQ2, vQ3; flat out vec4 vLo, vHi, vForm; flat out vec3 vB[7];
void main() {
  vForm = vec4(aB0.w, aB1.w, aB2.w, 0.0);   // (sixteen attributes are all there may be)
  vAt = aAt; vQ1 = aQ1; vQ2 = aQ2; vQ3 = aQ3; vLo = aLo; vHi = aHi; vB = vec3[7](aB0.xyz, aB1.xyz, aB2.xyz, aB3.xyz, aB4.xyz, aB5.xyz, aB6.xyz);
  vWorld = mix(vLo.xyz, vHi.xyz, position * 0.5 + 0.5);   // (in the shade's own size, about its feet)
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt.xyz + (vWorld - vAt.xyz) * vForm.x, 1.0);
}`;
const FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE_TEX}
${DEPTH}
${MARCH}
uniform float uClock, uGraded;
in vec3 vWorld;
// where it and its tail's points are; w: its seed, how much of it there is, how far it has come apart, how white a hit flashes it
flat in vec4 vAt, vQ1, vQ2, vQ3;
flat in vec4 vForm;      // its size; how far down into smoke it is; 1: it wears your hat
flat in vec4 vLo, vHi;   // its box; w: how frozen, which way it looks (rad)
flat in vec3 vB[7];
out vec4 fxColor;
#define TALL ${TALL.toFixed(2)}

// how thick the fog is at p
float fog(vec3 p) {
  // the nearest place on the tail (0 at the shade, 1 at its end) and how far off it
  vec3 pts[4] = vec3[4](vAt.xyz, vQ1.xyz, vQ2.xyz, vQ3.xyz);
  float off = 1e3, s = 0.0, ground = 0.0, sum = 0.0;
  for (int i = 0; i < 3; i++) {
    vec2 a = pts[i].xz, ab = pts[i + 1].xz - a; float k = clamp(dot(p.xz - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0), d = length(p.xz - a - ab * k);
    // (weighed, not the nearest alone: where the tail folds back on itself that would change over along a straight line)
    float w = exp(-7.0 * d) + 1e-9; off = min(off, d); sum += w; s += w * (float(i) + k) / 3.0; ground += w * mix(pts[i].y, pts[i + 1].y, k);
  }
  s /= sum; ground /= sum;
  // (standing still the points lie on each other, and all of it is round the shade)
  float gone = vQ2.w; s *= clamp(length(vQ3.xz - vAt.xz) * 0.6, 0.0, 1.0);
  float y = p.y - ground, high = TALL * mix(1.0, 0.72, s) * (1.0 + 0.25 * gone) * mix(1.0, 0.42, vForm.y) * (1.0 - 0.38 * vForm.z);
  if (y < -0.1 || y > high) return 0.0;
  float h = y / high, wide = mix(0.56, 0.72, s) * (1.0 + 0.9 * gone + 0.35 * vForm.y) + 0.42 * (1.0 - smoothstep(0.0, 0.28, h));   // spread out over the ground
  float side = 1.0 - smoothstep(wide * 0.35, wide * 1.15, off), body = side * mix(0.98, 0.42, h) * (1.0 - smoothstep(0.7, 1.0, h)) * (1.0 - 0.55 * s) - 0.40;
  if (side <= 0.0 || body < -0.36) return 0.0;
  // still in the world but for a slow rise and curl, and torn into strands: thin where the noise passes a half
  // (turned out of the axes, or the noise's grid shows as square edges)
  vec3 q = mat3(0.8, 0.36, -0.48, -0.6, 0.48, -0.64, 0.0, 0.8, 0.6) * vec3(p.x * 1.5, p.y * 1.15 - uClock * 0.75, p.z * 1.5) + vAt.w;
  q.xz += (vec2(vnoise3(q * 0.6 + 3.1), vnoise3(q * 0.6 + 7.7)) - 0.5) * 1.8;
  float n = mix(fbm3(q), 1.05 - abs(2.0 * vnoise3(q * vec3(1.9, 0.9, 1.9) + 11.0) - 1.0), 0.35);
  return max(0.0, body + (n - 0.5) * 1.6) * vQ1.w * (1.0 - smoothstep(0.35, 1.0, gone)) * (1.0 - 0.5 * vLo.w);
}

// a tapering limb from a to b, and two shapes run together
float limb(vec3 p, vec3 a, vec3 b, float ra, float rb) { vec3 ab = b - a; float k = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0); return length(p - a - ab * k) - mix(ra, rb, k); }
float join(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
// how far p is from the figure. vB: head, neck, foot of the robe, elbow, hand, elbow, hand
float figure(vec3 p) {
  float d = limb(p, vB[1], vB[2], 0.34, 0.42);
  d = join(d, length((p - vB[0]) * vec3(1.0, 0.92, 1.0)) - 0.37, 0.26);
  vec3 back = normalize(vB[2] - vB[0]), peak = vB[0] + vec3(back.x * 0.35, 0.74, back.z * 0.35);
  float hat = 1e3;
  if (vForm.z > 0.5) {   // a wizard's hat: a wide brim, and a point that bends back
    vec3 rim = p - vB[0] - vec3(0.0, 0.2, 0.0), mid = vB[0] + vec3(back.x * 0.2, 1.0, back.z * 0.2), top = vB[0] + vec3(back.x * 1.1, 1.75, back.z * 1.1);
    hat = max(length(rim.xz) - 0.84, abs(rim.y + 0.12 * length(rim.xz)) - 0.13);
    hat = min(hat, join(limb(p, vB[0] + vec3(0.0, 0.2, 0.0), mid, 0.47, 0.27), limb(p, mid, top, 0.27, 0.17), 0.1));
    d += 0.2 * smoothstep(-1.1, 0.1, p.y - vB[0].y);   // (narrower under it)
  } else d = join(d, limb(p, vB[0] + vec3(0.0, 0.16, 0.0), peak, 0.27, 0.03), 0.18);
  float arms = 1e3;
  for (int i = 0; i < 2; i++) {
    vec3 e = vB[3 + i * 2], h = vB[4 + i * 2], on = normalize(h - e + 1e-4), wide = vec3(-on.z, 0.0, on.x) * 0.16;
    arms = min(arms, min(limb(p, vB[1] - vec3(0.0, 0.12, 0.0), e, 0.2, 0.13), limb(p, e, h, 0.13, 0.08)));
    arms = min(arms, min(limb(p, h, h + on * 0.38 + wide, 0.06, 0.012), limb(p, h, h + on * 0.38 - wide, 0.06, 0.012)));   // claws
  }
  float robe = d; d = join(d, arms, 0.14);
  if (min(d, hat) > 0.8) return min(d, hat) - 0.4;   // (further off than the noise reaches: most of a ray's steps)
  // the lower, the more of it the noise eats: not of its arms, nor when ice holds it together
  float low = (1.0 - smoothstep(0.15, 1.5, p.y - vAt.y)) * smoothstep(-0.1, 0.15, arms - robe) * (1.0 - 0.7 * smoothstep(1.3, 1.9, vForm.x));
  // (the hat keeps its shape: it is what you know yourself by)
  return min(hat * (hat < 0.0 ? 5.0 : 2.4) + vQ2.w * 0.7 + 0.14 * sin(p.x * 7.0 + p.y * 5.0 - uClock * 3.0), d + (vnoise3(vec3(p.x * 3.4, p.y * 1.4 - uClock * 1.3 * (1.0 - vLo.w), p.z * 3.4) + vAt.w) - 0.42 + 0.3 * low) * mix(0.3, 0.7, low) * (1.0 - 0.75 * vLo.w) + vQ2.w * 0.7);
}

// how much p is on the band round a follower's hat, or on the edge of its brim: seen from above, black on black, nothing else tells the hat from a head
float trim(vec3 p) {
  vec3 o = p - vB[0]; float r = length(o.xz), y = o.y;
  return max((1.0 - smoothstep(0.05, 0.13, abs(y - 0.46))) * smoothstep(0.2, 0.36, r) * (1.0 - smoothstep(0.55, 0.7, r)), 0.8 * smoothstep(0.66, 0.8, r) * (1.0 - smoothstep(0.1, 0.3, abs(y - 0.1))));
}

// the eyes' light where the ray passes them: rgb, and how much of it covers
vec4 eyes(vec3 ro, vec3 rd, float far) {
  vec3 look = vec3(cos(vHi.w), 0.0, sin(vHi.w)), at = vB[0] + look * 0.22 + vec3(0.0, 0.02 - 0.2 * vForm.z, 0.0), left = vec3(-look.z, 0.0, look.x);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  float t = dot(at - ro, back) / dot(rd, back);
  // none when it looks away
  float lit = smoothstep(-0.15, 0.25, dot(look, normalize(vec3(back.x, 0.0, back.z)))) * max(0.0, 1.0 - vQ2.w * 3.0) * smoothstep(0.5, 1.0, vQ1.w) * (1.0 - 0.6 * vLo.w) * step(t, far);
  if (lit <= 0.0) return vec4(0.0);
  vec3 p = ro + rd * t; float turn = dot(left, right) < 0.0 ? -1.0 : 1.0, blink = 1.0 - smoothstep(0.985, 0.995, sin(uClock * 1.3 + vAt.w * 9.0)), beat = 0.88 + 0.12 * sin(uClock * 7.0 + vAt.w * 5.0);
  float big = smoothstep(1.3, 1.9, vForm.x);   // (a big one's eyes grow less than it does, or they are two lamps)
  vec4 c = vec4(0.0);
  for (int i = 0; i < 2; i++) {
    float side = float(i) * 2.0 - 1.0; vec3 o = p - at - left * side * mix(0.17, 0.12, big); vec2 q = vec2(dot(o, right), dot(o, up)) / mix(0.38, 0.27, big);
    float halo = pow(max(0.0, 1.0 - length(q)), 3.6);
    q.x *= side * turn; q = mat2(0.82, 0.57, -0.57, 0.82) * q;   // slanted down toward the nose
    float eye = (1.0 - smoothstep(0.75, 1.0, length(q / vec2(0.34, mix(0.19, 0.15, smoothstep(-0.25, 0.25, q.x)) * max(blink, 0.3))))) * smoothstep(0.0, 0.4, blink);
    c += vec4(vec3(1.9, 1.75, 1.25) * eye + vec3(0.34, 0.31, 0.27) * halo * beat * mix(1.0, 0.5, big), eye);
  }
  return c * lit;
}

void main() {
  vec3 ro = vAt.xyz + (cameraPosition - vAt.xyz) / vForm.x, rd = normalize(vWorld - ro);
  float scene = sceneDist(rd) / vForm.x, tIn = boxEntry(ro, rd, vLo.xyz, vHi.xyz), tOut = min(length(vWorld - ro), scene);
  if (tOut <= tIn) discard;
  float dt = (tOut - tIn) / ${STEPS}.0, t = tIn + dt * (0.2 + 0.6 * marchJitter()), acc = 0.0, ice = vLo.w; vec3 col = vec3(0.0);
  for (int i = 0; i < ${STEPS}; i++) {
    vec3 p = ro + rd * t;
    // the figure is only where the smoke is thickest: no surface, its outline as soft as the rest (ice draws it in)
    float body = (1.0 - smoothstep(mix(-0.22, -0.06, ice), mix(0.32, 0.05, ice), figure(p))) * smoothstep(0.0, 0.7, vQ1.w), g = max(fog(p), body * mix(1.0, 2.5, ice)) * mix(1.0, 0.75, vForm.y);
    g = max(g, vForm.y * smoothstep(0.0, 0.7, vQ1.w) * (1.0 - smoothstep(0.16, 0.52, length((p - vB[0]) * vec3(1.0, 1.25, 1.0)) + 0.12 * sin(p.x * 6.0 + p.z * 5.0 + uClock * 2.0))));   // (smoke is thick behind the eyes)
    if (g > 0.0) {
      // black where it is thick; its thin edges a cold violet, or it is lost on dark ground
      float a = (1.0 - exp(-g * mix(5.5, 6.5, ice) * dt)) * smoothstep(0.0, 0.6, g);
      vec3 c = mix(vec3(0.04, 0.033, 0.066), vec3(0.003, 0.002, 0.006), smoothstep(0.05, 0.75, g));
      c = mix(c, vec3(0.05, 0.2, 0.36) + vec3(0.3, 0.45, 0.55) * smoothstep(0.9, 0.1, body), ice * body) + 0.6 * vQ3.w * body;
      if (vForm.z > 0.5) c += vec3(0.05, 0.037, 0.092) * trim(p) * (1.0 - vForm.y);
      col += (1.0 - acc) * a * c; acc += (1.0 - acc) * a;
      if (acc > 0.97) break;
    }
    t += dt;
  }
  vec4 e = eyes(ro, rd, scene);
  if (acc < 0.004 && e.r < 0.004) discard;
  // the grade leaves alone whatever the effects' mask covers, which under thin fog shows as a dark ring: only the thick of it and the eyes are masked
  fxColor = (uGraded > 0.5 ? vec4(0.0, 0.0, 0.0, 0.1 * smoothstep(0.75, 1.0, acc)) : vec4(col, acc)) * (1.0 - e.a) + e;
}`;

interface Tail { q: THREE.Vector3[]; t: number; amount: number; /** How far down into smoke it is, 0..1. */ low: number }
interface Seen { who: number; arch: number; inst: Inst; face: number; gone: number; at: THREE.Vector3; tail: Tail; far: number }

export class ShadesView {
  private readonly uClock = { value: 0 };
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly mesh: THREE.Mesh;
  private readonly tails = new Map<number, Tail>();
  private readonly ground: ShadeGround;
  /** Those seen next have been there a while (startOver). */
  private there = false;
  private readonly bones = new WeakMap<Inst, (THREE.Object3D | undefined)[]>();
  private readonly bone = BONES.map(() => new THREE.Vector3());
  private readonly sphere = new THREE.Sphere(new THREE.Vector3(), 6.5);
  private readonly frustum = new THREE.Frustum();
  /** The tail's points in the shade's own size. */
  private readonly near = LAG.map(() => new THREE.Vector3());
  private readonly m = new THREE.Matrix4();
  private readonly v = new THREE.Vector3();

  constructor(private readonly parent: THREE.Object3D) {
    this.ground = new ShadeGround(parent);
    this.geo = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry(2, 2, 2) as unknown as THREE.InstancedBufferGeometry);
    this.geo.deleteAttribute('normal'); this.geo.deleteAttribute('uv');
    for (const n of ['aAt', 'aQ1', 'aQ2', 'aQ3', 'aLo', 'aHi', ...BONES.map((_, k) => `aB${k}`)]) this.geo.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.instanceCount = 0;
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uClock: this.uClock, ...FX_U, ...NOISE_U }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide }));
    m.depthTest = false;   // (the march stops at the world's depth itself)
    this.mesh = new THREE.Mesh(this.geo, m);
    this.mesh.name = 'shades'; this.mesh.renderOrder = 2; this.mesh.frustumCulled = false;   // ?fxoff= (view3d/fx-off.ts)
  }

  /** The world was put to another moment: whoever stands there is drawn whole, not as they come. */
  startOver(): void { this.ground.startOver(); this.tails.clear(); this.there = true; }

  /** After Bodies3D.update(), at sim time t (s). */
  sync(w: World, t: number, bodies: Bodies3D, cam: THREE.Camera, spot: (i: number) => readonly [number, number], height: (x: number, y: number) => number): void {
    this.ground.sync(w, t, spot, height);
    if (!this.mesh.parent) this.parent.add(this.mesh);
    this.uClock.value = t;
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const seen: Seen[] = [];
    // the dead first: each takes its fog with it, so a new shade in its body's slot starts with none
    for (const { who, inst, face, dead, arch } of KINDS.flatMap((arch) => [...bodies.drawn(w, arch)].map((d) => ({ ...d, arch }))).sort((a, c) => c.dead - a.dead)) {
      const drawn = inst.root.parent!.position, at = new THREE.Vector3(simX(drawn.x), drawn.y, simY(drawn.z)), key = dead < 0 ? who : who + MAX_BODIES;
      let tail = this.tails.get(key);
      if (!tail && dead >= 0) { tail = this.tails.get(who); this.tails.delete(who); }
      const down = dead < 0 && (smoky(w, who) || sunk(w, who)) ? 1 : 0;
      if (!tail) tail = { q: LAG.map(() => at.clone()), t, amount: dead < 0 && !this.there ? 0 : 1, low: down };
      this.tails.set(key, tail);
      const dt = t - tail.t, own = tail.q;
      tail.t = t;
      if (dt < 0 || dt > 0.5 || at.distanceToSquared(own[0]) > 25) for (const q of own) q.copy(at);   // (a jump: no tail across it)
      else own.forEach((q, k) => q.lerp(k ? own[k - 1] : at, 1 - Math.exp(-dt / (LAG[k] - (LAG[k - 1] ?? 0)))));
      tail.amount = Math.min(1, tail.amount + Math.max(0, dt) / COMES);
      if (dead < 0) tail.low = down ? Math.min(1, tail.low + Math.max(0, dt) / SINKS) : Math.max(0, tail.low - Math.max(0, dt) / RISES);
      this.sphere.center.set(drawn.x, drawn.y + 1, drawn.z);
      if (this.frustum.intersectsSphere(this.sphere)) if (dead >= 0 || !sunk(w, who) || tail.low < 1) seen.push({ who, arch, inst, face, gone: dead < 0 ? 0 : Math.min(1, dead / SHADE_GONE), at, tail, far: this.sphere.center.distanceToSquared(cam.position) });
    }
    for (const [k, tail] of this.tails) if (t - tail.t > 1 || tail.t > t || (k >= MAX_BODIES && tail.t !== t)) this.tails.delete(k);
    this.there = false;
    // the far ones first: each is laid over those behind it
    seen.sort((a, c) => c.far - a.far);
    const n = Math.min(MAX, seen.length);
    for (let k = 0; k < n; k++) this.put(k, seen[seen.length - n + k]);
    this.geo.instanceCount = n; this.mesh.visible = n > 0;
    if (n) for (const a of Object.values(this.geo.attributes)) if (a instanceof THREE.InstancedBufferAttribute) a.needsUpdate = true;
  }

  private put(n: number, { who, arch, inst, face, gone, at, tail }: Seen): void {
    const size = SIZE[arch] ?? 1, low = tail.low * tail.low * (3 - 2 * tail.low), flat = 1 - (1 - LOW) * low;
    const set = (name: string, p: THREE.Vector3, w = 0): void => { (this.geo.getAttribute(name) as THREE.InstancedBufferAttribute).setXYZW(n, p.x, p.y, p.z, w); };
    const { bone, v } = this, fx = Math.cos(face), fz = Math.sin(face), [q1, q2, q3] = tail.q.map((q, k) => this.near[k].copy(q).sub(at).divideScalar(size).add(at));
    let nodes = this.bones.get(inst);
    if (!nodes) this.bones.set(inst, nodes = BONES.map((name) => inst.body.getObjectByName(name)));
    nodes.forEach((o, k) => { const b = bone[k]; if (o) o.getWorldPosition(b); b.set(simX(b.x), at.y + (b.y - at.y) * GROWN * flat, simY(b.z)); });
    for (const [elbow, hand, side] of [[3, 4, 1], [5, 6, -1]]) {   // out from under the hood, and further than a goblin reaches
      bone[elbow].add(v.set(fz * side * 0.16, 0, -fx * side * 0.16));
      bone[hand].lerpVectors(bone[elbow], bone[hand], REACH).add(v.set(fz * side * 0.22 + fx * 0.15, 0, -fx * side * 0.22 + fz * 0.15));
    }
    const foot = bone[2];
    foot.set(foot.x * 0.6 + at.x * 0.4 - fx * 0.15, at.y + 0.35 * flat, foot.z * 0.6 + at.z * 0.4 - fz * 0.15);
    const form = [size, low, arch === ARCH.follower ? 1 : 0];
    set('aAt', at, (who * 7.31) % 19); set('aQ1', q1, tail.amount); set('aQ2', q2, gone); set('aQ3', q3, inst.flash.value);
    bone.forEach((b, k) => set(`aB${k}`, b, form[k] ?? 0));
    const wide = 1.3 * (1 + 0.6 * gone), lo = v.copy(at);
    for (const q of this.near) lo.min(q);
    lo.x -= wide; lo.y -= 0.1; lo.z -= wide;
    for (const b of bone) { lo.x = Math.min(lo.x, b.x - 1.15); lo.z = Math.min(lo.z, b.z - 1.15); }
    set('aLo', lo, inst.frozen.value);
    const hi = v.copy(at);
    for (const q of this.near) hi.max(q);
    hi.x += wide; hi.y += TALL * (1 + 0.25 * gone); hi.z += wide;
    for (const b of bone) { hi.x = Math.max(hi.x, b.x + 1.15); hi.y = Math.max(hi.y, b.y + 1.95); hi.z = Math.max(hi.z, b.z + 1.15); }
    set('aHi', hi, face);
  }

  dispose(): void { this.ground.dispose(); this.mesh.removeFromParent(); this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
