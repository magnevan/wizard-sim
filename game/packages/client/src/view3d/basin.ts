/**
 * The dry basin, drawn (sim basin.ts): the handcart burning by the well and its black frame after, the water that hangs
 * in the source gathering under hands, the boat stranded in the mud, water coming up the chain of buckets, down the channel and out of the
 * lion's mouth, and the basin filling. All of it is read from w.basin, so a rollback needs nothing undone. The machinery is
 * in basin-parts.ts.
 *
 * The channel's water and the basin's are the kit's own (kit-water.ts), cut off past where they have come (creeping), so each
 * runs out from its source with an uneven, foaming edge; the basin's also rises.
 * why: code/2026-12-23-the-pond-is-a-rule
 */
import * as THREE from 'three';
import { BA, BASIN, BASIN_PHASE, BP, basinStoneLit, KIND, MAX_SEATS, SURF, T, basinLevel, basinPhase, basinSite, basinTicks, byWell, surfAt, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { TP_TIME, kitMat, kitModel } from '../world/kit-render';
import { clearEdgeGrass, tuftCards } from '../world/kit-ground';
import { smokeMesh } from '../world/kit-smoke';
import { waterMesh } from '../world/kit-water';
import { model } from '../art/model-pose';
import { BUCKET_MODEL } from './bodies-track';
import { BodyBurn } from './fx/body-burn';
import { BARE_STEPS } from './fx/fire-floor';
import type { SpellLights } from './fx/lights';
import type { Warded } from './fx/ward';
import { TRAIL } from './flame';
import { MAX } from './fx/statuses';
import { Keeper } from './keeper';
import { Scorch } from './basin-scorch';
import { BucketChain, NOISE, SOURCE, WATER_VERTEX, WaterArms, basinModel, running } from './basin-parts';
import { WaterStream } from './water-stream';
import { programKey } from '../world/program-key';

/** u the water stands over the basin's floor once it is full (up to the dark line on its steps: kit-render.ts WATERLINE), and as the first of it creeps in. */
const FULL = 1.05, FIRST = 0.16;
/** u the sheet's outline is from the basin's middle: in behind the wall's face, under its coping. */
const SHEET = 17.7;
/** The source's light: its colour, and how far out the web of it on the stone under the stream reaches, u. */
const LIGHT = 0x35b4d2, GLOW = 2.65;
/** The light the mended well throws on the steps and the grass, faint enough that the arms round it stay bronze: from between the arms and from in front of them (u out from the well, u up, how strong, how far it reaches). */
const THROWS = [[0, 0, 2.6, 7, 6], [1.4, 2.8, 2.4, 10, 4]] as const;
/** Clumps of sedge in the mud, u from the basin's middle, and the share of its water that hides them. */
const SEDGE = [[-9.5, -8], [-4.5, -10.5], [4, -11.5], [-12.5, 1.5], [-6, 6.5], [1.5, 9.5], [9, 5.5], [-1, -4], [12, -3.5]] as const, DROWNED = 0.75;
/** The chain of buckets, u from the well (greybox.py `bucket-chain`), and u back from it to the solid ground it stands level with. */
const CHAIN_AT = [15.8, -4] as const, ARM_FOOT = 5;
/** The lion's head at the end of the channel: its size to the model's, u it stands back from the spout's place, how far under the coping its slab is sunk, and what brings its pale marble to the coping's stone. */
const LION = { scale: 1.15, back: 0.25, sunk: 0.12, stone: 0xd2ad78 } as const;
/** The handcart: its size to the kit's. */
const CART = 0.72;
/** The smoke off what is left of it (m, s): two thin threads. */
const SMOKE = { z: 0, r: 0.12, puffs: 7, life: 5, rise: 1.9, drift: 0.7, grow: 0.75, lit: '#c9c4bd', shade: '#77747a' } as const;
/** u from the well's middle to the foot of its steps, which the fire laps at but doesn't char. */
const STEPS = 3.5;
/** Tongues standing in the fire round the well (sim basin.ts BASIN.burns), counted from the well: x, y, u tall, u in radius. Tallest and closest between the cart and the steps. */
const ROUND = [
  [-3.9, 2.2, 1.7, 0.55], [-2.9, 2.5, 1.5, 0.5], [-1.6, 3.9, 1.9, 0.6], [-0.7, 4.6, 1.5, 0.55], [-1.7, 5.1, 1.3, 0.5], [0.5, 4.2, 1.7, 0.55], [1.5, 4.7, 1.25, 0.5], [0.5, 5.6, 1.1, 0.45],
  [-4.6, 3.4, 1.2, 0.45], [-4.4, 0.8, 1.4, 0.5], [-4.5, -0.9, 0.95, 0.42], [-3.2, -3.2, 1.05, 0.45], [2.3, 3.6, 1.2, 0.45], [4.1, 2.3, 1.4, 0.5], [4.7, 0.9, 1.05, 0.45], [4.5, -1, 0.85, 0.4],
  [2.9, -3.5, 0.95, 0.42], [0.4, -4.4, 0.8, 0.4], 
  [5.3, 2.5, 1.3, 0.48], [6.4, 2.2, 1.45, 0.5], [7.6, 2.5, 1.6, 0.52], [8.3, 3.5, 1.5, 0.5], [7.8, 4.4, 1.05, 0.42], [8.5, 5.1, 1.2, 0.45], [7.9, 6.1, 0.85, 0.4], [7.7, 7.1, 0.5, 0.32], [2.6, 7.1, 0.5, 0.32],
] as const;
/** The cart's fire: u along it, u up, u tall, u in radius. Low, and BEHIND u to the far side of it, so the torchbearers in it stand dark before it. */
const FIRES = [[0.8, 0.7, 0.75, 0.45], [-0.8, 0.7, 0.65, 0.45], [0, 0.85, 0.9, 0.5]] as const, BEHIND = 0.4;
/** The channel from the chain house to the spout, counted from the well. */
const CHANNEL = [[8, -4], [-4, -4], [-8, 0]] as const;
/** How wide its water is to each side (past its banks, which cover the rest), how deep, and how long the way is, u. */
const BED = 2.6, DEEP = 0.2, LONG = 17;
/** The stream out of the spout: u up it starts, u/s out and u/s² down (as steep as reads well), u thick. It clears the steps. */
const POUR = { up: 0.72, ahead: 0.45, out: 5.2, fall: 6, r: 0.25 };
/** s the cart takes to burn down once the well is steady. */
const DIES = 2.2;
/** u from the basin's middle to the nearest wizard within which it is drawn, and from one of the small fires, which lead a good way off. */
const NEAR = 70, FIRE_NEAR = 45, GLOW_NEAR = 45;

const vec4s = (): THREE.Vector4[] => Array.from({ length: MAX }, () => new THREE.Vector4());
const ease = (k: number): number => { const e = Math.max(0, Math.min(1, k)); return e * e * (3 - 2 * e); };
type Ground = (x: number, y: number) => THREE.Vector3;

/** How high the boat's rim is over its keel; which way it lies in the mud (open to the camera) and how deep it floats, u. */
const BOAT_RIM = 0.95;
const LIES = 0.3, DRAFT = 0.42;
/** It lies keel up over whoever hides under it. The two who come out lift it to look, u up and radians over, and throw it off them: s each takes, and u it goes up. It lands the right way up. */
const LIFT = { up: 1.25, over: 0.95, rises: 0.35, falls: 0.6, high: 1.3 };
/** How far they have lifted it, and how far it has come round since they threw it off, 0 to 1 each. */
export function lifted(w: World): [number, number] {
  const p = basinPhase(w), s = p > BASIN_PHASE.lesson ? Infinity : p < BASIN_PHASE.lesson ? -1 : w.basin!.state[BA.t] / 60;
  return [ease(s / LIFT.rises), Math.max(0, Math.min(1, (s - BASIN.peeks) / LIFT.falls))];
}

/** Whether any wizard is within `d` u of (x, y). */
function within(w: World, x: number, y: number, d: number): boolean {
  const b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard && Math.hypot(b.x[s] - x, b.y[s] - y) < d) return true;
  return false;
}

