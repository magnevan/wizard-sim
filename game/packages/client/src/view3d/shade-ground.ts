/**
 * What the shades do to the ground (sim shades.ts): the tall one's arm, a long limb of smoke that comes down from its shoulder and lies along the
 * ground, with the part it will sweep a little darker; and the wizard's own footsteps, dark while a follower walks in them.
 *
 * The darkening is found from the scene's depth, so it lies on whatever ground is there. The arm is ray marched as the shades are (shades.ts). Both stand in
 * sim space, in the effects' scene. Look only: how far a drawn arm is back in is kept from frame to frame. why: code/2027-01-02-shades-drawn-on-the-ground
 */
import * as THREE from 'three';
import { ARCH, KIND, MAX_BODIES, MAX_SEATS, SHADE, armOf, footsteps, type World } from '@wizard-sim/sim';
import { DEPTH, HASH, MARCH, NOISE_TEX } from './fx/glsl';
import { NOISE_U } from './fx/noise-tex';
import { premulMaterial } from './fx/particles';
import { FX_U } from './fx/stage';

/** Arms and footprints drawn at once; march steps through an arm; s an arm takes to draw back in; u from one print to the next. */
const ARMS = 6, PRINTS = 160, STEPS = 26, BACK = 0.35, APART = 2;

const ARM_VERT = /* glsl */ `
in vec4 aAt, aArm;
out vec3 vWorld; flat out vec4 vAt, vArm;
void main() {
  vAt = aAt; vArm = aArm; vWorld = vAt.xyz + position * vec3(11.0, 3.2, 11.0) + vec3(0.0, 2.2, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;
const ARM_FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE_TEX}
${DEPTH}
${MARCH}
uniform float uClock, uGraded;
in vec3 vWorld;
flat in vec4 vAt, vArm;   // its feet, w: a seed; the way the arm points and where its sweep ends (rad), how much of it is out (0..1), how fast it goes (0..1)
out vec4 fxColor;
#define LONG ${SHADE.arm.long.toFixed(1)}
#define INNER ${SHADE.arm.inner.toFixed(1)}
float limb(vec3 p, vec3 a, vec3 b, float ra, float rb) { vec3 ab = b - a; float k = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0); return length(p - a - ab * k) - mix(ra, rb, k); }
// how thick the smoke is at p, in the arm's own frame: x along it, y up, z to the side it goes
float smoke(vec3 p, float way) {
  float end = LONG * vArm.z, x = p.x;
  float d = min(limb(p, vec3(0.2, 3.3, 0.0), vec3(1.5, 3.5, -1.3 * way), 0.36, 0.3), limb(p, vec3(1.5, 3.5, -1.3 * way), vec3(min(3.2, end), 0.16, 0.0), 0.3, 0.3));
  float bend = sin(x * 0.9 + uClock * 2.0) * 0.14;
  p.y *= mix(1.0, 1.6, smoothstep(2.9, 3.6, x) * (1.0 - smoothstep(end - 2.0, end - 0.9, x)));   // (where it lies it is flat, about your ankles: you are to see yourself in it. Its hand is thick, since it strikes as far as the fingers go)
  if (end > 3.2) d = min(d, limb(p - vec3(0.0, 0.0, bend * smoothstep(3.2, 4.2, x)), vec3(3.2, 0.2, 0.0), vec3(end - 0.9, 0.2, 0.0), 0.37, 0.33));
  for (int i = 0; i < 4; i++) { float s = float(i) - 1.5; d = min(d, limb(p - vec3(0.0, 0.0, bend), vec3(end - 1.0, 0.24, 0.16 * s), vec3(end + 0.15 - 0.12 * s * s, 0.14, 0.5 * s), 0.25, 0.14)); }
  // what it drags after it, low over the ground
  float drag = clamp(-p.z * way / 1.5, 0.0, 1.0), low = step(p.z * way, 0.1) * smoothstep(3.0, 4.2, x) * (1.0 - smoothstep(end - 1.0, end, x)) * (1.0 - smoothstep(0.1, 0.75, p.y)) * (1.0 - drag) * vArm.w;
  if (d > 0.9 && low <= 0.0) return 0.0;
  float n = vnoise3(vec3(p.x * 1.9, p.y * 2.2 - uClock * 0.9, p.z * 2.4) + vAt.w) * 0.65 + vnoise3(vec3(p.x * 4.1, p.y * 3.4 - uClock * 1.6, p.z * 4.3) + vAt.w) * 0.35;
  return max(1.0 - smoothstep(-0.16, 0.3, d + (n - 0.45) * 0.42), low * smoothstep(0.35, 0.8, n) * 0.55);
}
void main() {
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro); float scene = sceneDist(rd);
  vec3 col = vec3(0.0); float acc = 0.0, way = vArm.y < vArm.x ? -1.0 : 1.0;
  // the ground it is still to sweep
  vec3 g = ro + rd * scene - vAt.xyz; float far = length(g.xz), turn = atan(g.z, g.x);
  float on = mod((turn - vArm.x) * way + 3.14159, 6.28318) - 3.14159, span = abs(vArm.y - vArm.x), edge = 0.7 / max(far, 1.0);
  float over = smoothstep(0.0, edge, on) * (1.0 - smoothstep(span - edge, span, on)) * smoothstep(INNER - 0.4, INNER + 0.5, far) * (1.0 - smoothstep(LONG - 0.9, LONG + 0.1, far)) * (1.0 - smoothstep(0.8, 1.6, abs(g.y)));
  float along = on * far, under = exp(-along * along * 2.2) * step(abs(on), 1.5) * smoothstep(2.0, 3.2, far) * (1.0 - smoothstep(LONG * vArm.z - 0.4, LONG * vArm.z + 0.4, far)) * (1.0 - smoothstep(0.8, 1.6, abs(g.y)));   // (and the ground the arm lies on, darkest beside it)
  float ground = max(0.5 * under, over * mix(1.35, 0.6, clamp(on / span, 0.0, 1.0)) * (0.24 + 0.16 * vnoise3(vec3(g.xz * 0.9, uClock * 0.5)))) * vArm.z;
  // the arm
  float c = cos(vArm.x), s = sin(vArm.x); vec3 o = ro - vAt.xyz, lo = vec3(-0.4, -0.15, -1.9), hi = vec3(LONG * vArm.z + 0.5, 4.1, 1.9);
  o = vec3(o.x * c + o.z * s, o.y, -o.x * s + o.z * c); vec3 r = vec3(rd.x * c + rd.z * s, rd.y, -rd.x * s + rd.z * c);
  vec3 inv = 1.0 / r, a = (lo - o) * inv, b = (hi - o) * inv, tn = min(a, b), tf = max(a, b);
  float t0 = max(max(max(tn.x, tn.y), tn.z), 0.0), t1 = min(min(min(tf.x, tf.y), tf.z), scene);
  if (t1 > t0 && vArm.z > 0.05) {
    float dt = (t1 - t0) / ${STEPS}.0, t = t0 + dt * (0.2 + 0.6 * marchJitter());
    for (int i = 0; i < ${STEPS}; i++) {
      float d = smoke(o + r * t, way);
      if (d > 0.0) { float k = 1.0 - exp(-d * 7.0 * dt); col += (1.0 - acc) * k * mix(vec3(0.04, 0.033, 0.066), vec3(0.003, 0.002, 0.006), smoothstep(0.1, 0.8, d)); acc += (1.0 - acc) * k; if (acc > 0.97) break; }
      t += dt;
    }
    // (thin over whoever stands in it: you don't lose sight of yourself as it strikes)
    vec3 h = o + r * scene; float thin = 1.0 - 0.72 * smoothstep(0.3, 0.7, h.y) * (1.0 - smoothstep(0.6, 1.3, abs(h.z))) * smoothstep(2.2, 2.8, h.x) * (1.0 - smoothstep(LONG, LONG + 0.5, h.x));
    col *= thin; acc *= thin;
  }
  float all = acc + (1.0 - acc) * ground;
  if (all < 0.004) discard;
  fxColor = uGraded > 0.5 ? vec4(0.0, 0.0, 0.0, 0.1 * smoothstep(0.75, 1.0, acc)) : vec4(col + (1.0 - acc) * ground * vec3(0.012, 0.008, 0.02), all);
}`;
const PRINT_VERT = /* glsl */ `
in vec4 aAt, aWay;
out vec3 vWorld; flat out vec4 vAt, vWay;
void main() { vAt = aAt; vWay = aWay; vWorld = vAt.xyz + position * vec3(0.65, 0.6, 0.65); gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0); }`;
const PRINT_FRAG = /* glsl */ `
#include <packing>
${DEPTH}
uniform float uGraded;
in vec3 vWorld;
flat in vec4 vAt, vWay;   // w: how dark; the way the foot points (cos, sin)
out vec4 fxColor;
void main() {
  vec3 rd = normalize(vWorld - cameraPosition), g = cameraPosition + rd * sceneDist(rd) - vAt.xyz;
  if (abs(g.y) > 0.5 || uGraded > 0.5) discard;
  vec2 q = vec2(g.x * vWay.x + g.z * vWay.y, -g.x * vWay.y + g.z * vWay.x);
  float sole = length((q - vec2(0.12, 0.0)) / vec2(0.29, 0.16)), heel = length((q + vec2(0.29, 0.0)) / vec2(0.13, 0.12)), a = (1.0 - smoothstep(0.55, 1.25, min(sole, heel))) * vAt.w;
  if (a < 0.004) discard;
  fxColor = vec4(vec3(0.008, 0.005, 0.014) * a, a);
}`;

