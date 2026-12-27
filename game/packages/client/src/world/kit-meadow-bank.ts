/**
 * Grassy banks along the low steps of open country: where a meadow's level ends at a drop of a metre or two to the
 * meadow below, the slab's plain side is covered by a bank of the same grass, steep at its brim and running out at its
 * foot, its line wandering. Only drawn: the edge stops bodies as before, so the steep part stays within a body's
 * breadth of it. why: code/2026-12-26-grassy-banks
 */
import * as THREE from 'three';
import type { Scree } from './kit-ground';

type BankFloor = { h: number; mat: string; polys: number[][][][] };
/** A ramp's slab in plan, u: its head from (x, y) to (x2, y2), running `len` u along (dx, dy). */
export type BankRamp = { x: number; y: number; x2: number; y2: number; dx: number; dy: number; len: number };
/** The ground beside an edge: its height in m, or null where no meadow lies there. */
export type GroundAt = (x: number, y: number) => number | null;

/** drop: the least and most a bank covers (m; the more is a cliff's). reach: how far it runs out, u per metre of drop. */
export const BANK_LOW = { drop: [0.3, 2] as const, reach: 0.95, step: 1, lap: 0.35, tile: 48 };
/** The bank's cut: how far out (of its reach) and how high (of its drop) each row lies. */
const CUT: readonly (readonly [number, number])[] = [[0, 1], [0.1, 0.5], [0.27, 0.18], [0.6, 0.05], [1, -0.03]];
const UPM = 1 / 0.6;

/** One stretch of open edge: its points along the slab's brim, the way out at each, and how far each drops (m). */
export type BankRun = { h: number; pts: { x: number; y: number; ox: number; oy: number; drop: number }[] };

const onRamp = (x: number, y: number, r: BankRamp): boolean => {
  const w = Math.hypot(r.x2 - r.x, r.y2 - r.y), c = ((x - r.x) * (r.x2 - r.x) + (y - r.y) * (r.y2 - r.y)) / w, t = (x - r.x) * r.dx + (y - r.y) * r.dy;
  return c > 0.05 && c < w - 0.05 && t > -1 && t < r.len + 0.5;
};

/** The open edges of the meadows' levels, as runs of points about BANK_LOW.step apart. */
export function bankRuns(floors: readonly BankFloor[], ramps: readonly BankRamp[], groundAt: GroundAt): BankRun[] {
  const out: BankRun[] = [];
  for (const f of floors) {
    if (f.mat !== 'meadow') continue;
    for (const poly of f.polys) for (const ring0 of poly) {
      const ring = ring0.length > 1 && ring0[0][0] === ring0[ring0.length - 1][0] && ring0[0][1] === ring0[ring0.length - 1][1] ? ring0.slice(0, -1) : ring0;
      const pts: { x: number; y: number; ox: number; oy: number; drop: number }[] = [];
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (L < 1e-6) return;
        const nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L, n = Math.max(1, Math.round(L / BANK_LOW.step));
        for (let k = 0; k < n; k++) {
          const u = (k + 0.5) / n, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u;
          // (which side is out is read from the ground, whichever way the ring runs)
          let drop = 0, s = 0;
          for (const side of [1, -1]) {
            const g = groundAt(x + nx * side * 0.6, y + ny * side * 0.6);
            if (g !== null && f.h - g > BANK_LOW.drop[0] && f.h - g < BANK_LOW.drop[1]) { drop = f.h - g; s = side; }
          }
          if (ramps.some((r) => onRamp(x, y, r))) drop = 0;
          // (each edge's own two ends too, or the bank cuts across a corner and the slab's shows through)
          for (const v of [...(k ? [] : [0.02 / n]), u, ...(k < n - 1 ? [] : [1 - 0.02 / n])]) pts.push({ x: a[0] + (b[0] - a[0]) * v, y: a[1] + (b[1] - a[1]) * v, ox: nx * s, oy: ny * s, drop });
        }
      });
      if (!pts.some((p) => p.drop > 0)) continue;
      // cut into runs, begun at a gap; a ring open all round is closed on its first point
      const gap = pts.findIndex((p) => !p.drop), turned = gap < 0 ? [...pts, pts[0]] : [...pts.slice(gap), ...pts.slice(0, gap)];
      let run: BankRun['pts'] = [];
      for (const p of [...turned, null]) {
        if (p?.drop) { run.push(p); continue; }
        if (run.length) out.push({ h: f.h, pts: run });
        run = [];
      }
    }
  }
  return joined(out);
}

