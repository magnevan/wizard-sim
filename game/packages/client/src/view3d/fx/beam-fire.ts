/**
 * Fire carried on Arcane's beam (Arcane + Fire, round combo-3): a fire beam, not an Arcane beam with fire on it. Concept
 * docs/reference/spell-concepts/beams/beam-fire-1.jpg, ideas 1 and 3: a welding jet of flame with Arcane's pulses kept as
 * white-hot surges. Take 2 after the user's notes on the first draft ("both the initial launch and hit look very
 * uninspired. The flame ray looks too 2d and it's a bit too wide"): Fire's painted burn-out flames round the jet in world
 * space, a launch burst, a splash on hit, dark smoke.
 *
 * The model for the other carried elements (beam-steam.ts, beam-water.ts, beam-cold.ts, beam-lightning.ts): a BeamLookDef
 * with its colours (pal), its own line shader (LINE_HEAD + look()) and its parts.
 */
import * as THREE from 'three';
import { LINE_HEAD, PART_HEAD, type BeamFrame, type BeamLookDef, type BeamParts, type BeamPartsCtx } from './beam-core';
import { FIRE_TEX, SHEET_GLSL } from './fire-sheets';
import { ParticleBatch, streamMotion } from './particles';

// ---- the line -----------------------------------------------------------------------------------------------------

/**
 * A welding jet of flame on the line, the Arcane pulses kept as white-hot surges; turbulent flames racing along it and
 * peeling off its sides, widening and reddening toward the far end (Fire's card: white-yellow at the source through
 * orange to deep red going out, never drifting); dark soot shed off the flames' outside, thickest far out and at the hit;
 * once it stops, the parting band of the Arcane beam is the soot going up.
 */
const LINE = /* glsl */ `${LINE_HEAD}
vec4 look(float along, float across, float len) {
  BeamT T = beamTerms(along, across, len);
  float side = T.side;
  // Fire carried on the beam (combo-3, concept beam-fire-1, ideas 1 and 3): a welding jet of flame on the line, the
  // Arcane pulses kept as white-hot surges; turbulent flames racing along it and peeling off its sides, widening and
  // reddening toward the far end (Fire's card: white-yellow at the source through orange to deep red going out, never
  // drifting); dark soot shed off the flames' outside, thickest far out and at the hit; once it stops, the parting
  // band of the Arcane beam is the soot going up.
  float t01 = clamp(along / max(len, 0.5), 0.0, 1.0);
  float hitZ = exp(-(along - len) * (along - len) / 0.35) * uHitL;
  float fw = (uBody * uWide * (1.4 + 2.0 * t01 + 0.8 * T.bulge + 1.6 * hitZ) + 0.04) * (1.0 + 0.8 * uAfter);
  // licks: noise stretched along the jet and racing down it, so the flames tear into tongues trailing back off the sides
  vec3 fq = vec3(along * 0.9 - uClock * 11.0, side * 4.5 - uClock * 1.5, uClock * 2.4 + sign(across) * 5.0);
  float fn = fbm3(fq), fn2 = fbm3(fq * 2.4 + vec3(7.0, 2.0, uClock * 3.0));
  float fenv = exp(-(side * side) / (fw * fw) * 1.1);
  // the noise eats into the envelope (ragged edges, holes far out), so flames read as shapes, never one smooth glow
  float heat = (fenv * (1.15 - 0.35 * t01) + ((fn - 0.5) * 1.7 + (fn2 - 0.5) * 0.9) * smoothstep(0.02, 0.35, fenv)) * T.ends;
  float flame = smoothstep(0.48, 0.56, heat) * uOnL;
  // hollow, bright-edged flames: a bright band just inside each flame's edge
  float rim = flame - smoothstep(0.56, 0.72, heat) * uOnL;
  float inner = exp(-(side * side) / (fw * fw * 0.18));
  // hot where the flame is thick and near the staff, cooling outward and along; colours kept near 1 so orange and red
  // hold on pale stone instead of washing to white
  float temp = clamp((heat - 0.5) * 1.1 * (1.0 - 0.45 * t01) + 0.1 * T.bulge + 0.35 * T.pulse * inner, 0.0, 1.0);
  vec3 red = vec3(0.62, 0.05, 0.02), orange = vec3(1.55, 0.4, 0.05), yellow = vec3(2.1, 1.25, 0.28), white = vec3(2.6, 2.2, 1.3);
  vec3 ramp = mix(mix(red, orange, smoothstep(0.0, 0.35, temp)), mix(yellow, white, smoothstep(0.75, 1.0, temp)), smoothstep(0.35, 0.75, temp));
  // each flame's edge goes to a dark red, the contrast the pale stone needs (as Arcane's dark violet rim)
  ramp = mix(vec3(0.3, 0.025, 0.01), ramp, smoothstep(0.49, 0.6, heat));
  float sw = fw * 1.8 + 0.1;
  vec3 sq2 = vec3(along * 0.9 - uClock * 3.5, side * 1.7 - uClock * 0.8, uClock * 0.6 + 7.0);
  float sootF = smoothstep(0.44, 0.66, fbm3(sq2)) * exp(-(side * side) / (sw * sw)) * smoothstep(len + 0.6, len - 0.9, along) * smoothstep(0.0, 0.5, along) * (0.8 * smoothstep(0.1, 0.9, t01) + 0.4 * hitZ);
  float soot = clamp(sootF * uOnL + T.smoke * 0.9, 0.0, 1.0) * (1.0 - flame);
  vec3 cF = ramp * flame * (0.85 + 0.3 * rim) + white * T.core * 0.7 + orange * T.body * 0.25 + yellow * T.pulseCloud * 0.7 + orange * T.hitCloud * 0.6
          + orange * fenv * 0.12 * uOnL * T.ends;
  cF = mix(cF, vec3(0.05, 0.035, 0.03), soot);
  float aF = clamp(flame * 0.95 + T.body * 0.4 + soot * 0.8 + T.pulseCloud * 0.2 + T.hitCloud * 0.4 + fenv * 0.08 * uOnL * T.ends, 0.0, 0.96);
  return vec4(cF, aF);
}`;

