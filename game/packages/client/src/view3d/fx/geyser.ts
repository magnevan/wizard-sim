/**
 * The geysers carrying an element (Earth's Place with an extra: the sim's ZONE.geyser). Earth's own warning (the bulge,
 * the rumble, the cracks: earth-ground.ts) plays for every geyser; when it goes off, the extra's own effect bursts out
 * of it as a whole ring standing where it was placed: Fire's wave, Frost's ring, Water's, Steam's, Ice's spikes, the
 * Arcane wave (whose sigil also burns on the bulge over the fuse, zone-sigil.ts). Plain Earth keeps its dust column.
 *
 * The burst event a zone fires as it goes off doesn't say which kind of zone it was (an Arcane blast fires the same),
 * so each renderer keeps a GeyserWatch: the geysers seen at the last step, matched to this step's bursts by where they
 * stand.
 * why: code/2026-12-03-geyser-extras
 */
import { EL, N_EL, ZONE, type World } from '@wizard-sim/sim';

/** What a geyser bursts with: an element id, STEAM for Fire with Water, or 0 for Earth alone. */
export const STEAM = -1;
export function geyserExtra(w: World, k: number): number {
  const z = w.zones, c = (e: number): number => z.els[k * N_EL + e - 1];
  if (c(EL.fire) > 0 && c(EL.water) > 0) return STEAM;
  let best = 0, n = 0;
  for (let e = 1; e <= N_EL; e++) if (e !== EL.earth && c(e) > n) { best = e; n = c(e); }
  return best;
}

export interface GeyserGo { x: number; y: number; r: number; extra: number; owner: number; n: number }

export class GeyserWatch {
  private seen = new Map<string, GeyserGo & { tick: number }>();

  /** After each sim step (shown or replayed): the geysers that went off on it. */
  afterStep(w: World): GeyserGo[] {
    const tick = w.clock[0], out: GeyserGo[] = [];
    for (const e of w.events) {
      if (e.kind !== 'burst') continue;
      const g = this.seen.get(key(e.x, e.y));
      if (g && g.tick < tick && tick - g.tick <= 2) out.push(g);
    }
    const z = w.zones;
    for (const [k, g] of this.seen) if (tick - g.tick > 2 || g.tick > tick) this.seen.delete(k);
    for (let k = 0; k < z.type.length; k++) {
      if (z.type[k] !== ZONE.geyser) continue;
      this.seen.set(key(z.x[k], z.y[k]), { tick, x: z.x[k], y: z.y[k], r: z.r[k], extra: geyserExtra(w, k), owner: z.owner[k], n: Math.max(1, Math.min(5, z.els[k * N_EL + EL.earth - 1] || 1)) });
    }
    return out;
  }

  reset(): void { this.seen.clear(); }
}

const key = (x: number, y: number): string => `${Math.round(x * 100)}:${Math.round(y * 100)}`;
