/**
 * What the signposts of a wide land say to whoever steps up to one: each way that leads from it, and the nearest places that way which
 * people go to. It is worked out from the land's roads and the posts that stand in its scene, so nothing of it is in the sim, and the
 * words point along the road and not over the hills. What a sign doesn't know is where the goblins are.
 * why: design/2027-01-02-signposts-say-where-the-roads-go
 */
import { STOPS, WAYS, markerOf, type FolkLine, type RoomDef, type World } from '@wizard-sim/sim';
import { linesOf, type LandScene } from './land-map';

type Pt = readonly [number, number];
/** u from a post that it is read at; u between two roads' points that are one crossing; u along a road that says which way it sets off; the turn (radians) between two of them that is one way still; places to a way, and ways to a post. */
const READS = 5, MEETS = 13, SETS_OFF = 16, SAME = 0.6, PLACES = 2, MOST = 4;
/** The places a sign has, by stop, and what it calls them. */
const CALLED: Readonly<Record<string, string>> = { town: 'the town', barrow: 'the old stones', oldstones: 'the old stones', bridge: 'the bridge', mine: 'the mine', fort: 'the fort', lake: 'the lake', doorkeepers: 'the old gate', hut: 'the farmhouse', farm: 'the farm' };
const VILLAGES = ['calm', 'calm2', 'village', 'besieged', 'taken'] as const;
/** What a way is called that leads to no place on this land. */
const OUT = 'the road out';
const dist = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The places of this land that its signs name. Two villages are told apart by where they lie from each other, more of them by which is meant from there. */
export function signPlaces(def: RoomDef): { at: Pt; name: string }[] {
  const out: { at: Pt; name: string }[] = [], homes: Pt[] = [];
  for (const id of VILLAGES) { const m = markerOf(def, id); if (m && homes.every((h) => dist(h, [m.x, m.y]) > 30)) homes.push([m.x, m.y]); }
  homes.forEach((at) => {
    const other = homes.length === 2 ? homes.find((h) => h !== at)! : undefined, dx = other ? at[0] - other[0] : 0, dy = other ? at[1] - other[1] : 0;
    out.push({ at, name: !other ? (homes.length > 2 ? 'a village' : 'the village') : `the ${Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : dy > 0 ? 'south' : 'north'} village` });
  });
  for (const s of STOPS) { const m = CALLED[s.id] ? markerOf(def, s.at) : undefined; if (m) out.push({ at: [m.x, m.y], name: CALLED[s.id] }); }
  for (let n = 0, m = markerOf(def, 'onward-0'); m; m = markerOf(def, `onward-${++n}`)) out.push({ at: [m.x, m.y], name: OUT });
  return out;
}

/** What the post at `post` says, or '' where no road leads anywhere from it. */
export function signWords(def: RoomDef, post: Pt): string {
  const { roads, tracks } = linesOf(def), at: Pt[] = [], next: [number, number][][] = [], line: number[] = [];
  const join = (a: number, b: number): void => { const d = dist(at[a], at[b]); next[a].push([b, d]); next[b].push([a, d]); };
  [...roads, ...tracks].forEach((pts, l) => pts.forEach((p, n) => { at.push(p); next.push([]); line.push(l); if (n) join(at.length - 2, at.length - 1); }));
  // (a road ends at a crossing or beside another road's line: joined to the nearest point of each that is there)
  for (let i = 0; i < at.length; i++) {
    if (i && i < at.length - 1 && line[i - 1] === line[i] && line[i + 1] === line[i]) continue;
    const near = new Map<number, number>();
    for (let j = 0; j < at.length; j++) if (line[j] !== line[i] && dist(at[i], at[j]) < MEETS && dist(at[i], at[j]) < (near.has(line[j]) ? dist(at[i], at[near.get(line[j])!]) : Infinity)) near.set(line[j], j);
    for (const j of near.values()) join(i, j);
  }
  const close = (p: Pt): number => at.reduce((best, q, n) => (dist(q, p) < dist(at[best], p) ? n : best), 0);
  if (!at.length) return '';
  const from = close(post), far = at.map(() => Infinity), by = at.map(() => -1), left = new Set([from]);
  far[from] = 0;
  while (left.size) {
    let i = -1; for (const q of left) if (i < 0 || far[q] < far[i]) i = q;
    left.delete(i);
    for (const [j, d] of next[i]) if (far[i] + d < far[j]) { far[j] = far[i] + d; by[j] = i; left.add(j); }
  }
  const ways: { a: number; places: { name: string; far: number }[] }[] = [];
  for (const { name, at: p } of signPlaces(def).map((q) => ({ ...q, to: close(q.at) })).filter((q) => far[q.to] < Infinity && far[q.to] > SETS_OFF / 2).sort((a, b) => far[a.to] - far[b.to])) {
    let i = close(p), first = i;
    const d = far[i];
    while (i !== from) { if (far[i] >= SETS_OFF || first === close(p)) first = i; i = by[i]; if (far[i] < SETS_OFF && far[first] >= SETS_OFF) break; }
    const a = Math.atan2(at[first][1] - at[from][1], at[first][0] - at[from][0]), way = ways.find((q) => Math.abs(Math.atan2(Math.sin(q.a - a), Math.cos(q.a - a))) < SAME);
    if (!way) ways.push({ a, places: [{ name, far: d }] }); else if (name !== OUT && way.places[0].name === OUT) way.places = [{ name, far: d }]; else if (name !== OUT && way.places.length < PLACES && way.places.every((q) => q.name !== name)) way.places.push({ name, far: d });
  }
  const upper = (s: string): string => s[0].toUpperCase() + s.slice(1);
  return ways.slice(0, MOST).map(({ a, places }) => `${upper(WAYS[Math.round(((a / (Math.PI * 2) + 1) % 1) * 8) % 8])}, ${places.map((p) => p.name).join(' and ')}.`).join(' ');
}

let read: { scene: LandScene; posts: { at: Pt; text: string }[] } | undefined;
/** The posts of this land, with what each says. */
export function postsOf(def: RoomDef, scene: LandScene): readonly { at: Pt; text: string }[] {
  if (read?.scene !== scene) read = { scene, posts: scene.instances.filter((it) => it.p === 'dress.signpost').map((it) => { const at: Pt = [it.x - scene.size[0] / 2, it.y - scene.size[1] / 2]; return { at, text: signWords(def, at) }; }).filter((p) => p.text) };
  return read.posts;
}
/** The signpost that one of these seats stands by. */
export function signLine(w: World, seats: readonly number[], scene: LandScene | undefined): FolkLine | undefined {
  if (!w.trip || !scene || !markerOf(w.def, 'road-0-0')) return undefined;
  const post = postsOf(w.def, scene).find(({ at }) => seats.some((s) => dist(at, [w.bodies.x[s], w.bodies.y[s]]) < READS));
  return post && { key: `sign/${post.at[0]}`, who: 'The signpost', text: post.text, body: -1, at: post.at };
}
