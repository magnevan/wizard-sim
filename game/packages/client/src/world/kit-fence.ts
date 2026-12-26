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
 * - stakes: a goblin's stockade: sharpened trunks, no two of one height, lean or thickness, tied with rope to crooked
 *   poles, with boards nailed over a hole here and there; a gate is a paling one;
 * - rail: a village's rail fence: two whole logs let through thick round posts, their cut ends poking out; a bar gate;
 * - railing: iron railings with spear heads on a dressed stone plinth between stone piers; a double iron gate;
 *   (a run's `bent` spans are bent down over it by somebody climbing in: bentIron);
 * - ringwall: a yard's low wall, broad and coped, its bends mitred with no pier on them, piers only at its ends and gates;
 * - gatewall: a gate lodge's low wall: the garden wall lower, with a pier and a sunk panel on each face every bay;
 * - gateway: a road's open gate between two lodges (buildings the run stops at): only its grand leaves are drawn, tall,
 *   blue-black iron with gilt scrolls, a star and spear heads, swung by the gate's `swing` back along the road's edges.
 * Every part is a six-sided block (a box, or a box pinched to a ridge or a point at its top): one mesh per material per
 * run, vertex coloured so every stone, pale and bar has its own tone over the material's painted texture. Gates stand
 * open (swung 75 degrees to the run's left) unless shut.
 * Coordinates as kit-render: three's x is the scene's x (u), z its y (u), y the height (u = metres / 0.6).
 */
import * as THREE from 'three';

/**
 * What the parts wear. The stones take kit-render's own world-mapped materials (vertex coloured), so their painted
 * texture runs at the scale of the walls and floors around them and they are lit as the scene is; the timber takes its
 * picture on the parts' own UVs, so its grain runs along each pale. Missing ones draw in plain colour.
 */
export type FenceArt = { stone?: THREE.Material; wall?: THREE.Material; dressed?: THREE.Material; wood?: THREE.Texture | null };
/** A fence.run as compiled (see fences.py): posts [x, y, ground before, ground after, kind, angle], spans [x0, y0, g0, x1, y1, g1], gates [x0, y0, x1, y1, g, kind, shut, swing?]; bent: the spans whose railing is bent down to the run's left. */
export type FenceRun = { style: string; hm: number; thick: number; src?: string; posts: (number | string)[][]; spans: number[][]; gates: (number | string)[][]; bent?: number[] };

const M = 1 / 0.6;                  // u per metre (kit-render's yOf)
const SWING = THREE.MathUtils.degToRad(75);

/** Each style's sizes, in metres: post (half width), and the bits the parts below read. */
export const FENCE = {
  field: { batter: 0.72, cap: 0.26, course: 0.17, pier: 0.36 },
  garden: { pier: 0.3, plinth: 0.45, coping: 0.32, bay: 1.5 },
  paling: { post: 0.075, pale: 0.085, gap: 0.045 },
  stakes: { every: 0.27, thick: 0.1, lean: 0.17, tip: 0.42 },
  rail: { post: 0.12, rail: 0.062, poke: 0.16, lean: 0.05 },
  railing: { pier: 0.25, plinth: 0.5, bar: 0.12, bay: 1.8 },
  gatewall: { pier: 0.27, plinth: 0.35, coping: 0.26, bay: 1.9, panel: 0.16 },
  ringwall: { pier: 0.42, coping: 0.2, stone: 0.95, over: 0.06, bevel: 0.05, joint: 0.012 },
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

/** Triangles for one material: positions, normals, colours and box-mapped UVs (tile: u per texture repeat). */
class Mesher {
  p: number[] = []; n: number[] = []; c: number[] = []; uv: number[] = [];
  /** vertical: a side face's texture runs up it (wood grain along a pale or post), else along it. */
  constructor(readonly tile: number, readonly vertical = false) {}
  /** One triangle; its normals are the face's unless given per corner, its colour one or per corner. `grain`: the way the wood's grain runs, for a log that lies or leans. */
  tri(a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, col: THREE.Color | THREE.Color[], ns?: THREE.Vector3[], grain?: THREE.Vector3) {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a));
    if (n.lengthSq() < 1e-12) return;
    n.normalize();
    // UVs: a top face takes the plan, a side face runs along its horizontal and up
    const t = Math.abs(n.y) > 0.7 ? null : new THREE.Vector3(n.z, 0, -n.x).normalize(), across = grain && new THREE.Vector3().crossVectors(n, grain);
    [a, b, d].forEach((v, k) => {
      const cl = Array.isArray(col) ? col[k] : col, nn = ns ? ns[k] : n;
      this.p.push(v.x, v.y, v.z); this.n.push(nn.x, nn.y, nn.z); this.c.push(cl.r, cl.g, cl.b);
      if (grain && across) this.uv.push(v.dot(grain) / this.tile, v.dot(across) / this.tile);
      else if (t && this.vertical) this.uv.push(v.y / this.tile, (v.x * t.x + v.z * t.z) / this.tile);
      else if (t) this.uv.push((v.x * t.x + v.z * t.z) / this.tile, v.y / this.tile); else this.uv.push(v.x / this.tile, v.z / this.tile);
    });
  }
  build(mat: THREE.Material, ground?: (x: number, z: number) => number): THREE.Mesh | null {
    if (!this.p.length) return null;
    if (ground) footShade(this.p, this.c, ground);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
}

/** A cheap value noise in the plane (0..1), for weathering that wanders. */
function vnoise(x: number, z: number): number {
  const h = (i: number, j: number) => { const t = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return t - Math.floor(t); };
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
}
const DAMP = new THREE.Color(0x58603e);
/**
 * Seats a run in its ground: every vertex's colour darkened toward the foot (the grass and the wall's own shade close
 * round it there) and stained with damp and moss in wandering patches, over about the lowest half metre, so a part
 * sits in the ground rather than on it.
 */
function footShade(p: number[], c: number[], ground: (x: number, z: number) => number) {
  const tmp = new THREE.Color();
  for (let i = 0; i < p.length; i += 3) {
    const up = (p[i + 1] - ground(p[i], p[i + 2])) / M;   // metres over the ground
    const k = Math.max(0, Math.min(1, up / 0.55)), foot = 1 - k * k * (3 - 2 * k);
    if (foot <= 0) continue;
    const n = vnoise(p[i] * 0.9, p[i + 2] * 0.9 + p[i + 1] * 0.6);
    tmp.setRGB(c[i], c[i + 1], c[i + 2]).lerp(DAMP, foot * (0.25 + 0.45 * n)).multiplyScalar(1 - 0.38 * foot);
    c[i] = tmp.r; c[i + 1] = tmp.g; c[i + 2] = tmp.b;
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
 * An end may be cut on the slant (`m0`, `m1`: how far along it runs per u across), so two blocks mitre at a bend.
 * Every face is wound outward. `top` colours the top's faces (moss), else `col`.
 */
type Block = { s0: number; s1: number; c0: number; c1: number; b0: number; b1: number; t0: number; t1: number; ins?: number; cT0?: number; cT1?: number; m0?: number; m1?: number };
function block(m: Mesher, f: Frame, k: Block, col: THREE.Color, top?: THREE.Color) {
  const ins = k.ins ?? 0, ct0 = k.cT0 ?? k.c0, ct1 = k.cT1 ?? k.c1;
  const a = (c: number) => k.s0 + (k.m0 ?? 0) * c, z = (c: number) => k.s1 + (k.m1 ?? 0) * c;
  const v = [
    at(f, a(k.c0), k.c0, k.b0), at(f, z(k.c0), k.c0, k.b1), at(f, z(k.c1), k.c1, k.b1), at(f, a(k.c1), k.c1, k.b0),
    at(f, a(ct0) + ins, ct0, k.t0), at(f, z(ct0) - ins, ct0, k.t1), at(f, z(ct1) - ins, ct1, k.t1), at(f, a(ct1) + ins, ct1, k.t0),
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
/** An upright box with softened edges (a bevel of `bev` u, shaded round), centred on (s, c), from y0 to y1. */
const soft = (m: Mesher, f: Frame, s: number, c: number, hs: number, hc: number, y0: number, y1: number, col: THREE.Color, bev = 0.025 * M) =>
  rounded(m, f, { s, c, y: (y0 + y1) / 2, hs, hy: (y1 - y0) / 2, hc, bev, round: 0.3 }, col, () => 0.5);
/** A pyramid on (s, c), half sizes hs, hc, from y0 to its point at y1. */
const point = (m: Mesher, f: Frame, s: number, c: number, hs: number, hc: number, y0: number, y1: number, col: THREE.Color) =>
  block(m, f, { s0: s - hs, s1: s + hs, c0: c - hc, c1: c + hc, b0: y0, b1: y0, t0: y1, t1: y1, ins: hs, cT0: c, cT1: c }, col);
/** A ball: a UV sphere of 14 sides and 8 rows, shaded smooth. */
function ball(m: Mesher, f: Frame, s: number, c: number, y: number, r: number, col: THREE.Color) {
  const SIDES = 14, ROWS = 8, centre = at(f, s, c, y);
  const pt = (i: number, k: number) => {
    const th = (i / ROWS) * Math.PI, ph = (k / SIDES) * Math.PI * 2;
    return at(f, s + Math.sin(th) * Math.cos(ph) * r, c + Math.sin(th) * Math.sin(ph) * r, y - Math.cos(th) * r);
  };
  const nrm = (v: THREE.Vector3) => v.clone().sub(centre).normalize();
  for (let i = 0; i < ROWS; i++) for (let k = 0; k < SIDES; k++) {
    const a = pt(i, k), b = pt(i, k + 1), d = pt(i + 1, k + 1), e = pt(i + 1, k);
    // outward winding: the sphere's points run anticlockwise seen from outside
    const tri = (p: THREE.Vector3, q: THREE.Vector3, w: THREE.Vector3) => {
      const n = new THREE.Vector3().subVectors(q, p).cross(new THREE.Vector3().subVectors(w, p));
      if (n.dot(p.clone().add(q).add(w).multiplyScalar(1 / 3).sub(centre)) >= 0) m.tri(p, q, w, col, [nrm(p), nrm(q), nrm(w)]);
      else m.tri(p, w, q, col, [nrm(p), nrm(w), nrm(q)]);
    };
    tri(a, b, d); tri(a, d, e);
  }
}
/**
 * A rounded block: a box of half sizes hs (along), hy (up), hc (across) centred on (s, c, y), every edge cut back by
 * `bev` (u) and shaded as if rounded (`round`: 0 flat faces with soft edges, 1 a pillow). Its corners are pushed about
 * by up to `jit` (u) each, so no two stones are alike; `slope` shears it up along s (a racked course). Faces whose
 * corners stand in its top third take `top` (moss), the rest `col`.
 */
type Rounded = { s: number; c: number; y: number; hs: number; hy: number; hc: number; bev: number; round?: number; jit?: number; slope?: number };
function rounded(m: Mesher, f: Frame, k: Rounded, col: THREE.Color, rnd: () => number, top?: THREE.Color) {
  const h = [k.hs, k.hy, k.hc], b = Math.min(k.bev, 0.45 * Math.min(...h)), round = k.round ?? 0.6, slope = k.slope ?? 0;
  const jit = new Map<string, number[]>();
  const corner = (sg: number[]) => {
    const key = sg.join();
    if (!jit.has(key)) jit.set(key, [0, 1, 2].map(() => (rnd() - 0.5) * 2 * (k.jit ?? 0)));
    return jit.get(key)!;
  };
  // a point on face `ax` of the corner with signs sg: full size on that axis, cut back by the bevel on the others
  const P = (sg: number[], ax: number) => {
    const j = corner(sg);
    return [0, 1, 2].map((i) => sg[i] * (i === ax ? h[i] : h[i] - b) + j[i]);
  };
  const world = (q: number[]) => at(f, k.s + q[0], k.c + q[2], k.y + q[1] + slope * q[0]);
  const normal = (q: number[], face: number[]) => {
    const e = new THREE.Vector3(q[0] / (h[0] * h[0]), q[1] / (h[1] * h[1]), q[2] / (h[2] * h[2])).normalize();
    const l = new THREE.Vector3(...face).normalize().multiplyScalar(1 - round).addScaledVector(e, round).normalize();
    return new THREE.Vector3(f.dx * l.x - f.dz * l.z, l.y, f.dz * l.x + f.dx * l.z);
  };
  const colOf = (q: number[]) => (top && q[1] > h[1] * 0.35 ? top : col);
  const poly = (qs: number[][], face: number[]) => {
    const vs = qs.map(world), ns = qs.map((q) => normal(q, face)), cs = qs.map(colOf);
    const out = new THREE.Vector3(f.dx * face[0] - f.dz * face[2], face[1], f.dz * face[0] + f.dx * face[2]);
    for (let i = 1; i + 1 < vs.length; i++) {
      const nrm = new THREE.Vector3().subVectors(vs[i], vs[0]).cross(new THREE.Vector3().subVectors(vs[i + 1], vs[0]));
      if (nrm.dot(out) >= 0) m.tri(vs[0], vs[i], vs[i + 1], [cs[0], cs[i], cs[i + 1]], [ns[0], ns[i], ns[i + 1]]);
      else m.tri(vs[0], vs[i + 1], vs[i], [cs[0], cs[i + 1], cs[i]], [ns[0], ns[i + 1], ns[i]]);
    }
  };
  const S = [-1, 1];
  for (let ax = 0; ax < 3; ax++) for (const sa of S) {     // the six faces
    const [u, v] = [0, 1, 2].filter((i) => i !== ax), face = [0, 0, 0]; face[ax] = sa;
    const sg = (su: number, sv: number) => { const g = [0, 0, 0]; g[ax] = sa; g[u] = su; g[v] = sv; return g; };
    poly([P(sg(-1, -1), ax), P(sg(1, -1), ax), P(sg(1, 1), ax), P(sg(-1, 1), ax)], face);
  }
  for (let a1 = 0; a1 < 3; a1++) for (let a2 = a1 + 1; a2 < 3; a2++) for (const s1 of S) for (const s2 of S) {   // the twelve edges
    const w = 3 - a1 - a2, face = [0, 0, 0]; face[a1] = s1; face[a2] = s2;
    const sg = (sw: number) => { const g = [0, 0, 0]; g[a1] = s1; g[a2] = s2; g[w] = sw; return g; };
    poly([P(sg(-1), a1), P(sg(1), a1), P(sg(1), a2), P(sg(-1), a2)], face);
  }
  for (const sx of S) for (const sy of S) for (const sz of S) poly([P([sx, sy, sz], 0), P([sx, sy, sz], 1), P([sx, sy, sz], 2)], [sx, sy, sz]);   // the eight corners
}

const tone = (hex: number, rnd: () => number, spread: number, warm = 0) => {
  const c = new THREE.Color(hex), k = 1 + (rnd() - 0.5) * 2 * spread;
  return c.setRGB(Math.min(1, c.r * k * (1 + warm)), Math.min(1, c.g * k), Math.min(1, c.b * k * (1 - warm)));
};

type Parts = { stone: Mesher; wall: Mesher; dressed: Mesher; wood: Mesher; iron: Mesher };
type Post = { x: number; y: number; gA: number; gB: number; kind: string; ang: number; /** Its cap has been knocked off, to the run's left. */ bare?: boolean };

/** The run's meshes: one per material, in scene coordinates. */
export function fenceMesh(run: FenceRun, art: FenceArt): THREE.Group {
  const g = new THREE.Group();
  const parts: Parts = { stone: new Mesher(2.2), wall: new Mesher(4), dressed: new Mesher(4), wood: new Mesher(5, true), iron: new Mesher(4) };
  const rnd = rng(`${run.src ?? ''}:${run.style}:${run.spans.length}`);
  const posts: Post[] = run.posts.map((p) => ({ x: +p[0], y: +p[1], gA: +p[2], gB: +p[3], kind: String(p[4]), ang: +p[5] }));
  const postAt = (x: number, y: number) => posts.find((p) => Math.hypot(p.x - x, p.y - y) < 1e-3);
  const style = STYLES[run.style] ?? STYLES.field;
  const bent = new Set(run.bent), bentAt = (x: number, y: number) => run.spans.filter((s, k) => bent.has(k) && (Math.hypot(s[0] - x, s[1] - y) < 1e-3 || Math.hypot(s[3] - x, s[4] - y) < 1e-3)).length;
  if (bent.size) for (const p of posts) p.bare = bentAt(p.x, p.y) > 1;
  for (const [n, s] of run.spans.entries()) {
    const L = Math.hypot(s[3] - s[0], s[4] - s[1]);
    if (L < 1e-4) continue;
    const f: Frame = { ox: s[0], oz: s[1], dx: (s[3] - s[0]) / L, dz: (s[4] - s[1]) / L };
    // a step is the high side's end (finished like a free end) and the low side's run on under it
    const kindAt = (p: Post | undefined, own: number, other: number) => (!p ? 'end' : p.kind !== 'step' ? p.kind : own > other ? 'step-high' : 'step-low');
    const p0 = postAt(s[0], s[1]), p1 = postAt(s[3], s[4]);
    style.span(parts, f, L, s[2], s[5], kindAt(p0, p0?.gB ?? 0, p0?.gA ?? 0), kindAt(p1, p1?.gA ?? 0, p1?.gB ?? 0), run, rnd, bent.has(n) ? (p1?.bare ? 1 : -1) : 0);
  }
  for (const p of posts) style.post(parts, p, run, rnd);
  for (const gt of run.gates) {
    const x0 = +gt[0], y0 = +gt[1], x1 = +gt[2], y1 = +gt[3], L = Math.hypot(x1 - x0, y1 - y0);
    if (L < 1e-4) continue;
    const f: Frame = { ox: x0, oz: y0, dx: (x1 - x0) / L, dz: (y1 - y0) / L };
    if (run.src === GATE_THAT_TURNS) { g.add(...turningLeaves(f, L, +gt[4], run.hm, +(gt[7] ?? 75), rnd, art)); continue; }
    style.gate(parts, f, L, +gt[4], String(gt[5]), !!gt[6], run, rnd, gt[7] === undefined ? undefined : +gt[7]);
  }
  const mats = fenceMats(art);
  const ground = groundOf(run);
  for (const k of Object.keys(parts) as (keyof Parts)[]) { const mesh = parts[k].build(mats[k], ground); if (mesh) { mesh.name = `fence-${k}`; g.add(mesh); } }
  return g;
}
/** The ground under a run at a point (u), from its nearest span (each span's ground runs straight from end to end). */
function groundOf(run: FenceRun): (x: number, z: number) => number {
  const S = run.spans.length ? run.spans : run.gates.map((g) => [+g[0], +g[1], +g[4], +g[2], +g[3], +g[4]]);
  return (x, z) => {
    let best = Infinity, g = 0;
    for (const s of S) {
      const dx = s[3] - s[0], dz = s[4] - s[1], L2 = dx * dx + dz * dz;
      const t = L2 > 1e-9 ? Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / L2)) : 0;
      const d = Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t);
      if (d < best) { best = d; g = s[2] + (s[5] - s[2]) * t; }
    }
    return Y(g);
  };
}

const MATS = new Map<string, Record<keyof Parts, THREE.Material>>();
/** The parts' materials, one set for every run drawn with the same pictures (so the game's batching merges runs alike). */
function fenceMats(art: FenceArt): Record<keyof Parts, THREE.Material> {
  const key = [art.stone, art.wall, art.dressed, art.wood].map((t) => t?.uuid ?? '-').join('|');
  let m = MATS.get(key);
  if (!m) {
    const mat = (t: THREE.Texture | null, rough: number, metal = 0) => new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: rough, metalness: metal });
    m = { stone: art.stone ?? mat(null, 0.95), wall: art.wall ?? mat(null, 0.9), dressed: art.dressed ?? mat(null, 0.85), wood: mat(art.wood ?? null, 0.85), iron: mat(null, 0.45, 0.55) };
    MATS.set(key, m);
  }
  return m;
}

/** What a style draws: a solid span between two stations, a post or pier at a station, and a gate's leaves in its opening. */
type Style = {
  span(P: Parts, f: Frame, L: number, g0: number, g1: number, k0: string, k1: string, run: FenceRun, rnd: () => number, bent?: number): void;
  post(P: Parts, p: Post, run: FenceRun, rnd: () => number): void;
  gate(P: Parts, f: Frame, L: number, g: number, kind: string, shut: boolean, run: FenceRun, rnd: () => number, swing?: number): void;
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
const GREY = 0xc4c2ba, SAND = 0xd2c4ac, MOSS = 0x6a7242;
/** A field stone's tone: mostly a cool grey, some warmer, each stone its own, darker toward the foot (`low`, 0..1). */
const fieldTone = (rnd: () => number, low = 0) =>
  (rnd() < 0.7 ? tone(GREY, rnd, 0.13) : tone(SAND, rnd, 0.12)).lerp(new THREE.Color(0x6e6c64), rnd() * 0.3 + low * 0.25);
/** Moss, a little different on every stone. */
const moss = (rnd: () => number) => tone(MOSS, rnd, 0.15).lerp(new THREE.Color(0x857f58), rnd() * 0.4);
function fieldSpan(P: Parts, f: Frame, L: number, g0: number, g1: number, k0: string, k1: string, run: FenceRun, rnd: () => number) {
  const F = FENCE.field, t = run.thick, H = run.hm;
  // free ends stop square; anywhere else (a corner, a step, a joint) the wall runs on half its width into its neighbour
  const free = (k: string) => k === 'end' || k === 'gate' || k === 'step-high';
  const ext = (k: string) => (free(k) ? 0 : t * 0.5);
  const sa = -ext(k0), sb = L + ext(k1);
  const gAt = (s: number) => g0 + (g1 - g0) * Math.max(0, Math.min(1, s / L));
  const slope = (Y(g1) - Y(g0)) / L;
  const body = H - F.cap, half = (ym: number) => (t / 2) * (1 - (1 - F.batter) * Math.max(0, Math.min(1, ym / body)));
  // the hearting: a dark core that fills between the face stones
  const ca = -ext(k0) * 0.5, cb = L + ext(k1) * 0.5;   // (stopping short of the stones at a corner, where its end would show)
  block(P.stone, f, { s0: ca, s1: cb, c0: -half(0) * 0.85, c1: half(0) * 0.85, b0: Y(gAt(ca) - 0.15), b1: Y(gAt(cb) - 0.15), t0: Y(gAt(ca) + body), t1: Y(gAt(cb) + body), cT0: -half(body) * 0.85, cT1: half(body) * 0.85 }, tone(0x6a665e, rnd, 0.05));
  const n = Math.max(3, Math.round(body / F.course));
  for (let k = 0; k < n; k++) {
    const y0 = (body * k) / n, y1 = (body * (k + 1)) / n, w = half((y0 + y1) / 2), low = 1 - k / (n - 1);
    const big = k === 0 ? 1.35 : 1, topCourse = k === n - 1;
    const stone = (a: number, b: number, side: number) => fieldStone(P, f, a, b, w, side, y0, y1, gAt, slope, rnd, low, topCourse ? 0.14 : 0.04);
    for (const side of [1, -1]) {
      let s = sa;
      if (k % 2) {   // stagger the joints: the course starts with a part stone
        const first = Math.min(sb, sa + (0.2 + rnd() * 0.25) * M * big);
        stone(sa, first, side); s = first;
      }
      while (s < sb - 1e-3) {
        let e = s + (0.28 + rnd() * 0.34) * M * big;
        if (sb - e < 0.18 * M) e = sb;
        stone(s, Math.min(e, sb), side);
        s = e;
      }
    }
    // through-stones at a free end, across the whole wall, alternating long and short
    for (const [k_, s0, dir] of [[k0, sa, 1], [k1, sb, -1]] as [string, number, number][]) {
      if (!free(k_)) continue;
      const len = (k % 2 ? 0.32 : 0.5) * M, a = dir > 0 ? s0 - 0.03 : s0 - len, b = dir > 0 ? s0 + len : s0 + 0.03, m = (a + b) / 2;
      rounded(P.stone, f, { s: m, c: 0, y: Y(gAt(m) + (y0 + y1) / 2), hs: (b - a) / 2, hy: Y(y1 - y0) / 2 - 0.02, hc: w + 0.09, bev: 0.035 * M, round: 0.25, jit: 0.035 * M, slope }, fieldTone(rnd, low), rnd);
    }
  }
  // the cope: stones set on edge across the top, their crowns rounded, many of them mossy
  const wt = half(body) + 0.03;
  let s = sa;
  while (s < sb - 1e-3) {
    let e = s + (0.1 + rnd() * 0.12) * M;
    if (sb - e < 0.07 * M) e = sb;
    const h = F.cap * (0.7 + rnd() * 0.45), m = (s + e) / 2;
    rounded(P.stone, f, { s: m, c: (rnd() - 0.5) * 0.04 * M, y: Y(gAt(m) + body - 0.03 + h / 2), hs: (e - s) / 2 - 0.006 * M, hy: Y(h) / 2, hc: wt * (0.9 + rnd() * 0.15), bev: 0.03 * M, round: 0.3, jit: 0.04 * M, slope },
      fieldTone(rnd), rnd, rnd() < 0.3 ? moss(rnd) : undefined);
    s = e;
  }
  // moss: soft cushions along the crown, here and there
  for (let m = sa + rnd() * 1.2 * M; m < sb - 0.3 * M; m += (1.4 + rnd() * 2.2) * M) {
    const len = (0.15 + rnd() * 0.3) * M, c = m + len / 2;
    rounded(P.stone, f, { s: c, c: (rnd() - 0.5) * 0.05 * M, y: Y(gAt(c) + body + F.cap * 0.88), hs: len / 2, hy: Y(0.035 + rnd() * 0.025), hc: wt * (0.45 + rnd() * 0.3), bev: 0.08 * M, round: 1, jit: 0.02 * M, slope }, moss(rnd), rnd);
  }
}
/** One face stone of a course: a rounded stone proud of the battered face, sunk into the hearting behind; some mossy. */
function fieldStone(P: Parts, f: Frame, s0: number, s1: number, w: number, side: number, y0: number, y1: number, gAt: (s: number) => number,
  slope: number, rnd: () => number, low: number, mossy: number) {
  if (s1 - s0 < 0.04) return;
  const depth = 0.26 * M, out = w + (0.02 + rnd() * 0.04) * M, gap = (0.012 + rnd() * 0.012) * M, m = (s0 + s1) / 2;
  // flat, split stones: thinner than their course by a varying amount, edges barely eased, corners knocked about
  const hy = Y(y1 - y0) / 2 - Y(0.01 + rnd() * 0.035), hs = (s1 - s0) / 2 - gap;
  rounded(P.stone, f, { s: m + (rnd() - 0.5) * 0.02 * M, c: side * (out - depth / 2), y: Y(gAt(m) + (y0 + y1) / 2 + (rnd() - 0.5) * 0.025), hs, hy, hc: depth / 2,
    bev: Math.min(hs, hy) * (0.12 + rnd() * 0.14), round: 0.2, jit: 0.04 * M, slope }, fieldTone(rnd, low), rnd, rnd() < mossy ? moss(rnd) : undefined);
}
/** A stone gate pier (a field wall's gate): big rounded blocks stacked, a mossy cap stone. */
function fieldPier(P: Parts, p: Post, run: FenceRun, rnd: () => number) {
  const f: Frame = { ox: p.x, oz: p.y, dx: Math.cos(p.ang), dz: Math.sin(p.ang) };
  const h = FENCE.field.pier * M, g = Math.max(p.gA, p.gB), lo = Math.min(p.gA, p.gB) - 0.1, top = g + run.hm + 0.3;
  let y = lo, k = 0;
  while (y < top - 0.05) {
    const y1 = Math.min(top, y + 0.3 + rnd() * 0.12), j = (rnd() - 0.5) * 0.03 * M;
    rounded(P.stone, f, { s: j, c: (k % 2 ? 1 : -1) * 0.01 * M, y: Y((y + y1) / 2), hs: h + 0.02 * M, hy: Y(y1 - y) / 2 - 0.015, hc: h + 0.015 * M, bev: 0.035 * M, round: 0.2, jit: 0.03 * M },
      fieldTone(rnd, Math.max(0, 1 - (y - lo) / (top - lo))), rnd);
    y = y1; k++;
  }
  rounded(P.stone, f, { s: 0, c: 0, y: Y(top + 0.07), hs: h + 0.07 * M, hy: Y(0.08), hc: h + 0.07 * M, bev: 0.03 * M, round: 0.25, jit: 0.025 * M }, fieldTone(rnd), rnd, moss(rnd));
}
/** A wooden bar gate: two stiles, five bars, a diagonal brace, hung on its pier. */
function barGate(P: Parts, f: Frame, L: number, g: number, shut: boolean, rnd: () => number, h = 1.1) {
  const lf = leafFrame(f, 0.05 * M, false, shut), w = L - 0.1 * M, wood = () => tone(0xd2c6b2, rnd, 0.1);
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
const LIME = 0xf8f2ea, DRESS = 0xf0ebe0;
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
/**
 * A gate lodge's low wall: the garden wall's parts at its own sizes, and on each face of every span between piers a
 * sunk panel, a dressed frame round a darker field, so the wall reads as bays rather than a plain box.
 */
function gatewallSpan(P: Parts, f: Frame, L: number, g0: number, g1: number, k0: string, k1: string, run: FenceRun, rnd: () => number) {
  const G_ = FENCE.gatewall, t = run.thick / 2, H = run.hm, pier = G_.pier * M;
  const a0 = stop(k0, pier), b0 = L - stop(k1, pier), g = Math.max(g0, g1), top = g + H;
  if (b0 - a0 < 1e-3) return;
  block(P.dressed, f, { s0: a0, s1: b0, c0: -t - 0.05 * M, c1: t + 0.05 * M, b0: Y(Math.min(g0, g1) - 0.2), b1: Y(Math.min(g0, g1) - 0.2), t0: Y(g + G_.plinth), t1: Y(g + G_.plinth), cT0: -t - 0.03 * M, cT1: t + 0.03 * M }, tone(DRESS, rnd, 0.04));
  block(P.wall, f, { s0: a0, s1: b0, c0: -t, c1: t, b0: Y(g), b1: Y(g), t0: Y(top - G_.coping + 0.02), t1: Y(top - G_.coping + 0.02) }, tone(LIME, rnd, 0.04, 0.03));
  const ov = t + 0.09 * M, ya = top - G_.coping, yb = ya + 0.1;
  block(P.dressed, f, { s0: a0 - 0.04 * M, s1: b0 + 0.04 * M, c0: -ov, c1: ov, b0: Y(ya), b1: Y(ya), t0: Y(yb), t1: Y(yb) }, tone(DRESS, rnd, 0.04));
  block(P.dressed, f, { s0: a0, s1: b0, c0: -ov + 0.03 * M, c1: ov - 0.03 * M, b0: Y(yb), b1: Y(yb), t0: Y(top), t1: Y(top), cT0: -0.02 * M, cT1: 0.02 * M }, tone(DRESS, rnd, 0.04));
  // the panel: four frame strips standing proud of the face, the field between them a shade darker
  const m = G_.panel * M, s0 = a0 + m, s1 = b0 - m, y0 = g + G_.plinth + 0.12, y1 = ya - 0.1, fr = 0.07 * M;
  if (s1 - s0 < 0.3 * M || y1 - y0 < 0.3) return;
  for (const side of [-1, 1]) {
    const c0 = side > 0 ? t : -t - 0.03 * M, c1 = side > 0 ? t + 0.03 * M : -t, frame = tone(DRESS, rnd, 0.03, 0.02);
    const strip = (a: number, b: number, lo: number, hi: number) => block(P.dressed, f, { s0: a, s1: b, c0, c1, b0: Y(lo), b1: Y(lo), t0: Y(hi), t1: Y(hi) }, frame);
    strip(s0, s1, y0, y0 + fr / M); strip(s0, s1, y1 - fr / M, y1); strip(s0, s0 + fr, y0, y1); strip(s1 - fr, s1, y0, y1);
    const fc0 = side > 0 ? t : -t - 0.012 * M, fc1 = side > 0 ? t + 0.012 * M : -t;
    block(P.wall, f, { s0: s0 + fr, s1: s1 - fr, c0: fc0, c1: fc1, b0: Y(y0 + fr / M), b1: Y(y0 + fr / M), t0: Y(y1 - fr / M), t1: Y(y1 - fr / M) }, tone(0xdccdb6, rnd, 0.03));   // the field, a shade under the limestone
  }
}
/**
 * A yard's low wall: one plain face either side and a broad coping laid in stones, every bend mitred along its bisector
 * (the posts' angles), so a wall round a circle reads as one curve. A pier stands only at a free end or a gate.
 */
function ringwallSpan(P: Parts, f: Frame, L: number, g0: number, g1: number, k0: string, k1: string, run: FenceRun, rnd: () => number) {
  const R = FENCE.ringwall, t = run.thick / 2, g = Math.max(g0, g1), top = g + run.hm, piered = (k: string) => k === 'end' || k === 'gate';
  const s0 = piered(k0) ? R.pier * M * 0.9 : 0, s1 = L - (piered(k1) ? R.pier * M * 0.9 : 0);
  if (s1 - s0 < 1e-3) return;
  // how an end is cut: along the bisector of the bend there
  const cut = (s: number, k: string) => {
    if (piered(k)) return 0;
    const x = f.ox + f.dx * s, z = f.oz + f.dz * s, p = run.posts.find((q) => Math.hypot(+q[0] - x, +q[1] - z) < 1e-3);
    return p ? -Math.tan(+p[5] - Math.atan2(f.dz, f.dx)) : 0;
  };
  const m0 = cut(0, k0), m1 = cut(L, k1), ya = top - R.coping, ov = t + R.over * M, bev = R.bevel * M;
  block(P.wall, f, { s0, s1, c0: -t, c1: t, b0: Y(Math.min(g0, g1) - 0.2), b1: Y(Math.min(g0, g1) - 0.2), t0: Y(ya + 0.02), t1: Y(ya + 0.02), m0, m1 }, tone(LIME, rnd, 0.02, 0.01));
  const n = Math.max(1, Math.round((s1 - s0) / (R.stone * M))), at_ = (k: number) => s0 + ((s1 - s0) * k) / n, gap = R.joint * M / 2;
  for (let k = 0; k < n; k++) {
    // (the stones between turn from one end's cut to the other's)
    const a = at_(k), b = at_(k + 1), ma = m0 + ((m1 - m0) * k) / n, mb = m0 + ((m1 - m0) * (k + 1)) / n, col = tone(DRESS, rnd, 0.06, 0.02);
    const st = { s0: a + gap, s1: b - gap, m0: ma, m1: mb };
    block(P.dressed, f, { ...st, c0: -ov, c1: ov, b0: Y(ya), b1: Y(ya), t0: Y(top) - bev, t1: Y(top) - bev }, col);
    block(P.dressed, f, { ...st, c0: -ov, c1: ov, b0: Y(top) - bev, b1: Y(top) - bev, t0: Y(top), t1: Y(top), cT0: -ov + bev, cT1: ov - bev }, col);
  }
}
/** A square pier: a plinth, the shaft, a cap with a shallow pyramid, a ball on gate and end piers. */
function pier(P: Parts, p: Post, half: number, above: number, rnd: () => number, run: FenceRun, ballR: number) {
  if (!drawn(p.kind)) return;
  const f: Frame = { ox: p.x, oz: p.y, dx: Math.cos(p.ang), dz: Math.sin(p.ang) };
  const g = Math.max(p.gA, p.gB), lo = Math.min(p.gA, p.gB) - 0.2, top = g + run.hm + above;
  soft(P.dressed, f, 0, 0, half + 0.05 * M, half + 0.05 * M, Y(lo), Y(g + 0.5), tone(DRESS, rnd, 0.04));
  soft(P.dressed, f, 0, 0, half, half, Y(g + 0.5), Y(top - 0.16), tone(DRESS, rnd, 0.05, 0.02));
  // (a cap knocked off lies on the ground, tipped onto its edge)
  const cap = p.bare ? new Mesher(4) : P.dressed;
  soft(cap, f, 0, 0, half + 0.07 * M, half + 0.07 * M, Y(top - 0.16), Y(top), tone(DRESS, rnd, 0.04), 0.035 * M);
  point(cap, f, 0, 0, half + 0.03 * M, half + 0.03 * M, Y(top), Y(top + 0.16), tone(DRESS, rnd, 0.04));
  if (p.bare) {
    const m = new THREE.Matrix4().makeTranslation(at(f, -0.9, 2.6, Y(g) + half * 0.75)).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.95, 0.5, 0.15))).multiply(new THREE.Matrix4().makeTranslation(-p.x, -Y(top - 0.05), -p.y));
    const v = new THREE.Vector3(), turn = new THREE.Matrix3().setFromMatrix4(m), Q = P.dressed;
    for (let i = 0; i < cap.p.length; i += 3) { Q.p.push(...v.fromArray(cap.p, i).applyMatrix4(m).toArray()); Q.n.push(...v.fromArray(cap.n, i).applyMatrix3(turn).toArray()); }
    Q.c.push(...cap.c); Q.uv.push(...cap.uv);
  }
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

// ---- the grand gate: a road's open gate between two lodges ----
const BLUE_IRON = 0x1c2434, GOLD = 0xd8a43a;
/**
 * One prism in a leaf's plane: a bar from (s0, y0) to (s1, y1) (u), `hw` either side of its line in the plane and `ht`
 * either side of the plane (c), so a bar can run at any slant (a star's ray, a scroll's chord).
 */
function bar(m: Mesher, f: Frame, s0: number, y0: number, s1: number, y1: number, hw: number, ht: number, col: THREE.Color) {
  const ds = s1 - s0, dy = y1 - y0, l = Math.hypot(ds, dy) || 1, ns = (-dy / l) * hw, ny = (ds / l) * hw;
  const v = [
    at(f, s0 - ns, -ht, y0 - ny), at(f, s1 - ns, -ht, y1 - ny), at(f, s1 - ns, ht, y1 - ny), at(f, s0 - ns, ht, y0 - ny),
    at(f, s0 + ns, -ht, y0 + ny), at(f, s1 + ns, -ht, y1 + ny), at(f, s1 + ns, ht, y1 + ny), at(f, s0 + ns, ht, y0 + ny),
  ];
  const mid = v.reduce((a, b) => a.clone().add(b), new THREE.Vector3()).multiplyScalar(1 / 8);
  for (const q of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) {
    const [a, b, c, d] = q.map((i) => v[i]);
    const n = new THREE.Vector3().subVectors(c, a).cross(new THREE.Vector3().subVectors(d, b));
    const centre = new THREE.Vector3().add(a).add(b).add(c).add(d).multiplyScalar(0.25);
    if (n.dot(centre.sub(mid)) >= 0) { m.tri(a, b, c, col); m.tri(a, c, d, col); } else { m.tri(a, c, b, col); m.tri(a, d, c, col); }
  }
}
/** A ring of `n` chords round (s, y), radius r (u), from angle a0 to a1 (radians; a whole ring by default). */
function ring(m: Mesher, f: Frame, s: number, y: number, r: number, hw: number, ht: number, col: THREE.Color, a0 = 0, a1 = Math.PI * 2, n = 14) {
  for (let k = 0; k < n; k++) {
    const p = a0 + ((a1 - a0) * k) / n, q = a0 + ((a1 - a0) * (k + 1)) / n;
    bar(m, f, s + Math.cos(p) * r, y + Math.sin(p) * r, s + Math.cos(q) * r, y + Math.sin(q) * r, hw, ht, col);
  }
}
/**
 * One leaf of a grand gate, hinged at s = 0 of `lf`, `w` u wide, `h` metres tall at its hinge and falling to 0.8 of
 * that at its free end: a blue-black frame; short dog bars at its foot; a solid band a third of its height, its star
 * roundel at a wizard's chest, gilt scrolls either side on a plate; close bars above to the top rail, every one with a
 * gilt spear head over a gilt collar, and a crescent among them. All geometry, no picture: a few hundred small prisms a
 * leaf, one mesh with the run's other iron.
 */
function grandLeaf(P: Parts, lf: Frame, w: number, g: number, h: number, rnd: () => number) {
  const iron = tone(BLUE_IRON, rnd, 0.06), gold = tone(GOLD, rnd, 0.05), t = 0.026 * M;
  const top = (s: number) => g + h - h * 0.2 * (s / w);           // metres: the top rail's height along the leaf
  const band = h / 3, b0 = Math.max(0.45, 1.3 - band / 2), b1 = b0 + band;   // the band (m over g), its middle at 1.3 m
  // stiles, rails
  upright(P.iron, lf, 0.06 * M, 0, 0.06 * M, t * 1.4, Y(g + 0.03), Y(g + h + 0.1), iron);
  point(P.iron, lf, 0.06 * M, 0, 0.09 * M, 0.09 * M, Y(g + h + 0.1), Y(g + h + 0.4), gold);
  upright(P.iron, lf, w - 0.05 * M, 0, 0.05 * M, t * 1.2, Y(g + 0.03), Y(top(w) + 0.04), iron);
  ball(P.iron, lf, w - 0.05 * M, 0, Y(top(w) + 0.04) + 0.08 * M, 0.08 * M, gold);
  bar(P.iron, lf, 0, Y(g + 0.12), w, Y(g + 0.12), 0.045 * M, t, iron);
  bar(P.iron, lf, 0, Y(g + b0), w, Y(g + b0), 0.045 * M, t, iron);
  bar(P.iron, lf, 0, Y(g + b1), w, Y(g + b1), 0.045 * M, t, iron);
  bar(P.iron, lf, 0, Y(top(0)), w, Y(top(w)), 0.05 * M, t, iron);
  bar(P.iron, lf, 0, Y(top(0) - 0.12), w, Y(top(w) - 0.12), 0.025 * M, t * 1.1, gold);   // the gilt collar under the heads
  // dog bars at the foot, close bars above the band, each with a spear head
  const dn = Math.max(4, Math.round(w / (0.07 * M)));
  for (let k = 1; k < dn; k++) upright(P.iron, lf, (w * k) / dn, 0, 0.014 * M, t * 0.8, Y(g + 0.12), Y(g + b0), iron);
  const n = Math.max(4, Math.round(w / (0.095 * M)));
  for (let k = 1; k < n; k++) {
    const s = (w * k) / n, y1 = top(s);
    upright(P.iron, lf, s, 0, 0.02 * M, t * 0.8, Y(g + b1), Y(y1 + 0.02), iron);
    point(P.iron, lf, s, 0, 0.055 * M, 0.035 * M, Y(y1 + 0.02), Y(y1 + 0.3), gold);
  }
  // the band: a plate, a gilt star roundel in the middle, C-scrolls in rows either side
  const yb = Y(g + (b0 + b1) / 2), Bu = Y(band), hw = 0.02 * M, sc = w / 2, R = Math.min(Bu * 0.44, w * 0.26);
  block(P.iron, lf, { s0: 0.1 * M, s1: w - 0.08 * M, c0: -t * 0.35, c1: t * 0.35, b0: Y(g + b0), b1: Y(g + b0), t0: Y(g + b1), t1: Y(g + b1) }, tone(BLUE_IRON, rnd, 0.04, 0.04));
  ring(P.iron, lf, sc, yb, R * 1.02, hw * 1.2, t, gold, 0, Math.PI * 2, 20);
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 + Math.PI / 2, r = k % 2 ? R * 0.6 : R * 0.95;
    for (const [l, q] of [[1, 0.35], [0.7, 0.75], [0.4, 1.3]]) {          // a stepped taper, broad at the heart
      bar(P.iron, lf, sc, yb, sc + Math.cos(a) * r * l, yb + Math.sin(a) * r * l, hw * q * (k % 2 ? 1.6 : 2.4), t * 1.2, gold);
    }
  }
  ball(P.iron, lf, sc, 0, yb, 0.07 * M, gold);
  const gap = R * 1.12;
  for (const [lo, hi, dir] of [[0.12 * M, sc - gap, -1], [sc + gap, w - 0.1 * M, 1]] as const) {
    if (hi - lo < 0.1 * M) continue;
    const n = Math.max(1, Math.floor((hi - lo) / (2.1 * Bu * 0.2))), rs = Math.min(Bu * 0.2, (hi - lo) / (2.1 * n));
    for (let k = 0; k < n; k++) {
      const x = lo + (hi - lo) * (k + 0.5) / n;
      const rows = Math.max(2, Math.floor((Bu * 0.92) / (2.1 * rs)));
      for (let j = 0; j < rows; j++) {
        const y = yb + (j - (rows - 1) / 2) * 2.1 * rs, open = (dir > 0 ? 0 : Math.PI) + ((j + k) % 2 ? Math.PI : 0);   // the Cs alternate, as in a scroll panel
        ring(P.iron, lf, x, y, rs, hw, t * 0.7, gold, open + 0.45, open + Math.PI * 2 - 0.45, 12);
        ring(P.iron, lf, x, y, rs * 0.42, hw, t * 0.7, gold, open + 0.6, open + Math.PI * 1.6, 7);
      }
    }
  }
  const ym = Y(g + b1) + (Y(top(sc)) - Y(g + b1)) * 0.45, rm = Math.min(Bu * 0.16, (Y(top(sc)) - Y(g + b1)) * 0.3);
  if (rm > 0.05 * M) ring(P.iron, lf, sc, ym, rm, hw * 1.6, t, gold, Math.PI * 0.35, Math.PI * 1.65, 10);
}
/** The run whose grand leaves turn (the academy's main gate). */
const GATE_THAT_TURNS = 'court.gate-main-leaves';
/** Its two leaves as last built, the run's start first: each hung at its hinge, `shut` its turn (rad) when shut and `swing` how much further it turns to stand open. */
export const TURNING_LEAVES: { leaf: THREE.Group; shut: number; swing: number }[] = [];
/** Turn leaf k to `open` (0 shut, 1 all the way). */
export function turnLeaf(k: number, open: number): void {
  const l = TURNING_LEAVES[k];
  if (!l || l.leaf.rotation.y === l.shut + l.swing * open) return;
  l.leaf.rotation.y = l.shut + l.swing * open;
  l.leaf.updateMatrix(); l.leaf.updateMatrixWorld(true);   // (the kit is frozen once batched)
}
/** The grand gate as two groups that turn, standing open. Named `spin…`, so that they are left out of the batches. */
function turningLeaves(f: Frame, L: number, g: number, h: number, swing: number, rnd: () => number, art: FenceArt): THREE.Group[] {
  const e = at(f, L, 0, 0), a = THREE.MathUtils.degToRad(swing), mats = fenceMats(art);
  TURNING_LEAVES.length = 0;
  return [[f.ox, f.oz, f.dx, f.dz, 1], [e.x, e.z, -f.dx, -f.dz, -1]].map(([x, z, dx, dz, side]) => {
    const P: Parts = { stone: new Mesher(2.2), wall: new Mesher(4), dressed: new Mesher(4), wood: new Mesher(5, true), iron: new Mesher(4) };
    grandLeaf(P, { ox: 0, oz: 0, dx: 1, dz: 0 }, L / 2 - 0.05, g, h, rnd);
    const leaf = new THREE.Group(), iron = P.iron.build(mats.iron, () => Y(g));
    leaf.name = 'spin-leaf';
    if (iron) { iron.name = 'fence-iron'; leaf.add(iron); }
    leaf.position.set(x, 0, z);
    const l = { leaf, shut: -Math.atan2(dz, dx), swing: -side * a };
    leaf.rotation.y = l.shut + l.swing;
    TURNING_LEAVES.push(l);
    return leaf;
  });
}

