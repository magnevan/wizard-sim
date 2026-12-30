/**
 * What the lobby's pages tell each other (net/lobby.ts), and the checks that hold a stranger's page to it: a room is
 * a four-letter code, so anyone can walk in and send anything. Plain data and no imports from the sim: the lobby is up
 * before any of the game is loaded.
 */
/** No I, L, O, 0 or 1: easy to read out. */
export const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const cleanCode = (s: string): string => [...s.toUpperCase()].filter((c) => CODE_LETTERS.includes(c)).join('').slice(0, 4);

/** A match has at most this many seats (peer-msg.ts), so a room holds as many pages. */
export const MAX_MEMBERS = 4;
export const NAME_MAX = 16;
export const cleanName = (s: string): string => s.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trimEnd();

export interface Member { id: string; name: string }
/** Where the room is headed: a scenario, and the checkpoint to start it at (none: its beginning). */
export interface Pick { scenario: string; at?: string; /** The name of the journey they go on with there, for the others to read. */ journey?: string }
const JOURNEY_MAX = 60;

/** Every page, once a second: I'm here. `playing`: the sim room my match is in, or '' when I'm not in one. */
export interface HiMsg { t: 'hi'; code: string; name: string; build: string; playing: string }
/** The host, once a second: who is in, and where to. `go`: everyone loads the game now. `near`: the room is shown to people on the host's network. */
export interface StateMsg { t: 'state'; code: string; members: Member[]; pick: Pick; go: boolean; playing: string; near: boolean }
/** The host to a page it can't take. */
export interface NoMsg { t: 'no'; code: string; to: string; why: 'build' | 'full' }
export interface ByeMsg { t: 'bye'; code: string }
export type RoomMsg = HiMsg | StateMsg | NoMsg | ByeMsg;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 128): v is string => typeof v === 'string' && v.length <= max;
const member = (v: unknown): v is Member => isObj(v) && str(v.id) && str(v.name, NAME_MAX);

/** A lobby message with its names cleaned, or null when it isn't one of ours. */
export function parseRoom(raw: unknown): RoomMsg | null {
  if (!isObj(raw) || !str(raw.code, 8)) return null;
  const { t, code } = raw;
  if (t === 'hi') return str(raw.name) && str(raw.build) && str(raw.playing) ? { t, code, name: cleanName(raw.name), build: raw.build, playing: raw.playing } : null;
  if (t === 'bye') return { t, code };
  if (t === 'no') return str(raw.to) && (raw.why === 'build' || raw.why === 'full') ? { t, code, to: raw.to, why: raw.why } : null;
  if (t !== 'state') return null;
  const { members, pick } = raw;
  if (!Array.isArray(members) || !members.length || members.length > MAX_MEMBERS || !members.every(member)) return null;
  if (!isObj(pick) || !str(pick.scenario) || !(pick.at === undefined || str(pick.at)) || !(pick.journey === undefined || str(pick.journey, JOURNEY_MAX)) || typeof raw.go !== 'boolean' || !str(raw.playing)) return null;
  return {
    t, code, go: raw.go, playing: raw.playing, near: raw.near === true, members: members.map((m) => ({ id: m.id, name: cleanName(m.name) })),
    pick: { scenario: pick.scenario, ...(pick.at !== undefined && { at: pick.at as string }), ...(pick.journey !== undefined && { journey: pick.journey as string }) },
  };
}

/** A room as the start page of somebody on the same network shows it (net/nearby.ts). */
export interface NearRoom { code: string; name: string; count: number; playing: boolean; build: string }

/** One nearby room with its name cleaned, or null when it isn't one. */
export function parseNear(raw: unknown): NearRoom | null {
  if (!isObj(raw) || !str(raw.code, 8) || raw.code.length !== 4 || cleanCode(raw.code) !== raw.code) return null;
  const { code, name, count, playing, build } = raw;
  if (!str(name) || !str(build) || typeof playing !== 'boolean' || !Number.isInteger(count) || (count as number) < 1 || (count as number) > MAX_MEMBERS) return null;
  return { code, name: cleanName(name), count: count as number, playing, build };
}
