/**
 * The ground of a kind of land (a kit scene's `land`; tools/wilds/lands.mjs says what stands on it), laid over the country meadow
 * of kit-ground.ts: the colour of its bare earth and of its grass. One uniform, read by every material that draws the lawn.
 */
import { hasSlopes, joinedAt } from './slopes';
import type * as THREE from 'three';
import { opt } from '../dev-options';
import { programKey } from './program-key';

/** The lands by the number the shader knows them by; 0 is the plain country. */
const LANDS = ['', 'chalk', 'pass'] as const;
export const LAND_U = { grLand: { value: 0 }, /** how much of the ground snow covers, 0 to 1, low down and at the land's top (the pass) */ grSnow: { value: [0, 0] }, /** the land's top (u): the snow lies deepest there */ grTop: { value: [0, 0] }, /** what burns the land round it (u), and 1 while there is any */ grMelt: { value: [0, 0, 0] } };
/** The land's painted rock (textures/land-rock-<name>.png), laid over every stone in it by where it lies in the world, and tiles of it to the u; 0 while there is no painting. */
const ROCK_U = { landRockMap: { value: null as THREE.Texture | null }, landRockS: { value: 0 }, /** the steps' own earth (textures/bank-earth), for the earth between a cliff's stones */ landEarthMap: { value: null as THREE.Texture | null } };
/** u across a tile of each painting. Chalk's holds two seams of flint, so it goes at most twice up the tallest cliff. */
const ROCK_TILE: Record<string, number> = { chalk: 13, pass: 9 };
/** Draw the land's stone from this painting from now on (none: the plain rock, recoloured). */
export function setLandRock(t?: THREE.Texture, earth?: THREE.Texture): void { ROCK_U.landEarthMap.value = earth ?? null; ROCK_U.landRockMap.value = t ?? null; ROCK_U.landRockS.value = t ? 1 / (ROCK_TILE[landName()] ?? 10) : 0; }
/** u from the land's top to where the snow starts to thin out, and to where there is little of it. */
const CLIMB = [45, 190];
/** How far from a road's middle (u) the ground map measures, on the pass. */
export const ROAD_FAR = 4.5;
/** u from what melts it that no snow lies, and to where it lies as elsewhere. */
const MELTS = [30, 58];
/** How much of the snow, and of what grows, is left at (x, y), 0 to 1, by what burns there. */
export const unmelted = (x: number, y: number): number => { const [a, b, on] = LAND_U.grMelt.value; if (!on) return 1; const t = Math.min(1, Math.max(0, (Math.hypot(x - a, y - b) - MELTS[0]) / (MELTS[1] - MELTS[0]))); return t * t * (3 - 2 * t); };
/** How much snow lies at (x, y). */
const snowAt = (x: number, y: number): number => { const [low, high] = LAND_U.grSnow.value, [a, b] = LAND_U.grTop.value, t = Math.min(1, Math.max(0, (CLIMB[1] - Math.hypot(x - a, y - b)) / (CLIMB[1] - CLIMB[0]))); return (low + (high - low) * t * t * (3 - 2 * t)) * unmelted(x, y); };
/** The land a scene is drawn as: its own, or the one ?land= asks for. */
export const landOf = (own?: string): string | undefined => opt('land') ?? own;
/** Draw this land's ground from now on (none: the plain country). `pass-high` is the pass near its top, deep in snow, `pass-white` where little else shows, and `pass-fort` that round the war's fort, its top, with less further off. `melt`: where something burns that no snow lies near (the sun cult's pit). */
export function setLand(land?: string, top?: [number, number], melt?: [number, number]): void {
  const [name, where] = (land ?? '').split('-');
  LAND_U.grLand.value = Math.max(0, (LANDS as readonly string[]).indexOf(name)); LAND_U.grTop.value = top ?? [0, 0]; LAND_U.grMelt.value = melt ? [...melt, 1] : [0, 0, 0];
  LAND_U.grSnow.value = name === 'pass' ? where === 'white' ? [0.93, 0.93] : where === 'fort' ? [0.45, 0.93] : [where ? 0.75 : 0.3, where || top ? 0.75 : 0.3] : [0, 0];
}

/** The land being drawn, without its part (`pass-high` is the pass). */
export const landName = (): string => LANDS[LAND_U.grLand.value];
/**
 * The land's painted ground stands in for the country's earth tile (kit-ground.ts grEarth: these shaders have no texture unit to spare):
 * textures/land-<name>.png, its tiles one under the other, 512 px each with 32 px of itself above and below. Chalk: short turf, dry
 * thin turf with crumbs of chalk in it, chalk, loose chalk and flints. The pass: bare earth, snow, straw-coloured winter turf, its roads' grit, loose slate.
 * The loose stones keep their height in alpha, so the ground fills in between them (strewn). why: code/2026-12-28-loose-stones-by-height. Needs grLand (kit-ground.ts groundKindGlsl), lwN, lwH2 and the ground point's derivatives grDx, grDy (kit-ground.ts).
 */
