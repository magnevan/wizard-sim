/**
 * The Places that go off carrying an element: the geysers (Earth's Place with an extra: the sim's ZONE.geyser) and the
 * Arcane blasts (Arcane's Place with an extra: ZONE.blast). Earth's own warning (the bulge, the rumble, the cracks:
 * earth-ground.ts) plays for every geyser, Arcane's sigil (zone-sigil.ts) for every blast; when one goes off, the
 * extra's own effect bursts out of it as a whole ring standing where it was placed: Fire's wave, Frost's ring, Water's,
 * Steam's, Ice's spikes, the Arcane wave, Lightning's strands crawling over the floor. Plain Earth keeps its dust column.
 *
 * The burst event a zone fires as it goes off doesn't say which kind of zone it was, so each renderer keeps a
 * GeyserWatch: the geysers and blasts seen at the last step, matched to this step's bursts by where they stand.
 * why: code/2026-12-03-geyser-extras, code/2026-12-04-blast-extras
 */
import { EL, N_EL, ZONE, type World } from '@wizard-sim/sim';

/** What a geyser or blast bursts with: an element id, STEAM for Fire with Water, or 0 for its carrier alone. */
export const STEAM = -1;
export function placeExtra(w: World, k: number, carrier: number): number {
  const z = w.zones, c = (e: number): number => z.els[k * N_EL + e - 1];
  if (c(EL.fire) > 0 && c(EL.water) > 0) return STEAM;
  let best = 0, n = 0;
  for (let e = 1; e <= N_EL; e++) if (e !== carrier && c(e) > n) { best = e; n = c(e); }
  return best;
}
export const geyserExtra = (w: World, k: number): number => placeExtra(w, k, EL.earth);

/**
 * A geyser or blast that went off. `n`: the carrier's runes (Earth's or Arcane's, 1..5); `en`: the extra's (1..5).
 * `blast`: an Arcane blast (else a geyser).
 */
export interface GeyserGo { x: number; y: number; r: number; extra: number; owner: number; n: number; en: number; blast: boolean }

export class GeyserWatch {
  private seen = new Map<string, GeyserGo & { tick: number }>();

  /** After each sim step (shown or replayed): the geysers and blasts that went off on it. */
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
      const ty = z.type[k];
      if (ty !== ZONE.geyser && ty !== ZONE.blast) continue;
      const blast = ty === ZONE.blast, carrier = blast ? EL.arcane : EL.earth, extra = placeExtra(w, k, carrier);
      const runes = (e: number): number => Math.max(1, Math.min(5, z.els[k * N_EL + e - 1] || 1));
      const en = extra === STEAM ? Math.max(runes(EL.fire), runes(EL.water)) : extra > 0 ? runes(extra) : 1;
      this.seen.set(key(z.x[k], z.y[k]), { tick, x: z.x[k], y: z.y[k], r: z.r[k], extra, owner: z.owner[k], n: runes(carrier), en, blast });
    }
    return out;
  }

  reset(): void { this.seen.clear(); }
}

const key = (x: number, y: number): string => `${Math.round(x * 100)}:${Math.round(y * 100)}`;
