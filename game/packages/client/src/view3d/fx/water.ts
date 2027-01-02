/**
 * Water's casts in 3D, a first pass built to Codex's sheets (docs/reference/spell-concepts/water/; the picks below are
 * their panels) and Magicka 2's Water nova (a fast ring of white foam and spray bursting out, then a translucent bluish
 * wet patch that lingers). The spray is
 * fluid-water.ts's, its floor fire.ts's. This file draws the rest:
 *
 * - **The Splash ring** (Area; pick 5, the spray ring): a low wall of foam thrown out under
 *   drag, its top torn into spray, fading as it slows (it never halts at an edge), white beads of water flung out with
 *   it and falling, and the floor it crossed left dark and damp, drying from its edge.
 * - **The Water burst** (Shift+RMB): the same cut to the aimed fan.
 * - **Douse** (Water on yourself; pick 4): a bubble of water appears over your head and drops on you, bursting into a
 *   small splash ring and a wet patch.
 * - **Rain** (Place; pick 2, a downpour column): streaks of rain falling through a cylinder over the zone. The water
 *   it leaves, with rings spreading where drops land, is wet-ground.ts's.
 *
 * Palette (Codex's sheets): white foam, pale aqua, a deeper teal in the body, a darker wet floor; never purple, never
 * glowing. Sizes and timing are the sim's (the ring's radius from its burst event, the burst's fan from its move event,
 * the rain from its zone). Every record is a pure function of the clock, kept per tick and cut back on a rewind.
 */
import * as THREE from 'three';
import { FAN_K } from './glsl';
import { burstLineHalf, EL, MAX_SEATS, N_EL, ZONE, specOf, type World, inSeat } from '@wizard-sim/sim';
import { GroundDecal, type HeightAt } from './decal';
import { OnHill } from './lean';
import { GeyserWatch } from './geyser';
import type { WaveIn } from './fluid-casts';
import type { SpellLights } from './lights';
import { NovaRing } from './nova-ring';
import { ParticleBatch } from './particles';
import { BurstList, RING, RingTracker, SlotPool, centerAt, heatOf, heldTicks, stonePops, type RingRec } from './ring-shape';
import { placeWetLook, WET_LOOK, WET_LOOK_U } from './wet-look';
import { isDouse, liveZone, stoneExtra, isWaterNova, isWaterBurst } from './from-sim';

/** Timing (s): the splash thrown out, the wet floor drying. */
const W = { throw: 0.3, drag: 6, foamLife: 0.75, wetHold: 1.2, wetDry: 2.2, ballDrop: 0.2 };
const lifeOf = (): number => W.wetHold + W.wetDry + 0.3;
const easeDrag = (a: number, T: number, k: number): number => (1 - Math.exp(-k * a)) / (1 - Math.exp(-k * T));

/** The fan mask (cold.ts's): uHalf over 3.1 is a whole ring. */
const FAN = /* glsl */ `
uniform float uFace, uHalf, uLead;
${FAN_K}`;

/** The foam wall: white foam over a translucent aqua body, its top torn into spray by rolling noise. */
const FOAM = /* glsl */ `
uniform float uFade, uClock;
${FAN}
vec4 look(vec2 p) {
  // uLead (0 for Water's own casts): taller toward uFace, lower behind; the mesh then stands (1 + |uLead|) times as tall
  float y = p.y * (1.0 + abs(uLead)) / max(uHeight * (1.0 + uLead * cos(p.x - uFace)), 1e-3);
  float fan = fanK(p.x);
  if (uFade <= 0.0 || fan <= 0.0) return vec4(0.0);
  float top = 0.55 + 0.45 * vnoise3(vec3(cos(p.x) * 4.0, sin(p.x) * 4.0, uClock * 3.0)) + 0.25 * (vnoise3(vec3(p.x * 9.0, uClock * 5.0, 1.0)) - 0.5);
  if (y > top) return vec4(0.0);
  float foam = smoothstep(top - 0.5, top - 0.08, y) + 0.6 * smoothstep(0.55, 0.85, vnoise3(vec3(p.x * 14.0, y * 6.0 - uClock * 4.0, 2.0)));
  vec3 c = mix(vec3(0.2, 0.55, 0.85), vec3(1.5, 1.6, 1.65), clamp(foam, 0.0, 1.0));
  float a = mix(0.6, 0.95, clamp(foam, 0.0, 1.0)) * uFade * fan * smoothstep(0.0, 0.08, y) * (1.0 - smoothstep(top - 0.04, top, y));
  return vec4(c * a, a);
}`;

