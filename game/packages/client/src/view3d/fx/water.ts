/**
 * Water's casts in 3D, a first pass built to Codex's sheets (docs/reference/spell-concepts/water/; the picks below are
 * their panels) and Magicka 2's Water nova (a fast ring of white foam and spray bursting out, then a translucent bluish
 * wet patch that lingers). The spray is
 * fire.ts's FireSpray with element 'water'. This file draws the rest:
 *
 * - **The Splash ring** (Area; pick 5, the spray ring): a low wall of foam thrown out under
 *   drag, its top torn into spray, fading as it slows (it never halts at an edge), white beads of water flung out with
 *   it and falling, and the floor it crossed left dark and wet with an aqua sheen that dries from its edge.
 * - **The Water burst** (Shift+RMB): the same cut to the aimed fan.
 * - **Douse** (Water on yourself; pick 4): a bubble of water appears over your head and drops on you, bursting into a
 *   small splash ring and a wet patch.
 * - **Rain** (Place; pick 2, a downpour column): streaks of rain falling through a cylinder over the zone, a soft misty
 *   veil at its edge, the floor inside dark and wet with ripple rings spreading where drops land.
 *
 * Palette (Codex's sheets): white foam, pale aqua, a deeper teal in the body, a darker wet floor; never purple, never
 * glowing. Sizes and timing are the sim's (the ring's radius from its burst event, the burst's fan from its move event,
 * the rain from its zone). Every record is a pure function of the clock, kept per tick and cut back on a rewind.
 */
