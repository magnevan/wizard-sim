/**
 * Items a wizard wears, two at a time: what the people of a story give the party when it is over (story-gift.ts). Whoever was there owns it
 * for good; while a party is together, each of them may wear whatever any of them owns, and the ladle works for all without a place of its own.
 * They are put on and taken off by a camp's fire (night-camp.ts).
 *
 * What somebody owns outlives the world, so their page keeps it (client items-store.ts) and tells the world once, in their input (`ownsWord`).
 * A mode that has items puts newItems() on w.items in its `state` and in its `pools`; elsewhere w.items is null, and nothing here does anything.
 * why: design/2026-12-29-items-from-stories, code/2026-12-29-items-are-a-pool-of-their-own
 */
import { WEAR } from './config';
import { EL, KEYED_EL, N_EL } from './elements';
import { type Items, MAX_SEATS, runeMax, type World } from './world';

/** How many a wizard wears at once. */
export const WEAR_SLOTS = 2;
/** The items, in the order their numbers count them: the number is what pages keep, so add new ones at the end (ten at most: more don't fit in ownsWord, below what is worn). `says`: what it does, ordinary and perfect. `all`: it works for the whole party, and is never worn. */
export const WEARS = [
  { id: 'stone', name: 'The ox’s stone', from: 'Turid', says: ['One more Life rune', 'One more Life rune, and Life comes back faster'], plus: 'Life comes back faster' },
  { id: 'boots', name: 'Tormod’s boots', from: 'Tormod', says: ['Blink costs less Concentration', 'Blink costs much less Concentration'], plus: 'Blink costs even less' },
  { id: 'crown', name: 'The king’s crown', from: 'Yrsa', says: ['One more Fire, Cold and Lightning rune, each until you have used that element up twice. They come back when you sleep', 'One more Fire, Cold, Lightning and Earth rune, each until you have used that element up twice. They come back when you sleep'], plus: 'A fourth jewel, for Earth' },
  { id: 'ladle', name: 'The troll’s ladle', from: 'Gunvor', says: ['Whoever cooks at camp still has the evening for something else', 'Whoever cooks still has the evening for something else, and the meal lasts until you have gone down twice'], plus: 'Going down once doesn’t end the meal', all: true },
  { id: 'finger', name: 'The brass finger', from: 'Reidar', says: ['One more Water rune', 'One more Water rune, and Water comes back faster'], plus: 'Water comes back faster' },
  { id: 'rod', name: 'The copper rod', from: 'Solfrid', says: ['One more rune of Water, Cold or Earth. Pick which at camp', 'One more rune of Water, Cold, Earth or Lightning. Pick which at camp'], plus: 'Lightning, too' },
  { id: 'page', name: 'Jory’s page', from: 'Jory', says: ['Friends you heal back up stand with half their health. So do you, alone', 'Friends you heal back up stand with most of their health. So do you, alone'], plus: 'They stand with even more health' },
  { id: 'cushion', name: 'The armchair’s cushion', from: 'the innkeeper', says: ['Stand still for a moment, and Concentration comes back twice as fast', 'Stand still, and Concentration comes back twice as fast almost at once'], plus: 'It takes only half as long' },
  { id: 'oil', name: 'Signe’s can of oil', from: 'Signe', says: ['What your spells leave on the ground lasts half again as long', 'What your spells leave on the ground lasts twice as long'], plus: 'It all lasts twice as long' },
  { id: 'mirror', name: 'The piece of mirror', from: 'Ragna', says: ['Wards cost nothing to keep up, except for Life in them. Blows still cost you', 'Wards cost nothing to keep up, except for Life in them, and blows cost you a little less'], plus: 'Blows on your wards cost less' },
] as const satisfies readonly { id: string; name: string; from: string; says: readonly [string, string]; plus: string; all?: true }[];
export type WearId = (typeof WEARS)[number]['id'];
const N = WEARS.length, NUMBER = Object.fromEntries(WEARS.map((x, k) => [x.id, k])) as Record<WearId, number>;
/** An item's number in WEARS. */
export const wearNo = (id: WearId): number => NUMBER[id];
const forAll = (k: number): boolean => 'all' in WEARS[k];

