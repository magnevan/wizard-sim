/**
 * The flames, mist, steam, water and light of every Fire, Frost, Steam, Water and Life spray, and of the wizards' novas
 * and bursts and Fire auras, drawn by a live fluid (fluid.ts). Only the look: it follows what fire.ts, fire-wave.ts, cold.ts, steam.ts,
 * water.ts and life.ts draw, and they add the light and what is left on the floor. What goes off away from its caster (a
 * rock breaking, a geyser, a Stone burst) is drawn here too; a glyph's small rings and the lotus's arc are theirs
 * alone. why: code/2026-12-26-fluid-by-default, code/2026-12-26-splashes-on-the-fluid
 */
import * as THREE from 'three';
import { ARCH, MAX_SEATS, alive, guardUp, workAdd, type World } from '@wizard-sim/sim';
import { FluidFlame, type Body, type Ground, type JetIn, type Kind } from './fluid';
import { nozzle } from './foe-casts';
import { thinned, type SprayIn, type SprayKind } from './from-sim';
import { runesOf, type RingRec } from './ring-shape';
import { rise } from './lean';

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
/** The part an aura burns in. Those come on top of BOXES: they last, and would keep a goblin's fire from being drawn. */
const WORN = 'aura';
/** Auras whose air moves in one frame. With more of them burning they take turns, each moving the time it missed: four at once took 7 ms of the laptop's frame. */
const TURNS = 2;
/** The most time one turn moves an aura's air (s). At 0.07 the air jumps in bursts; so where auras take turns under some 33 frames a second, their flames run a little late. */
const MOST_WORN = 0.06;

/** Boxes one caster's splashes of an element share: a second one landing elsewhere leaves the first its smoke. */
const APART = 2;
/** Ticks a splash burns before another may take its box over. */
const MOMENT = 20;
/** A line of small rings (a Stone burst's) is one burst along it, at least this far to either side (u). */
const LINE = 0.7;

/** The sprays the fluid draws, and what it calls them. */
const KIND_OF: Record<SprayKind, Kind> = { fire: 'fire', cold: 'frost', scald: 'steam', water: 'water', life: 'life' };

/** A nova (`ring`) or burst, as its own effect tracks it. */
export interface WaveIn { rec: RingRec; face: number; half: number; ring: boolean; splash?: boolean; wall?: boolean }

/** One caster's casts of one element, the box they burn in, and what to feed it at the next render. `slot`: the seat, or a turret's or goblin's slot (foe-casts.ts); `worn`: an aura's, also while it dies down; `owed`: the time its air has yet to move (s). */
interface Cast { slot: number; worn: boolean; apart: boolean; small: boolean; x: number; kind: Kind; flame: FluidFlame | null; spray: JetIn | null; aura: Ground | null; hand: [number, number, number] | null; bodies: Body[]; floor: number; z: number; wave: WaveIn | null; lit: number; last: number; owed: number }

export class FluidCasts {
  private readonly casts = new Map<string, Cast>();
  /** Boxes nothing burns in, and when each was let go (s). */
  private readonly free: { flame: FluidFlame; at: number }[] = [];
  /** The waves the fluid draws. */
  private taken = new WeakSet<RingRec>();
  /** The splashes left to their own effect, so none changes its look halfway. */
  private left = new WeakSet<RingRec>();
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

  private make(small = false): FluidFlame { const f = new FluidFlame(small ? 'small' : 'full'); f.group.name = 'fluid'; return f; }

  /** For the waves' own effects: takes over a wizard's nova, burst or splash. A replay after a rollback makes the same wave anew: it isn't set off twice. */
  takes(kind: Kind, v: WaveIn, age: number): boolean {
    const who = v.rec.who;
    if (who < 0 || who >= MAX_SEATS || v.wall || v.splash || v.rec.device || this.left.has(v.rec)) return false;
    if (this.taken.has(v.rec)) return true;
    if (!v.ring && v.half > 3.1) return this.apart(v, kind, age);
    const s = this.cast(who, kind);
    if (Math.abs(s.lit - v.rec.tick) >= 10) {
      if (v.rec.tick < s.lit || age > 0.3) return false;   // (first seen in the middle of it)
      s.wave = v; s.lit = v.rec.tick;
    }
    this.taken.add(v.rec);
    return true;
  }

