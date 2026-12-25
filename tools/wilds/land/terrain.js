// A region of land from a seed. Pure: the same seed gives the same land everywhere (no Math.random, no clock).
// Lengths are game units (u). The game's ground is flat levels with cliffs between and ramps where a road climbs, so the
// land here ends as levels too: STEP u apart.
const Terrain = (() => {
  const N = 320, C = 5, SIZE = N * C;          // the coarse grid the land is shaped on
  const F = 2.5, M = N * C / F + 1;            // the fine grid it is drawn on
  const INFLOW = 9000;                         // what the incoming river has already gathered, in cells
  const STEP = 5, WALK = 5.5;                  // how deep a river cuts its valley; walking speed, u/s
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  function hashSeed(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function mulberry(a) { return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function noiseOf(seed) {
    const at = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ seed; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
    return (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b); };
  }
  const fbm = (n, x, y, o) => { let s = 0, a = .5, t = 0; for (let k = 0; k < o; k++) { s += a * n(x, y); t += a; a *= .5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / t; };

  class Heap {
    constructor() { this.k = []; this.v = []; }
    push(k, v) { const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v); while (i) { const p = i - 1 >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; }
    pop() { const K = this.k, V = this.v, r = V[0], k = K.pop(), v = V.pop(), n = K.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; } return r; }
  }
  const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1], DL = [1, 1, 1, 1, 1.4142, 1.4142, 1.4142, 1.4142];

  /** Every cell's way down to the map's low side (`out`), the only way water leaves. `order` runs from the outlets up. A river from beyond the map comes in at cell `inlet`. */
  function drain(h, out, inlet, sea) {
    const to = new Int32Array(N * N).fill(-1), seen = new Uint8Array(N * N), order = new Int32Array(N * N), q = new Heap(); let n = 0;
    for (let i = 0; i < N; i++) for (const c of [i, (N - 1) * N + i, i * N, i * N + N - 1]) if (!seen[c] && out[c]) { seen[c] = 1; q.push(h[c], c); }
    if (sea) for (let c = 0; c < N * N; c++) if (sea[c] && !seen[c]) { seen[c] = 1; q.push(h[c], c); }
    while (q.k.length) {
      const c = q.pop(), x = c % N, y = c / N | 0; order[n++] = c;
      for (let d = 0; d < 8; d++) { const X = x + DX[d], Y = y + DY[d]; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const b = Y * N + X; if (seen[b]) continue; seen[b] = 1; if (h[b] < h[c]) h[b] = h[c] + 1e-4; to[b] = c; q.push(h[b], b); }
    }
    const area = new Float32Array(N * N).fill(1); area[inlet] += INFLOW;
    for (let i = n - 1; i >= 0; i--) if (to[order[i]] >= 0) area[to[order[i]]] += area[order[i]];
    return { to, order, area };
  }

  const round = (p, n = 2) => { for (let k = 0; k < n; k++) { const q = [p[0]]; for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1]; q.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } q.push(p[p.length - 1]); p = q; } return p; };
  /** A line resampled every `s` u. */
  function every(p, s) { const out = [p[0].slice(0, 2)]; let left = s; for (let i = 0; i + 1 < p.length; i++) { let [x, y] = p[i]; const [X, Y] = p[i + 1]; let L = Math.hypot(X - x, Y - y); while (L >= left) { x += (X - x) * left / L; y += (Y - y) * left / L; L -= left; out.push([x, y]); left = s; } left -= L; } const e = p[p.length - 1]; out.push(e.slice(0, 2)); return out; }
  /** How far every fine cell is from the edge of `inside`, in u: under 0 inside it. */
  function edgeOf(inside) {
    const run = (on) => { const d = new Float32Array(M * M); for (let c = 0; c < M * M; c++) d[c] = on(c) ? 0 : 1e6; const a = F, b = F * 1.4142;
      for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const c = j * M + i; let v = d[c]; if (!v) continue; if (i) v = Math.min(v, d[c - 1] + a); if (j) { v = Math.min(v, d[c - M] + a); if (i) v = Math.min(v, d[c - M - 1] + b); if (i < M - 1) v = Math.min(v, d[c - M + 1] + b); } d[c] = v; }
      for (let j = M - 1; j >= 0; j--) for (let i = M - 1; i >= 0; i--) { const c = j * M + i; let v = d[c]; if (!v) continue; if (i < M - 1) v = Math.min(v, d[c + 1] + a); if (j < M - 1) { v = Math.min(v, d[c + M] + a); if (i < M - 1) v = Math.min(v, d[c + M + 1] + b); if (i) v = Math.min(v, d[c + M - 1] + b); } d[c] = v; } return d; };
    const o = run((c) => inside[c]), i = run((c) => !inside[c]); for (let c = 0; c < M * M; c++) o[c] -= i[c]; return o;
  }
  const blur = (a, r) => { const n = a.length, o = new Float64Array(n), s = new Float64Array(n + 1); for (let i = 0; i < n; i++) s[i + 1] = s[i] + a[i]; for (let i = 0; i < n; i++) { const k = Math.min(r, i, n - 1 - i); o[i] = (s[i + k + 1] - s[i - k]) / (2 * k + 1); } return o; };

  /** `cliffs` 0 to 1: 0 is all rolling hills, 1 breaks every steeper slope into cliffs. */
  function make(seed, cliffs = .5) {
    const CLIFF = lerp(.5, .16, cliffs);        // how steep (rise over run) the land has to be before it breaks
    const sd = hashSeed(seed), rnd = mulberry(sd), n1 = noiseOf(sd ^ 0x51ed), n2 = noiseOf(sd ^ 0xa3c7), n3 = noiseOf(sd ^ 0x7b19), n4 = noiseOf(sd ^ 0x2f6d);
    // ---- the land's big shape: it falls one way, with hills, and a range of crags somewhere
    const fall = rnd() * Math.PI * 2, go = fall + (rnd() < .5 ? 1 : -1) * lerp(.9, 1.9, rnd());
    const fx = Math.cos(fall), fy = Math.sin(fall), gx = Math.cos(go), gy = Math.sin(go);
    const crag = lerp(.25, .75, rnd()), hills = lerp(26, 48, rnd());
    const h = new Float64Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i / N, y = j / N, wx = x + .16 * (fbm(n2, x * 3, y * 3, 3) - .5), wy = y + .16 * (fbm(n2, x * 3 + 40, y * 3, 3) - .5);
      const t = (x - .5) * fx + (y - .5) * fy + .5;
      const ridge = 1 - Math.abs(2 * fbm(n3, wx * 3.2, wy * 3.2, 4) - 1);
      h[j * N + i] = 40 * (1 - t) + hills * fbm(n1, wx * 4.2, wy * 4.2, 5) + 30 * ease(.72, .97, ridge) * ease(crag - .35, crag + .25, fbm(n4, x * 2, y * 2, 2) + .3 * (1 - t));
    }
    // ---- about half the regions end in a sea on their low side: beaches here, cliffs there
    const wrnd = mulberry(sd ^ 0x5ea), coast = wrnd() < .55, S = 9, shore = lerp(.78, .9, wrnd()), sea = coast ? new Uint8Array(N * N) : null;
    if (coast) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const c = j * N + i, x = i / N, y = j / N, t = (x - .5) * fx + (y - .5) * fy + .5, off = shore - t + .34 * (fbm(n2, x * 3.1 + 9, y * 3.1, 4) - .5), beach = ease(.4, .56, fbm(n3, x * 4.5 + 30, y * 4.5, 2));
      if (off < 0) { sea[c] = 1; h[c] = S - 4; } else h[c] = lerp(Math.max(h[c], S + 5), S + .8 + off * 90, beach * ease(.16, .02, off));
    }
    // ---- water cuts the valleys (stream power, solved from the outlets up), then the slopes settle
    const out = new Uint8Array(N * N), side = [];
    for (let i = 0; i < N; i++) for (const c of [i, (N - 1) * N + i, i * N, i * N + N - 1]) { const t = (c % N / N - .5) * fx + ((c / N | 0) / N - .5) * fy; if (t > .3) out[c] = 1; else if (t < -.22) side.push(c); }
    const inlet = side.reduce((a, b) => (h[b] < h[a] ? b : a)); let D;
    for (let it = 0; it < 7; it++) {
      D = drain(h, out, inlet, sea);
      for (let k = 0; k < N * N; k++) { const c = D.order[k], r = D.to[c]; if (r < 0) continue; if (sea && sea[c]) continue; const f = .012 * Math.sqrt(D.area[c]); h[c] = (h[c] + f * h[r]) / (1 + f); }
      const g = h.slice();
      for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const c = j * N + i; if (sea && sea[c]) continue; h[c] = g[c] + .12 * (g[c - 1] + g[c + 1] + g[c - N] + g[c + N] - 4 * g[c]); }
    }
    D = drain(h, out, inlet, sea);
    if (sea) for (let c = 0; c < N * N; c++) if (!sea[c]) h[c] = Math.max(h[c], S + .7);
    const H0 = (x, y) => { const u = clamp(x / C - .5, 0, N - 1.001), v = clamp(y / C - .5, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, c = j * N + i; return lerp(lerp(h[c], h[c + 1], a), lerp(h[c + N], h[c + N + 1], a), b); };

    // ---- the fine ground: rolling where the land is gentle; only where it is truly steep does it break into cliffs
    const G = new Float32Array(M * M), raw = new Float32Array(M * M), rock = new Float32Array(M * M), LEDGE = 9;
    const broken = (z, r) => { const k = Math.floor(z / LEDGE), f = z / LEDGE - k; return lerp(z, (k + .4 * f + .6 * ease(.4, .6, f)) * LEDGE, r); };   // (ledges still slope, so they don't read as stairs)
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const c = j * M + i, x = i * F, y = j * F, d = 12, slope = Math.hypot(H0(x + d, y) - H0(x - d, y), H0(x, y + d) - H0(x, y - d)) / (2 * d);
      raw[c] = H0(x, y) + 2.4 * (fbm(n2, x / 26, y / 26, 2) - .5); rock[c] = ease(CLIFF, CLIFF + .12, slope + .3 * (fbm(n4, x / 75 + 90, y / 75, 2) - .5)); G[c] = broken(raw[c], rock[c]);
    }
    // ---- lakes: where a sill would hold a river back, the hollow above it fills
    const first = new Int32Array(N * N).fill(-1), next = new Int32Array(N * N).fill(-1), lakes = [], lakeD = new Float32Array(M * M).fill(99), lakeZ = new Float32Array(M * M);
    for (let c = 0; c < N * N; c++) { const t = D.to[c]; if (t >= 0) { next[c] = first[t]; first[t] = c; } }
    {
      const near0 = (c, k) => { const x = c % N, y = c / N | 0; return x < k || y < k || x >= N - k || y >= N - k; }, found = [], rise = lerp(5, 8, wrnd()), like = lerp(280, 1500, wrnd());
      for (let c = 3; c < N * N; c += 5) {
        if (D.area[c] < 1200 || near0(c, 30) || (sea && h[c] < S + 6)) continue;
        const got = [c]; let x0 = N, x1 = 0, y0 = N, y1 = 0; for (let k = 0; k < got.length && got.length < 1700; k++) { const q = got[k], x = q % N, y = q / N | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); for (let u = first[q]; u >= 0; u = next[u]) if (h[u] < h[c] + rise) got.push(u); }
        if (got.length < 260 || got.length >= 1700 || x0 < 14 || y0 < 14 || x1 > N - 15 || y1 > N - 15) continue;
        found.push({ c, got, v: Math.log(got.length / Math.max(x1 - x0, y1 - y0) ** 1.35) - .55 * Math.abs(Math.log(got.length / like)) });
      }
      found.sort((a, b) => b.v - a.v);
      const want = 1 + (wrnd() < .55), inAny = new Uint8Array(M * M);
      for (const f of found) {
        if (lakes.length >= want) break; if (lakes.some((l) => Math.hypot(l.c % N - f.c % N, (l.c / N | 0) - (f.c / N | 0)) < 90)) continue;
        let m = new Float32Array(N * N); for (const q of f.got) m[q] = 1;
        for (let it = 0; it < 9; it++) { const o = m.slice(); for (const q of f.got) for (const e of [0, 1, -1, N, -N, 2, -2, 2 * N, -2 * N, N + 1, N - 1, 1 - N, -N - 1]) { const p = q + e; o[p] = (m[p] * 4 + m[p - 1] + m[p + 1] + m[p - N] + m[p + N] + m[p - N - 1] + m[p + N + 1] + m[p - N + 1] + m[p + N - 1]) / 12; } m = o; }
        const z = h[f.c] + rise - .9, inside = new Uint8Array(M * M); let any = 0;
        for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const u = clamp(i * F / C - .5, 0, N - 1.001), v = clamp(j * F / C - .5, 0, N - 1.001), a = u | 0, b = v | 0, p = b * N + a; if (lerp(lerp(m[p], m[p + 1], u - a), lerp(m[p + N], m[p + N + 1], u - a), v - b) > .42 + .5 * (fbm(n3, i * F / 34, j * F / 34, 2) - .5)) { inside[j * M + i] = 1; any++; } }
        const e = edgeOf(inside); for (let c = 0; c < M * M; c++) if (e[c] < lakeD[c] && e[c] < 60) { lakeD[c] = e[c]; lakeZ[c] = z; }
        lakes.push({ c: f.c, z, size: any * F * F });
      }
    }
    // ---- water: every stream is followed up to where it is a trickle, and grows as it gathers land on the way down
    const TRICKLE = 260, JOIN = 1500, up = new Map(), mouths = [];
    for (let c = 0; c < N * N; c++) if (D.area[c] > TRICKLE) { const r = D.to[c]; if (r >= 0) { if (!up.has(r)) up.set(r, []); up.get(r).push(c); } else if (D.area[c] > (coast ? 1200 : 5000)) mouths.push(c); }
    const rivers = [];
    const climb = (c, below) => { const line = below >= 0 ? [below, c] : [c], more = []; for (;;) { const u = (up.get(c) || []).sort((a, b) => D.area[b] - D.area[a]); if (!u.length) break; for (const s of u.slice(1)) if (D.area[s] > JOIN) more.push([s, c]); c = u[0]; line.push(c); } rivers.push(line); for (const [s, j] of more) climb(s, j); };
    mouths.sort((a, b) => D.area[b] - D.area[a]).slice(0, coast ? 6 : 3).forEach((c) => climb(c, -1));
    const at = (A, x, y) => A[clamp(Math.round(y / F), 0, M - 1) * M + clamp(Math.round(x / F), 0, M - 1)];
    const bend = (c) => { const x = (c % N + .5) * C, y = ((c / N | 0) + .5) * C; return [x + 22 * (fbm(n1, x / 48, y / 48, 2) - .5), y + 22 * (fbm(n1, x / 48 + 70, y / 48, 2) - .5)]; };
    const born = (l) => l[l.length - 1] !== inlet && (l[l.length - 1] % N > 3 && l[l.length - 1] % N < N - 4 && l[l.length - 1] > 4 * N && l[l.length - 1] < N * (N - 4));
    const joined = new Map(), streams = rivers.filter((l) => l.length > 16).map((l) => {
      const pts = every(round(l.filter((_, k) => k % 4 === 0 || k === l.length - 1).map(bend), 3), 2.5), n = pts.length;
      const own = (k) => D.area[l[clamp(Math.floor(k / n * l.length), 1, l.length - 1)]];
      const wide = blur(pts.map((_, k) => Math.min(9, .85 + 8 * Math.sqrt(Math.max(0, own(k) - TRICKLE) / 42000))), 6);
      // a brook lies just under the grass; a river has cut its valley a level deep. Its water only ever falls on the way down
      const deep = pts.map((_, k) => STEP * ease(1.6, 4.2, wide[k])), lip = pts.map((_, k) => lerp(.35, .9, ease(1.2, 3.5, wide[k])));
      let z = coast ? S - .06 : -1e9; const j = joined.get(l[0]); if (j !== undefined) z = j;
      const surf = pts.map(([x, y], k) => (z = at(lakeD, x, y) < 1 ? Math.max(z, at(lakeZ, x, y) - .04) : Math.max(z, at(G, x, y) - deep[k] - lip[k])));
      l.forEach((c, k) => { if (!joined.has(c)) joined.set(c, surf[Math.min(n - 1, Math.floor(k / l.length * n))]); });
      const spring = born(l) ? { x: pts[n - 1][0], y: pts[n - 1][1], r: lerp(3.6, 9, rnd() ** 2), z: surf[n - 1] } : null;
      if (spring && at(lakeD, spring.x, spring.y) < 20) return { pts, wide, surf, lip, spring: null };
      return { pts, wide, surf, lip, spring };
    });

    const near = (pts, r, fn) => pts.forEach((p, k) => { const i0 = Math.max(0, Math.ceil((p[0] - r) / F)), i1 = Math.min(M - 1, Math.floor((p[0] + r) / F)), j0 = Math.max(0, Math.ceil((p[1] - r) / F)), j1 = Math.min(M - 1, Math.floor((p[1] + r) / F)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(i * F - p[0], j * F - p[1]); if (d <= r) fn(j * M + i, d, k); } });
    const riverD = new Float32Array(M * M).fill(99), riverW = new Float32Array(M * M), water = new Float32Array(M * M).fill(-999), lipA = new Float32Array(M * M);
    const wets = (pts, w, z, lip) => near(pts, 26, (c, d, k) => { const e = d - w(k); if (e < riverD[c]) { riverD[c] = e; riverW[c] = w(k); water[c] = z(k); lipA[c] = lip(k); } });
    for (const s of streams) { wets(s.pts, (k) => s.wide[k], (k) => s.surf[k], (k) => s.lip[k]); if (s.spring) wets([[s.spring.x, s.spring.y]], () => s.spring.r, () => s.spring.z, () => .35); }
    for (let c = 0; c < M * M; c++) if (lakeD[c] < 26 && lakeD[c] < riverD[c] + 4) { riverD[c] = Math.min(riverD[c], lakeD[c]); riverW[c] = 9; water[c] = lakeZ[c]; lipA[c] = .5; }
    const low = new Uint8Array(M * M); if (coast) for (let c = 0; c < M * M; c++) low[c] = G[c] < S ? 1 : 0;
    for (let c = 0; c < M * M; c++) if (riverD[c] < 26 && !low[c]) { const bank = water[c] + lipA[c], e = riverD[c]; let g = Math.max(G[c], bank - .4 * Math.max(0, e - 9)); g = lerp(bank, g, ease(3, 12, e)); G[c] = e < 1.6 ? lerp(water[c] - 2.2, bank, ease(-2.6, 1.6, e)) : g; }

    const seaD = coast ? edgeOf(low) : new Float32Array(M * M).fill(999);
    if (coast) for (let c = 0; c < M * M; c++) { if (low[c]) G[c] = S - 1.2 - 3 * ease(0, -18, seaD[c]); if (seaD[c] < riverD[c]) { riverD[c] = seaD[c]; riverW[c] = 9; water[c] = S; lipA[c] = .5; } }

    // ---- what grows: damp ground carries woods, high ground thins out
    const damp = (x, y) => fbm(n4, x / 210, y / 210, 4) + .16 * ease(130, 10, at(riverD, x, y) >= 99 ? 130 : at(riverD, x, y) * 4) - .003 * Math.max(0, H0(x, y) - 45);
    const wood = (x, y) => ease(.47, .60, damp(x, y));

    // ---- places: where the land already offers something. The two ends first, then five between, unlike each other
    const about = (x, y, r) => { let lo = 1e9, hi = -1e9; for (let a = 0; a < 12; a++) { const v = at(G, x + r * Math.cos(a / 6 * Math.PI), y + r * Math.sin(a / 6 * Math.PI)); lo = Math.min(lo, v); hi = Math.max(hi, v); } return [lo, hi]; };
    const flat = (x, y, r) => { const [a, b] = about(x, y, r), [c, d] = about(x, y, r * .5), z = at(G, x, y); return Math.max(b, d, z) - Math.min(a, c, z); };
    const KINDS = {
      'By the river': (x, y) => { const d = at(riverD, x, y); return d < 25 && at(riverW, x, y) > 3 ? 2 : -9; },
      'Hilltop': (x, y) => { const [, hi] = about(x, y, 75); return (at(G, x, y) - hi) / STEP + 1; },
      'Deep wood': (x, y) => { let s = 0; for (let a = 0; a < 8; a++) s += wood(x + 60 * Math.cos(a), y + 60 * Math.sin(a)); return s / 8 * 2.4 - .8; },
      'Under the cliffs': (x, y) => { const [, hi] = about(x, y, 48); return (hi - at(G, x, y)) / STEP * .7 - .4; },
      'Open meadow': (x, y) => { let s = 0; for (let a = 0; a < 8; a++) s += wood(x + 60 * Math.cos(a), y + 60 * Math.sin(a)); const [lo, hi] = about(x, y, 60); return 1.3 - s / 3 - (hi - lo) / STEP * .3; },
    };
    if (lakes.length) { delete KINDS['By the river']; KINDS['At the lake'] = (x, y) => (at(lakeD, x, y) < 34 ? 2.4 : -9); }
    if (coast) { delete KINDS['Open meadow']; KINDS['By the sea'] = (x, y) => { const d = at(seaD, x, y); return d > 24 && d < 75 ? 2.4 : -9; }; }
    const eased = new Float32Array(M * M), places = [], edge = 110, spot = (score, tries, gap) => { let best = null; for (let k = 0; k < tries; k++) { const x = lerp(edge, SIZE - edge, rnd()), y = lerp(edge, SIZE - edge, rnd()); if (at(riverD, x, y) < 14 || places.some((p) => Math.hypot(p.x - x, p.y - y) < gap)) continue; const v = score(x, y) - flat(x, y, 20) / STEP * 1.2; if (!best || v > best.v) best = { x, y, v }; } return best; };
    for (const [name, s] of [['Setting out', -1], ['The big hub', 1]]) { const p = spot((x, y) => s * ((x / SIZE - .5) * gx + (y / SIZE - .5) * gy) * 16, 500, 500); places.push({ ...p, name, hub: true }); }
    const left = Object.entries(KINDS);
    while (left.length) { let best = null; left.forEach(([name, f], k) => { const p = spot((x, y) => { const t = (x / SIZE - .5) * gx + (y / SIZE - .5) * gy; return f(x, y) - 2.5 * Math.max(0, Math.abs(t) - .42); }, 260, 270); if (p && (!best || p.v > best.p.v)) best = { p, name, k }; }); if (!best) break; places.push({ ...best.p, name: best.name }); left.splice(best.k, 1); }
    for (const p of places) { p.r = p.hub ? 30 : 21; p.z = at(G, p.x, p.y); near([[p.x, p.y]], p.r + 9, (c, d) => { if (riverD[c] > 3) G[c] = lerp(p.z, G[c], ease(p.r, p.r + 9, d)); eased[c] = Math.max(eased[c], ease(p.r + 9, p.r + 4, d)); }); }

    // ---- roads: neighbours joined (Gabriel graph, so there is nearly always more than one way), each by its easiest line
    const links = [];
    places.forEach((a, i) => places.forEach((b, j) => { if (j > i && !places.some((c) => c !== a && c !== b && Math.hypot(c.x - (a.x + b.x) / 2, c.y - (a.y + b.y) / 2) < Math.hypot(a.x - b.x, a.y - b.y) / 2 * .98)) links.push([i, j, Math.hypot(a.x - b.x, a.y - b.y)]); }));
    // never a single thread: while closing one road would cut the start off from the hub, add the shortest road that helps
    for (;;) {
      const cut = links.findIndex((_, k) => { const seen = new Set([0]); let grew = true; while (grew) { grew = false; links.forEach(([i, j], q) => { if (q !== k && seen.has(i) !== seen.has(j)) { seen.add(i); seen.add(j); grew = true; } }); } links[k].side = seen; return !seen.has(1); });
      if (cut < 0) break; const side = links[cut].side; let best = null;
      places.forEach((a, i) => places.forEach((b, j) => { if (j <= i || side.has(i) === side.has(j) || links.some((l) => l[0] === i && l[1] === j)) return; const d = Math.hypot(a.x - b.x, a.y - b.y); if (!best || d < best[2]) best = [i, j, d]; }));
      if (!best) break; links.push(best);
    }
    links.sort((a, b) => a[2] - b[2]);
    const used = new Uint8Array(N * N), beside = new Uint8Array(N * N), crossed = new Uint8Array(N * N), bank = new Uint8Array(N * N), cell = (p) => clamp(p.y / C | 0, 0, N - 1) * N + clamp(p.x / C | 0, 0, N - 1), lev = new Float32Array(N * N), wetCell = new Float32Array(N * N);
    for (let c = 0; c < N * N; c++) { const x = (c % N + .5) * C, y = ((c / N | 0) + .5) * C; lev[c] = at(G, x, y); wetCell[c] = at(riverD, x, y) < Math.min(5, 1 + at(riverW, x, y)) ? Math.min(20, 7 + 2.4 * at(riverW, x, y)) : 0; bank[c] = at(riverD, x, y) < 12 ? 1 : 0; }
    function path(a, b) {
      const g = new Float32Array(N * N).fill(1e9), from = new Int32Array(N * N).fill(-1), q = new Heap(), s = cell(a), e = cell(b), ex = e % N, ey = e / N | 0; g[s] = 0; q.push(0, s); const done = new Uint8Array(N * N);
      while (q.k.length) {
        const c = q.pop(); if (c === e) break; if (done[c]) continue; done[c] = 1; const x = c % N, y = c / N | 0;
        for (let d = 0; d < 8; d++) {
          const X = x + DX[d], Y = y + DY[d]; if (X < 4 || Y < 4 || X >= N - 4 || Y >= N - 4) continue; const m = Y * N + X; if (done[m]) continue;
          const dh = Math.abs(h[m] - h[c]), climbs = Math.abs(lev[m] - lev[c]);
          const cost = (at(seaD, (X + .5) * C, (Y + .5) * C) < 9 ? 200 : at(lakeD, (X + .5) * C, (Y + .5) * C) < 15 ? 45 : 0) + DL[d] * (used[m] ? 1 : 1) + 1 * (.9 * climbs + 14 * Math.max(0, dh / DL[d] - .55)) + (used[m] ? 0 : wetCell[m] + (wetCell[m] && !wetCell[c] ? 12 : 0) + 1.2 * beside[m] + (wetCell[m] && crossed[m] ? 90 : 0)) + (used[m] !== used[c] && (bank[m] || bank[c]) ? 150 : 0);   // (roads join and part on dry land, and share a bridge rather than build a second beside it)
          const v = g[c] + cost; if (v < g[m]) { g[m] = v; from[m] = c; q.push(v + .45 * Math.hypot(X - ex, Y - ey), m); }
        }
      }
      if (from[e] < 0) return null; const out = []; for (let c = e; c >= 0; c = from[c]) out.push(c);
      for (const c of out) { used[c] = 1; const x = c % N, y = c / N | 0, mark = (A, k) => { for (let j = Math.max(0, y - k); j <= Math.min(N - 1, y + k); j++) for (let i = Math.max(0, x - k); i <= Math.min(N - 1, x + k); i++) A[j * N + i] = 1; }; mark(beside, 3); if (wetCell[c]) mark(crossed, 14); }
      return out.reverse();
    }
    // Roads that run together are one road: the cells of all of them make one net, cut into stretches where it forks, and
    // every stretch is drawn once. Its points carry the height, so two roads on a stretch can never disagree.
    const ways = links.map(([i, j]) => { const l = path(places[i], places[j]); return l && { a: i, b: j, l }; }).filter(Boolean), net = new Map(), tie = (a, b) => { if (!net.has(a)) net.set(a, new Set()); net.get(a).add(b); }, homes = new Map(places.map((p) => [cell(p), p]));
    for (const { l } of ways) for (let k = 0; k + 1 < l.length; k++) { tie(l[k], l[k + 1]); tie(l[k + 1], l[k]); }
    const mid = (c) => [(c % N + .5) * C, ((c / N | 0) + .5) * C], fork = (c) => homes.has(c) || net.get(c).size !== 2, spotOf = new Map(), P = [], nextTo = [], Z = [], stretches = new Map();
    const point = (p) => { P.push(p); nextTo.push([]); return P.length - 1; }, joint = (c) => { if (!spotOf.has(c)) { const h = homes.get(c); let q = h && [h.x, h.y]; if (!q) { const l = [mid(c)]; for (const s of net.get(c)) { let u = c, v = s; for (let k = 0; k < 3 && !fork(v); k++) { const w = [...net.get(v)].find((e) => e !== u); u = v; v = w; } l.push(mid(v)); } q = [0, 1].map((d) => l.reduce((t, e) => t + e[d], 0) / l.length); if (bank[c]) q = mid(c); } spotOf.set(c, point(q)); } return spotOf.get(c); };
    const roads = ways.map(({ a, b, l }) => {
      const ids = []; for (let k = 0; k < l.length - 1;) {
        let e = k + 1; while (e < l.length - 1 && !fork(l[e])) e++; const part = l.slice(k, e + 1), back = part[0] > part[part.length - 1] || (part[0] === part[part.length - 1] && part[1] > part[part.length - 2]), way = back ? [...part].reverse() : part, key = way[0] + ',' + way[1] + ',' + way[way.length - 1];
        if (!stretches.has(key)) {
          const A = joint(way[0]), B = joint(way[way.length - 1]), inner = way.slice(1, -1), bends = inner.filter((c, q) => q > 1 && q < inner.length - 2 && (c % N + (c / N | 0)) % 3 === 0).map(mid), pts = every(round([P[A], ...bends, P[B]], 3), F); if (pts.length > 2 && Math.hypot(pts[pts.length - 1][0] - pts[pts.length - 2][0], pts[pts.length - 1][1] - pts[pts.length - 2][1]) < F * .4) pts.splice(-2, 1);
          const run = [A, ...pts.slice(1, -1).map(point), B]; for (let q = 0; q + 1 < run.length; q++) { nextTo[run[q]].push(run[q + 1]); nextTo[run[q + 1]].push(run[q]); } stretches.set(key, run);
        }
        const run = stretches.get(key), go = back ? [...run].reverse() : run; ids.push(...(ids.length ? go.slice(1) : go)); k = e;
      }
      return { a, b, ids, pts: ids.map((q) => P[q]), secs: ids.length * F / WALK };
    });
    // the road's own height: smoothed along the net until no ramp is too steep; level over water
    const roadD = new Float32Array(M * M).fill(99), sum = new Float32Array(M * M), wsum = new Float32Array(M * M), bridges = [], wetP = P.map((p) => at(riverD, p[0], p[1]) < Math.min(3.5, .8 + at(riverW, p[0], p[1]))), topOf = (q) => at(water, P[q][0], P[q][1]) + .8 + at(lipA, P[q][0], P[q][1]);
    P.forEach((p, q) => { Z[q] = at(G, p[0], p[1]); });
    for (const run of stretches.values()) for (let k = 0, last = -99; k < run.length; k++) if (wetP[run[k]]) { if (k - last > 1 && k - last < 9) for (let q = last + 1; q < k; q++) wetP[run[q]] = true; last = k; }   // (one bridge over both, not two that touch)
    for (const run of stretches.values()) for (let k = 0; k < run.length; k++) if (wetP[run[k]]) { let e = k; while (e + 1 < run.length && wetP[run[e + 1]]) e++; const top = Math.max(Z[run[Math.max(0, k - 2)]], Z[run[Math.min(run.length - 1, e + 2)]], ...run.slice(k, e + 1).map(topOf)); for (let q = Math.max(0, k - 3); q <= Math.min(run.length - 1, e + 3); q++) Z[run[q]] = top; k = e; }
    const steepOf = (r) => { let m = 0; for (let k = 4; k < r.ids.length; k++) m = Math.max(m, Math.abs(Z[r.ids[k]] - Z[r.ids[k - 4]]) / (4 * F)); return m; };
    for (let n = 0; n < 40; n++) { for (let it = 0; it < (n ? 26 : 34); it++) { const o = Z.slice(); for (let q = 0; q < P.length; q++) { const w = nextTo[q]; if (w.length) { let t = 0; for (const e of w) t += o[e]; Z[q] = .5 * o[q] + .5 * t / w.length; } } } if (Math.max(...roads.map(steepOf)) <= .24) break; }
    { // over water the road stays clear of it, and comes down to its banks at an easy grade
      let lift = P.map((_, q) => (wetP[q] ? topOf(q) : -1e9)); for (let it = 0; it < 2; it++) lift = lift.map((v, q) => Math.max(v, ...nextTo[q].map((e) => lift[e]))); for (let it = 0; it < 60; it++) lift = lift.map((v, q) => Math.max(v, ...nextTo[q].map((e) => lift[e] - .2 * F))); lift.forEach((v, q) => { Z[q] = Math.max(Z[q], v); });
    }
    for (const r of roads) { r.z = r.ids.map((q) => Z[q]); r.over = r.ids.map((q) => wetP[q]); r.steep = steepOf(r); }
    for (const run of stretches.values()) for (let k = 0; k < run.length; k++) if (wetP[run[k]]) { let e = k; while (e + 1 < run.length && wetP[run[e + 1]]) e++; let i0 = Math.max(0, k - 2), i1 = Math.min(run.length - 1, e + 2); const damp = (q) => at(riverD, P[run[q]][0], P[run[q]][1]) < 3.2; for (let n = 0; n < 4 && i0 > 0 && damp(i0); n++) i0--; for (let n = 0; n < 4 && i1 < run.length - 1 && damp(i1); n++) i1++; const l = run.slice(i0, i1 + 1); bridges.push({ pts: l.map((q) => P[q]), z: l.map((q) => Z[q]) }); k = e; }
    near(P, 15, (c, d, k) => { if (d < roadD[c]) roadD[c] = d; const w = Math.exp(-d * d / 7); sum[c] += w * Z[k]; wsum[c] += w; });
    for (let c = 0; c < M * M; c++) if (roadD[c] < 15 && riverD[c] > 1.6 && wsum[c] > 1e-12) G[c] = lerp(sum[c] / wsum[c], G[c], ease(3.4, 3.4 + clamp(Math.abs(sum[c] / wsum[c] - G[c]) * 1.1, 1.5, 10), roadD[c]));

    // ---- trees and stones, one try per spot, so moving a road never reshuffles a far wood
    const trees = [], stones = [], one = (i, j, k) => { let q = Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791) ^ sd; q = Math.imul(q ^ q >>> 15, 2246822519); q = Math.imul(q ^ q >>> 13, 3266489917); return ((q ^ q >>> 16) >>> 0) / 4294967296; };
    const T = 7.2;
    for (let j = 0; j < SIZE / T; j++) for (let i = 0; i < SIZE / T; i++) {
      const x = (i + .12 + .76 * one(i, j, 1)) * T, y = (j + .12 + .76 * one(i, j, 2)) * T; if (x > SIZE - 4 || y > SIZE - 4 || x < 4 || y < 4) continue;
      if (at(roadD, x, y) < 5.5 || at(riverD, x, y) < 3.5 || places.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + 2)) continue;
      const lo = Math.min(at(G, x - 3, y), at(G, x + 3, y), at(G, x, y - 3), at(G, x, y + 3)), hi = Math.max(at(G, x - 3, y), at(G, x + 3, y), at(G, x, y - 3), at(G, x, y + 3)), w = wood(x, y), z = at(G, x, y);
      if (hi - lo > 3.8) { if (one(i, j, 3) < .3) stones.push([x, y, z, .7 + 1.3 * one(i, j, 4), one(i, j, 5)]); continue; }
      if (one(i, j, 3) < .025 + .85 * w) trees.push([x, y, z, .75 + .55 * one(i, j, 4), one(i, j, 5), H0(x, y) > 52 || one(i, j, 6) < .25 + .3 * n1(x / 90, y / 90) ? 1 : 0]);
      else if (one(i, j, 7) < .02) stones.push([x, y, z, .5 + .8 * one(i, j, 4), one(i, j, 5)]);
    }
    /** The ground's height anywhere: cliffs drawn sharp, except where a road, a bank or a place eases them. */
    const lerpAt = (A, x, y) => { const u = clamp(x / F, 0, M - 1.001), v = clamp(y / F, 0, M - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, c = j * M + i; return lerp(lerp(A[c], A[c + 1], a), lerp(A[c + M], A[c + M + 1], a), b); };
    const height = (x, y) => {
      const g = lerpAt(G, x, y), r = lerpAt(rock, x, y); if (r <= 0) return g;
      const w = Math.min(ease(9, 14, lerpAt(roadD, x, y)), ease(10, 14, lerpAt(riverD, x, y))) * (1 - lerpAt(eased, x, y));
      return w <= 0 ? g : lerp(g, broken(lerpAt(raw, x, y) + 1.1 * (n3(x / 3.1, y / 3.1) - .5), r), w);
    };
    // a spring comes out among rocks
    for (const { spring: p } of streams) if (p) for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283 + p.x, d = p.r + 1.2 + 1.4 * one(k, p.x | 0, p.y | 0), x = p.x + d * Math.cos(a), y = p.y + d * Math.sin(a); if (one(k, 7, p.y | 0) < .6 && at(riverD, x, y) > .4 && at(roadD, x, y) > 5) stones.push([x, y, 0, .8 + 1.1 * one(k, p.y | 0, p.x | 0), one(k, 5, p.x | 0)]); }
    for (const t of trees) t[2] = height(t[0], t[1]);
    for (const t of stones) t[2] = height(t[0], t[1]);
    return { lerpAt, height, seed, cliffs, SIZE, F, M, STEP, WALK, G, water, riverD, riverW, seaD, lakeD, lakeZ, lakes, S: coast ? S : null, roadD, streams, places, roads, bridges, trees, stones, wood };
  }

  /** What would stop a player: places no road reaches, one way only, ramps too steep to be one. */
  function check(L) {
    const n = L.places.length, reach = (skip) => { const seen = new Set([0]), q = [0]; while (q.length) { const a = q.pop(); L.roads.forEach((r, k) => { if (k === skip) return; const b = r.a === a ? r.b : r.b === a ? r.a : -1; if (b >= 0 && !seen.has(b)) { seen.add(b); q.push(b); } }); } return seen; };
    const all = reach(-1).size === n, choice = L.roads.every((_, k) => reach(k).has(1));
    return { places: n, all, choice, steep: Math.max(...L.roads.map((r) => r.steep)), bridges: L.bridges.length, trees: L.trees.length, rivers: L.streams.length, lakes: L.lakes.map((l) => l.size | 0), sea: L.S !== null, over: Math.max(0, ...L.bridges.map((b) => b.pts.length * L.F)) };
  }
  return { make, check, hashSeed, mulberry, noiseOf, fbm, ease, lerp, clamp };
})();
if (typeof module !== 'undefined') module.exports = Terrain;
