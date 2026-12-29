/**
 * The broken tree on the lamps' land that Egil sits up in, who shot the stag: a free spot beside the road between the town and the old
 * stones, found as the land is loaded, so lands dealt before he was thought of have him too. why: design/2026-12-29-the-lamps
 */
import { PASSED } from './carter-road';
import { CELL } from './config';
import { len } from './geom';
import { far } from './night-road';
import type { MarkerDef, RoomDef, Seg } from './room';

export const HUNTER = {
  /** u from the middle of the road to his tree, u it keeps from every stop, from the way Bo's cart goes, from walls and other trees, and from any road. */
  off: 5.2, clear: 34, cart: 14, free: 3.6, road: 4.6,
  /** The trunk: u from its middle that nobody walks into, and u up that he sits. */
  r: 0.95, up: 2.75,
} as const;

const near = ([ax, ay, bx, by]: Seg, x: number, y: number): number => { const dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return len(ax + dx * k - x, ay + dy * k - y); };

/** The land with the marker `egil` and his trunk in the way there; as it was, if there is no such spot or it isn't this story's. */
export function withHunter(def: RoomDef): RoomDef {
  const by: Readonly<Record<string, MarkerDef | undefined>> = Object.fromEntries(def.markers.map((m) => [m.id, m])), { town, stag } = by;
  if (!by['tale-lamps'] || !town || !stag || by.egil) return def;
  const H = HUNTER, stops = def.markers.filter((m) => !PASSED.test(m.id)), cart = def.markers.filter((m) => m.id.startsWith('bo-way-')), paths = def.markers.filter((m) => /^(road|way|track|lane)-/.test(m.id));
  const floor = (x: number, y: number): boolean => def.terrain[Math.floor((y + def.h / 2) / CELL)]?.[Math.floor((x + def.w / 2) / CELL)] === '.';
  const open = (x: number, y: number): boolean => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (!floor(x + a * H.r, y + b * H.r)) return false; return paths.every((m) => len(m.x - x, m.y - y) > H.road) && ![...def.rock, ...def.propRock].some((s) => near(s, x, y) < H.free); };
  let best: { x: number; y: number; p: MarkerDef; q: MarkerDef } | undefined, least = Infinity;
  for (let r = 0; by[`road-${r}-0`]; r++) for (let n = 1; by[`road-${r}-${n}`]; n++) {
    const p = by[`road-${r}-${n - 1}`]!, q = by[`road-${r}-${n}`]!, d = far(p, q);
    if (d < 1 || stops.some((s) => far(s, p) < H.clear) || cart.some((s) => far(s, p) < H.cart)) continue;
    // (the road above it on the screen would be hidden behind it)
    for (const side of [1, -1]) {
      const x = p.x + ((q.y - p.y) / d) * H.off * side, y = p.y - ((q.x - p.x) / d) * H.off * side, how = far(p, town) * 1.2 + far(p, stag) + (y > p.y ? 60 : 0);
      if (how < least && open(x, y)) { least = how; best = { x, y, p, q }; }
    }
  }
  if (!best) return def;
  const { x, y, p, q } = best, put = (id: string, a: number, b: number): MarkerDef => ({ id, x: a, y: b });
  // (six sides, none of them along the grid: flow.ts reads those as a bridge's rails)
  const at = (n: number): [number, number] => [x + H.r * RING[n % 6][0], y + H.r * RING[n % 6][1]];
  const trunk = RING.map((_, n): Seg => [...at(n), ...at(n + 1)]);
  return { ...def, propRock: [...def.propRock, ...trunk], markers: [...def.markers, put('egil', x, y), put('egil-0', x, y), ...['calm-egil', 'calm-egil-still'].flatMap((id) => [put(`before-${id}`, p.x, p.y), put(`behind-${id}`, q.x, q.y)])] };
}
const RING = [[0.966, 0.259], [0.259, 0.966], [-0.707, 0.707], [-0.966, -0.259], [-0.259, -0.966], [0.707, -0.707]] as const;
