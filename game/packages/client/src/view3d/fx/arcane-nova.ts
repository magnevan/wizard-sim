/**
 * The Arcane shockwave: discrete and magical rather than organic (docs/reference/spell-concepts/arcane/
 * arcane-shockwave-1.jpg: ideas 1 and 5 on the floor, 3 on top). Drawn for the Arcane nova (the Area on yourself), the burst
 * (cut to the aimed fan), the delayed blast going off (a whole ring where it was placed) and the Arcane self cast, under
 * rule set D (tools/spell-atlas/rules-d.js): the nova and burst are held, then released; the self cast is a dispel.
 *
 * - **The release**, an explosion of compressed magic: nothing races to an edge and halts. A flash and a pop at the
 *   centre; the magic circle (outer ring, turning glyphs, spokes) flashed there as a sigil that swells a little and goes
 *   out; a shock on the floor and a low shell wall thrown out under drag, fading as they slow; the charge's runes,
 *   sparks and soft clouds of the released magic flung out the same way.
 * - **The charge** (rule set D): runes fade in round the caster and spiral in
 *   on a tightening, quickening orbit; streaks of light are drawn in off the floor to the staff, where a core gathers; the
 *   caster alone sees a small gauge at their feet, a ring of segments filling round. A fuller charge releases bigger and
 *   flashes harder. The sim holds the cast (`seats.chargeT`, CHARGE in config.ts): the charge draws live from a real hold
 *   and the release plays at the share it reached (`seats.castCharge`). The lab can still preview it with `?archold=<s>`
 *   (the drawn effect holds that long after the sim's cast, then releases) and `?archarge=<0..1>`.
 * - **The dispel**, on the caster or an ally (sim EV.dispel): a ring of light lifts off them up past their head, and if
 *   they held magic (a ward, an aura) the shell of light round them cracks into shards that spin away and fall, and it
 *   sheds as motes in its own colours that fall to the floor and go out. The spark thrown at an ally, the shell and a
 *   broken ward's panes are dispel.ts's.
 *
 * Sizes and timing are the sim's (the ring's radius from its burst event). A pure function of the records and the clock,
 * kept per tick and cut back on a rewind, as cold.ts and fire-wave.ts.
 */
import * as THREE from 'three';
import { FAN_K } from './glsl';
import { burstLineHalf, DISPELLED, EL, EV, MAX_SEATS, N_EL, SHAPES, chargeTicks, chargingSpec, compile, heldQueue, imbueReach, imbueStretch, ringRadius, specOf, type World } from '@wizard-sim/sim';
import { GroundDecal } from './decal';
import { OnHill, leanAt } from './lean';
import { GeyserWatch } from './geyser';
import { caltropPops } from './caltrops-extra';
import type { SpellLights } from './lights';
import { NovaRing } from './nova-ring';
import { ParticleBatch } from './particles';
import { BurstList, RING, RingTracker, SlotPool, arcHoldS, centerAt, runesOf, stonePops, type RingRec } from './ring-shape';
import { palOf } from './standins';
import { optNum } from '../../dev-options';
import { knobUniforms } from './knobs3d';
import { DISPEL_SHELL, DispelThrow, flightTicks, type DispelHit } from './dispel';
import { burstLead, stoneExtra, isArcaneBurst, isArcaneNova, isZoneBlast, type Carried, carriedOf, isArcaneCarried } from './from-sim';
import { fxTexLoad } from './tex-ready';

/** The release: seconds the shock is thrown out for (it's gone by then); the shell's height. */
const ARC = { burst: 0.5, shellH: 0.75, shellPerRune: 0.4 };
/** The dispel: how long the shell holds before it shatters, the ring's lift, and how long it all lasts. */
const DISPEL = { crack: DISPEL_SHELL.hold, lift: 0.5, life: 1.3, r: 0.6 };
/** A charge held full: its runes' drift (rad/s), and how soon they slow to it (s). */
const DRIFT = { speed: 0.9, ease: 0.3 };
/** Where the staff's head is when the view gives no hand: up and a little ahead of the body. */
const HAND = { forward: 0.45, height: 1.35 };
/** The lab's preview of D's charge (seconds held after the sim's cast, and how full). */
const holdS = arcHoldS;
const chargeOf = (): number => Math.max(0.05, Math.min(1, optNum('archarge', 1)));
const lifeOf = (): number => Math.max(ARC.burst + 0.4 + holdS(), DISPEL.life, GLYPH.hold + GLYPH.burn + holdS());
/** Arcane's own colours for the bits in the air (a carried nova swaps in its element's). */
const MAGENTA: [number, number, number] = [0.95, 0.08, 0.85], MAG_HOT: [number, number, number] = [1.9, 1.2, 2.0];
const easeOut = (q: number): number => 1 - Math.pow(1 - Math.min(1, Math.max(0, q)), 3);

/** The fan mask (cold.ts's): uHalf over 3.1 is a whole ring. */
const FAN = /* glsl */ `
uniform float uFace, uHalf;
${FAN_K}
`;

/** The magic circle on the floor, or (uGauge) the caster's charge gauge. */
const CIRCLE = /* glsl */ `
uniform vec2 uC; uniform float uR, uPrev, uPrev2, uFlash, uFade, uClock, uSpin, uCore, uGauge, uFill, uShock;
uniform vec3 uTint; uniform float uTintK;
${FAN}
float band(float x, float c, float w) { return 1.0 - smoothstep(w * 0.5, w * 0.5 + 0.04, abs(x - c)); }
vec4 decal(vec3 wp) {
  vec2 d = wp.xz - uC; float rr = length(d), th = atan(d.y, d.x);
  float R = max(uR, 0.05);
  if (rr > max(R, max(uPrev, uPrev2)) + 0.4 || (uFade <= 0.0 && uShock <= 0.0)) return vec4(0.0);
  if (uGauge > 0.5) {
    // the caster's gauge: ten bold segments on the half of a ring nearer the camera (+z, the half the body doesn't
    // hide), filling left to right as the charge fills, a thin bright edge outside the filled part, all of it lit when full
    if (d.y < -0.05) return vec4(0.0);
    float f = clamp(1.0 - th / 3.14159265, 0.0, 1.0), seg = fract(f * 10.0);
    float on = band(rr, R, 0.16) * smoothstep(0.0, 0.05, seg) * (1.0 - smoothstep(0.92, 0.97, seg)) * smoothstep(-0.05, 0.08, d.y);
    float lit = step(f, uFill), full = step(0.999, uFill), edge = band(rr, R + 0.14, 0.03) * lit * smoothstep(-0.05, 0.08, d.y);
    float a = min(0.95, on * mix(0.32, 1.0, lit) + edge * 0.6) * uFade;
    return vec4(mix(vec3(0.6, 0.1, 0.55), vec3(1.5, 0.55, 1.5) + full * vec3(0.5), lit) * a, a);
  }
  float fan = fanK(th);
  if (fan <= 0.0) return vec4(0.0);
  // the outer ring, crisp, with a soft glow round it
  float outer = band(rr, R, 0.14), glowO = exp(-pow((rr - R) / 0.18, 2.0));
  // the glyph ring: small diamonds turning round it
  float n = max(8.0, floor(R * 4.0)), cell = fract((th + uSpin) * n / 6.2831853) - 0.5;
  vec2 q = vec2((rr - R * 0.84) / 0.16, cell * 6.2831853 * R * 0.84 / n / 0.16);
  float glyph = 1.0 - smoothstep(0.85, 1.0, abs(q.x) + abs(q.y));
  float ring2 = band(rr, R * 0.84, 0.05) * 0.7, ring3 = band(rr, R * 0.52, 0.07);
  // spokes (eight, turning slowly the other way), between the inner ring and the outer
  float sp = abs(sin((th - uSpin * 0.5) * 4.0)) * rr;
  float spokes = (1.0 - smoothstep(0.03, 0.07, sp)) * step(R * 0.2, rr) * step(rr, R * 0.84);
  // the shock on the floor: a broad soft band racing out and a thin one just behind it, fading as they go (uShock)
  float ghost = (band(rr, uPrev, 0.34) * 0.55 + band(rr, uPrev2, 0.1) * 0.45) * uShock;
  // the pop at the centre as it goes off
  float core = uCore * exp(-pow(rr / max(0.3, R * 0.6), 2.0));
  float sig = min(outer + glyph * 0.9 + ring2 + ring3 * 0.8 + spokes * 0.7, 1.0) * uFade;
  // covering, saturated magenta (light added over the pale stone washed it to pale pink), white-pink at the flash
  vec3 c = mix(vec3(0.95, 0.06, 0.85), vec3(1.9, 1.2, 2.0), max(uFlash, core) * 0.7) * (1.0 + 0.6 * uFlash);
  // a nova carrying an element: its afterimages and pop in the element's colour
  c = mix(c, uTint * (1.0 + 0.6 * uFlash) + vec3(0.4) * max(uFlash, core), uTintK);
  float a = min(0.95, sig * 0.9 + glowO * (0.12 + 0.3 * uFlash) * uFade + ghost + core) * fan;
  return vec4(c * a, a);
}`;

/**
 * The glyph circle of a nova carrying an element, stamped on the floor at full size the frame it goes off: an outer ring,
 * an inner glyph ring with the element's own signs at four nodes and small magenta diamonds between them, spokes, all
 * drawn the element's way (uStyle 1 Fire, 2 Cold, 3 Water, 4 Steam, 5 Lightning). uBurn 0..1 is its burning out, each
 * element's way: Fire chars to scorch, Cold rimes over, Water drains dark, Steam softens, Lightning flickers off.
 */
