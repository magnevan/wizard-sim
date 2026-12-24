/**
 * The road out of the infirmary, held softly (no wall, no gate): its lamps are dark until the road opens (sim way-on.ts: a
 * little after the well is free, as one of the hurt says where next), then come on one after another away from the well. Read from the
 * world each frame, so a late joiner, a checkpoint and a rollback all see what the world says.
 * why: design/2026-12-22-road-held-softly
 */
import { roadOpenFor, type World } from '@wizard-sim/sim';
import { INFIRMARY_LAMPS, ROAD_GLASS, ROAD_HALO } from '../world/kit-lights';

/** s between one lamp starting and the next, and for a lamp to come up. */
const STEP = 0.7, RISE = 0.7;
/** A dark lamp's glass, and the flare a lamp catches with, over its steady 1. */
const DARK = 0.03, FLARE = 0.8;
/** At level 1: the glass's glow (other lamps' is 1: these must read as the road opening) and the halo's opacity. */
const GLOW = 1.9, HALO = 0.85;

/** How bright lamp k (from the well, 0) is, `s` seconds after the road opened. */
export function roadLampLevel(k: number, s: number): number {
  const t = Math.min(1, Math.max(0, (s - k * STEP) / RISE));
  return t >= 1 ? 1 : DARK + (1 - DARK) * t + FLARE * Math.sin(Math.PI * t);
}

/** Set the road lamps' glass and halos for this moment. A world with no infirmary in it has them lit. */
export function syncRoadOut(w: World): void {
  const s = w.inf ? roadOpenFor(w) : Infinity;
  ROAD_GLASS.slice(0, INFIRMARY_LAMPS).forEach((m, k) => {
    const level = roadLampLevel(k, s), h = ROAD_HALO[k];
    m.emissiveIntensity = level > DARK ? level * GLOW : DARK;
    h.opacity = level > DARK ? Math.min(1, level * HALO) : 0;
    h.visible = h.opacity > 0;
  });
}
