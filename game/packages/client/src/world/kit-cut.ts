/**
 * Stone cut by people: how a cliff.face is drawn where the ground at its foot is a quarry's (compile.py: a terrace marked
 * `worked`). Its line is laid as the quarrymen left it: straight runs with square corners, in courses of big sawn blocks
 * up to where the work stopped (`top`), the natural rock standing over that (kit-render.ts cliffFace). Where nobody walks at
 * its foot (`steps`), blocks not yet taken out stand before it as giant steps. Pure geometry: kit-render.ts gives it its stone.
 * why: code/2026-12-24-worked-stone
 */
import * as THREE from 'three';
import type { Pt } from './building/model';

/** A cliff.face's work: how high it is cut (m, up to the face's own height), and whether steps may stand before it. */
export type CutWork = { top: number; steps: boolean };

/**
 * u unless said: a block's length along the face (least, most) and a course's height (m, about); how far the blocks stand out
 * from the line (least, most, about: a wizard's middle comes no nearer than 0.7) and how far back they reach; the joint between them
 * and their worn edge; how far out a corner's two blocks stand, so they meet, and how far a face goes on round one it ends on; how far
 * the top stands over the ground on it, a bench's worn rim; the steps' length, depth and height (a share of the cut), and the chance of one a bay; the chips at the
 * foot: one bay of so many u with a chance, their size, and how far out they lie.
 */
export const CUT = { block: [2.6, 5.4], course: 1.55, out: [0.12, 0.4], back: 1.15, joint: 0.035, bevel: 0.07, corner: 0.2, round: 1, rim: 0.04,
  step: { long: [2.2, 4.6], deep: [1.3, 3.2], tall: [0.3, 0.68], p: 0.62 }, chip: { every: 0.75, p: 0.72, r: [0.07, 0.26], out: 1.25 } } as const;

const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const mix = (r: readonly number[], k: number) => r[0] + (r[1] - r[0]) * k;
const len = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/**
 * A face's line (u, the drop on its right) as the straights it is cut along. The grid cuts every corner by a short diagonal. With
 * `square` (nobody walks at its foot), one where the high ground sticks out is made square again; else it stays a chamfer, since a
 * wizard's middle comes right up to where the square corner would be. A face that ends on a corner goes round it, so its last block
 * stands square against the natural rock.
 */
export function cutStretches(pts: number[][], square = false): [Pt, Pt][] {
  const P: Pt[] = [], ring = pts.length > 3 && len(pts[0] as Pt, pts[pts.length - 1] as Pt) < 1e-6;
  // (a closed line starts in the middle of its first straight, so its corners all have both their neighbours)
  const from = ring ? [[(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2], ...pts.slice(1), [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2]] : pts;
  for (const [x, y] of from) {
    const n = P.length, q: Pt = [x, y];
    if (n > 1 && Math.abs((P[n - 1][0] - P[n - 2][0]) * (y - P[n - 1][1]) - (P[n - 1][1] - P[n - 2][1]) * (x - P[n - 1][0])) < 1e-6) P[n - 1] = q;
    else if (!n || len(P[n - 1], q) > 1e-6) P.push(q);
  }
  const V: Pt[] = [P[0]];
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1], z = P[i - 1], c = P[i + 2];
    if (square && z && c && slant(a, b) && !oblique(z, a) && !oblique(b, c)) {
      const u = [a[0] - z[0], a[1] - z[1]], v = [c[0] - b[0], c[1] - b[1]], cr = u[0] * v[1] - u[1] * v[0];
      // (y runs down the plan: turning left, away from the drop's side, the high ground's corner sticks out)
      if (cr < 0) {
        const t = ((b[0] - a[0]) * v[1] - (b[1] - a[1]) * v[0]) / cr;
        V[V.length - 1] = [a[0] + u[0] * t, a[1] + u[1] * t];
        continue;
      }
    }
    V.push(b);
  }
  if (!ring) {
    const end = round(V[V.length - 3], V[V.length - 2], V[V.length - 1], 1), start = round(V[2], V[1], V[0], -1);
    if (end) V.push(end);
    if (start) V.unshift(start);
  }
  return V.slice(1).map((b, i) => [V[i], b] as [Pt, Pt]).filter(([a, b]) => len(a, b) > 0.05);
}
/** Whether a-b runs aslant; `slant`: as one of the grid's short corner diagonals does. */
const oblique = (a: Pt, b: Pt) => Math.abs(a[0] - b[0]) > 0.1 && Math.abs(a[1] - b[1]) > 0.1;
const slant = (a: Pt, b: Pt) => oblique(a, b) && len(a, b) < 2.2;
/** Where a face goes on to that ends on a corner's diagonal b-c, coming from a: a little along the corner's other side. `way` is 1 at its end, -1 at its start. Undefined if it doesn't, or the corner turns toward the drop. */
function round(a: Pt | undefined, b: Pt | undefined, c: Pt, way: number): Pt | undefined {
  if (!a || !b || !slant(b, c) || oblique(a, b)) return undefined;
  const L = len(a, b), u: Pt = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], off = u[0] * (c[1] - b[1]) - u[1] * (c[0] - b[0]);
  if (off * way > 0) return undefined;
  const k = CUT.round * Math.sign(off);
  return [c[0] - u[1] * k, c[1] + u[0] * k];
}
/** How sharp the corner a-b-c is, as the tangent of half its turn: above 0 where the high ground sticks out, below where it is cut in, 0 for none. */
function corner(a: Pt, b: Pt, c: Pt): number {
  const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), co = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]);
  return -Math.tan(Math.atan2(cr, co) / 2);
}