/**
 * A grand gate: two leaves, each half the opening, hinged at its edges and swung `swing` degrees (as SWING turns: the
 * leaf at the far edge turns the other way, so both stand on the same side), or shut across it.
 */
function grandGate(P: Parts, f: Frame, L: number, g: number, h: number, shut: boolean, swing: number, rnd: () => number) {
  const w = L / 2 - 0.05, a = THREE.MathUtils.degToRad(swing);
  const left: Frame = { ox: f.ox, oz: f.oz, dx: f.dx, dz: f.dz }, e = at(f, L, 0, 0);
  const right: Frame = { ox: e.x, oz: e.z, dx: -f.dx, dz: -f.dz };
  grandLeaf(P, shut ? left : turned(left, a), w, g, h, rnd);
  grandLeaf(P, shut ? right : turned(right, -a), w, g, h, rnd);
}

// ---- the paling ----
const WOOD = 0xe0d6c6;   // weathered timber, over the deck's grain greyed (kit-render fenceArt)   // weathered timber: the deck's paint greyed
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
  const top = Math.max(p.gA, p.gB) + run.hm + (p.kind === 'gate' ? 0.2 : 0.1), col = tone(0xc9bca8, rnd, 0.08);
  soft(P.wood, f, 0, -0.03 * M, h, h, Y(Math.min(p.gA, p.gB) - 0.1), Y(top - 0.08), col, 0.018 * M);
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