  /**
   * The same for a wave that went off away from its caster (a rock landing, a geyser, a Stone burst): it burns where one
   * burned before it, or in a box that is free, or in the older one if that has had its moment. If none has, its own
   * effect draws it, and keeps to that.
   */
  private apart(v: WaveIn, kind: Kind, age: number): boolean {
    const all = Array.from({ length: APART }, (_, k) => this.cast(v.rec.who, kind, `apart${k}`));
    const { x, y: z } = v.rec.line ?? v.rec, tick = v.rec.line ? v.rec.cast! : v.rec.tick;
    const here = all.find((s) => (s.flame || s.wave) && Math.hypot(s.x - x, s.z - z) < 1);
    if (here && Math.abs(here.lit - tick) < 10) { this.taken.add(v.rec); return true; }   // (made again by a rollback, or the line it is part of burns already)
    const s = here ?? all.find((c) => !c.flame && !c.wave) ?? all.filter((c) => !c.wave && tick - c.lit >= MOMENT).sort((a, b) => a.lit - b.lit)[0];
    if (!s || age > 0.3) { this.left.add(v.rec); return false; }
    if (!here) s.flame?.forget();
    s.apart = true; s.x = x; s.z = z; s.wave = v; s.lit = tick;
    this.taken.add(v.rec);
    return true;
  }

  private cast(slot: number, kind: Kind, part = ''): Cast {
    const key = slot + kind + part;
    let s = this.casts.get(key);
    if (!s) this.casts.set(key, s = { slot, kind, worn: part === WORN, apart: false, small: false, flame: null, spray: null, aura: null, hand: null, bodies: [], floor: 0, x: 0, z: 0, wave: null, lit: -100, last: 0, owed: 0 });
    return s;
  }

  /** A box for cast `c`, which has none; null: there is none to be had. */
  private box(c: Cast): FluidFlame | null {
    const spare = this.free.findLastIndex((f) => (f.flame.size === 'small') === c.small);
    if (spare >= 0) return this.free.splice(spare, 1)[0].flame;
    if (c.small) return this.make(true);
    const held = [...this.casts.values()].filter((o) => o.flame && !o.small);
    if (c.worn || held.filter((o) => !o.worn).length < BOXES) return this.make();
    const old = held.filter((o) => !o.worn && !o.spray && !o.wave).sort((a, b) => a.last - b.last)[0] ?? (c.slot < MAX_SEATS ? held.find((o) => o.slot >= MAX_SEATS) : undefined);
    if (!old) return c.slot < MAX_SEATS ? this.make() : null;
    const f = old.flame!; old.flame = null; f.forget(); return f;
  }

  private release(c: Cast): void {
    if (!c.flame) return;
    c.flame.forget(); c.flame.group.removeFromParent();
    this.free.push({ flame: c.flame, at: this.t }); c.flame = null; c.owed = 0;
  }

