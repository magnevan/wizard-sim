/**
 * The wizards' Fire spray, nova and burst drawn by a live fluid (fluid.ts), a box of air to each seat, behind `?fluidfire=1`.
 * Only the look: it follows what fire.ts and fire-wave.ts would draw, and they keep their light, their glow on the floor and
 * their scorch. Turrets, goblins, geysers and the lotus keep their own flames. why: code/2026-12-25-fluid-fire
 */
import * as THREE from 'three';
import { MAX_SEATS, alive, workAdd, type World } from '@wizard-sim/sim';
import { optOn } from '../../dev-options';
import type { Wave } from './fire-wave';
import { FluidFlame, type Body } from './fluid';
import type { SprayIn } from './from-sim';
import { runesOf } from './ring-shape';

/** The most time one drawn frame moves the air (s): a slow device's fire runs late rather than costing more steps. */
const MOST = 0.05;
/** How far from a wizard a body can still stand in their fire (u): half the box and a little. */
const NEAR = 13;

/** One seat's air, and what to feed it at the next render. */
interface Seat { flame: FluidFlame; spray: SprayIn | null; hand: [number, number, number] | null; bodies: Body[]; floor: number; z: number; wave: Wave | null; lit: number }

export class FluidFire {
  private readonly seats = new Map<number, Seat>();
  /** The waves the fluid draws. */
  private readonly taken = new WeakSet<Wave['rec']>();
  private t = -1;
  private dt = 0;

  /** `scene`: the effects' scene; a seat's flame is in it only while it burns. */
  constructor(private readonly scene: THREE.Scene, private readonly heightAt: (x: number, z: number) => number) {}

  /** Whether it is switched on, or has something to let go of. */
  get live(): boolean { return this.on || this.seats.size > 0; }

  private get on(): boolean { return optOn('fluidfire'); }

  /** Whether the fluid draws this seat's Fire spray. A wizard at a battery's lotus works its flame, which stays as it is. */
  sprays(w: World, seat: number): boolean { return this.on && seat < MAX_SEATS && !((w.battery?.drive[seat] ?? -1) >= 0); }

  /** For FireWaves.fluid: takes over a wizard's own nova or burst. A replay after a rollback makes the same wave anew: it isn't set off twice. */
  readonly takes = (v: Wave, age: number): boolean => {
    const who = v.rec.who;
    if (!this.on || who < 0 || who >= MAX_SEATS || v.wall || v.splash || v.rec.device || !(v.ring || v.half < 3.1)) return false;
    if (this.taken.has(v.rec)) return true;
    const s = this.seat(who);
    if (Math.abs(s.lit - v.rec.tick) >= 10) {
      if (v.rec.tick < s.lit || age > 0.3) return false;   // (switched on in the middle of it)
      s.wave = v; s.lit = v.rec.tick;
    }
    this.taken.add(v.rec);
    return true;
  };

  private seat(i: number): Seat {
    let s = this.seats.get(i);
    if (!s) { s = { flame: new FluidFlame(), spray: null, hand: null, bodies: [], floor: 0, z: 0, wave: null, lit: -100 }; s.flame.group.name = 'fluidfire'; this.seats.set(i, s); }
    return s;
  }

  /** Each frame, after the waves: what every seat casts at effect time `t` (s), and who stands in the way. */
  update(w: World, t: number, all: readonly SprayIn[], castAt?: (i: number) => [number, number, number] | null): void {
    if (!this.on) return;
    if (t < this.t - 1) this.reset();   // (another world, or this one begun again)
    this.dt += t < this.t || this.t < 0 ? 0 : t - this.t; this.t = t;
    const b = w.bodies;
    for (const p of all) if (p.kind === 'fire' && this.sprays(w, p.seat)) this.seat(p.seat);
    for (const [i, s] of this.seats) {
      // (a box is some 60 MB of the graphics card's memory)
      if (!w.seats.active[i] && !s.flame.busy) { s.flame.group.removeFromParent(); s.flame.dispose(); this.seats.delete(i); continue; }
      s.spray = this.sprays(w, i) ? all.find((p) => p.seat === i && p.kind === 'fire') ?? null : null;
      if (!s.spray && !s.wave && !s.flame.busy) continue;
      const x = b.x[i], z = b.y[i];
      s.hand = castAt?.(i) ?? null; s.floor = this.heightAt(x, z); s.z = z; s.bodies.length = 0;
      workAdd('fluid fire bodies', b.kind.length);
      for (let j = 0; j < b.kind.length; j++) if (j !== i && alive(w, j) && Math.abs(b.x[j] - x) < NEAR && Math.abs(b.y[j] - z) < NEAR) s.bodies.push({ x: b.x[j], z: b.y[j], r: b.r[j] * 1.25, h: b.r[j] * 3.6 });
      s.bodies.sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z));
    }
  }

  /** Before the frame is drawn: move the air on. */
  step(r: THREE.WebGLRenderer): void {
    const dt = Math.min(MOST, this.dt); this.dt = 0;
    if (!this.on) { if (this.seats.size) this.dispose(); return; }
    for (const s of this.seats.values()) if (s.wave) {
      const { rec: { r: reach, x, y, n }, face, half, ring } = s.wave;
      s.flame.start(r, { x, z: y, r: reach, face, half: ring ? Math.PI : half, n: n ?? runesOf(reach) });
    }
    // each flame is laid over the frame whole, so the ones further from the camera (north) go first
    [...this.seats.values()].sort((p, q) => p.z - q.z).forEach((s, k) => { s.flame.layer = 3 + k * 0.1; });
    // where several burn at once their smoke lies in layers, and would hide the wizards: each makes less
    const burning = [...this.seats.values()].filter((s) => s.spray || s.wave || s.flame.busy).length;
    for (const s of this.seats.values()) {
      s.flame.haze = 1 / Math.max(1, burning);
      s.wave = null;
      // (nothing moves while the game stands still)
      if (dt > 0 && (s.spray || s.flame.busy)) s.flame.step(r, dt, s.spray, s.hand, s.bodies, s.floor);
      const g = s.flame.group, shown = g.visible && s.flame.busy;
      if (shown && !g.parent) this.scene.add(g); else if (!shown && g.parent) g.removeFromParent();
    }
  }

  reset(): void { for (const s of this.seats.values()) { s.flame.forget(); s.flame.group.removeFromParent(); s.spray = s.wave = null; s.lit = -100; } this.t = -1; this.dt = 0; }

  dispose(): void { this.reset(); for (const s of this.seats.values()) s.flame.dispose(); this.seats.clear(); }
}