/** How good an item is that a seat owns. In w.items.own it is what is really theirs, and over it (times `lent`) what the Tools panel lends them for this game, which counts first and which no page keeps. */
export const OWNS = { none: 0, plain: 1, perfect: 2, lent: 4 } as const;
/** What seat `i` really owns of item `k`, and what it has the use of: that, or what is lent. */
export const trulyHas = (w: World, i: number, k: number): number => (w.items?.own[i * N + k] ?? 0) & 3;
export const seatHas = (w: World, i: number, k: number): number => (w.items?.own[i * N + k] ?? 0) >> 2 || trulyHas(w, i, k);
/** What a story's end brought a seat (w.items.prize): nothing yet; the item; a perfect one; or, for who had it already, coins, or something to use once (story-gift.ts). */
export const PRIZE = { none: 0, plain: 1, perfect: 2, other: 3, flask: 4, salts: 5, chalk: 6, bottle: 7 } as const;
/** The things to use once (pocket.ts), by number. In w.items.once each is a bit (pocketBit): what is theirs in the low four, and over it (ONCE_LENT) what the Tools panel lends them, which is used first. */
export const POCKET = { flask: 1, salts: 2, chalk: 3, bottle: 4 } as const;
/** The runes a bottle holds: as many as a queue (QUEUE_MAX, which can't be read as this file loads). */
export const JAR = 5;
export const pocketBit = (k: number): number => (1 << k) >> 1;
export const ONCE_ALL = 15, ONCE_LENT = 4;
export const carries = (w: World, i: number, k: number): boolean => { const v = w.items?.once[i] ?? 0; return ((v | (v >> ONCE_LENT)) & pocketBit(k)) !== 0; };
/** w.items.got slots: the story of this land has given its item; how many items have been given in all; and the number of the last one. */
export const GOT = { given: 0, count: 1, item: 2 } as const;
/** The crown's jewels, the last in a perfect one only, and what the rod can be turned to, likewise. */
export const JEWELS = [EL.fire, EL.cold, EL.lightning, EL.earth] as const;
export const ROD = [EL.water, EL.cold, EL.earth, EL.lightning] as const;

/** `seats`: MAX_SEATS (world.ts imports this file, so it can't be read from there as this one loads). */
export const newItems = (seats: number): Items => ({
  own: new Uint8Array(seats * N), worn: new Uint8Array(seats * WEAR_SLOTS), rod: new Uint8Array(seats), spent: new Uint8Array(seats * JEWELS.length), told: new Uint8Array(seats),
  owing: new Uint8Array(seats), still: new Int32Array(seats), helper: new Uint8Array(seats), pot: new Uint8Array(1), once: new Uint8Array(seats), chalked: new Uint8Array(seats),
  jar: new Uint8Array(seats * JAR), open: new Uint8Array(seats), jarred: new Uint8Array(seats), prize: new Uint8Array(seats), got: new Int32Array(3),
});

/** How good a one the party has of item `k`, whoever of them owns it: OWNS none, plain or perfect. */
export function partyHas(w: World, k: number): number {
  let best = 0;
  if (w.items) for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) best = Math.max(best, seatHas(w, s, k));
  return best;
}
/** The item in seat `i`'s place `n`, by its number, or -1: none, or one that only somebody who isn't here owns. */
export function wornIn(w: World, i: number, n: number): number { const k = (w.items?.worn[i * WEAR_SLOTS + n] ?? 0) - 1; return k >= 0 && partyHas(w, k) ? k : -1; }
/** Does seat `i` wear it (or have the good of it, for one that works for all), and how good a one? 0: no. */
export function wears(w: World, i: number, id: WearId): number {
  if (!w.items || i < 0 || i >= MAX_SEATS) return 0;
  const k = NUMBER[id], at = i * WEAR_SLOTS, on = w.items.worn;
  return forAll(k) || on[at] === k + 1 || on[at + 1] === k + 1 ? partyHas(w, k) : 0;
}
/** How many seat `i` wears. */
export function wornBy(w: World, i: number): number { let n = 0; for (let q = 0; q < WEAR_SLOTS; q++) if (wornIn(w, i, q) >= 0) n++; return n; }

