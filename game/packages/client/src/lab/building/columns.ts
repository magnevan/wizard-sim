/**
 * A volume that stands on columns: a porch or a loggia. Its walls are left open below a beam at the top, and columns
 * stand along the chosen walls from the volume's base to the beam, far enough inside the footprint that their widest
 * part (the slab on top) stays under the beam, so the ones at a corner are shared by both walls. With a gable roof and a cornice the beam and gable make a pediment.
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
/**
 * A drum on the plan point c: `n` sides, radius r0 at z0 and r1 at z1, turned to face along `ax`. With more than four
 * sides it is a round: its sides carry a circle's normals, so light rolls round it, and texture coordinates wrapped
 * round it in metres (u along the girth, v the height), so the stone's joints run on from side to side. The wrap's
 * seam is on the side a quarter turn from `ax`, which a colonnade turns inward.
 */
function drum(c: Pt, r0: number, r1: number, z0: number, z1: number, n: number, ax: Pt): Face[] {
  const turn = Math.atan2(ax[1], ax[0]) + Math.PI / n, at = (k: number, r: number, z: number): V3 => [c[0] + r * Math.cos(turn + (2 * Math.PI * k) / n), c[1] + r * Math.sin(turn + (2 * Math.PI * k) / n), z];
  const faces: Face[] = [{ pts: Array.from({ length: n }, (_, k) => at(k, r1, z1)), out: [0, 0, 1] }, { pts: Array.from({ length: n }, (_, k) => at(k, r0, z0)), out: [0, 0, -1] }];
  const seg = (2 * Math.PI * Math.max(r0, r1)) / n, rad = (k: number): V3 => { const a = turn + (2 * Math.PI * k) / n; return [Math.cos(a), Math.sin(a), 0]; };
  for (let k = 0; k < n; k++) {
    const m = turn + (2 * Math.PI * (k + 0.5)) / n, f: Face = { pts: [at(k, r0, z0), at(k + 1, r0, z0), at(k + 1, r1, z1), at(k, r1, z1)], out: [Math.cos(m), Math.sin(m), 0] };
    if (n > 4) { const u = ((k - Math.round(n / 4) + n) % n) * seg; f.nor = [rad(k), rad(k + 1), rad(k + 1), rad(k)]; f.uv = [[u, z0], [u + seg, z0], [u + seg, z1], [u, z1]]; }
    faces.push(f);
  }
  return faces;
}
/**
 * One column `w` metres across from z0 to z1: a plinth and a ring, a shaft narrowing a little upward, a ring and a slab.
 * With `ped` it stands on a square pedestal that tall; with `bare` it stops under where a carved capital goes (capital()).
 */
export function column(c: Pt, w: number, z0: number, z1: number, round: boolean, ax: Pt, ped = 0, bare = false): Face[] {
  const r = w / 2, sq = Math.SQRT2, n = round ? 12 : 4, k = round ? 1 : sq;
  if (ped > 0 || bare) {
    const zp = z0 + ped, zt = bare ? z1 - CAP * w : z1 - 0.42 * w;
    return [
      ...(ped > 0 ? [...drum(c, 1.45 * r * sq, 1.45 * r * sq, z0, zp - 0.08, 4, ax), ...drum(c, 1.55 * r * sq, 1.55 * r * sq, zp - 0.08, zp, 4, ax)] : []),
      ...drum(c, 1.3 * r * k, 1.3 * r * k, zp, zp + 0.16 * w, n, ax), ...drum(c, 1.15 * r * k, 1.15 * r * k, zp + 0.16 * w, zp + 0.3 * w, n, ax),
      ...drum(c, r * k, (round ? 0.88 : 1) * r * k, zp + 0.3 * w, zt, n, ax),
      ...(bare ? [] : [...drum(c, 1.1 * r * k, 1.1 * r * k, z1 - 0.42 * w, z1 - 0.24 * w, n, ax), ...drum(c, 1.25 * r * sq, 1.25 * r * sq, z1 - 0.24 * w, z1, 4, ax)]),
    ];
  }
  // a four-sided drum of radius r·√2 is a square block r from centre to face
  return [
    ...drum(c, 1.25 * r * sq, 1.25 * r * sq, z0, z0 + 0.3 * w, 4, ax), ...drum(c, 1.12 * r * k, 1.12 * r * k, z0 + 0.3 * w, z0 + 0.48 * w, n, ax),
    ...drum(c, r * k, (round ? 0.86 : 1) * r * k, z0 + 0.48 * w, z1 - 0.42 * w, n, ax),
    ...drum(c, 1.1 * r * k, 1.1 * r * k, z1 - 0.42 * w, z1 - 0.24 * w, n, ax), ...drum(c, 1.25 * r * sq, 1.25 * r * sq, z1 - 0.24 * w, z1, 4, ax),
  ];
}
/** How tall a carved capital is, in column widths. */
const CAP = 1.05;
/**
 * A carved capital on a column w across whose top is z1: a bell flaring upward under a square slab. Its faces carry
 * texture coordinates for a band picture wrapped twice round the bell (u along, v up), and a round's normals.
 */
