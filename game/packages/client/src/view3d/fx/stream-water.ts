/**
 * The Shard stream carrying Water (stream-extra.ts; concept stream-extras-1.jpg, panel 4): the shards stay Ice's, and a
 * shard that strikes a body shoves it back (the push mod), so there the water lands as a heavy wet slap and is thrown on
 * past the body along the shard's heading. Drawn as the Water spray's own drops (fire.ts LOOK_BEAD: round, lit, wet;
 * kept in step with it by hand), never gas:
 *
 * - **The slap** (a body struck): a quick sheet of white water bursting off the struck side, flattening sideways round
 *   the body, and a fan of drops thrown on past it along the heading, arcing down under gravity and gone where they meet
 *   the floor (no sliding on, no swirl).
 * - **A ground landing**: a small wet splash, a few drops kicked up and on, nothing that reads as an area.
 * - **In flight**: a few drops shed off each shard, falling away behind it (a wet sheen on the shard is Ice's own).
 *
 * Everything is one particle batch whose particles are a pure function of the records (in uniforms) and the clock.
 * Knobs: 3d.stream.water.
 */
import * as THREE from 'three';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import { ParticleBatch } from './particles';
import { Slot as WaterSlot, drawWaterSplash } from './water';
import { knobUniforms } from './knobs3d';
import type { StreamExtra, StreamLand, StreamShard, StreamZap } from './stream-extra';

/** Records drawn at once: body hits, ground landings, shards in flight. */
const N_HIT = 16, N_GND = 16, N_FLY = 32;
/** Particles per record: a hit's sheet + drops, a ground splash's drops, a shard's shed drops. */
const P_HIT = 62, P_GND = 10, P_FLY = 4;
const CAP = N_HIT * P_HIT + N_GND * P_GND + N_FLY * P_FLY;
/** Water splashes (the slaps) drawn at once. */
const MAX_SPLASH = 8;

const K = knobUniforms('3d.stream.water', {
  uKSlap: [0.6, { min: 0, max: 2, help: 'the streaks of white water bursting off a struck body (size and brightness)' }],
  uKSplash: [0.7, { min: 0, max: 2, help: 'the Water splash (the nova\'s foam wall and beads) thrown forward round a struck body: its size, 0 none' }],
  uKQuick: [1.8, { min: 0.5, max: 4, help: 'how much faster than the nova the splash plays (it should be a brief crescent)' }],
  uKBeat: [0.25, { min: 0.05, max: 1, step: 0.01, help: 'seconds between splashes on one body at most (the stream hits many times a second)' }],
  uKDrops: [1, { min: 0, max: 2, help: 'how many drops a slap throws on past the body' }],
  uKThrow: [1, { min: 0.3, max: 2, help: 'how far the drops fly on past the body (their speed along the shard\'s heading)' }],
  uKGround: [0.5, { min: 0, max: 2, help: 'the small splash where a shard lands on the ground (0: none)' }],
  uKShed: [0, { min: 0, max: 2, help: 'drops shed off shards in flight (0: none; they scatter as dots over the floor)' }],
  uKDeep: [0.6, { min: 0, max: 1, help: 'how deep a teal the drops are (0: the Water spray\'s pale beads)' }],
});