const GLYPHS = /* glsl */ `
uniform vec2 uC; uniform float uR, uFade, uFlash, uSpin, uStyle, uBurn, uClock, uL, uHasTex;
uniform vec3 uCol, uHot;
uniform sampler2D uTex, uLHaze, uLRings, uLRays, uLCracks, uLSigil;
uniform float uHasLayers, uIgnite, uBedK, uWarpK, uHazeHold, uPlasma;
uniform vec3 uRa, uRb, uRc, uRd, uRe, uGlowC, uRimC, uCoreC, uCoolC, uCrackC, uBedC;
uniform vec4 uMot;
${FAN}
float gh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gn(float x) { float i = floor(x), f = fract(x); return mix(gh(vec2(i, 3.1)), gh(vec2(i + 1.0, 3.1)), f * f * (3.0 - 2.0 * f)); }
float ln(float x, float w) { return 1.0 - smoothstep(w * 0.5, w * 0.5 + 0.035, abs(x)); }
// the element's sign at a node, in the node's frame: q.x outward, q.y along the ring, both about -1..1
float sign_(vec2 q, float st) {
  float d = abs(q.x) + abs(q.y);
  float frame = ln(d - 0.95, 0.14);
  if (st < 1.5) {   // Fire: a flame, its tip outward, in a diamond frame
    float t = q.x * 1.25 + 0.15, wdt = 0.5 * sqrt(max(0.0, 1.0 - t * t)) * (1.0 - 0.55 * clamp(t * 0.5 + 0.5, 0.0, 1.0));
    float fl = 1.0 - smoothstep(wdt - 0.06, wdt, abs(q.y + 0.12 * sin(t * 3.0)));
    return max(fl * step(-0.85, t) * step(t, 0.95), frame);
  }
  if (st < 2.5) {   // Cold: a small six-armed flake
    float a = atan(q.y, q.x), r = length(q), arm = abs(sin(a * 3.0)) * r;
    return (1.0 - smoothstep(0.05, 0.11, arm)) * step(r, 0.85) + ln(r - 0.18, 0.1) * 0.6;
  }
  if (st < 3.5) {   // Water: a foam crescent opening outward
    float c = 1.0 - smoothstep(0.6, 0.7, length(q)), cut = 1.0 - smoothstep(0.5, 0.6, length(q - vec2(0.32, 0.0)));
    return c * (1.0 - cut);
  }
  if (st < 4.5) {   // Steam: an S-curl of vapour
    vec2 a = q - vec2(0.0, 0.3), b = q + vec2(0.0, 0.3);
    return max(ln(length(a) - 0.32, 0.13) * step(0.0, q.x), ln(length(b) - 0.32, 0.13) * step(q.x, 0.0));
  }
  // Lightning: a forked bolt, outward, in a diamond frame
  float z = q.y - 0.25 * (abs(fract(q.x * 1.5 + 0.25) * 2.0 - 1.0) - 0.5);
  float bolt = ln(z, 0.16) * step(abs(q.x), 0.85);
  return max(bolt, frame * 0.8);
}
vec4 decalProc(vec3 wp) {
  vec2 d = wp.xz - uC; float rr = length(d), th = atan(d.y, d.x), R = max(uR, 0.05);
  if (uFade <= 0.0 || rr > R + 0.5) return vec4(0.0);
  float fan = fanK(th);
  if (fan <= 0.0) return vec4(0.0);
  float st = uStyle, wob = 0.0;
  if (st > 2.5 && st < 3.5) wob = 0.04 * sin(th * 9.0 + uClock * 4.0);            // Water's lines run like water
  if (st > 4.5) wob = 0.06 * (gn(th * 14.0 + floor(uClock * 18.0) * 7.0) - 0.5) * R * 0.3;   // Lightning's crackle
  float rw = rr + wob;
  float outer = ln(rw - R, 0.12), ring2 = ln(rw - R * 0.68, 0.06) * 0.8, inner = ln(rw - R * 0.3, 0.06) * 0.7;
  // eight spokes from the inner ring to the glyph ring; Cold grows them into a snowflake, Lightning forks them
  float ang = th - uSpin * 0.2, sec = 6.2831853 / 8.0, k = floor(ang / sec + 0.5), da = ang - k * sec;
  float u = rr, v = sin(da) * rr;
  if (st > 4.5) v += 0.12 * (gn(u * 5.0 + k * 9.0 + floor(uClock * 18.0)) - 0.5);
  float spoke = ln(v, 0.07) * step(R * 0.3, u) * step(u, R * 0.68);
  if (st > 1.5 && st < 2.5) {
    float s = 0.22 * R, f = fract(u / s) * s, br = ln(abs(v) - f * 0.9, 0.05) * step(R * 0.3, u) * step(u, R * 0.98) * step(abs(v), s * 0.9);
    spoke = max(spoke * 1.0, br) + ln(v, 0.07) * step(R * 0.68, u) * step(u, R);
  }
  // the nodes on the glyph ring: the element's sign at the four quarters, a magenta diamond at the four between
  float g = 0.2 * R, nk = floor(ang / (sec) + 0.5), na = nk * sec, isSign = 1.0 - mod(nk, 2.0);
  vec2 nd = vec2(cos(na + uSpin * 0.2), sin(na + uSpin * 0.2));
  vec2 lp = d - nd * R * 0.84, q = vec2(dot(lp, nd), dot(lp, vec2(-nd.y, nd.x))) / g;
  float node = sign_(q * (1.0 + 0.4 * (1.0 - isSign)), st) * isSign;
  float dia = (1.0 - smoothstep(0.32, 0.42, abs(q.x) + abs(q.y))) * (1.0 - isSign);
  float lines = min(1.0, outer + ring2 + inner + spoke * 0.85);
  float sig = max(lines, node);
  // burning out: Fire chars, Cold whitens to rime, Water darkens and drains, Steam softens, Lightning flickers
  float b = uBurn, keep = 1.0 - b;
  vec3 col = mix(uCol, uHot, 0.1 + 0.5 * uFlash);
  vec3 cOut = st < 1.5 ? vec3(0.06, 0.04, 0.03) : st < 2.5 ? vec3(1.5, 1.7, 1.8) : st < 3.5 ? vec3(0.08, 0.12, 0.13) : st < 4.5 ? vec3(1.3) : uCol;
  col = mix(col, cOut, smoothstep(0.0, 0.6, b));
  float flick = st > 4.5 ? step(0.35 * b, gh(vec2(floor(uClock * 24.0), k))) : 1.0;
  float soft = st > 3.5 && st < 4.5 ? 1.0 - 0.6 * b : 1.0;
  float bright = (0.7 + 0.35 * uL) * (1.0 + 0.4 * uFlash);
  float aSig = sig * soft * flick;
  float aDia = dia * keep;
  float a = min(0.95, aSig * (st < 1.5 ? mix(0.95, 0.6, b) : 0.9) * (st < 1.5 ? 1.0 : keep) * uFade + aDia * 0.95 * uFade) * fan;
  if (a <= 0.0) return vec4(0.0);
  vec3 c = col * (st > 2.5 && st < 3.5 || st < 1.5 && b > 0.5 ? 1.0 : bright);
  vec3 mag = vec3(0.95, 0.06, 0.85) * (1.0 + 1.2 * uFlash);
  c = mix(c, mag, aDia / max(a, 1e-3));
  // Fire's scorch is dark stone (not light added); everything else glows
  return st < 1.5 && b > 0.5 ? vec4(c * a * 0.3, a) : vec4(c * a, a);
}
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y);
}
// Fire's circle: the painted strokes are channels of burning heat. Heat flows round the circle through them (one
// coherent flow, no separate flames), the outer band and the inner pattern turn against each other, a deep glow of the
// same pattern lies under it, and it cools from the rim inward to a faint scorch along the stroke cores (uBurn).
vec3 glyphFireRamp(float T) {
  vec3 c = mix(vec3(0.4, 0.03, 0.01), vec3(0.85, 0.13, 0.01), smoothstep(0.0, 0.35, T));
  c = mix(c, vec3(1.0, 0.42, 0.03), smoothstep(0.35, 0.7, T));
  c = mix(c, vec3(1.0, 0.72, 0.2), smoothstep(0.7, 0.92, T));
  return mix(c, vec3(1.0, 0.92, 0.7), smoothstep(0.92, 1.1, T));
}
vec4 fireGlyph(vec2 d, float R) {
  float rr = length(d) / R, ang = atan(d.y, d.x);
  float outer = smoothstep(0.64, 0.7, rr), spin = mix(-0.7 * uSpin, uSpin, outer);
  float cs = cos(spin), sn = sin(spin);
  vec2 q = vec2(cs * d.x - sn * d.y, sn * d.x + cs * d.y) / R * 0.47 + 0.5;
  vec3 t = texture(uTex, q).rgb;
  float lum = max(t.r, max(t.g, t.b)), m = smoothstep(0.08, 0.45, lum);
  float halo = max(textureLod(uTex, q, 4.5).r, textureLod(uTex, q, 4.5).g);
  // heat flowing round the circle (sampled on rings, so it has no seam), two speeds
  vec2 p1 = vec2(cos(ang - uClock * 1.1), sin(ang - uClock * 1.1)) * (2.2 + 3.0 * rr) + vec2(rr * 4.0 - uClock * 0.9, 0.0);
  vec2 p2 = vec2(cos(ang + uClock * 1.7), sin(ang + uClock * 1.7)) * (5.0 + 7.0 * rr);
  float heat = smoothstep(0.2, 0.85, vn(p1) * 0.65 + vn(p2 + 9.0) * 0.35);
  // the rim cools first, the cooling running inward
  float cool = smoothstep(-0.12, 0.12, uBurn * 1.4 - (1.0 - rr) - 0.15);
  float T = (smoothstep(0.2, 0.95, lum) * 0.4 + heat * 0.55 + 0.08 * uL + 0.15 * uFlash) * (1.0 - cool);
  // Arcane's diamonds keep their magenta
  float mag = smoothstep(0.15, 0.35, min(t.r, t.b) - t.g) * (1.0 - cool);
  vec3 col = mix(glyphFireRamp(T), vec3(0.95, 0.1, 0.8) * (1.0 + 0.5 * uFlash), mag);
  float aLit = m * smoothstep(0.03, 0.25, T + mag);
  float aHalo = halo * 0.35 * (1.0 - cool) * (0.7 + 0.3 * heat);
  float scorch = smoothstep(0.5, 0.9, lum) * cool * 0.3 * (1.0 - smoothstep(0.6, 1.0, uBurn));
  vec3 rgb = col * aLit + vec3(0.9, 0.18, 0.02) * aHalo;
  float a = max(aLit * 0.95, scorch) + aHalo * 0.3;
  return vec4(rgb, min(0.97, a));
}
// An element's circle as layers (each painted glowing on black: its brightness is its alpha), stacked and moved on their
// own over a darkened bed; its colours and motion are the element's (LAYERED, below).
vec2 rot2(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
vec3 layerRamp(float T) {
  vec3 c = mix(uRa, uRb, smoothstep(0.0, 0.35, T));
  c = mix(c, uRc, smoothstep(0.35, 0.7, T));
  c = mix(c, uRd, smoothstep(0.7, 0.92, T));
  return mix(c, uRe, smoothstep(0.92, 1.1, T));
}
float hash1(float x) { return fract(sin(x * 12.9898) * 43758.5453); }
// How far the strokes have burnt down (0 whole, 1 gone): they thin to their cores and vanish rather than fade.
float gErode = 0.0;
vec4 layerAt(sampler2D t, vec2 d, float R, float a, float sc, float gain, float op, float halo) {
  vec2 q = rot2(d, a) / (R * sc) * 0.47 + 0.5;
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 || op <= 0.0) return vec4(0.0);
  vec3 c = texture(t, q).rgb;
  float l = max(c.r, max(c.g, c.b)), lo = 0.03 + 0.75 * gErode, m = smoothstep(lo, lo + 0.32, l);
  // emission: the element's ramp (never white), covering the floor only a little, so layers add up as light
  vec3 h = layerRamp(l * l * 0.62 * gain) * m;
  vec3 gl = textureLod(t, q, 2.5).rgb;
  float g = max(gl.r, max(gl.g, gl.b)) * halo * (1.0 - gErode);
  return vec4((h + uGlowC * g * 1.6) * op, min(1.0, m * 0.55 + g * 0.35) * op);
}
void over(inout vec4 acc, vec4 l) { acc.rgb = l.rgb + acc.rgb * (1.0 - l.a); acc.a = l.a + acc.a * (1.0 - l.a); }
float fadeOut(float t, float a, float b) { return 1.0 - smoothstep(a, b, t); }
// Lightning's field as a plasma globe, drawn live (a painted picture turned round can't wander): thin strands from a
// glowing electrode out to the rim, each curling on slow noise, fading in and out on its own cycle, some forking,
// blooming where they touch the rim.
vec4 plasmaGlobe(vec2 d, float R, float t, float lit) {
  float rr = length(d) / R, ang = atan(d.y, d.x);
  if (rr > 1.1) return vec4(0.0);
  vec3 col = vec3(0.0); float a = 0.0;
  for (int i = 0; i < 9; i++) {
    float fi = float(i);
    float life = smoothstep(-0.3, 0.5, sin(t * 0.5 + fi * 2.39));
    if (life <= 0.0) continue;
    float base = fi * 0.6981 + 0.4 * sin(t * 0.27 + fi * 1.7) + t * 0.1;
    float th = base + 0.7 * (vn(vec2(rr * 2.0 - t * 0.5, fi * 7.3)) - 0.5) * rr + 0.18 * (vn(vec2(rr * 6.5 - t * 1.2, fi * 3.1 + 40.0)) - 0.5) * rr;
    float lat = abs(mod(ang - th + 3.14159, 6.28318) - 3.14159) * max(rr, 0.02) * R;
    float th2 = th + max(rr - 0.45, 0.0) * 1.1 * (mod(fi, 2.0) < 0.5 ? 1.0 : -1.0);
    float lat2 = abs(mod(ang - th2 + 3.14159, 6.28318) - 3.14159) * max(rr, 0.02) * R;
    float along = smoothstep(0.08, 0.22, rr) * (1.0 - smoothstep(0.93, 0.99, rr)) * (0.4 + 0.6 * rr);
    float core = exp(-pow(lat / (0.011 * R), 2.0)) + 0.6 * step(0.45, rr) * exp(-pow(lat2 / (0.008 * R), 2.0));
    float glow = (exp(-pow(lat / (0.04 * R), 2.0)) + 0.5 * step(0.45, rr) * exp(-pow(lat2 / (0.035 * R), 2.0))) * 0.65;
    float tip = exp(-pow((rr - 0.95) / 0.05, 2.0)) * exp(-pow(lat / (0.07 * R), 2.0)) * 1.8;
    float k = life * along;
    col += (uCoreC * core + uGlowC * glow) * k + uRimC * tip * life;
    a += (core * 0.9 + glow * 0.45) * k + tip * life * 0.6;
  }
  // the electrode, breathing
  float c = exp(-pow(rr / 0.15, 2.0)) * (0.85 + 0.15 * sin(t * 2.5));
  col += mix(uGlowC, uCoreC, c) * c; a += c * 0.8;
  float go = lit * fadeOut(t - 0.25 * rr, 0.1, 0.45);
  return vec4(min(col, vec3(1.0)) * go, min(0.95, a) * go);
}
vec4 glyphLayers(vec2 d, float R) {
  // t: seconds from the release (negative while charging); uIgnite: 0..1, the strokes lighting from the centre out
  float t = uClock, rr = length(d) / R, ang = atan(d.y, d.x), L = 0.85 + 0.15 * uL;
  // a flicker for Lightning (uMot.w): the light stutters and the bolts jump between frames of their own
  float fk = floor(t * 16.0), flick = 1.0 - uMot.w * 0.45 * step(0.6, hash1(fk)), jolt = uMot.w * (hash1(fk + 3.1) - 0.5) * 0.35;
  // ignition: the whole footprint glows faintly at once (it never grows), and a ragged hot front runs out through it
  float front = uIgnite * 1.3, fr = rr + 0.15 * (vn(vec2(cos(ang), sin(ang)) * 3.0) - 0.5);
  float lit = max(0.2 * smoothstep(0.0, 0.15, uIgnite), 1.0 - smoothstep(front - 0.3, front, fr));
  float edge = exp(-pow((rr - front + 0.04) / 0.05, 2.0)) * (1.0 - smoothstep(0.85, 1.0, uIgnite));
  // burning out behind the blast: the strokes cool and erode from the centre outward, following the wave
  float out_ = smoothstep(0.08, 0.45, t - 0.25 * rr);
  float cool = smoothstep(0.0, 0.3, t - 0.25 * rr);
  vec4 acc = vec4(0.0);
  // the bed: spreads just ahead of the ignition, darkest under the circle, a ragged soft edge past the rim
  float sr = rr * (1.0 + 0.12 * (vn(vec2(cos(ang), sin(ang)) * 2.5 + 11.0) - 0.5));
  float spread = 1.0 - smoothstep(front - 0.05, front + 0.3, rr);
  float shade = uBedK * (1.0 - smoothstep(0.45, 1.35, sr)) * (0.85 + 0.25 * vn(d / R * 2.2 + 5.0)) * spread * smoothstep(0.0, 0.5, uIgnite);
  shade *= fadeOut(t - 0.2 * rr, 0.2, 0.65) * mix(1.0, 0.5, smoothstep(0.0, 0.3, t));   // never left alone at full darkness
  over(acc, vec4(uBedC * min(0.95, shade), min(0.95, shade)));
  // the haze: the element's field (sampled through a slow warp), clouds brighter toward the rim, after the release
  vec2 warp = vec2(vn(d * 1.3 + vec2(t * 0.7, 0.0)), vn(d * 1.3 + vec2(0.0, -t * 0.6) + 7.0)) - 0.5;
  // (uHazeHold: an element whose field already drifts at the rim while charging, Cold's frost mist)
  float hzOp = max(0.6 * smoothstep(0.0, 0.06, t), uHazeHold * lit * step(t, 0.0));
  vec4 hz = layerAt(uLHaze, d + warp * 0.35 * uWarpK, R, t * uMot.x, 1.0, 0.8 * L, hzOp * fadeOut(t, 0.25, 0.6), 0.0);
  hz.a *= 0.12 + 0.16 * uHazeHold; hz.rgb *= 0.75 * (0.45 + 0.55 * smoothstep(0.45, 1.0, rr));
  over(acc, hz);
  // the rim's glow, spilling outward past the edge, one wispy flow all round
  float e = rr - 0.97;
  float rim = exp(-pow(max(e, 0.0) / 0.14, 2.0)) * exp(-pow(min(e, 0.0) / 0.05, 2.0)) * 0.8 * lit * fadeOut(t, 0.3, 0.65) * flick;
  rim *= 0.55 + 0.9 * vn(vec2(cos(ang), sin(ang)) * 7.0 + vec2(rr * 6.0 - t * 1.5, t * 0.8));
  over(acc, vec4(uRimC * rim, rim * 0.5));
  // the fine detail (cracks, frost, caustics, wisps, arcs): fixed in the floor, ripping out at the release, then cooling
  float reveal = smoothstep(0.0, 0.18, t) * 1.1;
  gErode = smoothstep(0.45, 0.9, t);
  vec4 ck = layerAt(uLCracks, d + warp * 0.12 * max(0.0, uWarpK - 1.0), R, jolt, 1.0, 1.6 * L * flick, (1.0 - smoothstep(reveal - 0.12, reveal, rr)), 1.4);
  float ckc = smoothstep(0.3, 0.7, t);
  ck.rgb = mix(ck.rgb, uCrackC * ck.a, ckc);
  ck *= fadeOut(t, 0.45, 0.7) * mix(1.0, 0.35, ckc);
  if (uPlasma < 0.5) over(acc, ck);
  // the spokes and the hot centre: brightest at the release, gone first
  float flash = exp(-max(t, 0.0) * 14.0);
  gErode = out_;
  if (uPlasma > 0.5) over(acc, plasmaGlobe(d, R, t, lit));
  else over(acc, layerAt(uLRays, d, R, -t * uMot.y + jolt, 1.0, (1.2 + 0.15 * flash) * L * flick * (1.0 + 1.2 * edge), lit * fadeOut(t, 0.05, 0.3), 1.2));
  float c0 = exp(-pow(rr / 0.14, 2.0)) * lit * fadeOut(t, 0.1, 0.45) * flick;
  over(acc, vec4(uCoreC * c0, c0 * 0.6));
  // the rings: outer, middle and inner bands turning at their own speeds, a crackle running round them
  float band = (rr > 0.83 ? 0.55 : rr > 0.5 ? -0.4 : 0.9) * uMot.z;
  float crackle = 0.75 + 0.5 * vn(vec2(cos(ang - t * 2.0), sin(ang - t * 2.0)) * 9.0 + rr * 20.0);
  // the outer ring traces itself round in a sweep as the circle ignites
  float ringLit = rr > 0.83 ? smoothstep(0.0, 0.05, uIgnite * 1.4 - fract(ang / 6.2832 + 0.25)) : lit;
  vec4 rg = layerAt(uLRings, d, R, t * band, 1.0, crackle * L * flick * (1.0 + 1.2 * edge), ringLit, 1.6);
  rg.rgb = mix(rg.rgb, rg.rgb * uCoolC, cool);   // cooling
  over(acc, rg);
  // the four sigils on the middle band, turning with it, kindling as the front passes them
  float sa = -t * 0.4 * uMot.z, k = floor((ang - sa) / 1.5707963 + 0.5), ca = k * 1.5707963 + sa;
  vec2 outD = vec2(cos(ca), sin(ca)), tanD = vec2(-outD.y, outD.x), lp = d - outD * R * 0.72;
  float size = R * 0.19, sLit = smoothstep(0.72, 0.9, front);
  vec2 sq = vec2(dot(lp, tanD), dot(lp, outD)) / size * 0.5 + 0.5;
  if (sq.x > 0.0 && sq.y > 0.0 && sq.x < 1.0 && sq.y < 1.0 && sLit > 0.0) {
    vec3 sc = texture(uLSigil, sq).rgb;
    float sl = max(sc.r, max(sc.g, sc.b)), lo = 0.02 + 0.7 * out_, sm = smoothstep(lo, lo + 0.45, sl);
    vec3 sg = textureLod(uLSigil, sq, 2.5).rgb;
    float sh = max(sg.r, max(sg.g, sg.b)) * 0.8 * (1.0 - out_);
    vec3 col = mix(layerRamp(sl * sl * 0.65 * L * (1.0 + 0.6 * (1.0 - sLit))), layerRamp(sl * sl * 0.4), cool);
    float sGo = sLit * fadeOut(t - 0.15 * rr, 0.15, 0.4) * flick;
    over(acc, vec4((col * sm + uGlowC * sh * 1.2) * sGo, min(1.0, sm * 0.85 + sh * 0.3) * sGo));
  }
  // Arcane's mark between them: a hollow diamond round a small solid one, long along the ring, big enough to read at
  // the game's camera (a small solid diamond with a wide glow read as a triangle there)
  float ma = floor((ang - sa - 0.7853982) / 1.5707963 + 0.5) * 1.5707963 + sa + 0.7853982;   // the nearest midpoint (snapping to ca, the nearest sigil, cut each mark in half)
  vec2 md = d - vec2(cos(ma), sin(ma)) * R * 0.72;
  vec2 mq = vec2(dot(md, vec2(-sin(ma), cos(ma))), dot(md, vec2(cos(ma), sin(ma))));
  float dm = abs(mq.x) / (R * 0.1) + abs(mq.y) / (R * 0.065);
  float mGo = sLit * fadeOut(t - 0.15 * rr, 0.15, 0.4) * flick;
  float mLine = 1.0 - smoothstep(0.07, 0.13, abs(dm - 0.85));
  float mCore = 1.0 - smoothstep(0.3, 0.38, dm);
  float mHalo = exp(-pow(dm / 1.1, 2.0)) * 0.25;
  vec3 mCol = vec3(0.95, 0.1, 0.8) * (mLine + mHalo) + vec3(1.0, 0.75, 0.95) * mCore;
  over(acc, vec4(mCol * mGo, min(0.95, mLine * 0.9 + mCore * 0.95 + mHalo * 0.3) * mGo));
  return vec4(acc.rgb, min(0.95, acc.a));
}
// The painted glyph circle (uTex: the element's circle glowing on black, edge to edge): its brightness is its mask.
vec4 decal(vec3 wp) {
  if (uHasTex < 0.5) return decalProc(wp);
  vec2 d = wp.xz - uC; float rr = length(d), R = max(uR, 0.05);
  if (uFade <= 0.0 || rr > R * 1.32) return vec4(0.0);
  float fan = fanK(atan(d.y, d.x));
  if (fan <= 0.0) return vec4(0.0);
  if (uHasLayers > 0.5) return glyphLayers(d, R) * uFade * fan;
  if (uStyle < 1.5) return fireGlyph(d, R) * uFade * fan;
  float cs = cos(uSpin), sn = sin(uSpin);
  vec2 q = vec2(cs * d.x - sn * d.y, sn * d.x + cs * d.y) / R * 0.47 + 0.5;   // the painted circle's rim is 0.47 of the image out
  float st = uStyle, b = uBurn;
  // Steam blurs as it thins
  vec3 t = st > 3.5 && st < 4.5 ? textureLod(uTex, q, 3.5 * b).rgb : texture(uTex, q).rgb;
  float lum = max(t.r, max(t.g, t.b)), m = smoothstep(0.05, 0.5, lum);
  if (m <= 0.0) return vec4(0.0);
  float n = vn(q * 22.0) * 0.65 + vn(q * 61.0) * 0.35;
  vec3 c = t * (0.85 + 0.2 * uL) * (1.0 + 0.35 * uFlash) + vec3(0.15) * uFlash * m;
  float a = m;
  if (st < 2.5) { c = mix(c, vec3(0.95, 1.0, 1.05) * (0.7 + 0.3 * lum), smoothstep(0.0, 0.5, b)); a = m * (1.0 - smoothstep(0.5, 1.0, b)); }
  else if (st < 3.5) { c = mix(c, vec3(0.04, 0.08, 0.09), smoothstep(0.0, 0.6, b)); a = m * (1.0 - smoothstep(0.4, 1.0, b)) * (1.0 - 0.3 * step(n, b)); }
  else if (st < 4.5) { a = m * (1.0 - b); }
  else { float seg = floor(atan(q.y - 0.5, q.x - 0.5) * 3.0); a = m * (1.0 - b) * step(0.45 * b, gh(vec2(floor(uClock * 24.0), seg))); }
  a *= uFade * fan;
  return vec4(c * a, min(0.9, a * 0.8));
}`;

