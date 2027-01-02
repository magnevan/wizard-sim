// Where open ground ends on the level, nothing else shows it: a wood is closed before its first trunks, and stands back
// where it would hide the party. So brush, boulders and fallen logs lie along that line, drawn only.
// why: code/2026-12-27-where-the-way-ends, code/2027-01-02-what-stops-a-wizard-is-seen
import { Terrain, dist } from './route.mjs';

const HEM = { step: 2.7, in: 1.5, /** and a boulder or a log, further, or a body walks into it */ big: 2.7, thin: 0.35, /** along a road's way out, where the line is short and straight: how much more is left out, and u that what stands there stands back at the most */ gaps: 0.45, back: 1.1, stone: 0.07, log: 0.05 };
/** Behind a bank only their tops show: leafy ones, a little larger and nearer the open ground, or the bank's edge cuts them into scraps. Much larger, they hide whoever stands there. */
const TALL = { by: ['laurel', 'laurel', 'gold'], in: 0.9, scale: 0.95, more: 0.3 };
/**
 * What closes the gaps that are left, so that nobody walks between two of them and stops at nothing. `gap`: u from
 * something's edge beyond which a body (0.9 u wide) would seem to get through; `by`: [piece, its scale at the least, and how much more]; `stones`: the share of them that is a boulder.
 */
const SHUT = { gap: 0.7, by: [['setpiece.bush-white', 1, 0.4], ['setpiece.bush-gold', 0.75, 0.45], ['setpiece.bush-laurel', 0.6, 0.25], ['setpiece.bush-yellow', 0.75, 0.3], ['setpiece.bush-gold', 0.8, 0.5]], stone: ['dress.dry-boulder', 0.5, 0.2], stones: 0.05 };
/** u from its middle to its edge at scale 1, as it looks. */
const WIDE = { 'dress.reeds': 0.85, 'dress.sedge': 0.75, 'dress.stream-boulders': 1.3, 'dress.outcrop': 1.4, 'dress.crag': 2, 'setpiece.bush-laurel': 1.4, 'setpiece.bush-white': 0.72, 'dress.dry-boulder': 1.35, 'dress.mossy-log': 0.7 };
/**
 * The far side of water: wild bank, reeds and sedge with a stone or a few bushes now and then. `every`: u from one of those to the next, at the
 * least and how much more; `bushes`: the share that is bushes, 1 to 3 of them; `back`: u from the water they stand at, and how much more; `fill`: what grows between.
 */
const SHORE = { every: [5, 11], bushes: 0.4, back: [0.9, 2.4], by: ['gold', 'white', 'laurel', 'gold'], fill: [['dress.reeds', 0.6, 0.55], ['dress.sedge', 0.6, 0.5]] };
/** Rocky ground: heaps, each a slab, an outcrop or a boulder with small ones on one side of it, or only small ones, and low stones and sedge between, more stones strewn behind (`deep`: u). */
const ROCKS = { every: [4.5, 9], big: 0.7, back: [0.9, 2], of: [['dress.crag', 0.34, 0.3], ['dress.outcrop', 0.55, 0.55], ['dress.crag', 0.45, 0.25], ['dress.dry-boulder', 0.6, 0.6]], fill: [['dress.dry-boulder', 0.22, 0.3], ['dress.sedge', 0.45, 0.4], ['dress.outcrop', 0.36, 0.22]], deep: 3.4 };
/** What lies across a river where nobody wades on: boulders, more out of the water or less. */
const WEIR = [['dress.stream-boulders', 0.75, 0.55], ['dress.dry-boulder', 0.5, 0.5], ['dress.stream-boulders', 0.6, 0.3]];
/** One walks through bushes and reeds, but nobody walks through a stone or a log: none of it lies on ground or in water one gets to. `out`: u it is moved back for that at the most; `core`: the share of its width that counts, `least`: u that always do, for the line cuts corners. */
const HARD = { is: /boulder|outcrop|crag|log/, out: 2, core: 0.7, least: 0.6 };
const BRUSH = [['gold', 'gold', 'laurel'], ['gold', 'white', 'gold'], ['laurel', 'gold', 'yellow']];

