/**
 * What a party has done in a land, for a save (journey.ts): each mode, and each story on a land, says its own by name (Mode.deeds) and puts it
 * back into a world just made, before anybody has moved. Only what is settled is in it: of a fight, that it was won. A story that keeps nothing
 * begins again. A name that the land's stories don't know is passed over. why: code/2026-12-30-each-story-keeps-its-own-deeds
 */
import { hereSpots } from './arrive';
import { STOPS } from './trip-stops';
import { MAX_SEATS, type World } from './world';

/** Whole numbers up to 65535, or the id of a stop; what is 0 is left out. */
export type Kept = Record<string, number | string>;
export interface Deeds {
  readonly id: string;
  readonly keep: (w: World) => Kept;
  /** Is something on its way that `keep` can't tell of: people who are about to hand something over, a fire that somebody may still save something from? Nothing is kept then. */
  readonly busy?: (w: World) => boolean;
  /** `had`: what was kept under a name, 0 for nothing; a stop comes as its number in STOPS, + 1. */
  readonly bring: (w: World, had: (name: string) => number) => void;
}

/** The three numbers that a deed takes on the way to another player: its name's hash and its value. */
const EACH = 3, MOST = 65535;
/** Up to how many deeds are brought. */
export const DEEDS_MOST = 200;
/** A place, to a tenth of a u, as a deed. */
export const spotKept = (v: number): number => Math.max(1, Math.min(MOST, Math.round(v * 10) + 32768));
export const spotHad = (v: number): number => (v - 32768) / 10;
/** A direction, as a deed. */
export const turnsKept = (v: number): number => 1 + Math.round((((v % 1) + 1) % 1) * 60000);
export const turnsHad = (v: number): number => (v - 1) / 60000;

function hashed(name: string): [number, number] {
  let h = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193);
  return [(h >>> 16) & MOST, h & MOST];
}

/** Is nothing to be kept just now? */
export const deedsBusy = (w: World): boolean => (w.mode.deeds?.(w) ?? []).some((d) => d.busy?.(w));
/** Everything done here, and where seat `me` stands. */
export function keepDeeds(w: World, me: number): Kept {
  const out: Kept = { x: spotKept(w.bodies.x[me]), y: spotKept(w.bodies.y[me]) };
  for (const d of w.mode.deeds?.(w) ?? []) for (const [name, v] of Object.entries(d.keep(w))) if (v) out[`${d.id}.${name}`] = v;
  return out;
}
/** As one list of whole numbers (PartyState.road), from a file that may be of any build, or edited by hand. */
export function deedsList(kept: unknown): number[] {
  if (typeof kept !== 'object' || kept === null || Array.isArray(kept)) return [];
  return Object.entries(kept).flatMap(([name, v]): number[] => {
    const n = typeof v === 'string' ? STOPS.findIndex((s) => s.id === v) + 1 : typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(MOST, Math.floor(v))) : 0;
    return n ? [...hashed(name), n] : [];
  }).slice(0, DEEDS_MOST * EACH);
}
/** Into a world just made, everybody where they stood. */
export function deedsBring(w: World, list: readonly number[]): void {
  if (!list.length) return;
  const had = new Map<number, number>(), key = (hi: number, lo: number): number => hi * 65536 + lo;
  for (let n = 0; n + EACH <= list.length; n += EACH) had.set(key(list[n], list[n + 1]), list[n + 2]);
  const of = (name: string): number => had.get(key(...hashed(name))) ?? 0, x = of('x'), y = of('y');
  if (x && y) {
    w.starts = hereSpots(w.def, w.terrain, spotHad(x), spotHad(y));
    for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) [w.bodies.x[i], w.bodies.y[i]] = w.starts[i];
  }
  for (const d of w.mode.deeds?.(w) ?? []) d.bring(w, (name) => of(`${d.id}.${name}`));
}