/**
 * Each element a carried nova shows: its glyph style, its colour and its hot colour (the afterimages, runes, sparks,
 * light). Kept at or under about 1: the tone mapping bleaches brighter colours to white on the pale floor.
 */
const CARRIED: Record<Carried, { style: number; col: [number, number, number]; hot: [number, number, number]; light: number }> = {
  fire: { style: 1, col: [0.95, 0.16, 0.02], hot: [1.2, 0.55, 0.08], light: 0xff8030 },
  cold: { style: 2, col: [0.45, 0.75, 1.1], hot: [0.95, 1.15, 1.3], light: 0x9fd8ff },
  water: { style: 3, col: [0.18, 0.52, 0.68], hot: [0.85, 1.0, 1.05], light: 0x70c8e0 },
  steam: { style: 4, col: [0.95, 0.92, 0.88], hot: [1.15, 1.08, 1.0], light: 0xfff0e0 },
  lightning: { style: 5, col: [0.6, 0.45, 1.15], hot: [1.15, 1.1, 1.35], light: 0xc8b8ff },
};
/** The painted glyph circles (content/generated/fx/glyph-<element>.jpg, glowing on black), once loaded; the procedural circle draws without one. */
const GLYPH_URLS = import.meta.glob<string>('../../../../../content/generated/fx/glyph-*.jpg', { eager: true, query: '?url', import: 'default' });
const GLYPH_TEX: Partial<Record<Carried, THREE.Texture>> = {};
async function loadGlyph(c: Carried): Promise<void> {
  const url = Object.entries(GLYPH_URLS).find(([p]) => p.endsWith(`/glyph-${c}.jpg`))?.[1];
  if (!url) return;
  try {
    const t = await new THREE.TextureLoader().loadAsync(url);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    GLYPH_TEX[c] = t;
  } catch { /* drawn without it */ }
}
/** An element's circle as separate layers (content/generated/fx/glyph-<element>-<layer>.jpg), stacked and moved on their own. */
const LAYER_NAMES = ['haze', 'rings', 'rays', 'cracks', 'sigil'] as const;
type LayerName = (typeof LAYER_NAMES)[number];
const LAYERS: Partial<Record<Carried, Partial<Record<LayerName, THREE.Texture>>>> = {};
async function loadLayer(c: Carried, n: LayerName): Promise<void> {
  const url = Object.entries(GLYPH_URLS).find(([p]) => p.endsWith(`/glyph-${c}-${n}.jpg`))?.[1];
  if (!url) return;
  try {
    const t = await new THREE.TextureLoader().loadAsync(url);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    (LAYERS[c] ??= {})[n] = t;
  } catch { /* drawn without it */ }
}
type V3 = [number, number, number];
/**
 * Each element's layered circle: its ramp (five stops, dark to hottest; colours stay at or under 1, or the pale floor
 * tone-maps them to white), the halo, rim, centre and cooling colours, the bed under it (colour, strength), and its
 * motion: uMot (haze spin, spokes spin, ring speed, flicker) and how much the haze churns (warp).
 */
