/**
 * The journeys through the wilds that this browser keeps: the last three, the newest first. One goes on from land to land; walking into a land
 * from the menu or the start page begins another. Who owns what isn't in here: that is the player's, whatever journey they are on (items-store.ts).
 * No sim here: the start page reads it. why: design/2026-12-30-a-wizard-and-a-journey, code/2026-12-30-a-journey-is-kept-by-name
 */
import type { KeptRoad } from '@wizard-sim/sim';
import { CHECKPOINT_NAMES, LAND_STORIES, isLand, scenarioNamed } from './scenario-list';

export interface Journey {
  v: 1;
  id: string;
  /** When it was last kept (ISO). */
  at: string;
  /** The land they are in, and the story it tells (LandStory.id), if it does. */
  land: string;
  story?: string;
  /** The seat this browser's player had. */
  me: number;
  road: KeptRoad;
  /** The last match it was played in with somebody, as that match called it (every copy there has the same name), and how far that match had come: the world's tick. */
  shared?: string;
  sharedAt?: number;
  /** Ticks that they have gone on with this copy without the others since. */
  alone?: number;
}
/** What a match calls the journey its party is on: a name of its own, and which match (Journey.shared) it goes on from, and from which tick of it. */
export interface MatchJourney { name: string; was?: string; wasAt?: number }

const KEY = 'wizard-sim-journeys-v1', BAD = 'wizard-sim-journeys-unread', CHOSEN = 'wizard-sim-journey';
export const MOST_JOURNEYS = 3;
/** From one file. */
const MOST_ADDED = 12;

const fits = (j: unknown): j is Journey => {
  const x = j as Partial<Journey> | null;
  return !!x && typeof x === 'object' && x.v === 1 && typeof x.id === 'string' && typeof x.at === 'string' && isLand(x.land) && Number.isInteger(x.me) && typeof x.road === 'object' && x.road !== null && Array.isArray(x.road.seats);
};
/** The journeys, the newest first. What can't be read is laid aside once, not thrown away. */
export function journeys(): Journey[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    let all: unknown;
    try { all = JSON.parse(raw); } catch { all = null; }
    const good = Array.isArray(all) ? all.filter(fits) : [];
    if (!Array.isArray(all) || good.length < all.length) { try { if (localStorage.getItem(BAD) !== raw) localStorage.setItem(BAD, raw); } catch { /* no room for it: the good ones are what counts */ } }
    return good.sort((a, b) => (a.at < b.at ? 1 : -1));
  } catch { return []; }
}
/** Keeps `j` in place of what was kept of it before; only a journey that is new here takes the place of the oldest. False if the browser won't. */
export function keepJourney(j: Journey): boolean {
  const all = journeys(), others = all.filter((o) => o.id !== j.id);
  return put([j, ...(others.length < all.length ? others : others.slice(0, Math.max(MOST_JOURNEYS, others.length) - 1))]);
}
function put(all: readonly Journey[]): boolean { try { localStorage.setItem(KEY, JSON.stringify(all)); return true; } catch { return false; } }
/** What of a file's are journeys. */
export const journeysOf = (from: unknown): Journey[] => (Array.isArray(from) ? from.filter(fits) : []).slice(0, MOST_ADDED);
/** Journeys from a file, next to those that are here, also when that makes more than there is otherwise room for (each new one then lets one go); of one that is in both, what was kept last. How many came in, or -1 if the browser won't. */
export function addJourneys(from: unknown): number {
  const here = journeys(), more = journeysOf(from).filter((j, n, all) => all.findIndex((o) => o.id === j.id) === n && !here.some((o) => o.id === j.id && o.at >= j.at));
  if (!more.length) return 0;
  return put([...more, ...here.filter((o) => !more.some((j) => j.id === o.id))]) ? more.length : -1;
}
/** Ticks that a copy may be further than where the others go on from, and still be written over: whoever leaves last looks round a little. */
export const FURTHER = 2 * 60 * 60;
/** This browser's copy of what a match goes on with: kept in that match already, or in the one before it, unless it has come further since. */
export function journeyShared(m: MatchJourney): Journey | undefined {
  const all = journeys().filter((j) => (j.alone ?? 0) <= FURTHER);
  return all.find((j) => j.shared === m.name) ?? (m.was ? all.find((j) => j.shared === m.was && (m.wasAt === undefined || (j.sharedAt ?? 0) <= m.wasAt + FURTHER)) : undefined);
}
/** This tab is on journey `id`: two can be in one land. */
export function chooseJourney(id: string): void { try { sessionStorage.setItem(CHOSEN, id); } catch { /* then it is the newest */ } }
const chosen = (): string | null => { try { return sessionStorage.getItem(CHOSEN); } catch { return null; } };
/** The journey in this land: the one this tab is on, or else the newest. */
export function journeyIn(land: string): Journey | undefined { const all = journeys().filter((j) => j.land === land), id = chosen(); return all.find((j) => j.id === id) ?? all[0]; }
/** The journeys in land `from` go on in land `to`: theirs can't be had any more. What they had done there is done nowhere now. */
export function moveJourneys(from: string, to: string): void {
  for (const j of journeys().filter((o) => o.land === from).reverse()) {
    const { done: _, ...road } = j.road;
    keepJourney({ ...j, land: to, road });
  }
}

/** What a list calls a journey, and the line under it. */
export function journeyWords(j: Journey, now = new Date()): { name: string; blurb: string } {
  const at = new Date(j.at), days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
  const day = days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 7 ? at.toLocaleDateString('en-GB', { weekday: 'long' }) : at.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  const time = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`, coins = j.road.pack?.coin ?? 0;
  return { name: LAND_STORIES.find((s) => s.id === j.story)?.name ?? scenarioNamed(j.land)!.name.replace(' nobody has walked', ''), blurb: `${day} at ${time}, with ${coins} coin${coins === 1 ? '' : 's'}.` };
}

/** Where the campaign's save is kept (saves.ts). */
export const SAVE_KEY = 'wizard-sim-save-v1';
/** Where Continue goes on in the campaign, for the pages that load none of the game: none without a save, or at a place that is gone. */
export function campaignPlace(): { scenario: string; at: string; name: string; blurb: string } | undefined {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as { v?: unknown; scenario?: string; checkpoint?: string } | null, sc = scenarioNamed(s?.scenario);
    const cp = s?.v === 1 && sc?.kind === 'campaign' ? CHECKPOINT_NAMES[sc.id]?.find((c) => c.id === s.checkpoint) : undefined;
    return cp && { scenario: sc!.id, at: cp.id, name: sc!.name, blurb: cp.name };
  } catch { return undefined; }
}
