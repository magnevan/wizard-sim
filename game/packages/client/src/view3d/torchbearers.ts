/**
 * What the goblins with torches (sim archetypes.ts `torchbearer`) carry, and where they go when Water beats them. The goblin itself
 * is drawn with the other bodies (bodies.ts), smaller, stooped and one arm up (torchbearerBodyFx); here it gets the straw on its
 * back and the torch in its hand, whose flame shrinks as Water soaks it. Soaked through it is dead to the sim, and drawn on: bowled
 * over, up again without a flame, and off, away from the wizards and over the nearest wall. why: code/2026-12-23-beaten-goblins-run-off-in-the-view
 *
 * The straw is one draw for all of them, as are the torches, the flames and the steam. All of it is read from the world, but for
 * the beaten: those come from the deaths of the last few seconds.
 */
import * as THREE from 'three';
import { AI, ARCH, BASIN, BASIN_PHASE, BA, BTAG, EL, EV, baskingIn, FTAG, KIND, MAX_BODIES, MAX_SEATS, T, SLIPPED, basinPhase, bringsTo, byWell, catchesIn, soakOf, clipRay, type World } from '@wizard-sim/sim';
import gearUrl from '../../../../content/assets/torchbearer/gear.glb?url';
import { modelLoader } from '../world/gltf';
import { liveMeta, model, type Inst, type LivePose } from '../art/model-pose';
import { pathTime } from '../art/live-pose';
import { tag } from '../census';
import type { Bodies3D } from './bodies';
import { TORCHBEARER } from './bodies-track';
import type { BodyFx } from './fx/infusion';
import { ParticleBatch } from './fx/particles';
import { TickList } from './fx/tick-list';
import { simX, simY } from './scene-map';
import { yardLeap } from './yard-fire';
import { lifted } from './basin';

/** Drawn at once, alive and running off; how many flames and puffs of steam each has. */
const MAX = 40, MAX_OFF = 20, FLAMES = 16;
/** The steam puffs: how many places the shader holds, and particles in each. */
export const PUFF_PLACES = MAX + MAX_OFF, PUFFS = 14;
/** s its steam rises. */
const STEAM = 1.5;
const TAU = Math.PI * 2;

/** Radians its ears hang soaked and standing, are swept back at a run, and flap by. */
const EARS = { droops: 1.15, idle: 0.15, flies: 0.4, flaps: 0.14 } as const;
/** How far it stoops (radians) and how high its torch arm points; the same with straw held over its head, reaching into the cart's fire, and under the boat it lifts. */
const HOLDS = { stoop: 0.55, torch: 0.85, carry: 1.35, snatch: [0.6, 0.05], lift: [0.6, 0.35] } as const;
/** Round a fire: how fast the torch is waved at a run (radians/s), how far it stoops then, and how high its torch arm points and waves (radians); s one turn of its standing moves lasts, and how fast its skip is played. */
const CAPER = { beat: 9, stoop: 0.25, torch: 1.2, wave: 0.3, turn: 4.6, skip: 1.6 } as const;
/** u/s below which it stands. */
const STANDS = 0.3;
/** Under the boat before they lift it: u from the boat's middle, and u they keep down for the hull to cover them; how big their flames are under it. */
const HIDES = { near: 1.6, down: 1, flame: 0.45 } as const;
/** One beaten by Water, s: down, up on its feet by, and the run eased into over; u it is bowled over; u/s it runs; the clip of its fall by the time; s it takes to vanish at the end. */
const OFF = { up: 1.25, lies: 0.7, eases: 0.3, thrown: 0.9, speed: 7.5, falls: [[0, 0.2], [0.3, 1], [0.7, 1.75]], rises: [0.1, 1.35], goes: 0.3 } as const;
/** Its way out: u it looks for a wall, by how many ways; u it counts a way worse that leads at a wizard; u long and high it hops; u it runs on beyond, and has to be able to. */
const WAY = { far: 20, ways: 12, shy: 9, hop: 2.6, high: 1.7, on: 8, least: 2 } as const;
/** u the ground passes under the feet in one loop of the run clip. */
const STRIDE = 1.1;

/** s its own clip of that name lasts. */
const CLIP_S = (name: string): number => liveMeta(TORCHBEARER.model)?.clips[name]?.duration ?? 1;

