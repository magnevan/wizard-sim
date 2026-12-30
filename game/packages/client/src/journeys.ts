/**
 * The journeys through the wilds that this browser keeps: the last three, the newest first. One goes on from land to land; walking into a land
 * from the menu or the start page begins another. Who owns what isn't in here: that is the player's, whatever journey they are on (items-store.ts).
 * No sim here: the start page reads it. why: design/2026-12-30-a-wizard-and-a-journey, code/2026-12-30-a-journey-is-kept-by-name
 */
import type { KeptRoad } from '@wizard-sim/sim';
import { LAND_STORIES, isLand, scenarioNamed } from './scenario-list';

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
}

const KEY = 'wizard-sim-journeys-v1', BAD = 'wizard-sim-journeys-unread', CHOSEN = 'wizard-sim-journey';
export const MOST_JOURNEYS = 3;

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
/** Keeps `j` in place of what was kept of it before. False if the browser won't. */
export function keepJourney(j: Journey): boolean {
  try { localStorage.setItem(KEY, JSON.stringify([j, ...journeys().filter((o) => o.id !== j.id)].slice(0, MOST_JOURNEYS))); return true; } catch { return false; }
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