export function capital(c: Pt, w: number, z1: number, ax: Pt): Face[] {
  const r = w / 2, n = 16, turn = Math.atan2(ax[1], ax[0]), z0 = z1 - CAP * w, zs = z1 - 0.16 * w, faces: Face[] = [];
  const rings: [number, number, number][] = [[0.9 * r, z0, 0], [1.0 * r, z0 + 0.3 * (zs - z0), 0.3], [1.18 * r, z0 + 0.7 * (zs - z0), 0.66], [1.5 * r, zs, 0.9]];
  const at = (k: number, i: number): V3 => { const a = turn + (2 * Math.PI * k) / n; return [c[0] + rings[i][0] * Math.cos(a), c[1] + rings[i][0] * Math.sin(a), rings[i][1]]; };
  const out = (k: number): V3 => { const a = turn + (2 * Math.PI * k) / n; return [Math.cos(a), Math.sin(a), -0.25]; };
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) {
    faces.push({ pts: [at(k, i), at(k + 1, i), at(k + 1, i + 1), at(k, i + 1)], out: out(k + 0.5), nor: [out(k), out(k + 1), out(k + 1), out(k)], uv: [[(2 * k) / n, rings[i][2]], [(2 * (k + 1)) / n, rings[i][2]], [(2 * (k + 1)) / n, rings[i + 1][2]], [(2 * k) / n, rings[i + 1][2]]] });
  }
  // the slab: its sides take the picture's top edge, its underside and top a plain part of it
  const sq = 1.55 * r * Math.SQRT2, corner = (k: number, z: number): V3 => { const a = turn + Math.PI / 4 + (Math.PI * k) / 2; return [c[0] + sq * Math.cos(a), c[1] + sq * Math.sin(a), z]; };
  for (let k = 0; k < 4; k++) { const a = turn + Math.PI / 4 + (Math.PI * (k + 0.5)) / 2; faces.push({ pts: [corner(k, zs), corner(k + 1, zs), corner(k + 1, z1), corner(k, z1)], out: [Math.cos(a), Math.sin(a), 0], uv: [[k / 2, 0.91], [(k + 1) / 2, 0.91], [(k + 1) / 2, 1], [k / 2, 1]] }); }
  const flat: [number, number][] = [[0.02, 0.93], [0.06, 0.93], [0.06, 0.98], [0.02, 0.98]];
  faces.push({ pts: [0, 1, 2, 3].map((k) => corner(k, zs)), out: [0, 0, -1], uv: flat }, { pts: [0, 1, 2, 3].map((k) => corner(k, z1)), out: [0, 0, 1], uv: flat });
  return faces;
}
export const newColonnade = (): Colonnade => ({ spacing: 2.4, width: 0.5, round: true, beam: 0.6 });

/** Where a colonnade's columns stand (plan points, metres), and the way each faces. */
export function columnsAt(v: Volume, doc: Building): { c: Pt; ax: Pt }[] {
  const col = v.colonnade; if (!col) return [];
  const poly = wound(v.poly).map((p): Pt => [p[0] * doc.cell, p[1] * doc.cell]), inset = ((col.capitals && col.round ? 1.55 : 1.25) * col.width) / 2 + 0.02, zb = v.top - col.beam, seen = new Set<string>(), out: { c: Pt; ax: Pt }[] = [];
  const others = doc.volumes.filter((o) => o !== v && o.poly.length >= 3 && !o.colonnade && o.base < zb && o.top > v.base + 0.3).map((o) => o.poly.map((q): Pt => [q[0] * doc.cell, q[1] * doc.cell]));
  const within = (pl: Pt[], p: Pt) => { let c = false; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const a = pl[i], b = pl[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const m = Math.max(1, Math.round(col.cluster ?? (col.paired ? 2 : 1))), every = col.paired && col.cluster == null ? 0 : col.spacing, gap = col.width * 1.7;
  poly.forEach((a, i) => {
    if (col.walls && !col.walls.includes(i)) return;
    const b = poly[(i + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 2 * inset + 0.1) return;
    const d: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n = every <= 0 ? 1 : Math.max(1, Math.round((len - 2 * inset) / Math.max(0.5, every)));
    // the stops, evenly from end to end; a cluster reaches inward from an end stop and sits about a middle one, and a
    // wall too short for clusters keeps single columns
    const stops = Array.from({ length: n + 1 }, (_, k) => inset + ((len - 2 * inset) * k) / n), fits = m > 1 && (len - 2 * inset) / n >= m * gap * 1.2;
    const ts = !fits ? stops : stops.flatMap((t, k) => Array.from({ length: m }, (_, j) => (k === 0 ? t + j * gap : k === n ? t - j * gap : t + (j - (m - 1) / 2) * gap)));
    for (const t of ts) {
      const c: Pt = [a[0] + d[0] * t - d[1] * inset, a[1] + d[1] * t + d[0] * inset], key = `${c[0].toFixed(2)},${c[1].toFixed(2)}`;
      // none where another volume stands (the porch's back, against the hall)
      if (seen.has(key) || others.some((pl) => within(pl, c))) continue;
      seen.add(key); out.push({ c, ax: d });
    }
  });
  return out;
}

/** A colonnade volume's walls (only the beam is left of each), its own faces (the columns and the beam's underside) and its carved capitals. */
export function colonnade(v: Volume, doc: Building, walls: Face[]): { walls: Face[]; faces: Face[]; caps: Face[] } {
  const col = v.colonnade!, zb = Math.max(v.base + 0.5, v.top - Math.max(0.1, col.beam));
  const poly = wound(v.poly).map((p): Pt => [p[0] * doc.cell, p[1] * doc.cell]);
  const beam = walls.map((f) => ({ ...f, pts: above(f.pts, zb) })).filter((f) => f.pts.length >= 3);
  const faces: Face[] = [{ pts: poly.map((p): V3 => [p[0], p[1], zb]), out: [0, 0, -1] }];
  const caps: Face[] = [], carved = !!col.capitals && col.round;
  for (const { c, ax } of columnsAt(v, doc)) { faces.push(...column(c, col.width, v.base, zb, col.round, ax, Math.max(0, col.pedestal ?? 0), carved)); if (carved) caps.push(...capital(c, col.width, zb, ax)); }
  return { walls: beam, faces, caps };
}