// ---- the stakes: what goblins put up ----
const BARK = 0x9a7c62, DARK_BARK = 0x8f7360, CUT = 0xe6bf86, ROPE = 0xc9ab74, BRIGHT = 2.6;   // (fresh wood and rope, over a timber picture that is dark)
/** A round trunk from a to b in `sides` faces, `ra` thick at a and `rb` at b, both ends closed. */
function trunk(m: Mesher, a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, col: THREE.Color, end = col, sides = 6) {
  const d = new THREE.Vector3().subVectors(b, a).normalize(), u = new THREE.Vector3(0, 0, 1).cross(d);
  if (u.lengthSq() < 1e-3) u.set(1, 0, 0).cross(d);
  u.normalize();
  const w = new THREE.Vector3().crossVectors(d, u), out = Array.from({ length: sides }, (_, k) => u.clone().multiplyScalar(Math.cos((k * Math.PI * 2) / sides)).addScaledVector(w, Math.sin((k * Math.PI * 2) / sides)));
  for (let k = 0; k < sides; k++) {
    const n = (k + 1) % sides, p = (o: THREE.Vector3, q: number, r: number) => o.clone().addScaledVector(out[q], r), ns = [out[k], out[n], out[n]], ns2 = [out[k], out[n], out[k]];
    m.tri(p(a, k, ra), p(a, n, ra), p(b, n, rb), col, ns, d);
    if (rb > 0.001) { m.tri(p(a, k, ra), p(b, n, rb), p(b, k, rb), col, ns2, d); m.tri(b, p(b, k, rb), p(b, n, rb), end); }
    m.tri(a, p(a, n, ra), p(a, k, ra), end);
  }
}
/** A trunk driven into the ground at s, c, cut to a point: `h` high (m), leaning by `ls` along the run and `lc` across it. */
function stake(P: Parts, f: Frame, s: number, c: number, g: number, h: number, r: number, ls: number, lc: number, rnd: () => number) {
  const tip = FENCE.stakes.tip * (0.7 + rnd() * 0.7), up = (y: number) => at(f, s + ls * y * M, c + lc * y * M, Y(g + y));
  const bark = tone(DARK_BARK, rnd, 0.22, 0.03), cut = tone(CUT, rnd, 0.12, 0.03).multiplyScalar(BRIGHT);
  trunk(P.wood, up(-0.15), up(h - tip), r * M, r * 0.86 * M, bark);
  trunk(P.wood, up(h - tip), up(h).add(new THREE.Vector3((rnd() - 0.5) * r * M, 0, (rnd() - 0.5) * r * M)), r * 0.86 * M, 0, cut);
}
function stakesSpan(P: Parts, f: Frame, L: number, g0: number, g1: number, k0: string, k1: string, run: FenceRun, rnd: () => number) {
  const S = FENCE.stakes, H = run.hm, gs = (s: number) => g0 + (g1 - g0) * (s / L), a = stop(k0, 0.16 * M), b = L - stop(k1, 0.16 * M);
  if (b - a < 0.05) return;
  // (past a post, but not into a gate or a house)
  const over = (k: string, half: number): number => (k === 'gate' || !drawn(k) ? half : -0.15 - rnd() * 0.3);
  // the poles that hold it, each tied on wherever it reached
  for (const y of [0.42 + rnd() * 0.15, H * 0.62 + rnd() * 0.15]) {
    const e = (s: number) => at(f, s, 0.13 * M, Y(gs(Math.min(L, Math.max(0, s))) + y + (rnd() - 0.5) * 0.3));
    trunk(P.wood, e(over(k0, a)), e(L - over(k1, L - b)), 0.06 * M, 0.045 * M, tone(BARK, rnd, 0.16, 0.04), tone(CUT, rnd, 0.1).multiplyScalar(BRIGHT));
  }
  const n = Math.max(1, Math.round((b - a) / (S.every * M))), hole = n > 2 && rnd() < 0.4 ? 1 + Math.floor(rnd() * (n - 2)) : -1;
  for (let k = 0; k < n; k++) {
    const s = a + ((k + 0.5 + (rnd() - 0.5) * 0.4) * (b - a)) / n, r = S.thick * (0.72 + rnd() * 0.6);
    // (one broke, or was never there)
    stake(P, f, s, (rnd() - 0.5) * 0.06 * M, gs(s), k === hole ? 0.5 + rnd() * 0.2 : H * (0.72 + rnd() * 0.42), r, (rnd() - 0.5) * 2 * S.lean, (rnd() - 0.6) * S.lean, rnd);
  }
  // boards nailed over the hole, from whatever cart they came off
  if (hole >= 0) for (let k = 0; k < 2; k++) {
    const s = a + ((hole + 0.5) * (b - a)) / n, w = Math.min((b - a) / 2, (0.45 + rnd() * 0.2) * M), y = 0.62 + k * 0.34, q = (rnd() - 0.5) * 0.36, hh = 0.2;
    block(P.wood, f, { s0: Math.max(a, s - w), s1: Math.min(b, s + w), c0: -0.2 * M, c1: -0.15 * M, b0: Y(gs(s) + y - q / 2), b1: Y(gs(s) + y + q / 2), t0: Y(gs(s) + y - q / 2 + hh), t1: Y(gs(s) + y + q / 2 + hh) }, tone(0xb08a5e, rnd, 0.16, 0.04));
  }
}
function stakesPost(P: Parts, p: Post, run: FenceRun, rnd: () => number) {
  if (!drawn(p.kind)) return;
  const f: Frame = { ox: p.x, oz: p.y, dx: Math.cos(p.ang), dz: Math.sin(p.ang) }, g = Math.min(p.gA, p.gB), r = 0.15 + rnd() * 0.03, ls = (rnd() - 0.5) * 0.12, lc = (rnd() - 0.5) * 0.1;
  stake(P, f, 0, 0, g, Math.max(p.gA, p.gB) - g + run.hm * (1.05 + rnd() * 0.25), r, ls, lc, rnd);
  // rope round it where the poles meet
  for (const y of [0.5, run.hm * 0.68]) for (let k = 0; k < 2; k++) {
    const h = y + k * 0.085, e = (q: number) => at(f, ls * q * M, lc * q * M, Y(g + q));
    trunk(P.wood, e(h), e(h + 0.07), (r + 0.02 + rnd() * 0.012) * M, (r + 0.012) * M, tone(ROPE, rnd, 0.12, 0.02).multiplyScalar(BRIGHT));
  }
}

