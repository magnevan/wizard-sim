/**
 * What grows and lies on the green country's cliffs: ivy down the gaps between their stones, boulders sunk in the turf along the
 * top, ferns at the foot. Only the look, placed from the cliff's line alone, so it is the same on every machine.
 * why: code/2026-12-28-green-cliffs-of-mossy-crags
 */
import * as THREE from 'three';
import { Foliage, LEAF_BROAD, LEAF_DROOP, rng, type Pal } from './foliage';
import { cliffFront, cliffStretches } from './kit-cliff';
import { groundFields, type Scree } from './kit-ground';
import { rasterMax } from './vine-hang';

const M = 1 / 0.6;   // u per metre
/** Ivy: a try every so many u and its odds, the least drop with any (u), how wide (u) and how much of the drop it covers, its longest (u); `turn`: how far a face may turn from the camera and still have some; `back`: how far onto the turf it reaches (u); `bare`: the share of leaves left out. */
const IVY = { every: 2.7, odds: 0.72, least: 1.8, w: [1, 2.6], part: [0.5, 1], long: 6.5, turn: -0.35, strand: 0.26, step: 0.24, fall: 0.5, lift: 0.16, back: 0.75, bare: 0.14 };
/** Boulders in the turf: a try every so many u and its odds, how far back from the edge (u), and their size (u): nobody is stopped by them, so they stay small and by the brink, where nobody walks. */
const RIM = { every: 5, odds: 0.62, back: [-0.15, 0.3], r: [0.34, 0.62] };
/** Plants at the foot: a clump every so many u and its odds, how many and how far out from the stones (u). */
const FOOT = { every: 4, odds: 0.75, n: 5, out: [0.75, 1.5] };
/** Where a rock face ends in a grass slope: how many stones have come off that end, how far past it they lie and how far to its foot's side and back (u), their size there and at the far end (u), and how many plants stand among them; another face within `near` of a point so far `ahead` of the end goes on from there, and nothing lies between the two (u). */
const END = { n: [8, 13], past: [1.2, 7.5], foot: [-1.6, 3], r: [0.72, 0.18], plants: 9, ahead: [2.6, 4.6], near: 2.2 };

const hash = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const mix = (r: readonly number[], t: number) => r[0] + (r[1] - r[0]) * t;

const toSeg = (x: number, y: number, a: number[], b: number[]): number => {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
};

/** Points along a face's straights about `every` u apart, a share of them left out: where, the way along, and a number of its own. */
function tries(pts: number[][], inset: boolean, every: number, odds: number, salt: number): { p: number[]; d: number[]; seed: number }[] {
  return cliffStretches(pts, inset).flatMap(([a, b]) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(L / every + hash(a[0] + salt, a[1])), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    return Array.from({ length: n }, (_, i) => {
      const seed = hash(a[0] + i * 3.7 + salt, a[1] - i * 1.3), t = ((i + 0.2 + 0.6 * hash(a[1] + i, a[0] + salt)) / n) * L;
      return { p: [a[0] + d[0] * t, a[1] + d[1] * t], d, seed };
    }).filter((s) => hash(s.p[0] * 3.1, s.p[1] + salt) < odds);
  });
}

/** Whether there is open turf at a point of the floor at `h` (m): no road, yard, house or built edge. */
export function openTurf(x: number, y: number, h: number, F = groundFields()): boolean {
  if (!F) return false;
  const i = Math.floor((x - F.x0) / 0.5), j = Math.floor((y - F.y0) / 0.5), q = j * F.nx + i;
  return i >= 0 && j >= 0 && i < F.nx && j < F.ny && !!F.lawn[q] && !F.walled[q] && F.top[q] === Math.fround(h) && F.soil[q] <= 0.05 && F.dHard[q] > 0.8 && F.dWear[q] > 0.8 && !F.houses[q];
}

/**
 * Ivy over a wall of crags (`rock`, in the scene's u; its top `h` and foot `low`): out of the turf at the brink and down the nearest gap
 * between two stones, its strands lying on the stone, and swinging free where the stone falls back faster than they do. `lawn`: whether there is open turf at a point on top.
 */
