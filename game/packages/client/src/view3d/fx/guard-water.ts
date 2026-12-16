/**
 * The Tide guard's water (why: design/2026-12-15-guards-redo): a firefighter's fog curtain. A gold nozzle (wizard-arms.ts)
 * throws a wide cone of pressurised spray forward, as a fog nozzle on its widest pattern does to shield the crew behind
 * it: glassy and dense at the nozzle, thinning into a translucent umbrella of spray, streaked by the fingers of water
 * the nozzle's ring throws, and breaking into mist at its rim. It is the Water spray's sheet (water-sheet.ts) laid round
 * a cone: the same colours, flow carried with the water, streaks, glints, holes and torn front. Carried, the nozzle only
 * dribbles a narrow cone; raised, the cone opens wide in a few frames. A hit (guards.ts sets `uHit`) throws a bulge out
 * through the spray. guards.ts adds the droplets thrown off the rim and falling.
 */
import * as THREE from 'three';
import { HASH, NOISE } from './glsl';
import { premulMaterial } from './particles';
import { fxTime } from '../../art/model-pose';

/** Seconds water takes from the nozzle to the rim. */
const TRAVEL = 0.22;
/** The cone's half-angle (rad) and length (m), carried and raised. */
const HALF = [0.14, 0.92], LEN = [0.28, 0.72];

/** The cone's shape for `open` (0 carried .. 1 raised); guards.ts throws the droplets off the same rim. */
export function fogShape(open: number): { half: number; len: number } {
  return { half: HALF[0] + (HALF[1] - HALF[0]) * open, len: LEN[0] + (LEN[1] - LEN[0]) * open };
}