const LAYERED: Record<Carried, { ramp: [V3, V3, V3, V3, V3]; glow: V3; rim: V3; core: V3; cool: V3; crack: V3; bed: V3; bedK: number; mot: [number, number, number, number]; warp: number; hazeHold?: number; plasma?: boolean }> = {
  fire: { ramp: [[0.4, 0.03, 0.01], [0.85, 0.13, 0.01], [1.0, 0.42, 0.03], [1.0, 0.72, 0.2], [1.0, 0.92, 0.7]], glow: [0.85, 0.2, 0.02], rim: [0.95, 0.3, 0.03], core: [1.0, 0.7, 0.2], cool: [1.0, 0.35, 0.15], crack: [0.25, 0.06, 0.02], bed: [0.09, 0.014, 0.0], bedK: 1.05, mot: [0.25, 0.2, 1, 0], warp: 1 },
  cold: { ramp: [[0.06, 0.16, 0.38], [0.3, 0.55, 0.9], [0.68, 0.86, 1.0], [0.88, 0.96, 1.0], [0.95, 0.98, 1.0]], glow: [0.3, 0.62, 1.0], rim: [0.65, 0.88, 1.0], core: [0.9, 0.96, 1.0], cool: [0.6, 0.75, 1.0], crack: [0.08, 0.12, 0.2], bed: [0.26, 0.38, 0.52], bedK: 0.7, mot: [0.2, 0, 0.5, 0], warp: 0.9, hazeHold: 0.5 },
  water: { ramp: [[0.0, 0.1, 0.12], [0.02, 0.3, 0.35], [0.15, 0.6, 0.62], [0.55, 0.88, 0.85], [0.9, 1.0, 0.97]], glow: [0.05, 0.45, 0.5], rim: [0.3, 0.8, 0.8], core: [0.7, 0.95, 0.95], cool: [0.5, 0.8, 0.9], crack: [0.2, 0.45, 0.5], bed: [0.0, 0.12, 0.15], bedK: 0.95, mot: [0.4, 0.5, 0.8, 0], warp: 1.2, hazeHold: 0.6 },
  steam: { ramp: [[0.3, 0.08, 0.2], [0.7, 0.35, 0.55], [0.92, 0.72, 0.85], [0.97, 0.92, 0.94], [1.0, 0.98, 0.98]], glow: [0.9, 0.55, 0.7], rim: [1.0, 0.8, 0.88], core: [1.0, 0.95, 0.95], cool: [0.85, 0.8, 0.85], crack: [0.2, 0.16, 0.18], bed: [0.13, 0.09, 0.11], bedK: 0.8, mot: [0.25, 0.1, 0.7, 0], warp: 1.8, hazeHold: 1.0 },
  lightning: { ramp: [[0.12, 0.0, 0.25], [0.38, 0.05, 0.7], [0.8, 0.45, 1.0], [0.97, 0.88, 1.0], [1.0, 0.95, 1.0]], glow: [0.55, 0.1, 0.9], rim: [0.75, 0.3, 1.0], core: [1.0, 0.95, 1.0], cool: [0.6, 0.4, 0.9], crack: [0.12, 0.04, 0.2], bed: [0.07, 0.01, 0.14], bedK: 1.0, mot: [0.15, 0, 0.5, 0], warp: 0.6, plasma: true },
};
const ELEMENTS = ['fire', 'cold', 'water', 'steam', 'lightning'] as const;
if (typeof document !== 'undefined') fxTexLoad(Promise.all([...ELEMENTS.map(loadGlyph), ...ELEMENTS.flatMap((c) => LAYER_NAMES.map((n) => loadLayer(c, n)))]));   // (awaited all together: tex-ready.ts)

/** The glyph circle's size against the nova's reach, and when it burns out (s after the release). */
const GLYPH = { r: 0.95, hold: 0.35, burn: 0.55 };

/** The shell: a translucent wall, a crisp bright rim on top, bands of light running up it; uLift raises it off the floor. */
const SHELL = /* glsl */ `
uniform float uFade, uClock, uGrow, uLift, uBand, uBody, uTintK;
uniform vec3 uTint, uTintHot;
${FAN}
vec4 look(vec2 p) {
  float H = max((uHeight / (1.0 + uLift)) * uGrow, 1e-3), y = (p.y - uLift * H) / H;
  if (y < 0.0 || y > 1.0 || uFade <= 0.0) return vec4(0.0);
  float fan = fanK(p.x);
  float rim = smoothstep(0.86, 0.97, y) * (1.0 - smoothstep(0.985, 1.0, y));
  float bands = smoothstep(0.82, 1.0, fract(y * 3.0 - uClock * uBand)) * 0.5;
  float body = (0.22 + 0.25 * (1.0 - y)) * uBody;
  float foot = uLift > 0.0 ? smoothstep(0.0, 0.35, y) : smoothstep(0.0, 0.05, y);
  float a = (body + bands * 0.35 + rim * 0.9) * uFade * fan * foot;
  vec3 c = mix(mix(vec3(0.85, 0.08, 0.8), vec3(1.8, 1.0, 1.9), rim), mix(uTint, uTintHot, rim), uTintK);
  return vec4(c * a, min(a, 0.95));
}`;

