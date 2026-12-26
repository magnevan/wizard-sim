/**
 * What gathers at a house's foot in its look (looks.ts `yard`): firewood stacked along a blind stretch of wall or in an
 * open shed, boards leaning on it, stones half sunk in the ground beside it, moss on them and mushrooms between. So a
 * house looks lived in and stood there a while, not set down on the grass. Drawn only, like everything a look adds: a
 * wizard walks up to the wall as before, so nothing here reaches far from it.
 * why: code/2026-12-26-a-houses-foot
 */
import { add, boulder, inPoly, colour, dice, dot, log, beam, mix, shade, unit, type Rnd, type Site, type Wall } from './dress';
import { groundDoors } from './contact';
import type { Look } from './looks';
import { onPosts, type Face, type Pt, type V3 } from './model';

/** The tallest a stack of firewood stands, how far it comes out from the wall's dressing, and the shortest stretch it fills (m). */
const STACK = { tall: 0.8, deep: 0.34, least: 1.3 };
export type Foot = { wood: Face[]; rough: Face[]; turf: Face[]; snow: Face[] };

/** Firewood against a wall from t0 to t1, `out` metres off it, its cut ends showing: rows in each other's gaps, stepping in as they rise. */
function stack(w: Wall, t0: number, t1: number, tall: number, out: number, deep: number, tints: string[], ends: string[], rnd: Rnd): Face[] {
  const faces: Face[] = [], r = 0.085, rows = Math.max(2, Math.round(tall / (r * 1.75)));
  for (let k = 0; k < rows; k++) {
    // (each end falls away in its own steps, so no two stacks have one outline)
    const n = Math.floor((t1 - t0) / (r * 2)) - k * 0.5, lo = t0 + r * (1 + k), miss = k > rows - 3 ? 0.18 : 0.03;
    for (let j = 0; j < n - k * 0.5; j++) {
      if (rnd() < miss && k) continue;
      const t = lo + j * r * 2, z = r + k * r * 1.75, q = r * (0.82 + rnd() * 0.3), reach = deep * (0.85 + rnd() * 0.3), tint = shade(tints, 'wood', rnd, 0.2);
      // (its far end stands against the wall, and inside the stack only its cut end shows, so the rest is left out)
      const inside = k < rows - 3 && j > 0 && j + 1 < n - k * 0.5;
      const all = log(w.at(t, z, out - 0.05), w.at(t + (rnd() - 0.5) * 0.03, z + (rnd() - 0.5) * 0.02, out + reach), q, tint, shade(ends, 'wood', rnd, 0.14), rnd);
      faces.push(...all.filter((f) => f.pts.length > 4 ? dot(f.out, [w.n[0], w.n[1], 0]) > 0 : !inside && f.out[2] > -0.5));
    }
  }
  return faces;
}
/** One mushroom on the ground at `c`, its cap `r` across the middle. */
function mushroom(c: V3, r: number, cap: V3, stem: V3): Face[] {
  const N = 7, out: Face[] = [], tall = r * 1.5, ring = (f: number, z: number, k: number): V3 => { const a = (2 * Math.PI * k) / N; return add(c, [[Math.cos(a), Math.sin(a), 0], r * f], [[0, 0, 1], z]); };
  for (let k = 0; k < N; k++) {
    const a = (2 * Math.PI * (k + 0.5)) / N, o: V3 = [Math.cos(a), Math.sin(a), 0];
    out.push({ pts: [ring(0.36, -0.03, k), ring(0.36, -0.03, k + 1), ring(0.28, tall, k + 1), ring(0.28, tall, k)], out: o, tint: stem });
    out.push({ pts: [ring(1, tall, k), ring(1, tall, k + 1), ring(0.62, tall + r * 0.55, k + 1), ring(0.62, tall + r * 0.55, k)], out: unit([o[0], o[1], 0.7]), tint: cap });
    out.push({ pts: [ring(0.62, tall + r * 0.55, k), ring(0.62, tall + r * 0.55, k + 1), add(c, [[0, 0, 1], tall + r * 0.75])], out: unit([o[0] * 0.3, o[1] * 0.3, 1]), tint: mix(cap, [1, 1, 1], 0.08) });
  }
  return out;
}

