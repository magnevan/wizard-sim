/**
 * The fire floor in 3D, built to the toon-volume concept (docs/reference/spell-concepts/fire/toon-floor-3.jpg: a low
 * carpet of short flames, like burning oil spilled on the stone, not a campfire), over jets-floor-2.jpg's bed of
 * glowing cracks. It reads the sim's surface grid (fx/from-sim.ts SurfGrid):
 *
 * - **The bed** (a decal): the stone charred dark with a ragged rim, glowing cracks (the painted fire-cracks.png, tiled)
 *   bright under the flames and flickering. When a cell goes out its char stays and fades over CHAR_LIFE.
 * - **The flames**: a low volume of burning gas over the burning cells (GAS_FRAG), tongues rising through it, hot at
 *   the base and deep red at the tips; tallest where the patch is solid.
 * - **Embers** rising.
 *
 * Its life: a cell flares up over its first ~0.4 s (grow-in), burns, then over its last second (the sim's FLOOR_FADE)
 * the flames sink into the bed and the cracks dim, and its char lingers after.
 *
 * **A cell's age.** The sim keeps only a burning cell's life left (and its starting life depends on the caster's
 * linger, so it can't be worked back). The view notes the sim time it first saw each cell burning, and the time it saw
 * one go out; both are sim times (w.clock), so a frozen frame, a replay or a rewind draws the same: a note later than
 * the clock is dropped and noted again from the next sim state. A floor already burning when the view starts grows in
 * once.
 */
import * as THREE from 'three';
import { CELL_GLSL, MAX_BURNING, type SurfGrid } from './from-sim';
import { GroundDecal } from './decal';
import { ParticleBatch, premulMaterial } from './particles';
import { FX_U } from './stage';
import { FIRE_TEX, SHEET_GLSL } from './fire-sheets';
import { BOX_VERT, DEPTH, FLOOR_GAS_RAMP, HASH, MARCH, NOISE_TEX } from './glsl';
import type { SpellLights } from './lights';
import { NOISE_U } from './noise-tex';
import { takesMarks } from '../../world/spell-marks';

/** Embers rising off a burning cell at once. */
const EMBERS_PER_CELL = 2;
/** Seconds a cell's char lingers after it goes out; seconds a lit cell takes to flare up. */
const CHAR_LIFE = 3, GROW = 0.4;
/** Seconds a lit cell's char takes to come in, after the ignition's flash: in rooms, and on open land, where the grass itself has to burn first (world/spell-marks.ts). */
const CHAR_IN = 0.7, GRASS_IN = 3.5;
/** How tall (u) the tongues stand where the patch burns hardest. */
const FLAME_H = 0.95;
/** The cells (u across) the licks and spits are dealt in: at most one tongue in each at a time. */
const LICK_CELL = 1.8;

const FLOOR_HEAD = /* glsl */ `
${CELL_GLSL}
uniform sampler2D uBurn, uAge; uniform float uClock;
vec4 burnAt(float ci) { return texelFetch(uBurn, ivec2(int(mod(ci, 64.0)), int(ci / 64.0)), 0); }
// seconds since burning cell ci (its place in the burning list) was lit
float litFor(float ci) { return texelFetch(uAge, ivec2(int(mod(ci, 64.0)), int(ci / 64.0)), 0).r; }
`;

/**
 * The flames: a low volume of burning gas over the burning cells, ray-marched like the Fire wave (fire-wave.ts), so the
 * patch is the same stuff as the ring. Tongues rise through it (noise climbing, bent by a slower noise),
 * gathered into clusters that drift slowly, so the charred bed and its glowing cracks show between them; hot at their
 * base, red at their tips. Its height follows each cell's burn: up as a cell flares, down over its last second.
 */
const GAS_STEPS = 24;
/**
 * Each patch of fire is a volume of its own, on its own ground and leaning with it, so fires at different heights all
 * stand on their char (why: code/2026-12-23-fire-floor-patches): the most of them (past it the last takes in the rest); how far apart (u, the bins they are
 * gathered in) cells still make one patch; the steepest ground a patch follows; and how far
 * (u) off it a cell lies that is on another level. SMALL: how far a patch's box reaches
 * from its middle (u) for its flames to stand all over it, and from where on they gather in clusters; how full they stand.
 */
const SMALL = { from: 3, to: 4.2, lit: 0.8 };
const PATCHES = 10, BIN = 3, STEEPEST = 0.6, EDGE = 0.6;

/** Where the fire's maps are read for a ground point: up to 0.22 u beside it, in swings, so the rim of a wide round patch doesn't show the long straight runs of the sim's cells. */
const WANDER = /* glsl */ `
vec2 wander(vec2 p) { return p + 0.22 * vec2(sin(p.y * 2.7 + 2.0 * sin(p.x * 0.9)), sin(p.x * 2.4 + 2.0 * sin(p.y * 1.0 + 2.0))); }`;

const GAS_COMMON = /* glsl */ `
${HASH}
${NOISE_TEX}
${CELL_GLSL}
${WANDER}
uniform sampler2D uChar; uniform float uClock, uGy, uH, uFlare;
// the ignition at a ground point, blurred over a cell round it (read raw, each 0.5 u cell flashed as a square)
float ignAt(vec2 xz) {
  xz = wander(xz);
  float k = 0.0;
  for (int i = 0; i < 5; i++) {
    vec2 o = i == 0 ? vec2(0.0) : vec2(i == 1 ? 0.6 : i == 2 ? -0.6 : 0.0, i == 3 ? 0.6 : i == 4 ? -0.6 : 0.0);
    k += texture(uChar, (xz + o - uSurfDims.xy) / (uSurfDims.z * uSurfSize)).b;
  }
  return k / 5.0;
}
uniform vec3 uBoxC, uBoxH; uniform vec2 uLean; uniform float uSmall;
`;

