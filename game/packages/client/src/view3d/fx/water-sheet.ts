/**
 * The Water spray's body as one continuous sheet of water (round water-5: the designer, twice, "It still reads a bit
 * like gas"; Codex's critique, docs/reference/spell-critiques/2026-11-29-codex-water-spray.md: the smoke-sheet puffs
 * were the root problem, "opaque, overlapping cauliflower puffs", and the fix is a continuous translucent water surface
 * with the foam kept to sparse breakup at the bulb).
 *
 * A grid (along the stream, across it) placed in the vertex shader on the spray's own head (aimAt, sprayAt, fanW): each
 * row is where water that left the hands `travel` seconds ago now is, on the aim it left with, so a sweep bends it like
 * a hose; across, each column is a strand of water flying straight out at its own angle (jetAt, fire.ts: the core's
 * ray is the longest, so the core outruns the edges and the strands' ends make the raindrop), it and bulges up in the middle (a rounded stream, not a flat ribbon), falls a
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
import { knobUniforms } from './knobs3d';

/** The sheet's knobs (knobs3d.ts): each default is the literal it replaced, so the defaults draw the look as it was. */
const K = knobUniforms('3d.spray.water.sheet', {
  uKWidth: [0.92, { min: 0.3, max: 1.6, help: 'the sheet\'s width, of the spray\'s half-width' }],
  uKBulge: [1, { min: 0, max: 3, help: 'how much the middle bulges up (a rounded stream)' }],
  uKRipple: [1, { min: 0, max: 4, help: 'ripples carried along the surface' }],
  uKFall: [12, { min: 0, max: 40, help: 'how fast what is left drops after a release' }],
  uKCore: [0.55, { min: 0, max: 1, help: 'the deep blue core from the hands' }],
  uKPress: [0.8, { min: 0, max: 1.5, help: 'the narrow bright pressure line from the hands' }],
  uKStreak: [0.35, { min: 0, max: 1, help: 'white streaks along the flow' }],
  uKFoam: [1, { min: 0, max: 2, help: 'foam clumps building toward the front' }],
  uKGlint: [0.6, { min: 0, max: 1.5, help: 'short bright glints along the flow' }],
  uKEdgeAlpha: [0.35, { min: 0, max: 1, help: 'opacity at the sides' }],
  uKMidAlpha: [0.9, { min: 0, max: 1, help: 'opacity in the middle' }],
  uKHoles: [1, { min: 0, max: 2.5, help: 'moving holes where the floor shows through' }],
  // the start at the hands (all three independent reviews: "the pressure is at the wrong end", faintest at the hands; the
  // user: the start of the jet has issues): the water leaves the hands through a narrow throat as a dense glassy rope
  uKThroat: [0.7, { min: 0.1, max: 1, help: 'the width where the water leaves the hands, of the full width (1: the old start)' }],
  uKRoot: [1, { min: 0, max: 1.5, help: 'a dense glassy rope of water at the hands, breaking up as it goes (0: the old start)' }],
});

/** Rows along the stream and columns across it. */
const NU = 128, NV = 28;
/** Seconds water takes to reach the far end (the puffs' life, so the sheet and the foam travel together). */
export const SHEET_TRAVEL = 0.72;

