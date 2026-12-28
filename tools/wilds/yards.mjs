/**
 * What stands in the yard behind a village's house, told by who lives there. village.mjs deals each house a household from YARDS and a
 * crooked outline that suits it, fences it, and lays what fits. To add a household is to add an entry here.
 *
 * A yard's own coordinates are in u from the middle of the house's back wall: [s along the wall, t away from it]. The way in is by the
 * house's corner where s is above 0. Half the yards are laid mirrored (s and turns change sign).
 *   `size`: how big a yard they have, from 0 (5 u deep, no wider than the house) to 1 (13 u deep, 4 u wider on both sides), [least, most].
 *   `not`: the lands (lands.mjs `builders`) that have no such household.
 *   `groups`: things that belong together, the most telling first. The first is always there, or the house gets another household; of the
 *     others, each is laid whole if there is room for it, else left out. `things`: [piece, s, t, turn = 0, scale = 1], turns clockwise in
 *     degrees; `worn`: ground trodden bare, [width in u, ...points [s, t]]. Both are measured from what the group is `by`:
 *       house: the middle of its back wall; turn 0 faces the house
 *       back:  the middle of the back fence, s along it, t from it into the yard; turn 0 has its back to that fence
 *       side:  the same for the fence across from the way in, s above 0 towards the house
 *       far, near: the back corner across from the way in, or on its side; s along the back fence from that corner, t into the yard
 */
import { readFileSync } from 'node:fs';

const SIZES = JSON.parse(readFileSync(new URL('../kit/kit.json', import.meta.url), 'utf8')).pieces;

