import { socketHeight, turretChannels } from './turret';
/**
 * The Arcane beam in 3D, built to the crisp concept, its thinner version
 * (docs/reference/spell-concepts/arcane/crisp-beam-1.jpg; record:
 * docs/explorations/2026-11-25-spell-concepts-tone.md). A thin, straight line of violet-magenta energy from the staff to
 * where the sim's beam stops.
 *
 * From the back to the front:
 *
 * 1. **The floor strip**: a narrow strip of magenta light on the floor under the beam (beam-strip.ts GroundStrip), with
 *    the surges flowing through it and a small pool where it lands. Never a wide wash.
 * 2. **The halo**: soft added light round the line; faint at one and two runes, a real halo from three.
 * 3. **The rim**: a thin dark violet edge, at least a pixel wide at any distance, so the line reads on pale stone.
 * 4. **The body**: saturated magenta, paling to pink toward the middle, with a slow scrolling shimmer.
 * 5. **The core**: a white-hot centre line, violet-white to three runes, pure white and wider from four.
 * 6. **Surges**: bright packets racing from the staff to the end, more and faster with runes; they brighten and widen
 *    the core and the body a little (not beads: toon-beam-4 showed bulges turn a beam into a string of objects).
 * 7. **Flares**: a glow and a small four-point star at the staff; at five runes rings pulse off it.
 * 8. **Sparks** shed off the line's sides from three runes.
 * 9. **The impact**, where the beam is stopped (a body or a wall; none when it runs out in the air), in two variants
 *    (`ImpactLook`): `a`, restrained, a small bright splash and a few sparks; `b`, fuller, the
 *    concept's burst: a big four-point star with a second one turning inside it, rings pulsing out and a spray of sparks.
 * 10. **Light**: a spell light at the staff and one at the impact (fx/lights.ts), small.
 *
 * The line itself is the sim's at every frame, so it follows the aim as the caster turns; the sparks fly from where the
 * beam was when they were born (AimTrail), so a sweep leaves them behind. Runes (the spell's queue length,
 * 1..5): a thicker line, more and faster surges, the halo from three, the white core from four, the
 * staff's rings and a bigger impact at five. Every particle is a pure function of the clock and seeds.
 */
import * as THREE from 'three';
import { phaseOf } from './phase';
import { EL, MAX_SEATS, PHASE, SHAPES, alive, specOf, workAdd, type SpellSpec, type World, inSeat } from '@wizard-sim/sim';
import type { Offsets } from '../corrections';
import { AimTrail } from './aim-trail';
import { BeamStrip, GroundStrip } from './beam-strip';
import { leanAt, leanShaders, leanTo, rise } from './lean';
import type { HeightAt } from './decal';
import { ParticleBatch, streamMotion } from './particles';
import { ARCANE_PAL, BEAM_EL, LINE_HEAD, PART_HEAD as HEAD, beamGirth, v3, type BeamFrame, type BeamParts } from './beam-core';
import { BEAM_LOOKS } from './beam-looks';
import type { Ground } from './fluid';
import { MixParts, mixOf } from './beam-mix';
import type { SpellLights } from './lights';

/** The impact's two variants (cast3d.html ?impact=a|b): a restrained splash, or the concept's fuller burst. */
export type ImpactLook = 'a' | 'b';

/** Where the beam leaves the caster: the staff's tip forward of the middle and its height over the floor (u). */
export const BEAM_FROM = { forward: 0.4, height: 1.35 };

/** One Arcane beam the sim is channelling this tick. */
export interface BeamIn {
  /** Which beam: seat × 2 (turrets take the slots after the seats'). */
  slot: number;
  /** Runes in the spell, 1..5. */
  n: number;
  /** Seconds the channel has run. */
  age: number;
  /** The caster's middle (three's x, z), the beam's angle (rad, from +x toward +z), and how far from the middle it ends (u). */
  x: number; z: number; ang: number; reach: number;
  /** Stopped by something (a body, a wall): it ends in an impact. */
  hit: boolean;
  /** Whose look it wears (BEAM_EL): Arcane alone, or the element it carries, which dominates (combo-3). */
  el: number;
  /** The lesser carried element (BEAM_EL, or -1), its runes, and its share of the carried runes (beam-mix.ts). */
  el2: number; n2: number; share2: number;
  /** What stopped it is no body: a wall, a shield, a rock. Only told of a Fire beam. */
  walled?: boolean;
}

/** The carried elements a beam can show, as [sim element, BEAM_EL]. */
const CARRIED: [number, number][] = [[EL.fire, BEAM_EL.fire], [EL.cold, BEAM_EL.cold], [EL.water, BEAM_EL.water], [EL.lightning, BEAM_EL.lightning]];
/** A beam's lesser carried element: the most numerous one besides the one wearing the look (none for Steam, whose look is both). */
function lesserOf(spec: SpellSpec, el: number): { el2: number; n2: number; share2: number } {
  if (spec.scald) return { el2: -1, n2: 0, share2: 0 };
  let el2 = -1, n2 = 0, total = 0;
  for (const [s, be] of CARRIED) {
    const c = spec.counts[s - 1] ?? 0;
    total += c;
    if (be !== el && c > n2) { el2 = be; n2 = c; }
  }
  return { el2, n2, share2: total > 0 ? n2 / total : 0 };
}


