/**
 * The flames, mist, steam, water and light of every Fire, Frost, Steam, Water and Life spray, and of the wizards' novas
 * and bursts, drawn by a live fluid (fluid.ts). Only the look: it follows what fire.ts, fire-wave.ts, cold.ts, steam.ts,
 * water.ts and life.ts draw, and they add the light and what is left on the floor. Geysers, Stone bursts and the
 * lotus's arc are theirs alone. why: code/2026-12-26-fluid-by-default
 */
import * as THREE from 'three';
import { MAX_SEATS, alive, workAdd, type World } from '@wizard-sim/sim';
import { FluidFlame, type Body, type JetIn, type Kind } from './fluid';
import { nozzle } from './foe-casts';
import { thinned, type SprayIn, type SprayKind } from './from-sim';
import { runesOf, type RingRec } from './ring-shape';

/** The most time one drawn frame moves the air (s): a slow device's fire runs late rather than costing more steps. */
const MOST = 0.05;
/** How far from a wizard a body can still stand in their fire (u): half the box and a little. */
const NEAR = 13;
/** The thinnest a mist is made where several casts lie over each other, 0..1: a goblin's frost has to be seen coming. */
const THINNEST = 0.55;
/** The lotus's fire is drawn this much wider than a hand's, or from so high up it reads as a pillar beside the group it burns. */
const LOTUS = 1.45;
/** Seconds a box is kept once its air is still, past the few that always wait (`spare`). It is some 20 MB of the graphics card's memory. */
const KEEP = 20;
/** Boxes at once: past that a new cast takes over the air that has been fading longest; and if none is, a wizard's takes a turret's or a goblin's, which then has only its light. */
const BOXES = 2 * MAX_SEATS;

/** The sprays the fluid draws, and what it calls them. */
const KIND_OF: Record<SprayKind, Kind> = { fire: 'fire', cold: 'frost', scald: 'steam', water: 'water' };

/** A nova (`ring`) or burst, as its own effect tracks it. */
export interface WaveIn { rec: RingRec; face: number; half: number; ring: boolean; splash?: boolean; wall?: boolean }

/** One caster's casts of one element, the box they burn in, and what to feed it at the next render. `slot`: the seat, or a turret's or goblin's slot (foe-casts.ts). */
interface Cast { slot: number; x: number; kind: Kind; flame: FluidFlame | null; spray: JetIn | null; hand: [number, number, number] | null; bodies: Body[]; floor: number; z: number; wave: WaveIn | null; lit: number; last: number }

export class FluidCasts {
  private readonly casts = new Map<string, Cast>();
  /** Boxes nothing burns in, and when each was let go (s). */
  private readonly free: { flame: FluidFlame; at: number }[] = [];
  /** The waves the fluid draws. */
  private taken = new WeakSet<RingRec>();
  private t = -1;
  private dt = 0;
  /** Boxes kept for good: one for every wizard, and one more. */
  private spare = 1;

  /** `scene`: the effects' scene; a box is in it only while something burns there. */
  constructor(private readonly scene: THREE.Scene, private readonly heightAt: (x: number, z: number) => number) {}

  /** A first box, and its shaders for a loading screen to compile, so that no cast has to wait for them. */
  prepare(): THREE.Group {
    const flame = this.first = this.make();
    this.free.push({ flame, at: 0 });
    return flame.shaders;
  }

  /** The first box, which is never let go of: a shader is forgotten with the last thing that uses it. */
  private first: FluidFlame | null = null;

  private make(): FluidFlame { const f = new FluidFlame(); f.group.name = 'fluid'; return f; }

  /** For the waves' own effects: takes over a wizard's own nova or burst. A replay after a rollback makes the same wave anew: it isn't set off twice. */
  takes(kind: Kind, v: WaveIn, age: number): boolean {
    const who = v.rec.who;
    if (who < 0 || who >= MAX_SEATS || v.wall || v.splash || v.rec.device || !(v.ring || v.half < 3.1)) return false;
    if (this.taken.has(v.rec)) return true;
    const s = this.cast(who, kind);
    if (Math.abs(s.lit - v.rec.tick) >= 10) {
      if (v.rec.tick < s.lit || age > 0.3) return false;   // (first seen in the middle of it)
      s.wave = v; s.lit = v.rec.tick;
    }
    this.taken.add(v.rec);
    return true;
  }

  private cast(slot: number, kind: Kind): Cast {
    const key = slot + kind;
    let s = this.casts.get(key);
    if (!s) this.casts.set(key, s = { slot, kind, flame: null, spray: null, hand: null, bodies: [], floor: 0, x: 0, z: 0, wave: null, lit: -100, last: 0 });
    return s;
  }

  /** A box for cast `c`, which has none; null: there is none to be had. */
  private box(c: Cast): FluidFlame | null {
    const spare = this.free.pop();
    if (spare) return spare.flame;
    const held = [...this.casts.values()].filter((o) => o.flame);
    if (held.length < BOXES) return this.make();
    const old = held.filter((o) => !o.spray && !o.wave).sort((a, b) => a.last - b.last)[0] ?? (c.slot < MAX_SEATS ? held.find((o) => o.slot >= MAX_SEATS) : undefined);
    if (!old) return c.slot < MAX_SEATS ? this.make() : null;
    const f = old.flame!; old.flame = null; f.forget(); return f;
  }

