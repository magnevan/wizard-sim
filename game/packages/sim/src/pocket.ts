/**
 * What a wizard carries to use once, one of each kind at most: what a story gives instead when its item is no better than the one they have
 * (story-gift.ts). A number key uses it (CAMP_PRESS wear, with POCKET_WORD plus its number in place of an item's), and it is gone; with nothing
 * for it to do it stays. Which key is each page's own affair (client belt.ts). Kept and carried along like the items (worn.ts).
 * why: design/2026-12-29-things-to-use-once
 */
import { WEAR } from './config';
import { EL, KEYED_EL, N_EL } from './elements';
import { len } from './geom';
import { possessed } from './possess';
import { here, standsUp } from './sink';
import { queuedOf } from './structures';
import { EV, KIND, MAX_BIND, MAX_SEATS, bindMax, concMax, runeMax, type World } from './world';
import { ONCE_LENT, POCKET, carries, pocketBit } from './worn';

/** The things, by POCKET's numbers. */
export const POCKETS = [
  null,
  { id: 'flask', name: 'A warm flask', says: 'Fills all your runes and your Concentration, once' },
  { id: 'salts', name: 'Smelling salts', says: 'Gets a fallen friend nearby up at once. If all of you are down, it gets you up' },
  { id: 'chalk', name: 'A stick of blue chalk', says: 'One more Sigil, until you next sleep' },
] as const;
/** What a key's press says in place of an item's number, plus the thing's own. */
export const POCKET_WORD = 255;
/** Or, as a player comes in, that what they carry follows (aimY, its pocketBits): the word of what they own has no room for it. */
export const CARRY_WORD = 512;

/** How much of its runes and Concentration seat `i` lacks, 0 to 1: what is queued counts as had. */
export function lacks(w: World, i: number): number {
  const s = w.seats;
  let all = 0, has = 0;
  for (let e = 1; e <= KEYED_EL; e++) { const most = runeMax(w, i, e); all += most; has += Math.min(most, s.runes[i * N_EL + e - 1] + queuedOf(w, i, e)); }
  const most = concMax(w, i);
  return Math.max(all ? 1 - has / all : 0, most ? 1 - s.conc[i] / most : 0);
}
/** Whom the salts of seat `i` would get up: the nearest fallen friend in reach, or, if `i` is down and nobody else is standing, `i`; else -1. */
export function saltsFor(w: World, i: number): number {
  const b = w.bodies;
  let best = -1, near = WEAR.saltsReach, up = false;
  for (let d = 0; d < MAX_SEATS; d++) {
    if (d === i) continue;
    if (!here(w, d)) continue; // (nobody at them: nothing wasted on who has left)
    if (!b.downed[d]) { up = true; continue; }
    const far = len(b.x[d] - b.x[i], b.y[d] - b.y[i]);
    if (far < near) { near = far; best = d; }
  }
  return b.downed[i] ? (up ? -1 : i) : best;
}
/** Does seat `i` carry thing `k`, and would it do something now? */
export function pocketWorks(w: World, i: number, k: number): boolean {
  if (w.bodies.kind[i] !== KIND.wizard || !carries(w, i, k)) return false;
  if (k === POCKET.salts) return saltsFor(w, i) >= 0;
  if (w.bodies.downed[i] || possessed(w, i)) return false;
  if (k === POCKET.chalk) { const n = bindMax(w, i); return !w.items!.chalked[i] && n > 0 && n < MAX_BIND; }
  return k === POCKET.flask && lacks(w, i) > 0.02;
}
/** Seat `i` uses its thing `k`. */
export function usePocket(w: World, i: number, k: number): void {
  if (!pocketWorks(w, i, k)) return;
  const it = w.items!, s = w.seats, b = w.bodies;
  if (k === POCKET.salts) { const d = saltsFor(w, i); standsUp(w, d, i, WEAR.salts); }
  else if (k === POCKET.chalk) {
    it.chalked[i] = 1;
    w.events.push({ tick: w.clock[0], kind: 'burst', who: i, x: b.x[i], y: b.y[i], amount: 1.2, look: EL.sigil, ev: EV.rally });
  } else {
    for (let e = 1; e <= KEYED_EL; e++) { const r = i * N_EL + e - 1; s.runes[r] = Math.max(s.runes[r], runeMax(w, i, e) - queuedOf(w, i, e)); }
    s.conc[i] = concMax(w, i);
    w.events.push({ tick: w.clock[0], kind: 'burst', who: i, x: b.x[i], y: b.y[i], amount: 1.2, look: EL.life, ev: EV.rally });
  }
  const bit = pocketBit(k), lent = bit << ONCE_LENT;
  it.once[i] &= ~(it.once[i] & lent ? lent : bit);
}
