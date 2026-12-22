/**
 * A carved portal round a doorway: a slab of dressed stone standing out of the wall, a pilaster up each side on its own
 * base, a round arch from pilaster to pilaster, and a moulding round the door. Its carving is painted (a star medallion
 * and sprays over the door, a laurel panel beside each jamb), one picture with the door's leaf. The opening itself is openings.ts's.
 * why: code/2026-12-22-sun-portal
 */
import type { Face, Pt, V3 } from './model';

type P2 = [number, number];
/** A rectangle of a portal's picture, from its bottom left to its top right (0 to 1, v up). */
type Rect = [number, number, number, number];
const px = (x0: number, y0: number, x1: number, y1: number): Rect => [x0 / 1024, 1 - y1 / 1024, x1 / 1024, 1 - y0 / 1024];
/** Each design's picture (textures/decor/<art>.png) and where the leaf, the medallion, the laurel and the right half of the field over the door lie on it. */
export const PORTALS: Record<string, { art: string; leaf: Rect; medal: Rect; laurel: Rect; field: Rect }> = {
  sun: { art: 'portal-sun', leaf: px(1, 1, 619, 993), medal: px(637, 1, 1015, 386), laurel: px(638, 402, 746, 965), field: px(753, 403, 1021, 671) },
};
/** Sizes in metres at full size; a portal in a narrower or lower bay is scaled down whole. */
export const PORTAL = { door: 2.2, doorH: 3.5, half: 2.36, top: 5.4, proud: 0.3, step: 0.75 };

/** Where a portal stands: a point at its middle on the floor on the wall's face (m, plan), the way along the wall and out of it (unit), its scale. */
export type PortalAt = { o: Pt; d: Pt; n: Pt; k: number };

