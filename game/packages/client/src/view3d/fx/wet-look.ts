/**
 * The look of wet and frozen ground, shared by the standing water (wet-ground.ts) and the floor a splash leaves damp
 * (water.ts). It doesn't lay a colour on the floor: it reads the ground as it was just drawn (FX_U.uScene) and gives it
 * back wetter, so it works on whatever is there: stone goes darker and richer, its joints (what is darker than the
 * ground round it) fill first, grass darkens and only glints, snow (world/snow.ts) sinks to slush, and ice is a thin
 * clear sheet with the ground showing through.
 *
 * `groundLook(wp, water, ice, damp, frost, rain)`: each 0 to 1, smooth over the ground, the edge of water and ice where
 * they pass a half; `frost` how far the white has crept in over the ice, `rain` how hard drops land. Premultiplied, as
 * a decal is: what the ground loses goes in alpha and only what it gains in rgb, so two of these over each other add up
 * and the smoothed edges of bodies standing in it stay clean.
 * why: code/2026-12-24-wet-ground-reads-the-ground
 */
import * as THREE from 'three';
import { NOISE_GLSL } from '../../world/drift-shade';
import { SNOW_GLSL, SNOW_U } from '../../world/snow';
import { sceneX, sceneZ } from '../scene-map';
import { FX_U } from './stage';
import { knobUniforms } from './knobs3d';

const K = knobUniforms('3d.ground.wet', {
  uKDark: [0.4, { min: 0.2, max: 1, help: 'what is left of the ground\'s light where it is damp' }],
  uKDeep: [0.27, { min: 0.1, max: 1, help: 'what is left of the ground\'s light under the deepest water' }],
  uKSky: [1, { min: 0, max: 3, help: 'how strongly the water shows the sky' }],
  uKRim: [1, { min: 0, max: 3, help: 'the bright line along the water\'s edge' }],
  uKRing: [1, { min: 0, max: 3, help: 'the rings where drops land' }],
  uKFrost: [1, { min: 0, max: 2, help: 'how white the frost on ice is' }],
});

const toScene = { value: new THREE.Vector2() };
/** The uniforms groundLook reads, to spread into a material's. */
export const WET_LOOK_U = { uScene: FX_U.uScene, uRes: FX_U.uRes, uGraded: FX_U.uGraded, uToScene: toScene, ...SNOW_U, ...K.u };
/** The room's place in the scene may have changed: called each frame by whoever draws with the look. */
export function placeWetLook(): void { toScene.value.set(sceneX(0), sceneZ(0)); }

