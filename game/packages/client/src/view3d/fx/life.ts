/**
 * Life's casts in 3D, a first pass built to Codex's sheets (docs/reference/spell-concepts/life/; the picks below are
 * their panels). Life is what grows: it heals whatever it touches, friend or foe, the mirror of Fire. Palette:
 * warm spring green and gold-white light (Life #5fe07a), never Arcane's pink, Earth's brown or a flat neon green.
 *
 * - **The Life beam** (Force, a channel; pick 3): a river of
 *   warm glowing motes like pollen or fireflies streaming from the staff to what it heals, denser at the core, drifting
 *   in loose waves, over a soft green-gold glow; more motes and a wider river with runes; the target lit warmly.
 * - **The Healing ring** (Area; pick 2): a soft rolling wave of green-gold air going out from the
 *   caster, swirling, with leaves of light and motes riding it up and out.
 * - **The Healing palm** (the burst; an arc of the ring): the same wave cut to the aimed fan, as Water's and
 *   Cold's bursts cut their rings.
 * - **The Healing spring** (Place, a lingering zone; pick 1): a meadow of glowing grass and small flowers of light
 *   growing up through the paving, swaying, motes rising, wilting as the zone ends (Fire's burning ground, reversed).
 * - **Heal** (Self; pick 4): petals of light spiralling up round the caster and opening as a blossom over their head.
 * - **Healed** (pick 2 with 4's rim): warm motes rising off any body a Life heal touches, and a soft glow on it.
 *
 * Every part is a pure function of the effect clock, the sim's events and seeds (rollback and frozen frames draw it
 * exactly); records are kept per tick and cut back on a rewind. Knobs (Studio): `3d.life.beam.*`, `.ring.*`,
 * `.spring.*`, `.self.*`, `.healed.*`, named after the meshes they tune.
 */
import * as THREE from 'three';
import { EL, KIND, MAX_SEATS, N_EL, PHASE, SHAPES, ZONE, specOf, type SpellSpec, type World } from '@wizard-sim/sim';
import { BeamStrip } from './beam-strip';
import { GroundDecal, type HeightAt } from './decal';
import { knobUniforms } from './knobs3d';
import type { SpellLights } from './lights';
import { NovaRing } from './nova-ring';
import { ParticleBatch } from './particles';
import { RING, RingTracker, burstLead, centerAt, type RingRec } from './ring-shape';
import { selfDraws } from './self-mix';
import { sprayDrop } from '../../spray-drop';
import { bodyHeight } from '../hud-marks';

/** A heal of Life alone (no other element lending its shape or payload). */
const pureLife = (s: SpellSpec | null | undefined): boolean => !!s && !!s.heal && s.counts[EL.life - 1] > 0 && Array.from(s.counts).every((c, i) => c === 0 || i === EL.life - 1);
/** Plain Life's beam (the Life beam). */
export const isLifeBeam = (s: SpellSpec | null | undefined): boolean => !!s && s.shape === 'beam' && pureLife(s);
/** A heal Life leads, whatever extras it carries (their colours on some of its leaves and motes: EXTRAS). */
const lifeLed = (s: SpellSpec | null | undefined): boolean => !!s && !!s.heal && s.form === EL.life;
/** Life's ring (the Healing ring), with or without extras. */
export const isLifeNova = (s: SpellSpec | null | undefined): boolean => !!s && s.shape === 'nova' && lifeLed(s);
/** Life's burst (the Healing palm, with or without extras: shape 'palm', a narrow cone 3 u long; the sim marks it with a burst event 1.5 u ahead). */
export const isLifePalm = (s: SpellSpec | null | undefined): boolean => !!s && s.shape === 'palm' && lifeLed(s);
/** A burst Life leads (the Healing tremor: Earth lends it the line; life.ts draws it as Healing rings sprouting along it). */
export const isLifeBurst = (e: { text?: string; els?: number }): boolean => e.text === 'imbue' && burstLead(e.els ?? 0) === EL.life;
/** A self cast with Life in it: Heal, alone, whatever else it holds (self-mix.ts). The sim compiles Life alone without
 * the heal flag (form 0, look 0), so this reads the counts. */
export const isLifeSelf = (s: SpellSpec | null | undefined): boolean => selfDraws(s, EL.life);
/** A spring zone with Life in it (the Healing spring, alone or carrying extras: their colours on some of its blades,
 * flowers and motes, drawSprings). */
export const isLifeSpring = (w: World, k: number): boolean => w.zones.type[k] === ZONE.spring && w.zones.els[k * N_EL + EL.life - 1] > 0;

/** Each extra element's colour in the meadow (linear, glowing; after docs/systems/spell-look.md's palettes). */
const EXTRA_COL: Partial<Record<number, [number, number, number]>> = {
  [EL.fire]: [1.9, 0.32, 0.06], [EL.cold]: [0.75, 1.15, 1.6], [EL.arcane]: [1.5, 0.25, 1.3], [EL.earth]: [0.85, 0.55, 0.25],
  [EL.water]: [0.25, 0.75, 1.4], [EL.lightning]: [1.0, 0.8, 1.7], [EL.ice]: [0.7, 1.35, 1.6],
};
const MAX_EXTRAS = 4;
/**
 * A Life cast carrying extras (the spring's meadow, the ring's and palm's riders): uShare of its parts (the extras' runes
 * over all its runes) each take one extra's colour, chosen by its share of the extras' runes (uECum, cumulative). The
 * colours say what the heal also wards against. why: design/2026-12-04-place-extras-arcane-caltrops-spring
 */
const EXTRAS = /* glsl */ `
uniform vec3 uEC[${MAX_EXTRAS}]; uniform vec4 uECum; uniform float uShare;
vec4 extraOf(float k, float salt) {
  if (rnd(k, salt) >= uShare) return vec4(0.0);
  float q = rnd(k, salt + 1.0);
  return vec4(q < uECum.x ? uEC[0] : q < uECum.y ? uEC[1] : q < uECum.z ? uEC[2] : uEC[3], 1.0);
}`;
/** EXTRAS' uniforms, one set per drawn cast. */
const extrasUniforms = () => ({ uEC: { value: Array.from({ length: MAX_EXTRAS }, () => new THREE.Vector3()) }, uECum: { value: new THREE.Vector4(1, 1, 1, 1) }, uShare: { value: 0 } });
type ExtrasU = ReturnType<typeof extrasUniforms>;
/** Set EXTRAS' uniforms from a cast's rune counts (`n(e)`: the runes of element id e). */
function setExtras(P: ExtrasU, n: (e: number) => number): void {
  const list: [number, number][] = [];
  let all = 0, ex = 0;
  for (let e = 1; e <= N_EL; e++) {
    const c = n(e);
    all += c;
    if (e !== EL.life && c > 0 && EXTRA_COL[e]) { list.push([e, c]); ex += c; }
  }
  list.sort((a, b) => b[1] - a[1]);
  const shown = list.slice(0, MAX_EXTRAS), sum = shown.reduce((a, [, c]) => a + c, 0), cum = [1, 1, 1, 1];
  let acc = 0;
  shown.forEach(([e, c], i) => { const col = EXTRA_COL[e]!; P.uEC.value[i].set(col[0], col[1], col[2]); acc += c / sum; cum[i] = i === shown.length - 1 ? 1 : acc; });
  P.uECum.value.set(cum[0], cum[1], cum[2], cum[3]);
  P.uShare.value = all > 0 ? ex / all : 0;
}

const KB = knobUniforms('3d.life.beam', {
  uKDensity: [1.6, { min: 0.2, max: 3, help: 'motes a second in the river (more with runes)' }],
  uKSpeed: [1, { min: 0.2, max: 3, help: 'how fast the motes travel to the target' }],
  uKSize: [1, { min: 0.3, max: 3, help: 'mote size' }],
  uKWidth: [1, { min: 0.3, max: 3, help: 'how wide the river spreads (wider with runes)' }],
  uKGlow: [1, { min: 0, max: 3, help: 'brightness of the motes and the soft glow under them' }],
  uKSpread: [1, { min: 0, max: 2, help: 'how varied the motes\' sizes are: a few large soft ones among many small sharp ones (0: all alike)' }],
  uKCords: [3, { min: 0, max: 4, step: 1, help: 'thin glowing cords woven loosely through the river (the user on life-2: "missing the chords in the concept image")' }],
  uKCordWidth: [1.6, { min: 0.3, max: 3, help: 'how thick the cords are' }],
  uKCordGlow: [1.6, { min: 0, max: 3, help: 'how bright the cords are' }],
  uKReach: [1, { min: 0.3, max: 2.5, help: 'how far the cords swing out from the core (life-3: "the chords move outside of it")' }],
  uKCoreWidth: [2.2, { min: 0.2, max: 3, help: 'the core beam\'s width (a thin warm line down the middle, flaring from the staff)' }],
  uKCoreGlow: [1.8, { min: 0, max: 3, help: 'the core beam\'s brightness' }],
  uKLeaves: [0.7, { min: 0, max: 3, help: 'leaves of light drifting in the outer band among the cords' }],
  uKLeafSize: [0.7, { min: 0.3, max: 3, help: 'leaf size' }],
});
const KR = knobUniforms('3d.life.ring', {
  uKDensity: [1.8, { min: 0, max: 4, help: 'leaves and motes riding the wave (was 1; life-2: "too faint")' }],
  uKHeight: [1, { min: 0.3, max: 3, help: 'how tall the wave of air is' }],
  uKGlow: [1.8, { min: 0, max: 4, help: 'the wave\'s brightness (was 1; life-2: "too faint")' }],
  uKGround: [1, { min: 0, max: 3, help: 'a brief green glow on the ground under the front' }],
  uKLife: [1, { min: 0.3, max: 3, help: 'how long the wave and its leaves last' }],
});
const KS = knobUniforms('3d.life.spring', {
  uKDensity: [1, { min: 0.2, max: 3, help: 'blades of grass per square unit' }],
  uKHeight: [1, { min: 0.3, max: 3, help: 'how tall the grass grows' }],
  uKFlowers: [1, { min: 0, max: 4, help: 'share of flowers among the grass' }],
  uKSway: [1, { min: 0, max: 3, help: 'how much the grass sways' }],
  uKGlow: [1, { min: 0, max: 3, help: 'the meadow\'s glow and its rising motes' }],
});
const KF = knobUniforms('3d.life.self', {
  uKPetals: [0.7, { min: 0.3, max: 3, help: 'how many petals (×12)' }],
  uKSize: [1, { min: 0.3, max: 3, help: 'petal size' }],
  uKSpeed: [1, { min: 0.3, max: 3, help: 'how fast they spiral up' }],
  uKHold: [0.35, { min: 0.05, max: 1.5, step: 0.05, help: 'seconds the open blossom stays before it is gone (was 1; life-2: "cut the sustained animation at the end down")' }],
  uKGlow: [1, { min: 0, max: 3, help: 'brightness' }],
});
const KH = knobUniforms('3d.life.healed', {
  uKMotes: [1, { min: 0, max: 3, help: 'motes rising off a healed body' }],
  uKGlow: [1, { min: 0, max: 3, help: 'the soft glow on a healed body' }],
  uKLife: [1, { min: 0.3, max: 3, help: 'how long it shows after the last heal (×0.9 s)' }],
});