// ---- Fire's parts (combo-3, the user on the first draft: "both the initial launch and hit look very uninspired. The
// flame ray looks too 2d and it's a bit too wide") --------------------------------------------------------------------

/**
 * Flames round the jet: Fire's painted burn-out puffs born all round the beam's axis (above and below it too, so the
 * jet has depth, not one camera-facing band), carried on along it, swelling, turning and rising as they burn out;
 * more and larger toward the far end. Born where the beam was, so a sweep leaves them behind.
 */
const FLAME = streamMotion(/* glsl */ `${PART_HEAD}
uniform float uFlameW;
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  float L = abs(A.w) - uLev.x;
  if (L < 0.4) return P0();
  float u0 = rnd(k, 31.0), s = 1.0 - pow(1.0 - age, 2.0);
  float d = min(uLev.x + 0.1 + u0 * (L - 0.1) + s * 0.6, abs(A.w) + 0.1);
  vec2 dir = vec2(cos(A.z), sin(A.z)), nn = vec2(-dir.y, dir.x);
  float th = rnd(k, 32.0) * 6.2832, r = (0.05 + 0.12 * u0) * uFlameW * (0.4 + age);
  Particle p = P0(); p.alive = true;
  p.pos = beamPt(A, d) + vec3(nn.x, 0.0, nn.y) * cos(th) * r + vec3(0.0, sin(th) * r * 0.8 + age * age * 0.9, 0.0);
  p.size = (0.1 + 0.14 * u0) * uFlameW * (0.6 + 0.9 * s);
  p.rot = rnd(k, 33.0) * 6.2832 + age * (rnd(k, 34.0) > 0.5 ? 1.2 : -1.2);
  p.col = vec4(age, 1.0, 0.0, 1.0);
  p.data = vec4(rnd(k, 35.0), rnd(k, 36.0), 0.0, 0.0);
  return p;
}`);

/**
 * The splash where it hits: flames thrown back off what stopped the beam in a wide fan (spreading over the body or the
 * wall, never a stamp on it), slowing, swelling and rising.
 */
const FLAME_HIT = streamMotion(/* glsl */ `${PART_HEAD}
uniform float uFlameW;
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  if (A.w <= 0.0 || ts < 0.05) return P0();
  float back = A.z + 3.14159265 + (rnd(k, 41.0) * 2.0 - 1.0) * 1.9;
  float v = 1.2 + rnd(k, 42.0) * 2.4, s = 1.0 - pow(1.0 - age, 2.2);
  Particle p = P0(); p.alive = true;
  p.pos = beamPt(A, A.w - 0.15) + vec3(cos(back), 0.0, sin(back)) * v * s * 0.35 + vec3(0.0, (rnd(k, 43.0) - 0.3) * 0.8 * s + age * age * 0.7, 0.0);
  p.pos.y = max(p.pos.y, uLev.z + 0.15);
  p.size = (0.12 + 0.12 * rnd(k, 44.0)) * (0.6 + 1.0 * s) * uFlameW;
  p.rot = rnd(k, 45.0) * 6.2832 + age * (rnd(k, 46.0) > 0.5 ? 1.5 : -1.5);
  p.col = vec4(age, 1.0, 0.0, 1.0);
  p.data = vec4(rnd(k, 47.0), rnd(k, 48.0), 0.0, 0.0);
  return p;
}`);

