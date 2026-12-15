/**
 * Walls and fences for the kit renderer (kit-render.ts): the compiler's `fence.run` (tools/kit/fences.py, from a
 * scene's `fence` object), drawn to size along its route from repeated parts made here in code, never a model, so a
 * run follows any layout: it turns corners, steps down where the ground steps, racks or steps its top on a slope, ends
 * cleanly and takes gates. The compiler lays out the stations (posts, piers, corners, steps, gate edges); this file
 * only fits the parts to them.
 *
 * The styles (reference: docs/reference/meshy-batch-2026-12-15/unmodelled-sheet-field-walls.jpg, the field walls):
 * - field: a dry stone field wall, battered, of rough stones in courses with through-stones at a free end and a row of
 *   upright cope stones on top, moss on some; a gate is a wooden bar gate between two stone gate piers;
 * - garden: the academy's garden wall: a dressed plinth, a limestone body, a saddleback coping, square piers with
 *   capped tops (a ball on gate and end piers); an iron gate;
 * - paling: a wooden paling: square posts with pointed heads, two rails, pointed pales; a paling gate with a brace;
 * - railing: iron railings with spear heads on a dressed stone plinth between stone piers; a double iron gate.
 * Every part is a six-sided block (a box, or a box pinched to a ridge or a point at its top): one mesh per material per
 * run, vertex coloured so every stone, pale and bar has its own tone over the material's painted texture. Gates stand
 * open (swung 75 degrees to the run's left) unless shut.
 * Coordinates as kit-render: three's x is the scene's x (u), z its y (u), y the height (u = metres / 0.6).
 */
import * as THREE from 'three';

/** The materials' pictures (kit-render passes the loaded textures; null draws plain colour). */
export type FenceArt = { stone: THREE.Texture | null; wall: THREE.Texture | null; dressed: THREE.Texture | null; wood: THREE.Texture | null };
/** A fence.run as compiled (see fences.py): posts [x, y, ground before, ground after, kind, angle], spans [x0, y0, g0, x1, y1, g1], gates [x0, y0, x1, y1, g, kind, shut]. */
export type FenceRun = { style: string; hm: number; thick: number; src?: string; posts: (number | string)[][]; spans: number[][]; gates: (number | string)[][] };

const M = 1 / 0.6;                  // u per metre (kit-render's yOf)
const SWING = THREE.MathUtils.degToRad(75);

/** Each style's sizes, in metres: post (half width), and the bits the parts below read. */
export const FENCE = {
  field: { batter: 0.72, cap: 0.28, course: 0.24, pier: 0.36 },
  garden: { pier: 0.3, plinth: 0.45, coping: 0.32, bay: 1.5 },
  paling: { post: 0.075, pale: 0.085, gap: 0.045 },
  railing: { pier: 0.25, plinth: 0.5, bar: 0.12, bay: 1.8 },
};

