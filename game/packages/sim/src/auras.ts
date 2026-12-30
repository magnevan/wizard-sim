/**
 * The auras and Hastes a wizard wears, from itself and from friends: as many as their casters have Bindings for, all at work at
 * once. They are kept like the wards (wards.ts): in AURA_SLOTS slots, oldest first, with no gaps; aura p of seat i is at index
 * `i + p * MAX_SEATS` of Seats.aura, auraEls and auraBy, and those of a soldier who fights beside you after all the seats' (world.ts wornAt).
 * why: design/2026-12-23-several-sigil-buffs
 */
import { grown, OPENING, STRUCT } from './config';
import { EL, N_EL } from './elements';
import { len } from './geom';
import { AURA_SLOTS, EV, KIND, MAX_SEATS, wearPlace, wornAt, wearerAt, type World } from './world';

/** Does body i wear any aura? */
export const wearsAura = (w: World, i: number): boolean => { const at = i < 0 ? -1 : wearPlace(w, i); return at >= 0 && w.seats.aura[wornAt(at, 0, AURA_SLOTS)] > 0; };

/** Every aura body i wears (indices, oldest first). */
export function aurasOn(w: World, i: number): number[] {
  const out: number[] = [];
  const at = i < 0 ? -1 : wearPlace(w, i);
  if (at < 0) return out;
  for (let p = 0, k = at; p < AURA_SLOTS && w.seats.aura[k = wornAt(at, p, AURA_SLOTS)] > 0; p++) out.push(k);
  return out;
}

/** Whose Binding holds the aura at index `k`: its caster's, or the wearer's own when nobody cast it. why: design/2026-12-23-playtest-numbers */
export const auraHolder = (w: World, k: number): number => (w.seats.auraBy[k] >= 0 ? w.seats.auraBy[k] : wearerAt(w, k, AURA_SLOTS));

/** Runes of element `id` in the aura at `k`. */
export const auraRunes = (w: World, k: number, id: number): number => w.seats.auraEls[k * N_EL + id - 1];

/**
 * Does body i wear Bulldoze (Sigil + Earth), its own or a friend's? Walking into enemies shoves them aside, nobody can grab it and
 * nothing knocks it down; a freeze and a stun still stop it. why: design/2026-12-29-bulldoze-stops-grabs-and-knockdowns
 */
export const bulldozes = (w: World, i: number): boolean => wearsAura(w, i) && aurasOn(w, i).some((k) => auraRunes(w, k, EL.earth) > 0);

/** How far the aura at `k` reaches (u): it grows with its element runes like any spell. why: design/2026-12-24-more-runes-more-ground */
export function auraReach(w: World, k: number): number {
  let n = 0;
  for (let id = 1; id <= N_EL; id++) if (id !== EL.sigil) n += auraRunes(w, k, id);
  return grown(STRUCT.auraRadius, n);
}

/** Is the aura at `k` a Haste (Sigil alone: no elements)? */
export function isHaste(w: World, k: number): boolean {
  for (let id = 1; id <= N_EL; id++) if (id !== EL.sigil && auraRunes(w, k, id)) return false;
  return true;
}

/** Closes the gaps that ended auras left on seat i. Indices past an ended one are stale after it. */
export function packAuras(w: World, i: number): void {
  const s = w.seats, at = wearPlace(w, i);
  if (at < 0) return;
  let kept = 0;
  for (let p = 0; p < AURA_SLOTS; p++) {
    const k = wornAt(at, p, AURA_SLOTS), to = wornAt(at, kept, AURA_SLOTS);
    if (s.aura[k] <= 0) continue;
    if (to !== k) {
      s.aura[to] = s.aura[k]; s.auraBy[to] = s.auraBy[k]; s.auraEls.copyWithin(to * N_EL, k * N_EL, (k + 1) * N_EL);
      s.aura[k] = 0;
    }
    kept++;
  }
}

/** Puts an aura of `els` on body i, who has a place for it (world.ts takePlace), held by `by`, for `ticks`. There is a slot for every Binding, so one is always free. */
export function putAura(w: World, i: number, by: number, els: Uint8Array, ticks: number): void {
  const s = w.seats, k = wornAt(wearPlace(w, i), aurasOn(w, i).length, AURA_SLOTS);
  s.auraEls.set(els, k * N_EL); s.aura[k] = ticks; s.auraBy[k] = by;
}

/** Ends the auras `by` holds on seat i. True if there were any. */
export function endAuras(w: World, i: number, by: number): boolean {
  let any = false;
  for (const k of aurasOn(w, i)) if (auraHolder(w, k) === by) { w.seats.aura[k] = 0; any = true; }
  packAuras(w, i);
  return any;
}

/** Who opened seat i (an aura with Arcane in it), one entry for each Opening on it. */
export const openers = (w: World, i: number): number[] => aurasOn(w, i).filter((k) => auraRunes(w, k, EL.arcane) > 0).map((k) => auraHolder(w, k));

/** Is seat i opened? Its runes come back faster, its hits cost whoever opened it, and its magic is easier to disrupt (OPENING). */
export const opened = (w: World, i: number): boolean => aurasOn(w, i).some((k) => auraRunes(w, k, EL.arcane) > 0);

/** Is seat `on` near enough for `by` to open it, or to keep it open (OPENING.range)? */
export const openReach = (w: World, by: number, on: number): boolean => by === on || len(w.bodies.x[on] - w.bodies.x[by], w.bodies.y[on] - w.bodies.y[by]) <= OPENING.range;

/** Ends the Openings on seat i whose caster has gone too far off, fallen or left: nobody stands behind them. */
export function tickOpenings(w: World, i: number): void {
  const b = w.bodies, s = w.seats;
  let any = false;
  for (const k of aurasOn(w, i)) {
    const by = auraHolder(w, k);
    if (!auraRunes(w, k, EL.arcane) || by === i || (s.active[by] && b.kind[by] === KIND.wizard && !b.downed[by] && openReach(w, by, i))) continue;
    s.aura[k] = 0; any = true;
    w.events.push({ tick: w.clock[0], kind: 'burst', who: by, x: b.x[i], y: b.y[i], amount: 1, look: EL.arcane, ev: EV.dismiss, text: 'dismissed' });
  }
  if (any) packAuras(w, i);
}

/**
 * What a hit of `whole` on body t, before any ward, costs whoever opened it: OPENING.share of it for each Opening, past every ward and
 * resistance. A friend who opened t pays it here and now; returns t's own part, for the Openings it holds itself. Nothing struck the
 * friend, so it leaves their `lastHit` alone: their ward doesn't flare and a rally they give isn't shaken.
 */
export function openPrice(w: World, t: number, whole: number): number {
  if (t >= MAX_SEATS || whole <= 0) return 0;
  const b = w.bodies, d = OPENING.share * whole;
  let own = 0;
  for (const by of openers(w, t)) {
    if (by === t) { own += d; continue; }
    if (b.downed[by] || w.mode.unhurt?.(w, by)) continue;
    w.tally?.harm(w, by, by, d, 0, null);
    b.hp[by] -= d; b.lastEl[by] = EL.arcane; b.lastMix[by] = 0;
    w.events.push({ tick: w.clock[0], kind: 'hit', who: by, x: b.x[by], y: b.y[by], amount: d, look: EL.arcane, ev: EV.openPrice });
  }
  return own;
}