/**
 * The launch: in the first 0.22 s a cone of flame bursting out of the staff, thrown hard and slowed by drag; after it,
 * now and then a small flame licking off the staff while the jet runs.
 */
const FLAME_LAUNCH = streamMotion(/* glsl */ `${PART_HEAD}
uniform float uFlameW;
Particle particle(float k, float age, float ts) {
  float burst = step(ts, 0.22);
  if (burst < 0.5 && rnd(k, 51.0) > 0.15) return P0();
  vec4 A = aimAt(uTime - ts);
  float a = A.z + (rnd(k, 52.0) * 2.0 - 1.0) * mix(0.5, 1.15, burst), el = (rnd(k, 53.0) - 0.3) * mix(0.5, 1.1, burst);
  float v = mix(0.8 + 1.2 * rnd(k, 54.0), 2.2 + 3.2 * rnd(k, 54.0), burst), s = 1.0 - pow(1.0 - age, 2.6);
  Particle p = P0(); p.alive = true;
  p.pos = beamPt(A, uLev.x) + vec3(cos(a), el, sin(a)) * v * s * 0.5 + vec3(0.0, age * age * 0.8, 0.0);
  p.size = mix(0.1, 0.2, burst) * (0.5 + 1.1 * s) * uFlameW;
  p.rot = rnd(k, 55.0) * 6.2832 + age * (rnd(k, 56.0) > 0.5 ? 1.5 : -1.5);
  p.col = vec4(age, 1.0, 0.0, 1.0);
  p.data = vec4(rnd(k, 57.0), rnd(k, 58.0), 0.0, 0.0);
  return p;
}`);

/** Dark smoke rising off the far half of the jet and off the hit, slow, swelling, the contrast the flames sit against. */
const FLAME_SMOKE = streamMotion(/* glsl */ `${PART_HEAD}
uniform float uFlameW;
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  float L = abs(A.w) - uLev.x;
  if (L < 0.8) return P0();
  float u0 = 0.45 + 0.6 * rnd(k, 61.0), d = uLev.x + min(u0, 1.0) * L;
  vec2 dir = vec2(cos(A.z), sin(A.z)), nn = vec2(-dir.y, dir.x);
  float sd = (rnd(k, 62.0) * 2.0 - 1.0) * 0.25 * uFlameW;
  Particle p = P0(); p.alive = true;
  p.pos = beamPt(A, d) + vec3(nn.x, 0.0, nn.y) * sd * (1.0 + 2.0 * age) + vec3(0.0, 0.25 + age * 1.6 + age * age * 0.6, 0.0);
  p.size = (0.3 + 0.25 * rnd(k, 63.0)) * (0.6 + 1.6 * age) * uFlameW;
  p.rot = rnd(k, 64.0) * 6.2832 + age * 0.6;
  p.col = vec4(age, 0.0, 0.0, smoothstep(0.0, 0.15, age) * (1.0 - smoothstep(0.55, 1.0, age)));
  p.data = vec4(rnd(k, 65.0), rnd(k, 66.0), 0.0, 0.0);
  return p;
}`);

/** A flame: one of Fire's three painted burn-out flipbooks (fire-burn.png) as the spray draws them, covering. */
const LOOK_FLAME = /* glsl */ `
uniform sampler2D uSheet;
${SHEET_GLSL}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float age = col.x;
  vec2 q = uv * 0.5 + 0.5; if (data.y > 0.5) q.x = 1.0 - q.x;
  // from a little into the burn-out: its first frames are a small ring, which at this size strings the jet with beads
  vec3 t = flipbook(uSheet, q, floor(data.x * 3.0), 0.2 + 0.8 * age, 8.0, 3.0).rgb;
  float lum = max(t.r, max(t.g, t.b)), m = smoothstep(0.03, 0.3, lum);
  vec3 c = t * mix(vec3(2.0, 1.7, 1.3), vec3(1.1), age);
  float cover = m * smoothstep(0.0, 0.05, age) * (1.0 - smoothstep(0.65, 1.0, age)) * 0.78;
  return vec4(c * cover, cover);
}`;

