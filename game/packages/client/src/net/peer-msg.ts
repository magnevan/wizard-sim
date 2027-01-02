/**
 * What other pages may send us, and the checks that hold them to it. The game is public and a room is
 * a four-letter code, so anyone can join one and send anything: every lobby and control message is
 * checked for its shape (and its sizes) here before netplay.ts acts on it, and a rejoin's snapshot
 * is unpacked with a cap, so a gzip bomb stops at MAX_SNAP_BYTES instead of filling the page's memory.
 */
import type { Gone } from '@wizard-sim/net';
import { FEELINGS, INPUT_BYTES, N_EL, ROAD_MOST, madeFight, surfEntryFits, type CheatState, type PartyState, type Snapshot } from '@wizard-sim/sim';
import { COULD, WORDS_MAX, type FightRating } from '../challenge-run';
import type { MatchJourney } from '../journeys';
import { fromB64, toB64 } from './bus';

/** The seats a page still plays with, its own included, and how far its world is. */
export interface Side { live: number[]; tick: number }
/** Who says it: a seat, and the tick it plays from (0, or where it rejoined), so word from before it came back can be told apart. */
export interface Sender { f: number; e: number }
export interface HostMsg { t: 'host'; match: string; name: string; version: number; build?: string; maps: number; tuning: number; room: string; players: string[]; rejoin?: boolean }
export interface JoinMsg { t: 'join'; match: string; version: number; build?: string; maps: number; tuning: number }
/**
 * A match begins: in `room`, from its mode's `checkpoint` when one is named (the host's chapter jump, a save, or a made fight, whole: sim made.ts).
 * prev: the match this one replaces (the host moved everyone to another scenario); its players follow without joining.
 */
export interface StartMsg { t: 'start'; match: string; seed: number; room: string; checkpoint?: string; party?: PartyState; cheats?: CheatState; delay: number; players: string[]; tuning: Record<string, number>; /** What it is without the trial that whoever leads has picked (trial-rules.ts), where one is. */ own?: Record<string, number>; prev?: string; /** What everybody's copy of this party's journey is called (journeys.ts). */ journey?: MatchJourney }
/** A tuning in force from tick `at` (the whole map of overrides, so applying one never depends on the last). */
export interface TuneAt { n: number; at: number; map: Record<string, number>; /** Of the match's first one, as in its start. */ own?: Record<string, number> }
export type LobbyMsg = HostMsg | JoinMsg | StartMsg;

export interface Welcome { t: 'welcome'; m: string; to: string; seat: number; at: number; players: string[]; room: string; delay: number; tick: number; snap: string; inputs: string; gone: (Gone | null)[]; tunes: TuneAt[]; journey?: MatchJourney; /** What the match's room began from, as in its start. */ checkpoint?: string; /** The made fight that the lobby has (World.made). */ made?: MadeSaid }
/** A made fight for the lobby's great door, as its checkpoint. Of two, every page keeps the one with the higher `n`, or of the same `n` the higher seat's. */
export interface MadeSaid { n: number; by: number; fight: string }
/** What a player said of a made fight, for the game master beside another's page. */
export type RatingSaid = Omit<FightRating, 'made' | 'setup' | 'report' | 'seat' | 'players'>;
export type Control =
  | { t: 'bye'; m: string; f: number }
  | { t: 'ready'; m: string; f: number }
  | ({ t: 'lost'; m: string } & Sender & { seat: number; have: number; tail: string })
  /** `empty`: per seat, the tick it has stood empty from, as the sender has it (-1: it plays). */
  | ({ t: 'drop'; m: string } & Sender & { seat: number; end: number; tail: string; side: Side; empty: number[] })
  | ({ t: 'side'; m: string } & Sender & { side: Side })
  | { t: 'rejoin'; m: string; peer: string; to: string; n: number; version: number; build?: string; maps: number; tuning: number }
  /** `left`: the tick its seat stood empty from. */
  | ({ t: 'resume'; m: string } & Sender & { seat: number; at: number; since: number; left: number; peer: string })
  | ({ t: 'tune'; m: string } & TuneAt)
  | ({ t: 'made'; m: string } & Sender & { made: MadeSaid })
  | ({ t: 'rated'; m: string } & Sender & { rating: RatingSaid })
  | Welcome;