function boxes(names: readonly string[], most: number, vertexShader: string, fragmentShader: string, clock: { value: number }, name: string): THREE.Mesh {
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry(2, 2, 2) as unknown as THREE.InstancedBufferGeometry);
  geo.deleteAttribute('normal'); geo.deleteAttribute('uv');
  for (const n of names) geo.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage));
  geo.instanceCount = 0;
  const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uClock: clock, ...FX_U, ...NOISE_U }, vertexShader, fragmentShader, side: THREE.BackSide }));
  m.depthTest = false;
  const mesh = new THREE.Mesh(geo, m);
  mesh.name = name; mesh.renderOrder = 1; mesh.frustumCulled = false;
  return mesh;
}

interface Drawn { at: number; to: number; out: number; t: number; x: number; y: number }

export class ShadeGround {
  private readonly uClock = { value: 0 };
  private readonly arms = boxes(['aAt', 'aArm'], ARMS, ARM_VERT, ARM_FRAG, this.uClock, 'shades');
  private readonly prints = boxes(['aAt', 'aWay'], PRINTS, PRINT_VERT, PRINT_FRAG, this.uClock, 'shades');
  private readonly last = new Map<number, Drawn>();

  constructor(private readonly parent: THREE.Object3D) {}

  /** At sim time t (s). `spot`: where body i is drawn (sim u); `ground`: how high the floor lies there. */
  sync(w: World, t: number, spot: (i: number) => readonly [number, number], ground: (x: number, y: number) => number): void {
    this.uClock.value = t;
    const b = w.bodies, at = (m: THREE.Mesh, k: string): THREE.InstancedBufferAttribute => m.geometry.getAttribute(k) as THREE.InstancedBufferAttribute;
    let n = 0, followed = false;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      const live = b.kind[i] === KIND.enemy && b.hp[i] > 0;
      if (live && b.arch[i] === ARCH.follower) followed = true;
      const arm = live && b.arch[i] === ARCH.tallShade ? armOf(w, i) : null, was = this.last.get(i);
      if (arm) { const [x, y] = spot(i); this.last.set(i, { at: arm.at, to: arm.to, out: arm.u < 0 ? (1 + arm.u) ** 0.6 : 1, t, x, y }); }
      else if (was && (t - was.t > BACK || t < was.t)) this.last.delete(i);
      const q = this.last.get(i);
      if (!q || n >= ARMS) continue;
      const back = Math.max(0, 1 - (t - q.t) / BACK), turn = Math.PI * 2;
      at(this.arms, 'aAt').setXYZW(n, q.x, ground(q.x, q.y), q.y, (i * 7.31) % 19);
      at(this.arms, 'aArm').setXYZW(n, q.at * turn, q.to * turn + (q.at === q.to ? 1e-4 : 0), q.out * back, arm && arm.u >= 0 ? 1 : 0.3 * back);
      n++;
    }
    let k = 0;
    if (followed) for (let s = 0; s < MAX_SEATS; s++) {
      if (b.kind[s] !== KIND.wizard) continue;
      const steps = footsteps(w, s, (PRINTS / MAX_SEATS) * APART), newest = w.shades!.n[s];
      for (let c = 0; c + 1 < steps.length && k < PRINTS; c++) {
        // (by its own number, so that a print stays where it is as new ones come)
        const p = steps[c], older = steps[c + 1], id = newest - 1 - c;
        if (!p || !older || id % APART) continue;
        const dx = p[0] - older[0], dy = p[1] - older[1], d = Math.hypot(dx, dy) || 1, side = (id / APART) % 2 ? 0.17 : -0.17, x = p[0] - (dy / d) * side, y = p[1] + (dx / d) * side;
        at(this.prints, 'aAt').setXYZW(k, x, ground(x, y), y, 0.85 * Math.min(1, (1 - c / steps.length) * 1.6));
        at(this.prints, 'aWay').setXYZW(k, dx / d, dy / d, 0, 0);
        k++;
      }
    }
    for (const [mesh, count] of [[this.arms, n], [this.prints, k]] as const) {
      const g = mesh.geometry as THREE.InstancedBufferGeometry;
      g.instanceCount = count;
      // (out of the scene while there is nothing to draw: even a hidden node counts)
      if (!count) { mesh.removeFromParent(); continue; }
      if (!mesh.parent) this.parent.add(mesh);
      for (const a of Object.values(g.attributes)) if (a instanceof THREE.InstancedBufferAttribute) a.needsUpdate = true;
    }
  }

  startOver(): void { this.last.clear(); }
  dispose(): void { for (const m of [this.arms, this.prints]) { m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }
}