/** A seeded random stream (mulberry32), so a run draws the same every time. */
function rng(seed: string) {
  let a = 2166136261;
  for (let i = 0; i < seed.length; i++) a = Math.imul(a ^ seed.charCodeAt(i), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Triangles for one material: positions, colours and box-mapped UVs (tile: u per texture repeat). */
class Mesher {
  p: number[] = []; c: number[] = []; uv: number[] = [];
  /** vertical: a side face's texture runs up it (wood grain along a pale or post), else along it. */
  constructor(readonly tile: number, readonly vertical = false) {}
  tri(a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, col: THREE.Color) {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a));
    if (n.lengthSq() < 1e-12) return;
    n.normalize();
    // UVs: a top face takes the plan, a side face runs along its horizontal and up
    const t = Math.abs(n.y) > 0.7 ? null : new THREE.Vector3(n.z, 0, -n.x).normalize();
    for (const v of [a, b, d]) {
      this.p.push(v.x, v.y, v.z); this.c.push(col.r, col.g, col.b);
      if (t && this.vertical) this.uv.push(v.y / this.tile, (v.x * t.x + v.z * t.z) / this.tile);
      else if (t) this.uv.push((v.x * t.x + v.z * t.z) / this.tile, v.y / this.tile); else this.uv.push(v.x / this.tile, v.z / this.tile);
    }
  }
  build(mat: THREE.Material): THREE.Mesh | null {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
}

/** A frame along the run: origin (u), unit direction in plan; s along it, c across it (to the left, +), y up (u). */
type Frame = { ox: number; oz: number; dx: number; dz: number };
const at = (f: Frame, s: number, c: number, y: number) => new THREE.Vector3(f.ox + f.dx * s - f.dz * c, y, f.oz + f.dz * s + f.dx * c);
const turned = (f: Frame, ang: number): Frame => {
  const a = Math.atan2(f.dz, f.dx) + ang;
  return { ox: f.ox, oz: f.oz, dx: Math.cos(a), dz: Math.sin(a) };
};

/**
 * One block: s0..s1 along, c0..c1 across at the bottom; its bottom at y b0 (at s0) and b1 (at s1), its top at t0, t1
 * (a slope racks it). The top may be pinched: `ins` along from each end and cT0..cT1 across (a ridge or a point).
 * Every face is wound outward. `top` colours the top's faces (moss), else `col`.
 */
type Block = { s0: number; s1: number; c0: number; c1: number; b0: number; b1: number; t0: number; t1: number; ins?: number; cT0?: number; cT1?: number };
function block(m: Mesher, f: Frame, k: Block, col: THREE.Color, top?: THREE.Color) {
  const ins = k.ins ?? 0, ct0 = k.cT0 ?? k.c0, ct1 = k.cT1 ?? k.c1;
  const v = [
    at(f, k.s0, k.c0, k.b0), at(f, k.s1, k.c0, k.b1), at(f, k.s1, k.c1, k.b1), at(f, k.s0, k.c1, k.b0),
    at(f, k.s0 + ins, ct0, k.t0), at(f, k.s1 - ins, ct0, k.t1), at(f, k.s1 - ins, ct1, k.t1), at(f, k.s0 + ins, ct1, k.t0),
  ];
  const mid = v.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / 8);
  const faces: [number[], boolean][] = [[[0, 1, 2, 3], false], [[4, 5, 6, 7], true], [[0, 1, 5, 4], false], [[1, 2, 6, 5], false], [[2, 3, 7, 6], false], [[3, 0, 4, 7], false]];
  for (const [q, isTop] of faces) {
    const [a, b, c, d] = q.map((i) => v[i]);
    const n = new THREE.Vector3().subVectors(c, a).cross(new THREE.Vector3().subVectors(d, b));
    const centre = new THREE.Vector3().add(a).add(b).add(c).add(d).multiplyScalar(0.25);
    const out = n.dot(centre.sub(mid)) >= 0;
    const cl = isTop && top ? top : col;
    if (out) { m.tri(a, b, c, cl); m.tri(a, c, d, cl); } else { m.tri(a, c, b, cl); m.tri(a, d, c, cl); }
  }
}
/** A plain upright box centred on (s, c), half sizes hs along and hc across, from y0 to y1, in frame f. */
const upright = (m: Mesher, f: Frame, s: number, c: number, hs: number, hc: number, y0: number, y1: number, col: THREE.Color, top?: THREE.Color) =>
  block(m, f, { s0: s - hs, s1: s + hs, c0: c - hc, c1: c + hc, b0: y0, b1: y0, t0: y1, t1: y1 }, col, top);
/** A pyramid on (s, c), half sizes hs, hc, from y0 to its point at y1. */
const point = (m: Mesher, f: Frame, s: number, c: number, hs: number, hc: number, y0: number, y1: number, col: THREE.Color) =>
  block(m, f, { s0: s - hs, s1: s + hs, c0: c - hc, c1: c + hc, b0: y0, b1: y0, t0: y1, t1: y1, ins: hs, cT0: c, cT1: c }, col);
/** A ball (a squat octahedron's facets rounded to eight sides). */
function ball(m: Mesher, f: Frame, s: number, c: number, y: number, r: number, col: THREE.Color) {
  const ring = (yy: number, rr: number) => Array.from({ length: 8 }, (_, k) => at(f, s + Math.cos((k / 8) * Math.PI * 2) * rr, c + Math.sin((k / 8) * Math.PI * 2) * rr, yy));
  const rows = [ring(y - r * 0.7, r * 0.7), ring(y, r), ring(y + r * 0.7, r * 0.7)];
  const bot = at(f, s, c, y - r), topP = at(f, s, c, y + r);
  for (let k = 0; k < 8; k++) {
    const j = (k + 1) % 8;
    m.tri(bot, rows[0][j], rows[0][k], col);
    for (let i = 0; i < 2; i++) { m.tri(rows[i][k], rows[i][j], rows[i + 1][j], col); m.tri(rows[i][k], rows[i + 1][j], rows[i + 1][k], col); }
    m.tri(topP, rows[2][k], rows[2][j], col);
  }
}

const tone = (hex: number, rnd: () => number, spread: number, warm = 0) => {
  const c = new THREE.Color(hex), k = 1 + (rnd() - 0.5) * 2 * spread;
  return c.setRGB(Math.min(1, c.r * k * (1 + warm)), Math.min(1, c.g * k), Math.min(1, c.b * k * (1 - warm)));
};

