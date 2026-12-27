/**
 * How far a point of the ground is from the roots that go into it: the outlines where a rooted piece (kit.json `rooted`) meets the floor, from
 * its model (root-feet.json, written by tools/kit/fit_wilds.py). Each piece's field is found once, in its own frame, and read from there.
 */
import FEET from './root-feet.json';

type Pt = [number, number];
/** u: a field's cell, and how far past the roots it goes. */
const CELL = 0.2, PAST = 3;
/** Earth, leaves and shade are painted along the roots into the ground's map (kit-ground.ts); `on` false: the ground is left to whatever else settles it there. */
export const ROOT_SOIL = { on: true };
type Field = { x0: number; z0: number; nx: number; nz: number; d: Float32Array };
const FIELDS = new Map<string, Field | null>();

function field(name: string): Field | null {
  const had = FIELDS.get(name);
  if (had !== undefined) return had;
  const polys = (FEET as Record<string, number[][][]>)[name] as Pt[][] | undefined;
  if (!polys?.length) { FIELDS.set(name, null); return null; }
  const all = polys.flat(), xs = all.map((p) => p[0]), zs = all.map((p) => p[1]);
  const x0 = Math.min(...xs) - PAST, z0 = Math.min(...zs) - PAST, nx = Math.ceil((Math.max(...xs) + PAST - x0) / CELL), nz = Math.ceil((Math.max(...zs) + PAST - z0) / CELL);
  const d = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + (i + 0.5) * CELL, z = z0 + (j + 0.5) * CELL;
    let near = Infinity, inside = false;
    for (const pl of polys) for (let k = 0, l = pl.length - 1; k < pl.length; l = k++) {
      const [ax, az] = pl[l], [bx, bz] = pl[k], ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
      near = Math.min(near, (x - ax - ex * t) ** 2 + (z - az - ez * t) ** 2);
      if ((az > z) !== (bz > z) && x < (ex * (z - az)) / ez + ax) inside = !inside;
    }
    d[j * nx + i] = inside ? -Math.sqrt(near) : Math.sqrt(near);
  }
  const f = { x0, z0, nx, nz, d };
  FIELDS.set(name, f);
  return f;
}

/** The reach (u) of a rooted piece's field round its middle, and the distance from (x, y) to its roots (below 0 under them; PAST where far off). */
export function rootField(it: { p: string; x: number; y: number; rot: number; scale?: number }): { r: number; d: (x: number, y: number) => number } | null {
  const f = field(it.p.slice(it.p.indexOf('.') + 1));
  if (!f) return null;
  const c = Math.cos(it.rot), s = Math.sin(it.rot), k = it.scale ?? 1;
  const r = k * Math.max(...[f.x0, f.x0 + f.nx * CELL].flatMap((x) => [f.z0, f.z0 + f.nz * CELL].map((z) => Math.hypot(x, z))));
  // (the piece's front, +z, faces (cos rot, sin rot), as kit-render.ts places it)
  return { r, d: (x, y) => {
    const dx = (x - it.x) / k, dy = (y - it.y) / k, i = Math.floor((dx * s - dy * c - f.x0) / CELL), j = Math.floor((dx * c + dy * s - f.z0) / CELL);
    return i < 0 || j < 0 || i >= f.nx || j >= f.nz ? PAST * k : f.d[j * f.nx + i] * k;
  } };
}

/** Where a rooted piece meets the floor, on the map (u). */
export function rootOutlines(it: { p: string; x: number; y: number; rot: number; scale?: number }): Pt[][] {
  const c = Math.cos(it.rot), s = Math.sin(it.rot), k = it.scale ?? 1;
  return ((FEET as Record<string, number[][][]>)[it.p.slice(it.p.indexOf('.') + 1)] ?? []).map((pl) => pl.map(([x, z]): Pt => [it.x + k * (x * s + z * c), it.y + k * (-x * c + z * s)]));
}
