/**
 * Added elements on a conjured weapon or guard: the thing keeps its own material, and each added element glows from
 * inside it, in its cracks, in the veins of its leaf or in the depth of its glass. Arcane is the exception: one clear
 * rune cut in the face, in a place the cracks leave free. why: design/2026-12-26-added-elements-glow-from-inside
 *
 * One number says what a prop carries (packInlay), so it travels in a pose. `INLAY_GLSL` is the look, shared by the solid
 * props (model-pose.ts litLook) and the glass ones (view3d/fx/guard-glass.ts); a prop's own numbers are its `InlaySpec`.
 */
import * as THREE from 'three';
import { HASH, NOISE } from '../view3d/fx/glsl';
import { addedEls, ARCANE } from './infuse';

/** How many elements glow at once besides the rune: more than anybody can add with five runes, once the cancels are in. */
const LODES = 3;
/** What a prop carries, as one number: four bits an element (its id), and the rune's bit over them. */
export function packInlay(lead: number, extras: readonly number[]): number {
  const els = addedEls(lead, extras);
  return els.filter((id) => id !== ARCANE).slice(0, LODES).reduce((n, id, k) => n | (id << (4 * k)), els.includes(ARCANE) ? 1 << (4 * LODES) : 0);
}

/** How the light sits in a prop: in cracks through its stone or ice, in wisps inside its glass, in the veins its picture already has, or all along its rim. */
const KIND = { cracks: 0, wisps: 1, veins: 2, rim: 3 } as const;
type Vec = readonly [number, number, number];
export interface InlaySpec {
  kind: number;
  /** Cells per model unit: the cracks' and wisps' size on this prop. */
  cells: number;
  /** The middle of the part that bears them (model space; the origin by default). Two or three elements share it out along `along`, over `span`. */
  mid?: [number, number, number]; along: [number, number, number]; span: number;
  /** Where the rune is cut on the front and on the back: the flattest place there (model space), the way it faces, and its radius. */
  rune?: { r: number; front: readonly [Vec, Vec]; back: readonly [Vec, Vec] };
  /** Bound with a root, which holds the light back. */
  bound?: boolean;
  /** Only this end of the prop bears elements: the part where dot(p, dir) is over `from` (a blade, not its hilt). */
  end?: { dir: [number, number, number]; from: number };
  /** The wizard's guard rather than its weapon: which of the wizard's two numbers it reads. */
  guard?: boolean;
}

