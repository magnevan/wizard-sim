/**
 * The ground of the lake that brass arms hold open (game sim lake.ts, whose LAKE has the same numbers), and what stands on it: for the test room (lake-scene.mjs) and for a
 * land that tells "The lake" (region-scene.mjs, places.mjs). Everything is in u from the lake's middle; x runs from Liv's shore in the west to the goblins' yard in the east.
 */
/** The shore: |x / a|^4 + |y / b|^4 = 1. */
const A = 53.5, B = 40;
export const inLake = (x, y) => (x / A) ** 4 + (y / B) ** 4 < 1;
/** m that the shores, the church and the knoll stand over the lake's floor. */
export const SHORE = 3.36;
/** What stands as high as the shores: the church's ground, and the knoll by the road. [x1, y1, x2, y2] */
const CHURCH = [-2, -37, 30, -16], KNOLL = [34, -28, 44, -16];
export const SQUARE = { x: 14, y: 6, r: 16 };
const inside = (r, x, y) => x >= r[0] && y >= r[1] && x <= r[2] && y <= r[3];
/** What lies at a point: C the church's ground, K the knoll, Q the square, B the lake's floor; null on the shore. */
export function bedAt(x, y) {
  if (inside(CHURCH, x, y)) return 'C';
  if (inside(KNOLL, x, y)) return 'K';
  if (!inLake(x, y)) return null;
  return Math.hypot(x - SQUARE.x, y - SQUARE.y) < SQUARE.r ? 'Q' : 'B';
}
/** Ways down to the floor where the ground itself slopes (a land; the test room has ramps and steps for it): x1, y1, x2, y2 of the slope, and which way it goes down. */
const DOWN = [[-54, -4, -41, 4, 'E'], [41, -4, 54, 4, 'W'], [10, -16, 18, -4, 'S'], [36, -16, 40, -4, 'S']];
/** m the ground lies under the shore at (x, y). */
export function downAt(x, y) {
  for (const [x1, y1, x2, y2, to] of DOWN) if (inside([x1, y1, x2, y2], x, y)) return SHORE * (to === 'E' ? (x - x1) / (x2 - x1) : to === 'W' ? (x2 - x) / (x2 - x1) : (y - y1) / (y2 - y1));
  return 'BQ'.includes(bedAt(x, y)) ? SHORE : 0;
}

/** Calls `mark(id, x, y)`, `house(building, x, y, front, name, look)`, `put(piece, x, y)` and `loose(piece, x, y)` for all that stands in the lake and close to it, and `changes(piece, x, y)` for what is something else once the story has ended (client story-pairs.ts). */
export function layLake({ mark, house, put, loose, changes }, rnd) {
  mark('lake-0', 0, 0); mark('arm-shore', 58, 0); mark('arm-well', SQUARE.x, SQUARE.y);
  // who is there once the lake has gone (sim bystanders.ts): by the church, and by the boat in the street
  mark('reidar', 20, -20); mark('reidar-0', 20.4, -21.6); mark('reidar-1', 18, -21);
  mark('liv-home', -14, 0); mark('liv-home-0', -13.4, 4.4); mark('liv-home-1', -10.8, 3.6);
  // Liv's shore, and the goblins' yard on the other one with the arm in it
  mark('liv', -62, 0); mark('liv-0', -60.6, 5.2);
  put('dress.mooring-post', -57, 9); put('dress.fish-rack', -64, -7.6); put('dress.signpost', -58, -8.4); changes('dress.fishing-boat', -61, 11);
  mark('lakeyard', 66, 0);
  [[62, -3.4], [62, 3.4], [68, 5.4], [68.4, -4.6], [73.4, 0.6], [64.6, -6.4], [65, 6.6], [71, -6]].forEach(([x, y], k) => mark(`lakeyard-${k}`, x, y));
  [[14, 0], [-4, 0]].forEach(([x, y], k) => mark(`lakeyard-from-${k}`, x, y));
  changes('dress.goblin-tent', 66, -10.4); changes('dress.goblin-tent-hides', 71, 9.4); put('dress.cooking-pot', 64.4, 9.6); changes('dress.loot-cart', 60.6, -10); put('dress.leaning-stakes', 57.4, 9.4);
  // the pike beside the road's narrow stretch, and those who came to shoot it
  mark('lakepike', -40, 0);
  [[-40, -6.6], [-36.6, -1.6], [-37.4, 2], [-39.6, 0.4], [-35, 0.4], [-34.6, -2.4], [-35.6, 2.6]].forEach(([x, y], k) => mark(`lakepike-${k}`, x, y));
  // the goblins at the knoll's foot, and two on its top
  mark('lakeknoll', 38, -4);
  [[35.4, -5.4], [32, -8.6], [35, -9.6], [41.4, -9.4], [44, -8.6], [41.4, -5.6], [37, -20], [41, -19.4], [32.4, -11.6], [33.4, -6.8], [44.4, -11.4], [37.6, -7]].forEach(([x, y], k) => mark(`lakeknoll-${k}`, x, y));
  // the street's own robbers: highwaymen before the doors of its good side, goblins across from them
  mark('lakestreet', -18, 0);
  [[-27, -4.8], [-18, -4.8], [-6.6, -4.8], [-11.4, 4.6], [-9, 7], [-21, 4.4], [-5, 8], [-13.4, 7.2], [-13, -4.4]].forEach(([x, y], k) => mark(`lakestreet-${k}`, x, y));
  // where tenants come out: the houses' doors
  [[-27, -6.2], [-20, -6.2], [-8, -6.2]].forEach(([x, y], k) => mark(`door-${k}`, x, y));
  // the drowned street
  house('village-townhouse', -27, -11, 'S', 'the first house of the drowned street');
  house('village-inn', -17.5, -11, 'S', 'the inn of the drowned street');
  house('village-farmhouse', -8, -11, 'S', 'the last house before the square');
  house('village-hut', -24, 12, 'N', 'a small house across the street');
  house('village-hut', -14, 12, 'N', 'another across the street');
  house('lake-church', 14, -30, 'S', 'the church', 'lake-church');
  put('dress.washing-line', -24, 6); put('dress.barrel', -12.8, -5.6); put('dress.crates', -23.2, -6); put('dress.bench', -4.4, -5.8);
  put('dress.planter-bowl', 8.4, -20.4); put('dress.planter-bowl', 19.6, -20.4);
  changes('dress.fallen-bed', -17, 6); put('dress.trunks', -28.5, 6);
  // what the lake left on its floor
  for (const [x, y] of [[-40, -9], [-34, 13], [-8, 20], [44, 12], [36, 18], [-44, 10], [26, 26], [-20, -26], [48, -22]]) loose(rnd() < 0.5 ? 'dress.dry-boulder' : 'dress.lawn-stone', x, y);
  // the shores, from the picture: bushes in flower close to the water, trees where they hide nothing
  for (let k = 0; k < 60; k++) {
    const a = (k / 60) * Math.PI * 2, r = 1.06 + rnd() * 0.06, s = Math.sign(Math.cos(a)) * Math.sqrt(Math.abs(Math.cos(a))), t = Math.sign(Math.sin(a)) * Math.sqrt(Math.abs(Math.sin(a))), x = A * r * s, y = B * r * t + (t > 0 ? 1.5 : -1.5);
    if (Math.abs(y) < 13 || Math.abs(y) > 47) continue;
    const roll = rnd();
    put(y < 0 && roll < 0.34 ? 'setpiece.tree-birch' : roll < 0.55 ? 'setpiece.bush-lilac' : roll < 0.75 ? 'setpiece.bush-white' : 'dress.lawn-stone', x, y);
  }
}
