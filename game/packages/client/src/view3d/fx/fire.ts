/**
 * What a Fire, Frost, Water, Scalding or Healing spray has besides its flames, mist, water or steam (those are the live fluid's:
 * fluid-casts.ts): the light it throws, its warm, cold, wet or golden fan on the floor (Life's light is life.ts's), and the bits that fly off it (ash,
 * ice glints and snowflakes, scalding drops). The floor it burns is fire-floor.ts.
 *
 * The fan is the sim's: every particle follows the aim it left the staff with (AimTrail, so a sweep bends like a hose),
 * inside the sim's half-angle and out to where the channel stops (a wall cuts it short).
 *
 * Everything is a pure function of the clock, the sim's state and seeds.
 */
import * as THREE from 'three';
import { phaseOf } from './phase';
import { AIM_GLSL, AimTrail } from './aim-trail';
import { thinned, type SprayIn } from './from-sim';
import { GroundDecal } from './decal';
import { ParticleBatch, streamMotion } from './particles';
import type { SpellLights } from './lights';

/** How the spray sits on the caster: forward offset of the staff's tip from the middle, its height, the far end's height (u). */
export const NOZZLE = { forward: 0.55, height: 1.3, endHeight: 0.6 };

const SPRAY_HEAD = /* glsl */ `
${AIM_GLSL}
uniform float uHalf, uRange, uRb;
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
`;

/** Each layer's births a second and life (s) at n runes. */
const RATE = {
  ember: (n: number) => (24 + 6 * n) * (n >= 5 ? 1.6 : 1), emberLife: 1.1,
  drift: (n: number) => 7 + 2 * n, driftLife: 3.2,
};

/** Bits thrown out along the stream and a little past its end, up and then falling: ice glints, scalding drops, embers. */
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
 * Flakes of ash (or snow) that stay in the air after the spray. Each rides out from the hand with the flames, breaks free
 * near the bulb, is lifted a little on the heat, then settles slowly, fluttering side to side and tumbling (it catches the light as it turns), cooling to dark ash.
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

// ---- looks -------------------------------------------------------------------------------------------------------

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

