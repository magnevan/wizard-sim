/**
 * The Fire family in 3D: the Fire spray, built to the toon-volume concept the user picked on 2026-11-25
 * (docs/reference/spell-concepts/fire/toon-spray-2.jpg; record: docs/explorations/2026-11-25-spell-concepts-fire.md).
 * The floor it burns is fire-floor.ts.
 *
 * One stream from one point. From the back to the front, the layers are:
 *
 * 1. **Smoke**, soft translucent warm grey-brown puffs (painted, fire-smoke.png) off the far end only, rising: the
 *    contrast on pale stone.
 * 2. **The outline**: a slightly bigger deep-red shell of the body (fire-body.ts), so a dark red edge shows round the
 *    flame (the concept's rim, which keeps the fire off the warm floor).
 * 3. **The body**: one volume, a mesh from the staff to where the channel stops (fire-body.ts), with noise flowing
 *    outward through it cut into toon bands (white-hot, yellow, orange, deep red) and eroded into tongues at its edges.
 * 3b. **Tongues**: many small painted licks (fire-licks.png) racing out through the body, a quarter of a second each,
 *    their picture re-picked 12 times a second: the speed (the effects study's round 2).
 * 4. **The core**: a white-hot stream of soft glows from the staff's tip, the first third of the way out, drawn a little
 *    nearer the camera so it shows over a caster who faces away.
 * 5. **Embers**, a few, carrying past the end and falling.
 * 6. **Light**: a warm pool and fan on the floor (a decal) and two spell lights.
 *
 * The fan is the sim's: the body and every particle follow the aim the flame left the staff with (AimTrail, so a sweep
 * bends like a hose), inside the sim's half-angle and out to where the channel stops (a wall cuts it short).
 * More runes: the sim's wider, longer fan, a hotter body, a longer core, more smoke and embers.
 *
 * Everything is a pure function of the clock, the sim's state and seeds, as the pixel effects are.
 */
import * as THREE from 'three';
import { phaseOf } from './phase';
import { AIM_GLSL, AimTrail } from './aim-trail';
import { SPLASH_SLOTS, type SprayIn } from './from-sim';
import { GroundDecal } from './decal';
import { ParticleBatch, streamMotion } from './particles';
import { FIRE_TEX, SHEET_GLSL } from './fire-sheets';
import { FireBody } from './fire-body';
import { SHEET_TRAVEL, WaterSheet } from './water-sheet';
import { SprayGas } from './fire-spray-gas';
import { knobUniforms } from './knobs3d';
import type { Knob } from '../../art/fx-knobs';
import { opt } from '../../dev-options';
import type { SpellLights } from './lights';

export { FireFloor } from './fire-floor';

/** The spike's two looks (fx3d.html ?look=); both were rejected and replaced by this one, which ignores it. */
export type FxLook = 'a' | 'b';

/** The spike's painted sheets, still passed by the hosts; the fire now draws from fire-sheets.ts and ignores these. */
export interface FireSheets { wisps: THREE.Texture | null; tongues: THREE.Texture | null }

/** How the spray sits on the caster: forward offset of the staff's tip from the middle, its height, the far end's height (u). */
export const NOZZLE = { forward: 0.55, height: 1.3, endHeight: 0.6 };

/**
 * The body mesh (fire-body.ts): off since round 5. The user, round 4: "there are fire particles that spit out, but
 * there's also an animated sheet under. I think the sheet has problems. It bends in a way that looks weird, it ends
 * abruptly, the holes don't look realistic." Painted flame puffs (PUFF) now fill the cone over a soft glow; true draws
 * the mesh again.
 */
const BODY_MESH = false;

/**
 * ?spray=: the flames as the painted puffs (flip, the default), burning gas (gas: fire-spray-gas.ts), or both (mix: the
 * gas jet from the hands handing over to the puffs a third of the way out; the user on gas take 2: "the start looks
 * really good, but the tip ... does not"). Live: F6 in the 3D game cycles them.
 */
const sprayLook = (): 'flip' | 'gas' | 'mix' => { const v = opt('spray'); return v === 'gas' || v === 'mix' ? v : 'flip'; };
/** Where the mix hands over (a share of the way out): the gas fades out over it, the puffs fade in. */
const MIX_AT = 0.38;

const SPRAY_HEAD = /* glsl */ `
${AIM_GLSL}
uniform float uN, uHalf, uHot, uRange, uRb;
uniform vec4 uNoz;   // forward offset, nozzle height, far-end height (over the floor), floor y
// the spray's raindrop (the sim's geom.ts inDrop): its half-width d u out, along straight edges then round the bulb
float dropW(float d) {
  float c = uRange - uRb, at = (c * c - uRb * uRb) / max(c, 1e-3);
  return d < at ? d * tan(min(uHalf, 1.4)) : sqrt(max(uRb * uRb - (d - c) * (d - c), 0.0));
}
// a point of the spray as aimed at A: s of the way out, a off the middle (as a share of uHalf: +-uHalf is the drop's
// edge there), l u across, h u over the floor
vec3 sprayAt(vec4 A, float s, float a, float l, float h) {
  vec2 d = vec2(cos(A.z), sin(A.z)), nn = vec2(-d.y, d.x);
  float dd = uNoz.x + s * max(A.w - uNoz.x, 0.0);
  vec2 g = A.xy + d * dd + nn * (l + a / max(uHalf, 1e-3) * dropW(dd));
  return vec3(g.x, uNoz.w + h, g.y);
}
float axisH(float s) { return mix(uNoz.y, uNoz.z, clamp(s, 0.0, 1.0)); }
// the drop's half-width (u) s of the way out
float fanW(vec4 A, float s) { return dropW(uNoz.x + s * max(A.w - uNoz.x, 0.0)); }
`;

/** Each layer's births a second and life (s) at n runes. */
/** The Water spray's particle densities (knobs3d.ts): multipliers on the foam bits' and the beads' rates. */
const WATER_K = knobUniforms('3d.spray.water', {
  uKFoamBits: [1, { min: 0.05, max: 2, help: 'how many torn white foam bits ride the sheet' }],
  uKBeads: [1, { min: 0.05, max: 2, help: 'how many droplets ride the edges' }],
  // the user, 2026-11-29: "the water is just moving a bit too slow, there also isn't a knob in the studio where I can play
  // with the speed". 1 is the old pace (0.72 s from the hands to the far end); the default is the faster new one
  uKSpeed: [1.4, { min: 0.7, max: 2.5, help: 'how fast the water flies (1 = the old pace: 0.72 s to the far end)' }],
  // the user, 2026-11-29: "the water always travels in a straight (or parabolic) shape, but the core of the spray is
  // faster than the edges": 1 flies every strand straight out at its own angle (jetAt), 0 bends it round the drop (sprayAt)
  uKStraight: [1, { min: 0, max: 1, help: 'water flies straight, the core further than the edges (0: bends round the drop as before)' }],
  // the user, 2026-11-29 (round water-8): "let the water terminate the way it does now, instead of the fade it does
  // currently": 0 lets the water left in the air after a release fly on and end at the drop's edge like the front;
  // 1 is the old release (it fell, scattered, darkened and faded in about a quarter second)
  // the splash where the water hits (all three independent reviews: "nothing happens where it hits")
  uKSplash: [1, { min: 0.05, max: 2, help: 'how much water splashes off what the spray hits (bodies, a wall)' }],
  uKDrop: [0, { min: 0, max: 1, help: 'after a release: 0 the water flies on and ends like the front, 1 it falls and fades (the old release)' }],
});
/** The Water spray's travel time (s) from the hands to the far end, at the speed knob's value. */
const waterTravel = (): number => SHEET_TRAVEL / WATER_K.k.uKSpeed.v;
/** The longest it can be (the knob at its slowest): the particle buffers are sized for it. */
const WATER_TRAVEL_MAX = SHEET_TRAVEL / WATER_K.k.uKSpeed.min;

/**
 * The Water spray's head: SPRAY_HEAD plus jetAt, where every strand of water flies in a straight line at its own angle
 * off the aim, and the raindrop is only where each strand ends: the core's ray is the longest, so in the same travel time
 * the core goes further (faster) than the edges, and the front is always a (growing) drop with nothing bending into it.
 */