/** A soft glowing mote: a gold-white core in a green halo that reaches zero at the quad's edge (added light). */
const MOTE = /* glsl */ `
vec3 moteCol(vec2 uv, float warm) {
  float r2 = dot(uv, uv), core = exp(-r2 * 14.0), halo = max(0.0, (exp(-r2 * 3.0) - 0.0498) / 0.9502);
  return mix(vec3(0.25, 0.95, 0.14), vec3(1.6, 1.55, 0.85), core * (0.3 + 0.35 * warm)) * (halo * 0.95 + core * 0.6);
}
// as moteCol, with a little cover so the green tints the bright sand rather than only lightening it
vec4 mote(vec2 uv, float warm, float k) {
  float r2 = dot(uv, uv), halo = max(0.0, (exp(-r2 * 3.0) - 0.0498) / 0.9502);
  return vec4(moteCol(uv, warm) * k, halo * 0.35 * k);
}`;

// ---- the beam ---------------------------------------------------------------------------------------------------------

const MAX_BEAMS = 8, BEAM_PER = 320;
/** Where the beam leaves the caster (as Arcane's: arcane.ts BEAM_FROM). */
const FROM = { forward: 0.4, height: 1.35 }, HIT_H = 1.0;
/** Where a Healing spray's river ends: low over the ground at its reach. */
const SPRAY_END_H = 0.35;
/**
 * A channel's extras (uBX: share, extra 1's id, extra 2's id, extra 1's part): a share of its motes and leaves each take
 * one extra's colour, as the spring's blades do (EXTRAS). Colours from EXTRA_COL.
 */
const EX_COL = /* glsl */ `
vec3 exCol(float e) {
${Object.entries(EXTRA_COL).map(([e, c]) => `  if (abs(e - ${e}.0) < 0.5) return vec3(${c!.map((v) => v.toFixed(2)).join(', ')});`).join('\n')}
  return vec3(1.0);
}`;
const BEAM_EXTRAS = /* glsl */ `
uniform vec4 uBX[${MAX_BEAMS}];
${EX_COL}
vec4 beamExtra(int i, float k, float salt) {
  vec4 x = uBX[i];
  if (rnd(k, salt) >= x.x) return vec4(0.0);
  return vec4(exCol(rnd(k, salt + 1.0) < x.w ? x.y : x.z), 1.0);
}`;
/** A spray's fan (uBE.z, its half-angle; 0 for the beam): how far across at s, and the beam's own river otherwise. */
const SPRAY_FAN = /* glsl */ `
vec3 fanned(vec3 A, vec3 B, float s, float spread, float u, float h) {
  vec3 d = B - A, dir = normalize(vec3(d.x, 0.0, d.z)), side = vec3(-dir.z, 0.0, dir.x);
  float len = length(vec2(d.x, d.z)), across = sin(spread) * len * pow(s, 0.8);
  // falling in a soft arc from the hands toward the ground at its reach
  vec3 p = A + d * s + side * u * across;
  p.y = mix(A.y, B.y, s * s) + h * (1.0 - s);
  return p;
}`;

const BEAM_MOTION = /* glsl */ `
${KB.glsl}
uniform vec4 uBA[${MAX_BEAMS}];   // start xyz, runes
uniform vec4 uBB[${MAX_BEAMS}];   // end xyz, the time the channel began (s)
uniform vec4 uBE[${MAX_BEAMS}];   // the time it ended (or now), length (u), a spray's half-angle (0: the beam)
uniform float uTime, uNB;
${BEAM_EXTRAS}
${SPRAY_FAN}
Particle emitParticle(float slot, float back) {
  float bi = floor(slot / ${BEAM_PER}.0), j = slot - bi * ${BEAM_PER}.0;
  if (bi >= uNB) return P0();
  int i = int(bi);
  vec3 A = uBA[i].xyz, B = uBB[i].xyz; float n = uBA[i].w, t0 = uBB[i].w, t1 = uBE[i].x, len = max(uBE[i].y, 0.1);
  float speed = 4.5 * uKSpeed, T = len / speed;
  float rate = min((70.0 + 20.0 * n) * uKDensity, (${BEAM_PER}.0 - 2.0) / T);
  float t = uTime - back, kk = floor(t * rate) - j, ts = kk / rate, a = t - ts;
  if (ts < t0 || ts > t1 || a < 0.0 || a > T) return P0();
  float s = a / T;
  vec3 d = B - A, dir = normalize(d), side = normalize(vec3(-dir.z, 0.0, dir.x));
  // the river: denser at its core (two randoms summed), drifting in loose waves, gathered in at both ends
  // tight round the core
  float env = pow(sin(3.14159 * s), 0.6), w = (0.13 + 0.03 * n) * uKWidth;   // across the core's river
  float g1 = rnd(kk, 1.0) + rnd(kk, 2.0) - 1.0, g2 = rnd(kk, 3.0) + rnd(kk, 4.0) - 1.0;
  float wave = sin(s * 8.0 - t * 2.5 + rnd(kk, 5.0) * 2.0);
  vec3 p = A + d * s + side * (g1 * w * 1.7 + wave * w * 0.5) * env + vec3(0.0, (g2 * w * 1.1 + 0.12 * sin(s * 6.0 + t * 1.7 + kk)) * env, 0.0);
  // a spray: the motes spread evenly across its fan, a little wave in each
  if (uBE[i].z > 0.0) p = fanned(A, B, s, uBE[i].z, clamp((rnd(kk, 1.0) * 2.0 - 1.0) * 0.95 + wave * 0.05, -1.0, 1.0), g2 * 0.35);
  Particle o = P0(); o.alive = true; o.pos = p;
  o.data = beamExtra(i, kk, 31.0);
  // sizes: many small sharp motes, a few much larger soft ones (life-2: "different sized particles")
  float big = rnd(kk, 6.0), sz = pow(big, mix(1.0, 6.0, clamp(uKSpread, 0.0, 2.0) * 0.5));
  o.size = (0.035 + 0.2 * uKSpread * sz) * uKSize * (uBE[i].z > 0.0 ? 1.7 : 1.0);   // a spray's motes are bigger: fewer of them cover its fan
  big = sz;
  o.stretch = 0.025 * sz;   // the larger motes trail a short glint (critic r3)
  float tw = 0.65 + 0.35 * sin(t * 11.0 + kk * 1.7);
  o.col = vec4(big, tw * smoothstep(0.0, 0.05, s) * (1.0 - smoothstep(0.92, 1.0, s)), 0.0, 0.0);
  return o;
}`;

/**
 * The cords: two to four thin glowing strands woven loosely through the river (life-beam-1.jpg panel 3), each on its own
 * slow irregular curve round the beam's line, the light flowing along them toward the target, each fading in and out
 * along its length. Drawn as a chain of short glowing pieces (a cord's shape is a pure function of its seed and the clock).
 */
const CORD_PER = 4 * 64;
const CORD_MOTION = /* glsl */ `
${KB.glsl}
uniform vec4 uBA[${MAX_BEAMS}];
uniform vec4 uBB[${MAX_BEAMS}];
uniform vec4 uBE[${MAX_BEAMS}];
uniform float uTime, uNB;
vec3 cordAt(int i, float c, float s, float t, float n) {
  vec3 A = uBA[i].xyz, B = uBB[i].xyz, d = B - A, dir = normalize(d), side = normalize(vec3(-dir.z, 0.0, dir.x));
  // swinging out round the core and back, widest mid-way (the concept's loops)
  float env = pow(sin(3.14159 * s), 0.9), w = (0.42 + 0.06 * n) * uKReach;
  // two incommensurate waves per axis, each cord its own phases and frequencies: loose, never a regular braid
  float f1 = 2.1 + 1.3 * rnd(c, 11.0), f2 = 4.7 + 2.1 * rnd(c, 12.0), p1 = rnd(c, 13.0) * 6.28, p2 = rnd(c, 14.0) * 6.28;
  float sx = sin(s * f1 * 3.14159 - t * 0.9 + p1) * 0.75 + sin(s * f2 * 3.14159 + t * 0.6 + p2) * 0.35;
  float sy = sin(s * (f1 + 0.7) * 3.14159 - t * 0.7 + p2) * 0.55 + sin(s * (f2 - 1.1) * 3.14159 + t * 0.5 + p1) * 0.3;
  return A + d * s + side * sx * w * env + vec3(0.0, sy * w * 0.8 * env, 0.0);
}
Particle emitParticle(float slot, float back) {
  float bi = floor(slot / ${CORD_PER}.0), j = slot - bi * ${CORD_PER}.0;
  if (bi >= uNB) return P0();
  int i = int(bi);
  float c = floor(j / 64.0), m = j - c * 64.0, n = uBA[i].w, t0 = uBB[i].w, t1 = uBE[i].x, t = uTime - back;
  if (c >= uKCords || t < t0 || t > t1 + 0.3 || uBE[i].z > 0.0) return P0();   // a spray has no cords
  float s = (m + 0.5) / 64.0, ds = 1.0 / 64.0;
  vec3 p = cordAt(i, c + bi * 7.0, s, t, n), q = cordAt(i, c + bi * 7.0, s + ds, t, n);
  // the light flowing along it: brighter bands drifting toward the target; fading in and out along its length
  float flow = 0.55 + 0.45 * sin(s * 18.0 - t * 7.0 * uKSpeed + c * 2.0);
  float along = smoothstep(0.0, 0.12, s) * (1.0 - smoothstep(0.88, 1.0, s)) * (0.35 + 0.65 * smoothstep(0.2, 0.6, sin(s * (3.0 + c) * 3.14159 + c * 1.7 - t * 0.8) * 0.5 + 0.5));
  float on = smoothstep(t0, t0 + 0.2, t) * (1.0 - smoothstep(t1, t1 + 0.3, t));
  Particle o = P0(); o.alive = true; o.pos = (p + q) * 0.5;
  vec3 v = (viewMatrix * vec4(q - p, 0.0)).xyz;
  o.rot = atan(v.y, v.x) - 1.5708;
  o.size = length(q - p) * 0.62; o.aspect = 0.06 * uKCordWidth / max(o.size, 1e-3);
  o.col = vec4(flow * along * on, 0.0, 0.0, 0.0);
  return o;
}`;