/** A beam spell's look (BEAM_EL), or -1 when this module doesn't draw it (a heal, or a look not built yet). */
export function beamLook(spec: SpellSpec): number {
  if (spec.shape !== 'beam' || spec.heal || spec.form !== EL.arcane) return -1;
  const look = spec.look || spec.form;
  const el = spec.scald ? BEAM_EL.steam : look === EL.fire ? BEAM_EL.fire : look === EL.cold ? BEAM_EL.cold : look === EL.water ? BEAM_EL.water
    : look === EL.lightning ? BEAM_EL.lightning : look === EL.arcane ? BEAM_EL.arcane : -1;
  return el === BEAM_EL.arcane || BEAM_LOOKS[el]?.built ? el : -1;
}

/** Whether no body but the caster's own stands where beam `q` ends. */
export function endsAtWall(w: World, q: BeamIn): boolean {
  const b = w.bodies, x = q.x + Math.cos(q.ang) * q.reach, y = q.z + Math.sin(q.ang) * q.reach, own = q.slot < MAX_SEATS * 2 ? q.slot >> 1 : -1;
  workAdd('beam end bodies', b.kind.length);
  for (let j = 0; j < b.kind.length; j++) if (j !== own && alive(w, j) && Math.hypot(b.x[j] - x, b.y[j] - y) < b.r[j] * 1.25 + 0.9) return false;
  return true;
}

/** Every beam drawn here (Arcane's, or Arcane carrying an element; never a heal) the sim is channelling, and its turrets'. */
export function arcaneBeams(w: World, devices = true): BeamIn[] {
  const s = w.seats, b = w.bodies, out: BeamIn[] = [];
  function one(slot: number, spec: SpellSpec, age: number, x: number, y: number, ex: number, ey: number, aim: number) {
    const el = beamLook(spec);
    if (el < 0) return;
    const n = Math.max(1, Math.min(5, spec.power || 1)), lesser = lesserOf(spec, el);
    // the channel's end isn't set before its first tick (it reads as the room's origin): nothing yet
    const fresh = age <= 0, reach = fresh ? 0 : Math.min(SHAPES.beamRange, Math.hypot(ex - x, ey - y));
    out.push({ slot, n, age, x, z: y, ang: fresh || reach < 0.05 ? aim : Math.atan2(ey - y, ex - x), reach, hit: !fresh && reach < SHAPES.beamRange - 0.05, el, ...lesser });
  }
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!inSeat(w, i) || s.phase[i] !== PHASE.channel) continue;
    const spec = specOf(w, i), age = s.chanTicks[i] / 60;
    one(i * 2, spec, age, b.x[i], b.y[i], s.chanEndX[i], s.chanEndY[i], Math.atan2(s.aimY[i], s.aimX[i]));
  }
  if (devices) for (const { slot, spec, age, x, y, ex, ey } of turretChannels(w))
    one(slot, spec, age, x, y, ex, ey, Math.atan2(ey - y, ex - x));
  return out;
}

/**
 * The bodies the sim's beams reach before their looks do: the sim hits from a beam's first tick, but its line takes
 * LIFE.grow s to reach out, and a carried element's stream its own front's travel (BeamLookDef.front). Each is the first
 * body along such a beam, as the sim finds it (walls aside; before the beam's first tick, along the aim), with the time
 * (s) until the beam's look gets there. fx/status-hold.ts holds back their new statuses meanwhile, and bodies-track.ts
 * their hit flash.
 */
export function beamsArriving(w: World, devices = true): Map<number, number> {
  const out = new Map<number, number>(), b = w.bodies, half = SHAPES.beamWidth / 2;
  for (const q of arcaneBeams(w, devices)) {
    const v = BEAM_LOOKS[q.el]?.built ? BEAM_LOOKS[q.el].front : undefined;
    const arriveAt = (d: number) => Math.max(LIFE.grow, v ? (d - BEAM_FROM.forward) / v : 0);
    if ((!q.hit && q.age > 0) || q.age >= arriveAt(q.hit ? q.reach : SHAPES.beamRange)) continue;
    const dx = Math.cos(q.ang), dy = Math.sin(q.ang), far = q.hit ? q.reach + 0.5 : SHAPES.beamRange;
    let best = -1, bestD = far;
    for (let i = 0; i < b.kind.length; i++) {
      if (!b.kind[i] || b.hp[i] <= 0) continue;
      const ox = b.x[i] - q.x, oy = b.y[i] - q.z, R = b.r[i] + half, o2 = ox * ox + oy * oy;
      if (o2 <= b.r[i] * b.r[i]) continue;   // the caster
      const along = ox * dx + oy * dy, off2 = o2 - along * along;
      if (along < 0 || off2 > R * R) continue;
      const d = along - Math.sqrt(R * R - off2);
      if (d < bestD) { bestD = d; best = i; }
    }
    const left = arriveAt(bestD) - Math.max(0, q.age);
    if (best >= 0 && left > 0) out.set(best, Math.max(out.get(best) ?? 0, left));
  }
  return out;
}

// ---- the line -----------------------------------------------------------------------------------------------------