const WATER_HEAD = /* glsl */ `${SPRAY_HEAD}
${WATER_K.glsl}
// how far (u from the caster's middle) a ray th off the aim runs before it leaves the drop: the bulb's circle (centre
// uRange - uRb out, radius uRb); the drop's straight edges are its tangents, so a ray inside them always meets it
float rayReach(float th) {
  float c = uRange - uRb, sn = sin(th);
  return c * cos(th) + sqrt(max(uRb * uRb - c * c * sn * sn, 0.0));
}
// sprayAt's arguments, the water's way: s of the way along its own ray, a its angle off the aim (+-uHalf: the drop's
// edge), l u across, h u over the floor; blended with sprayAt by the straight knob
vec3 jetAt(vec4 A, float s, float a, float l, float h) {
  float th = a, R = rayReach(th) * A.w / max(uRange, 1e-3);
  float dd = uNoz.x + s * max(R - uNoz.x, 0.0);
  float ang = A.z + th;
  vec2 d = vec2(cos(ang), sin(ang)), nn = vec2(-sin(A.z), cos(A.z));
  vec2 g = A.xy + d * dd + nn * l;
  vec3 p = vec3(g.x, uNoz.w + h, g.y);
  return uKStraight >= 0.999 ? p : mix(sprayAt(A, s, a, l, h), p, uKStraight);
}
`;

const RATE = {
  core: () => 90, coreLife: 0.18,
  smoke: (n: number) => 5 + 2 * n, smokeLife: 1.0,
  puff: (n: number) => 26 + 6 * n, puffLife: 0.72,
  ember: (n: number) => (24 + 6 * n) * (n >= 5 ? 1.6 : 1), emberLife: 1.1,
  glow: (n: number) => 12 + 3 * n, glowLife: 0.3,
  drift: (n: number) => 7 + 2 * n, driftLife: 3.2,
};

/** The core: soft white-hot glows from the staff's tip, out to uCore of the way (0.3 at one rune to 0.46 at five). */
const CORE = streamMotion(/* glsl */ `${SPRAY_HEAD}
uniform float uCore;
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  float s = age * uCore, side = rnd(k, 31.0) * 2.0 - 1.0;
  Particle p = P0(); p.alive = true;
  p.pos = sprayAt(A, s, side * uHalf * 0.04 * smoothstep(0.0, 0.4, s), 0.0, axisH(s) + (rnd(k, 35.0) - 0.5) * 0.05 * s);
  // drawn as if 1.1 u nearer the camera (along its own line of sight, so it stays where it is on screen): the staff's
  // white-hot start shows over the caster's own hat and back when he faces away from the camera
  p.pos += normalize(cameraPosition - p.pos) * 1.1;
  p.size = 0.07 + 0.28 * pow(age, 0.85);
  p.stretch = 0.02;
  p.col = vec4(s / uCore, 0.0, age, 1.0);
  return p;
}`);

const SMOKE = streamMotion(/* glsl */ `${SPRAY_HEAD}
Particle particle(float k, float age, float ts) {
  if (ts < 0.15) return P0();
  vec4 A = aimAt(uTime - ts);
  float a = age, sb = 0.65 + 0.25 * rnd(k, 11.0), side = rnd(k, 12.0) * 2.0 - 1.0, w = fanW(A, sb);
  Particle p = P0(); p.alive = true;
  p.pos = sprayAt(A, sb + a * 0.08, side * uHalf * 0.6, 0.0, axisH(sb) + 0.1 + a * 1.6);
  // scales out fast at first, then slowly (1 - (1 - a)^3)
  p.size = (0.5 + w * 0.42) * (0.65 + 1.4 * (1.0 - pow(1.0 - a, 3.0)));
  p.rot = rnd(k, 13.0) * 6.2832 + a * (rnd(k, 15.0) > 0.5 ? 0.7 : -0.7);
  p.col = vec4(a, 0.0, 0.0, smoothstep(0.0, 0.1, a) * (1.0 - smoothstep(0.3, 1.0, a)));
  p.data = vec4(rnd(k, 14.0), rnd(k, 16.0), 0.0, 0.0);
  return p;
}`);

const EMBER = streamMotion(/* glsl */ `${SPRAY_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  float a = age, s = (1.0 - pow(1.0 - a, 1.5)) * (0.95 + 0.35 * rnd(k, 21.0)), ang = (rnd(k, 22.0) * 2.0 - 1.0) * uHalf * 0.9;
  float h = axisH(s) + 0.3 + sin(a * 3.14159) * 0.8 - a * a * 1.2;
  Particle p = P0(); p.alive = true;
  p.pos = sprayAt(A, s, ang, 0.0, max(0.03, h));
  p.size = 0.035; p.stretch = 0.015;
  p.col = vec4(0.25 + 0.2 * rnd(k, 23.0) + a * 0.35, 0.0, a, 1.0 - a * a);
  return p;
}`);

/**
 * Floating embers (the user, round 12: "try some floating embers like magicka has, so there's some stuff in the air
 * after"; round 14: "fewer, but they should also come out from the hand rather than just appear in thin air... too
 * bright, and the flight looks a little off. It should be like a little flake of ash flying through the air"). Each
 * rides out from the hand with the flames, breaks free near the bulb, is lifted a little on the heat, then settles
 * slowly, fluttering side to side and tumbling (it catches the light as it turns), cooling to dark ash.
 */
const DRIFT = streamMotion(/* glsl */ `${SPRAY_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  float t = age * uLife, tOut = 0.35 + 0.15 * rnd(k, 88.0);
  float s0 = 0.5 + 0.5 * rnd(k, 81.0), sd = rnd(k, 82.0) * 2.0 - 1.0, ph = rnd(k, 84.0) * 6.2832;
  // carried out of the hand with the stream (fast, easing), then free: a slow forward drift
  float go = smoothstep(0.0, tOut, t), ft = max(t - tOut, 0.0);
  float s = mix(0.02, s0, 1.0 - (1.0 - go) * (1.0 - go)) + 0.035 * ft;
  float side = sd * uHalf * 0.7 * go;
  // lifted on the heat, then settling slowly like a flake (a gentle arc, never a climb)
  float lift = 0.55 * (1.0 - exp(-ft * 1.6)) - 0.07 * ft * ft;
  // flutter: a side-to-side sway growing as it slows, and a small bob, each flake at its own pace
  float fr = 1.6 + 1.2 * rnd(k, 83.0), ramp = smoothstep(0.0, 0.6, ft);
  float sway = sin(ft * fr + ph) * 0.22 * ramp, bob = sin(ft * fr * 2.0 + ph) * 0.05 * ramp;
  Particle p = P0(); p.alive = true;
  p.pos = sprayAt(A, s, side, sway, max(0.05, axisH(s) + 0.1 * go + lift + bob));
  p.size = 0.08 + 0.05 * rnd(k, 85.0);
  p.rot = ph + ft * (rnd(k, 86.0) > 0.5 ? 1.8 : -1.8);
  // tumbling: edge-on and face-on in turn (the look squashes it), catching the light when face-on
  float turn = abs(cos(ft * (2.5 + 2.0 * rnd(k, 87.0)) + ph));
  // a dim glow while it's riding the flames, cooling to dark ash over its flight
  p.col = vec4(0.5 - 0.25 * age, turn, age, smoothstep(0.0, 0.05, age) * (1.0 - smoothstep(0.75, 1.0, age)));
  p.data = vec4(rnd(k, 89.0), rnd(k, 90.0), 0.0, 0.0);
  return p;
}`);

const GLOW = streamMotion(/* glsl */ `${SPRAY_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  float s = 0.1 + 0.75 * rnd(k, 61.0) + age * 0.3;
  if (s > 1.02) return P0();
  float side = (rnd(k, 62.0) * 2.0 - 1.0) * uHalf * 0.6 * smoothstep(0.0, 0.3, s), w = fanW(A, s);
  Particle p = P0(); p.alive = true;
  p.pos = sprayAt(A, s, side, 0.0, mix(axisH(s), w * 0.3 + 0.2, smoothstep(0.0, 0.6, s)));
  p.size = 0.2 + w * 0.28;
  p.col = vec4(s, age, 0.0, 1.0);
  return p;
}`);

/**
 * Puffs: the body since round 7 (the user's Magicka 1 recording: "flame particles that move outwards, scale up, fade
 * out, change color from bright yellow to more orange/red at the end"; Magicka 2's "blotches of fire that pulse large
 * then fade"). Born along the jet, carried out to the cone's end, growing about three times, mostly added light.
 */
