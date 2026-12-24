/**
 * Windows and doors: openings cut through a volume's walls. Each is worked out in its wall's own plane (t metres along
 * the wall, z up): the wall is rebuilt as the pieces round the opening, and the opening gets a reveal, a pane set back
 * in it, a frame with mullions, and a hood moulding and sill standing out of the wall.
 */
import { courseRows, pierSpans, profileHeight, profileOf, stoneOf } from './trim';
import { solidFrom, wound, type Building, type Face, type Openings, type Pt, type V3, type Volume } from './model';

type P2 = [number, number];
/** `stay`: a gate passage's part the game keeps drawn while its volume fades round wizards in the passage (view3d/fade.ts): its walls to the springing, lanterns and archivolts. */
export type OpeningPart = { key: string; faces: Face[]; mat: 'wall' | 'frame' | 'glass' | 'door' | 'room' | 'shelf' | 'plaque' | 'keystone' | 'doorArt' | 'iron' | 'lit' | 'glow'; stay?: boolean };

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
export function inset(poly: P2[], by: number): P2[] {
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
const riseOf = (o: Openings) => (o.head === 'round' ? o.width / 2 : o.head === 'pointed' ? o.width * 0.866 : o.head === 'low' ? o.width * 0.56 : 0);
/** A pointed arch of a chosen rise (between half its width and 0.866 of it), from its right springing over to its left: two arcs struck from inside the opening. */
const drop = (tc: number, zs: number, w: number, rise: number): P2[] => {
  const c = (0.75 * w * w - rise * rise) / w, r = w - c, a1 = Math.acos(Math.max(-1, Math.min(1, (w / 2 - c) / r))), pts: P2[] = [];
  for (let k = 0; k <= 6; k++) { const a = a1 * (k / 6); pts.push([tc - w / 2 + c + r * Math.cos(a), zs + r * Math.sin(a)]); }
  for (let k = 1; k <= 6; k++) { const a = Math.PI - a1 + a1 * (k / 6); pts.push([tc + w / 2 - c + r * Math.cos(a), zs + r * Math.sin(a)]); }
  return pts;
};
/** An opening's outline, counter-clockwise from its bottom left: the sill, up the right side, over the head, down the left. */
export function outline(o: Openings, tc: number, z0: number): P2[] {
  const w = o.width, x0 = tc - w / 2, x1 = tc + w / 2, zs = z0 + Math.max(0.1, o.height - riseOf(o)), head: P2[] = [];
  if (o.head === 'round') for (let k = 0; k <= 10; k++) { const a = (Math.PI * k) / 10; head.push([tc + (w / 2) * Math.cos(a), zs + (w / 2) * Math.sin(a)]); }
  else if (o.head === 'pointed') {
    // two arcs, each struck from the far springing
    for (let k = 0; k <= 5; k++) { const a = (Math.PI / 3) * (k / 5); head.push([x0 + w * Math.cos(a), zs + w * Math.sin(a)]); }
    for (let k = 1; k <= 5; k++) { const a = (2 * Math.PI) / 3 + (Math.PI / 3) * (k / 5); head.push([x1 + w * Math.cos(a), zs + w * Math.sin(a)]); }
  } else if (o.head === 'low') {
    // a blunt point, struck from four centres: a tight quarter at each shoulder, then a long shallow arc up to the point
    const r1 = 0.3 * w, phi = (35 * Math.PI) / 180, qx = r1 - r1 * Math.cos(phi), qz = r1 * Math.sin(phi), dx = w / 2 - qx, dz = riseOf(o) - qz;
    const R = (dx * dx + dz * dz) / (2 * (dx * Math.cos(phi) - dz * Math.sin(phi))), cx = qx + R * Math.cos(phi), cz = qz - R * Math.sin(phi);
    const a0 = Math.atan2(qz - cz, qx - cx), a1 = Math.atan2(riseOf(o) - cz, w / 2 - cx), left: P2[] = [];
    for (let k = 0; k < 5; k++) { const t = (phi * k) / 5; left.push([r1 - r1 * Math.cos(t), r1 * Math.sin(t)]); }
    for (let k = 0; k <= 5; k++) { const t = a0 + ((a1 - a0) * k) / 5; left.push([cx + R * Math.cos(t), cz + R * Math.sin(t)]); }
    for (const p of left) head.push([x1 - p[0], zs + p[1]]);
    for (const p of left.slice(0, -1).reverse()) head.push([x0 + p[0], zs + p[1]]);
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
/** One opening that was left out, and why: it does not fit its wall, stands across a pier, faces into another volume, or overlaps another opening. */
export type Lost = { o: Openings; why: 'fit' | 'pier' | 'volume' | 'overlap' };
/**
 * Where a volume's openings stand, wall by wall (edges of the wound footprint), left to right. `walls` are shell's.
 * A set is spread evenly along the wall, or within each bay between its piers. One that does not fit its wall, stands
 * across a pier, overlaps another or faces into another volume is left out, and noted in `lost` when given.
 */
export function placedOpenings(v: Volume, doc: Building, walls: Face[], lost?: Lost[]): Placed[][] {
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
        const every = o.place === 'bays' ? Math.max(1, Math.round(o.bayEvery ?? 1)) : 1, first = Math.floor((bays.length - 1) / 2) % every;
        for (const [b0, b1] of bays.filter((_, j) => j % every === first)) for (let k = 0; k < count; k++) {
          const tc = b0 + ((b1 - b0) * (k + 0.5)) / count + (o.shift ?? 0), shape = outline(o, tc, z0), x0 = shape[0][0], x1 = shape[1][0];
          // a door stands on the floor, so its foot may sit on the wall's own foot
          if (!shape.every((p, j) => holds(p) || (j < 2 && o.sill <= 0.01 && holds([p[0], p[1] + 0.06])))) { lost?.push({ o, why: 'fit' }); continue; }
          if (piers.some(([p0, p1]) => x0 < p1 + 0.02 && x1 > p0 - 0.02)) { lost?.push({ o, why: 'pier' }); continue; }
          // its middle and both its sides, so a tower or turret standing over part of it hides all of it
          const at = (t: number): Pt => [a[0] + d[0] * t + n[0] * 0.05, a[1] + d[1] * t + n[1] * 0.05], m = (o.frame ?? 0) + (o.hood ? HOOD : 0), feet = [at(tc), at(x0 - m), at(x1 + m)];
          if (others.some(({ o: w, poly: pl }) => solidFrom(w) < z0 + o.height && w.top > z0 && feet.some((p) => within(pl, p)))) { lost?.push({ o, why: 'volume' }); continue; }
          here.push({ o, shape });
        }
      }
    }
    // one above another is fine; side by side they must not overlap, and a door keeps its place over a window (a `first` set over any)
    const kept: Placed[] = [];
    for (const h of [...here].sort((x, y) => Number(!x.o.first) - Number(!y.o.first) || Number(x.o.kind !== 'door') - Number(y.o.kind !== 'door') || x.shape[0][0] - y.shape[0][0])) {
      const [x0, z0] = h.shape[0], x1 = h.shape[1][0], top = Math.max(...h.shape.map((p) => p[1]));
      if (kept.some((q) => { const qx0 = q.shape[0][0], qx1 = q.shape[1][0], qz0 = q.shape[0][1], qz1 = Math.max(...q.shape.map((p) => p[1])); return x0 < qx1 + 0.05 && x1 > qx0 - 0.05 && z0 < qz1 + 0.05 && top > qz0 - 0.05; })) { lost?.push({ o: h.o, why: 'overlap' }); continue; }
      kept.push(h);
    }
    return kept.sort((x, y) => x.shape[0][0] - y.shape[0][0]);
  });
}
/** The stretch of a wall an opening takes up between two heights (t from, t to), or null where it is clear of them: its hole there, and its hood moulding's width beside it. */
export function widthAt(pl: Placed, za: number, zb: number): [number, number] | null {
  const part = clip(clip(pl.shape, (p) => za - p[1]), (p) => p[1] - zb);
  if (part.length < 3 || Math.max(...part.map((p) => p[1])) - Math.min(...part.map((p) => p[1])) < 0.01) return null;
  const m = pl.o.hood ? HOOD + (pl.o.shafts ? SHAFT + 0.03 : 0) : 0;
  return [Math.min(...part.map((p) => p[0])) - m, Math.max(...part.map((p) => p[0])) + m];
}
/** How wide a hood moulding is, and how far it stands out of the wall; how deep the lit room behind a pane is. */
/** The plaque picture's width over its height. */
const PLAQUE = 2;
const HOOD = 0.14, PROUD = 0.11, ROOM = 1.1;
/** m a ground door's step stands above the ground. */
const STEP = 0.12;
/** How much wider the moulding round an opening is when it stands on shafts: its outer order. */
const SHAFT = 0.12;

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
  const sills = (stoneOf(v, doc).courses ?? []).filter((c) => !c.hidden && !c.dash).flatMap((c) => courseRows(c, v, doc).map((z) => ({ foot: z, top: z + profileHeight(profileOf(doc, c.profile)) * c.scale, walls: c.walls })));
  const onSill = (i: number, z: number) => sills.find((s) => (!s.walls || s.walls.includes(i)) && s.top > z - 0.13 && s.top < z + 0.03);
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
      const stone: Face[] = [], frame: Face[] = [], inner = inset(shape, f), step = o.kind === 'door' && o.sill <= 0.01;
      shape.forEach((p, k) => {
        const q = shape[(k + 1) % m], ip = inner[k], iq = inner[(k + 1) % m];
        if (k || !step) stone.push({ pts: [P(p), P(q), P(q, D), P(p, D)], out: inward(p, q) });
        frame.push({ pts: [P(p, Df), P(q, Df), P(iq, Df), P(ip, Df)], out: wallOut }, { pts: [P(ip, Df), P(iq, Df), P(iq, D), P(ip, D)], out: inward(p, q) });
      });
      const [x0, z0] = shape[0], x1 = shape[1][0], zs = shape[2][1];
      if (step) {
        // a door at the ground stands behind a step: a floor level with the ground would fight the grass for every pixel
        const h = z0 + STEP, front = -(PROUD + 0.05);
        stone.push({ pts: [P([x0, h], front), P([x1, h], front), P([x1, h], D), P([x0, h], D)], out: [0, 0, 1] }, { pts: [P([x0, z0], front), P([x1, z0], front), P([x1, h], front), P([x0, h], front)], out: wallOut });
        for (const [x, sg] of [[x0, -1], [x1, 1]] as const) stone.push({ pts: [P([x, z0], front), P([x, z0]), P([x, h]), P([x, h], front)], out: dir([sg, 0]) });
      }
      const headZ = (t: number) => { for (let k = 2; k + 1 < m; k++) { const p = shape[k], q = shape[k + 1]; if (t <= p[0] + 1e-9 && t >= q[0] - 1e-9 && p[0] - q[0] > 1e-9) return p[1] + ((q[1] - p[1]) * (t - p[0])) / (q[0] - p[0]); } return zs; };
      /** A bar of the frame: a rectangle in the wall's plane, standing forward of the pane. */
      const bar = (ta: number, tb: number, za: number, zb: number) => {
        if (tb - ta < 0.005 || zb - za < 0.005) return;
        const c: P2[] = [[ta, za], [tb, za], [tb, zb], [ta, zb]];
        frame.push({ pts: c.map((p) => P(p, Df)), out: wallOut });
        c.forEach((p, k) => { const q = c[(k + 1) % 4]; frame.push({ pts: [P(p, Df), P(q, Df), P(q, D), P(p, D)], out: neg(inward(p, q)) }); });
      };
      const bars = Math.max(0, Math.round(o.mullions));
      /**
       * A round bar following a line in the wall's plane: half a rod wd across, standing h forward of a base depth
       * (the pane by default). Three faces with a rod's normals, so it is lit as a round.
       */
      const rod = (line: P2[], wd: number, h: number, base = D, into = frame) => {
        const sec: [number, number, number][] = [[-0.5, 0, -0.88], [-0.2, 1, -0.38], [0.2, 1, 0.38], [0.5, 0, 0.88]];
        for (let k = 0; k + 1 < line.length; k++) {
          const p = line[k], q = line[k + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (l < 1e-6) continue;
          const ux = -(q[1] - p[1]) / l, uz = (q[0] - p[0]) / l, perp = dir([ux, uz]);
          const at = (e: P2, c: [number, number, number]) => P([e[0] + ux * wd * c[0], e[1] + uz * wd * c[0]], base - h * c[1]);
          const lean = (c: [number, number, number]): V3 => { const o = Math.sqrt(1 - c[2] * c[2]); return [perp[0] * c[2] + wallOut[0] * o, perp[1] * c[2] + wallOut[1] * o, perp[2] * c[2]]; };
          for (let j = 0; j < 3; j++) into.push({ pts: [at(p, sec[j]), at(q, sec[j]), at(q, sec[j + 1]), at(p, sec[j + 1])], out: wallOut, nor: [lean(sec[j]), lean(sec[j]), lean(sec[j + 1]), lean(sec[j + 1])] });
        }
      };
      // tracery, in round bars: each light under its own arch springing where the head does; over two lights the
      // mullion ends in a capital and a pointed almond stands on it between them, crossing the lights' heads
      const traced = !!o.tracery && bars > 0 && o.head !== 'flat', lw = o.width / (bars + 1), thick = Math.max(0.08, Math.min(0.17, o.width * 0.07)), deep = Math.min(D + 0.03, 0.16);
      // under a blunt head the tracery springs half a light's width below the head's own springing, the lights are as pointed
      // as that leaves room for, and the almond starts at the capital
      const low = o.head === 'low', ts = low ? Math.max(z0 + (zs - z0) * 0.5, zs - lw * 0.5) : zs, lightRise = low ? Math.max(lw * 0.5, Math.min(lw * 0.8, (headZ(x0 + lw / 2) - ts - f - thick) * 0.95)) : riseOf({ ...o, width: lw });
      const tm = (x0 + x1) / 2, top = headZ(tm) - f - thick * 0.3, foot = low ? ts + 0.03 : zs + lightRise * 0.5, almond = traced && bars === 1 && top - foot > 0.2;
      for (let j = 1; j <= bars; j++) { const t = x0 + lw * j; rod([[t, z0 + f], [t, almond ? foot : traced ? ts : Math.min(headZ(t - 0.03), headZ(t + 0.03)) - f]], thick * 1.15, deep); }
      if (traced) {
        for (let j = 0; j <= bars; j++) {
          // an outer light's arch springs half a bar inside the jamb, so the bar keeps within the opening
          const la = x0 + lw * j + (j === 0 ? thick / 2 : 0), lb = x0 + lw * (j + 1) - (j === bars ? thick / 2 : 0), lc = (la + lb) / 2, wl = lb - la;
          rod(low ? drop(lc, ts, wl, Math.min(lightRise, wl * 0.8)) : outline({ ...o, width: wl, height: riseOf({ ...o, width: wl }) + 0.1 }, lc, zs - 0.1).slice(2), thick, deep);
        }
        if (almond) {
          const hw = Math.min(lw * (low ? 0.4 : 0.36), (top - foot) * 0.3), N = 12;
          for (const sg of [-1, 1]) rod(Array.from({ length: N + 1 }, (_, k): P2 => [tm + sg * hw * Math.sin((Math.PI * k) / N), foot + ((top - foot) * k) / N]), thick * 0.8, deep);
          // the mullion's capital, where the tracery springs from it
          bar(tm - thick * 0.8, tm + thick * 0.8, ts - 0.08, ts + 0.04);
        }
      }
      if (o.transom && z0 + o.transom < zs) rod([[x0 + f, z0 + o.transom], [x1 - f, z0 + o.transom]], thick * 0.8, deep * 0.8);
      if (o.hood) {
        // a hood moulding over the head, and under a window a sill, both standing out of the wall
        const hw = HOOD, pr = PROUD, outer = inset(shape, -hw);
        if (o.shafts) {
          // two orders of moulding, the outer standing further out, each with its edges: over the head and on down both
          // jambs to the window's foot
          const far = inset(shape, -(hw + SHAFT)), p1 = 0.07, p2 = 0.16;
          for (let k = 1; k < m; k++) {
            const j = (k + 1) % m, p = shape[k], q = shape[j], op = outer[k], oq = outer[j], fp = far[k], fq = far[j];
            stone.push({ pts: [P(p, -p1), P(q, -p1), P(oq, -p1), P(op, -p1)], out: wallOut }, { pts: [P(p, -p1), P(q, -p1), P(q), P(p)], out: inward(p, q) },
              { pts: [P(op, -p2), P(oq, -p2), P(oq, -p1), P(op, -p1)], out: inward(p, q) }, { pts: [P(op, -p2), P(oq, -p2), P(fq, -p2), P(fp, -p2)], out: wallOut },
              { pts: [P(fp, -p2), P(fq, -p2), P(fq), P(fp)], out: neg(inward(p, q)) });
          }
          // their feet, level with the window's
          for (const [xs, sg] of [[x1, 1], [x0, -1]] as const) stone.push({ pts: [P([xs, z0], -p1), P([xs + sg * hw, z0], -p1), P([xs + sg * hw, z0], -p2), P([xs + sg * (hw + SHAFT), z0], -p2), P([xs + sg * (hw + SHAFT), z0]), P([xs, z0])], out: [0, 0, -1] });
        } else {
          // a surround: the moulding runs over the head and on down both jambs to the window's foot
          const round = outer.map((p, k): P2 => (k === 0 ? [x0 - hw, z0] : k === 1 ? [x1 + hw, z0] : p));
          for (let k = 1; k < m; k++) {
            const j = (k + 1) % m, p = shape[k], q = shape[j], op = round[k], oq = round[j];
            stone.push({ pts: [P(p, -pr), P(q, -pr), P(oq, -pr), P(op, -pr)], out: wallOut }, { pts: [P(op, -pr), P(oq, -pr), P(oq), P(op)], out: neg(inward(p, q)) }, { pts: [P(p, -pr), P(q, -pr), P(q), P(p)], out: inward(p, q) });
          }
          for (const k of [0, 1]) stone.push({ pts: [P(shape[k], -pr), P(round[k], -pr), P(round[k]), P(shape[k])], out: [0, 0, -1] });
        }
        if (o.keystone && o.head !== 'flat') {
          // a gilt keystone at the point of the arch, wider at its top, its face a painted panel (mats.keystone)
          const az = Math.max(...shape.map((p) => p[1])), tk = (x0 + x1) / 2, ks = Math.max(0.7, Math.min(1.4, o.width / 1.7)), c: P2[] = [[tk - 0.1 * ks, az - 0.06], [tk + 0.1 * ks, az - 0.06], [tk + 0.15 * ks, az + 0.38 * ks], [tk - 0.15 * ks, az + 0.38 * ks]];
          c.forEach((p, k) => { const q = c[(k + 1) % 4]; frame.push({ pts: [P(p, -0.25), P(q, -0.25), P(q), P(p)], out: neg(inward(p, q)) }); });
          add(o, 'keystone', [{ pts: c.map((p) => P(p, -0.25)), out: wallOut, uv: [[1 / 6, 0], [5 / 6, 0], [1, 1], [0, 1]] }]);
        }
        // no sill of its own where a course is the sill
        if (o.kind === 'window' && !onSill(i, z0)) {
          // wide and proud enough to carry the surround's feet
          const e = o.shafts ? 0.12 : HOOD + 0.06, sp = o.shafts ? 0.1 : PROUD + 0.05, c: P2[] = [[x0 - e, z0 - 0.12], [x1 + e, z0 - 0.12], [x1 + e, z0], [x0 - e, z0]];
          stone.push({ pts: c.map((p) => P(p, -sp)), out: wallOut });
          c.forEach((p, k) => { const q = c[(k + 1) % 4]; stone.push({ pts: [P(p, -sp), P(q, -sp), P(q), P(p)], out: neg(inward(p, q)) }); });
        }
      }
      if (o.panel && o.panel > 0.2 && o.kind === 'window' && (onSill(i, z0)?.foot ?? z0 - 0.12) - 0.29 - o.panel > v.base + 0.05) {
        // a plaque under the window: an apron of dressed stone hanging from the sill, as wide as the sill, with a band
        // along its foot; the painted panel (mats.plaque) is sunk into it behind a splayed reveal, as tall as panel
        // (under a course that is the sill, it hangs from that course's foot)
        // and reaching panelWide past the window on each side
        const px0 = x0 - Math.max(0, o.panelWide ?? 0), px1 = x1 + Math.max(0, o.panelWide ?? 0);
        const at = onSill(i, z0)?.foot ?? z0 - 0.12, pt = at - 0.1, pb = pt - o.panel, ab = pb - 0.1, ax0 = px0 - 0.12, ax1 = px1 + 0.12, A = 0.07, F = 0.012, r = 0.055;
        const rect = (ta: number, tb: number, za: number, zb: number): P2[] => [[ta, za], [tb, za], [tb, zb], [ta, zb]];
        const boss = (c: P2[], pr: number, into: Face[]) => { into.push({ pts: c.map((p) => P(p, -pr)), out: wallOut }); c.forEach((p, k) => { const q = c[(k + 1) % c.length]; into.push({ pts: [P(p, -pr), P(q, -pr), P(q), P(p)], out: neg(inward(p, q)) }); }); };
        // the apron's face is four slabs round the sunk panel, which share their inner edges with the reveal
        for (const c of [rect(ax0, ax1, ab, pb), rect(ax0, ax1, pt, at), rect(ax0, px0, pb, pt), rect(px1, ax1, pb, pt)]) stone.push({ pts: c.map((p) => P(p, -A)), out: wallOut });
        const edge = rect(ax0, ax1, ab, at);
        edge.forEach((p, k) => { const q = edge[(k + 1) % 4]; stone.push({ pts: [P(p, -A), P(q, -A), P(q), P(p)], out: neg(inward(p, q)) }); });
        boss(rect(ax0 - 0.03, ax1 + 0.03, ab - 0.07, ab), A + 0.035, stone);
        const outer = rect(px0, px1, pb, pt), inner = rect(px0 + r, px1 - r, pb + r, pt - r);
        outer.forEach((p, k) => { const j = (k + 1) % 4; stone.push({ pts: [P(p, -A), P(outer[j], -A), P(inner[j], -F), P(inner[k], -F)], out: wallOut }); });
        // the picture is PLAQUE times as wide as tall: a field of another shape shows more of its plain margin (the texture mirrors past its edges)
        const fw = px1 - px0 - 2 * r, fh = o.panel - 2 * r, ru = Math.max(1, fw / fh / PLAQUE) / 2, rv = Math.max(1, PLAQUE * fh / fw) / 2;
        add(o, 'plaque', [{ pts: inner.map((p) => P(p, -F)), out: wallOut, uv: [[0.5 - ru, 0.5 - rv], [0.5 + ru, 0.5 - rv], [0.5 + ru, 0.5 + rv], [0.5 - ru, 0.5 + rv]] }]);
      }
      add(o, 'wall', stone); add(o, 'frame', frame);
      // a round-headed door's leaf is a painted pair of doors (mats.doorArt), the picture fitted to its outline
      const tall = Math.max(...shape.map((p) => p[1])) - z0, painted = o.kind === 'door' && o.head === 'round';
      // a pane tells its glass which window it is: u is metres from the window's middle plus 64 for each step of a number of
      // its own, v metres above its foot plus 16 for each half metre of its height (surface.ts glazing reads them back)
      const own = Math.abs(Math.round(x0 * 13 + z0 * 7 + wallOut[0] * 57 + wallOut[1] * 91)) % 200, glass = o.kind !== 'door';
      const uv = painted ? shape.map((p): [number, number] => [(p[0] - x0) / (x1 - x0), (p[1] - z0) / tall])
        : glass ? shape.map((p): [number, number] => [p[0] - (x0 + x1) / 2 + 32 + 64 * own, p[1] - z0 + 16 * Math.min(31, Math.round(tall * 2))]) : null;
      add(o, painted ? 'doorArt' : glass ? 'glass' : 'door', [{ pts: shape.map((p) => P(p, D)), out: wallOut, ...(uv ? { uv } : {}) }]);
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
