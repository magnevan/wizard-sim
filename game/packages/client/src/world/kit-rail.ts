/**
 * Railings drawn as whole lines, the way a mason builds them (kit-render.ts draws them with these faces): a run's
 * coping and body, or its plinth and top rail, swept unbroken along its line and mitred at its bends; balusters stood
 * upright along it; posts only at its ends, its corners and its slope breaks. Pure geometry, as building Faces in plan
 * metres (x, y) with height (z), for building/mesh.ts geometry(). why: code/2026-12-19-railings-as-lines
 *
 * Two styles: `parapet`, a solid low wall under a moulded coping (an ordinary terrace edge), and `balustrade`, turned
 * balusters between a plinth and a top rail (flights, ramps). Both are a handful of faces per straight stretch,
 * whatever its length.
 */
import type { Face, V3 } from './building/model';

/** The railings' sizes (m). */
export const RAIL = {
  /** height of a parapet's or balustrade's top over its foot */
  h: 0.9,
  /** a parapet: its body's half thickness, its coping's half width and depth */
  body: 0.1, cope: 0.13, copeH: 0.11,
  /** a balustrade: plinth half width and height, top rail half width and depth */
  plinth: 0.12, plinthH: 0.15, rail: 0.12, railH: 0.11,
  /** balusters: spacing along the run, and their turned outline (radius at fractions of their height) */
  pitch: 0.2, turn: [[0, 0.042], [0.25, 0.07], [0.5, 0.052], [0.82, 0.034], [1, 0.046]] as [number, number][],
  /** posts: half width, height over the run's foot, cap half width and depth */
  post: 0.165, postH: 1.05, cap: 0.2, capH: 0.09,
  /** how far a run's foot sinks into what it stands on, so no gap shows under it */
  sink: 0.05,
  /** a bend sharper than this (radians) takes a post */
  corner: 0.35,
};

export type RailStyle = 'parapet' | 'balustrade';
/** A point on a run's middle line: plan (m) and the height of its foot (m). */
export type RailPt = [number, number, number];

/** A profile across a run: points (across m, out positive; up m from the foot), walked back-bottom over the top to front-bottom. */
function profile(style: RailStyle): [number, number][] {
  const s = RAIL.sink, h = RAIL.h;
  if (style === 'parapet') {
    const b = RAIL.body, c = RAIL.cope, ch = h - RAIL.copeH;
    return [[-b, -s], [-b, ch], [-c, ch], [-c, h], [c, h], [c, ch], [b, ch], [b, -s]];
  }
  return [];
}
/** The balustrade's two bands: its plinth and its top rail. */
function bands(): [number, number][][] {
  const s = RAIL.sink, h = RAIL.h, p = RAIL.plinth, r = RAIL.rail, ph = RAIL.plinthH, rh = h - RAIL.railH;
  return [
    [[-p, -s], [-p, ph], [p, ph], [p, -s]],
    [[-r * 0.8, rh], [-r, rh + 0.03], [-r, h], [r, h], [r, rh + 0.03], [r * 0.8, rh], [-r * 0.8, rh]],
  ];
}

