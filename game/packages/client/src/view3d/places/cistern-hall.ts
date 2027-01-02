/**
 * The flooded cistern's stone, wood and metal (sim cistern.ts): walkways edged with long stones, walls with pipes and a sluice wheel in them, columns, the stairs
 * the wizards came down, and a boat. All of it is laid from the fight's own lines, in its own u: the walkways' floor at 0, z up.
 * why: design/2027-01-02-a-flooded-cistern
 */
import * as THREE from 'three';
import type { Challenge } from '@wizard-sim/sim';
import { beam, colour, dice } from '../../world/building/dress';
import { M } from '../../world/building/mesh';
import type { V3 } from '../../world/building/model';
import { lookMats, trimStone, wallStone, leafless } from '../../world/building/surface';
import { lanternIron } from '../../world/kit-lights';
import { Masonry, type Stuff } from '../masonry';

type P = readonly [number, number, number];
/** u: the water's face, and how far down stone goes under it. */
export const WATER = -0.62, BED = -1.7;
/** u: how high the walls stand, and the near one, which would hide the floor; their thickness; a pier's height before whoever stands behind it, and a column's (a wizard's head shows over both). */
export const THICK = 1.15;
const HIGH = 4.1, NEAR = 0.42, PIER = 1.75, COLUMN = 1.95;
/** u: how wide the long stones at a walkway's edge are, how far they stand out over the water, and how thick they are. */
const EDGE = 0.46, OUT = 0.07, SLAB = 0.24;
/** The pipes' middles on the far wall (x), and how high; their opening's radius. */
export const PIPES = [-8.9, -5] as const, PIPE = { up: 0.95, r: 0.82 } as const;
/** The sluice wheel on the far wall. */
const WHEEL = { x: 6.6, up: 2.1, r: 1.12 } as const;
/** Where the boat lies, its middle; half its length and width, u. The sim has it as a box. */
export const BOAT = { x: -14.05, y: -6.9, long: 1.55, wide: 0.78 } as const;

export type Cut = { x1: number; y1: number; x2: number; y2: number };
/** The walkways as the cells of a grid of their own corners: which are dry, and the lines where a dry one meets the water (the water on the side `to`). */
export function walkways(dry: readonly (readonly [number, number, number, number])[], all: readonly [number, number, number, number]): { cells: Cut[]; edges: (Cut & { to: readonly [number, number] })[]; isDry: (x: number, y: number) => boolean } {
  const cuts = (a: 0 | 1): number[] => [...new Set([all[a], all[a + 2], ...dry.flatMap((r) => [r[a], r[a + 2]])])].sort((p, q) => p - q), xs = cuts(0), ys = cuts(1);
  const isDry = (x: number, y: number): boolean => dry.some((r) => x > r[0] && x < r[2] && y > r[1] && y < r[3]), inside = (x: number, y: number): boolean => x > all[0] && x < all[2] && y > all[1] && y < all[3];
  const mid = (a: number[], k: number): number => (a[k] + a[k + 1]) / 2, cells: Cut[] = [], edges: (Cut & { to: readonly [number, number] })[] = [];
  const wet = (x: number, y: number): boolean => inside(x, y) && !isDry(x, y), e = 0.01;
  for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i + 1 < xs.length; i++) if (isDry(mid(xs, i), mid(ys, j))) cells.push({ x1: xs[i], y1: ys[j], x2: xs[i + 1], y2: ys[j + 1] });
  const run = (n: number, at: (k: number) => boolean, lay: (a: number, b: number) => void): void => { for (let k = 0, from = -1; k <= n; k++) { const on = k < n && at(k); if (on && from < 0) from = k; if (!on && from >= 0) { lay(from, k); from = -1; } } };
  for (const y of ys) for (const s of [-1, 1]) run(xs.length - 1, (k) => isDry(mid(xs, k), y - s * e) && wet(mid(xs, k), y + s * e), (a, b) => edges.push({ x1: xs[a], y1: y, x2: xs[b], y2: y, to: [0, s] }));
  for (const x of xs) for (const s of [-1, 1]) run(ys.length - 1, (k) => isDry(x - s * e, mid(ys, k)) && wet(x + s * e, mid(ys, k)), (a, b) => edges.push({ x1: x, y1: ys[a], x2: x, y2: ys[b], to: [s, 0] }));
  return { cells, edges, isDry };
}

