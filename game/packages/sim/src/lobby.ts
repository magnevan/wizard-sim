/**
 * The lobby of the fights (?room=lobby): a hall where friends stand about, try spells on dummies, and walk through a door to a fight.
 * The great door in the middle is turned to any fight by the book before it, whoever reads it; the small ones hold six worth a look.
 * A door opens once everybody on their feet stands on its step, so nobody is taken along or left behind. The room has no enemies.
 *
 * All of its state is in enc.state: [1] the fight the great door is turned to (MADE: a made one), plus one, [2] ticks everybody has stood on one step,
 * [3] that door, plus one. why: design/2027-01-01-a-lobby-with-doors-to-the-fights
 */
import { CHALLENGES, NEXT_UP, ROUNDS, type Challenge } from './challenges';
import { BODY, T } from './config';
import { elementName } from './elements';
import { len } from './geom';
import { takeGear } from './guards';
import { AIM_UNIT, CAMP_PRESS, type PlayerInput } from './input';
import { MADE, checkpointOf, isMade } from './made';
import { handsGear, newGear, pressGear } from './gear';
import type { Mode } from './mode';
import { ROUTE } from './route';
import { KIND, MAX_SEATS, TEAM, alive, spawnBody, type World } from './world';

export const LOBBY = {
  /** s everybody stands on a door's step before it takes them. */
  opens: 1.5,
  /** u from a door's wall to the middle of its step, and how wide the step is from there; the great door's first. */
  step: [{ out: 3.6, r: 3 }, { out: 2.9, r: 2.1 }],
  /** s without a key, a step or an aim after which a wizard counts as left alone: a friend who dropped out keeps no door shut. */
  awayAfter: 10,
  /** u from the book within which it is read, and from the weapon rack. */
  reads: 3.4,
} as const;
/** The doors, the great one first, as the room's markers door-0 to door-6. */
export const LOBBY_DOORS = 7;
/** What a CAMP_PRESS in the lobby says in press1, its aim a fight's number: the book was turned to it. */
const TURNS = 1;
/** Is the great door turned to the made fight (World.made)? No step depends on which one that is, for a friend's page may hear of it a moment later; whoever hosts says where the door leads. */
export const turnedToMade = (w: World): boolean => w.enc.state[1] === MADE + 1;
/** The input (press0, press1 - 1 and the word in the aim's place) that turns the great door to this fight. */
export const turnBook = (f: Challenge): [kind: number, say: number, word: number] => [CAMP_PRESS, TURNS - 1, isMade(f) ? MADE : CHALLENGES.indexOf(f)];

const FOR_TWO: readonly Challenge[] = ROUNDS.filter((r) => r.players === 2).flatMap((r) => r.fights);
export const inLobby = (w: World): boolean => w.mode.id === 'lobby';

const party = (w: World): number[] => { const out: number[] = []; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.kind[s] === KIND.wizard) out.push(s); return out; };
/** The fight behind a door, or none: the great door before anybody has turned the book. With friends the small doors hold fights made for two. */
export function fightBehind(w: World, door: number): Challenge | undefined {
  return door ? (party(w).length > 1 ? FOR_TWO : NEXT_UP)[door - 1] : turnedToMade(w) ? w.made ?? undefined : CHALLENGES[w.enc.state[1] - 1];
}
/** Whom a door waits for: everybody but those left alone somewhere else. (enc.next counts each seat's ticks without an input.) */
export const awaited = (w: World, door: number): number[] => party(w).filter((s) => w.enc.next[s] < T(LOBBY.awayAfter) || onStep(w, s) === door);
export const doorAt = (w: World, door: number): { x: number; y: number } => w.def.markers.find((m) => m.id === `door-${door}`)!;
/** The middle of a door's step and its width from there, u. */
export function stepAt(w: World, door: number): { x: number; y: number; r: number } { const { x, y } = doorAt(w, door), { out, r } = LOBBY.step[door ? 1 : 0]; return { x, y: y + out, r }; }
/** The door whose step seat s stands on, or -1. */
export function onStep(w: World, s: number): number {
  for (let d = 0; d < LOBBY_DOORS; d++) { const q = stepAt(w, d); if (len(w.bodies.x[s] - q.x, w.bodies.y[s] - q.y) < q.r) return d; }
  return -1;
}
const near = (w: World, s: number, id: 'book' | 'rack'): boolean => { const q = w.def.markers.find((m) => m.id === id)!; return len(w.bodies.x[s] - q.x, w.bodies.y[s] - q.y) < LOBBY.reads; };
export const byBook = (w: World, s: number): boolean => near(w, s, 'book');
/** At the weapon rack, where gear is to be chosen. */
export const byRack = (w: World, s: number): boolean => near(w, s, 'rack');
/** The door everybody stands before, and how far it has opened, 0 to 1. */
export function doorOpening(w: World): { door: number; k: number } | null { const st = w.enc.state; return st[3] ? { door: st[3] - 1, k: Math.min(1, st[2] / T(LOBBY.opens)) } : null; }

/** Did they turn the book? Then the aim is no aim. */
const turns = (i: PlayerInput): boolean => i.press0 === CAMP_PRESS && i.press1 === TURNS;

export const LOBBY_MODE: Mode = {
  id: 'lobby',
  shaping: true,
  indoors: true,
  state: (w) => { w.gear = newGear(); },
  pools: (w) => [w.gear!],
  setup: (w) => { for (const [x, y] of w.def.dummies) spawnBody(w, -1, KIND.dummy, TEAM.enemies, x, y, BODY.dummyHp, BODY.dummyRadius); for (const s of party(w)) takeGear(w, s); },
  press: (w, inputs) => {
    pressGear(w, inputs, true);
    const idle = w.enc.next;
    for (const s of party(w)) {
      const q = inputs[s];
      idle[s] = q && (q.moveX || q.moveY || q.buttons || q.press0 || q.aimX || q.aimY) ? 0 : Math.min(idle[s] + 1, T(LOBBY.awayAfter));
      if (q && turns(q) && (CHALLENGES[q.aimX] || q.aimX === MADE)) w.enc.state[1] = q.aimX + 1;
    }
  },
  hands: (w, i, given) => (turns(given) ? { ...given, press0: 0, press1: 0, aimX: Math.round(w.seats.aimX[i] / AIM_UNIT), aimY: Math.round(w.seats.aimY[i] / AIM_UNIT) } : handsGear(w, i, given)),
  director: (w) => {
    const st = w.enc.state, up = party(w).filter((s) => alive(w, s) && !w.bodies.downed[s]), at = up.find((s) => onStep(w, s) >= 0), door = at === undefined ? -1 : onStep(w, at);
    const all = door >= 0 && up.every((s) => onStep(w, s) === door || !awaited(w, door).includes(s)) && ((!door && turnedToMade(w)) || fightBehind(w, door));
    st[2] = all && st[3] === door + 1 ? st[2] + 1 : 0;
    st[3] = all ? door + 1 : 0;
  },
  leaveTo: (w) => { const now = doorOpening(w), f = now && now.k >= 1 && fightBehind(w, now.door); return f ? { room: 'challenge', checkpoint: checkpointOf(f) } : undefined; },
  runeMax: (_w, _i, id) => ROUTE[elementName(id) as keyof typeof ROUTE],
};
