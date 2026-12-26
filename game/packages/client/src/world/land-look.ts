/**
 * The ground of a kind of land (a kit scene's `land`; tools/wilds/lands.mjs says what stands on it), laid over the country meadow
 * of kit-ground.ts: the colour of its bare earth and of its grass. One uniform, read by every material that draws the lawn.
 */
import type * as THREE from 'three';
import { opt } from '../dev-options';

/** The lands by the number the shader knows them by; 0 is the plain country. */
const LANDS = ['', 'chalk', 'pass'] as const;
export const LAND_U = { grLand: { value: 0 } };
/** Draw this land's ground from now on (none: the plain country). ?land= tries one on any road. */
export function setLand(land?: string): void { LAND_U.grLand.value = Math.max(0, (LANDS as readonly string[]).indexOf(opt('land') ?? land ?? '')); }

/** Needs lwN (kit-ground.ts). */
export const LAND_GLSL = /* glsl */ `
uniform float grLand;
// the mountain's ground: grey grit, small stones lying in it, all of it streaked the way the slope runs
vec3 passGravel(vec2 p) {
  float grit = lwN(p * 6.1) * 0.55 + lwN(p * 15.0 + 7.0) * 0.45, big = lwN(p * vec2(0.35, 0.8) + 17.0);
  vec3 c = mix(vec3(0.140, 0.140, 0.160), vec3(0.225, 0.215, 0.225), big) * (0.72 + 0.56 * grit);
  // (stones in spills, big and small, not one everywhere)
  float spill = smoothstep(0.45, 0.75, lwN(p * vec2(0.22, 0.4) + 61.0));
  vec3 st = grStones(p, 0.42, 0.06 + 0.40 * spill, 0.07, 71.0, 0.6), bg = grStones(p, 1.5, 0.05 + 0.40 * spill, 0.34, 83.0, 0.6);
  c *= st.x * bg.x;
  c = mix(c, vec3(0.30, 0.295, 0.31) * st.z, st.y);
  return mix(c, vec3(0.33, 0.325, 0.345) * bg.z, bg.y);
}
// bare earth at p. e: as the country has it; rut: how deep in a wheel's rut; edge: 1 at the grass, 0 out on the open earth
vec3 landEarth(vec3 e, vec2 p, float rut, float edge) {
  if (grLand < 0.5) return e;
  if (grLand > 1.5) return mix(passGravel(p), vec3(0.40, 0.345, 0.295) * (0.75 + 0.5 * lwN(p * 7.0)), 0.65 * (1.0 - edge)) * mix(vec3(1.22, 1.14, 1.04), vec3(0.56, 0.54, 0.55), rut * 0.85);
  // chalk: white where it is trodden, cream and crumbled toward the turf, a warm grey dust in the ruts
  float l = dot(e, vec3(0.3, 0.59, 0.11)), grain = lwN(p * 5.3 + 3.0) * 0.6 + lwN(p * 13.0) * 0.4, big = lwN(p * 0.9 + 21.0);
  vec3 c = mix(vec3(0.60, 0.585, 0.54), vec3(0.43, 0.40, 0.33), 0.75 * edge + 0.25 * big);
  c *= (0.86 + 0.24 * grain) * (0.85 + 0.6 * clamp(l, 0.0, 0.4));
  return mix(c, c * vec3(0.80, 0.78, 0.75), rut * 0.7);
}
// grass at p. c: as the country has it; bare: how much of it is earth; lg: how long it has grown
vec3 landGrass(vec3 c, vec2 p, float bare, float lg) {
  if (grLand < 0.5) return c;
  #ifdef GR_CARD
  if (grLand > 1.5) return dot(c, vec3(0.3, 0.59, 0.11)) * vec3(1.75, 1.40, 0.62);   // (what grass there is stands dry in the shelter of a stone)
  #else
  if (grLand > 1.5) {
    // snow lies where the wind lets it (lg), swept into long tongues; grit shows between
    vec2 w = vec2(dot(p, vec2(0.93, 0.37)), dot(p, vec2(-0.37, 0.93)));
    float comb = lwN(w * vec2(0.32, 1.7) + 5.0) * 0.6 + lwN(w * vec2(0.8, 4.2) + 23.0) * 0.4;
    float s = smoothstep(0.40, 0.58, lg + (comb - 0.5) * 0.75 + (lwN(p * 5.0) - 0.5) * 0.10);
    float hump = lwN(w * vec2(0.16, 0.55) + 41.0) - lwN(w * vec2(0.16, 0.55) + vec2(41.0, 41.35));
    vec3 snow = mix(vec3(0.44, 0.52, 0.68), vec3(0.72, 0.75, 0.80), clamp(0.55 + hump * 1.6 + (comb - 0.5) * 0.9, 0.0, 1.0));
    vec3 g = passGravel(p) * (1.0 - 0.35 * s * (1.0 - s) * 4.0);
    return mix(mix(g, snow, s), c, bare);
  }
  #endif
  // short turf where the sheep keep it down, grey-green in the hollows; the long grass between has dried to straw
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  float hollow = lwN(p * vec2(0.06, 0.12) + 13.0) * 0.7 + lwN(p * vec2(0.16, 0.3) + 5.0) * 0.3;
  vec3 g = mix(vec3(0.62, 1.10, 0.42), vec3(0.98, 1.36, 0.46), smoothstep(0.3, 0.7, hollow));
  vec3 straw = mix(vec3(1.0, 1.38, 0.60), vec3(1.95, 2.10, 1.35), smoothstep(0.07, 0.26, l));
  return mix(c, l * mix(g, straw, smoothstep(0.15, 0.95, lg)) * 1.12, 1.0 - bare);
}
`;