/** What it is made of. */
export function cisternStuffs(): Record<Stuff, THREE.Material> {
  const wet = { moss: 1, foot: 0.15 }, blocks = { l: 0.86, h: 0.46, joint: 0.012, shoulder: 0.045, tone: 0.42 };
  const wall = wallStone({ ...wet, color: 0x8d93bc, relief: 2, blocks }), dark = wallStone({ moss: 1, foot: 0, color: 0x56685a, relief: 2, blocks });
  return {
    wall, shade: dark, trim: trimStone({ moss: 0.5, foot: 0, color: 0xa2a5c8, alt: undefined }), cope: trimStone({ moss: 0.9, foot: 0, color: 0x8c90b4, alt: undefined }), grey: trimStone({ moss: 0.2, foot: 0, color: 0x8287a6, alt: undefined }),
    floor: wallStone({ moss: 0.16, foot: 0, color: 0x8a8eb0, relief: 1.4, mottle: 2, blocks: { l: 0.95, h: 0.62, joint: 0.011, shoulder: 0.035, tone: 0.4, dark: 0.55 } }),
    wood: leafless(lookMats().wood), slate: new THREE.MeshBasicMaterial({ color: 0x07080c }),
    gold: new THREE.MeshStandardMaterial({ color: 0x8a6440, metalness: 0.35, roughness: 0.5, emissive: 0x3a2412, emissiveIntensity: 0.2 }), iron: lanternIron(), ice: new THREE.MeshStandardMaterial(),
  };
}

/** A round shaft of stone drums about x, y from `z0` to `z1`, each a little off the next, with a worn head. */
function shaft(q: Masonry, x: number, y: number, r: number, z0: number, z1: number, rnd: () => number): void {
  const N = 18, at = (k: number, rr: number, turn: number): [number, number] => [x + rr * Math.cos((k / N) * 2 * Math.PI + turn), y + rr * Math.sin((k / N) * 2 * Math.PI + turn)];
  const ring = (of: Stuff, ra: number, rb: number, a: number, b: number, turn: number): void => { for (let k = 0; k < N; k++) {
    // (round: each corner has the shaft's own direction)
    const lean = (ra - rb) / Math.max(0.01, b - a), to = (n: number): V3 => { const m = (n / N) * 2 * Math.PI + turn; return [Math.cos(m), Math.sin(m), lean]; }, v = ([X, Y]: [number, number], Z: number): V3 => [X / M, Y / M, Z / M], u0 = (k * ra * 2 * Math.PI) / N / M, u1 = ((k + 1) * ra * 2 * Math.PI) / N / M;
    q.add(of, { pts: [v(at(k, ra, turn), a), v(at(k + 1, ra, turn), a), v(at(k + 1, rb, turn), b), v(at(k, rb, turn), b)], out: to(k + 0.5), nor: [to(k), to(k + 1), to(k + 1), to(k)], uv: [[u0, a / M], [u1, a / M], [u1, b / M], [u0, b / M]] });
  } };
  const flat = (of: Stuff, r0: number, r1: number, z: number, turn: number): void => { for (let k = 0; k < N; k++) q.face(of, [0, 0, 1], [...at(k, r0, turn), z], [...at(k + 1, r0, turn), z], [...at(k + 1, r1, turn), z], [...at(k, r1, turn), z]); };
  ring('shade', r - 0.03, r - 0.03, z0, 0.02, 0);
  ring('shade', r - 0.05, r - 0.05, 0, z1 - 0.04, 0);
  for (let z = 0.02, k = 0; z < z1 - 0.05; k++) {
    const h = Math.min(z1 - z, 0.56 + 0.16 * rnd()), rr = r * (0.97 + 0.05 * rnd()), t = rnd() * 6, b = 0.035, of = k % 3 === 1 ? 'grey' : 'cope';
    ring(of, rr - b, rr, z, z + b, t); ring(of, rr, rr, z + b, z + h - b, t); ring(of, rr, rr - b, z + h - b, z + h, t); z += h;
  }
  // (the head: a ring of stones round a core, cut off where the vault was)
  flat('cope', r * 0.99, 0.001, z1 - 0.005, 0.2); for (let k = 0, n = Math.floor(rnd() * 3); k < n; k++) { const a = rnd() * 6, d = r * 0.4; q.box(k ? 'cope' : 'trim', x + Math.cos(a + k * 2) * d - 0.26, x + Math.cos(a + k * 2) * d + 0.26, y + Math.sin(a + k * 2) * d - 0.2, y + Math.sin(a + k * 2) * d + 0.2, z1 - 0.02, z1 + 0.1 + 0.12 * rnd()); }
}