/**
 * The bits in the air, one batch per wave, by uMode: 1 the charge (runes orbiting in, streaks drawn to the staff, its
 * core), 2 the release (the runes flung out, sparks, the pop), 3 the dispel (the shattering shell, the shed magic).
 * col.x is the kind (0 rune, 1 streak, 2 glow, 3 shard, 4 mote), col.w the strength; data.rgb a mote's colour.
 */
const N_PARTS = 64;
const MOTION = /* glsl */ `
uniform float uMode, uAge, uHold, uL, uOut, uSpin, uShed;
uniform vec3 uC, uHand, uShedCol;
${FAN}
Particle emitParticle(float k, float back) {
  Particle o = P0();
  float a = uAge - back;
  if (a < 0.0) return o;
  float ang = rnd(k, 1.0) * 6.2831853;
  if (uMode < 1.5) {
    // the charge: a = seconds held of uHold; p how far through
    float p = clamp(a / max(uHold, 1e-3), 0.0, 1.0);
    // past = seconds held full; full = 0..1, settled into the hold
    float past = max(0.0, a - uHold), full = smoothstep(0.0, 0.8, past);
    if (k < 12.0) {
      // a rune: fades in at its own moment, then spirals in on a quickening orbit at the waist
      float s = rnd(k, 2.0) * 0.55, q = clamp((p - s) / (1.0 - s), 0.0, 1.0);
      if (p < s) return o;
      float rr = mix(max(1.5, uOut * (0.8 + 0.45 * rnd(k, 3.0))), 0.5, q * q * (3.0 - 2.0 * q));
      // each keeps its own part of the circle, so they don't pile up into a tangle
      float th = (k + 0.6 * rnd(k, 1.0)) * 0.5236 + uSpin * (1.0 + 0.05 * rnd(k, 4.0));
      // held full: they drift out a little and ride there
      rr += 0.38 * full;
      o.alive = true;
      o.pos = uC + vec3(cos(th) * rr, 0.75 + 0.45 * rnd(k, 5.0) + 0.12 * sin(a * 5.0 + k), sin(th) * rr);
      // upright, rocking a little, so its rune reads; col.y picks which rune
      o.size = 0.24 + 0.06 * rnd(k, 6.0); o.rot = 0.25 * sin(a * 2.0 + k);
      o.col = vec4(0.0, rnd(k, 10.0), 0.0, min(1.0, (p - s) * uHold / 0.12) * (0.8 + 0.4 * uL) * mix(1.0, 0.78 + 0.22 * sin(a * 1.7 + k * 2.1), full));
      return o;
    }
    if (k < 28.0) {
      // a streak drawn in off the floor, curving up into the staff, again and again, faster as it fills
      // (held full, those in flight keep the speed they had)
      float P = 0.42 - 0.18 * p, late = past * (1.0 / P + 0.18 / (P * P)), t = fract((a - past) / P + rnd(k, 7.0) + late);
      if (a < 0.05) return o;
      if (late > t) return o;   // full: the last ones have flown in, and no new ones come
      float r0 = uOut * (0.55 + 0.4 * rnd(k, 8.0)), e = t * t;
      vec3 st = uC + vec3(cos(ang) * r0, 0.05, sin(ang) * r0);
      vec3 mid = mix(st, uHand, 0.5) + vec3(-sin(ang), 0.0, cos(ang)) * 0.4 * (rnd(k, 9.0) - 0.5);
      o.alive = true;
      o.pos = mix(mix(st, mid, e), mix(mid, uHand, e), e);
      o.size = 0.06; o.stretch = 0.08;
      o.col = vec4(1.0, 0.0, 0.0, smoothstep(0.0, 0.25, t) * (1.0 - smoothstep(0.85, 1.0, t)) * (0.35 + 0.65 * p));
      return o;
    }
    if (k < 29.0) { o.alive = true; o.pos = uHand; o.size = (0.15 + 0.45 * uL) * (1.0 + 0.14 * full * sin(past * 2.4)); o.col = vec4(2.0, 0.0, 0.0, (0.6 + 0.6 * uL) * (1.0 - 0.2 * full * (1.0 + sin(past * 2.4)) * 0.5)); return o; }
    return o;
  }
  if (uMode < 2.5) {
    // the release: a = seconds since it went off
    float fan = fanK(ang);
    if (fan <= 0.0) return o;
    // An explosion, not a front: everything is thrown out under drag (fast at once, slowing smoothly) and fades out
    // before it would stop, so nothing halts at an edge. d(a) = d0 + travel (1 - e^(-k a)) / (1 - e^(-k T)).
    if (k < 22.0) {
      // a rune of the charge flung out, spinning, sinking a little
      float T = 0.45 + 0.15 * rnd(k, 3.0), q = a / T;
      if (q >= 1.0) return o;
      float d = 0.5 + uOut * (0.8 + 0.35 * rnd(k, 2.0)) * (1.0 - exp(-6.0 * a)) / (1.0 - exp(-6.0 * T));
      o.alive = true;
      o.pos = uC + vec3(cos(ang) * d, mix(0.75 + 0.45 * rnd(k, 5.0), 0.35, q), sin(ang) * d);
      o.size = 0.12; o.rot = ang + a * 14.0; o.stretch = 0.02;
      o.col = vec4(0.0, 0.0, 0.0, pow(1.0 - q, 1.5) * fan * (0.5 + 0.5 * uL));
      return o;
    }
    if (k < 48.0) {
      // a spark thrown out and up, fast, slowing, going out
      float T = 0.3 + 0.18 * rnd(k, 3.0), q = a / T;
      if (q >= 1.0) return o;
      float g = (1.0 - exp(-8.0 * a)) / (1.0 - exp(-8.0 * T));
      float d = uOut * (0.9 + 0.45 * rnd(k, 4.0)) * g;
      o.alive = true;
      o.pos = uC + vec3(cos(ang) * d, 0.4 + (0.3 + 1.3 * rnd(k, 6.0)) * g - 1.2 * a * a, sin(ang) * d);
      o.size = 0.04; o.stretch = 0.03;
      o.col = vec4(1.0, 0.0, 0.0, (1.0 - q * q) * fan * (0.6 + 0.5 * uL));
      return o;
    }
    if (k < 60.0) {
      // a soft cloud of the released magic, swelling out and thinning
      float T = 0.4 + 0.15 * rnd(k, 3.0), q = a / T;
      if (q >= 1.0) return o;
      float d = uOut * (0.25 + 0.3 * rnd(k, 4.0)) * (1.0 - exp(-5.0 * a)) / (1.0 - exp(-5.0 * T));
      o.alive = true;
      o.pos = uC + vec3(cos(ang) * d, 0.5 + 0.5 * rnd(k, 6.0), sin(ang) * d);
      o.size = (0.35 + 0.25 * uOut * 0.3) * (0.6 + q);
      o.col = vec4(2.0, 0.0, 0.0, pow(1.0 - q, 2.0) * 0.45 * fan * uL);
      return o;
    }
    if (k < 61.0 && a < 0.16) { o.alive = true; o.pos = uC + vec3(0.0, 0.8, 0.0); o.size = (0.8 + 0.9 * uL) * (0.6 + 0.6 * a / 0.16); o.col = vec4(2.0, 0.0, 0.0, (1.0 - a / 0.16) * (0.6 + 0.6 * uL)); return o; }
    return o;
  }
  // the dispel
  if (k < 20.0) {
    // a shard of the shell, only when there was magic to strip: in place on a sphere round the body, then flung off,
    // spinning, falling
    if (uShed < 0.5) return o;
    float z = mix(-0.35, 1.0, rnd(k, 2.0)), rx = sqrt(1.0 - z * z);
    vec3 dir = vec3(cos(ang) * rx, z, sin(ang) * rx), base = uC + vec3(0.0, 0.9, 0.0) + dir * 0.72;
    float t = max(0.0, a - ${DISPEL.crack.toFixed(3)}), q = t / (0.45 + 0.2 * rnd(k, 3.0));
    if (q >= 1.0) return o;
    o.alive = true;
    o.pos = base + dir * (2.0 + rnd(k, 4.0)) * t + vec3(0.0, 1.0 * t - 5.0 * t * t, 0.0);
    o.pos.y = max(o.pos.y, uC.y + 0.03);
    o.size = 0.2 + 0.08 * rnd(k, 5.0); o.aspect = 0.45; o.rot = rnd(k, 6.0) * 6.2831853 + t * (8.0 + 6.0 * rnd(k, 7.0));
    o.col = vec4(3.0, 0.0, 0.0, min(1.0, a / 0.04) * (1.0 - q * q));
    return o;
  }
  if (k < 52.0 && uShed > 0.5) {
    // a mote of the held magic shed: let go off the body at its own moment, drifting out a little, falling, going out
    float st = rnd(k, 2.0) * 0.3, t = a - st, rr = 0.4 + 0.2 * rnd(k, 3.0);
    if (t < 0.0) return o;
    vec3 base = uC + vec3(cos(ang) * rr, 0.35 + 1.1 * rnd(k, 4.0), sin(ang) * rr);
    float fall = 2.6 * t * t, land = uC.y + 0.03, y = base.y - fall;
    float since = y < land ? (fall - (base.y - land)) / 1.5 : 0.0;
    if (since > 0.35 || t > 1.0) return o;
    o.alive = true;
    o.pos = vec3(base.x + cos(ang) * 0.9 * t, max(y, land), base.z + sin(ang) * 0.9 * t);
    o.size = 0.08 + 0.04 * rnd(k, 5.0); o.stretch = y > land ? 0.02 : 0.0;
    o.col = vec4(4.0, 0.0, 0.0, min(1.0, t / 0.05) * (1.0 - since / 0.35) * (0.7 + 0.3 * sin(a * 30.0 + k)));
    o.data = vec4(uShedCol, 0.0);
    return o;
  }
  return o;
}`;

