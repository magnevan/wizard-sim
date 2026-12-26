/**
 * A piece of a generated land with several of its places and all the roads between them, for a room with more than one way through it.
 *   node tools/wilds/region.mjs <from> <to>     # tries the seeds "trip 0" to "trip N" and lists the lands with a good piece, best first
 */
import { fileURLToPath } from 'node:url';
import { dist, evenly, land } from './route.mjs';

/** u: the most a piece may measure either way, and in all. */
export const REGION = { most: 1000, area: 760_000 };

/** A land's big village and the others, as numbers of places. */
export const villagesOf = (L) => new Map(L.sights.filter((o) => o.f.id === 'village').map((o) => [o.spot.place, o.spot]));

/** The pieces of a land that fit one room: places and roads, best first. Roads that close a circle count most, then villages, then places. */
export function pieces(L) {
  const n = L.places.length, village = villagesOf(L), out = [];
  for (let bits = 1; bits < 1 << n; bits++) {
    const has = (p) => !!(bits & (1 << p)), roads = L.roads.map((r, i) => i).filter((i) => has(L.roads[i].a) && has(L.roads[i].b)), of = [...Array(n).keys()].filter(has);
    if (of.length < 3 || !of.some((p) => village.has(p)) || of.every((p) => village.has(p))) continue;
    const seen = new Set([of[0]]);
    for (let again = true; again;) { again = false; for (const i of roads) { const { a, b } = L.roads[i]; if (seen.has(a) !== seen.has(b)) { seen.add(a).add(b); again = true; } } }
    if (seen.size !== of.length) continue;
    const pts = roads.flatMap((i) => L.roads[i].pts), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), w = Math.max(...xs) - Math.min(...xs) + 150, h = Math.max(...ys) - Math.min(...ys) + 150;
    if (Math.max(w, h) > REGION.most || w * h > REGION.area) continue;
    const loops = roads.length - of.length + 1, villages = of.filter((p) => village.has(p)).length, long = roads.reduce((sum, i) => sum + evenly(L.roads[i].pts, 4).length * 4, 0);
    const high = pts.map((p) => L.height(...p)).sort((a, b) => a - b), climb = high[Math.floor(high.length * 0.95)] - high[Math.floor(high.length * 0.05)];
    out.push({ places: of, roads, w: Math.round(w), h: Math.round(h), loops, villages, long, climb: Math.round(climb), score: Math.min(loops, 3) * 40 + villages * 22 + of.length * 12 + Math.min(long, 3200) / 50 - climb * 1.2 });
  }
  return out.sort((a, b) => b.score - a.score);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [from = 0, to = 40] = process.argv.slice(2).map(Number), rows = [];
  for (let n = from; n < to; n++) { const best = pieces(land(`trip ${n}`))[0]; if (best) rows.push({ seed: `trip ${n}`, ...best, score: Math.round(best.score) }); }
  rows.sort((a, b) => b.score - a.score).slice(0, 14).forEach((r) => console.log(JSON.stringify(r)));
}