export const LAND_TILES_GLSL = /* glsl */ `
// layer n of the painting at p, a tile of it u across, laid in patches so its repeat doesn't show: many patches to a tile (dens), and they blend over their middle from e to 1 - e
vec4 landAt(float n, vec2 p, float u, float dens, float e) {
  float high = float(textureSize(grEarth, 0).y) / float(textureSize(grEarth, 0).x) * 512.0; vec2 K = vec2(1.0, -512.0 / high);
  vec2 uv = p / u, gx = grDx / u * K, gy = grDy / u * K, wa = 0.35 * vec2(lwN(p * 0.31), lwN(p * 0.31 + 40.0)), q = uv * dens + wa, b = floor(q), f = smoothstep(e, 1.0 - e, fract(q));
  vec4 c = vec4(0.0);
  for (int k = 0; k < 4; k++) {
    vec2 o = vec2(float(k & 1), float(k >> 1)), m = mix(1.0 - f, f, o); float w = m.x * m.y;
    if (w < 0.01) continue;
    vec2 at = uv + lwH2(b + o + n * 17.0);
    c += w * textureGrad(grEarth, vec2(at.x, 1.0 - (n * 576.0 + 32.0 + fract(at.y) * 512.0) / high), gx, gy);
  }
  return c;
}
// the same for loose stones: where two patches meet the stones of both sink into the ground, so none is drawn half faded
vec4 stonesAt(float n, vec2 p, float u) {
  float high = float(textureSize(grEarth, 0).y) / float(textureSize(grEarth, 0).x) * 512.0; vec2 K = vec2(1.0, -512.0 / high);
  vec2 uv = p / u, gx = grDx / u * K, gy = grDy / u * K, q = uv * 0.8 + 0.35 * vec2(lwN(p * 0.31), lwN(p * 0.31 + 40.0)), b = floor(q), f = smoothstep(0.3, 0.7, fract(q));
  vec4 c = vec4(0.0);
  for (int k = 0; k < 4; k++) {
    vec2 o = vec2(float(k & 1), float(k >> 1)), m = mix(1.0 - f, f, o); float w = m.x * m.y;
    if (w < 0.25) continue;
    vec2 at = uv + lwH2(b + o + n * 17.0);
    vec4 s = textureGrad(grEarth, vec2(at.x, 1.0 - (n * 576.0 + 32.0 + fract(at.y) * 512.0) / high), gx, gy);
    s.a = (s.a - 0.12) / 0.88 - 1.0 + smoothstep(0.25, 0.65, w);
    if (s.a > c.a) c = s;
  }
  return c;
}
vec3 landT(float n, vec2 p, float u) { return landAt(n, p, u, 1.3, 0.25).rgb; }
`;