/** Does something to what seat `i` wears: the runes it gives come full, the ones it takes along are gone. */
function changing(w: World, i: number, f: () => void): void {
  const had = Array.from({ length: KEYED_EL }, (_, e) => runeMax(w, i, e + 1));
  f();
  for (let id = 1; id <= KEYED_EL; id++) {
    const k = i * N_EL + id - 1, now = runeMax(w, i, id), was = had[id - 1];
    if (now !== was) w.seats.runes[k] = Math.min(now, w.seats.runes[k] + Math.max(0, now - was));
  }
}
function putOn(w: World, i: number, k: number, pushes: boolean): boolean {
  const on = w.items!.worn, at = i * WEAR_SLOTS;
  if (forAll(k) || !partyHas(w, k)) return false;
  for (let q = 0; q < WEAR_SLOTS; q++) if (on[at + q] === k + 1) return true;
  for (let q = 0; q < WEAR_SLOTS; q++) if (wornIn(w, i, q) < 0) { on[at + q] = k + 1; return true; }
  if (!pushes) return false;
  on.copyWithin(at, at + 1, at + WEAR_SLOTS); on[at + WEAR_SLOTS - 1] = k + 1;
  return true;
}
/** Seat `i` picks item `k` by the fire: on, or off again. With both places taken, the one worn longest makes room. */
export function pickWear(w: World, i: number, k: number): void {
  if (!w.items || !Number.isInteger(k) || k < 0 || k >= N) return;
  const on = w.items.worn, at = i * WEAR_SLOTS;
  changing(w, i, () => { for (let q = 0; q < WEAR_SLOTS; q++) if (on[at + q] === k + 1) { on[at + q] = 0; return; } putOn(w, i, k, true); });
}
/** What the rod gives seat `i` a rune of, and what it can be turned to. */
export const rodFor = (w: World, i: number): readonly number[] => ROD.slice(0, wears(w, i, 'rod') > 1 ? ROD.length : ROD.length - 1);
export const rodAt = (w: World, i: number): number => { const all = rodFor(w, i); return all[w.items?.rod[i] ?? 0] ?? all[0]; };
/** Seat `i` turns the rod to element `el`. */
export function turnRod(w: World, i: number, el: number): void { const k = rodFor(w, i).indexOf(el); if (w.items && k >= 0) changing(w, i, () => { w.items!.rod[i] = k; }); }

/** Seat `i` gets item `k`, this good, and puts it on if it has a free place. */
export function own(w: World, i: number, k: number, level: number, lent = false): void {
  if (!w.items) return;
  changing(w, i, () => { const own = w.items!.own, at = i * N + k; own[at] = lent ? (own[at] & 3) | (level * OWNS.lent) : (own[at] & ~3) | level; if (w.seats.active[i]) putOn(w, i, k, false); });
}
/** The Tools panel: seat `i` has item `k` this good, for this game (OWNS.none: what it really owns, or nothing). A crown from there is lit anew. */
export function lend(w: World, i: number, k: number, level: number): void {
  const it = w.items;
  if (!it || !WEARS[k] || level > OWNS.perfect) return;
  if (k === NUMBER.crown) relight(w, i);
  if (level) { own(w, i, k, level, true); return; }
  changing(w, i, () => { it.own[i * N + k] &= 3; if (!it.own[i * N + k]) for (let q = 0; q < WEAR_SLOTS; q++) if (it.worn[i * WEAR_SLOTS + q] === k + 1) it.worn[i * WEAR_SLOTS + q] = 0; });
}

/** The Tools panel: seat `i` carries these (pocketBits) as well as its own, for this game. */
export function lendPocket(w: World, i: number, bits: number): void { if (w.items) w.items.once[i] = (w.items.once[i] & ONCE_ALL) | ((bits & ONCE_ALL) << ONCE_LENT); if (w.items && !carries(w, i, POCKET.bottle)) emptied(w, i); }