const VERT = (head: string) => /* glsl */ `
${HASH}
${NOISE}
${head}
${K.glsl}
uniform float uTime, uEnd;
out vec3 vWp; out float vS; out float vV; out float vEmit; out float vFrontGap; out float vBackGap; out float vRel;
// how far out water that left the hands age (0..1 of the travel) ago is: the foam puffs' own curve (PUFF_WATER)
float reachAt(float age) { return 0.04 + 0.96 * (1.0 - pow(1.0 - clamp(age, 0.0, 1.0), 1.2)); }
// how long ago the water s of the way out left the hands (that curve inverted)
float travelAge(float s) { return 1.0 - pow(clamp((1.0 - s) / 0.96, 0.0, 1.0), 1.0 / 1.2); }
void main() {
  float T = ${SHEET_TRAVEL.toFixed(3)} / uKSpeed;
  // the front keeps its own travel; after a release the tail leaves the hands on the same curve
  float hi = reachAt(uTime / T);
  // while it's held the sheet starts at the nozzle itself (it started 4 % out, leaving a gap at the hands)
  float lo = uEnd > 1e8 ? 0.0 : reachAt((uTime - uEnd) / T);
  if (hi - lo < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }   // nothing left of it (never a reversed strip)
  float s = mix(lo, hi, position.x);
  vFrontGap = hi - s; vBackGap = s - lo;
  float v = position.y * 2.0 - 1.0;
  float a = travelAge(s), ago = T * a;
  vec4 A = aimAt(ago);
  float W = fanW(A, s);
  float emit = uTime - ago;
  // the round end only where the stream is still growing; at full reach the front breaks up instead (FRAG)
  float capLength = min(0.16, 0.5 * max(hi - lo, 0.001));
  float q = clamp((hi - s) / max(capLength, 0.001), 0.0, 1.0);
  float grow = 1.0 - smoothstep(0.85, 0.98, hi);
  float frontRound = mix(1.0, sqrt(max(0.0, q * (2.0 - q))), grow);
  float qb = lo > 0.045 ? clamp((s - lo) / max(capLength, 0.001), 0.0, 1.0) : 1.0;
  frontRound *= sqrt(max(0.0, qb * (2.0 - qb)));
  // straight water needs no rounding: every strand ends at the same share of its own ray, so its ends already make the
  // drop's round front (and, after a release, a round back)
  frontRound = mix(frontRound, 1.0, uKStraight);
  // the throat: narrow where the water leaves the hands, opening out over the first third; while it's held the back is
  // rounded into the hands instead of the straight cut it was
  float throat = mix(uKThroat, 1.0, smoothstep(0.03, 0.32, s));
  if (lo <= 0.045) throat *= mix(0.35, 1.0, sqrt(clamp((s - lo) / 0.035, 0.0, 1.0)));
  frontRound *= throat;
  // a rounded stream: the middle bulges up, a little more as it spreads
  float bulge = sqrt(max(0.0, 1.0 - v * v)) * min(0.32, 0.08 + W * 0.35) * uKBulge
    * throat;   // as narrow as the throat: a full bulge on the narrow neck stood taller than wide and folded (a serrated edge)
  float envelope = (1.0 - v * v) * smoothstep(0.04, 0.25, s);
  float n = vnoise3(vec3(emit * 22.0, v * 3.5, 1.0));
  float phase = emit * 27.0 + v * 1.3 + 1.7 * n;
  float rip = (0.025 * sin(6.2831853 * phase) + 0.025 * (n - 0.5)) * envelope * uKRipple;
  // once released, what's left of the stream loses its push and falls to the floor (the independent review: "When a water
  // stream is cut off, the last of it should fall short, scatter and splash", not slide on as a slab)
  // (the drop knob, 0 by default: the water left in the air flies on and ends like the front instead)
  float rel = (uEnd > 1e8 ? 0.0 : max(0.0, uTime - uEnd)) * uKDrop;
  float h = axisH(s) - 0.45 * a * a + bulge + rip - uKFall * rel * rel;
  vec3 p = jetAt(A, s, v * uHalf * uKWidth * frontRound * (1.0 + 0.6 * rel), 0.0, max(h, 0.03));
  vWp = p; vS = s; vV = v; vEmit = emit; vRel = rel;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */ `
