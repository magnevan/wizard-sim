/**
 * The wards a wizard wears, or a soldier who fights beside you. Each caster can keep a glass one and stone armour on you, so you wear up to WARD_SLOTS,
 * oldest first, with no gaps: ward p of seat i is at index `i + p * MAX_SEATS` of Seats.ward, wardEls, wardHp, wardMax and wardBy (so index i is the
 * oldest), and an ally's come after all the seats' (world.ts wornAt). Everything here takes the wearer's body, or a ward's index `k`.
 *
 * Wards never multiply. The best one answers each element of a hit, those of the same kind split what it costs, and a general
 * ward answers what no elemental one does. why: design/2026-12-23-wards-from-several-casters, design/2026-12-29-stone-armour-beside-a-ward
 */
import { CASTING, DISRUPT, STRUCT } from './config';
import { EL, N_EL } from './elements';
import { wardGeneral, wardPoints } from './guards';
import { drainShield, wardResist } from './walls';
import { mirrored } from './worn';
import { metInFight } from './fighting';
import { WARD, WARD_SLOTS, wearPlace, wornAt, wearerAt, type World } from './world';

/** The Seats.wardBy of a ward lent by the ground you stand on (old-stone.ts): no seat's, and not -1 either, any other ward nobody keeps up. */
export const LENT = -2;

/** The body wearing the ward at index `k`. */
export const wearerOf = (w: World, k: number): number => wearerAt(w, k, WARD_SLOTS);

/** Every ward body i wears (indices, oldest first); `kind` for only the glass ones (WARD.ward) or the stone. */
export function wardsOn(w: World, i: number, kind = 0): number[] {
  const out: number[] = [], at = i < 0 ? -1 : wearPlace(w, i);
  if (at < 0) return out;
  for (let p = 0, k = at; p < WARD_SLOTS && w.seats.ward[k = wornAt(at, p, WARD_SLOTS)]; p++) if (!kind || w.seats.ward[k] === kind) out.push(k);
  return out;
}

/** The ward of this `kind` (WARD.ward or WARD.stone) seat `by` keeps on seat i, or -1. Your own takes in one that nobody holds (Charm's). */
export function wardFrom(w: World, i: number, by: number, kind: number): number {
  for (const k of wardsOn(w, i, kind)) if (w.seats.wardBy[k] === by || (by === i && w.seats.wardBy[k] === -1)) return k;
  return -1;
}

/** Where a ward of this `kind` cast on seat i by `by` goes: in place of the one like it they already keep there, else after the last; with no room, in place of the one nobody holds. */
export function wardPlace(w: World, i: number, by: number, kind: number): number {
  const k = wardFrom(w, i, by, kind), worn = wardsOn(w, i);
  if (k >= 0) return k;
  return worn.length < WARD_SLOTS ? wornAt(wearPlace(w, i), worn.length, WARD_SLOTS) : worn.find((j) => w.seats.wardBy[j] < 0) ?? worn[0];
}

/** Ends the ward at index `k`; the wearer's later ones move up, so indices past it are stale. */
export function endWard(w: World, k: number): void {
  const s = w.seats;
  let to = k;
  for (const from of wardsOn(w, wearerOf(w, k))) {
    if (from <= k) continue;
    s.ward[to] = s.ward[from]; s.wardHp[to] = s.wardHp[from]; s.wardMax[to] = s.wardMax[from]; s.wardBy[to] = s.wardBy[from];
    s.wardEls.copyWithin(to * N_EL, from * N_EL, (from + 1) * N_EL);
    to = from;
  }
  s.ward[to] = WARD.none;
}

/** Ends every ward on seat i. */
export function dropWards(w: World, i: number): void { for (const k of wardsOn(w, i).reverse()) endWard(w, k); }

/** Who answers an element: the resistance points of the strongest elemental ward against it (0: a general one answers), and the casters who split the cost (-1: nobody, Charm's). Casters, not indices: a ward can end between the answer and the bill. */
export interface Answer { points: number; by: number[] }
const NOBODY: Answer = { points: 0, by: [] };

/** Which of the glass wards `ks` answer element `id`. A `blow` passes the elemental ones; Arcane passes them all. */
export function answerTo(w: World, ks: number[], id: number, blow = false): Answer {
  if (!ks.length || id === EL.arcane) return NOBODY;
  const from = (of: number[]): number[] => of.map((k) => w.seats.wardBy[k]);
  const with_ = blow ? [] : ks.filter((k) => wardPoints(w, k, id) > 0);
  if (with_.length) return { points: Math.max(...with_.map((k) => wardPoints(w, k, id))), by: from(with_) };
  return { points: 0, by: from(ks.filter((k) => wardGeneral(w, k))) };
}