/** What a page keeps of its player's items. All but `once`, what is carried to use once, goes in one word of 32 bits: two bits an item, then what is worn (four bits a place) and the rod. */
export interface Kept { readonly own: readonly number[]; readonly worn: readonly number[]; readonly rod: number; readonly once?: number }
export const WORN_AT = 20;
const ROD_AT = 28;
export const ownsWord = (k: Kept): number => WEARS.reduce((n, _, q) => n | ((k.own[q] ?? 0) & 3) << (q * 2), 0) | (((k.worn[0] ?? 0) & 15) << WORN_AT) | (((k.worn[1] ?? 0) & 15) << (WORN_AT + 4)) | ((k.rod & 3) << ROD_AT);
/** What seat `i` really owns and wears, for its page to keep: nothing the Tools panel lent. */
export function keptOf(w: World, i: number): Kept {
  const it = w.items!;
  const real = (k: number): boolean => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && trulyHas(w, s, k)) return true; return false; };
  return { own: WEARS.map((_, k) => trulyHas(w, i, k)), worn: Array.from(it.worn.subarray(i * WEAR_SLOTS, (i + 1) * WEAR_SLOTS), (v) => (v && real(v - 1) ? v : 0)), rod: it.rod[i], once: it.once[i] & ONCE_ALL };
}
/**
 * Seat `i`'s player says what they own, once, as they come in: from then on that is theirs, in place of what whoever sat there before had. What the
 * Tools panel lent the seat stays. `told` counts these, so that a page sees its word was taken.
 */
export function tellOwns(w: World, i: number, word: number): void {
  const it = w.items;
  if (!it) return;
  const first = !it.told[i];
  it.told[i] = (it.told[i] % 255) + 1;
  changing(w, i, () => {
    for (let k = 0; k < N; k++) { const v = (word >>> (k * 2)) & 3, at = i * N + k; it.own[at] = (it.own[at] & ~3) | (v <= OWNS.perfect ? v : 0); }
    const [a, b] = [WORN_AT, WORN_AT + 4].map((s) => (word >>> s) & 15).map((v) => (v > 0 && v <= N && !forAll(v - 1) ? v : 0)), at = i * WEAR_SLOTS;
    it.worn[at] = a; it.worn[at + 1] = b === a ? 0 : b; it.rod[i] = (word >>> ROD_AT) & 3;
    if (!first) relight(w, i); // (nobody has worn it here before them: what is spent came with their journey)
  });
}

/** Seat `i`'s player says what they carry to use once (pocketBit), just before what they own (tellOwns). */
export function tellCarries(w: World, i: number, bits: number): void { if (w.items) w.items.once[i] = (w.items.once[i] & ~ONCE_ALL) | (bits & ONCE_ALL); if (w.items && !carries(w, i, POCKET.bottle)) emptied(w, i); }

/** The elements in seat `i`'s bottle (w.items.jar), in the order they went in: a queue's, Ice included. */
export const jarOf = (w: World, i: number): number[] => (w.items ? Array.from(w.items.jar.subarray(i * JAR, (i + 1) * JAR)).filter((el) => el > 0) : []);
export function setJar(w: World, i: number, els: readonly number[]): void { for (let k = 0; k < JAR; k++) w.items!.jar[i * JAR + k] = els[k] ?? 0; }
/** Is seat `i`'s bottle open: is its queue what the bottle holds, and none of its own runes? */
export const jarOpen = (w: World, i: number): boolean => !!w.items?.open[i];
/** Nothing is in seat `i`'s bottle, nor of it in the queue. */
function emptied(w: World, i: number): void { if (jarOpen(w, i)) w.seats.queueLen[i] = 0; setJar(w, i, []); w.items!.open[i] = 0; }
/** Seat `i` casts what is in its queue: with its bottle open that is the bottle's, which is used up. Were the runes the bottle's? */
export function jarSpent(w: World, i: number): boolean {
  const it = w.items;
  if (!it) return false;
  it.jarred[i] = it.open[i];
  if (!it.open[i]) return false;
  it.open[i] = 0; setJar(w, i, []); usedUp(w, i, POCKET.bottle);
  return true;
}
/** Were the runes of seat `i`'s last cast its bottle's? */
export const fromJar = (w: World, i: number): boolean => !!w.items?.jarred[i];
/** Thing `k` of seat `i` is gone: the one lent by the Tools panel first. */
export function usedUp(w: World, i: number, k: number): void { const o = w.items!.once, bit = pocketBit(k), lent = bit << ONCE_LENT; o[i] &= ~(o[i] & lent ? lent : bit); }