/** The surges: spacing (u), speed (u/s) and length (u) at n runes; slow and soft, since racing white blocks read as beads. */
const surgeOf = (n: number) => { const v = 16.5 + 2.25 * n; return { v, sp: 2.4, len: 1.5 + 0.15 * n }; };
/** The body's and the core's half-widths (u) at n runes; the halo's reach and strength. A wizard is 2.7 u tall. */
const widthOf = (n: number, g = beamGirth(n)) => ({
  body: (0.1 + 0.02 * n) * g,
  core: (n >= 4 ? 0.035 + 0.01 * n : 0.025 + 0.008 * n) * g,
  halo: 0.45 + 0.09 * n, // (the haze stays: any wider it hides whoever the beam holds)
  haloK: 0.55 + 0.1 * n,
});

const LINE = /* glsl */ `${LINE_HEAD}
// Arcane's own colours: violet plasma wisps, a magenta body, a white-hot core, the parting smoke violet-white.
vec4 look(float along, float across, float len) {
  BeamT T = beamTerms(along, across, len);
  vec3 c = vec3(1.2, 0.06, 2.0) * T.wisp * T.lit * uHaloK * 1.8 + vec3(0.7, 0.03, 1.0) * T.haze * T.lit;
  c += mix(vec3(3.0, 1.6, 3.4), vec3(1.5, 0.08, 2.4), smoothstep(0.0, 0.3, uAfter)) * T.smoke * 2.0;
  c += mix(vec3(1.5, 0.18, 1.9), vec3(2.4, 0.9, 2.8), T.body) * T.body * (1.0 + 0.4 * T.pulse + 0.6 * T.bulge);
  c += mix(vec3(3.0, 2.2, 3.4), vec3(5.0, 4.8, 5.2), max(uWhite, T.pulse)) * T.core;
  c += vec3(2.2, 0.5, 2.9) * T.pulseCloud * 2.4 + vec3(2.0, 0.45, 2.6) * T.hitCloud * 1.4;
  float a = clamp(T.body * 0.85 + T.wisp * 0.55 * uHaloK + T.haze * 0.5 + T.pulseCloud * 0.2 + T.hitCloud * 0.45 + T.smoke * 0.3, 0.0, 0.95);
  return vec4(c, a);
}`;

/**
 * The haze round the beam (drawn into the stage's distortion pass): a pixel offset from two noises flowing along it,
 * strongest a little outside the bright body, none inside it, fading at both ends.
 */
const HAZE = /* glsl */ `
uniform float uClock, uHazeW, uOnH;
vec4 look(float along, float across, float len) {
  float x = abs(across);
  float env = smoothstep(uHazeW, uHazeW * 0.45, x) * smoothstep(uHazeW * 0.12, uHazeW * 0.3, x)
            * smoothstep(-0.2, 0.6, along) * smoothstep(len + 0.3, len - 0.5, along);
  vec3 p = vec3(along * 2.3 - uClock * 5.0, across * 4.5, uClock * 1.4);
  float n1 = vnoise3(p) - 0.5, n2 = vnoise3(p * 1.9 + vec3(17.0, 5.0, uClock * 0.7)) - 0.5;
  float amp = 2.4 * env * uOnH;
  return vec4((n1 * 1.4 + n2 * 0.6) * amp, (n2 * 1.4 - n1 * 0.6) * amp * 0.6, 0.001 + env, 0.0);
}`;

const FLOOR = /* glsl */ `
uniform float uFW, uOnG, uClock, uSurgeSp, uSurgeV, uHitG, uFK;
uniform vec3 uFC;
vec4 look(float along, float across, float len) {
  float k = exp(-(across * across) / (uFW * uFW) * 2.5);
  float ends = smoothstep(-0.3, 0.9, along) * (1.0 - smoothstep(len - 0.1, len + 0.3, along));
  float f = fract((along - uClock * uSurgeV) / uSurgeSp), surge = smoothstep(0.55, 1.0, f) * smoothstep(1.0, 0.97, f);
  float strip = k * ends * (0.85 + 0.0 * surge);
  float dl = along - len, pool = uHitG * exp(-(dl * dl + across * across) / 0.3);
  float e = (strip * uFK + pool * 0.9) * uOnG;
  return vec4(uFC * e, 0.0);
}`;

// ---- particles -----------------------------------------------------------------------------------------------------


/** The beam's phases (phase.ts): it grows in 0.1 s, the beam itself goes out in 0.14 s, the plasma lingers 1.6 s as smoke. */
const LIFE = { grow: 0.1, fall: 0.14, linger: 1.6 };

/** Each layer's births a second and life (s), at n runes and impact variant (0 a, 1 b). */
const RATE = {
  hit: (n: number, b: number) => (b ? 26 + 6 * n : 34 + 8 * n), hitLife: (b: number) => (b ? 0.42 : 0.32),
  shed: (n: number) => 8 + 6 * n, shedLife: 0.4,
};