type Parts = { stone: Mesher; wall: Mesher; dressed: Mesher; wood: Mesher; iron: Mesher };
type Post = { x: number; y: number; gA: number; gB: number; kind: string; ang: number };

/** The run's meshes: one per material, in scene coordinates. */
export function fenceMesh(run: FenceRun, art: FenceArt): THREE.Group {
  const g = new THREE.Group();
  const parts: Parts = { stone: new Mesher(2.2), wall: new Mesher(4), dressed: new Mesher(4), wood: new Mesher(5, true), iron: new Mesher(4) };
  const rnd = rng(`${run.src ?? ''}:${run.style}:${run.spans.length}`);
  const posts: Post[] = run.posts.map((p) => ({ x: +p[0], y: +p[1], gA: +p[2], gB: +p[3], kind: String(p[4]), ang: +p[5] }));
  const postAt = (x: number, y: number) => posts.find((p) => Math.hypot(p.x - x, p.y - y) < 1e-3);
  const style = STYLES[run.style] ?? STYLES.field;
  for (const s of run.spans) {
    const L = Math.hypot(s[3] - s[0], s[4] - s[1]);
    if (L < 1e-4) continue;
    const f: Frame = { ox: s[0], oz: s[1], dx: (s[3] - s[0]) / L, dz: (s[4] - s[1]) / L };
    // a step is the high side's end (finished like a free end) and the low side's run on under it
    const kindAt = (p: Post | undefined, own: number, other: number) => (!p ? 'end' : p.kind !== 'step' ? p.kind : own > other ? 'step-high' : 'step-low');
    const p0 = postAt(s[0], s[1]), p1 = postAt(s[3], s[4]);
    style.span(parts, f, L, s[2], s[5], kindAt(p0, p0?.gB ?? 0, p0?.gA ?? 0), kindAt(p1, p1?.gA ?? 0, p1?.gB ?? 0), run, rnd);
  }
  for (const p of posts) style.post(parts, p, run, rnd);
  for (const gt of run.gates) {
    const x0 = +gt[0], y0 = +gt[1], x1 = +gt[2], y1 = +gt[3], L = Math.hypot(x1 - x0, y1 - y0);
    if (L < 1e-4) continue;
    const f: Frame = { ox: x0, oz: y0, dx: (x1 - x0) / L, dz: (y1 - y0) / L };
    style.gate(parts, f, L, +gt[4], String(gt[5]), !!gt[6], run, rnd);
  }
  const mat = (t: THREE.Texture | null, rough: number, metal = 0) => new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: rough, metalness: metal });
  const mats: Record<keyof Parts, THREE.Material> = {
    stone: mat(art.stone, 0.95), wall: mat(art.wall, 0.9), dressed: mat(art.dressed, 0.85), wood: mat(art.wood, 0.85), iron: mat(null, 0.45, 0.55),
  };
  for (const k of Object.keys(parts) as (keyof Parts)[]) { const mesh = parts[k].build(mats[k]); if (mesh) { mesh.name = `fence-${k}`; g.add(mesh); } }
  return g;
}

/** What a style draws: a solid span between two stations, a post or pier at a station, and a gate's leaves in its opening. */
type Style = {
  span(P: Parts, f: Frame, L: number, g0: number, g1: number, k0: string, k1: string, run: FenceRun, rnd: () => number): void;
  post(P: Parts, p: Post, run: FenceRun, rnd: () => number): void;
  gate(P: Parts, f: Frame, L: number, g: number, kind: string, shut: boolean, run: FenceRun, rnd: () => number): void;
};
const Y = (m: number) => m * M;
/** Whether a station has a post or pier drawn (a run stopped at a building, or joined into another run, has none). */
const drawn = (k: string) => k !== 'butt' && k !== 'join';
/** How far a run's solid parts stop short of a station: a pier's or post's half width, or nothing where none stands. */
const stop = (k: string, half: number) => (drawn(k) ? half : 0);
/** Bays for a style that steps its top on a slope: [s0, s1] pieces about `bay` u long (one piece on level ground). */
function bays(L: number, g0: number, g1: number, bay: number): [number, number][] {
  if (Math.abs(g1 - g0) < 0.02) return [[0, L]];
  const n = Math.max(1, Math.round(L / bay));
  return Array.from({ length: n }, (_, k) => [(L * k) / n, (L * (k + 1)) / n]);
}
/** The leaf frame for a gate leaf hinged at s = 0 of f (or at its far end, mirrored), swung open unless shut. */
const leafFrame = (f: Frame, hingeS: number, mirror: boolean, shut: boolean): Frame => {
  const h = at(f, hingeS, 0, 0), base: Frame = { ox: h.x, oz: h.z, dx: mirror ? -f.dx : f.dx, dz: mirror ? -f.dz : f.dz };
  return shut ? base : turned(base, mirror ? -SWING : SWING);
};

