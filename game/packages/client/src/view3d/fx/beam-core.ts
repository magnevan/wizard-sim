/**
 * The beam's shared shape for every look it wears: Arcane's beam carrying an element draws as that element, on Arcane's
 * line, timing and pulses. arcane.ts hosts every beam; each carried element's look lives in its own beam-<el>.ts (a
 * BeamLookDef: its colours, its own line shader, its own particle parts), registered in beam-looks.ts.
 * why: code/2026-12-02-carried-beams
 */
import * as THREE from 'three';
import type { V3 } from './math';
import { AIM_GLSL } from './aim-trail';
import type { HeightAt } from './decal';
import type { Ground } from './fluid';
import type { SpellLights } from './lights';

/**
 * The beam's look by the element it carries. Arcane keeps the shape: the line, its timing, its pulses.
 * why: design/2026-12-01-second-element-dominates
 */
export const BEAM_EL = { arcane: 0, fire: 1, cold: 2, water: 3, lightning: 4, steam: 5 } as const;

/**
 * Each look's colours for the parts arcane.ts draws round the line: the sparks (hot, cooled), the flares (rim, mid,
 * bright, white, glow), the floor strip, the four-point star (1 drawn, 0 not: it's Arcane's own mark), the shed sparks'
 * fall (u/s²; negative rises, as embers), their life and rate multiplier, the lights at the staff and the hit, and
 * `launch` (0..1): how much the staff's flash swells as the beam starts.
 */
export interface BeamPal { spH: V3; spC: V3; fl: [V3, V3, V3, V3, V3]; floor: V3; star: number; grav: number; shedLife: number; shedK: number; light: [number, number]; launch: number }
export const ARCANE_PAL: BeamPal = {
  spH: [4.0, 2.6, 4.2], spC: [1.3, 0.12, 1.5],
  fl: [[0.16, 0.015, 0.24], [1.2, 0.1, 1.45], [2.6, 0.9, 2.9], [4.6, 4.0, 4.9], [1.0, 0.1, 1.2]],
  floor: [1.0, 0.14, 1.15], star: 1, grav: 2.2, shedLife: 0.4, shedK: 1, light: [0xd050ff, 0xff50f0], launch: 0,
};

/**
 * How much thicker a beam of n runes is drawn than its widths alone say: each look's own widths already grow a little a
 * rune, and this on top makes five runes over twice one. It strikes one body either way, so its worth
 * shows in its weight, not in ground covered. why: design/2026-12-24-more-runes-more-ground
 */
export const beamGirth = (n: number): number => 1 + 0.16 * (Math.max(1, n) - 1);

export const v3 = (c: V3) => new THREE.Vector3(...c);

/**
 * The line's shared terms, the beam's shape whatever it wears: its ends, the pulses racing down it, the bulge at the
 * staff, the core and body falloffs, Arcane's plasma wisps and haze, the parting smoke once it stops, each pulse's cloud
 * and the cloud at the hit. A look's line shader is LINE_HEAD followed by its own `vec4 look(along, across, len)`, which
 * calls beamTerms() and colours them.
 */