const PUFF = streamMotion(/* glsl */ `${SPRAY_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  // fast out of the jet, slowing (drag) so most of its life is spent burning out near the cone's end, a little past it
  float s = 0.04 + 0.96 * (1.0 - pow(1.0 - age, 1.4));
  float sd = rnd(k, 73.0) * 2.0 - 1.0, side = sd * uHalf * 1.0 * smoothstep(0.0, 0.5, s), w = fanW(A, s);
  Particle p = P0(); p.alive = true;
  // rising as it burns (Magicka 1's flame has negative gravity)
  p.pos = sprayAt(A, s, side, 0.0, axisH(s) + age * age * 0.5 + (rnd(k, 74.0) - 0.5) * w * 0.1);
  // swells fast and keeps growing as it slows: a blotch that pulses large, then fades
  // grows about three times over its life
  // larger (the user, round 11: "I think larger sprites will look better"), and fewer so they don't pile up
  // larger again (round 12: "take them a little larger still"; about 1.35x round 12's)
  p.size = (0.4 + w * 0.3) * (0.7 + 1.2 * (1.0 - pow(1.0 - age, 2.0)));
  p.stretch = 0.025;
  p.rot = rnd(k, 75.0) * 6.2832 + age * (rnd(k, 76.0) > 0.5 ? 0.35 : -0.35);
  p.col = vec4(age, s, 0.0, 1.0);
  p.data = vec4(rnd(k, 77.0), rnd(k, 78.0), 0.0, 0.0);
  return p;
}`);

/**
 * The Scalding spray's puffs (Fire + Water, phase 2): steam is a gas carrying heat, so it billows and rises where Cold's
 * mist sinks (the card's line between them). Thrown out fast from the hands and slowed hard by drag, then buoyancy takes
 * over: each puff climbs faster the longer it lives and swells about four times as it goes.
 */
const PUFF_STEAM = streamMotion(/* glsl */ `${SPRAY_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  float s = 0.08 + 0.92 * (1.0 - pow(1.0 - age, 2.2));
  float sd = rnd(k, 73.0) * 2.0 - 1.0, side = sd * uHalf * 0.9 * smoothstep(0.0, 0.5, s), w = fanW(A, s);
  float t = age * uLife, rise = 0.25 * t + 0.85 * t * t;
  Particle p = P0(); p.alive = true;
  p.pos = sprayAt(A, s, side, 0.0, axisH(s) + rise + (rnd(k, 74.0) - 0.5) * w * 0.15);
  p.size = (0.3 + w * 0.32) * (0.5 + 1.9 * (1.0 - pow(1.0 - age, 1.6)));
  p.stretch = 0.02;
  p.rot = rnd(k, 75.0) * 6.2832 + age * (rnd(k, 76.0) > 0.5 ? 0.9 : -0.9);
  p.col = vec4(age, s, 0.0, 1.0);
  p.data = vec4(rnd(k, 77.0), rnd(k, 78.0), 0.0, 0.0);
  return p;
}`);

/**
 * Steam's wisps, its aftermath: thin curls breaking off along the stream that keep rising and drifting after the
 * release, the last of the steam (the parts sheet's rising wisp; the storyboard's end and aftermath).
 */
const WISP_STEAM = streamMotion(/* glsl */ `${SPRAY_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  float t = age * uLife, s0 = 0.3 + 0.7 * rnd(k, 81.0), sd = rnd(k, 82.0) * 2.0 - 1.0, ph = rnd(k, 84.0) * 6.2832;
  float curl = sin(t * 1.7 + ph) * 0.22 * t;
  Particle p = P0(); p.alive = true;
  p.pos = sprayAt(A, s0 + 0.03 * t, sd * uHalf * 0.8, curl, axisH(s0) + 0.35 + 0.7 * t);
  p.size = 0.3 + 0.55 * age + 0.2 * rnd(k, 85.0);
  p.rot = ph + t * (rnd(k, 86.0) > 0.5 ? 0.6 : -0.6);
  p.col = vec4(age, 0.0, 0.0, smoothstep(0.0, 0.15, age) * (1.0 - smoothstep(0.45, 1.0, age)));
  p.data = vec4(rnd(k, 89.0), rnd(k, 90.0), 0.0, 0.0);
  return p;
}`);

/**
 * Water's puffs move as liquid, not gas (round water-3: "It reads a bit as gaseous rather than water"): no rise (water
 * falls a little, as thrown water does), barely any swelling (a gas billows out; a stream of water stays a stream), and
 * stretched along their travel into streaks of moving water.
 */
const PUFF_WATER = streamMotion(/* glsl */ `${WATER_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  float s = 0.04 + 0.96 * (1.0 - pow(1.0 - age, 1.2));
  // its angle off the aim: fixed for straight water (it narrows near the hands by itself), else opening out as it goes
  float open = mix(smoothstep(0.0, 0.5, s), 1.0, uKStraight);
  float sd = rnd(k, 73.0) * 2.0 - 1.0, side = sd * uHalf * 0.85 * open, w = fanW(A, s);
  Particle p = P0(); p.alive = true;
  // on the sheet's surface (water-sheet.ts: its bulge), not a lower path of their own (Codex, iteration 2)
  float crossV = sd * 0.85 * open;
  float bulge = sqrt(max(0.0, 1.0 - crossV * crossV)) * min(0.32, 0.08 + w * 0.35);
  // after a release the foam drops with the water and is gone fast (second review: it lingered like snow or confetti)
  float rel = (uEnd > 1e8 ? 0.0 : max(0.0, uTime - uEnd)) * uKDrop;
  p.pos = jetAt(A, s, side, 0.0, max(0.03, axisH(s) - age * age * 0.45 + bulge + (rnd(k, 74.0) - 0.5) * w * 0.08 - 12.0 * rel * rel));
  // small torn white water breaking up through the bulb, shrinking a little as it goes, near the travel's angle
  p.size = (0.10 + w * 0.065) * mix(1.0, 0.85, age);
  p.stretch = 0.07;
  p.rot = (rnd(k, 75.0) - 0.5) * 0.5;
  p.col = vec4(age, s, 0.0, 1.0);
  p.data = vec4(rnd(k, 77.0), rnd(k, 78.0), rel, 0.0);
  return p;
}`);

/**
 * Water's droplets (Codex, iteration 3): small separate drops riding just outside the stream's edges on its own travel
 * curve, arcing a little up and falling, so the boundary reads as breaking into liquid (Fire's ember motion didn't).
 */
const BEAD_WATER = streamMotion(/* glsl */ `${WATER_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  float s = 0.04 + 0.96 * (1.0 - pow(1.0 - age, 1.2));
  Particle p = P0();
  p.alive = true;
  if (rnd(k, 90.0) < 0.7) {
    // most of them: the splash off the front (the independent review: "foam bits flying ahead", "bigger numbers at the front"):
    // thrown forward and out past the end of the stream, up a little, falling, gone as they land
    float sf = 0.88 + 0.22 * age + 0.06 * rnd(k, 94.0);
    float cl = floor(rnd(k, 97.0) * 5.0), cv = ((rnd(cl + floor(uTime * 3.0), 98.0) * 2.0 - 1.0) * 0.8 + (rnd(k, 95.0) - 0.5) * 0.35) * (0.7 + 0.6 * age);
    float y = axisH(0.9) * 0.6 + (0.6 + 1.6 * rnd(k, 96.0)) * age - 3.2 * age * age;
    if (y < 0.03) return P0();
    // only once the water has got there (they used to appear ahead of the stream in the cast's first frames)
    if (ts < 0.8 * ${SHEET_TRAVEL.toFixed(3)} / uKSpeed) return P0();
    p.pos = jetAt(A, sf, cv * uHalf, 0.0, y);
    // mostly tiny, a few bigger, clustered (second review: "rice or petals", all one size)
    p.size = 0.04 + 0.16 * pow(rnd(k, 93.0), 3.0);
    p.stretch = 0.03;
    p.col = vec4(0.0, 0.0, 0.0, smoothstep(0.0, 0.1, age) * (1.0 - smoothstep(0.75, 1.0, age)));
    return p;
  }
  float signSide = rnd(k, 91.0) < 0.5 ? -1.0 : 1.0;
  float spread = mix(smoothstep(0.0, 0.5, s), 1.0, uKStraight);
  float crossV = signSide * (0.88 + 0.16 * rnd(k, 92.0)) * spread;
  float w = fanW(A, s);
  float bulge = sqrt(max(0.0, 1.0 - crossV * crossV)) * min(0.32, 0.08 + w * 0.35);
  p.pos = jetAt(A, s, crossV * uHalf, 0.0, axisH(s) - 0.45 * age * age + bulge + 0.10 * sin(3.14159265 * age));
  p.size = 0.07 + 0.05 * rnd(k, 93.0);
  p.stretch = 0.02;
  p.rot = 0.0;
  float fade = smoothstep(0.05, 0.18, age) * (1.0 - smoothstep(0.78, 1.0, age));
  p.col = vec4(0.0, 0.0, 0.0, fade);
  return p;
}`);

