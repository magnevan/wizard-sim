/**
 * Range pieces: one building file stood many times, each placement with its own length, storeys and roof (a scene
 * building object's `range`). The file says how it stretches (Building.range); rangeOf makes the placement's own
 * building from it, and tools/kit/compile.py range_of mirrors it line for line (building-in-game.test.ts holds the two
 * together), so the room walls in what the game draws. why: code/2026-12-15-building-range-pieces
 */
import { GROUND_TOWER } from './features';
import { raiseTops, type Building, type RoofKind, type Volume } from './model';

/** A placement's choices: the length along the plan's x (metres, over all), the storeys, the main volumes' roof. */
export type RangeOpts = { length?: number; storeys?: number; roof?: RoofKind };
const ROOFS: RoofKind[] = ['flat', 'hip', 'gable', 'shed'];
/** The shortest a stretch may become, as a share of the file's own. */
const SHRINK = 0.3;
/** The longest a placement may be (metres) and the most storeys: past these a placement is a mistake (compile.py RANGE_MAX_*). */
export const MAX_LENGTH = 200, MAX_STOREYS = 12;
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** What is wrong with a placement's range or its file's, or null: compile.py range_problem, line for line. */
export function rangeProblem(doc: Building, opts: unknown): string | null {
  const r = doc.range as unknown as Record<string, unknown> | undefined;
  if (!r || typeof r !== 'object' || Array.isArray(r)) return 'the building file has no range';
  if (!num(r.storey) || r.storey <= 0) return "the file's range.storey is not a positive number";
  if (!num(r.storeys) || r.storeys < 1) return "the file's range.storeys is not 1 or more";
  const st = r.stretch;
  if (st != null && !(Array.isArray(st) && st.length === 2 && st.every(num) && st[1] > st[0])) return "the file's range.stretch is not [from, to]";
  for (const k of ['main', 'roofs']) if (r[k] != null && !(Array.isArray(r[k]) && (r[k] as unknown[]).every((x) => typeof x === 'string'))) return `the file's range.${k} is not a list of volume ids`;
  if (!opts || typeof opts !== 'object' || Array.isArray(opts)) return 'range is not an object';
  const o = opts as Record<string, unknown>;
  for (const [k, top] of [['length', MAX_LENGTH], ['storeys', MAX_STOREYS]] as const) {
    const x = o[k];
    if (x != null && (!num(x) || x <= 0)) return `range.${k} is not a positive number`;
    if (x != null && (x as number) > top) return `range.${k} is over ${top}`;
  }
  if (o.roof != null && !ROOFS.includes(o.roof as RoofKind)) return 'range.roof is not flat, hip, gable or shed';
  return null;
}
/** The length a placement asking for `length` metres stands at: no shorter than its ends and 30% of the stretch (null: the file has no stretch to change). */
export function rangeLength(doc: Building, length: number): number | null {
  const r = doc.range, xs = doc.volumes.filter((v) => v.poly.length >= 3).flatMap((v) => v.poly.map((p) => p[0]));
  if (!r || !xs.length) return null;
  const lo = Math.min(...xs), hi = Math.max(...xs), [x0, x1] = r.stretch ?? [lo, hi], w = x1 - x0;
  if (w <= 1e-6) return null;
  return (hi - lo + Math.max(-w * (1 - SHRINK), length / doc.cell - (hi - lo))) * doc.cell;
}

/** The building a placement stands: the file stretched to its length, raised or lowered to its storeys, under its roof. The file is not changed. */
export function rangeOf(doc: Building, opts?: RangeOpts | null): Building {
  const r = doc.range;
  if (!r || !opts || rangeProblem(doc, opts)) return doc;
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
      // a turret keeps its place under the wall top: it starts as much higher or lower as the wall moved, never so low it stands on the ground
      for (const v of vols) if (ids.includes(v.id)) for (const f of v.features ?? []) if (f.kind === 'tower' && f.from >= GROUND_TOWER) f.from = +Math.max(GROUND_TOWER, f.from + d).toFixed(4);
    }
  }
  if (opts.roof && ROOFS.includes(opts.roof)) for (const v of vols) if (r.roofs ? r.roofs.includes(v.id) : main(v)) v.roof.kind = opts.roof;
  return out;
}
/** A placement's choices as a key: two placements with the same key stand the same building. */
export const rangeKey = (opts?: RangeOpts | null) => (opts ? JSON.stringify([opts.length ?? null, opts.storeys ?? null, opts.roof ?? null]) : '');