/** Needs LAND_TILES_GLSL. */
export const LAND_GLSL = /* glsl */ `
// loose stones (layer n of the painting, tinted) on the ground c: \`much\` 0 none, 1 all of them, the dark ones left out as \`pale\` nears 1; the fewer there are the deeper they lie, till only the largest look out. The ground is shaded where it meets them
vec3 strewn(vec3 c, vec2 p, float n, float u, float much, float pale, vec3 tint) {
  if (much < 0.03) return c;
  vec4 s = stonesAt(n, p, u);
  float up = s.a - mix(1.0, 0.10, much) - 2.0 * pale * (1.0 - smoothstep(0.10, 0.25, s.g));
  c *= 1.0 - 0.36 * smoothstep(-0.14, 0.0, up);
  return mix(c, s.rgb * tint * mix(0.72, 1.0, smoothstep(0.0, 0.22, up)), smoothstep(-0.03, 0.05, up));
}
// the mountain's ground: cold dark earth with slate in it, and mats of straw turf on it, longer along the wind. A mat ends where its blades do (the painting's light ones reach furthest), and its edge shades the earth
// (the slate drawn small and quiet, and greyer than it is painted: the sun warms it)
vec3 passEarth(vec2 p) { vec3 c = landT(0.0, p, 5.6) * vec3(1.12, 1.22, 1.27); return mix(vec3(0.118, 0.108, 0.104), c, 0.55); }
// u from the nearest road's middle (set by groundLawn before it asks for the ground)
float lwRoad = 9.0;
// what feet and wheels leave of that earth: pale, fine grit with chips of the slate pressed flat in it
vec3 passGrit(vec2 p) { return landT(3.0, p, 5.0) * vec3(1.02, 1.09, 1.18) * (0.90 + 0.20 * lwN(p * 0.5 + 33.0)); }
// where the mats lie: a slow noise, longer along the wind; whole slopes are thick with them and others nearly bare
float passMats(vec2 p) {
  vec2 w = vec2(dot(p, vec2(0.93, 0.37)), dot(p, vec2(-0.37, 0.93)));
  return lwN(w * vec2(0.045, 0.085) + 71.0) * 0.55 + lwN(w * vec2(0.13, 0.27) + 11.0) * 0.45 + 0.34 * (lwN(p * 0.014 + 19.0) - 0.42);
}
// worn: how trodden it is; the mats draw back from it, and are gone before it is all bare
vec3 passGround(vec2 p, float worn) {
  // e: u inside the mat's edge. Measured as a length, so blades are as long at a slow edge as at a steep one (a plain threshold left islands like mould where the field runs flat). No dFdx: this text is in the grass cards' vertex shader too
  float f = passMats(p), slope = length(vec2(passMats(p + vec2(0.2, 0.0)), passMats(p + vec2(0.0, 0.2))) - f) / 0.2;
  f += 0.16 * (1.0 - smoothstep(0.6, 2.4, lwRoad - 2.2));   // (thickest beside a road, where it's damp and the carts don't go)
  float e = min((f - 0.42) / max(slope, 0.014), 2.0) - 3.4 * smoothstep(0.25, 0.85, worn);
  vec3 c = vec3(0.0), turf = vec3(0.0);
  float t = 0.0;
  if (e > -0.75) {
    turf = landT(2.0, p, 8.5);
    t = smoothstep(-0.06, 0.06, e + (dot(turf, vec3(0.3, 0.59, 0.11)) - 0.36) * 3.0);
    turf *= mix(vec3(0.66, 0.64, 0.52), vec3(1.04, 0.92, 0.70), smoothstep(0.30, 0.68, lwN(vec2(dot(p, vec2(0.093, 0.037)), dot(p, vec2(-0.0962, 0.2418))) + 29.0))) * mix(0.80, 1.0, smoothstep(0.0, 1.4, e));
  }
  // (loose slate, in drifts out in the middle of a bare patch; trodden in where people go)
  if (t < 0.99) {
    vec3 bareE = strewn(passEarth(p), p, 4.0, 7.0, (0.25 + 0.75 * smoothstep(0.40, 0.62, lwN(p * 0.23 + 57.0) * 0.65 + lwN(p * 0.8 + 21.0) * 0.35)) * smoothstep(0.3, 1.7, -e + 0.8 * (lwN(p * 0.6 + 15.0) - 0.5)) * (1.0 - smoothstep(0.05, 0.4, worn)), 0.0, vec3(0.80, 0.81, 0.83));
    c = (worn > 0.0 ? mix(bareE, passGrit(p) * 0.8, 0.7 * smoothstep(0.0, 0.5, worn)) : bareE) * (0.88 + 0.30 * lwN(p * vec2(0.16, 0.34) + 17.0)) * (1.0 - mix(0.42, 0.22, worn) * smoothstep(-1.0, -0.2, e));
  }
  return mix(c, turf, t);
}
// bare earth at p. e: as the country has it; rut: how deep in a wheel's rut; edge: 1 at the grass, 0 out on the open earth
vec3 landEarth(vec3 e, vec2 p, float rut, float edge) {
  if (grLand < 0.5) return e;
  if (grLand > 1.5) return (edge < 0.95 ? mix(passEarth(p) * 0.95, passGrit(p) * 0.9, 0.7 * (1.0 - smoothstep(0.35, 0.95, edge))) : passEarth(p) * 0.95) * mix(1.0, 0.70, rut * 0.8);
  // chalk, greyer than it is painted; crumbled darker toward the turf, dust in the ruts
  vec3 c = landT(2.0, p, 4.5); c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 0.40) * mix(0.90, 0.62, edge);
  // loose chalk and flints, thickest along the turf; the wheels keep their ruts clear
  float loose = (0.50 + 0.45 * edge) * smoothstep(0.30, 0.54, lwN(p * 0.29 + 45.0) * 0.6 + lwN(p * 0.9 + 9.0) * 0.4 + 0.12 * edge) * (1.0 - rut);
  c *= mix(vec3(1.0), vec3(0.78, 0.76, 0.74), rut * 0.7);
  return strewn(c, p, 3.0, 5.5, loose, 1.0 - smoothstep(0.2, 0.7, edge), vec3(1.22, 1.17, 1.08));
}
// the pass's road over the ground c: one unbroken way of pale grit, whatever lies beside it, with straw hanging in over its edges and standing in a broken strip between the wheels
vec3 passWay(vec3 c, vec2 p, float rut, float worn) {
  float d = lwRoad - 2.4 - 0.7 * (lwN(p * 0.42 + 51.0) - 0.5) - 0.4 * (lwN(p * 1.7 + 3.0) - 0.5);
  if (d > 1.1) return c;
  vec3 straw = landT(2.0, p, 6.0); float blade = (dot(straw, vec3(0.3, 0.59, 0.11)) - 0.36) * 2.4;
  straw *= vec3(1.0, 0.90, 0.68);
  // (the straw at its edges comes and goes, and grows on the bare slate too, but not where the road runs out into a trodden yard)
  float hem = smoothstep(-0.07, 0.07, 0.55 * (1.0 - 1.6 * smoothstep(0.45, 0.75, worn)) * smoothstep(0.30, 0.60, lwN(p * 0.33 + 5.0)) - abs(d - 0.25) + blade * 0.7);
  float on = 1.0 - smoothstep(-0.07, 0.07, d + blade * 0.5);
  if (on > 0.0) {
    vec3 g = passGrit(p) * mix(1.0, 0.86, rut) * mix(1.0, 0.66, min(1.0, rut * 2.0) * (1.0 - smoothstep(0.10, 0.42, abs(lwRoad - 1.25)))) * mix(0.74, 1.0, max(worn, 1.0 - smoothstep(-0.55, 0.1, d)));
    float mid = smoothstep(-0.07, 0.07, 0.42 * smoothstep(0.24, 0.56, lwN(p * 0.8 + 77.0)) - 0.04 - lwRoad + blade * 0.55);
    // (the wheels throw the loose stones to the road's sides, dusty with its grit: dark ones read as holes there)
    g = strewn(g, p, 4.0, 5.0, 0.75 * smoothstep(-1.1, -0.1, d) * smoothstep(0.35, 0.6, lwN(p * 0.37 + 88.0)) * (1.0 - worn * 0.5), 0.0, vec3(2.0, 1.8, 1.6));
    c = mix(c, mix(g, straw * 0.95, mid), on);
  } else c *= 1.0 - 0.30 * (1.0 - smoothstep(0.0, 0.5, d)) * (1.0 - worn);
  return mix(c, straw, hem);
}
// ---- the pass's snow, which lies thick. why: code/2026-12-29-thick-snow
// u from the nearest road's middle, which wanders as groundLawn's does (rutP and lwRoad there: kit-ground.ts)
float snowRoad(vec2 p) { return grBand(p + (grBn > 3.5 ? 2.2 * (vec2(lwN(p * 0.11 + 81.0), lwN(p * 0.11 + 27.0)) - 0.5) + 0.7 * (vec2(lwN(p * 0.4 + 14.0), lwN(p * 0.4 + 62.0)) - 0.5) : vec2(0.0)), 2.0).a * ${ROAD_FAR.toFixed(1)}; }
// x: how surely snow lies at p, over 0 it does; y: how deep in the drift, 0 to 1. It lies in the lee of things and where the grass grows long (the ground map's G), swept into tongues along the wind, and thins toward a road
vec2 snowF(vec2 p) {
  vec4 s = grBand(p, 0.0);
  float road = snowRoad(p);
  float lg = smoothstep(0.15, 0.85, s.g + (lwN(p * 0.45 + 4.0) - 0.5) * 0.6 * s.g) * smoothstep(1.6, 3.4, road);
  vec2 w = vec2(dot(p, vec2(0.93, 0.37)), dot(p, vec2(-0.37, 0.93)));
  float comb = lwN(w * vec2(0.32, 1.3) + 5.0) * 0.75 + lwN(w * vec2(0.8, 2.6) + 23.0) * 0.25;
  return vec2(lg + (comb - 0.5) * 0.75 + (lwN(p * 2.1) - 0.5) * 0.14 - 0.5 - 0.7 * smoothstep(0.6, 1.0, s.r) * (1.0 - lg) + 0.14 * smoothstep(0.75, 1.0, lg), lg);
}
#ifndef GR_CARD
// x: u inside the snow's edge (under 0 outside it), well inside it as far as it need be; y: how deep in the drift
vec2 snowIn(vec2 p) {
  vec2 f = snowF(p); float deep = 0.6 * smoothstep(0.10, 0.28, f.x);
  if (f.x > 0.28) return vec2(1.6, f.y);   // (well inside whatever its slope: the two looks below are most of the snow's cost)
  float g = length(vec2(snowF(p + vec2(0.25, 0.0)).x, snowF(p + vec2(0.0, 0.25)).x) - f.x) / 0.25;
  return vec2(clamp(f.x / max(g, 0.16), -2.0, 1.0) + deep, f.y);
}
// how thick it lies (u), from snowIn: a rounded lip, then deeper into the drift, in soft heaps
float snowThick(vec2 p, vec2 d) {
  if (d.x <= 0.0) return 0.0;
  float t = 1.0 - min(d.x / 0.75, 1.0);
  return (1.0 - t * t) * (0.24 + 0.24 * d.y + (0.12 + 0.26 * d.y) * (lwN(p * vec2(0.20, 0.33) + 61.0) * 0.7 + lwN(p * vec2(0.5, 0.8) + 9.0) * 0.3 - 0.4));
}
// The ground at p with snow on it. c, bare: landGrass's, for the bare ground there, which is worked out only where it shows. The camera never turns, so the near side it sees of the snow can be worked out here and baked
// with the rest: from the top down along its look, the first point under the snow; then the snow's tilt there, and the sun on it past the snow beside it.
// One loop with one place that asks how thick it lies: written out step by step the same work compiled many times over.
const vec3 snToSun = vec3(-0.799, 0.545, 0.254);   // (the land's afternoon sun, mood.ts 'mountain': what is baked can't follow the hours)
vec3 snowGround(vec3 c, vec2 p, float bare) { return mix(passGround(p, bare), c, smoothstep(0.85, 1.0, bare)); }
vec3 snowOn(vec3 c, vec2 p, float bare) {
  float lo = 0.0, hi = 0.68, m = 0.0, t0 = 0.0, tx = 0.0, sun = 1.0, foot = 1.0; vec2 q = p; bool on = false;
  for (int k = 0; k < 22; k++) {
    // 0, 1: is there any near; 2 to 10: down in steps; 11 to 14: closer, by halves; 15 to 17: its tilt; 18 to 21: toward the sun
    vec2 a = p;
    if (k == 1) a.y += 0.5;
    else if (k > 1 && k < 11) { if (on) continue; m = 0.66 - 0.0825 * float(k - 2); if (m <= 0.0) continue; a.y += m * 0.95; }
    else if (k > 10 && k < 15) { if (!on) continue; m = 0.5 * (lo + hi); a.y += m * 0.95; }
    else if (k > 14 && k < 18) { if (!on) continue; q = p + vec2(0.0, lo * 0.95); a = q + (k == 16 ? vec2(0.07, 0.0) : k == 17 ? vec2(0.0, 0.07) : vec2(0.0)); }
    else if (k > 17) { m = lo + 0.11 * float(k - 17); a = q + snToSun.xz / snToSun.y * (m - lo); }
    vec2 d = snowIn(a);
    if (k == 0) { foot = d.x; continue; }
    if (k == 1) { if (max(foot, d.x) < -1.9) break; continue; }
    float t = snowThick(a, d);
    if (k < 11) { if (t >= m) { on = true; lo = m; } else hi = m; }
    else if (k < 15) { if (t >= m) lo = m; else hi = m; }
    else if (k == 15) t0 = t;
    else if (k == 16) tx = t;
    else if (k == 17) hi = t;
    else sun = min(sun, 1.0 - smoothstep(-0.02, 0.10, t - m));
  }
  vec3 g = on && lo > 0.05 ? vec3(0.0) : snowGround(c, p, bare) * mix(0.62, 1.0, smoothstep(0.0, 0.45, -foot)) * mix(vec3(0.42, 0.47, 0.62), vec3(1.0), sun);
  if (!on) return g;
  vec3 n = normalize(vec3((t0 - tx) / 0.07, 1.0, (t0 - hi) / 0.07)); float lit = clamp(dot(n, snToSun) / snToSun.y, 0.0, 1.35) * sun;
  vec3 s = landT(1.0, q, 9.0) * 0.98 * mix(vec3(0.46, 0.60, 0.86), vec3(1.0), min(lit, 1.0)) * mix(vec3(0.60, 0.73, 0.96), vec3(1.0), smoothstep(0.45, 0.97, n.y)) * (1.0 + 0.25 * max(lit - 1.0, 0.0));
  return mix(g, s, smoothstep(0.0, 0.05, lo));   // (soft over a texel or two of the bake, or its edge is a stair)
}
#endif
// set while the ground's second baked picture is drawn (kit-render.ts cacheRead): it holds no colour, so the dearest part can be left out
bool landNoColour = false;
// grass at p. c: as the country has it; bare: how much of it is earth; lg: how long it has grown
vec3 landGrass(vec3 c, vec2 p, float bare, float lg) {
  if (grLand < 0.5) return c;
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  if (grLand > 1.5) c = mix(c, l * vec3(1.10, 0.99, 0.97), smoothstep(-0.05, 0.0, c.g - c.r));   // (what is left of the country's green on trodden earth would stain it olive)
  if (bare > 0.995 && (grLand < 1.5 || lg < 0.3)) return c;
  #ifdef GR_CARD
  // (a blade takes one colour: on the pass dry, in the shelter of a stone; on chalk the turf's)
  return l * (grLand > 1.5 ? vec3(1.75, 1.40, 0.62) : vec3(0.92, 1.30, 0.44));
  #else
  if (grLand > 1.5) {
    if (landNoColour) return c;
    return snowOn(c, p, bare);
  }
  // turf the sheep keep short, in broad calm swells of light and dark; pale and dry where it grows long
  float drift = smoothstep(0.25, 0.8, lg + (lwN(p * vec2(0.7, 1.6)) - 0.5) * 0.5), swell = lwN(p * vec2(0.045, 0.10) + 13.0) * 0.7 + lwN(p * vec2(0.13, 0.27) + 37.0) * 0.3;
  // on the rises the dry turf, which ends where its own light blades do
  float rise = smoothstep(0.40, 0.72, swell) + 0.35 * drift - 0.25;
  vec3 g = vec3(0.0);
  float t = 0.0;
  if (rise > 0.02) { vec3 dry = landT(1.0, p, 10.0); t = smoothstep(-0.10, 0.10, rise - 0.5 + (dot(dry, vec3(0.3, 0.59, 0.11)) - 0.30) * 1.6); g = dry * vec3(0.70, 0.79, 0.67) * t; }
  if (t < 0.99) g += landT(0.0, p, 10.0) * mix(vec3(0.72, 0.86, 0.80), vec3(1.02, 1.10, 0.96), smoothstep(0.25, 0.70, swell)) * mix(vec3(1.0), vec3(1.12, 1.03, 0.86), drift) * (1.0 - t);
  return mix(g * mix(1.0, grTuftOn > 0.5 ? grTuftK : 1.0, 0.45), c, bare);
  #endif
}
`;

