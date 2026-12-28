/**
 * Where a country road's end meets another road, wheels turn off it both ways: the curves they take, for the ground map
 * to press as it presses the roads' own tracks (kit-ground.ts buildGround). A road is laid in several lines and one that
 * comes in from the side only touches the road it joins, so without these its tracks stop short and nobody seems to take it.
 * Drawn only. why: code/2026-12-28-roads-look-used
 */
export type Pt = readonly [number, number];
export interface RoadEnd { /** how its track ends there: into the turns, over `back` u; or running on at full depth, where it meets another on a bridge */ kind: 'turns' | 'runs-on'; back: number }
export interface Turns { /** by `line:end` (0 its first point, 1 its last) */ ends: Map<string, RoadEnd>; curves: Pt[][] }

/** u: how far two ends may lie apart and still meet; how near an end comes to the middle of a line it runs into; how far from the meeting a turn begins and ends; the least it needs. */
export const TURN = { ends: 6, side: 3.5, reach: 8, least: 0.8 };
/** Turns sharper than this (the cosine between coming in and going out) are taken by nobody, unless a road has no other. */
const SHARP = -0.35;

const apart = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const unit = (a: Pt, b: Pt): Pt => { const l = apart(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };

/** The point `far` u along a line from its first point (its last, where it is shorter). */
function along(line: readonly Pt[], far: number): Pt {
  for (let i = 1; i < line.length; i++) {
    const l = apart(line[i - 1], line[i]);
    if (l >= far && l > 0) { const t = far / l, a = line[i - 1], b = line[i]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
    far -= l;
  }
  return line[line.length - 1];
}
/** The line's nearest point to p, as the two lines that run away from it. */
function parted(line: readonly Pt[], p: Pt): { d: number; arms: Pt[][] } {
  let best = Infinity, at = 0, q: Pt = line[0];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l2)), c: Pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], d = apart(c, p);
    if (d < best) { best = d; at = i; q = c; }
  }
  return { d: best, arms: [[q, ...line.slice(at)], [q, ...line.slice(0, at).reverse()]] };
}

/** lines: the roads' middles; loose: which ends no other line carries on from (`line:end`); lawn: whether the ground map draws the ground there, or something lies over it (a bridge). */
export function roadTurns(lines: readonly (readonly Pt[])[], loose: ReadonlySet<string>, lawn: (x: number, y: number) => boolean): Turns {
  const ends = new Map<string, RoadEnd>(), curves: Pt[][] = [], done = new Set<string>();
  const from = (n: number, k: number): readonly Pt[] => (k ? [...lines[n]].reverse() : lines[n]);
  for (const key of loose) {
    const [n, k] = key.split(':').map(Number), mine = from(n, k), e = mine[0];
    const arms: { line: readonly Pt[]; key: string }[] = [];
    lines.forEach((line, m) => {
      if (m === n) return;
      const near = [0, 1].filter((j) => apart(from(m, j)[0], e) < TURN.ends);
      if (near.length) { for (const j of near) arms.push({ line: from(m, j), key: `${m}:${j}` }); return; }
      const side = parted(line, e); if (side.d < TURN.side) side.arms.forEach((a, j) => arms.push({ line: a, key: `${m}/${j}` }));
    });
    if (!arms.length) continue;
    if (!lawn(...e)) { ends.set(key, { kind: 'runs-on', back: 0 }); continue; }
    // (off a bridge that ends close by, wheels turn from its last board)
    const most = Math.min(TURN.reach, mine.slice(1).reduce((l, p, i) => l + apart(mine[i], p), -1));
    let back = 0; while (back < most && lawn(...along(mine, back + 0.25))) back += 0.25;
    const s = along(mine, back), into = unit(along(mine, back + 1), s);
    ends.set(key, { kind: 'turns', back });
    const turns = arms.map((a) => { const t = along(a.line, TURN.reach), home = unit(t, along(a.line, TURN.reach - 1)); return { ...a, t, home, bend: -(into[0] * home[0] + into[1] * home[1]) }; }).filter((a) => apart(s, a.t) > TURN.least), kindly = turns.filter((a) => a.bend > SHARP);
    for (const a of kindly.length ? kindly : turns) {
      const pair = [key, a.key].sort().join(' '); if (done.has(pair)) continue; done.add(pair);
      // (the corner the curve is pulled to: where the two ways would cross, ahead of both, or else where the roads meet)
      const det = into[0] * -a.home[1] + into[1] * a.home[0], dx = a.t[0] - s[0], dy = a.t[1] - s[1], u = (dx * -a.home[1] + dy * a.home[0]) / det, v = (into[0] * dy - into[1] * dx) / det, reach = TURN.reach * 1.5;
      const c: Pt = Math.abs(det) > 0.1 && u > 0 && v > 0 && u < reach && v < reach ? [s[0] + into[0] * u, s[1] + into[1] * u] : a.line[0];
      curves.push(Array.from({ length: 15 }, (_, i): Pt => { const t = i / 14, w = 1 - t; return [w * w * s[0] + 2 * w * t * c[0] + t * t * a.t[0], w * w * s[1] + 2 * w * t * c[1] + t * t * a.t[1]]; }));
    }
  }
  return { ends, curves };
}