export const YARDS = {
  // the plain households
  greens: { size: [0.4, 1], groups: [
    { by: 'back', things: [['dress.woven-bed', 0, 2]] }, { by: 'far', things: [['dress.cabbage-bed', 3.2, 2.8]] }, { by: 'near', things: [['dress.bean-poles', 2.4, 1.9]] }, { by: 'house', things: [['dress.herb-pots', -2.4, 1.1, 180]] }] },
  widow: { size: [0, 0.35], groups: [
    { by: 'far', things: [['dress.fallen-bed', 2.2, 1.9, 6]] }, { by: 'house', things: [['dress.leaning-bench', -2, 1, 180]] }, { by: 'near', things: [['dress.old-plough', 2.4, 2.1, -20]] }, { by: 'side', things: [['dress.bean-poles', 0.4, 1.8, 90]] }] },
  orchard: { size: [0.3, 0.9], not: ['mountain-pass'], groups: [
    { by: 'far', things: [['dress.apple-tree', 3, 2.6]] }, { by: 'house', things: [['dress.leaning-bench', -2, 1, 180], ['dress.herb-pots', -4.3, 1.2, 180]] }, { by: 'near', things: [['dress.fallen-bed', 2.4, 1.9]] }] },
  washing: { size: [0.1, 0.7], groups: [
    { by: 'back', things: [['dress.washing-line', 0, 1.5]], worn: [[2.2, [-1.4, 2.6], [1.4, 2.6]]] }, { by: 'house', things: [['dress.wash-tub', -2.4, 1.5]] }, { by: 'near', things: [['dress.baskets', 1.6, 1.5]] }, { by: 'side', things: [['dress.woven-bed', 0, 1.8, 90]] }] },
  hens: { size: [0.15, 0.7], groups: [
    { by: 'far', things: [['dress.hen-house', 2, 2, 12], ['dress.white-hen', 2.6, 4.2, 60], ['dress.brown-hen', 3.9, 3.4, 200]], worn: [[3, [2.2, 4], [4, 4.6]]] },
    { by: 'back', things: [['dress.white-hen', -0.6, 3.2, 40], ['dress.cock', 0.4, 2.2, 110]] }, { by: 'near', things: [['dress.dust-hollow', 1.8, 1.8], ['dress.white-hen', 3.4, 2.4, 300]] }, { by: 'house', things: [['dress.baskets', -2.4, 1.1]] }] },
  goat: { size: [0.25, 0.8], groups: [
    { by: 'far', things: [['dress.goat-shelter', 2.2, 1.7, 8], ['dress.goat', 2.6, 4, 60]], worn: [[2.6, [2.2, 3.2], [3.4, 4.4]]] }, { by: 'near', things: [['dress.swing', 2.4, 1.6]], worn: [[1.3, [2.4, 1.2], [2.4, 2.8]]] }, { by: 'house', things: [['dress.mud-pies', -2, 0.8, 180]] }, { by: 'side', things: [['dress.woven-bed', 0, 1.8, 90]] }] },
  turf: { size: [0.15, 0.8], groups: [
    { by: 'far', things: [['dress.turf-stack', 1.9, 1.5, 6]] }, { by: 'near', things: [['dress.handcart', 2.4, 2.2, 70]], worn: [[2.2, [1.6, 3.6], [2.6, 3.6]]] }, { by: 'house', things: [['dress.baskets', -2.4, 1.1]] }] },
  // those who live by a trade
  wood: { size: [0.35, 1], groups: [
    { by: 'back', things: [['dress.log-shed', -1.6, 1.6], ['dress.axe-stump', 1.8, 2.8]], worn: [[3, [0, 3.4], [2.2, 3.4]]] }, { by: 'back', things: [['dress.chips', 1.6, 4.4, 30]] }, { by: 'far', things: [['dress.trunks', 2.4, 2.4, 20]] }, { by: 'side', things: [['dress.sawhorse', 0, 1.8, 90]] }, { by: 'near', things: [['dress.firewood', 1.9, 1.5]] }] },
  bees: { size: [0.3, 0.9], not: ['mountain-pass'], groups: [
    { by: 'back', things: [['dress.hive-shelter', 0, 1.5]] }, { by: 'far', things: [['dress.lavender-bed', 2, 2]] }, { by: 'near', things: [['dress.tansy-bed', 2, 2]] }, { by: 'house', things: [['dress.honey-press', -2.4, 1.2, 180]] }, { by: 'side', things: [['dress.sage-bed', 0, 1.8, 90]] }] },
  fish: { size: [0.05, 0.6], groups: [
    { by: 'back', things: [['dress.fish-rack', 0, 1.6]], worn: [[2, [-1.4, 2.8], [1.4, 2.8]]] }, { by: 'house', things: [['dress.gutting-table', -2.2, 1.4, 180]] }, { by: 'far', things: [['dress.fish-barrels', 2, 1.4, 8]] }, { by: 'near', things: [['dress.fish-rack', 2.4, 1.6, -12]] }] },
  potter: { size: [0.5, 1], groups: [
    { by: 'far', things: [['dress.kiln', 2.3, 2.3, 200]], worn: [[3, [2.6, 4.6], [4.4, 5]]] }, { by: 'house', things: [['dress.pot-trestle', -2.2, 1.1, 180]] }, { by: 'near', things: [['dress.kick-wheel', 2.4, 2, 10]] }, { by: 'side', things: [['dress.clay-pit', 0, 2.2]] }, { by: 'back', things: [['dress.shard-heap', 0, 1.3, 20]] }] },
  dyer: { size: [0.35, 1], groups: [
    { by: 'back', things: [['dress.dyed-cloth', 0, 1.4]] }, { by: 'house', things: [['dress.vat-blue', -2.8, 1.7]], worn: [[2.4, [-3.4, 2.8], [0, 3]]] }, { by: 'side', things: [['dress.vat-red', 0.2, 1.7], ['dress.vat-yellow', -2.6, 1.8, 90]] }, { by: 'near', things: [['dress.baskets', 1.6, 1.4]] }] },
  wheels: { size: [0.5, 1], groups: [
    { by: 'back', things: [['dress.cart-on-block', 0, 2.2, 14]], worn: [[3.2, [-2, 3.8], [2, 3.8]]] }, { by: 'far', things: [['dress.wheels-on-post', 1.7, 1.4]] }, { by: 'house', things: [['dress.wheelwright-bench', -2.3, 1.2, 180]] }, { by: 'near', things: [['dress.planks-under-hide', 2.4, 1.8]] }, { by: 'side', things: [['dress.tyre-stone', 0, 1.8]] }] },
};

/**
 * A yard's fence line behind a house `hw` u to a side: its corners from the wall across from the way in, round the back, to the way in.
 * No two alike: one side longer, the back fence askew.
 */