/** Needs HASH and NOISE (a decal has them) and `uClock`; call `wlSetup(wp.xz)` first thing in decal(). */
export const WET_LOOK = /* glsl */ `
uniform sampler2D uScene; uniform vec2 uRes, uToScene; uniform float uGraded;
${K.glsl}
${NOISE_GLSL}
${SNOW_GLSL}
const vec3 WL_Y = vec3(0.3, 0.59, 0.11);
mat2 wlToPx;   // u over the ground to pixels
// before any return in decal(): past one, a pixel's neighbours may have stopped and the slopes mean nothing
void wlSetup(vec2 xz) {
  mat2 J = mat2(dFdx(xz), dFdy(xz)); float det = determinant(J);
  wlToPx = abs(det) < 1e-9 ? mat2(0.0) : inverse(J);
}
vec3 wlGround(vec2 off) {
  vec2 px = wlToPx * off; px *= min(1.0, 48.0 / max(length(px), 1e-3));
  return min(textureLod(uScene, (gl_FragCoord.xy + px) / uRes, 0.0).rgb, vec3(4.0));
}
// rings spreading from drops, each in its own square of the ground on its own clock: xy the water's slope, z the drop's splash
vec3 wlRings(vec2 xz, float size, float pace, float salt) {
  vec2 g = xz / size, cell = floor(g); vec3 o = vec3(0.0);
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
    vec2 c = cell + vec2(float(i), float(j));
    float t = uClock * pace + clH(c + salt), n = floor(t), ph = t - n;
    vec2 d = g - c - 0.15 - 0.7 * vec2(clH(c + salt + n * 0.37 + 11.0), clH(c + salt + n * 0.61 + 23.0));
    float r = length(d), front = ph * 0.75, k = (r - front) / 0.085;
    float live = (1.0 - ph) * (1.0 - ph);
    o.xy += d / max(r, 1e-3) * (-k) * exp(-k * k) * live * 2.0;
    o.z += exp(-r * r * 260.0) * (1.0 - smoothstep(0.0, 0.16, ph));
  }
  return o;
}
// distance to the nearest crack between plates (0 on it), and the plate's number
vec2 wlPlates(vec2 p) {
  vec2 c = floor(p), f = fract(p), best = vec2(0.0); float d1 = 9.0, id = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
    vec2 o = vec2(float(i), float(j)), r = o + vec2(clH(c + o + 3.0), clH(c + o + 57.0)) - f;
    float d = dot(r, r); if (d < d1) { d1 = d; best = r; id = clH(c + o + 91.0); }
  }
  float e = 9.0;
  for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) {
    vec2 o = vec2(float(i), float(j)), r = o + vec2(clH(c + o + 3.0), clH(c + o + 57.0)) - f, q = r - best;
    if (dot(q, q) > 1e-4) e = min(e, dot(0.5 * (best + r), normalize(q)));
  }
  return vec2(e, id);
}
vec4 groundLook(vec3 wp, float water, float ice, float damp, float frost, float rain) {
  if (uGraded > 0.5) return vec4(0.0);   // (ground, not a spell's light: the grade treats it as it treats the ground round it)
  vec2 xz = wp.xz;
  vec3 D = wlGround(vec2(0.0)), B = vec3(0.0);
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854 + 0.3; B += wlGround(vec2(cos(a), sin(a)) * (i % 2 == 0 ? 0.2 : 0.36)); }
  B /= 8.0;
  float lD = dot(D, WL_Y), lB = max(dot(B, WL_Y), 1e-3), joint = clamp((lB - lD) / lB * 3.0, 0.0, 1.0);
  float green = smoothstep(1.02, 1.3, B.g / max(B.r, 1e-3)) * smoothstep(1.2, 1.7, B.g / max(B.b, 1e-3));
  float snow = snK.x > 0.0 ? snowCover(wp + vec3(uToScene.x, 0.0, uToScene.y), 1.0) : 0.0;
  float n1 = fbm3(vec3(xz * 0.8, 4.0)), n2 = vnoise3(vec3(xz * 3.1, 9.0)), n3 = fbm3(vec3(xz * 0.55, 17.0));
  float ragged = (n1 - 0.5) * 0.5 + (n2 - 0.5) * 0.14 + 0.1 * joint * (1.0 - 0.8 * green);
  // damp: reaches a little past the water and thins out, the joints and hollows holding it longest
  float wet = smoothstep(0.04, 0.6, damp + ragged * 0.9) * mix(0.8, 1.0, joint);
  // and stands in a few loose spots just outside it
  wet = max(wet, 0.75 * smoothstep(0.60, 0.80, vnoise3(vec3(xz * 3.6, 41.0)) + 0.12 * (n1 - 0.5)) * smoothstep(0.03, 0.14, damp));
  vec3 rich = mix(vec3(lD), D, mix(1.35, 0.85, snow));
  vec3 O = mix(D, max(rich, 0.0) * mix(uKDark, 0.62, snow), wet);
  // standing water. Its edge: in places a skin of water standing proud, crisp and bright; between them it thins out over a third of a u
  float skin = smoothstep(0.5, 0.64, vnoise3(vec3(xz * 0.85, 23.0)));
  float w = water + ragged, pool = mix(smoothstep(0.34, 0.74, w), smoothstep(0.46, 0.56, w), skin);
  float dim = 1.0 - smoothstep(0.03, 0.22, lB);   // (dark ground shows more of the sky)
  vec3 sky = vec3(0.26, 0.46, 0.66) * mix(0.55, 1.0, smoothstep(0.05, 0.6, lB));
  if (pool > 0.0) {
    float deep = smoothstep(0.35, 0.85, n3 * 1.1 + 0.35 * joint - 0.35 * (1.0 - smoothstep(0.55, 1.1, w)));
    vec3 rg = rain > 0.0 ? (wlRings(xz, 0.62, 1.25, 0.0) + wlRings(xz + 7.3, 0.41, 1.6, 40.0)) * rain * uKRing : vec3(0.0);
    vec2 slope = rg.xy + 0.35 * (vec2(vnoise3(vec3(xz * 1.6, uClock * 0.5)), vnoise3(vec3(xz * 1.6, uClock * 0.5 + 31.0))) - 0.5);
    // the ground seen through it, bent by the ripples
    vec3 under = wlGround(slope * 0.05); under = max(mix(vec3(dot(under, WL_Y)), under, 1.25), 0.0);
    vec3 c = under * mix(vec3(uKDark) * vec3(0.86, 0.94, 1.0), vec3(uKDeep) * vec3(0.62, 0.95, 1.15), deep);
    c = mix(c, under * mix(vec3(0.62, 0.68, 0.74), vec3(0.46, 0.60, 0.70), deep), green);   // (grass stays green: gone dark it is a hole)
    // the sky in it: drifting cloud, broken by the ripples, most in the deep parts, hardly any between blades of grass
    float cloud = smoothstep(0.38, 0.72, fbm3(vec3(xz * vec2(0.42, 0.7) + slope * 0.9, uClock * 0.05)));
    float show = mix(0.04, 0.26, deep) * mix(0.45, 1.6, cloud) * (1.0 - 0.55 * green) * (1.0 + 0.8 * dim) * uKSky;
    c = mix(c, sky * mix(0.8, 2.0, cloud), show);
    // and a pale glint or two wandering over it
    vec2 gp = xz * vec2(0.55, 1.5) + 0.5 * vec2(n1, vnoise3(vec3(xz * 1.9, uClock * 0.25 + 61.0)));
    float gl = abs(vnoise3(vec3(gp + vec2(0.10, 0.04) * uClock, uClock * 0.10 + 87.0)) - 0.5);
    float glWhere = smoothstep(0.5, 0.74, vnoise3(vec3(xz * 0.8 - vec2(0.12, 0.0) * uClock, 131.0)));
    c += vec3(0.50, 0.62, 0.70) * (1.0 - smoothstep(0.0, 0.032, gl)) * glWhere * (0.28 + 0.27 * green) * uKSky;
    c += sky * max(0.0, dot(slope, vec2(-0.45, -0.9))) * 0.42 * (1.0 - 0.5 * green);
    c += vec3(0.75, 0.85, 0.92) * rg.z * 0.8;
    // on snow it is slush: grey water with half-melted lumps standing in it
    if (snow > 0.0) {
      float lump = smoothstep(0.52, 0.66, vnoise3(vec3(xz * 2.6, 3.0)) * 0.6 + vnoise3(vec3(xz * 6.5, 5.0)) * 0.4);
      vec3 sl = mix(D * vec3(0.27, 0.38, 0.50), D * vec3(0.72, 0.82, 0.90), lump) + sky * 0.10 * (1.0 - lump);
      c = mix(c, sl + 0.35 * (c - under * uKDark), snow * 0.85);
    }
    O = mix(O, c, pool);
    // the skin catching the light: a thin line, only where it stands proud
    float line = smoothstep(0.475, 0.51, w) * (1.0 - smoothstep(0.51, 0.57, w));
    O += (sky * 0.75 + 0.08) * line * skin * (1.0 - 0.4 * green) * (1.0 + 0.9 * dim) * uKRim;
  }
  // ice: its edge runs in facets, not waves
  if (ice > 0.02) {
    vec2 pl = wlPlates(xz * 1.15 + 0.35 * vec2(n1, n2)), fine = wlPlates(xz * 4.3 + 9.0);
    float f = ice + (pl.y - 0.5) * 0.34 + (fine.y - 0.5) * 0.16, sheet = smoothstep(0.47, 0.5, f);
    vec3 under = wlGround(vec2(0.03, 0.02) * (pl.y - 0.5));
    vec3 c = under * vec3(0.33, 0.55, 0.72) + vec3(0.02, 0.09, 0.16) * mix(0.6, 1.2, smoothstep(0.05, 0.6, lB));
    float gleam = smoothstep(0.55, 0.8, fbm3(vec3(xz.x * 0.5 + xz.y * 0.9, xz.y * 0.25 + pl.y * 1.5, 3.0)));
    c = mix(c, sky * 1.6, 0.30 * gleam);
    // cracks: a few, fading in and out
    float crack = (1.0 - smoothstep(0.0, 0.03, pl.x)) * smoothstep(0.5, 0.75, vnoise3(vec3(xz * 0.9, 61.0)));
    // frost: feathers from the edge inward, and from a few cracks
    float feather = 1.0 - abs(vnoise3(vec3(xz * 5.0 + 1.6 * n1, 71.0)) * 2.0 - 1.0), grain = vnoise3(vec3(xz * 17.0, 77.0));
    float reach = mix(0.56, 0.8, frost) + 0.3 * (feather - 0.5) + 0.25 * (n3 - 0.5);
    float rime = (1.0 - smoothstep(reach - 0.24, reach + 0.05, f)) * (0.55 + 0.45 * grain);
    rime = max(rime, 0.8 * (1.0 - smoothstep(0.0, 0.09, pl.x)) * smoothstep(0.6, 0.9, feather) * smoothstep(0.45, 0.65, n1) * frost);
    vec3 white = vec3(0.66, 0.86, 1.0) * mix(0.55, 1.0, smoothstep(0.05, 0.6, lB));
    c = mix(c, white, clamp(max(rime * 0.8, crack * 0.7) * uKFrost, 0.0, 0.8));
    float lip = smoothstep(0.47, 0.5, f) * (1.0 - smoothstep(0.51, 0.56, f));
    c = mix(c, white * 1.1, lip * 0.5);
    c += vec3(0.9, 1.0, 1.0) * smoothstep(0.93, 0.98, grain) * step(0.985, clH(floor(xz * 17.0) + floor(uClock * 1.5) * 0.7)) * 0.8;
    O = mix(O, c, sheet);
  }
  float a = 1.0 - clamp(min(O.r / max(D.r, 1e-4), min(O.g / max(D.g, 1e-4), O.b / max(D.b, 1e-4))), 0.0, 1.0);
  return vec4(max(O - D * (1.0 - a), 0.0), a);
}`;