const MOTION = /* glsl */ `
uniform float uTime;
uniform vec4 uHit[${N_HIT}];    // x, h, z, t0 (t0 < 0: empty)
uniform vec4 uHitD[${N_HIT}];   // dx, dz, runes, floor height
uniform vec4 uGnd[${N_GND}];    // x, floor, z, t0
uniform vec4 uGndD[${N_GND}];   // dx, dz, runes, 0
uniform vec4 uFly[${N_FLY}];    // x, h, z, age (< 0: empty)
uniform vec4 uFlyV[${N_FLY}];   // vx, vz, seed, floor
${K.glsl}
const float GRAV = 9.8;
Particle emitParticle(float slot, float back) {
  Particle o = P0();
  float t = uTime - back;
  if (slot < ${N_HIT * P_HIT}.0) {
    int j = int(floor(slot / ${P_HIT}.0)); float k = mod(slot, ${P_HIT}.0);
    vec4 H = uHit[j], D = uHitD[j];
    float a = t - H.w;
    if (H.w < 0.0 || a < 0.0) return o;
    vec2 d = vec2(D.x, D.y), nn = vec2(-d.y, d.x);
    float r = 0.32, n = D.z, seed = H.x * 13.1 + H.z * 7.7 + H.w * 3.3, g = D.w;
    // the contact: the struck side of the body, at the shard's height
    vec3 c = vec3(H.x - d.x * r, max(H.y, g + 0.3), H.z - d.y * r);
    if (k < 18.0) {
      // the slap: white water thrown off the struck side, sideways round the body and back a little, fast and short
      float T = 0.2 + 0.08 * rnd(k + seed, 1.0);
      if (a >= T || uKSlap <= 0.0) return o;
      float q = a / T, side = rnd(k + seed, 2.0) < 0.5 ? -1.0 : 1.0, sp = (2.2 + 2.0 * rnd(k + seed, 3.0)) * (0.8 + 0.1 * n);
      vec2 dir = normalize(nn * side * (0.6 + 0.8 * rnd(k + seed, 4.0)) - d * (0.15 + 0.5 * rnd(k + seed, 5.0)) + d * 0.6);
      float up = 0.6 + 1.6 * rnd(k + seed, 6.0), tt = a * (1.0 - 0.45 * q);
      o.pos = c + vec3(dir.x * sp, up, dir.y * sp) * tt - vec3(0.0, 0.5 * GRAV * a * a, 0.0);
      if (o.pos.y < g + 0.02) return o;
      o.alive = true;
      o.size = (0.07 + 0.06 * rnd(k + seed, 7.0)) * uKSlap * (1.0 - 0.3 * q) * (0.85 + 0.1 * n);
      o.stretch = 0.08;
      o.col = vec4(1.0, q, 0.0, (1.0 - q * q) * min(1.0, a / 0.02));
      return o;
    }
    // the drops thrown on past the body along the heading, arcing down, gone where they meet the floor
    float m = k - 18.0;
    if (m >= (6.0 + 2.0 * n) * uKDrops) return o;
    float ang = (rnd(m + seed, 10.0) * 2.0 - 1.0) * 0.5, sp = (2.4 + 3.2 * pow(rnd(m + seed, 11.0), 0.7)) * uKThrow * (0.85 + 0.08 * n);
    vec2 dir = d * cos(ang) + nn * sin(ang);
    float delay = 0.03 * rnd(m + seed, 12.0), b = a - delay;
    if (b < 0.0) return o;
    // from the far side of the body: the water goes on through, none of it hangs on the caster's side
    vec3 c2 = c + vec3(d.x * (2.0 * r + 0.1), 0.0, d.y * (2.0 * r + 0.1)) + vec3(nn * (rnd(m + seed, 13.0) - 0.5) * 0.4, (rnd(m + seed, 14.0) - 0.5) * 0.3).xzy;
    float up = 0.8 + 2.2 * rnd(m + seed, 15.0);
    o.pos = c2 + vec3(dir.x * sp * b, up * b - 0.5 * GRAV * b * b, dir.y * sp * b);
    if (o.pos.y < g + 0.02 || b > 1.2) return o;
    o.alive = true;
    o.size = 0.09 + 0.09 * pow(rnd(m + seed, 16.0), 2.0);
    o.stretch = 0.035;
    o.col = vec4(0.0, 0.0, 0.0, min(1.0, b / 0.03));
    return o;
  }
  slot -= ${N_HIT * P_HIT}.0;
  if (slot < ${N_GND * P_GND}.0) {
    int j = int(floor(slot / ${P_GND}.0)); float k = mod(slot, ${P_GND}.0);
    vec4 G = uGnd[j], D = uGndD[j];
    float a = t - G.w;
    if (G.w < 0.0 || a < 0.0 || k >= 6.0 + 4.0 * uKGround) return o;
    float seed = G.x * 11.3 + G.z * 5.9 + G.w * 2.1;
    vec2 d = vec2(D.x, D.y), nn = vec2(-d.y, d.x);
    float ang = (rnd(k + seed, 20.0) * 2.0 - 1.0) * 1.1, sp = (0.8 + 1.4 * rnd(k + seed, 21.0)) * uKGround;
    vec2 dir = d * cos(ang) + nn * sin(ang);
    float up = 1.0 + 1.6 * rnd(k + seed, 22.0);
    o.pos = vec3(G.x, G.y + 0.04, G.z) + vec3(dir.x * sp * a, up * a - 0.5 * GRAV * a * a, dir.y * sp * a);
    if (o.pos.y < G.y + 0.02 || a > 0.6) return o;
    o.alive = true;
    o.size = (0.04 + 0.04 * rnd(k + seed, 23.0)) * min(1.0, uKGround);
    o.stretch = 0.03;
    o.col = vec4(0.0, 0.0, 0.0, 0.9);
    return o;
  }
  slot -= ${N_GND * P_GND}.0;
  // in flight: drops shed off the shard every 0.07 s, falling away behind it (the shard flies near straight, so its past
  // is its position back along its velocity)
  int j = int(floor(slot / ${P_FLY}.0)); float k = mod(slot, ${P_FLY}.0);
  vec4 F = uFly[j], V = uFlyV[j];
  if (F.w < 0.0 || uKShed <= 0.0) return o;
  float per = 0.07, ph = fract(uTime / per + V.z), dt = (k + ph) * per + back;
  if (dt > F.w || rnd(floor(uTime / per - k) + V.z * 7.0, 30.0) > 0.6 * uKShed) return o;
  vec3 p = vec3(F.x - V.x * dt * 0.85, F.y - 0.5 * GRAV * dt * dt - 0.6 * dt, F.z - V.y * dt * 0.85);
  if (p.y < V.w + 0.02) return o;
  o.alive = true; o.pos = p;
  o.size = 0.035 + 0.02 * rnd(k + V.z, 31.0);
  o.stretch = 0.03;
  o.col = vec4(0.0, 0.0, 0.0, 0.85 * (1.0 - dt / ${(P_FLY * 0.07).toFixed(3)}));
  return o;
}`;

