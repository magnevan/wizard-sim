/**
 * Bo the carter as he stands in the world: how far he has got, his lamp, his cart and what he calls out. Whoever only has to know about him
 * (bystanders.ts, trip.ts) reads it here; what moves him is carter.ts, which needs those two. why: design/2026-12-29-the-lamps
 */
import { ARCH } from './archetypes';
import { T } from './config';
import { HOUR } from './day';
import { taleEnded } from './folk';
import { len } from './geom';
import type { World } from './world';

export const CARTER = {
  /** The hour from which he stands there. */
  from: HOUR.sunset + 0.4,
  /** u/s he goes; u he walks before the middle of his cart, and that he gets to the shafts within. */
  pace: 2.3, pulls: 1.55, ready: 0.25,
  /** How many parts the flame has; u of light with all of it, and with each part less; s of Fire until it is whole again, and s after which Fire is forgotten. */
  flame: 3, light: 7.5, less: 1.3, catches: 0.8, cools: 0.5,
  /** u past the light at which he still counts somebody as with him, and u from everybody at which he gives up and it all begins again. */
  with: 1, lost: 60,
  /** The deer: s from one's end to the next, less a share of it for each friend; u from the cart that they start; u/s; u from its middle at which they are at the lamp. */
  every: 5.5, sooner: 0.3, starts: 22, speed: 10.5, reach: 1.7,
  /** The shades: how many at once, more for each friend; s between them; u from the cart that they come at. */
  shades: 3, more: 2, comes: 4.5, out: 18,
  /** u round the cart that nobody stands in, and u/s they are moved off it. */
  wide: 1.2, shoves: 4,
} as const;
/** `none`: he isn't there. `waits`: by his cart, talking. `walks`. `there`: he has come where he was going. `gone`: and has left. */
export const CARTER_PHASE = { none: 0, waits: 1, walks: 2, there: 3, gone: 4 } as const;
const P = CARTER_PHASE;
/** `flame` parts left; `fire`, `cool` ticks of Fire on it; `leg` of the way he is on; the deer: what it does, ticks of that, how many there have been; ticks to the next shade; the lamp's body, and the one the deer's blow comes from, + 1; `goes`: is he on the move this tick. */
export const CS = { phase: 0, flame: 1, fire: 2, cool: 3, leg: 4, does: 5, t: 6, runs: 7, shade: 8, lamp: 9, src: 10, goes: 11, size: 12 } as const;
export const CA = { x: 0, y: 1, face: 2, dx: 3, dy: 4, dface: 5, size: 6 } as const;
export interface Carter { state: Int32Array; at: Float64Array }
export const newCarter = (): Carter => ({ state: new Int32Array(CS.size), at: new Float64Array(CA.size) });

export const st = (w: World): Int32Array => w.carter!.state, at = (w: World): Float64Array => w.carter!.at;
export const carterPhase = (w: World): number => (w.carter ? st(w)[CS.phase] : P.none);
/** Is he on his way, so that nothing else of a crowd's day is his? */
export const carterWalks = (w: World): boolean => carterPhase(w) === P.walks;
/** Has he any flame, and does he pull? What his body does goes by it. */
/** Is `i` him, with the shafts in his hands? */
export const carterPulls = (w: World, i: number): boolean => carterWalks(w) && st(w)[CS.flame] > 0 && w.bodies.arch[i] === ARCH.bystander && len(w.bodies.x[i] - at(w)[CA.x], w.bodies.y[i] - at(w)[CA.y]) < CARTER.pulls + CARTER.ready;
export const carterDoes = (w: World): 'goes' | 'waits' | 'cowers' => (!st(w)[CS.flame] ? 'cowers' : st(w)[CS.goes] ? 'goes' : 'waits');
/** Is his crowd `id` about? */
export function carterOut(w: World, id: string): boolean {
  if (!w.carter) return false;
  const p = carterPhase(w);
  return id === 'calm-bo' ? p === P.walks || (p < P.there && !taleEnded(w) && (w.day?.pos[0] ?? 0) >= CARTER.from) : p === P.there;
}
/** The light round his lamp, if it burns. */
export function carterLight(w: World): { x: number; y: number; r: number } | undefined {
  const p = carterPhase(w);
  return (p === P.waits || p === P.walks || p === P.there) && st(w)[CS.flame] ? { x: at(w)[CA.x], y: at(w)[CA.y], r: CARTER.light - (CARTER.flame - st(w)[CS.flame]) * CARTER.less } : undefined;
}
/** His cart, to be drawn: `heat`: how near a lamp that is out is to burning; `k`: how much of its flame there is. */
export function carterNow(w: World): { x: number; y: number; face: number; goes: boolean; k: number; r: number; heat: number } | undefined {
  const p = carterPhase(w);
  if (p === P.none || p === P.gone) return undefined;
  const a = at(w), s = st(w);
  return { x: a[CA.x], y: a[CA.y], face: a[CA.face], goes: !!s[CS.goes], k: s[CS.flame] / CARTER.flame, r: carterLight(w)?.r ?? 0, heat: Math.min(1, s[CS.fire] / T(CARTER.catches)) };
}
/** What he calls out on the way. */
export function carterSays(w: World): string | undefined {
  if (!carterWalks(w)) return undefined;
  const s = st(w);
  if (!s[CS.flame]) return "It's out! Fire! Has anybody got fire?";
  if (s[CS.does] && s[CS.t] < T(1.6)) return s[CS.runs] < 2 ? "There! It wants the lamp! Get in its way!" : 'Another one!';
  if (!s[CS.goes]) return "Not without you. Come back in the light.";
  return s[CS.flame] === 1 ? "That's very little lamp. Can you give it some fire?" : undefined;
}