const CORD_LOOK = /* glsl */ `
${KB.glsl}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float across = max(0.0, 1.0 - abs(uv.x)), m = across * across;
  // gold that covers (critic r1): a deep gold body, a narrow bright glint along the middle
  float k = clamp(col.x * 1.6 * uKCordGlow, 0.0, 1.0), a = m * k * 0.72;
  vec3 gold = mix(vec3(0.65, 0.26, 0.012), vec3(1.0, 0.62, 0.08), m * m);
  return vec4(gold * a + vec3(1.2, 0.95, 0.4) * pow(m, 6.0) * k * 0.4, a);
}`;

/**
 * Leaves of light: small leaves drifting toward the target in the outer band among the
 * cords, tumbling, never at the core.
 */
const LEAF_PER = 40;
const LEAF_MOTION = /* glsl */ `
${KB.glsl}
uniform vec4 uBA[${MAX_BEAMS}];
uniform vec4 uBB[${MAX_BEAMS}];
uniform vec4 uBE[${MAX_BEAMS}];
uniform float uTime, uNB;
${BEAM_EXTRAS}
${SPRAY_FAN}
Particle emitParticle(float slot, float back) {
  float bi = floor(slot / ${LEAF_PER}.0), j = slot - bi * ${LEAF_PER}.0;
  if (bi >= uNB) return P0();
  int i = int(bi);
  vec3 A = uBA[i].xyz, B = uBB[i].xyz; float n = uBA[i].w, t0 = uBB[i].w, t1 = uBE[i].x, len = max(uBE[i].y, 0.1);
  float speed = 2.2 * uKSpeed, T = len / speed;
  float rate = min((9.0 + 3.0 * n) * uKLeaves, (${LEAF_PER}.0 - 2.0) / T);
  if (rate <= 0.0) return P0();
  float t = uTime - back, kk = floor(t * rate) - j, ts = kk / rate, a = t - ts;
  if (ts < t0 || ts > t1 || a < 0.0 || a > T) return P0();
  float s = a / T;
  vec3 d = B - A, dir = normalize(d), side = normalize(vec3(-dir.z, 0.0, dir.x));
  // in the outer band: an angle round the core and a radius between the river and the cords' reach, turning slowly
  float env = pow(sin(3.14159 * s), 0.8), R = (0.22 + 0.32 * rnd(kk, 1.0)) * (0.42 + 0.06 * n) * uKReach / 0.42 * 0.9;
  float th = rnd(kk, 2.0) * 6.2831853 + a * (rnd(kk, 3.0) - 0.5) * 2.0;
  vec3 p = A + d * s + (side * cos(th) + vec3(0.0, sin(th) * 0.8, 0.0)) * R * env;
  if (uBE[i].z > 0.0) p = fanned(A, B, s, uBE[i].z, rnd(kk, 1.0) * 2.0 - 1.0, sin(th) * 0.3);
  Particle o = P0(); o.alive = true; o.pos = p;
  o.data = beamExtra(i, kk, 37.0);
  o.size = (0.1 + 0.07 * rnd(kk, 4.0)) * uKLeafSize; o.aspect = 0.55;
  o.rot = rnd(kk, 5.0) * 6.28 + a * (rnd(kk, 6.0) - 0.5) * 8.0;
  float flip = abs(sin(a * (3.0 + 4.0 * rnd(kk, 7.0)) + rnd(kk, 8.0) * 6.28));   // tumbling: its face turning toward and away
  o.col = vec4(0.35 + 0.65 * flip, smoothstep(0.0, 0.08, s) * (1.0 - smoothstep(0.85, 1.0, s)), rnd(kk, 9.0), 0.0);
  return o;
}`;

const LEAF_LOOK = /* glsl */ `
${KB.glsl}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  // a leaf: pointed at both ends (uv.y along it), squashed by its tumble (col.x), a green body with gold edges and midrib
  vec2 q = vec2(uv.x / max(col.x, 0.15), uv.y);
  float e = q.x * q.x + q.y * q.y * 0.55 + abs(q.y) * 0.2, m = 1.0 - smoothstep(0.75, 1.0, e);
  float rim = smoothstep(0.45, 0.85, e) * m, rib = exp(-q.x * q.x * 50.0) * m;
  // carrying an extra: the leaf's body in its colour, the gold edges kept
  vec3 body = data.w > 0.5 ? data.xyz * 0.55 : vec3(0.16, 0.5, 0.04);
  vec3 c = mix(body, vec3(1.25, 0.85, 0.12), max(rim, rib * 0.7)) * (0.7 + 0.3 * col.x);
  float a = m * col.y * uKGlow;
  return vec4(c * a, a * 0.92);
}`;

const BEAM_LOOK = /* glsl */ `
${KB.glsl}
${MOTE}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  // the beam's pollen: gold sparks, a white-gold core in a warm gold halo (the concept is gold, the green is in the air)
  float r2 = dot(uv, uv), core = exp(-r2 * 16.0), halo = max(0.0, (exp(-r2 * 3.0) - 0.0498) / 0.9502);
  // carrying an extra: its colour in the halo round the white-gold core
  vec3 c = (data.w > 0.5 ? data.xyz * 0.6 : vec3(0.9, 0.5, 0.03)) * halo * 0.7 + vec3(1.5, 1.2, 0.45) * core;
  float k = col.y * uKGlow;
  return vec4(c * k, (halo * 0.45 + core * 0.3) * k);
}`;

const BEAM_GLOW = /* glsl */ `
${KB.glsl}
uniform float uW, uOn, uFan;
vec4 look(float along, float across, float len) {
  float ends = smoothstep(-0.1, 0.5, along) * (1.0 - smoothstep(len - 0.4, len + 0.2, along));
  if (uFan > 0.5) {
    // a spray's bed: a soft green-gold mist widening with the fan, no glint
    float s = clamp(along / max(len, 0.1), 0.0, 1.0), fw = uW * (0.12 + 0.88 * pow(s, 0.8));
    float bed = exp(-pow(across / max(fw, 0.001), 2.0) * 2.0) * ends * uOn * uKGlow;
    float cover = clamp(bed * 0.6, 0.0, 0.6);
    return vec4(mix(vec3(0.18, 0.4, 0.04), vec3(0.7, 0.5, 0.06), 0.35 + 0.3 * (1.0 - s)) * cover + vec3(0.35, 0.6, 0.1) * bed * 0.25, cover);
  }
  float m = max(0.0, (exp(-pow(across / uW, 2.0) * 2.0) - 0.0059) / 0.9941) * ends * uOn * uKGlow;
  // the core (critic r1): a covering green-to-gold bed, widest mid-way, so the gold survives the bright sand (added
  // light alone tone-maps to cream), with a restrained gold glint down the middle
  float s = clamp(along / max(len, 0.1), 0.0, 1.0), shape = 0.35 + 0.65 * pow(max(sin(3.14159 * s), 0.0), 0.6);
  // a broad gold river, but narrow enough that the pollen stays at the core
  float cw = uW * uKCoreWidth * 0.75 * shape;
  float bed = exp(-pow(across / max(cw, 0.001), 2.0) * 2.0), core = exp(-pow(across / max(cw * 0.55, 0.001), 2.0));
  float on = ends * uOn, cover = clamp(bed * on * uKGlow * 0.8, 0.0, 0.85);
  vec3 tint = mix(vec3(0.18, 0.34, 0.025), vec3(0.8, 0.36, 0.012), 0.35 + 0.65 * core);
  float glint = exp(-pow(across / max(cw * 0.07, 0.001), 2.0));
  // the bright glint stays strong: the blind reviewer chose the beam for it (the critic asked for 0.18)
  vec3 emit = vec3(1.0, 0.55, 0.06) * core * on * uKCoreGlow * uKGlow * 0.12 + vec3(1.2, 1.0, 0.45) * glint * on * uKCoreGlow * 0.4 + vec3(0.2, 0.45, 0.04) * m * 0.1;
  return vec4(tint * cover + emit, cover);
}`;

/** A channel's extras for BEAM_EXTRAS: (share, extra 1's id, extra 2's id, extra 1's part of the two). */
function channelExtras(counts: ArrayLike<number>): [number, number, number, number] {
  const list: [number, number][] = [];
  let all = 0;
  for (let e = 1; e <= N_EL; e++) { const c = counts[e - 1] ?? 0; all += c; if (e !== EL.life && c > 0 && EXTRA_COL[e]) list.push([e, c]); }
  list.sort((a, b) => b[1] - a[1]);
  const [x1, x2] = list, ex = list.reduce((a, [, c]) => a + c, 0);
  if (!x1 || all <= 0) return [0, 0, 0, 1];
  return [ex / all, x1[0], x2 ? x2[0] : x1[0], x2 ? x1[1] / (x1[1] + x2[1]) : 1];
}

interface BeamRec { a: THREE.Vector3; b: THREE.Vector3; n: number; t0: number; t1: number; len: number; live: boolean; spread: number; extras: [number, number, number, number] }
interface LifeChannel { slot: number; n: number; age: number; x: number; y: number; ex: number; ey: number; hit: boolean; spread: number; extras: [number, number, number, number] }

/** A Life channel: the Life beam, or the Healing spray (Water, Fire or Cold lending Life its spray), with any extras. */
const isLifeChannel = (s: SpellSpec | null | undefined): boolean => isLifeBeam(s) || (!!s && s.shape === 'spray' && !!s.heal && s.form === EL.life);
/** Life-led sprays (the stand-ins step aside for them). */
export const isLifeSpray = (s: SpellSpec | null | undefined): boolean => !!s && s.shape === 'spray' && !!s.heal && s.form === EL.life;

/**
 * Every Life channel the sim is channelling, by slot (seat × 2, + 1 for its Double's echo), as arcane.ts reads its own.
 * A spray is the beam's river fanned out to the spray's teardrop (`spread`: its half-angle), ending at its reach.
 */
function lifeBeams(w: World): LifeChannel[] {
  const s = w.seats, b = w.bodies, out: LifeChannel[] = [];
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!s.active[i] || s.phase[i] !== PHASE.channel || s.chanTicks[i] < 1) continue;
    const spec = specOf(w, i);
    if (!isLifeChannel(spec)) continue;
    const spray = spec.shape === 'spray', n = Math.max(1, Math.min(5, (spray ? spec.sizeN : spec.power) || 1)), age = s.chanTicks[i] / 60, d = s.double[i];
    const drop = spray ? sprayDrop(n) : null, extras = channelExtras(spec.counts);
    const one = (slot: number, x: number, y: number, ex: number, ey: number) => {
      if (drop) {
        // the spray: from the hands to its reach along the aim (the sim's end mark is where it stops)
        const face = Math.atan2(ey - y, ex - x), reach = Math.min(drop.range, Math.hypot(ex - x, ey - y));
        out.push({ slot, n, age, x, y, ex: x + Math.cos(face) * reach, ey: y + Math.sin(face) * reach, hit: true, spread: drop.half, extras });
        return;
      }
      const reach = Math.min(SHAPES.beamRange, Math.hypot(ex - x, ey - y));
      out.push({ slot, n, age, x, y, ex, ey, hit: reach < SHAPES.beamRange - 0.05, spread: 0, extras });
    };
    one(i * 2, b.x[i], b.y[i], s.chanEndX[i], s.chanEndY[i]);
    if (d >= 0 && b.kind[d] === KIND.double) one(i * 2 + 1, b.x[d], b.y[d], s.dblEndX[i], s.dblEndY[i]);
  }
  return out;
}

