/**
 * Burning on a body, as the same burning gas as the Fire wave and patch (fire-wave.ts, fire-floor.ts), so the whole of
 * Fire is one material.
 *
 * One box per burning body (instanced: one draw for all), each ray-marched like the patch: a sheath of gas round the
 * body with tongues rising through it and up past the head, thickest low on the body; the model hides what is behind
 * it (the march stops at the scene's depth), so the flames wrap the side the camera sees. A weak burn (a nearly spent
 * pool) burns lower and thinner.
 *
 * A big body (from a brute up, all of it on a boss: `bigOf`) isn't wrapped to the head, or the fire would hide what it is
 * doing: before it the flames stay round its legs, and they climb its sides and its back, no higher than its shoulders. Only
 * bodies are treated so; a campfire or a burning door is as tall as it is. why: code/2026-12-29-flames-leave-a-big-bodys-chest-clear
 *
 * Its inputs are BodyStatuses' uniform arrays (where each body is drawn, its height, radius, burn and seed), so it is a
 * pure function of them and the clock: frozen frames and rollback draw it exactly.
 */
import * as THREE from 'three';
import { DEPTH, FLOOR_GAS_RAMP, HASH, MARCH, NOISE_TEX } from './glsl';
import { NOISE_U } from './noise-tex';
import { premulMaterial } from './particles';
import { FX_U } from './stage';

/** March steps through each body's box. */
const STEPS = 18;

const HEAD = (max: number) => /* glsl */ `
${HASH}
${NOISE_TEX}
uniform vec4 uP[${max}];   // x, ground, z, drawn height
uniform vec4 uS[${max}];   // burn 0..1, ...
uniform vec4 uS2[${max}];  // -, radius, seed, flare 0..1 (the caster's Burn going off)
uniform float uClock;
uniform float uBodies;    // 1: these are bodies, 0: things on fire
float bigOf(int i) { return uBodies * smoothstep(2.9, 4.6, uP[i].w); }
// how tall the flames reach on body i, and its box (centre, half size)
// (uS2.w: Burn's flare above 0; below 0 it is Chill's, body-frost.ts)
float topOf(int i) { return uP[i].w * (1.05 + 0.35 * uS[i].x) * (1.0 + 0.3 * max(uS2[i].w, 0.0)); }
void boxOf(int i, out vec3 c, out vec3 h) {
  float top = topOf(i), R = (uS2[i].y * 1.9 + 0.25) * (1.0 + 0.12 * max(uS2[i].w, 0.0));
  c = uP[i].xyz + vec3(0.0, top * 0.5 + 0.1, 0.0); h = vec3(R, top * 0.5 + 0.35, R);
}
`;

const VERT = (max: number) => /* glsl */ `
${HEAD(max)}
out vec3 vWorld; flat out int vI;
void main() {
  vI = gl_InstanceID;
  // a body with another status and no burn: no box
  if (uS[gl_InstanceID].x < 0.05) { vWorld = vec3(0.0); gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 c, h; boxOf(gl_InstanceID, c, h);
  vec3 wp = c + position * h;
  vWorld = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const FRAG = (max: number) => /* glsl */ `