/** The faces' points, their normals, and what the stone's shader reads: aCut (u along the block, u below its top, its length, its height), aCutAt (its seed, u above the foot). */
export type CutParts = { pos: number[]; cut: number[]; at: number[] };

const quad = (out: CutParts, P: number[][], C: number[][], seed: number, foot: number) => {
  for (const k of [0, 1, 2, 0, 2, 3]) { out.pos.push(...P[k]); out.cut.push(...C[k]); out.at.push(seed, P[k][1] - foot); }
};

/**
 * One sawn block: its front's bottom left corner at `o` (three's x, y, z), `u` along its front (unit, plan) with its front facing
 * (-u.y, u.x); w long, d deep, t tall. Front, top, ends and the worn edges between them; no back and no underside. `skew`: how much each end
 * draws in per u behind the front (below 0: out), the cut of a corner's mitre.
 */
export function cutBlock(out: CutParts, o: [number, number, number], u: Pt, w: number, d: number, t: number, seed: number, foot: number, bevel = CUT.bevel as number, skew: Pt = [0, 0]): void {
  // (a short block between two mitres stops where they meet)
  if (skew[0] + skew[1] > 0) d = Math.min(d, (0.85 * w) / (skew[0] + skew[1]));
  const n: Pt = [-u[1], u[0]], b = Math.min(bevel, w / 4, d / 4, t / 4), W = [w, t];
  // a point a along, f out from the back, y up; c: its place on the block as the shader reads it
  const at = (a0: number, f: number, y: number) => {
    const a = a0 + (d - f) * (skew[0] * (1 - a0 / w) - skew[1] * (a0 / w));
    return [o[0] + u[0] * a + n[0] * (f - d), o[1] + y, o[2] + u[1] * a + n[1] * (f - d)];
  };
  const c = (a: number, y: number) => [a, t - y, ...W];
  // (each corner a little out of true)
  const j = (k: number) => (hash(seed + k * 3.7, k) - 0.5) * b * 0.9, tl = t + j(1), tr = t + j(2);
  const F = [at(b, d, 0), at(w - b, d, 0), at(w - b, d, tr - b), at(b, d, tl - b)];
  const T = [at(b, d - b, tl), at(w - b, d - b, tr), at(w - b, 0, tr), at(b, 0, tl)];
  const L = [at(0, 0, 0), at(0, d - b, 0), at(0, d - b, tl - b), at(0, 0, tl - b)], R = [at(w, d - b, 0), at(w, 0, 0), at(w, 0, tr - b), at(w, d - b, tr - b)];
  const q = (P: number[][], C: number[][]) => quad(out, P, C, seed, foot);
  q(F, [c(b, 0), c(w - b, 0), c(w - b, t - b), c(b, t - b)]);
  q(T, [[b, b, ...W], [w - b, b, ...W], [w - b, d, ...W], [b, d, ...W]]);
  q(L, [[0, t, d, t], [d - b, t, d, t], [d - b, b, d, t], [0, b, d, t]]);
  q(R, [[b, t, d, t], [d, t, d, t], [d, b, d, t], [b, b, d, t]]);
  const edge = (P: number[][]) => q(P, [c(0, t), c(0, t), c(0, t), c(0, t)]);
  edge([F[3], F[2], T[1], T[0]]);
  edge([L[1], F[0], F[3], L[2]]);
  edge([F[1], R[0], R[3], F[2]]);
  edge([L[2], T[0], T[3], L[3]]);
  edge([R[3], R[2], T[2], T[1]]);
  edge([L[2], F[3], T[0], T[0]]);
  edge([F[2], R[3], T[1], T[1]]);
}