/** Sparks off the impact, thrown back toward the caster (a: a narrow splash; b: wide, faster, more). */
const HIT_SPARKS = streamMotion(/* glsl */ `${HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  if (A.w <= 0.0 || ts < 0.08) return P0();
  float tt = age * uLife, back = A.z + 3.14159265;
  float a = back + (rnd(k, 1.0) * 2.0 - 1.0) * mix(1.7, 2.4, uImp);
  float v = mix(3.0, 3.0, uImp) + rnd(k, 2.0) * mix(5.5, 6.5, uImp), up = (rnd(k, 3.0) * 1.6 - 0.45) * v * 0.55;
  Particle p = P0(); p.alive = true;
  p.pos = beamPt(A, A.w) + vec3(cos(a) * v, up, sin(a) * v) * tt + vec3(0.0, -5.0 * tt * tt, 0.0);
  p.pos.y = max(p.pos.y, uLev.z + 0.03);
  p.size = mix(0.03, 0.03, uImp) * (1.0 - 0.5 * age);
  p.stretch = 0.03;
  p.col = vec4(age, rnd(k, 4.0), 0.0, 1.0 - age * age);
  return p;
}`);

/** Sparks shed off the line's sides from three runes, from where the beam was when they were born. */
const SHED = streamMotion(/* glsl */ `${HEAD}
uniform float uGrav;
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  float L = abs(A.w) - uLev.x;
  if (L < 0.6) return P0();
  float tt = age * uLife, d = uLev.x + 0.3 + rnd(k, 11.0) * (L - 0.3), side = rnd(k, 12.0) < 0.5 ? -1.0 : 1.0, v = 0.5 + rnd(k, 13.0) * 1.3;
  vec2 dir = vec2(cos(A.z), sin(A.z)), nn = vec2(-dir.y, dir.x) * side;
  Particle p = P0(); p.alive = true;
  p.pos = beamPt(A, d) + vec3(nn.x, 0.0, nn.y) * (0.05 + v * tt) + vec3(0.0, (rnd(k, 14.0) - 0.35) * v * tt - uGrav * tt * tt, 0.0);
  p.size = 0.018; p.stretch = 0.03;
  p.col = vec4(age, rnd(k, 15.0), 0.0, 1.0 - age);
  return p;
}`);

/** A spark: covering, so it shows on pale stone; hot cooling to the element's dark (Arcane: white-pink to magenta). */
const LOOK_SPARK = /* glsl */ `
uniform vec3 uSpH, uSpC;
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float m = smoothstep(1.0, 0.25, length(uv));
  vec3 c = mix(uSpH, uSpC, smoothstep(0.1, 0.7, col.x));
  return vec4(c * m, m * 0.85) * col.w;
}`;

/**
 * The flares (not a stream: eight fixed shapes, each one surface, never a cluster). 0 the staff's flash, 1 its star; 2 the
 * impact's flash, 3 its star; 4 the second star turning inside it (b); 5, 6 shockwave rings pulsing out of the impact
 * (b); 7 a ring pulsing off the staff (five runes). data.x is the kind: 1 a four-point star, 2 a shockwave ring, 3 a
 * flash disc (toon bands, its edge eroded by noise); data.y a seed for its noise.
 */
const FLARE = /* glsl */ `
uniform float uTime, uOnF, uHitOn, uStar, uLaunch;
uniform vec3 uStaff, uHit;
${HEAD}
Particle emitParticle(float slot, float back) {
  Particle p = P0();
  float t = uTime - back, fl = 0.88 + 0.12 * sin(t * 37.0) * sin(t * 13.0 + 1.0);
  p.alive = true; p.col = vec4(1.0);
  if (slot < 0.5) { p.pos = uStaff; p.size = (0.38 + 0.06 * uN) * fl * uOnF * (1.0 + 0.5 * uLaunch); p.data = vec4(3.0, 1.0, 0.0, 0.0); }
  else if (slot < 1.5) { p.pos = uStaff; p.size = (0.2 + 0.04 * uN) * fl * uOnF * uStar; p.data.x = 1.0; }
  else if (slot < 2.5) { p.pos = uHit; p.size = 0.0; p.data = vec4(3.0, 2.0, 0.0, 0.0); }
  else if (slot < 3.5) { p.pos = uHit; p.size = (0.12 + 0.02 * uN) * fl * uHitOn * uStar; p.rot = 0.06 * sin(t * 5.0); p.data.x = 1.0; }
  else if (slot < 4.5) { p.pos = uHit; p.size = (0.32 + 0.06 * uN) * (0.8 + 0.2 * sin(t * 19.0)) * uHitOn * step(0.5, uImp) * uStar; p.rot = 0.785 + t * 0.9; p.data.x = 1.0; p.col.w = 0.7; }
  else if (slot < 6.5) {
    float ph = fract(t * 2.4 + (slot - 5.0) * 0.5);
    p.pos = uHit; p.size = (0.2 + ph * (0.6 + 0.12 * uN)) * uHitOn * step(0.5, uImp); p.data = vec4(2.0, slot, ph, 0.0); p.col.w = 1.0 - ph;
  } else {
    float ph = fract(t * 2.2);
    p.pos = uStaff; p.size = (0.12 + ph * 0.6) * uOnF * step(4.5, uN); p.data = vec4(2.0, 9.0, ph, 0.0); p.col.w = 1.0 - ph;
  }
  return p;
}`;