export function cliffIvy(rock: THREE.BufferGeometry, pts: number[][], h: number, low: number, inset: boolean, lawn: (x: number, y: number) => boolean): THREE.Group | null {
  const drop = h - low;
  if (drop < IVY.least) return null;
  const spots = tries(pts, inset, IVY.every, IVY.odds, 1).filter(({ p, d }) => d[0] > IVY.turn && lawn(p[0] + d[1] * 0.7, p[1] - d[0] * 0.7));   // (the drop's side is (-dy, dx))
  if (!spots.length) return null;
  const at = rock.getAttribute('position').array, idx = rock.index!.array, all = new THREE.Group();
  for (const { p, d: [dx, dy], seed } of spots) {
    // the stone round it, in its own frame: along the face, up, out of it
    const room = 3.2, tris: number[] = [];
    for (let t = 0; t < idx.length; t += 3) {
      const u = (at[idx[t] * 3] - p[0]) * dx + (at[idx[t] * 3 + 2] - p[1]) * dy;
      if (u < -room - 1.5 || u > room + 1.5) continue;
      for (let k = 0; k < 3; k++) { const v = idx[t + k] * 3, x = at[v] - p[0], z = at[v + 2] - p[1]; tris.push(x * dx + z * dy, at[v + 1], z * dx - x * dy); }
      if (Math.abs(tris[tris.length - 1]) > 6) tris.length -= 9;   // (another straight's, round the bend)
    }
    const cell = 0.2, us = Array.from({ length: 27 }, (_, i) => (i - 13) * cell), ys = Array.from({ length: Math.ceil(drop / cell) }, (_, j) => h - (j + 0.5) * cell);
    const face = rasterMax(tris, tris.length / 9, 0, 1, 2, us, ys, 6, 0), one = (i: number, j: number) => face[Math.max(0, Math.min(us.length - 1, i)) * ys.length + Math.max(0, Math.min(ys.length - 1, j))];
    // (how far out the stone stands over a leaf's breadth, 0 where there is none)
    const out = (u: number, j: number) => { const i = Math.round(u / cell) + 13; return one(i, j) && Math.max(one(i, j), one(i - 1, j), one(i + 1, j), one(i, j - 1), one(i, j + 1)); };
    // the gap: where the upper half of the face stands least far out, and there is stone behind it all
    const deep = (u: number) => { let s = 0; const n = Math.max(1, ys.length >> 1); for (let j = 1; j < n; j++) s += out(u, j) || 9; return s / n; };
    let mid = 0; for (let u = -1.4; u <= 1.41; u += cell) if (deep(u) < deep(mid) - 0.02) mid = u;
    if (deep(mid) > 4) continue;
    const r = rng(Math.floor(seed * 1e6)), F = new Foliage(r), w = mix(IVY.w, r()), len = Math.min(IVY.long, drop * mix(IVY.part, r())), pals: Pal[] = r() < 0.7 ? ['lawn', 'sage'] : ['sage', 'lawn'];
    const leaf = (u: number, y: number, z: number, size: number, ao: number, k: number) => F.card([u / M, y / M, z / M], [(r() - 0.5) * 0.7, 0.6, 1], (size * (0.8 + r() * 0.4)) / M,
      pick(r, r() < 0.92 ? LEAF_BROAD : LEAF_DROOP), pals[r() < 0.8 ? 0 : 1], ao + (r() - 0.5) * 0.2, { roll: (r() - 0.5) * 1.1, sway: 0.3 + k, flip: r() < 0.5, lift: 0.4 });
    for (let u = mid - w / 2; u <= mid + w / 2; u += IVY.strand * (0.7 + 0.6 * r())) {
      const side = Math.abs(u - mid) / (w / 2), L = len * (1 - 0.75 * side * side) * (0.55 + 0.45 * r());
      let x = u, z = Math.max(0.75, out(u, 1)) + IVY.lift, sway = (r() - 0.5) * 0.1;
      for (let back = 0.2; back < IVY.back * (1 - 0.5 * side); back += IVY.step) leaf(x + (r() - 0.5) * 0.2, h + 0.12, z - back, 0.21, 0.5, 0);   // (over the turf it comes out of)
      for (let y = 0; y < L; y += IVY.step * (0.7 + 0.5 * r())) {
        const k = y / L; x += sway + (mid - u) * 0.02 + (r() - 0.5) * 0.08; sway *= 0.9;
        const stone = out(x, Math.floor(y / cell));
        if (!stone && y > cell) break;   // (past the face's end)
        z = Math.max(stone + IVY.lift, z - IVY.step * IVY.fall);
        if (r() < IVY.bare) continue;
        leaf(x, h - y, z, 0.26 - 0.1 * k, 0.78 - 0.4 * k, k);
      }
    }
    const g = F.build(); g.scale.setScalar(M); g.position.set(p[0], 0, p[1]); g.rotation.y = -Math.atan2(dy, dx);
    all.add(g);
  }
  return all.children.length ? all : null;
}
const pick = <T>(r: () => number, xs: readonly T[]): T => xs[Math.min(xs.length - 1, Math.floor(r() * xs.length))];

