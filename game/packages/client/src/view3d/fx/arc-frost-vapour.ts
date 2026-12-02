/**
 * The Frost arc's freezing vapour (its mode 2 body): Cold's own vapour, ray-marched round up to two jagged bolt paths at
 * once (the newest bolt and the one before it, fading), so the arc has body between strikes the way the Cold beam has.
 * Dense and white near the path, pale cyan, thinning to steel blue at its torn edges (the dark that reads on pale
 * stone). Its noise drifts slowly down in world space: the vapour hangs and sinks, it never streams along the bolt. A
 * pure function of the paths, their strengths and the clock. One draw: a world box's back faces round both paths.
 */
import * as THREE from 'three';
import { HASH, NOISE } from './glsl';
import { premulMaterial } from './particles';
import { FX_U } from './stage';
import type { V3 } from './lightning';

/** Points per path (a staff bolt's channel has at most this many; longer ones are thinned). */
export const VAPOUR_PTS = 20;
const STEPS = 26;

const VERT = /* glsl */ `
uniform vec3 uLo, uHi;
out vec3 vWorld;
void main() {
  vec3 wp = mix(uLo, uHi, position * 0.5 + 0.5);
  vWorld = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE}
uniform vec3 uLo, uHi;
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar;
uniform vec3 uP0[${VAPOUR_PTS}], uP1[${VAPOUR_PTS}];
uniform int uN0, uN1;
uniform float uS0, uS1, uR0, uR1, uT, uFloorY, uDense;
in vec3 vWorld;
out vec4 fxColor;
vec3 coldRamp(float h) {
  h = clamp(h, 0.0, 1.0);
  vec3 c0 = vec3(1.0, 1.03, 1.06), c1 = vec3(0.6, 0.86, 1.0), c2 = vec3(0.24, 0.5, 0.78), c3 = vec3(0.07, 0.18, 0.38), c4 = vec3(0.02, 0.05, 0.13);
  if (h < 0.25) return mix(c0, c1, h / 0.25);
  if (h < 0.5) return mix(c1, c2, (h - 0.25) / 0.25);
  if (h < 0.75) return mix(c2, c3, (h - 0.5) / 0.25);
  return mix(c3, c4, (h - 0.75) / 0.25);
}
float segD(vec3 p, vec3 a, vec3 b) { vec3 ab = b - a; float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0); return length(p - a - ab * t); }
// distances from p (x) and from pc, p a little raised (y), to a path, in one pass over its pieces
vec2 dist0(vec3 p, vec3 pc) { vec2 d = vec2(1e3); for (int i = 0; i < ${VAPOUR_PTS} - 1; i++) { if (i >= uN0 - 1) break; d = min(d, vec2(segD(p, uP0[i], uP0[i + 1]), segD(pc, uP0[i], uP0[i + 1]))); } return d; }
vec2 dist1(vec3 p, vec3 pc) { vec2 d = vec2(1e3); for (int i = 0; i < ${VAPOUR_PTS} - 1; i++) { if (i >= uN1 - 1) break; d = min(d, vec2(segD(p, uP1[i], uP1[i + 1]), segD(pc, uP1[i], uP1[i + 1]))); } return d; }
void main() {
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro);
  vec3 inv = 1.0 / rd, t0 = (uLo - ro) * inv, t1 = (uHi - ro) * inv, tn = min(t0, t1);
  float tIn = max(max(max(tn.x, tn.y), tn.z), 0.0), tOut = length(vWorld - ro);
  vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  tOut = min(tOut, scene / max(dot(rd, fwd), 1e-3));
  if (tOut <= tIn) discard;
  float dt = (tOut - tIn) / ${STEPS}.0;
  float t = tIn + dt * rnd(dot(floor(gl_FragCoord.xy), vec2(1.0, 517.0)), 3.0);
  vec3 col = vec3(0.0); float acc = 0.0;
  for (int i = 0; i < ${STEPS}; i++) {
    vec3 p = ro + rd * t;
    if (p.y > uFloorY) {
      // the vapour's noise hangs in world space and drifts slowly down (cold air sinks)
      vec3 q = p * 3.2 + vec3(0.0, uT * 0.35, 0.0);
      vec3 wq = q * 0.5 + 1.7;
      q += (vec3(vnoise3(wq), vnoise3(wq + 4.7), vnoise3(wq + 9.1)) - 0.5) * 1.2;
      float n = fbm3(q) - 0.5;
      // the vapour hangs a little below the bolt and swells and thins along it in lumps, so its edge is never an even
      // outline either side of the path
      vec3 pc = p + vec3(0.0, 0.07, 0.0);
      float lump = 0.6 + 0.8 * vnoise3(p * 1.3 + 11.0);
      float d = -1.0;
      // and a dense rime thread right on the path, outside the noise, so the vapour itself draws the bolt's bends
      // between strikes (white in the steel-blue body)
      if (uS0 > 0.01) { vec2 e = dist0(p, pc); d = max(d, max(uS0 * (1.0 - e.y / (uR0 * lump)) + n * 1.1 - (1.0 - uS0) * 0.4, uS0 * 1.6 * exp(-e.x * e.x / 0.0036))); }
      if (uS1 > 0.01) { vec2 e = dist1(p, pc); d = max(d, max(uS1 * (1.0 - e.y / (uR1 * lump)) + n * 1.1 - (1.0 - uS1) * 0.4, uS1 * 1.2 * exp(-e.x * e.x / 0.0036))); }
      if (d > 0.0) {
        float a = 1.0 - exp(-d * 10.0 * uDense * dt);
        // dense: white to pale cyan; thin: steel blue, only darkening a little
        // (the thinnest stays steel blue, never near-black: a dark rim reads as a smoky outline)
        float h = 0.1 + 0.58 * (1.0 - clamp(d * 1.6, 0.0, 1.0));
        vec3 em = coldRamp(h) * mix(0.4, 1.0, smoothstep(0.05, 0.4, d));
        col += (1.0 - acc) * a * em;
        acc += (1.0 - acc) * a;
        if (acc > 0.97) break;
      }
    }
    t += dt;
  }
  if (acc > 0.85) { col *= 0.85 / acc; acc = 0.85; }
  if (acc < 0.004) discard;
  fxColor = vec4(col, acc);
}`;

