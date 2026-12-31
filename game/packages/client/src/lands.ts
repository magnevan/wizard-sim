/**
 * Lands nobody has walked, dealt from fresh seeds every few hours (.github/workflows/lands.yml, game/scripts/deal-lands.mjs), kept as
 * files beside the page (lands/<id>.json: the sim's room and the scene the game draws; lands/index.json lists them) and not in
 * git (but for the few whose address was given to somebody, game/kept-lands). The scenarios `land` (a road), `wide` (a whole piece of country) and `story.<id>` (one that tells that story) are any of them: whoever picks one rolls it here, and everybody goes to that one by its own id.
 * No sim and no Three.js here: the lobby page loads this. why: code/2026-12-26-lands-dealt-at-publish, design/2026-12-29-stories-are-easy-to-find
 */
import { landCopy } from './land-copies';
import { journeyIn, moveJourneys } from './journeys';
import { ANY_LAND, ANY_WIDE, LAND_STORIES, SCENARIOS, isLand, isWide, rolls, scenarioNamed, storyId, storyNamed, type Scenario } from './scenario-list';

/** One dealt land. `room` is a RoomDef, `kit` a KitData, `stones` its paving laid stone by stone (kit-stones.ts), if it has any. */
export interface Land { room: unknown; kit: unknown; stones?: unknown }

/** Where they are: beside the page, or, for one that a dev server doesn't have, at the public game. */
const HERE = `${import.meta.env.BASE_URL}lands/`, PUBLISHED = 'https://magnevan.github.io/wizard-sim/lands/';
export const places: readonly string[] = import.meta.env.DEV ? [HERE, PUBLISHED] : [HERE];
/** The prepared roads, for when no dealt land can be had. */
const PREPARED = ['trip2', 'trip3', 'trip4', 'trip5', 'trip6'];
const SEEN = 'wizard-sim.lands-seen';

async function getAt<T>(at: string, file: string, cache?: RequestCache): Promise<T | null> {
  // (a dev server answers a file it doesn't have with the page itself)
  const r = await fetch(at + file, { cache }).catch(() => null);
  return r?.ok && r.headers.get('content-type')?.includes('json') ? await r.json() as T : null;
}
async function get<T>(file: string): Promise<T> {
  for (const at of places) { const got = await getAt<T>(at, file); if (got) return got; }
  throw new Error(`lands/${file} could not be loaded`);
}

/** ms before each new try at a land that didn't come: a friend on a poor line must not be left behind for one lost answer. */
const AGAIN = [500, 1500];
const wait = (ms: number): Promise<void> => new Promise((done) => { setTimeout(done, ms); });
/** Asks the people in this page's room (land-share.ts), once it is in one. */
let friends: ((id: string) => Promise<Land | null>) | undefined;
export function askFriends(ask: typeof friends): void { friends = ask; }
/** A land that this page has by itself: its file, or its copy. */
export const ownLand = async (id: string): Promise<Land | null> => get<Land>(`${id}.json`).catch(async () => { const own = await landCopy(id) as Land | null; return own?.room && own.kit ? own : null; });
async function getLand(id: string): Promise<Land> {
  for (const ms of AGAIN) {
    try { return await get<Land>(`${id}.json`); } catch {
      // (a journey's land may be gone from the page: then it is the copy, and at once)
      const own = await landCopy(id) as Land | null;
      if (own?.room && own.kit) return own;
      const theirs = await friends?.(id);
      if (theirs) return theirs;
      await wait(ms);
    }
  }
  return get<Land>(`${id}.json`);
}

const asked = new Map<string, Promise<Land>>();
/** A land's room and scene, fetched once. */
export function fetchLand(id: string): Promise<Land> {
  let p = asked.get(id);
  if (!p) { p = getLand(id); asked.set(id, p); p.catch(() => asked.delete(id)); }
  return p;
}

