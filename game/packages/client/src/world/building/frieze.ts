/**
 * A carved band along a wall: one panel in each bay between its pilasters (or buttresses), from the string course up to
 * the cornice, each in a frame of dressed stone. The carvings are painted, all of a design's in one picture, and follow
 * each other left to right as seen from the wall's foot, starting over when they run out.
 * why: code/2026-12-22-spell-frieze
 */
import type { Face, Pt, V3 } from './model';

type P2 = [number, number];
/** Each design's picture (textures/decor/<art>.png), a sheet of panels in columns, each read from its top down, and how many times wider than tall a panel is. */
export const FRIEZES: Record<string, { art: string; cols: number; rows: number; aspect: number }> = {
  // fire, water, cold, lightning; earth, life, arcane, shield
  spells: { art: 'frieze-spells', cols: 2, rows: 4, aspect: 4 },
};
/** Sizes in metres: the frame's width and how far it stands out (less than a pilaster), how far the carving does, its bevel; the narrowest carving; the most a carving is squeezed or stretched to fill its bay. */
export const FRIEZE = { frame: 0.09, proud: 0.07, art: 0.02, bevel: 0.03, minW: 2, stretch: 1.2 };

/** A bay of a wall: its left foot corner as seen from outside (m, plan, on the face), the way to its right and out of it (unit), its width, and the heights its band runs between. */
export type FriezeBay = { o: Pt; d: Pt; n: Pt; w: number; z0: number; z1: number };

/** The band's stone and its painted faces, `bays` in order from the left. */
export function friezeFaces(bays: FriezeBay[], design: string): { stone: Face[]; art: Face[] } {
  const stone: Face[] = [], art: Face[] = [], { cols, rows, aspect } = FRIEZES[design], { frame, proud: S, art: E, bevel: B } = FRIEZE;
  let k = 0;
  for (const { o, d, n, w, z0, z1 } of bays) {
    // the carving as large as the bay takes; what is left over goes to the frame
    let iw = w - 2 * frame, ih = z1 - z0 - 2 * frame;
    iw = Math.min(iw, ih * aspect * FRIEZE.stretch); ih = Math.min(ih, (iw / aspect) * FRIEZE.stretch);
    const P = (t: number, z: number, s: number): V3 => [o[0] + d[0] * t + n[0] * s, o[1] + d[1] * t + n[1] * s, z];
    const out: V3 = [n[0], n[1], 0], quad = (a: P2, b: P2, s0: number, s1: number, way: V3) => stone.push({ pts: [P(a[0], a[1], s0), P(b[0], a[1], s0), P(b[0], b[1], s1), P(a[0], b[1], s1)], out: way });
    const a0 = (w - iw) / 2, a1 = a0 + iw, b0 = (z0 + z1 - ih) / 2, b1 = b0 + ih;
    // the frame: a rail along the foot and the head, a stile each side between them, and its ends (seen where no pier stands)
    quad([0, z0], [w, b0], S, S, out); quad([0, b1], [w, z1], S, S, out); quad([0, b0], [a0, b1], S, S, out); quad([a1, b0], [w, b1], S, S, out);
    for (const [t, g] of [[0, -1], [w, 1]] as const) stone.push({ pts: [P(t, z0, 0), P(t, z0, S), P(t, z1, S), P(t, z1, 0)], out: [d[0] * g, d[1] * g, 0] });
    // its inner edge, sloped back to the carving
    const lean = (t: number, z: number): V3 => [(n[0] + d[0] * t) * Math.SQRT1_2, (n[1] + d[1] * t) * Math.SQRT1_2, z * Math.SQRT1_2];
    const c: P2[] = [[a0, b0], [a1, b0], [a1, b1], [a0, b1]], i: P2[] = [[a0 + B, b0 + B], [a1 - B, b0 + B], [a1 - B, b1 - B], [a0 + B, b1 - B]];
    c.forEach((p, j) => { const q = (j + 1) % 4; stone.push({ pts: [P(...p, S), P(...c[q], S), P(...i[q], E), P(...i[j], E)], out: [lean(0, 1), lean(-1, 0), lean(0, -1), lean(1, 0)][j] }); });
    // the carving, a hair inside its part of the sheet so its neighbours never bleed in
    const m = k++ % (cols * rows), col = Math.floor(m / rows), row = m % rows, e = 0.012;
    const u0 = (col + e) / cols, u1 = (col + 1 - e) / cols, v0 = 1 - (row + 1 - e) / rows, v1 = 1 - (row + e) / rows;
    art.push({ pts: i.map((p) => P(p[0], p[1], E)), out, uv: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] });
  }
  return { stone, art };
}
