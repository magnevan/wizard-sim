/**
 * Steam's casts in 3D (Fire + Water, the sim's `scald`), built from the
 * Scalding spray's parts (fire.ts, element 'steam'; kept on round combo-1) and the Codex sheets in
 * docs/reference/spell-concepts/steam/. The spray is fire.ts's and the Steam cloud (Place) is zone-fog.ts's; this file
 * draws the rest:
 *
 * - **The Steam ring** (Area; ring sheet 1, the kettle burst): a low wall of steam rolling out from you on the ring's
 *   front, its top boiling up into billows that are left behind as it passes and keep rising and swelling.
 * - **The Steam burst** (Shift+LMB; burst sheet 6, the wall of vapour): the same cut to the aimed fan (the ring and the
 *   burst share largely one animation; why: code/2026-11-30-steam-casts).
 * - **Scald** (Fire + Water on yourself, which burns you): a burst of scalding steam out of your robes, climbing past the
 *   hat and thinning to wisps (cloud sheet 4 and 5); the burning that follows is body-burn.ts's.
 * - **Scalded bodies** (cloud sheet 6): thin curls of steam rising off anyone the steam last hit (the sim's lastMix 1,
 *   set by a scald hit), fading over SCALD_SHOW s after it; the flames are Burning's own.
 *
 * Steam's card (docs/systems/spell-look.md): warm white lit, grey in its rolls, never blue; it rises where Cold's mist
 * sinks; it leaves damp, darkened stone. Sizes are the sim's (the ring's radius from its burst event, the burst's fan
 * from its move event). Every record is a pure function of the clock, kept per tick and cut back on a rewind.
 */
import * as THREE from 'three';
import { EL, MAX_SEATS, specOf, type SpellSpec, type World } from '@wizard-sim/sim';
import { GroundDecal, type HeightAt } from './decal';
import { GeyserWatch, STEAM } from './geyser';
import { FIRE_TEX, SHEET_GLSL } from './fire-sheets';
import type { SpellLights } from './lights';
import { ParticleBatch } from './particles';
import { RING, RingTracker, STONE_STEAM, centerAt, heldTicks, novaOrQuake, stoneExtra, stonePops, type RingRec } from './ring-shape';

/** Steam's ring (Fire + Water, Area). */
export const isSteamNova = (s: SpellSpec | null | undefined): boolean => !!s && novaOrQuake(s) && s.scald && !s.heal;
/** Steam's burst: an imbue carrying both Fire and Water. */
const STEAM_ELS = (1 << EL.fire) | (1 << EL.water);
export const isSteamBurst = (e: { text?: string; els?: number }): boolean => e.text === 'imbue' && ((e.els ?? 0) & STEAM_ELS) === STEAM_ELS;
/** Fire + Water cast on yourself (it scalds you). */
export const isScaldSelf = (s: SpellSpec): boolean => s.shape === 'self' && s.scald && !s.heal;

/** Timing (s): the front thrown out under drag, each puff's life, the damp floor drying. */
const S = { throw: 0.34, drag: 5, life: 1.5, dampHold: 1.0, dampDry: 2.0 };
const lifeOf = (): number => S.throw + S.life + S.dampHold + S.dampDry;

/** The fan mask (water.ts's): uHalf over 3.1 is a whole ring. */
const FAN = /* glsl */ `
uniform float uFace, uHalf;
float fanK(float th) {
  if (uHalf > 3.1) return 1.0;
  float d = abs(atan(sin(th - uFace), cos(th - uFace)));
  return 1.0 - smoothstep(uHalf * 0.85, uHalf * 1.08, d);
}`;

/**
 * The puffs. uMode 0, the ring or the burst: each puff is born on the front at its own moment of the throw, so the
 * front is a low rolling wall; the first third stay low and dense (the wall), the rest are billows that boil up off it
 * and keep rising and swelling where they were left. uMode 1, Scald: puffs bursting out of the body and climbing.
 */
