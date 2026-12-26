/**
 * Which way a trip goes through a generated land, and where its stops lie along it.
 *   node tools/wilds/route.mjs <from> <to>     # tries the seeds "trip 0" to "trip N" and lists the lands with a good road, best first
 * A trip ends at the land's big village (place 1). It needs a long road that fits one room (the opening is 748 x 468 u and loads
 * in every browser we have tried), with little water to cross.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** u: how long the walk should be, and the most the room may measure either way and in all. */
export const ROUTE = { long: [820, 1050], most: 700, area: 330_000 };

// (the page's own files, joined as the page joins them; in a vm context every Math call is slow, and a land takes four times as long)
const files = ['terrain.js', 'features.js', 'features/village.js'];
export const { Terrain, Features } = new Function(`${files.map((f) => fs.readFileSync(path.join(HERE, 'land', f), 'utf8')).join('\n;\n')}; return { Terrain, Features };`)();
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The land of a seed with its villages in it. */
export const land = (seed) => Features.apply(Terrain.make(/^\d+$/.test(seed) ? +seed : seed));

/** The points of a line, `step` u apart. */
export function evenly(pts, step) {
  const out = [pts[0]];
  let left = step;
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1];
    const b = pts[i];
    for (let d = dist(a, b); d >= left; d = dist(a, b)) {
      a = [a[0] + (b[0] - a[0]) * left / d, a[1] + (b[1] - a[1]) * left / d];
      out.push(a);
      left = step;
    }
    left -= dist(a, b);
  }
  return out;
}

/** A line of points 2 u apart without its dead ends: two of a land's roads can share their last stretch, and joined there they would lead a party in and back out the same way. */
export function noDeadEnds(pts) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    out.push(pts[i]);
    for (let j = pts.length - 1; j > i + 6; j--) if (dist(pts[i], pts[j]) < 5) { i = j - 1; break; }
  }
  return out;
}

/** The best road to the big village in this land, as points 2 u apart, or null. */
export function route(L) {
  const all = [];
  const walk = (at, used, pts, seen) => {
    if (used.length) all.push(pts);
    if (used.length === 4) return;
    L.roads.forEach((r, i) => {
      const to = r.a === at ? r.b : r.b === at ? r.a : -1;
      if (to >= 0 && !used.includes(i) && !seen.includes(to)) walk(to, [...used, i], [...pts, ...(r.a === at ? r.pts : [...r.pts].reverse())], [...seen, to]);
    });
  };
  walk(1, [], [], [1]);
  let best = null;
  for (const raw of all) {
    // (the lines are walked from the village out; the trip comes the other way)
    const whole = evenly(raw.filter((p, i) => !i || dist(p, raw[i - 1]) > 0.01), 2), cut = noDeadEnds(whole), even = cut.length < whole.length ? evenly(cut, 2) : whole;
    for (let long = ROUTE.long[0]; long <= ROUTE.long[1]; long += 60) {
      const pts = even.slice(0, long / 2);
      if (pts.length < long / 2) break;
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), w = Math.max(...xs) - Math.min(...xs) + 120, h = Math.max(...ys) - Math.min(...ys) + 120;
      if (Math.max(w, h) > ROUTE.most || w * h > ROUTE.area) continue;
      // stretches that come near each other again would show one another over the hedge
      let near = 0;
      for (let i = 0; i < pts.length; i += 8) for (let j = i + 60; j < pts.length; j += 8) if (dist(pts[i], pts[j]) < 60) near++;
      const wet = pts.filter((p) => L.lerpAt(L.riverD, ...p) < 1).length, high = pts.map((p) => L.height(...p)), climb = Math.max(...high) - Math.min(...high);
      const across = pts.filter((p, i) => i > 4 && Math.abs(p[0] - pts[i - 5][0]) > Math.abs(p[1] - pts[i - 5][1])).length / pts.length;
      const cost = near * 12 + wet * 6 + climb * 1.2 + (w * h) / 9000 - across * 60;
      if (!best || cost < best.cost) best = { cost, pts: [...pts].reverse(), w: Math.round(w), h: Math.round(h), long, near, wet, climb: Math.round(climb), across: +across.toFixed(2) };
    }
  }
  return best;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [from = 0, to = 40] = process.argv.slice(2).map(Number), rows = [];
  for (let n = from; n < to; n++) {
    const L = land(`trip ${n}`), r = route(L);
    if (r) { const { pts, ...row } = r; rows.push({ seed: `trip ${n}`, ...row, cost: Math.round(row.cost), story: L.story.kind }); }
  }
  rows.sort((a, b) => a.cost - b.cost).slice(0, 8).forEach((r) => console.log(JSON.stringify(r)));
}
