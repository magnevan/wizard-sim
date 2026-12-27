/**
 * A low bank: a lawn standing less than a cliff's drop (compile.py CLIFF_MIN) over water. No cliff stands there, so the
 * lawn's side is lumpy earth falling to the water (bankSide), and boulders lie along the waterline in loose groups,
 * the fallen stones of a cliff's foot (kit-scree.ts). Drawing only: they lie in the water, where nobody walks.
 * why: code/2026-12-23-low-banks
 */
import type { Scree } from './kit-ground';
import type { FootTuft } from './kit-steps';

/** m: a drop under this is a low bank (compile.py CLIFF_MIN: from there on it's a cliff). */
export const BANK_MAX = 2;
/**
 * The boulders: how far apart (u) the places along the waterline are; the share of them that hold a stone where a
 * group is; the stones' radius (u), least and most; how far out into the water (u); how clear (u) of paving and
 * bridges they keep; and the share that have a smaller one lying above them on the slope.
 */
export const BANK = { every: 1, share: 0.95, r: [0.34, 1.2] as [number, number], out: [0.5, 1.25] as [number, number], clear: 0.9, above: 0.6 };
/** The grass hanging over the bank's edge: how far apart (u) the tufts are, the share of places that have one, their size, and the share that have another rooted half way down the earth. */
export const FRINGE = { every: 0.55, share: 0.8, size: [1.2, 2] as [number, number], below: 0.4 };

type Ring = number[][];
export type BankFloor = { h: number; mat: string; polys: Ring[][] };

const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const inRing = (r: Ring, x: number, y: number): boolean => {
  let on = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on;
  return on;
};
const onFloor = (f: BankFloor, x: number, y: number): boolean => f.polys.some(([outer, ...holes]) => inRing(outer, x, y) && !holes.some((h) => inRing(h, x, y)));

type Place = { x: number; y: number; /** the way out over the water */ nx: number; ny: number; /** the lawn's height and the water's (m) */ h: number; low: number };
/** Every place, `every` u apart, where a lawn stands less than BANK_MAX over water; `lawn` says which floors are lawns. */
function* waterside(floors: readonly BankFloor[], lawn: (mat: string) => boolean, every: number): Generator<Place> {
  for (const w of floors) if (w.mat === 'water') {
    const over = floors.filter((f) => lawn(f.mat) && f.h - w.h > 0.35 && f.h - w.h < BANK_MAX);
    if (over.length) for (const ring of w.polys.flat()) {
      let along = 0;   // u walked round the ring, for the next place
      for (let i = 0; i < ring.length; i++) {
        const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length], len = Math.hypot(bx - ax, by - ay);
        if (len < 1e-6) continue;
        const dx = (bx - ax) / len, dy = (by - ay) / len;
        for (; along < len; along += every) {
          const x = ax + dx * along, y = ay + dy * along, side = onFloor(w, x - dy * 0.1, y + dx * 0.1) ? 1 : -1, nx = -dy * side, ny = dx * side;
          const top = over.find((f) => onFloor(f, x - nx * 0.3, y - ny * 0.3));
          if (top) yield { x, y, nx, ny, h: top.h, low: w.h };
        }
        along -= len;
      }
    }
  }
}

/** The boulders along every low bank of the scene. `stony`: the bank itself is stones too, from its brim to the water. */
export function bankStones(floors: readonly BankFloor[], lawn: (mat: string) => boolean, stony = false): Scree[] {
  const out: Scree[] = [], hard = floors.filter((f) => f.mat !== 'water' && !lawn(f.mat));
  for (const p of waterside(floors, lawn, BANK.every)) {
    if (stony) for (let k = 0; k < 4; k++) {
      const a = hash(p.x + k * 5.3, p.y + 2.7), b = hash(p.y + k * 3.9, p.x), c = hash(p.x * 1.7 + k, p.y * 2.3), down = k ? 0.08 + 0.85 * b : 0.02;
      if (a < 0.8) out.push({ x: p.x + p.nx * SLOPE.out * down - p.ny * (c - 0.5), y: p.y + p.ny * SLOPE.out * down + p.nx * (c - 0.5), h: p.h - (p.h - p.low) * down - 0.08, r: 0.14 + 0.32 * c * c, seed: a });
    }
    // in groups: a slow wave along the bank says where they gather
    const group = 0.5 + 0.5 * Math.sin(p.x * 0.43 + 1.9 * Math.sin(p.y * 0.31));
    if (hash(p.x, p.y) > BANK.share * (0.7 + 0.3 * group)) continue;
    if ([0, 1, 2, 3, 4, 5, 6, 7].some((k) => { const a = (k * Math.PI) / 4, x = p.x + Math.cos(a) * BANK.clear, y = p.y + Math.sin(a) * BANK.clear; return hard.some((f) => onFloor(f, x, y)); })) continue;
    const big = hash(p.y, p.x + 3.1), r = BANK.r[0] + (BANK.r[1] - BANK.r[0]) * big * big * (0.4 + 0.6 * group), o = BANK.out[0] + (BANK.out[1] - BANK.out[0]) * hash(p.x + 7.7, p.y);
    out.push({ x: p.x + p.nx * o, y: p.y + p.ny * o, h: p.low, r, seed: hash(p.x + 1.3, p.y + 9.1) });
    if (hash(p.x + 5.5, p.y + 2.2) < BANK.above * group) out.push({ x: p.x + p.nx * 0.4 - p.ny * r, y: p.y + p.ny * 0.4 + p.nx * r, h: p.low + (p.h - p.low) * 0.45, r: BANK.r[0] + 0.25 * big, seed: hash(p.x + 4.3, p.y + 6.1) });
  }
  return out;
}

