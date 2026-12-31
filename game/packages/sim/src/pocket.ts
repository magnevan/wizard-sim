/**
 * What a wizard carries to use once, one of each kind at most: what a story gives instead when its item is no better than the one they have
 * (story-gift.ts). A number key uses it (CAMP_PRESS wear, with POCKET_WORD plus its number in place of an item's), and it is gone; with nothing
 * for it to do it stays. Which key is each page's own affair (client belt.ts). Kept and carried along like the items (worn.ts).
 * why: design/2026-12-29-things-to-use-once
 */
import { WEAR } from './config';
import { rules } from '@wizard-sim/rules';
import { leaveQueue, queueOf, setQueue, shutJar } from './cast';
import { EL, KEYED_EL, N_EL, elementName } from './elements';
import { len } from './geom';
import { possessed } from './possess';
import { here, standsUp } from './sink';
import { queuedOf } from './structures';
import { EV, KIND, MAX_BIND, MAX_SEATS, QUEUE_MAX, bindMax, concMax, runeMax, type World } from './world';
import { POCKET, JAR, carries, jarOf, jarOpen, setJar, usedUp } from './worn';

/** The things, by POCKET's numbers. */
export const POCKETS = [
  null,
  { id: 'flask', name: 'A warm flask', says: 'Fills all your runes and your Concentration, once' },
  { id: 'salts', name: 'Smelling salts', says: 'Gets a fallen friend nearby up at once. If all of you are down, it gets you up' },
  { id: 'chalk', name: 'A stick of blue chalk', says: 'One more Sigil, until you next sleep' },
  { id: 'bottle', name: 'A bottle for a spell', says: 'Pour in the runes you have queued, up to five in all, bit by bit. With nothing queued, open it and cast them all as one spell' },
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
  return Math.max(all ? 1 - has / all : 0, most ? 1 - Math.max(0, s.conc[i]) / most : 0);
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
/**
 * What the bottle would hold with seat `i`'s queued runes poured in, and the places in the queue that go: the paid ones that find room. One that would
 * cancel something in there stays where it is.
 */
export function pours(w: World, i: number): { jar: number[]; gone: number[] } {
  let jar = jarOf(w, i).map((el) => elementName(el));
  const gone: number[] = [];
  queueOf(w, i).forEach((el, k) => {
    if (w.seats.owe[i * QUEUE_MAX + k]) return;
    const next = rules.addElement(jar, el);
    if (next.kind === 'cancel' || next.kind === 'full' || next.queue.length > JAR) return;
    jar = next.queue; gone.push(k);
  });
  return { jar: jar.map((el) => EL[el]), gone };
}
/** Seat `i`'s bottle: with runes queued they go in, open it is shut again, and else what it holds becomes the queue. why: design/2026-12-29-a-bottle-for-any-five-runes */
function useBottle(w: World, i: number): void {
  const b = w.bodies, s = w.seats, at = { tick: w.clock[0], who: i, x: b.x[i], y: b.y[i] };
  s.bufCast[i] = 0; s.bufTicks[i] = 0; s.bufCharge[i] = 0; // (a cast pressed before, still waiting, was meant for other runes)
  if (jarOpen(w, i)) { shutJar(w, i); return; }
  if (!w.seats.queueLen[i]) { setQueue(w, i, jarOf(w, i).map((el) => elementName(el))); w.items!.open[i] = 1; w.events.push({ ...at, kind: 'queue', look: jarOf(w, i)[0] }); return; }
  const { jar, gone } = pours(w, i);
  leaveQueue(w, i, gone); setJar(w, i, jar);
  w.events.push({ ...at, kind: 'queue', look: jar[jar.length - 1] });
}

/** Does seat `i` carry thing `k`, and would it do something now? */
export function pocketWorks(w: World, i: number, k: number): boolean {
  if (w.bodies.kind[i] !== KIND.wizard || !carries(w, i, k)) return false;
  if (k === POCKET.salts) return saltsFor(w, i) >= 0;
  if (w.bodies.downed[i] || possessed(w, i)) return false;
  if (k === POCKET.chalk) { const n = bindMax(w, i); return !w.items!.chalked[i] && n > 0 && n < MAX_BIND; }
  if (k === POCKET.bottle) return jarOpen(w, i) || (w.seats.queueLen[i] ? pours(w, i).gone.length > 0 : jarOf(w, i).length > 0);
  return k === POCKET.flask && lacks(w, i) > 0.02;
}
/** Seat `i` uses its thing `k`. */
export function usePocket(w: World, i: number, k: number): void {
  if (!pocketWorks(w, i, k)) return;
  if (k === POCKET.bottle) { useBottle(w, i); return; } // (it is gone when what it holds is cast: jarSpent)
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
  usedUp(w, i, k);
}