/** A ring of stones round a hole in a wall that faces down the screen. */
function pipe(q: Masonry, x: number, far: number): void {
  const N = 14, { up, r } = PIPE, at = (a: number, g: number): [number, number] => [x + Math.cos(a) * g, up + Math.sin(a) * g], front = far + 0.34, deep = far - 1.5;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * 2 * Math.PI + 0.02, b = ((k + 1) / N) * 2 * Math.PI - 0.02, m = (a + b) / 2, o: V3 = [Math.cos(m), 0, Math.sin(m)], big = r + 0.44 + (k % 3 ? 0 : 0.05), of = k % 4 === 1 ? 'grey' : 'cope', [a0, b0, b1, a1] = [at(a, r), at(b, r), at(b, big), at(a, big)];
    const p = (c: [number, number], y: number): [number, number, number] => [c[0], y, c[1]];
    q.face(of, [0, 1, 0], p(a0, front), p(b0, front), p(b1, front), p(a1, front)); q.face(of, o, p(a1, far), p(b1, far), p(b1, front), p(a1, front));
    q.face('shade', [-o[0], 0, -o[2]], p(a0, deep), p(b0, deep), p(b0, front), p(a0, front));
    q.face(of, [Math.sin(a), 0, -Math.cos(a)], p(a0, far), p(a1, far), p(a1, front), p(a0, front)); q.face(of, [-Math.sin(b), 0, Math.cos(b)], p(b0, far), p(b1, far), p(b1, front), p(b0, front));
    q.face('slate', [0, 1, 0], [x, deep + 0.5, up], p(a0, deep + 0.5), p(b0, deep + 0.5));
  }
}

/** The far wall's face, with holes for the pipes: strips of it beside, over and under each. */
function farWall(q: Masonry, x0: number, x1: number, y: number): void {
  const wall = (a: number, b: number, z0: number, z1: number): void => { if (b - a < 0.01 || z1 - z0 < 0.01) return; const foot = Math.min(z1, 0.12); if (z0 < foot) q.face('shade', [0, 1, 0], [a, y, z0], [b, y, z0], [b, y, foot], [a, y, foot]); if (z1 > foot) { const from = Math.max(z0, foot); q.face('wall', [0, 1, 0], [a, y, from], [b, y, from], [b, y, z1], [a, y, z1]); } };
  const R = PIPE.r + 0.06; let at = x0;
  for (const p of PIPES) { wall(at, p - R, BED, HIGH); wall(p - R, p + R, PIPE.up + R, HIGH); wall(p - R, p + R, BED, PIPE.up - R); at = p + R; }
  wall(at, x1, BED, HIGH);
  for (const p of PIPES) for (let k = 0; k < 4; k++) { // the corners left round each opening
    const sx = k % 2 ? 1 : -1, sz = k < 2 ? 1 : -1, n = 6, arc = Array.from({ length: n + 1 }, (_, i): [number, number, number] => { const a = (i / n) * (Math.PI / 2); return [p + sx * Math.cos(a) * R, y, PIPE.up + sz * Math.sin(a) * R]; });
    for (let i = 0; i < n; i++) q.face('wall', [0, 1, 0], [p + sx * R, y, PIPE.up + sz * R], arc[i], arc[i + 1]);
  }
}