/** Each point's mitre: the plan direction to offset along, already scaled so an offset of d lands d from both lines. */
function mitres(pts: RailPt[], closed: boolean): [number, number][] {
  const n = pts.length, nor = (i: number): [number, number] => {
    const a = pts[i], b = pts[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  };
  return pts.map((_, i) => {
    const before = i > 0 ? nor(i - 1) : closed ? nor(n - 1) : null, after = i < n - 1 || closed ? nor(i % n) : null;
    if (!before) return after!;
    if (!after) return before;
    const mx = before[0] + after[0], my = before[1] + after[1], l = Math.hypot(mx, my);
    if (l < 1e-6) return after;
    const ux = mx / l, uy = my / l, cos = Math.max(0.33, ux * after[0] + uy * after[1]);
    return [ux / cos, uy / cos];
  });
}

/** The turn (radians) at each point of a run: 0 at its ends. */
export function turns(pts: RailPt[], closed = false): number[] {
  const n = pts.length;
  return pts.map((p, i) => {
    if (!closed && (i === 0 || i === n - 1)) return 0;
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const t0 = Math.atan2(p[1] - a[1], p[0] - a[0]), t1 = Math.atan2(b[1] - p[1], b[0] - p[0]);
    return Math.abs(Math.atan2(Math.sin(t1 - t0), Math.cos(t1 - t0)));
  });
}

/** Drop the points of a run that lie on a straight, even line between their neighbours (but those `keep` names): a straight stretch is one span. `from`: each kept point's index in pts. */
export function simplify(pts: RailPt[], closed = false, keep: (i: number) => boolean = () => false): { pts: RailPt[]; from: number[] } {
  const t = turns(pts, closed), out: RailPt[] = [], from: number[] = [];
  pts.forEach((p, i) => {
    if (keep(i)) { out.push(p); from.push(i); return; }
    const a = pts[i - 1], b = pts[i + 1];
    const level = !a || !b || Math.abs((p[2] - a[2]) / (Math.hypot(p[0] - a[0], p[1] - a[1]) || 1) - (b[2] - p[2]) / (Math.hypot(b[0] - p[0], b[1] - p[1]) || 1)) < 1e-3;
    if ((closed || (i > 0 && i < pts.length - 1)) && t[i] < 0.005 && level) return;
    out.push(p); from.push(i);
  });
  return out.length >= 2 ? { pts: out, from } : { pts, from: pts.map((_, i) => i) };
}

/** Sweep a profile along a run's spans [i0, i1) into faces. */
function sweep(pts: RailPt[], m: [number, number][], prof: [number, number][], i0: number, i1: number, closed: boolean, out: Face[]) {
  const n = pts.length, at = (i: number, [o, z]: [number, number]): V3 => { const p = pts[i % n], q = m[i % n]; return [p[0] + q[0] * o, p[1] + q[1] * o, p[2] + z]; };
  // the stone laid along the run: u its length so far (m, along the slope), v round the profile (m); so its joints
  // stand square to the run on every face, mitred bends and slopes too
  const along = [0];
  for (let i = 1; i <= n; i++) { const a = pts[i - 1], b = pts[i % n]; along.push(along[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); }
  const round = [0];
  for (let k = 1; k < prof.length; k++) round.push(round[k - 1] + Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]));
  for (let i = i0; i < i1; i++) {
    const j = closed ? (i + 1) % n : i + 1, a = pts[i], b = pts[j], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    const ua = along[i], ub = along[i + 1];
    for (let k = 0; k + 1 < prof.length; k++) {
      const p = prof[k], q = prof[k + 1], dO = q[0] - p[0], dZ = q[1] - p[1];
      if (Math.abs(dO) + Math.abs(dZ) < 1e-6) continue;
      out.push({ pts: [at(i, p), at(j, p), at(j, q), at(i, q)], out: [nx * -dZ, ny * -dZ, dO], uv: [[ua, round[k]], [ub, round[k]], [ub, round[k + 1]], [ua, round[k + 1]]] });
    }
  }
}
/** A profile's end face at point i, facing `dir` (plan). */
function cap(pts: RailPt[], m: [number, number][], prof: [number, number][], i: number, dir: [number, number], out: Face[]) {
  const p = pts[i], q = m[i];
  out.push({ pts: prof.map(([o, z]): V3 => [p[0] + q[0] * o, p[1] + q[1] * o, p[2] + z]), out: [dir[0], dir[1], 0], concave: true });
}