/** Boulders half sunk in the turf along a cliff's top, now and then two together (`h`, m); `lawn`: whether there is open turf at a point. */
export function rimStones(pts: number[][], h: number, inset: boolean, lawn: (x: number, y: number) => boolean): Scree[] {
  return tries(pts, inset, RIM.every, RIM.odds, 7).flatMap(({ p, d: [dx, dy], seed }) => {
    const one = (t: number, k: number, r: number): Scree => ({ x: p[0] + dx * t + dy * k, y: p[1] + dy * t - dx * k, h, r, seed: hash(seed * 91, t + k) });
    const r = mix(RIM.r, seed * seed), k = mix(RIM.back, hash(seed * 17, 3)), big = one(0, k, r);
    const two = seed > 0.45 ? [big, one((seed > 0.7 ? 1 : -1) * r * 2.1, k + 0.3, r * 0.5)] : [big];
    return two.filter((s) => lawn(s.x, s.y) && lawn(s.x + dy * 0.8, s.y - dx * 0.8));
  });
}

/** Where ferns, moss and clover stand along a cliff's foot (u). */
export function footPlants(pts: number[][], inset: boolean): number[][] {
  return tries(pts, inset, FOOT.every, FOOT.odds, 13).flatMap(({ p, d: [dx, dy], seed }) => Array.from({ length: 1 + Math.floor(seed * FOOT.n) }, (_, i) => {
    const t = (hash(seed * 31, i) - 0.5) * 2.6, k = cliffFront(inset) + mix(FOOT.out, hash(i, seed * 53));
    return [p[0] + dx * t - dy * k, p[1] + dy * t + dx * k];
  }));
}

/**
 * What has come off a rock face's open ends, where it runs down into a slope: stones, large by the face and fewer and smaller away from it,
 * and the points where ferns stand among them (u). `top`: the floor's height (m) at a point of open turf, null on any other ground; `faces`: the lines of all the land's faces.
 */
export function endRubble(pts: number[][], stop: readonly [boolean, boolean], top: (x: number, y: number) => number | null, faces: readonly number[][][] = []): { stones: Scree[]; plants: number[][] } {
  const runs = cliffStretches(pts, true), stones: Scree[] = [], plants: number[][] = [];
  for (const [on, at, from] of runs.length ? ([[stop[0], runs[0][0], runs[0][1]], [stop[1], runs[runs.length - 1][1], runs[runs.length - 1][0]]] as const) : []) {
    if (on) continue;
    const L = Math.hypot(at[0] - from[0], at[1] - from[1]), dx = (at[0] - from[0]) / L, dy = (at[1] - from[1]) / L, side = at === runs[0][0] ? -1 : 1, r = rng(Math.floor(hash(at[0], at[1]) * 1e6));
    if (END.ahead.some((u) => faces.some((f) => f.some((q, i) => i > 0 && toSeg(at[0] + dx * u, at[1] + dy * u, f[i - 1], q) < END.near)))) continue;
    const put = (t: number): [number, number, number] | null => {
      const u = mix(END.past, t), v = mix(END.foot, r()) * (0.6 + 0.6 * t) * side, x = at[0] + dx * u - dy * v, y = at[1] + dy * u + dx * v, h = top(x, y);
      return h === null ? null : [x, y, h];
    };
    for (let i = 0, n = Math.round(mix(END.n, r())); i < n; i++) {
      const t = ((i + 0.8 * r()) / n) ** 1.3, p = put(t), size = mix(END.r, t) * (0.7 + 0.5 * r()), seed = r(); if (!p) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => top(p[0] + a * size * 1.2, p[1] + b * size * 1.2) === null)) continue;   // (all of it on turf)
      stones.push({ x: p[0], y: p[1], h: p[2], r: size, seed });
    }
    for (let i = 0; i < END.plants; i++) { const p = put(0.75 * r()); if (p) plants.push(p); }
  }
  return { stones, plants };
}