// ---- the healing missiles ---------------------------------------------------------------------------------------------

/**
 * Life's heal thrown as a missile (Earth lends it the rock: the healing missile) or as shards (Ice lends it the Shard
 * stream): a seed of gold-white light with a soft green halo, shedding a stream of pollen and the odd leaf behind it, a
 * share of them in the extras' colours (uMx). Where it lands, the Healing ring plays at its burst's radius.
 */
const MAX_SEEDS = 48, SEED_PER = 36, SEED_H = 1.25;   // as the stand-ins' missiles fly
const SEED_MOTION = /* glsl */ `
${KB.glsl}
uniform vec4 uMp[${MAX_SEEDS}];   // where it is (x, y, z), its radius
uniform vec4 uMv[${MAX_SEEDS}];   // its heading (x, z, unit), its extras' share, extra's id
uniform float uTime, uNM;
${EX_COL}
Particle emitParticle(float slot, float back) {
  float mi = floor(slot / ${SEED_PER}.0), j = slot - mi * ${SEED_PER}.0;
  if (mi >= uNM) return P0();
  int i = int(mi);
  vec3 p = uMp[i].xyz, v = vec3(uMv[i].x, 0.0, uMv[i].y), side = vec3(-v.z, 0.0, v.x);
  // small shards still read as seeds of light; a charging seed (no heading) sheds its motes round itself
  float r = max(uMp[i].w, 0.16), t = uTime - back;
  if (dot(v, v) < 0.01) { float th = rnd(j + mi * 41.0, 11.0) * 6.2831853; v = -vec3(cos(th), 0.0, sin(th)); side = vec3(-v.z, 0.0, v.x); }
  Particle o = P0(); o.alive = true;
  if (j < 1.5) {
    // the seed: a bright core, then a soft green halo round it
    o.pos = p; o.size = (j < 0.5 ? 0.6 : 1.6) * r * (0.9 + 0.1 * sin(t * 14.0));
    o.col = vec4(j < 0.5 ? 2.0 : 3.0, 1.0, 0.0, 0.0);
    return o;
  }
  // the trail: each mote leaves the seed in turn and drifts back, out and up, fading
  float ph = fract(t * 1.6 + rnd(j + mi * 41.0, 1.0)), d = ph * (0.8 + 2.5 * r);
  o.pos = p - v * d + side * (rnd(j + mi * 41.0, 2.0) - 0.5) * (0.1 + 0.6 * ph) * (0.5 + r) + vec3(0.0, ph * 0.35 * (rnd(j, 3.0) + 0.3), 0.0);
  bool leaf = rnd(j + mi * 41.0, 4.0) < 0.2;
  o.size = (leaf ? 0.09 + 0.05 * rnd(j, 5.0) : 0.03 + 0.04 * rnd(j, 5.0)) * (0.7 + r);
  o.aspect = leaf ? 0.5 : 1.0;
  o.rot = rnd(j, 6.0) * 6.28 + t * (rnd(j, 7.0) - 0.5) * 6.0;
  o.col = vec4(leaf ? 1.0 : 0.0, (1.0 - ph) * (1.0 - ph), rnd(j, 8.0), 0.0);
  if (rnd(j + mi * 41.0, 9.0) < uMv[i].z) o.data = vec4(exCol(uMv[i].w), 1.0);
  return o;
}`;
const SEED_LOOK = /* glsl */ `
${KB.glsl}
${MOTE}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float r2 = dot(uv, uv), core = exp(-r2 * 10.0), halo = max(0.0, (exp(-r2 * 3.0) - 0.0498) / 0.9502);
  if (col.x > 2.5) return vec4(vec3(0.3, 0.9, 0.12) * halo * 0.8 * uKGlow, halo * 0.3);   // the halo, covering a little so it greens the sand
  if (col.x > 1.5) return vec4(vec3(1.8, 1.7, 1.1) * core * uKGlow, core * 0.2);           // the core
  vec3 tone = data.w > 0.5 ? data.xyz : vec3(0.0);
  if (col.x > 0.5) {
    // a leaf of light, or in an extra's colour
    float e = uv.x * uv.x + uv.y * uv.y * 0.55 + abs(uv.y) * 0.25, m = 1.0 - smoothstep(0.75, 1.0, e), rib = exp(-uv.x * uv.x * 60.0) * m;
    vec3 c = data.w > 0.5 ? mix(tone * 0.6, vec3(1.5, 1.45, 0.9), rib * 0.6) : mix(vec3(0.14, 0.7, 0.08), vec3(1.3, 1.35, 0.6), 0.25 * col.z + rib * 0.8);
    float a = m * col.y * uKGlow;
    return vec4(c * a, a * 0.6);
  }
  if (data.w > 0.5) { float k = col.y * uKGlow; return vec4(mix(tone, vec3(1.6, 1.55, 1.3), core * 0.4) * (halo * 0.95 + core * 0.6) * k, halo * 0.35 * k); }
  return mote(uv, col.z, col.y * uKGlow);
}`;

/** A missile carrying Life's heal (PF.heal: the healing missile, the healing shards). */
export const isLifeSeed = (w: World, j: number): boolean => !!w.missiles.alive[j] && !w.missiles.wait[j] && (w.missiles.flags[j] & 1) !== 0 && w.missiles.els[j * N_EL + EL.life - 1] > 0;
/** A Life heal Earth or Ice throws (its burst on landing is the Healing ring's, drawn here). */
export const isLifeThrown = (s: SpellSpec | null | undefined): boolean => !!s && !!s.heal && s.form === EL.life && (s.shape === 'missile' || s.shape === 'shards');

/** The Healing tremor's sprouts: spacing (u), seconds per u along the line, each ring's radius. */
const TREMOR = { step: 1.1, delay: 0.07, r: 1.1 };
/** A healing missile being wound up (Earth lends Life its charged throw). */
export const isLifeCharge = (s: SpellSpec | null | undefined): boolean => !!s && !!s.heal && s.form === EL.life && s.shape === 'missile';

// ---- the ring and the burst ---------------------------------------------------------------------------------------------

const FAN = /* glsl */ `
uniform float uFace, uHalf;
float fanK(float th) {
  if (uHalf > 3.1) return 1.0;
  float d = abs(atan(sin(th - uFace), cos(th - uFace)));
  return 1.0 - smoothstep(uHalf * 0.85, uHalf * 1.08, d);
}`;

/** The wave of air: a soft green-gold wall, swirling wisps rolling up through it, its top a drifting crest. */
const AIR = /* glsl */ `
${KR.glsl}
uniform float uFade, uClock;
${FAN}
vec4 look(vec2 p) {
  float y = p.y / max(uHeight, 1e-3), fan = fanK(p.x);
  if (uFade <= 0.0 || fan <= 0.0) return vec4(0.0);
  float n = fbm3(vec3(cos(p.x) * 3.0, sin(p.x) * 3.0, y * 1.5 - uClock * 1.2));
  float top = 0.5 + 0.5 * n;
  if (y > top) return vec4(0.0);
  float body = (1.0 - smoothstep(top - 0.3, top, y)) * smoothstep(0.0, 0.1, y);
  float swirl = fbm3(vec3(p.x * 7.0 + y * 2.5 - uClock * 1.8, y * 3.0 - uClock * 0.8, 2.0));
  float wisp = smoothstep(0.5, 0.78, swirl);
  vec3 c = mix(vec3(0.22, 0.75, 0.14), vec3(1.2, 1.35, 0.6), wisp);
  float a = min(1.0, (0.32 + 0.75 * wisp) * body * uFade * fan * uKGlow);
  return vec4(c * a, a * 0.3);
}`;

const N_RIDE = 220;
const RIDE_MOTION = /* glsl */ `
${KR.glsl}
${EXTRAS}
uniform vec3 uC; uniform float uFront, uFade, uAge, uN, uLife;
${FAN}
Particle emitParticle(float k, float back) {
  Particle o = P0();
  if (k > (50.0 + uN * 25.0) * uKDensity) return o;
  float a = uAge - back;
  if (a < 0.0 || uFade <= 0.0) return o;
  float ang = rnd(k, 1.0) * 6.2831853;
  if (fanK(ang) <= 0.0) return o;
  // riding the front, lagging a little, swirling round and rising as the wave rolls out
  float d = uFront * (0.72 + 0.32 * rnd(k, 2.0)), sw = (rnd(k, 3.0) - 0.5) * 2.0 * a;
  float ang2 = ang + sw / max(d, 0.6);
  float y = 0.12 + 0.6 * rnd(k, 4.0) * uKHeight + a * (0.5 + 1.3 * rnd(k, 5.0));
  o.alive = true;
  o.pos = uC + vec3(cos(ang2) * d, y, sin(ang2) * d);
  bool leaf = rnd(k, 6.0) < 0.4;
  o.size = leaf ? 0.14 + 0.07 * rnd(k, 7.0) : 0.05 + 0.05 * rnd(k, 7.0);
  o.aspect = leaf ? 0.5 : 1.0;
  o.rot = rnd(k, 8.0) * 6.28 + a * (rnd(k, 9.0) - 0.5) * 9.0;
  o.col = vec4(leaf ? 1.0 : 0.0, uFade * (1.0 - smoothstep(0.65, 1.0, a / uLife)), rnd(k, 10.0), 0.0);
  o.data = extraOf(k, 21.0);
  return o;
}`;

const RIDE_LOOK = /* glsl */ `
${KR.glsl}
${MOTE}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  if (col.x > 0.5) {
    // a leaf of light: pointed at both ends, a bright midrib, green to gold; carrying an extra, in its colour round a
    // gold-white midrib
    float e = uv.x * uv.x * 1.0 + uv.y * uv.y * 0.55 + abs(uv.y) * 0.25;
    float m = 1.0 - smoothstep(0.75, 1.0, e), rib = exp(-uv.x * uv.x * 60.0) * m;
    vec3 c = data.w > 0.5 ? mix(data.xyz, vec3(1.5, 1.45, 0.9), rib * 0.6) : mix(vec3(0.14, 0.7, 0.08), vec3(1.3, 1.35, 0.6), 0.25 * col.z + rib * 0.8);
    float a = m * col.y * uKGlow;
    return vec4(c * a, a * 0.6);
  }
  if (data.w > 0.5) {
    // a mote in an extra's colour, white at its core
    float r2 = dot(uv, uv), core = exp(-r2 * 14.0), halo = max(0.0, (exp(-r2 * 3.0) - 0.0498) / 0.9502), k = col.y * uKGlow;
    return vec4(mix(data.xyz, vec3(1.6, 1.55, 1.3), core * 0.4) * (halo * 0.95 + core * 0.6) * k, halo * 0.35 * k);
  }
  return mote(uv, col.z, col.y * uKGlow);
}`;