const LOOK = /* glsl */ `
uniform vec3 uMag, uHot;
float runeSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
// one of six invented stave runes: a stave and one or two straight branches
float runeD(vec2 p, float id) {
  float d = runeSeg(p, vec2(0.0, -0.7), vec2(0.0, 0.7)), v = floor(id * 6.0);
  if (v < 1.0) { d = min(d, runeSeg(p, vec2(0.0, 0.35), vec2(0.42, 0.7))); d = min(d, runeSeg(p, vec2(0.0, -0.05), vec2(0.42, 0.3))); }
  else if (v < 2.0) { d = min(d, runeSeg(p, vec2(0.0, 0.5), vec2(0.4, 0.15))); d = min(d, runeSeg(p, vec2(0.4, 0.15), vec2(0.0, -0.2))); }
  else if (v < 3.0) { d = min(d, runeSeg(p, vec2(-0.4, 0.3), vec2(0.4, -0.3))); }
  else if (v < 4.0) { d = min(d, runeSeg(p, vec2(0.0, 0.05), vec2(0.42, 0.55))); d = min(d, runeSeg(p, vec2(0.0, 0.05), vec2(-0.42, 0.55))); }
  else if (v < 5.0) { d = min(d, runeSeg(p, vec2(0.0, 0.7), vec2(0.42, 0.35))); d = min(d, runeSeg(p, vec2(0.0, -0.7), vec2(0.42, -0.35))); }
  else { d = min(d, runeSeg(p, vec2(0.0, 0.3), vec2(-0.4, 0.0))); d = min(d, runeSeg(p, vec2(-0.4, 0.0), vec2(0.0, -0.3))); d = min(d, runeSeg(p, vec2(0.0, 0.3), vec2(0.4, 0.0))); d = min(d, runeSeg(p, vec2(0.4, 0.0), vec2(0.0, -0.3))); }
  return d;
}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float kind = col.x, s = col.w;
  vec3 mag = uMag, hot = uHot;
  if (kind < 0.5) {
    // a rune: a glowing stroke, white-hot at its core
    float d = runeD(uv, col.y), core = 1.0 - smoothstep(0.05, 0.1, d), line = 1.0 - smoothstep(0.1, 0.17, d), halo = exp(-pow(d / 0.28, 2.0)) * 0.55;
    return vec4((hot * core + mag * 1.3 * (line - core) + mag * halo) * s, min(1.0, line * 0.9 + halo * 0.35) * s);
  }
  if (kind < 1.5) {
    // a streak or spark: a thin bright line, glowing
    float g = exp(-dot(uv, uv) * 3.0);
    return vec4(mix(mag * 1.5, hot, g) * g * s, g * 0.4 * s);
  }
  if (kind < 2.5) {
    // a glow: the core at the staff, the pop at the centre
    float r2 = dot(uv, uv), g = exp(-r2 * 3.0), c = exp(-r2 * 12.0);
    return vec4((mag * g * 0.9 + hot * c) * s, c * 0.6 * s);
  }
  if (kind < 3.5) {
    // a shard: a long thin diamond of translucent magenta, its edge bright
    float d = abs(uv.x) + abs(uv.y), fill = 1.0 - smoothstep(0.9, 1.0, d), rim = smoothstep(0.62, 0.9, d) * fill;
    return vec4((mag * 0.9 * fill + hot * rim) * s, (0.35 * fill + 0.5 * rim) * s);
  }
  // a mote of shed magic, in its own colour
  float r2 = dot(uv, uv), g = exp(-r2 * 3.5), c = exp(-r2 * 14.0);
  return vec4((data.rgb * g * 1.2 + vec3(1.2) * c) * s, c * 0.7 * s);
}`;

/** A drawn wave: a release (with D's charge held first, `hold` s, `charge` full), or a dispel round whoever it landed on. */
interface Wave {
  rec: RingRec; face: number; half: number; ring: boolean;
  hold?: number; charge?: number;
  /** The button is still down: the charge is drawn on past `hold`, held full. */
  held?: boolean;
  /** How full the gauge is, where that isn't the charge's own share: a rune came back while it was held full. */
  gauge?: number;
  /** A dispel: who cast it from where, and what it found (sim EV.dispel). `rec` is whoever it landed on, `rec.tick` when the spark gets there. */
  dispel?: { src: number; sx: number; sy: number; found: number; el: number };
  /** A nova or burst carrying an element: which (its glyph circle, its colours); the element's own ring or burst is the blast. */
  carried?: Carried;
}
/** The burst's element mask as counts. */
const maskCounts = (els: number): number[] => Array.from({ length: N_EL }, (_, i) => (els >> (i + 1)) & 1);

const K = knobUniforms('3d.arcane.carried', {
  uKShell: [0, { min: 0, max: 1, step: 1, help: 'a nova carrying an element: 1 also throws Arcane\'s shell, in the element\'s colour (0: the element\'s own blast is the front)' }],
  uKGlyph: [1, { min: 0, max: 2, help: 'how bright the glyph circle is' }],
});

class Slot {
  readonly group = new THREE.Group();
  readonly circle: GroundDecal;
  readonly glyphs: GroundDecal;
  readonly shell: NovaRing;
  readonly parts: ParticleBatch;
  readonly F = { uFace: { value: 0 }, uHalf: { value: Math.PI } };
  readonly D = {
    uC: { value: new THREE.Vector2() }, uR: { value: 0 }, uPrev: { value: 0 }, uPrev2: { value: 0 }, uFlash: { value: 0 }, uFade: { value: 0 },
    uClock: { value: 0 }, uSpin: { value: 0 }, uCore: { value: 0 }, uGauge: { value: 0 }, uFill: { value: 0 }, uShock: { value: 0 }, ...this.F,
    uTint: { value: new THREE.Vector3() }, uTintK: { value: 0 },
  };
  readonly G = {
    uC: { value: new THREE.Vector2() }, uR: { value: 0 }, uFade: { value: 0 }, uFlash: { value: 0 }, uSpin: { value: 0 }, uStyle: { value: 1 }, uBurn: { value: 0 },
    uClock: { value: 0 }, uL: { value: 1 }, uCol: { value: new THREE.Vector3() }, uHot: { value: new THREE.Vector3() }, ...this.F,
    uTex: { value: null as THREE.Texture | null }, uHasTex: { value: 0 }, uHasLayers: { value: 0 }, uIgnite: { value: 1 }, uBedK: { value: 1 }, uWarpK: { value: 1 }, uHazeHold: { value: 0 }, uPlasma: { value: 0 }, uMot: { value: new THREE.Vector4() },
    uRa: { value: new THREE.Vector3() }, uRb: { value: new THREE.Vector3() }, uRc: { value: new THREE.Vector3() }, uRd: { value: new THREE.Vector3() }, uRe: { value: new THREE.Vector3() },
    uGlowC: { value: new THREE.Vector3() }, uRimC: { value: new THREE.Vector3() }, uCoreC: { value: new THREE.Vector3() }, uCoolC: { value: new THREE.Vector3() }, uCrackC: { value: new THREE.Vector3() }, uBedC: { value: new THREE.Vector3() },
    uLHaze: { value: null as THREE.Texture | null }, uLRings: { value: null as THREE.Texture | null }, uLRays: { value: null as THREE.Texture | null },
    uLCracks: { value: null as THREE.Texture | null }, uLSigil: { value: null as THREE.Texture | null },
  };
  readonly S = {
    uFade: { value: 0 }, uClock: { value: 0 }, uGrow: { value: 0 }, uLift: { value: 0 }, uBand: { value: 2.5 }, uBody: { value: 1 }, ...this.F,
    uTint: { value: new THREE.Vector3() }, uTintHot: { value: new THREE.Vector3() }, uTintK: { value: 0 },
  };
  readonly P = {
    uMode: { value: 0 }, uAge: { value: 0 }, uHold: { value: 1 }, uL: { value: 1 }, uOut: { value: 1 }, uSpin: { value: 0 }, uShed: { value: 0 },
    uC: { value: new THREE.Vector3() }, uHand: { value: new THREE.Vector3() }, uShedCol: { value: new THREE.Vector3(1, 1, 1) }, ...this.F,
    uMag: { value: new THREE.Vector3(...MAGENTA) }, uHot: { value: new THREE.Vector3(...MAG_HOT) },
  };
  private readonly hill: OnHill;
  private covered = '';

  constructor() {
    this.circle = new GroundDecal({ look: CIRCLE, uniforms: this.D, order: -1, step: 0.2 });
    this.glyphs = new GroundDecal({ look: GLYPHS, uniforms: this.G, order: -1, step: 0.15 });
    this.glyphs.mesh.name = 'arcnova.glyphs';
    this.shell = new NovaRing({ look: SHELL, uniforms: this.S, columns: 256, soft: 0.1, order: 2 });
    this.parts = new ParticleBatch({ motion: MOTION, look: LOOK, cap: N_PARTS, uniforms: this.P, order: 5, soft: 0.15 });
    this.parts.count = N_PARTS;
    this.circle.mesh.name = 'arcnova.circle'; this.shell.mesh.name = 'arcnova.shell'; this.parts.mesh.name = 'arcnova.parts';   // ?fxoff= (view3d/fx-off.ts)
    this.group.add(this.circle.mesh, this.glyphs.mesh, this.shell.mesh, this.parts.mesh);
    this.hill = new OnHill(this.group);
    this.circle.mesh.name = 'arcnova.circle'; this.shell.mesh.name = 'arcnova.shell'; this.parts.mesh.name = 'arcnova.parts';
  }

  /** Colour the wave's afterimages, shell and bits in the element it carries (or Arcane's own). */
  private tint(c: Carried | undefined): void {
    const p = c ? CARRIED[c] : null;
    this.D.uTintK.value = p ? 1 : 0; this.S.uTintK.value = p ? 1 : 0;
    if (p) { this.D.uTint.value.set(...p.col); this.S.uTint.value.set(...p.col); this.S.uTintHot.value.set(...p.hot); }
    this.P.uMag.value.set(...(p ? p.col : MAGENTA)); this.P.uHot.value.set(...(p ? p.hot : MAG_HOT));
  }

  /** The glyph circle of a carried nova: at `R`, `L` full, `flash` 0..1, burning out by `burn` 0..1; hidden at 0 fade. */
  private setGlyphs(c: Carried | undefined, cx: number, cy: number, R: number, fade: number, flash: number, burn: number, L: number, age: number): void {
    this.glyphs.mesh.visible = !!c && fade > 0;
    if (!c) return;
    const p = CARRIED[c], G = this.G;
    G.uC.value.set(cx, cy); G.uR.value = R; G.uFade.value = fade * K.k.uKGlyph.v; G.uFlash.value = flash; G.uBurn.value = burn; G.uL.value = L;
    G.uStyle.value = p.style; G.uClock.value = age; G.uSpin.value = age * 0.6;
    G.uCol.value.set(...p.col); G.uHot.value.set(...p.hot);
    const tex = GLYPH_TEX[c] ?? null;
    G.uTex.value = tex; G.uHasTex.value = tex ? 1 : 0;
    const ly = LAYERS[c], all = !!ly && LAYER_NAMES.every((n) => ly[n]);
    G.uHasLayers.value = all ? 1 : 0;
    if (all && ly) {
      G.uLHaze.value = ly.haze!; G.uLRings.value = ly.rings!; G.uLRays.value = ly.rays!; G.uLCracks.value = ly.cracks!; G.uLSigil.value = ly.sigil!;
      const s = LAYERED[c];
      [G.uRa, G.uRb, G.uRc, G.uRd, G.uRe].forEach((u, i) => u.value.set(...s.ramp[i]));
      G.uGlowC.value.set(...s.glow); G.uRimC.value.set(...s.rim); G.uCoreC.value.set(...s.core); G.uCoolC.value.set(...s.cool);
      G.uCrackC.value.set(...s.crack); G.uBedC.value.set(...s.bed); G.uBedK.value = s.bedK; G.uWarpK.value = s.warp; G.uMot.value.set(...s.mot); G.uHazeHold.value = s.hazeHold ?? 0; G.uPlasma.value = s.plasma ? 1 : 0;
    }
  }