const LOOK_FLARE = /* glsl */ `
uniform float uTime;
uniform vec3 uFl0, uFl1, uFl2, uFl3, uFlG;
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float r = length(uv), aa = fwidth(r) * 1.2;
  // the edge's wobble round the circle (seamless: noise sampled on a circle), moving with time
  vec2 cs = r > 1e-4 ? uv / r : vec2(1.0, 0.0);
  float wob = vnoise3(vec3(cs * 1.8 + data.y * 7.0, uTime * 7.0 + data.y)) * 0.65 + vnoise3(vec3(cs * 4.0 - data.y * 3.0, uTime * 11.0)) * 0.35;
  if (data.x > 2.5) {
    // a flash disc in toon bands (white, pale pink, magenta, a thin dark violet rim) with a soft translucent fringe
    float R = 0.62 + 0.3 * wob, q = r / R;
    float b1 = smoothstep(0.4 + aa, 0.4 - aa, q), b2 = smoothstep(0.7 + aa, 0.7 - aa, q), b3 = smoothstep(0.92 + aa, 0.92 - aa, q), b4 = smoothstep(1.0 + aa, 1.0 - aa, q);
    vec3 c = mix(uFl0, mix(uFl1, mix(uFl2, uFl3, b1), b2), b3);
    float fringe = (1.0 - b4) * smoothstep(1.45, 1.0, q) * 0.35;
    return vec4(c * b4 + uFlG * fringe, b4 * 0.92) * col.w;
  }
  if (data.x < 1.5) {
    // four sharp rays tapering to their tips, white down the middle, magenta at their edges, a dark violet outline
    float ax = abs(uv.x), ay = abs(uv.y);
    float wh = 0.11 * pow(max(1.0 - ax, 0.0), 1.6), wv = 0.11 * pow(max(1.0 - ay, 0.0), 1.6);
    float aa = fwidth(uv.x) * 1.2;
    float h = smoothstep(wh + aa, wh - aa, ay), v = smoothstep(wv + aa, wv - aa, ax);
    float ho = smoothstep(wh * 1.6 + aa + 0.012, wh * 1.6 - aa + 0.012, ay) * step(ax, 0.97), vo = smoothstep(wv * 1.6 + aa + 0.012, wv * 1.6 - aa + 0.012, ax) * step(ay, 0.97);
    float ray = max(h, v), out1 = max(ho, vo), inner = max(h * smoothstep(wh, 0.0, ay), v * smoothstep(wv, 0.0, ax));
    float core = exp(-r * r * 30.0);
    vec3 c = mix(uFl1, uFl3, max(inner, core));
    vec3 rgb = mix(uFl0, c, ray) * out1 + uFlG * exp(-r * r * 6.0) * 0.4;
    return vec4(rgb, out1 * 0.95) * col.w;
  }
  // a shockwave ring: a white leading edge, a magenta band behind it, broken by the noise as it thins out
  float w = mix(0.16, 0.05, data.z), d = r - 0.85;
  float band = smoothstep(aa, -aa, d) * smoothstep(-w - aa, -w + aa, d);
  float lead = smoothstep(aa, -aa, d) * smoothstep(-w * 0.35 - aa, -w * 0.35 + aa, d);
  float keep = step(data.z * 0.8, wob);
  vec3 c = mix(uFl1, uFl3, lead);
  return vec4(c * band * keep, band * keep * 0.6) * col.w;
}`;



/** One beam slot's drawing: the line, its floor strip, the flares and sparks, and its two lights. */
export class ArcaneBeam {
  readonly group = new THREE.Group();
  private trail = new AimTrail();
  /** The channel as seen (effect clock), the caster's floor height, and its runes; null when nothing is drawn. */
  private rec: { t0: number; end: number; last: number; n: number; groundY: number; el: number; el2: number; n2: number; share2: number } | null = null;
  /** The lesser carried element's own drawing (beam-mix.ts). */
  private mixParts: MixParts;
  /** Forget the channel being drawn. */
  reset(): void { this.rec = null; this.trail.clear(); }
  private line: BeamStrip;
  /** The heat haze round the line (the stage's distortion pass; ArcaneBeams.haze holds it). */
  readonly haze: BeamStrip;
  private H = { uClock: { value: 0 }, uHazeW: { value: 0.6 }, uOnH: { value: 0 } };
  private floor: GroundStrip;
  private flare: ParticleBatch;
  private sparks: ParticleBatch;
  private shed: ParticleBatch;
  /** Each carried element's own line and parts (beam-looks.ts), built once per slot; only the worn one shows. */
  private looks = new Map<number, { line: BeamStrip | null; parts: BeamParts | null }>();
  private frame: BeamFrame;
  private U = {
    uTime: { value: 0 }, uEnd: { value: 1e9 }, uN: { value: 1 }, uImp: { value: 0 }, uLev: { value: new THREE.Vector4(BEAM_FROM.forward, BEAM_FROM.height, 0, 0) }, uAim: this.trail.uniform,
  };
  private L = {
    uClock: { value: 0 }, uBody: { value: 0.1 }, uCore: { value: 0.03 }, uHalo: { value: 0.15 }, uHaloK: { value: 0.2 }, uWide: { value: 1 }, uWhite: { value: 0 }, uOnL: { value: 1 }, uAfter: { value: 0 },
    uSurgeSp: { value: 3 }, uSurgeV: { value: 20 }, uSurgeL: { value: 0.5 }, uHitL: { value: 0 },
  };
  private G = { uFW: { value: 0.5 }, uOnG: { value: 0 }, uHitG: { value: 0 }, uFK: { value: 0.5 }, uFC: { value: v3(ARCANE_PAL.floor) } };
  private F = { uOnF: { value: 0 }, uHitOn: { value: 0 }, uLaunch: { value: 0 }, uStaff: { value: new THREE.Vector3() }, uHit: { value: new THREE.Vector3() } };
  /** The look's colours for the sparks and flares (BeamPal), shared by their batches. */
  private P = {
    uSpH: { value: v3(ARCANE_PAL.spH) }, uSpC: { value: v3(ARCANE_PAL.spC) }, uStar: { value: 1 }, uGrav: { value: 2.2 },
    uFl0: { value: v3(ARCANE_PAL.fl[0]) }, uFl1: { value: v3(ARCANE_PAL.fl[1]) }, uFl2: { value: v3(ARCANE_PAL.fl[2]) }, uFl3: { value: v3(ARCANE_PAL.fl[3]) }, uFlG: { value: v3(ARCANE_PAL.fl[4]) },
  };
  private pal = ARCANE_PAL;
  /** The beam last leant (its start) and when. */
  private leant = NaN; private leantAt = 0;
  /** How the whole beam lies along the hillside (lean.ts): the rest of this file works over level ground. */
  private readonly lean = { value: new THREE.Vector4() };
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();

