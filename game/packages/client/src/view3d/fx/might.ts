/**
 * What more runes add to any blast, whatever its element: from two runes the ground answers it. Dust rolls out past its
 * edge, chips of the floor are thrown up and out (more, bigger and higher a rune), a light in the spell's colour washes
 * over the floor further than the blast itself, and at four and five runes the view gives a short jolt.
 * A beam of two runes or more chips at what it strikes for as long as it holds it, more and bigger a rune.
 * One rune adds nothing, so a small spell stays small. Earth's quake, geyser and rock kick up their own (earth-ground.ts,
 * earth-impact.ts).
 *
 * A pure function of the time since the blast and its seed, so a frozen moment and a rollback draw the same.
 */
import * as THREE from 'three';
import { EL, MAX_SEATS, placeReach, ringReach, specOf, type World, inSeat } from '@wizard-sim/sim';
import type { HeightAt } from './decal';
import { arcaneBeams } from './arcane';
import { DustMesh, paramGrid } from './dust-mesh';
import { blinkArea, burstSpec, isZoneBlast } from './from-sim';
import { GeyserWatch } from './geyser';
import type { SpellLights } from './lights';
import { rockGeometry, stoneMaterial } from './rock-mesh';
import { palOf } from './standins';
import { TickList } from './tick-list';

/** One blast: when (sim tick), its middle, its reach and runes, the s its edge takes to run out there (the dust and chips leave as it passes); `face` and `half` (rad) its fan (half π: all round). */
interface Blast { tick: number; x: number; z: number; r: number; n: number; face: number; half: number; run: number; col: THREE.Color; seed: number; soft: boolean }

/** What a beam knocks off where it strikes, on one beat of CHIP_BEAT ticks: from height `h` (u over the floor), flying back along `face`. */
interface Chipped { tick: number; slot: number; x: number; z: number; h: number; n: number; face: number; seed: number }
/** Ticks between a beam's beats, how long its chips live (s), and the tick of its channel they start on: when its line has arrived. */
const CHIP_BEAT = 5, CHIP_LIFE = 1.3, CHIP_FROM = 14;

/** Blasts drawn at once, and the chips of all of them together. */
const SLOTS = 6, CHIPS = 6 * 56;
const LIFE = 2.6, DUST = 1.5, GRAV = 18, JOLT = 0.3;
const h01 = (a: number, b: number): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** The runes' worth of might that a Blink charged by its way (CASTING.blinkCharge) adds to what its elements do as it lands. */
const came = (at: { charged: number } | undefined): number => Math.round(3 * (at?.charged ?? 0));

/** A roll of dust along the blast's edge: out past it, swelling as it slows; on a fan, only across it. */
const ROLL = /* glsl */ `
uniform vec3 uC; uniform float uR, uT, uLife, uTube, uFace, uHalf;
void shape(vec2 q, out vec3 wp, out vec3 nrm, out float age) {
  float th = uFace + (q.x * 2.0 - 1.0) * uHalf, ph = q.y * 6.2832, go = 1.0 - exp(-uT * 6.0);
  float ends = uHalf > 3.1 ? 1.0 : smoothstep(0.0, 0.18, q.x) * smoothstep(1.0, 0.82, q.x);
  vec3 rd = vec3(cos(th), 0.0, sin(th));
  float lump = vnoise3(vec3(rd.xz * 3.5, uSeed * 0.01));
  float tube = uTube * (0.25 + 0.95 * go) * (0.25 + 1.3 * lump * lump) * ends;
  nrm = rd * cos(ph) + vec3(0.0, sin(ph), 0.0);
  wp = uC + rd * (uR * (0.88 + 0.16 * go) + 0.5 * lump * go) + vec3(0.0, tube * 0.5 + 0.5 * uT, 0.0) + vec3(nrm.x * 1.3, nrm.y, nrm.z * 1.3) * tube;
  age = clamp(uT / uLife, 0.0, 1.0);
}`;

export class Might {
  /** The dust: in the effects scene. */
  readonly group = new THREE.Group();
  /** The chips: in the world scene, lit by the sun and the spell lights. */
  readonly meshes = new THREE.Group();
  private readonly list = new TickList<Blast>((b) => b, () => LIFE);
  private readonly chipped = new TickList<Chipped>((b) => b, () => CHIP_LIFE);
  private readonly blasts = new GeyserWatch();
  private readonly grid = paramGrid(64, 10);
  private readonly dust: DustMesh[] = [];
  private readonly chips: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3(); private readonly s = new THREE.Vector3();

  constructor(private readonly heightAt: HeightAt) {
    for (let i = 0; i < SLOTS; i++) {
      const d = new DustMesh(ROLL, this.grid, { uC: { value: new THREE.Vector3() }, uR: { value: 1 }, uT: { value: 0 }, uLife: { value: DUST }, uTube: { value: 0.3 }, uFace: { value: 0 }, uHalf: { value: Math.PI } }, { freq: 2.3, body: -0.06, order: 1 });
      d.mesh.visible = false; d.mesh.name = 'might.dust';
      d.u.uOpacity.value = 0.6;   // a haze off the ground, not clods of it
      this.dust.push(d); this.group.add(d.mesh);
    }
    this.chips = new THREE.InstancedMesh(rockGeometry(37, 0, [1, 0.6, 0.85], 3), stoneMaterial(0.8), CHIPS);
    this.chips.name = 'might.chips'; this.chips.castShadow = true; this.chips.frustumCulled = false; this.chips.count = 0;
    this.meshes.add(this.chips);
  }