  /**
   * Each frame, after the waves: every spray at effect time `t` (s), and who stands in the way. `castAt`: a wizard's hands as drawn.
   */
  update(w: World, t: number, all: readonly SprayIn[], castAt?: (i: number) => [number, number, number] | null, auras?: ReadonlyMap<number, Ground>, beams?: ReadonlyMap<number, readonly Ground[]>): void {
    if (t < this.t - 1) this.reset();   // (another world, or this one begun again)
    this.dt += t < this.t || this.t < 0 ? 0 : t - this.t; this.t = t;
    const b = w.bodies;
    for (const c of this.casts.values()) { c.spray = null; c.aura = null; }
    // An aura follows the wearer even as the spray's box moves ahead of the hand.
    if (auras) for (const [seat, source] of auras) this.cast(seat, 'fire', WORN).aura = source;
    if (beams) for (const [seat, sources] of beams) for (const source of sources) {
      const c = this.cast(seat, 'fire', `beam${source.spot ?? ''}`);
      c.aura = source; c.apart = c.small = source.spot !== undefined;
    }
    for (const p of all) this.cast(p.seat, KIND_OF[p.kind]).spray = p.fed === undefined ? p : { ...p, ...thinned(p), half: thinned(p).half * LOTUS, reach: Math.min(p.reach, thinned(p).range) };
    for (const s of this.casts.values()) {
      if (!s.spray && !s.wave && !s.aura) { if (!s.flame) continue; if (!s.flame.busy) { this.release(s); continue; } } else s.last = t;
      const i = s.slot, wizard = i < MAX_SEATS;
      if (s.aura) { s.x = s.aura.x; s.z = s.aura.z; } else if (s.apart) { /* it stays where it went off */ } else if (wizard) { s.x = b.x[i]; s.z = b.y[i]; } else if (s.spray) { s.x = s.spray.x; s.z = s.spray.z; }
      const { x, z } = s;
      s.hand = s.apart || s.aura ? null : wizard ? castAt?.(i) ?? null : s.spray ? nozzle(w, i, t, this.heightAt) : null; s.floor = this.heightAt(x, z); s.bodies.length = 0;
      workAdd('fluid cast bodies', b.kind.length);
      for (let j = 0; j < b.kind.length; j++) {
        if ((j === i && (!s.apart || s.small)) || !alive(w, j) || Math.abs(b.x[j] - x) >= NEAR || Math.abs(b.y[j] - z) >= NEAR) continue;
        if (!wizard && Math.hypot(b.x[j] - x, b.y[j] - z) < 0.1) continue;   // (the goblin who casts it)
        s.bodies.push({ x: b.x[j], z: b.y[j], r: b.r[j] * (b.arch[j] === ARCH.wheeler && guardUp(w, j) ? 2 : 1.25), h: b.r[j] * 3.6 });
      }
      const wall = s.aura?.wall;
      if (wall && !s.bodies.some((p) => Math.hypot(p.x - wall.x, p.z - wall.z) < p.r + 0.9)) { s.aura = wall; s.x = wall.x; s.z = wall.z; s.floor = this.heightAt(s.x, s.z); }
      s.bodies.sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z));
    }
    this.spare = 1; for (let i = 0; i < MAX_SEATS; i++) this.spare += w.seats.active[i];
    // (the one let go last goes out first, so the others grow old; the last few stay, for the next cast)
    for (;;) {
      const full = this.free.filter((f) => f.flame.size === 'full').length + [...this.casts.values()].filter((c) => c.flame?.size === 'full').length;
      const i = this.free.findIndex((f) => f.at < t - KEEP && f.flame !== this.first && (f.flame.size === 'small' || full > this.spare));
      if (i < 0) break;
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
      if (!s.flame && (s.wave || s.spray || s.aura)) s.flame = this.box(s);
      if (!s.wave || !s.flame) continue;
      const { rec: { r: reach, x, y, hot, line }, rec, face, half, ring } = s.wave;
      if (line) { s.flame.start(r, { x: line.x, z: line.y, r: line.len, face: line.face, half: 0.05, n: hot ?? 1, line: { wide: Math.max(LINE, line.half * 0.9), time: line.time } }); continue; }
      s.flame.start(r, { x, z: y, r: reach, face, half: ring ? Math.PI : half, n: hot ?? rec.n ?? runesOf(reach) });
    }
    const lit = [...this.casts.values()].filter((s) => s.flame);
    // each is laid over the frame whole, so the ones further from the camera (north) go first
    lit.sort((p, q) => p.z - q.z).forEach((s, k) => { s.flame!.layer = 3 + k * 0.1; });
    // where several burn close together their smoke lies in layers, and would hide the wizards: each makes less (an aura has next to none, and a beam's only thins its own)
    const thick = lit.filter((s) => !s.worn && (s.spray || s.wave || s.flame!.busy));
    const worn = lit.filter((s) => s.worn);
    for (const s of worn) s.owed = Math.min(MOST_WORN, s.owed + dt);
    const waits = new Set(rehearsal ? [] : worn.sort((p, q) => q.owed - p.owed).slice(TURNS));
    for (const s of lit) {
      const f = s.flame!, g = f.group;
      this.lay(f, s);
      f.plain = s.slot >= MAX_SEATS;
      f.haze = Math.max(s.kind === 'fire' ? 0 : THINNEST, 1 / Math.max(1, thick.filter((o) => (!o.small || s.small) && Math.hypot(o.x - s.x, o.z - s.z) < NEAR / 2).length)); s.wave = null;
      // (nothing moves while the game stands still)
      if (rehearsal && this.toRehearse[s.kind === 'water' ? 'water' : 'air']-- <= 0) { f.forget(); g.removeFromParent(); continue; }
      if (dt > 0 && !waits.has(s) && (s.spray || s.aura || f.busy)) { f.step(r, s.worn ? s.owed : dt, s.spray, s.hand, s.bodies, s.floor, s.kind, s.aura); s.owed = 0; }
      const shown = g.visible && f.busy;
      if (shown && !g.parent) this.scene.add(g); else if (!shown && g.parent) g.removeFromParent();
    }
  }

  /** Lays a cast's box along the hillside: as steep as the ground is on the whole from the caster to where the spray ends, or round a wave's middle. */
  private lay(f: FluidFlame, s: Cast): void {
    const h = this.heightAt, a = s.spray?.ang ?? 0, cs = Math.cos(a), sn = Math.sin(a), far = s.spray ? Math.max(2, s.spray.reach) : 4;
    const on = s.spray ? rise(h, s.x, s.z, cs, sn, far) : (rise(h, s.x, s.z, 1, 0, far) - rise(h, s.x, s.z, -1, 0, far)) / 2;
    const side = s.spray ? 2 : far, over = (rise(h, s.x, s.z, -sn, cs, side) - rise(h, s.x, s.z, sn, -cs, side)) / 2, k = f.busy ? 0.15 : 1;
    const gx = on * cs - over * sn, gz = on * sn + over * cs;
    f.lean.set(f.lean.x + (gx - f.lean.x) * k, f.lean.y + (gz - f.lean.y) * k, s.x, s.z);
  }

  reset(): void { for (const s of this.casts.values()) this.release(s); this.casts.clear(); for (const f of this.free) f.at = 0; this.t = -1; this.dt = 0; }

  dispose(): void { this.reset(); for (const f of this.free) f.flame.dispose(); this.free.length = 0; this.taken = new WeakSet(); this.left = new WeakSet(); }
}
