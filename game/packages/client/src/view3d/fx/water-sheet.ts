/**
 * The Water spray's body as one continuous sheet of water (round water-5: the designer, twice, "It still reads a bit
 * like gas"; Codex's critique, docs/reference/spell-critiques/2026-11-29-codex-water-spray.md: the smoke-sheet puffs
 * were the root problem, "opaque, overlapping cauliflower puffs", and the fix is a continuous translucent water surface
 * with the foam kept to sparse breakup at the bulb).
 *
 * A grid (along the stream, across it) placed in the vertex shader on the spray's own head (aimAt, sprayAt, fanW): each
 * row is where water that left the hands `travel` seconds ago now is, on the aim it left with, so a sweep bends it like
 * a hose; across, it fills the raindrop and bulges up in the middle (a rounded stream, not a flat ribbon), falls a
 * little along its length, and ripples with noise carried along by the water. The fragment shader is a translucent teal
 * body, thicker in the middle, streaked by flow noise running outward, with small directional highlights from the sun
 * on the rippled surface (white kept to a small share), its edges and tip torn by noise.
 *
 * Stateless: a pure function of the spray's uniforms, so frozen frames and rollback draw it exactly.
 */
import * as THREE from 'three';
import { HASH, NOISE } from './glsl';
import { premulMaterial } from './particles';
import { FX_U } from './stage';

/** Rows along the stream and columns across it. */
const NU = 128, NV = 28;
/** Seconds water takes to reach the far end (the puffs' life, so the sheet and the foam travel together). */
export const SHEET_TRAVEL = 0.72;

const VERT = (head: string) => /* glsl */ `
${HASH}
${NOISE}
${head}
uniform float uTime, uEnd;
out vec3 vWp; out float vS; out float vV; out float vEmit; out float vFrontGap; out float vBackGap;
// how far out water that left the hands age (0..1 of the travel) ago is: the foam puffs' own curve (PUFF_WATER)
float reachAt(float age) { return 0.04 + 0.96 * (1.0 - pow(1.0 - clamp(age, 0.0, 1.0), 1.2)); }
// how long ago the water s of the way out left the hands (that curve inverted)
float travelAge(float s) { return 1.0 - pow(clamp((1.0 - s) / 0.96, 0.0, 1.0), 1.0 / 1.2); }
void main() {
  // the stretch of stream that exists: its head runs out on the foam's curve after the press (Codex, iteration 1: the
  // sheet and the foam reached different places at 0.3 s); after release its tail leaves the hands on the same curve
  float T = ${SHEET_TRAVEL.toFixed(3)};
  // the front keeps its own travel after a release (Codex, iteration 2: an early release made it jump to full length)
  float hi = reachAt(uTime / T);
  float lo = uEnd > 1e8 ? 0.04 : reachAt((uTime - uEnd) / T);
  if (hi - lo < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }   // nothing left of it (never a reversed strip)
  float s = mix(lo, hi, position.x);
  vFrontGap = hi - s; vBackGap = s - lo;
  float v = position.y * 2.0 - 1.0;
  float a = travelAge(s), ago = T * a;
  vec4 A = aimAt(ago);
  float W = fanW(A, s);
  float emit = uTime - ago;
  // the front rounded inside the raindrop: the last stretch narrows to a round end
  // (Codex, iteration 3: the front at 0.3 s still read as a straight trimmed face: a longer cap, and the tail rounded too)
  float capLength = min(0.16, 0.5 * max(hi - lo, 0.001));
  float q = clamp((hi - s) / max(capLength, 0.001), 0.0, 1.0);
  float frontRound = sqrt(max(0.0, q * (2.0 - q)));
  float qb = lo > 0.045 ? clamp((s - lo) / max(capLength, 0.001), 0.0, 1.0) : 1.0;
  frontRound *= sqrt(max(0.0, qb * (2.0 - qb)));
  // a rounded stream: the middle bulges up, a little more as it spreads
  float bulge = sqrt(max(0.0, 1.0 - v * v)) * min(0.32, 0.08 + W * 0.35);
  // waves carried with the water (Codex): ridges across the stream at a phase set by when the water left the hands
  float envelope = (1.0 - v * v) * smoothstep(0.04, 0.25, s);
  float n = vnoise3(vec3(emit * 22.0, v * 3.5, 1.0));
  float phase = emit * 27.0 + v * 1.3 + 1.7 * n;
  float rip = (0.025 * sin(6.2831853 * phase) + 0.025 * (n - 0.5)) * envelope;
  vec3 p = sprayAt(A, s, v * uHalf * 0.92 * frontRound, 0.0, axisH(s) - 0.45 * a * a + bulge + rip);
  vWp = p; vS = s; vV = v; vEmit = emit;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */ `
