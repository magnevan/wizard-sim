/**
 * The wizards' Fire, Frost, Steam, Water and Life sprays, novas and bursts drawn by a live fluid (fluid.ts), behind `?fluidfx=1`.
 * Only the look: it follows what fire.ts, fire-wave.ts, cold.ts, steam.ts, water.ts and life.ts would draw, and they keep their light and
 * what they leave on the floor. Turrets, goblins, geysers and the lotus keep their own. why: code/2026-12-25-fluid-casts
 */
import * as THREE from 'three';
import { MAX_SEATS, alive, workAdd, type World } from '@wizard-sim/sim';
import { optOn } from '../../dev-options';
import { FluidFlame, type Body, type JetIn, type Kind } from './fluid';
import type { SprayIn, SprayKind } from './from-sim';
import { runesOf, type RingRec } from './ring-shape';

/** The most time one drawn frame moves the air (s): a slow device's fire runs late rather than costing more steps. */
const MOST = 0.05;
/** How far from a wizard a body can still stand in their fire (u): half the box and a little. */
const NEAR = 13;
/** Seconds a box is kept once its air is still. (It is some 60 MB of the graphics card's memory; one always stays, and the shaders with it.) */
const KEEP = 20;
/** Boxes at once: past that a new cast takes over the air that has been still, or fading, longest. */
const BOXES = MAX_SEATS + 2;

/** The sprays the fluid draws, and what it calls them. */
const KIND_OF: Partial<Record<SprayKind, Kind>> = { fire: 'fire', cold: 'frost', scald: 'steam', water: 'water' };

/** A nova (`ring`) or burst, as its own effect tracks it. */
export interface WaveIn { rec: RingRec; face: number; half: number; ring: boolean; splash?: boolean; wall?: boolean }

/** One seat's casts of one element, the box they burn in, and what to feed it at the next render. */
interface Cast { seat: number; kind: Kind; flame: FluidFlame | null; spray: JetIn | null; hand: [number, number, number] | null; bodies: Body[]; floor: number; z: number; wave: WaveIn | null; lit: number; last: number }

export class FluidCasts {
  private readonly casts = new Map<string, Cast>();
  /** Boxes nothing burns in, and when each was let go (s). */
  private readonly free: { flame: FluidFlame; at: number }[] = [];
  /** The waves the fluid draws. */
  private taken = new WeakSet<RingRec>();
  private t = -1;
  private dt = 0;

  /** `scene`: the effects' scene; a box is in it only while something burns there. */
  constructor(private readonly scene: THREE.Scene, private readonly heightAt: (x: number, z: number) => number) {}

  /** Whether it is switched on, or has something to let go of. */
  get live(): boolean { return this.on || this.casts.size > 0 || this.free.length > 0; }

  private get on(): boolean { return optOn('fluidfx'); }

  /** Whether the fluid draws this seat's sprays of `kind`. A wizard at a battery's lotus works its flame, which stays as it is. */
  sprays(w: World, seat: number, kind: SprayKind | 'life'): boolean { return this.on && (kind === 'life' || !!KIND_OF[kind]) && seat < MAX_SEATS && !((w.battery?.drive[seat] ?? -1) >= 0); }

  /** For the waves' own effects: takes over a wizard's own nova or burst. A replay after a rollback makes the same wave anew: it isn't set off twice. */
  takes(kind: Kind, v: WaveIn, age: number): boolean {
    const who = v.rec.who;
    if (!this.on || who < 0 || who >= MAX_SEATS || v.wall || v.splash || v.rec.device || !(v.ring || v.half < 3.1)) return false;
    if (this.taken.has(v.rec)) return true;
    const s = this.cast(who, kind);
    if (Math.abs(s.lit - v.rec.tick) >= 10) {
      if (v.rec.tick < s.lit || age > 0.3) return false;   // (switched on in the middle of it)
      s.wave = v; s.lit = v.rec.tick;
    }
    this.taken.add(v.rec);
    return true;
  }

  private cast(seat: number, kind: Kind): Cast {
    const key = seat + kind;
    let s = this.casts.get(key);
    if (!s) this.casts.set(key, s = { seat, kind, flame: null, spray: null, hand: null, bodies: [], floor: 0, z: 0, wave: null, lit: -100, last: 0 });
    return s;
  }