/** The element-bearing parts, by object name (wizard-arms.glb and the wizard's own guards). */
const PARTS: readonly [RegExp, InlaySpec][] = [
  [/^maul boulder/, { kind: KIND.cracks, cells: 6.2, bound: true, mid: [0, 0.27, 0], along: [1, 0.35, 0], span: 0.46, rune: { r: 0.1, front: [[0.135, 0.395, 0.085], [0.1, 0.75, 0.6]], back: [[-0.14, 0.249, -0.14], [-0.3, -0.02, -0.94]] } }],
  [/^bow limb 1/, { kind: KIND.cracks, cells: 7, mid: [0, 0.33, 0], along: [0.3, 1, 0], span: 0.3, rune: { r: 0.062, front: [[-0.083, 0.314, 0.069], [0, 0, 1]], back: [[-0.083, 0.314, -0.07], [0, 0, -1]] } }],
  [/^bow limb -1/, { kind: KIND.cracks, cells: 7, mid: [0, -0.33, 0], along: [0.3, 1, 0], span: 0.3, rune: { r: 0.062, front: [[-0.083, -0.314, 0.069], [0, 0, 1]], back: [[-0.083, -0.314, -0.07], [0, 0, -1]] } }],
  [/^focus orb/, { kind: KIND.wisps, cells: 5, along: [1, 0.4, 0.3], span: 0.4 }],
  [/^trident prongs/, { kind: KIND.cracks, cells: 7, mid: [-0.28, 0, 0], along: [1, 0, 0], span: 0.4 }],
  [/^spear/, { kind: KIND.cracks, cells: 8, mid: [-0.35, 0, 0], along: [1, 0, 0], span: 0.3, end: { dir: [-1, 0, 0], from: 0.2 } }],
  [/^sword/, { kind: KIND.cracks, cells: 7, mid: [0, 0.16, 0], along: [0, 1, 0], span: 0.6, end: { dir: [0, 1, 0], from: -0.14 } }],
  [/^bulwark core/, { kind: KIND.cracks, cells: 3.6, along: [0.5, 1, 0], span: 0.8, rune: { r: 0.145, front: [[-0.03, 0.14, 0.1], [0, 0.06, 1]], back: [[0.049, 0.034, -0.136], [0, 0, -1]] }, guard: true }],
  [/^spike core/, { kind: KIND.cracks, cells: 4.2, along: [0.5, 1, 0], span: 0.8, rune: { r: 0.14, front: [[0.03, 0.067, 0.1], [0.1, 0, 1]], back: [[0.136, 0.057, -0.134], [0, -0.07, -1]] }, guard: true }],
  [/^rime core/, { kind: KIND.cracks, cells: 4, along: [1, 0.4, 0], span: 0.8, guard: true }],
  [/^ember/, { kind: KIND.cracks, cells: 4, along: [1, 0.4, 0], span: 0.8, guard: true }],
  [/^prism/, { kind: KIND.rim, cells: 3.6, along: [1, 0.3, 0], span: 0.7, guard: true }],
  [/^(spark prong|tide nozzle)/, { kind: KIND.rim, cells: 7, along: [1, 0, 0], span: 0.6, guard: true }],
  [/^leaf core/, { kind: KIND.veins, cells: 4, along: [1, 0.25, 0], span: 0.8, guard: true }],
];
export const inlaySpec = (names: readonly string[]): InlaySpec | undefined => PARTS.find(([re]) => names.some((n) => re.test(n)))?.[1];

/** The uniforms of one prop's copy: `code` is the wizard's shared number (packInlay). */
export function inlayUniforms(spec: InlaySpec, code: { value: number }): Record<string, { value: unknown }> {
  const end = spec.end;
  return {
    inlCode: code,
    inlCells: { value: spec.cells },
    inlBound: { value: spec.bound ? 1 : 0 },
    inlAlong: { value: new THREE.Vector4(...new THREE.Vector3(...spec.along).normalize(), spec.span) },
    inlRune: { value: [spec.rune?.front, spec.rune?.back].map((s) => new THREE.Vector4(...(s?.[0] ?? [0, 0, 0]), spec.rune?.r ?? 0)) },
    inlRuneDir: { value: [spec.rune?.front, spec.rune?.back].map((s) => new THREE.Vector3(...(s?.[1] ?? [0, 0, 1])).normalize()) },
    inlMid: { value: new THREE.Vector3(...(spec.mid ?? [0, 0, 0])) },
    inlEnd: { value: end ? new THREE.Vector4(...end.dir, end.from) : new THREE.Vector4(0, 0, 0, -1) },
  };
}
/** The shader variant a prop needs: its own program, so that no other body pays for it. */
export const inlayDefines = (spec: InlaySpec): Record<string, string> => ({ INLAY: String(spec.kind) });

/**
 * `inlay(p, n, eye, paint, t)`: p the model-space point, n its model-space normal, eye the way from it to the camera
 * (model space, unit), paint the surface's own colour (sRGB). It fills `inlLight` (added light, linear) and `inlStain`
 * (what the element does to the stone round it: rgb, and how much).
 */