const GAS_VERT = /* glsl */ `
${GAS_COMMON}
${BOX_VERT}`;

const GAS_FRAG = /* glsl */ `
#include <packing>
${GAS_COMMON}
${DEPTH}
${MARCH}
in vec3 vWorld;
out vec4 fxColor;
${FLOOR_GAS_RAMP}
// how hard the patch burns at ground point xz (0..1): its cells' fire, roughened so it never follows the grid
float burnAt(vec2 xz) {
  vec2 guv = (wander(xz) - uSurfDims.xy) / (uSurfDims.z * uSurfSize);
  float grown = textureLod(uChar, guv, 0.0).r;
  if (grown == 0.0) return 0.0;   // (most of the box round a ring of fire: no cell burns here)
  vec4 s = texture(uSurf, guv);
  float life = s.r > 0.01 ? clamp(s.g / s.r, 0.0, 1.0) : 0.0;
  float rough = vnoise3(vec3(xz * 1.7, 5.0)) - 0.5;
  // dying unevenly, not every cell on the same tick: over the floor's last second each region
  // goes out at its own moment, a few hot pockets last
  float o = fbm3(vec3(xz * 0.9, 21.0)) * 1.3 - 0.35;
  return smoothstep(0.3, 0.85, s.r + rough * 0.45) * grown * smoothstep(o, o + 0.25, life);
}
// licks and spits, some reaching outside the patch: the ground is cut into cells LICK_CELL u across; now and then a
// cell standing in the fire shoots up a tall thin tongue that rises, lets go of the ground and dies. Near the patch's
// edge it leans outward (down the burn's slope), so tongues reach out over the clean stone. Only a sample's own cell
// is looked at, so their number costs nothing; a tongue stays inside its cell.
float lickBase(vec3 p, float y) {
  vec2 cell = floor(p.xz / ${LICK_CELL.toFixed(2)});
  float id = cell.x * 157.0 + cell.y * 311.0;
  float period = 1.1 + 1.3 * rnd(id, 70.0), t = fract(uClock / period + rnd(id, 71.0)) / 0.45;
  if (t > 1.0 || rnd(id + floor(uClock / period + rnd(id, 71.0)) * 17.0, 72.0) > 0.7) return -1.0;
  // kept well inside its cell (it is only ever drawn there: past the cell's edge it would be cut off straight)
  vec2 base = (cell + 0.5 + (vec2(rnd(id, 73.0), rnd(id, 74.0)) - 0.5) * 0.1) * ${LICK_CELL.toFixed(2)};
  // the tallest a tongue gets, and how far from its foot it still counts (below -0.85 the gas's noise can't light it):
  // past either, nothing more is worked out
  float off = length(p.xz - base);
  if (y > 2.4 * min(1.0, t / 0.3) + 0.2 || off > 0.73) return -1.0;
  float bb = burnAt(base);
  if (bb < 0.35) return -1.0;
  float H = (1.4 + 1.0 * rnd(id, 75.0)) * bb, k = clamp(y / max(H, 0.05), 0.0, 1.0);
  // up fast, then the foot lifts off and it thins away
  float top = H * min(1.0, t / 0.3), foot = H * smoothstep(0.35, 1.0, t) * 0.9;
  if (y < foot - 0.2 || y > top + 0.2 || off > 0.28 + 0.09 * k + 0.36 * k * k) return -1.0;
  // outward: down the slope of the burn; leaning further the nearer the edge
  vec2 g = vec2(burnAt(base + vec2(0.45, 0.0)) - burnAt(base - vec2(0.45, 0.0)), burnAt(base + vec2(0.0, 0.45)) - burnAt(base - vec2(0.0, 0.45)));
  float edge = clamp(length(g) * 1.4, 0.0, 1.0);
  vec2 out2 = length(g) > 1e-3 ? -normalize(g) : vec2(cos(id), sin(id));
  float lean = 0.1 + 0.3 * edge;
  // a wiggle climbing up it, so it licks rather than standing as a column
  vec2 side = vec2(-out2.y, out2.x);
  vec2 c = base + out2 * lean * k * k * ${LICK_CELL.toFixed(2)} * 0.5 + side * sin(y * 4.5 - uClock * 9.0 + id) * 0.09 * k;
  // narrowing to a point at its tip
  float rad = 0.22 * (1.0 - 0.8 * k) * (1.0 - 0.4 * t);
  float s = 1.0 - length(p.xz - c) / rad;
  // falling off steeply outside its radius, so the noise can't swell it past its cell
  if (s < 0.0) s *= 4.0;
  s -= smoothstep(top - 0.3, top + 0.1, y) + (1.0 - smoothstep(foot - 0.2, foot + 0.2, y)) * step(0.01, foot);
  // light enough that the noise tears it
  return s * 0.95 - 0.9 * smoothstep(0.7, 1.0, t);
}
vec2 gas(vec3 p) {
  float y = p.y - uGy - dot(uLean, p.xz - uBoxC.xz);
  float lick = lickBase(p, y);
  float burn = burnAt(p.xz);
  if (burn < 0.02 && lick < -0.5) return vec2(0.0, 1.0);
  vec2 guv = (p.xz - uSurfDims.xy) / (uSurfDims.z * uSurfSize);
  float heatRunes = texture(uSurf, guv).b;
  // ignition, a flash across the whole patch: as a cell lights, its gas
  // flares up tall and hot all at once, then settles into the patch's slow burn
  // (broken by noise, so a cell lighting later as the fire spreads doesn't flare in the grid's square)
  float ig = uFlare > 0.0 ? ignAt(p.xz) : 0.0, ign = ig < 0.004 ? 0.0 : sin(3.14159 * clamp(1.0 - ig, 0.0, 1.0)) * smoothstep(0.25, 0.75, fbm3(vec3(p.xz * 2.2, 11.0)));
  // clusters where the flames gather, drifting slowly; between them only low licks
  // (a patch no bigger than a cluster always has one: between two it would lie there without a flame)
  float cl = max(smoothstep(0.45, 0.75, vnoise3(vec3(p.xz * 0.95, uClock * 0.15 + uSeed * 0.01))), uSmall);
  float tall = max(uH * burn * mix(0.3, 1.0, cl) * (0.85 + 0.3 * heatRunes) * (1.0 + 1.3 * ign), 0.05);
  if (y > tall + 0.35 && lick < -0.5) return vec2(0.0, 1.0);
  // thick in the clusters, thin between them, so the charred bed and its glowing cracks show through
  float body = burn > 0.02 ? (1.0 - y / tall) * burn * mix(0.3, 1.25, cl) - 0.82 + 0.3 * cl + 0.45 * ign : -1.0;
  if (burn > 0.02 && y < 0.45) {
    // low flame joining the clusters (Codex: "occasionally connect neighbouring clusters with low flame"): slow ridged
    // veins of short fire along the ground
    float low = burn * (1.0 - y / 0.32) * 0.95;
    if (max(low, 0.0) - 0.45 > body) {
      float vein = 1.0 - abs(fbm3(vec3(p.xz * 0.6 + vec2(0.07, 0.04) * uClock, uClock * 0.05 + uSeed * 0.01)) * 2.0 - 1.0);
      body = max(body, low * smoothstep(0.6, 0.92, vein) - 0.45);
    }
    // the ignition's flash hugging the ground, under the flare
    body = max(body, ign * (1.0 - y / 0.3) * 0.9 - 0.2);
  }
  float most = max(body, lick);
  if (most <= -0.85) return vec2(0.0, 1.0);
  // tongues: noise climbing through the gas, bent by a slower noise
  vec3 q = vec3(p.xz * 2.1, y * 1.25 - uClock * 2.3);
  q.xy += (vec2(vnoise3(q * 0.45 + 3.1), vnoise3(q * 0.45 + 7.7)) - 0.5) * 1.0;
  float d = most + (fbm3Over(q, 0.5 - most / 1.7) - 0.5) * 1.7;
  if (d <= 0.0) return vec2(0.0, 1.0);
  float heat = 1.0 - clamp(d * 1.5, 0.0, 1.0) + (lick > body ? 0.12 + 0.45 * clamp(y / 1.6, 0.0, 1.0) : 0.38 * clamp(y / tall, 0.0, 1.0));
  // a lick stays orange to red (its dense core would otherwise read as a pale pill)
  if (lick > body) heat = max(heat, 0.4);
  // igniting gas burns orange-red, not white-hot (on the pale floor white-hot reads as a cream wash)
  heat = max(heat, 0.3 * step(0.05, ign));
  return vec2(d, heat);
}
void main() {
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro);
  float tIn = boxEntry(ro, rd, uBoxC - uBoxH, uBoxC + uBoxH), tOut = length(vWorld - ro);
  tOut = min(tOut, sceneDist(rd));
  if (tOut <= tIn) discard;
  float dt = (tOut - tIn) / ${GAS_STEPS}.0;
  float t = tIn + dt * marchJitter();
  vec3 col = vec3(0.0); float acc = 0.0;
  for (int i = 0; i < ${GAS_STEPS}; i++) {
    vec2 g = gas(ro + rd * t);
    if (g.x > 0.0) {
      float a = 1.0 - exp(-g.x * 12.0 * dt);
      col += (1.0 - acc) * a * gasRamp(g.y) * smoothstep(0.02, 0.25, g.x);
      acc += (1.0 - acc) * a;
      if (acc > 0.98) break;
    }
    t += dt;
  }
  if (acc < 0.004) discard;
  fxColor = vec4(col, acc);
}`;