/** A post on a run at plan (x, y), its foot at z, turned to `ang` (radians), `s` times the plain size; a finial on top if asked. */
export function post(x: number, y: number, z: number, ang: number, s: number, finial: boolean, out: Face[]) {
  const c = Math.cos(ang), sn = Math.sin(ang);
  const P = (u: number, v: number, h: number): V3 => [x + u * c - v * sn, y + u * sn + v * c, z + h];
  const block = (w: number, z0: number, z1: number, top: boolean) => {
    const q: [number, number][] = [[-w, -w], [w, -w], [w, w], [-w, w]];
    for (let k = 0; k < 4; k++) {
      const [u0, v0] = q[k], [u1, v1] = q[(k + 1) % 4], mu = (u0 + u1) / 2, mv = (v0 + v1) / 2;
      // (laid square to the post: along each face, and in its own frame on top)
      out.push({ pts: [P(u0, v0, z0), P(u1, v1, z0), P(u1, v1, z1), P(u0, v0, z1)], out: [mu * c - mv * sn, mu * sn + mv * c, 0], uv: [[0, z0], [2 * w, z0], [2 * w, z1], [0, z1]] });
    }
    const flat = q.map(([u, v]): [number, number] => [u + w, v + w]);
    if (top) out.push({ pts: q.map(([u, v]) => P(u, v, z1)), out: [0, 0, 1], uv: flat });
    else out.push({ pts: q.map(([u, v]) => P(u, v, z0)), out: [0, 0, -1], uv: flat });
  };
  const w = RAIL.post * s, cw = RAIL.cap * s, h = RAIL.postH * s, ch = RAIL.capH * s;
  block(w, -RAIL.sink, h - ch, false); out.pop();   // (its body: no bottom, no top: the cap sits on it)
  block(cw, h - ch, h, true);
  out.push({ pts: [[-cw, -cw], [cw, -cw], [cw, cw], [-cw, cw]].map(([u, v]) => P(u, v, h - ch)), out: [0, 0, -1], uv: [[0, 0], [2 * cw, 0], [2 * cw, 2 * cw], [0, 2 * cw]] });
  if (finial) {
    // a squat urn: a ring of six round a neck, closing to a point
    const ring = (r: number, hh: number) => Array.from({ length: 6 }, (_, k) => P(Math.cos((k * Math.PI) / 3) * r, Math.sin((k * Math.PI) / 3) * r, hh));
    const a = ring(0.07 * s, h), b = ring(0.115 * s, h + 0.09 * s), top = P(0, 0, h + 0.22 * s);
    for (let k = 0; k < 6; k++) {
      const k1 = (k + 1) % 6, mid = (k + 0.5) * (Math.PI / 3), o: V3 = [Math.cos(mid) * c - Math.sin(mid) * sn, Math.cos(mid) * sn + Math.sin(mid) * c, 0];
      out.push({ pts: [a[k], a[k1], b[k1], b[k]], out: o });
      out.push({ pts: [b[k], b[k1], top], out: [o[0], o[1], 0.8] });
    }
  }
}

/** One baluster at plan (x, y), from z0 up to z1: six sides, smooth, its outline RAIL.turn. */
function baluster(x: number, y: number, z0: number, z1: number, out: Face[]) {
  const S = 6, t = RAIL.turn, H = z1 - z0;
  const rim = (r: number, f: number) => Array.from({ length: S }, (_, k): V3 => [x + Math.cos((k * 2 * Math.PI) / S) * r, y + Math.sin((k * 2 * Math.PI) / S) * r, z0 + f * H]);
  const nor = (k: number): V3 => [Math.cos((k * 2 * Math.PI) / S), Math.sin((k * 2 * Math.PI) / S), 0];
  for (let b = 0; b + 1 < t.length; b++) {
    const lo = rim(t[b][1], t[b][0]), hi = rim(t[b + 1][1], t[b + 1][0]);
    for (let k = 0; k < S; k++) {
      const k1 = (k + 1) % S, mid = ((k + 0.5) * 2 * Math.PI) / S;
      out.push({ pts: [lo[k], lo[k1], hi[k1], hi[k]], out: [Math.cos(mid), Math.sin(mid), 0], nor: [nor(k), nor(k1), nor(k1), nor(k)] });
    }
  }
}

