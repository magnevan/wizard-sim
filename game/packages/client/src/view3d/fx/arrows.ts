/**
 * An archer's arrow (the sim's MISSILE.arrow): a wooden shaft with an iron head and pale vanes, the one its bow had nocked,
 * lit by the scene and casting its shadow, with the thin air streaks of a fast thing behind it (earth-streaks.ts). Its
 * colours are wood and iron and it gives no light, so it never reads as a spell.
 *
 * How it ends says what it met: on a body it breaks into splinters; off a guard, a wall or a barrier it is knocked back
 * and tumbles to the floor; at the end of its flight it dips and stands in the ground for a moment.
 *
 * The arrow of a bow you carry (MISSILE.shot) goes up and over everybody and comes down on the one it is for, trailing the colour of the runes in it.
 *
 * An hourglass that runs (sim gear.ts) is drawn here as well, with the same beads: golden sand that rises round whoever stands still with it.
 *
 * In flight it is drawn from the world as it is. The ends are remembered from the step they happened in; a rewind drops
 * those after its tick.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MAX_MISSILES, MAX_SEATS, MISSILE, N_EL, elementName, type World } from '@wizard-sim/sim';
import { AirPaths } from './air-path';
import type { HeightAt } from './decal';
import { EarthStreaks, type StreakRock } from './earth-streaks';
import { FILL_COLOR } from '../../hud-style';
import { inFlight, isArrow, isShot } from './from-sim';
import { potGone } from './fire-pots';
import { stoneMaterial } from './rock-mesh';

/** Flight height over the floor (u), the arrow's length, and the seconds before the end of its flight at which it starts to dip. */
const FLY_H = 1.2, LEN = 1.5, DIP = 0.3;
/** Seconds each end lasts: stood in the ground, knocked off something, splinters. The last SHRINK of it, it dwindles away. */
const LASTS = { ground: 1.4, knocked: 0.9, body: 0.45 } as const, SHRINK = 0.25;
/** How long its streaks are, x a rock's: about another arrow's length behind it, so it isn't lost over flowers. */
const STREAK = 2.4;
/** Arrows drawn at once, splinters an arrow breaks into, and splinters drawn at once. */
const CAP = 64, BEADS = CAP * 6, SPLINTERS = 7, CHIPS = 84;
/** A shot's top over its two ends (u): this much, and so much more for each u it goes. Beads of its trail, the share of the flight between two, and how far (u) each strays more than the one before. */
const SHOT = { top: 0.5, rise: 0.14, beads: 14, gap: 0.02, wild: 0.03 };
/** An hourglass's sand: grains, u out from the wizard at the floor and how high they go, turns on the way, seconds for it, and seconds to start. */
const SAND = { grains: 84, out: 1.25, top: 2.4, turns: 0.8, secs: 1.3, start: 0.35, color: 0xffb020 };
const WOOD = 0x9c5f2a, IRON = 0x868b97, VANE = 0xf4e6c4;

type End = keyof typeof LASTS;
/** An arrow's end: when, where, which way it flew, how, and what was in flight (a rewind puts it back). */
interface EndRec { tick: number; x: number; z: number; dx: number; dz: number; how: End; slot: number; was: Born }
/** An arrow seen leaving: where and when, its velocity (its streaks are a function of these), whose it is, its radius and when its flight runs out (s). */
interface Born { t: number; x: number; z: number; vx: number; vz: number; owner: number; r: number; until: number; big: number }

/** × an arrow: a great crossbow's bolt is a spear. */
const GREAT = 1.75;
const sizeOf = (w: World, j: number): number => (w.missiles.type[j] === MISSILE.great ? GREAT : 1);

/** A geometry in one flat colour. */
function painted(g: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const f = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), n = f.getAttribute('position').count, a = new Float32Array(n * 3);
  if (f !== g) g.dispose();
  for (let k = 0; k < n; k++) c.toArray(a, k * 3);
  f.setAttribute('color', new THREE.BufferAttribute(a, 3));
  f.deleteAttribute('uv');
  return f;
}