/** A chip of stone lying on the floor: a small rough wedge. */
function chip(out: CutParts, x: number, y: number, z: number, r: number, seed: number, foot: number): void {
  const h = (k: number) => hash(seed + k, k * 1.3), P: number[][] = [];
  for (let k = 0; k < 4; k++) { const a = h(9) * 6.28 + k * 1.571 + (h(k) - 0.5) * 0.9, l = r * (0.7 + 0.6 * h(k + 4)); P.push([x + Math.cos(a) * l * 1.3, y - 0.02, z - Math.sin(a) * l]); }
  const T = P.map((p, k) => [x + (p[0] - x) * 0.55, y + r * (0.35 + 0.55 * h(k + 12)), z + (p[2] - z) * 0.55]), C = [0, 0, 0, 0].map(() => [0.5, 0.5, 1, 1]);
  quad(out, T, C, seed, foot);
  for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; quad(out, [P[k], P[m], T[m], T[k]], C, seed, foot); }
}

/** The widths a run of `L` is shared out in, each between the two of `r`. */
function shares(L: number, r: readonly number[], seed: number): number[] {
  const w: number[] = [];
  for (let s = 0, k = 0; s < L - 1e-6; k++) { const x = mix(r, hash(seed, k + 0.5)); w.push(x); s += x; }
  const k = L / w.reduce((a, b) => a + b, 0);
  return w.map((x) => x * k);
}

/**
 * A worked face in one geometry: `h`, `low` and `work.top` in m, yOf to three's y. `free` says whether a point of the ground at its
 * foot has room for a step; `back`: how far (u) the top course reaches back, more where natural rock stands on it.
 */