export class BasinView {
  private group = tag(new THREE.Group(), 'bodies');
  private cart = new THREE.Group();
  private smoke = new THREE.Group();
  private wood: THREE.MeshStandardMaterial[] = [];
  private boat = new THREE.Group();
  private lion = new THREE.Group();
  private arms = new WaterArms();
  private stream = new WaterStream(SOURCE.hangs);
  private chain = new BucketChain();
  private keeper = new Keeper();
  private scorch: Scorch | null = null;
  private glow = glowing();
  private pour: Pour | null = null;
  private gas = { uP: { value: vec4s() }, uS: { value: vec4s() }, uS2: { value: vec4s() }, uClock: { value: 0 } };
  private burn = new BodyBurn(MAX, this.gas);
  private sedge: THREE.Group | null = null;
  private sheet: Creep | null = null;
  private run: Creep | null = null;

  constructor(parent: THREE.Object3D, private fx: THREE.Object3D) {
    this.arms.group.add(this.glow);
    fx.add(this.stream.group);
    const hull = new THREE.Group();
    basinModel('boat', (m) => { m.position.y = -BOAT_RIM; hull.add(m); });
    hull.add(boards());
    this.boat.add(hull);
    basinModel('spout', (m) => { m.scale.setScalar(LION.scale); m.position.set(0, -LION.sunk, -LION.back); m.traverse((q) => { const mat = (q as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; mat?.color.setHex(LION.stone); }); this.lion.add(m); });
    this.cart.rotation.y = -0.6;
    this.boat.rotation.y = 0.5;
    for (const x of [-0.6, 0.5]) { const m = smokeMesh(SMOKE, 1 / 0.6, 3 + x); m.position.set(x, 1, 0); this.smoke.add(m); }
    this.group.add(this.smoke, this.cart, this.boat, this.lion, this.arms.group, this.chain.group);
    parent.add(this.group);
    fx.add(this.burn.mesh);
  }

  /** Whom the keeper's stone wards, while she can be seen. */
  warded(): readonly Warded[] { return this.group.visible ? this.keeper.warded : []; }

  /** Before the world is drawn: the stream's own small picture (view3d.ts hands it to the effects' stage). */
  readonly before = (r: THREE.WebGLRenderer, eye: THREE.Camera): void => { if (this.group.visible) this.stream.melt(r, eye); };

  /** Put the source in the scenes, or take it out: every node there costs time each frame, hidden or not. */
  private stand(here: boolean): void {
    for (const [o, on] of [[this.arms.group, this.group], [this.stream.group, this.fx]] as const) if (here !== !!o.parent) { if (here) on.add(o); else o.removeFromParent(); }
  }

  hide(): void { BARE_STEPS.value.z = 0; this.group.visible = this.stream.group.visible = false; this.scorch?.sync(0); this.burn.count = 0; }

  /** `loading`: behind the loading screen, where whatever stands in the scenes is compiled. */
  sync(w: World, now: number, ground: Ground, loading: boolean): void {
    const o = basinSite(w.def)!, t = now / 1000, st = w.basin!.state, p = basinPhase(w);
    const near = within(w, o.mid[0], o.mid[1], NEAR);
    this.water(w, ground);
    if (!near) this.scorch?.sync(0);
    this.group.visible = near;
    // out of the scene while nobody is near: a hidden group's matrices would still be updated every frame
    if (near !== !!this.keeper.group.parent) { if (near) this.group.add(this.keeper.group); else this.keeper.group.removeFromParent(); }
    this.stand(near || loading);
    BARE_STEPS.value.set(o.well[0], o.well[1], STEPS);
    this.fire(w, t, ground, near, (x, y) => within(w, x, y, FIRE_NEAR));
    if (!near) { this.stream.group.visible = false; return; }
    for (const slug of BUCKET_MODEL) model(slug);   // (asked for before they are in the picture)
    // the water rights the boat and lifts it
    const hull = this.boat.children[0], full = ease(basinLevel(w)), floats = ease(full * 1.6 - 0.6), [up, over] = lifted(w);
    this.boat.position.copy(ground(...byWell(w, BASIN.boat)));
    hull.rotation.x = (over < 1 ? Math.PI + LIFT.over * up + (Math.PI + LIES - LIFT.over) * over : LIES * (1 - floats)) + 0.04 * floats * Math.sin(t * 1.1);
    hull.position.y = (over < 1 ? (0.05 + LIFT.up * up) * (1 - over) + 0.62 * over + LIFT.high * 4 * over * (1 - over) : 0.62) + (FULL + 0.95 - DRAFT - 0.62) * floats + 0.03 * floats * Math.sin(t * 1.5);
    const foot = this.arms.group.position.copy(ground(...o.well));
    foot.y -= SOURCE.floor;   // (what stands there is the top of its steps)
    const steady = p > BASIN_PHASE.well, hands = Math.min(1, st[BA.hands] / T(BASIN.hands)), much = steady ? 1 : 0.85 * hands;
    this.arms.sync(steady ? 1 : hands, p >= BASIN_PHASE.lesson, t);
    this.stream.group.position.set(o.well[0], foot.y + SOURCE.floor + SOURCE.hangs, o.well[1]);
    this.stream.sync(much, t);
    this.chain.group.position.copy(ground(o.well[0] + CHAIN_AT[0] - ARM_FOOT, o.well[1] + CHAIN_AT[1])).x += ARM_FOOT;
    this.chain.sync(p >= BASIN_PHASE.lesson, t);
    this.keeper.sync(w, t, ground, basinStoneLit(w) ? 1 : 0);
    this.lion.position.copy(ground(...o.spout));
    this.lion.rotation.y = Math.atan2(o.mid[0] - o.spout[0], o.mid[1] - o.spout[1]);
    if (!this.sedge) {
      this.sedge = sedge(this.group, ground, o.mid);
      const { x, z } = this.lion.position;
      clearEdgeGrass(x - 0.6, x + 3, z - 1.2, 2);   // (under the slab behind the lion)
    }
    this.sedge.visible = basinLevel(w) < DROWNED;
    this.glow.visible = much > 0;
    const { uK, uT, uStir } = (this.glow.material as THREE.ShaderMaterial).uniforms;
    uK.value = much; uT.value = t % 500; uStir.value = this.stream.stir;
  }

  /** The cart alight, and what is left of it: before anybody comes it stands there burning already. */
  private fire(w: World, t: number, ground: Ground, near: boolean, seen: (x: number, y: number) => boolean): void {
    const [cx, cy] = byWell(w, BASIN.cart), o = basinSite(w.def)!.well, p = basinPhase(w), at = ground(cx, cy);
    const left = p <= BASIN_PHASE.well ? 1 : p === BASIN_PHASE.calm ? 1 - ease(basinTicks(w) / T(DIES)) : 0;
    this.cart.position.copy(at);
    if (!this.wood.length && (this.wood = cart(this.cart)).length) this.lion.add(...plinth());   // (once the kit's art is there)
    this.smoke.position.copy(at);
    this.smoke.visible = left < 0.5;
    if (near && !this.scorch && this.wood.length) this.fx.add((this.scorch = new Scorch(o, STEPS, (x, y) => ground(x, y).y)).mesh);
    if (near) this.scorch?.sync(0.72 + 0.28 * left);
    this.cart.scale.y = 0.62 + 0.38 * left;   // (burnt through, it sags and stays there)
    for (const m of this.wood) { m.color.setScalar(0.035 + 0.365 * left); m.emissiveIntensity = 0.1 * left; }
    const { uP, uS, uS2, uClock } = this.gas, st = w.basin!.state;
    uClock.value = t;
    let count = 0;
    // the small fires that lead there, and the ones the last torchbearer dropped
    const small = (x: number, y: number, seed: number) => {
      if (!seen(x, y)) return;
      const up = ground(x, y).y;
      for (const [dx, dy, h, r] of TRAIL) {
        if (count === MAX) return;
        const n = count++;
        uP.value[n].set(x + dx, up + 0.15, y + dy, h);
        uS.value[n].set(1, 0, 0, 0);
        uS2.value[n].set(0, r, seed * 3.1 + 40 + n * 2.7, 0);
      }
    };
    if (p === BASIN_PHASE.well) BASIN.fires.forEach((f, n) => { const [x, y] = byWell(w, f); if (surfAt(w, x, y) === SURF.fire) small(x, y, n); });
    for (let n = 0; n < st[BA.drops]; n++) {
      const x = w.basin!.at[BP.drops + 2 * n], y = w.basin!.at[BP.drops + 2 * n + 1];
      if (st[BA.lit] & (1 << n) && surfAt(w, x, y) === SURF.fire) small(x, y, n + 5); // (out the moment its floor is: the sim lets go of it only at its next feeding)
    }
    if (near && left > 0.02 && p >= BASIN_PHASE.well) ROUND.forEach(([x, y, h, r], k) => {
      if (count === MAX || (p === BASIN_PHASE.well && surfAt(w, o[0] + x, o[1] + y) !== SURF.fire)) return;
      const n = count++;
      uP.value[n].set(o[0] + x, ground(o[0] + x, o[1] + y).y + 0.1, o[1] + y, h * (0.3 + 0.7 * left));
      uS.value[n].set(Math.max(0.1, left), 0, 0, 0);
      uS2.value[n].set(0, r, k * 1.9 + 70, 0);
    });
    if (near && left > 0.02) FIRES.forEach(([x, y, h, r], k) => {
      const n = count++;
      uP.value[n].set(cx + x, at.y + y * this.cart.scale.y, cy - BEHIND, h * (0.3 + 0.7 * left));
      uS.value[n].set(Math.max(0.1, left), 0, 0, 0);
      uS2.value[n].set(0, r, k * 2.7 + 11, 0);
    });
    this.burn.count = count;
  }

  /** The channel's water, the stream and the basin's: made with the room, unseen, so their shaders are ready by the time they run. */
  private water(w: World, ground: Ground): void {
    const o = basinSite(w.def)!, p = basinPhase(w), front = w.basin!.at[BP.front], runs = p >= BASIN_PHASE.lesson;
    if (!this.sheet) {
      const m = ground(...o.mid), s = ground(...o.spout), at = CHANNEL.map(([x, y]) => ground(o.well[0] + x, o.well[1] + y));
      const ring = Array.from({ length: 64 }, (_, i): [number, number] => { const a = (i / 64) * Math.PI * 2; return [m.x + Math.cos(a) * SHEET, m.z + Math.sin(a) * SHEET]; });
      this.sheet = creeping(waterMesh([ring], 0, [1e4, 1e4], TP_TIME), ground(...o.lands), m.y);
      this.run = creeping(waterMesh([ribbon(at.map((q): Pt => [q.x, q.z]), BED)], 0, [1e4, 1e4], TP_TIME, 8, undefined, [-1, 0.2]), at[0], Math.min(...at.map((q) => q.y)) + DEEP);
      this.pour = new Pour(s, m);
      this.group.add(this.sheet.group, this.run.group, this.pour.group);
    }
    if (!this.sheet || !this.run || !this.pour) return;
    this.sheet.group.visible = front > 0;
    this.sheet.front.value = front;
    this.sheet.group.position.y = this.sheet.y + FIRST + (FULL - FIRST) * ease(basinLevel(w));
    this.pour.sync(front > 0, front > 0 ? this.sheet.group.position.y : this.sheet.y);
    this.run.group.visible = runs;
    this.run.front.value = p === BASIN_PHASE.lesson ? (LONG * basinTicks(w)) / T(BASIN.channel) : 3 * LONG;
  }
}

/** The well's light on what stands round it, from the spell effects' pool (fx/lights.ts), so nothing is compiled for it. */
export function basinGlow(w: World, lights: SpellLights, height: (x: number, y: number) => number): void {
  const o = w.basin && basinSite(w.def), p = basinPhase(w);
  if (!o || p < BASIN_PHASE.well || !within(w, o.well[0], o.well[1], GLOW_NEAR)) return;   // (the pool is small: only while somebody could see it)
  const k = p > BASIN_PHASE.well ? 1 : 0.4 * Math.min(1, w.basin!.state[BA.hands] / T(BASIN.hands)), up = height(...o.well);
  for (const [x, y, z, strength, reach] of THROWS) lights.still(o.well[0] + x, up + z, o.well[1] + y, LIGHT, k * strength, reach);
}

/** The sedge in the dry mud: at each place a few long tufts close together. */
function sedge(group: THREE.Group, ground: Ground, mid: readonly [number, number]): THREE.Group {
  const roots: number[] = [], fans: number[] = [];
  SEDGE.forEach(([x, y], n) => {
    for (let k = 0; k < 6; k++) {
      const a = n * 1.3 + k * 2.4, r = 0.12 + 0.07 * k, p = ground(mid[0] + x + Math.cos(a) * r, mid[1] + y + Math.sin(a) * r * 0.7), s = 0.85 + 0.12 * ((n * 3 + k * 5) % 4);
      roots.push(p.x, p.y, p.z);
      fans.push(s, s * 1.05, (k % 2 ? 1 : -1) * (8 + ((n + k) % 4)));
    }
  });
  const g = tuftCards(roots, fans);
  group.add(g);
  return g;
}

/** The boat's floor boards, clear of the water it floats in. */
function boards(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2).scale(2.1, 1, 0.78), new THREE.MeshStandardMaterial({ color: 0x5a4630, roughness: 0.95 }));
  m.position.y = DRAFT + 0.14 - BOAT_RIM; m.receiveShadow = true;
  return m;
}
/** The block the lion's head is set in, with its coping, on a slab over the channel's end (w, h, d, u up, u behind the head, u across). It is narrower than the head's own slab, so their sides never lie in one plane. */
const BLOCK = [[1.8, 1.95, 1.2, 0.8, 0.36, 0], [2.36, 0.24, 1.4, 1.85, 0.4, 0], [3.9, 0.9, 2.4, -0.2, 1, -0.4]] as const;
function plinth(): THREE.Mesh[] {
  const stone = kitMat('smooth-stone') ?? new THREE.MeshStandardMaterial({ color: 0xc9ab7c, roughness: 0.92 }), back = -LION.back - 0.6 * LION.scale;
  return BLOCK.map(([w, h, d, y, z, x]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stone); m.position.set(x, y, back - z); m.castShadow = m.receiveShadow = true; return m; });
}