// ---- the field wall: dry stone ----
const SAND = 0xe2cfb2, GREY = 0xc4beb2, MOSS = 0x7f9440;
/** A field stone's tone: between a warm sandstone and a grey one, each stone its own. */
const fieldTone = (rnd: () => number) => (rnd() < 0.45 ? tone(GREY, rnd, 0.12) : tone(SAND, rnd, 0.12, 0.03)).lerp(new THREE.Color(0xa89a86), rnd() * 0.25);
function fieldSpan(P: Parts, f: Frame, L: number, g0: number, g1: number, k0: string, k1: string, run: FenceRun, rnd: () => number) {
  const F = FENCE.field, t = run.thick, H = run.hm;
  // free ends stop square; anywhere else (a corner, a step, a joint) the wall runs on half its width into its neighbour
  const free = (k: string) => k === 'end' || k === 'gate' || k === 'step-high';
  const ext = (k: string) => (free(k) ? 0 : t * 0.5);
  const sa = -ext(k0), sb = L + ext(k1);
  const gAt = (s: number) => g0 + (g1 - g0) * Math.max(0, Math.min(1, s / L));
  const body = H - F.cap, half = (ym: number) => (t / 2) * (1 - (1 - F.batter) * Math.max(0, Math.min(1, ym / body)));
  // the hearting: a dark core that fills between the face stones
  block(P.stone, f, { s0: sa, s1: sb, c0: -half(0) * 0.9, c1: half(0) * 0.9, b0: Y(gAt(sa) - 0.15), b1: Y(gAt(sb) - 0.15), t0: Y(gAt(sa) + body), t1: Y(gAt(sb) + body), cT0: -half(body) * 0.92, cT1: half(body) * 0.92 }, tone(0x8a7a66, rnd, 0.05));
  const n = Math.max(3, Math.round(body / F.course));
  for (let k = 0; k < n; k++) {
    const y0 = (body * k) / n, y1 = (body * (k + 1)) / n, w = half((y0 + y1) / 2);
    const big = k === 0 ? 1.35 : 1;
    for (const side of [1, -1]) {
      let s = sa + (k % 2 ? rnd() * 0.25 : 0);
      if (k % 2) {   // stagger the joints: the course starts with a part stone
        const first = Math.min(sb, sa + (0.2 + rnd() * 0.25) * M * big);
        fieldStone(P, f, sa, first, w, side, y0, y1, gAt, rnd); s = first;
      }
      while (s < sb - 1e-3) {
        let e = s + (0.3 + rnd() * 0.32) * M * big;
        if (sb - e < 0.18 * M) e = sb;
        fieldStone(P, f, s, Math.min(e, sb), w, side, y0, y1, gAt, rnd);
        s = e;
      }
    }
    // through-stones at a free end, across the whole wall, alternating long and short
    for (const [k_, s0, dir] of [[k0, sa, 1], [k1, sb, -1]] as [string, number, number][]) {
      if (!free(k_)) continue;
      const len = (k % 2 ? 0.32 : 0.5) * M, a = dir > 0 ? s0 - 0.03 : s0 - len, b = dir > 0 ? s0 + len : s0 + 0.03;
      block(P.stone, f, { s0: a, s1: b, c0: -w - 0.1, c1: w + 0.1, b0: Y(gAt(a) + y0 + 0.012), b1: Y(gAt(b) + y0 + 0.012), t0: Y(gAt(a) + y1 - 0.012), t1: Y(gAt(b) + y1 - 0.012) }, fieldTone(rnd));
    }
  }
  // the cope: a row of stones set on edge across the top, their crowns rounded off, under a cushion of moss in places
  const wt = half(body) + 0.03;
  let s = sa;
  while (s < sb - 1e-3) {
    let e = s + (0.09 + rnd() * 0.1) * M;
    if (sb - e < 0.06 * M) e = sb;
    const h = F.cap * (0.65 + rnd() * 0.45), mossy = rnd() < 0.6;
    block(P.stone, f, { s0: s + 0.008 * M, s1: e - 0.008 * M, c0: -wt, c1: wt, b0: Y(gAt(s) + body - 0.02), b1: Y(gAt(e) + body - 0.02), t0: Y(gAt(s) + body + h), t1: Y(gAt(e) + body + h),
      ins: 0.01 * M, cT0: -wt * (0.55 + rnd() * 0.2), cT1: wt * (0.55 + rnd() * 0.2) }, fieldTone(rnd), mossy ? tone(MOSS, rnd, 0.15) : undefined);
    s = e;
  }
  // moss: low cushions along the crown, here and there
  for (let m = sa + rnd() * 0.4 * M; m < sb - 0.3 * M; m += (0.5 + rnd() * 0.9) * M) {
    const len = (0.2 + rnd() * 0.4) * M, e = Math.min(sb, m + len), hh = F.cap * 0.75 + rnd() * 0.06;
    block(P.stone, f, { s0: m, s1: e, c0: -wt * 0.6, c1: wt * 0.6, b0: Y(gAt(m) + body + F.cap * 0.4), b1: Y(gAt(e) + body + F.cap * 0.4), t0: Y(gAt(m) + body + hh), t1: Y(gAt(e) + body + hh),
      ins: len * 0.2, cT0: -wt * 0.35, cT1: wt * 0.35 }, tone(MOSS, rnd, 0.12));
  }
}
/** One face stone of a course: proud of the battered face by a few centimetres, sunk into the hearting behind. */
function fieldStone(P: Parts, f: Frame, s0: number, s1: number, w: number, side: number, y0: number, y1: number, gAt: (s: number) => number, rnd: () => number) {
  if (s1 - s0 < 0.02) return;
  const out = w + (0.02 + rnd() * 0.035) * M, inn = w - 0.22 * M, gap = (0.015 + rnd() * 0.015) * M;
  const jt = (rnd() - 0.5) * 0.07, jb = (rnd() - 0.5) * 0.04;
  block(P.stone, f, { s0: s0 + gap, s1: s1 - gap, c0: side > 0 ? inn : -out, c1: side > 0 ? out : -inn,
    b0: Y(gAt(s0) + y0 + 0.012 + jb), b1: Y(gAt(s1) + y0 + 0.012 + jb), t0: Y(gAt(s0) + y1 - 0.012 + jt), t1: Y(gAt(s1) + y1 - 0.012 + jt),
    ins: (0.01 + rnd() * 0.03) * M, cT0: side > 0 ? inn : -out + (0.01 + rnd() * 0.03) * M, cT1: side > 0 ? out - (0.01 + rnd() * 0.03) * M : -inn }, fieldTone(rnd));
}
/** A stone gate pier (a field wall's gate): big blocks stacked, a flat cap stone. */
function fieldPier(P: Parts, p: Post, run: FenceRun, rnd: () => number) {
  const f: Frame = { ox: p.x, oz: p.y, dx: Math.cos(p.ang), dz: Math.sin(p.ang) };
  const h = FENCE.field.pier * M, g = Math.max(p.gA, p.gB), lo = Math.min(p.gA, p.gB) - 0.1, top = g + run.hm + 0.3;
  let y = lo, k = 0;
  while (y < top - 0.05) {
    const y1 = Math.min(top, y + 0.3 + rnd() * 0.12), j = (rnd() - 0.5) * 0.03 * M;
    upright(P.stone, f, j, (k % 2 ? 1 : -1) * 0.01 * M, h + 0.02 * M, h + 0.015 * M, Y(y + 0.01), Y(y1 - 0.01), fieldTone(rnd));
    y = y1; k++;
  }
  upright(P.stone, f, 0, 0, h + 0.07 * M, h + 0.07 * M, Y(top - 0.01), Y(top + 0.14), tone(SAND, rnd, 0.08, 0.02), tone(MOSS, rnd, 0.1));
}
/** A wooden bar gate: two stiles, five bars, a diagonal brace, hung on its pier. */
function barGate(P: Parts, f: Frame, L: number, g: number, shut: boolean, rnd: () => number, h = 1.1) {
  const lf = leafFrame(f, 0.05 * M, false, shut), w = L - 0.1 * M, wood = () => tone(0xb4c0c0, rnd, 0.1);
  const t = 0.035 * M;
  upright(P.wood, lf, 0.05 * M, 0, 0.05 * M, t, Y(g + 0.08), Y(g + h), wood());
  upright(P.wood, lf, w - 0.04 * M, 0, 0.04 * M, t, Y(g + 0.08), Y(g + h - 0.05), wood());
  for (let k = 0; k < 5; k++) {
    const y = g + 0.15 + (k * (h - 0.25)) / 4;
    block(P.wood, lf, { s0: 0.08 * M, s1: w - 0.06 * M, c0: -t * 0.8, c1: t * 0.8, b0: Y(y), b1: Y(y), t0: Y(y + 0.08), t1: Y(y + 0.08) }, wood());
  }
  // the brace, from the hanging stile's foot up to the far stile's head
  const a = 0.1 * M, b = w - 0.08 * M, ya = g + 0.15, yb = g + h - 0.12;
  block(P.wood, lf, { s0: a, s1: b, c0: t * 0.8, c1: t * 1.9, b0: Y(ya), b1: Y(yb - 0.08), t0: Y(ya + 0.09), t1: Y(yb) }, wood());
}