/** Points, each [x, y, ...], by squares of 16 u: `near` gives all that may lie within r of a place. */
export const grid = () => {
  const of = new Map(), key = (x, y) => Math.floor(x / 16) * 4096 + Math.floor(y / 16);
  return {
    push: (...ts) => ts.forEach((t) => { const k = key(t[0], t[1]); if (!of.has(k)) of.set(k, []); of.get(k).push(t); }),
    near: function* (x, y, r) { for (let i = Math.floor((x - r) / 16); i <= (x + r) / 16; i++) for (let j = Math.floor((y - r) / 16); j <= (y + r) / 16; j++) yield* of.get(i * 4096 + j) ?? []; },
  };
};

/** Whether ground lies right behind a step that rises toward the camera: a body there would show no more than its hat. */
export const behindBank = ({ walk, level, fields, W }, k) => !!walk[k] && !fields?.[k] && !!walk[k + W + 1] && !fields?.[k + W + 1] && level[k + W + 1] > level[k];

/**
 * Whose ground a point (`u`, `v`: 0 to 1) of a cell is, as the compiler cuts cells (compile.py, marching squares): 0 to 3, from the corner at 0, 0 by the one at 1, 0. Of `ranks`, the order of
 * the four corners' grounds, each from the highest down covers half the cell, or a corner of it, or all but a corner.
 */
export function cornerOf(ranks, u, v) {
  const by = [u + v, 1 - u + v, 2 - u - v, u + 1 - v], far = [0, 1, 2, 3].sort((a, b) => by[a] - by[b]);
  for (const k of [...new Set(ranks)].sort((a, b) => b - a)) {
    const on = ranks.map((r) => r >= k), n = on.filter(Boolean).length, one = on.indexOf(n === 1);
    if (n === 4 || (n === 2 ? (on[0] === on[1] ? (v < 0.5) === on[0] : (u < 0.5) === on[0]) : (by[one] < 0.5) === (n === 1))) return far.find((q) => ranks[q] === k);
  }
}

/**
 * Lays it into `objects` and says how many pieces it took. Water (kind W) is waded, so its far shore is an end too where
 * the ground is level with it; where its own water is `shut`, boulders lie across it (`deep`: m it lies under its banks). `rank`: the compiler's order of grounds; without it, what one gets to lies over the rest. `stony`: rocks in place of bushes. `turned`: the land changes bushes here for stones up to this large beside them (lands.mjs dressLand). `there`: what stands on a finished land already, [x, y, how wide it looks]: where that shows the end, nothing is laid. `foot`: its own word on whether one gets to a place. Of the scene, by cells (`W` + 1 to a row, `G` u each, their places `X`, `Y`): which are
 * walked on, their kind, level and height in m (`high`), and those beside a ramp (`sided`): 1 where its own side shows, 2
 * at its low end; 3 is ground closed behind a bank, too narrow for a boulder or a log; 4 a ramp's low end where boulders
 * lie, or bushes on both sides look like gateposts. 2 to 4 always get some. `at` turns a place into the scene's cells, `wave` slowly picks which bushes grow together.
 */