/**
 * The splash where the water hits (round water-9; all three independent reviews: "nothing happens where it hits"): off
 * the near side of each body in the stream, and the wall that cuts it short, water bursts back toward the caster and
 * round the sides, up, and falls. `foam`: torn white water at the contact (LOOK_PUFF_WATER); else droplets streaking as
 * they fly (LOOK_BEAD). Each particle picks one of SPLASH_SLOTS hits (from-sim.ts SprayIn.hits) and only exists once the
 * water has had time to get that far, and until the tail has passed it after a release.
 */
const SPLASH = (foam: boolean): string => streamMotion(/* glsl */ `${WATER_HEAD}
uniform vec4 uHits[${SPLASH_SLOTS}];   // x, z, radius, distance from the caster (0: empty); the last place each was hit
uniform float uHitEnd[${SPLASH_SLOTS}];   // when (s since the cast) it left the stream; 1e9 while it's in it
float splashAge(float s) { return 1.0 - pow(clamp((1.0 - s) / 0.96, 0.0, 1.0), 1.0 / 1.2); }
Particle particle(float k, float age, float ts) {
  int j = int(min(floor(rnd(k, 120.0) * ${SPLASH_SLOTS}.0), ${SPLASH_SLOTS - 1}.0));
  vec4 H = uHits[j];
  if (H.w <= 0.0) return P0();
  float T =${SHEET_TRAVEL.toFixed(3)} / uKSpeed, sh = clamp(H.w / max(uRange, 1e-3), 0.0, 1.0), arrive = T * splashAge(sh);
  // born while the water reached it: after it got that far, before the body left the stream (or the tail passed it)
  if (ts < arrive || ts > uHitEnd[j] || (uEnd < 1e8 && ts > uEnd + arrive)) return P0();
  vec4 A = aimAt(0.0);   // the caster now (aimAt takes seconds ago)
  vec2 to = H.xy - A.xy;
  float dl = length(to);
  vec2 d = dl > 1e-3 ? to / dl : vec2(cos(A.z), sin(A.z)), nn = vec2(-d.y, d.x);
  float tt = age * uLife;
  // the contact: the near side of the body, spread across its width; up the body to a little over the stream
  vec2 c = H.xy - d * (H.z + 0.25) + nn * (rnd(k, 121.0) * 2.0 - 1.0) * max(H.z, 0.3) * 0.85;
  float h0 = 0.12 + rnd(k, 122.0) * (axisH(sh) + 0.2);
  // thrown back and round the sides: an angle off straight back toward the caster, wide, so some wraps round the body
  float a = 3.14159265 + (rnd(k, 123.0) * 2.0 - 1.0) * ${foam ? '1.3' : '2.0'};
  vec2 dir = d * cos(a) + nn * sin(a);
  float sp = ${foam ? '(0.9 + 1.8 * rnd(k, 124.0))' : '(2.2 + 4.0 * rnd(k, 124.0)) * (0.85 + 0.08 * uN)'};
  float up = ${foam ? '(0.6 + 1.2 * rnd(k, 125.0))' : '(1.2 + 3.2 * rnd(k, 125.0)) * (0.85 + 0.08 * uN)'};
  vec3 pos = vec3(c.x, uNoz.w + h0, c.y) + vec3(dir.x * sp, up, dir.y * sp) * tt - vec3(0.0, ${foam ? '3.0' : '7.5'} * tt * tt, 0.0);
  if (pos.y < uNoz.w + 0.02) return P0();   // landed
  Particle p = P0(); p.alive = true;
  p.pos = pos;
  ${foam
    ? `p.size = (0.22 + 0.04 * uN) * (0.7 + 0.9 * age); p.stretch = 0.0; p.rot = (rnd(k, 126.0) - 0.5) * 3.0;
  p.col = vec4(age, 1.0, 0.0, 1.0); p.data = vec4(rnd(k, 77.0), rnd(k, 78.0), 0.0, 0.0);`
    : `p.size = 0.05 + 0.12 * pow(rnd(k, 127.0), 3.0); p.stretch = 0.06;
  p.col = vec4(0.0, 0.0, 0.0, smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.7, 1.0, age)));`}
  return p;
}`);

const LOOK_PUFF = /* glsl */ `
uniform sampler2D uSheet;
uniform float uPuffFrom;   // ?spray=mix: puffs only from this far out (the gas jet before it); -1: everywhere
${SHEET_GLSL}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float age = col.x;
  // its own burn-out, frame by frame: one of three painted flipbooks (fire-burn.png), picked per particle
  vec2 q = uv * 0.5 + 0.5; if (data.y > 0.5) q.x = 1.0 - q.x;
  vec3 t = flipbook(uSheet, q, floor(data.x * 3.0), age, 8.0, 3.0).rgb;
  float lum = max(t.r, max(t.g, t.b)), m = smoothstep(0.03, 0.3, lum);
  // the painting's own flame, warmer when young and redder as it ends (Magicka 1)
  vec3 c = t * mix(vec3(2.0, 1.75, 1.35), vec3(1.1), age);   // the painting already cools from white to red; lifted a little into HDR
  float fade = smoothstep(0.0, 0.04, age) * (1.0 - smoothstep(0.65, 1.0, age));
  // covering, so the painted curls hold their colour on the pale stone instead of adding up to a glare or a fog
  float cover = m * fade * 0.68 * smoothstep(uPuffFrom, uPuffFrom + 0.45, col.y);
  return vec4(c * cover, cover);
}`;

// ---- looks -------------------------------------------------------------------------------------------------------

/** The glow under the puffs: soft warm light riding out with them, the body's warmth without a surface. */
const LOOK_GLOW = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float m = exp(-dot(uv, uv) * 2.6) * sin(min(col.y, 0.999) * 3.14159);
  return vec4(fireRamp(0.3 + col.x * 0.5) * 0.1 * m, 0.04 * m);
}`;

/** The core: a soft white-hot glow, mostly added light, cooling to pale gold where it hands over to the body. */
const LOOK_CORE = /* glsl */ `
uniform float uTime;
vec4 look(vec2 uv, vec4 col, vec4 data) {
  // a jet that widens and breaks up into the body as it cools, not a hard tube (Codex's critique, iteration 0)
  float h = clamp(col.x, 0.0, 1.0);
  float noise = vnoise3(vec3(uv * 7.0, uTime * 24.0 - h * 8.0));
  float r = length(uv);
  // narrow, and dissolving into the flames as it cools rather than ending in a blunt white tip (Codex, iteration 11)
  float m = (1.0 - smoothstep(0.18, 0.92 + (noise - 0.5) * 0.35 * h, r)) * (1.0 - smoothstep(0.45, 1.0, h));
  m *= mix(1.0, smoothstep(0.25, 0.65, noise), smoothstep(0.35, 0.9, h));
  vec3 c = mix(vec3(4.0, 3.4, 2.2), vec3(2.2, 1.25, 0.35), h);
  return vec4(c * m * 0.5, 0.1 * m);
}`;

/** Smoke: a painted puff's shape and shading, tinted dark warm grey-brown, capped so what's behind it still shows. */
const LOOK_SMOKE = /* glsl */ `
uniform sampler2D uSheet;
${SHEET_GLSL}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  vec2 q = uv * 0.5 + 0.5; if (data.y > 0.5) q.x = 1.0 - q.x;
  float lum = flipbook(uSheet, q, 0.0, col.x, 4.0, 1.0).r, m = smoothstep(0.03, 0.7, lum);
  // dark, the contrast Magicka 2's flame sits against (iteration 7's lighter smoke washed the fire out)
  vec3 c = mix(vec3(0.006, 0.006, 0.007), vec3(0.03, 0.026, 0.022), smoothstep(0.4, 0.95, lum));
  float a = m * 0.48 * col.w;
  return vec4(c * a, a);
}`;

/** An ember: a hot spark, covering (it has to show on bright stone) with a little glow. */
export const LOOK_EMBER = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float m = 1.0 - smoothstep(0.3, 1.0, length(uv));
  return vec4(fireRamp(col.x) * 1.3 * m, m * 0.95) * col.w;
}`;