/** The share of an effect an answer lets through. */
export const lets = (a: Answer): number => (a.points ? 1 / (1 + a.points) : a.by.length ? 1 - STRUCT.wardSoftens : 1);

/** Whose body, who answered part of a hit on it, what they `held` off and what `got` through them, as they pay for it; `kept`: the damage held off, where that isn't the price (hit.ts, for the tally). */
export interface Bill { on: number; a: Answer; held: number; got: number; kept?: number }

/**
 * The wards that answered pay between them: a general one for each point held off, an elemental one for each point that got
 * through, out of its caster's Concentration. One that nobody holds (Charm's) wears out on its own cushion instead.
 * A caster whose ward pays for an enemy's (`src`) blow is in a fight.
 */
export function payWards(w: World, bills: Bill[], src = -1): void {
  const s = w.seats;
  for (const { on, a, held, got, kept = held } of bills) {
    const n = a.by.length;
    if (!n || (held <= 0 && got <= 0)) continue;
    for (const by of a.by) {
      if (kept > 0) w.tally?.held(w, on, by, kept / n, a.points ? 'element' : 'ward', src);
      if (by >= 0) { metInFight(w, src, by); drainShield(w, by, (mirrored(w, by) * (a.points ? CASTING.wardSpecific * got : CASTING.wardGeneral * held)) / n); continue; }
      const k = wardsOn(w, on).find((j) => s.wardBy[j] < 0) ?? -1;
      if (k >= 0 && (s.wardHp[k] -= held / n) <= 0) endWard(w, k);
    }
  }
}

/** Which of the general wards' casters `by` can pay `held` points between them, whole and in equal shares: all of them, else without the poorest, and so on; none if nobody can. */
export function whoCanPay(w: World, by: readonly number[], held: number): number[] {
  const share = (q: number, n: number): number => (q < 0 ? 0 : (mirrored(w, q) * CASTING.wardGeneral * held) / n), left = (q: number): number => (q < 0 ? Infinity : w.seats.conc[q]);
  const all = [...by].sort((p, q) => left(q) - left(p) || p - q);
  while (all.length && all.some((q) => left(q) < share(q, all.length))) all.pop();
  return all;
}

/** Arcane's disruption `d` on seat t's glass wards: those with an Arcane coat answer it, less the strongest coat's share, else all of them do; they split it. One that nobody holds has no Concentration to lose, so it takes no part. */
export function disruptWards(w: World, t: number, d: number): void {
  const s = w.seats, ks = wardsOn(w, t, WARD.ward).filter((k) => s.wardBy[k] >= 0), arc = (k: number): number => s.wardEls[k * N_EL + EL.arcane - 1];
  const best = Math.max(0, ...ks.map(arc)), pay = best ? ks.filter((k) => arc(k) > 0) : ks;
  for (const k of pay) drainShield(w, s.wardBy[k], (mirrored(w, s.wardBy[k]) * DISRUPT.shield * d) / (1 + wardResist(best)) / pay.length);
}

const lifeOf = (w: World, k: number): number => (w.seats.ward[k] ? w.seats.wardEls[k * N_EL + EL.life - 1] : 0);

/** The Life runes that raise seat i's max health: those of its strongest Life ward. */
export const wardLife = (w: World, i: number): number => Math.max(0, ...wardsOn(w, i).map((k) => lifeOf(w, k)));

/** The Life runes the ward at `k` is kept up for: its own, or its part of the strongest one's where several casters give Life. */
export function lifeUpkeep(w: World, k: number): number {
  const own = lifeOf(w, k), i = wearerOf(w, k);
  if (!own) return 0;
  let all = 0;
  for (const j of wardsOn(w, i)) all += lifeOf(w, j);
  return (own * wardLife(w, i)) / all;
}

/** Takes the Life out of the ward at `k`: other elements and stone stay, a ward of Life alone ends. */
export function endLife(w: World, k: number): void {
  if (!lifeOf(w, k)) return;
  w.seats.wardEls[k * N_EL + EL.life - 1] = 0;
  if (w.seats.ward[k] === WARD.ward && wardGeneral(w, k)) endWard(w, k); // (left alone it would turn into a plain Shield ward)
}

/** The same for every ward on seat i. */
export function endWardLife(w: World, i: number): void { for (const k of wardsOn(w, i).reverse()) endLife(w, k); }

/** What seat i's glass wards look like together, for the view: the most runes any of them has of each element, and the cushion of all. */
export function wornGlass(w: World, i: number): { ks: number[]; els: Uint8Array; hp: number } {
  const ks = wardsOn(w, i, WARD.ward), els = new Uint8Array(N_EL);
  let hp = 0;
  for (const k of ks) {
    hp += w.seats.wardHp[k];
    for (let e = 0; e < N_EL; e++) els[e] = Math.max(els[e], w.seats.wardEls[k * N_EL + e]);
  }
  return { ks, els, hp };
}