/** The crown's jewel of element `id` on seat `i`: lit, dim (used, with one use left), dark, or none there. */
export function jewelOf(w: World, i: number, id: number): 'lit' | 'dim' | 'dark' | null {
  const k = (JEWELS as readonly number[]).indexOf(id);
  if (!w.items || k < 0) return null;
  const good = wears(w, i, 'crown');
  if (!good || (k === JEWELS.length - 1 && good < OWNS.perfect)) return null;
  const n = w.items.spent[i * JEWELS.length + k];
  return n >= WEAR.jewelUses ? 'dark' : n ? 'dim' : 'lit';
}
/** Has seat `i` a jewel of element `id` that still gives its rune? */
export const jewelled = (w: World, i: number, id: number): boolean => { const j = jewelOf(w, i, id); return j === 'lit' || j === 'dim'; };
/** Runes of element `id` that seat `i`'s items add, or Bindings for Sigil. */
export function itemRunes(w: World, i: number, id: number): number {
  if (!w.items) return 0;
  if (id === EL.sigil) return w.items.chalked[i] ? WEAR.chalk : 0;
  return (id === EL.life && wears(w, i, 'stone') ? 1 : 0) + (id === EL.water && wears(w, i, 'finger') ? 1 : 0) + (jewelled(w, i, id) ? 1 : 0) + (wears(w, i, 'rod') && rodAt(w, i) === id ? 1 : 0);
}
/** How many times as fast seat `i`'s runes of element `id` come back for what it wears. */
export const itemRegen = (w: World, i: number, id: number): number => (!w.items || (id !== EL.life && id !== EL.water) ? 1 : wears(w, i, id === EL.life ? 'stone' : 'finger') === OWNS.perfect ? WEAR.regen : 1);
const by = (w: World, i: number, id: WearId, none: number, plain: number, perfect: number): number => (w.items ? [none, plain, perfect][wears(w, i, id)] : none);
/** What seat `i`'s items take off a Blink (Concentration). */
export const blinkOff = (w: World, i: number): number => by(w, i, 'boots', 0, WEAR.blink, WEAR.blinkPerfect);
/** How many times as long what `i` leaves on the ground lasts, and what blows on wards cost it, times the usual. */
export const oiled = (w: World, i: number): number => by(w, i, 'oil', 1, WEAR.lasts, WEAR.lastsPerfect);
export const mirrored = (w: World, i: number): number => by(w, i, 'mirror', 1, 1, WEAR.blows);
/** The share of health somebody stands up with: `usual`, or more by the page of whoever healed them last (`alone`: their own). */
export function risesWith(w: World, d: number, usual: number, alone = false): number { const h = alone ? d : (w.items?.helper[d] ?? 0) - 1; return h < 0 ? usual : Math.max(usual, by(w, h, 'page', 0, WEAR.rise, WEAR.risePerfect)); }
/** Seat `s` has healed seat `t`, or somebody else has (-1). */
export function helped(w: World, t: number, s: number): void { if (w.items && t < MAX_SEATS && s < MAX_SEATS && w.bodies.downed[t] && s !== t) w.items.helper[t] = s + 1; }
/** Counts the ticks seat `i` hasn't walked for. */
export function standing(w: World, i: number, walks: boolean): void { if (w.items) w.items.still[i] = walks || w.bodies.downed[i] ? 0 : w.items.still[i] + 1; }
/** How many times as fast seat `i`'s Concentration comes back. */
export const settledConc = (w: World, i: number): number => { const s = by(w, i, 'cushion', 0, WEAR.sits, WEAR.sitsPerfect); return s && w.items!.still[i] >= s * 60 ? WEAR.conc : 1; };