export function outline(rnd, hw, size) {
  const depth = 5 + 8 * size, more = () => (size - 0.35) * 5 * rnd() + (rnd() - 0.4) * 1.6, l = Math.max(3.4, hw + more()), r = Math.max(3.4, hw + more());
  const askew = (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * (0.5 + depth * 0.13)), back = [[-l + (rnd() - 0.4) * 1.4, depth - askew], [r - (rnd() - 0.4) * 1.4, depth + askew]];
  return [...(l > hw + 0.6 ? [[-hw, 0.5]] : []), [-l, 0.5], ...back, [r, 3.6]];
}

/** The yard as a closed shape, with the house's wall. */
export const shape = (corners, hw) => [...corners, [Math.max(corners.at(-1)[0], hw), 0.5]];
/** Is [x, y] inside a closed shape, `off` u or more from every side? */
export function within(poly, [x, y], off = 0) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j], l = (bx - ax) ** 2 + (by - ay) ** 2 || 1, q = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l));
    if (Math.hypot(x - ax - (bx - ax) * q, y - ay - (by - ay) * q) < off) return false;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

/** The corners of the ground a thing covers: its footprint in kit.json, `turn` degrees clockwise. */
export function ground({ piece, at, turn, scale = 1 }) {
  const [w, d] = SIZES[piece].footprint.map((q) => (q * scale) / 2), a = (turn * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, y]) => [at[0] + c * x - s * y, at[1] + s * x + c * y]);
}
/** Do two four-cornered shapes overlap? */
export const meet = (a, b) => [a, b].every((poly) => poly.every((p, i) => { const q = poly[(i + 1) % poly.length], n = [p[1] - q[1], q[0] - p[0]], on = (all) => all.map((v) => v[0] * n[0] + v[1] * n[1]), [x, y] = [on(a), on(b)]; return Math.max(...x) > Math.min(...y) && Math.max(...y) > Math.min(...x); }));
/** u along and in that a group may move to find room. */
const NUDGES = [0, 0.4, 0.8, -0.4].flatMap((q) => [0, 0.5, 1, 1.6].map((p) => [p, q])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

/** What stands in a yard of this outline, in its own coordinates: `things` with `turn` clockwise from facing the house, and `worn`; or null if not even its first group has room. */
export function furnish(yard, corners, hw) {
  const [far, near] = corners.slice(-3, -1), side = corners.at(-4), poly = shape(corners, hw), things = [], worn = [];
  const span = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  // each: where it is measured from, the way s runs, the way t runs, and how far its turns are off those by the house
  const b = span(far, near), into = [b[1], -b[0]], lean = (Math.atan2(b[1], b[0]) * 180) / Math.PI, a = span(far, side), across = [-a[1], a[0]];
  const FROM = {
    house: [[0, 0.4], [1, 0], [0, 1], 0], back: [mid(far, near), b, into, lean], far: [far, b, into, lean], near: [near, [-b[0], -b[1]], into, lean],
    side: [mid(far, side), a, across, (Math.atan2(across[0], -across[1]) * 180) / Math.PI],
  };
  // (the way from the house's corner to the middle of the yard stays free)
  const wayIn = [[hw - 2.2, 0.3], [hw + 6, 0.3], [hw + 6, 3], [hw - 2.2, 3]];
  for (const [i, { by, things: some = [], worn: bare = [] }] of yard.groups.entries()) {
    const [o, u, v, lean] = FROM[by];
    // where it is meant to lie, or else a little further in
    const laid = NUDGES.map(([p, q]) => {
      const to = ([s, t]) => [o[0] + u[0] * (s + p) + v[0] * (t + q), o[1] + u[1] * (s + p) + v[1] * (t + q)], all = [];
      for (const [piece, s, t, turn = 0, scale = 1] of some) {
        const it = { piece, at: to([s, t]), turn: turn + lean, scale }, box = ground(it);
        if (!box.every((c, q) => within(poly, c, 0.12) && within(poly, [(c[0] + box[(q + 1) % 4][0]) / 2, (c[1] + box[(q + 1) % 4][1]) / 2], 0.12)) || meet(box, wayIn) || [...things, ...all].some((o) => meet(box, ground(o)))) return null;
        all.push(it);
      }
      return { all, to };
    }).find(Boolean);
    if (!laid) { if (!i) return null; continue; }
    things.push(...laid.all); worn.push(...bare.map(([w, ...pts]) => [w, ...pts.map(laid.to)]));
  }
  return { things, worn };
}