const N_PUFFS = 420;
const PUFFS = /* glsl */ `
uniform float uMode, uAge, uR, uT, uDrag, uLife;
uniform vec3 uC;
${FAN}
float frontAt(float b) { return ${RING.r0.toFixed(3)} + (uR * 1.02 - ${RING.r0.toFixed(3)}) * (1.0 - exp(-uDrag * b)) / (1.0 - exp(-uDrag * uT)); }
Particle emitParticle(float k, float back) {
  Particle o = P0();
  // enough, and big enough, to merge into one wall rather than read as separate puffs
  float n = uMode < 0.5 ? 120.0 + uR * 55.0 : 140.0;
  if (k >= n) return o;
  float ang = rnd(k, 1.0) * 6.2831853;
  if (uMode < 0.5 && fanK(ang) <= 0.0) return o;
  float wall = step(rnd(k, 2.0), 0.35);
  float tb = (uMode < 0.5 ? uT * 1.05 : 0.25) * pow(rnd(k, 3.0), 0.8);
  float life = uLife * (wall > 0.5 ? 0.55 : 0.8 + 0.4 * rnd(k, 4.0));
  float a = uAge - back - tb;
  if (a < 0.0 || a > life) return o;
  float q = a / life;
  o.alive = true;
  if (uMode < 0.5) {
    // where the front was at its birth, drifting on a little; the wall rolls low, the billows climb and swell
    float d = frontAt(tb) * (0.88 + 0.16 * rnd(k, 5.0)) + 0.35 * a;
    float rise = wall > 0.5 ? 0.15 + 0.35 * a : 0.3 + 0.6 * a + 0.9 * a * a;
    o.pos = uC + vec3(cos(ang) * d, rise + 0.25 * rnd(k, 6.0), sin(ang) * d);
    o.size = (wall > 0.5 ? 0.5 : 0.62) * (0.6 + 1.6 * (1.0 - pow(1.0 - q, 1.6))) * (0.85 + 0.1 * min(uR, 6.0) * 0.5);
  } else {
    // Scald: out of the robes, up past the hat
    float h = 0.3 + 1.3 * rnd(k, 5.0), d = 0.25 + 0.5 * a + 0.15 * rnd(k, 6.0);
    o.pos = uC + vec3(cos(ang) * d, h + 0.8 * a + 0.8 * a * a, sin(ang) * d);
    o.size = 0.4 * (0.6 + 1.8 * (1.0 - pow(1.0 - q, 1.6)));
  }
  // (col.w: full; the curls on scalded bodies fade it)
  o.rot = rnd(k, 7.0) * 6.2832 + a * (rnd(k, 8.0) > 0.5 ? 0.9 : -0.9);
  o.col = vec4(q, wall, 0.0, 1.0);
  o.data = vec4(rnd(k, 9.0), rnd(k, 10.0), 0.0, 0.0);
  return o;
}`;

/** A puff of steam: the spray's (fire.ts LOOK_PUFF_STEAM), warm white lit and grey in its rolls; the wall a little denser. */
const PUFF_LOOK = /* glsl */ `
uniform sampler2D uSheet;
${SHEET_GLSL}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float age = col.x;
  vec2 q = uv * 0.5 + 0.5; if (data.y > 0.5) q.x = 1.0 - q.x;
  float lum = flipbook(uSheet, q, 0.0, age, 4.0, 1.0).r, m = smoothstep(0.03, 0.6, lum);
  vec3 c = mix(vec3(0.4, 0.41, 0.46), vec3(1.22, 1.15, 1.05), smoothstep(0.3, 0.9, lum + 0.15 * (1.0 - age)));
  // a little heat in the youngest steam
  c *= mix(vec3(1.0), vec3(1.15, 0.92, 0.78), 1.0 - smoothstep(0.0, 0.2, age));
  float fade = smoothstep(0.0, 0.06, age) * (1.0 - smoothstep(0.4, 1.0, age));
  float a = m * fade * mix(0.42, 0.58, col.y) * col.w;
  return vec4(c * a, a);
}`;