// ---- the garden wall: plinth, limestone, saddleback coping, piers ----
const LIME = 0xf2e6d2, DRESS = 0xf0d8b0;
function gardenSpan(P: Parts, f: Frame, L: number, g0: number, g1: number, k0: string, k1: string, run: FenceRun, rnd: () => number) {
  const G_ = FENCE.garden, t = run.thick / 2, H = run.hm, pier = G_.pier * M;
  const a0 = stop(k0, pier * 0.5), b0 = L - stop(k1, pier * 0.5);
  for (const [s0, s1] of bays(L, g0, g1, G_.bay * M)) {
    const a = Math.max(s0, a0), b = Math.min(s1, b0);
    if (b - a < 1e-3) continue;
    const gs = (s: number) => g0 + (g1 - g0) * (s / L), top = (gs(s0) + gs(s1)) / 2 + H;
    block(P.dressed, f, { s0: a, s1: b, c0: -t - 0.05 * M, c1: t + 0.05 * M, b0: Y(gs(a) - 0.2), b1: Y(gs(b) - 0.2), t0: Y(top - H + G_.plinth), t1: Y(top - H + G_.plinth), ins: 0, cT0: -t - 0.03 * M, cT1: t + 0.03 * M }, tone(DRESS, rnd, 0.04));
    block(P.wall, f, { s0: a, s1: b, c0: -t, c1: t, b0: Y(gs(a)), b1: Y(gs(b)), t0: Y(top - G_.coping + 0.02), t1: Y(top - G_.coping + 0.02) }, tone(LIME, rnd, 0.04, 0.03));
    // the coping: a slab with a drip either side, then its ridge
    const ov = t + 0.07 * M, ya = top - G_.coping, yb = ya + 0.11;
    block(P.dressed, f, { s0: a, s1: b, c0: -ov, c1: ov, b0: Y(ya), b1: Y(ya), t0: Y(yb), t1: Y(yb) }, tone(DRESS, rnd, 0.04));
    block(P.dressed, f, { s0: a, s1: b, c0: -ov + 0.02 * M, c1: ov - 0.02 * M, b0: Y(yb), b1: Y(yb), t0: Y(top), t1: Y(top), cT0: -0.02 * M, cT1: 0.02 * M }, tone(DRESS, rnd, 0.04));
  }
}
/** A square pier: a plinth, the shaft, a cap with a shallow pyramid, a ball on gate and end piers. */
function pier(P: Parts, p: Post, half: number, above: number, rnd: () => number, run: FenceRun, ballR: number) {
  if (!drawn(p.kind)) return;
  const f: Frame = { ox: p.x, oz: p.y, dx: Math.cos(p.ang), dz: Math.sin(p.ang) };
  const g = Math.max(p.gA, p.gB), lo = Math.min(p.gA, p.gB) - 0.2, top = g + run.hm + above;
  upright(P.dressed, f, 0, 0, half + 0.05 * M, half + 0.05 * M, Y(lo), Y(g + 0.5), tone(DRESS, rnd, 0.04));
  upright(P.dressed, f, 0, 0, half, half, Y(g + 0.5), Y(top - 0.16), tone(DRESS, rnd, 0.05, 0.02));
  upright(P.dressed, f, 0, 0, half + 0.07 * M, half + 0.07 * M, Y(top - 0.16), Y(top), tone(DRESS, rnd, 0.04));
  point(P.dressed, f, 0, 0, half + 0.03 * M, half + 0.03 * M, Y(top), Y(top + 0.16), tone(DRESS, rnd, 0.04));
  if ((p.kind === 'gate' || p.kind === 'end') && ballR > 0) {
    upright(P.dressed, f, 0, 0, ballR * 0.45, ballR * 0.45, Y(top + 0.1), Y(top + 0.2), tone(DRESS, rnd, 0.04));
    ball(P.dressed, f, 0, 0, Y(top + 0.2) + ballR, ballR, tone(DRESS, rnd, 0.05));
  }
}
/** An iron gate leaf (or a pair): a frame, bars with spear heads, a dog bar of short ones at the foot. */
function ironLeaf(P: Parts, lf: Frame, w: number, g: number, h: number, rnd: () => number) {
  const iron = new THREE.Color(0x2e3034), r = 0.018 * M;
  upright(P.iron, lf, 0.03 * M, 0, 0.03 * M, 0.025 * M, Y(g + 0.05), Y(g + h), iron);
  upright(P.iron, lf, w - 0.03 * M, 0, 0.03 * M, 0.025 * M, Y(g + 0.05), Y(g + h), iron);
  for (const y of [g + 0.12, g + h - 0.22, g + 0.32]) upright(P.iron, lf, w / 2, 0, w / 2, 0.022 * M, Y(y), Y(y + 0.05), iron);
  const n = Math.max(2, Math.round(w / (0.12 * M)));
  for (let k = 1; k < n; k++) {
    const s = (w * k) / n;
    upright(P.iron, lf, s, 0, r, r, Y(g + 0.12), Y(g + h - 0.02), iron);
    point(P.iron, lf, s, 0, r * 2.2, r * 1.4, Y(g + h - 0.02), Y(g + h + 0.12), iron);
  }
  void rnd;
}