import * as THREE from 'three';
import { FAN_K } from './glsl';
import { EL, MAX_SEATS, N_EL, ZONE, specOf, type World } from '@wizard-sim/sim';
import { GroundDecal, type HeightAt, type Rect } from './decal';
import { GeyserWatch } from './geyser';
import type { SpellLights } from './lights';
import { NovaRing } from './nova-ring';
import { ParticleBatch } from './particles';
import { BurstList, RING, RingTracker, SlotPool, centerAt, heldTicks, stonePops, type RingRec } from './ring-shape';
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
uniform float uFade, uClock, uMist;
${FAN}
vec4 look(vec2 p) {
  // uLead (0 for Water's own casts): taller toward uFace, lower behind; the mesh then stands (1 + |uLead|) times as tall
  float y = p.y * (1.0 + abs(uLead)) / max(uHeight * (1.0 + uLead * cos(p.x - uFace)), 1e-3);
  float fan = fanK(p.x);
  if (uFade <= 0.0 || fan <= 0.0) return vec4(0.0);
  if (uMist > 0.5) {
    // rain's veil: a soft curtain of falling streaks at the column's edge, thinning upward
    float streak = smoothstep(0.55, 0.95, vnoise3(vec3(p.x * 40.0, y * 3.0 + uClock * 9.0, 3.0)));
    float a = (0.18 + 0.5 * streak) * (1.0 - smoothstep(0.3, 1.0, y)) * uFade * smoothstep(0.0, 0.06, y);
    return vec4(vec3(0.75, 0.9, 1.0) * a, a * 0.8);
  }
  float top = 0.55 + 0.45 * vnoise3(vec3(cos(p.x) * 4.0, sin(p.x) * 4.0, uClock * 3.0)) + 0.25 * (vnoise3(vec3(p.x * 9.0, uClock * 5.0, 1.0)) - 0.5);
  if (y > top) return vec4(0.0);
  float foam = smoothstep(top - 0.5, top - 0.08, y) + 0.6 * smoothstep(0.55, 0.85, vnoise3(vec3(p.x * 14.0, y * 6.0 - uClock * 4.0, 2.0)));
  vec3 c = mix(vec3(0.2, 0.55, 0.85), vec3(1.5, 1.6, 1.65), clamp(foam, 0.0, 1.0));
  float a = mix(0.6, 0.95, clamp(foam, 0.0, 1.0)) * uFade * fan * smoothstep(0.0, 0.08, y) * (1.0 - smoothstep(top - 0.04, top, y));
  return vec4(c * a, a);
}`;

/** The wet floor: darker stone with an aqua sheen, drying from its ragged edge; ripple rings where rain lands (uRain). */
const WET = /* glsl */ `
uniform vec2 uC; uniform float uR, uWet, uClock, uRain, uSheen;
${FAN}
vec4 decal(vec3 wp) {
  vec2 d = wp.xz - uC; float rr = length(d);
  if (rr > uR + 0.6 || uWet <= 0.0) return vec4(0.0);
  float fan = fanK(atan(d.y, d.x));
  // a ragged edge that pulls in as it dries
  float edge = uR * (0.55 + 0.45 * uWet) * (0.85 + 0.3 * vnoise3(vec3(d * 1.3, 4.0)));
  float m = (1.0 - smoothstep(edge - 0.35, edge, rr)) * fan;
  if (m <= 0.0) return vec4(0.0);
  // the sheen: a soft pale streak that drifts, as a wet floor catches the sky
  float sheen = smoothstep(0.62, 0.9, vnoise3(vec3(wp.xz * 0.7, 9.0))) * 0.5 * uSheen;
  // rain's ripples: rings spreading from drops on a jittered grid, each on its own clock
  float rip = 0.0;
  if (uRain > 0.0) {
    vec2 g = wp.xz * 1.6, cell = floor(g);
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec2 c = cell + vec2(float(i), float(j));
      float h = fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5);
      vec2 o = c + 0.2 + 0.6 * vec2(fract(h * 7.1), fract(h * 13.7));
      float ph = fract(uClock * 1.3 + h), rad = ph * 0.45, dd = length(g - o);
      rip += (1.0 - smoothstep(0.0, 0.06, abs(dd - rad))) * (1.0 - ph);
    }
  }
  // Magicka 2's: a translucent bluish wet patch (blue water lying on the stone, not just a darker floor)
  vec3 c = vec3(0.06, 0.16, 0.28) + vec3(0.6, 0.78, 0.9) * (sheen + rip * 0.9 * uRain);
  float a = m * uWet * 0.5;
  return vec4(c * a, a);
}`;

/**
 * Puddles (shallow aqua water lying in the low spots, drying with a damp ring): the floor's
 * water cells (SurfGrid's alpha), sampled linear filtered so neighbouring cells melt into one round-edged shape, their
 * edge broken by noise; clear aqua water with a pale rim and a slow ripple, a dark damp margin round it as it dries.
 */
const PUDDLE = /* glsl */ `
uniform sampler2D uGrid; uniform vec4 uSurfDims; uniform vec2 uSurfSize; uniform float uClock;
vec4 decal(vec3 wp) {
  vec2 uv = (wp.xz - uSurfDims.xy) / (uSurfDims.z * uSurfSize);
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
  // dry cells (alpha 0) stay clear: the edge noise fades in with the grid's own value, so no specks lie on dry floor
  float g = texture(uGrid, uv).a;
  if (g <= 0.01) return vec4(0.0);
  float wv = g + (vnoise3(vec3(wp.xz * 1.8, 7.0)) - 0.5) * 0.35 * smoothstep(0.01, 0.12, g);
  if (wv <= 0.15) return vec4(0.0);
  float damp = smoothstep(0.15, 0.3, wv), water = smoothstep(0.38, 0.48, wv);
  float rim = water * (1.0 - smoothstep(0.48, 0.58, wv));
  float rip = smoothstep(0.75, 0.95, vnoise3(vec3(wp.xz * 2.2, uClock * 0.6))) * 0.4;
  vec3 c = mix(vec3(0.07, 0.05, 0.03), vec3(0.18, 0.42, 0.55) + vec3(0.5, 0.6, 0.65) * rip, water) + vec3(0.6, 0.7, 0.75) * rim;
  float a = mix(damp * 0.28, 0.6, water);
  return vec4(c * a, a);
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
  float a = (col.x > 0.5 ? m * 0.9 : m * 0.95) * col.w;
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
  readonly S = { uFade: { value: 0 }, uClock: { value: 0 }, uMist: { value: 0 }, ...this.F };
  readonly D = { uC: { value: new THREE.Vector2() }, uR: { value: 1 }, uWet: { value: 0 }, uClock: { value: 0 }, uRain: { value: 0 }, uSheen: { value: 1 }, ...this.F };
  readonly P = { uMode: { value: 0 }, uAge: { value: 0 }, uR: { value: 1 }, uN: { value: 3 }, uH: { value: 3 }, uC: { value: new THREE.Vector3() }, ...this.F };
  private covered = '';

  constructor(seed: number, heightAt: HeightAt) {
    this.foam = new NovaRing({ look: FOAM, uniforms: this.S, columns: 256, soft: 0.1, order: 2 });
    this.wet = new GroundDecal({ look: WET, uniforms: this.D, order: -1, step: 0.2 }, heightAt);
    this.drops = new ParticleBatch({ motion: DROPS, look: DROP_LOOK, cap: N_DROPS, uniforms: this.P, order: 5, soft: 0.1 });
    this.drops.u.uSeed.value = seed; this.drops.count = N_DROPS;
    this.foam.mesh.name = 'water.foam'; this.wet.mesh.name = 'water.wet'; this.drops.mesh.name = 'water.drops';
    this.group.add(this.foam.mesh, this.wet.mesh, this.drops.mesh);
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
  /** The wet floor's drifting pale sheen (default 1). */
  sheen?: number;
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
  s.S.uFade.value = fade; s.S.uClock.value = p.clock; s.S.uMist.value = 0;
  s.foam.mesh.visible = fade > 0 && front > 0.2;
  if (s.foam.mesh.visible) s.foam.place(cx, cy, front, (douse ? 0.6 : 1.1 + 0.15 * R) * (0.5 + 0.5 * fade) * (1 + Math.abs(p.lead)), 0.25 * (1 - fade), heightAt);
  // the beads
  s.drops.mesh.visible = b >= 0 && b < 1;
  s.P.uMode.value = douse ? 1 : 0; s.P.uAge.value = Math.max(0, b); s.P.uR.value = R; s.P.uN.value = Math.min(5, Math.max(1, R - 1));
  s.P.uC.value.set(p.beadX, heightAt(p.beadX, p.beadY), p.beadY);
  // the wet floor behind the front, drying from its edge
  const wet = b < 0 ? 0 : Math.min(1, front / Math.max(R, 0.1)) * (1 - Math.max(0, Math.min(1, (b - W.wetHold) / W.wetDry)));
  s.cover(p.key, p.coverX ?? p.wetX, p.coverY ?? p.wetY, R);
  s.D.uC.value.set(p.wetX, p.wetY); s.D.uR.value = Math.max(0.3, Math.min(front, R)); s.D.uWet.value = wet; s.D.uClock.value = p.clock; s.D.uRain.value = 0; s.D.uSheen.value = p.sheen ?? 1;
  s.wet.mesh.visible = wet > 0;
  if (lights && fade > 0.3) lights.add(cx, g + 0.5, cy, 0x9fdcff, 0.6 * fade, R + 1);
}

/** Water's splash's front (u from its centre) at age b: drawWaterSplash's, for a look that moves its centre with it. */
export function waterSplashFront(R: number, b: number): number {
  const T = W.throw * Math.max(0.8, Math.sqrt(R / 3));
  return b < 0 ? 0 : RING.r0 + (R * 1.05 - RING.r0) * easeDrag(b, T, W.drag);
}

/** How far from the party (u) the puddle sheet reaches at least where the floor is wet, and the grid (u) its box is snapped out to. */
const PUDDLE_REACH = 64, PUDDLE_SNAP = 4;
/**
 * The puddle sheet's box: round the wet cells and no further than PUDDLE_REACH from the party, so it is never the
 * whole floor (a sheet over a 746 x 466 u map is 2.8 million triangles a frame); null while nothing near is wet.
 * Snapped out, so a puddle drying at its edge doesn't rebuild the sheet each frame (a rebuild asks the ground's height
 * at every vertex).
 * why: code/2026-12-16-frame-cost-by-map-size
 */
export function puddleSheet(w: World, wet: Rect | null): Rect | null {
  if (!wet) return null;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s]) continue;
    x0 = Math.min(x0, w.bodies.x[s]); x1 = Math.max(x1, w.bodies.x[s]); z0 = Math.min(z0, w.bodies.y[s]); z1 = Math.max(z1, w.bodies.y[s]);
  }
  if (x1 < x0) return null;
  // the reach moves in steps of half itself, so a party walking through a wide wet floor rebuilds the sheet rarely
  const q = PUDDLE_SNAP, R = PUDDLE_REACH, h = R / 2, r: Rect = {
    x0: Math.max(Math.floor(wet.x0 / q) * q, Math.floor((x0 - R) / h) * h), z0: Math.max(Math.floor(wet.z0 / q) * q, Math.floor((z0 - R) / h) * h),
    x1: Math.min(Math.ceil(wet.x1 / q) * q, Math.ceil((x1 + R) / h) * h), z1: Math.min(Math.ceil(wet.z1 / q) * q, Math.ceil((z1 + R) / h) * h),
  };
  return r.x1 > r.x0 && r.z1 > r.z0 ? r : null;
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
  /** The puddles over the whole floor, once a grid is given. */
  private puddles: GroundDecal | null = null;
  private PU = { uGrid: { value: null as THREE.Texture | null }, uSurfDims: { value: new THREE.Vector4() }, uSurfSize: { value: new THREE.Vector2() }, uClock: { value: 0 } };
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
      if (g.extra === EL.water && !has(g.x, g.y, g.owner)) this.bursts.push({ kind: 'burst', rec: { tick, who: g.owner, x: g.x, y: g.y, r: g.r, seed: tick % 9973, path: [] }, face: 0, half: Math.PI });
    }
    for (const e of w.events) {
      // a Stone burst carrying Water: small Water rings bursting out of the line as the spines reach them
      if (e.kind === 'move' && stoneExtra(e) === EL.water && e.who >= 0 && e.who < MAX_SEATS && !this.bursts.some((b) => b.rec.cast === tick && b.rec.who === e.who)) {
        for (const p of stonePops(e)) this.bursts.push({ kind: 'burst', rec: { tick: tick + p.wait, cast: tick, who: e.who, x: p.x, y: p.y, r: p.r, seed: (tick * 41 + Math.round(p.x * 13 + p.y * 7)) % 9973, path: [] }, face: 0, half: Math.PI });
      }
      if (e.kind === 'move' && isWaterBurst(e) && e.who >= 0 && e.who < MAX_SEATS && !has(e.x, e.y, e.who)) {
        const face = Math.atan2((e.y2 ?? e.y) - e.y, (e.x2 ?? e.x) - e.x);
        this.bursts.push({ kind: 'burst', rec: { tick: tick + heldTicks(e.els), cast: tick, who: e.who, x: e.x, y: e.y, r: e.amount ?? 2.5, seed: tick % 9973, path: [] }, face, half: (e.half ?? 0.17) * Math.PI * 2 });
      }
      if (e.kind === 'cast' && e.who >= 0 && e.who < MAX_SEATS && w.seats.active[e.who] && isDouse(specOf(w, e.who))) {
        const bx = w.bodies.x[e.who], by = w.bodies.y[e.who];
        if (!has(bx, by, e.who)) this.bursts.push({ kind: 'douse', rec: { tick, who: e.who, x: bx, y: by, r: 1.1, seed: tick % 9973, path: [] }, face: 0, half: Math.PI });
      }
    }
    this.bursts.prune(tick);
  }

  rewind(tick: number): void { this.rings.rewind(tick); this.bursts.rewind(tick); }

  /** Draw at time t (s, the sim clock); rain is read live from the world's zones, puddles from `grid` (the floor's cells). */
  update(w: World, t: number, lights: SpellLights | null, grid: { grid: THREE.DataTexture | null; dims: THREE.Vector4; gridSize: THREE.Vector2; wet: Rect | null } | null = null): void {
    if (grid?.grid) {
      if (!this.puddles) {
        this.puddles = new GroundDecal({ look: PUDDLE, uniforms: this.PU, order: -2, step: 0.5 }, this.heightAt);
        this.puddles.mesh.name = 'water.puddles';
        this.group.add(this.puddles.mesh);
      }
      this.PU.uGrid.value = grid.grid; this.PU.uSurfDims.value.copy(grid.dims); this.PU.uSurfSize.value.copy(grid.gridSize); this.PU.uClock.value = t;
      this.puddles.cover(puddleSheet(w, grid.wet));
    }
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
    return bi;
  }

  /** Rain over every rain zone: falling streaks, the wet floor with ripples, a misty veil at the edge. */
  private drawRain(w: World, t: number): void {
    const z = w.zones;
    let n = 0;
    for (let k = 0; k < z.type.length; k++) {
      if (!liveZone(w, k, ZONE.rain)) continue;
      let pure = true;
      for (let e = 1; e <= N_EL; e++) if (e !== EL.water && z.els[k * N_EL + e - 1] > 0) pure = false;
      if (!pure) continue;
      const s = this.rain.at(n++), x = z.x[k], y = z.y[k], r = z.r[k], g = this.heightAt(x, y);
      const fade = Math.min(1, z.life[k] / 30);
      s.group.visible = true;
      s.F.uFace.value = 0; s.F.uHalf.value = Math.PI;
      // the veil kept faint and low, so the rain reads inside the column rather than at its border
      s.S.uFade.value = 0.4 * fade; s.S.uClock.value = t; s.S.uMist.value = 1;
      s.foam.mesh.visible = true;
      s.foam.place(x, y, r, 1.6, 0, this.heightAt);
      s.drops.mesh.visible = true;
      s.P.uMode.value = 2; s.P.uAge.value = t; s.P.uR.value = r; s.P.uH.value = 3.2; s.P.uC.value.set(x, g, y);
      s.cover(`rain:${k}:${x}:${y}`, x, y, r);
      s.D.uC.value.set(x, y); s.D.uR.value = r; s.D.uWet.value = 0.9 * fade; s.D.uClock.value = t; s.D.uRain.value = 1;
      s.wet.mesh.visible = true;
    }
    this.rain.hideFrom(n);
  }

  reset(): void { this.rings.reset(); this.bursts.reset(); this.slots.hideFrom(0); this.rain.hideFrom(0); }
  dispose(): void {
    this.slots.dispose(); this.rain.dispose(); this.puddles?.dispose();
    this.balls[0].geometry.dispose(); (this.balls[0].material as THREE.Material).dispose();   // every bubble shares them
  }
}