/** The runs, one where a piece of a level's edge ends and the next begins (its ground lies in several floors), and each loose end run on a little. */
function joined(runs: BankRun[]): BankRun[] {
  const near = (a: BankRun['pts'][0], b: BankRun['pts'][0]) => Math.hypot(a.x - b.x, a.y - b.y) < BANK_LOW.step * 1.8, out: BankRun[] = [], left = [...runs];
  while (left.length) {
    const r = { h: left[0].h, pts: [...left[0].pts] }; left.shift();
    for (let again = true; again;) {
      again = false;
      for (let q = 0; q < left.length && !again; q++) {
        const o = left[q]; if (o.h !== r.h) continue;
        if (near(r.pts[r.pts.length - 1], o.pts[0])) r.pts.push(...o.pts); else if (near(o.pts[o.pts.length - 1], r.pts[0])) r.pts.unshift(...o.pts); else continue;
        left.splice(q, 1); again = true;
      }
    }
    const p = r.pts, m = p.length - 1;
    if (!m) continue;
    const past = (e: BankRun['pts'][0], i: BankRun['pts'][0]) => { const l = Math.hypot(e.x - i.x, e.y - i.y) || 1; return { ...e, x: e.x + ((e.x - i.x) / l) * 0.8, y: e.y + ((e.y - i.y) / l) * 0.8 }; };
    if (m > 3 && near(p[0], p[m])) { if (p[0].x !== p[m].x || p[0].y !== p[m].y) p.push({ ...p[0] }); } else r.pts = [past(p[0], p[1]), ...p, past(p[m], p[m - 1])];
    out.push(r);
  }
  return out;
}