/** A match has at most this many seats. */
export const MAX_SEATS = 4;
/** The unpacked snapshot's cap: today's worlds are about 88 KB. */
export const MAX_SNAP_BYTES = 8 << 20;
/** Base64 caps: a packed snapshot (a few KB today), a handover's inputs, a dropped seat's last inputs. */
const MAX_SNAP_B64 = 4 << 20;
const MAX_INPUTS_B64 = 1 << 20;
const MAX_TAIL_B64 = 64 << 10;
/** Ids, names and room words. */
const MAX_STR = 128;
const MAX_TUNING_KEYS = 1024;
const MAX_TUNES = 256;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === 'string' && v.length <= MAX_STR;
const optStr = (v: unknown) => v === undefined || str(v);
const matchJourney = (v: unknown) => v === undefined || (isObj(v) && str(v.name) && optStr(v.was) && (v.wasAt === undefined || tick(v.wasAt)));
/** A room's checkpoint: a word, or a made fight that reads. */
const checkpoint = (v: unknown) => typeof v === 'string' && v.startsWith('made:') ? !!madeFight(v) : optStr(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const int = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const seat = (v: unknown) => int(v, 0, MAX_SEATS - 1);
/** A tick, or -1 (nothing held yet). */
const tick = (v: unknown) => int(v, -1, 0x7fffffff);
const B64 = /^[A-Za-z0-9+/]*={0,2}$/;
const b64 = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max && v.length % 4 === 0 && B64.test(v);
const players = (v: unknown): v is string[] => Array.isArray(v) && v.length >= 1 && v.length <= MAX_SEATS && v.every(str);

const sender = (v: Obj) => seat(v.f) && tick(v.e);
const side = (v: unknown): v is Side => isObj(v) && Array.isArray(v.live) && v.live.length >= 1 && v.live.length <= MAX_SEATS && v.live.every(seat) && tick(v.tick);

function tuningMap(v: unknown): v is Record<string, number> {
  if (!isObj(v)) return false;
  const keys = Object.keys(v);
  return keys.length <= MAX_TUNING_KEYS && keys.every((k) => k.length <= MAX_STR && num(v[k]));
}
function party(v: unknown): v is PartyState {
  if (!isObj(v) || v.v !== 1 || !isObj(v.pools)) return false;
  const pools = v.pools;
  const keys = Object.keys(pools);
  if (v.saved !== undefined && !(Array.isArray(v.saved) && v.saved.length <= 32 && v.saved.every(str))) return false;
  if (v.road !== undefined && !(Array.isArray(v.road) && v.road.length <= ROAD_MOST.lists && v.road.every((l) => Array.isArray(l) && l.length <= ROAD_MOST.numbers && l.every((n) => int(n, 0, 65535))))) return false;
  return keys.length <= 32 && keys.every((k) => k.length <= MAX_STR && int(pools[k], 0, 255));
}
/** Bytes per seat, and signed ones per seat and element (sim world.ts Cheats). */
const cheats = (v: unknown): v is CheatState => isObj(v)
  && Array.isArray(v.flags) && v.flags.length === MAX_SEATS && v.flags.every((x) => int(x, 0, 255))
  && Array.isArray(v.runes) && v.runes.length === MAX_SEATS * N_EL && v.runes.every((x) => int(x, -128, 127));
/** `until` may be Infinity (gone for good): both buses carry it. */
const gone = (v: unknown): v is (Gone | null)[] =>
  Array.isArray(v) && v.length <= MAX_SEATS && v.every((g) => g === null || (isObj(g) && tick(g.from) && typeof g.until === 'number' && !Number.isNaN(g.until)));
const optTuning = (v: unknown) => v === undefined || tuningMap(v);
const tuneAt = (v: Obj) => int(v.n, 0, 0x7fffffff) && tick(v.at) && tuningMap(v.map) && optTuning(v.own);
const tunes = (v: unknown): v is TuneAt[] => Array.isArray(v) && v.length <= MAX_TUNES && v.every((x) => isObj(x) && tuneAt(x));
const versions = (v: Obj) => num(v.version) && optStr(v.build) && num(v.maps) && num(v.tuning);

const madeSaid = (v: unknown): v is MadeSaid => isObj(v) && int(v.n, 1, 0x7fffffff) && seat(v.by) && typeof v.fight === 'string' && !!madeFight(v.fight);
const words = (v: unknown, most = WORDS_MAX) => typeof v === 'string' && v.length <= most;
const opt = (v: unknown, of: (v: unknown) => boolean) => v === undefined || of(v);
/** Only what a rating has, with what is known of it: it is read out to the game master. */
function ratingSaid(v: unknown): RatingSaid | null {
  if (!isObj(v)) return null;
  const { id, at, looks, hard, fun, felt, could, words: said, met, why, knew, cheats: cheated, tuned, trial, end, secs, lost, falls, goes } = v;
  const ok = str(id) && str(at) && int(looks, 0, 5) && int(hard, 1, 5) && int(fun, 1, 5) && words(said) && opt(why, words) && typeof knew === 'boolean' && opt(cheated, (x) => typeof x === 'boolean') && opt(tuned, num) && opt(trial, (x) => typeof x === 'string' && /^[a-z0-9-]{1,40}$/.test(x))
    && opt(felt, (x) => Array.isArray(x) && x.length <= FEELINGS.length && x.every((q) => FEELINGS.includes(q as never))) && opt(could, (x) => typeof x === 'string' && Object.hasOwn(COULD, x)) && opt(met, (x) => x === 'yes' || x === 'partly' || x === 'no')
    && (end === 'won' || end === 'lost' || end === 'stopped') && num(secs) && num(lost) && int(falls, 0, 9999) && int(goes, 0, 9999);
  return ok ? { id, at, looks, hard, fun, felt, could, words: said, met, why, knew, cheats: cheated, tuned, trial, end, secs, lost, falls, goes } as RatingSaid : null;
}

/** A lobby message, or null when it isn't one of ours. */
export function parseLobby(raw: unknown): LobbyMsg | null {
  if (!isObj(raw) || !str(raw.match)) return null;
  const m = raw;
  switch (m.t) {
    case 'host':
      return str(m.name) && versions(m) && str(m.room) && players(m.players) && (m.rejoin === undefined || typeof m.rejoin === 'boolean') ? (m as unknown as HostMsg) : null;
    case 'join':
      return versions(m) ? (m as unknown as JoinMsg) : null;
    case 'start':
      return int(m.seed, 0, 0xffffffff) && str(m.room) && checkpoint(m.checkpoint) && (m.party === undefined || party(m.party)) && (m.cheats === undefined || cheats(m.cheats)) && int(m.delay, 0, 30)
        && players(m.players) && tuningMap(m.tuning) && optTuning(m.own) && optStr(m.prev) && matchJourney(m.journey) ? (m as unknown as StartMsg) : null;
    default:
      return null;
  }
}

/** A drop-out, rejoin or tuning message, or null when it isn't one of ours. */
export function parseControl(raw: unknown): Control | null {
  if (!isObj(raw) || !str(raw.m)) return null;
  const m = raw;
  let ok: boolean;
  switch (m.t) {
    case 'bye': case 'ready': ok = seat(m.f); break;
    case 'lost': ok = sender(m) && seat(m.seat) && tick(m.have) && b64(m.tail, MAX_TAIL_B64); break;
    case 'side': ok = sender(m) && side(m.side); break;
    case 'drop': ok = sender(m) && seat(m.seat) && tick(m.end) && b64(m.tail, MAX_TAIL_B64) && side(m.side) && Array.isArray(m.empty) && m.empty.length <= MAX_SEATS && m.empty.every(tick); break;
    case 'rejoin': ok = str(m.peer) && str(m.to) && int(m.n, 0, 0x7fffffff) && versions(m); break;
    case 'resume': ok = sender(m) && seat(m.seat) && tick(m.at) && tick(m.since) && tick(m.left) && str(m.peer); break;
    case 'tune': ok = tuneAt(m); break;
    case 'made': ok = sender(m) && madeSaid(m.made); break;
    case 'rated': { const rating = sender(m) && ratingSaid(m.rating); return rating ? ({ t: 'rated', m: m.m, f: m.f, e: m.e, rating } as Control) : null; }
    case 'welcome':
      ok = str(m.to) && seat(m.seat) && players(m.players) && (m.seat as number) < m.players.length && tick(m.at) && str(m.room) && int(m.delay, 0, 30)
        && tick(m.tick) && b64(m.snap, MAX_SNAP_B64) && b64(m.inputs, MAX_INPUTS_B64) && gone(m.gone) && m.gone.length <= m.players.length && tunes(m.tunes) && matchJourney(m.journey) && checkpoint(m.checkpoint) && (m.made === undefined || madeSaid(m.made));
      break;
    default: ok = false;
  }
  return ok ? (m as unknown as Control) : null;
}

/** Are these bytes an inputs packet (rollback.ts encodeInputs) of the length its header promises, for at most `seats` seats? */
export function inputsFit(b: Uint8Array, seats: number): boolean {
  if (b.length < 7) return false;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const n = v.getUint16(4, true), s = v.getUint8(6);
  return s <= seats && b.length === 7 + n * s * (1 + INPUT_BYTES);
}

/** A snapshot as one gzipped blob (88 KB of mostly zeros becomes a few KB), and back. */
export async function packSnap(s: Snapshot): Promise<string> {
  const head = new Uint32Array(1 + s.length);
  head[0] = s.length; s.forEach((b, i) => { head[1 + i] = b.byteLength; });
  const blob = new Blob([head, ...s] as BlobPart[]).stream().pipeThrough(new CompressionStream('gzip'));
  return toB64(new Uint8Array(await new Response(blob).arrayBuffer()));
}

/** Throws when the blob unpacks past `cap` bytes, or isn't a snapshot (its lengths don't add up). */
export async function unpackSnap(b64: string, cap = MAX_SNAP_BYTES): Promise<Snapshot> {
  const reader = new Blob([fromB64(b64)] as BlobPart[]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > cap) { void reader.cancel(); throw new Error('snapshot too large'); }
    parts.push(value);
  }
  const raw = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { raw.set(p, at); at += p.byteLength; }
  const v = new DataView(raw.buffer);
  if (size < 4) throw new Error('not a snapshot');
  const n = v.getUint32(0, true);
  let o = 4 + n * 4;
  if (o > size) throw new Error('not a snapshot');
  const out: Snapshot = [];
  for (let i = 0; i < n; i++) {
    const len = v.getUint32(4 + i * 4, true);
    if (o + len > size) throw new Error('not a snapshot');
    out.push(raw.slice(o, o + len)); o += len;
  }
  if (o !== size) throw new Error('not a snapshot');
  return out;
}

/** Does a snapshot fit a world whose own snapshot is `like` (same buffers, same sizes)? */
export const snapFits = (s: Snapshot, like: Snapshot): boolean => s.length === like.length && s.every((b, i) => i === s.length - 1
  ? surfEntryFits(b, new DataView(like[i].buffer, like[i].byteOffset, like[i].byteLength).getUint32(0, true)) // the live floor cells: its length varies, so it is checked whole
  : b.byteLength === like[i].byteLength);