/** The arrow along +x, its middle at the origin: thicker than a real one, to be read from the game's camera. */
export function arrowGeometry(): THREE.BufferGeometry {
  const half = LEN / 2, parts = [
    painted(new THREE.CylinderGeometry(0.042, 0.042, LEN - 0.2, 6).rotateZ(-Math.PI / 2).translate(-0.1, 0, 0), WOOD),
    painted(new THREE.ConeGeometry(0.1, 0.32, 4).rotateZ(-Math.PI / 2).translate(half - 0.16, 0, 0), IRON),
  ];
  // three vanes, each a thin slab swept back from the shaft
  for (let k = 0; k < 3; k++) {
    const s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(-0.1, 0.13), new THREE.Vector2(-0.42, 0.13), new THREE.Vector2(-0.36, 0)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.024, bevelEnabled: false }).translate(-half + 0.42, 0.02, -0.012);
    parts.push(painted(g.rotateX((k / 3) * Math.PI * 2), VANE));
  }
  const all = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return all;
}

const hash = (a: number, b: number): number => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

export class ArrowsFx {
  /** Lit, shadowed: in the world scene, at the sim's origin. */
  readonly meshes = new THREE.Group();
  /** The air streaks and the contact's grit: in the effects scene. */
  readonly group = new THREE.Group();
  private readonly mat = stoneMaterial(0.25);
  private readonly arrows = new THREE.InstancedMesh(arrowGeometry(), this.mat, CAP);
  private readonly chips = new THREE.InstancedMesh(painted(new THREE.BoxGeometry(0.24, 0.04, 0.04), WOOD), this.mat, CHIPS);
  private readonly beads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }), BEADS);
  private readonly tint = new THREE.Color(); private readonly white = new THREE.Color(1, 1, 1);
  private readonly streaks = new EarthStreaks(STREAK);
  private readonly born: (Born | null)[] = new Array<Born | null>(MAX_MISSILES).fill(null);
  private ends: EndRec[] = [];
  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly q2 = new THREE.Quaternion();
  private readonly dir = new THREE.Vector3(); private readonly v = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly ax = new THREE.Vector3();

  constructor(private heightAt: HeightAt, private air = new AirPaths(heightAt)) {
    for (const m of [this.arrows, this.chips]) { m.frustumCulled = false; m.castShadow = true; m.count = 0; m.visible = false; this.meshes.add(m); }
    this.beads.frustumCulled = false; this.beads.count = 0; this.beads.visible = false; this.beads.setColorAt(0, this.white);
    this.group.add(this.streaks.group);
  }

  /**
   * After each sim step, shown or replayed: arrows seen leaving (or sent back), and ending. An arrow has ended when its
   * slot no longer holds it, whatever took it: not everything that clears a shot says so (a Shield wave), and a turret
   * can fire into the slot in the same step.
   */
  afterStep(w: World): void {
    const m = w.missiles, tick = w.clock[0], t = tick / 60;
    for (let j = 0; j < MAX_MISSILES; j++) {
      const live = inFlight(w, j) && isArrow(w, j), r = this.born[j];
      if (!live && !r) continue;
      const at = r ? t - r.t : 0, x = r ? r.x + r.vx * at : 0, z = r ? r.z + r.vz * at : 0;
      const same = live && r && Math.hypot(x - m.x[j], z - m.y[j]) < 0.3;
      if (same && m.vx[j] === r.vx && m.vy[j] === r.vz) continue;   // flying on (else a Mirror has just turned it)
      if (r && !same) {
        const sp = Math.hypot(r.vx, r.vz) || 1, how = endOf(w, x, z, r);
        if (how) this.ends.push({ tick, x, z, dx: r.vx / sp, dz: r.vz / sp, how, slot: j, was: r });
      }
      this.born[j] = live ? { t, x: m.x[j], z: m.y[j], vx: m.vx[j], vz: m.vy[j], owner: m.owner[j], r: m.r[j], until: t + m.life[j] / 60, big: sizeOf(w, j) } : null;
    }
  }

  /** A rewind to `tick`: what was seen after it goes (the replay sees it again). */
  rewind(tick: number): void {
    const seen = (r: Born) => r.t <= tick / 60 + 1e-6;
    this.born.forEach((r, j) => { if (r && !seen(r)) this.born[j] = null; });
    for (const e of this.ends) if (e.tick > tick && seen(e.was)) this.born[e.slot] = e.was;
    this.ends = this.ends.filter((e) => e.tick <= tick);
  }

  /** Forget everything (a lab drawing another world). */
  reset(): void { this.ends = []; this.born.fill(null); }

  /** Draw at effect time t (s; the sim's clock), `alpha` of the way to the next step. */
  update(w: World, t: number, alpha: number): void {
    const m = w.missiles, td = t + alpha / 60, flying: StreakRock[] = [];
    let n = 0, c = 0, d = 0;
    for (let j = 0; j < MAX_MISSILES && n < CAP; j++) {
      if (!inFlight(w, j) || !isArrow(w, j)) continue;
      const sp = Math.hypot(m.vx[j], m.vy[j]) || 1, dx = m.vx[j] / sp, dz = m.vy[j] / sp;
      const x = m.x[j] + (m.vx[j] * alpha) / 60, z = m.y[j] + (m.vy[j] * alpha) / 60;
      if (isShot(w, j)) { d = this.shot(w, j, n++, x, z, dx, dz, sp, alpha, td, d); continue; }
      // over the last of its flight it falls, nose down along the way it goes
      const u = Math.min(1, Math.max(0, m.life[j] - alpha) / 60 / DIP), k = 1 - (1 - u) ** 2, g = this.heightAt(x, z), air = this.air.slot(w, j, alpha / 60), y = g + (air - g + FLY_H) * k;
      const climb = (this.air.slot(w, j, alpha / 60 + 0.02) - air) / 0.02;
      this.aim(dx, dz, ((2 * FLY_H * (1 - u)) / DIP - climb) / sp, td * 9 + j);
      this.put(n++, x, y, z, sizeOf(w, j));
      const r = this.born[j];
      if (r && u >= 1) flying.push({ x0: r.x - dx * LEN * 0.45, y, z0: r.z - dz * LEN * 0.45, t0: r.t, vx: r.vx, vz: r.vz, r: 0.04, end: 1e9, climb });
    }
    if (this.ends.length) this.ends = this.ends.filter((r) => td - r.tick / 60 < LASTS[r.how]);
    for (const r of this.ends) {
      const age = Math.max(0, td - r.tick / 60), left = Math.min(1, (LASTS[r.how] - age) / SHRINK), g = this.heightAt(r.x, r.z);
      if (r.how === 'body') { c = this.splinters(r, age, left, g, c); continue; }
      if (n >= CAP) continue;
      if (r.how === 'ground') {
        // stood in the ground by its head, quivering as it stops
        this.aim(r.dx, r.dz, 0.75 + 0.12 * Math.sin(age * 70) * Math.exp(-age * 9), 0);
        this.put(n++, r.x - this.dir.x * LEN * 0.36, g - this.dir.y * LEN * 0.36, r.z - this.dir.z * LEN * 0.36, left * r.was.big);
      } else {
        // thrown back off what stopped it, turning over, then lying flat
        const fall = 0.42, k = Math.min(1, age / fall), side = hash(r.tick, r.x) - 0.5, back = 1.1 * k;
        const x = r.x - r.dx * back - r.dz * side * k, z = r.z - r.dz * back + r.dx * side * k;
        this.aim(r.dx, r.dz, 0, 0);
        this.q.premultiply(this.q2.setFromAxisAngle(this.ax.set(-r.dz, 0, r.dx), Math.PI * k)).premultiply(this.q2.setFromAxisAngle(this.ax.set(0, 1, 0), side * 2.4 * k));
        this.put(n++, x, this.heightAt(x, z) + 0.06 + (FLY_H + 1.4 * k) * (1 - k), z, left * r.was.big);
      }
    }
    if (w.gear && !this.beads.parent) this.group.add(this.beads);   // (only where weapons are carried: every node in the scene is walked every frame)
    if (w.gear) for (let i = 0; i < MAX_SEATS; i++) if (w.gear.still[i]) d = this.sand(w, i, td, alpha, d);
    this.show(this.arrows, n); this.show(this.chips, c); this.show(this.beads, d); if (d && this.beads.instanceColor) this.beads.instanceColor.needsUpdate = true;
    this.streaks.update(td, flying, this.ends.filter((r) => r.how !== 'ground' && td - r.tick / 60 < 0.2)
      .map((r) => ({ x: r.x, y: this.heightAt(r.x, r.z) + FLY_H, z: r.z, t: r.tick / 60, r: 0.2, ux: -r.dx, uz: -r.dz })));
  }

  /** A shot, as arrow `n`, and the beads of its trail from `d` on; returns the next free one. */
  private shot(w: World, j: number, n: number, x: number, z: number, dx: number, dz: number, sp: number, alpha: number, td: number, d: number): number {
    const m = w.missiles, secs = m.arcR[j] / 60, far = sp * secs, top = SHOT.top + SHOT.rise * far, u = potGone(w, j, alpha), g = this.heightAt(x, z), to = m.lastHit[j] >= 0 ? 0.8 : 0;
    const high = (q: number): number => FLY_H * (1 - q) + to * q + 4 * top * q * (1 - q), els = m.els.subarray(j * N_EL, (j + 1) * N_EL), lit: number[] = [];
    els.forEach((c, k) => { if (c) lit.push(k + 1); });
    this.aim(dx, dz, (FLY_H - to - 4 * top * (1 - 2 * u)) / Math.max(1, far), td * 9 + j);
    this.put(n, x, g + high(u), z, 1);
    for (let k = 0; lit.length && k < SHOT.beads && d < BEADS; k++) {
      const q = u - 0.02 - k * SHOT.gap, back = (u - q) * far; if (q < 0) break;
      this.m.compose(this.v.set(x - dx * back - dz * (hash(k, 1) - 0.5) * SHOT.wild * k, g + high(q) + (hash(k, Math.floor(td * 20)) - 0.4) * SHOT.wild * k, z - dz * back + dx * (hash(k, 1) - 0.5) * SHOT.wild * k), this.q, this.s.set(0.24, 0.12, 0.12).multiplyScalar(1.1 - (0.85 * k) / SHOT.beads));
      this.beads.setMatrixAt(d, this.m); this.beads.setColorAt(d++, this.glow(FILL_COLOR[elementName(lit[k % lit.length]) as string] ?? '#bfe9ff', k / SHOT.beads));
    }
    return d;
  }

  /** A bead's colour, pure as the effects scene shows it: hot at the head of a trail (`u` 0), deep at its end (1). */
  private glow(hex: string | number, u: number): THREE.Color {
    const c = this.tint.set(hex); c.setRGB(c.r ** 1.8, c.g ** 1.8, c.b ** 1.8);
    const hot = Math.max(0, 1 - u * 3), deep = 1 - 0.55 * u;
    return c.setRGB(Math.min(1, c.r + hot * 0.9) * deep, Math.min(1, c.g + hot * 0.55) * deep, Math.min(1, c.b + hot * 0.15) * deep);
  }

  /** The sand of seat i's running hourglass, as beads from `d` on: up round the wizard, closer in the higher it is. */
  private sand(w: World, i: number, td: number, alpha: number, d: number): number {
    const b = w.bodies, x = b.x[i], z = b.y[i], g = this.heightAt(x, z), on = Math.min(1, (w.gear!.still[i] + alpha) / 60 / SAND.start);
    for (let k = 0; k < SAND.grains && d < BEADS; k++) {
      const u = (td / SAND.secs + k * 0.618) % 1, a = (k % 3) * 2.1 + u * SAND.turns * Math.PI * 2 + td * 1.2 + 0.16 * hash(k, 9), out = SAND.out * (1 - 0.7 * u * u) + 0.07 * hash(k, 3), size = (0.032 + 0.03 * hash(k, 7)) * on * Math.min(1, u * 8, (1 - u) * 4);
      this.m.compose(this.v.set(x + Math.cos(a) * out, g + 0.1 + SAND.top * u, z + Math.sin(a) * out), this.q.identity(), this.s.set(size, size * 1.6, size));
      this.beads.setMatrixAt(d, this.m); this.beads.setColorAt(d++, this.glow(SAND.color, 0.2 + 0.5 * hash(k, 5)));
    }
    return d;
  }

  /** What's left of an arrow that hit a body: bits of shaft flung back and aside, falling. Returns the next free chip. */
  private splinters(r: EndRec, age: number, left: number, g: number, c: number): number {
    for (let k = 0; k < SPLINTERS && c < CHIPS; k++) {
      const a = (hash(r.tick, k) - 0.5) * 2.6, sp = 1.6 + 2.6 * hash(r.x, k + 9), bx = -r.dx * Math.cos(a) - r.dz * Math.sin(a), bz = -r.dz * Math.cos(a) + r.dx * Math.sin(a);
      const y = g + FLY_H + (1.2 + 2.4 * hash(r.z, k + 5)) * age - 9 * age * age;
      this.q.setFromAxisAngle(this.ax.set(hash(k, 1) - 0.5, hash(k, 2) - 0.5, hash(k, 3) - 0.5).normalize(), age * 16 + k);
      this.m.compose(this.v.set(r.x + bx * sp * age, Math.max(g + 0.03, y), r.z + bz * sp * age), this.q, this.s.setScalar(left * r.was.big * (0.7 + 0.6 * hash(k, 4))));
      this.chips.setMatrixAt(c++, this.m);
    }
    return c;
  }

  /** Turn the next arrow along (dx, dz), falling `drop` u for each u it goes, rolled about its shaft. */
  private aim(dx: number, dz: number, drop: number, roll: number): void {
    this.dir.set(dx, -drop, dz).normalize();
    this.q.setFromAxisAngle(this.ax.set(0, 1, 0), Math.atan2(-dz, dx)).multiply(this.q2.setFromAxisAngle(this.ax.set(0, 0, 1), -Math.atan(drop))).multiply(this.q2.setFromAxisAngle(this.ax.set(1, 0, 0), roll));
  }
  private put(n: number, x: number, y: number, z: number, scale: number): void {
    this.arrows.setMatrixAt(n, this.m.compose(this.v.set(x, y, z), this.q, this.s.setScalar(scale)));
  }
  private show(m: THREE.InstancedMesh, n: number): void { m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = true; }

  dispose(): void { this.arrows.geometry.dispose(); this.chips.geometry.dispose(); this.arrows.dispose(); this.chips.dispose(); this.beads.geometry.dispose(); (this.beads.material as THREE.Material).dispose(); this.beads.dispose(); this.mat.dispose(); this.streaks.dispose(); }
}

/**
 * How arrow r, ended at (x, z), met its end: a body it hurt there, the floor its flight ran out over, or anything else that stopped it. Null off the map's edge.
 */
export function endOf(w: World, x: number, z: number, r: Pick<Born, 'owner' | 'r' | 'until'>): End | null {
  const b = w.bodies;
  if (Math.abs(x) > w.dims.w / 2 || Math.abs(z) > w.dims.h / 2) return null;
  for (const e of w.events) {
    if (e.kind === 'hit' && !e.dot && e.src === r.owner && e.who >= 0 && Math.hypot(e.x - x, e.y - z) <= b.r[e.who] + r.r + 0.3) return 'body';
  }
  return w.clock[0] / 60 >= r.until - 1e-6 ? 'ground' : 'knocked';
}