// ---- the paling ----
const WOOD = 0xbccbcc;   // weathered timber: the deck's paint greyed
function palingSpan(P: Parts, f: Frame, L: number, g0: number, g1: number, k0: string, k1: string, run: FenceRun, rnd: () => number) {
  const Pl = FENCE.paling, H = run.hm, post = Pl.post * M;
  const a = stop(k0, post), b = L - stop(k1, post);
  if (b - a < 1e-3) return;
  const gs = (s: number) => g0 + (g1 - g0) * (s / L);
  // two rails behind the pales, racked with the ground, let into the posts
  for (const y of [0.25, H - 0.32]) block(P.wood, f, { s0: a - post * 0.6, s1: b + post * 0.6, c0: -0.075 * M, c1: -0.02 * M, b0: Y(gs(a) + y), b1: Y(gs(b) + y), t0: Y(gs(a) + y + 0.085), t1: Y(gs(b) + y + 0.085) }, tone(WOOD, rnd, 0.08, -0.02));
  const step = (Pl.pale + Pl.gap) * M, n = Math.max(1, Math.floor((b - a - Pl.gap * M) / step)), lead = (b - a - n * step + Pl.gap * M) / 2;
  for (let k = 0; k < n; k++) {
    const s0 = a + lead + k * step, s1 = s0 + Pl.pale * M, top = gs((s0 + s1) / 2) + H + (rnd() - 0.5) * 0.04;
    const col = tone(WOOD, rnd, 0.12, 0.02);
    block(P.wood, f, { s0, s1, c0: -0.02 * M, c1: 0.01 * M, b0: Y(gs(s0) + 0.05), b1: Y(gs(s1) + 0.05), t0: Y(top - 0.08), t1: Y(top - 0.08) }, col);
    point(P.wood, f, (s0 + s1) / 2, -0.005 * M, (s1 - s0) / 2, 0.015 * M, Y(top - 0.08), Y(top), col);
  }
}
function palingPost(P: Parts, p: Post, run: FenceRun, rnd: () => number) {
  if (!drawn(p.kind)) return;
  const f: Frame = { ox: p.x, oz: p.y, dx: Math.cos(p.ang), dz: Math.sin(p.ang) };
  const h = FENCE.paling.post * M * (p.kind === 'gate' || p.kind === 'corner' || p.kind === 'end' ? 1.25 : 1);
  const top = Math.max(p.gA, p.gB) + run.hm + (p.kind === 'gate' ? 0.2 : 0.1), col = tone(0xadb8b8, rnd, 0.08);
  upright(P.wood, f, 0, -0.03 * M, h, h, Y(Math.min(p.gA, p.gB) - 0.1), Y(top - 0.08), col);
  point(P.wood, f, 0, -0.03 * M, h, h, Y(top - 0.08), Y(top), col);
}
function palingGate(P: Parts, f: Frame, L: number, g: number, shut: boolean, run: FenceRun, rnd: () => number) {
  const post = FENCE.paling.post * M * 1.25, lf = leafFrame(f, post + 0.02 * M, false, shut), w = L - 2 * post - 0.04 * M, H = run.hm - 0.05;
  const col = () => tone(WOOD, rnd, 0.1);
  for (const y of [0.22, H - 0.3]) block(P.wood, lf, { s0: 0, s1: w, c0: -0.07 * M, c1: -0.02 * M, b0: Y(g + y), b1: Y(g + y), t0: Y(g + y + 0.085), t1: Y(g + y + 0.085) }, col());
  block(P.wood, lf, { s0: 0.04 * M, s1: w - 0.04 * M, c0: -0.07 * M, c1: -0.02 * M, b0: Y(g + 0.22), b1: Y(g + H - 0.38), t0: Y(g + 0.32), t1: Y(g + H - 0.3) }, col());
  const step = (FENCE.paling.pale + FENCE.paling.gap) * M, n = Math.max(1, Math.floor(w / step)), lead = (w - n * step + FENCE.paling.gap * M) / 2;
  for (let k = 0; k < n; k++) {
    const s0 = lead + k * step, s1 = s0 + FENCE.paling.pale * M, c = col();
    upright(P.wood, lf, (s0 + s1) / 2, -0.005 * M, (s1 - s0) / 2, 0.015 * M, Y(g + 0.08), Y(g + H - 0.08), c);
    point(P.wood, lf, (s0 + s1) / 2, -0.005 * M, (s1 - s0) / 2, 0.015 * M, Y(g + H - 0.08), Y(g + H), c);
  }
}

