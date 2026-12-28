/**
 * A cliff's lip where a lawn tops it: in places along the edge the turf rolls over, uneven, onto a broken band of
 * earth on the rock, with tufts of grass rooted at the edge hanging out over it (kit-ground.ts marginGrass, by
 * setStepFeet); between those places the rock comes right up to the grass. So the lawn no longer meets the rock in one
 * ruled right angle, and a low bank stays mostly rock. Laid once when the kit is built, along every cliff face
 * (cliff.face) whose top is lawn, as part of that lawn's own floor mesh (kit-render.ts: no mesh of its own; the floor's
 * shader draws the turf, and the earth where aSoil says); drawing only: the walkable edge and its collision stay where
 * the scene has them.
 * why: code/2026-12-16-cliff-lip
 */
import * as THREE from 'three';
import type { Pt } from './building/model';
import type { FootTuft } from './kit-steps';
import { CLIFF } from './kit-cliff';

const M = 1 / 0.6;
/**
 * The lip (m): its reach out over the edge, least and most; how deep its earth band hangs, least and most; how far
 * apart its stations are along the run; how near a wall or pier (u) a station may come; how close (u) the lip may come
 * to built stone out over the drop (a ramp's coping, a parapet: it stops short); the drop (m) that gets the whole lip,
 * and the least share a low bank gets (dropScale); how much of the edge has a lip (cover: past this share of the
 * coverage noise, the rest bare rock up to the grass), and how much less a low bank (`low`) and an inset face (`inset`)
 * get; how far apart (m) the lips and gaps fall; over how much (m) each piece's ends die to nothing, and the shortest
 * piece kept (m; shorter would be a lone clod); how near (u) past an inset face's rock built stone may stand before
 * that rock is a ledge with no lip on it; how much its front varies from station to station (`jag`); whether its band is
 * earth (1) or turf hanging down (0); and how many stations have tufts, and how far out on the roll they are rooted
 * (`root`, a share of the reach; 0: at the edge); and how many blades of turf hang from its front at a station, how long
 * (m) and how wide (u) (`blades`, `hang`, `blade`).
 */
export const LIP = { reach: [0.35, 0.95] as [number, number], soil: [0.3, 0.75] as [number, number], step: 0.6, wall: 0.9, stone: 0.6, full: 4, least: 0.15, cover: 0.4, low: 0.3, inset: 0.2, every: 2.6, taper: 1.2, shortest: 2.4, ledge: 0.6, jag: 0.4, earth: 1, tufts: 0.55, root: 0, blades: 0, hang: [0.15, 0.55] as [number, number], blade: 0.3 };
/** The green country's lip, over a wall of mossy crags (kit-rocks.ts cragWall): turf along nearly all of it and well out over the stones' backs, hanging in grass and not in earth. */
export const LIP_OVER: typeof LIP = { ...LIP, reach: [0.25, 0.8], soil: [0.1, 0.3], step: 0.35, cover: -0.15, low: 0, inset: 0, least: 0.6, every: 3.4, taper: 0.4, shortest: 0.8, jag: 0.25, earth: 0, tufts: 0.8, root: 0.7, blades: 4 };
/**
 * The lip's cross-section, outward from the edge: [how far out (a share of the reach; negative: metres back under the
 * lawn; the last two: how far back from the reach, as a share of the band's depth), how far down (m; the last two a
 * share of the band's depth), aSoil (0 turf; 1 the earth's top under the turf, up to 2 at its foot)]. The band hangs
 * near upright where the camera sees it. Its first row starts 0.4 m back under the lawn, so where the grid's stair-
 * stepped edge notches in behind the lip's eased line the lip still covers it, 2 mm under (a notch showed the floor's side as a
 * dark wedge). The band's foot steps back by a share of its own depth: by a share of the reach, a shallow band faced
 * down (a black sliver from above), and one that tucked back under read as a black slit.
 */
const ROWS: [number, number, number][] = [
  [-0.4, -0.002, 0], [0.5, -0.07, 0], [0.88, -0.2, 0], [1, -0.32, 1], [0.05, 0.55, 1.5], [0.12, 1, 2],
];