/** All that stands still. `f`: the fight, with its walls, water and gate. */
export function layCistern(q: Masonry, f: Challenge): void {
  const water = f.water!, [x0, y0, x1, y1] = water.in, rnd = dice('cistern'), { cells, edges } = walkways(water.dry, water.in), [gx, gy0, , gy1] = water.gate, stair = Math.min(...f.rocks!.map((r) => r[0]));
  // the walkways: paving, long stones along the water, and the wet stone under them
  for (const c of cells) q.face('floor', [0, 0, 1], [c.x1, c.y1, 0], [c.x2, c.y1, 0], [c.x2, c.y2, 0], [c.x1, c.y2, 0]);
  const along = edges.filter((e) => e.to[1]);
  for (const e of edges) {
    const [tx, ty] = e.to, flat = ty !== 0;
    if (flat) {
      const s = ty > 0 ? [e.y1 - EDGE, e.y1 + OUT] : [e.y1 - OUT, e.y1 + EDGE]; q.course('trim', 'x', e.x1, e.x2, s[0], s[1], -SLAB, 0.03, 1.7);
    } else {
      // (where it meets a stone that runs along x, that one has the corner)
      const meets = (y: number): number => (along.some((a) => a.y1 === y && a.x1 <= e.x1 && a.x2 >= e.x1 && (e.x1 - tx * 0.1 > a.x1 && e.x1 - tx * 0.1 < a.x2) && a.to[1] === (y === e.y1 ? -1 : 1)) ? EDGE : 0);
      const s = tx > 0 ? [e.x1 - EDGE, e.x1 + OUT] : [e.x1 - OUT, e.x1 + EDGE], a = e.y1 + meets(e.y1), b = e.y2 - meets(e.y2); if (b - a > 0.1) q.course('trim', 'y', a, b, s[0], s[1], -SLAB, 0.03, 1.7);
    }
    q.face('shade', [tx, ty, 0], [e.x1, e.y1, BED], [e.x2, e.y2, BED], [e.x2, e.y2, -SLAB + 0.04], [e.x1, e.y1, -SLAB + 0.04]);
  }

  // the far wall: its pipes, piers and a wide coping, here and there a stone gone
  farWall(q, x0, x1, y0); for (const p of PIPES) pipe(q, p, y0);
  const pier = (x: number, w: number): void => { q.box('shade', x - w, x + w, y0, y0 + 0.3, BED, 0.2); q.box('wall', x - w, x + w, y0, y0 + 0.28, 0.2, HIGH - 0.1); q.box('cope', x - w - 0.1, x + w + 0.1, y0, y0 + 0.4, HIGH - 0.5, HIGH); };
  for (const x of [x0 + 0.45, -2.5, 3.1, 10, x1 - 0.45]) pier(x, 0.45);
  const cope = (along: 'x' | 'y', a: number, b: number, s0: number, s1: number, z: number): void => {
    q.course('cope', along, a, b, s0, s1, z, z + 0.42, 1.9);
    for (let at = a + 0.3; at < b - 2; at += 1.6 + 3.4 * rnd()) { const l = 0.9 + 0.8 * rnd(), h = 0.16 + 0.14 * rnd(), i = 0.1 + 0.1 * rnd(); if (along === 'x') q.box('trim', at, at + l, s0 + i, s1 - i, z + 0.4, z + 0.4 + h); else q.box('trim', s0 + i, s1 - i, at, at + l, z + 0.4, z + 0.4 + h); }
  };
  cope('x', x0 - THICK, x1 + THICK, y0 - THICK, y0 + 0.2, HIGH);
  // the side walls: the left one ends at the stairs
  const side = (x: number, s: number, a: number, b: number, high: number): void => {
    q.face('shade', [-s, 0, 0], [x, a, BED], [x, b, BED], [x, b, 0.12], [x, a, 0.12]); q.face('wall', [-s, 0, 0], [x, a, 0.12], [x, b, 0.12], [x, b, high], [x, a, high]);
    cope('y', a + 0.2, b, ...(s < 0 ? [x - THICK, x + 0.16] : [x - 0.16, x + THICK]) as [number, number], high);
    q.face('wall', [0, 1, 0], [s < 0 ? x - THICK : x, b, -3], [s < 0 ? x : x + THICK, b, -3], [s < 0 ? x : x + THICK, b, high + 0.05], [s < 0 ? x - THICK : x, b, high + 0.05]);
  };
  side(x0, -1, y0, gy0 - 0.02, HIGH); side(x1, 1, y0, y1, HIGH);
for (const y of [-5.2, 0.2, 5.6]) { q.box('shade', x1 - 0.3, x1, y - 0.42, y + 0.42, BED, 0.2); q.box('wall', x1 - 0.28, x1, y - 0.42, y + 0.42, 0.2, HIGH - 0.4); q.box('cope', x1 - 0.4, x1, y - 0.52, y + 0.52, HIGH - 0.4, HIGH); }

  // the near wall: a low rim toward the floor, and its outside going down into the dark
  const nx0 = stair - 0.8, out = y1 + THICK;
  q.face('wall', [0, -1, 0], [x0, y1, 0], [x1, y1, 0], [x1, y1, NEAR], [x0, y1, NEAR]); q.course('cope', 'x', x0 - 0.3, x1 + THICK + 0.1, y1 - 0.1, out + 0.12, NEAR, NEAR + 0.3, 2.1);
  q.face('wall', [0, 1, 0], [x0 - 0.3, out, -2.6], [x1 + THICK, out, -2.6], [x1 + THICK, out, NEAR], [x0 - 0.3, out, NEAR]);

  // the stairs the wizards came down, behind the gate: a tall wall to their far side, a low one to the near
  const top = HIGH + 0.1;
  q.face('floor', [0, 0, 1], [stair, gy0, 0], [gx, gy0, 0], [gx, gy1, 0], [stair, gy1, 0]); q.face('floor', [0, 0, 1], [x0, y1 - 0.5, 0.004], [x0 + 0.01, y1 - 0.5, 0.004], [x0 + 0.01, y1, 0.004], [x0, y1, 0.004]);
  q.face('wall', [0, 1, 0], [stair - 5, gy0, 0], [gx, gy0, 0], [gx, gy0, top], [stair - 5, gy0, top]); cope('x', stair - 5, gx - THICK, gy0 - THICK, gy0 + 0.14, HIGH);
  q.course('cope', 'x', nx0 + 0.8, x0, gy1 - 0.06, y1 + THICK, NEAR, NEAR + 0.3, 1.9); q.face('wall', [0, -1, 0], [stair, gy1, 0], [x0, gy1, 0], [x0, gy1, NEAR], [stair, gy1, NEAR]); q.face('wall', [0, 1, 0], [nx0 - 4, out, -2.6], [x0, out, -2.6], [x0, out, NEAR], [nx0 - 4, out, NEAR]);
  for (let k = 0; k < 9; k++) { const a = stair + 0.7 - k * 0.55, h = 0.3 * (k + 1); q.box(k % 2 ? 'trim' : 'cope', a - 0.6, a, gy0, gy1, h - 0.34, h); }
  // (its near parapet rises with the steps, and ends the picture of them)
  const pa = stair + 0.4, pb = stair - 4.6, rise = 2.7, o = y1 + THICK;
  q.face('cope', [0.4, 0, 1], [pa, gy1, NEAR + 0.3], [pa, o, NEAR + 0.3], [pb, o, NEAR + 0.3 + rise], [pb, gy1, NEAR + 0.3 + rise]); q.face('wall', [0, 1, 0], [pa, o, NEAR], [pb, o, -2.6], [pb, o, NEAR + 0.3 + rise], [pa, o, NEAR + 0.3]); q.face('wall', [0, -1, 0], [pa, gy1, 0], [pb, gy1, 0], [pb, gy1, NEAR + 0.3 + rise], [pa, gy1, NEAR + 0.3]);
  // (a post at the foot of that parapet and one at its end, which the stones run into)
  for (const [x, h] of [[pa, NEAR + 0.62], [pb, NEAR + rise + 0.62]] as const) { q.box('wall', x - 0.36, x + 0.36, gy1 - 0.1, o + 0.04, -2.6, h); q.box('cope', x - 0.46, x + 0.46, gy1 - 0.2, o + 0.2, h, h + 0.24); }
  // the gate's own piers, and the stone over it on the far side only
  for (const [y, h] of [[gy0 - 0.3, HIGH - 0.6], [gy1 + 0.28, 1.15]] as const) { q.box('trim', gx - 0.5, gx + 0.36, y - 0.3, y + 0.28, 0, h); q.box('cope', gx - 0.6, gx + 0.46, y - 0.38, y + 0.36, h, h + 0.24); }

  // the wide piers and the columns: every box of four lines there is (the boat is one too)
  for (const b of solids(f)) {
    const [cx, cy] = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    if (Math.abs(cx - BOAT.x) < 0.5 && Math.abs(cy - BOAT.y) < 0.5) { boat(q, rnd); continue; }
    if (b[2] - b[0] < 1.6) { shaft(q, cx, cy, 0.86, BED, COLUMN, rnd); continue; }
    q.box('shade', b[0] - 0.06, b[2] + 0.06, b[1] - 0.06, b[3] + 0.06, BED, 0.1); q.box('cope', b[0] - 0.14, b[2] + 0.14, b[1] - 0.14, b[3] + 0.14, 0.1, 0.34); q.box('wall', b[0], b[2], b[1], b[3], 0.34, PIER - 0.3); q.course('trim', 'x', b[0] - 0.12, b[2] + 0.12, b[1] - 0.12, b[3] + 0.12, PIER - 0.3, PIER, 1.1);
  }
  wheel(q, y0, rnd);
}
/** The boxes of four lines among the fight's walls: [west, north, east, south]. */
export function solids(f: Challenge): [number, number, number, number][] {
  const r = f.rocks!, out: [number, number, number, number][] = [];
  for (let k = 0; k + 3 < r.length; k++) { const [a, b, c, d] = [r[k], r[k + 1], r[k + 2], r[k + 3]]; if (a[1] === a[3] && b[0] === b[2] && b[0] === a[2] && c[1] === c[3] && d[0] === a[0] && d[2] === a[0] && d[3] === c[1]) { out.push([a[0], a[1], a[2], c[1]]); k += 3; } }
  return out;
}