/** The stretches of a wall with an open shed or a porch built against them (m along it): what stands there is the shed's own. */
function porched(s: Site, w: Wall): [number, number][] {
  const sheds = s.doc.volumes.filter((o) => o !== s.v && onPosts(o) && o.poly.length >= 3).map((o) => o.poly.map((q): Pt => [q[0] * s.doc.cell, q[1] * s.doc.cell])), out: [number, number][] = [];
  for (const pl of sheds) { const on = Array.from({ length: Math.ceil(w.len / 0.1) }, (_, k) => k * 0.1 + 0.05).filter((t) => { const p = w.at(t, 0, 0.2); return inPoly(pl, [p[0], p[1]]); }); if (on.length) out.push([on[0] - 0.3, on[on.length - 1] + 0.3]); }
  return out;
}

/**
 * Everything at the foot of one volume that stands on the ground. `proud`: how far its walls' dressing stands out;
 * `open`: its walls with no wall in them (an open shed's), by index; `backed`: those that are the wall of the house it is built against.
 */
export function atFoot(s: Site, look: Look, proud: number, open: ReadonlySet<number>, backed: ReadonlySet<number>, seed: string): Foot {
  const y = look.yard, o: Foot = { wood: [], rough: [], turf: [], snow: [] };
  if (!y) return o;
  const rnd = dice(`${seed}/yard`), base = s.v.base, out = Math.max(proud, look.foot ? look.foot.proud : 0), logsOf = look.walls.kind === 'logs' ? look.walls : null, bark = y.bark, ends = logsOf?.ends ?? y.ends;
  const taken = s.walls.map((w) => porched(s, w)), clear = (w: Wall, t: number, by: number) => t > by && t < w.len - by && taken[w.i].every(([a, b]) => t < a - by || t > b + by) && s.free(w, base + 0.02, base + 0.5, 0.25).some(([a, b]) => a <= t - by && b >= t + by);
  if (open.size) {
    // an open shed keeps its wood dry inside, along the wall it has at its back
    const back = s.walls.filter((w) => !open.has(w.i)).sort((a, b) => b.len - a.len)[0], thick = s.v.arcade?.thick ?? 0;
    if (back) {
      const deep = backed.has(back.i) ? out : thick, inner: Wall = { ...back, n: [-back.n[0], -back.n[1]], at: (t, z, by = 0) => back.at(t, z, -deep - by) }, wide = back.len - thick * 2;
      // (clear of the house's door, where the shed is a porch)
      let room: [number, number][] = [[thick + 0.12, thick + wide * (0.55 + rnd() * 0.4)]];
      let door = false;
      for (const d of groundDoors(s.doc)) {
        const on = d.map(([x, y]) => [(x - back.a[0]) * back.d[0] + (y - back.a[1]) * back.d[1], (x - back.a[0]) * back.n[0] + (y - back.a[1]) * back.n[1]]);
        if (on.some(([, off]) => Math.abs(off) > 0.1)) continue;
        const x0 = Math.min(on[0][0], on[1][0]) - 0.35, x1 = Math.max(on[0][0], on[1][0]) + 0.35;
        if (x1 > 0 && x0 < back.len) { if (!door) room = [[thick + 0.12, back.len - thick - 0.12]]; door = true; room = room.flatMap(([a, b]): [number, number][] => [[a, Math.min(b, x0)], [Math.max(a, x1), b]]); }
      }
      for (const [a, b] of room) if (b - a > 0.5) o.wood.push(...stack(inner, a, b, 0.95, 0.06, 0.5, bark, ends, rnd));
    }
  } else {
    // firewood under the eaves, on the longest blind stretches, the house's front before its back; under a window it stops at the sill
    let left = rnd() < y.wood ? (rnd() < 0.35 ? 2 : 1) : 0;
    const runs = s.walls.flatMap((w) => s.free(w, base + 0.02, base + STACK.tall + 0.05, 0.3).flatMap((x) => taken[w.i].reduce((left, [p, q]) => left.flatMap(([a, b]): [number, number][] => [[a, Math.min(b, p)], [Math.max(a, q), b]]).filter(([a, b]) => b > a), [x] as [number, number][])).map(([a, b]) => ({ w, a: Math.max(a, 0.3), b: Math.min(b, w.len - 0.3) }))).filter((x) => x.b - x.a > STACK.least).sort((p, q) => q.b - q.a - (p.b - p.a) + (q.w.n[1] - p.w.n[1]) * 0.8 + (rnd() - 0.5) * 1.5);
    for (const { w, a, b } of runs) {
      if (!left) break;
      const long = Math.min(b - a, 1.3 + rnd() * 1.4), from = rnd() < 0.5 ? a : b - long;
      o.wood.push(...stack(w, from, from + long, STACK.tall * (0.65 + rnd() * 0.35), out, STACK.deep, bark, ends, rnd));
      taken[w.i].push([from, from + long]); left--;
    }
    // boards and poles leaning on the wall, clear of its windows and their open shutters
    for (const w of s.walls) {
      if (rnd() > y.lean) continue;
      const t = 0.5 + rnd() * (w.len - 1), tall = Math.min(1.9, (s.v.top - base) * 0.68);
      if (!clear(w, t, 0.35) || !s.free(w, base + 0.1, base + tall, look.openings.shutters === 'none' ? 0.05 : 0.5).some(([a, b]) => a <= t - 0.4 && b >= t + 0.4)) continue;
      const n = 2 + Math.floor(rnd() * 2);
      for (let k = 0; k < n; k++) { const x = t + (k - (n - 1) / 2) * 0.2, up = tall * (0.75 + rnd() * 0.25), wo: V3 = unit([w.n[0], w.n[1], 0.25]); o.wood.push(...beam(w.at(x + (rnd() - 0.5) * 0.12, base - 0.03, out + 0.32 + rnd() * 0.08), w.at(x + (rnd() - 0.5) * 0.25, base + up, out + 0.05 + k * 0.03), 0.13 + rnd() * 0.05, 0.045, wo, shade(bark, 'wood', rnd, 0.2), rnd)); }
      taken[w.i].push([t - 0.4, t + 0.4]);
    }
  }
  // stones half sunk in clumps, most of them at a corner round one big one, with moss on them and mushrooms beside; the wall between is left bare
  const corner = s.walls.map(() => rnd() < y.stones * 0.6);
  for (const w of s.walls) {
    if (open.has(w.i)) continue;
    const clumps = [...(corner[w.i] ? [{ t: 0.1, big: true }] : []), ...(rnd() < y.stones * w.len * 0.07 ? [{ t: w.len * (0.2 + rnd() * 0.6), big: rnd() < 0.3 }] : [])];
    for (const { t: mid, big } of clumps) {
      const n = 2 + Math.floor(rnd() * 3), laid: { c: V3; size: number }[] = [], first = big ? (0.3 + rnd() * 0.14) * (y.big ?? 1) : 0.18 + rnd() * 0.08;
      for (let k = 0; k < n; k++) {
        const size = k ? 0.1 + rnd() * 0.1 : first, t = mid + (k ? (rnd() < 0.5 ? -1 : 1) * (first + size * (0.6 + rnd())) : 0), by = Math.min(w.len, Math.max(0, t));
        if (taken[w.i].some(([a, b]) => t > a - size && t < b + size) || !s.free(w, base + 0.02, base + 0.5, 0.35).some(([a, b]) => by >= a - 0.01 && by <= b + 0.01)) continue;
        const c = w.at(t, base + size * 0.08, out + size * 0.5 + (k ? rnd() * 0.25 : 0));
        laid.push({ c, size });
        o.rough.push(...boulder(c, size, shade((look.foot ?? look.chimney).tints, 'rough', rnd), rnd).rough);
        const over = y.snow ?? y.moss;
        if (over && (k === 0 || rnd() < 0.5)) o[y.snow ? 'snow' : 'turf'].push(...boulder(add(c, [[0, 0, 1], size * 0.16], [[w.n[0], w.n[1], 0], -size * 0.1]), size * 0.86, shade(over, y.snow ? 'snow' : 'turf', rnd), rnd).rough.filter((f) => f.pts.length > 3 || f.pts.some((p) => p[2] > c[2] + size * 0.2)));
      }
      if (!laid.length || !y.mushrooms || rnd() > 0.75) continue;
      // (one family of them, close together on one side of the clump)
      const cap = shade(y.mushrooms, 'wood', rnd, 0.1), stem = colour('#e9dcc0', 'wood'), side = (rnd() < 0.5 ? -1 : 1) * (first + 0.25);
      for (let j = 4 + Math.floor(rnd() * 4); j > 0; j--) { const t = mid + side + (rnd() - 0.5) * 0.5, g = w.at(t, base, out + 0.1 + rnd() * 0.4); if (laid.every(({ c, size }) => Math.hypot(g[0] - c[0], g[1] - c[1]) > size * 1.15) && clear(w, Math.min(w.len - 0.01, Math.max(0.01, t)), 0)) o.wood.push(...mushroom(g, 0.07 + rnd() * rnd() * 0.12, cap, stem)); }
    }
  }
  return o;
}
