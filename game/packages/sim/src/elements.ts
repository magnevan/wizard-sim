/**
 * Element ids and element-count vectors. In state an element is a byte (rules ALL order + 1,
 * 0 = none), and a spell's elements are N_EL counts in a Uint8Array slice, so effects can carry
 * their payload in typed arrays.
 *
 * Ids 1..9 are the keyed elements (rules.BASE), each with a rune pool. Ids 10 and 11 are the combined runes,
 * Ice (Water + Cold) and Steam (Water + Fire): one queue rune each, with no key, and their pools' max is always 0 (KEYED_EL).
 */
import { rules, type Element } from '@wizard-sim/rules';

export const N_EL = 11;
/** The keyed elements: ids 1..KEYED_EL have keys and pools. */
export const KEYED_EL = 9;
export const EL = {
  water: 1, life: 2, shield: 3, cold: 4, lightning: 5, arcane: 6, sigil: 7, fire: 8, earth: 9, ice: 10, steam: 11,
} as const satisfies Record<Element, number>;

export const elementName = (id: number): Element => rules.ALL[id - 1];
/** The key a conjured weapon's per-weapon tables (ARMS, STRUCT.reach) are read by: the plain blade (Sigil alone) swings as the sword does. why: code/2026-12-21-spell-pass-d */
export const weaponKey = (id: number): string => (id === EL.sigil ? 'fire' : elementName(id));
/**
 * The row a conjured weapon's blows and Strike rhythm are read from (ARMS.blow*, strikeRecovery): the plain blade has its
 * own, 'blade'; its startup, snaps, spin and looks stay the sword's (weaponKey). why: design/2026-12-21-plain-blade-row
 */
export const blowKey = (id: number): string => (id === EL.sigil ? 'blade' : elementName(id));
export const elementId = (el: Element): number => EL[el];

// The ids must match the rules' ALL order (they index rune pools and replays).
for (const el of rules.ALL) if (rules.ALL.indexOf(el) + 1 !== EL[el]) throw new Error('EL ids out of step with rules.ALL');
if (rules.ALL.length !== N_EL || rules.BASE.length !== KEYED_EL) throw new Error('N_EL out of step with rules.ALL');

/**
 * The keyed runes a combined rune is made of, in the rules' order (Ice: Water, Cold; Steam: Water, Fire), by id; [] for a
 * keyed element. In a queue slot the first part owes bit 1 and the second bit 2 (cast.ts ghosts).
 */
export const PARTS: readonly (readonly number[])[] = Array.from({ length: N_EL + 1 }, (_, id) =>
  id > KEYED_EL ? (rules.ELEMENTS[elementName(id)].of ?? []).map((e) => EL[e]) : []);

/** How many runes of `id` a queue slot holding `q` keeps from its pool: its paid parts (owe bit 1 the first part or the rune itself, bit 2 the second). */
export function slotHolds(q: number, owe: number, id: number, paid = true): number {
  const want = (bit: number) => (paid ? !(owe & bit) : !!(owe & bit));
  if (q <= KEYED_EL) return q === id && want(1) ? 1 : 0;
  const [a, b] = PARTS[q];
  return (a === id && want(1) ? 1 : 0) + (b === id && want(2) ? 1 : 0);
}

/**
 * Counts of a queue as its payload sees it: a Steam rune is a Water and a Fire (the scald), so every effect, cost and
 * resistance reads Steam as C's Water + Fire mix did. Ice stays its own rune (its damage and shards are its own).
 */
export function payloadCounts(queue: readonly Element[], out = new Uint8Array(N_EL)): Uint8Array {
  countsOf(queue, out);
  const st = out[EL.steam - 1];
  if (st) { out[EL.steam - 1] = 0; out[EL.water - 1] += st; out[EL.fire - 1] += st; }
  return out;
}

