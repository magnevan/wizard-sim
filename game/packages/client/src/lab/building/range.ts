/**
 * Range pieces: one building file stood many times, each placement with its own length, storeys and roof (a scene
 * building object's `range`). The file says how it stretches (Building.range); rangeOf makes the placement's own
 * building from it, and tools/kit/compile.py range_of mirrors it line for line (building-in-game.test.ts holds the two
 * together), so the room walls in what the game draws. why: code/2026-12-15-building-range-pieces
 */
import { raiseTops, type Building, type RoofKind, type Volume } from './model';

/** A placement's choices: the length along the plan's x (metres, over all), the storeys, the main volumes' roof. */
export type RangeOpts = { length?: number; storeys?: number; roof?: RoofKind };
const ROOFS: RoofKind[] = ['flat', 'hip', 'gable', 'shed'];
/** The shortest a stretch may become, as a share of the file's own. */
const SHRINK = 0.3;

/** The building a placement stands: the file stretched to its length, raised or lowered to its storeys, under its roof. The file is not changed. */
export function rangeOf(doc: Building, opts?: RangeOpts | null): Building {
  const r = doc.range;
  if (!r || !opts) return doc;
  const out: Building = JSON.parse(JSON.stringify(doc));
  const vols = out.volumes.filter((v) => v.poly.length >= 3), xs = vols.flatMap((v) => v.poly.map((p) => p[0]));
  if (!xs.length) return out;
  const main = (v: Volume) => (r.main ? r.main.includes(v.id) : v.base <= 0.05);
  if (opts.length != null && Number.isFinite(opts.length)) {
    const lo = Math.min(...xs), hi = Math.max(...xs), [x0, x1] = r.stretch ?? [lo, hi], w = x1 - x0;
    if (w > 1e-6) {
      const grow = Math.max(-w * (1 - SHRINK), opts.length / out.cell - (hi - lo)), k = (w + grow) / w;
      // left of the stretch stays, inside it scales, right of it moves on by the growth
      const at = (x: number) => (x <= x0 ? x : x >= x1 ? x + grow : x0 + (x - x0) * k);
      for (const v of vols) v.poly = v.poly.map((p) => [+at(p[0]).toFixed(4), p[1]]);
    }
  }
  if (opts.storeys != null && Number.isFinite(opts.storeys)) {
    const d = (Math.max(1, Math.round(opts.storeys)) - r.storeys) * r.storey;
    if (d) {
      const ids = vols.filter(main).map((v) => v.id);
      raiseTops(out, ids, d);
      // a row of windows per storey
      for (const v of vols) if (ids.includes(v.id)) for (const o of v.openings ?? []) if ((o.rows ?? 1) >= 1 && o.sill < r.storey) o.rows = Math.max(1, (o.rows ?? 1) + Math.round(d / r.storey));
    }
  }
  if (opts.roof && ROOFS.includes(opts.roof)) for (const v of vols) if (r.roofs ? r.roofs.includes(v.id) : main(v)) v.roof.kind = opts.roof;
  return out;
}
/** A placement's choices as a key: two placements with the same key stand the same building. */
export const rangeKey = (opts?: RangeOpts | null) => (opts ? JSON.stringify([opts.length ?? null, opts.storeys ?? null, opts.roof ?? null]) : '');
