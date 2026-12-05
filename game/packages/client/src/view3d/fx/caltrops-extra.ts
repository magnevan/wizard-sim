/**
 * Caltrops carrying an element (Ice's Place with an extra: the sim's ZONE.caltrops, its zone's els holding the extras).
 * Ice's field (ice-spikes.ts) is drawn for all of them. Extra Water and Cold make the sim place real Rain and Freezing
 * fog zones over the field (effects.ts), drawn as their own (water.ts, zone-fog.ts). Here:
 * - Arcane: the shards tinted violet (ice-spikes.ts), and a small shockwave only where a body is stabbed (arcane-nova.ts).
 * - Lightning: the shards are charged. Small shocks go off over the field on their own now and then (so the trap reads
 *   before anyone steps in), and a stronger one where a body is stabbed (lightning.ts).
 * Every pop is a pure function of the tick, the zone and the sim's hit events, so frozen frames and rewinds match.
 * why: code/2026-12-04-caltrops-extras
 */
import { N_EL, ZONE, type World } from '@wizard-sim/sim';
import { liveZone } from './from-sim';

/** Runes of element `el` in caltrops zone k (0 when k isn't a live caltrops zone). */
export function caltropCount(w: World, k: number, el: number): number {
  return liveZone(w, k, ZONE.caltrops) ? w.zones.els[k * N_EL + el - 1] : 0;
}

export interface CaltropPop {
  x: number; y: number;
  /** A stab: the body hit (else -1, a pop on its own). */
  who: number;
  /** The extra's runes (1..5). */
  n: number;
  seed: number;
}

const h = (a: number, b: number, c = 0): number => { const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return s - Math.floor(s); };

/** Pops on their own, a second, over a field of one rune (more with runes and a wider field). */
export const IDLE_RATE = 2.2;

/**
 * The pops on this step (call once per sim step, shown or replayed) in caltrops fields carrying `el`: one now and then
 * on its own, and one for a stab (the sim's hit event on a body standing in the field; one stab beat in three, so a
 * walk through crackles rather than strobes). idle false: only the stabs.
 */
export function caltropPops(w: World, el: number, idle = true): CaltropPop[] {
  const z = w.zones, b = w.bodies, tick = w.clock[0], out: CaltropPop[] = [];
  for (let k = 0; k < z.type.length; k++) {
    const n = caltropCount(w, k, el);
    if (!n) continue;
    const x = z.x[k], y = z.y[k], r = z.r[k], m = Math.min(n, 4);
    if (idle && h(tick, k, el) < (IDLE_RATE * (0.7 + 0.3 * m) * (r / 2)) / 60) {
      const a = h(tick, k, 1) * Math.PI * 2, d = Math.sqrt(h(tick, k, 2)) * r * 0.9;
      out.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, who: -1, n: m, seed: (tick * 31 + k * 7) % 9973 });
    }
    if (Math.floor(tick / 6) % 3 !== 0) continue;
    for (const e of w.events) {
      if (e.kind !== 'hit' || e.who < 0 || e.who >= b.kind.length) continue;
      if (Math.hypot(b.x[e.who] - x, b.y[e.who] - y) > r + b.r[e.who]) continue;
      if (out.some((p) => p.who === e.who)) continue;
      out.push({ x: b.x[e.who], y: b.y[e.who], who: e.who, n: m, seed: (tick * 17 + e.who * 13) % 9973 });
    }
  }
  return out;
}
