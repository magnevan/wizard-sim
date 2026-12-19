/**
 * The scenarios: every place the Esc menu (and the number keys) can take you. One entry each, in
 * menu order. A scenario names a sim room; until the sim has that room (ROOM_DIMS lists every
 * room), the entry shows greyed as "coming soon", so a new room only needs its line here.
 *
 *   id     the URL's word: ?room=<id> or #<id> (artifact links carry only the #anchor)
 *   key    the number key that switches to it (1 / 2 / 3 ...), matched on KeyboardEvent.code Digit<key>
 *   room   the sim room it builds (createWorld's opts.room)
 *
 * The 3D game offers only the rooms it has a kit scene for. The sim keeps more rooms (the battery, the yard, Survive,
 * the Sanctum, the Terraces) for its tests; each comes back here once it has a 3D scene (docs/threads/port-3d.md).
 *
 * This will be redesigned closer to a beta (a campaign map, not a list); for now it is how you move
 * between the sandbox and the chapters.
 */
import { MAX_SEATS, ROOM_DIMS, createWorld, joinSeat, modeOf, type Checkpoint, type PartyState, type Room, type World } from '@wizard-sim/sim';

export interface Scenario {
  id: string;
  name: string;
  /** One line for the menu. */
  blurb: string;
  room: string;
  /** campaign: a chapter (it has checkpoints, and is saved as you pass them); sandbox: dev and tests. */
  kind: 'campaign' | 'sandbox';
  key?: string;
}

/** The scenarios the game offers, in menu order. */
export const SCENARIOS: readonly Scenario[] = [
  { id: 'infirmary', name: 'The opening: the infirmary', blurb: 'Outside the main gate on the battery road: the wounded under tents round a failing well (grey-box).', room: 'infirmary', kind: 'campaign' },
  { id: 'court', name: 'The opening: the courtyard', blurb: 'The academy\'s central court and its great armillary: the hub every road leaves from.', room: 'court', kind: 'campaign', key: '8' },
  { id: 'practice', name: 'The practice ground', blurb: 'The sandbox in 3D: three practice dummies, a platform and a dais, the tuning panel (F2).', room: 'practice', kind: 'sandbox', key: '1' },
  { id: 'buildings', name: 'The buildings yard', blurb: 'A building made in the map editor, standing in the game: walk round it and up its porch steps.', room: 'buildings', kind: 'sandbox' },
  { id: 'district', name: 'The opening: the grey walk', blurb: 'The whole opening district as grey boxes, to walk the hour end to end: every stop at its place and height, joined by roads and flights.', room: 'district', kind: 'sandbox' },
  { id: 'opening', name: 'The opening: one world', blurb: 'The grey walk with the built courtyard and infirmary set in at their places: walk out of the courtyard\'s main gate and down to the infirmary with no loading on the way.', room: 'opening', kind: 'sandbox' },
];

/** Where the game starts when the URL names nothing (or something it doesn't offer). */
const DEFAULT_ID = 'opening';

/** The menu's groups, in order. */
export const KINDS: readonly { kind: Scenario['kind']; title: string }[] = [
  { kind: 'campaign', title: 'Campaign' }, { kind: 'sandbox', title: 'Sandbox and tests' },
];

/** Where a scenario can be started from part-way: its room's mode's checkpoints (the first is its beginning). */
export const checkpointsOf = (s: Scenario): readonly Checkpoint[] => (isPlayable(s) ? modeOf(s.room as Room).checkpoints ?? [] : []);

/** Where you start when the URL names nothing (or something that isn't playable yet). */
const defaultScenario = (): Scenario => scenarioById(DEFAULT_ID)!;

/** Does the sim have this scenario's room yet? */
export const isPlayable = (s: Scenario): boolean => Object.prototype.hasOwnProperty.call(ROOM_DIMS, s.room);

export const scenarioById = (id: string | null | undefined): Scenario | undefined => SCENARIOS.find((s) => s.id === id);

/** The playable scenario for a room name from the network or the URL (unknown -> the default). */
export function scenarioOfRoom(room: string | null | undefined): Scenario {
  const s = SCENARIOS.find((x) => x.room === room);
  return s && isPlayable(s) ? s : defaultScenario();
}

/** A room name that is safe to hand createWorld. */
export const roomOf = (room: string | null | undefined): Room => scenarioOfRoom(room).room as Room;

/** The scenario a number key switches to (KeyboardEvent.code, e.g. "Digit2"), if it is playable. */
export function scenarioForKey(code: string): Scenario | undefined {
  const s = SCENARIOS.find((x) => x.key && code === 'Digit' + x.key);
  return s && isPlayable(s) ? s : undefined;
}

/**
 * Reads the scenario and the dev ally from the URL: ?room=<id>, or the #anchor's words joined by
 * dashes (#practice, #court-ally). The anchor wins, as artifact links carry nothing else.
 */
export function fromLocation(search: string, hash: string): { scenario: Scenario; ally: boolean } {
  const q = new URLSearchParams(search);
  let id = q.get('room'), ally = q.get('ally') === '1';
  for (const tok of hash.replace(/^#/, '').split('-')) {
    if (scenarioById(tok)) id = tok;
    if (tok === 'ally') ally = true;
  }
  const s = scenarioById(id);
  return { scenario: s && isPlayable(s) ? s : defaultScenario(), ally };
}

/**
 * A fresh world for an in-place switch to `room`: the first `players` seats (you, and the dev ally),
 * plus every seat that was taken in `old` (a pad that joined), and no others.
 */
export function worldFor(old: World, players: number, room: Room, checkpoint?: string, party?: PartyState): World {
  const w = createWorld(7, players, { room, checkpoint, party });
  for (let p = 0; p < MAX_SEATS; p++) if (old.seats.active[p]) joinSeat(w, p);
  return w;
}

/** The #anchor that brings you back here on a reload. */
export const hashFor = (s: Scenario, ally: boolean): string => '#' + [s.id, ...(ally ? ['ally'] : [])].join('-');