// ---- the rail fence: what a village puts round its fields, whole logs let through thick posts ----
const LOG = 0xe0bb84, RING = 0xb98350;
/** A log's cut face, a hair proud of its end at c: pale wood with one darker ring in it. */
function cutFace(m: Mesher, c: THREE.Vector3, d: THREE.Vector3, r: number, rnd: () => number, sides = 6) {
  const pale = tone(CUT, rnd, 0.08, 0.02).multiplyScalar(BRIGHT), ring = tone(RING, rnd, 0.08, 0.02).multiplyScalar(BRIGHT);
  for (const [k, col, out] of [[1, pale, 0.004], [0.62, ring, 0.008], [0.46, pale, 0.012]] as const) trunk(m, c, c.clone().addScaledVector(d, out * M), r * k, r * k, col, col, sides);
}
/** One log along a bent line, thinning from `ra` to `rb`: its rings are shared between stretches and its grain runs from end to end, so no joint shows. Its ends are left open for a cutFace. */
function bentLog(m: Mesher, line: THREE.Vector3[], ra: number, rb: number, col: THREE.Color) {
  const last = line.length - 1, d = new THREE.Vector3().subVectors(line[last], line[0]).normalize(), u = new THREE.Vector3(0, 1, 0).cross(d).normalize(), w = new THREE.Vector3().crossVectors(d, u);
  const out = Array.from({ length: 6 }, (_, k) => u.clone().multiplyScalar(Math.cos((k * Math.PI) / 3)).addScaledVector(w, Math.sin((k * Math.PI) / 3)));
  const p = (q: number, k: number) => line[q].clone().addScaledVector(out[k], ra + ((rb - ra) * q) / last);
  for (let q = 0; q < last; q++) for (let k = 0; k < 6; k++) {
    const n = (k + 1) % 6;
    m.tri(p(q, k), p(q, n), p(q + 1, n), col, [out[k], out[n], out[n]], d);
    m.tri(p(q, k), p(q + 1, n), p(q + 1, k), col, [out[k], out[n], out[k]], d);
  }
}
function railSpan(P: Parts, f: Frame, L: number, g0: number, g1: number, k0: string, k1: string, run: FenceRun, rnd: () => number) {
  const R = FENCE.rail, H = run.hm, gs = (s: number) => g0 + (g1 - g0) * (s / L);
  // (through a post and out the other side, but flush with a gate's post or a house, and not into the bank of a step)
  const over = (k: string) => (k === 'gate' || k === 'step-low' || !drawn(k) ? 0 : (R.post + R.poke * (0.6 + rnd() * 0.7)) * M);
  for (const [n, y] of [H * 0.4, H * 0.76].entries()) {
    // the rails of two bays pass each other inside the post, one a little above the other
    const a = -over(k0), b = L + over(k1), c = (n ? -1 : 1) * 0.012 * M, up = 0.045 * (rnd() - 0.5), sag = 0.03 + rnd() * 0.04, bow = (rnd() - 0.5) * 0.07 * M, r = R.rail * (0.88 + rnd() * 0.3);
    const p = (t: number) => { const s = a + (b - a) * t, w = 4 * t * (1 - t); return at(f, s, c + bow * w, Y(gs(Math.min(L, Math.max(0, s))) + y + up * (1 - 2 * t) * 2 - sag * w)); };
    const col = tone(LOG, rnd, 0.14, 0.03).multiplyScalar(1.6), line = [0, 0.2, 0.4, 0.6, 0.8, 1].map(p);
    bentLog(P.wood, line, r * M * 1.05, r * M * 0.92, col);
    for (const [e, q, k] of [[line[0], line[1], 1.05], [line[5], line[4], 0.92]] as const) cutFace(P.wood, e, new THREE.Vector3().subVectors(e, q).normalize(), r * M * k, rnd);
  }
}
function railPost(P: Parts, p: Post, run: FenceRun, rnd: () => number) {
  if (!drawn(p.kind)) return;
  const f: Frame = { ox: p.x, oz: p.y, dx: Math.cos(p.ang), dz: Math.sin(p.ang) }, R = FENCE.rail, big = p.kind === 'gate' || p.kind === 'corner' || p.kind === 'end';
  const r = R.post * (big ? 1.15 : 1) * (0.92 + rnd() * 0.18), h = Math.max(p.gA, p.gB) + run.hm * (big ? 1.08 : 1) + (rnd() - 0.5) * 0.12, g = Math.min(p.gA, p.gB);
  const ls = big ? 0 : (rnd() - 0.5) * 2 * R.lean, lc = big ? 0 : (rnd() - 0.5) * 2 * R.lean, e = (y: number) => at(f, ls * (y - g) * M, lc * (y - g) * M, Y(y));
  const col = tone(LOG, rnd, 0.12, 0.03).multiplyScalar(1.6), top = e(h);
  trunk(P.wood, e(g - 0.15), e(h - 0.035), r * M * 1.06, r * M, col, col, 8);
  trunk(P.wood, e(h - 0.035), top, r * M, r * M * 0.86, tone(CUT, rnd, 0.08, 0.02).multiplyScalar(BRIGHT * 0.8), undefined, 8);   // (the edge the axe took off)
  cutFace(P.wood, top, new THREE.Vector3().subVectors(top, e(g)).normalize(), r * M * 0.86, rnd, 8);
}