  /** After each sim step (shown or replayed): the blasts of two runes or more that went off on it. */
  afterStep(w: World): void {
    const tick = w.clock[0];
    const add = (x: number, z: number, r: number, n: number, el: number, face = 0, half = Math.PI, soft = false, run = el === EL.arcane ? 0.22 : (0.34 * r) / 4.2): void => {
      if (n < 2 || el === EL.earth || this.list.items.some((b) => b.tick === tick && b.x === x && b.z === z)) return;
      this.list.push({ tick, x, z, r, n: Math.min(5, n), face, half, soft, run, col: new THREE.Color(...palOf(el).mid), seed: (tick * 31 + Math.round(x * 17 + z * 7)) % 9973 });
    };
    for (const g of this.blasts.afterStep(w)) if (g.blast) add(g.x, g.y, g.r, g.n, EL.arcane);
    for (const e of w.events) {
      if (e.who < 0 || e.who >= MAX_SEATS || !inSeat(w, e.who)) continue;
      const cast = specOf(w, e.who);
      if (e.kind === 'cast') {   // (the Lightning ring tells only of the bodies it zaps)
        const at = blinkArea(w, e.who, cast), sp = at?.spec ?? cast;
        if (sp.shape === 'discharge') add(at?.x ?? w.bodies.x[e.who], at?.y ?? w.bodies.y[e.who], ringReach(sp), sp.formN + came(at), sp.look || sp.form, 0, Math.PI, sp.heal, 0.12);
      } else if (e.kind === 'burst') {
        const sp = burstSpec(w, e, cast);
        if (sp.shape === 'nova' && !isZoneBlast(w, e)) add(e.x, e.y, e.amount ?? 4, sp.formN + (sp === cast ? 0 : came(blinkArea(w, e.who, cast))), sp.look || sp.form, 0, Math.PI, sp.heal);
      } else if (e.kind === 'move' && e.text === 'imbue' && cast.form !== EL.earth) {
        add(e.x, e.y, e.amount ?? 2.5, cast.power, cast.look || cast.form, Math.atan2((e.y2 ?? e.y) - e.y, (e.x2 ?? e.x) - e.x), (e.half ?? 0.17) * Math.PI * 2, cast.heal);
      } else if (e.kind === 'zap' && cast.shape === 'strike' && e.y2 !== undefined && Math.abs(e.y2 - e.y - 6) < 1e-3) add(e.x2 ?? e.x, e.y2, placeReach(cast), cast.formN, cast.look, 0, Math.PI, cast.heal, 0.03);
    }
    for (const b of tick % CHIP_BEAT ? [] : arcaneBeams(w)) {
      if (b.n < 2 || !b.hit || b.age * 60 < CHIP_FROM || this.chipped.items.some((c) => c.tick === tick && c.slot === b.slot)) continue;
      this.chipped.push({ tick, slot: b.slot, x: b.x + Math.cos(b.ang) * b.reach, z: b.z + Math.sin(b.ang) * b.reach, h: 1.2, n: b.n, face: b.ang + Math.PI, seed: (tick * 17 + b.slot * 101) % 9973 });
    }
    this.list.prune(tick); this.chipped.prune(tick);
  }

  rewind(tick: number): void { this.list.rewind(tick); this.chipped.rewind(tick); }
  reset(): void { this.list.reset(); this.chipped.reset(); this.blasts.reset(); }

  /** The view's jolt at time t (s): none under four runes, a short one at four, a little more at five. */
  shake(t: number): THREE.Vector3 | null {
    let o: THREE.Vector3 | null = null;
    for (const b of this.list.items) {
      const a = t - b.tick / 60;
      if (b.n < 4 || b.soft || a < 0 || a > JOLT) continue;
      const amp = 0.06 * (b.n - 3) * (1 - a / JOLT) ** 2;
      o ??= new THREE.Vector3();
      o.x += amp * Math.sin(a * 85 + b.seed); o.y += amp * 0.6 * Math.sin(a * 110 + b.seed * 2.1); o.z += amp * Math.cos(a * 75 + b.seed);
    }
    return o;
  }

  /** Where `group` and `meshes` belong, to put them back. */
  private readonly homes = new Map<THREE.Object3D, THREE.Object3D>();

  /** In its scenes, or out of them: hidden parts are still walked every frame. */
  private stand(on: boolean): void {
    for (const g of [this.group, this.meshes]) {
      if (g.parent && !on) { this.homes.set(g, g.parent); g.removeFromParent(); }
      else if (!g.parent && on) this.homes.get(g)?.add(g);
    }
  }