export interface VapourPath { pts: V3[]; s: number; r: number }

export class FrostVapour {
  readonly mesh: THREE.Mesh;
  private P0 = Array.from({ length: VAPOUR_PTS }, () => new THREE.Vector3());
  private P1 = Array.from({ length: VAPOUR_PTS }, () => new THREE.Vector3());
  readonly u = {
    ...FX_U,
    uSeed: { value: 7 }, uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() },
    uP0: { value: this.P0 }, uP1: { value: this.P1 }, uN0: { value: 0 }, uN1: { value: 0 },
    uS0: { value: 0 }, uS1: { value: 0 }, uR0: { value: 0.2 }, uR1: { value: 0.2 }, uT: { value: 0 }, uFloorY: { value: 0 }, uDense: { value: 1 },
  };
  constructor() {
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide }));
    m.depthTest = false;
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.name = 'arc.frost.vapour';   // ?fxoff= (view3d/fx-off.ts)
    this.mesh.visible = false;
  }
  /** The (up to) two strongest paths this frame; none hides it. */
  set(paths: VapourPath[], t: number, floorY: number, dense: number): void {
    const ps = paths.filter((p) => p.s > 0.01).sort((a, b) => b.s - a.s).slice(0, 2);
    const u = this.u;
    if (!ps.length) { this.mesh.visible = false; return; }
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    const put = (dst: THREE.Vector3[], p: VapourPath): number => {
      const n = Math.min(VAPOUR_PTS, p.pts.length);
      for (let i = 0; i < n; i++) {
        const q = p.pts[Math.round((i / Math.max(1, n - 1)) * (p.pts.length - 1))];
        dst[i].set(q[0], q[1], q[2]);
        for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k] - p.r * 1.6); hi[k] = Math.max(hi[k], q[k] + p.r * 1.6); }
      }
      return n;
    };
    u.uN0.value = put(this.P0, ps[0]); u.uS0.value = ps[0].s; u.uR0.value = ps[0].r;
    if (ps[1]) { u.uN1.value = put(this.P1, ps[1]); u.uS1.value = ps[1].s; u.uR1.value = ps[1].r; } else { u.uN1.value = 0; u.uS1.value = 0; }
    lo[1] = Math.max(lo[1], floorY);
    u.uLo.value.set(lo[0], lo[1], lo[2]); u.uHi.value.set(hi[0], hi[1], hi[2]);
    u.uT.value = t; u.uFloorY.value = floorY; u.uDense.value = dense;
    this.mesh.visible = true;
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