/** The floor a splash leaves damp, drying from its ragged edge: wet ground, but no standing water (wet-look.ts). */
const WET = /* glsl */ `
uniform vec2 uC; uniform float uR, uWet, uClock;
${FAN}
${WET_LOOK}
vec4 decal(vec3 wp) {
  wlSetup(wp.xz);
  vec2 d = wp.xz - uC; float rr = length(d);
  if (rr > uR + 0.6 || uWet <= 0.0) return vec4(0.0);
  float edge = uR * (0.55 + 0.45 * uWet), m = (1.0 - smoothstep(edge - 0.7, edge + 0.2, rr)) * fanK(atan(d.y, d.x));
  return m <= 0.0 ? vec4(0.0) : groundLook(wp, 0.0, 0.0, m * min(1.0, uWet * 1.5), 0.0, 0.0);
}`;

/** Beads of water thrown from the splash (uMode 0) or the douse's bubble bursting (1); rain streaks (uMode 2). */
const N_DROPS = 240;
const DROPS = /* glsl */ `
uniform float uMode, uAge, uR, uN, uH;
uniform vec3 uC;
${FAN}
Particle emitParticle(float k, float back) {
  Particle o = P0();
  float a = uAge - back;
  if (a < 0.0) return o;
  float ang = rnd(k, 1.0) * 6.2831853;
  if (uMode < 1.5) {
    if (k > 60.0 + uN * 20.0) return o;
    if (fanK(ang) <= 0.0) return o;
    // a bead thrown out and up from near the front (or the head), falling, gone as it lands
    float T = 0.45 + 0.25 * rnd(k, 2.0), q = a / T;
    if (q >= 1.0) return o;
    float d0 = uMode < 0.5 ? uR * (0.3 + 0.4 * rnd(k, 3.0)) : 0.2, sp = uMode < 0.5 ? uR * (0.9 + 0.8 * rnd(k, 4.0)) : 1.5 + 1.5 * rnd(k, 4.0);
    sp *= 1.0 + uLead * cos(ang - uFace);
    float d = d0 + sp * a * (1.0 - 0.35 * q), y0 = uMode < 0.5 ? 0.2 + 0.5 * rnd(k, 5.0) : 1.9, vy = 2.0 + 3.5 * rnd(k, 6.0);
    float y = y0 + vy * a - 6.5 * a * a;
    if (y < 0.02) return o;
    o.alive = true;
    o.pos = uC + vec3(cos(ang) * d, y, sin(ang) * d);
    o.size = 0.06 + 0.07 * rnd(k, 7.0); o.stretch = 0.035;
    o.col = vec4(0.0, 0.0, 0.0, 1.0 - q * q);
    return o;
  }
  // rain: a streak falling through the column, round and round on its own clock (spread evenly over the disc)
  float per = 0.45 + 0.2 * rnd(k, 2.0), ph = fract(a / per + rnd(k, 3.0));
  float rr = uR * sqrt(rnd(k + floor(a / per + rnd(k, 3.0)) * 0.37, 4.0));
  o.alive = true;
  o.pos = uC + vec3(cos(ang) * rr, uH * (1.0 - ph), sin(ang) * rr);
  o.size = 0.26; o.aspect = 0.12;
  o.col = vec4(1.0, 0.0, 0.0, smoothstep(0.0, 0.1, ph) * (1.0 - smoothstep(0.85, 1.0, ph)));
  return o;
}`;