/** The kit's handcart into `g`, in wood of its own that can burn black; none until the kit's models are there. */
function cart(g: THREE.Group): THREE.MeshStandardMaterial[] {
  const made = kitModel('cart'), out: THREE.MeshStandardMaterial[] = [];
  if (!made) return out;
  made.scale.multiplyScalar(CART);
  made.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { const own = (m.material as THREE.MeshStandardMaterial).clone(); own.emissive.setHex(0xff5a10); m.material = own; m.castShadow = true; out.push(own); } });
  g.add(made);
  return out;
}

/** The source's light on the stone under the stream: a wandering web, as water throws it. */
function glowing(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CircleGeometry(GLOW, 40).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uK: { value: 0 }, uT: { value: 0 }, uStir: { value: 0 }, uC: { value: new THREE.Color(LIGHT) } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: WATER_VERTEX,
    fragmentShader: `uniform float uK, uT, uStir; uniform vec3 uC; varying vec2 vUv; varying vec3 vW, vN; ${NOISE}
    void main() {
      vec2 d = (vUv - 0.5) * 2.0, q = d + 0.12 * vec2(n2(d * 3.0 + uT * 0.3), n2(d * 3.0 - uT * 0.27 + 5.0));
      float a = n2(q * 5.2 + vec2(uT * 0.7, -uT * 0.4)), b = n2(q * 5.2 + vec2(-uT * 0.5, uT * 0.6) + 9.0), out1 = smoothstep(1.0, 0.25, length(d));
      float web = pow(max(0.0, 1.0 - abs(a - b) * 1.35), 6.0) * out1 * (0.5 + 0.5 * uStir);
      gl_FragColor = vec4(uC * web * 2.3 * uK, 0.3 * out1 * uK);   // (the light through it, in its own shade)
    }` }));
  m.position.y = SOURCE.floor + 0.03;
  return m;
}