  constructor(seed: number, private readonly heightAt: HeightAt, private turret = false) {
    this.line = new BeamStrip({ look: LINE, uniforms: this.L, order: 3 });
    this.haze = new BeamStrip({ look: HAZE, uniforms: this.H, soft: 0.4 });
    this.haze.mesh.visible = false;
    this.floor = new GroundStrip({ look: FLOOR, uniforms: { ...this.G, uClock: this.L.uClock, uSurgeSp: this.L.uSurgeSp, uSurgeV: this.L.uSurgeV } }, heightAt);
    this.flare = new ParticleBatch({ motion: FLARE, look: LOOK_FLARE, cap: 8, order: 5, soft: 0.2, uniforms: { ...this.U, ...this.F, ...this.P } });
    this.sparks = new ParticleBatch({ motion: HIT_SPARKS, look: LOOK_SPARK, cap: Math.ceil(RATE.hit(5, 1) * RATE.hitLife(1)) + 2, order: 4, soft: 0.1, uniforms: { ...this.U, ...this.P, uRate: { value: 1 }, uLife: { value: 1 } } });
    this.sparks.u.uSeed.value = seed + 1;
    const shedCap = Math.max(...[ARCANE_PAL, ...Object.values(BEAM_LOOKS).map((d) => d.pal)].map((p) => RATE.shed(5) * p.shedK * p.shedLife));
    this.shed = new ParticleBatch({ motion: SHED, look: LOOK_SPARK, cap: Math.ceil(shedCap) + 2, order: 4, soft: 0.1, uniforms: { ...this.U, ...this.P, uRate: { value: 1 }, uLife: { value: 1 } } });
    this.shed.u.uSeed.value = seed + 2;
    this.group.add(this.floor.mesh, this.line.mesh, this.sparks.mesh, this.shed.mesh, this.flare.mesh);
    this.frame = { t: 0, age: 0, n: 1, hit: false, walled: false, hitOn: 0, on: 0, grow: 0, after: 0, len: 0, a: this.a, b: this.b, groundY: 0, lights: null, lift: (x, z) => leanAt(this.lean.value, x, z), U: this.U, L: this.L, el2: -1, n2: 0, share2: 0, mix: 0 };
    this.mixParts = new MixParts(seed + 90);
    this.mixParts.group.visible = false;
    this.group.add(this.mixParts.group);
    // each look built so far: its own line (a shader error in one look then breaks only that look) and its parts
    for (const [el, def] of Object.entries(BEAM_LOOKS)) {
      if (!def.built) continue;
      const line = def.line ? new BeamStrip({ look: def.line, uniforms: this.L, order: 3 }) : null;
      const parts = def.parts ? def.parts({ U: this.U, L: this.L, seed: seed + 40 + 10 * Number(el), heightAt }) : null;
      if (line) { line.mesh.name = `arcane.${def.name}.line`; line.mesh.visible = false; this.group.add(line.mesh); }
      if (parts) { parts.group.name = `arcane.${def.name}`; parts.group.visible = false; this.group.add(parts.group); }
      this.looks.set(Number(el), { line, parts });
    }
    leanShaders(this.group, this.lean); leanShaders(this.haze.mesh, this.lean);
    this.group.visible = false;
  }