/** The bronze wheel that lifts the sluice, in a frame of timber. */
function wheel(q: Masonry, far: number, rnd: () => number): void {
  const { x, up, r } = WHEEL, y = far + 0.5;
  for (const s of [-1, 1]) q.timber([x + s * 1.55, far + 0.2, 0], [x + s * 1.55, far + 0.2, HIGH - 0.5], 0.36, 0.34, [0, 1, 0], '#6b4931', rnd);
  q.timber([x - 1.9, far + 0.3, HIGH - 0.72], [x + 1.9, far + 0.3, HIGH - 0.5], 0.32, 0.3, [0, 1, 0], '#7a553a', rnd); q.timber([x - 1.55, far + 0.24, 0.6], [x + 1.55, far + 0.24, 0.6], 0.3, 0.24, [0, 1, 0], '#6b4931', rnd);
  const N = 24, at = (a: number, g: number, yy: number): [number, number, number] => [x + Math.cos(a) * g, yy, up + Math.sin(a) * g];
  const ring = (a0: number, a1: number, d: number): void => { for (let k = 0; k < N; k++) { const a = (k / N) * 2 * Math.PI, b = ((k + 1) / N) * 2 * Math.PI, m = (a + b) / 2, o: V3 = [Math.cos(m), 0, Math.sin(m)]; q.face('gold', [0, 1, 0], at(a, a0, y + d), at(b, a0, y + d), at(b, a1, y + d), at(a, a1, y + d)); q.face('gold', o, at(a, a1, y - d), at(b, a1, y - d), at(b, a1, y + d), at(a, a1, y + d)); q.face('gold', [-o[0], 0, -o[2]], at(a, a0, y - d), at(b, a0, y - d), at(b, a0, y + d), at(a, a0, y + d)); } };
  ring(r - 0.16, r, 0.09); ring(0.02, 0.24, 0.14);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * 2 * Math.PI + 0.2, p = (g: number): V3 => [(x + Math.cos(a) * g) / M, y / M, (up + Math.sin(a) * g) / M]; q.add('gold', ...beam(p(0.2), p(r - 0.1), 0.1 / M, 0.1 / M, [0, 1, 0], colour('#ffffff', 'wood'), rnd)); }
  q.box('iron', x - 0.1, x + 0.1, far, y, up - 0.1, up + 0.1);
}