/** Do this land's low steps show its rock, not a grassy bank? (Its painted rock, or where that hasn't loaded, a bare scarp.) */
export const bareScarps = (): boolean => LAND_U.grLand.value > 0;
/** How much the long grass round what stands on the ground shows, 0 to 1: on the pass it is snow, banked there only where the snow lies deep. */
export const ringLong = (x: number, y: number): number => (LAND_U.grLand.value !== 2 ? 1 : Math.min(1, Math.max(0, (snowAt(x, y) - 0.35) * 5)));

/** The cells of the ground's map (kit-ground.ts buildGround) a scarp is worn into. */
interface Cells { nx: number; ny: number; x0: number; y0: number; cell: number; top: Float32Array; lawn: Uint8Array; patch: Float32Array; long: Float32Array; /** how worn the ground is, where it has settled (settled.ts) */ worn: Float32Array | null; /** u to the nearest worn way */ dWear: Float32Array; noise: (x: number, y: number) => number }
/** u: how far a scarp reaches down from its brim, and back over it. */
const SCARP = { down: 3.4, back: 0.5 };
/** u back from a brim on the pass that the earth at its foot runs on. */
const BRIM = 1.5;
/** The cells beside a cell where higher ground stands between it and the camera. */
const HIDDEN = [[0, 1], [-1, 1], [1, 1], [0, 2]];
/** On chalk the turf has slipped off every step in the land: its low side is bare along most of the brim, in long stretches with a ragged foot. Off the ways the grass grows long, in drifts that lie along the wind; on the pass it is snow that lies there. */
export function landScarps({ nx, ny, x0, y0, cell, top, lawn, patch, long, worn, dWear, noise }: Cells): void {
  if (!LAND_U.grLand.value) return;
  const snowy = LAND_U.grLand.value === 2;
  // u from each cell to the nearest higher ground, and to the nearest lower: measured from the steps outward, so that open country costs nothing
  const up = new Float32Array(nx * ny).fill(9), down = new Float32Array(nx * ny).fill(9);
  const reach = (into: Float32Array, u: number, i: number, j: number, nearer: (t: number, mine: number) => boolean): void => {
    const R = Math.ceil(u / cell), mine = top[j * nx + i];
    for (let jj = Math.max(0, j - R); jj <= Math.min(ny - 1, j + R); jj++) for (let ii = Math.max(0, i - R); ii <= Math.min(nx - 1, i + R); ii++) {
      const q = jj * nx + ii, d = Math.hypot(ii - i, jj - j) * cell;
      if (d < into[q] && nearer(top[q], mine)) into[q] = d;
    }
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = j * nx + i, t = top[q], by = [i ? top[q - 1] : NaN, i < nx - 1 ? top[q + 1] : NaN, j ? top[q - nx] : NaN, j < ny - 1 ? top[q + nx] : NaN];
    if (hasSlopes() && [[-1, 0], [1, 0], [0, -1], [0, 1]].every(([a, b], n) => !(Math.abs(by[n] - t) > 0.02) || joinedAt(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell, x0 + (i + a + 0.5) * cell, y0 + (j + b + 0.5) * cell, t, by[n]))) continue;
    if (by.some((o) => o < t - 0.02)) reach(up, SCARP.down, i, j, (o, mine) => mine > o + 0.3);
    if (by.some((o) => o > t + 0.02)) reach(down, snowy ? BRIM : SCARP.back, i, j, (o, mine) => mine < o - 0.3);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = j * nx + i;
    if (!lawn[q] && !snowy) continue;
    const x = x0 + (i + 0.5) * cell, y = y0 + (j + 0.5) * cell;
    const along = x * 0.93 + y * 0.37, over = y * 0.93 - x * 0.37, drift = noise(along * 0.045 + 47, over * 0.1 + 9) * 0.45 + noise(along * 0.13 + 2, over * 0.55) * 0.35 + noise(along * 0.35, over * 1.5 + 31) * 0.2;
    // (snow comes up to the road's edge and leaves long tongues of ground bare; long grass keeps its distance)
    long[q] = snowy ? (worn ? Math.min(1, Math.max(0, (dWear[q] - 1.5) / 2.5)) * (1 - worn[q]) : Math.min(1, long[q] * 3)) * Math.min(1, Math.max(0, (drift - 0.72 + 0.56 * snowAt(x, y)) * 4.5)) : long[q] * Math.min(1, Math.max(0, (drift - 0.36) * 5));
    const left = snowy ? unmelted(x, y) : 1; long[q] *= left;
    if (!lawn[q]) continue;   // (snow runs on over a bare ramp)
    // (the plain country's bare spots, only beside a way: out on the open hill the turf is whole)
    if (!worn) patch[q] *= Math.min(1, Math.max(0, (4 - dWear[q]) / 2.5));
    // (behind a step that rises toward the camera its foot is hidden, and the map would only smear that snow over the brim in a thin white line)
    if (snowy && HIDDEN.some(([di, dj]) => { const o = top[(j + dj) * nx + i + di]; return o > top[q] + 0.3 && !joinedAt(x, y, x + di * cell, y + dj * cell, top[q], o); })) { long[q] = 0; continue; }
    if (snowy && up[q] < 3) long[q] = Math.max(long[q], Math.min(1, Math.max(0, (1.5 * noise(x * 0.16 + 5, y * 0.16) + 1.6 * snowAt(x, y) - 0.9 - 0.5 * up[q]) * 1.4)) * Math.min(1, Math.max(0, (dWear[q] - 1.2) / 1.2)) * left);   // (drifted against a step's foot)
    const near = snowy ? up[q] / SCARP.down : Math.min(up[q] / SCARP.down, down[q] / SCARP.back);
    if (near >= 1) continue;
    const open = Math.min(1, Math.max(0, (noise(x * 0.09 + 17, y * 0.09) - 0.3) * 6)), rag = (noise(x * 1.3 + 3, y * 1.3) - 0.5) * 0.5;
    // (on the pass a slope and no plateau: its mats end along it by their own blades, and a plateau's edge is the map's own cells)
    patch[q] = Math.max(patch[q], (snowy ? Math.min(1, Math.max(0, 1.1 - up[q] / 2.6 + 0.4 * rag)) : Math.min(1, Math.max(0, (1 - near + rag) * 2.6))) * open);
  }
  // (a low floor is drawn on in under its step's brim, over cells that count as the higher ground: there its earth has to run on, or it ends in the cells' corners)
  if (snowy) {
    const R = Math.ceil(BRIM / cell), foot = patch.slice();
    for (let j = R; j < ny - R; j++) for (let i = R; i < nx - R; i++) {
      const q = j * nx + i; if (down[q] > BRIM || !lawn[q]) continue;
      for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
        const o = q + dj * nx + di; if (top[o] < top[q] - 0.3) patch[q] = Math.max(patch[q], foot[o] * Math.min(1, 1.15 - Math.hypot(di, dj) * cell / 1.3));
      }
    }
  }
}