  /**
   * One frame at time t (s, the effect clock): `beam` is this slot's beam from the sim (arcaneBeams()), or null when it
   * isn't channelling; `groundY` the floor's height under the caster.
   */
  update(t: number, beam: BeamIn | null, groundY: number, impact: ImpactLook, lights: SpellLights | null): void {
    let r = this.rec;
    if (r && t < r.t0) { r = this.rec = null; this.trail.clear(); }
    if (beam) {
      const t0 = t - beam.age;
      if (!r || r.end < t || Math.abs(r.t0 - t0) > 0.05) { r = this.rec = { t0, end: Infinity, last: t, n: beam.n, groundY, el: beam.el, el2: beam.el2, n2: beam.n2, share2: beam.share2 }; this.trail.clear(); }
      r.last = t; r.n = beam.n; r.groundY = groundY; r.el = beam.el; r.el2 = beam.el2; r.n2 = beam.n2; r.share2 = beam.share2;
      this.trail.record(t, { x: beam.x, z: beam.z, ang: beam.ang, reach: beam.hit ? beam.reach : -beam.reach });
    } else if (r && r.end === Infinity) r.end = r.last;
    if (r && t > r.end + Math.max(RATE.hitLife(1), LIFE.linger) + 0.05) r = this.rec = null;
    this.group.visible = !!r;
    if (!r) { this.haze.mesh.visible = false; return; }
    const n = r.n, imp = impact === 'b' ? 1 : 0, gy = r.groundY;
    this.look(r.el);
    this.trail.fill(t);
    const now = this.trail.at(t), hit = now.reach > 0, reach = Math.abs(now.reach);
    const { grow, on: wide, after } = phaseOf(t, r.t0, r.end, LIFE);
    const height = this.turret ? socketHeight(now.x, now.z, t) : BEAM_FROM.height;
    const forward = this.turret ? 0 : BEAM_FROM.forward;
    const cs = Math.cos(now.ang), sn = Math.sin(now.ang), len = Math.max(0, reach - forward) * grow;
    this.a.set(now.x + cs * forward, gy + height, now.z + sn * forward);
    this.b.set(this.a.x + cs * len, this.a.y, this.a.z + sn * len);
    const up = rise(this.heightAt, now.x, now.z, cs, sn, Math.max(1, reach)), lean = this.lean.value;
    leanTo(lean, up * cs, up * sn, now.x, now.z, r.t0 === this.leant ? t - this.leantAt : Infinity);
    this.leant = r.t0; this.leantAt = t;
    // (it leaves the staff's own height, a step off the caster's feet)
    const step = leanAt(lean, this.a.x, this.a.z); this.a.y -= step; this.b.y -= step;
    // the line
    const W = widthOf(n), S = surgeOf(n);
    this.L.uClock.value = t; this.L.uBody.value = W.body; this.L.uCore.value = W.core; this.L.uHalo.value = W.halo; this.L.uHaloK.value = W.haloK;
    // its width holds once it stops (the wisps linger at full size); the beam itself goes out by uOnL
    this.L.uWide.value = 1; this.L.uOnL.value = wide; this.L.uAfter.value = after; this.L.uWhite.value = n >= 4 ? 1 : 0; this.L.uSurgeSp.value = S.sp; this.L.uSurgeV.value = S.v; this.L.uSurgeL.value = S.len;
    const lineOn = (wide > 0 || after < 1) && len > 0.01, own = this.looks.get(r.el);
    for (const [el, lk] of this.looks) {
      if (lk.line) { lk.line.mesh.visible = lineOn && el === r.el; if (el === r.el) lk.line.set(this.a, this.b, W.halo * 2.6 * (1 + 2.0 * after) + 0.2, W.halo * 1.8 + 0.3); }
      if (lk.parts) lk.parts.group.visible = el === r.el;
    }
    this.line.mesh.visible = lineOn && !own?.line;
    this.line.set(this.a, this.b, W.halo * 2.6 * (1 + 2.0 * after) + 0.2, W.halo * 1.8 + 0.3);
    // its haze: a band about a wizard's arm either side of the line
    this.H.uClock.value = t; this.H.uHazeW.value = 0.5 + 0.04 * n; this.H.uOnH.value = wide * grow;
    this.haze.mesh.visible = wide > 0 && len > 0.01;
    this.haze.set(this.a, this.b, this.H.uHazeW.value + 0.05, 0.3);
    // the floor strip
    const hitOn = hit && grow >= 1 ? wide : 0;
    this.L.uHitL.value = hit ? 1 : 0;
    this.G.uFW.value = 0.7 + 0.1 * n; this.G.uOnG.value = wide * grow; this.G.uHitG.value = hitOn * (imp ? 1.3 : 0.8); this.G.uFK.value = 0.45 + 0.06 * n;
    this.floor.mesh.visible = wide > 0 && len > 0.01;
    this.floor.set(this.a.x, this.a.z, this.b.x, this.b.z, Math.max(this.G.uFW.value * 1.6, 1.2), 1.2);
    // particles
    this.U.uTime.value = t - r.t0; this.U.uEnd.value = r.end === Infinity ? 1e9 : r.end - r.t0; this.U.uN.value = n; this.U.uImp.value = imp;
    this.U.uLev.value.set(forward, gy + height, gy, 0);
    this.F.uOnF.value = wide * Math.min(1, (t - r.t0) / 0.06); this.F.uHitOn.value = hitOn; this.F.uStaff.value.copy(this.a); this.F.uHit.value.copy(this.b);
    this.sparks.u.uRate.value = RATE.hit(n, imp); this.sparks.u.uLife.value = RATE.hitLife(imp);
    this.shed.u.uRate.value = Math.max(1e-3, RATE.shed(n) * this.pal.shedK); this.shed.u.uLife.value = this.pal.shedLife;
    // the worn look's own parts
    this.F.uLaunch.value = this.pal.launch * Math.exp(-(t - r.t0) / 0.09);
    const f = this.frame;
    f.t = t; f.age = t - r.t0; f.n = n; f.hit = hit; f.walled = beam ? !!beam.walled : f.walled; f.hitOn = hitOn; f.on = wide; f.grow = grow; f.after = after; f.len = len; f.groundY = gy; f.lights = lights;
    f.el2 = r.el2; f.n2 = r.n2; f.share2 = r.share2; f.mix = mixOf(r.el, r.el2);
    if (own?.parts) own.parts.update(f);
    // the lesser carried element, if this pair is built (beam-mix.ts)
    this.mixParts.update(f, r.el);
    // light: small, at the staff and where it lands
    if (lights && wide > 0) {
      const flick = 0.85 + 0.15 * Math.sin(t * 31) * Math.sin(t * 11.7);
      lights.add(this.a.x, this.a.y + leanAt(lean, this.a.x, this.a.z), this.a.z, this.pal.light[0], (0.9 + 0.25 * n) * wide * flick, 3);
      lights.along(this.a, this.b, this.pal.light[1], (1.2 + 0.25 * n) * wide * flick, 3, (x, z) => leanAt(lean, x, z));
      if (hitOn > 0) lights.add(this.b.x, this.b.y + leanAt(lean, this.b.x, this.b.z), this.b.z, this.pal.light[1], (imp ? 2.4 + 0.8 * n : 1.4 + 0.4 * n) * beamGirth(n) * hitOn * flick, (imp ? 4 + 0.4 * n : 3 + 0.2 * n) * beamGirth(n));
    }
  }