const DROP_LOOK = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float r2 = dot(uv, uv), m = exp(-r2 * 3.0), core = exp(-r2 * 10.0);
  vec3 c = mix(vec3(0.35, 0.75, 0.85), vec3(1.6, 1.7, 1.75), core);
  float a = (col.x > 0.5 ? m * 0.65 : m * 0.95) * col.w;
  return vec4(c * a, a);
}`;

/** The douse's bubble: a ball of clear water, a bright rim (fresnel) round a pale aqua body. */
const BALL_VERT = /* glsl */ `
varying vec3 vN; varying vec3 vV;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const BALL_FRAG = /* glsl */ `
uniform float uFade;
varying vec3 vN; varying vec3 vV;
void main() {
  float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
  vec3 c = mix(vec3(0.2, 0.55, 0.85), vec3(1.5, 1.6, 1.65), f);
  float a = (0.5 + 0.5 * f) * uFade;
  gl_FragColor = vec4(c * a, a);
}`;

type Kind = 'ring' | 'burst' | 'douse';
interface Rec { kind: Kind; rec: RingRec; face: number; half: number }

/** One splash's parts (the foam wall, its beads, the wet floor); the Mud ball's pop draws with them too (drawWaterSplash). */
export class Slot {
  readonly group = new THREE.Group();
  readonly foam: NovaRing;
  readonly wet: GroundDecal;
  readonly drops: ParticleBatch;
  readonly F = { uFace: { value: 0 }, uHalf: { value: Math.PI }, uLead: { value: 0 } };
  readonly S = { uFade: { value: 0 }, uClock: { value: 0 }, ...this.F };
  readonly D = { uC: { value: new THREE.Vector2() }, uR: { value: 1 }, uWet: { value: 0 }, uClock: { value: 0 }, ...WET_LOOK_U, ...this.F };
  readonly P = { uMode: { value: 0 }, uAge: { value: 0 }, uR: { value: 1 }, uN: { value: 3 }, uH: { value: 3 }, uC: { value: new THREE.Vector3() }, ...this.F };
  readonly hill: OnHill;
  private covered = '';

  constructor(seed: number, heightAt: HeightAt) {
    this.foam = new NovaRing({ look: FOAM, uniforms: this.S, columns: 256, soft: 0.1, order: 2 });
    this.wet = new GroundDecal({ look: WET, uniforms: this.D, order: -1, step: 0.2 }, heightAt);
    this.drops = new ParticleBatch({ motion: DROPS, look: DROP_LOOK, cap: N_DROPS, uniforms: this.P, order: 5, soft: 0.1 });
    this.drops.u.uSeed.value = seed; this.drops.count = N_DROPS;
    this.foam.mesh.name = 'water.foam'; this.wet.mesh.name = 'water.wet'; this.drops.mesh.name = 'water.drops';
    this.group.add(this.foam.mesh, this.wet.mesh, this.drops.mesh);
    this.hill = new OnHill(this.group);
  }

  cover(key: string, x: number, z: number, r: number): void {
    if (this.covered === key) return;
    this.covered = key; const p = r + 0.8;
    this.wet.cover({ x0: x - p, z0: z - p, x1: x + p, z1: z + p });
  }

  hide(): void { this.group.visible = false; }
  dispose(): void { this.foam.dispose(); this.wet.dispose(); this.drops.dispose(); }
}

/** One splash to draw: Water's ring, burst or douse, or another look's (the Mud ball's pop) with Water's own splash. */
export interface SplashIn {
  /** Which splash (the wet floor's cover is laid once per key). */
  key: string;
  /** s since the foam started (negative: not yet); `clock` the noise's clock. */
  a: number; clock: number;
  /** The splash's radius (u): the foam runs out to 1.05 of it. */
  R: number; douse: boolean;
  /** The foam wall's centre now; where the beads leave from; the wet floor's centre now, and the centre it was laid round. */
  cx: number; cy: number; beadX: number; beadY: number; wetX: number; wetY: number; coverX?: number; coverY?: number;
  /** The fan (Water's burst; π a whole ring), and how much taller and farther it throws toward `face` (0: even). */
  face: number; half: number; lead: number;
}

