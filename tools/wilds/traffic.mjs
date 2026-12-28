/**
 * Who goes where on a land's roads: people travel between its villages and camps, and a few come and go at every way's end, each by the
 * shortest way along the roads and tracks. So a road between two villages is trodden far more than a path to one glade, a bridge takes
 * all who cross there, and where ways meet, corners are cut the way most people turn. settle.mjs treads it into the ground.
 * why: code/2026-12-28-roads-look-used
 */
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** u: how far apart two ends still meet; how near an end comes to the middle of a line it joins; how far apart two roads' ends may lie with a square between them; how far a place may lie from the way its people take; how long a journey halves how many make it; how far from a meeting a corner is cut. */
const MEET = 6, SIDE = 4, ACROSS = 120, NEAR = 40, FAR = 220, CORNER = 8;

/**
 * lines: [{ pts, half }] (u); places: [{ x, y, n }], n how many live there. Returns the ways as they are trodden:
 * [{ pts, half, use }], use 0 to 1, the busiest stretch of the land 1.
 */
export function traffic(lines, places) {
  // ---- the ways as a net: a node where ends meet, where an end runs into a line's middle, and where a place's people come out
  const cuts = lines.map((l) => new Set([0, l.pts.length - 1])), tied = [];
  const nearest = (p, but = -1) => { let best = [Infinity, -1, -1]; lines.forEach((l, n) => { if (n !== but) l.pts.forEach((q, i) => { const d = apart(p, q); if (d < best[0]) best = [d, n, i]; }); }); return best; };
  lines.forEach((l, n) => { for (const i of [0, l.pts.length - 1]) { const p = l.pts[i]; if (lines.some((o, m) => m !== n && (apart(o.pts[0], p) < MEET || apart(o.pts[o.pts.length - 1], p) < MEET))) continue; const [d, m, k] = nearest(p, n); if (d < SIDE) { cuts[m].add(k); tied.push([`${n}:${i}`, `${m}:${k}`]); } } });
  const homes = places.map((s) => { const [d, n, i] = nearest([s.x, s.y]); if (d > NEAR) return null; cuts[n].add(i); return { at: `${n}:${i}`, n: s.n }; }).filter(Boolean);
  const up = new Map(), root = (k) => { while (up.has(k) && up.get(k) !== k) k = up.get(k); return k; }, join = (a, b) => { const [p, q] = [root(a), root(b)]; if (p !== q) up.set(p, q); };
  const tips = lines.flatMap((l, n) => [0, l.pts.length - 1].map((i) => ({ k: `${n}:${i}`, p: l.pts[i] })));
  tips.forEach((a, i) => tips.slice(i + 1).forEach((b) => { if (a.k.split(':')[0] !== b.k.split(':')[0] && apart(a.p, b.p) < MEET) join(a.k, b.k); }));
  for (const [a, b] of tied) join(a, b);
  const edges = [], at = new Map(), meet = (k, e) => { const r = root(k); if (!at.has(r)) at.set(r, []); at.get(r).push(e); return r; };
  lines.forEach((l, n) => { const c = [...cuts[n]].sort((a, b) => a - b); for (let i = 1; i < c.length; i++) { const pts = l.pts.slice(c[i - 1], c[i] + 1), e = { id: edges.length, pts, half: l.half, long: pts.slice(1).reduce((s, p, k) => s + apart(pts[k], p), 0), use: 0 }; edges.push(e); e.a = meet(`${n}:${c[i - 1]}`, e); e.b = meet(`${n}:${c[i]}`, e); } });

  // (a road may stop at an old paved square and go on beyond it: its people cross, and what they cross isn't trodden here)
  const net = () => { const part = new Map(); for (const k of at.keys()) if (!part.has(k)) { const todo = [k]; while (todo.length) { const u = todo.pop(); if (part.has(u)) continue; part.set(u, k); for (const e of at.get(u)) todo.push(e.a === u ? e.b : e.a); } } return part; };
  for (;;) {
    const part = net(), ends = tips.filter((t) => lines[+t.k.split(':')[0]].half > 1); let best = null;
    for (const a of ends) for (const b of ends) { const d = apart(a.p, b.p); if (d < ACROSS && part.get(root(a.k)) !== part.get(root(b.k)) && (!best || d < best.d)) best = { d, a, b }; }
    if (!best) break;
    const e = { id: edges.length, pts: [best.a.p, best.b.p], half: 0, long: best.d, use: 0 }; edges.push(e); e.a = meet(best.a.k, e); e.b = meet(best.b.k, e);
  }

  // ---- who sets out: a place's people, and a few at every end of a way: they come from beyond the land, or have been to the glade it leads to
  const from = new Map(); for (const h of homes) { const r = root(h.at); from.set(r, (from.get(r) ?? 0) + Math.sqrt(h.n)); }
  for (const [r, es] of at) if (es.length === 1 && !from.has(r)) from.set(r, 0.6 * Math.min(1, es[0].half / 1.4));
  const turns = new Map(), stops = [...from.keys()];
  for (const [i, s] of stops.entries()) {
    const far = new Map([[s, 0]]), by = new Map(), left = new Set(at.keys());
    while (left.size) {
      let u = null; for (const k of left) if (far.has(k) && (u === null || far.get(k) < far.get(u))) u = k;
      if (u === null) break; left.delete(u);
      for (const e of at.get(u)) { const v = e.a === u ? e.b : e.a, d = far.get(u) + e.long; if (d < (far.get(v) ?? Infinity)) { far.set(v, d); by.set(v, { e, u }); } }
    }
    for (const t of stops.slice(i + 1)) {
      if (!far.has(t)) continue;
      const n = (from.get(s) * from.get(t)) / (1 + far.get(t) / FAR);
      for (let k = t, last = null; k !== s;) { const { e, u } = by.get(k); e.use += n; if (last) { const key = [e.id, last.id].sort((a, b) => a - b).join(':'); turns.set(key, { k, e, last, n: (turns.get(key)?.n ?? 0) + n }); } last = e; k = u; }
    }
  }
  const most = Math.max(1e-6, ...edges.map((e) => e.use)), out = edges.filter((e) => e.half).map((e) => ({ pts: e.pts, half: e.half, use: e.use / most }));
  // ---- the corners people cut
  const away = (e, k) => { const P = e.a === k ? e.pts : [...e.pts].reverse(); let d = 0, i = 1; for (; i < P.length - 1 && d + apart(P[i - 1], P[i]) < CORNER; i++) d += apart(P[i - 1], P[i]); return [P[Math.min(i, P.length - 1)], P[0]]; };
  for (const { k, e, last, n } of turns.values()) {
    if (!e.half || !last.half) continue;
    const [a, p] = away(e, k), [b, q] = away(last, k), c = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], cos = ((a[0] - c[0]) * (b[0] - c[0]) + (a[1] - c[1]) * (b[1] - c[1])) / ((apart(a, c) * apart(b, c)) || 1);
    if (cos < -0.85 && apart(p, q) < 1) continue;   // (straight on)
    out.push({ pts: Array.from({ length: 13 }, (_, i) => { const t = i / 12, w = 1 - t; return [0, 1].map((x) => w * w * a[x] + 2 * w * t * c[x] + t * t * b[x]); }), half: Math.min(e.half, last.half), use: n / most });
  }
  return out;
}