const VERT = /* glsl */ `
${HASH}
${NOISE}
uniform float uTime, uOpen;
uniform vec4 uHit;    // unused, unused, age (s, <0 none), strength
out vec3 vWp, vN; out float vS, vA, vEmit;
void main() {
  // position.x 0..1 round the cone, position.y 0..1 from the nozzle to the rim
  float a = position.x * 6.2831853, s = position.y;
  float ha = mix(${HALF[0].toFixed(3)}, ${HALF[1].toFixed(3)}, uOpen), len = mix(${LEN[0].toFixed(3)}, ${LEN[1].toFixed(3)}, uOpen);
  float emit = uTime - ${TRAVEL.toFixed(3)} * s;
  vec2 dir = vec2(cos(a), sin(a));
  // the rim ripples with noise carried out with the water; an umbrella's rim curls back a little and sags
  float n = vnoise3(vec3(dir * 2.5, emit * 6.0));
  float r = 0.035 + s * len * tan(ha) * (1.0 + 0.08 * (n - 0.5) * s);
  float z = 0.02 + s * len * (1.0 - 0.15 * s * uOpen);
  if (uHit.z >= 0.0 && uHit.z < 0.6) {
    float front = 0.15 + uHit.z * 2.4;
    z += uHit.w * 0.09 * exp(-abs(s - front) / 0.1) * exp(-uHit.z * 4.0);
  }
  vec3 p = vec3(dir * r, z);
  p.y -= 0.1 * s * s * uOpen;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWp = wp.xyz; vS = s; vA = a; vEmit = emit;
  vN = normalize(mat3(modelMatrix) * vec3(dir * cos(ha), -sin(ha)));
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAG = /* glsl */ `
${HASH}
${NOISE}
uniform float uTime, uOpen;
in vec3 vWp, vN; in float vS, vA, vEmit;
out vec4 fxColor;
void main() {
  // every pattern is carried with the water (fixed in its emission time) and runs out along it: round the cone by angle
  // (on the unit circle, so no seam), along it by emission time
  vec2 d = vec2(cos(vA), sin(vA));
  float f1 = vnoise3(vec3(d * 4.0, vEmit * 9.0));
  float f2 = vnoise3(vec3(d * 9.0 + 3.0, vEmit * 18.0));
  float flow = 0.65 * f1 + 0.35 * f2;
  // the Water spray's colours: deep blue glassy water at the nozzle, light blue spray going white as it thins to mist
  vec3 c = mix(vec3(0.22, 0.6, 0.78), vec3(0.42, 0.78, 0.9), smoothstep(0.3, 0.75, flow));
  float root = 1.0 - smoothstep(0.04, 0.3, vS);
  c = mix(c, vec3(0.05, 0.32, 0.66), root * 0.8);
  // the fingers the nozzle's ring throws: fine radial streaks of white water, broken now and then
  float band = vnoise3(vec3(d * 22.0, vEmit * 3.0 + 31.0));
  float brk = vnoise3(vec3(d * 7.0, vEmit * 20.0 + 47.0));
  float streak = smoothstep(0.7, 0.78, band) * smoothstep(0.45, 0.65, brk) * smoothstep(0.08, 0.3, vS);
  // the rim breaks up into mist
  float mist = smoothstep(0.55, 1.0, vS + 0.25 * (f2 - 0.5));
  c = mix(c, vec3(0.9, 0.97, 1.0), clamp(streak * 0.85 + mist * 0.7, 0.0, 1.0));
  float glint = smoothstep(0.8, 0.9, vnoise3(vec3(d * 30.0, vEmit * 7.0 + 59.0))) * smoothstep(0.5, 0.7, brk);
  c = mix(c, vec3(1.5, 1.6, 1.65), glint * 0.7 * smoothstep(0.1, 0.4, vS));
  // dense at the nozzle, a translucent umbrella beyond, thicker where seen edge-on (more water along the view)
  vec3 V = normalize(cameraPosition - vWp);
  float edgeOn = pow(1.0 - abs(dot(normalize(vN), V)), 2.0);
  float alpha = mix(0.85, 0.3, smoothstep(0.04, 0.55, vS)) * mix(0.75, 1.7, edgeOn);
  alpha = mix(alpha, 0.9, streak * 0.7);
  // holes where the floor shows through, more toward the rim, never at the nozzle
  float holeN = vnoise3(vec3(d * 8.0, vEmit * 11.0 + uTime * 1.5 + 83.0)) * 0.7 + f2 * 0.3;
  float holeAmt = smoothstep(0.2, 0.95, vS) * 0.5;
  alpha *= mix(1.0, smoothstep(holeAmt - 0.05, holeAmt + 0.15, holeN + streak * 0.3), smoothstep(0.1, 0.3, vS));
  // the torn rim: the last part comes apart in feathered patches of mist
  float tear = vnoise3(vec3(d * 12.0, vEmit * 16.0 + 71.0)) * 0.7 + f2 * 0.3;
  float rim = 1.0 - smoothstep(0.0, 0.3, 1.0 - vS);
  float front = smoothstep(rim * 0.8, rim * 0.8 + 0.15, tear) * (1.0 - smoothstep(0.93, 1.0, vS));
  // the start at the nozzle's mouth, softened so it doesn't cut a hard ring
  float m = front * smoothstep(0.0, 0.05, vS);
  float a = min(0.95, alpha) * m * mix(0.55, 1.0, uOpen);
  if (a <= 0.002) discard;
  fxColor = vec4(c * a, a);
}`;

/** A grid x 0..1 round the cone, y 0..1 out along it; the vertex shader places it. */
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
  // the box the body's dresser reads as the guard's size and face (model-pose.ts carriers: the first two half axes the
  // face, the last its normal): the raised cone's mouth-sized face, thin along +Z, as the old panes were
  g.boundingBox = new THREE.Box3(new THREE.Vector3(-0.43, -0.43, 0), new THREE.Vector3(0.43, 0.43, 0.04));
  return g;
}

/** The fog cone from the nozzle's mouth at the mesh's origin, opening along +Z. guards.ts sets uOpen and uHit. */
export function guardWater(): THREE.Mesh {
  const m = premulMaterial(new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthWrite: false,
    uniforms: { uTime: fxTime, uOpen: { value: 0 }, uHit: { value: new THREE.Vector4(0, 0, -1, 0) } },
    vertexShader: VERT, fragmentShader: FRAG,
  }));
  m.name = 'guard water';
  m.userData.guardGlass = true;   // guards.ts sets its uHit as on the glass
  const mesh = new THREE.Mesh(grid(64, 28), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}