/** Where a run wants posts: its ends (if open), its corners and its slope breaks, as point indices. */
export function postPoints(pts: RailPt[], closed = false): number[] {
  const t = turns(pts, closed), out: number[] = [];
  pts.forEach((p, i) => {
    const a = pts[i - 1], b = pts[i + 1];
    const slope = (u: RailPt, v: RailPt) => (v[2] - u[2]) / (Math.hypot(v[0] - u[0], v[1] - u[1]) || 1);
    const brk = a && b && Math.abs(slope(a, p) - slope(p, b)) > 0.05;
    if ((!closed && (i === 0 || i === pts.length - 1)) || t[i] > RAIL.corner || brk) out.push(i);
  });
  return out;
}

export type RunOpts = {
  closed?: boolean;
  /** indices of points that get a post (default postPoints) */
  posts?: number[];
  /** points (by index) whose post is drawn by someone else: the run ends in it but draws none */
  borrowed?: Set<number>;
  /** the posts' size, by index (default 1) */
  postScale?: (i: number) => number;
  /** split the faces into pieces about this long (m), so each can be culled on its own */
  piece?: number;
};

/**
 * A whole run's faces, in pieces about opts.piece long (one piece if not given). Posts stand at opts.posts; an open run
 * without a post at an end is closed by an end face there.
 */
export function railRun(input: RailPt[], style: RailStyle, opts: RunOpts = {}): Face[][] {
  const closed = !!opts.closed;
  const pts = input;
  const n = pts.length, m = mitres(pts, closed), spans = closed ? n : n - 1;
  const posts = opts.posts ?? postPoints(pts, closed), postSet = new Set(posts), borrowed = opts.borrowed ?? new Set<number>();
  // the pieces: runs of spans about opts.piece long
  const cuts = [0];
  if (opts.piece) { let acc = 0; for (let i = 0; i < spans; i++) { const a = pts[i], b = pts[(i + 1) % n]; acc += Math.hypot(b[0] - a[0], b[1] - a[1]); if (acc >= opts.piece && i + 1 < spans) { cuts.push(i + 1); acc = 0; } } }
  cuts.push(spans);
  const pieces: Face[][] = [];
  const dirAt = (i: number, way: number): [number, number] => { const a = pts[i], b = pts[i + way]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(a[0] - b[0]) / l, (a[1] - b[1]) / l]; };
  for (let c = 0; c + 1 < cuts.length; c++) {
    const out: Face[] = [], i0 = cuts[c], i1 = cuts[c + 1];
    if (style === 'parapet') sweep(pts, m, profile('parapet'), i0, i1, closed, out);
    else for (const b of bands()) sweep(pts, m, b, i0, i1, closed, out);
    // balusters: evenly along each span, clear of the posts at its ends
    if (style === 'balustrade') for (let i = i0; i < i1; i++) {
      const a = pts[i], b = pts[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const clearA = postSet.has(i) ? RAIL.post * (opts.postScale?.(i) ?? 1) + 0.06 : 0.1, clearB = postSet.has((i + 1) % n) ? RAIL.post * (opts.postScale?.((i + 1) % n) ?? 1) + 0.06 : 0.1;
      const room = l - clearA - clearB; if (room <= 0) continue;
      const k = Math.max(1, Math.round(room / RAIL.pitch) + 1), step = k > 1 ? room / (k - 1) : 0;
      for (let j = 0; j < k; j++) {
        const s = (k > 1 ? clearA + j * step : l / 2) / l, x = a[0] + (b[0] - a[0]) * s, y = a[1] + (b[1] - a[1]) * s, z = a[2] + (b[2] - a[2]) * s;
        baluster(x, y, z + RAIL.plinthH - 0.01, z + RAIL.h - RAIL.railH + 0.01, out);
      }
    }
    // posts at the points this piece owns (its first point, and the last if it is the run's end)
    for (let i = i0; i <= (c + 2 === cuts.length && !closed ? i1 : i1 - 1); i++) {
      const k = i % n;
      if (!postSet.has(k) || borrowed.has(k)) continue;
      const a = pts[k], b = pts[(k + 1) % n] === a || (!closed && k === n - 1) ? pts[k - 1] : pts[(k + 1) % n], ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      post(a[0], a[1], a[2], ang, opts.postScale?.(k) ?? 1, style === 'balustrade' || (!closed && (k === 0 || k === n - 1)), out);
    }
    // an open end with no post: closed by an end face
    if (!closed) for (const [i, way] of [[0, 1], [n - 1, -1]] as const) {
      if ((i === 0 && i0 !== 0) || (i === n - 1 && i1 !== spans)) continue;
      if (postSet.has(i) && !borrowed.has(i)) continue;
      const d = dirAt(i, way);
      if (style === 'parapet') cap(pts, m, profile('parapet'), i, d, out);
      else for (const b of bands()) cap(pts, m, b, i, d, out);
    }
    pieces.push(out);
  }
  return pieces;
}