export const INLAY_GLSL = /* glsl */ `
#ifdef INLAY
${HASH}
${NOISE}
uniform int inlCode; uniform float inlCells, inlBound; uniform vec3 inlMid; uniform vec4 inlAlong, inlRune[2], inlEnd; uniform vec3 inlRuneDir[2];
vec3 inlLight; vec4 inlStain; float inlRim = 1.0;   // inlRim: how much of a rim this is (KIND.rim), where only part of a surface is one
// three numbers for the price of one: Direct3D compiles each call anew. why: code/2026-12-22-shader-wait
vec3 inlHash3(vec3 c) { uvec3 q = uvec3(ivec3(c) + 32768); return vec3(fxPcg4(uvec4(q.x) ^ (uvec4(0u, 1u, 2u, 3u) + fxPcg(q.y ^ fxPcg(q.z)))).xyz) / 4294967296.0; }
// how far p is from the nearest crack along a surface facing n (cells), and how squarely the crack cuts that surface: one
// that runs along it would open into a wide blot
vec2 inlCrack(vec3 p, vec3 n) {
  vec3 c = floor(p), f = p - c, near = vec3(0.0);
  float d1 = 9.0; vec2 edge = vec2(9.0, 0.0);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z)), r = g + inlHash3(c + g) - f; float d = dot(r, r);
    if (d < d1) { d1 = d; near = r; }
  }
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z)), r = g + inlHash3(c + g) - f, w = r - near;
    if (dot(w, w) < 1.0e-4) continue;
    w = normalize(w);
    float square = length(cross(w, n)), d = dot(0.5 * (near + r), w) / max(0.2, square);
    if (d < edge.x) edge = vec2(d, square);
  }
  return edge;
}
// one element's light: core 0..1 in the crack itself, halo 0..1 round it, q the point in cells
void inlGlow(int el, float core, float halo, vec3 q, float t, out vec3 light, out vec4 stain) {
  float slow = vnoise3(q * 0.9 + vec3(0.0, -t * 0.55, t * 0.2)), quick = vnoise3(q * 2.3 + vec3(t * 0.5, -t * 1.7, 0.0));
  if (el == 8) {        // fire: molten in the crack, its heat creeping out into the stone
    float heat = 0.55 + 0.9 * slow;
    light = core * mix(vec3(1.5, 0.1, 0.0), vec3(1.9, 0.72, 0.03), smoothstep(0.5, 0.95, core * (0.55 + 0.7 * quick))) * heat + halo * halo * vec3(0.85, 0.035, 0.0) * heat;
    stain = vec4(0.42, 0.07, 0.03, 0.7 * halo);
  } else if (el == 1) { // water: a stream running through it, its light broken by ripples
    float run = smoothstep(0.42, 0.78, quick);
    light = core * mix(vec3(0.0, 0.2, 1.0), vec3(0.25, 0.95, 1.5), run) + halo * halo * vec3(0.0, 0.07, 0.34);
    stain = vec4(0.12, 0.22, 0.34, 0.6 * halo);
  } else if (el == 4) { // cold: frost grown out of the crack over the stone
    float rime = smoothstep(0.35, 0.75, halo + 0.6 * (vnoise3(q * 6.0) - 0.5));
    light = core * vec3(0.2, 0.75, 1.0) * (0.75 + 0.5 * slow) + rime * vec3(0.04, 0.14, 0.2);
    stain = vec4(0.86, 0.97, 1.0, 0.85 * rime);
  } else if (el == 10) { // ice: hard and clear, a glint running along it
    light = core * (vec3(0.03, 0.4, 1.0) + vec3(1.1, 1.3, 1.4) * smoothstep(0.7, 0.86, quick)) + halo * halo * vec3(0.02, 0.2, 0.42);
    stain = vec4(0.45, 0.75, 0.95, 0.5 * halo);
  } else if (el == 5) { // lightning: it jumps from crack to crack, a white thread in violet
    float beat = floor(t * 9.0), at = vnoise3(q * 0.8 + vec3(beat * 3.7, beat * 1.9, 0.0)), on = 0.5 + 1.4 * smoothstep(0.5, 0.72, at) * (1.0 - 0.6 * fract(t * 9.0));
    light = (pow(core, 3.0) * vec3(1.1, 1.0, 1.6) + core * vec3(0.3, 0.12, 1.4) + halo * halo * vec3(0.13, 0.04, 0.55)) * on;
    stain = vec4(0.25, 0.2, 0.42, 0.45 * halo);
  } else if (el == 11) { // steam: a pale breath rising out of it
    float puff = smoothstep(0.25, 0.8, slow);
    light = core * vec3(1.15, 1.2, 1.25) * (0.5 + 0.8 * puff) + halo * vec3(0.3, 0.31, 0.32) * puff;
    stain = vec4(0.8, 0.82, 0.84, 0.35 * halo * puff);
  } else {              // earth: ochre, dim beside fire: the ore's own colour more than a light
    light = core * mix(vec3(0.16, 0.08, 0.01), vec3(0.5, 0.3, 0.05), quick) * (0.6 + 0.6 * slow);
    stain = vec4(0.36, 0.23, 0.1, 0.9 * halo);
  }
}
float inlLine(float d, float w, float px) { return smoothstep(w + px, max(0.0, w - px), abs(d)); }
// Arcane's rune: an eye in a ringed seal, the ring of marks turning slowly. m in radii; x the drawn line, y the cut floor
vec2 inlSeal(vec2 m, float t) {
  float r = length(m), px = max(0.02, 0.8 * fwidth(r)), a = atan(m.y, m.x) + t * 0.12;
  float line = max(inlLine(r - 0.92, 0.045, px), 0.8 * inlLine(r - 0.56, 0.025, px));
  float k = 16.0 * a / 6.2831853, tick = abs(fract(k) - 0.5), big = step(0.5, fract(floor(k) * 0.5));
  line = max(line, smoothstep(0.075 + px, 0.075 - px, (0.5 - tick) * 0.39 * r) * step(r, 0.84) * step(mix(0.72, 0.64, big), r));
  float d = abs(m.x) * 1.15 + abs(m.y);
  line = max(line, max(inlLine(d - 0.44, 0.05, px), smoothstep(0.17 + px, 0.17 - px, d)));
  return vec2(line, smoothstep(1.0, 0.93, r));
}
void inlay(vec3 p, vec3 n, vec3 eye, vec3 paint, float t) {
  inlLight = vec3(0.0); inlStain = vec4(0.0);
  if (inlCode == 0) return;
  float keep = smoothstep(-0.03, 0.05, dot(p, inlEnd.xyz) - inlEnd.w);
#if INLAY == 0
  // the root that binds the hammer's stone is no stone: it holds the light back
  keep *= 1.0 - inlBound * smoothstep(0.3, 0.42, paint.r - paint.b) * (1.0 - smoothstep(0.52, 0.62, paint.g)) * step(0.4, paint.r);
#endif
  // the rune, cut in the face of the prop, and its clear place among the cracks
  float free = 1.0;
  if (inlCode >= 4096 && inlRune[0].w > 0.0) {
    // it lies on one plane in the face, seen down the sightline, so that a lump or a step in the stone never breaks it
    int side = dot(eye, inlRuneDir[0]) > dot(eye, inlRuneDir[1]) ? 0 : 1;
    vec3 dir = inlRuneDir[side], o = p - inlRune[side].xyz; float R = inlRune[side].w, deep = dot(o, dir), tilt = dot(eye, dir);
    o -= eye * deep / max(tilt, 0.2);
    vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), dir));
    vec2 m = vec2(dot(o, across), dot(o, cross(dir, across))) / R;
    float faces = smoothstep(0.22, 0.45, tilt) * smoothstep(0.95, 0.7, abs(deep) / R), r = length(m);
    faces *= keep;
    vec2 seal = inlSeal(m, t) * faces;
    float beat = 0.86 + 0.14 * sin(t * 2.1);
    inlLight += seal.x * vec3(1.9, 0.3, 1.25) * beat + seal.y * vec3(0.3, 0.005, 0.16) * beat + faces * vec3(0.4, 0.0, 0.2) * exp(-max(0.0, r - 0.95) * 5.0) * step(0.95, r);
    inlStain = vec4(0.4, 0.03, 0.27, 0.85 * seal.y);
    free = smoothstep(1.02, 1.3, r + 2.0 * (1.0 - faces));
  }
  int el0 = inlCode & 15, el1 = (inlCode >> 4) & 15, el2 = (inlCode >> 8) & 15;
  if (el0 == 0) return;
  vec3 q = p * inlCells;
  float core = 0.0, halo = 0.0;
#if INLAY == 0
  // cracks through the stone: some wide, some closed up, wandering a little so that they aren't cut with a ruler
  vec3 bend = vec3(vnoise3(q * 2.1), vnoise3(q * 2.1 + 19.0), vnoise3(q * 2.1 + 43.0)) - 0.5;
  vec2 crack = inlCrack(q + 0.42 * bend, n);
  float d = crack.x, wide = smoothstep(0.15, 0.4, crack.y) * smoothstep(0.3, 0.6, vnoise3(q * 0.75 + 5.0)), px = fwidth(d) * 0.7;
  float even = inlCells * 0.26, w = (0.01 + 0.06 * wide) * even;   // (as wide on a small prop as on a big one)
  core = smoothstep(w + px, w * 0.35 - px, d) * (0.12 + 0.88 * wide);
  halo = exp(-d / ((0.07 + 0.13 * wide) * even)) * wide;

#elif INLAY == 1
  // wisps held in the glass: threads at four depths behind the surface, so they swim as it turns
  for (int k = 0; k < 4; k++) {
    vec3 s = q - eye * (0.3 + 0.5 * float(k)) + vec3(0.0, 0.0, 11.0 * float(k));
    float f = abs(vnoise3(s + vec3(t * 0.12, -t * 0.3, 0.0)) + 0.18 * (vnoise3(s * 2.6 - t * 0.35) - 0.5) - 0.5);
    float far = 0.35 + 0.2 * float(k);
    core = max(core, smoothstep(0.045, 0.012, f) * far); halo = max(halo, exp(-f * 13.0) * far);
  }
#elif INLAY == 3
  // the whole rim alight, uneven, the light travelling along it
  float lick = vnoise3(q + vec3(t * 0.5, -t * 0.9, 0.0));
  core = mix(0.3, 1.0, smoothstep(0.3, 0.72, lick)) * smoothstep(0.35, 0.95, inlRim); halo = inlRim;
#else
  // the veins its own picture has (paler and yellower than the leaf), light rising through them
  float vein = smoothstep(0.76, 0.97, paint.r / max(0.05, paint.g)) * smoothstep(0.42, 0.7, paint.g);
  float sap = 0.55 + 0.6 * smoothstep(0.35, 0.7, vnoise3(vec3(q.x, q.y - t * 1.1, q.z)));
  core = vein * sap; halo = max(vein, 0.3 * smoothstep(0.62, 0.8, paint.r / max(0.05, paint.g)));
#endif
  core *= free * keep; halo *= free * keep;
  // two elements share the prop between them, three in thirds, along a line that wavers
  int n0 = el1 == 0 ? 1 : el2 == 0 ? 2 : 3;
  float s = (dot(p - inlMid, inlAlong.xyz) / inlAlong.w + 0.5 + 0.22 * (vnoise3(q * 0.8 + 31.0) - 0.5)) * float(n0);
#if INLAY == 2
  // on the leaf each blade is one element's: they fan out from the stalk
  s = 1.5 + atan(p.x, max(0.05, p.y + 0.5)) / 0.45;
#endif
  int pick = clamp(int(floor(s)), 0, n0 - 1), el = pick == 0 ? el0 : pick == 1 ? el1 : el2;
  vec3 light; vec4 stain;
  inlGlow(el, core, halo, q, t, light, stain);
  inlLight += light;
  inlStain = mix(inlStain, vec4(stain.rgb, max(inlStain.a, stain.a)), step(inlStain.a, stain.a));
}
#endif
`;