/** The smoke: Fire's smoke flipbook, near black. */
const LOOK_FLAME_SMOKE = /* glsl */ `
uniform sampler2D uSheet;
${SHEET_GLSL}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  vec2 q = uv * 0.5 + 0.5; if (data.y > 0.5) q.x = 1.0 - q.x;
  float lum = flipbook(uSheet, q, 0.0, col.x, 4.0, 1.0).r, m = smoothstep(0.03, 0.7, lum);
  vec3 c = mix(vec3(0.01, 0.008, 0.008), vec3(0.05, 0.04, 0.035), smoothstep(0.4, 0.95, lum));
  float a = m * 0.38 * col.w;
  return vec4(c * a, a);
}`;

/** Fire's layers: births a second at n runes and life (s). */
const FLAME_RATE = {
  flame: (n: number) => 60 + 14 * n, flameLife: 0.4,
  hit: (n: number) => 26 + 4 * n, hitLife: 0.5,
  launch: 170, launchLife: 0.5,
  smoke: (n: number) => 12 + 3 * n, smokeLife: 1.5,
};

class FireParts implements BeamParts {
  readonly group = new THREE.Group();
  private flames: ParticleBatch;
  private flameHit: ParticleBatch;
  private flameLaunch: ParticleBatch;
  private flameSmoke: ParticleBatch;
  private FW = { uFlameW: { value: 1 } };

  constructor(ctx: BeamPartsCtx) {
    const batch = (motion: string, look: string, rate: number, life: number, order: number, sheet: THREE.Texture | null, sd: number) => {
      const b = new ParticleBatch({ motion, look, cap: Math.ceil(rate * life) + 2, order, soft: 0.3, uniforms: { ...ctx.U, ...this.FW, uRate: { value: 1 }, uLife: { value: life }, uSheet: { value: sheet } } });
      b.u.uSeed.value = ctx.seed + sd;
      this.group.add(b.mesh);
      return b;
    };
    this.flameSmoke = batch(FLAME_SMOKE, LOOK_FLAME_SMOKE, FLAME_RATE.smoke(5), FLAME_RATE.smokeLife, 2, FIRE_TEX.smokeburn, 1);
    this.flames = batch(FLAME, LOOK_FLAME, FLAME_RATE.flame(5), FLAME_RATE.flameLife, 3, FIRE_TEX.burn, 2);
    this.flameHit = batch(FLAME_HIT, LOOK_FLAME, FLAME_RATE.hit(5), FLAME_RATE.hitLife, 4, FIRE_TEX.burn, 3);
    this.flameLaunch = batch(FLAME_LAUNCH, LOOK_FLAME, FLAME_RATE.launch, FLAME_RATE.launchLife, 4, FIRE_TEX.burn, 4);
  }

  update(f: BeamFrame): void {
    const n = f.n;
    this.FW.uFlameW.value = 0.8 + 0.1 * n;
    this.flames.u.uRate.value = FLAME_RATE.flame(n); this.flameHit.u.uRate.value = f.hit ? FLAME_RATE.hit(n) : 1e-3;
    this.flameLaunch.u.uRate.value = FLAME_RATE.launch; this.flameSmoke.u.uRate.value = FLAME_RATE.smoke(n);
  }

  dispose(): void { this.flames.dispose(); this.flameHit.dispose(); this.flameLaunch.dispose(); this.flameSmoke.dispose(); }
}

export const FIRE_BEAM: BeamLookDef = {
  name: 'fire',
  built: true,
  // Fire's card: white-yellow through orange to deep red, near-black soot; embers rise and live longer
  pal: {
    spH: [4.4, 2.9, 0.9], spC: [1.5, 0.22, 0.04],
    fl: [[0.22, 0.04, 0.02], [2.2, 0.55, 0.08], [3.6, 2.0, 0.5], [5.0, 4.5, 2.8], [1.4, 0.35, 0.05]],
    floor: [1.2, 0.38, 0.06], star: 0, grav: -0.8, shedLife: 0.9, shedK: 1.6, light: [0xffc070, 0xff7a2a], launch: 0.5,
  },
  line: LINE,
  parts: (ctx) => new FireParts(ctx),
};