${HASH}
${NOISE}
${K.glsl}
uniform float uTime, uOn, uEnd;
in vec3 vWp; in float vS; in float vV; in float vEmit; in float vFrontGap; in float vBackGap; in float vRel;
out vec4 fxColor;
void main() {
  // Every pattern is carried with the water (fixed in its emission time) and stretched ALONG the flow: low frequency in
  // vEmit (along), high in vV (across). (The independent review: the blotches read as crushed ice because nothing ran
  // along the flow.)
  float f1 = vnoise3(vec3(vEmit * 9.0, vV * 6.0, 1.0));
  float f2 = vnoise3(vec3(vEmit * 18.0, vV * 14.0, 7.0));
  float flow = 0.65 * f1 + 0.35 * f2;
  float thick = max(0.0, 1.0 - vV * vV);
  // colour range: a deep saturated blue core from the hands (blue, not the white jet of round water-2), lighter blue toward
  // the sides, white only on foam and highlights
  float core = exp(-vV * vV * 7.0) * (1.0 - smoothstep(0.2, 0.85, vS));
  vec3 c = mix(vec3(0.22, 0.6, 0.78), vec3(0.42, 0.78, 0.9), smoothstep(0.3, 0.75, flow));
  c = mix(c, vec3(0.04, 0.28, 0.62), core * uKCore);
  // the pressure core (second independent review: "a bright, tight core leaving the hand that breaks up into froth"):
  // a narrow bright line from the hands, broken up by the flow noise as it goes
  float press = exp(-vV * vV * 40.0) * (1.0 - smoothstep(0.05, 0.4, vS)) * smoothstep(0.3, 0.6, f2 + 0.4 * (1.0 - vS / 0.4));
  c = mix(c, vec3(1.25, 1.45, 1.55), press * uKPress);
  // the root: a dense glassy rope of water at the hands, lit like a tube (pale on top, deep saturated blue at its sides, a
  // bright highlight running along it, flickering with the flow), giving way to the churn below as it travels
  float root = (1.0 - smoothstep(0.03, 0.34, vS)) * clamp(uKRoot, 0.0, 1.5);
  float hlx = vV + 0.28 + 0.08 * (f1 - 0.5);
  vec3 rootC = mix(vec3(0.5, 0.84, 0.97), vec3(0.03, 0.3, 0.66), smoothstep(0.15, 0.95, abs(vV)));
  rootC = mix(rootC, vec3(1.45, 1.6, 1.65), exp(-hlx * hlx * 55.0) * smoothstep(0.25, 0.6, f2 + 0.25));
  c = mix(c, rootC, min(root, 1.0));
  // streaks: long thin bands of white water along the flow, broken now and then, more of them downstream
  // (the even parallel streaks read as drawn-on lines: second review) a few faint flow lines kept, broken up
  float band = vnoise3(vec3(vEmit * 5.0, vV * 30.0 + 0.8 * f1, 31.0));
  float brk = vnoise3(vec3(vEmit * 26.0, vV * 9.0, 47.0));
  float streak = smoothstep(0.7, 0.78, band) * smoothstep(0.55, 0.72, brk) * smoothstep(0.1, 0.4, vS) * uKStreak;
  // foam: the stream whitening as it travels, breaking up toward the front
  // foam as clumps (two scales, fBm-like, a little longer along the flow), building from mid-way to the front
  float clump = vnoise3(vec3(vEmit * 8.0, vV * 6.0 + f1, 13.0)) * 0.6 + vnoise3(vec3(vEmit * 20.0, vV * 15.0, 17.0)) * 0.4;
  float tipZone = smoothstep(0.3, 0.95, vS);
  float churn = smoothstep(0.62 - 0.22 * tipZone, 0.74 - 0.18 * tipZone, clump);
  float foam = clamp(streak + churn * tipZone * uKFoam, 0.0, 1.0);
  c = mix(c, vec3(0.9, 0.97, 1.0), foam);
  // glints: short bright highlights along the flow
  float glint = smoothstep(0.8, 0.9, vnoise3(vec3(vEmit * 7.0, vV * 40.0, 59.0))) * smoothstep(0.5, 0.7, brk);
  c = mix(c, vec3(1.5, 1.6, 1.65), glint * uKGlint * smoothstep(0.08, 0.3, vS));
  // dense in the middle, translucent at the sides
  float alpha = mix(uKEdgeAlpha, uKMidAlpha, smoothstep(0.0, 0.75, thick));
  alpha = mix(alpha, 0.95, foam * thick);
  alpha = mix(alpha, 0.97, min(root, 1.0) * (1.0 - smoothstep(0.7, 1.0, abs(vV))));
  // holes (second review: "Real spray... is mostly holes"): moving noise opening gaps where the floor shows through, more
  // at the edges and toward the front, never in the dense core near the hands
  float holeN = vnoise3(vec3(vEmit * 11.0, vV * 9.0, uTime * 1.5 + 83.0)) * 0.7 + f2 * 0.3;
  float holeAmt = (smoothstep(0.15, 0.9, vS) * 0.45 + smoothstep(0.35, 1.0, abs(vV)) * 0.35) * uKHoles;
  alpha *= mix(1.0, smoothstep(holeAmt - 0.05, holeAmt + 0.12, holeN + foam * 0.3), smoothstep(0.08, 0.25, vS));
  // the front dissolves: past the last fifth of what exists, the water breaks into foamy patches and mist that thin away
  // (the review: "Real spray... comes apart at the far end: feathered edges, mist, foam bits flying ahead")
  float near = 1.0 - smoothstep(0.0, 0.22, vFrontGap);
  float tear = vnoise3(vec3(vEmit * 16.0, vV * 10.0, 71.0)) * 0.7 + f2 * 0.3;
  float front = smoothstep(near * 0.85, near * 0.85 + 0.12, tear) * smoothstep(0.0, 0.02, vFrontGap);
  c = mix(c, vec3(0.92, 0.98, 1.0), near * 0.6 * (1.0 - smoothstep(0.0, 0.1, vRel)));
  // after a release: no white (it read as snow or confetti), the water darkening as it drops
  // after a release it scatters as it falls: more and more of it torn away
  float scatter = smoothstep(vRel * 2.2, vRel * 2.2 + 0.15, tear + 0.1) * (1.0 - smoothstep(0.12, 0.3, vRel));
  c = mix(c, vec3(0.1, 0.35, 0.5), smoothstep(0.0, 0.15, vRel) * 0.6);
  // torn sides, a fading tail
  float edge = 1.0 - smoothstep(0.6 + 0.3 * f1, 1.0, abs(vV));
  edge = mix(edge, 1.0 - smoothstep(0.82, 1.0, abs(vV)), min(root, 1.0));   // the rope's sides clean, not torn
  // a short fade at the hands while it's held (the long one hid the root), the torn tail after a release
  // (after a release the tail tears raggedly, as the front breaks up: a clean short fade there read as a hard arc)
  bool released = uEnd < 1e8 && uTime > uEnd;
  float back = released ? smoothstep(0.0, 0.03 + 0.12 * tear, vBackGap) * smoothstep(0.0, 0.004, vBackGap)
                        : smoothstep(0.0, 0.012, vBackGap);
  float m = edge * front * back * scatter;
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
      uniforms: { ...FX_U, ...shared, uSeed: { value: seed }, uOn: this.uOn, uSun: { value: SUN }, ...K.u },
      vertexShader: VERT(head), fragmentShader: FRAG,
    }));
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
    this.mesh.name = 'spray.water.sheet';
  }

  dispose(): void { this.geo.dispose(); this.mat.dispose(); }
}