/** A work boat of planks, with two thwarts and a bucket in it, tied to the wall. */
function boat(q: Masonry, rnd: () => number): void {
  const { x, y, long, wide } = BOAT, S = 9, tints = ['#7d6450', '#8b705a', '#6f5846'];
  // (half its width at a height, s along it from -1 to 1; the bow is at the near end)
  const half = (s: number, h: number): number => wide * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (s + 0.55) / 1.55), 2.6))) * (s < -0.55 ? 0.82 + 0.18 * ((s + 1) / 0.45) : 1) * (0.7 + 0.3 * h), up = (s: number, h: number): number => WATER - 0.3 + h * (0.66 + 0.16 * s * s + 0.1 * Math.max(0, s));
  const pt = (s: number, h: number, e: number, thin: number): [number, number, number] => [x + e * Math.max(0, half(s, h) - thin), y + s * long, up(s, h)];
  for (let k = 0; k < S; k++) for (let h = 0; h < 3; h++) for (const e of [-1, 1]) for (const thin of [0, 0.09]) {
    const a = -1 + (k / S) * 2, b = -1 + ((k + 1) / S) * 2, p = [pt(a, h / 3, e, thin), pt(b, h / 3, e, thin), pt(b, (h + 0.94) / 3, e, thin), pt(a, (h + 0.94) / 3, e, thin)] as const;
    q.add('wood', { pts: p.map(([u, v, z]): V3 => [u / M, v / M, z / M]), out: [thin ? -e : e, 0, 0.2], uv: [[a * 2, h * 0.4], [b * 2, h * 0.4], [b * 2, h * 0.4 + 0.34], [a * 2, h * 0.4 + 0.34]], tint: colour(tints[(h + k) % 3], 'wood', thin ? 0.6 : 0.9) });
  }
  for (let k = 0; k < S; k++) for (const e of [-1, 1]) { const a = -1 + (k / S) * 2, b = -1 + ((k + 1) / S) * 2; q.add('wood', ...beam(pt(a, 1, e, 0.05).map((v) => v / M) as unknown as V3, pt(b, 1, e, 0.05).map((v) => v / M) as unknown as V3, 0.16 / M, 0.09 / M, [0, 0, 1], colour('#94785f', 'wood', 0.9 + 0.2 * rnd()), rnd)); }
  const w0 = half(-1, 1); q.timber([x - w0, y - long, WATER + 0.17], [x + w0, y - long, WATER + 0.17], 0.1, 0.66, [0, 0, 1], '#7d6450', rnd);
  for (let k = -3; k <= 3; k++) q.timber([x + k * 0.2, y - long + 0.05, WATER + 0.03], [x + k * 0.2, y + long * (0.72 - 0.05 * k * k), WATER + 0.03], 0.19, 0.06, [0, 0, 1], tints[(k + 9) % 3], rnd);
  for (const s of [-0.45, 0.25]) q.timber([x - half(s, 0.9), y + s * long, WATER + 0.27], [x + half(s, 0.9), y + s * long, WATER + 0.27], 0.34, 0.08, [0, 0, 1], '#94785f', rnd);
  bucket(q, x + 0.1, y - 0.25, WATER + 0.06);
  rope(q, [x - 0.1, y - long, WATER + 0.55], [x - 0.9, y - long - 0.3, 1.5], rnd);
}
function bucket(q: Masonry, x: number, y: number, z: number): void {
  const N = 12, h = 0.5;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * 2 * Math.PI, b = ((k + 1) / N) * 2 * Math.PI, m = (a + b) / 2, at = (t: number, r: number, zz: number): V3 => [(x + Math.cos(t) * r) / M, (y + Math.sin(t) * r) / M, zz / M];
    for (const [r, o, by] of [[1, 1, 1], [0.84, -1, 0.5]] as const) q.add('wood', { pts: [at(a, 0.24 * r, z), at(b, 0.24 * r, z), at(b, 0.32 * r, z + h), at(a, 0.32 * r, z + h)], out: [o * Math.cos(m), o * Math.sin(m), 0], tint: colour('#a5764a', 'wood', by * (k % 2 ? 1 : 0.88)) });
    q.add('wood', { pts: [at(a, 0.27, z + h), at(b, 0.27, z + h), at(b, 0.32, z + h), at(a, 0.32, z + h)], out: [0, 0, 1], tint: colour('#c08c5c', 'wood') }, { pts: [at(a, 0.26, z + 0.3), at(b, 0.26, z + 0.3), [x / M, y / M, (z + 0.3) / M]], out: [0, 0, 1], tint: colour('#1b3a3c', 'wood') });
    for (const zz of [0.08, 0.36]) { const r = 0.25 + zz * 0.16; q.add('iron', { pts: [at(a, r, z + zz), at(b, r, z + zz), at(b, r + 0.01, z + zz + 0.06), at(a, r + 0.01, z + zz + 0.06)], out: [Math.cos(m), Math.sin(m), 0] }); }
  }
}
/** A rope that hangs between two points. */
function rope(q: Masonry, a: P, b: P, rnd: () => number): void {
  const n = 7, at = (k: number): [number, number, number] => { const t = k / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - 0.9 * t * (1 - t)]; };
  for (let k = 0; k < n; k++) q.trunk(at(k), at(k + 1), 0.045, '#b79a68', rnd);
}