const still = (w: World, i: number): boolean => w.bodies.frozen[i] > 0 || w.bodies.down[i] > 0;
const isBearer = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.torchbearer;
/** Has it come to the log cart to light its stick there (sim slipped.ts)? */
const atCart = (w: World, i: number): boolean => w.flame?.tag[i] === FTAG.late;
/** Is it one of the two under the boat as the water comes, lifting it to look out (sim basin.ts)? */
const peeks = (w: World, i: number): boolean => !!w.basin && w.basin.tag[i] === BTAG.last && basinPhase(w) === BASIN_PHASE.lesson && w.basin.state[BA.t] < T(BASIN.peeks);
/** How far down it keeps, u: under the stranded boat, until that is lifted. */
function hides(w: World, i: number): number {
  if (peeks(w, i)) return HIDES.down * (1 - lifted(w)[0]);
  if (!w.basin || basinPhase(w) !== BASIN_PHASE.calm) return 0;
  const [x, y] = byWell(w, BASIN.boat), d = Math.hypot(w.bodies.x[i] - x, w.bodies.y[i] - y);
  return HIDES.down * Math.max(0, Math.min(1, 2 * (1 - d / HIDES.near)));
}
/** Can a torch be seen in its hand, and does it burn? */
const bare = (w: World, i: number): boolean => bringsTo(w, i) >= 0;
/** How far its stick has caught, 0 to 1. */
const caught = (w: World, i: number): number => (atCart(w, i) ? Math.max(0, 1 - Math.max(0, catchesIn(w, i)) / SLIPPED.flares) : 1);

/** How its ears hang and are swept back (radians): soaked, they droop; running, they fly. */
const earsAt = (wet: number, speed: number, t: number): [number, number] => {
  const run = Math.min(1, speed / 5) * (1 - 0.6 * wet);
  return [EARS.droops * wet + EARS.idle * (1 - run) + EARS.flaps * run * Math.sin(t * 22), EARS.flies * run];
};
/** How it holds itself over what every goblin does: stooped, its torch up; its arm is its own while it strikes. */
export function torchbearerBodyFx(w: World, i: number, alpha: number): BodyFx | null {
  if (!isBearer(w, i)) return null;
  const b = w.bodies, leap = yardLeap(w, i, alpha), t = (b.aiT[i] + alpha) / 60, ai = b.ai[i];
  const fx: BodyFx = { lift: (leap?.up ?? 0) - hides(w, i), ...(leap ? { off: [leap.x, leap.y] as const } : {}), lean: 0, away: [1, 0], flash: 0, props: [] };
  fx.ears = earsAt(soakOf(w, i), Math.hypot(b.vx[i], b.vy[i]), w.clock[0] / 60 + i);
  if (b.down[i] > 0) return fx;
  const free = ai === AI.windup ? 1 - Math.min(1, t / 0.15) : ai === AI.cooldown ? Math.max(0, Math.min(1, (t - 0.35) / 0.3)) : 1;
  if (peeks(w, i)) return { ...fx, stoop: HOLDS.lift[0], reach: [1, 1, HOLDS.lift[1]] };
  if (bringsTo(w, i) >= 0) return { ...fx, stoop: 0.2, reach: [1, 1, HOLDS.carry] };
  if (atCart(w, i)) return Math.hypot(b.vx[i], b.vy[i]) < 1 ? { ...fx, stoop: HOLDS.snatch[0], reach: [0, 1, HOLDS.snatch[1]] } : { ...fx, stoop: HOLDS.stoop, reach: [0, 1, HOLDS.torch] };
  const now = (w.clock[0] + alpha) / 60 + i * 1.7, speed = Math.hypot(b.vx[i], b.vy[i]);
  if (baskingIn(w, i) >= 0) {
    // round a fire: every other one skips and the rest run with the torch waving; standing, they hop with both arms up or swing the torch round
    if (speed < STANDS) { const u = now % CAPER.turn; return { ...fx, ...(u < CLIP_S('hop') ? { move: 'hop', t: u } : { move: 'cheer', t: Math.min(CLIP_S('cheer'), u - CLIP_S('hop')) }), walk: 'whole' }; }
    const waves = CAPER.torch + CAPER.wave * Math.sin(now * CAPER.beat);
    return { ...fx, ...(i & 1 ? { move: 'skip', t: (now * CAPER.skip) % CLIP_S('skip') } : { stoop: CAPER.stoop }), reach: [0, free, waves] };
  }
  // nobody to go for: it holds the torch out and looks round by its light
  if (speed < STANDS && free === 1 && ai !== AI.windup && ai !== AI.cooldown && b.target[i] < 0) return { ...fx, move: 'look', t: (now * 1.4) % CLIP_S('look'), walk: 'whole' };
  return { ...fx, stoop: HOLDS.stoop, reach: [0, free, HOLDS.torch + 0.08 * Math.sin(w.clock[0] / 9 + i * 2)] };
}