  /** Wear the look of element el (BEAM_EL): the line's material and the colours of everything round it. */
  private look(el: number): void {
    const p = BEAM_LOOKS[el]?.built ? BEAM_LOOKS[el].pal : ARCANE_PAL;
    if (p === this.pal) return;
    this.pal = p;
    this.P.uSpH.value.set(...p.spH); this.P.uSpC.value.set(...p.spC); this.P.uStar.value = p.star; this.P.uGrav.value = p.grav;
    this.P.uFl0.value.set(...p.fl[0]); this.P.uFl1.value.set(...p.fl[1]); this.P.uFl2.value.set(...p.fl[2]); this.P.uFl3.value.set(...p.fl[3]); this.P.uFlG.value.set(...p.fl[4]);
    this.G.uFC.value.set(...p.floor);
  }

  /** What the worn look feeds the fluid. */
  get air(): readonly Ground[] { return (this.group.visible && this.rec?.end === Infinity && this.looks.get(this.rec.el)?.parts?.air) || []; }

  dispose(): void { for (const lk of this.looks.values()) { lk.line?.dispose(); lk.parts?.dispose(); } this.mixParts.dispose(); this.line.dispose(); this.haze.dispose(); this.floor.dispose(); this.flare.dispose(); this.sparks.dispose(); this.shed.dispose(); }
}

/** Every seat's Arcane beam: a pool with additional slots for turrets, each drawn while its beam runs. */
export class ArcaneBeams {
  readonly group = new THREE.Group();
  /** The impact variant drawn (cast3d.html ?impact=). */
  impact: ImpactLook = 'a';
  private slots: ArcaneBeam[] = [];
  /** Every beam's haze strip: the host adds it to the stage's distortion scene (FxStage.distort). */
  readonly haze = new THREE.Group();

  /** Forget every beam being drawn (a lab running its cast again from the start). */
  reset(): void { this.slots.forEach(s => s.reset()); }

  /** `seats`: the beams of seats 0 to seats - 1 are drawn (each a slot for its own and one for its Double's). */
  constructor(private heightAt: HeightAt, seats = MAX_SEATS) {
    for (let k = 0; k < seats * 2; k++) { const s = new ArcaneBeam(31 + k * 13, heightAt); this.slots.push(s); this.group.add(s.group); this.haze.add(s.haze.mesh); }
  }

  /** What each seat's own beam feeds the fluid (fluid-casts.ts). */
  readonly airs = new Map<number, readonly Ground[]>();

  /** One frame: the world's beams at effect time t. */
  update(w: World, t: number, lights: SpellLights | null, devices = true, off: Offsets | null = null): void {
    const all = arcaneBeams(w, devices);
    for (const q of all) if (q.hit && q.el === BEAM_EL.fire) q.walled = endsAtWall(w, q);
    // a wizard's beam (slot: seat x 2) starts where the wizard is drawn
    if (off) for (const q of all) if (q.slot < MAX_SEATS * 2 && q.slot % 2 === 0) { q.x += off.x[q.slot / 2]; q.z += off.y[q.slot / 2]; }
    for (const { slot } of all) if (!this.slots[slot]) {
      const beam = new ArcaneBeam(31 + slot * 13, this.heightAt, true);
      this.slots[slot] = beam;
      this.group.add(beam.group);
      this.haze.add(beam.haze.mesh);
    }
    this.slots.forEach((beam, k) => {
      const b = all.find((q) => q.slot === k) ?? null;
      beam.update(t, b, b ? this.heightAt(b.x, b.z) : 0, this.impact, lights);
    });
    this.airs.clear();
    for (let i = 0; i < MAX_SEATS; i++) { const air = this.slots[i * 2]?.air; if (air?.length) this.airs.set(i, air); }
  }

  dispose(): void { this.slots.forEach(s => s.dispose()); }
}

