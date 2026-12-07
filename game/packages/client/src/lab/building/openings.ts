/**
 * Windows and doors: openings cut through a volume's walls. Each is worked out in its wall's own plane (t metres along
 * the wall, z up): the wall is rebuilt as the pieces round the opening, and the opening gets a reveal, a pane set back
 * in it, a frame with mullions, and a hood moulding and sill standing out of the wall.
 */
import { courseRows, pierSpans, profileHeight, profileOf, stoneOf } from './trim';
import { solidFrom, wound, type Building, type Face, type Openings, type Pt, type V3, type Volume } from './model';

type P2 = [number, number];
export type OpeningPart = { key: string; faces: Face[]; mat: 'wall' | 'frame' | 'glass' | 'door' | 'room' | 'shelf' };

const EPS = 1e-9;
/** The part of a convex polygon where f <= 0 (f linear). */
function clip(poly: P2[], f: (p: P2) => number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
    if (fa <= EPS) out.push(a);
    if ((fa < -EPS && fb > EPS) || (fa > EPS && fb < -EPS)) { const s = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s]); }
  }
  return out;
}
const areaOf = (p: P2[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
/** A counter-clockwise polygon with every edge moved `by` metres inward (outward when negative). */
function inset(poly: P2[], by: number): P2[] {
  const n = poly.length, line = (i: number) => {
    const a = poly[i], b = poly[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    return { p: [a[0] - d[1] * by, a[1] + d[0] * by] as P2, d };
  };
  return poly.map((_, i) => {
    const l0 = line((i - 1 + n) % n), l1 = line(i), den = l0.d[0] * l1.d[1] - l0.d[1] * l1.d[0];
    if (Math.abs(den) < 1e-9) return l1.p;
    const s = ((l1.p[0] - l0.p[0]) * l1.d[1] - (l1.p[1] - l0.p[1]) * l1.d[0]) / den;
    return [l0.p[0] + l0.d[0] * s, l0.p[1] + l0.d[1] * s];
  });
}

/** How far an opening's head rises above its springing, for its width. */
const riseOf = (o: Openings) => (o.head === 'round' ? o.width / 2 : o.head === 'pointed' ? o.width * 0.866 : 0);
/** An opening's outline, counter-clockwise from its bottom left: the sill, up the right side, over the head, down the left. */
export function outline(o: Openings, tc: number, z0: number): P2[] {
  const w = o.width, x0 = tc - w / 2, x1 = tc + w / 2, zs = z0 + Math.max(0.1, o.height - riseOf(o)), head: P2[] = [];
  if (o.head === 'round') for (let k = 0; k <= 10; k++) { const a = (Math.PI * k) / 10; head.push([tc + (w / 2) * Math.cos(a), zs + (w / 2) * Math.sin(a)]); }
  else if (o.head === 'pointed') {
    // two arcs, each struck from the far springing
    for (let k = 0; k <= 5; k++) { const a = (Math.PI / 3) * (k / 5); head.push([x0 + w * Math.cos(a), zs + w * Math.sin(a)]); }
    for (let k = 1; k <= 5; k++) { const a = (2 * Math.PI) / 3 + (Math.PI / 3) * (k / 5); head.push([x1 + w * Math.cos(a), zs + w * Math.sin(a)]); }
  } else head.push([x1, zs], [x0, zs]);
  return [[x0, z0], [x1, z0], ...head];
}

export const newOpenings = (v: Volume, kind: Openings['kind']): Openings => {
  const os = v.openings ?? [];
  let n = 1; while (os.some((o) => o.id === `o${n}`)) n++;
  return kind === 'door'
    ? { id: `o${n}`, name: 'door', kind, count: 1, width: 1.6, height: 3, sill: 0, head: 'pointed', depth: 0.3, frame: 0.1, mullions: 0, hood: true }
    : { id: `o${n}`, name: 'windows', kind, count: 2, width: 1.2, height: 2.6, sill: 1.2, head: 'pointed', depth: 0.22, frame: 0.07, mullions: 1, hood: true, tracery: true, room: true };
};

/** One opening as it stands on its wall: its set and its outline in the wall's plane (t metres along, z up). */
export type Placed = { o: Openings; shape: P2[] };
/**
 * Where a volume's openings stand, wall by wall (edges of the wound footprint), left to right. `walls` are shell's.
 * A set is spread evenly along the wall, or within each bay between its piers. One that does not fit its wall, stands
 * across a pier, overlaps another or faces into another volume is left out.
 */
export function placedOpenings(v: Volume, doc: Building, walls: Face[]): Placed[][] {
  const sets = (v.openings ?? []).filter((o) => !o.hidden);
  if (!sets.length || v.colonnade) return walls.map(() => []);
  const poly = wound(v.poly).map((p): Pt => [p[0] * doc.cell, p[1] * doc.cell]);
  const others = doc.volumes.filter((o) => o !== v && o.poly.length >= 3).map((o) => ({ o, poly: o.poly.map((q): Pt => [q[0] * doc.cell, q[1] * doc.cell]) }));
  const within = (pl: Pt[], p: Pt) => { let c = false; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const a = pl[i], b = pl[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  return walls.map((face, i) => {
    const a = poly[i], b = poly[(i + 1) % poly.length], len = i < poly.length ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0;
    if (len < 1e-6) return [];
    const d: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n: Pt = [d[1], -d[0]];
    let wall = face.pts.map((p): P2 => [(p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1], p[2]]);
    if (areaOf(wall) < 0) wall = wall.reverse();
    const holds = (p: P2) => wall.every((q, k) => { const r = wall[(k + 1) % wall.length]; return (r[0] - q[0]) * (p[1] - q[1]) - (r[1] - q[1]) * (p[0] - q[0]) >= 0.05 * Math.hypot(r[0] - q[0], r[1] - q[1]); });
    const here: Placed[] = [];
    for (const o of sets) {
      if (o.walls && !o.walls.includes(i)) continue;
      const count = Math.max(1, Math.round(o.count)), rows = Math.max(1, Math.round(o.rows ?? 1));
      for (let r = 0; r < rows; r++) {
        const z0 = v.base + o.sill + r * (o.every ?? 3), piers = pierSpans(v, doc, i, len, z0, z0 + o.height).sort((x, y) => x[0] - y[0]);
        // the stretches it is spread along: the whole wall, or each bay between the piers
        const bays: [number, number][] = [];
        if (o.place === 'bays') { let t = 0; for (const [p0, p1] of [...piers, [len, len] as [number, number]]) { if (p0 - t > 0.3) bays.push([t, p0]); t = Math.max(t, p1); } }
        else bays.push([0, len]);
        for (const [b0, b1] of bays) for (let k = 0; k < count; k++) {
          const tc = b0 + ((b1 - b0) * (k + 0.5)) / count + (o.shift ?? 0), shape = outline(o, tc, z0), x0 = shape[0][0], x1 = shape[1][0];
          // a door stands on the floor, so its foot may sit on the wall's own foot
          if (!shape.every((p, j) => holds(p) || (j < 2 && o.sill <= 0.01 && holds([p[0], p[1] + 0.06])))) continue;
          if (piers.some(([p0, p1]) => x0 < p1 + 0.02 && x1 > p0 - 0.02)) continue;
          const mid: Pt = [a[0] + d[0] * tc + n[0] * 0.05, a[1] + d[1] * tc + n[1] * 0.05];
          if (others.some(({ o: w, poly: pl }) => solidFrom(w) < z0 + o.height && w.top > z0 && within(pl, mid))) continue;
          here.push({ o, shape });
        }
      }
    }
    here.sort((x, y) => x.shape[0][0] - y.shape[0][0]);
    // one above another is fine; side by side they must not overlap
    const kept: Placed[] = [];
    for (const h of here) {
      const [x0, z0] = h.shape[0], x1 = h.shape[1][0], top = Math.max(...h.shape.map((p) => p[1]));
      if (kept.some((q) => { const qx0 = q.shape[0][0], qx1 = q.shape[1][0], qz0 = q.shape[0][1], qz1 = Math.max(...q.shape.map((p) => p[1])); return x0 < qx1 + 0.05 && x1 > qx0 - 0.05 && z0 < qz1 + 0.05 && top > qz0 - 0.05; })) continue;
      kept.push(h);
    }
    return kept;
  });
}
/** The stretch of a wall an opening takes up between two heights (t from, t to), or null where it is clear of them: its hole there, and its hood moulding's width beside it. */
export function widthAt(pl: Placed, za: number, zb: number): [number, number] | null {
  const part = clip(clip(pl.shape, (p) => za - p[1]), (p) => p[1] - zb);
  if (part.length < 3 || Math.max(...part.map((p) => p[1])) - Math.min(...part.map((p) => p[1])) < 0.01) return null;
  const m = pl.o.hood ? HOOD : 0;
  return [Math.min(...part.map((p) => p[0])) - m, Math.max(...part.map((p) => p[0])) + m];
}
/** How wide a hood moulding is, and how far it stands out of the wall; how deep the lit room behind a pane is. */
const HOOD = 0.14, PROUD = 0.11, ROOM = 1.1;

/**
 * A volume's walls with its openings cut through them, and each opening set's own parts (keyed 'o:<id>'): the stone
 * round it, its frame, and its pane or door leaf. `walls` are shell's, one per edge of the wound footprint.
 */
export function cutOpenings(v: Volume, doc: Building, walls: Face[]): { walls: Face[]; parts: OpeningPart[] } {
  const sets = (v.openings ?? []).filter((o) => !o.hidden);
  if (!sets.length) return { walls, parts: [] };
  const poly = wound(v.poly).map((p): Pt => [p[0] * doc.cell, p[1] * doc.cell]), out: Face[] = [], parts: OpeningPart[] = [], all = placedOpenings(v, doc, walls);
  const bucket = new Map<string, OpeningPart>(), add = (o: Openings, mat: OpeningPart['mat'], faces: Face[]) => {
    const k = `${o.id}:${mat}`; if (!bucket.has(k)) { const p: OpeningPart = { key: `o:${o.id}`, faces: [], mat }; bucket.set(k, p); parts.push(p); }
    bucket.get(k)!.faces.push(...faces);
  };
  // a course whose top lies at a window's foot is that window's sill: where each unbroken course tops out, and on which walls
  const sills = (stoneOf(v, doc).courses ?? []).filter((c) => !c.hidden && !c.dash).flatMap((c) => courseRows(c, v, doc).map((z) => ({ top: z + profileHeight(profileOf(doc, c.profile)) * c.scale, walls: c.walls })));
  const onSill = (i: number, z: number) => sills.some((s) => (!s.walls || s.walls.includes(i)) && s.top > z - 0.13 && s.top < z + 0.03);
  walls.forEach((face, i) => {
    const a = poly[i], b = poly[(i + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-6 || i >= poly.length) { out.push(face); return; }
    const d: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n: Pt = [d[1], -d[0]];
    const P = (p: P2, into = 0): V3 => [a[0] + d[0] * p[0] - n[0] * into, a[1] + d[1] * p[0] - n[1] * into, p[1]];
    // a direction in the wall's plane, as the world sees it
    const dir = (q: P2): V3 => [d[0] * q[0], d[1] * q[0], q[1]];
    let wall = face.pts.map((p): P2 => [(p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1], p[2]]);
    if (areaOf(wall) < 0) wall = wall.reverse();
    const kept = all[i] ?? [];
    if (!kept.length) { out.push(face); return; }
    // the wall, cut one opening at a time: what is left of each piece beside, below and above it
    let pieces: P2[][] = [wall];
    for (const { shape } of kept) {
      const [x0, z0] = shape[0], x1 = shape[1][0], head = shape.slice(2), next: P2[][] = [];
      for (const pc of pieces) {
        next.push(clip(pc, (p) => p[0] - x0), clip(pc, (p) => x1 - p[0]));
        const mid = clip(clip(pc, (p) => x0 - p[0]), (p) => p[0] - x1);
        next.push(clip(mid, (p) => p[1] - z0));
        for (let k = 0; k + 1 < head.length; k++) {
          const p = head[k], q = head[k + 1];
          if (p[0] - q[0] < 1e-6) continue;
          const strip = clip(clip(mid, (s) => q[0] - s[0]), (s) => s[0] - p[0]);
          next.push(clip(strip, (s) => p[1] + ((q[1] - p[1]) * (s[0] - p[0])) / (q[0] - p[0]) - s[1]));
        }
      }
      pieces = next.filter((pc) => pc.length >= 3 && Math.abs(areaOf(pc)) > 1e-6);
    }
    for (const pc of pieces) out.push({ pts: pc.map((p) => P(p)), out: face.out });

    for (const { o, shape } of kept) {
      const D = Math.max(0.04, o.depth), f = Math.max(0.02, o.frame), Df = Math.max(0.01, D - 0.05), m = shape.length, wallOut: V3 = [n[0], n[1], 0];
      const inward = (p: P2, q: P2): V3 => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return dir([-(q[1] - p[1]) / l, (q[0] - p[0]) / l]); };
      const neg = (x: V3): V3 => [-x[0], -x[1], -x[2]];
      const stone: Face[] = [], frame: Face[] = [], inner = inset(shape, f);
      shape.forEach((p, k) => {
        const q = shape[(k + 1) % m], ip = inner[k], iq = inner[(k + 1) % m];
        stone.push({ pts: [P(p), P(q), P(q, D), P(p, D)], out: inward(p, q) });
        frame.push({ pts: [P(p, Df), P(q, Df), P(iq, Df), P(ip, Df)], out: wallOut }, { pts: [P(ip, Df), P(iq, Df), P(iq, D), P(ip, D)], out: inward(p, q) });
      });
      const [x0, z0] = shape[0], x1 = shape[1][0], zs = shape[2][1];
      const headZ = (t: number) => { for (let k = 2; k + 1 < m; k++) { const p = shape[k], q = shape[k + 1]; if (t <= p[0] + 1e-9 && t >= q[0] - 1e-9 && p[0] - q[0] > 1e-9) return p[1] + ((q[1] - p[1]) * (t - p[0])) / (q[0] - p[0]); } return zs; };
      /** A bar of the frame: a rectangle in the wall's plane, standing forward of the pane. */
      const bar = (ta: number, tb: number, za: number, zb: number) => {
        if (tb - ta < 0.005 || zb - za < 0.005) return;
        const c: P2[] = [[ta, za], [tb, za], [tb, zb], [ta, zb]];
        frame.push({ pts: c.map((p) => P(p, Df)), out: wallOut });
        c.forEach((p, k) => { const q = c[(k + 1) % 4]; frame.push({ pts: [P(p, Df), P(q, Df), P(q, D), P(p, D)], out: neg(inward(p, q)) }); });
      };
      const bars = Math.max(0, Math.round(o.mullions));
      /** A bar of the frame following a line in the wall's plane. */
      const strip = (line: P2[], wd: number) => {
        for (let k = 0; k + 1 < line.length; k++) {
          const p = line[k], q = line[k + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (l < 1e-6) continue;
          const nx = (-(q[1] - p[1]) / l) * (wd / 2), nz = ((q[0] - p[0]) / l) * (wd / 2), c: P2[] = [[p[0] - nx, p[1] - nz], [q[0] - nx, q[1] - nz], [q[0] + nx, q[1] + nz], [p[0] + nx, p[1] + nz]];
          frame.push({ pts: c.map((x) => P(x, Df)), out: wallOut });
          for (const [s, e] of [[c[0], c[1]], [c[2], c[3]]]) frame.push({ pts: [P(s, Df), P(e, Df), P(e, D), P(s, D)], out: neg(inward(s, e)) });
        }
      };
      // tracery: each light under its own arch springing where the head does, and over two lights a ring between them
      const traced = !!o.tracery && bars > 0 && o.head !== 'flat', lw = o.width / (bars + 1);
      for (let j = 1; j <= bars; j++) { const t = x0 + lw * j; bar(t - 0.03, t + 0.03, z0 + f, traced ? zs : Math.min(headZ(t - 0.03), headZ(t + 0.03)) - f); }
      if (traced) {
        for (let j = 0; j <= bars; j++) strip(outline({ ...o, width: lw, height: riseOf({ ...o, width: lw }) + 0.1 }, x0 + lw * (j + 0.5), zs - 0.1).slice(2), 0.05);
        if (bars === 1) {
          const tc = (x0 + x1) / 2, r = o.width * (o.head === 'pointed' ? 0.19 : 0.13), zc = zs + o.width * (o.head === 'pointed' ? 0.56 : 0.31);
          strip(Array.from({ length: 17 }, (_, k): P2 => [tc + r * Math.cos((Math.PI * k) / 8), zc + r * Math.sin((Math.PI * k) / 8)]), 0.05);
        }
      }
      if (o.transom && z0 + o.transom < zs) bar(x0 + f, x1 - f, z0 + o.transom - 0.03, z0 + o.transom + 0.03);
      if (o.hood) {
        // a hood moulding over the head, and under a window a sill, both standing out of the wall
        const hw = HOOD, pr = PROUD, outer = inset(shape, -hw);
        for (let k = 2; k + 1 < m; k++) {
          const p = shape[k], q = shape[k + 1], op = outer[k], oq = outer[k + 1];
          stone.push({ pts: [P(p, -pr), P(q, -pr), P(oq, -pr), P(op, -pr)], out: wallOut }, { pts: [P(op, -pr), P(oq, -pr), P(oq), P(op)], out: neg(inward(p, q)) }, { pts: [P(p, -pr), P(q, -pr), P(q), P(p)], out: inward(p, q) });
        }
        for (const k of [2, m - 1]) stone.push({ pts: [P(shape[k], -pr), P(outer[k], -pr), P(outer[k]), P(shape[k])], out: [0, 0, -1] });
        // no sill of its own where a course is the sill
        if (o.kind === 'window' && !onSill(i, z0)) {
          const c: P2[] = [[x0 - 0.12, z0 - 0.12], [x1 + 0.12, z0 - 0.12], [x1 + 0.12, z0], [x0 - 0.12, z0]];
          stone.push({ pts: c.map((p) => P(p, -0.1)), out: wallOut });
          c.forEach((p, k) => { const q = c[(k + 1) % 4]; stone.push({ pts: [P(p, -0.1), P(q, -0.1), P(q), P(p)], out: neg(inward(p, q)) }); });
        }
      }
      if (o.panel && o.panel > 0.2 && o.kind === 'window' && z0 - 0.22 - o.panel > v.base + 0.05) {
        // a plaque under the window: a stone frame round a gilt field, and on it in relief an open book between two laurel sprigs
        const pt = z0 - 0.22, pb = pt - o.panel, b = 0.07, rect = (ta: number, tb: number, za: number, zb: number): P2[] => [[ta, za], [tb, za], [tb, zb], [ta, zb]];
        const boss = (c: P2[], pr: number, into: Face[]) => { into.push({ pts: c.map((p) => P(p, -pr)), out: wallOut }); c.forEach((p, k) => { const q = c[(k + 1) % c.length]; into.push({ pts: [P(p, -pr), P(q, -pr), P(q), P(p)], out: neg(inward(p, q)) }); }); };
        for (const c of [rect(x0, x1, pb, pb + b), rect(x0, x1, pt - b, pt), rect(x0, x0 + b, pb + b, pt - b), rect(x1 - b, x1, pb + b, pt - b)]) boss(c, 0.05, stone);
        // the field stands a little out of the wall; the relief is measured from its middle, in units of s, and rises from it
        const cx = (x0 + x1) / 2, cz = (pb + pt) / 2, fw = (x1 - x0) / 2 - b, fh = o.panel / 2 - b, s = Math.min(fh / 0.6, fw / 1.36), F = 0.012;
        const Q = (t: number, z: number, pr = 0): V3 => P([cx + t, cz + z], -(F + pr));
        frame.push({ pts: [Q(-fw, -fh), Q(fw, -fh), Q(fw, fh), Q(-fw, fh)], out: wallOut });
        const slab = (c: P2[], pr: number) => {
          let area = 0; c.forEach((p, k) => { const q = c[(k + 1) % c.length]; area += p[0] * q[1] - q[0] * p[1]; });
          if (area < 0) c = [...c].reverse();
          frame.push({ pts: c.map((p) => Q(p[0], p[1], pr)), out: wallOut });
          c.forEach((p, k) => { const q = c[(k + 1) % c.length]; frame.push({ pts: [Q(p[0], p[1], pr), Q(q[0], q[1], pr), Q(q[0], q[1]), Q(p[0], p[1])], out: neg(inward(p, q)) }); });
        };
        // the book: its cover, then two pages that swell from the spine and sag at the outer corners
        slab(rect(-0.72 * s, 0.72 * s, -0.43 * s, 0.35 * s), 0.02 * s);
        for (const sg of [-1, 1]) {
          const col = [0.06, 0.13, 0.14, 0.11, 0.06].map((h, k) => { const u = k / 4, sag = 0.035 * s * Math.sin(Math.PI * u); return { t: sg * s * (0.025 + 0.64 * u), zt: 0.37 * s + sag, zb: -0.39 * s + sag, pr: h * s }; });
          for (let k = 0; k < 4; k++) {
            const p = col[k], q = col[k + 1];
            frame.push({ pts: [Q(p.t, p.zb, p.pr), Q(q.t, q.zb, q.pr), Q(q.t, q.zt, q.pr), Q(p.t, p.zt, p.pr)], out: wallOut });
            frame.push({ pts: [Q(p.t, p.zt, p.pr), Q(q.t, q.zt, q.pr), Q(q.t, q.zt), Q(p.t, p.zt)], out: [0, 0, 1] });
            frame.push({ pts: [Q(p.t, p.zb, p.pr), Q(q.t, q.zb, q.pr), Q(q.t, q.zb), Q(p.t, p.zb)], out: [0, 0, -1] });
          }
          for (const [e, side] of [[col[0], -sg], [col[4], sg]] as const) frame.push({ pts: [Q(e.t, e.zb, e.pr), Q(e.t, e.zt, e.pr), Q(e.t, e.zt), Q(e.t, e.zb)], out: dir([side, 0]) });
          // a sprig: a stem bowing out round the book, a pair of leaves at each joint and one at the tip, each leaf a low pyramid
          const stem: P2[] = [0, 1, 2, 3, 4, 5, 6].map((i) => { const u = i / 6; return [sg * s * (0.88 + 0.26 * Math.sin(u * Math.PI * 0.8)), s * (-0.44 + 0.8 * u)]; });
          const leaf = (at: P2, d: P2) => {
            const L = 0.23 * s, w = 0.06 * s, tip: P2 = [at[0] + d[0] * L, at[1] + d[1] * L], mid: P2 = [at[0] + d[0] * L * 0.45, at[1] + d[1] * L * 0.45];
            const ring: P2[] = [at, [mid[0] + d[1] * w, mid[1] - d[0] * w], tip, [mid[0] - d[1] * w, mid[1] + d[0] * w]], top = Q(mid[0], mid[1], 0.045 * s);
            ring.forEach((p, k) => { const q = ring[(k + 1) % 4]; frame.push({ pts: [Q(p[0], p[1]), Q(q[0], q[1]), top], out: wallOut }); });
          };
          for (let i = 1; i < stem.length; i++) {
            const p = stem[i - 1], q = stem[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d: P2 = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], w = 0.012 * s;
            slab([[p[0] + d[1] * w, p[1] - d[0] * w], [q[0] + d[1] * w, q[1] - d[0] * w], [q[0] - d[1] * w, q[1] + d[0] * w], [p[0] - d[1] * w, p[1] + d[0] * w]], 0.025 * s);
            for (const turn of [-0.8, 0.8]) leaf(q, [d[0] * Math.cos(turn) - d[1] * Math.sin(turn), d[0] * Math.sin(turn) + d[1] * Math.cos(turn)]);
            if (i === stem.length - 1) leaf(q, d);
          }
        }
      }
      add(o, 'wall', stone); add(o, 'frame', frame); add(o, o.kind === 'door' ? 'door' : 'glass', [{ pts: shape.map((p) => P(p, D)), out: wallOut }]);
      if (o.room && o.kind === 'window') {
        // a lit room behind the pane: the opening carried back to a bright end wall with shelves across it
        const R = D + ROOM, sides: Face[] = shape.map((p, k) => { const q = shape[(k + 1) % m]; return { pts: [P(p, D), P(q, D), P(q, R), P(p, R)], out: inward(p, q) }; });
        const shelves: Face[] = [], top = Math.max(...shape.map((p) => p[1])), slat = (c: P2[]) => shelves.push({ pts: c.map((p) => P(p, R - 0.06)), out: wallOut });
        for (let z = z0 + 0.45; z < top; z += 0.45) slat([[x0, z - 0.03], [x1, z - 0.03], [x1, z + 0.03], [x0, z + 0.03]]);
        for (let t = x0 + 0.45; t < x1 - 0.2; t += 0.9) slat([[t - 0.025, z0], [t + 0.025, z0], [t + 0.025, top], [t - 0.025, top]]);
        add(o, 'shelf', [...sides, ...shelves]); add(o, 'room', [{ pts: shape.map((p) => P(p, R)), out: wallOut }]);
      }
    }
  });
  return { walls: out, parts };
}