/** The gas's box: one draw call (a cube's back faces, placed and sized by uniforms). */
function gasMesh(u: Record<string, THREE.IUniform>): THREE.Mesh {
  const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, vertexShader: GAS_VERT, fragmentShader: GAS_FRAG, side: THREE.BackSide }));
  m.depthTest = false;   // the march stops at the world's depth itself
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}

const FLOOR_EMBER = /* glsl */ `${FLOOR_HEAD}
Particle emitParticle(float slot, float back) {
  float ci = floor(slot / ${EMBERS_PER_CELL}.0), j = slot - ci * ${EMBERS_PER_CELL}.0;
  vec4 B = burnAt(ci);
  float cell = worldCell(B.x), life = 1.1, rate = 1.3, ph = rnd(cell, 80.0) * 2.0;
  float kk = floor(uClock * rate + ph) - j, ts = (kk - ph) / rate, age = (uClock - back - ts) / life;
  if (back > 0.0) age = max(age, 0.0);
  if (age < 0.0 || age >= 1.0 || rnd(kk * 4099.0 + cell, 9.0) > 0.4 * B.y) return P0();
  float id = kk * 4099.0 + cell;
  Particle p = P0(); p.alive = true;
  p.pos = cellAt(B.x, B.w) + vec3((rnd(id, 1.0) - 0.5) * 0.5 + sin(age * 6.0 + kk) * 0.15 + age * 0.25, 0.3 + age * 1.6, (rnd(id, 2.0) - 0.5) * 0.5);
  p.size = 0.026; p.stretch = 0.05;
  p.col = vec4(0.1 + age * 0.4, 0.0, age, 1.0 - age);
  return p;
}`;

/** Gone-out cells the smoke list holds at most (a 32 × 32 texture), and the wisps off each. */
const SMOKE_CELLS = 1024, WISPS = 2;

/**
 * Smoke going out, the burn's finish: a few thin grey wisps off some of the cells dying or just gone out (the smoke list: cell, seconds
 * since it started dying (from -1 at the start of its last second), floor height).
 */