  private release(c: Cast): void {
    if (!c.flame) return;
    c.flame.forget(); c.flame.group.removeFromParent();
    this.free.push({ flame: c.flame, at: this.t }); c.flame = null;
  }

  /**
   * Each frame, after the waves: every spray at effect time `t` (s), Life's (`healing`) apart since sprays() leaves them
   * out, and who stands in the way. `castAt`: a wizard's hands as drawn.
   */
  update(w: World, t: number, all: readonly SprayIn[], healing: readonly JetIn[], castAt?: (i: number) => [number, number, number] | null): void {
    if (t < this.t - 1) this.reset();   // (another world, or this one begun again)
    this.dt += t < this.t || this.t < 0 ? 0 : t - this.t; this.t = t;
    const b = w.bodies;
    for (const c of this.casts.values()) c.spray = null;
    for (const p of all) this.cast(p.seat, KIND_OF[p.kind]).spray = p.fed === undefined ? p : { ...p, ...thinned(p), half: thinned(p).half * LOTUS, reach: Math.min(p.reach, thinned(p).range) };
    for (const p of healing) this.cast(p.seat, 'life').spray = p;
    for (const s of this.casts.values()) {
      if (!s.spray && !s.wave) { if (!s.flame) continue; if (!s.flame.busy) { this.release(s); continue; } } else s.last = t;
      const i = s.slot, wizard = i < MAX_SEATS;
      if (wizard) { s.x = b.x[i]; s.z = b.y[i]; } else if (s.spray) { s.x = s.spray.x; s.z = s.spray.z; }
      const { x, z } = s;
      s.hand = wizard ? castAt?.(i) ?? null : s.spray ? nozzle(w, i, t, this.heightAt) : null; s.floor = this.heightAt(x, z); s.bodies.length = 0;
      workAdd('fluid cast bodies', b.kind.length);
      for (let j = 0; j < b.kind.length; j++) {
        if (j === i || !alive(w, j) || Math.abs(b.x[j] - x) >= NEAR || Math.abs(b.y[j] - z) >= NEAR) continue;
        if (!wizard && Math.hypot(b.x[j] - x, b.y[j] - z) < 0.1) continue;   // (the goblin who casts it)
        s.bodies.push({ x: b.x[j], z: b.y[j], r: b.r[j] * 1.25, h: b.r[j] * 3.6 });
      }
      s.bodies.sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z));
    }
    this.spare = 1; for (let i = 0; i < MAX_SEATS; i++) this.spare += w.seats.active[i];
    // (the one let go last goes out first, so the others grow old; the last few stay, for the next cast)
    for (;;) {
      const i = this.free.findIndex((f) => f.at < t - KEEP && f.flame !== this.first);
      if (i < 0 || this.free.length + [...this.casts.values()].filter((c) => c.flame).length <= this.spare) break;
      this.free.splice(i, 1)[0].flame.dispose();
    }
  }

  /** Rehearsed steps still to do, for water and for the rest: they are drawn with different shaders. */
  private toRehearse = { water: 3, air: 3 };

  /** Before the frame is drawn: move the air on. In a `rehearsal` only the first few steps are done: they put every shader to work, and the rest is only time. */
  step(r: THREE.WebGLRenderer, rehearsal = false): void {
    const dt = Math.min(MOST, this.dt); this.dt = 0;
    for (const s of this.casts.values()) {
      if (rehearsal && this.toRehearse[s.kind === 'water' ? 'water' : 'air'] <= 0) { s.wave = null; continue; }
      if (!s.flame && (s.wave || s.spray)) s.flame = this.box(s);
      if (!s.wave || !s.flame) continue;
      const { rec: { r: reach, x, y, n }, face, half, ring } = s.wave;
      s.flame.start(r, { x, z: y, r: reach, face, half: ring ? Math.PI : half, n: n ?? runesOf(reach) });
    }
    const lit = [...this.casts.values()].filter((s) => s.flame);
    // each is laid over the frame whole, so the ones further from the camera (north) go first
    lit.sort((p, q) => p.z - q.z).forEach((s, k) => { s.flame!.layer = 3 + k * 0.1; });
    // where several burn close together their smoke lies in layers, and would hide the wizards: each makes less
    const thick = lit.filter((s) => s.spray || s.wave || s.flame!.busy).map((s) => [s.x, s.z]);
    for (const s of lit) {
      const f = s.flame!, g = f.group;
      f.plain = s.slot >= MAX_SEATS;
      f.haze = Math.max(s.kind === 'fire' ? 0 : THINNEST, 1 / Math.max(1, thick.filter(([x, z]) => Math.hypot(x - s.x, z - s.z) < NEAR / 2).length)); s.wave = null;
      // (nothing moves while the game stands still)
      if (rehearsal && this.toRehearse[s.kind === 'water' ? 'water' : 'air']-- <= 0) { f.forget(); g.removeFromParent(); continue; }
      if (dt > 0 && (s.spray || f.busy)) f.step(r, dt, s.spray, s.hand, s.bodies, s.floor, s.kind);
      const shown = g.visible && f.busy;
      if (shown && !g.parent) this.scene.add(g); else if (!shown && g.parent) g.removeFromParent();
    }
  }

  reset(): void { for (const s of this.casts.values()) this.release(s); this.casts.clear(); for (const f of this.free) f.at = 0; this.t = -1; this.dt = 0; }

  dispose(): void { this.reset(); for (const f of this.free) f.flame.dispose(); this.free.length = 0; this.taken = new WeakSet(); }
}