  /**
   * Draw wave `w` at age `age` s; `hand` is where its caster's staff head is (sim x, height, sim y), `mine` whether the
   * caster is the local player (the gauge is theirs alone). Returns the light's strength.
   */
  draw(w: Wave, age: number, heightAt: (x: number, y: number) => number, hand: [number, number, number] | null, mine: boolean): number {
    this.tint(w.carried);
    // by the wave, not the slot: a wave that ends hands its slot to the next one, whose runes would all jump
    this.parts.u.uSeed.value = 97 + 13 * (w.rec.seed % 97);
    if (w.dispel) { this.glyphs.mesh.visible = false; return this.drawDispel(w.rec, w.dispel, age, heightAt); }
    this.cover(w.rec, heightAt);
    const hold = w.hold ?? 0, ch = w.charge ?? 1;
    if (age < hold || w.held) return this.drawCharge(w, age, hold, ch, heightAt, hand, mine);
    age -= hold;
    const rr = w.rec.r * (hold > 0 ? 0.45 + 0.55 * ch : 1), n = w.rec.n ?? runesOf(w.rec.r), L = ch;
    // An explosion of compressed magic: nothing races to an edge and halts. The shock is thrown out under
    // drag and fades out as it slows; the circle is a sigil flashed at the centre that swells a little and goes out.
    const T = ARC.burst, drag = 7, sh = (s: number) => RING.r0 + (rr * 1.05 - RING.r0) * (1 - Math.exp(-drag * s)) / (1 - Math.exp(-drag * T));
    const shock = Math.pow(Math.max(0, 1 - age / (T * 0.85)), 1.3) * (0.6 + 0.6 * L);
    const sigFade = Math.pow(Math.max(0, 1 - age / 0.35), 1.5);
    const fade = Math.max(shock, sigFade, age < T ? 1 : 0);
    const [cx, cy] = w.ring ? centerAt(w.rec, age) : [w.rec.x, w.rec.y];
    this.F.uFace.value = w.face; this.F.uHalf.value = w.half;
    this.D.uC.value.set(cx, cy); this.D.uR.value = rr * 0.38 * (1 + 0.35 * easeOut(age / 0.35)); this.D.uFade.value = sigFade;
    this.D.uClock.value = age; this.D.uSpin.value = age * 3;
    this.D.uGauge.value = 0; this.circle.mesh.visible = true;
    this.D.uPrev.value = sh(age); this.D.uPrev2.value = sh(Math.max(0, age - 0.05)); this.D.uShock.value = shock;
    this.D.uCore.value = Math.max(0, 1 - age / 0.2) * (0.8 + 0.6 * L);
    this.D.uFlash.value = Math.max(0, 1 - age / 0.12) * (0.6 + 0.8 * L);
    // the shell: a low wall thrown out with the shock, shrinking and thinning as it goes
    const R = sh(age), q = age / T;
    this.S.uFade.value = shock * 0.9; this.S.uClock.value = age; this.S.uGrow.value = 1;
    this.S.uLift.value = 0; this.S.uBand.value = 6; this.S.uBody.value = 0.8;
    const H = (ARC.shellH + ARC.shellPerRune * (n - 1)) * Math.max(0.2, 1 - 0.8 * q);
    // a nova carrying an element: its glyph circle stamped at full size this frame, the element's own blast its front
    // (Arcane's sigil and shell give way to it; the shell comes back, tinted, at 3d.arcane.carried.shell 1)
    const car = w.carried;
    if (car) {
      this.D.uFade.value = 0;
      const burn = Math.min(1, Math.max(0, (age - GLYPH.hold) / GLYPH.burn));
      // the glyph circle at its full size (after a charge it's been there all along; a quick cast ignites it at once)
      this.setGlyphs(car, cx, cy, rr * GLYPH.r, burn < 1 ? 1 : 0, Math.max(0, 1 - age / 0.15), burn, L, age);
      this.G.uIgnite.value = hold > 0 ? 1 : Math.min(1, age / 0.15);
    } else this.glyphs.mesh.visible = false;
    this.shell.mesh.visible = shock > 0 && R > RING.r0 && (!car || K.k.uKShell.v > 0.5);
    if (this.shell.mesh.visible) this.shell.place(cx, cy, R, H, 0.25 * q, heightAt);
    this.parts.mesh.visible = age < 0.65;
    this.setParts(2, age, cx, cy, heightAt, rr, L, 1, 0, hand);
    this.group.visible = fade > 0 || age < 0.65 || this.glyphs.mesh.visible;
    return Math.max(0, 1 - age / 0.4) * (1.2 + 1.2 * L);
  }

  /** The decal covers the floor round the wave's spot once per wave (the release's full reach). */
  private cover(r: RingRec, heightAt: (x: number, y: number) => number): void {
    const key = `${r.tick}:${r.who}:${r.x}:${r.y}`;
    if (this.covered !== key) { this.covered = key; this.circle.heightAt = heightAt; const p = r.r + 1.6, box = { x0: r.x - p, z0: r.y - p, x1: r.x + p, z1: r.y + p }; this.circle.cover(box); this.glyphs.heightAt = heightAt; this.glyphs.cover(box); }
  }

  /** Fill the particle batch's uniforms for mode `mode` (see MOTION). */
  private setParts(mode: number, age: number, cx: number, cy: number, heightAt: (x: number, y: number) => number, out: number, L: number, hold: number, spin: number, hand: [number, number, number] | null): void {
    const P = this.P, fy = heightAt(cx, cy);
    P.uMode.value = mode; P.uAge.value = age; P.uHold.value = hold; P.uL.value = L; P.uOut.value = out; P.uSpin.value = spin;
    P.uC.value.set(cx, fy, cy);
    this.hill.lay(heightAt, cx, cy, out);
    // (the hand stays where it is held, whatever the slope)
    if (hand) P.uHand.value.set(hand[0], hand[1] - leanAt(this.hill.lean.value, hand[0], hand[2]), hand[2]);
    else { const f = this.F.uFace.value; P.uHand.value.set(cx + Math.cos(f) * HAND.forward, fy + HAND.height, cy + Math.sin(f) * HAND.forward); }
  }

  /**
   * D's charge, `age` s into a `hold` s hold, `ch` full at the end: runes fading in and spiralling in round the caster,
   * streaks drawn in to the staff, a core gathering there; the caster's own gauge at their feet.
   */
  private drawCharge(w: Wave, age: number, hold: number, ch: number, heightAt: (x: number, y: number) => number, hand: [number, number, number] | null, mine: boolean): number {
    const r = w.rec, p = Math.min(1, age / hold), L = p * ch, out = Math.max(1.2, r.r * (0.45 + 0.55 * ch));
    const [cx, cy] = w.ring ? centerAt(r, 0) : [r.x, r.y];
    this.F.uFace.value = w.face; this.F.uHalf.value = Math.PI;   // the charge is all round; the release takes the fan
    // the gauge: the caster's alone, on the floor's near half, filling as far as the charge will go
    this.circle.mesh.visible = mine;
    this.D.uC.value.set(cx, cy); this.D.uR.value = 1.0; this.D.uPrev.value = 0; this.D.uPrev2.value = 0; this.D.uShock.value = 0; this.D.uFade.value = Math.min(1, age / 0.08);
    this.D.uGauge.value = 1; this.D.uFill.value = w.gauge ?? L; this.D.uFlash.value = 0; this.D.uCore.value = 0;
    this.shell.mesh.visible = false;
    // a carried nova's glyph circle: at its full size from the start (it never grows), igniting from the centre out as
    // the charge begins, brightening with it; its clock is time from the release (negative now), so it runs on unbroken
    const Rg = r.r * (0.45 + 0.55 * ch) * GLYPH.r;
    if (w.carried) { this.setGlyphs(w.carried, cx, cy, Rg, 0.8 + 0.2 * p, 0, 0, L, age - hold); const u = Math.min(1, age / 0.4); this.G.uIgnite.value = 1 - (1 - u) ** 3; }
    else this.glyphs.mesh.visible = false;
    // the orbit quickens as it fills: its angle is the integral of a speed rising from 2 to 9 rad/s. Held full, it
    // slows within half a second to a drift that goes on for as long as it's held.
    const fill = Math.min(age, hold), past = age - fill, fast = 2 + 7 * ch;
    const spin = 2 * fill + (3.5 * ch * fill * fill) / hold + DRIFT.speed * past + (fast - DRIFT.speed) * DRIFT.ease * (1 - Math.exp(-past / DRIFT.ease));
    this.parts.mesh.visible = true;
    this.setParts(1, age, cx, cy, heightAt, out, L, hold, spin, hand);
    this.group.visible = true;
    return (0.2 + 0.5 * L) * (1 + 0.15 * Math.sin(past * 2.4));
  }

  /** The dispel: the shell round whoever it landed on shatters into shards, a ring lifts off them, and held magic is shed. */
  private drawDispel(r: RingRec, d: NonNullable<Wave['dispel']>, age: number, heightAt: (x: number, y: number) => number): number {
    const fade = 1 - Math.min(1, age / DISPEL.life), cx = r.x, cy = r.y;
    this.F.uFace.value = 0; this.F.uHalf.value = Math.PI;
    this.circle.mesh.visible = false;   // no circle at the feet
    // the ring: a thin band rising from the feet up past the head, thinning away
    const lift = age / DISPEL.lift, band = 0.4;
    this.S.uFade.value = Math.max(0, 1 - lift) * Math.min(1, age / 0.05) * 1.8; this.S.uClock.value = age; this.S.uGrow.value = 1;
    this.S.uLift.value = lift * 5; this.S.uBand.value = -4; this.S.uBody.value = 0.9;
    this.shell.mesh.visible = lift < 1;
    if (lift < 1) this.shell.place(cx, cy, DISPEL.r - 0.1 * lift, band * (1 + lift * 5), 0, heightAt);
    this.parts.mesh.visible = true;
    this.setParts(3, age, cx, cy, heightAt, 1, 1, 1, 0, null);
    const held = d.found !== DISPELLED.nothing;
    this.P.uShed.value = held ? 1 : 0;
    if (held) this.P.uShedCol.value.set(...palOf(d.el || EL.sigil).light);
    this.group.visible = fade > 0;
    return age < DISPEL.crack + 0.1 ? 0.9 : 0.4 * fade;
  }

  hide(): void { this.group.visible = false; }
  dispose(): void { this.circle.dispose(); this.glyphs.dispose(); this.shell.dispose(); this.parts.dispose(); }
}

/** How full seat `who`'s cast was charged when it went off (the lab's `?archarge=` while it previews a hold). */
const shotCharge = (w: World, who: number): number => (holdS() > 0 ? chargeOf() : w.seats.castCharge[who]);

/** Every Arcane nova, burst, delayed blast going off and self cast (D's dispel). */
export class ArcaneNovas {
  readonly group = new THREE.Group();
  private readonly rings = new RingTracker(isArcaneNova, lifeOf);
  /** Arcane novas carrying an element (the element's own ring draws the blast; this the glyphs, afterimages and charge). */
  private readonly carriedRings = new RingTracker(isArcaneCarried, lifeOf);
  /** What each carried nova carries, by its record's tick and caster. */
  private carries = new Map<string, Carried>();
  private readonly bursts = new BurstList<Wave>(lifeOf);
  private readonly blasts = new GeyserWatch();
  private readonly slots = new SlotPool(this.group, () => new Slot(), 8);
  /** Each nova's caster's facing when it went off (by its record's tick and caster), for the hand and the gauge. */
  private faces = new Map<string, number>();
  /** How full each nova was charged when it went off (by its record's tick and caster; the sim's `castCharge`). */
  private charges = new Map<string, number>();
  /** The bursts and novas being charged right now, drawn live from the sim's hold (`seats.chargeT`). */
  private charging: { who: number; start: number; full: number; gauge?: number; x: number; y: number; r: number; face: number; ring: boolean }[] = [];
  /** The tick each seat's charge began, and its ticks to full: `chargeT` stops counting there, and the hold has to go on moving. */
  private readonly pressed = new Map<number, { start: number; full: number }>();
  private readonly thrown = new DispelThrow();
  heightAt: (x: number, y: number) => number = () => 0;