// ---- the railing: a stone plinth, iron bars with spear heads, stone piers ----
function railingSpan(P: Parts, f: Frame, L: number, g0: number, g1: number, k0: string, k1: string, run: FenceRun, rnd: () => number) {
  const R = FENCE.railing, t = run.thick / 2, H = run.hm, half = R.pier * M;
  const a0 = stop(k0, half * 0.9), b0 = L - stop(k1, half * 0.9);
  const iron = new THREE.Color(0x2b2d31), r = 0.016 * M;
  for (const [s0, s1] of bays(L, g0, g1, R.bay * M)) {
    const a = Math.max(s0, a0), b = Math.min(s1, b0);
    if (b - a < 1e-3) continue;
    const gs = (s: number) => g0 + (g1 - g0) * (s / L), base = (gs(s0) + gs(s1)) / 2, pt = base + R.plinth;
    block(P.dressed, f, { s0: a, s1: b, c0: -t, c1: t, b0: Y(gs(a) - 0.2), b1: Y(gs(b) - 0.2), t0: Y(pt - 0.08), t1: Y(pt - 0.08) }, tone(DRESS, rnd, 0.05, 0.02));
    block(P.dressed, f, { s0: a, s1: b, c0: -t - 0.04 * M, c1: t + 0.04 * M, b0: Y(pt - 0.08), b1: Y(pt - 0.08), t0: Y(pt), t1: Y(pt), cT0: -t, cT1: t }, tone(DRESS, rnd, 0.04));
    // the iron, from pier face to pier face
    const ia = s0 <= a0 + 1e-6 ? a0 : a, ib = s1 >= b0 - 1e-6 ? b0 : b;
    for (const y of [pt + 0.08, base + H - 0.2]) upright(P.iron, f, (ia + ib) / 2, 0, (ib - ia) / 2, 0.025 * M, Y(y), Y(y + 0.05), iron);
    const n = Math.max(1, Math.round((ib - ia) / (R.bar * M)));
    for (let k = 0; k < n; k++) {
      const s = ia + ((k + 0.5) * (ib - ia)) / n;
      upright(P.iron, f, s, 0, r, r, Y(pt), Y(base + H - 0.04), iron);
      point(P.iron, f, s, 0, r * 2.3, r * 1.5, Y(base + H - 0.04), Y(base + H + 0.1), iron);
    }
  }
}

