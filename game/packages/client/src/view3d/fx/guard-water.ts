/**
 * The Tide guard's curtain (why: design/2026-12-15-guards-redo): the Water spray's own sheet (water-sheet.ts
 * WATER_SHEET_FRAG, its teal body, flow streaks, glints, holes and foam) poured down from the guard's bar instead of out
 * of the hands. The water leaves the bar as the spray's glassy rope and whitens and tears into foam at the foot, the
 * patterns carried down with it. A hit (guards.ts sets `uHit`) throws a ripple out across it from the point.
 */
import * as THREE from 'three';
import { HASH, NOISE } from './glsl';
import { premulMaterial } from './particles';
import { SHEET_K, WATER_SHEET_FRAG } from './water-sheet';
import { fxTime } from '../../art/model-pose';

/** Seconds water takes to fall from the bar to the foot. */
const FALL = 0.55;

const VERT = /* glsl */ `
${HASH}
${NOISE}
uniform float uTime;
uniform vec2 uSize;   // across, down (m)
uniform vec4 uHit;    // across 0..1, down 0..1, age (s, <0 none), strength
out vec3 vWp; out float vS; out float vV; out float vEmit; out float vFrontGap; out float vBackGap; out float vRel;
void main() {
  // position.x 0..1 across, position.y 0..1 down from the bar
  float v = position.x * 2.0 - 1.0, s = position.y;
  // water falls faster as it goes (s is where it is, the share of FALL it took to get there under gravity)
  float ago = ${FALL.toFixed(3)} * sqrt(s);
  float emit = uTime - ago;
  // a rounded sheet bowing out in the middle, rippling with noise carried down with the water, narrowing a little
  float n = vnoise3(vec3(emit * 9.0, v * 3.5, 1.0));
  float bow = sqrt(max(0.0, 1.0 - v * v)) * 0.035 * (0.4 + s);
  float rip = (0.012 * sin(6.2831853 * (emit * 7.0 + v * 1.3 + 1.7 * n)) + 0.012 * (n - 0.5)) * (1.0 - v * v) * s;
  float push = 0.0;
  if (uHit.z >= 0.0 && uHit.z < 0.8) {
    float d = distance(vec2(position.x, s), uHit.xy), front = uHit.z * 2.2;
    push = uHit.w * 0.06 * exp(-abs(d - front) / 0.06) * exp(-uHit.z * 4.0);
  }
  float x = v * 0.5 * uSize.x * (1.0 - 0.08 * s);
  vec3 p = vec3(x, -s * uSize.y, bow + rip + push);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWp = wp.xyz; vS = s; vV = v; vEmit = emit;
  vFrontGap = 1.0 - s; vBackGap = s + 0.05; vRel = 0.0;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

/** A grid x 0..1 across, y 0..1 down; the vertex shader places it. */
function grid(nu: number, nv: number): THREE.BufferGeometry {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3), idx: number[] = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const k = (i * (nv + 1) + j) * 3; pos[k] = i / nu; pos[k + 1] = j / nv; }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  // the vertex shader moves it off its 0..1 square: a generous box so it is never culled
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);
  return g;
}

/** The curtain hanging from the bar's middle: `w` across, `h` down (m), its top at the mesh's origin. */
export function guardWater(w: number, h: number): THREE.Mesh {
  const m = premulMaterial(new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthWrite: false,
    uniforms: {
      ...SHEET_K.u,
      // its own values for a few of the spray's knobs: a hanging sheet has no pressure from the hands, so less white and
      // a deeper blue body (the spray's whiteness is its speed)
      uKCore: { value: 0.85 }, uKPress: { value: 0.15 }, uKRoot: { value: 0.35 }, uKFoam: { value: 0.45 }, uKStreak: { value: 0.3 },
      uTime: fxTime, uOn: { value: 1 }, uEnd: { value: 1e9 },
      uSize: { value: new THREE.Vector2(w, h) }, uHit: { value: new THREE.Vector4(0, 0, -1, 0) },
    },
    vertexShader: VERT, fragmentShader: WATER_SHEET_FRAG,
  }));
  m.name = 'guard water';
  m.userData.guardGlass = true;   // guards.ts sets its uHit as on the glass
  const mesh = new THREE.Mesh(grid(24, 40), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}