export function brush({ walk, kind, level, joined = (a, b) => level[a] === level[b], sided, W, G, X, Y, high, at, roadNear, wave, seed, bare = () => '', loose = () => false, shut, rank, deep = 0.9, stony = false, turned = 0, there = [], gap = SHUT.gap, foot }, objects) {
  const roll = Terrain.mulberry(Terrain.hashSeed(`${seed}/hem`)), laid = grid(), row = W + 1;
  const edge = grid();   // (the same by how wide they look: a log as five, along it)
  const show = (piece, x, y, scale, bearing = 0) => { const a = (bearing * Math.PI) / 180, r = (WIDE[piece] ?? 0.95) * scale; for (const q of piece === 'dress.mossy-log' ? [-1.8, -0.9, 0, 0.9, 1.8] : [0]) edge.push([x + Math.cos(a) * q * scale, y + Math.sin(a) * q * scale, r]); };
  const free = (x, y, r) => { for (const t of laid.near(x, y, 9)) if (dist(t, [x, y]) < t[2] + r) return false; return true; };
  /** Open ground, and the water one can wade to from there. */
  const wade = new Uint8Array(walk.length), to = [];
  for (let k = 0; k < walk.length; k++) if (walk[k]) { wade[k] = 1; to.push(k); }
  while (to.length) { const k = to.pop(); for (const o of [k - 1, k + 1, k - row, k + row]) if (o >= 0 && o < walk.length && !wade[o] && kind[o] === 'W' && !shut?.[o]) { wade[o] = 1; to.push(o); } }
  const ends = (k) => [[0, 1], [1, 0], [-1, 0], [0, -1]].filter(([a, b]) => { const o = k + a + b * row; return o >= 0 && o < walk.length && !wade[o] && sided[o] !== 1 && (walk[k] ? joined(o, k) : level[o] === level[k]); });
  let n = 0;
  /** Whether that is ground or water one gets to. */
  const onFoot = foot ?? ((x, y) => {
    const u = (x - X(0)) / G, v = (y - Y(0)) / G, i = Math.floor(u), j = Math.floor(v);
    if (i < 0 || j < 0 || i >= W || (j + 2) * row > walk.length) return false;
    const q = [j * row + i, j * row + i + 1, (j + 1) * row + i + 1, (j + 1) * row + i];
    return !!wade[q[cornerOf(q.map(rank ?? ((k) => wade[k])), u - i, v - j)]];
  });
  const hard = (piece) => HARD.is.test(piece) || (turned > 0 && /bush/.test(piece));
  /** Where it may lie, moved back along (a, b) if it has to be, or null. */
  const off = (piece, x, y, scale, a, b) => {
    const r = hard(piece) ? Math.max(HARD.least, (HARD.is.test(piece) ? WIDE[piece] ?? 0.95 : WIDE['dress.dry-boulder'] * turned) * scale * HARD.core) : 0, bad = (px, py) => onFoot(px, py) || (r > 0 && [0, 1, 2, 3, 4, 5, 6, 7].some((q) => onFoot(px + Math.cos(q * Math.PI / 4) * r, py + Math.sin(q * Math.PI / 4) * r)));
    for (let u = 0; u <= HARD.out; u += 0.25) if (!bad(x + a * u, y + b * u)) return [x + a * u, y + b * u];
    return null;
  };
  const lay = (piece, x, y, scale, k, down = 0) => { const bearing = Math.round(roll() * 360); n++; show(piece, x, y, scale, bearing); objects.push({ id: `hem-${n}`, kind: 'loose', piece, at: at(x, y), h: +(high(k) - down).toFixed(2), bearing, scale: +scale.toFixed(2) }); };
  const some = ([least, more]) => least + roll() * more, weir = (k, a, b) => kind[k] === 'W' && kind[k + a + b * row] === 'W';
  const old = grid(), shown = (k, a, b) => there.length > 0 && [-0.7, 0, 0.7].every((v) => { const p = [X(k) + a * 1.5 + b * v, Y(k) + b * 1.5 + a * v]; return [...old.near(...p, 4)].some((t) => dist(t, p) < t[2] + gap); });
  old.push(...there); edge.push(...there);
  /** Heaps along a shore and on rocky ground: what stands out, back from the line, now more and now less. */
  const heaps = grid(), heap = (k, a, b) => {
    const shore = !walk[k], own = shore ? SHORE : ROCKS, r = some(own.every) / 2, x = X(k) + a + b * (roll() - 0.5) * 2, y = Y(k) + b + a * (roll() - 0.5) * 2;
    if (bare(x, y) === 'none' || roadNear(x, y) < 5 || [...heaps.near(x, y, 20)].some((t) => dist(t, [x, y]) < t[2] + r)) return;
    heaps.push([x, y, r]);
    const along = roll() < 0.5 ? 1 : -1, put = (piece, scale, u, back) => { const t = off(piece, x + b * u * along + a * back, y + a * u * along + b * back, scale, a, b); if (t) lay(piece, ...t, scale, k); };
    if (shore && !stony && bare(x, y) !== 'burnt' && roll() < SHORE.bushes) { for (let q = 0, m = 1 + Math.floor(roll() * 3), u = 0; q < m; q++, u += 1.3 + roll() * 0.9) put(`setpiece.bush-${SHORE.by[Math.floor(roll() * 4)]}`, 0.55 + roll() * 0.65, u, some(SHORE.back)); return; }
    const big = roll() < (shore ? 0.35 : ROCKS.big), back = some(own.back);
    const [stone, least, more] = shore ? ['dress.dry-boulder', 0.5, 0.3] : ROCKS.of[Math.floor(roll() * ROCKS.of.length)], size = least + roll() * more;
    if (big) put(stone, size, 0, back);
    for (let q = 0, m = 1 + Math.floor(roll() * 3), u = big ? WIDE[stone] * size + 0.3 : 0; q < m; q++, u += 0.8 + roll() * 1.1) put('dress.dry-boulder', 0.24 + roll() * 0.26, u, back - 0.9 + roll() * 1.5);
  };
  for (let k = 0; k < walk.length; k++) if (wade[k]) for (const [a, b] of ends(k)) {
    if (shown(k, a, b)) continue;
    if (!walk[k] || (stony && !sided[k + a + b * row])) { if (!weir(k, a, b)) heap(k, a, b); continue; }
    const o = k + a + b * row;
    const jx = (roll() - 0.5) * 0.8, jy = (roll() - 0.5) * 0.8, dice = roll() * (sided[o] === 4 ? HEM.stone : 1), tall = sided[o] === 3, big = !tall && dice < HEM.stone + HEM.log;
    // (a log lies along the line, so only where that runs straight)
    const straight = [-2, -1, 1, 2].every((q) => { const m = k + q * b + q * a * row; return wade[m] && !wade[m + a + b * row] && (walk[k] ? joined(m, k) : level[m] === level[k]); });
    const back = big && (dice < HEM.stone || straight) ? HEM.big : tall ? TALL.in : HEM.in + (loose(o) ? roll() * HEM.back : 0), x = X(k) + a * back + jx, y = Y(k) + b * back + jy;
    const [piece, r, bearing] = big && dice < HEM.stone && off('dress.dry-boulder', x, y, 0.9, 0, 0) ? ['dress.dry-boulder', 2, roll() * 360]
      : big && dice >= HEM.stone && straight ? ['dress.mossy-log', 3.6, (b ? 180 : 90) + (roll() - 0.5) * 24]
        : [`setpiece.bush-${(tall ? TALL.by : BRUSH[Math.floor((wave(x, y) + 2) * 0.74) % 3])[Math.floor(roll() * 3)]}`, HEM.step / 2, roll() * 360];
    // (thinned out here and there, so it stands in clumps)
    if (bare(x, y) === 'none' || !free(x, y, r) || roadNear(x, y) < r + 1.5 || (!sided[o] && roll() < (loose(o) ? HEM.gaps : HEM.thin) && !free(x, y, r + 2))) continue;
    // (where the land is burnt no bush grows, and stones say where the open ground ends)
    const burnt = bare(x, y) === 'burnt' && piece.startsWith('setpiece.');
    // (and beside a road out nothing tall: it would hide whoever walks there)
    const scale = piece.startsWith('dress') ? 0.6 + roll() * 0.3 : tall ? TALL.scale + roll() * TALL.more : loose(o) ? Math.min(0.85 + roll() ** 2 * 0.9, 0.35 + roadNear(x, y) / 9) : 0.8 + roll() * 0.5;
    const what = burnt ? 'dress.dry-boulder' : piece, size = burnt ? 0.45 + 0.25 * scale : scale, spot = hard(what) ? off(what, x, y, size, a, b) : [x, y];
    if (!spot) continue;
    laid.push([...spot, r]); n++;
    show(what, ...spot, size, bearing);
    objects.push({ id: `hem-${n}`, kind: 'loose', piece: what, at: at(...spot), h: high(k), bearing: Math.round(bearing), scale: +size.toFixed(2) });
  }
  // (half a u past the line: that is where a body's front is when it stops)
  const seen = ([x, y]) => [...edge.near(x, y, 4)].some((t) => dist(t, [x, y]) < t[2] + gap), open = grid(), all = [];
  for (let k = 0; k < walk.length; k++) if (wade[k]) for (const [a, b] of ends(k)) for (const v of [-0.7, 0, 0.7]) {
    const t = [X(k) + a * 1.5 + b * v, Y(k) + b * 1.5 + a * v, k, a, b];
    if (bare(t[0], t[1]) !== 'none' && !seen(t)) { all.push(t); open.push(t); }
  }
  for (const t of all) if (!seen(t)) {
    const [, , k, a, b] = t, across = weir(k, a, b), shore = !walk[k], kinds = shore ? SHORE.fill : ROCKS.fill, [x0, y0] = t;
    // (reeds or sedge for a stretch, and seldom the same on both sides of the water)
    const kindOf = () => (across ? WEIR[Math.floor(roll() * WEIR.length)] : bare(x0, y0) === 'burnt' ? SHUT.stone : shore ? kinds[wave(x0 + (a + b) * 40, y0) + (roll() - 0.5) * 0.8 > 0.1 ? 0 : 1] : stony ? kinds[Math.floor(roll() * 3)] : roll() < SHUT.stones ? SHUT.stone : SHUT.by[Math.floor(roll() * SHUT.by.length)]);
    let [piece, least, more] = kindOf(), scale = least + roll() * more;
    // (in the middle of what it closes, and a little back from the line)
    const r = (WIDE[piece] ?? 0.95) * scale, by = [...open.near(x0, y0, r)].filter((q) => dist(q, t) < r && !seen(q)), of = (i) => by.reduce((s, q) => s + q[i], 0) / by.length, loosely = shore || stony ? 0.6 : 0.3, set = stony && !shore ? roll() * 0.9 : 0;
    let x = of(0) + of(3) * (r - 0.5 + set) + (roll() - 0.5) * loosely, y = of(1) + of(4) * (r - 0.5 + set) + (roll() - 0.5) * loosely;
    if (hard(piece)) { const at = off(piece, x, y, scale, a, b); if (at) [x, y] = at; else [piece, scale, x, y] = [across ? 'dress.reeds' : bare(x0, y0) === 'burnt' ? SHUT.stone[0] : shore || stony || turned ? 'dress.sedge' : 'setpiece.bush-gold', bare(x0, y0) === 'burnt' ? 0.3 : 0.8, x0, y0]; }
    if (roadNear(x, y) < 1 + scale) continue;
    lay(piece, x, y, scale, k, across ? deep + 0.1 : 0);
    if (stony && !shore && roll() < 0.45) { const t = off('dress.dry-boulder', x + a * (0.8 + roll() * ROCKS.deep) + b * (roll() - 0.5) * 3, y + b * (0.8 + roll() * ROCKS.deep) + a * (roll() - 0.5) * 3, 0.4, a, b); if (t) lay('dress.dry-boulder', ...t, 0.16 + roll() ** 2 * 0.5, k); }
    // (a bank's growth is some clumps deep, here and there)
    if (shore && !across && piece !== SHUT.stone[0]) for (let q = Math.floor(roll() ** 2 * 3.4); q > 0; q--) { const [p, s0, s1] = kinds[roll() < 0.25 ? 0 : 1], back = 0.5 + roll() * 2.2, side = (roll() - 0.5) * 2.4, t = off('', x + a * back + b * side, y + b * back + a * side, 0, a, b), what = piece === 'dress.reeds' && roll() < 0.6 ? piece : p, size = s0 + roll() * s1; if (t) lay(what, ...t, size, k); }
  }
  return n;
}
