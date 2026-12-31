/**
 * Cosmetic maths shared by the art code. Every random-looking choice is a hash of integers
 * (an effect's seed, a particle index), never Math.random, so a frame is a pure function of
 * the sim state and the clock and screenshots don't flicker between runs.
 */

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const easeOut = (k: number): number => 1 - (1 - k) * (1 - k);

/** Integer hash -> [0, 1). The mock-ups' rand, so ported effects keep their exact scatter. */
export function rand(a: number, b = 0, c = 0): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul((b | 0) + 40503, 668265263) ^ Math.imul((c | 0) + 32587, 1442695041);
  h = Math.imul(h ^ (h >>> 15), -2048144777); h = Math.imul(h ^ (h >>> 13), -1028477379); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