/** The grass rooted at every low bank's edge, hanging out over the earth, so the lawn doesn't end in a ruled line. */
export function bankFringe(floors: readonly BankFloor[], lawn: (mat: string) => boolean): FootTuft[] {
  const out: FootTuft[] = [];
  for (const p of waterside(floors, lawn, FRINGE.every)) {
    const tuft = (d: number, down: number) => out.push({ x: p.x + p.nx * d, y: p.y + p.ny * d, h: p.h - (p.h - p.low) * down, nx: p.nx, ny: p.ny, s: FRINGE.size[0] + (FRINGE.size[1] - FRINGE.size[0]) * hash(p.x * 2.3 + down, p.y * 0.9) });
    if (hash(p.x * 3.1, p.y * 1.7) < FRINGE.share) tuft(-0.12, 0);
    if (hash(p.x * 1.9, p.y * 4.3) < FRINGE.below) tuft(SLOPE.out * 0.45, 0.6);
  }
  return out;
}

/** The bank's earth: how far out (u) its foot stands from the lawn's edge, how rough it is (u), how fine its lumps are (1/u), and how finely it is cut (u along, rows down). */
export const SLOPE = { out: 0.95, rough: 0.8, lumps: 0.85, along: 0.45, rows: 5 };
/** Smooth noise 0..1 over the plan and the height. */
const lumps = (x: number, y: number, z: number): number => {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (t: number) => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), w = s(z - k);
  const at = (a: number, b: number, c: number) => hash(i + a + (k + c) * 17.3, j + b), mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v), mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w);
};
/**
 * A low bank's side: earth falling away from the lawn's edge to a foot out in the water, lumpy, its corners rounded by
 * the slope. `rings`: a floor's outline and its holes; `top` and `bottom` in three's y. `foot` gives the height of the
 * water below an edge (three's y), or null where no bank belongs (a wall, a cliff, another floor at the same height): that edge is
 * left out. The slope leans nowhere at a corner `pinned` answers for (a wall or a bridge starts there).
 */
export function bankSide(rings: readonly Ring[], top: number, bottom: number, foot: (ax: number, ay: number, bx: number, by: number, nx: number, ny: number) => number | null, pinned: (x: number, y: number) => boolean): { pos: number[]; index: number[]; soil: number[] } {
  const pos: number[] = [], index: number[] = [], soil: number[] = [], R = SLOPE.rows;
  const inside = (x: number, y: number) => rings.reduce((on, r) => on !== inRing(r, x, y), false);
  for (const ring of rings) {
    const n = ring.length, dir = ring.map(([ax, ay], i): [number, number] | null => {
      const [bx, by] = ring[(i + 1) % n], l = Math.hypot(bx - ax, by - ay);
      if (l < 1e-6) return null;
      const nx = -(by - ay) / l, ny = (bx - ax) / l, s = inside((ax + bx) / 2 + nx * 0.02, (ay + by) / 2 + ny * 0.02) ? -1 : 1;
      return [nx * s, ny * s];
    });
    // at a corner the slope faces between its two edges
    const corner = (i: number): [number, number] => {
      const a = dir[(i + n - 1) % n] ?? dir[i], b = dir[i] ?? a; if (!a || !b) return [0, 0];
      const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l];
    };
    for (let i = 0; i < n; i++) {
      const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % n], len = Math.hypot(bx - ax, by - ay), out = dir[i];
      const low = out && foot(ax, ay, bx, by, out[0], out[1]);
      if (!out || low == null) continue;
      const c0 = corner(i), c1 = corner((i + 1) % n), f0 = pinned(ax, ay) ? 0 : 1, f1 = pinned(bx, by) ? 0 : 1, cuts = Math.max(2, Math.ceil(len / SLOPE.along)), base = pos.length / 3;
      for (let k = 0; k <= cuts; k++) {
        const t = k / cuts, px = ax + (bx - ax) * t, py = ay + (by - ay) * t, dx = c0[0] + (c1[0] - c0[0]) * t, dy = c0[1] + (c1[1] - c0[1]) * t;
        const free = Math.max(f0 * (1 - t) + f1 * t, Math.sin(Math.PI * t) * 0.6);   // (from a pinned corner it eases out)
        let o = 0;
        for (let j = 0; j <= R; j++) {
          const d = j / R;
          o = Math.max(0, free * (SLOPE.out * d ** 1.2 + (lumps(px * SLOPE.lumps, py * SLOPE.lumps, d * 2.2) - 0.45) * SLOPE.rough * Math.min(1, d * 2.5)));
          pos.push(px + dx * o, top - (top - low) * d, py + dy * o); soil.push(1 + 0.8 * d);
        }
        pos.push(px + dx * o, bottom, py + dy * o); soil.push(1.8);   // and on down under the water
      }
      const turn = (bx - ax) * out[1] - (by - ay) * out[0] > 0, row = R + 2;   // so its faces look out over the water
      for (let k = 0; k < cuts; k++) for (let j = 0; j <= R; j++) {
        const a = base + k * row + j, b = a + row;
        if (turn) index.push(a, a + 1, b, b, a + 1, b + 1); else index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  return { pos, index, soil };
}