/** The banks' meshes, in `mat` (the meadow's), a tile of the map each. `noise` is smooth, 0 to 1. `rock`: a scarp of bare rock, lit by its true slope, its aRim 1 along its upper edge and its foot for the turf to break (land-look.ts inLandRock). */
export function bankMeshes(runs: readonly BankRun[], mat: THREE.Material, noise: (x: number, y: number) => number, rock = false): THREE.Mesh[] {
  const tiles = new Map<string, { pos: number[]; nor: number[]; idx: number[]; rim: number[] }>(), R = CUT.length + 1;
  for (const { h, pts } of runs) {
    // the way out, smoothed along the run, so the corners of the slab's cells come out as bends
    const m = pts.length - 1, round = m > 3 && pts[0].x === pts[m].x && pts[0].y === pts[m].y;   // (a run closed on its first point is smoothed across it)
    const way = pts.map((_, i) => {
      let x = 0, y = 0;
      for (let k = -3; k <= 3; k++) { const p = pts[round ? (i + k + m) % m : Math.min(m, Math.max(0, i + k))], w = 4 - Math.abs(k); x += p.ox * w; y += p.oy * w; }
      const l = Math.hypot(x, y) || 1; return [x / l, y / l];
    });
    for (let i = 0; i + 1 < pts.length; i++) {
      const key = `${Math.floor(pts[i].x / BANK_LOW.tile)},${Math.floor(pts[i].y / BANK_LOW.tile)}`;
      const t = tiles.get(key) ?? { pos: [], nor: [], idx: [], rim: [] }; tiles.set(key, t);
      const base = t.pos.length / 3;
      for (const q of [i, i + 1]) {
        const p = pts[q], [ox, oy] = way[q], gully = rock ? noise(p.x * 0.8 + 7, p.y * 0.8) - 0.5 : 0, bite = rock ? 1.1 * (noise(p.x * 0.45 + 19, p.y * 0.45) - 0.45) + 0.8 * gully : 0;
        const reach = p.drop * BANK_LOW.reach * (0.75 + 0.75 * noise(p.x * 0.21, p.y * 0.21) + 1.1 * gully);
        // (its brim laps over the slab, whose edge would show as a crack)
        // (and rock is bared back into the turf, by bites)
        const lap = BANK_LOW.lap + (rock ? 0.55 : 0) + Math.max(0, bite);
        // (a scarp's rock breaks up over its last strides, where a ramp or a wall ends it)
        const end = rock && !round ? Math.max(0, 1.15 - Math.min(Math.hypot(p.x - pts[0].x, p.y - pts[0].y), Math.hypot(p.x - pts[m].x, p.y - pts[m].y)) / 3.5) : 0;
        t.rim.push(1, end, ...CUT.slice(1).map((_, k) => (k === CUT.length - 2 ? 1 : end)));
        t.pos.push(p.x - ox * lap, h * UPM + 0.004, p.y - oy * lap); t.nor.push(0, 1, 0);
        CUT.forEach(([o, z]) => {
          t.pos.push(p.x + ox * reach * o, (h - p.drop + p.drop * z) * UPM + (z === 1 ? 0.004 : 0), p.y + oy * reach * o);
          // (lit nearly as the open ground it joins, or its grass comes out another colour; its steep part a little less so)
          const lie = rock ? (z > 0 ? 1.6 : 0.5) : z > 0 && z < 1 ? 0.35 : 0.1, side = rock && z < 1 ? 1.6 * (noise(p.x * 0.8 + 7 - oy * 0.4, p.y * 0.8 + ox * 0.4) - noise(p.x * 0.8 + 7 + oy * 0.4, p.y * 0.8 - ox * 0.4)) : 0, l = Math.hypot(lie, 1, side);
          t.nor.push((ox * lie - oy * side) / l, 1 / l, (oy * lie + ox * side) / l);
        });
      }
      const a = pts[i], b = pts[i + 1], flip = (b.x - a.x) * way[i][1] - (b.y - a.y) * way[i][0] > 0;
      for (let r = 0; r + 1 < R; r++) {
        const p = base + r, q = base + R + r;
        t.idx.push(...(flip ? [p, p + 1, q, q, p + 1, q + 1] : [p, q, p + 1, q, q + 1, p + 1]));
      }
    }
  }
  return [...tiles.values()].map((t) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(t.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(t.nor, 3)); g.setIndex(t.idx);
    // (the floors' materials read a uv; the ground's own look goes by the place in the world)
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((t.pos.length / 3) * 2), 2));
    if (rock) g.setAttribute('aRim', new THREE.Float32BufferAttribute(t.rim, 1));
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'bank';
    m.userData.noFade = true;   // (ground: never in the way, so never a fading copy of its material)
    return m;
  });
}

const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
/** The blocks broken out of a bare scarp, a list per tile of the map: the big ones still in its face, small ones rolled to its foot (low enough to be walked over). */
export function scarpBlocks(runs: readonly BankRun[]): Scree[][] {
  const tiles = new Map<string, Scree[]>();
  for (const { h, pts } of runs) pts.forEach((p, i) => {
    for (let k = 0; k < 3; k++) {
      const a = hash(p.x + k * 7.3, p.y), b = hash(p.y + k * 3.1, p.x), c = hash(a * 91, b * 57 + i);
      if (a > 0.72) continue;
      const foot = k === 2, out = p.drop * BANK_LOW.reach * (foot ? 0.9 + 1.3 * b : 0.02 + 0.35 * b), r = foot ? 0.1 + 0.14 * c : (0.22 + 0.4 * c) * Math.min(1, p.drop);
      const x = p.x + p.ox * out - p.oy * (c - 0.5), y = p.y + p.oy * out + p.ox * (c - 0.5), key = `${Math.floor(x / BANK_LOW.tile)},${Math.floor(y / BANK_LOW.tile)}`;
      const t = tiles.get(key) ?? []; tiles.set(key, t);
      t.push({ x, y, h: foot ? h - p.drop : h - p.drop * Math.min(0.92, 0.12 + b * 0.8), r, seed: a });
    }
  });
  return [...tiles.values()];
}