/** A straight run from a to b cut into equal spans at most `every` m long (so a post can stand at each joint). */
export function spans(a: RailPt, b: RailPt, every: number): RailPt[] {
  const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / every - 1e-6));
  return Array.from({ length: k + 1 }, (_, j): RailPt => [a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k, a[2] + ((b[2] - a[2]) * j) / k]);
}

/** A wall-top segment for joining into runs: plan ends (u), the foot height (m), and which side is out (the lower floor). */
export type RailSeg = { a: [number, number]; b: [number, number]; z: number; out: [number, number] };

/**
 * Join segments that share ends (and their height) into runs: each as its points (u, in order) and whether it closes on
 * itself. A run stops where three or more segments meet, or where the height changes. Each run is ordered so its
 * segments' outer side is on its right, as its first segment's.
 */
export function joinRuns(segs: RailSeg[]): { pts: [number, number][]; z: number; closed: boolean; segs: RailSeg[] }[] {
  const key = (p: [number, number], z: number) => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)},${Math.round(z * 100)}`;
  const at = new Map<string, number[]>();
  segs.forEach((s, i) => { for (const p of [s.a, s.b]) { const k = key(p, s.z); (at.get(k) ?? at.set(k, []).get(k)!).push(i); } });
  const used = new Set<number>(), runs: ReturnType<typeof joinRuns> = [];
  const walk = (start: number, from: [number, number]) => {
    const z = segs[start].z, pts: [number, number][] = [from], list: RailSeg[] = [];
    let cur = start, p = from;
    for (;;) {
      used.add(cur); list.push(segs[cur]);
      const s = segs[cur], q = key(s.a, z) === key(p, z) ? s.b : s.a;
      pts.push(q);
      const nb = at.get(key(q, z)) ?? [];
      if (nb.length !== 2) return { pts, z, closed: false, segs: list };
      const nx = nb.find((j) => j !== cur)!;
      if (used.has(nx)) return { pts: pts.slice(0, -1), z, closed: true, segs: list };
      cur = nx; p = q;
    }
  };
  // open runs from their ends (a point with one segment, or a junction), then what is left: closed loops
  for (const [k, list] of at) if (list.length !== 2) for (const i of list) if (!used.has(i)) { const s = segs[i]; runs.push(walk(i, key(s.a, s.z) === k ? s.a : s.b)); }
  segs.forEach((s, i) => { if (!used.has(i)) runs.push(walk(i, s.a)); });
  // (out on the right: the run's way turned clockwise; flip it where its first segment says out is on the left)
  for (const r of runs) {
    const [a, b] = r.pts, s = r.segs[0], dx = b[0] - a[0], dy = b[1] - a[1];
    if (dy * s.out[0] - dx * s.out[1] < 0) r.pts.reverse();
  }
  return runs;
}

/** A run's points moved d (m) to its left (in from a wall's edge, when its out side is on the right), mitred at its bends. */
export function inset(pts: RailPt[], d: number, closed = false): RailPt[] {
  const m = mitres(pts, closed);
  return pts.map((p, i): RailPt => [p[0] + m[i][0] * d, p[1] + m[i][1] * d, p[2]]);
}