#include <packing>
${HEAD(max)}
${DEPTH}
${MARCH}
in vec3 vWorld; flat in int vI;
out vec4 fxColor;
${FLOOR_GAS_RAMP}
vec2 gas(vec3 p, int i) {
  // a flare (Burn going off) swells the sheath, thickens it and lifts its tongues
  vec4 P = uP[i]; float fl = max(uS2[i].w, 0.0), k = min(1.0, uS[i].x + fl), rad = uS2[i].y * (1.0 + 0.1 * fl), seed = uS2[i].z;
  float y = p.y - P.y, top = topOf(i);
  if (y < 0.0 || y > top + 0.3) return vec2(0.0, 1.0);
  vec2 o = p.xz - P.xz; float r = length(o);
  // a sheath round the body, thick low on it and thinning up to its tips (heat rises off the shoulders and head)
  float sheath = 1.0 - smoothstep(rad * 0.7, rad * 1.75, r);
  // tongues: each way round the body its own flame height, flickering (cos/sin of the angle: no seam), so the outline
  // is a crown of licks rather than a haze
  float body = -0.42 + 0.12 * fl;
  if (sheath > 0.0) {
    vec2 way = r > 0.0 ? o / r : vec2(1.0, 0.0);
    float lt = top * (0.45 + 0.85 * vnoise3(vec3(way.x * 1.6 + seed, way.y * 1.6, uClock * 2.2)));
    float big = bigOf(i);
    if (big > 0.0) {
      // (1 toward the camera, -1 behind: the front is the way it is seen, whichever way it faces)
      vec2 cam = normalize(cameraPosition.xz - P.xz); float front = dot(way, cam), n = lt / top;
      float side = 1.0 - smoothstep(-0.05, 0.55, front);
      lt = mix(lt, P.w * mix(0.14 + 0.26 * n, 0.3 + 0.52 * n, side), big);
      sheath *= mix(1.0, smoothstep(rad * 0.45, rad * 0.8, r) * mix(1.0, 0.75, smoothstep(0.3, 0.7, y / P.w)), big);
    }
    float rise = 1.0 - y / max(lt, 0.1);
    body = sheath * (0.45 + 0.6 * rise) * smoothstep(-0.1, 0.25, rise) * mix(0.75, 1.1, k) - 0.42 + 0.12 * fl;
  }
  // noise climbing fast through the gas (a body's flames are small and quick), stretched upward, bent by a slower noise
  vec3 q = vec3(o * 2.8, y * 1.1 - uClock * 4.0) + vec3(seed * 1.7, seed * 2.3, 0.0);
  q.xy += (vec2(vnoise3(q * 0.5 + 3.1), vnoise3(q * 0.5 + 7.7)) - 0.5) * 1.3;
  float d = body + (fbm3Over(q, 0.5 - body / 2.0) - 0.5) * 2.0;
  if (d <= 0.0) return vec2(0.0, 1.0);
  // orange to red: only the thickest low core goes yellow (a body's fire white-hot read as a cream pill)
  float heat = 1.0 - clamp(d * 1.3, 0.0, 1.0) + 0.28 * clamp(y / top, 0.0, 1.0) + 0.12;
  return vec2(d, heat);
}
void main() {
  vec3 c, h; boxOf(vI, c, h);
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro);
  float tIn = boxEntry(ro, rd, c - h, c + h), tOut = length(vWorld - ro);
  tOut = min(tOut, sceneDist(rd));
  if (tOut <= tIn) discard;
  float dt = (tOut - tIn) / ${STEPS}.0;
  float t = tIn + dt * marchJitter();
  vec3 col = vec3(0.0); float acc = 0.0;
  for (int s = 0; s < ${STEPS}; s++) {
    vec2 g = gas(ro + rd * t, vI);
    if (g.x > 0.0) {
      // thin gas fades out rather than darkening (on the patch the dark is the char; round a body it was a muddy veil)
      // and the coolest tips fade out red rather than going brown
      float a = (1.0 - exp(-g.x * 14.0 * dt)) * smoothstep(0.03, 0.3, g.x) * (1.0 - smoothstep(0.62, 0.9, g.y));
      col += (1.0 - acc) * a * gasRamp(min(g.y, 0.68));
      acc += (1.0 - acc) * a;
      if (acc > 0.98) break;
    }
    t += dt;
  }
  if (acc < 0.004) discard;
  fxColor = vec4(col, acc);
}`;

/** The burning bodies' gas: one instanced draw of a box per burning body (BodyStatuses packs them first). */
export class BodyBurn {
  readonly mesh: THREE.Mesh;
  private geo: THREE.InstancedBufferGeometry;

  /** `bodies`: what burns are bodies, and the big ones among them keep their chest and head clear. */
  constructor(max: number, uniforms: Record<string, THREE.IUniform>, bodies = false) {
    this.geo = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry(2, 2, 2) as unknown as THREE.InstancedBufferGeometry);
    this.geo.instanceCount = 0;
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uBodies: { value: bodies ? 1 : 0 }, ...FX_U, ...NOISE_U }, vertexShader: VERT(max), fragmentShader: FRAG(max), side: THREE.BackSide }));
    m.depthTest = false;   // the march stops at the world's depth itself
    this.mesh = new THREE.Mesh(this.geo, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.name = 'statuses.burn';   // ?fxoff= (view3d/fx-off.ts)
  }

  /** How many bodies (the first n in the uniform arrays) burn. */
  set count(n: number) { this.geo.instanceCount = n; this.mesh.visible = n > 0; }

  dispose(): void { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