/** The stream that falls from the spout to the water under it, with foam where it lands. */
class Pour {
  readonly group = new THREE.Group();
  private low = { value: 0 };
  private foam: THREE.Mesh;
  private readonly out: THREE.Vector2;
  private readonly top: number;

  constructor(private from: THREE.Vector3, mid: THREE.Vector3) {
    this.out = new THREE.Vector2(mid.x - from.x, mid.z - from.z).normalize();
    this.from = from = new THREE.Vector3(from.x + this.out.x * POUR.ahead, from.y, from.z + this.out.y * POUR.ahead);
    this.top = from.y + POUR.up;
    const arc = Array.from({ length: 14 }, (_, k) => { const t = (k / 13) * 0.9; return new THREE.Vector3(from.x + this.out.x * POUR.out * t, this.top - 0.5 * POUR.fall * t * t, from.z + this.out.y * POUR.out * t); });
    const stream = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arc), 26, POUR.r, 10), running(this.low));
    this.foam = new THREE.Mesh(new THREE.CircleGeometry(1.6, 32).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { uT: TP_TIME }, vertexShader: WATER_VERTEX, transparent: true, depthWrite: false, fragmentShader: `
      uniform float uT; varying vec2 vUv; varying vec3 vW, vN; ${NOISE}
      void main() {
        vec2 q = vUv - 0.5; float d = length(q) * 2.0, a = atan(q.y, q.x);
        float s = mod(uT, 200.0); vec2 w = q / max(d, 0.08);   // (noise drifting outward, with no seam round the back)
        float puff = n2(w * 5.0 + vec2(d * 4.0 - s * 1.6, 3.0)) * 0.55 + n2(w * 9.0 + vec2(7.0, d * 8.0 - s * 2.4)) * 0.45;
        float core = smoothstep(0.55, 0.1, d + 0.6 * (puff - 0.5)), lace = smoothstep(0.5, 0.8, puff) * smoothstep(1.0, 0.5, d);
        gl_FragColor = vec4(vec3(0.86, 0.95, 0.93), min(0.92, core + 0.6 * lace));
      }` }));
    this.foam.renderOrder = 3;
    this.group.add(stream, this.foam);
  }

  /** `low`: the height of the water it lands in. */
  sync(on: boolean, low: number): void {
    this.group.visible = on;
    this.low.value = low;
    const u = POUR.out * Math.sqrt((2 * Math.max(0.05, this.top - low)) / POUR.fall);
    this.foam.position.set(this.from.x + this.out.x * u, low + 0.12, this.from.z + this.out.y * u);
  }
}