/** Timing (s): the wave thrown out under drag, its life. */
const R = { throw: 0.5, drag: 4, life: 1.1 };
const easeDrag = (a: number, T: number, k: number): number => (1 - Math.exp(-k * a)) / (1 - Math.exp(-k * T));
const ringLife = (): number => R.life * KR.k.uKLife.v + 0.3;

/** A brief green glow on the ground: a band just inside the front and a fainter wash behind it, fading with the wave. */
const RING_GROUND = /* glsl */ `
${KR.glsl}
uniform vec2 uGC; uniform float uGR, uGF, uGFace, uGHalf;
vec4 decal(vec3 wp) {
  if (uGF <= 0.0) return vec4(0.0);
  vec2 d = wp.xz - uGC; float r = length(d);
  if (r > uGR + 0.4) return vec4(0.0);
  if (uGHalf < 3.1) { float dd = abs(atan(sin(atan(d.y, d.x) - uGFace), cos(atan(d.y, d.x) - uGFace))); if (dd > uGHalf * 1.08) return vec4(0.0); }
  float band = exp(-pow((r - uGR * 0.92) / 0.45, 2.0)), wash = 0.25 * (1.0 - smoothstep(0.0, uGR, r));
  float n = 0.7 + 0.3 * vnoise3(vec3(wp.xz * 2.0, 5.0));
  float k = (band + wash) * n * uGF * uKGround;
  return vec4(vec3(0.3, 0.85, 0.15) * k * 0.6, k * 0.22);
}`;

class RingSlot {
  readonly group = new THREE.Group();
  readonly air: NovaRing;
  readonly ride: ParticleBatch;
  readonly F = { uFace: { value: 0 }, uHalf: { value: Math.PI } };
  readonly A = { uFade: { value: 0 }, uClock: { value: 0 }, ...this.F, ...KR.u };
  readonly P = { uC: { value: new THREE.Vector3() }, uFront: { value: 0 }, uFade: { value: 0 }, uAge: { value: 0 }, uN: { value: 3 }, uLife: { value: 1 }, ...extrasUniforms(), ...this.F, ...KR.u };
  readonly G = { uGC: { value: new THREE.Vector2() }, uGR: { value: 1 }, uGF: { value: 0 }, uGFace: { value: 0 }, uGHalf: { value: Math.PI }, ...KR.u };
  readonly ground: GroundDecal;
  private covered = '';
  constructor(seed: number, heightAt: HeightAt) {
    this.air = new NovaRing({ look: AIR, uniforms: this.A, columns: 256, soft: 0.15, order: 2 });
    this.ride = new ParticleBatch({ motion: RIDE_MOTION, look: RIDE_LOOK, cap: N_RIDE, uniforms: this.P, order: 5, soft: 0.1 });
    this.ride.u.uSeed.value = seed; this.ride.count = N_RIDE;
    this.ground = new GroundDecal({ look: RING_GROUND, uniforms: this.G, order: -1, step: 0.25 }, heightAt);
    this.air.mesh.name = 'life.ring'; this.ride.mesh.name = 'life.ring.leaves'; this.ground.mesh.name = 'life.ring.ground';
    this.group.add(this.ground.mesh, this.air.mesh, this.ride.mesh);
  }
  cover(key: string, x: number, z: number, r: number): void {
    if (this.covered === key) return;
    this.covered = key; const p = r + 0.6;
    this.ground.cover({ x0: x - p, z0: z - p, x1: x + p, z1: z + p });
  }
  hide(): void { this.group.visible = false; }
  dispose(): void { this.air.dispose(); this.ride.dispose(); this.ground.dispose(); }
}

// ---- the spring ---------------------------------------------------------------------------------------------------

const N_GRASS = 700, N_SPRING_MOTES = 60;
const GRASS_MOTION = /* glsl */ `
${KS.glsl}
${EXTRAS}
uniform vec3 uC; uniform float uR, uGrow, uFade, uTime, uN;
Particle emitParticle(float k, float back) {
  Particle o = P0();
  if (k >= uN) return o;
  float a = rnd(k, 1.0) * 6.2831853, rr = sqrt(rnd(k, 2.0)) * uR * 0.95;
  // each blade grows in its own moment, the middle first; all of it wilts together as the spring runs out
  float gk = clamp(uGrow * 1.7 - rnd(k, 5.0) * 0.5 - rr / max(uR, 0.1) * 0.3, 0.0, 1.0);
  float edge = 1.0 - smoothstep(0.8, 1.0, rr / max(uR, 0.1));
  bool flower = rnd(k, 3.0) < 0.1 * uKFlowers;
  float h = (flower ? 0.4 + 0.2 * rnd(k, 4.0) : 0.2 + 0.32 * rnd(k, 4.0)) * uKHeight * gk * uFade * (0.55 + 0.45 * edge);
  if (h < 0.01) return o;
  o.alive = true;
  o.pos = uC + vec3(cos(a) * rr, 0.0, sin(a) * rr);
  o.size = h * 0.5;
  o.aspect = flower ? 0.6 : 0.22 + 0.1 * rnd(k, 6.0);
  o.rot = (sin(uTime * 1.6 + o.pos.x * 1.3 + o.pos.z * 0.9) * 0.22 + (rnd(k, 7.0) - 0.5) * 0.3) * uKSway;
  o.col = vec4(flower ? 1.0 : 0.0, gk * uFade, rnd(k, 8.0), 0.0);
  o.data = extraOf(k, 11.0);
  return o;
}`;

const GRASS_LOOK = /* glsl */ `
${KS.glsl}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  // upright: uv.y 0 at the base to 1 at the top
  if (col.x > 0.5) {
    // a flower of light on a thin stem: a five-petal head at the top
    vec2 q = vec2(uv.x, (uv.y - 0.78) * 3.2);
    float r = length(q), th = atan(q.y, q.x), pet = 0.55 + 0.45 * cos(th * 5.0);
    float head = 1.0 - smoothstep(0.45 * pet, 0.62 * pet + 0.12, r), stem = step(uv.y, 0.72) * (1.0 - smoothstep(0.06, 0.16, abs(uv.x)));
    vec3 petal = data.w > 0.5 ? data.xyz : vec3(1.6, 1.3, 0.55);
    vec3 c = head > 0.01 ? mix(vec3(1.7, 1.65, 1.2), petal, smoothstep(0.0, data.w > 0.5 ? 0.25 : 0.5, r)) : vec3(0.3, 0.7, 0.2);
    float m = max(head, stem * 0.8);
    float a = m * col.y;
    return vec4(c * a * uKGlow, a * 0.75);
  }
  // a blade: tapered to the tip, dark green at the root to glowing gold-green at the tip
  float w = 1.0 - uv.y, m = (1.0 - smoothstep(w * 0.4, w + 0.001, abs(uv.x))) * smoothstep(0.0, 0.05, uv.y);
  // a blade carrying an extra: green at the root, the extra's colour glowing up to the tip
  vec3 tip = data.w > 0.5 ? data.xyz * (1.0 + 0.35 * col.z) : mix(vec3(0.6, 1.25, 0.35), vec3(1.35, 1.35, 0.6), col.z);
  vec3 c = mix(vec3(0.12, 0.42, 0.1), tip, data.w > 0.5 ? smoothstep(0.0, 0.7, uv.y) : smoothstep(0.1, 0.95, uv.y));
  float a = m * col.y;
  return vec4(c * a * (0.6 + 0.4 * uKGlow), a * 0.8);
}`;

const SPRING_MOTES = /* glsl */ `
${KS.glsl}
${EXTRAS}
uniform vec3 uC; uniform float uR, uGrow, uFade, uTime;
Particle emitParticle(float k, float back) {
  Particle o = P0();
  if (k > 40.0 * uKGlow) return o;
  float per = 1.6 + rnd(k, 1.0), ph = fract(uTime / per + rnd(k, 2.0)), cyc = floor(uTime / per + rnd(k, 2.0));
  float a = rnd(k + cyc * 13.0, 3.0) * 6.2831853, rr = sqrt(rnd(k + cyc * 13.0, 4.0)) * uR * 0.9;
  o.alive = true;
  o.pos = uC + vec3(cos(a) * rr + sin(ph * 4.0 + k) * 0.08, 0.1 + ph * 1.5, sin(a) * rr);
  o.size = 0.035 + 0.03 * rnd(k, 5.0);
  o.col = vec4(rnd(k, 6.0), sin(3.14159 * ph) * uFade * min(1.0, uGrow * 1.5), 0.0, 0.0);
  o.data = extraOf(k + cyc * 13.0, 14.0);
  return o;
}`;

const MOTES_LOOK = (K: { glsl: string }) => /* glsl */ `
${K.glsl}
${MOTE}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  if (data.w < 0.5) return mote(uv, col.x, col.y * uKGlow);
  // a mote in an extra's colour, white at its core
  float r2 = dot(uv, uv), core = exp(-r2 * 14.0), halo = max(0.0, (exp(-r2 * 3.0) - 0.0498) / 0.9502), k = col.y * uKGlow;
  return vec4(mix(data.xyz, vec3(1.6, 1.55, 1.3), core * 0.4) * (halo * 0.95 + core * 0.6) * k, halo * 0.35 * k);
}`;

/** The meadow's ground: the paving tinted green under the grass, patchy, its edge broken. */
const MEADOW = /* glsl */ `
${KS.glsl}
uniform vec2 uMC; uniform float uMR, uMFade, uMGrow;
vec4 decal(vec3 wp) {
  vec2 d = wp.xz - uMC; float r = length(d) / max(uMR, 0.1);
  if (r > 1.15 || uMFade <= 0.0) return vec4(0.0);
  float edge = 1.0 - smoothstep(0.75, 1.0, r + (vnoise3(vec3(wp.xz * 2.0, 1.0)) - 0.5) * 0.3);
  float patchy = 0.55 + 0.45 * vnoise3(vec3(wp.xz * 1.4, 3.0));
  float m = edge * patchy * uMFade * clamp(uMGrow * 1.5, 0.0, 1.0);
  return vec4(vec3(0.16, 0.4, 0.1) * m * 0.55 + vec3(0.25, 0.5, 0.12) * m * 0.25 * uKGlow, m * 0.42);
}`;