  /** A box for a cast that has none. */
  private box(): FluidFlame {
    const spare = this.free.pop();
    if (spare) return spare.flame;
    const held = [...this.casts.values()].filter((c) => c.flame);
    const old = held.length >= BOXES ? held.filter((c) => !c.spray && !c.wave).sort((a, b) => a.last - b.last)[0] : undefined;
    if (old) { const f = old.flame!; old.flame = null; f.forget(); return f; }
    const f = new FluidFlame(); f.group.name = 'fluid'; return f;
  }

  private release(c: Cast): void {
    if (!c.flame) return;
    c.flame.forget(); c.flame.group.removeFromParent();
    this.free.push({ flame: c.flame, at: this.t }); c.flame = null;
  }

  /** Each frame, after the waves: what every seat casts at effect time `t` (s), Life's sprays (`healing`) apart since sprays() leaves them out, and who stands in the way. */
  update(w: World, t: number, all: readonly SprayIn[], healing: readonly JetIn[], castAt?: (i: number) => [number, number, number] | null): void {
    if (!this.on) return;
    if (t < this.t - 1) this.reset();   // (another world, or this one begun again)
    this.dt += t < this.t || this.t < 0 ? 0 : t - this.t; this.t = t;
    const b = w.bodies;
    for (const c of this.casts.values()) c.spray = null;
    for (const p of all) if (this.sprays(w, p.seat, p.kind)) this.cast(p.seat, KIND_OF[p.kind]!).spray = p;
    for (const p of healing) if (this.sprays(w, p.seat, 'life')) this.cast(p.seat, 'life').spray = p;
    for (const s of this.casts.values()) {
      if (!s.spray && !s.wave) { if (!s.flame) continue; if (!s.flame.busy) { this.release(s); continue; } } else s.last = t;
      const i = s.seat, x = b.x[i], z = b.y[i];
      s.hand = castAt?.(i) ?? null; s.floor = this.heightAt(x, z); s.z = z; s.bodies.length = 0;
      workAdd('fluid cast bodies', b.kind.length);
      for (let j = 0; j < b.kind.length; j++) if (j !== i && alive(w, j) && Math.abs(b.x[j] - x) < NEAR && Math.abs(b.y[j] - z) < NEAR) s.bodies.push({ x: b.x[j], z: b.y[j], r: b.r[j] * 1.25, h: b.r[j] * 3.6 });
      s.bodies.sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z));
    }
    // (the one let go last goes out first, so the others grow old; the last box of all stays)
    while (this.free.length && this.free[0].at < t - KEEP && this.free.length + [...this.casts.values()].filter((c) => c.flame).length > 1) this.free.shift()!.flame.dispose();
  }

  /** Before the frame is drawn: move the air on. */
  step(r: THREE.WebGLRenderer): void {
    const dt = Math.min(MOST, this.dt); this.dt = 0;
    if (!this.on) { if (this.live) this.dispose(); return; }
    for (const s of this.casts.values()) {
      if (!s.flame && (s.wave || s.spray)) s.flame = this.box();
      if (!s.wave) continue;
      const { rec: { r: reach, x, y, n }, face, half, ring } = s.wave;
      s.flame!.start(r, { x, z: y, r: reach, face, half: ring ? Math.PI : half, n: n ?? runesOf(reach) });
    }
    const lit = [...this.casts.values()].filter((s) => s.flame);
    // each is laid over the frame whole, so the ones further from the camera (north) go first
    lit.sort((p, q) => p.z - q.z).forEach((s, k) => { s.flame!.layer = 3 + k * 0.1; });
    // where several burn at once their smoke lies in layers, and would hide the wizards: each makes less
    const haze = 1 / Math.max(1, lit.filter((s) => s.spray || s.wave || s.flame!.busy).length);
    for (const s of lit) {
      const f = s.flame!, g = f.group;
      f.haze = haze; s.wave = null;
      // (nothing moves while the game stands still)
      if (dt > 0 && (s.spray || f.busy)) f.step(r, dt, s.spray, s.hand, s.bodies, s.floor, s.kind);
      const shown = g.visible && f.busy;
      if (shown && !g.parent) this.scene.add(g); else if (!shown && g.parent) g.removeFromParent();
    }
  }

  reset(): void { for (const s of this.casts.values()) this.release(s); this.casts.clear(); for (const f of this.free) f.at = 0; this.t = -1; this.dt = 0; }

  dispose(): void { this.reset(); for (const f of this.free) f.flame.dispose(); this.free.length = 0; this.taken = new WeakSet(); }
}