/** How big the bundle is drawn, how far up from the hips to the neck, and u behind them: all of the back, wider than the shoulders, with the head pushed out in front of it. */
const BUNDLE = { size: 1.12, up: 0.5, back: 0.36 } as const;
/** u from the grip of a torch to where its flame stands. */
const TIP = 0.8;
type Gear = Record<'straw' | 'torch', THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>;
let gearModel: Promise<Gear> | null = null;
/** The straw and the torch (tools/sprites-3d/torch_gear.py), fetched once and tried again until they come. */
function loadGear(use: (g: Gear) => void): void {
  const get = (): Promise<Gear> => modelLoader().loadAsync(gearUrl).then(({ scene }) => ({ straw: scene.getObjectByName('straw'), torch: scene.getObjectByName('torch') }) as Gear)
    .catch((e) => { console.warn('the torch goblins have no straw or torches yet', e); return new Promise((r) => setTimeout(r, 5000)).then(get); });
  void (gearModel ??= get()).then(use);
}
const DRY = new THREE.Color(1, 1, 1), SODDEN = new THREE.Color(0.3, 0.27, 0.3), CHARRED = new THREE.Color(0.25, 0.25, 0.28);

const FLAME_MOTION = /* glsl */ `
uniform vec4 uAt[${MAX}];    // the head of each torch: x, y, z, how strong its flame is
uniform vec4 uBack[${MAX}];  // which way it streams (x, z), how fast its bearer goes (u/s), its seed
uniform float uTime;
Particle emitParticle(float k, float back) {
  Particle o = P0();
  int i = int(k) / ${FLAMES};
  float n = mod(k, ${FLAMES}.0), s = uAt[i].w, seed = uBack[i].w * 7.0 + n;
  if (s < 0.04) return o;
  float life = 0.34 + 0.2 * rnd(seed, 1.0), at = uTime / life + rnd(seed, 2.0), q = max(0.0, fract(at) - back / life), turn = floor(at);
  float a = rnd(seed + turn * 3.1, 3.0) * 6.2831853, r = 0.09 * sqrt(rnd(seed + turn * 1.7, 4.0));
  // up off the torch, and left behind as its bearer runs
  float t = q * life, rise = (1.7 + 1.3 * rnd(seed + turn, 5.0)) * (0.5 + 0.5 * s);
  o.pos = uAt[i].xyz + vec3(cos(a) * r, -0.08 + rise * t, sin(a) * r) + vec3(uBack[i].x, 0.0, uBack[i].y) * (uBack[i].z * 0.42 * t - 0.03);
  o.pos += vec3(sin(uTime * 15.0 + seed * 2.3), 0.4 * sin(uTime * 19.0 + seed * 1.3), cos(uTime * 17.0 + seed * 1.7)) * 0.1 * q;
  o.size = (0.29 + 0.11 * rnd(seed, 6.0)) * (1.0 - 0.8 * q) * smoothstep(-0.1, 0.12, q) * (0.35 + 0.65 * s); o.aspect = 0.9; o.stretch = 0.055;
  if (n > float(${FLAMES - 4})) {   // the last three are sparks: small, and thrown further
    o.pos.y += 0.9 * t; o.pos += vec3(cos(a), 0.0, sin(a)) * 0.9 * t; o.size = 0.045 * s * (1.0 - q); o.stretch = 0.02;
  }
  o.col = vec4(q, rnd(seed, 7.0), s, 0.0); o.alive = true;
  return o;
}`;
const FLAME_LOOK = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  // a tongue: round at its foot, drawn to a point where it is going (uv.y 1)
  float w = 0.9 * sqrt(max(0.0, 1.0 - uv.y * uv.y)) * mix(1.0, 0.45, smoothstep(-0.6, 0.9, uv.y)), e = 1.0 - smoothstep(w * 0.3, w + 0.02, abs(uv.x));
  float n = vnoise3(vec3(uv.x * 2.2 + col.y * 40.0, uv.y * 2.0 - col.x * 3.0, col.y * 17.0));
  float a = e * smoothstep(1.0, 0.6, abs(uv.y)) * (1.0 - smoothstep(0.6, 1.0, col.x)) * smoothstep(0.0, 0.22, n - 0.5 * smoothstep(-0.5, 1.0, uv.y) - 0.25 * col.x + 0.26);
  // yellow at the heart, orange, red where it goes out: deeper than the kit's fireRamp, which a small flame on pale paving washes out
  float h = 0.75 * col.x + 0.45 * (1.0 - e) + 0.2 * col.y;
  vec3 c = mix(mix(vec3(2.2, 0.95, 0.03), vec3(1.5, 0.27, 0.006), smoothstep(0.05, 0.36, h)), vec3(0.7, 0.045, 0.002), smoothstep(0.4, 0.95, h));
  return vec4(c * a, a);
}`;
/** The fire a running one leaves behind it: how many drops of it are kept, particles in each, u it runs between two (further apart when more than `few` run, so that everybody's trail keeps its length), u/s it has to run, and s a drop is seen. */
const TRAIL = { drops: 180, each: 5, every: 0.38, few: 13, from: 1.6, lasts: 0.8 } as const;
const TRAIL_MOTION = /* glsl */ `
uniform vec4 uDrop[${TRAIL.drops}];  // where it fell: x, y, z, and s since (negative: none)
uniform float uTime;
Particle emitParticle(float k, float back) {
  Particle o = P0();
  int i = int(k) / ${TRAIL.each};
  float n = mod(k, ${TRAIL.each}.0), age = uDrop[i].w, seed = floor(uDrop[i].x * 37.0) + floor(uDrop[i].y * 53.0) + n * 7.3;
  bool ember = n > 2.5;
  float life = ember ? 0.4 + 0.4 * rnd(seed, 1.0) : 0.3 + 0.25 * rnd(seed, 1.0), q = (age - back) / life;
  if (age < 0.0 || q <= 0.0 || q >= 1.0) return o;
  float a = rnd(seed, 2.0) * 6.2831853, t = q * life;
  o.pos = uDrop[i].xyz + vec3(cos(a), 0.0, sin(a)) * 0.1;
  if (ember) {   // a spark: up and out, gone long before the ground (fire on the ground hurts, and this doesn't)
    o.pos += vec3(cos(a) * 0.6 * t + 0.08 * sin(uTime * 9.0 + seed), 0.9 * t - 0.7 * t * t, sin(a) * 0.6 * t);
    o.size = 0.07 * (1.0 - q * q); o.stretch = 0.035;
  } else {       // a lick of the flame, left hanging as it burns out
    o.pos += vec3(0.0, 0.7 * t - 0.15 * rnd(seed, 3.0), 0.0) + vec3(0.09 * sin(uTime * 12.0 + seed), 0.0, 0.0);
    o.size = (0.2 + 0.08 * rnd(seed, 4.0)) * (1.0 - 0.75 * q); o.aspect = 0.8; o.stretch = 0.04;
  }
  o.col = vec4(0.1 + 0.8 * q, rnd(seed, 5.0), 1.0, 0.0); o.alive = true;
  return o;
}`;
export const STEAM_MOTION = /* glsl */ `
uniform vec4 uPuff[${MAX + MAX_OFF}];  // x, y, z, and s since it went out; below 0, how hard it is being sprayed (0..-1)
uniform float uTime;
Particle emitParticle(float k, float back) {
  Particle o = P0();
  int i = int(k) / ${PUFFS};
  float n = mod(k, ${PUFFS}.0), seed = float(i) * 31.0 + n, age = uPuff[i].w, q, s = 1.0;
  if (age < 0.0) { q = fract(uTime / 0.7 + rnd(seed, 1.0)); s = -age * step(n, 5.0) * 0.55; }
  else { q = (age - 0.12 * rnd(seed, 1.0)) / (${STEAM.toFixed(1)} * (0.55 + 0.45 * rnd(seed, 2.0))); }
  if (q <= 0.0 || q >= 1.0 || s <= 0.0) return o;
  float a = rnd(seed, 3.0) * 6.2831853, out1 = (0.12 + 0.5 * rnd(seed, 4.0)) * sqrt(q);
  o.pos = uPuff[i].xyz + vec3(cos(a) * out1, 0.15 + (0.8 + 1.1 * rnd(seed, 5.0)) * (1.0 - (1.0 - q) * (1.0 - q)), sin(a) * out1);
  o.size = (0.16 + 0.32 * sqrt(q)) * (0.7 + 0.5 * rnd(seed, 6.0)) * s; o.rot = rnd(seed, 7.0) * 6.28 + q;
  o.col = vec4(q, rnd(seed, 8.0), 0.0, min(1.0, s * 1.5)); o.alive = true;
  return o;
}`;
export const STEAM_LOOK = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float n = fbm3(vec3(uv * 1.7 + col.y * 9.0, col.x * 1.6)), a = (1.0 - smoothstep(0.25, 1.0, length(uv) + (n - 0.5) * 0.9)) * (1.0 - smoothstep(0.35, 1.0, col.x)) * 0.75 * col.w;
  return vec4(mix(vec3(0.78, 0.8, 0.82), vec3(1.08), 0.5 + 0.5 * uv.y) * a, a);
}`;

