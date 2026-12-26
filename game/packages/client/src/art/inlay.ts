/**
 * Added elements on a conjured weapon or guard: the thing keeps its shape, and each added element breaks out of its own
 * share of it: Fire chars the stone and melts it, Cold freezes it over, Arcane turns it to violet crystal. What comes off
 * the surface (flames, mist, bolts) is view3d/fx/added.ts. why: design/2026-12-26-added-elements-glow-from-inside
 *
 * One number says what a prop carries (packInlay), so it travels in a pose. `INLAY_GLSL` is the look, shared by the solid
 * props (model-pose.ts litLook) and the glass ones (view3d/fx/guard-glass.ts); a prop's own numbers are its `InlaySpec`.
 */
import * as THREE from 'three';
import { HASH, NOISE_TEX } from '../view3d/fx/glsl';
import { NOISE_U, SIZE } from '../view3d/fx/noise-tex';
import { addedEls } from './infuse';

/** How many elements show at once: more than anybody can add with five runes, once the cancels are in. */
const LODES = 4;
/** What a prop carries, as one number: four bits an element (its id). */
export const packInlay = (lead: number, extras: readonly number[]): number =>
  addedEls(lead, extras).slice(0, LODES).reduce((n, id, k) => n | (id << (4 * k)), 0);
/** The elements in such a number, in the order in which they share the prop out. */
export const inlayEls = (code: number): number[] => Array.from({ length: LODES }, (_, k) => (code >> (4 * k)) & 15).filter((id) => id > 0);

/** How the light sits in a prop: in cracks through its stone or ice, in wisps inside its glass, in the veins its picture already has, or all along its rim. */
const KIND = { cracks: 0, wisps: 1, veins: 2, rim: 3 } as const;
export interface InlaySpec {
  kind: number;
  /** Cells per model unit: the cracks' and wisps' size on this prop. */
  cells: number;
  /** The middle of the part that bears them (model space; the origin by default). Two or more elements share it out along `along`, over `span`. */
  mid?: [number, number, number]; along: [number, number, number]; span: number;
  /** Bound with a root, which holds the light back. */
  bound?: boolean;
  /** Only this end of the prop bears elements: the part where dot(p, dir) is over `from` (a blade, not its hilt). */
  end?: { dir: [number, number, number]; from: number };
  /** The wizard's guard rather than its weapon: which of the wizard's two numbers it reads. */
  guard?: boolean;
  /** Two or more elements share it by blade, fanned out from the stalk, not along a line (INLAY 2's own rule, below). */
  fan?: boolean;
}

/** The element-bearing parts, by object name (wizard-arms.glb and the wizard's own guards). */
const PARTS: readonly [RegExp, InlaySpec][] = [
  [/^maul boulder/, { kind: KIND.cracks, cells: 6.2, bound: true, mid: [0, 0.27, 0], along: [1, 0.35, 0], span: 0.46 }],
  [/^bow limb 1/, { kind: KIND.cracks, cells: 7, mid: [0, 0.33, 0], along: [0.3, 1, 0], span: 0.3 }],
  [/^bow limb -1/, { kind: KIND.cracks, cells: 7, mid: [0, -0.33, 0], along: [0.3, 1, 0], span: 0.3 }],
  [/^focus orb/, { kind: KIND.wisps, cells: 5, along: [1, 0.4, 0.3], span: 0.4 }],
  [/^trident prongs/, { kind: KIND.cracks, cells: 7, mid: [-0.28, 0, 0], along: [1, 0, 0], span: 0.4 }],
  [/^spear/, { kind: KIND.cracks, cells: 8, mid: [-0.35, 0, 0], along: [1, 0, 0], span: 0.3, end: { dir: [-1, 0, 0], from: 0.2 } }],
  [/^sword/, { kind: KIND.cracks, cells: 7, mid: [0, 0.16, 0], along: [0, 1, 0], span: 0.6, end: { dir: [0, 1, 0], from: -0.14 } }],
  [/^bulwark core/, { kind: KIND.cracks, cells: 3.6, along: [0.5, 1, 0], span: 0.8, guard: true }],
  [/^spike core/, { kind: KIND.cracks, cells: 4.2, along: [0.5, 1, 0], span: 0.8, guard: true }],
  [/^rime core/, { kind: KIND.cracks, cells: 4, along: [1, 0.4, 0], span: 0.8, guard: true }],
  [/^ember/, { kind: KIND.cracks, cells: 4, along: [1, 0.4, 0], span: 0.8, guard: true }],
  [/^prism/, { kind: KIND.rim, cells: 3.6, along: [1, 0.3, 0], span: 0.7, guard: true }],
  [/^(spark prong|tide nozzle)/, { kind: KIND.rim, cells: 7, along: [1, 0, 0], span: 0.6, guard: true }],
  [/^leaf core/, { fan: true, kind: KIND.veins, cells: 4, along: [1, 0.25, 0], span: 0.8, guard: true }],
];
export const inlaySpec = (names: readonly string[]): InlaySpec | undefined => PARTS.find(([re]) => names.some((n) => re.test(n)))?.[1];