/** What stands on the ground, for landDrifts: how far (x, y) is from its foot, how far out it reaches, how tall it is (m), its middle. */
interface Standing { sd: (x: number, y: number) => number; r: number; tall: number; x: number; y: number }
/** The way the wind blows in every land (along the combed grass and the snow's tongues). */
const WIND = [0.93, 0.37];
const SHELTER = { r: 1.3, tall: 1.5 };   // u from its middle, m high: what is wider and taller than both has a dry floor
/** On the pass snow has drifted against whatever stands there: a lap of it round the foot, and a tail that runs out behind it, away from the wind, and thins to nothing. None where people walk. A shelter (SHELTER) keeps it out from under its cloth, and then it lies on the lee side alone: all round it was a white ring with bare ground in the middle. */
export function landDrifts({ nx, ny, x0, y0, cell, lawn, patch, long, dWear, noise }: Cells, things: Standing[]): void {
  if (LAND_U.grLand.value !== 2) return;
  for (const s of things) {
    const left = unmelted(s.x, s.y);
    if (s.tall < 0.4 || !left) continue;
    const dry = s.r > SHELTER.r && s.tall > SHELTER.tall, tail = (1 + 1.5 * Math.min(3, s.tall)) * (0.7 + 0.6 * noise(s.x * 0.7, s.y * 0.7 + 5)) * (0.6 + snowAt(s.x, s.y)), R = s.r + tail + 0.6;
    for (let j = Math.max(0, Math.floor((s.y - R - y0) / cell)); j <= Math.min(ny - 1, Math.ceil((s.y + R - y0) / cell)); j++) for (let i = Math.max(0, Math.floor((s.x - R - x0) / cell)); i <= Math.min(nx - 1, Math.ceil((s.x + R - x0) / cell)); i++) {
      const q = j * nx + i, x = x0 + (i + 0.5) * cell, y = y0 + (j + 0.5) * cell;
      if (!lawn[q] || dWear[q] < 1.2) continue;
      const a = (x - s.x) * WIND[0] + (y - s.y) * WIND[1], c = (y - s.y) * WIND[0] - (x - s.x) * WIND[1], rag = (noise(x * 0.9 + 8, y * 0.9) - 0.5) * 0.7;
      // (out: how far of its way the snow has come to an end here, along the tail or round the foot)
      const lee = a > 0 ? Math.max(a / (s.r + tail), Math.abs(c) / (s.r * 0.95 * (1 - 0.8 * Math.min(1, a / (s.r + tail)) ** 2))) : 2, lap = Math.max(0, s.sd(x, y)) / (a > 0 ? 1.1 : dry ? 0.05 : 0.45);
      const here = Math.min(1, Math.max(0, (1 - Math.min(lee, lap) + rag) * 2.6)) * (dry ? Math.min(1, Math.max(0, 1.4 + s.sd(x, y) / 0.5)) * Math.min(1, Math.max(0, 0.5 + a / s.r)) : 1) * Math.min(1, (dWear[q] - 1.2) / 1.2) * left;
      if (here > long[q]) long[q] = here;
      patch[q] *= 1 - here;
    }
  }
}

