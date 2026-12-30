// Where open ground ends on the level, nothing else shows it: a wood is closed before its first trunks, and stands back
// where it would hide the party. So brush, boulders and fallen logs lie along that line, drawn only.
// why: code/2026-12-27-where-the-way-ends
import { Terrain, dist } from './route.mjs';

const HEM = { step: 2.7, in: 1.5, /** and a boulder or a log, further, or a body walks into it */ big: 2.7, thin: 0.35, /** along a road's way out, where the line is short and straight: how much more is left out, and u that what stands there stands back at the most */ gaps: 0.45, back: 1.1, stone: 0.07, log: 0.05 };
/** Behind a bank only their tops show: leafy ones, a little larger and nearer the open ground, or the bank's edge cuts them into scraps. Much larger, they hide whoever stands there. */
const TALL = { by: ['laurel', 'laurel', 'gold'], in: 0.9, scale: 0.95, more: 0.3 };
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
 * Lays it into `objects` and says how many pieces it took. Of the scene, by cells (`W` + 1 to a row, `G` u each, their
 * places `X`, `Y`): which are walked on, their kind, level and height in m (`high`), and those beside a ramp (`sided`): 1
 * where its own side shows, 2 at its low end; 3 is ground closed behind a bank, too narrow for a boulder or a log; 4 a ramp's low end where boulders lie, or bushes on both sides look like gateposts. 2 to 4 always get some. `at` turns a place into the scene's cells, `wave` slowly picks which bushes grow together.
 */
export function brush({ walk, kind, level, joined = (a, b) => level[a] === level[b], sided, W, G, X, Y, high, at, roadNear, wave, seed, bare = () => '', loose = () => false }, objects) {
  const roll = Terrain.mulberry(Terrain.hashSeed(`${seed}/hem`)), laid = grid(), row = W + 1;
  const free = (x, y, r) => { for (const t of laid.near(x, y, 9)) if (dist(t, [x, y]) < t[2] + r) return false; return true; };
  let n = 0;
  for (let k = 0; k < walk.length; k++) if (walk[k]) for (const [a, b] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
    const o = k + a + b * row;
    if (walk[o] || sided[o] === 1 || kind[o] === 'W' || !joined(o, k)) continue;
    const jx = (roll() - 0.5) * 0.8, jy = (roll() - 0.5) * 0.8, dice = roll() * (sided[o] === 4 ? HEM.stone : 1), tall = sided[o] === 3, big = !tall && dice < HEM.stone + HEM.log;
    // (a log lies along the line, so only where that runs straight)
    const straight = [-2, -1, 1, 2].every((q) => { const m = k + q * b + q * a * row; return walk[m] && !walk[m + a + b * row] && joined(m, k); });
    const off = big && (dice < HEM.stone || straight) ? HEM.big : tall ? TALL.in : HEM.in + (loose(o) ? roll() * HEM.back : 0), x = X(k) + a * off + jx, y = Y(k) + b * off + jy;
    const [piece, r, bearing] = big && dice < HEM.stone ? ['dress.dry-boulder', 2, roll() * 360]
      : big && straight ? ['dress.mossy-log', 3.6, (b ? 180 : 90) + (roll() - 0.5) * 24]
        : [`setpiece.bush-${(tall ? TALL.by : BRUSH[Math.floor((wave(x, y) + 2) * 0.74) % 3])[Math.floor(roll() * 3)]}`, HEM.step / 2, roll() * 360];
    // (thinned out here and there, so it stands in clumps)
    if (bare(x, y) === 'none' || !free(x, y, r) || roadNear(x, y) < r + 1.5 || (!sided[o] && roll() < (loose(o) ? HEM.gaps : HEM.thin) && !free(x, y, r + 2))) continue;
    laid.push([x, y, r]); n++;
    // (where the land is burnt no bush grows, and stones say where the open ground ends)
    const burnt = bare(x, y) === 'burnt' && piece.startsWith('setpiece.');
    // (and beside a road out nothing tall: it would hide whoever walks there)
    const scale = piece.startsWith('dress') ? 0.6 + roll() * 0.3 : tall ? TALL.scale + roll() * TALL.more : loose(o) ? Math.min(0.85 + roll() ** 2 * 0.9, 0.35 + roadNear(x, y) / 9) : 0.8 + roll() * 0.5;
    objects.push({ id: `hem-${n}`, kind: 'loose', piece: burnt ? 'dress.dry-boulder' : piece, at: at(x, y), h: high(k), bearing: Math.round(bearing), scale: +(burnt ? 0.45 + 0.25 * scale : scale).toFixed(2) });
  }
  return n;
}