${HASH}
${NOISE}
uniform float uTime, uOn;
in vec3 vWp; in float vS; in float vV; in float vEmit; in float vFrontGap; in float vBackGap;
out vec4 fxColor;
void main() {
  // a parcel of water keeps its emission time: higher frequency along the travel, broader across the stream (Codex)
  float f1 = vnoise3(vec3(vEmit * 22.0, vV * 3.5, 1.0));
  float f2 = vnoise3(vec3(vEmit * 49.0, vV * 8.0, 7.0));
  float flow = 0.65 * f1 + 0.35 * f2;
  // broken, curved wave crests carried with the flow
  // irregular narrow ridges, interrupted along their length (Codex, iteration 2: no periodic sine bands)
  float ridgeNoise = vnoise3(vec3(vEmit * 43.0 + 1.4 * f1, vV * 5.5, 19.0));
  float ridgeDistance = abs(ridgeNoise - 0.52);
  float aa = max(fwidth(ridgeNoise), 0.005);
  float crest = (1.0 - smoothstep(0.025, 0.070 + aa, ridgeDistance)) * smoothstep(0.40, 0.65, f2);
  float thick = max(0.0, 1.0 - vV * vV);
  float body = smoothstep(0.25, 0.75, flow);
  // broad white water churned inside it, carried with the water: a blue throat at the hands, broken white downstream
  // (Codex, iteration 3: smaller white breakup with more blue between, so the bulb reads less as slush)
  float churnNoise = vnoise3(vec3(vEmit * 68.0, vV * 13.0 + 0.7 * f1, 13.0));
  float churn = smoothstep(0.49, 0.65, churnNoise);
  float downstream = smoothstep(0.12, 0.55, vS);
  float foam = downstream * clamp(0.62 * churn + 0.30 * crest, 0.0, 1.0);
  vec3 c = mix(vec3(0.18, 0.53, 0.68), vec3(0.43, 0.78, 0.89), body);
  c = mix(c, vec3(0.88, 0.97, 1.00), foam);
  // narrow interrupted glints running along the flow: water rushing away from the hands
  float filament = vnoise3(vec3(vEmit * 12.0, vV * 42.0 + 0.65 * f1, 31.0));
  float interruption = vnoise3(vec3(vEmit * 65.0, vV * 11.0, 47.0));
  float streak = smoothstep(0.64, 0.77, filament) * smoothstep(0.43, 0.64, interruption);
  streak *= smoothstep(0.06, 0.25, vS) * (1.0 - smoothstep(0.78, 1.0, abs(vV)));
  c = mix(c, vec3(0.91, 0.99, 1.0), streak * 0.38);
  // dense in the middle (the floor hard to follow through it), translucent toward the sides
  float alpha = mix(0.38, 0.91, smoothstep(0.0, 0.75, thick));
  alpha *= mix(0.92, 1.0, body);
  alpha = mix(alpha, 0.97, foam * thick);
  // torn edges; a rounded, irregular front and a fading tail, from where they actually are
  float edge = 1.0 - smoothstep(0.62 + 0.3 * f1, 1.0, abs(vV));
  float front = smoothstep(0.0, 0.03 + 0.05 * f2, vFrontGap);
  float back = smoothstep(0.0, 0.03 + 0.04 * f1, vBackGap);
  float m = edge * front * back;
  if (m <= 0.001) discard;
  float a = alpha * m * uOn;
  fxColor = vec4(c * a, a);
}`;

/** The sheet's grid: x 0..1 along the stream, y 0..1 across it (the vertex shader places every point). */
function sheetGrid(): THREE.BufferGeometry {
  const pos = new Float32Array((NU + 1) * (NV + 1) * 3), idx: number[] = [];
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { const k = (i * (NV + 1) + j) * 3; pos[k] = i / NU; pos[k + 1] = j / NV; }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
    const a = i * (NV + 1) + j, b = a + 1, c = a + NV + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** The kit's sun direction (dust-mesh.ts's). */
const SUN = new THREE.Vector3(-30, 40, 22).normalize();

export class WaterSheet {
  readonly mesh: THREE.Mesh;
  readonly uOn = { value: 1 };
  private geo = sheetGrid();
  private mat: THREE.ShaderMaterial;

  /** `head` is the spray's GLSL head; `shared` its uniforms (uTime, uEnd, uHalf, uNoz, uAim...). */
  constructor(head: string, shared: Record<string, THREE.IUniform>, seed: number) {
    this.mat = premulMaterial(new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.DoubleSide,
      uniforms: { ...FX_U, ...shared, uSeed: { value: seed }, uOn: this.uOn, uSun: { value: SUN } },
      vertexShader: VERT(head), fragmentShader: FRAG,
    }));
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
    this.mesh.name = 'spray.water.sheet';
  }

  dispose(): void { this.geo.dispose(); this.mat.dispose(); }
}