/** Bodies steaming at once, curls each, and how long (s) a body steams after the steam last hit it. */
const MAX_SCALD = 12, CURLS = 10, SCALD_SHOW = 2.5;
/** Curls rising off a scalded body, round and round on their own clocks, fewer and fainter as it cools. */
const CURL_MOTION = /* glsl */ `
uniform vec4 uB[${MAX_SCALD}];   // x, floor y, z, how much (0..1)
uniform vec2 uBH[${MAX_SCALD}];  // height, radius
uniform float uClock;
Particle emitParticle(float k, float back) {
  Particle o = P0();
  int j = int(floor(k / ${CURLS}.0));
  if (j >= ${MAX_SCALD}) return o;
  vec4 B = uB[j];
  float m = mod(k, ${CURLS}.0);
  if (B.w <= 0.0 || m >= ${CURLS}.0 * B.w + 1.0) return o;
  float per = 1.0 + 0.4 * rnd(k, 1.0), a = fract((uClock - back) / per + rnd(k, 2.0));
  float ang = rnd(k, 3.0) * 6.2832, rr = uBH[j].y * (0.4 + 0.4 * rnd(k, 4.0));
  float h = uBH[j].x * (0.35 + 0.55 * rnd(k, 5.0)) + 1.1 * a;
  float curl = sin(a * 5.0 + rnd(k, 6.0) * 6.2832) * 0.12 * a;
  o.alive = true;
  o.pos = B.xyz + vec3(cos(ang) * (rr + curl), h, sin(ang) * (rr + curl));
  o.size = 0.14 + 0.3 * a;
  o.rot = rnd(k, 7.0) * 6.2832 + a;
  o.col = vec4(0.3 + 0.6 * a, 0.0, 0.0, B.w * smoothstep(0.0, 0.15, a) * (1.0 - smoothstep(0.5, 1.0, a)));
  o.data = vec4(rnd(k, 8.0), rnd(k, 9.0), 0.0, 0.0);
  return o;
}`;

/** The damp floor the steam crossed: darkened stone with a ragged edge, drying from it; no sheen (it isn't water). */
const DAMP = /* glsl */ `
uniform vec2 uC; uniform float uR, uWet;
${FAN}
vec4 decal(vec3 wp) {
  vec2 d = wp.xz - uC; float rr = length(d);
  if (rr > uR + 0.6 || uWet <= 0.0) return vec4(0.0);
  float fan = fanK(atan(d.y, d.x));
  float edge = uR * (0.55 + 0.45 * uWet) * (0.85 + 0.3 * vnoise3(vec3(d * 1.3, 4.0)));
  float m = (1.0 - smoothstep(edge - 0.4, edge, rr)) * fan;
  if (m <= 0.0) return vec4(0.0);
  float patchN = smoothstep(0.3, 0.65, fbm3(vec3(wp.xz * 0.8, 6.0)));
  float a = m * uWet * (0.18 + 0.14 * patchN);
  return vec4(vec3(0.03, 0.028, 0.025) * a, a);
}`;

type Kind = 'ring' | 'burst' | 'self';
interface Rec { kind: Kind; rec: RingRec; face: number; half: number }

class Slot {
  readonly group = new THREE.Group();
  readonly puffs: ParticleBatch;
  readonly damp: GroundDecal;
  readonly F = { uFace: { value: 0 }, uHalf: { value: Math.PI } };
  readonly P = { uMode: { value: 0 }, uAge: { value: 0 }, uR: { value: 3 }, uT: { value: S.throw }, uDrag: { value: S.drag }, uLife: { value: S.life }, uC: { value: new THREE.Vector3() }, uSheet: { value: FIRE_TEX.smokeburn }, ...this.F };
  readonly D = { uC: { value: new THREE.Vector2() }, uR: { value: 1 }, uWet: { value: 0 }, ...this.F };
  private covered = '';

  constructor(seed: number, heightAt: HeightAt) {
    this.puffs = new ParticleBatch({ motion: PUFFS, look: PUFF_LOOK, cap: N_PUFFS, uniforms: this.P, order: 3, soft: 0.5 });
    this.puffs.u.uSeed.value = seed; this.puffs.count = N_PUFFS;
    this.damp = new GroundDecal({ look: DAMP, uniforms: this.D, order: -1, step: 0.2 }, heightAt);
    this.puffs.mesh.name = 'steam.puffs'; this.damp.mesh.name = 'steam.damp';
    this.group.add(this.damp.mesh, this.puffs.mesh);
  }

  cover(key: string, x: number, z: number, r: number): void {
    if (this.covered === key) return;
    this.covered = key; const p = r + 0.8;
    this.damp.cover({ x0: x - p, z0: z - p, x1: x + p, z1: z + p });
  }