/**
 * A flake of ash: a small ragged flake squashed as it turns edge-on, glowing dimly while hot and going dark as it cools,
 * covering more than it adds, so it reads as a thing in the air rather than a light.
 */
const LOOK_DRIFT = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float turn = 0.25 + 0.75 * col.y, cool = smoothstep(0.15, 0.7, col.z);
  vec2 q = vec2(uv.x, uv.y / turn);
  // ragged, each flake its own: a few gentle waves round the outline (one 3-lobed wave read as a triangle, strong 5-lobed ones as stars)
  float an = atan(q.y, q.x);
  float edge = 0.52 + (0.03 * sin(an * 5.0 + data.x * 6.28) + 0.04 * sin(an * 3.0 + data.y * 6.28) + 0.06 * sin(an * 2.0 + data.x * 12.0));
  float m = 1.0 - smoothstep(edge - 0.18, edge, length(q));
  vec3 hot = fireRamp(col.x) * (0.9 + 0.7 * col.y), ash = vec3(0.05, 0.04, 0.035);
  vec3 c = mix(hot, ash, cool);
  float a = m * mix(0.45, 0.8, cool) * col.w;
  return vec4(c * m * col.w, a);
}`;

// ---- the Frost spray's looks (Cold; the same stream, motions and fan as Fire's: FireSpray with element 'cold') ----

/** Frost mist: the smoke sheet's painted puffs as cold mist, white where thick, cyan in their shade, covering. */
const LOOK_PUFF_COLD = /* glsl */ `
uniform sampler2D uSheet;
uniform float uPuffFrom;
${SHEET_GLSL}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float age = col.x;
  vec2 q = uv * 0.5 + 0.5; if (data.y > 0.5) q.x = 1.0 - q.x;
  float lum = flipbook(uSheet, q, 0.0, age, 4.0, 1.0).r, m = smoothstep(0.03, 0.6, lum);
  vec3 c = mix(vec3(0.2, 0.55, 1.1), vec3(1.5, 1.65, 1.75), smoothstep(0.3, 0.85, lum + 0.25 * (1.0 - age)));
  float fade = smoothstep(0.0, 0.06, age) * (1.0 - smoothstep(0.5, 1.0, age));
  float cover = m * fade * 0.6;
  return vec4(c * cover, cover);
}`;

const LOOK_GLOW_COLD = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float m = exp(-dot(uv, uv) * 2.6) * sin(min(col.y, 0.999) * 3.14159);
  return vec4(vec3(0.35, 0.75, 1.3) * 0.12 * m, 0.04 * m);
}`;

/** The core: a cold white jet, pale cyan as it opens into the mist. */
const LOOK_CORE_COLD = /* glsl */ `
uniform float uTime;
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float h = clamp(col.x, 0.0, 1.0);
  float noise = vnoise3(vec3(uv * 7.0, uTime * 24.0 - h * 8.0));
  float r = length(uv);
  float m = (1.0 - smoothstep(0.18, 0.92 + (noise - 0.5) * 0.35 * h, r)) * (1.0 - smoothstep(0.45, 1.0, h));
  m *= mix(1.0, smoothstep(0.25, 0.65, noise), smoothstep(0.35, 0.9, h));
  vec3 c = mix(vec3(2.8, 3.4, 3.9), vec3(0.7, 1.5, 2.4), h);
  return vec4(c * m * 0.5, 0.12 * m);
}`;

// ---- the Water spray's looks (FireSpray with element 'water'; the user's picks on round water-1, "1 or 5", and Magicka 2's
// spray: a pale ice-blue raindrop of churning foam, white flecks and foam at its far end) ----

/**
 * Water's foam (round water-5, after Codex's critique: the smoke-sheet puffs were "opaque, overlapping cauliflower
 * puffs" and read as gas): the body is now water-sheet.ts's continuous sheet, and these are only sparse torn foam and
 * film breaking off it toward the far end: a procedural mask (no cloud texture) of elongated torn patches with gaps,
 * pale white-aqua, shown downstream only.
 */
const LOOK_PUFF_WATER = /* glsl */ `
uniform sampler2D uSheet;
uniform float uPuffFrom;
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float age = col.x;
  // torn patches: two noise layers cut crisp, under a soft oval, so each quad is a few ragged flecks and films with gaps
  vec2 q = vec2(uv.x * 0.8, uv.y * 1.6) + data.xy * 9.0;
  float n = vnoise3(vec3(q * 2.4, age * 3.0)) * 0.7 + vnoise3(vec3(q * 6.5, age * 5.0 + 2.0)) * 0.3;
  float oval = 1.0 - smoothstep(0.45, 1.0, length(uv));
  float mask = smoothstep(0.44, 0.58, n * (0.55 + 0.6 * oval)) * oval;
  // visible from mid-way and right through the bulb (Codex, iteration 1: they started fading just as they appeared)
  float downstream = smoothstep(0.45, 0.85, col.y);
  float fade = smoothstep(0.0, 0.05, age) * (1.0 - smoothstep(0.82, 1.0, age));
  vec3 c = mix(vec3(0.65, 0.86, 0.94), vec3(0.98, 1.02, 1.04), smoothstep(0.48, 0.70, n));
  float cover = mask * downstream * fade * 0.55 * (1.0 - smoothstep(0.05, 0.22, data.z));
  return vec4(c * cover, cover);
}`;

/** A droplet thrown off the stream (Codex's): a crisp bounded drop with a small reflected glint, not a glowing mote. */
const LOOK_BEAD = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  // the drop fills 40 % of the ember's quad (Codex, iteration 1: the beads were big flat cyan ovals, "suspended confetti")
  uv /= 0.4;
  float r = length(uv);
  if (r > 1.2) return vec4(0.0);
  float aa = max(fwidth(r), 0.002);
  float mask = 1.0 - smoothstep(1.0 - aa, 1.0, r);
  vec2 g = uv - vec2(-0.25, 0.3);
  float glint = exp(-dot(g, g) * 65.0);
  // brighter (the first review: "nearly invisible at game distance"), tinted water rather than solid white (the second)
  vec3 c = mix(vec3(0.5, 0.82, 0.95), vec3(1.5, 1.62, 1.68), glint);
  float alpha = mask * col.w * 0.92;
  return vec4(c * alpha, alpha);
}`;

// ---- the Scalding spray's looks (Fire + Water: FireSpray with element 'steam'; uHeat is Fire's share of the two) ----

/**
 * Steam: the smoke sheet's painted puffs in warm whites (cream lit, cool grey in the rolls), so it reads as a body with
 * shading rather than a flat white fog. Nearly clear at the spout like a kettle's, peach with heat near the hands;
 * thinner and clearer the more Fire there is in it, denser the more Water.
 */
const LOOK_PUFF_STEAM = /* glsl */ `
uniform sampler2D uSheet;
uniform float uPuffFrom, uHeat;
${SHEET_GLSL}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float age = col.x;
  vec2 q = uv * 0.5 + 0.5; if (data.y > 0.5) q.x = 1.0 - q.x;
  float lum = flipbook(uSheet, q, 0.0, age, 4.0, 1.0).r, m = smoothstep(0.03, 0.6, lum);
  // lit no brighter than the tone map keeps as cream (1.45 went flat white), and a deeper grey in the rolls
  vec3 c = mix(vec3(0.4, 0.41, 0.46), vec3(1.22, 1.15, 1.05), smoothstep(0.3, 0.9, lum + 0.15 * (1.0 - age)));
  c *= mix(vec3(1.0), vec3(1.2, 0.88, 0.7), (1.0 - smoothstep(0.0, 0.4, col.y)) * (0.35 + 0.65 * uHeat));
  float fade = smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.45, 1.0, age));
  float spout = smoothstep(0.03, 0.2, col.y);
  float cover = m * fade * spout * mix(0.58, 0.3, uHeat);
  return vec4(c * cover, cover);
}`;

/** A wisp of steam: the same painted puff, faint and warm white, rising. */
const LOOK_WISP_STEAM = /* glsl */ `
uniform sampler2D uSheet;
${SHEET_GLSL}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  vec2 q = uv * 0.5 + 0.5; if (data.y > 0.5) q.x = 1.0 - q.x;
  float lum = flipbook(uSheet, q, 0.0, 0.3 + 0.6 * col.x, 4.0, 1.0).r, m = smoothstep(0.05, 0.6, lum);
  vec3 c = mix(vec3(0.55, 0.57, 0.62), vec3(1.25, 1.2, 1.12), smoothstep(0.3, 0.8, lum));
  float a = m * 0.55 * col.w;
  return vec4(c * a, a);
}`;

/** The scalding core: a short peach heat at the hands, boiling water flashing to vapour; stronger with more Fire. */
const LOOK_CORE_STEAM = /* glsl */ `
uniform float uTime, uHeat;
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float h = clamp(col.x, 0.0, 1.0);
  float noise = vnoise3(vec3(uv * 7.0, uTime * 24.0 - h * 8.0));
  float r = length(uv);
  float m = (1.0 - smoothstep(0.15, 0.85 + (noise - 0.5) * 0.35 * h, r)) * (1.0 - smoothstep(0.3, 0.8, h));
  vec3 c = mix(vec3(2.6, 1.6, 0.95), vec3(1.6, 1.55, 1.5), h);
  return vec4(c * m * 0.35 * (0.45 + 0.8 * uHeat), 0.06 * m);
}`;

/** The heat under the steam: a faint warm glow riding out, only as much as there is Fire in it. */
const LOOK_GLOW_STEAM = /* glsl */ `
uniform float uHeat;
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float m = exp(-dot(uv, uv) * 2.6) * sin(min(col.y, 0.999) * 3.14159) * (1.0 - smoothstep(0.2, 0.7, col.y));
  return vec4(vec3(1.0, 0.5, 0.22) * 0.09 * m * uHeat, 0.0);
}`;

/** Nothing: a layer Water doesn't have (Fire's glow, its core, the ash that lingers): add() doesn't build it at all. */
const LOOK_NONE = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) { return vec4(0.0); }`;

