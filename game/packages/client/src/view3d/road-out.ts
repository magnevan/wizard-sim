/**
 * The road out of the infirmary, held softly (no wall, no gate): its lamps are dark until the well is free, then come on
 * one after another away from the well. Read from the world each frame. A world first seen already free (a late joiner,
 * a checkpoint) has them lit at once, and one rolled back to before the freeing darkens them again.
 * why: design/2026-12-22-road-held-softly
 */
import { wellFree, type World } from '@wizard-sim/sim';
import { ROAD_GLASS, ROAD_HALO } from '../world/kit-lights';

/** s between one lamp starting and the next, and for a lamp to come up. */
const STEP = 0.9, RISE = 0.7;
/** A dark lamp's glass, and the flare a lamp catches with, over its steady 1. */
const DARK = 0.03, FLARE = 0.8;
/** At level 1: the glass's glow (other lamps' is 1: these must read as the road opening) and the halo's opacity. */
const GLOW = 1.9, HALO = 0.85;
const TICKS = 60;
/** ticks the clock may move between two frames of one game; further, the world was replaced under us (a restart, a join, a checkpoint). */
const JUMP = 2 * TICKS;

/** The tick this world's well was first seen free, null not yet, -Infinity if it already was when first seen. */
let freedAt: number | null = null, seen: World | null = null, last = 0;

/** How bright lamp k (from the well, 0) is, `s` seconds after the well came free. */
export function roadLampLevel(k: number, s: number): number {
  const t = Math.min(1, Math.max(0, (s - k * STEP) / RISE));
  return t >= 1 ? 1 : DARK + (1 - DARK) * t + FLARE * Math.sin(Math.PI * t);
}

/** Set the road lamps' glass and halos for this moment. A world with no infirmary in it has them lit. */
export function syncRoadOut(w: World): void {
  const free = !w.inf || wellFree(w), now = w.clock[0];
  // a restart keeps the World object (state.ts replaceWorld), so its clock jumping says it is a new one too
  if (seen !== w || Math.abs(now - last) > JUMP) { seen = w; freedAt = free ? -Infinity : null; }
  last = now;
  if (!free) freedAt = null; else freedAt ??= now;
  const s = freedAt === null ? -1 : (now - freedAt) / TICKS;
  ROAD_GLASS.forEach((m, k) => {
    const level = roadLampLevel(k, s), h = ROAD_HALO[k];
    m.emissiveIntensity = level > DARK ? level * GLOW : DARK;
    h.opacity = level > DARK ? Math.min(1, level * HALO) : 0;
    h.visible = h.opacity > 0;
  });
}