/** A portal's stone and its painted faces (the leaf is the opening's own, in the same picture). */
export function portalFaces(at: PortalAt, design: string): { stone: Face[]; art: Face[] } {
  const stone: Face[] = [], art: Face[] = [], { o, d, n, k } = at, look = PORTALS[design];
  const P = (t: number, z: number, s: number): V3 => [o[0] + (d[0] * t + n[0] * s) * k, o[1] + (d[1] * t + n[1] * s) * k, z * k];
  const out: V3 = [n[0], n[1], 0], dir = (t: number, z: number): V3 => { const l = Math.hypot(t, z) || 1; return [(d[0] * t) / l, (d[1] * t) / l, z / l]; };
  const S = PORTAL.proud, r = PORTAL.door / 2, zd = PORTAL.doorH - r, FOOT = -0.05;
  /** A round-headed line r wide each side, springing at z, from its right foot over to its left. */
  const arch = (r: number, z: number, foot: number, N = 24): P2[] => [[r, foot], ...Array.from({ length: N + 1 }, (_, i): P2 => [r * Math.cos((Math.PI * i) / N), z + r * Math.sin((Math.PI * i) / N)]), [-r, foot]];
  /** A band between two such lines, standing out from s0 to s1, its two front edges bevelled by b. */
  const band = (inner: P2[], outer: P2[], s0: number, s1: number, b: number) => {
    const at = (i: number, f: number): P2 => [inner[i][0] + (outer[i][0] - inner[i][0]) * f, inner[i][1] + (outer[i][1] - inner[i][1]) * f];
    for (let i = 0; i + 1 < inner.length; i++) {
      const w = Math.hypot(outer[i][0] - inner[i][0], outer[i][1] - inner[i][1]) || 1, f = b / w, j = i + 1;
      const q = (f0: number, a: number, f1: number, c: number): V3[] => { const u = at(i, f0), v = at(j, f0), x = at(j, f1), y = at(i, f1); return [P(...u, a), P(...v, a), P(...x, c), P(...y, c)]; };
      const m = at(i, 1), m2 = at(j, 1), i0 = at(i, 0), i1 = at(j, 0), away = dir(m[0] + m2[0] - i0[0] - i1[0], m[1] + m2[1] - i0[1] - i1[1]), back: V3 = [-away[0], -away[1], -away[2]];
      const lean = (a: V3): V3 => [(a[0] + out[0]) * Math.SQRT1_2, (a[1] + out[1]) * Math.SQRT1_2, (a[2] + out[2]) * Math.SQRT1_2];
      stone.push({ pts: q(f, s1, 1 - f, s1), out }, { pts: q(0, s1 - b, f, s1), out: lean(back) }, { pts: q(1 - f, s1, 1, s1 - b), out: lean(away) }, { pts: q(0, s0, 0, s1 - b), out: back }, { pts: q(1, s1 - b, 1, s0), out: away });
    }
  };
  /** A block standing out to s, its top weathered (sloped down to the front by `fall`), its foot open unless `under`. */
  const block = (t0: number, t1: number, z0: number, z1: number, s: number, fall = 0, under = false) => {
    stone.push({ pts: [P(t0, z0, s), P(t1, z0, s), P(t1, z1 - fall, s), P(t0, z1 - fall, s)], out }, { pts: [P(t0, z1 - fall, s), P(t1, z1 - fall, s), P(t1, z1, 0), P(t0, z1, 0)], out: [0, 0, 1] });
    for (const [t, sg] of [[t0, -1], [t1, 1]] as const) stone.push({ pts: [P(t, z0, 0), P(t, z0, s), P(t, z1 - fall, s), P(t, z1, 0)], out: dir(sg, 0) });
    if (under) stone.push({ pts: [P(t0, z0, 0), P(t1, z0, 0), P(t1, z0, s), P(t0, z0, s)], out: [0, 0, -1] });
  };
  // the slab's face: a jamb each side up to the great arch's springing, and over them the field, in the picture where
  // there is one, each half the mirror of the other (its edges lie under the mouldings, its foot under the imposts)
  const R = 2.14, zs = PORTAL.top - PORTAL.half, head = r + 0.02, side = Math.sqrt(head * head - (zs - zd) * (zs - zd));
  const arc = (c: number, h: number, a0: number, a1: number, N: number): P2[] => Array.from({ length: N + 1 }, (_, i): P2 => { const a = a0 + ((a1 - a0) * i) / N; return [h * Math.cos(a), c + h * Math.sin(a)]; });
  const field: P2[] = [...arc(zs, R, 0, Math.PI / 2, 16), ...arc(zd, head, Math.PI / 2, Math.atan2(zs - zd, side), 10)], jamb: P2[] = [[head, FOOT], [R, FOOT], [R, zs], ...arc(zd, head, Math.atan2(zs - zd, side), 0, 4)];
  for (const sg of [-1, 1]) {
    stone.push({ pts: jamb.map((p) => P(sg * p[0], p[1], S)), out, concave: true });
    const f: Face = { pts: field.map((p) => P(sg * p[0], p[1], S)), out, concave: true };
    if (!look) stone.push(f);
    else { const [u0, v0, u1, v1] = look.field; art.push({ ...f, uv: field.map((p): P2 => [u0 + ((u1 - u0) * p[0]) / R, v0 + ((v1 - v0) * (p[1] - zs)) / R]) }); }
  }
  // the moulding round the door, from just inside the wall's own reveal (a lip over its edge, whose curve is coarser) to
  // a little proud of the slab
  band(arch(r - 0.03, zd, FOOT), arch(r + 0.2, zd, FOOT), -0.03, S + 0.09, 0.03);
  // the pilasters, each on a base and under a capital, and the great arch springing from the capitals
  for (const sg of [-1, 1]) {
    const b = (a0: number, a1: number, z0: number, z1: number, s: number, fall = 0, under = false) => block(Math.min(sg * a0, sg * a1), Math.max(sg * a0, sg * a1), z0, z1, s, fall, under);
    b(1.94, 2.3, 0.5, zs - 0.18, S + 0.07);
    b(1.88, 2.36, FOOT, 0.56, S + 0.13, 0.06);
    b(1.92, 2.32, zs - 0.3, zs - 0.24, S + 0.1, 0, true);
    b(1.88, 2.36, zs - 0.18, zs, S + 0.14, 0, true);
    b(1.2, 1.9, zs - 0.13, zs + 0.03, S + 0.06, 0.02, true);   // the impost, from capital to door
  }
  band(arch(R - 0.12, zs, zs).slice(1, -1), arch(R + 0.06, zs, zs).slice(1, -1), 0, S + 0.07, 0.03);
  band(arch(R + 0.04, zs, zs).slice(1, -1), arch(PORTAL.half, zs, zs).slice(1, -1), 0, S + 0.12, 0.04);
  if (!look) return { stone, art };
  // (t runs to the left as seen from outside, so the pictures are laid from their right)
  // the carving: the medallion over the door and a laurel panel beside each jamb, each on a raised block of its own
  const E = S + 0.04, rm = 0.6, zm = (PORTAL.doorH + 0.2 + PORTAL.top - 0.36) / 2, N = 32, [u0, v0, u1, v1] = look.medal;
  const disc = Array.from({ length: N }, (_, i): P2 => [Math.cos((2 * Math.PI * i) / N), Math.sin((2 * Math.PI * i) / N)]);
  art.push({ pts: disc.map((p) => P(p[0] * rm, zm + p[1] * rm, E)), out, uv: disc.map((p): P2 => [(u0 + u1) / 2 - ((u1 - u0) / 2) * p[0], (v0 + v1) / 2 + ((v1 - v0) / 2) * p[1]]) });
  disc.forEach((p, i) => { const q = disc[(i + 1) % N]; stone.push({ pts: [P(p[0] * rm, zm + p[1] * rm, S), P(q[0] * rm, zm + q[1] * rm, S), P(q[0] * rm, zm + q[1] * rm, E), P(p[0] * rm, zm + p[1] * rm, E)], out: dir(p[0] + q[0], p[1] + q[1]) }); });
  const [a0, b0, a1, b1] = look.laurel, hw = 0.21, z0 = 0.62, z1 = z0 + (hw * 2 * (b1 - b0)) / (a1 - a0);
  for (const sg of [-1, 1]) {
    const t = sg * 1.62, c: P2[] = [[t - hw, z0], [t + hw, z0], [t + hw, z1], [t - hw, z1]];
    art.push({ pts: c.map((p) => P(p[0], p[1], E)), out, uv: [[a1, b0], [a0, b0], [a0, b1], [a1, b1]] });
    c.forEach((p, i) => { const q = c[(i + 1) % 4], w: V3 = [dir(1, 0), dir(0, 1), dir(-1, 0), dir(0, -1)][(i + 3) % 4]; stone.push({ pts: [P(p[0], p[1], S), P(q[0], q[1], S), P(q[0], q[1], E), P(p[0], p[1], E)], out: w }); });
  }
  return { stone, art };
}

/** A door leaf's own texture coordinates (0 to 1 over its box, from its right seen from outside) laid on its place in the portal's picture. */
export const leafUv = (design: string, uv: [number, number]): [number, number] => { const [u0, v0, u1, v1] = PORTALS[design].leaf; return [u1 - (u1 - u0) * uv[0], v0 + (v1 - v0) * uv[1]]; };