/** Do this land's low steps show its rock, not a grassy bank? */
export const bareScarps = (): boolean => LAND_U.grLand.value > 0;
/** The way this land's rock leans, u sideways for each u up: on the pass every slab tilts the same way. */
export const rockLean = (): number => (LAND_U.grLand.value === 2 ? 0.55 : 0);

/** The cells of the ground's map (kit-ground.ts buildGround) a scarp is worn into. */
interface Cells { nx: number; ny: number; x0: number; y0: number; cell: number; top: Float32Array; lawn: Uint8Array; patch: Float32Array; long: Float32Array; noise: (x: number, y: number) => number }
/** u: how far a scarp reaches down from its brim, and back over it. */
const SCARP = { down: 3.4, back: 0.5 };
/** On chalk the turf has slipped off every step in the land: its low side is bare along most of the brim, in long stretches with a ragged foot. Off the ways the grass grows long, in drifts that lie along the wind; on the pass it is snow that lies there. */
export function landScarps({ nx, ny, x0, y0, cell, top, lawn, patch, long, noise }: Cells): void {
  if (!LAND_U.grLand.value) return;
  const snow = LAND_U.grLand.value === 2;
  const R = Math.ceil(SCARP.down / cell);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = j * nx + i;
    if (!lawn[q]) continue;
    const x = x0 + (i + 0.5) * cell, y = y0 + (j + 0.5) * cell;
    const along = x * 0.93 + y * 0.37, over = y * 0.93 - x * 0.37, drift = noise(along * 0.045 + 47, over * 0.1 + 9) * 0.45 + noise(along * 0.13 + 2, over * 0.55) * 0.35 + noise(along * 0.35, over * 1.5 + 31) * 0.2;
    // (snow comes up to the road's edge and leaves long tongues of grit bare; long grass keeps its distance)
    long[q] = snow ? Math.min(1, long[q] * 3) * Math.min(1, Math.max(0, (drift - 0.3) * 4.5)) : long[q] * Math.min(1, Math.max(0, (drift - 0.385) * 5.5));
    let up = 9, down = 9;   // (u to the nearest higher and lower ground)
    for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) {
      const ii = i + a, jj = j + b, t = ii < 0 || jj < 0 || ii >= nx || jj >= ny ? NaN : top[jj * nx + ii], d = Math.hypot(a, b) * cell;
      if (t > top[q] + 0.3) up = Math.min(up, d); else if (t < top[q] - 0.3) down = Math.min(down, d);
    }
    const near = Math.min(up / SCARP.down, down / SCARP.back);
    if (near >= 1) continue;
    const open = Math.min(1, Math.max(0, (noise(x * 0.09 + 17, y * 0.09) - 0.3) * 6)), rag = (noise(x * 1.3 + 3, y * 1.3) - 0.5) * 0.5;
    patch[q] = Math.max(patch[q], Math.min(1, Math.max(0, (1 - near + rag) * 2.6)) * open);
  }
}

/** A triplanar rock material drawn in the land's own stone wherever the land has one: chalk, pale with grey seams; on the pass grey rock with snow on what faces up. */
export function inLandRock<M extends THREE.MeshStandardMaterial>(m: M): M {
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.uniforms.landRock = LAND_U.grLand;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float landRock;')
      .replace('#include <normal_fragment_begin>', 'if (landRock > 1.5) { float lrL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(vec3(0.09, 0.10, 0.13), vec3(0.36, 0.36, 0.385), smoothstep(0.04, 0.42, lrL)); float lrU = normalize(vTpNrm).y; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.70, 0.74, 0.80), smoothstep(0.74, 0.86, lrU + (lrL - 0.2) * 0.35)); }\n  else if (landRock > 0.5) { float lrL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(vec3(0.30, 0.31, 0.33), vec3(0.70, 0.69, 0.64), smoothstep(0.06, 0.34, lrL)); }\n#include <normal_fragment_begin>');
  };
  m.customProgramCacheKey = () => `${key()}land-rock`;
  return m;
}