/** The Water spray's bead (fire.ts LOOK_BEAD), and the slap's white water (col.x = 1: soft-edged foam, clearing as it thins). */
const LOOK = /* glsl */ `
${K.glsl}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  if (col.x > 0.5) {
    // a streak of white water (stretched along its flight by the kit): a bright core, an aqua edge, a hard-ish rim
    float r = length(uv), q = col.y;
    float m = 1.0 - smoothstep(0.6, 0.9, r), core = exp(-r * r * 5.0);
    vec3 c = mix(vec3(0.3, 0.68, 0.85), vec3(1.5, 1.6, 1.65), clamp(core * (1.2 - q), 0.0, 1.0));
    float a = m * col.w * 0.95;
    return vec4(c * a, a);
  }
  uv /= 0.4;
  float r = length(uv);
  if (r > 1.2) return vec4(0.0);
  float aa = max(fwidth(r), 0.002);
  float mask = 1.0 - smoothstep(1.0 - aa, 1.0, r);
  vec2 g = uv - vec2(-0.25, 0.3);
  float glint = exp(-dot(g, g) * 65.0);
  // a deeper teal body than the spray's (one drop alone has to read on the pale paving), its glint the same
  vec3 c = mix(mix(vec3(0.5, 0.82, 0.95), vec3(0.16, 0.5, 0.66), uKDeep), vec3(1.5, 1.62, 1.68), glint);
  float alpha = mask * col.w * 0.95;
  return vec4(c * alpha, alpha);
}`;

export class StreamWater implements StreamExtra {
  readonly group = new THREE.Group();
  readonly after = 1.3;
  private batch: ParticleBatch;
  private U = {
    uTime: { value: 0 },
    uHit: { value: Array.from({ length: N_HIT }, () => new THREE.Vector4(0, 0, 0, -1)) },
    uHitD: { value: Array.from({ length: N_HIT }, () => new THREE.Vector4()) },
    uGnd: { value: Array.from({ length: N_GND }, () => new THREE.Vector4(0, 0, 0, -1)) },
    uGndD: { value: Array.from({ length: N_GND }, () => new THREE.Vector4()) },
    uFly: { value: Array.from({ length: N_FLY }, () => new THREE.Vector4(0, 0, 0, -1)) },
    uFlyV: { value: Array.from({ length: N_FLY }, () => new THREE.Vector4()) },
  };

  /** The Water nova's own splash (water.ts), one slot per slap drawn at once. */
  private slots: WaterSlot[] = [];

  constructor(readonly heightAt: HeightAt) {
    this.group.name = 'stream.water';
    this.batch = new ParticleBatch({ motion: MOTION, look: LOOK, cap: CAP, uniforms: { ...this.U, ...K.u }, order: 5, soft: 0.1 });
    this.batch.mesh.name = 'stream.water.drops';   // ?fxoff= (view3d/fx-off.ts)
    this.group.add(this.batch.mesh);
  }