/** One that Water beat: when and where, which way it was thrown (rad), its way out (rad), u to the wall it hops, and u beyond that it runs on (0: nothing in its way, it runs WAY.far). */
interface Off { tick: number; who: number; x: number; y: number; thrown: number; way: number; far: number; on: number }

/** The way out for one beaten at (x, y): to a near wall that it can run on behind, and not at a wizard. */
function wayOut(w: World, x: number, y: number): Pick<Off, 'way' | 'far' | 'on'> {
  const b = w.bodies;
  let best: Pick<Off, 'way' | 'far' | 'on'> = { way: 0, far: 0, on: 0 }, least = Infinity;
  for (let k = 0; k < WAY.ways; k++) {
    const way = (k / WAY.ways) * TAU, c = Math.cos(way), s = Math.sin(way), far = clipRay(w, x, y, c, s, WAY.far, -1, true)[0];
    let cost = far;
    for (let p = 0; p < MAX_SEATS; p++) if (b.kind[p] === KIND.wizard) { const dx = b.x[p] - x, dy = b.y[p] - y, d = Math.hypot(dx, dy) || 1; cost += WAY.shy * Math.max(0, (dx * c + dy * s) / d) * Math.min(1, 12 / d); }
    if (cost >= least) continue;
    const past = far + WAY.hop - 0.6, on = far >= WAY.far ? 0 : clipRay(w, x + c * past, y + s * past, c, s, WAY.on, -1, true)[0];
    if (far < WAY.far && on < WAY.least) cost += 15; // (a house, or another wall right behind it)
    if (cost < least) { least = cost; best = { way, far, on }; }
  }
  return best;
}
/** s it is to be seen. */
const lasts = (d: Off): number => OFF.up + (d.far + (d.on ? WAY.hop + d.on : 0)) / OFF.speed;