/** Every jewel of seat `i`'s crown is lit again: it slept. */
export function relight(w: World, i: number): void { if (w.items) { w.items.spent.fill(0, i * JEWELS.length, (i + 1) * JEWELS.length); w.items.owing[i] = 0; } }
/** The chalk on seat `i` is rubbed off: it is morning. (It stays through a reload, and so also for who takes a seat somebody left.) */
export function rubbedOff(w: World, i: number): void { if (w.items) w.items.chalked[i] = 0; }
/** The cast under way has spent (or given back) the last rune of element `id`: its jewel is used once more when the cast is over. */
export function dimming(w: World, i: number, id: number, on: boolean): void {
  const k = (JEWELS as readonly number[]).indexOf(id), o = w.items?.owing;
  if (o && k >= 0) o[i] = on ? o[i] | (1 << k) : o[i] & ~(1 << k);
}
/** Seat `i`'s cast is over: the jewels it spent are used once more. */
export function dimmed(w: World, i: number): void {
  const it = w.items;
  if (!it?.owing[i]) return;
  JEWELS.forEach((_, k) => { if (it.owing[i] & (1 << k)) it.spent[i * JEWELS.length + k]++; });
  it.owing[i] = 0;
}

/** What itemsCarry would give for a seat whose own page still has to say what it owns (tellOwns): only how the day has gone with it. */
export const itemsDay = (spent: readonly number[], chalk: boolean, jar: readonly number[]): number[] => [...Array.from({ length: N + WEAR_SLOTS + 1 }, () => 0), ...JEWELS.map((_, k) => spent[k] ?? 0), 0, chalk ? 1 : 0, 0, ...Array.from({ length: JAR }, (_, k) => jar[k] ?? 0)];
/** What of it goes along to the next land, a list for each seat; and that list for somebody new. */
const EACH = N + WEAR_SLOTS + 1 + JEWELS.length + 3 + JAR;
export const itemsNone: readonly number[] = Array.from({ length: EACH }, () => 0);
export function itemsCarry(w: World): number[] {
  const it = w.items, out: number[] = [];
  if (it) for (let i = 0; i < MAX_SEATS; i++) out.push(...it.own.subarray(i * N, (i + 1) * N), ...it.worn.subarray(i * WEAR_SLOTS, (i + 1) * WEAR_SLOTS), it.rod[i], ...it.spent.subarray(i * JEWELS.length, (i + 1) * JEWELS.length), it.once[i], it.chalked[i], it.told[i], ...it.jar.subarray(i * JAR, (i + 1) * JAR));
  return out;
}
/** Puts what itemsCarry gave into a new world. It can come from another player: anything that isn't such a list is left out. */
export function itemsBring(w: World, from: readonly number[]): void {
  const it = w.items;
  if (!it || from.length !== EACH * MAX_SEATS) return;
  for (let i = 0; i < MAX_SEATS; i++) {
    const l = from.slice(i * EACH, (i + 1) * EACH), worn = l.slice(N, N + WEAR_SLOTS).map((v) => (v > 0 && v <= N && !forAll(v - 1) ? v : 0));
    it.own.set(l.slice(0, N).map((v) => (v > 0 && (v & 3) <= OWNS.perfect && v >> 2 <= OWNS.perfect ? v : 0)), i * N);
    it.worn.set(worn[0] === worn[1] ? [worn[0], 0] : worn, i * WEAR_SLOTS);
    it.rod[i] = l[N + WEAR_SLOTS] & 3;
    it.spent.set(l.slice(N + WEAR_SLOTS + 1, EACH - JAR - 3).map((v) => Math.min(9, v)), i * JEWELS.length);
    it.once[i] = l[EACH - JAR - 3] & 255;
    it.chalked[i] = l[EACH - JAR - 2] ? 1 : 0;
    it.told[i] = l[EACH - JAR - 1] & 255;
    setJar(w, i, l.slice(EACH - JAR).filter((v) => v > 0 && v <= EL.steam));
  }
}