/** A glint: a sliver of ice (cold.ts's shard), glassy, covering. */
const LOOK_GLINT = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  vec2 q = vec2(uv.x * 1.8, uv.y);
  float m = 1.0 - (abs(q.x) + abs(q.y));
  if (m <= 0.0) return vec4(0.0);
  float core = smoothstep(0.3, 0.7, m);
  vec3 c = mix(vec3(0.3, 0.7, 1.2), vec3(1.6, 1.75, 1.85), core);
  float a = smoothstep(0.0, 0.1, m) * 0.9 * col.w;
  return vec4(c * a, a);
}`;

/** A snowflake: a small soft white fleck turning in the air (the ash's motion). */
const LOOK_FLAKE_COLD = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float turn = 0.35 + 0.65 * col.y;
  float m = 1.0 - smoothstep(0.25, 0.7, length(vec2(uv.x, uv.y / turn)));
  float a = m * 0.8 * col.w;
  return vec4(vec3(1.5, 1.65, 1.8) * a, a);
}`;

/**
 * The spray's light on the floor: a warm pool round the staff's tip and a fan exactly the sim's (its half-angle, out
 * to where the channel stops), with heat flowing outward through it, so where it burns reads on the ground even though
 * the flames fly above it.
 */
const FAN = /* glsl */ `
uniform vec4 uFan; uniform float uHalf, uFanOn, uClock, uNozF, uRange, uRb, uCool, uWater, uSteam, uHeat;
float dropW(float d) {
  float c = uRange - uRb, at = (c * c - uRb * uRb) / max(c, 1e-3);
  return d < at ? d * tan(min(uHalf, 1.4)) : sqrt(max(uRb * uRb - (d - c) * (d - c), 0.0));
}
vec4 decal(vec3 wp) {
  vec2 d = wp.xz - uFan.xy; float r = length(d);
  if (r > uFan.w + 3.0 || uFanOn <= 0.0) return vec4(0.0);
  vec2 dir = vec2(cos(uFan.z), sin(uFan.z));
  float along = dot(d, dir), across = abs(d.x * dir.y - d.y * dir.x);
  // the light follows the raindrop (where the flames are), spilling a little past it, never further
  float w = dropW(clamp(along, 0.0, uRange)) + 0.15 * max(along, 0.0);
  float side = (1.0 - smoothstep(w * 0.8, w * 1.25 + 0.3, across)) * step(-0.5, along), end = 1.0 - smoothstep(uFan.w - 0.2, uFan.w + 1.6, r);
  float n = fbm3(vec3(wp.xz * 1.1 - dir * uClock * 3.0, uClock * 0.7));
  float fan = side * end * smoothstep(0.2, 1.0, r) * (0.7 + 0.3 * n);
  float pool = exp(-dot(wp.xz - uFan.xy - dir * uNozF, wp.xz - uFan.xy - dir * uNozF) / 7.0);
  // as wide as the pixel spray's glow (the study): a pool round the caster and the fan, spilling past the flames
  float k = (fan * 1.15 + pool * 1.0) * uFanOn;
  // (no soot: a blotch of char under the far end, following the aim, "looks odd, and really reveals the spells shape":
  // the user, round 10; removed 2026-11-27)
  // a warm glaze: it takes a little of the pale stone's own colour away (alpha) and puts saturated firelight back, so the
  // floor under the fire turns orange rather than just brighter (which the tone map would wash to cream)
  vec3 c = mix(vec3(1.0, 0.45, 0.1), vec3(1.0, 0.24, 0.04), clamp(r / max(uFan.w, 1.0), 0.0, 1.0));
  // (the Frost spray's: a cold glaze, frost-white near, cyan out along it)
  c = mix(c, mix(vec3(0.85, 0.95, 1.05), vec3(0.4, 0.75, 1.1), clamp(r / max(uFan.w, 1.0), 0.0, 1.0)), uCool);
  // (the Water spray's: no light, the floor under it darkened wet with a faint aqua sheen)
  // (darker under the stream, its shadow and the wet stone lifting it off the floor: the independent review)
  if (uWater > 0.5) return vec4(vec3(0.03, 0.07, 0.09) * k * 0.4 + vec3(0.25, 0.4, 0.45) * k * 0.06 * n, clamp(k * 0.5, 0.0, 0.7));
  // (the Scalding spray's: the stone darkened damp under the steam, a touch of warmth near the hands with Fire in it; drier
  // and fainter the more Fire)
  if (uSteam > 0.5) return vec4(vec3(0.05, 0.045, 0.04) * k * 0.3 + vec3(0.9, 0.4, 0.15) * pool * uFanOn * 0.05 * uHeat, clamp(k * mix(0.32, 0.14, uHeat), 0.0, 0.5));
  return vec4(c * k * 0.35, clamp(k * 0.12, 0.0, 0.95));
}`;

/** The spray's phases (phase.ts): its light goes out in 0.3 s; the smoke and ash linger 6 s. */
const PHASE = { fall: 0.3, linger: 6.0 };

/** Its runes' heat: shifts the colours hotter (art/spray-jet.ts: hot = 0.035 per rune past the first). */
const hotOf = (n: number): number => 0.035 * (n - 1);