class SpringSlot {
  readonly group = new THREE.Group();
  readonly grass: ParticleBatch;
  readonly motes: ParticleBatch;
  readonly ground: GroundDecal;
  readonly P = {
    uC: { value: new THREE.Vector3() }, uR: { value: 1 }, uGrow: { value: 0 }, uFade: { value: 0 }, uTime: { value: 0 }, uN: { value: 0 },
    ...extrasUniforms(),
    ...KS.u,
  };
  readonly D = { uMC: { value: new THREE.Vector2() }, uMR: { value: 1 }, uMFade: { value: 0 }, uMGrow: { value: 0 }, ...KS.u };
  private covered = '';
  constructor(seed: number, heightAt: HeightAt) {
    this.grass = new ParticleBatch({ motion: GRASS_MOTION, look: GRASS_LOOK, cap: N_GRASS, uniforms: this.P, upright: true, order: 3, soft: 0.05 });
    this.motes = new ParticleBatch({ motion: SPRING_MOTES, look: MOTES_LOOK(KS), cap: N_SPRING_MOTES, uniforms: this.P, order: 5, soft: 0.1 });
    this.ground = new GroundDecal({ look: MEADOW, uniforms: this.D, order: -1, step: 0.25 }, heightAt);
    this.grass.u.uSeed.value = seed; this.motes.u.uSeed.value = seed + 7;
    this.grass.count = N_GRASS; this.motes.count = N_SPRING_MOTES;
    this.grass.mesh.name = 'life.spring'; this.motes.mesh.name = 'life.spring.motes'; this.ground.mesh.name = 'life.spring.ground';
    this.group.add(this.ground.mesh, this.grass.mesh, this.motes.mesh);
  }
  cover(key: string, x: number, z: number, r: number): void {
    if (this.covered === key) return;
    this.covered = key; const p = r * 1.2 + 0.3;
    this.ground.cover({ x0: x - p, z0: z - p, x1: x + p, z1: z + p });
  }
  hide(): void { this.group.visible = false; }
  dispose(): void { this.grass.dispose(); this.motes.dispose(); this.ground.dispose(); }
}

// ---- Heal (self) and healed bodies ---------------------------------------------------------------------------------

const MAX_SELF = 4, SELF_PER = 48;
const SELF_MOTION = /* glsl */ `
${KF.glsl}
uniform vec4 uS[${MAX_SELF}];   // x, ground, z, age (s; below 0: none)
uniform float uSH[${MAX_SELF}]; // the body's height
uniform float uNS;
Particle emitParticle(float slot, float back) {
  float si = floor(slot / ${SELF_PER}.0), j = slot - si * ${SELF_PER}.0;
  if (si >= uNS) return P0();
  int i = int(si); vec4 S = uS[i]; float a = S.w - back, h = uSH[i];
  if (a < 0.0) return P0();
  float N = floor(12.0 * uKPetals), T1 = 0.55 / uKSpeed, gone = T1 + 0.2 + uKHold;
  if (a > gone) return P0();
  Particle o = P0(); o.alive = true;
  vec3 C = S.xyz;
  if (j < N) {
    // a petal: spiralling up round the caster, then opening with the others as a blossom over the head
    float ph = j / N * 6.2831853, ang, r, y, open = 0.0;
    // a staggered spiral through a volume, then a connected blossom whose petals point out from one centre (critic r1)
    // continuous: the climb ends exactly where the blossom opens (critic r3: it jumped from h + 0.6 to h + 0.3)
    if (a < T1) { float q = a / T1, delay = 0.45 * (j / N), z = clamp((q - delay) / (1.0 - delay), 0.0, 1.0); ang = ph + z * 5.5; r = mix(0.85, 0.2, z); y = mix(0.15, h + 0.35, z); }
    else { open = clamp((a - T1) / 0.2, 0.0, 1.0); float e = open * (2.0 - open); ang = ph + 5.5 + (a - T1) * 0.5; r = mix(0.2, 0.38, e); y = h + 0.35 + 0.1 * e; }
    o.pos = C + vec3(cos(ang) * r, y, sin(ang) * r);
    o.size = (0.24 + 0.12 * open) * uKSize; o.aspect = 0.48; o.stretch = a < T1 ? 0.035 : 0.0;
    vec3 radial = (viewMatrix * vec4(cos(ang), 0.0, sin(ang), 0.0)).xyz;
    o.rot = atan(radial.y, radial.x) - 1.5708;
    o.col = vec4(1.0, 1.0 - smoothstep(gone - min(0.25, uKHold), gone, a), rnd(j, 3.0), 0.0);
    return o;
  }
  // motes rising round the caster with the petals
  float q = fract(a * 0.9 + rnd(j, 1.0)), an = rnd(j, 2.0) * 6.2831853 + a, r = 0.35 + 0.3 * rnd(j, 4.0);
  o.pos = C + vec3(cos(an) * r, 0.2 + q * (h + 0.6), sin(an) * r);
  o.size = 0.04 + 0.03 * rnd(j, 5.0);
  o.col = vec4(0.0, sin(3.14159 * q) * (1.0 - smoothstep(gone - min(0.25, uKHold), gone, a)), rnd(j, 6.0), 0.0);
  return o;
}`;

const SELF_LOOK = /* glsl */ `
${KF.glsl}
${MOTE}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  if (col.x > 0.5) {
    // a petal: rounded, pointed at the tip (uv.y up), white-gold at its heart, green at its edge
    float e = uv.x * uv.x / (0.8 * (1.1 - 0.35 * uv.y)) + uv.y * uv.y;
    float m = 1.0 - smoothstep(0.7, 1.0, e);
    // a translucent green-gold interior with a brighter gold edge (critic r1)
    float rim = smoothstep(0.40, 0.75, e) * m;
    // lighter interiors, bright gold edges (critic r2: the rosette read as a flat icon)
    float a = clamp(m * col.y * uKGlow * 0.48, 0.0, 0.58);
    vec3 tint = mix(vec3(0.30, 0.52, 0.055), vec3(0.95, 0.65, 0.12), smoothstep(0.25, 0.7, e));
    vec3 light = vec3(1.2, 0.85, 0.28) * rim * col.y * uKGlow * 0.45 + vec3(1.0, 0.95, 0.6) * (1.0 - smoothstep(0.0, 0.35, e)) * col.y * uKGlow * 0.3;
    return vec4(tint * a + light, a);
  }
  return mote(uv, col.z, col.y * uKGlow);
}`;

const MAX_HEALED = 24, HEALED_PER = 12;
const HEALED_MOTION = /* glsl */ `
${KH.glsl}
uniform vec4 uHB[${MAX_HEALED}];   // x, ground, z, height
uniform vec4 uHK[${MAX_HEALED}];   // strength 0..1, seed, radius
uniform float uNH, uTime;
Particle emitParticle(float slot, float back) {
  float hi = floor(slot / ${HEALED_PER}.0), j = slot - hi * ${HEALED_PER}.0;
  if (hi >= uNH) return P0();
  int i = int(hi); vec4 B = uHB[i], Kq = uHK[i];
  if (Kq.x <= 0.0) return P0();
  Particle o = P0(); o.alive = true;
  if (j < 0.5) {
    // the glow: a soft green-gold light over the body (the concept's rim and inner glow, as added light)
    o.pos = B.xyz + vec3(0.0, B.w * 0.5, 0.0);
    o.size = B.w * 0.55;
    o.col = vec4(2.0, Kq.x, 0.0, 0.0);
    return o;
  }
  if (j > 1.0 + 11.0 * uKMotes) return P0();
  // motes drifting up off the body like pollen in sunlight
  float per = 0.9 + 0.5 * rnd(j + Kq.y, 1.0), ph = fract(uTime / per + rnd(j + Kq.y, 2.0)), cyc = floor(uTime / per + rnd(j + Kq.y, 2.0));
  float an = rnd(j + Kq.y + cyc * 7.0, 3.0) * 6.2831853, r = Kq.z * (0.6 + 0.5 * rnd(j + Kq.y + cyc * 7.0, 4.0));
  o.pos = B.xyz + vec3(cos(an) * r, B.w * (0.1 + ph * 0.95), sin(an) * r);
  o.size = 0.035 + 0.035 * rnd(j, 5.0);
  o.col = vec4(rnd(j, 6.0), sin(3.14159 * ph) * Kq.x, 0.0, 0.0);
  return o;
}`;

const HEALED_LOOK = /* glsl */ `
${KH.glsl}
${MOTE}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  if (col.x > 1.5) {
    float r2 = dot(uv, uv), m = max(0.0, (exp(-r2 * 2.2) - 0.1108) / 0.8892);
    float k = m * col.y * uKGlow;
    return vec4(vec3(0.22, 0.75, 0.12) * k * 0.35, 0.0);   // added light only: a cover here filmed the body over
  }
  return mote(uv, col.x, col.y * uKGlow);
}`;

// ---- the host ------------------------------------------------------------------------------------------------------

/** A ring or palm drawn; `runes`: the cast's rune counts (EXTRAS' colours), read when the sim cast it. */
interface Burst { rec: RingRec; face: number; half: number; runes?: number[] }

/** Life's casts and healing on bodies (see the head of this file). */
export class LifeFx {
  readonly group = new THREE.Group();
  heightAt: HeightAt = () => 0;
  private readonly rings = new RingTracker(isLifeNova, ringLife);
  private bursts: Burst[] = [];
  private ringSlots: RingSlot[] = [];
  private springSlots: SpringSlot[] = [];
  private beams = new Map<number, BeamRec>();
  private beamBatch: ParticleBatch;
  private glows: { strip: BeamStrip; u: { uW: { value: number }; uOn: { value: number }; uFan: { value: number } } }[] = [];
  private cordBatch: ParticleBatch;
  private leafBatch: ParticleBatch;
  private BU = { uBA: { value: Array.from({ length: MAX_BEAMS }, () => new THREE.Vector4()) }, uBB: { value: Array.from({ length: MAX_BEAMS }, () => new THREE.Vector4()) }, uBE: { value: Array.from({ length: MAX_BEAMS }, () => new THREE.Vector4()) }, uBX: { value: Array.from({ length: MAX_BEAMS }, () => new THREE.Vector4()) }, uTime: { value: 0 }, uNB: { value: 0 }, ...KB.u };
  /** Heal (self) casts by tick, and when each spring zone was first seen (its age, for the grass's growth). */
  private selfs: { tick: number; who: number }[] = [];
  private springBorn = new Map<string, number>();
  private selfBatch: ParticleBatch;
  private SU = { uS: { value: Array.from({ length: MAX_SELF }, () => new THREE.Vector4()) }, uSH: { value: new Array(MAX_SELF).fill(2) }, uNS: { value: 0 }, ...KF.u };
  /** The last tick each body was healed by Life. */
  private healedAt = new Map<number, number>();
  /** Each live ring's rune counts (by `cast tick:who`), read when the sim cast it. */
  private ringRunes = new Map<string, number[]>();
  /** The healing missiles and shards in flight. */
  private seedBatch: ParticleBatch;
  private MU = { uMp: { value: Array.from({ length: MAX_SEEDS }, () => new THREE.Vector4()) }, uMv: { value: Array.from({ length: MAX_SEEDS }, () => new THREE.Vector4()) }, uTime: { value: 0 }, uNM: { value: 0 }, ...KB.u };
  private healedBatch: ParticleBatch;
  private HU = { uHB: { value: Array.from({ length: MAX_HEALED }, () => new THREE.Vector4()) }, uHK: { value: Array.from({ length: MAX_HEALED }, () => new THREE.Vector4()) }, uNH: { value: 0 }, uTime: { value: 0 }, ...KH.u };