/** u from a country road's middle to where the grass between its ruts starts to thin out, and to where it ends: on chalk it is as wide as the cart, between two thin tracks. */
export const turfStrip = (): [number, number] => (landName() === 'chalk' ? [0.75, 1.3] : [0.05, 0.7]);
/** On chalk no grass is left between the ruts (`ridge`, 0 to 1) where the ground is trodden all round, in a village or a camp. `set`: how much of it is left in cell q. */
export function troddenOut({ nx, ny, cell, worn, ridge }: { nx: number; ny: number; cell: number; worn: Float32Array; ridge: Float32Array }, set: (q: number, left: number) => void): void {
  if (landName() !== 'chalk') return;
  // (a road by itself covers about half of a ring this far out)
  const ring = Array.from({ length: 16 }, (_, k) => [Math.round((Math.cos((k / 8) * Math.PI) * 3.6) / cell), Math.round((Math.sin((k / 8) * Math.PI) * 3.6) / cell)]);
  for (let q = 0; q < ridge.length; q++) {
    if (!ridge[q]) continue;
    const i = q % nx, j = Math.floor(q / nx);
    let trodden = 0;
    for (const [a, b] of ring) if (i + a >= 0 && j + b >= 0 && i + a < nx && j + b < ny) trodden += Math.min(1, worn[(j + b) * nx + i + a] * 2) / ring.length;
    const alone = Math.min(1, Math.max(0, (0.78 - trodden) / 0.16));
    set(q, ridge[q] * alone * alone * (3 - 2 * alone));
  }
}

