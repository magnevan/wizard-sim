/**
 * Pressure and power from a moment's futures. Plain JavaScript: the tools and the page both use it. README.md beside this file.
 * A future: the wizard's health each half second, as shares of what they had (0 once fallen), and the enemies' health, as shares of theirs.
 * @typedef {{ hp: number[], foe: number[] }} Future
 */
export const mean = (a) => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : 0);
/** How far on it looks, s. Averaging them keeps a death just after the last from counting for nothing. */
export const AHEAD = [1, 2, 3, 4, 5, 6];
/** Least share that counts as kept: a sure death is log2(1.04 / 0.04) = 4.7 halvings, not endlessly many. */
const LEAST = 0.04;
/** A share kept as halvings: 1 is half gone, 2 three quarters. */
export const halvings = (kept) => -Math.log2((kept + LEAST) / (1 + LEAST));
/** The mean of the best of `k` draws from `v`. */
export function bestOf(v, k) { const s = [...v].sort((a, b) => a - b); let e = 0, was = 0; s.forEach((q, i) => { const c = ((i + 1) / s.length) ** k; e += q * (c - was); was = c; }); return e; }
/** The lowest share of today's health within `t` s, for each future. */
export const lows = (futures, t) => futures.map((f) => Math.min(...f.hp.slice(0, t * 2)));
/** Halvings of their health that the next seconds cost a wizard who gets the best of `k` ordinary tries (1: an ordinary wizard). */
export const pressure = (futures, k = 1) => mean(AHEAD.map((t) => halvings(bestOf(lows(futures, t), k))));
/** Halvings of the enemies' health that the same seconds bring. */
export const power = (futures, k = 1) => mean(AHEAD.map((t) => -Math.log2(1 - bestOf(futures.map((f) => 1 - Math.min(1, f.foe[t * 2 - 1])), k) * (1 - LEAST))));

const rank = (a) => { const s = [...a].sort((x, y) => x - y); return a.map((v) => (s.indexOf(v) + s.lastIndexOf(v)) / 2); };
/** How alike two lists are ordered: 1 the same rises and falls, 0 no relation. */
export function order(a, b) { const p = rank(a), q = rank(b), m = mean(p), n = mean(q); return p.reduce((s, v, i) => s + (v - m) * (q[i] - n), 0) / (Math.sqrt(p.reduce((s, v) => s + (v - m) ** 2, 0) * q.reduce((s, v) => s + (v - n) ** 2, 0)) || 1); }
/** The same for a line somebody drew (`from`, `every`, `v`; null where nothing was drawn) and a number for each of these seconds. A hand is late: the best match with the line up to 2 s behind, and how far behind. */
export function follows(line, secs, values) {
  let best = [-1, 0];
  for (let lag = 0; lag <= 2; lag += 0.5) {
    const at = secs.map((t) => line.v[Math.min(line.v.length - 1, Math.round((t + lag - line.from) / line.every))] ?? null), on = secs.map((_, i) => i).filter((i) => at[i] !== null);
    if (on.length < 3) continue;
    const r = order(on.map((i) => values[i]), on.map((i) => at[i])); if (r > best[0]) best = [r, lag];
  }
  return best;
}
