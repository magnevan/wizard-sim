/**
 * The old wood: a quiet stretch of the road where the trees are older than it is. Their roots have broken its paving and arch over it, the
 * ground is forest floor, and nobody waits there. A road has one, in the longest gap between its stops (docs/presentation/art-direction.md).
 */
import { dist } from './route.mjs';

/** Points of the road (2 u apart): the shortest gap worth a wood, and the longest wood. */
const LEAST = 22, MOST = 60;

/** The road's points [a, b] that lie in the old wood, or null where no gap is long enough. `busy` lists what must stay as it is: [the road's point, u to keep clear of it]. */
export function oldWood(last, busy) {
  const shut = new Uint8Array(last + 1);
  for (const [i, u] of [[0, 40], [last, 60], ...busy]) for (let k = Math.max(0, Math.floor(i - u / 2)); k <= Math.min(last, i + u / 2); k++) shut[k] = 1;
  let best = null;
  for (let i = 0; i <= last; i++) if (!shut[i]) { let j = i; while (j < last && !shut[j + 1]) j++; if (!best || j - i > best[1] - best[0]) best = [i, j]; i = j; }
  if (!best || best[1] - best[0] < LEAST) return null;
  const spare = Math.max(0, best[1] - best[0] - MOST) >> 1;
  return [best[0] + spare, best[1] - spare];
}

/**
 * What there is to find off the road, one to a wood: [piece, u to the right of its middle, u below it, u it needs, how it stands]. Each says who
 * was here. `lamp` pieces are lit already, and show through the mist.
 */
const FINDS = {
  // a wagon left on the road when the trees were young: one has come up through it
  wagon: [['setpiece.tree-old', 0, -4.6, 3, {}], ['dress.quarry-wagon', 4.6, -1.6, 1.8, { turn: 205, name: 'a wagon the roots have taken' }], ['dress.crates', -4.4, 0.2, 1.2, { turn: 'S' }], ['dress.barrel', 1, 1.4, 0.8, {}], ['dress.mossy-log', -5.4, 3.6, 1.4, { turn: 20 }]],
  // somebody lives in a hollow trunk
  home: [['dress.hollow-log', 0, -2.4, 3.4, { turn: 172, name: 'a hollow trunk somebody lives in' }], ['dress.lantern-post', 5.8, -2, 0.7, { turn: 'S' }], ['dress.camp-stool', 1.6, 1.6, 0.6, { turn: 'S' }], ['dress.cauldron', -1.4, 2, 1, { turn: 'S' }], ['dress.cabbage-bed', -6.6, 1, 1.8, { turn: 'S' }], ['dress.barrel', 4.4, 0.6, 0.7, {}]],
  // the oldest trees stand round it, and were planted so
  ring: [...[0, 1, 2, 3, 4].map((q) => ['setpiece.tree-old', Math.cos(-0.35 - q * 0.61) * 10.5, Math.sin(-0.35 - q * 0.61) * 9, 2.6, {}]), ['dress.statue-founder', 0, -2.6, 1.6, { turn: 'S', scale: 1.3, name: 'whoever planted the ring' }], ['setpiece.meadow-flowers', -3.4, 0.6, 0.8, {}], ['setpiece.meadow-flowers', 3.2, 0.2, 0.8, {}]],
  // graves between the roots, and a light somebody keeps
  graves: [['setpiece.tree-old', 0, -6, 3, {}], ['dress.headstone-round', -4.6, -1.4, 0.7, { turn: 172, name: 'a headstone' }], ['dress.headstone-cross', -1.7, 0.2, 0.7, { turn: 184, name: 'a headstone' }], ['dress.headstone-broken', 1.5, 0.3, 0.7, { turn: 176, name: 'a headstone' }], ['dress.lantern-post', 5, -1, 0.7, { turn: 'S' }], ['setpiece.meadow-flowers', -1.4, 2.8, 0.8, {}]],
  // a door in the wood, older than the trees on either side of it
  door: [['dress.stone-doorway', 0, -2.4, 1.8, { turn: 'S', name: 'a doorway between two trunks' }], ['setpiece.tree-old', -7.6, -4, 2.8, {}], ['setpiece.tree-old', 7.6, -4.6, 2.8, {}], ['dress.quarry-rubble', 3.6, 1.4, 1.3, { scale: 0.7, turn: 40, name: 'fallen stones' }]],
};
/**
 * Stands the wood's own things along the road's points a to b: old trees up the screen from it with their roots on its edge, more of them
 * behind, a root to walk under, and fallen trunks. `put` stands a piece on walked ground, `behind` one in the wood nobody walks in.
 */
