/**
 * Lands nobody has walked, dealt from fresh seeds each time the game is published (game/scripts/deal-lands.mjs), kept as
 * files beside the page (lands/<id>.json: the sim's room and the scene the game draws; lands/index.json lists them) and not in
 * git (but for the few whose address was given to somebody, game/kept-lands). The scenarios `land` (a road) and `wide` (a whole piece of country) are any of them: whoever picks one rolls it here, and everybody goes to that one by its own id.
 * No sim and no Three.js here: the lobby page loads this. why: code/2026-12-26-lands-dealt-at-publish
 */
import { ANY_LAND, ANY_WIDE, SCENARIOS, isLand, isWide, scenarioNamed, type Scenario } from './scenario-list';

/** One dealt land. `room` is a RoomDef, `kit` a KitData, `stones` its paving laid stone by stone (kit-stones.ts), if it has any. */
export interface Land { room: unknown; kit: unknown; stones?: unknown }

/** Where they are: beside the page, or, on a dev server that has dealt none, at the public game. */
const HERE = `${import.meta.env.BASE_URL}lands/`, PUBLISHED = 'https://magnevan.github.io/wizard-sim/lands/';
const places = import.meta.env.DEV ? [HERE, PUBLISHED] : [HERE];
/** The prepared roads, for when no dealt land can be had. */
const PREPARED = ['trip2', 'trip3', 'trip4', 'trip5', 'trip6'];
const SEEN = 'wizard-sim.lands-seen';

async function get<T>(file: string, cache?: RequestCache): Promise<T> {
  for (const at of places) {
    // (a dev server answers a file it doesn't have with the page itself)
    const r = await fetch(at + file, { cache }).catch(() => null);
    if (r?.ok && r.headers.get('content-type')?.includes('json')) return await r.json() as T;
  }
  throw new Error(`lands/${file} could not be loaded`);
}

/** ms before each new try at a land that didn't come: a friend on a poor line must not be left behind for one lost answer. */
const AGAIN = [500, 1500];
const wait = (ms: number): Promise<void> => new Promise((done) => { setTimeout(done, ms); });
async function getLand(id: string): Promise<Land> {
  for (const ms of AGAIN) { try { return await get<Land>(`${id}.json`); } catch { await wait(ms); } }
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
/** Note that a land was seen: the newest last. */
function saw(id: string): void { try { localStorage.setItem(SEEN, JSON.stringify([...seen().filter((x) => x !== id), id].slice(-400))); } catch { /* private window */ } }
/** The scenario of a land this browser hasn't rolled before (`of` says whether a road or a wide land; `from` is the one they stand in, however they came there), its files here already; with none to be had, one of the prepared roads. */
export async function rollLand(of: string = ANY_LAND, from?: string): Promise<Scenario> {
  if (from && isLand(from)) saw(from);
  // (the list is asked for anew each time: an older one names lands that the last publish took away)
  const ids = await get<{ lands: string[] }>('index.json', 'no-cache').then((x) => x.lands.filter((l) => isLand(l) && isWide(l) === (of === ANY_WIDE)), () => []), id = nextLand(ids, seen());
  if (!id || !await fetchLand(id).catch(() => null)) return SCENARIOS.find((s) => s.id === PREPARED[Math.floor(Math.random() * PREPARED.length)])!;
  saw(id);
  return scenarioNamed(id)!;
}
/** The land an address means: the one it names, or a new one if it names none or that one is gone. */
export const landFor = async (name: string): Promise<string> => (isLand(name) && await fetchLand(name).catch(() => null) ? name : (await rollLand(name === ANY_WIDE || isWide(name) ? ANY_WIDE : ANY_LAND)).id);