export function cutFace(pts: number[][], low: number, work: CutWork, yOf: (m: number) => number, free: (x: number, y: number) => boolean = () => false, back: number = CUT.back): THREE.BufferGeometry {
  const out: CutParts = { pos: [], cut: [], at: [] }, foot = yOf(low), tall = yOf(work.top) + CUT.rim - foot, runs = cutStretches(pts, work.steps), S = CUT.step, K = CUT.chip;
  const rows = Math.max(1, Math.round((work.top - low) / CUT.course));
  const loops = runs.length > 2 && len(runs[0][0], runs[runs.length - 1][1]) < 1e-6;
  for (const [i, [a, b]] of runs.entries()) {
    const z = runs[i - 1] ?? (loops ? runs[runs.length - 1] : undefined), c = runs[i + 1] ?? (loops ? runs[0] : undefined), joins = (p: Pt, q: Pt) => len(p, q) < 1e-6;
    const k0 = z && joins(z[1], a) ? corner(z[0], a, b) : 0, k1 = c && joins(c[0], b) ? corner(a, b, c[1]) : 0;
    const L = len(a, b), u: Pt = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n: Pt = [-u[1], u[0]], key = a[0] * 1.7 + a[1] * 0.9 + b[0] * 0.3;
    const spot = (t: number, f: number): Pt => [a[0] + u[0] * t + n[0] * f, a[1] + u[1] * t + n[1] * f];
    // the courses, each a little further in than the one it lies on; at a corner both runs stand as far out and are cut to one mitre
    for (let r = 0, y = 0; r < rows; r++) {
      const t = r === rows - 1 ? tall - y : (tall / rows) * (0.86 + 0.28 * hash(Math.round(tall * 10), r)), lean = 0.13 * (rows - 1 - r) / Math.max(1, rows - 1);
      const deep = r === rows - 1 ? back : CUT.back, out0 = CUT.corner + lean, e0 = k0 * out0, e1 = k1 * out0, W = shares(L + e0 + e1, L < 3 ? [L + 1, L + 1] : CUT.block, key + r * 13.1);
      let s = -e0;
      for (const [k, w] of W.entries()) {
        const at0 = k === 0 && k0 !== 0, at1 = k === W.length - 1 && k1 !== 0, sd = hash(key + k * 2.3, r * 5.1 + 0.7);
        const f = at0 || at1 ? out0 : mix(CUT.out, 0.62 * sd + 0.38 * hash(key + k, 9)) * 0.75 + lean, j0 = at0 ? 0 : CUT.joint, j1 = at1 ? 0 : CUT.joint, p = spot(s + j0, f);
        cutBlock(out, [p[0], foot + y, p[1]], u, w - j0 - j1, deep + f, t - (r === rows - 1 ? 0 : CUT.joint), sd, foot, CUT.bevel, [at0 ? k0 : 0, at1 ? k1 : 0]);
        s += w;
      }
      y += t;
    }
    // what shows between them: the joints' dark
    const e = [spot(-0.1, 0.03), spot(L + 0.1, 0.03)];
    quad(out, [[e[0][0], foot, e[0][1]], [e[1][0], foot, e[1][1]], [e[1][0], foot + tall - 0.1, e[1][1]], [e[0][0], foot + tall - 0.1, e[0][1]]], [0, 0, 0, 0].map(() => [0, 0, 0, 0]), 0, foot);
    // steps: blocks left standing before it, sometimes a lower one before those
    if (work.steps && L > 2) {
      let s = 0;
      for (const [k, w] of shares(L, S.long, key + 5).entries()) {
        const h = (i: number) => hash(key + k * 3.1, i + 0.3);
        if (h(1) < S.p) for (let i = 0, f = 0, t = tall * mix(S.tall, h(2)); i < 2; i++) {
          const d = mix(S.deep, h(3 + i)) * (i ? 0.7 : 1), x0 = i ? w * 0.45 * h(7) : 0, w1 = i ? w * 0.55 : w;
          if (![[0, 0.4], [0.5, 0.4], [1, 0.4], [0, 1], [0.5, 1], [1, 1]].every(([x, y]) => free(...spot(s + x0 + w1 * x, f + (d + 0.5) * y)))) break;
          const p = spot(s + x0 + CUT.joint, f + d);
          cutBlock(out, [p[0], foot, p[1]], u, w1 - 2 * CUT.joint, d, t, h(8 + i), foot, CUT.bevel * 1.3);
          if (h(5) < 0.45) break;
          f += d; t *= 0.52;
        }
        s += w;
      }
    }
    // chips fallen at its foot
    for (let k = 0; k * K.every < L; k++) {
      const h = (i: number) => hash(key * 1.3 + k * 1.9, i + 0.1);
      if (h(1) > K.p) continue;
      const r = mix(K.r, h(2) ** 2.2), p = spot((k + h(3)) * K.every, CUT.out[1] + (K.out - CUT.out[1]) * h(4) ** 1.6);
      chip(out, p[0], foot, p[1], r, h(5), foot);
    }
  }
  return cutGeometry(out);
}

export function cutGeometry(out: CutParts): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  g.setAttribute('aCut', new THREE.Float32BufferAttribute(out.cut, 4));
  g.setAttribute('aCutAt', new THREE.Float32BufferAttribute(out.at, 2));
  g.computeVertexNormals();   // (non-indexed: every side flat, as a saw leaves it)
  g.computeBoundingSphere();
  return g;
}

/**
 * The stone's paint over its tile (tpC, kit-render.ts triplanar; `vTpNrm`, `vTpPos` in hand): the saw's fine lines across a face, a
 * row of wedge slots under some blocks' tops, each block its own tone, its worn edges pale, dust and shade at the foot.
 */