const FLOOR_SMOKE = /* glsl */ `
${CELL_GLSL}
uniform sampler2D uSmoke; uniform float uClock;
Particle emitParticle(float slot, float back) {
  float ci = floor(slot / ${WISPS}.0), j = slot - ci * ${WISPS}.0;
  vec4 S = texelFetch(uSmoke, ivec2(int(mod(ci, 32.0)), int(ci / 32.0)), 0);
  float cell = worldCell(S.x), id = cell * 3.0 + j, life = 2.0 + 0.7 * rnd(id, 81.0);
  float ts = -0.9 + j * 0.5 + 0.4 * rnd(id, 82.0), a = (S.y - back - ts) / life;
  if (a < 0.0 || a >= 1.0) return P0();
  Particle p = P0(); p.alive = true;
  p.pos = cellAt(S.x, S.z) + vec3((rnd(id, 83.0) - 0.5) * 0.4 + sin(a * 4.0 + id) * 0.12 + a * 0.3, 0.2 + a * 1.5, (rnd(id, 84.0) - 0.5) * 0.4);
  p.size = 0.35 + 0.6 * a; p.aspect = 0.55; p.rot = (rnd(id, 85.0) - 0.5) * 0.6 + a * 0.4;
  p.col = vec4(a, 1.0, 0.0, 1.0);
  p.data = vec4(rnd(id, 86.0), rnd(id, 87.0), 0.0, 0.0);
  return p;
}`;

/** A wisp: the smoke sheet (as the wave's smoke), grey, thin and faint. */
const LOOK_WISP = /* glsl */ `
uniform sampler2D uSheet;
${SHEET_GLSL}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  vec2 q = uv * 0.5 + 0.5; if (data.y > 0.5) q.x = 1.0 - q.x;
  float lum = flipbook(uSheet, q, 0.0, col.x, 4.0, 1.0).r, m = smoothstep(0.05, 0.7, lum);
  vec3 c = mix(vec3(0.05, 0.045, 0.042), vec3(0.16, 0.145, 0.135), smoothstep(0.4, 0.95, lum));
  float a = m * 0.55 * smoothstep(0.0, 0.2, col.x) * (1.0 - smoothstep(0.55, 1.0, col.x));
  return vec4(c * a, a);
}`;