export class FireSpray {
  readonly group = new THREE.Group();
  private trail = new AimTrail();
  /** The channel as seen: its start and (once it stopped) its end, on the effect clock; null when nothing is drawn. */
  private rec: { t0: number; end: number; last: number; n: number } | null = null;
  private U = {
    uTime: { value: 0 }, uEnd: { value: 1e9 }, uN: { value: 1 }, uHalf: { value: 0.5 }, uHot: { value: 0 }, uCore: { value: 0.35 },
    uNoz: { value: new THREE.Vector4(NOZZLE.forward, NOZZLE.height, NOZZLE.endHeight, 0) }, uAim: this.trail.uniform,
    uRange: { value: 7.5 }, uRb: { value: 1.8 },
    /** Fire's share of the Fire and Water runes (SprayIn.heat): the Scalding spray's mix. */
    uHeat: { value: 0.5 },
  };
  /** `dens`: a knob multiplying the layer's rate (its buffer is sized for the knob's max). */
  private layers: { b: ParticleBatch; rate: (n: number) => number; life: (n: number) => number; dens: Knob | null }[] = [];
  /** The Scalding spray's mix: layers whose rate follows uHeat (Fire's share; each factor at most 1, the buffers are sized for the rate), so the ratio shows through the pile-up. */
  private byHeat: { b: ParticleBatch; k: (heat: number) => number }[] = [];
  /** The warm pool and fan on the floor (FAN). */
  readonly fan: GroundDecal;
  /** The body: the flame as one volume (fire-body.ts). */
  private body: FireBody;
  /** Water's body: a continuous sheet of water (water-sheet.ts); null for Fire and Cold. */
  private sheet: WaterSheet | null = null;
  /** Water's splash targets (SPLASH's uHits, from SprayIn.hits): kept after a release, so the tail still splashes as it passes. */
  private hits: { value: THREE.Vector4[] } | null = null;
  private hitEnd: { value: number[] } | null = null;
  /** The flames as burning gas (?spray=gas), and the painted puffs and glow: both built, one drawn (switched live). */
  private gas: SprayGas;
  private flip: ParticleBatch[] = [];
  /** The puffs (every element has them): Fire's mix brings them in from near the hands. */
  private puffs!: ParticleBatch;
  private F = { uFan: { value: new THREE.Vector4() }, uFanOn: { value: 0 }, uClock: { value: 0 }, uNozF: { value: NOZZLE.forward + 0.6 }, uCool: { value: 0 }, uWater: { value: 0 }, uSteam: { value: 0 } };

  /**
   * `look` and `sheets` are the spike's and are ignored (see FxLook, FireSheets). `element`: Fire's spray, or Cold's
   * (the Frost spray, 2026-11-28: the same stream, drop, motions and fan in frost: mist, a cold jet, ice glints and
   * snowflakes, no smoke).
   */
  constructor(readonly look: FxLook, sheets: FireSheets | null, seed: number, readonly element: 'fire' | 'cold' | 'water' | 'steam' = 'fire') {
    void sheets;
    const cold = element === 'cold', water = element === 'water', steam = element === 'steam', notFire = cold || water || steam;
    /** The parts' names (?fxoff=, the Studio's layers), under the group's own name in Spells3D. */
    const P = element === 'fire' ? 'spray' : `spray.${element}`;
    this.F.uCool.value = cold ? 1 : 0; this.F.uWater.value = water ? 1 : 0; this.F.uSteam.value = steam ? 1 : 0;
    const L = (life: number | ((n: number) => number)) => (typeof life === 'number' ? () => life : life);
    const add = (name: string, motion: string, lookSrc: string, rate: (n: number) => number, life: number | ((n: number) => number), order: number, extra: Record<string, THREE.IUniform> = {}, seedOf = order, dens: Knob | null = null): ParticleBatch | null => {
      // a layer this element doesn't have: no batch (it would draw transparent pixels every frame and cost a draw call)
      if (lookSrc === LOOK_NONE) return null;
      // Water's lives follow the speed knob: its buffers are sized for the slowest
      const cap = Math.ceil(rate(5) * (dens ? dens.max : 1) * (water ? WATER_TRAVEL_MAX : L(life)(5))) + 2;
      const b = new ParticleBatch({ motion, look: lookSrc, cap, order, soft: order >= 1 && order < 4 ? 0.9 : undefined, uniforms: { ...this.U, uRate: { value: 1 }, uLife: { value: 1 }, ...(water ? WATER_K.u : {}), ...extra } });
      b.u.uSeed.value = seed + seedOf * 101;
      b.mesh.name = `${P}.${name}`;
      this.layers.push({ b, rate, life: L(life), dens });
      this.group.add(b.mesh);
      return b;
    };
    if (!notFire) add('smoke', SMOKE, LOOK_SMOKE, RATE.smoke, RATE.smokeLife, 0, { uSheet: { value: FIRE_TEX.smokeburn } });
    // the body: one volume, a mesh (fire-body.ts), its deep-red outline shell first, then the flame
    // the flames: painted puffs over a soft glow, or (?spray=gas) the burning gas of the rest of Fire (fire-spray-gas.ts)
    const glowB = add('glow', GLOW, water ? LOOK_NONE : steam ? LOOK_GLOW_STEAM : cold ? LOOK_GLOW_COLD : LOOK_GLOW, RATE.glow, RATE.glowLife, 2, {}, 7);
    const puffB = add('puffs', water ? PUFF_WATER : steam ? PUFF_STEAM : PUFF, water ? LOOK_PUFF_WATER : steam ? LOOK_PUFF_STEAM : cold ? LOOK_PUFF_COLD : LOOK_PUFF, water ? (n: number) => 180 + 24 * n : steam ? (n: number) => 1.3 * (30 + 7 * n) : RATE.puff, water ? waterTravel : steam ? (n: number) => 1.05 + 0.05 * n : RATE.puffLife, 3, { uSheet: { value: notFire ? FIRE_TEX.smokeburn : FIRE_TEX.burn }, uPuffFrom: { value: -1 } }, 8, water ? WATER_K.k.uKFoamBits : null);
    this.flip = [glowB, puffB].filter((b): b is ParticleBatch => !!b);
    this.puffs = puffB!;
    this.gas = new SprayGas(SPRAY_HEAD, this.U);
    this.gas.mesh.name = `${P}.gas`;
    this.group.add(this.gas.mesh);
    this.body = new FireBody(SPRAY_HEAD, this.U, seed);
    this.body.group.name = `${P}.body`;
    this.body.group.visible = BODY_MESH;
    this.group.add(this.body.group);
    // Water's body: one continuous sheet of water (water-sheet.ts), the foam only breaking off it downstream
    if (water) { this.sheet = new WaterSheet(WATER_HEAD, { ...this.U, ...WATER_K.u }, seed); this.group.add(this.sheet.mesh); }
    // (Water's inner jet was dropped, round water-2: "the inner jet doesn't fit water so well")
    add('core', CORE, water ? LOOK_NONE : steam ? LOOK_CORE_STEAM : cold ? LOOK_CORE_COLD : LOOK_CORE, RATE.core, RATE.coreLife, 4);
    // Steam's: scalding droplets thrown off the stream (Fire's ember flight, drawn as Water's drops), fewer than embers
    add(water || steam ? 'beads' : 'embers', water ? BEAD_WATER : EMBER, water || steam ? LOOK_BEAD : cold ? LOOK_GLINT : LOOK_EMBER, water ? (n: number) => 110 + 15 * n : steam ? (n: number) => 1.8 * (8 + 3 * n) : RATE.ember, water ? waterTravel : RATE.emberLife, 5, {}, 5, water ? WATER_K.k.uKBeads : null);
    // the splash where the water hits (SPLASH): rates over every slot, so each hit gets its share
    if (water) {
      const hits = { value: Array.from({ length: SPLASH_SLOTS }, () => new THREE.Vector4()) };
      const hitEnd = { value: new Array<number>(SPLASH_SLOTS).fill(1e9) };
      this.hits = hits; this.hitEnd = hitEnd;
      add('splashFoam', SPLASH(true), LOOK_PUFF_WATER, (n: number) => SPLASH_SLOTS * (26 + 5 * n), 0.36, 5, { uHits: hits, uHitEnd: hitEnd, uPuffFrom: { value: -1 } }, 11, WATER_K.k.uKSplash);
      add('splash', SPLASH(false), LOOK_BEAD, (n: number) => SPLASH_SLOTS * (70 + 14 * n), 0.55, 5, { uHits: hits, uHitEnd: hitEnd }, 12, WATER_K.k.uKSplash);
    }
    if (steam) add('wisps', WISP_STEAM, LOOK_WISP_STEAM, (n: number) => 9 + 2 * n, 3.2, 5, { uSheet: { value: FIRE_TEX.smokeburn } }, 9);
    // with more Fire in it: a few embers riding the steam (concept steam-spray-1, panel 6); none at an even mix or wetter
    const steamEmbers = steam ? add('embers', EMBER, LOOK_EMBER, (n: number) => 14 + 4 * n, RATE.emberLife, 5, {}, 13) : null;
    if (steam) {
      const beadB = this.layers.find((l) => l.b.mesh.name === `${P}.beads`)?.b;
      this.byHeat.push({ b: puffB!, k: (h) => 1 - 0.58 * h });
      if (beadB) this.byHeat.push({ b: beadB, k: (h) => 1 - h });
      if (steamEmbers) this.byHeat.push({ b: steamEmbers, k: (h) => Math.max(0, (h - 0.5) * 2) });
    }
    else add('drift', DRIFT, water ? LOOK_NONE : cold ? LOOK_FLAKE_COLD : LOOK_DRIFT, RATE.drift, RATE.driftLife, 5, {}, 9);
    this.fan = new GroundDecal({ look: FAN, uniforms: { ...this.F, uHalf: this.U.uHalf, uRange: this.U.uRange, uRb: this.U.uRb, uHeat: this.U.uHeat } });
    this.fan.mesh.name = `${P}.fan`;
    this.group.add(this.fan.mesh);
  }

