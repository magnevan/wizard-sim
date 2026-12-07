/**
 * A volume that stands on columns: a porch or a loggia. Its walls are left open below a beam at the top, and columns
 * stand along the chosen walls from the volume's base to the beam, a little inside the footprint so the ones at a
 * corner are shared by both walls. With a gable roof and a cornice the beam and gable make a pediment.
 */
import { wound, type Building, type Colonnade, type Face, type Pt, type V3, type Volume } from './model';

/** The part of a flat polygon at or above height z. */
function above(pts: V3[], z: number): V3[] {
  const out: V3[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], fa = z - a[2], fb = z - b[2];
    if (fa <= 1e-9) out.push(a);
    if ((fa < -1e-9 && fb > 1e-9) || (fa > 1e-9 && fb < -1e-9)) { const s = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, z]); }
  }
  return out;
}
/** A drum on the plan point c: `n` sides, radius r0 at z0 and r1 at z1, turned to face along `ax`. */
function drum(c: Pt, r0: number, r1: number, z0: number, z1: number, n: number, ax: Pt): Face[] {
  const turn = Math.atan2(ax[1], ax[0]) + Math.PI / n, at = (k: number, r: number, z: number): V3 => [c[0] + r * Math.cos(turn + (2 * Math.PI * k) / n), c[1] + r * Math.sin(turn + (2 * Math.PI * k) / n), z];
  const faces: Face[] = [{ pts: Array.from({ length: n }, (_, k) => at(k, r1, z1)), out: [0, 0, 1] }, { pts: Array.from({ length: n }, (_, k) => at(k, r0, z0)), out: [0, 0, -1] }];
  for (let k = 0; k < n; k++) { const m = turn + (2 * Math.PI * (k + 0.5)) / n; faces.push({ pts: [at(k, r0, z0), at(k + 1, r0, z0), at(k + 1, r1, z1), at(k, r1, z1)], out: [Math.cos(m), Math.sin(m), 0] }); }
  return faces;
}
/** One column `w` metres across from z0 to z1: a plinth and a ring, a shaft narrowing a little upward, a ring and a slab. */
export function column(c: Pt, w: number, z0: number, z1: number, round: boolean, ax: Pt): Face[] {
  const r = w / 2, sq = Math.SQRT2, n = round ? 12 : 4, k = round ? 1 : sq;
  // a four-sided drum of radius r·√2 is a square block r from centre to face
  return [
    ...drum(c, 1.25 * r * sq, 1.25 * r * sq, z0, z0 + 0.3 * w, 4, ax), ...drum(c, 1.12 * r * k, 1.12 * r * k, z0 + 0.3 * w, z0 + 0.48 * w, n, ax),
    ...drum(c, r * k, (round ? 0.86 : 1) * r * k, z0 + 0.48 * w, z1 - 0.42 * w, n, ax),
    ...drum(c, 1.1 * r * k, 1.1 * r * k, z1 - 0.42 * w, z1 - 0.24 * w, n, ax), ...drum(c, 1.25 * r * sq, 1.25 * r * sq, z1 - 0.24 * w, z1, 4, ax),
  ];
}
export const newColonnade = (): Colonnade => ({ spacing: 2.4, width: 0.5, round: true, beam: 0.6 });

/** Where a colonnade's columns stand (plan points, metres), and the way each faces. */
export function columnsAt(v: Volume, doc: Building): { c: Pt; ax: Pt }[] {
  const col = v.colonnade; if (!col) return [];
  const poly = wound(v.poly).map((p): Pt => [p[0] * doc.cell, p[1] * doc.cell]), inset = col.width / 2 + 0.05, zb = v.top - col.beam, seen = new Set<string>(), out: { c: Pt; ax: Pt }[] = [];
  const others = doc.volumes.filter((o) => o !== v && o.poly.length >= 3 && !o.colonnade && o.base < zb && o.top > v.base + 0.3).map((o) => o.poly.map((q): Pt => [q[0] * doc.cell, q[1] * doc.cell]));
  const within = (pl: Pt[], p: Pt) => { let c = false; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const a = pl[i], b = pl[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  poly.forEach((a, i) => {
    if (col.walls && !col.walls.includes(i)) return;
    const b = poly[(i + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 2 * inset + 0.1) return;
    const d: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n = Math.max(1, Math.round((len - 2 * inset) / Math.max(0.5, col.spacing)));
    for (let k = 0; k <= n; k++) {
      const t = inset + ((len - 2 * inset) * k) / n, c: Pt = [a[0] + d[0] * t - d[1] * inset, a[1] + d[1] * t + d[0] * inset], key = `${c[0].toFixed(2)},${c[1].toFixed(2)}`;
      // none where another volume stands (the porch's back, against the hall)
      if (seen.has(key) || others.some((pl) => within(pl, c))) continue;
      seen.add(key); out.push({ c, ax: d });
    }
  });
  return out;
}

/** A colonnade volume's walls (only the beam is left of each) and its own faces: the columns and the beam's underside. */
export function colonnade(v: Volume, doc: Building, walls: Face[]): { walls: Face[]; faces: Face[] } {
  const col = v.colonnade!, zb = Math.max(v.base + 0.5, v.top - Math.max(0.1, col.beam));
  const poly = wound(v.poly).map((p): Pt => [p[0] * doc.cell, p[1] * doc.cell]);
  const beam = walls.map((f) => ({ ...f, pts: above(f.pts, zb) })).filter((f) => f.pts.length >= 3);
  const faces: Face[] = [{ pts: poly.map((p): V3 => [p[0], p[1], zb]), out: [0, 0, -1] }];
  for (const { c, ax } of columnsAt(v, doc)) faces.push(...column(c, col.width, v.base, zb, col.round, ax));
  return { walls: beam, faces };
}