  hide(): void { this.group.visible = false; }
  dispose(): void { this.puffs.dispose(); this.damp.dispose(); }
}

export class SteamFx {
  readonly group = new THREE.Group();
  private readonly rings = new RingTracker(isSteamNova, lifeOf);
  private bursts: Rec[] = [];
  private readonly geysers = new GeyserWatch();
  private slots: Slot[] = [];
  /** The curls off scalded bodies (CURL_MOTION). */
  private readonly curls: ParticleBatch;
  private readonly CU = {
    uB: { value: Array.from({ length: MAX_SCALD }, () => new THREE.Vector4()) },
    uBH: { value: Array.from({ length: MAX_SCALD }, () => new THREE.Vector2()) },
    uClock: { value: 0 }, uSheet: { value: FIRE_TEX.smokeburn },
  };
  heightAt: HeightAt = () => 0;

  constructor() {
    this.group.name = 'steam';
    this.curls = new ParticleBatch({ motion: CURL_MOTION, look: PUFF_LOOK, cap: MAX_SCALD * CURLS, uniforms: this.CU, order: 3, soft: 0.3 });
    this.curls.u.uSeed.value = 97; this.curls.count = MAX_SCALD * CURLS;
    this.curls.mesh.name = 'steam.curls'; this.curls.mesh.frustumCulled = false;
    this.group.add(this.curls.mesh);
  }

  private slot(i: number): Slot {
    while (this.slots.length <= i) { const s = new Slot(307 + this.slots.length * 19, this.heightAt); this.slots.push(s); this.group.add(s.group); }
    return this.slots[i];
  }

  afterStep(w: World): void {
    this.rings.afterStep(w);
    const tick = w.clock[0], has = (x: number, y: number, who: number) => this.bursts.some((b) => (b.rec.cast ?? b.rec.tick) === tick && b.rec.who === who && b.rec.x === x && b.rec.y === y);
    // a Steam geyser going off: a whole ring standing where it was placed (geyser.ts)
    for (const g of this.geysers.afterStep(w)) {
      if (g.extra === STEAM && !has(g.x, g.y, g.owner)) this.bursts.push({ kind: 'burst', rec: { tick, who: g.owner, x: g.x, y: g.y, r: g.r, seed: tick % 9973, path: [] }, face: 0, half: Math.PI });
    }
    for (const e of w.events) {
      // a Stone burst carrying Fire and Water: small Steam rings bursting out of the line as the spines reach them
      if (e.kind === 'move' && stoneExtra(e) === STONE_STEAM && e.who >= 0 && e.who < MAX_SEATS && !this.bursts.some((b) => b.rec.cast === tick && b.rec.who === e.who)) {
        for (const p of stonePops(e)) this.bursts.push({ kind: 'burst', rec: { tick: tick + p.wait, cast: tick, who: e.who, x: p.x, y: p.y, r: p.r, seed: (tick * 41 + Math.round(p.x * 13 + p.y * 7)) % 9973, path: [] }, face: 0, half: Math.PI });
      }
      if (e.kind === 'move' && isSteamBurst(e) && e.who >= 0 && e.who < MAX_SEATS && !has(e.x, e.y, e.who)) {
        const face = Math.atan2((e.y2 ?? e.y) - e.y, (e.x2 ?? e.x) - e.x);
        this.bursts.push({ kind: 'burst', rec: { tick: tick + heldTicks(e.els), cast: tick, who: e.who, x: e.x, y: e.y, r: e.amount ?? 3, seed: tick % 9973, path: [] }, face, half: (e.half ?? 0.17) * Math.PI * 2 });
      }
      if (e.kind === 'cast' && e.who >= 0 && e.who < MAX_SEATS && w.seats.active[e.who] && isScaldSelf(specOf(w, e.who))) {
        const bx = w.bodies.x[e.who], by = w.bodies.y[e.who];
        if (!has(bx, by, e.who)) this.bursts.push({ kind: 'self', rec: { tick, who: e.who, x: bx, y: by, r: 0.9, seed: tick % 9973, path: [] }, face: 0, half: Math.PI });
      }
    }
    this.bursts = this.bursts.filter((b) => (tick - b.rec.tick) / 60 < lifeOf() + 0.1);
  }