export const CUT_DECL = /* glsl */ `
varying vec4 vCut; varying vec2 vCutAt;
float cuH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cuN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cuH(i), cuH(i + vec2(1.0, 0.0)), f.x), mix(cuH(i + vec2(0.0, 1.0)), cuH(i + 1.0), f.x), f.y); }`;
export const CUT_PAINT = /* glsl */ `{
  float cuUp = smoothstep(0.55, 0.8, normalize(vTpNrm).y), cuS = vCutAt.x, cuW = vCut.z, cuT = vCut.w, cuBare = step(0.01, cuW);
  vec2 cuP = vCut.xy + cuS * 37.0;
  float cuBig = cuN(cuP * 0.7), cuMid = cuN(cuP * 2.3 + 4.0);
  vec3 cuC = diffuseColor.rgb * mix(vec3(0.86, 0.80, 0.76), vec3(1.10, 1.07, 1.0), cuS) * (0.86 + 0.18 * cuBig + 0.10 * cuMid);
  // the saw: long, almost level lines, in drifts; on a top they run across it
  float cuA = 0.05 * (cuS - 0.5), cuL = cuP.y + cuA * cuP.x + 0.02 * cuN(cuP * vec2(0.8, 3.0));
  float cuSaw = smoothstep(0.62, 0.95, cuN(vec2(cuL * 9.0, cuP.x * 0.22))) * smoothstep(0.35, 0.7, cuN(cuP * vec2(0.35, 0.8) + 11.0));
  cuC *= 1.0 - 0.17 * cuSaw;
  // wedge slots: a row under the top of some blocks, a second one lower on the tall ones
  float cuRow = cuS > 0.52 ? 0.24 : -9.0, cuPitch = 0.46 + 0.2 * fract(cuS * 7.0), cuX = (vCut.x - 0.3) / cuPitch, cuI = floor(cuX);
  float cuLong = 0.28 + 0.34 * cuH(vec2(cuI, cuS)) , cuY = vCut.y - cuRow, cuIn = step(0.0, cuI) * step((cuI + 1.0) * cuPitch + 0.45, cuW) * (1.0 - cuUp);
  float cuD = abs(fract(cuX) - 0.5) * cuPitch - 0.055 * (1.0 - 0.55 * clamp(cuY / cuLong, 0.0, 1.0));
  float cuSlot = cuIn * smoothstep(0.02, -0.015, cuD) * smoothstep(-0.02, 0.03, cuY) * smoothstep(0.02, -0.05, cuY - cuLong);
  cuC = mix(cuC, cuC * vec3(0.42, 0.34, 0.32), cuSlot * 0.85);
  // worn edges, pale; and the block's own shade toward its joints
  float cuE = min(min(vCut.x, cuW - vCut.x), vCut.y), cuEdge = 1.0 - smoothstep(0.03, 0.13 + 0.1 * cuMid, cuE);
  cuC *= 1.0 + 0.42 * cuEdge * cuBare * (1.0 - cuUp);
  cuC *= mix(1.0, mix(0.72, 1.0, smoothstep(0.0, 0.35, cuT - vCut.y)), (1.0 - cuUp) * cuBare);
  // tops: weathered pale, so an edge up there reads as a light rim over the darker wall
  cuC = mix(cuC, cuC * vec3(1.66, 1.92, 2.25), cuUp);
  // the floor's dust thrown up its foot, over the shade that gathers there
  float cuF = 1.0 - smoothstep(0.0, 0.9 + 0.7 * cuBig, vCutAt.y);
  cuC = mix(cuC, cuC * vec3(0.66, 0.60, 0.60), cuF * (1.0 - cuUp) * 0.8);
  diffuseColor.rgb = mix(vec3(0.16, 0.095, 0.065), cuC, cuBare); }`;
/** The same where the land is chalk: its tops not turned as far from the walls' own tone, its joints grey. */
export const CUT_CHALK = CUT_PAINT.replace('vec3(1.66, 1.92, 2.25)', 'vec3(1.3, 1.29, 1.25)').replace('vec3(0.16, 0.095, 0.065)', 'vec3(0.27, 0.255, 0.24)');