/** The same for turf alone (LIP_OVER): level with the lawn until it is past the lawn's own edge, or that edge draws a ruled line in the grass; and going dark (aSoil below 0) towards its front, so the brink shows from above. */
const OVER: typeof ROWS = [
  [-0.4, 0.004, 0], [0.12, 0.004, -0.15], [0.6, -0.08, -0.45], [0.9, -0.2, -0.75], [0, 0, -0.9], [0.12, 1, -1],
];

/** How much of the full lip a face dropping `drop` m gets (all of it from LIP.full down, and at least LIP.least). */
export const dropScale = (drop = Infinity, K = LIP) => Math.max(K.least, Math.min(1, (drop - 0.5) / (K.full - 0.5)));
/** A hash of two numbers, 0..1. */
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise along a run, 0..1: hashed every `every` m of its length and eased between; `k` picks one of several. */
function along(d: number, every: number, k: number): number {
  const u = d / every, i = Math.floor(u), f = u - i, e = f * f * (3 - 2 * f);
  return hash(i, k * 7.7) * (1 - e) + hash(i + 1, k * 7.7) * e;
}

/** A cliff top as the scene gives it: its edge line (u, the drop on its right as it runs) and the floor's height (m). */
export type LipRun = { pts: number[][]; h: number; /** m: how far the face drops (a low bank gets a smaller lip) */ drop?: number; /** an inland face over ground people walk on (its rock stands only CLIFF.inset out, kit-render.ts): LIP.inset of the reach and earth, so its rock still shows */ inset?: boolean };
/** The lawn a station's lip belongs to (its floor and polygon, `fi:pi`), or null where it may have none: no lawn on the top just behind it (x, y u; at height h m), or a wall or pier near. */
export type LipTest = (x: number, y: number, h: number) => string | null;

/**
 * Stations along a line every LIP.step m (u in, u out), each with its way out (unit, the drop's side: right of the
 * way it runs), the normals eased over a few stations so the grid's stair-stepped diagonals read as one bearing.
 */
export function stations(pts: number[][], K = LIP): { p: Pt; out: Pt; d: number }[] {
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = at[at.length - 1], step = K.step * M, n = Math.max(1, Math.round(L / step)), out: { p: Pt; out: Pt; d: number }[] = [];
  if (L < 1e-6) return out;
  let s = 0;
  const pos = (t: number): Pt => {
    while (s < at.length - 2 && at[s + 1] < t) s++;
    const f = (t - at[s]) / Math.max(1e-9, at[s + 1] - at[s]);
    return [pts[s][0] + (pts[s + 1][0] - pts[s][0]) * f, pts[s][1] + (pts[s + 1][1] - pts[s][1]) * f];
  };
  const ps = Array.from({ length: n + 1 }, (_, k) => pos((L * k) / n));
  const W = 3;
  for (let k = 0; k <= n; k++) {
    const a = ps[Math.max(0, k - W)], b = ps[Math.min(n, k + W)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    // (the cliff kit lays its face on the left of the way of +z... the water on the run's right: (-dy, dx) with y down the plan)
    out.push({ p: ps[k], out: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], d: (L * k) / n / M });
  }
  return out;
}

/** How far (u) out from (x, y) along (ox, oy) the lip may reach before built stone, up to `max` (kit-render: lipPlan's). */
export type LipClear = (x: number, y: number, ox: number, oy: number, max: number) => number;

/**
 * Every lip, by the lawn it belongs to (`fi:pi`, LipTest): a geometry in world units with attribute aSoil (0 turf, 1-2
 * earth, down to -1 the dark brink of hanging turf), for kit-render.ts to add to that lawn's floor mesh; and the tufts that hang over them. Along a run a smooth
 * coverage noise says where the lip is: past LIP.cover of it (more on a low bank or an inset face) the lip swells out
 * and back to nothing, elsewhere bare rock. A run is also broken wherever `ok` fails (paving on top, a wall or a ramp at
 * hand), and the lip's reach is held short of built stone out over the drop (`clear`). `K`: the lip's sizes. Its turf front and its earth's
 * foot are jagged station by station, so the lower edge is broken, not a ribbon.
 */