  constructor() {
    this.beamBatch = new ParticleBatch({ motion: BEAM_MOTION, look: BEAM_LOOK, cap: MAX_BEAMS * BEAM_PER, uniforms: this.BU, order: 5, soft: 0.1 });
    this.beamBatch.u.uSeed.value = 401; this.beamBatch.mesh.name = 'life.beam';
    this.selfBatch = new ParticleBatch({ motion: SELF_MOTION, look: SELF_LOOK, cap: MAX_SELF * SELF_PER, uniforms: this.SU, order: 5, soft: 0.1 });
    this.selfBatch.u.uSeed.value = 433; this.selfBatch.mesh.name = 'life.self';
    this.healedBatch = new ParticleBatch({ motion: HEALED_MOTION, look: HEALED_LOOK, cap: MAX_HEALED * HEALED_PER, uniforms: this.HU, order: 4, soft: 0.15 });
    this.healedBatch.u.uSeed.value = 457; this.healedBatch.mesh.name = 'life.healed';
    this.group.add(this.beamBatch.mesh, this.selfBatch.mesh, this.healedBatch.mesh);
    this.cordBatch = new ParticleBatch({ motion: CORD_MOTION, look: CORD_LOOK, cap: MAX_BEAMS * CORD_PER, uniforms: this.BU, order: 5, soft: 0.1 });
    this.cordBatch.u.uSeed.value = 419; this.cordBatch.mesh.name = 'life.beam.cords';
    this.group.add(this.cordBatch.mesh);
    this.leafBatch = new ParticleBatch({ motion: LEAF_MOTION, look: LEAF_LOOK, cap: MAX_BEAMS * LEAF_PER, uniforms: this.BU, order: 5, soft: 0.1 });
    this.leafBatch.u.uSeed.value = 421; this.leafBatch.mesh.name = 'life.beam.leaves';
    this.group.add(this.leafBatch.mesh);
    this.seedBatch = new ParticleBatch({ motion: SEED_MOTION, look: SEED_LOOK, cap: MAX_SEEDS * SEED_PER, uniforms: this.MU, order: 5, soft: 0.1 });
    this.seedBatch.u.uSeed.value = 467; this.seedBatch.mesh.name = 'life.seeds';
    this.group.add(this.seedBatch.mesh);
    for (let i = 0; i < MAX_BEAMS; i++) {
      const u = { uW: { value: 0.3 }, uOn: { value: 0 }, uFan: { value: 0 } };
      const strip = new BeamStrip({ look: BEAM_GLOW, uniforms: { ...u, ...KB.u }, order: 4, soft: 0.2 });
      strip.mesh.name = 'life.beam.glow'; strip.mesh.visible = false;
      this.glows.push({ strip, u }); this.group.add(strip.mesh);
    }
  }

  afterStep(w: World): void {
    this.rings.afterStep(w);
    const tick = w.clock[0], ringKey = (r: RingRec): string => `${r.cast ?? r.tick}:${r.who}`;
    for (const r of this.rings.recs) {
      const sp = specOf(w, r.who);
      if (sp && !this.ringRunes.has(ringKey(r))) this.ringRunes.set(ringKey(r), Array.from(sp.counts));
    }
    for (const key of [...this.ringRunes.keys()]) if (!this.rings.recs.some((r) => ringKey(r) === key)) this.ringRunes.delete(key);
    for (const e of w.events) {
      if (e.kind === 'move' && isLifeBurst(e) && e.who >= 0 && e.who < MAX_SEATS && w.seats.active[e.who] && !this.bursts.some((b) => b.rec.cast === tick && b.rec.who === e.who)) {
        // the Healing tremor: small Healing rings sprouting one after another along Earth's line, out to its reach
        const dx = (e.x2 ?? e.x) - e.x, dy = (e.y2 ?? e.y) - e.y, L = e.amount ?? Math.hypot(dx, dy), d = Math.hypot(dx, dy) || 1;
        const runes = Array.from(specOf(w, e.who)?.counts ?? []), k = Math.max(2, Math.round(L / TREMOR.step));
        for (let q = 0; q < k; q++) {
          const s = (q + 0.5) / k * L, x = e.x + dx / d * s, y = e.y + dy / d * s;
          this.bursts.push({ rec: { tick: tick + Math.round(s * TREMOR.delay * 60), cast: tick, who: e.who, x, y, r: TREMOR.r, seed: (tick + q * 13) % 9973, path: [] }, face: 0, half: Math.PI, runes });
        }
      }
      if (e.kind === 'burst' && e.who >= 0 && e.who < MAX_SEATS && w.seats.active[e.who] && isLifeThrown(specOf(w, e.who)) && !this.bursts.some((b) => b.rec.tick === tick && b.rec.x === e.x && b.rec.y === e.y)) {
        // a healing missile or shard landing: the Healing ring at its burst's radius, where it landed
        this.bursts.push({ rec: { tick, who: e.who, x: e.x, y: e.y, r: Math.max(1, e.amount ?? 1.5), seed: tick % 9973, path: [] }, face: 0, half: Math.PI, runes: Array.from(specOf(w, e.who)?.counts ?? []) });
      }
      if (e.kind === 'burst' && e.who >= 0 && e.who < MAX_SEATS && w.seats.active[e.who] && isLifePalm(specOf(w, e.who)) && !this.bursts.some((b) => b.rec.tick === tick && b.rec.who === e.who)) {
        // the palm: the sim's cone (effects.ts 'palm': half a turn of 0.08, 3 u), from the caster toward the event's mark
        const bx = w.bodies.x[e.who], by = w.bodies.y[e.who], face = Math.atan2(e.y - by, e.x - bx);
        this.bursts.push({ rec: { tick, who: e.who, x: bx, y: by, r: 3, seed: tick % 9973, path: [] }, face, half: 0.08 * Math.PI * 2 * 1.25, runes: Array.from(specOf(w, e.who)?.counts ?? []) });
      }
      if (e.kind === 'cast' && e.who >= 0 && e.who < MAX_SEATS && w.seats.active[e.who] && isLifeSelf(specOf(w, e.who)) && !this.selfs.some((s) => s.tick === tick && s.who === e.who)) this.selfs.push({ tick, who: e.who });
      if (e.kind === 'heal' && e.look === EL.life && e.who >= 0) this.healedAt.set(e.who, tick);
    }
    const z = w.zones;
    for (let k = 0; k < z.type.length; k++) {
      if (!isLifeSpring(w, k) || z.life[k] <= 0) continue;
      const key = `${k}:${z.x[k]}:${z.y[k]}`;
      if (!this.springBorn.has(key)) this.springBorn.set(key, tick);
    }
    this.bursts = this.bursts.filter((b) => (tick - b.rec.tick) / 60 < ringLife() + 0.1);
    this.selfs = this.selfs.filter((s) => (tick - s.tick) / 60 < 3);
  }

  rewind(tick: number): void {
    this.rings.rewind(tick);
    this.bursts = this.bursts.filter((b) => (b.rec.cast ?? b.rec.tick) <= tick);
    this.selfs = this.selfs.filter((s) => s.tick <= tick);
    for (const [k, v] of this.springBorn) if (v > tick) this.springBorn.delete(k);
    for (const [k, v] of this.healedAt) if (v > tick) this.healedAt.delete(k);
  }

  reset(): void {
    this.rings.reset(); this.ringRunes.clear(); this.bursts = []; this.selfs = []; this.springBorn.clear(); this.healedAt.clear(); this.beams.clear();
    for (const s of [...this.ringSlots, ...this.springSlots]) s.hide();
  }

  /** Draw at time t (s, the sim clock). */
  update(w: World, t: number, lights: SpellLights | null, bodyAt: (i: number) => [number, number] = (i) => [w.bodies.x[i], w.bodies.y[i]]): void {
    this.drawBeams(w, t, lights);
    this.drawSeeds(w, t, lights);
    this.drawRings(t, lights);
    this.drawSprings(w, t, lights);
    this.drawSelf(w, t, bodyAt, lights);
    this.drawHealed(w, t, bodyAt);
  }

  private drawBeams(w: World, t: number, lights: SpellLights | null): void {
    const g = this.heightAt, seen = new Set<number>();
    for (const bm of lifeBeams(w)) {
      seen.add(bm.slot);
      const ang = Math.atan2(bm.ey - bm.y, bm.ex - bm.x);
      const ax = bm.x + Math.cos(ang) * FROM.forward, ay = bm.y + Math.sin(ang) * FROM.forward;
      // a spray falls from the hands toward the ground at its reach
      const a = new THREE.Vector3(ax, g(bm.x, bm.y) + FROM.height, ay), b = new THREE.Vector3(bm.ex, g(bm.ex, bm.ey) + (bm.spread > 0 ? SPRAY_END_H : bm.hit ? HIT_H : FROM.height), bm.ey);
      const r = this.beams.get(bm.slot), t0 = t - bm.age;
      if (r && Math.abs(r.t0 - t0) < 0.05) { r.a.copy(a); r.b.copy(b); r.n = bm.n; r.t1 = t; r.len = a.distanceTo(b); r.live = true; r.spread = bm.spread; r.extras = bm.extras; }
      else this.beams.set(bm.slot, { a, b, n: bm.n, t0, t1: t, len: a.distanceTo(b), live: true, spread: bm.spread, extras: bm.extras });
    }
    // a beam that stopped keeps its motes in flight until they arrive; one from a later time (a rewind) goes
    for (const [slot, r] of this.beams) {
      if (!seen.has(slot)) r.live = false;
      if (t < r.t0 || t > r.t1 + r.len / (4.5 * KB.k.uKSpeed.v) + 0.1) this.beams.delete(slot);
    }
    let n = 0;
    for (const [, r] of this.beams) {
      if (n >= MAX_BEAMS) break;
      this.BU.uBA.value[n].set(r.a.x, r.a.y, r.a.z, r.n);
      this.BU.uBB.value[n].set(r.b.x, r.b.y, r.b.z, r.t0);
      this.BU.uBE.value[n].set(r.live ? t + 1 : r.t1, r.len, r.spread, 0);
      this.BU.uBX.value[n].set(...r.extras);
      const gl = this.glows[n], on = r.live ? Math.min(1, (t - r.t0) / 0.15) : Math.max(0, 1 - (t - r.t1) / 0.3);
      // a spray's bed fans out with it: its width at the far end is the teardrop's
      const fan = r.spread > 0 ? Math.sin(r.spread) * r.len : 0;
      gl.u.uW.value = r.spread > 0 ? fan * 0.55 : (0.32 + 0.07 * r.n) * KB.k.uKWidth.v; gl.u.uOn.value = on; gl.u.uFan.value = r.spread > 0 ? 1 : 0;
      gl.strip.set(r.a, r.b, r.spread > 0 ? fan * 1.3 : gl.u.uW.value * Math.max(1.6, KB.k.uKCoreWidth.v * 1.5), 0.3);
      gl.strip.mesh.visible = on > 0;
      // the target lit warmly
      if (on > 0) lights?.add(r.b.x, r.b.y + 0.3, r.b.z, 0xc8f0a0, 3 * on * KB.k.uKGlow.v, 4);
      n++;
    }
    for (let i = n; i < MAX_BEAMS; i++) this.glows[i].strip.mesh.visible = false;
    this.cordBatch.count = n * CORD_PER; this.cordBatch.mesh.visible = n > 0;
    this.leafBatch.count = n * LEAF_PER; this.leafBatch.mesh.visible = n > 0;
    this.BU.uNB.value = n; this.BU.uTime.value = t;
    this.beamBatch.count = n * BEAM_PER; this.beamBatch.mesh.visible = n > 0;
  }