  /** Forget the channel being drawn (a lab running its cast again from the start: the next one starts on the same tick). */
  reset(): void { this.rec = null; this.trail.clear(); this.clearHits(); }

  private clearHits(): void { this.hits?.value.forEach((v) => v.set(0, 0, 0, 0)); this.hitEnd?.value.fill(1e9); }

  /** Particles drawn at most, all layers (the batches' caps). */
  get cap(): number { return this.layers.reduce((s, l) => s + l.b.spec.cap, 0); }

  /**
   * One frame at time t (seconds, the effect clock): `spray` is this seat's spray from the sim (from-sim.ts sprays()),
   * or null when it isn't channelling. The floor's height under the caster is `groundY`.
   */
  update(t: number, spray: SprayIn | null, groundY: number, lights: SpellLights | null, hand: [number, number, number] | null = null): void {
    let r = this.rec;
    if (r && t < r.t0) { r = this.rec = null; this.trail.clear(); }
    if (spray) {
      const t0 = t - spray.age;
      if (!r || r.end < t || Math.abs(r.t0 - t0) > 0.05) { r = this.rec = { t0, end: Infinity, last: t, n: spray.n }; this.clearHits(); }
      r.last = t; r.n = spray.n;
      this.U.uHeat.value = spray.heat;
      this.U.uHalf.value = spray.half; this.U.uRange.value = spray.range; this.U.uRb.value = spray.rb;
      // the channel's end isn't set on its first tick (it reads as the room's origin): never past the sim's range
      this.trail.record(t, { x: spray.x, z: spray.z, ang: spray.ang, reach: Math.min(spray.reach, spray.range) });
      // each slot keeps the last place it was hit and when its body left the stream, so the water already thrown off
      // it flies out its life
      if (this.hits && this.hitEnd) {
        const hv = this.hits.value, he = this.hitEnd.value;
        for (let k = 0; k < SPLASH_SLOTS; k++) {
          if (spray.hits[k * 4 + 3] > 0) { hv[k].fromArray(spray.hits, k * 4); he[k] = 1e9; } else if (hv[k].w > 0 && he[k] >= 1e9) he[k] = t - r.t0;
        }
      }
    } else if (r && r.end === Infinity) r.end = r.last;
    if (r && t > r.end + PHASE.linger + 0.2) { r = this.rec = null; }
    this.group.visible = !!r;
    if (!r) return;
    const n = r.n;
    this.trail.fill(t);
    this.U.uTime.value = t - r.t0; this.U.uEnd.value = r.end === Infinity ? 1e9 : r.end - r.t0;
    // the body swells over the channel's first second, and once it stops, fades as its tail runs out after the head
    this.body.uGrow.value = Math.min(1, (t - r.t0) / 1.0);
    // the release erodes outward in the body's shader; this only cleans up after it
    this.body.uOn.value = r.end === Infinity ? 1 : Math.max(0, 1 - Math.max(0, t - r.end - 0.8) / 0.3);
    if (this.sheet) this.sheet.uOn.value = r.end === Infinity ? 1 : Math.max(0, 1 - Math.max(0, t - r.end - waterTravel()) / 0.2);
    const look = this.element === 'fire' ? sprayLook() : 'flip', gas = look !== 'flip';
    this.gas.mesh.visible = gas;
    for (const b of this.flip) b.mesh.visible = look !== 'gas';
    // a long overlap (the user on the first mix: "the transition is too jarring"): the puffs come in from near the
    // hands while the gas thins out over the middle
    this.puffs.u.uPuffFrom.value = look === 'mix' ? MIX_AT - 0.3 : -1;
    this.gas.u.uGasTo.value = look === 'mix' ? MIX_AT : 9;
    if (gas) {
      const A = this.trail.at(t);
      this.gas.place(A.x, A.z, Math.max(A.reach, this.U.uRange.value as number), groundY);
      this.gas.u.uTravel.value = RATE.puffLife; this.gas.u.uOn.value = this.body.uOn.value;
    }
    this.U.uN.value = n; this.U.uHot.value = hotOf(n); this.U.uCore.value = 0.34 + 0.02 * n; this.U.uNoz.value.w = groundY;
    // the nozzle: the caster's hands as drawn (the casting pose moves them), as far forward and as high as they are now;
    // NOZZLE without a model
    const at0 = this.trail.at(t), noz = this.U.uNoz.value;
    if (hand) {
      const fwd = (hand[0] - at0.x) * Math.cos(at0.ang) + (hand[2] - at0.z) * Math.sin(at0.ang);
      noz.x = Math.min(1.1, Math.max(0.15, fwd)); noz.y = Math.min(1.9, Math.max(0.5, hand[1] - groundY));
    } else { noz.x = NOZZLE.forward; noz.y = NOZZLE.height; }
    this.F.uNozF.value = noz.x + 0.6;
    for (const l of this.layers) { l.b.u.uRate.value = l.rate(n) * (l.dens ? l.dens.v : 1); l.b.u.uLife.value = l.life(n); }
    for (const h of this.byHeat) h.b.u.uRate.value *= h.k(this.U.uHeat.value as number);
    // phases (phase.ts): the stream's light grows in 0.15 s and goes out in 0.3 s; the smoke and ash linger after (6 s)
    const ph = phaseOf(t, r.t0, r.end, PHASE), now = this.trail.at(t), on = Math.min(ph.on, Math.min(1, (t - r.t0) / 0.15));
    // the light on the floor runs out with the flames (full length in about 0.45 s), not ahead of them
    const grown = Math.min(1, (t - r.t0) / 0.45);
    this.F.uFan.value.set(now.x, now.z, now.ang, NOZZLE.forward + (now.reach - NOZZLE.forward) * grown); this.F.uFanOn.value = on * (0.75 + 0.07 * n); this.F.uClock.value = t;
    this.fan.heightAt = () => groundY;
    this.fan.cover({ x0: now.x - now.reach - 3, z0: now.z - now.reach - 3, x1: now.x + now.reach + 3, z1: now.z + now.reach + 3 });
    // light: the staff's flare and the stream, brighter with more runes, only while it's running
    if (lights && t <= r.end && this.element !== 'water') {
      const A = now, cs = Math.cos(A.ang), sn = Math.sin(A.ang), on2 = Math.min(1, (t - r.t0) / 0.12);
      const nf = this.U.uNoz.value.x, at = (f: number) => nf + f * Math.max(0, A.reach - nf);
      const flick = 0.85 + 0.15 * Math.sin(t * 23) * Math.sin(t * 7.3);
      const cold = this.element === 'cold', steam = this.element === 'steam', k = cold ? 0.45 : steam ? 0.1 + 0.3 * (this.U.uHeat.value as number) : 1;
      lights.add(A.x + cs * at(0.1), groundY + NOZZLE.height, A.z + sn * at(0.1), cold ? 0xd8f4ff : steam ? 0xffc8a0 : 0xffc070, (2.2 + 0.5 * n) * on2 * flick * k, 5 + n);
      // steam carries heat, not flame: only the warmth at the hands
      if (!steam) lights.add(A.x + cs * at(0.6), groundY + 1.1, A.z + sn * at(0.6), cold ? 0x8fd4ff : 0xff7a2a, (3.4 + 1.0 * n) * on2 * flick * k, 6 + 1.5 * n);
    }
  }

  dispose(): void { for (const l of this.layers) l.b.dispose(); this.body.dispose(); this.sheet?.dispose(); this.gas.dispose(); this.fan.dispose(); }
}