export function layOldWood({ a, b, road, dir, rnd, put, behind, loose, even, clear, gladeD, shut, path }) {
  let old = 0;
  const up = (i, o) => { const [ux, uy] = dir(i), s = ux > 0 ? 1 : -1; return [road[i][0] + uy * s * o, road[i][1] - ux * s * o]; }, spin = () => Math.floor(rnd() * 360), tree = () => (rnd() < 0.36 ? 'setpiece.tree-old-split' : 'setpiece.tree-old');
  const nearRoad = (p) => { let d = 1e9; for (let i = Math.max(0, a - 10); i <= Math.min(road.length - 1, b + 10); i++) d = Math.min(d, dist(road[i], p)); return d; }, stand = [];
  // the find first, a good way off the road, up the screen from it where there is room; a faint path goes there
  const names = Object.keys(FINDS), find = names[Math.floor(rnd() * names.length)];
  let found = '';
  for (let q = 0; q < 400 && !found; q++) {
    const i = a + 6 + Math.floor(rnd() * (b - a - 12)), [x, y] = up(i, (q < 250 ? 1 : -1) * (17 + rnd() * 4));
    if (gladeD(x, y) < 10 || !FINDS[find].every(([piece, dx, dy, r]) => clear(x + dx, y + dy, r) && even(x + dx, y + dy, Math.max(2.4, r + 1.2)))) continue;
    for (const [piece, dx, dy, r, more] of FINDS[find]) put(piece, x + dx, y + dy, r, { keep: -99, level: 1.6, turn: spin(), ...more });
    for (const d of [8, 13, 18]) shut(x, y + d, 4.5);   // (no trunk between it and the camera)
    found = find; path([road[i], x, y]);
  }
  // open pockets on both sides, with room for a camp or a fight
  // (more of them down the screen, where a trunk also stands before the road)
  for (const [side, step] of [[1, 16], [-1, 8]]) for (let i = a + 3; i < b; i += step) { const p = up(i, side * 18); if (even(...p, 3) && clear(...p, 3)) shut(...p, 6.6); }
  // near enough for the roots to reach the stones, now on one side and now on the other
  for (let i = a + 4, n = 0; i < b - 2; i += 2) {
    const side = n % 3 === 2 ? -1 : 1;   // (down the screen further off: a trunk there stands between the road and the camera)
    for (const o of side > 0 ? [6.4, 7.2, 8, 9] : [12, 13, 14.5]) if (put(tree(), ...up(i, o * side), 3, { keep: 3.6, level: 2.4, turn: spin() })) { stand.push(up(i, o * side)); old++; n++; i += 4 + Math.floor(rnd() * 5); break; }
  }
  // and among them, off the road, with room to walk between: old ones first, then slimmer trunks and whatever has fallen
  const off = (n, piece, r, room) => { let got = 0; for (let q = 0; q < n * 12 && got < n; q++) { const s = rnd() < 0.6 ? 1 : -1, p = up(a + Math.floor(rnd() * (b - a)), s > 0 ? 9 + rnd() * 19 : -13 - rnd() * 15); if (put(piece === 'old' ? tree() : piece, ...p, r, { keep: 6, level: room, turn: spin() })) { got++; if (piece === 'old') stand.push(p); } } return got; }, area = (b - a) * 2;
  old += off(Math.round(area / 8), 'old', 4.6, 2.4);
  off(Math.round(area / 7), 'setpiece.tree-tall', 2.6, 2.4);
  off(Math.round(area / 18), 'dress.root-rock', 2.6, 2.4);
  off(3, 'dress.hollow-log', 3, 5); off(3, 'dress.mossy-log', 1.8, 3.4);
  for (let i = a; i < b; i += 4) for (const o of [31, 38, -31, -38]) { const p = up(i, o + (rnd() - 0.5) * 5); if (behind(tree(), ...p, 5, spin())) old++; }
  // one root over the road, where it runs down the screen: along it, the arch would hide whoever walks under
  const at = [...Array(b - a - 12).keys()].map((k) => a + 6 + k).filter((i) => Math.abs(dir(i)[1]) > 0.5).sort((p, q) => Math.abs(dir(q)[1]) - Math.abs(dir(p)[1]))[0];
  if (at) { const [ux, uy] = dir(at); loose('dress.root-arch', ...road[at], Math.round((Math.atan2(uy, ux) * 180) / Math.PI)); }
  // ferns in the corners between the roots, off the stones
  for (const [x, y] of stand) for (let q = 0, n = 3 + Math.floor(rnd() * 4); q < n; q++) { const t = rnd() * Math.PI * 2, o = 4.4 + rnd() * 4.6, p = [x + Math.cos(t) * o, y + Math.sin(t) * o]; if (nearRoad(p) > 4 && even(...p, 1)) loose('dress.fern', ...p, spin()); }
  // and roots that have come up through the road itself, lifting its slabs: across it, never square, and not under the arch
  for (let i = a + 5 + Math.floor(rnd() * 5); i < b - 4; i += 12 + Math.floor(rnd() * 8)) { if (at && Math.abs(i - at) < 8) continue; const [ux, uy] = dir(i); if (even(...road[i], 6)) loose('dress.root-heave', ...road[i], Math.round((Math.atan2(uy, ux) * 180) / Math.PI + (rnd() < 0.5 ? 180 : 0) + (rnd() - 0.5) * 70)); }
  return { old, find: found };
}