  private slot(i: number): WaterSlot {
    while (this.slots.length <= i) {
      const s = new WaterSlot(977 + this.slots.length * 23, this.heightAt);
      s.group.name = 'stream.water.splash'; this.slots.push(s); this.group.add(s.group);
    }
    return this.slots[i];
  }

  /**
   * The slaps: Water's own splash (the nova's foam wall, its beads) small and thrown forward round the struck body's
   * feet, at most one per body each `beat` s (a steady stream's hits would otherwise pile splash on splash into a
   * fountain), newest first. No wet floor: it isn't an area, and a patch per hit would stamp the floor.
   */
  private slaps(t: number, lands: readonly StreamLand[], lights: SpellLights | null): void {
    const beat = K.k.uKBeat.v, seen = new Set<string>(), pick: StreamLand[] = [];
    for (const l of lands) {   // oldest first: the first hit of each beat on each body is the one that splashes
      if (l.hit < 0 || l.t > t) continue;
      const key = `${l.hit}:${Math.floor(l.t / beat)}`;
      if (seen.has(key)) continue;
      seen.add(key); pick.push(l);
    }
    let i = 0;
    for (let j = pick.length - 1; j >= 0 && i < MAX_SPLASH && K.k.uKSplash.v > 0; j--) {
      const l = pick[j], a = (t - l.t) * K.k.uKQuick.v;   // the nova's splash, played faster: a brief crescent, not a lingering wall
      if (a > 0.9) continue;
      const R = (0.75 + 0.12 * Math.min(l.n, 4)) * K.k.uKSplash.v, on = 0.35;
      const cx = l.x + l.dx * on, cz = l.z + l.dz * on, s = this.slot(i++);
      drawWaterSplash(s, {
        key: `sw:${l.hit}:${l.tick}`, a, clock: t, R, douse: false, cx, cy: cz, beadX: l.x, beadY: l.z, wetX: cx, wetY: cz,
        face: Math.atan2(l.dz, l.dx), half: 1.25, lead: 0.7, sheen: 0,
      }, this.heightAt, lights);
      s.wet.mesh.visible = false;
    }
    for (; i < this.slots.length; i++) this.slots[i].hide();
  }

  update(t: number, lands: readonly StreamLand[], _zaps: readonly StreamZap[], shards: readonly StreamShard[], lights: SpellLights | null): void {
    const U = this.U;
    U.uTime.value = t;
    this.slaps(t, lands, lights);
    let h = 0, gi = 0, any = false;
    // newest first, so a dense stream drops its oldest records, not its newest
    for (let i = lands.length - 1; i >= 0; i--) {
      const l = lands[i];
      if (l.t > t) continue;
      if (l.hit >= 0 && h < N_HIT) {
        U.uHit.value[h].set(l.x, l.h, l.z, l.t); U.uHitD.value[h].set(l.dx, l.dz, l.n, l.g); h++; any = true;
        const a = t - l.t;
        if (lights && a < 0.15) lights.add(l.x, l.h, l.z, 0x9fdcff, 0.8 * (1 - a / 0.15), 3);
      } else if (l.hit < 0 && gi < N_GND) {
        U.uGnd.value[gi].set(l.x, l.g, l.z, l.t); U.uGndD.value[gi].set(l.dx, l.dz, l.n, 0); gi++; any = true;
      }
    }
    for (; h < N_HIT; h++) U.uHit.value[h].w = -1;
    for (; gi < N_GND; gi++) U.uGnd.value[gi].w = -1;
    let f = 0;
    for (const s of shards) {
      if (f >= N_FLY) break;
      U.uFly.value[f].set(s.x, s.h, s.z, s.age); U.uFlyV.value[f].set(s.vx, s.vz, (s.seed * 0.618) % 1, this.heightAt(s.x, s.z)); f++; any = true;
    }
    for (; f < N_FLY; f++) U.uFly.value[f].w = -1;
    this.batch.mesh.visible = any;
  }

  reset(): void { this.batch.mesh.visible = false; for (const s of this.slots) s.hide(); }
  dispose(): void { this.batch.dispose(); for (const s of this.slots) s.dispose(); }
}
