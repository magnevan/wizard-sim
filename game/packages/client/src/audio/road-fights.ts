/**
 * What is heard of the fights on the generated lands that you can't walk away from: somebody dragged off on a sledge, the dead a
 * necromancer holds up falling with him, a ring of stones that thorns close, and an old gate that fills with light while you stay.
 * Pure, like the set pieces: it reads the sim's state against the last shown step. why: design/2026-12-27-fights-and-villages-are-heard
 */
import { HAUL_PHASE, KIND, bonds, gateNow, haulPhase, markerOf, sledgeNow, thornPieces, thornsUp, type World } from '@wizard-sim/sim';
import { composeCaptive, composeCoffer, composeDeadFall, composeSeal, composeSledge, composeSledgeDrag, composeStoneDoors, composeThorns } from './recipes';
import type { Beat, Hum } from './set-pieces';
import type { Rand } from './variation';

export const ROAD_FIGHTS = {
  /** s from one call of whoever lies on the sledge to the next: dragged away, and tied up before anybody has come; and u they are heard at. */
  calls: [5, 9], waits: [7, 13], hears: 34,
  /** The dead that have to fall with him for one sound of it, and steps within which they do. */
  many: 2, falls: 12,
  /** s between two stretches of thorns that are heard to grow, and the share of the way to them that they sound from: a ring is 20 u off all round, and that it closes has to be heard over the dead. */
  thorns: 0.2, nears: 0.4,
  /** u from the ring's middle that it is heard to wither. */
  withers: 45,
  /** The carved stones that the light passes on its way round the gate. */
  stones: 20,
  /** A share of the light gone in one step is the party having fallen, and not somebody leaving. */
  halved: 0.02,
} as const;
const F = ROAD_FIGHTS;

interface Seen { phase: number; by: number; thorns: boolean; grown: number[]; lit: number; held: boolean; opened: number; chest: number }

export class RoadFights {
  private was: Seen | null = null;
  private def: World['def'] | null = null;
  private call = 2;
  private grew = 0;
  private closed = false;
  private slid = false;
  private pulls = 0;
  private drags = false;
  /** Who each necromancer holds up, and, once he has fallen, the steps left in which they do. */
  private holds = new Map<number, { x: number; y: number; who: number[]; left: number }>();

  constructor(private rand: Rand) {}

  reset(): void { this.was = null; this.def = null; this.call = 2; this.grew = 0; this.closed = this.slid = this.drags = false; this.holds.clear(); }

  /** After each shown step, `dt` s after the last one. `me`: the seat it is heard by, or -1. */
  step(w: World, dt: number, me: number): Beat[] {
    if (!w.trip) { this.reset(); return []; }
    if (this.def !== w.def) { this.reset(); this.def = w.def; }
    const out: Beat[] = [], was = this.was, r = this.rand, g = gateNow(w), up = thornsUp(w), sledge = sledgeNow(w);
    const now: Seen = { phase: haulPhase(w), by: sledge?.by ?? -1, thorns: up, grown: up ? Array.from(w.trip.thorns.subarray(1, 1 + thornPieces(w.def).length), (k) => (k > 0 ? 1 : 0)) : [], lit: g?.lit ?? 0, held: !!g?.held, opened: g?.opened ?? -1, chest: g?.chest ?? -1 };
    if (!was) this.closed = up && now.grown.every((on) => on); // (it was closed before anybody listened)
    else {
      if (sledge) this.sledge(w, dt, me, sledge, now, was, out);
      this.ring(w, dt, me, now, was, out);
      if (g) this.gate(w, now, was, out);
    }
    this.drags = !!sledge && now.by >= 0;
    this.dead(w, out, r);
    this.was = now;
    return out;
  }

  private sledge(w: World, dt: number, me: number, s: { x: number; y: number }, now: Seen, was: Seen, out: Beat[]): void {
    const r = this.rand, { x, y } = s;
    if (now.by >= 0 && was.by < 0) { this.pulls++; out.push({ x, y, make: () => composeSledge('start', r) }); }
    if (now.by < 0 && was.by >= 0) out.push({ x, y, make: () => composeSledge('stop', r) });
    if (now.phase === HAUL_PHASE.free) { if (was.phase === HAUL_PHASE.off || was.phase === HAUL_PHASE.tied) out.push({ x, y, make: () => composeCaptive('free', r) }); return; }
    if ((this.call -= dt) > 0) return;
    const [a, b] = now.phase === HAUL_PHASE.off ? F.calls : F.waits;
    this.call = a + (b - a) * r();
    if (me >= 0 && Math.hypot(x - w.bodies.x[me], y - w.bodies.y[me]) < F.hears) out.push({ x, y, make: () => composeCaptive('call', r) });
  }