const M = new THREE.Matrix4(), BASIS = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export class TorchbearersView {
  private group = tag(new THREE.Group(), 'bodies');
  private straw: THREE.InstancedMesh;
  private sticks: THREE.InstancedMesh;
  private at = Array.from({ length: MAX }, () => new THREE.Vector4());
  private back = Array.from({ length: MAX }, () => new THREE.Vector4());
  private puff = Array.from({ length: MAX + MAX_OFF }, () => new THREE.Vector4());
  private flames: ParticleBatch;
  private steam: ParticleBatch;
  private trail: ParticleBatch;
  private drop = Array.from({ length: TRAIL.drops }, () => new THREE.Vector4(0, 0, 0, -1));
  /** The sim's clock (s) as each drop fell, the next to be used, and where each body last let one fall. */
  private fell = new Float64Array(TRAIL.drops).fill(-9);
  private next = 0;
  private last = new Map<number, THREE.Vector3>();
  /** How many ran in the last frame. */
  private running = 0;
  private off = new TickList<Off>((d) => d, () => 6);
  private bundles = 0;
  private torches = 0;

  /** `parent`: the scene; `fx`: the effects' scene (fx/stage.ts), where a place is the sim's own x and y and the scene's height. */
  constructor(parent: THREE.Object3D, private fx: THREE.Object3D) {
    model(TORCHBEARER.model); // on its way before the first of them comes
    const empty = new THREE.BufferGeometry(), mat = new THREE.MeshStandardMaterial();
    this.straw = new THREE.InstancedMesh(empty, mat, MAX + MAX_OFF);
    this.sticks = new THREE.InstancedMesh(empty, mat, MAX + MAX_OFF);
    for (const m of [this.straw, this.sticks]) { m.setColorAt(0, DRY); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; }
    this.flames = new ParticleBatch({ motion: FLAME_MOTION, look: FLAME_LOOK, uniforms: { uAt: { value: this.at }, uBack: { value: this.back }, uTime: { value: 0 } }, cap: MAX * FLAMES, soft: 0.08, order: 3 });
    this.steam = new ParticleBatch({ motion: STEAM_MOTION, look: STEAM_LOOK, uniforms: { uPuff: { value: this.puff }, uTime: { value: 0 } }, cap: (MAX + MAX_OFF) * PUFFS, soft: 0.25, order: 4 });
    this.trail = new ParticleBatch({ motion: TRAIL_MOTION, look: FLAME_LOOK, uniforms: { uDrop: { value: this.drop }, uTime: { value: 0 } }, cap: TRAIL.drops * TRAIL.each, soft: 0.08, order: 3 });
    this.trail.mesh.name = 'torchbearers.trail'; this.trail.count = 0;
    this.flames.mesh.name = 'torchbearers.flame'; this.steam.mesh.name = 'torchbearers.steam';
    this.flames.count = this.steam.count = 0;
    parent.add(this.group);
    loadGear((g) => { this.straw.geometry = g.straw.geometry; this.sticks.geometry = g.torch.geometry; this.straw.material = this.sticks.material = g.straw.material; this.group.add(this.straw, this.sticks); });
    fx.add(this.flames.mesh, this.steam.mesh, this.trail.mesh);
  }

  /** After each step, a replayed one too: what this tick brings replaces what was kept of it, so a kill a rewind took back leaves nothing; nor does one from a world whose clock was further on. */
  afterStep(w: World): void {
    const tick = w.clock[0];
    if (this.off.length) this.off.items = this.off.items.filter((d) => d.tick < tick);
    for (const e of w.events) {
      if (e.kind !== 'fizzle' || e.ev !== EV.death || e.look !== ARCH.torchbearer || e.el !== EL.water) continue;
      const dx = e.x2 ?? 0, dy = e.y2 ?? 0;
      this.off.push({ tick, who: e.who, x: e.x, y: e.y, thrown: dx || dy ? Math.atan2(dy, dx) : w.bodies.face[e.who] * TAU + Math.PI, ...wayOut(w, e.x, e.y) });
    }
    if (this.off.length) this.off.prune(tick);
  }

  rewind(tick: number): void { this.off.rewind(tick); }

  /** After the bodies are posed. `t` is the sim's clock (s), `ground` the scene point of the ground at a sim place. */
  sync(w: World, t: number, bodies: Bodies3D, ground: (x: number, y: number) => THREE.Vector3): void {
    const b = w.bodies;
    let n = 0, running = 0;
    this.bundles = this.torches = 0;
    for (const p of this.puff) p.w = 99;
    for (const d of bodies.drawn(w, ARCH.torchbearer)) {
      if (n >= MAX) break;
      const alive = d.dead < 0, low = alive && peeks(w, d.who), lit = alive ? (b.frozen[d.who] ? 0 : Math.max(0.15, 1 - 0.95 * d.wet)) * (low ? HIDES.flame * lifted(w)[0] : 1) * caught(w, d.who) : Math.max(0, 1 - d.dead / 0.4), empty = alive && bare(w, d.who);
      const tip = this.gear(d.inst, d.wet, !empty, d.dead < 0 ? 0 : Math.min(1, d.dead / 0.4), d.dead, 1, low ? 0.1 : alive && atCart(w, d.who) ? 0 : 0.9);
      if (!tip) continue;
      const speed = alive && !still(w, d.who) ? Math.hypot(b.vx[d.who], b.vy[d.who]) : 0;
      this.at[n].set(simX(tip.x), tip.y, simY(tip.z), empty ? 0 : lit);
      this.back[n].set(-Math.cos(d.face), -Math.sin(d.face), speed, d.who * 1.37);
      if (speed > TRAIL.from && lit > 0.5 && !empty) { running++; this.drops(d.who, this.at[n], t); }
      this.puff[n].set(simX(tip.x), tip.y - 0.3, simY(tip.z), d.wet > 0.05 ? -Math.min(1, 0.4 + d.wet) : 99);
      n++;
    }
    this.off.items.slice(-MAX_OFF).forEach((d, k) => {
      const age = t - d.tick / 60;
      if (age < 0 || age > lasts(d)) return;
      const inst = this.runsOff(d, age, bodies, ground);
      if (inst) this.gear(inst, 1, true, 0, -1, Math.min(1, (lasts(d) - age) / OFF.goes));
      this.puff[MAX + k].set(d.x, ground(d.x, d.y).y, d.y, age);
    });
    this.group.visible = this.bundles > 0;
    this.straw.count = this.bundles; this.sticks.count = this.torches;
    for (const m of [this.straw, this.sticks]) { m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
    this.flames.count = n * FLAMES;
    this.steam.count = this.puff.some((p) => p.w < STEAM) ? (MAX + MAX_OFF) * PUFFS : 0;
    this.running = running;
    let burns = false;
    for (let k = 0; k < TRAIL.drops; k++) { if (this.fell[k] > t + 0.5) this.fell[k] = -9; const age = t - this.fell[k]; this.drop[k].w = age >= 0 && age < TRAIL.lasts ? age : -1; burns ||= this.drop[k].w >= 0; }
    this.trail.count = burns ? TRAIL.drops * TRAIL.each : 0;
    this.trail.u.uTime.value = this.flames.u.uTime.value = this.steam.u.uTime.value = t;
  }

  /** Body `who` runs with its torch's head at `at`: a drop of fire is left wherever it has come far enough since the last. */
  private drops(who: number, at: THREE.Vector4, t: number): void {
    const last = this.last.get(who), far = last ? Math.hypot(at.x - last.x, at.y - last.y, at.z - last.z) : Infinity;
    if (far < TRAIL.every * Math.max(1, this.running / TRAIL.few)) return;
    if (last) last.set(at.x, at.y, at.z); else this.last.set(who, new THREE.Vector3(at.x, at.y, at.z));
    if (far > 4) return;   // (it has only just been given its torch, or its place in the world)
    this.drop[this.next].set(at.x, at.y, at.z, 0); this.fell[this.next] = t;
    this.next = (this.next + 1) % TRAIL.drops;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.fx.remove(this.flames.mesh, this.steam.mesh, this.trail.mesh);
    this.trail.dispose();
    this.straw.dispose(); this.sticks.dispose();
    this.flames.dispose(); this.steam.dispose();
  }

  /** The straw and the torch on a posed body, `wet` 0..1, `dead` s since it fell (-1: it stands), `size` 1 but as it vanishes, `upright` how far the torch is kept so. Returns the torch's tip (scene u). */
  private gear(inst: Inst, wet: number, torch: boolean, let_go: number, dead: number, size = 1, upright = 0.9): THREE.Vector3 | null {
    inst.root.updateWorldMatrix(true, true);
    const joint = (name: string): THREE.Vector3 | null => inst.root.getObjectByName(name)?.getWorldPosition(new THREE.Vector3()) ?? null;
    const hips = joint('Hips'), neck = joint('neck'), left = joint('LeftArm'), right = joint('RightArm'), elbow = joint('RightForeArm'), hand = joint('RightHand');
    if (!hips || !neck || !left || !right || !elbow || !hand) return null;
    // the back's own frame, whatever way it lies: up it, to its right, and out ahead
    const up = neck.clone().sub(hips).normalize(), side = right.clone().sub(left), ahead = up.clone().cross(side).normalize();
    side.crossVectors(ahead, up);
    const bulk = BUNDLE.size * size, sag = 1 - 0.28 * wet, at = hips.lerp(neck, BUNDLE.up).addScaledVector(ahead, -BUNDLE.back).addScaledVector(up, 0.02 - 0.12 * wet);
    this.straw.setMatrixAt(this.bundles, M.compose(at, Q.setFromRotationMatrix(BASIS.makeBasis(ahead, up, side)), S.set(bulk, bulk * sag, bulk)));
    this.straw.setColorAt(this.bundles++, TINT.copy(DRY).lerp(SODDEN, Math.min(1, wet * 1.1)));
    // the torch follows the forearm, and is kept rather upright while it is held
    const along = hand.clone().sub(elbow).normalize();
    const grip = hand.clone().addScaledVector(along, 0.1);
    along.addScaledVector(UP, upright * (1 - let_go)).normalize();
    if (dead > 0) along.y *= 1 - let_go;
    along.normalize();
    if (torch) {
      this.sticks.setMatrixAt(this.torches, M.compose(grip, Q.setFromUnitVectors(UP, along), S.setScalar(size)));
      this.sticks.setColorAt(this.torches++, TINT.copy(DRY).lerp(CHARRED, wet));
    }
    return grip.addScaledVector(along, TIP);
  }

  /** One that Water beat, `age` s after: bowled over, up, and off over the wall. */
  private runsOff(d: Off, age: number, bodies: Bodies3D, ground: (x: number, y: number) => THREE.Vector3): Inst | null {
    const thrown = OFF.thrown * (1 - (1 - Math.min(1, age / 0.35)) ** 2), run = Math.max(0, age - OFF.up + OFF.eases) * OFF.speed * Math.min(1, Math.max(0, age - OFF.up + OFF.eases) / OFF.eases / 2 + 0.5);
    // it was thrown aside, and comes back onto its line as it runs
    const aside = thrown * Math.max(0, 1 - run / 4), x = d.x + Math.cos(d.thrown) * aside + Math.cos(d.way) * run, y = d.y + Math.sin(d.thrown) * aside + Math.sin(d.way) * run;
    const at = ground(x, y), hop = d.on ? (run - (d.far - 1)) / WAY.hop : -1;
    if (hop > 0 && hop < 1) {   // from the ground this side of the wall to the ground behind it
      const from = ground(d.x + Math.cos(d.way) * (d.far - 1), d.y + Math.sin(d.way) * (d.far - 1)).y, to = ground(d.x + Math.cos(d.way) * (d.far - 1 + WAY.hop), d.y + Math.sin(d.way) * (d.far - 1 + WAY.hop)).y;
      at.y = from + (to - from) * hop + WAY.high * 4 * hop * (1 - hop);
    }
    const down = d.thrown + Math.PI, turn = Math.atan2(Math.sin(d.way - down), Math.cos(d.way - down)), runs = { move: 'run', t: ((run / STRIDE) % 1) * (model(TORCHBEARER.model)?.clips.get('run')?.duration ?? 0.5) };
    const base = { flash: false, props: [], now: age, hl: 0.05, ears: earsAt(1, 0, age) }, up = Math.max(0, Math.min(1, (age - OFF.lies) / (OFF.up - OFF.lies))), into = Math.max(0, Math.min(1, (age - OFF.up + OFF.eases) / OFF.eases));
    const pose: LivePose = age < OFF.lies ? { ...base, move: 'death', t: pathTime(OFF.falls, age), knock: 0.4, face: down }
      : age < OFF.up ? { ...base, move: 'rise', t: OFF.rises[0] + (OFF.rises[1] - OFF.rises[0]) * up, face: down + turn * up, move2: runs.move, t2: runs.t, w2: into }
      : { ...base, ...runs, face: d.way, stoop: 0.35, reach: [0.8, 0.8, 0.5 + 0.35 * Math.sin(age * 17)], ears: earsAt(1, OFF.speed, age) };
    return bodies.guest(d.tick * MAX_BODIES + d.who, TORCHBEARER.model, at, pose, TORCHBEARER.size * Math.max(0.01, Math.min(1, (lasts(d) - age) / OFF.goes)), 1);
  }
}
const TINT = new THREE.Color();

/** Does a torchbearer live in this world? */
export function anyTorchbearer(w: World): boolean {
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (isBearer(w, i)) return true;
  return false;
}
