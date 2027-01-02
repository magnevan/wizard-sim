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
import { SCENARIOS, GROUPS, OFFERED, isLand, rolls, scenarioNamed, type Scenario } from './scenario-list';
import { MAX_SEATS, ROOM_DIMS, cheatsOf, createWorld, joinSeat, modeOf, type Checkpoint, type PartyState, type Room, type World } from '@wizard-sim/sim';

export { SCENARIOS, GROUPS, OFFERED, type Scenario };

/** Where the game starts when the URL names nothing (or something it doesn't offer). */
const DEFAULT_ID = 'opening';

/** Where a scenario can be started from part-way: its room's mode's checkpoints (the first is its beginning). */
export const checkpointsOf = (s: Scenario): readonly Checkpoint[] => (isPlayable(s) && !rolls(s.id) ? modeOf(s.room as Room).checkpoints ?? [] : []);

/** Where you start when the URL names nothing (or something that isn't playable yet). */
const defaultScenario = (): Scenario => scenarioById(DEFAULT_ID)!;

/** Does the sim have this scenario's room yet? */
export const isPlayable = (s: Scenario): boolean => rolls(s.id) || isLand(s.room) || Object.prototype.hasOwnProperty.call(ROOM_DIMS, s.room);

export const scenarioById = scenarioNamed;

/** The playable scenario for a room name from the network or the URL (unknown -> the default). */
export function scenarioOfRoom(room: string | null | undefined): Scenario {
  const s = isLand(room) ? scenarioNamed(room) : SCENARIOS.find((x) => x.room === room);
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
  const s = scenarioById(id === 'challenge' && !q.get('at') ? 'lobby' : id);   // (a fight is picked in the hall)
  return { scenario: s && isPlayable(s) ? s : defaultScenario(), ally };
}

/**
 * A fresh world for an in-place switch to `room`: the first `players` seats (you, and the dev ally),
 * plus every seat that was taken in `old` (a pad that joined), and no others. The cheats on in `old` stay on.
 */
export function worldFor(old: World, players: number, room: Room, checkpoint?: string, party?: PartyState): World {
  const w = createWorld(7, players, { room, checkpoint, party, cheats: cheatsOf(old) });
  for (let p = 0; p < MAX_SEATS; p++) if (old.seats.active[p]) joinSeat(w, p);
  if (party) w.mode.bring?.(w, party); // (again, for those who joined just now)
  return w;
}

/** The #anchor that brings you back here on a reload. */
export const hashFor = (s: Scenario, ally: boolean): string => '#' + [s.id, ...(ally ? ['ally'] : [])].join('-');