/** Water's splash at its age: the foam wall thrown out under drag and fading as it slows, its beads, the wet floor drying. */
export function drawWaterSplash(s: Slot, p: SplashIn, heightAt: HeightAt, lights: SpellLights | null): void {
  const { R, douse, a: b, cx, cy } = p;
  const g = heightAt(cx, cy);
  s.group.visible = true;
  s.F.uFace.value = p.face; s.F.uHalf.value = p.half; s.F.uLead.value = p.lead;
  const T = W.throw * (douse ? 0.6 : 1) * Math.max(0.8, Math.sqrt(R / 3));
  const front = b < 0 ? 0 : RING.r0 + (R * 1.05 - RING.r0) * easeDrag(b, T, W.drag);
  const fade = b < 0 ? 0 : Math.pow(Math.max(0, 1 - b / W.foamLife), 1.3);
  s.S.uFade.value = fade; s.S.uClock.value = p.clock;
  s.foam.mesh.visible = fade > 0 && front > 0.2;
  if (s.foam.mesh.visible) s.foam.place(cx, cy, front, (douse ? 0.6 : 1.1 + 0.15 * R) * (0.5 + 0.5 * fade) * (1 + Math.abs(p.lead)), 0.25 * (1 - fade), heightAt);
  // the beads
  s.drops.mesh.visible = b >= 0 && b < 1;
  s.P.uMode.value = douse ? 1 : 0; s.P.uAge.value = Math.max(0, b); s.P.uR.value = R; s.P.uN.value = Math.min(5, Math.max(1, R - 1));
  s.P.uC.value.set(p.beadX, heightAt(p.beadX, p.beadY), p.beadY);
  s.hill.lay(heightAt, p.beadX, p.beadY, R);
  // the wet floor behind the front, drying from its edge
  const wet = b < 0 ? 0 : Math.min(1, front / Math.max(R, 0.1)) * (1 - Math.max(0, Math.min(1, (b - W.wetHold) / W.wetDry)));
  s.cover(p.key, p.coverX ?? p.wetX, p.coverY ?? p.wetY, R);
  s.D.uC.value.set(p.wetX, p.wetY); s.D.uR.value = Math.max(0.3, Math.min(front, R)); s.D.uWet.value = wet; s.D.uClock.value = p.clock;
  s.wet.mesh.visible = wet > 0;
  if (lights && fade > 0.3) lights.add(cx, g + 0.5, cy, 0x9fdcff, 0.6 * fade, R + 1);
}

/** Water's splash's front (u from its centre) at age b: drawWaterSplash's, for a look that moves its centre with it. */
export function waterSplashFront(R: number, b: number): number {
  const T = W.throw * Math.max(0.8, Math.sqrt(R / 3));
  return b < 0 ? 0 : RING.r0 + (R * 1.05 - RING.r0) * easeDrag(b, T, W.drag);
}

export class WaterFx {
  readonly group = new THREE.Group();
  private readonly rings = new RingTracker(isWaterNova, lifeOf);
  private readonly bursts = new BurstList<Rec>(lifeOf);
  private readonly geysers = new GeyserWatch();
  private readonly slots = new SlotPool(this.group, (i) => new Slot(211 + i * 17, (x, y) => this.heightAt(x, y)));
  /** One slot per rain zone (by zone index), and the douse's bubbles (one mesh each, shared material per frame). */
  private readonly rain = new SlotPool(this.group, (i) => new Slot(211 + i * 17 + 500, (x, y) => this.heightAt(x, y)));
  private balls: THREE.Mesh[] = [];
  private ballU = { uFade: { value: 1 } };
  /** The rain falling this frame: x, z, radius, how hard (0..1). */
  readonly rains: [number, number, number, number][] = [];
  /** Shown each live ring and burst and its age (s): true if the fluid draws its water (fluid-casts.ts), so only the wet floor and the light are drawn here. */
  fluid: ((w: WaveIn, age: number) => boolean) | null = null;
  heightAt: HeightAt = () => 0;