type Pt = [number, number];
/** Water that has come `front` u from its source so far; `y` is its bed's height. */
interface Creep { group: THREE.Object3D; front: { value: number }; y: number }

/** Cuts the water of `body` off past `front` u from `from`: tongues of it run ahead, with foam along the edge. */
function creeping(body: THREE.Object3D, from: THREE.Vector3, y: number): Creep {
  const front = { value: 0 }, mat = (body.children[0] as THREE.Mesh).material as THREE.Material, made = mat.onBeforeCompile.bind(mat), key = programKey(mat);
  mat.onBeforeCompile = (sh, r) => {
    made(sh, r);
    Object.assign(sh.uniforms, { bnFront: front, bnFrom: { value: new THREE.Vector2(from.x, from.z) } });
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float bnFront;\nuniform vec2 bnFrom;\nfloat bnWet = 0.0;')
      .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n        if (bnWet > 0.0) diffuseColor.a = 0.5 * bnWet;')
      .replace('diffuseColor.rgb = c;', `
        float bnD = bnFront * (0.86 + 0.28 * valueNoise(normalize(vWPos.xz - bnFrom + 1e-4) * 2.6 + 7.0)) + 0.5 * valueNoise(vWPos.xz * 1.7 + t * 0.25) - distance(vWPos.xz, bnFrom);
        if (bnD < -0.7) discard;
        float bnLace = valueNoise(vWPos.xz * 5.0 - t * 0.4);
        c = mix(c, wFoamC, 0.85 * (1.0 - smoothstep(0.05, 0.6, bnD - 0.5 * bnLace)) * mix(0.6, 1.0, bnLace));
        if (bnD < 0.0) { bnWet = 1.0 + bnD / 0.7; c = vec3(0.05, 0.035, 0.03); }   // the mud it has just wetted
        diffuseColor.rgb = c;`);
  };
  mat.customProgramCacheKey = () => `${key()}|creeps`;
  body.position.y = y;
  return { group: body, front, y };
}

/** The outline of a strip `half` u to each side of the line through `at`, square at both ends. */
function ribbon(at: readonly Pt[], half: number): Pt[] {
  const side = (e: number): Pt[] => at.map(([x, y], n) => {
    const [ax, ay] = at[Math.max(0, n - 1)], [bx, by] = at[Math.min(at.length - 1, n + 1)], l = Math.hypot(bx - ax, by - ay);
    return [x - (e * half * (by - ay)) / l, y + (e * half * (bx - ax)) / l];
  });
  return [...side(1), ...side(-1).reverse()];
}