  rewind(tick: number): void { this.rings.rewind(tick); this.bursts = this.bursts.filter((b) => (b.rec.cast ?? b.rec.tick) <= tick); }

  /** Draw at time t (s, the sim clock); `bodyAt` is where each body is drawn (sim u). */
  update(w: World, t: number, lights: SpellLights | null, bodyAt: (i: number) => [number, number] = (i) => [w.bodies.x[i], w.bodies.y[i]]): void {
    this.drawCurls(w, t, bodyAt);
    const live: Rec[] = this.rings.live(t).map((rec) => ({ kind: 'ring' as Kind, rec, face: 0, half: Math.PI }));
    for (const b of this.bursts) { const a = t - b.rec.tick / 60; if (a >= 0 && a <= lifeOf()) live.push(b); }
    live.forEach((r, i) => this.draw(this.slot(i), r, t - r.rec.tick / 60, lights));
    for (let i = live.length; i < this.slots.length; i++) this.slots[i].hide();
  }

  /** One cast at age a: the puffs, the damp floor drying behind them, a faint warm light while it's young. */
  private draw(s: Slot, r: Rec, a: number, lights: SpellLights | null): void {
    const R = r.rec.r, self = r.kind === 'self';
    const [cx, cy] = r.kind === 'ring' ? centerAt(r.rec, a) : [r.rec.x, r.rec.y];
    const g = this.heightAt(cx, cy);
    s.group.visible = true;
    s.F.uFace.value = r.face; s.F.uHalf.value = r.half;
    const T = S.throw * Math.max(0.8, Math.sqrt(R / 3));
    s.P.uMode.value = self ? 1 : 0; s.P.uAge.value = a; s.P.uR.value = R; s.P.uT.value = T; s.P.uLife.value = self ? 1.2 : S.life;
    s.P.uC.value.set(cx, g, cy);
    s.puffs.mesh.visible = a < T * 1.1 + S.life + 0.1;
    // the damp floor behind the front (none under Scald: the steam leaves the caster, not the floor)
    const front = Math.min(1, (1 - Math.exp(-S.drag * a)) / (1 - Math.exp(-S.drag * T)));
    const wet = self ? 0 : front * (1 - Math.max(0, Math.min(1, (a - T - S.dampHold) / S.dampDry)));
    s.cover(`${r.rec.tick}:${r.rec.who}:${r.kind}`, r.rec.x, r.rec.y, R);
    s.D.uC.value.set(r.rec.x, r.rec.y); s.D.uR.value = Math.max(0.3, R * front); s.D.uWet.value = wet;
    s.damp.mesh.visible = wet > 0;
    const glow = Math.max(0, 1 - a / 0.5);
    if (lights && glow > 0.05) lights.add(cx, g + 0.8, cy, 0xffd8b8, 0.5 * glow, R + 1);
  }

  /** Curls off every body the steam hit in the last SCALD_SHOW s (lastMix 1 is a scald hit; lastHit its tick). */
  private drawCurls(w: World, t: number, bodyAt: (i: number) => [number, number]): void {
    const b = w.bodies, now = w.clock[0];
    let n = 0;
    for (let i = 0; i < b.kind.length && n < MAX_SCALD; i++) {
      if (!b.kind[i] || b.hp[i] <= 0 || b.lastMix[i] !== 1) continue;
      const since = (now - b.lastHit[i]) / 60;
      if (since < 0 || since > SCALD_SHOW) continue;
      const [x, y] = bodyAt(i), r = Math.max(0.3, b.r[i]);
      this.CU.uB.value[n].set(x, this.heightAt(x, y), y, 1 - since / SCALD_SHOW);
      this.CU.uBH.value[n].set(r * 3.2, r);
      n++;
    }
    for (let k = n; k < MAX_SCALD; k++) this.CU.uB.value[k].w = 0;
    this.CU.uClock.value = t;
    this.curls.mesh.visible = n > 0;
  }

  reset(): void { this.rings.reset(); this.bursts = []; for (const s of this.slots) s.hide(); }
  dispose(): void { for (const s of this.slots) s.dispose(); this.curls.dispose(); }
}