/** An ember (as the spray's). */
const LOOK_EMBER = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float m = smoothstep(1.0, 0.3, length(uv));
  return vec4(fireRamp(col.x) * 0.9 * m, m * 0.9) * col.w;
}`;

/** A round of steps (sim x, y; radius, u) the bed leaves clean: laid over steps finer than its grid it would show only between them, in stripes. */
export const BARE_STEPS = { value: new THREE.Vector3() };

/**
 * The bed: char (uChar g: 1 burning, fading after it goes out) with a ragged rim; under the flames, the painted cracks
 * glow, brightest in the patch's middle, flickering, coming up as the cell flares (uChar r) and dimming as it dies.
 */
const BED = /* glsl */ `
${CELL_GLSL}
${WANDER}
uniform sampler2D uChar, uCracks; uniform float uClock; uniform vec3 uBare;
float ignAt(vec2 xz) {
  xz = wander(xz);
  float k = 0.0;
  for (int i = 0; i < 5; i++) {
    vec2 o = i == 0 ? vec2(0.0) : vec2(i == 1 ? 0.6 : i == 2 ? -0.6 : 0.0, i == 3 ? 0.6 : i == 4 ? -0.6 : 0.0);
    k += texture(uChar, (xz + o - uSurfDims.xy) / (uSurfDims.z * uSurfSize)).b;
  }
  return k / 5.0;
}
// the ignition spread wider (taps 1.2 u out), so the flash runs a little ahead over the stone
float ignWide(vec2 xz) {
  float k = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i == 0 ? 1.2 : i == 1 ? -1.2 : 0.0, i == 2 ? 1.2 : i == 3 ? -1.2 : 0.0);
    k += texture(uChar, (xz + o - uSurfDims.xy) / (uSurfDims.z * uSurfSize)).b;
  }
  return k / 4.0;
}
// the char spread wider (taps 0.9 u out): x how near the patch a point outside it is (the mean), for the soot haze and
// tendrils; y the strongest char near (1 only beside burning cells: the fresh char)
vec2 charNear(vec2 xz) {
  float k = 0.0, mx = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i == 0 ? 0.9 : i == 1 ? -0.9 : 0.0, i == 2 ? 0.9 : i == 3 ? -0.9 : 0.0);
    float g = texture(uChar, (xz + o - uSurfDims.xy) / (uSurfDims.z * uSurfSize)).g;
    k += g; mx = max(mx, g);
  }
  return vec2(k / 4.0, mx);
}
vec4 decal(vec3 wp) {
  if (distance(wp.xz, uBare.xy) < uBare.z) return vec4(0.0);
  vec2 at = wander(wp.xz), guv = (at - uSurfDims.xy) / (uSurfDims.z * uSurfSize);
  vec3 ch3 = texture(uChar, guv).rgb;
  vec2 ch = ch3.rg;
  float ignB = ignWide(at);
  vec2 cn = charNear(at);
  if (ch.g < 0.01 && cn.x < 0.01 && ch3.b < 0.01 && ignB < 0.01) return vec4(0.0);
  vec4 s = texture(uSurf, guv);
  // a fuzzy, ragged rim: two scales of noise, a wide soft ramp
  // (layered: one octave of value noise swept by the fading char showed its square lattice as blocky specks)
  // (warped, so the rim isn't a run of like rounded lobes)
  vec2 wq = wp.xz + (vec2(fbm3(vec3(wp.xz * 0.7, 61.0)), fbm3(vec3(wp.xz * 0.7, 67.0))) - 0.5) * 1.2;
  // (warped while the char is fresh; fading, the warped noise's contours were left as curly worms, so it fades on plain
  // noise in soft patches)
  float near = cn.x, fresh = smoothstep(0.9, 0.99, max(ch.g, cn.y));
  float n = mix(fbm3(vec3(wp.xz * 1.5, 3.0)), fbm3(vec3(wq * 1.5, 3.0)), fresh), nf = fbm3(vec3(wp.xz * 4.5, 9.0));
  float m = ch.g + (n - 0.5) * 0.6 + (nf - 0.5) * 0.25;
  // a broken perimeter (Codex: "shallow burnt tendrils, small gaps and a softer soot transition"): thin scorched streaks
  // reach out over the stone where the char is near, and small bare gaps open just inside the rim
  float ridge = 1.0 - abs(fbm3(vec3(wq * 1.3, 31.0)) * 2.0 - 1.0);
  float edgeZone = smoothstep(0.05, 0.45, near) * (1.0 - smoothstep(0.55, 0.95, ch.g));
  // (only while the char is fresh: as it fades the ridges would be left standing as worms)
  m += pow(ridge, 6.0) * edgeZone * 0.75 * fresh;
  m -= smoothstep(0.64, 0.78, fbm3(vec3(wp.xz * 2.6, 41.0))) * (1.0 - smoothstep(0.65, 1.1, m)) * 0.5 * fresh;
  float rim = smoothstep(0.1, 0.9, m);
  vec3 cr = texture(uCracks, wp.xz / 3.2).rgb;
  float crack = smoothstep(0.32, 0.85, cr.r) * smoothstep(0.05, 0.4, cr.g + 0.1);
  float life = s.r > 0.01 ? clamp(s.g / s.r, 0.0, 1.0) : 0.0;
  // the cracks cool behind the flames as each region goes out (the same regions as the gas: burnAt)
  float o = fbm3(vec3(wp.xz * 0.9, 21.0)) * 1.3 - 0.35;
  float bed = smoothstep(0.4, 0.95, s.r + (n - 0.5) * 0.4) * ch.r * smoothstep(o - 0.2, o + 0.15, life);
  // the bed alive between the flames, a rolling glow rather than blinking lights: a dull red underglow beneath the flame clusters (the gas's own cluster noise, same seed), and heat rolling through
  // the cracks: a broad, soft field drifting slowly across the patch, so bright regions roll along the cracks and fade.
  // Nothing small blinks.
  float cl = smoothstep(0.45, 0.75, vnoise3(vec3(wp.xz * 0.95, uClock * 0.15 + uSeed * 0.01)));
  vec2 drift = wp.xz * 0.55 - vec2(0.42, 0.25) * uClock;
  vec2 dw = (vec2(fbm3(vec3(drift * 0.6, uClock * 0.08 + 1.0)), fbm3(vec3(drift * 0.6, uClock * 0.08 + 5.0))) - 0.5) * 1.4;
  float roll = smoothstep(0.38, 0.72, fbm3(vec3(drift + dw, uClock * 0.12 + uSeed * 0.01)));
  float glow = crack * (0.2 + 2.8 * roll) * bed;
  // the char warm brown in broad patches rather than one black slab (Codex: "lift the darkest interior toward warm
  // brown"), darker in the cracks' seams; once its cell is out it cools to an ashy grey-brown
  float bro = fbm3(vec3(wp.xz * 0.45, 51.0));
  vec3 charC = mix(vec3(0.010, 0.007, 0.006), vec3(0.075, 0.036, 0.016), smoothstep(0.3, 0.75, bro) * 0.85 + 0.15) * (0.75 + cr.r * 0.4);
  charC = mix(charC, vec3(0.055, 0.047, 0.042), (1.0 - smoothstep(0.0, 0.3, s.r)) * 0.7);
  vec3 glowC = vec3(1.0, 0.38, 0.07) * glow * 1.6 + vec3(0.45, 0.06, 0.015) * (cl * 0.45 + roll * 0.25) * bed * 0.6;
  // the ignition's flash over everything that just lit
  float ign = ignAt(wp.xz) * smoothstep(0.25, 0.75, fbm3(vec3(wp.xz * 2.2, 11.0)));
  glowC += vec3(0.6, 0.16, 0.02) * ign * ign * (0.7 + 0.3 * n);
  // the flash covers (Codex: at 0.05 s it "reads as a faint dusty disturbance": additive light on the pale floor washed
  // to cream): a saturated orange sheet hugging the ground, a little wider than the cells, before the char comes in
  float flash = smoothstep(0.15, 0.5, ignAt(wp.xz) * 0.5 + ignB * 0.5 + (n - 0.5) * 0.5 + (nf - 0.5) * 0.2);
  // smoky toward the rim: the char's dark thins out into a soot haze rather than ending
  float a = rim * mix(0.55, 0.96, smoothstep(0.35, 0.9, m));
  // and past it, a faint soot haze where the char is near
  float soot = smoothstep(0.02, 0.5, near + (n - 0.5) * 0.3) * 0.2 * (1.0 - rim);
  vec3 col = charC * a + vec3(0.03, 0.024, 0.02) * soot;
  a += soot * (1.0 - a);
  col = mix(col, vec3(0.85, 0.2, 0.02), flash * 0.85);
  a = mix(a, 1.0, flash * 0.85);
  return vec4(col + glowC, a);
}`;

interface Box { x0: number; z0: number; x1: number; z1: number }
/** A patch of fire: the box round its cells (three's x, z) with the flames' reach past them, the ground's height at the box's middle and how it leans, u up per u along x and z. */
export interface FirePatch extends Box { y: number; leanX: number; leanZ: number }

/** The burning cells gathered into patches, the biggest first. */
export function patchesOf(g: Pick<SurfGrid, 'burning' | 'count' | 'dims' | 'gridSize'>): FirePatch[] {
  const L = g.burning.image.data as Float32Array, gw = g.gridSize.x, bins = new Map<number, number[]>();
  const X = (i: number): number => g.dims.x + ((L[i * 4] % gw) + 0.5) * g.dims.z, Z = (i: number): number => g.dims.y + (Math.floor(L[i * 4] / gw) + 0.5) * g.dims.z;
  const key = (bx: number, bz: number): number => (bx + 2048) * 4096 + bz + 2048;
  for (let i = 0; i < g.count; i++) { const k = key(Math.floor(X(i) / BIN), Math.floor(Z(i) / BIN)), b = bins.get(k); if (b) b.push(i); else bins.set(k, [i]); }
  // bins that touch are one patch
  const patches: number[][] = [], seen = new Set<number>();
  for (const first of bins.keys()) {
    if (seen.has(first)) continue;
    seen.add(first);
    const cells: number[] = [], todo = [first];
    while (todo.length) {
      const k = todo.pop()!;
      cells.push(...bins.get(k)!);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const n = k + dx * 4096 + dz; if (bins.has(n) && !seen.has(n)) { seen.add(n); todo.push(n); } }
    }
    patches.push(cells);
  }
  patches.sort((p, q) => q.length - p.length);
  if (patches.length > PATCHES) patches.push(patches.splice(PATCHES - 1).flat());
  // a volume draws every flame inside its box, so patches whose boxes meet are one, or they would be drawn twice
  const boxOf = (cells: readonly number[]): Box => {
    const o = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
    for (const i of cells) { const x = X(i), z = Z(i); o.x0 = Math.min(o.x0, x - 1.5); o.x1 = Math.max(o.x1, x + 1.5); o.z0 = Math.min(o.z0, z - 1.5); o.z1 = Math.max(o.z1, z + 1.5); }
    return o;
  };
  const boxes = patches.map(boxOf);
  for (let i = 0; i < patches.length; i++) for (let k = i + 1; k < patches.length; k++) {
    const a = boxes[i], b = boxes[k];
    if (a.x0 >= b.x1 || b.x0 >= a.x1 || a.z0 >= b.z1 || b.z0 >= a.z1) continue;
    patches[i] = patches[i].concat(patches[k]);
    boxes[i] = { x0: Math.min(a.x0, b.x0), z0: Math.min(a.z0, b.z0), x1: Math.max(a.x1, b.x1), z1: Math.max(a.z1, b.z1) };
    patches.splice(k, 1); boxes.splice(k, 1);
    i = -1; break; // (grown, it may meet others)
  }
  /** The plane that lies best on some cells' ground (least squares): its height at (x, z), and how it leans. */
  const plane = (cells: readonly number[]): { at: (x: number, z: number) => number; leanX: number; leanZ: number } => {
    let mx = 0, mz = 0, my = 0, xx = 0, zz = 0, xz = 0, xy = 0, zy = 0;
    for (const i of cells) { mx += X(i) / cells.length; mz += Z(i) / cells.length; my += L[i * 4 + 3] / cells.length; }
    for (const i of cells) { const x = X(i) - mx, z = Z(i) - mz, y = L[i * 4 + 3] - my; xx += x * x; zz += z * z; xz += x * z; xy += x * y; zy += z * y; }
    const det = xx * zz - xz * xz, lean = (v: number): number => (det < 1e-3 ? 0 : Math.max(-STEEPEST, Math.min(STEEPEST, v / det)));
    const leanX = lean(xy * zz - zy * xz), leanZ = lean(zy * xx - xy * xz);
    return { at: (x, z) => my + leanX * (x - mx) + leanZ * (z - mz), leanX, leanZ };
  };
  return patches.map((cells, n) => {
    const { x0, z0, x1, z1 } = boxes[n], my = cells.reduce((sum, i) => sum + L[i * 4 + 3], 0) / cells.length;
    let p = plane(cells);
    // over an edge no plane fits both levels: it stands on the one most of it lies on
    if (cells.some((i) => Math.abs(p.at(X(i), Z(i)) - L[i * 4 + 3]) > EDGE)) {
      const up = cells.filter((i) => L[i * 4 + 3] > my), down = cells.filter((i) => L[i * 4 + 3] <= my);
      p = plane(up.length >= down.length ? up : down);
    }
    return { x0, z0, x1, z1, y: p.at((x0 + x1) / 2, (z0 + z1) / 2), leanX: p.leanX, leanZ: p.leanZ };
  });
}

export class FireFloor {
  readonly group = new THREE.Group();
  readonly bed: GroundDecal;
  /** The flames: a low volume of burning gas (GAS_FRAG), as the wave's; not a sheet, not a carpet of sprites. */
  readonly flames = new THREE.Group();
  private patches: { mesh: THREE.Mesh; gy: THREE.IUniform<number>; lean: THREE.IUniform<THREE.Vector2>; small: THREE.IUniform<number>; c: THREE.IUniform<THREE.Vector3>; h: THREE.IUniform<THREE.Vector3> }[] = [];
  private G: Record<string, THREE.IUniform>;
  private embers: ParticleBatch;
  /** Smoke wisps going out, and the cells they rise from (FLOOR_SMOKE). */
  private smoke: ParticleBatch;
  private smokeList = new THREE.DataTexture(new Float32Array(SMOKE_CELLS * 4), 32, 32, THREE.RGBAFormat, THREE.FloatType);
  private smokeN = 0;
  private U: Record<string, THREE.IUniform>;
  /** 1 while a cell is still in its ignition's flash: at 0 the shaders needn't look for one. */
  private flare = { value: 0 };
  /** Seconds each burning cell (in the burning list's order) has been lit. */
  private ages = new THREE.DataTexture(new Float32Array(MAX_BURNING * 4), 64, 64, THREE.RGBAFormat, THREE.FloatType);
  /** Per grid cell: r how far it has flared up (0..1), g its char (1 while burning, fading after). */
  private char: THREE.DataTexture | null = null;
  /** Sim time each burning cell was first seen lit; when each gone-out cell went out, and how charred it was then. */
  private lit = new Map<number, number>();
  private out = new Map<number, [went: number, charred: number]>();
  /** The char a burning cell still had from the fire before: a cell lit again goes on from there. */
  private had = new Map<number, number>();
  /** The char texture is all zero (nothing to upload until a cell lights). */
  private blank = false;
  /** Seconds the most recently lit cell has burned (Infinity when none). */
  private youngest = Infinity;
  /** The sim time of the last frame (-Infinity before the first). */
  private lastT = -Infinity;

  constructor(private grid: SurfGrid, seed: number) {
    this.U = {
      uClock: { value: 0 }, uBurn: { value: grid.burning }, uAge: { value: this.ages }, uSurf: { value: null }, uSurfDims: { value: grid.dims }, uSurfSize: { value: grid.gridSize }, uOrigin: { value: grid.origin },
    };
    this.bed = new GroundDecal({ look: BED, noise: NOISE_TEX, uniforms: { ...this.U, ...NOISE_U, uChar: { value: null }, uCracks: { value: FIRE_TEX.cracks }, uBare: BARE_STEPS } }, grid.heightAt);
    this.G = { ...this.U, ...FX_U, uSeed: { value: seed }, uChar: { value: null }, uH: { value: FLAME_H }, uFlare: this.flare };
    for (let i = 0; i < PATCHES; i++) {
      const gy = { value: 0 }, lean = { value: new THREE.Vector2() }, small = { value: 0 }, c = { value: new THREE.Vector3() }, h = { value: new THREE.Vector3(1, 1, 1) };
      const mesh = gasMesh({ ...this.G, ...NOISE_U, uGy: gy, uLean: lean, uSmall: small, uBoxC: c, uBoxH: h });
      mesh.visible = i === 0;
      this.patches.push({ mesh, gy, lean, small, c, h });
      this.flames.add(mesh);
    }
    this.embers = new ParticleBatch({ motion: FLOOR_EMBER, look: LOOK_EMBER, cap: MAX_BURNING * EMBERS_PER_CELL, order: 2, uniforms: this.U });
    this.embers.u.uSeed.value = seed + 7; this.bed.u.uSeed.value = seed;   // the bed's underglow follows the gas's clusters
    this.smoke = new ParticleBatch({ motion: FLOOR_SMOKE, look: LOOK_WISP, cap: SMOKE_CELLS * WISPS, order: 1, soft: 0.5, uniforms: { ...this.U, uSmoke: { value: this.smokeList }, uSheet: { value: FIRE_TEX.smokeburn } } });
    this.smoke.u.uSeed.value = seed + 13;
    this.group.add(this.bed.mesh, this.flames, this.embers.mesh, this.smoke.mesh);
    this.bed.mesh.name = 'floor.bed'; this.flames.name = 'floor.gas'; this.embers.mesh.name = 'floor.embers'; this.smoke.mesh.name = 'floor.smoke';   // ?fxoff= (view3d/fx-off.ts)
  }

  /** Forget every cell's lighting and going out (a lab drawing another world): the next frame starts from nothing. */
  reset(): void { this.lit.clear(); this.out.clear(); this.had.clear(); this.blank = false; this.lastT = -Infinity; }

  /** Quads drawn this frame. */
  get drawn(): number { return this.embers.count + this.smoke.count; }

  /** One frame at time t (sim seconds): the grid must have been updated from the sim this frame. */
  update(t: number, lights: SpellLights | null): void {
    const g = this.grid;
    this.U.uClock.value = t; this.U.uSurf.value = g.grid;
    const box = this.noteAges(t);
    this.flare.value = this.youngest < GROW ? 1 : 0;
    this.bed.u.uChar.value = this.char; this.G.uChar.value = this.char;
    this.bed.cover(box);
    this.flames.visible = !!box && g.count > 0;
    if (this.flames.visible) this.standOn(patchesOf(g));
    this.embers.count = g.count * EMBERS_PER_CELL;
    this.smoke.count = this.smokeN * WISPS;
    this.group.visible = !!box;
    if (!lights || !g.count) return;
    // light: the burning cells binned 3 u square, the biggest few bins each a light at their middle
    const L = g.burning.image.data as Float32Array, bins = new Map<number, [number, number, number, number, number]>();
    for (let i = 0; i < g.count; i++) {
      const c = L[i * 4], gw = g.gridSize.x, x = g.dims.x + ((c % gw) + 0.5) * g.dims.z, z = g.dims.y + (Math.floor(c / gw) + 0.5) * g.dims.z;
      const key = Math.floor(x / 3) * 4096 + Math.floor(z / 3), b = bins.get(key) ?? [0, 0, 0, 0, 0];
      b[0] += x; b[1] += z; b[2] += L[i * 4 + 3]; b[3] += L[i * 4 + 1]; b[4]++; bins.set(key, b);
    }
    // the ignition's flash of light, while the newest cells are still flaring
    if (this.youngest < GROW && box) {
      const cx = (box.x0 + box.x1) / 2, cz = (box.z0 + box.z1) / 2;
      lights.add(cx, g.heightAt(cx, cz) + 1.2, cz, 0xff6a20, 3.5 * (1 - this.youngest / GROW), Math.max(box.x1 - box.x0, box.z1 - box.z0) / 2 + 3);
    }
    for (const b of [...bins.values()].sort((p, q) => q[4] - p[4]).slice(0, 4)) {
      const k = b[4], flick = 0.85 + 0.15 * Math.sin(t * 13 + b[0]) * Math.sin(t * 5.1 + b[1]);
      lights.add(b[0] / k, b[2] / k + 1.0, b[1] / k, 0xff8030, Math.min(5, 0.08 * k) * (b[3] / k) * flick, 6);
    }
  }

  /** The gas's boxes: one over each patch, from the floor to above the tallest tongue. */
  private standOn(list: FirePatch[]): void {
    const H = FLAME_H * 1.5 + 0.4;
    this.patches.forEach((p, i) => {
      const q = list[i];
      p.mesh.visible = !!q;
      if (!q) return;
      const hx = (q.x1 - q.x0) / 2, hz = (q.z1 - q.z0) / 2, rise = Math.abs(q.leanX) * hx + Math.abs(q.leanZ) * hz;
      p.gy.value = q.y; p.lean.value.set(q.leanX, q.leanZ);
      p.small.value = SMALL.lit * Math.max(0, Math.min(1, (SMALL.to - Math.max(hx, hz)) / (SMALL.to - SMALL.from)));
      p.c.value.set((q.x0 + q.x1) / 2, q.y + H / 2 - 0.1, (q.z0 + q.z1) / 2);
      p.h.value.set(hx, H / 2 + rise, hz);
    });
  }

  /**
   * Notes when each cell lit and went out (see the file's docblock), fills the ages and char textures, and returns the
   * box round everything still drawn (burning or charred), or null.
   */
  private noteAges(t: number): { x0: number; z0: number; x1: number; z1: number } | null {
    const g = this.grid, gw = g.gridSize.x, gh = g.gridSize.y, L = g.burning.image.data as Float32Array, A = this.ages.image.data as Float32Array;
    if (!gw || !gh) return null;
    if (!this.char || this.char.image.width !== gw || this.char.image.height !== gh) {
      this.char?.dispose();
      this.char = new THREE.DataTexture(new Uint8Array(gw * gh * 4), gw, gh, THREE.RGBAFormat);
      this.char.magFilter = this.char.minFilter = THREE.LinearFilter;
      this.blank = false;
    }
    // a cell new since the last frame just lit; one the view finds after a gap (its first frame, a frozen shot, a jump)
    // has been burning a while, and is drawn grown
    const watching = t >= this.lastT && t - this.lastT <= 0.25;
    this.lastT = t;
    const px = this.char.image.data as Uint8Array, now = new Set<number>();
    this.youngest = Infinity;
    for (let i = 0; i < g.count; i++) {
      const c = g.worldCell(L[i * 4]);
      now.add(c);
      let t0 = this.lit.get(c);
      if (t0 === undefined || t0 > t) { t0 = watching ? t : -1e9; this.lit.set(c, t0); }
      const was = this.out.get(c); if (was) { this.had.set(c, was[1] * Math.max(0, 1 - (t - was[0]) / CHAR_LIFE)); this.out.delete(c); }
      A[i * 4] = t - t0;
      this.youngest = Math.min(this.youngest, t - t0);
    }
    // the char comes in behind the ignition's flash, not with it
    const into = takesMarks() ? GRASS_IN : CHAR_IN, charred = (c: number, t0: number) => Math.max(this.had.get(c) ?? 0, Math.min(1, (t - t0 - 0.06) / into));
    for (const [c, t0] of this.lit) if (!now.has(c)) { if (t0 <= t && g.localCell(c) >= 0) this.out.set(c, [t, charred(c, t0)]); this.lit.delete(c); this.had.delete(c); }
    if (!this.lit.size && !this.out.size && this.blank) return null;
    this.blank = !this.lit.size && !this.out.size;
    px.fill(0);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    // b: the ignition, 1 as a cell lights, gone after GROW (its own channel: read from r, the filtered grid's edges
    // looked freshly lit and flashed)
    const mark = (c: number, grow: number, char: number, ign = 0) => {
      px[c * 4] = Math.round(Math.min(1, grow) * 255); px[c * 4 + 1] = Math.round(char * 255); px[c * 4 + 2] = Math.round(Math.max(0, Math.min(1, ign)) * 255);
      const x = g.dims.x + ((c % gw) + 0.5) * g.dims.z, z = g.dims.y + (Math.floor(c / gw) + 0.5) * g.dims.z;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    };
    for (const [c, t0] of this.lit) mark(g.localCell(c), (t - t0) / GROW, charred(c, t0), 1 - (t - t0) / GROW);
    // the smoke list: some of the cells dying (their last second) or gone out
    const S = this.smokeList.image.data as Float32Array, pick = (c: number) => (Math.imul(c, 2654435761) >>> 0) % 100 < 22;
    let sn = 0;
    for (let i = 0; i < g.count && sn < SMOKE_CELLS; i++) {
      const c = L[i * 4], life = L[i * 4 + 1];
      if (life >= 1 || !pick(g.worldCell(c))) continue;
      S[sn * 4] = c; S[sn * 4 + 1] = -life; S[sn * 4 + 2] = L[i * 4 + 3]; sn++;
    }
    for (const [world, [t1, black]] of this.out) {
      const c = g.localCell(world);
      const k = (t - t1) / CHAR_LIFE;
      if (c < 0 || k >= 1 || k < 0) { this.out.delete(world); continue; }
      mark(c, 1, black * (1 - k));
      if (sn < SMOKE_CELLS && pick(world)) {
        S[sn * 4] = c; S[sn * 4 + 1] = t - t1; S[sn * 4 + 2] = g.heightAt(g.dims.x + ((c % gw) + 0.5) * g.dims.z, g.dims.y + (Math.floor(c / gw) + 0.5) * g.dims.z); sn++;
      }
    }
    if (sn || this.smokeN) this.smokeList.needsUpdate = true;
    this.smokeN = sn;
    this.char.needsUpdate = true;
    if (g.count) this.ages.needsUpdate = true;
    return x0 === Infinity ? null : { x0: x0 - 1.5, z0: z0 - 1.5, x1: x1 + 1.5, z1: z1 + 1.5 };
  }

  dispose(): void { this.bed.dispose(); for (const { mesh } of this.patches) { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); } this.embers.dispose(); this.smoke.dispose(); this.smokeList.dispose(); this.ages.dispose(); this.char?.dispose(); }
}