/** landStone(l): the land's stone here, from how light the stone's own colour is; its cracks and ledges stay, the rest is the painting. */
const LAND_ROCK = `
uniform float landRock, landRockS;
uniform vec2 landSnow, landTop;
uniform vec3 landMelt;
uniform sampler2D landRockMap;
vec3 landStone(float l) {
  bool high = landRock > 1.5;
  vec3 plain = high ? mix(vec3(0.11, 0.115, 0.145), vec3(0.32, 0.315, 0.345), smoothstep(0.03, 0.36, l)) : mix(vec3(0.22, 0.23, 0.25), vec3(0.60, 0.59, 0.55), smoothstep(0.06, 0.34, l));
  if (landRockS == 0.0) return plain;
  vec3 w = pow(abs(normalize(vTpNrm)), vec3(4.0)), q = vTpPos * landRockS; w /= w.x + w.y + w.z;
  vec3 c = texture2D(landRockMap, q.zy).rgb * w.x + texture2D(landRockMap, q.xz).rgb * w.y + texture2D(landRockMap, q.xy).rgb * w.z;
  c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, high ? 0.7 : 0.45);
  return high ? c * mix(2.0, 2.4, smoothstep(0.03, 0.36, l)) * mix(0.85, 1.3, smoothstep(0.1, 0.9, normalize(vTpNrm).y)) * vec3(1.0, 0.98, 1.02) : c * mix(0.42, 0.86, smoothstep(0.06, 0.34, l));
}`;
/** A bank's earth on chalk: the rock tile's light and dark in it, and stones set in it. */
const LAND_SOIL = `
  if (landRock > 0.5 && landRock < 1.5) { float lsK = 0.45 + 1.9 * dot(tpC.rgb, vec3(0.3, 0.59, 0.11)) + 0.12 * sin(vTpPos.x * 2.1 + 1.6 * sin(vTpPos.z * 1.7)) * sin(vTpPos.z * 2.6 + vTpPos.y * 5.0);
    vec2 lsP = vec2(vTpPos.x + vTpPos.z, vTpPos.y * 1.3 + (vTpPos.x - vTpPos.z) * 0.35) * 2.6, lsI = floor(lsP); float lsD = 9.0, lsH = 0.0;
    for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) { vec2 lsC = lsI + vec2(a, b), lsR = fract(sin(vec2(dot(lsC, vec2(127.1, 311.7)), dot(lsC, vec2(269.5, 183.3)))) * 43758.5453); float lsE = length(lsC + 0.15 + 0.7 * lsR - lsP) / (0.35 + 0.5 * lsR.x); if (lsE < lsD) { lsD = lsE; lsH = lsR.y; } }
    lsK *= mix(0.62, 0.85 + 0.55 * lsH, smoothstep(1.0, 0.72, lsD));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.47, 0.455, 0.40) * lsK, smoothstep(0.0, 0.5, vTpSoil)); }`;