/** The uniforms of one prop's copy: `code` is the wizard's shared number (packInlay). */
export function inlayUniforms(spec: InlaySpec, code: { value: number }): Record<string, { value: unknown }> {
  const end = spec.end;
  return {
    ...NOISE_U, inlCode: code,
    inlCells: { value: spec.cells },
    inlBound: { value: spec.bound ? 1 : 0 },
    inlAlong: { value: new THREE.Vector4(...new THREE.Vector3(...spec.along).normalize(), spec.span) },
    inlMid: { value: new THREE.Vector3(...(spec.mid ?? [0, 0, 0])) },
    inlEnd: { value: end ? new THREE.Vector4(...end.dir, end.from) : new THREE.Vector4(0, 0, 0, -1) },
  };
}
/** The shader variant a prop needs: its own program, so that no other body pays for it. */
export const inlayDefines = (spec: InlaySpec): Record<string, string> => ({ INLAY: String(spec.kind) });

/**
 * `inlay(p, n, eye, paint, t)`: p the model-space point, n its model-space normal, eye the way from it to the camera
 * (model space, unit), paint the surface's own colour (sRGB). It fills `inlLight` (added light, linear) and `inlStain`
 * (what the element makes of the material: rgb, and how much).
 */
export const INLAY_GLSL = /* glsl */ `
#ifdef INLAY
${HASH}
${NOISE_TEX}
uniform int inlCode; uniform float inlCells, inlBound; uniform vec3 inlMid; uniform vec4 inlAlong, inlEnd;
vec3 inlLight; vec4 inlStain; float inlRim = 1.0;   // inlRim: how much of a rim this is (KIND.rim), where only part of a surface is one
// three numbers a cell, read rather than worked out: Direct3D unrolls the loops below and compiles each call anew. why: code/2026-12-22-shader-wait
float inlCell(ivec3 c) { return texelFetch(uNoise3, c & ${SIZE - 1}, 0).r; }
vec3 inlHash3(vec3 c) { ivec3 q = ivec3(c); return vec3(inlCell(q), inlCell(q + ivec3(17, 5, 29)), inlCell(q + ivec3(41, 23, 11))); }
// how far p is from the nearest crack along a surface facing n (cells), how squarely the crack cuts that surface (one that
// runs along it would open into a wide blot), and a number for the piece p is in
vec3 inlCrack(vec3 p, vec3 n) {
  vec3 c = floor(p), f = p - c, near = vec3(0.0), who = vec3(0.0);
  float d1 = 9.0; vec2 edge = vec2(9.0, 0.0);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z)), h = inlHash3(c + g), r = g + h - f; float d = dot(r, r);
    if (d < d1) { d1 = d; near = r; who = h; }
  }
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z)), r = g + inlHash3(c + g) - f, w = r - near;
    if (dot(w, w) < 1.0e-4) continue;
    w = normalize(w);
    float square = length(cross(w, n)), d = dot(0.5 * (near + r), w) / max(0.2, square);
    if (d < edge.x) edge = vec2(d, square);
  }
  return vec3(edge, who.x);
}
// one element's share of the surface. core 0..1 where it breaks through, halo 0..1 round that, all over 0..1 how much of
// the material between is its too; piece a number a piece, q the point in cells
void inlGlow(int el, float core, float halo, float all, float piece, vec3 q, float t, out vec3 light, out vec4 stain) {
  float slow = vnoise3(q * 0.9 + vec3(0.0, -t * 0.55, t * 0.2)), quick = vnoise3(q * 2.3 + vec3(t * 0.5, -t * 1.7, 0.0));
  if (el == 8) {        // fire: molten stone under a black crust
    float heat = clamp(core * (0.12 + 0.75 * slow) + 0.7 * (quick - 0.5) * core, 0.0, 1.0);
    vec3 melt = mix(vec3(0.75, 0.03, 0.0), vec3(1.7, 0.3, 0.008), smoothstep(0.1, 0.45, heat));
    melt = mix(melt, vec3(2.6, 1.15, 0.08), smoothstep(0.5, 0.85, heat));
    light = core * melt + halo * halo * vec3(0.6, 0.03, 0.0) * (0.5 + slow);
    stain = vec4(mix(vec3(0.17, 0.085, 0.075), vec3(0.42, 0.06, 0.02), halo), max(0.82 * all, halo));
  } else if (el == 1) { // water: a sheet of it running over the surface, broken into white where it is quick
    float ripple = abs(vnoise3(q * vec3(2.0, 0.8, 2.0) + vec3(0.0, t * 2.6, 0.0)) - 0.5) * 2.0, foam = smoothstep(0.2, 0.04, ripple);
    light = max(all, core) * (vec3(0.0, 0.05, 0.22) + foam * vec3(0.3, 0.65, 0.85) * (0.45 + 0.8 * quick)) + core * vec3(0.0, 0.22, 0.6);
    stain = vec4(mix(vec3(0.08, 0.32, 0.62), vec3(0.8, 0.95, 1.0), 0.5 * foam), 0.8 * max(all, halo));
  } else if (el == 4) { // cold: frost grown thick over it, blue ice where it is split
    float rime = smoothstep(0.2, 0.5, all * (0.45 + 0.9 * vnoise3(q * 1.3)) + 0.5 * (vnoise3(q * 7.0) - 0.5));
    light = core * vec3(0.02, 0.35, 0.75) * (0.6 + 0.6 * slow) + rime * (1.0 - core) * vec3(0.05, 0.12, 0.16);
    stain = vec4(mix(vec3(0.9, 0.97, 1.0), vec3(0.2, 0.6, 0.95), core), 0.92 * max(rime, core));
  } else if (el == 10) { // ice: the stone itself turned clear, each piece catching the light its own way
    light = all * vec3(0.0, 0.1, 0.24) * (0.4 + piece) + core * vec3(0.7, 1.05, 1.25) + smoothstep(0.74, 0.88, quick) * all * vec3(0.7, 0.9, 1.0);
    stain = vec4(mix(vec3(0.12, 0.45, 0.8), vec3(0.6, 0.88, 1.0), piece), 0.88 * max(all, halo));
  } else if (el == 6) { // arcane: turned to violet crystal, light travelling through it piece by piece
    float beat = smoothstep(0.55, 1.0, sin(t * 1.7 + piece * 25.0) * 0.5 + 0.5);
    light = all * mix(vec3(0.08, 0.0, 0.2), vec3(0.4, 0.01, 0.5), piece * piece) * (0.6 + 1.3 * beat) + core * vec3(1.7, 0.3, 1.7) * (0.6 + 0.6 * slow) + halo * halo * vec3(0.35, 0.0, 0.42);
    stain = vec4(mix(vec3(0.28, 0.02, 0.5), vec3(0.8, 0.12, 0.85), piece), 0.92 * max(all, halo));
  } else if (el == 5) { // lightning: it jumps from crack to crack, white in violet, over stone gone dark
    float beat = floor(t * 9.0), at = vnoise3(q * 0.8 + vec3(beat * 3.7, beat * 1.9, 0.0)), on = 0.55 + 1.7 * smoothstep(0.45, 0.7, at) * (1.0 - 0.6 * fract(t * 9.0));
    light = (pow(core, 3.0) * vec3(1.6, 1.4, 2.4) + core * vec3(0.4, 0.14, 1.9) + halo * halo * vec3(0.2, 0.07, 0.8)) * on;
    stain = vec4(mix(vec3(0.12, 0.11, 0.27), vec3(0.3, 0.24, 0.72), halo), 0.78 * max(all, halo));
  } else if (el == 11) { // steam: scalded pale, the heat white in its cracks
    float puff = smoothstep(0.25, 0.8, slow);
    light = core * vec3(1.2, 1.15, 1.1) * (0.5 + 0.8 * puff) + all * vec3(0.1, 0.1, 0.1) * puff;
    stain = vec4(mix(vec3(0.3, 0.33, 0.37), vec3(0.9), puff * halo), 0.55 * max(all, halo));
  } else {              // earth: plates of stone over it, ore in the joints
    light = core * mix(vec3(0.16, 0.08, 0.01), vec3(0.6, 0.35, 0.05), quick);
    stain = vec4(mix(vec3(0.34, 0.24, 0.16), vec3(0.56, 0.43, 0.3), piece), 0.92 * max(all, halo));
  }
}
void inlay(vec3 p, vec3 n, vec3 eye, vec3 paint, float t) {
  inlLight = vec3(0.0); inlStain = vec4(0.0);
  if (inlCode == 0) return;
  float keep = smoothstep(-0.03, 0.05, dot(p, inlEnd.xyz) - inlEnd.w);
#if INLAY == 0
  // the root that binds the hammer's stone is no stone: it holds the element back
  keep *= 1.0 - inlBound * smoothstep(0.3, 0.42, paint.r - paint.b) * (1.0 - smoothstep(0.52, 0.62, paint.g)) * step(0.4, paint.r);
#endif
  int els[4] = int[4](inlCode & 15, (inlCode >> 4) & 15, (inlCode >> 8) & 15, (inlCode >> 12) & 15);
  vec3 q = p * inlCells;
  float core = 0.0, halo = 0.0, all = 1.0, piece = 0.5;
#if INLAY == 0
  // the material split in pieces, some of the splits wide open, wandering a little so that they aren't cut with a ruler
  vec3 bend = vec3(vnoise3(q * 2.1), vnoise3(q * 2.1 + 19.0), vnoise3(q * 2.1 + 43.0)) - 0.5;
  vec3 crack = inlCrack(q + 0.42 * bend, n);
  float d = crack.x, wide = smoothstep(0.15, 0.4, crack.y) * smoothstep(0.38, 0.7, vnoise3(q * 0.6 + 5.0)), px = fwidth(d) * 0.7;
  float even = inlCells * 0.26, w = (0.025 + 0.34 * wide) * even;   // (as wide on a small prop as on a big one)
  core = smoothstep(w + px, w * 0.25 - px, d);
  halo = exp(-d / ((0.08 + 0.3 * wide) * even));
  piece = crack.z;
#elif INLAY == 1
  // held in the glass at four depths behind the surface, so it swims as it turns
  for (int k = 0; k < 4; k++) {
    vec3 s = q - eye * (0.3 + 0.5 * float(k)) + vec3(0.0, 0.0, 11.0 * float(k));
    float f = abs(vnoise3(s + vec3(t * 0.12, -t * 0.3, 0.0)) + 0.18 * (vnoise3(s * 2.6 - t * 0.35) - 0.5) - 0.5);
    float far = 0.4 + 0.2 * float(k);
    core = max(core, smoothstep(0.09, 0.015, f) * far); halo = max(halo, exp(-f * 9.0) * far);
  }
  all = 0.55; piece = vnoise3(q * 1.5);
#elif INLAY == 3
  // the whole rim alight, uneven, the light travelling along it
  float lick = vnoise3(q + vec3(t * 0.5, -t * 0.9, 0.0));
  core = mix(0.45, 1.0, smoothstep(0.3, 0.72, lick)) * smoothstep(0.35, 0.95, inlRim); halo = inlRim; all = inlRim; piece = lick;
#else
  // up the veins its own picture has (paler and yellower than the leaf), and out over the leaf from them
  float vein = smoothstep(0.76, 0.97, paint.r / max(0.05, paint.g)) * smoothstep(0.42, 0.7, paint.g);
  float sap = 0.55 + 0.6 * smoothstep(0.35, 0.7, vnoise3(vec3(q.x, q.y - t * 1.1, q.z)));
  core = vein * sap; piece = vnoise3(q * 1.7 + 9.0);
  all = smoothstep(0.42, 0.6, piece + 0.25 * vein); halo = max(vein, 0.6 * all);
#endif
  core *= keep; halo *= keep; all *= keep;
  // two elements share the prop between them, more in as many shares, along a line that wavers
  int n0 = els[1] == 0 ? 1 : els[2] == 0 ? 2 : els[3] == 0 ? 3 : 4;
  float s = (dot(p - inlMid, inlAlong.xyz) / inlAlong.w + 0.5 + 0.16 * (vnoise3(q * 0.8 + 31.0) - 0.5)) * float(n0);
#if INLAY == 2
  // on the leaf each blade is one element's: they fan out from the stalk
  s = 1.5 + atan(p.x, max(0.05, p.y + 0.5)) / 0.45;
#endif
  inlGlow(els[clamp(int(floor(s)), 0, n0 - 1)], core, halo, all, piece, q, t, inlLight, inlStain);
}
#endif
`;