// ---- the railing: a stone plinth, iron bars with spear heads, stone piers ----
/** A square bar from a to b, half its thickness r. */
function rod(m: Mesher, a: THREE.Vector3, b: THREE.Vector3, r: number, col: THREE.Color, tip = 1) {
  const d = new THREE.Vector3().subVectors(b, a).normalize(), u = new THREE.Vector3(0, 1, 0).cross(d);
  if (u.lengthSq() < 1e-4) u.set(1, 0, 0);
  u.normalize();
  const w = new THREE.Vector3().crossVectors(d, u);
  const ring = (o: THREE.Vector3, k: number) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([p, q]) => o.clone().addScaledVector(u, p * k).addScaledVector(w, q * k));
  const A = ring(a, r), B = ring(b, r * tip);
  for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; m.tri(A[k], A[n], B[n], col); m.tri(A[k], B[n], B[k], col); }
}
/**
 * A railing's iron after small climbers have pulled it down (span s from ia to ib): it still hangs from the pier at one end (`free` 1: the
 * s end is free, -1: the start) and leans over the wall more and more toward the other, where its spears touch the grass.
 */
const LEAN = 1.95;   // rad at the free end
function bentIron(P: Parts, f: Frame, ia: number, ib: number, wall: number, top: number, t: number, free: number, rnd: () => number) {
  const iron = new THREE.Color(0x2b2d31), r = 0.018 * M, n = Math.max(4, Math.round((ib - ia) / (FENCE.railing.bar * M)));
  // where the iron h u over the wall has gone, at s
  const gone = (s: number, h: number, more = 0) => {
    const u = free > 0 ? (s - ia) / (ib - ia) : (ib - s) / (ib - ia), k = Math.min(1, Math.max(0, (u - 0.04) / 0.7)), a = LEAN * k * k * (3 - 2 * k) + more;
    return at(f, s - free * h * 0.22 * k, (t + 0.05) * k + h * Math.sin(a), Y(wall) + Math.max(-Y(wall) + 0.06, h * Math.cos(a)));
  };
  for (const h of [Y(0.105), Y(top - wall - 0.175)]) for (let k = 0; k < n; k++) rod(P.iron, gone(ia + ((ib - ia) * k) / n, h), gone(ia + ((ib - ia) * (k + 1)) / n, h), 0.028 * M, iron);
  for (let k = 0; k < n; k++) {
    const s = ia + ((k + 0.5) * (ib - ia)) / n, more = (rnd() - 0.5) * 0.24 * Math.min(1, 3 * (free > 0 ? k : n - 1 - k) / n), h = Y(top - wall - 0.04);
    const a = gone(s, 0, more), b = gone(s + (rnd() - 0.5) * 0.1, h, more), d = new THREE.Vector3().subVectors(b, a).normalize();
    rod(P.iron, a, b, r, iron); rod(P.iron, b, b.clone().addScaledVector(d, 0.14 * M), r * 2, iron, 0.05);
  }
}
function railingSpan(P: Parts, f: Frame, L: number, g0: number, g1: number, k0: string, k1: string, run: FenceRun, rnd: () => number, bent = 0) {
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
    if (bent) { bentIron(P, f, ia, ib, pt, base + H, t, bent, rnd); continue; }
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
  stakes: { span: stakesSpan, post: stakesPost, gate: (P, f, L, g, _k, shut, run, rnd) => palingGate(P, f, L, g, shut, run, rnd) },
  rail: { span: railSpan, post: railPost, gate: (P, f, L, g, _k, shut, _run, rnd) => { const h = FENCE.rail.post * M * 1.2, f2: Frame = { ...f, ox: f.ox + f.dx * h, oz: f.oz + f.dz * h }; barGate(P, f2, L - 2 * h, g, shut, rnd); } },
  railing: {
    span: railingSpan,
    post: (P, p, run, rnd) => pier(P, p, FENCE.railing.pier * M, 0.25, rnd, run, 0.17 * M),
    gate: (P, f, L, g, _k, shut, run, rnd) => {
      const h = FENCE.railing.pier * M, w = (L - 2 * h - 0.08 * M) / 2;
      ironLeaf(P, leafFrame(f, h + 0.03 * M, false, shut), w, g, run.hm - 0.15, rnd);
      ironLeaf(P, leafFrame(f, L - h - 0.03 * M, true, shut), w, g, run.hm - 0.15, rnd);
    },
  },
  gatewall: {
    span: gatewallSpan,
    post: (P, p, run, rnd) => pier(P, p, FENCE.gatewall.pier * M, 0.3, rnd, run, 0.18 * M),
    gate: (P, f, L, g, _k, shut, run, rnd) => { const h = FENCE.gatewall.pier * M, w = L - 2 * h - 0.06 * M; ironLeaf(P, leafFrame(f, h + 0.03 * M, false, shut), w, g, run.hm - 0.3, rnd); },
  },
  ringwall: {
    span: ringwallSpan,
    post: (P, p, run, rnd) => { if (p.kind === 'end' || p.kind === 'gate') pier(P, p, FENCE.ringwall.pier * M, 0.28, rnd, run, 0); },
    gate: (P, f, L, g, _k, shut, run, rnd) => { const h = FENCE.ringwall.pier * M, w = L - 2 * h - 0.06 * M; ironLeaf(P, leafFrame(f, h + 0.03 * M, false, shut), w, g, run.hm - 0.2, rnd); },
  },
  gateway: {
    span: () => {},
    post: () => {},
    gate: (P, f, L, g, _k, shut, run, rnd, swing) => grandGate(P, f, L, g, run.hm, shut, swing ?? 75, rnd),
  },
};