  constructor() {
    const ballMat = new THREE.ShaderMaterial({ uniforms: this.ballU, vertexShader: BALL_VERT, fragmentShader: BALL_FRAG, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    const ballGeo = new THREE.SphereGeometry(1, 24, 16);
    for (let i = 0; i < MAX_SEATS; i++) { const m = new THREE.Mesh(ballGeo, ballMat); m.visible = false; m.renderOrder = 4; m.frustumCulled = false; this.balls.push(m); this.group.add(m); }
    // one slot made up front (hidden): its shaders compile in the stage's warm-up, not at the first cast (rain uses the same slot)
    this.slots.at(0).hide();   // why: code/2026-12-14-effects-ready-before-first-cast
  }

  afterStep(w: World): void {
    this.rings.afterStep(w);
    const tick = w.clock[0], has = (x: number, y: number, who: number) => this.bursts.some((b) => (b.rec.cast ?? b.rec.tick) === tick && b.rec.who === who && b.rec.x === x && b.rec.y === y);
    // a Water geyser going off: a whole ring standing where it was placed (geyser.ts)
    for (const g of this.geysers.afterStep(w)) {
      if (g.extra === EL.water && !has(g.x, g.y, g.owner)) this.bursts.push({ kind: 'burst', rec: { tick, who: g.owner, x: g.x, y: g.y, r: g.r, hot: g.en, seed: tick % 9973, path: [] }, face: 0, half: Math.PI });
    }
    for (const e of w.events) {
      // a Stone burst carrying Water: small Water rings bursting out of the line as the spines reach them
      if (e.kind === 'move' && stoneExtra(e) === EL.water && e.who >= 0 && e.who < MAX_SEATS && !this.bursts.some((b) => b.rec.cast === tick && b.rec.who === e.who)) {
        for (const p of stonePops(e, burstLineHalf(w, e.who, specOf(w, e.who)))) this.bursts.push({ kind: 'burst', rec: { tick: tick + p.wait, cast: tick, line: p.line, hot: heatOf(w, e.who, EL.water), who: e.who, x: p.x, y: p.y, r: p.r, seed: (tick * 41 + Math.round(p.x * 13 + p.y * 7)) % 9973, path: [] }, face: 0, half: Math.PI });
      }
      if (e.kind === 'move' && isWaterBurst(e) && e.who >= 0 && e.who < MAX_SEATS && !has(e.x, e.y, e.who)) {
        const face = Math.atan2((e.y2 ?? e.y) - e.y, (e.x2 ?? e.x) - e.x);
        this.bursts.push({ kind: 'burst', rec: { tick: tick + heldTicks(e.els), cast: tick, who: e.who, x: e.x, y: e.y, r: e.amount ?? 2.5, seed: tick % 9973, path: [] }, face, half: (e.half ?? 0.17) * Math.PI * 2 });
      }
      if (e.kind === 'cast' && e.who >= 0 && e.who < MAX_SEATS && inSeat(w, e.who) && isDouse(specOf(w, e.who))) {
        const bx = w.bodies.x[e.who], by = w.bodies.y[e.who];
        if (!has(bx, by, e.who)) this.bursts.push({ kind: 'douse', rec: { tick, who: e.who, x: bx, y: by, r: 1.1, seed: tick % 9973, path: [] }, face: 0, half: Math.PI });
      }
    }
    this.bursts.prune(tick);
  }

  rewind(tick: number): void { this.rings.rewind(tick); this.bursts.rewind(tick); }

  /** Draw at time t (s, the sim clock); rain is read live from the world's zones (what it leaves on the floor is wet-ground.ts's). */
  update(w: World, t: number, lights: SpellLights | null): void {
    placeWetLook();
    const live: Rec[] = this.rings.live(t).map((rec) => ({ kind: 'ring' as Kind, rec, face: 0, half: Math.PI }));
    this.bursts.live(t, live);
    for (const b of this.balls) b.visible = false;
    let bi = 0;
    live.forEach((r, i) => { bi = this.drawSplash(this.slots.at(i), r, t - r.rec.tick / 60, bi, lights); });
    this.slots.hideFrom(live.length);
    this.drawRain(w, t);
  }

  /** A splash (ring, burst or douse) at age a: the foam thrown out, its beads, the wet floor drying. */
  private drawSplash(s: Slot, r: Rec, a: number, bi: number, lights: SpellLights | null): number {
    const douse = r.kind === 'douse', t0 = douse ? W.ballDrop : 0;
    const [cx, cy] = r.kind === 'ring' ? centerAt(r.rec, a) : [r.rec.x, r.rec.y];
    const g = this.heightAt(cx, cy);
    // the bubble over the head, dropping
    if (douse && a < t0 + 0.02 && bi < this.balls.length) {
      const m = this.balls[bi++], q = Math.min(1, a / t0);
      // above the head (the hat's tip is about 2.1 u up), dropping onto it
      m.position.set(cx, g + 3.3 - 0.75 * q * q, cy); m.scale.set(0.5, 0.5 * (1 - 0.2 * q), 0.5); m.visible = true;
      this.ballU.uFade.value = Math.min(1, a / 0.05);
    }
    drawWaterSplash(s, {
      key: `${r.rec.tick}:${r.rec.who}:${r.kind}`, a: a - t0, clock: a, R: r.rec.r, douse, cx, cy, beadX: cx, beadY: cy,
      wetX: r.rec.x, wetY: r.rec.y, face: r.face, half: r.half, lead: 0,
    }, this.heightAt, lights);
    // (on yourself, from when the bubble lands)
    if (a >= t0 && this.fluid?.({ rec: r.rec, face: r.face, half: r.half, ring: r.kind === 'ring' }, a - t0)) s.foam.mesh.visible = s.drops.mesh.visible = false;
    return bi;
  }

  /** Rain over every rain zone: falling streaks (what it does to the floor: wet-ground.ts, from `rains`). */
  private drawRain(w: World, t: number): void {
    const z = w.zones;
    let n = 0;
    this.rains.length = 0;
    for (let k = 0; k < z.type.length; k++) {
      if (!liveZone(w, k, ZONE.rain)) continue;
      const x = z.x[k], y = z.y[k], r = z.r[k], fade = Math.min(1, z.life[k] / 30);
      this.rains.push([x, y, r, fade]);
      // (one with another element in it falls in that element's colour: standins.ts)
      let pure = true;
      for (let e = 1; e <= N_EL; e++) if (e !== EL.water && z.els[k * N_EL + e - 1] > 0) pure = false;
      if (!pure) continue;
      const s = this.rain.at(n++), g = this.heightAt(x, y);
      s.group.visible = true; s.wet.mesh.visible = s.foam.mesh.visible = false;
      s.F.uFace.value = 0; s.F.uHalf.value = Math.PI;
      s.drops.mesh.visible = true; s.drops.count = Math.ceil(N_DROPS * fade);   // (it thins out as it ends)
      s.P.uMode.value = 2; s.P.uAge.value = t; s.P.uR.value = r; s.P.uH.value = 3.2; s.P.uC.value.set(x, g, y);
      s.hill.lay(this.heightAt, x, y, r);
    }
    this.rain.hideFrom(n);
  }

  reset(): void { this.rings.reset(); this.bursts.reset(); this.slots.hideFrom(0); this.rain.hideFrom(0); }
  dispose(): void {
    this.slots.dispose(); this.rain.dispose();
    this.balls[0].geometry.dispose(); (this.balls[0].material as THREE.Material).dispose();   // every bubble shares them
  }
}
