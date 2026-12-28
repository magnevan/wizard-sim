/**
 * What stands in the yard behind a village's house, told by who lives there. village.mjs deals each house a household from YARDS and a
 * crooked outline that suits it, fences it, and lays what fits. To add a household is to add an entry here.
 *
 * A yard's own coordinates are in u from the middle of the house's back wall: [s along the wall, t away from it]. The way in is by the
 * house's corner where s is above 0. Half the yards are laid mirrored (s and turns change sign).
 *   `size`: how big a yard they have, from 0 (5 u deep, no wider than the house) to 1 (13 u deep, 4 u wider on both sides), [least, most].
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
  greens: { size: [0.4, 1], groups: [
    { by: 'back', things: [['dress.cabbage-bed', 0, 2.4]] }, { by: 'far', things: [['dress.cabbage-bed', 2.8, 2.4]] }, { by: 'near', things: [['dress.cabbage-bed', 2.8, 2.4]] }, { by: 'house', things: [['dress.herb-pots', -2.4, 1.1, 180]] }] },
  widow: { size: [0, 0.35], groups: [
    { by: 'far', things: [['dress.cabbage-bed', 2.8, 2.3]] }, { by: 'house', things: [['dress.herb-pots', -2, 1, 180]] }] },
  washing: { size: [0.1, 0.7], groups: [
    { by: 'back', things: [['dress.washing-line', 0, 1.5]], worn: [[2.2, [-1.4, 2.6], [1.4, 2.6]]] }, { by: 'house', things: [['dress.wash-tub', -2.4, 1.5]] }, { by: 'near', things: [['dress.baskets', 1.6, 1.5]] }, { by: 'side', things: [['dress.cabbage-bed', 0, 2.4]] }] },
  wood: { size: [0.35, 1], groups: [
    { by: 'back', things: [['dress.firewood', -1.4, 1.7, 8], ['dress.chopping-block', 1.6, 2.6]], worn: [[3, [0, 3.2], [2, 3.2]]] }, { by: 'far', things: [['dress.firewood', 1.9, 1.7, 190]] }, { by: 'side', things: [['dress.sawhorse', 0, 1.8, 90]] }, { by: 'near', things: [['dress.cabbage-bed', 2.8, 2.4]] }] },
  bees: { size: [0.3, 0.9], groups: [
    { by: 'far', things: [['dress.straw-hives', 2, 1.4]] }, { by: 'back', things: [['dress.straw-hives', 1.4, 1.4, 6]] }, { by: 'near', things: [['dress.cabbage-bed', 2.8, 2.4]] }] },
  turf: { size: [0.15, 0.8], groups: [
    { by: 'far', things: [['dress.turf-stack', 1.9, 1.5, 6]] }, { by: 'near', things: [['dress.handcart', 2.4, 2.2, 70]], worn: [[2.2, [1.6, 3.6], [2.6, 3.6]]] }, { by: 'house', things: [['dress.baskets', -2.4, 1.1]] }] },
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
  /** The way from the house's corner to the middle of the yard stays free. */
  const wayIn = ([x, y], r) => within([[hw - 2.4, 0.3], [hw - 2.4, 3.2], [hw + 6, 3.2], [hw + 6, 0.3]], [x, y], 0) || Math.hypot(Math.max(0, hw - 2.4 - x), Math.max(0, y - 3.2, 0.3 - y)) < r * 0.8;
  for (const [i, { by, things: some = [], worn: bare = [] }] of yard.groups.entries()) {
    const [o, u, v, lean] = FROM[by], to = ([s, t]) => [o[0] + u[0] * s + v[0] * t, o[1] + u[1] * s + v[1] * t], laid = [];
    for (const [piece, s, t, turn = 0, scale = 1] of some) {
      const at = to([s, t]), [w, d] = SIZES[piece].footprint.map((q) => q * scale), r = (w + d) / 4, thin = Math.min(w, d) / 2;
      if (!within(poly, at, thin) || wayIn(at, r) || things.some((q) => Math.hypot(q.at[0] - at[0], q.at[1] - at[1]) < q.r + r - 0.2)) break;
      laid.push({ piece, at, turn: turn + lean, scale, r });
    }
    if (laid.length < some.length) { if (!i) return null; continue; }
    things.push(...laid); worn.push(...bare.map(([w, ...pts]) => [w, ...pts.map(to)]));
  }
  return { things, worn };
}