export function cliffLips(runs: LipRun[], ok: LipTest, clear: LipClear = (_x, _y, _ox, _oy, max) => max, K = LIP): { geos: Map<string, THREE.BufferGeometry>; tufts: FootTuft[]; stations: number; tris: number } {
  const by = new Map<string, { pos: number[]; soil: number[]; idx: number[] }>(), tufts: FootTuft[] = [];
  const rows = K.earth ? ROWS : OVER, R = rows.length;
  let count = 0, tris = 0;
  runs.forEach((run, ri) => {
    const st = stations(run.pts, K), ds = dropScale(run.drop, K);
    const th = K.cover + K.low * (1 - ds) + (run.inset ? K.inset : 0);
    // each station's size (0: no lip) and where it may reach to; pieces: runs of stations with a lip, on one lawn
    type St = (typeof st)[number] & { a: number; room: number };
    const pieces: { key: string; st: St[] }[] = [];
    let cur: St[] = [], curKey = '';
    const close = () => { if (cur.length > 1 && cur[cur.length - 1].d - cur[0].d >= K.shortest) pieces.push({ key: curKey, st: cur }); cur = []; };
    for (const s of st) {
      const c = along(s.d, K.every, ri + 11), a = c <= th ? 0 : Math.min(1, (c - th) / 0.3);
      const e = a * a * (3 - 2 * a);
      let key = e > 0.02 ? ok(s.p[0] - s.out[0] * 0.4, s.p[1] - s.out[1] * 0.4, run.h) : null;
      const room = key ? clear(s.p[0], s.p[1], s.out[0], s.out[1], (K.reach[1] + 0.1) * M) / M : 0;
      if (room < 0.2) key = null;
      // an inset face's rock stands CLIFF.inset out with its top at the floor: with built stone (a ramp) within
      // K.ledge past it, that rock is a ledge seen from above between the lawn and the stone, and a lip would lie on it
      if (key && run.inset && clear(s.p[0], s.p[1], s.out[0], s.out[1], CLIFF.inset + K.ledge) < CLIFF.inset + K.ledge) key = null;
      if (key !== curKey) { close(); curKey = key ?? ''; }
      if (key) cur.push({ ...s, a: e, room });
    }
    close();
    for (const { key, st: pc } of pieces) {
      let b = by.get(key);
      if (!b) by.set(key, (b = { pos: [], soil: [], idx: [] }));
      const { pos, soil, idx } = b, y0 = run.h, rolls: number[] = [], hung: number[] = [];
      pc.forEach((s, k) => {
        // a piece's ends die away over K.taper whatever the noise says (a wall or a ramp cut it there: no cut ends)
        const f = Math.min(1, (s.d - pc[0].d) / K.taper, (pc[pc.length - 1].d - s.d) / K.taper), end = f * f * (3 - 2 * f);
        // (never quite nothing: a collapsed station's triangles would have no area)
        const t = Math.max(0.05, s.a * ds * end), jag = hash(s.p[0] * 1.7, s.p[1] * 2.9);
        const reach = Math.min((K.reach[0] + (K.reach[1] - K.reach[0]) * along(s.d, 1.3, ri)) * t * (1 - K.jag / 2 + K.jag * jag), s.room - 0.1);
        const band = (K.soil[0] + (K.soil[1] - K.soil[0]) * along(s.d, 0.9, ri + 50)) * t * (0.35 + 0.9 * hash(s.p[1] * 3.3, s.p[0] * 0.7));
        rolls.push(pos.length / 3);
        rows.forEach(([a, dy, e], r) => {
          const out = a < 0 ? a : r < 4 ? a * Math.max(0, reach) : Math.max(0, reach) - a * band, down = r < 4 ? dy * t : -0.32 * t - band * dy;
          pos.push(s.p[0] + s.out[0] * out * M, (y0 + down) * M, s.p[1] + s.out[1] * out * M);
          soil.push(e);
        });
        if (k) for (let r = 0; r < R - 1; r++) { const a0 = rolls[k - 1] + r, a1 = rolls[k] + r; idx.push(a0, a0 + 1, a1, a1, a0 + 1, a1 + 1); }
        // (longer in some stretches than in others; one triangle each, facing out)
        for (let j = 0; j < K.blades; j++) {
          const r = (n: number) => hash(s.p[0] * 2.7 + j * 3.1 + n, s.p[1] * 1.3 - j), at = ((j + 0.5) / K.blades - 0.5) * K.step * M * 1.1, w = K.blade * (0.7 + 0.6 * r(1)) / 2, o = (reach * 0.96 + 0.02) * M;
          const long = (K.hang[0] + (K.hang[1] - K.hang[0]) * along(s.d, 1.7, ri + 90) * r(2)) * t, y = y0 - 0.24 * t, b1 = pos.length / 3;
          for (const [u, a, down] of [[at - w, o, 0], [at + (r(3) - 0.5) * 0.4, o + 0.12, long], [at + w, o, 0]]) pos.push(s.p[0] + s.out[0] * a + s.out[1] * u, (y - down) * M, s.p[1] + s.out[1] * a - s.out[0] * u);
          soil.push(-0.8, -1, -0.8); hung.push(b1, b1 + 1, b1 + 2);
        }
        // tufts rooted at the edge (or on the roll, K.root) where the lip is full, tall enough (1.4 to 2 times the steps') to break its line against the drop beyond
        if (t > 0.35 && hash(s.p[0] * 3.1, s.p[1] * 1.7) < K.tufts) for (let j = 0; j < 2; j++) {
          const sx = s.p[0] + (j ? s.out[1] : 0) * 0.35, sy = s.p[1] - (j ? s.out[0] : 0) * 0.35;
          const out = K.root ? K.root * reach * M : -0.12;
          tufts.push({ x: sx + s.out[0] * out, y: sy + s.out[1] * out, h: run.h - 0.14 * K.root, ...(K.root ? { free: true } : {}), nx: s.out[0], ny: s.out[1], s: 1.4 + 0.6 * hash(sx * 2.3, sy * 0.9) });
        }
      });
      idx.push(...hung);
      count += pc.length;
    }
  });
  const geos = new Map<string, THREE.BufferGeometry>();
  for (const [key, { pos, soil, idx }] of by) {
    if (!idx.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aSoil', new THREE.Float32BufferAttribute(soil, 1));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // (hanging turf is lit nearly as the lawn it hangs from: the low sun on its upright front was a bright cord along the edge)
    if (!K.earth) { const n = geo.getAttribute('normal'); for (let i = 0; i < n.count; i++) { const x = n.getX(i) * 0.3, z = n.getZ(i) * 0.3, l = Math.hypot(x, 1, z); n.setXYZ(i, x / l, 1 / l, z / l); } }
    geos.set(key, geo);
    tris += idx.length / 3;
  }
  return { geos, tufts, stations: count, tris };
}

/** A scene as the lip reads it: its floors and the instances standing in it (kit-render.ts KitData). */
type Scene = { floors: { h: number; mat: string; polys: number[][][][] }[]; instances: { p: string; x: number; y: number; x2?: number; y2?: number; h: number; low?: number; inset?: number | boolean; gully?: number; pts?: number[][]; dx?: number; dy?: number; len?: number }[] };

/** A ring for quick inside tests: its edges binned by the 1 u band of y they cross (a lawn's ring runs to over a thousand points). */
type Ring = { pts: number[][]; rows: Map<number, number[]> };
const ringOf = (pts: number[][]): Ring => {
  const rows = new Map<number, number[]>();
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = Math.floor(Math.min(pts[i][1], pts[j][1])), b = Math.floor(Math.max(pts[i][1], pts[j][1]));
    for (let r = a; r <= b; r++) { const l = rows.get(r); if (l) l.push(i); else rows.set(r, [i]); }
  }
  return { pts, rows };
};
const inRing = (x: number, y: number, ring: Ring) => {
  let inside = false;
  const p = ring.pts, n = p.length;
  for (const i of ring.rows.get(Math.floor(y)) ?? []) {
    const [xi, yi] = p[i], [xj, yj] = p[(i + n - 1) % n];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

/**
 * Every cliff top in a scene that may get a lip (cliff.face; not a gully's, whose rock stands out past any lip, so its earth would show through in patches), and the test each station must pass: the floor just
 * behind it at the cliff's height is lawn (`meadow`), and no wall, parapet, pier, steps or ramp (edge, sweep, joint,
 * connector) stands within LIP.wall u of it; and how far out each may reach before built stone (a flight's footprint, a
 * parapet) out over the drop.
 */
export function lipPlan(scene: Scene): { runs: LipRun[]; ok: LipTest; clear: LipClear } {
  const runs = scene.instances.filter((i) => i.p === 'cliff.face' && !i.gully && i.pts && i.pts.length >= 2).map((i) => ({ pts: i.pts!, h: i.h, drop: i.low != null ? i.h - i.low : undefined, inset: !!i.inset }));
  // each lawn's rings with their boxes, so a station only walks the rings round it
  const lawns = scene.floors.flatMap((f, fi) => (f.mat !== 'meadow' ? [] : f.polys.map(([o, ...hs], pi) => {
    const xs = o.map((p) => p[0]), ys = o.map((p) => p[1]);
    return { key: `${fi}:${pi}`, h: f.h, o: ringOf(o), hs: hs.map(ringOf), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  })));
  // the walls and their kin, binned by C u, as segments (a point is a segment of no length); and a flight's (a
  // ramp's, a stair's) whole footprint, its outline as four segments, for the lip's reach out over the drop
  const C = 4, bins = new Map<string, number[][]>(), stone = new Map<string, number[][]>();
  const bin = (to: Map<string, number[][]>, s: number[], r: number) => {
    for (let a = Math.floor((Math.min(s[0], s[2]) - r) / C); a <= Math.floor((Math.max(s[0], s[2]) + r) / C); a++)
      for (let b = Math.floor((Math.min(s[1], s[3]) - r) / C); b <= Math.floor((Math.max(s[1], s[3]) + r) / C); b++) {
        const k = `${a},${b}`, l = to.get(k); if (l) l.push(s); else to.set(k, [s]);
      }
  };
  for (const i of scene.instances) {
    if (!/^(edge|sweep|joint|connector)\./.test(i.p)) continue;
    const s = [i.x, i.y, i.x2 ?? i.x, i.y2 ?? i.y];
    bin(bins, s, LIP.wall); bin(stone, s, LIP.stone);
    if (i.p.startsWith('connector.') && i.dx != null && i.dy != null && i.len) {
      const ex = i.dx * i.len, ey = i.dy * i.len, c = [[s[0], s[1]], [s[2], s[3]], [s[2] + ex, s[3] + ey], [s[0] + ex, s[1] + ey]];
      for (let k = 1; k < 4; k++) bin(stone, [c[k][0], c[k][1], c[(k + 1) % 4][0], c[(k + 1) % 4][1]], LIP.stone);
    }
  }
  const near = (to: Map<string, number[][]>, x: number, y: number, r: number) => (to.get(`${Math.floor(x / C)},${Math.floor(y / C)}`) ?? []).some(([ax, ay, bx, by]) => {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
    return Math.hypot(x - ax - dx * t, y - ay - dy * t) < r;
  });
  const ok: LipTest = (x, y, h) => {
    const l = lawns.find((l) => Math.abs(l.h - h) < 0.05 && x >= l.box[0] && x <= l.box[2] && y >= l.box[1] && y <= l.box[3] && inRing(x, y, l.o) && !l.hs.some((r) => inRing(x, y, r)));
    return l && !near(bins, x, y, LIP.wall) ? l.key : null;
  };
  // walked out from the edge a quarter u at a time, the lip stops LIP.stone short of any built stone it meets
  const clear: LipClear = (x, y, ox, oy, max) => {
    for (let d = 0; d <= max; d += 0.25) if (near(stone, x + ox * d, y + oy * d, LIP.stone)) return d;
    return max;
  };
  return { runs, ok, clear };
}