  private ring(w: World, dt: number, me: number, now: Seen, was: Seen, out: Beat[]): void {
    const r = this.rand;
    this.grew -= dt;
    if (!now.thorns) {
      // (all of them at once, all round: heard from where you stand)
      const mid = markerOf(w.def, 'stones');
      if (was.thorns && me >= 0 && mid && Math.hypot(mid.x - w.bodies.x[me], mid.y - w.bodies.y[me]) < F.withers) out.push({ x: w.bodies.x[me], y: w.bodies.y[me], make: () => composeThorns('wither', r) });
      this.closed = false;
      return;
    }
    const all = thornPieces(w.def), fresh = now.grown.flatMap((on, n) => (on && !was.grown[n] ? [n] : []));
    if (!fresh.length) return;
    const p = all[fresh[Math.floor(r() * fresh.length)]], mx = (p.x1 + p.x2) / 2, my = (p.y1 + p.y2) / 2, shut = !this.closed && now.grown.every((on) => on);
    const [ex, ey] = me < 0 ? [mx, my] : [w.bodies.x[me], w.bodies.y[me]], x = ex + (mx - ex) * F.nears, y = ey + (my - ey) * F.nears;
    if (shut) { this.closed = true; out.push({ x, y, make: () => composeThorns('shut', r) }); } else if (this.grew <= 0) { this.grew = F.thorns; out.push({ x, y, make: () => composeThorns('grow', r) }); }
  }

  private gate(w: World, now: Seen, was: Seen, out: Beat[]): void {
    const r = this.rand, at = (id: string, make: Beat['make']): void => { const m = markerOf(w.def, id); if (m) out.push({ x: m.x, y: m.y, make }); };
    if (now.opened >= 0) {
      if (was.opened < 0) at('hold-door-0', () => composeStoneDoors(r));
      if (now.chest >= 0 && was.chest < 0) at('hold-chest', () => composeCoffer(r));
      return;
    }
    if (now.lit > 0 && was.lit <= 0) at('hold', () => composeSeal('wake', r));
    else if (now.lit > was.lit && Math.floor(now.lit * F.stones) > Math.floor(was.lit * F.stones)) at('hold', () => composeSeal('tick', r));
    // (a second's grace, then it runs back: heard once for each time you leave)
    if (now.lit > was.lit) this.slid = false;
    else if (now.lit < was.lit && now.lit > 0 && !this.slid && was.lit - now.lit < F.halved) { this.slid = true; at('hold', () => composeSeal('slips', r)); }
  }

  private dead(w: World, out: Beat[], r: Rand): void {
    const b = w.bodies, held = new Map<number, number[]>();
    for (const [i, j] of bonds(w)) held.set(i, [...(held.get(i) ?? []), j]);
    // (heard from amid the dead, who are round you, while he stays far behind them)
    for (const [i, who] of held) this.holds.set(i, { x: who.reduce((q, j) => q + b.x[j], 0) / who.length, y: who.reduce((q, j) => q + b.y[j], 0) / who.length, who, left: F.falls });
    for (const [i, h] of this.holds) {
      if (held.has(i)) continue;
      if (b.hp[i] > 0) { this.holds.delete(i); continue; } // (only his dead fell, or the fight was laid anew)
      if (h.who.filter((j) => b.kind[j] !== KIND.enemy || b.hp[j] <= 0).length >= F.many) { this.holds.delete(i); out.push({ x: h.x, y: h.y, make: () => composeDeadFall(r) }); } else if (--h.left <= 0) this.holds.delete(i);
    }
  }

  /** The sledge on the road, for as long as somebody pulls it. */
  hums(w: World): Hum[] {
    const s = this.drags ? sledgeNow(w) : null;
    return s ? [{ id: `sledge:${this.pulls % 2}|drag`, x: s.x, y: s.y, gain: 1, plan: () => composeSledgeDrag(this.rand) }] : [];
  }
}
