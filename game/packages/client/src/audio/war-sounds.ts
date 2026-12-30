/**
 * The war as it is heard (sim sledge.ts, buckets.ts): a wagon of ice down a slope and into a gate, hauled up again, its walls melted, broken
 * and poured back on, shields in step, and the warlord with his ram. Pure, like the set pieces: it reads the sim's state against the last
 * shown step. why: design/2026-12-29-the-land-stories-are-heard
 */
import { ARCH, EV, KIND, MAX_SEATS, SIDE, SLEDGE_DOES, TERRAIN, warNow, type SimEvent, type World } from '@wizard-sim/sim';
import { composeBucketFreezes, composeGateRammed, composeHauled, composeIceMelts, composeIceWall, composeRamSwing, composeShieldsMarch, composeWarWagon, composeTelegraph } from './recipes';
import type { Beat, Hum } from './set-pieces';
import type { Listener, Rand } from './variation';

export const WAR_SOUNDS = {
  /** s at least between two pieces of ice that are heard to break, and two buckets. */
  cracks: 0.12, buckets: 0.35,
  /** s that ice is heard to go on melting after Fire took some of it. A share of a wall over `sure` lost without a crack was melted; one over `least` only if more goes within `again` s, since a weapon chips as little. */
  melts: 1.6, sure: 0.03, least: 0.004, again: 0.25,
  /** u from you that the brutes at the ropes and the shields are heard. */
  near: 40,
} as const;
const O = WAR_SOUNDS;

/** What the dust and splinters of these say has a sound of its own here. */
const TOLD: ReadonlySet<number> = new Set([EV.iceOpens, EV.gateRammed, EV.sledgeBreaks]);
export const toldByWar = (w: World, e: SimEvent): boolean => !!w.sledge && e.kind === 'burst' && e.who === TERRAIN && w.events.some((q) => q.kind === 'note' && TOLD.has(q.ev ?? 0) && q.x === e.x && q.y === e.y);

interface Melt { x: number; y: number; left: number }

export class WarSounds {
  private was: { thick: number[]; swing: number; gate: number; phase: number } | null = null;
  private rest = { cracks: 0, buckets: 0 };
  private melt: Melt | null = null;
  /** s since each side last lost a little, unbroken. */
  private thinned: number[] = [];

  constructor(private rand: Rand) {}

  reset(): void { this.was = this.melt = null; this.thinned = []; this.rest = { cracks: 0, buckets: 0 }; }

  /** After each shown step, `dt` s after the last one. */
  step(w: World, dt: number): Beat[] {
    const q = warNow(w);
    if (!q) { this.was = this.melt = null; return []; }
    const r = this.rand, was = this.was, rest = this.rest, out: Beat[] = [];
    rest.cracks -= dt; rest.buckets -= dt;
    if (this.melt && (this.melt.left -= dt) <= 0) this.melt = null;
    // (a whole wall gone, or the wagon with it, is louder than any piece of it)
    const falls = w.events.some((e) => e.kind === 'note' && (e.ev === EV.iceOpens || e.ev === EV.sledgeBreaks || e.ev === EV.gateRammed));
    let opened = false;
    const broke = new Set<number>();
    for (const e of w.events) {
      if (e.kind !== 'note') continue;
      const { x, y, amount = 0 } = e;
      if (e.ev === EV.iceCracks || e.ev === EV.iceOpens) broke.add(amount);
      if (e.ev === EV.iceCracks && (amount === SIDE.coat || (!falls && rest.cracks <= 0))) { rest.cracks = O.cracks; out.push({ x, y, make: () => composeIceWall(amount === SIDE.coat ? 'coat' : 'cracks', r) }); }
      else if (e.ev === EV.iceOpens && !opened) { opened = true; out.push({ x, y, make: () => composeIceWall(amount === SIDE.coat ? 'coat' : 'falls', r) }); }
      else if (e.ev === EV.sledgeGoes) out.push({ x, y, make: () => composeWarWagon('slides', r) });
      else if (e.ev === EV.sledgeBreaks) out.push({ x, y, make: () => composeWarWagon('apart', r) });
      // (-1: it came too slowly to do the gate any harm; broken, there is no gate left to break)
      else if (e.ev === EV.gateRammed) out.push({ x, y, make: () => composeGateRammed(amount > 0 ? 'holds' : amount === 0 && was?.gate !== 0 ? 'breaks' : 'bumps', r) });
      else if (e.ev === EV.bucket && amount === 1 && rest.buckets <= 0) { rest.buckets = O.buckets; out.push({ x, y, make: () => composeBucketFreezes(r) }); }
      else if (e.ev === EV.lordSwings) out.push({ x, y, group: 'attack', make: () => composeRamSwing(r) });
    }
    if (was && q.swing > 0 && q.swing < 1 && was.swing <= 0 && q.lord >= 0) out.push({ x: w.bodies.x[q.lord], y: w.bodies.y[q.lord], group: 'attack', make: () => composeTelegraph('brute', r) });
    // (from one part of the fight to the next the ice is only set anew)
    if (was && was.phase === q.phase) q.ice.forEach((side, k) => {
      const lost = was.thick[k] - side.thick, since = (this.thinned[k] ?? Infinity) + dt;
      this.thinned[k] = since;
      if (lost < O.least || broke.has(k)) return;
      this.thinned[k] = 0;
      if (lost <= O.sure && since > O.again) return;
      const lord = k === SIDE.coat && q.lord >= 0;
      this.melt = { x: lord ? w.bodies.x[q.lord] : q.x, y: lord ? w.bodies.y[q.lord] : q.y, left: O.melts };
    });
    this.was = { thick: q.ice.map((side) => side.thick), swing: q.swing, gate: q.gate, phase: q.phase };
    return out;
  }

  /** The brutes at the ropes, the shields in step, and ice that melts. */
  hums(w: World, l: Listener): Hum[] {
    const q = warNow(w), out: Hum[] = [], b = w.bodies, near = (x: number, y: number): boolean => Math.hypot(x - l.cx, y - l.cy) < O.near;
    if (!q) return out;
    if (q.does === SLEDGE_DOES.hauled && q.haulers.length && near(q.x, q.y)) out.push({ id: 'war|hauled', x: q.x, y: q.y, gain: 1, plan: () => composeHauled(this.rand) });
    if (this.melt) out.push({ id: 'war|melts', x: this.melt.x, y: this.melt.y, gain: Math.min(1, this.melt.left), plan: () => composeIceMelts(this.rand) });
    if (q.marching > 1) {
      let n = 0, x = 0, y = 0;
      for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.shieldbearer && b.hp[i] > 0) { n++; x += b.x[i]; y += b.y[i]; }
      if (n && near(x / n, y / n)) out.push({ id: 'war|march', x: x / n, y: y / n, gain: Math.min(1, 0.4 + q.marching / 12), plan: () => composeShieldsMarch(this.rand) });
    }
    return out;
  }
}