/** How many runes of keyed pool `id` the counts at slot `at` cost: each Ice costs a Water and a Cold, each Steam a Water and a Fire. 0 for the combined runes themselves. */
export function poolCost(flat: Uint8Array, at: number, id: number): number {
  if (id > KEYED_EL) return 0;
  const o = at * N_EL, n = flat[o + id - 1];
  if (id === EL.water) return n + flat[o + EL.ice - 1] + flat[o + EL.steam - 1];
  if (id === EL.cold) return n + flat[o + EL.ice - 1];
  if (id === EL.fire) return n + flat[o + EL.steam - 1];
  return n;
}

/** Counts of each element (index = id - 1) in a queue of names. */
export function countsOf(queue: readonly Element[], out = new Uint8Array(N_EL)): Uint8Array {
  out.fill(0);
  for (const e of queue) out[EL[e] - 1]++;
  return out;
}

/** A queue (element names) from 9 counts at slot `at`, in BASE order. Spells only depend on counts. */
export function queueFromCounts(flat: Uint8Array, at = 0): Element[] {
  const q: Element[] = [];
  for (let id = 1; id <= N_EL; id++) for (let k = 0; k < flat[at * N_EL + id - 1]; k++) q.push(elementName(id));
  return q;
}

/**
 * How much the form element's damage grows with its rune count n (1 = one rune's worth). Each form
 * has its own curve, as in Magicka: sprays flatten (stacking a spray barely pays), rocks steepen
 * (going all-in does), the rest grow linearly, beams included.
 * Exponents use exp/log-free maths: n is a small integer, so the curves are tabled by n.
 */
export function formCurve(form: number, n: number, sprayExp: number, rockExp: number, linear: number): number {
  if (n <= 1) return n;
  if (form === EL.life) return 1; // Life heals: its damage is none, its healing counts every rune
  if (form === EL.water || form === EL.fire || form === EL.cold) return powSmall(n, sprayExp);
  if (form === EL.earth) return powSmall(n, rockExp);
  return 1 + linear * (n - 1);
}

/** n^e for n in 1..9 and e a multiple of 0.5 (sqrt is exact); other exponents fall back to linear interpolation between halves. */
function powSmall(n: number, e: number): number {
  const half = Math.round(e * 2);
  const at = (h: number): number => {
    let r = 1;
    for (let k = 0; k < Math.floor(h / 2); k++) r *= n;
    return h % 2 ? r * Math.sqrt(n) : r;
  };
  if (Math.abs(e * 2 - half) < 1e-9) return at(half);
  const lo = Math.floor(e * 2), f = e * 2 - lo;
  return at(lo) * (1 - f) + at(lo + 1) * f;
}

/** The form element of a payload: the rules' dominant() on counts (order never matters). 0 for none. */
const PRIORITY = [EL.shield, EL.sigil, EL.life, EL.earth, EL.ice, EL.arcane, EL.lightning];
const SPRAY = [EL.water, EL.fire, EL.cold];
export function formOf(flat: Uint8Array, at = 0): number {
  for (const id of PRIORITY) if (flat[at * N_EL + id - 1]) return id;
  let best = 0, n = 0;
  for (const id of SPRAY) { const c = flat[at * N_EL + id - 1]; if (c > n) { best = id; n = c; } }
  return best;
}

/** Opposites that cancel rune for rune, as in the queue (the rules' CANCEL pairs, without Shield and Sigil's). */
const OPPOSED: readonly (readonly [number, number])[] = rules.CANCEL
  .filter(([a, o]) => ![a, o].some((e) => e === 'shield' || e === 'sigil'))
  .map(([a, o]) => [EL[a as Element], EL[o as Element]] as const);

/**
 * Cancels opposites in counts c (9 counts at `at`) rune for rune, as the queue would: what mixes in after the queue (a
 * coat) obeys the same cancels. Returns whether anything is left.
 */
export function cancelOpposed(c: Uint8Array, at = 0): boolean {
  const o = at * N_EL;
  for (const [a, b] of OPPOSED) { const m = Math.min(c[o + a - 1], c[o + b - 1]); c[o + a - 1] -= m; c[o + b - 1] -= m; }
  for (let k = 0; k < N_EL; k++) if (c[o + k]) return true;
  return false;
}