  /** The healing missiles and shards in flight, between sim ticks by their speed. */
  private drawSeeds(w: World, t: number, lights: SpellLights | null): void {
    const m = w.missiles, dt = Math.max(0, Math.min(1 / 60, t - w.clock[0] / 60));
    let n = 0;
    for (let j = 0; j < m.alive.length && n < MAX_SEEDS; j++) {
      if (!isLifeSeed(w, j)) continue;
      const x = m.x[j] + m.vx[j] * dt, y = m.y[j] + m.vy[j] * dt, sp = Math.hypot(m.vx[j], m.vy[j]) || 1, h = this.heightAt(x, y) + SEED_H;
      const [share, e1] = channelExtras(m.els.subarray(j * N_EL, j * N_EL + N_EL));
      this.MU.uMp.value[n].set(x, h, y, Math.min(0.5, m.r[j]));
      this.MU.uMv.value[n].set(m.vx[j] / sp, m.vy[j] / sp, share, e1);
      if (n < 6) lights?.add(x, h, y, 0xb8f090, 1.2, 2.5);
      n++;
    }
    // a healing missile being wound up: its seed growing at the staff (the Earth rock's charge, in Life's look)
    const s = w.seats;
    for (let i = 0; i < MAX_SEATS && n < MAX_SEEDS; i++) {
      if (!s.active[i] || s.phase[i] !== PHASE.charge || !isLifeCharge(specOf(w, i))) continue;
      const a = Math.atan2(s.aimY[i], s.aimX[i]), k = Math.min(1, s.chanTicks[i] / 60), x = w.bodies.x[i] + Math.cos(a) * 0.7, y = w.bodies.y[i] + Math.sin(a) * 0.7;
      const [share, e1] = channelExtras(specOf(w, i).counts);
      this.MU.uMp.value[n].set(x, this.heightAt(x, y) + SEED_H + 0.1, y, 0.12 + 0.25 * k);
      this.MU.uMv.value[n].set(0, 0, share, e1);
      lights?.add(x, this.heightAt(x, y) + SEED_H, y, 0xb8f090, 0.8 + 1.2 * k, 2.5);
      n++;
    }
    this.MU.uNM.value = n; this.MU.uTime.value = t;
    this.seedBatch.count = n * SEED_PER; this.seedBatch.mesh.visible = n > 0;
  }

  private drawRings(t: number, lights: SpellLights | null): void {
    const live: Burst[] = this.rings.live(t).map((rec) => ({ rec, face: 0, half: Math.PI, runes: this.ringRunes.get(`${rec.cast ?? rec.tick}:${rec.who}`) }));
    for (const b of this.bursts) { const a = t - b.rec.tick / 60; if (a >= 0 && a <= ringLife()) live.push(b); }
    live.forEach((b, i) => {
      while (this.ringSlots.length <= i) { const s = new RingSlot(503 + this.ringSlots.length * 19, (x, y) => this.heightAt(x, y)); this.ringSlots.push(s); this.group.add(s.group); }
      const s = this.ringSlots[i], a = t - b.rec.tick / 60, Rr = b.rec.r, ring = b.half > 3.1;
      const [cx, cy] = ring ? centerAt(b.rec, a) : [b.rec.x, b.rec.y], gy = this.heightAt(cx, cy);
      const L = R.life * KR.k.uKLife.v, T = R.throw * Math.max(0.8, Math.sqrt(Rr / 3));
      const front = RING.r0 + (Rr * 1.05 - RING.r0) * easeDrag(Math.min(a, T * 3), T, R.drag);
      const fade = Math.pow(Math.max(0, 1 - a / L), 1.2) * Math.min(1, a / 0.06);
      s.group.visible = true;
      s.F.uFace.value = b.face; s.F.uHalf.value = b.half;
      s.A.uFade.value = fade; s.A.uClock.value = a;
      s.air.mesh.visible = fade > 0 && front > 0.2;
      if (s.air.mesh.visible) s.air.place(cx, cy, front, (1.0 + 0.12 * Rr) * KR.k.uKHeight.v * (0.6 + 0.4 * fade), 0.35 * (1 - fade), this.heightAt);
      s.P.uC.value.set(cx, gy, cy); s.P.uFront.value = front; s.P.uFade.value = Math.min(1, fade * 1.3); s.P.uAge.value = a;
      s.P.uN.value = Math.min(5, Math.max(1, Rr - 2)); s.P.uLife.value = L;
      s.ride.mesh.visible = a < L;
      setExtras(s.P, (e) => b.runes?.[e - 1] ?? 0);
      if (lights && fade > 0.2) lights.add(cx, gy + 0.6, cy, 0xb8f090, 1.5 * fade * KR.k.uKGlow.v, Rr + 1);
      // a brief green glow on the ground under the front
      s.G.uGC.value.set(cx, cy); s.G.uGR.value = front; s.G.uGF.value = fade * Math.min(1, a / 0.05); s.G.uGFace.value = b.face; s.G.uGHalf.value = b.half;
      s.cover(`${b.rec.tick}:${b.rec.who}:${b.half}`, cx, cy, Rr * 1.1);
      s.ground.mesh.visible = fade > 0;
    });
    for (let i = live.length; i < this.ringSlots.length; i++) this.ringSlots[i].hide();
  }

  private drawSprings(w: World, t: number, lights: SpellLights | null): void {
    const z = w.zones;
    let n = 0;
    for (let k = 0; k < z.type.length; k++) {
      if (!isLifeSpring(w, k) || z.life[k] <= 0) continue;
      const key = `${k}:${z.x[k]}:${z.y[k]}`, born = this.springBorn.get(key) ?? w.clock[0];
      while (this.springSlots.length <= n) { const s = new SpringSlot(601 + this.springSlots.length * 23, (x, y) => this.heightAt(x, y)); this.springSlots.push(s); this.group.add(s.group); }
      const s = this.springSlots[n++], x = z.x[k], y = z.y[k], r = z.r[k], gy = this.heightAt(x, y);
      const grow = Math.max(0, (t - born / 60) / 0.8), fade = Math.min(1, z.life[k] / 45);
      s.group.visible = true;
      s.P.uC.value.set(x, gy, y); s.P.uR.value = r; s.P.uGrow.value = Math.min(1, grow); s.P.uFade.value = fade; s.P.uTime.value = t;
      s.P.uN.value = Math.min(N_GRASS, Math.round(Math.PI * r * r * 28 * KS.k.uKDensity.v));
      setExtras(s.P, (e) => z.els[k * N_EL + e - 1]);
      s.cover(key, x, y, r);
      s.D.uMC.value.set(x, y); s.D.uMR.value = r; s.D.uMFade.value = fade; s.D.uMGrow.value = Math.min(1, grow);
      s.ground.mesh.visible = true;
      if (lights) lights.add(x, gy + 0.5, y, 0xb0f080, 1.2 * fade * Math.min(1, grow) * KS.k.uKGlow.v, r + 1);
    }
    for (let i = n; i < this.springSlots.length; i++) this.springSlots[i].hide();
  }

  private drawSelf(w: World, t: number, bodyAt: (i: number) => [number, number], lights: SpellLights | null): void {
    let n = 0;
    for (const s of this.selfs) {
      const a = t - s.tick / 60;
      if (a < 0 || a > 0.55 / KF.k.uKSpeed.v + 0.25 + KF.k.uKHold.v || n >= MAX_SELF) continue;
      const [x, y] = bodyAt(s.who), gy = this.heightAt(x, y), h = bodyHeight(w, s.who);
      this.SU.uS.value[n].set(x, gy, y, a); this.SU.uSH.value[n] = h;
      if (lights && a < 0.9) lights.add(x, gy + h, y, 0xd8f0a0, 2.5 * (1 - a / 0.9) * KF.k.uKGlow.v, 4);
      n++;
    }
    this.SU.uNS.value = n;
    this.selfBatch.count = n * SELF_PER; this.selfBatch.mesh.visible = n > 0;
  }

  private drawHealed(w: World, t: number, bodyAt: (i: number) => [number, number]): void {
    const b = w.bodies, L = 0.9 * KH.k.uKLife.v;
    let n = 0;
    for (const [i, tick] of this.healedAt) {
      const a = t - tick / 60;
      if (a < 0 || a > L || n >= MAX_HEALED || !b.kind[i] || b.hp[i] <= 0) continue;
      const [x, y] = bodyAt(i), gy = this.heightAt(x, y), h = bodyHeight(w, i);
      const k = Math.min(1, a / 0.08 + 0.4) * (1 - Math.max(0, (a - L * 0.5) / (L * 0.5)));
      this.HU.uHB.value[n].set(x, gy, y, h); this.HU.uHK.value[n].set(k, i * 13 + 5, Math.max(0.3, b.r[i]), 0);
      n++;
    }
    this.HU.uNH.value = n; this.HU.uTime.value = t;
    this.healedBatch.count = n * HEALED_PER; this.healedBatch.mesh.visible = n > 0;
  }

  dispose(): void {
    for (const s of [...this.ringSlots, ...this.springSlots]) s.dispose();
    this.beamBatch.dispose(); this.cordBatch.dispose(); this.leafBatch.dispose(); this.selfBatch.dispose(); this.healedBatch.dispose();
    for (const g of this.glows) g.strip.dispose();
  }
}