  /** Draw at time t (s, the sim clock). `warming`: the stage is compiling its shaders, and must find these too. */
  update(t: number, lights: SpellLights | null, warming = false): void {
    this.stand(warming || this.list.items.length + this.chipped.items.length > 0);
    const live = this.list.items.filter((b) => { const a = t - b.tick / 60; return a >= 0 && a < LIFE; }).slice(-SLOTS);
    let k = 0;
    this.dust.forEach((d, i) => {
      const b = live[i], a = b ? t - b.tick / 60 : 0;
      const da = b ? a - b.run * 0.8 : 0;
      d.mesh.visible = !!b && !b.soft && da > 0 && da < DUST;
      if (!b) return;
      const g = this.heightAt(b.x, b.z);
      (d.u.uC.value as THREE.Vector3).set(b.x, g, b.z);
      d.hill.lay(this.heightAt, b.x, b.z, b.r);
      d.u.uR.value = b.r; d.u.uT.value = Math.max(0, da); d.u.uTube.value = 0.12 + 0.13 * b.n; d.u.uFace.value = b.face; d.u.uHalf.value = b.half;
      d.u.uSeed.value = b.seed % 997; d.u.uSalt.value = (b.seed % 61) * 1.7; d.u.uClock.value = a;
      const mid = b.half < 3 ? b.r * 0.5 : 0;
      if (a < 0.45) lights?.add(b.x + Math.cos(b.face) * mid, g + 1.2 + 0.3 * b.n, b.z + Math.sin(b.face) * mid, b.col, 7 * b.n * (1 - a / 0.45) ** 1.5, b.r * 1.7 + 2);
      if (!b.soft) k = this.throwChips(b, a, k);
    });
    for (const c of this.chipped.items) k = this.throwOff(c, t - c.tick / 60, k);
    this.chips.count = k;
    this.chips.instanceMatrix.needsUpdate = true;
  }

  /** Blast b's chips at age a, from instance k; returns the next free one. */
  private throwChips(b: Blast, a: number, k: number): number {
    const share = b.half < 3 ? 0.6 : 1, count = Math.round((b.n - 1) * 14 * share);
    for (let i = 0; i < count && k < CHIPS; i++) {
      const sd = b.seed + i * 13, th = b.face + (h01(sd, 1) * 2 - 1) * b.half, at = 0.35 + 0.6 * h01(sd, 2), s = a - b.run * at;
      if (s < 0) continue;
      const size = (0.05 + 0.11 * h01(sd, 3) ** 2) * (0.8 + 0.14 * b.n), vy = (2.2 + 3 * h01(sd, 4)) * (0.7 + 0.13 * b.n), out = 1.5 + 2.5 * h01(sd, 5);
      const land = (2 * vy) / GRAV, tf = Math.min(s, land), d = b.r * at + out * tf, x = b.x + Math.cos(th) * d, z = b.z + Math.sin(th) * d;
      const gone = Math.min(1, Math.max(0, (s - land - 0.9 - 0.5 * h01(sd, 6)) / 0.4));
      if (gone >= 1) continue;
      this.q.setFromEuler(this.e.set(h01(sd, 7) * 6 + 11 * tf, h01(sd, 8) * 6, h01(sd, 9) * 6 + 7 * tf));
      this.m.compose(this.v.set(x, this.heightAt(x, z) + size * 0.5 + Math.max(0, vy * tf - 0.5 * GRAV * tf * tf), z), this.q, this.s.setScalar(size * (1 - gone)));
      this.chips.setMatrixAt(k++, this.m);
    }
    return k;
  }

  /** What a beam knocked off on one beat, at age a, from instance k; returns the next free one. */
  private throwOff(c: Chipped, a: number, k: number): number {
    if (a < 0 || a > CHIP_LIFE) return k;
    for (let i = 0; i < c.n - 1 && k < CHIPS; i++) {
      const sd = c.seed + i * 13, th = c.face + (h01(sd, 1) * 2 - 1) * 1.5, v = (1.6 + 2.6 * h01(sd, 2)) * (0.8 + 0.1 * c.n), vy = 1.5 + 3.2 * h01(sd, 4);
      const size = (0.035 + 0.07 * h01(sd, 3) ** 2) * (0.7 + 0.16 * c.n), land = (vy + Math.sqrt(vy * vy + 2 * GRAV * c.h)) / GRAV, tf = Math.min(a, land);
      const x = c.x + Math.cos(th) * v * tf, z = c.z + Math.sin(th) * v * tf, gone = Math.min(1, Math.max(0, (a - land - 0.25 * h01(sd, 6)) / 0.35));
      if (gone >= 1) continue;
      this.q.setFromEuler(this.e.set(h01(sd, 7) * 6 + 13 * tf, h01(sd, 8) * 6, h01(sd, 9) * 6 + 9 * tf));
      this.m.compose(this.v.set(x, this.heightAt(x, z) + size * 0.5 + Math.max(0, c.h + vy * tf - 0.5 * GRAV * tf * tf), z), this.q, this.s.setScalar(size * (1 - gone)));
      this.chips.setMatrixAt(k++, this.m);
    }
    return k;
  }

  dispose(): void { for (const d of this.dust) d.dispose(); this.grid.dispose(); this.chips.geometry.dispose(); (this.chips.material as THREE.Material).dispose(); }
}