const STYLES: Record<string, Style> = {
  field: {
    span: fieldSpan,
    post: (P, p, run, rnd) => { if (p.kind === 'gate') fieldPier(P, p, run, rnd); },
    gate: (P, f, L, g, _k, shut, _run, rnd) => { const h = FENCE.field.pier * M; const f2: Frame = { ...f, ox: f.ox + f.dx * h, oz: f.oz + f.dz * h }; barGate(P, f2, L - 2 * h, g, shut, rnd); },
  },
  garden: {
    span: gardenSpan,
    post: (P, p, run, rnd) => pier(P, p, FENCE.garden.pier * M, 0.35, rnd, run, 0.22 * M),
    gate: (P, f, L, g, _k, shut, run, rnd) => { const h = FENCE.garden.pier * M, w = L - 2 * h - 0.06 * M; ironLeaf(P, leafFrame(f, h + 0.03 * M, false, shut), w, g, run.hm - 0.45, rnd); },
  },
  paling: { span: palingSpan, post: palingPost, gate: (P, f, L, g, _k, shut, run, rnd) => palingGate(P, f, L, g, shut, run, rnd) },
  railing: {
    span: railingSpan,
    post: (P, p, run, rnd) => pier(P, p, FENCE.railing.pier * M, 0.25, rnd, run, 0.17 * M),
    gate: (P, f, L, g, _k, shut, run, rnd) => {
      const h = FENCE.railing.pier * M, w = (L - 2 * h - 0.08 * M) / 2;
      ironLeaf(P, leafFrame(f, h + 0.03 * M, false, shut), w, g, run.hm - 0.15, rnd);
      ironLeaf(P, leafFrame(f, L - h - 0.03 * M, true, shut), w, g, run.hm - 0.15, rnd);
    },
  },
};
