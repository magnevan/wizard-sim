/**
 * The stopped wall keeps trying (sim flame.ts): from the pylon where the academy's glass ends, the shield's light runs on along the
 * channel to the log cart, wakes the pylons on its way, breaks against the logs and falls back, again and again until a
 * wizard is at the cart. So from the wall's end you see where it wants to go and what is in its way. Drawn only: it shelters nobody.
 * why: design/2026-12-23-the-wall-keeps-trying
 */
import { CART, FLAME, FS, flameSite, glassStopped, type World } from '@wizard-sim/sim';

/** s the light runs to the cart, stands against it, and falls back; and s from one try to the next. */
export const TRY = { run: 1.1, stand: 0.9, back: 0.7, every: 5.5 };

/** Where the light ends now, sim x, and s since it met the cart (under 0 before that); undefined while it rests. */
export function glassTry(w: World): { x: number; met: number } | undefined {
  const st = w.flame?.state;
  if (!st || flameSite(w.def)!.grey || !glassStopped(w) || st[FS.held]) return undefined;
  const s = (st[FS.stopped] / 60) % TRY.every, met = s - TRY.run, gone = met - TRY.stand;
  if (gone >= TRY.back) return undefined;
  const k = met < 0 ? s / TRY.run : gone < 0 ? 1 : 1 - gone / TRY.back;
  return { x: flameSite(w.def)!.x + FLAME.pylons[1] + (CART[1] - FLAME.pylons[1]) * k, met };
}

/** u/s the light falls back. */
export const FALL = (FLAME.pylons[1] - CART[1]) / TRY.back;