const seen = (): string[] => { try { return JSON.parse(localStorage.getItem(SEEN) ?? '[]') as string[]; } catch { return []; } };
/** Which of `ids` comes next: one not rolled before, and with all of them rolled, the one seen longest ago (`been` ends with the newest). */
export function nextLand(ids: readonly string[], been: readonly string[], dice: () => number = Math.random): string | undefined {
  const fresh = ids.filter((id) => !been.includes(id));
  return fresh.length ? fresh[Math.floor(dice() * fresh.length)] : been.find((id) => ids.includes(id));
}
/** What index.json says: the dealt lands, the trouble of each that tells a story and the way one walks into it (the list of an older publish may not say). */
export interface Dealt { lands: readonly string[]; stories?: Readonly<Record<string, string>>; /** Which way one walks into each (radians; an older list may not say). */ ways?: Readonly<Record<string, number>>; /** When the newest of them was dealt (ms; an older list doesn't say). */ at?: number }
/** ms that lands dealt or fetched on a dev server's own machine are rolled there. After that the public game's are, which have the newest stories. */
export const OWN_LAST = 24 * 3600_000;
/** Is a dev server's own list one to roll from? why: code/2026-12-31-a-dev-server-skips-old-lands */
export const isCurrent = (own: Dealt | null, now: number): boolean => !!own?.lands.length && now - (own.at ?? 0) < OWN_LAST;
/** The list to roll from. It is asked for anew each time: an older one names lands that the last publish took away. */
async function dealtList(): Promise<Dealt> {
  const from = (at: string): Promise<Dealt | null> => getAt<Dealt>(at, 'index.json', 'no-cache').catch(() => null);
  const own = await from(HERE);
  if (!import.meta.env.DEV || isCurrent(own, Date.now())) return own ?? { lands: [] };
  return await from(PUBLISHED) ?? own ?? { lands: [] };
}
/** How often a random wide land tells a finished story, while there is one of those they haven't had. */
export const STORY_SHARE = 2 / 3;
/** Radians between the way they left one land and the way they walk into the next that still feel like walking on. */
export const WALKS_ON = 1.2;
const turned = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** The lands that `of` can be now. A wide land is one of a finished story more often than not, each story as likely as the next however many lands it has, and not the story of the land they come `from`. Of those, the ones walked into about the way they are `heading`, if there are any. */
export function landsFor(of: string, dealt: Dealt, been: readonly string[], from?: string, dice: () => number = Math.random, heading?: number): string[] {
  const some = pickLands(of, dealt, been, from, dice), on = heading === undefined ? [] : some.filter((id) => dealt.ways?.[id] !== undefined && turned(dealt.ways[id], heading) < WALKS_ON);
  return on.length ? on : some;
}
function pickLands(of: string, dealt: Dealt, been: readonly string[], from: string | undefined, dice: () => number): string[] {
  const tells = (id: string): string | undefined => dealt.stories?.[id] ?? LAND_STORIES.find((s) => s.kept === id)?.trouble, story = storyNamed(of);
  if (story) { const told = dealt.lands.filter((id) => isWide(id) && tells(id) === story.trouble); return told.length ? told : [story.kept]; }
  const all = dealt.lands.filter((id) => isLand(id) && isWide(id) === (of === ANY_WIDE)), fresh = all.filter((id) => !been.includes(id));
  const told = LAND_STORIES.map((s) => fresh.filter((id) => tells(id) === s.trouble)), others = fresh.filter((id) => !told.some((l) => l.includes(id)));
  const next = told.filter((l) => l.length && !(from && tells(l[0]) === tells(from)));
  if (next.length && (!others.length || dice() < STORY_SHARE)) return next[Math.floor(dice() * next.length)];
  return others.length ? others : fresh.length ? fresh : all;
}
/** Note that a land was seen: the newest last. */
function saw(id: string): void { try { localStorage.setItem(SEEN, JSON.stringify([...seen().filter((x) => x !== id), id].slice(-400))); } catch { /* private window */ } }
/** The scenario of a land this browser hasn't rolled before (`of` says whether a road, a wide land or one of a story; `from` is the one they stand in, however they came there, and `heading` the way they walk out of it), its files here already; with none to be had, one of the prepared roads. */
export async function rollLand(of: string = ANY_LAND, from?: string, heading?: number): Promise<Scenario> {
  if (from && isLand(from)) saw(from);
  const dealt = await dealtList().catch((): Dealt => ({ lands: [] })), been = seen(), kept = storyNamed(of)?.kept, there = (l?: string): Promise<unknown> => (l ? fetchLand(l).catch(() => null) : Promise.resolve(null));
  let id = nextLand(landsFor(of, dealt, been, from, Math.random, heading), been);
  if (!await there(id)) id = kept !== id && await there(kept) ? kept : undefined;
  if (!id) return SCENARIOS.find((s) => s.id === PREPARED[Math.floor(Math.random() * PREPARED.length)])!;
  saw(id);
  return scenarioNamed(id)!;
}
/** The land this page's address was given by a roll, and not by name: whoever comes there sets out anew, also where a journey of theirs has been. */
export let rolledNow = '';
/** The land an address means: the one it names, or a new one if it names none or that one is gone. */
export const landFor = async (name: string): Promise<string> => (isLand(name) && await fetchLand(name).catch(() => null) ? name : isLand(name) ? insteadOf(name) : (rolledNow = (await rollLand(rolls(name) ? name : ANY_LAND)).id));
/** Another land in place of `gone`, which can't be had or played any more: one that tells the same story, if a journey was in it. That journey goes on there. */
export async function insteadOf(gone: string): Promise<string> {
  const j = journeyIn(gone), to = (await rollLand(j?.story ? storyId(j.story) : isWide(gone) ? ANY_WIDE : ANY_LAND, gone)).id;
  if (j && isLand(to)) moveJourneys(gone, to);
  return to;
}
