/**
 * Snow lying on a look's roofs (looks.ts roof.snow): one soft coat over the shingles of every slope, rounded over its
 * ridges, hanging a little over the edges where it has stayed, and slid off in places so the roof shows along the eaves.
 * It is a skin that dives under the shingles where none lies, so its edge is the line where the two meet.
 * why: code/2026-12-26-snow-on-roofs
 */
import { add, around, clip, colour, dice, dot, mix, onSlope, patches, slopeOf, unit, type DressPart, type P2, type Slope } from './dress';
import type { Look } from './looks';
import type { Building, Face, Pt, V3, Volume } from './model';
import type { RoofLine } from './roofs';

/** How far apart its points stand (m), and how wide its rounded edge is. */
const STEP = 0.2, LIP = 0.26;

type Edge = { p: P2; q: P2; /** into the slope */ n: P2; kind: 'eave' | 'verge' | 'joint'; out: V3 };

/** A slope's edges: its eave, its free ends, and the joints with the roof's other slopes. `rest`: the slab's upright faces, which only stand on the outline. */
function edgesOf(f: Face, l: Slope, rest: Face[]): Edge[] {
  const turned = l.poly.reduce((s, p, i) => { const q = l.poly[(i + 1) % l.poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) < 0, order = f.pts.map((_, i) => i);
  if (turned) order.reverse();
  return order.map((i, k): Edge => {
    const j = order[(k + 1) % order.length], p = l.poly[i], q = l.poly[j], e: P2 = [q[0] - p[0], q[1] - p[1]], len = Math.hypot(...e) || 1, n: P2 = [-e[1] / len, e[0] / len];
    const flat = add([0, 0, 0], [l.h, -n[0]], [l.s, -n[1]]), out = unit([flat[0], flat[1], 0]), a = f.pts[i], b = f.pts[j];
    const free = rest.some((x) => Math.abs(x.out[2]) < 0.1 && dot(x.out, out) > 0.99 && Math.abs((x.pts[0][0] - a[0]) * out[0] + (x.pts[0][1] - a[1]) * out[1]) < 0.01);
    return { p, q, n, out, kind: !free ? 'joint' : Math.abs(a[2] - b[2]) < 0.05 && n[1] > 0 ? 'eave' : 'verge' };
  });
}

/** The snow on one volume's roof. `tops`: its slopes; `lines`: its ridges and hips; `sag`: how the old roof has sunk (dress.ts sagOf). */
export function snowcap(v: Volume, doc: Building, look: Look, tops: Face[], rest: Face[], lines: RoofLine[], sag: (p: V3) => V3, seed: string): DressPart[] {
  const s = look.roof.snow;
  if (!s) return [];
  const rnd = dice(seed), own = Math.floor(rnd() * 99), snow: Face[] = [], base = look.roof.deep * 1.1, tints = s.tints.map((t) => colour(t, 'snow')), ice = colour(s.ice ?? s.tints[0], 'snow');
  const stacks = doc.volumes.filter((o) => o.stack && o.top > v.top).map((o) => around(o.poly.map((p): P2 => [p[0] * doc.cell, p[1] * doc.cell])));
  // the nearest ridge or hip on the plan: how far off it is (m), the level direction across it, and how steeply the roof falls away from it
  const slopes = tops.map(slopeOf), across = lines.map((l) => { const e = [l.b[0] - l.a[0], l.b[1] - l.a[1]], len = Math.hypot(...e) || 1; const m: V3 = [-e[1] / len, e[0] / len, 0], falls = slopes.filter((x) => [l.a, l.b].every((p) => Math.abs(dot(add(p, [x.o, -1]), x.n)) < 0.02)).map((x) => Math.abs(dot(x.n, m)) / x.n[2]); return { a: l.a, e, len, m, kept: l.kind === 'ridge' ? 0.8 : 0.3, falls: Math.min(0.9, ...falls) }; });
  const nearest = (p: V3) => { let at = 9, m: V3 = [0, 0, 0], falls = 0, kept = 1; for (const l of across) { const t = Math.max(0, Math.min(1, ((p[0] - l.a[0]) * l.e[0] + (p[1] - l.a[1]) * l.e[1]) / l.len ** 2)), d = Math.hypot(p[0] - l.a[0] - l.e[0] * t, p[1] - l.a[1] - l.e[1] * t); if (d < at) { at = d; m = l.m; falls = l.falls; kept = l.kept; } } return { at, m, falls, kept }; };
  tops.forEach((f, i) => {
    const l = slopes[i], cos = l.n[2], edges = edgesOf(f, l, rest), { a0, a1, b0, b1 } = around(l.poly), over = (e: Edge) => (e.kind === 'eave' ? 0.26 : e.kind === 'verge' ? 0.06 : 0.02);
    const off = (e: Edge, a: number, b: number) => (a - e.p[0]) * e.n[0] + (b - e.p[1]) * e.n[1] + over(e);
    // how far inside the snow a point is (m), below 0 where none lies. It goes from the eaves up, in tongues; along a ridge it always stays, and in a narrow line down a hip
    const lies = (a: number, b: number, at: V3): number => {
      let d = 1;
      const line = nearest(at), kept = Math.max(0, 1 - line.at / line.kept);
      for (const e of edges) {
        if (e.kind === 'joint') continue;
        // (at an eave it hangs over whole or has gone well past it, never a scrap of it under the lowest shingles)
        if (e.kind === 'eave') { const x = patches(a * 0.7, own, own + 1) * 0.65 + patches(a * 2.1, own, own + 3) * 0.35 - (s.share - 0.1); d = Math.min(d, off(e, a, b) * 1.7 + 0.08 - (x > 0 ? 0.75 + s.slid * 1.5 * (x / (1.1 - s.share)) ** 0.7 : Math.max(0, 0.75 + x * 12))); }
        else d = Math.min(d, off(e, a, b) + 0.04 - Math.max(0, patches(b * 1.1, own, own + 2) - 0.55) * 0.6 * (1 - kept));
      }
      const thin = patches(a * 0.75, b * 0.45, own + 5) * 0.65 + patches(a * 2.4, b * 1.5, own + 6) * 0.35 + 0.12 * (1 - Math.min(1, (b - b0) / 1.5));
      d = Math.min(d, (s.share + kept - thin) * 1.6);
      // a thawed ring round a chimney
      for (const c of stacks) d = Math.min(d, Math.hypot(Math.max(c.a0 - at[0], 0, at[0] - c.a1), Math.max(c.b0 - at[1], 0, at[1] - c.b1)) - 0.12);
      return d;
    };
    const deep = (d: number, at: V3) => (d <= 0 ? Math.max(-0.25, d * 0.9) - 0.02 // (it comes up steeply past the shingles' thick lower ends)
      : look.roof.deep * 0.95 * Math.min(1, d / 0.07) + s.deep * (0.55 + 0.6 * patches(at[0] * 0.7, at[1] * 0.7, own + 7) + 0.3 * patches(at[0] * 1.7, at[1] * 1.7, own + 9)) * Math.sqrt(1 - (1 - Math.min(1, d / LIP)) ** 2));
    const R = 0.4, point = (a: number, b: number): V3 => {
      const p = onSlope(l, a, b), line = nearest(p), round = line.at < R ? (line.falls * (R - line.at) ** 2) / (2 * R) : 0;
      return sag([p[0], p[1], p[2] + (base + deep(lies(a, b, p), p)) / cos - round]);
    };
    const normal = (a: number, b: number): V3 => {
      const h = 0.05, x0 = point(a - h, b), x1 = point(a + h, b), y0 = point(a, b - h), y1 = point(a, b + h), u = [x1[0] - x0[0], x1[1] - x0[1], x1[2] - x0[2]], w = [y1[0] - y0[0], y1[1] - y0[1], y1[2] - y0[2]];
      const c = unit([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]), n: V3 = c[2] < 0 ? [-c[0], -c[1], -c[2]] : c, line = nearest(onSlope(l, a, b));
      // (on a ridge both slopes' snow looks the same way: neither leans across it)
      return unit(add(n, [line.m, -dot(n, line.m) * Math.max(0, 1 - line.at / R)]));
    };
    const tint = (at: V3): V3 => { const k = patches(at[0] * 0.6, at[1] * 0.6, own + 8) * (tints.length - 1), i = Math.min(tints.length - 1, Math.floor(k)); return mix(tints[i], tints[Math.min(tints.length - 1, i + 1)], k - i); };
    const na = Math.max(2, Math.ceil((a1 - a0 + 0.6) / STEP)), nb = Math.max(2, Math.ceil((b1 - b0 + 0.6) / STEP)), da = (a1 - a0 + 0.6) / na, db = (b1 - b0 + 0.6) / nb;
    for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
      const x = a0 - 0.3 + i * da, y = b0 - 0.3 + j * db;
      let c: P2[] = [[x, y], [x + da, y], [x + da, y + db], [x, y + db]];
      for (const e of edges) c = c.length ? clip(c, (p) => -off(e, p[0], p[1])) : c;
      if (c.length < 3 || c.every((p) => lies(p[0], p[1], onSlope(l, p[0], p[1])) < -0.04)) continue;
      const pts = c.map((p) => point(p[0], p[1])), nor = c.map((p) => normal(p[0], p[1])), tone = pts.map(tint);
      for (let k = 1; k + 1 < c.length; k++) snow.push({ pts: [pts[0], pts[k], pts[k + 1]], out: [0, 0, 1], nor: [nor[0], nor[k], nor[k + 1]], uv: [c[0], c[k], c[k + 1]], tint: [tone[0], tone[k], tone[k + 1]] });
    }
    // the underside of its lip, back to the roof's edge, and icicles off it along the eaves
    for (const e of edges) {
      if (e.kind === 'joint') continue;
      const len = Math.hypot(e.q[0] - e.p[0], e.q[1] - e.p[1]), t: P2 = [(e.q[0] - e.p[0]) / len, (e.q[1] - e.p[1]) / len], n = Math.max(1, Math.round(len / STEP));
      const on = (x: number, back: number): P2 => [e.p[0] + t[0] * x - e.n[0] * (over(e) - back), e.p[1] + t[1] * x - e.n[1] * (over(e) - back)], held = (x: number) => [0.04, 0.35].every((back) => { const p = on(x, back); return lies(p[0], p[1], onSlope(l, p[0], p[1])) > (back > 0.1 ? 0.18 : 0.06); });
      for (let k = 0; k < n; k++) {
        const x0 = (len * k) / n, x1 = (len * (k + 1)) / n;
        if (!held(x0) || !held(x1)) continue;
        const a = on(x0, 0), b = on(x1, 0), c = on(x1, over(e)), d = on(x0, over(e)), low = (p: P2) => sag(onSlope(l, p[0], p[1], -0.04)), pa = point(...a), pb = point(...b), hang = (p: V3): V3 => [p[0] - e.out[0] * 0.03, p[1] - e.out[1] * 0.03, p[2] - 0.17], tone = tint(pa), round = unit(add(e.out, [[0, 0, 1], 0.7]));
        // (its thick face, then in under it)
        snow.push({ pts: [pa, pb, hang(pb), hang(pa)], out: e.out, nor: [round, round, e.out, e.out], tint: tone }, { pts: [hang(pa), hang(pb), low(c), low(d)], out: [0, 0, -1], tint: mix(tone, [0, 0, 0], 0.25) });
      }
      if (e.kind === 'eave' && s.ice) for (let x = 0.1 + rnd() * 0.3; x < len - 0.1; x += 0.07 + rnd() * 0.2 + (rnd() < 0.3 ? 0.5 : 0)) {
        if (!held(x)) { rnd(); rnd(); continue; }
        const p = on(x, 0.06), q = add(point(p[0], p[1]), [[0, 0, 1], -0.16]), h = 0.1 + rnd() ** 2 * 0.42, w = 0.018 + h * 0.07, turn = rnd() * 2, ring = [0, 1, 2].map((k): V3 => [q[0] + Math.cos(turn + k * 2.094) * w, q[1] + Math.sin(turn + k * 2.094) * w, q[2]]), tip: V3 = [q[0], q[1], q[2] - h];
        for (let k = 0; k < 3; k++) { const m = turn + k * 2.094 + 1.047, o: V3 = [Math.cos(m), Math.sin(m), 0]; snow.push({ pts: [ring[k], ring[(k + 1) % 3], tip], out: o, nor: [o, o, o], tint: ice }); }
      }
    }
  });
  return [{ mat: 'snow', faces: snow, key: 'r:roof' }];
}

/** Snow on a chimney's rim, thawed back from its pot and heaped to one side. `corners`: the chimney's (m), in order. */
export function rimSnow(corners: Pt[], top: number, tint: V3, seed: string): Face[] {
  const rnd = dice(seed), own = Math.floor(rnd() * 99), turn = rnd() * Math.PI * 2, m = corners.reduce((s, p): Pt => [s[0] + p[0] / corners.length, s[1] + p[1] / corners.length], [0, 0] as Pt), out: Face[] = [];
  // (each side in four, its corners cut off)
  const at = corners.flatMap((p, i) => { const q = corners[(i + 1) % corners.length]; return [0.1, 0.37, 0.63, 0.9].map((t): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); });
  const heap = at.map((p, i) => Math.max(0.12, 0.62 + 0.55 * Math.cos(Math.atan2(p[1] - m[1], p[0] - m[0]) - turn) + (patches(i * 0.7, own, own) - 0.5) * 0.7));
  const rings = heap.map((h): P2[] => [[1.02 + 0.05 * h, -0.03 - 0.1 * h], [1.03 + 0.04 * h, 0.05 * h], [0.92, 0.17 * h], [0.76, 0.14 * h], [0.7 - 0.08 * h, -0.02]]);
  const on = (i: number, k: number): V3 => { const p = at[i % at.length], [f, up] = rings[i % at.length][k]; return [m[0] + (p[0] - m[0]) * f, m[1] + (p[1] - m[1]) * f, top + up]; };
  for (let i = 0; i < at.length; i++) {
    const e = unit([(at[i][0] + at[(i + 1) % at.length][0]) / 2 - m[0], (at[i][1] + at[(i + 1) % at.length][1]) / 2 - m[1], 0]), away = [1, 0.75, 0.1, -0.5].map((k) => unit(add([0, 0, 1 - Math.abs(k) * 0.9], [e, k])));
    for (let k = 0; k < 4; k++) out.push({ pts: [on(i, k), on(i + 1, k), on(i + 1, k + 1), on(i, k + 1)], out: away[k], tint });
  }
  return out;
}