/** A droplet thrown off the stream: a crisp bounded drop with a small reflected glint, not a glowing mote. */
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
uniform vec4 uFan; uniform float uHalf, uFanOn, uClock, uNozF, uRange, uRb, uCool, uWater, uSteam, uHeal, uHeat;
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
  float w0 = dropW(clamp(along, 0.0, uRange)), w = w0 + 0.15 * max(along, 0.0);
  float side = (1.0 - smoothstep(w * 0.8, w * 1.25 + 0.3, across)) * step(-0.5, along), end = 1.0 - smoothstep(uFan.w - 0.2, uFan.w + 1.6, r);
  float n = fbm3(vec3(wp.xz * 1.1 - dir * uClock * 3.0, uClock * 0.7));
  float fan = side * end * smoothstep(0.2, 1.0, r) * (0.7 + 0.3 * n);
  float pool = exp(-dot(wp.xz - uFan.xy - dir * uNozF, wp.xz - uFan.xy - dir * uNozF) / 7.0);
  // a pool round the caster and the fan, spilling past the flames
  float k = (fan * 1.15 + pool * 1.0) * uFanOn;
  // (no soot: a blotch of char under the far end, following the aim, gives away the spell's shape)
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
  // (the Healing spray's: an amber shade, darker than pale stone since gold light doesn't show on it, kept closer
  // to the sim's edge than the others' light and strongest there, since the stream itself is thinner than what it heals)
  if (uHeal > 0.5) {
    float edge = (1.0 - smoothstep(w0 * 0.92, w0 * 1.08 + 0.12, across)) * step(0.0, along) * (1.0 - smoothstep(uFan.w - 0.1, uFan.w + 0.25, r)) * smoothstep(0.3, 1.2, r);
    float h = edge * (0.55 + 0.45 * smoothstep(w0 * 0.4, w0, across)) * (0.8 + 0.2 * n) * uFanOn;
    return vec4(vec3(0.46, 0.23, 0.0) * h * 0.72, clamp(h * 0.72, 0.0, 0.8));
  }
  return vec4(c * k * 0.35, clamp(k * 0.12, 0.0, 0.95));
}`;

/** The spray's phases (phase.ts): its light goes out in 0.3 s; the ash lingers 6 s. */
const PHASE = { fall: 0.3, linger: 6.0 };

export class FireSpray {
  readonly group = new THREE.Group();
  private trail = new AimTrail();
  /** The channel as seen: its start and (once it stopped) its end, on the effect clock; null when nothing is drawn. */
  private rec: { t0: number; end: number; last: number; n: number } | null = null;
  private U = {
    uTime: { value: 0 }, uEnd: { value: 1e9 }, uHalf: { value: 0.5 },
    uNoz: { value: new THREE.Vector4(NOZZLE.forward, NOZZLE.height, NOZZLE.endHeight, 0) }, uAim: this.trail.uniform,
    uRange: { value: 7.5 }, uRb: { value: 1.8 },
    /** Fire's share of the Fire and Water runes (SprayIn.heat): the Scalding spray's mix. */
    uHeat: { value: 0.5 },
  };
  /** `by`: how much of a layer there is at a given uHeat, at most 1 (the buffers are sized for the rate). */
  private layers: { b: ParticleBatch; rate: (n: number) => number; life: number; by: ((heat: number) => number) | null }[] = [];
  /** The warm pool and fan on the floor (FAN). */
  readonly fan: GroundDecal;
  private F = { uFan: { value: new THREE.Vector4() }, uFanOn: { value: 0 }, uClock: { value: 0 }, uNozF: { value: NOZZLE.forward + 0.6 }, uCool: { value: 0 }, uWater: { value: 0 }, uSteam: { value: 0 }, uHeal: { value: 0 } };

  /** `element`: Fire's (ash), Cold's (ice glints and snowflakes), Water's and Life's (nothing in the air) or Steam's (scalding drops, and embers with much Fire in it). */
  constructor(seed: number, readonly element: 'fire' | 'cold' | 'water' | 'steam' | 'life' = 'fire') {
    const cold = element === 'cold', water = element === 'water', steam = element === 'steam';
    /** The parts' names (?fxoff=, the Studio's layers), under the group's own name in Spells3D. */
    const P = element === 'fire' ? 'spray' : `spray.${element}`;
    this.F.uCool.value = cold ? 1 : 0; this.F.uWater.value = water ? 1 : 0; this.F.uSteam.value = steam ? 1 : 0; this.F.uHeal.value = element === 'life' ? 1 : 0;
    const add = (name: string, motion: string, look: string, rate: (n: number) => number, life: number, seedOf: number, by: ((heat: number) => number) | null = null): void => {
      const b = new ParticleBatch({ motion, look, cap: Math.ceil(rate(5) * life) + 2, order: 5, uniforms: { ...this.U, uRate: { value: 1 }, uLife: { value: 1 } } });
      b.u.uSeed.value = seed + seedOf * 101;
      b.mesh.name = `${P}.${name}`;
      this.layers.push({ b, rate, life, by });
      this.group.add(b.mesh);
    };
    if (cold) add('embers', EMBER, LOOK_GLINT, RATE.ember, RATE.emberLife, 5);
    if (steam) {
      // scalding droplets thrown off the stream, and with more Fire in it a few embers riding it (concept steam-spray-1, panel 6): none at an even mix or wetter
      add('beads', EMBER, LOOK_BEAD, (n) => 1.8 * (8 + 3 * n), RATE.emberLife, 5, (h) => 1 - h);
      add('embers', EMBER, LOOK_EMBER, (n) => 14 + 4 * n, RATE.emberLife, 13, (h) => Math.max(0, (h - 0.5) * 2));
    }
    if (cold || element === 'fire') add('drift', DRIFT, cold ? LOOK_FLAKE_COLD : LOOK_DRIFT, RATE.drift, RATE.driftLife, 9);
    this.fan = new GroundDecal({ look: FAN, uniforms: { ...this.F, uHalf: this.U.uHalf, uRange: this.U.uRange, uRb: this.U.uRb, uHeat: this.U.uHeat } });
    this.fan.mesh.name = `${P}.fan`;
    this.group.add(this.fan.mesh);
  }

  /** SprayIn.fed, as last seen. */
  private fed = 1;

  /** Forget the channel being drawn (a lab running its cast again from the start: the next one starts on the same tick). */
  reset(): void { this.rec = null; this.trail.clear(); }

  /** Particles drawn at most, all layers (the batches' caps). */
  get cap(): number { return this.layers.reduce((s, l) => s + l.b.spec.cap, 0); }

  /**
   * One frame at time t (seconds, the effect clock): `spray` is this seat's spray from the sim (from-sim.ts sprays()),
   * or null when it isn't channelling. The floor's height under the caster is `groundY`.
   */
  update(t: number, spray: SprayIn | null, groundY: number, lights: SpellLights | null, hand: [number, number, number] | null = null, fixture = false): void {
    let r = this.rec;
    if (r && t < r.t0) { r = this.rec = null; this.trail.clear(); }
    if (spray) {
      const t0 = t - spray.age;
      if (!r || r.end < t || Math.abs(r.t0 - t0) > 0.05) r = this.rec = { t0, end: Infinity, last: t, n: spray.n };
      r.last = t; r.n = spray.n;
      this.U.uHeat.value = spray.heat;
      const { half, range, rb } = thinned(spray);
      this.fed = spray.fed ?? 1;
      this.U.uHalf.value = half; this.U.uRange.value = range; this.U.uRb.value = rb;
      // the channel's end isn't set on its first tick (it reads as the room's origin): never past the sim's range
      this.trail.record(t, { x: spray.x, z: spray.z, ang: spray.ang, reach: Math.min(spray.reach * (range / spray.range), range) });
    } else if (r && r.end === Infinity) r.end = r.last;
    if (r && t > r.end + PHASE.linger + 0.2) { r = this.rec = null; }
    this.group.visible = !!r;
    if (!r) return;
    const n = r.n;
    this.trail.fill(t);
    this.U.uTime.value = t - r.t0; this.U.uEnd.value = r.end === Infinity ? 1e9 : r.end - r.t0;
    this.U.uNoz.value.w = groundY;
    // the nozzle: the caster's hands as drawn (the casting pose moves them), as far forward and as high as they are now;
    // NOZZLE without a model
    const at0 = this.trail.at(t), noz = this.U.uNoz.value;
    if (hand) {
      const fwd = (hand[0] - at0.x) * Math.cos(at0.ang) + (hand[2] - at0.z) * Math.sin(at0.ang);
      noz.x = fixture ? fwd : Math.min(1.1, Math.max(0.15, fwd));
      noz.y = fixture ? hand[1] - groundY : Math.min(1.9, Math.max(0.5, hand[1] - groundY));
    } else { noz.x = NOZZLE.forward; noz.y = NOZZLE.height; }
    this.F.uNozF.value = noz.x + 0.6;
    for (const l of this.layers) { l.b.u.uRate.value = l.rate(n) * (0.06 + 0.94 * this.fed ** 1.5) * (l.by?.(this.U.uHeat.value) ?? 1); l.b.u.uLife.value = l.life; }
    // phases (phase.ts): the stream's light grows in 0.15 s and goes out in 0.3 s; the ash lingers after (6 s)
    const ph = phaseOf(t, r.t0, r.end, PHASE), now = this.trail.at(t), on = Math.min(ph.on, Math.min(1, (t - r.t0) / 0.15));
    // the light on the floor runs out with the flames (full length in about 0.45 s), not ahead of them
    const grown = Math.min(1, (t - r.t0) / 0.45);
    this.F.uFan.value.set(now.x, now.z, now.ang, NOZZLE.forward + (now.reach - NOZZLE.forward) * grown); this.F.uFanOn.value = on * (0.75 + 0.07 * n); this.F.uClock.value = t;
    this.fan.heightAt = () => groundY;
    this.fan.cover({ x0: now.x - now.reach - 3, z0: now.z - now.reach - 3, x1: now.x + now.reach + 3, z1: now.z + now.reach + 3 });
    // light: the staff's flare and the stream, brighter with more runes, only while it's running
    if (lights && t <= r.end && this.element !== 'water' && this.element !== 'life') {
      const A = now, cs = Math.cos(A.ang), sn = Math.sin(A.ang), on2 = Math.min(1, (t - r.t0) / 0.12);
      const nf = this.U.uNoz.value.x, at = (f: number) => nf + f * Math.max(0, A.reach - nf);
      const flick = (0.85 + 0.15 * Math.sin(t * 23) * Math.sin(t * 7.3)) * (0.3 + 0.7 * this.fed);
      const cold = this.element === 'cold', steam = this.element === 'steam', k = cold ? 0.45 : steam ? 0.1 + 0.3 * (this.U.uHeat.value as number) : 1;
      lights.add(A.x + cs * at(0.1), groundY + NOZZLE.height, A.z + sn * at(0.1), cold ? 0xd8f4ff : steam ? 0xffc8a0 : 0xffc070, (2.2 + 0.5 * n) * on2 * flick * k, 5 + n);
      // steam carries heat, not flame: only the warmth at the hands
      if (!steam) lights.add(A.x + cs * at(0.6), groundY + 1.1, A.z + sn * at(0.6), cold ? 0x8fd4ff : 0xff7a2a, (3.4 + 1.0 * n) * on2 * flick * k, 6 + 1.5 * n);
    }
  }

  dispose(): void { for (const l of this.layers) l.b.dispose(); this.fan.dispose(); }
}