export const LINE_HEAD = /* glsl */ `
uniform float uClock, uBody, uCore, uHalo, uHaloK, uWide, uWhite, uSurgeSp, uSurgeV, uSurgeL, uHitL, uOnL, uAfter;
struct BeamT { float side, ends, pulse, px, bulge, core, body, smoke, wisp, haze, lit, pulseCloud, hitCloud, n, n2; };
// The plasma core: a white-hot core with no border, falling off sharply into magenta; around it a wispy violet plasma
// cloud peeling off the beam and drifting outward, thicker toward what it hits; pulses racing down the beam that
// brighten the core and light up the plasma round them (why: code/2026-12-02-carried-beams).
BeamT beamTerms(float along, float across, float len) {
  float ax = along < 0.0 ? -along : max(along - len, 0.0);
  float ends = smoothstep(-0.05, 0.35, along) * smoothstep(len + 0.3, len - 0.1, along);
  float d = length(vec2(ax, across)), side = abs(across);
  // pulses: fast packets racing out from the staff; one in seven skipped so they don't tick like a clock
  float ph = (along - uClock * uSurgeV) / uSurgeSp, f = fract(ph), L = min(uSurgeL / uSurgeSp, 0.9);
  // a long, soft pulse: a bright head and a long tail of light behind it
  // soft at both ends: it rises along its tail and fades over its front 40 %, so no sharp line runs through the wisps
  float px = clamp((f - (1.0 - L)) / L, 0.0, 1.0);
  float pulse = pow(smoothstep(0.0, 0.6, px), 1.3) * (1.0 - smoothstep(0.6, 1.0, px)) * step(1.0 - L, f) * step(0.14, rnd(floor(ph) + 4096.0, 5.0)) * ends * uOnL;
  // the core and the body: gaussian falloffs, no edge to read as a border
  // a bulging glow where it leaves the staff (Diablo 3's Disintegrate), swelling core, body and plasma there
  float bulge = exp(-along * along / 0.35);
  float cw = uCore * uWide * (1.0 + 1.4 * pulse + 1.6 * bulge) + 0.008, bw = uBody * uWide * (1.0 + 2.2 * bulge);
  float core = exp(-(d * d) / (cw * cw) * 1.5) * ends * uOnL, body = exp(-(d * d) / (bw * bw) * 1.2) * ends * uOnL;
  // the plasma: two noises flowing slowly along and outward from the line, cut into wisps, inside an envelope that
  // widens toward the hit
  float reachW = uHalo * uWide * (0.7 + 0.8 * smoothstep(0.2 * len, len, along) + 1.2 * bulge * uOnL + 0.7 * exp(-pow(along - len, 2.0) / 0.25) * uHitL) * (1.0 + 0.9 * uAfter);
  vec3 pq = vec3(along * 1.3 - uClock * 1.2, side * 2.4 - uClock * 1.1, uClock * 0.45 + sign(across) * 3.7);
  // tendrils: ridged noise (bright where the noise crosses its middle) gives thin curling filaments with gaps between
  float n = fbm3(pq), n2 = fbm3(pq * 2.2 + vec3(5.0, 1.0, uClock * 0.8));
  float ridge = 1.0 - abs(n * 2.0 - 1.0), ridge2 = 1.0 - abs(n2 * 2.0 - 1.0);
  float env = exp(-(side * side) / (reachW * reachW) * 1.4);
  // once the beam stops, the wisps linger as a parting effect: they keep curling, spread outward and thin away, the far
  // ones first
  float stay = uAfter <= 0.0 ? 1.0 : pow(1.0 - uAfter, 1.1) * (1.0 - smoothstep(0.6, 1.0, uAfter + 0.3 * along / max(len, 1.0)));
  // and the core itself turns to smoke, like a candle going out: a band where the beam was, solid at first,
  // widening and curling apart into strands, white-violet cooling to violet as it thins away
  // the band meanders as it spreads (a candle's smoke curls), so the strands wander off the beam's old line
  float mea = (fbm3(vec3(along * 0.7, uClock * 0.35, 2.0)) - 0.5) * 0.7 * uAfter;
  float sside = across - mea;
  float smokeW = (uBody * 1.1 + 0.03) * (1.0 + 1.6 * uAfter);
  float sEnv = exp(-(sside * sside) / (smokeW * smokeW) * 1.3);
  vec3 sq = vec3(along * 1.6 - uClock * 0.4, sside * 4.5 - uClock * 0.7, uClock * 0.5 + 11.0);
  float sn = fbm3(sq), sn2 = fbm3(sq * 2.1 + vec3(3.0, 7.0, uClock * 0.4));
  float sr = 1.0 - abs(sn * 2.0 - 1.0), sr2 = 1.0 - abs(sn2 * 2.0 - 1.0);
  // thin curling filaments with clear gaps between, thinning as it fades
  float strands = smoothstep(mix(0.72, 0.88, uAfter), 0.985, sr) + 0.6 * smoothstep(mix(0.8, 0.9, uAfter), 0.99, sr2);
  float smoke = step(1e-4, uAfter) * sEnv * mix(1.0, strands, smoothstep(0.0, 0.1, uAfter)) * pow(1.0 - uAfter, 1.1)
              * (1.0 - smoothstep(0.65, 1.0, uAfter + 0.25 * along / max(len, 1.0))) * ends;
  float wisp = (smoothstep(0.78, 0.97, ridge) + 0.6 * smoothstep(0.82, 0.98, ridge2)) * env * ends * stay;
  float haze = env * env * 0.18 * ends * mix(uOnL, stay, 0.5);
  float lit = (0.55 + 1.1 * pulse + 0.8 * bulge) * mix(0.75, 1.0, uOnL);
  // each pulse's own glow: narrow and strong, about the body's width, so the wisps stay visible round it
  float cloudW = uBody * uWide * (1.25 + 0.25 * px) + 0.02, around = exp(-(side * side) / (cloudW * cloudW) * 1.4);
  float pulseCloud = pulse * around * (0.85 + 0.3 * n);
  float dHit = length(vec2(along - len, across)), hitR = uHalo * uWide * 1.6;
  float hitCloud = exp(-(dHit * dHit) / (hitR * hitR) * 1.6) * (0.65 + 0.7 * n2) * step(0.3, len) * uWide * uHitL * uOnL;
  BeamT T;
  T.side = side;
  T.ends = ends;
  T.pulse = pulse;
  T.px = px;
  T.bulge = bulge;
  T.core = core;
  T.body = body;
  T.smoke = smoke;
  T.wisp = wisp;
  T.haze = haze;
  T.lit = lit;
  T.pulseCloud = pulseCloud;
  T.hitCloud = hitCloud;
  T.n = n;
  T.n2 = n2;
  return T;
}
`;

