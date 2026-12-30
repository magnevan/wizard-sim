/**
 * What a journey through the wilds has with it, by name, for a save that outlives the build it was made in: onward.ts carries the same from one land
 * to the next as lists of numbers whose places change with the game. What a page keeps for its own player (worn.ts keptOf: what they own and
 * wear) is not in it. A name this build doesn't know is passed over. why: code/2026-12-30-a-journey-is-kept-by-name
 */
import { HOUR } from './day';
import { deedsList, keepDeeds, type Kept } from './deeds';
import { EL, KEYED_EL, N_EL, elementName } from './elements';
import { ONWARD_PARTS as PARTS, onwardCarry } from './onward';
import { ITEMS, packHas } from './pack';
import { tiredness } from './tired';
import { MAX_SEATS, type World } from './world';
import { JEWELS, itemsDay, jarOf } from './worn';

type Named = Record<string, number>;
/** One player: `hp` and `tired` as shares, runes as they stand; `fed` and `gifts` what the last camp gave; `spent` how often each jewel of the crown was used, `chalk` the chalk's Sigil, `jar` what is in the bottle. */
export interface KeptSeat { hp: number; runes: Named; tired: number; fed: number; gifts: Named; spent: Named; chalk: boolean; jar: string[] }
/** `done`: what they have done in this land, and where it stands (deeds.ts). */
export interface KeptRoad { seats: (KeptSeat | null)[]; pack: Named; hour: number; done?: Kept }

const round = (v: number): number => Math.round(v * PARTS) / PARTS;
const ids = Array.from({ length: N_EL }, (_, e) => e + 1);
/** What the party has now, and has done here; a seat nobody sits in is null. `me`: whose place the party goes on from. */
export function keepRoad(w: World, me = 0): KeptRoad {
  const b = w.bodies, n = w.night, it = w.items;
  const named = (of: (id: number) => number): Named => Object.fromEntries(ids.slice(0, KEYED_EL).map((id) => [elementName(id), of(id)]));
  const some = (l: Named): Named => Object.fromEntries(Object.entries(l).filter(([, v]) => v));
  return {
    seats: Array.from({ length: MAX_SEATS }, (_, i) => (!w.seats.active[i] ? null : {
      hp: round(Math.min(1, b.hp[i] / b.maxHp[i])), runes: named((id) => round(w.seats.runes[i * N_EL + id - 1])), tired: round(tiredness(w, i)),
      fed: n?.fed[i] ?? 0, gifts: some(named((id) => n?.gift[i * N_EL + id - 1] ?? 0)),
      spent: some(Object.fromEntries(JEWELS.map((id, k) => [elementName(id), it?.spent[i * JEWELS.length + k] ?? 0]))), chalk: !!it?.chalked[i], jar: jarOf(w, i).map(elementName),
    })),
    pack: Object.fromEntries(ITEMS.map((t) => [t.id, packHas(w, t.id)])), hour: round(w.day?.pos[0] ?? HOUR.dark), done: keepDeeds(w, me),
  };
}

const obj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : {});
/** A number from a file that may be of any build, or edited by hand: `none` for what isn't one. */
const num = (v: unknown, none: number, most: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(most, v)) : none);
const MOST = 65535;

/** The lists that onward.ts takes (PartyState.road), from what was kept. Nothing in it can be more than the game allows: that is onwardBring's to see to. */
export function roadOf(kept: unknown): number[][] {
  const k = obj(kept), all = Array.isArray(k.seats) ? k.seats : [], seats = Array.from({ length: MAX_SEATS }, (_, i) => obj(all[i])), pack = obj(k.pack);
  const jar = (s: Record<string, unknown>): number[] => (Array.isArray(s.jar) ? s.jar.map((x) => (typeof x === 'string' && Object.hasOwn(EL, x) ? EL[x as keyof typeof EL] : 0)).filter((id) => id > 0) : []);
  return [
    seats.flatMap((s) => [Math.round(num(s.hp, 1, 1) * PARTS), ...ids.map((id) => { const v = obj(s.runes)[elementName(id)]; return v === undefined ? MOST : Math.round(num(v, 0, MOST / PARTS) * PARTS); })]),
    ITEMS.map((t) => Math.floor(num(pack[t.id], t.start, t.cap))),
    [Math.round(num(k.hour, HOUR.dark, HOUR.dusk) * PARTS), ...seats.flatMap((s) => [Math.floor(num(s.fed, 0, 3)), ...ids.map((id) => Math.floor(num(obj(s.gifts)[elementName(id)], 0, 9)))])],
    seats.map((s) => Math.round(num(s.tired, 0, 1) * MOST)),
    seats.flatMap((s) => itemsDay(JEWELS.map((id) => Math.floor(num(obj(s.spent)[elementName(id)], 0, 9))), s.chalk === true, jar(s))),
    deedsList(k.done),
  ];
}
/** The same party at another place of the land they are in, with all they have done there. */
export function roadHere(w: World): number[][] {
  const { x: _x, y: _y, ...done } = keepDeeds(w, 0);
  return [...onwardCarry(w), deedsList(done)];
}
/** (the shape of what onwardCarry gives, for the test that holds the two together: into another land nothing that was done goes along) */
export const roadShape = (w: World): number[] => onwardCarry(w).map((l) => l.length);