  constructor() { this.slots.at(0).hide(); this.group.add(this.thrown.group); }

  afterStep(w: World): void {
    this.rings.afterStep(w);
    this.carriedRings.afterStep(w);
    for (const r of this.carriedRings.recs) {
      const k = `${r.tick}:${r.who}`;
      if (this.carries.has(k)) continue;
      const c = carriedOf((r.parting ?? specOf(w, r.who))?.counts ?? []);
      if (c) this.carries.set(k, c);
      if (!this.faces.has(k) && r.who >= 0 && r.who < MAX_SEATS) this.faces.set(k, w.bodies.face[r.who] * Math.PI * 2);
    }
    const tick = w.clock[0], has = (x: number, y: number, who: number) => this.bursts.some((b) => b.rec.tick === tick && b.rec.who === who && b.rec.x === x && b.rec.y === y);
    const gone = this.blasts.afterStep(w);   // a blast carrying an element goes off in its extra's look (geyser.ts)
    // Caltrops carrying Arcane: a small shockwave where a body is stabbed, none on their own (caltrops-extra.ts)
    for (const p of caltropPops(w, EL.arcane, false)) {
      const r = 0.75 + 0.1 * p.n;
      this.bursts.push({ rec: { tick, who: -1, x: p.x, y: p.y, r, seed: p.seed, path: [] }, face: 0, half: Math.PI, ring: false });   // who -1: no caster's hand
    }
    for (const r of this.rings.recs) {
      const k = `${r.tick}:${r.who}`;
      if (!this.faces.has(k) && r.who >= 0 && r.who < MAX_SEATS) this.faces.set(k, w.bodies.face[r.who] * Math.PI * 2);
      if (!this.charges.has(k) && r.who >= 0 && r.who < MAX_SEATS) this.charges.set(k, w.seats.castCharge[r.who]);
    }
    this.charging = [];
    for (let i = 0; i < MAX_SEATS; i++) {
      const sp = w.seats.active[i] && w.seats.chargeT[i] > 0 ? chargingSpec(w, i) : null;
      if (!sp || sp.form !== EL.arcane) { this.pressed.delete(i); continue; }
      const full = chargeTicks(sp), ticks = w.seats.chargeT[i];
      // still filling, first seen, or rewound to before this press was full: the counter says when it began. Once full it
      // stays so in the air, also when a rune comes back mid-hold and the charge has more to fill: the gauge shows that.
      let c = this.pressed.get(i);
      if (!c || ticks < c.full || c.start > tick - ticks) this.pressed.set(i, c = { start: tick - ticks, full });
      const aim = Math.hypot(w.seats.aimX[i], w.seats.aimY[i]), onMe = aim <= SHAPES.selfBurst, face = Math.atan2(w.seats.aimY[i], w.seats.aimX[i]);
      const r = onMe ? ringRadius(w, i, compile(heldQueue(w, i, 'area'), 'area')) : imbueReach(sp, imbueStretch(aim));
      this.charging.push({ who: i, ...c, gauge: ticks >= c.full ? ticks / full : undefined, x: w.bodies.x[i], y: w.bodies.y[i], r, face, ring: onMe });
    }
    for (const e of w.events) {
      // the burst (Shift+RMB): cut to the aimed fan
      if (e.kind === 'move' && isArcaneBurst(e) && e.who >= 0 && e.who < MAX_SEATS) {
        if (has(e.x, e.y, e.who)) continue;
        const face = Math.atan2((e.y2 ?? e.y) - e.y, (e.x2 ?? e.x) - e.x);
        this.bursts.push({ rec: { tick, who: e.who, x: e.x, y: e.y, r: e.amount ?? 2.5, seed: tick % 9973, path: [] }, face, half: (e.half ?? 0.17) * Math.PI * 2, ring: false, hold: holdS(), charge: shotCharge(w, e.who) });
      }
      // a burst carrying an element: its glyphs as an arc of the ring (the element's own burst is the blast)
      if (e.kind === 'move' && e.text === 'imbue' && e.els && !isArcaneBurst(e) && burstLead(e.els) === EL.arcane && e.who >= 0 && e.who < MAX_SEATS) {
        const car = carriedOf(maskCounts(e.els));
        if (car && !has(e.x, e.y, e.who)) {
          const face = Math.atan2((e.y2 ?? e.y) - e.y, (e.x2 ?? e.x) - e.x);
          this.bursts.push({ rec: { tick, who: e.who, x: e.x, y: e.y, r: e.amount ?? 2.5, seed: tick % 9973, path: [] }, face, half: (e.half ?? 0.17) * Math.PI * 2, ring: false, hold: holdS(), charge: shotCharge(w, e.who), carried: car });
        }
      }
      // a Stone burst carrying Arcane: small whole blasts bursting out of the line as Earth's spines reach them
      if (e.kind === 'move' && stoneExtra(e) === EL.arcane && !this.bursts.some((b) => b.rec.cast === tick && b.rec.who === e.who)) {
        for (const p of stonePops(e, burstLineHalf(w, e.who, specOf(w, e.who)))) this.bursts.push({ rec: { tick: tick + p.wait, cast: tick, who: e.who, x: p.x, y: p.y, r: p.r, seed: (tick * 41 + Math.round(p.x * 13 + p.y * 7)) % 9973, path: [] }, face: 0, half: Math.PI, ring: false });
      }
      // a delayed blast going off: a whole one where it was placed
      if (e.kind === 'burst' && (e.look === EL.arcane || gone.some((g) => g.blast && g.x === e.x && g.y === e.y)) && isZoneBlast(w, e) && !has(e.x, e.y, e.who)) {
        this.bursts.push({ rec: { tick, who: e.who, x: e.x, y: e.y, r: e.amount ?? 2, seed: tick % 9973, n: gone.find((g) => g.blast && g.x === e.x && g.y === e.y)?.n, path: [] }, face: 0, half: Math.PI, ring: false });
      }
      // the dispel, on the caster or the ally it was thrown at
      if (e.kind === 'note' && e.ev === EV.dispel && !this.bursts.some((b) => !!b.dispel && b.rec.cast === tick && b.rec.who === e.who && b.dispel.src === e.src)) {
        const src = e.src ?? e.who, sx = e.x2 ?? e.x, sy = e.y2 ?? e.y;
        const fly = src === e.who ? 0 : flightTicks(Math.hypot(e.x - sx, e.y - sy));
        this.bursts.push({ rec: { tick: tick + fly, cast: tick, who: e.who, x: e.x, y: e.y, r: 1.4, seed: (tick * 7 + e.who) % 9973, path: [] }, face: 0, half: Math.PI, ring: false, dispel: { src, sx, sy, found: e.amount ?? 0, el: e.el ?? 0 } });
      }
    }
    // a thrown spark homes on whoever it was thrown at until it strikes
    for (const b of this.bursts.items) if (b.dispel && tick <= b.rec.tick && (b.rec.who < MAX_SEATS ? w.seats.active[b.rec.who] === 1 : w.bodies.kind[b.rec.who])) { b.rec.x = w.bodies.x[b.rec.who]; b.rec.y = w.bodies.y[b.rec.who]; }
    this.bursts.prune(tick);
    const liveKey = (k: string): boolean => this.rings.recs.some((r) => `${r.tick}:${r.who}` === k) || this.carriedRings.recs.some((r) => `${r.tick}:${r.who}` === k);
    for (const k of this.faces.keys()) if (!liveKey(k)) this.faces.delete(k);
    for (const k of this.carries.keys()) if (!liveKey(k)) this.carries.delete(k);
  }

  rewind(tick: number): void { this.rings.rewind(tick); this.carriedRings.rewind(tick); this.bursts.rewind(tick); }

  /**
   * Draw every live wave at time t (s, the sim clock). `localSeat` sees its own charge gauge; `castAt` (optional) is
   * where a seat's spells leave its hands as drawn (sim x, height, sim y).
   */
  update(t: number, cam: THREE.Camera, lights: SpellLights | null, localSeat = -1, castAt?: (i: number) => [number, number, number] | null): void {
    const live: Wave[] = this.rings.live(t).map((rec) => ({ rec, face: this.faces.get(`${rec.tick}:${rec.who}`) ?? 0, half: Math.PI, ring: true, hold: holdS(), charge: holdS() > 0 ? chargeOf() : this.charges.get(`${rec.tick}:${rec.who}`) ?? 1 }));
    // a carried nova's charge starts at the sim's cast (its tracker dates the element's blast to the release)
    for (const r of this.carriedRings.recs) {
      const k = `${r.tick}:${r.who}`, c = this.carries.get(k), rec = { ...r, tick: r.cast ?? r.tick }, a = t - rec.tick / 60;
      if (c && a >= 0 && a <= lifeOf()) live.push({ rec, face: this.faces.get(k) ?? 0, half: Math.PI, ring: true, hold: holdS(), charge: holdS() > 0 ? chargeOf() : this.charges.get(k) ?? 1, carried: c });
    }
    this.bursts.live(t, live);
    const hits: DispelHit[] = [];
    for (const { rec, dispel: d } of this.bursts.items) if (d) hits.push({ ...d, x: rec.x, y: rec.y, t0: rec.tick / 60, cast: (rec.cast ?? rec.tick) / 60, seed: rec.seed });
    this.thrown.draw(hits, t, cam, this.heightAt, lights, castAt);
    // a real hold: the charge draws from the press, for as long as it's held
    for (const c of this.charging) {
      const rec = { tick: c.start, who: c.who, x: c.x, y: c.y, r: c.r, seed: c.who, path: [] };
      live.push({ rec, face: c.face, half: Math.PI, ring: c.ring, hold: c.full / 60, charge: 1, held: true, gauge: c.gauge });
    }
    this.slots.each(live.length, (s, i) => {
      const wv = live[i];
      const who = wv.rec.who, age = t - wv.rec.tick / 60;
      const hand = who >= 0 && castAt ? castAt(who) : null;
      const k = s.draw(wv, age, this.heightAt, hand, who >= 0 && who === localSeat);
      if (lights && k > 0) { const [cx, cy] = wv.ring ? centerAt(wv.rec, age) : [wv.rec.x, wv.rec.y]; lights.add(cx, this.heightAt(cx, cy) + 0.6, cy, wv.carried ? CARRIED[wv.carried].light : 0xe070ff, 2.5 * k, wv.rec.r + 2); }
    });
  }

  reset(): void { this.rings.reset(); this.carriedRings.reset(); this.carries.clear(); this.bursts.reset(); this.faces.clear(); this.charges.clear(); this.charging = []; this.pressed.clear(); this.slots.hideFrom(0); this.thrown.hide(); }
  dispose(): void { this.slots.dispose(); this.thrown.dispose(); }
}