/** A triplanar rock material drawn in the land's own stone wherever the land has one: chalk, pale with grey seams; on the pass grey rock with snow on what faces up. `rim`: turf bites into its upper edge (aRim). `soil`: a floor's side, whose earth (vTpSoil) is the land's own, lumpy and streaked; on the pass all of it is dark earth, as in the steps' banks, for it shows only between the turf and the cliff's rock. `own`: a model in its own colours: on the pass it takes only the snow, on chalk its turf stays green (`paint`: all of its own colours). */
export function inLandRock<M extends THREE.MeshStandardMaterial>(m: M, rim = false, soil = false, own: boolean | 'paint' = false): M {
  const prev = m.onBeforeCompile, key = programKey(m);
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    // (a model's own material has no triplanar() to say where a point lies and which way it faces)
    if (!sh.vertexShader.includes('varying vec3 vTpNrm;')) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTpPos;\nvarying vec3 vTpNrm;')
        .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvTpNrm = inverseTransformDirection(transformedNormal, viewMatrix);')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vec4 lrAt = vec4(transformed, 1.0);
#ifdef USE_BATCHING
lrAt = batchingMatrix * lrAt;
#endif
#ifdef USE_INSTANCING
lrAt = instanceMatrix * lrAt;
#endif
vTpPos = (modelMatrix * lrAt).xyz;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTpPos;\nvarying vec3 vTpNrm;');
    }
    sh.uniforms.landRock = LAND_U.grLand; sh.uniforms.landSnow = LAND_U.grSnow; sh.uniforms.landTop = LAND_U.grTop; sh.uniforms.landMelt = LAND_U.grMelt; Object.assign(sh.uniforms, ROCK_U);
    if (rim) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aRim;\nvarying float vRim;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRim = aRim;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRim;').replace('#include <clipping_planes_fragment>', `if (vRim > 0.0) { vec2 rq = vTpPos.xz;
        float rn = 0.5 + 0.22 * sin(rq.x * 2.9 + 1.9 * sin(rq.y * 2.3)) + 0.16 * sin(rq.y * 6.1 + 2.1 * sin(rq.x * 5.3)) + 0.12 * sin(rq.x * 17.0 + 3.0 * sin(rq.y * 13.0));
        if (vRim > rn) discard; }\n#include <clipping_planes_fragment>`);
    }
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${LAND_ROCK}\n${soil ? 'uniform sampler2D landEarthMap;\n' : ''}void main() {`)   // (after the varyings it reads)
      .replace('#include <normal_fragment_begin>', `if (landRock > 1.5) { float lrL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); ${own ? 'diffuseColor.rgb *= vec3(0.93, 0.96, 1.08);' : soil ? `vec2 leT = normalize(vec2(-vTpNrm.z, vTpNrm.x) + 1e-5); diffuseColor.rgb = texture2D(landEarthMap, vec2(dot(vTpPos.xz, leT) / 5.0, 0.02 + 0.96 * abs(fract(vTpPos.y / 5.2) * 2.0 - 1.0))).rgb * (0.95 + 1.8 * lrL);` : 'diffuseColor.rgb = landStone(lrL);'} vec2 lrQ = vTpPos.xz; float lrU = normalize(vTpNrm).y - 0.17 * smoothstep(0.15, 0.75, sin(lrQ.x * 1.1 + 1.9 * sin(lrQ.y * 0.8)) * sin(lrQ.y * 1.5 + 1.6 * sin(lrQ.x * 0.7)) + 0.22 * sin(lrQ.x * 6.1 + 2.0 * sin(lrQ.y * 4.7))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.85, 0.93), smoothstep(0.70, 0.78, lrU + (lrL - 0.2) * 0.25) * smoothstep(0.05, 0.6, mix(landSnow.x, landSnow.y, smoothstep(${CLIMB[1]}.0, ${CLIMB[0]}.0, distance(vTpPos.xz, landTop)))) * (landMelt.z < 0.5 ? 1.0 : smoothstep(${MELTS[0]}.0, ${MELTS[1]}.0, distance(vTpPos.xz, landMelt.xy)))); }\n  else if (landRock > 0.5) { vec3 lrC = landStone(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))); diffuseColor.rgb = ${own === 'paint' ? 'diffuseColor.rgb' : own ? 'mix(diffuseColor.rgb, lrC, smoothstep(-0.02, 0.01, diffuseColor.r - diffuseColor.g))' : 'lrC'}; }${soil ? LAND_SOIL : ''}\n#include <normal_fragment_begin>`);
  };
  m.customProgramCacheKey = () => `${key()}land-rock${rim}${soil}${own}`;
  return m;
}