/**
 * Shared by the particle layers: the beam's trail (x, z of the caster, angle, reach; reach is negative where nothing
 * stopped the beam) and its level: x the staff's forward offset, y the beam's height, z the floor's.
 */
export const PART_HEAD = /* glsl */ `
${AIM_GLSL}
uniform vec4 uLev;
uniform float uN, uImp;
vec3 beamPt(vec4 A, float d) { vec2 dir = vec2(cos(A.z), sin(A.z)), g = A.xy + dir * d; return vec3(g.x, uLev.y, g.y); }
`;

/** The uniforms arcane.ts shares with a look's parts: the particle clock and trail (U) and the line's (L). */
export interface BeamUniforms { [k: string]: { value: unknown } }

/** What a look's parts get when they are built, once per beam slot. Everything they draw is sheared to the hillside (lean.ts) but the ground strips and decals, so a part works over level ground at `groundY`. */
export interface BeamPartsCtx {
  /** The particle layers' shared uniforms: uTime (s since the beam started), uEnd, uN, uImp, uLev, uAim (the trail). Spread them into a ParticleBatch's uniforms; streamMotion layers then use PART_HEAD's aimAt / beamPt. */
  U: BeamUniforms;
  /** The line's uniforms (LINE_HEAD), if a part wants the clock or the pulses. */
  L: BeamUniforms;
  /** A seed of the slot's own, for ParticleBatch.u.uSeed. */
  seed: number;
  heightAt: HeightAt;
}

/** One frame of the beam, as arcane.ts drew it. */
export interface BeamFrame {
  /** The effect clock (s) and the time since the beam started. */
  t: number; age: number;
  /** Runes (1..5); whether something stops it, and how strongly its impact shows (0..1). */
  n: number; hit: boolean; hitOn: number;
  /** What stops it is a wall or a shield, not a body (told of a Fire beam). */
  walled: boolean;
  /** Phases (phase.ts): on (1 while it runs, falling to 0 as it stops), grow (0..1 as it reaches out), after (0..1 over the linger once stopped). */
  on: number; grow: number; after: number;
  /** The line: from the staff (a) to its end (b), len u long; the floor under the caster. */
  len: number; a: THREE.Vector3; b: THREE.Vector3; groundY: number;
  lights: SpellLights | null;
  /** How far the hillside lifts what is drawn at (x, z), for a light, which no shader shears. */
  lift(x: number, z: number): number;
  U: BeamUniforms; L: BeamUniforms;
  /** The lesser carried element (BEAM_EL, -1 for none) and its runes: the second extra, which doesn't set the look (beam-mix.ts). */
  el2: number; n2: number;
  /** Its share of the carried runes (0..1), and the mix mode drawn (beam-mix.ts: 0 none, 1 accent, 2 blend). */
  share2: number; mix: number;
}

/** A look's own drawing beside the line, once per slot: shown only while the beam wears it. */
export interface BeamParts { group: THREE.Object3D; update(f: BeamFrame): void; dispose(): void;
  /** What it feeds the live fluid this frame (fluid.ts), if anything. */
  air?: readonly Ground[] }

/** A carried element's look. */
export interface BeamLookDef {
  /** Its name (mesh names, fx-off: arcane.<name>, arcane.<name>.line). */
  name: string;
  /** False: the beam still draws as a stand-in. Set it true once the look draws. */
  built: boolean;
  pal: BeamPal;
  /** Its line shader (LINE_HEAD + its own look()), or null to keep Arcane's line. */
  line: string | null;
  /** Its own parts (particles, meshes), or none. */
  parts?: (ctx: BeamPartsCtx) => BeamParts;
  /**
   * How fast its stream's front travels out along the line (u/s), when it has one: it reaches what the beam holds only
   * then, not as the line finishes growing (fx/status-hold.ts waits for it).
   */
  front?: number;
}
