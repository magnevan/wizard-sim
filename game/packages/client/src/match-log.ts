/**
 * The match log: what a report (report.ts) sends so that whoever reads it can play the match again and see what went
 * wrong. The sim is deterministic, so the log is mostly the world at a start and every seat's inputs since; what a
 * replay can't show is kept beside them, as notes (a player dropped, a desync, an error, a hidden tab) and a row of
 * frame and network times every few seconds.
 *
 * It is kept in legs: one per match or room, the last LEGS of them, KEEP_TICKS in all. A leg starts at a keyframe (a
 * snapshot) and takes another every KEY_TICKS, so an old stretch can be let go and a replay that went wrong can pick up
 * again. Offline a leg is written as the sim steps; online, only as ticks are confirmed (every input real), so it holds
 * what happened and never a guess.
 *
 * Seats are numbers. No player name, room code or address goes in here: reports leave the player's machine.
 * scripts/read-report.mjs reads and replays one. why: code/2026-12-22-match-log
 */
import {
  EV, INPUT_BYTES, MAX_SEATS, encodeInput, hashSnapshot, hashWorld, inputsAt, madeFight, overrides, quantize, snapshot, tickOf, tuningRevision,
  type PartyState, type PlayerInput, type Snapshot, type World,
} from '@wizard-sim/sim';
import { fromB64, toB64 } from './net/bus';
import { packSnap } from './net/peer-msg';

/** 30 minutes of ticks, over all legs. */
export const KEEP_TICKS = 30 * 60 * 60;
/** A keyframe a minute, a hash a second. */
export const KEY_TICKS = 60 * 60;
const HASH_TICKS = 60;
const LEGS = 3;
/** One row of times this often (ms). */
const SAMPLE_MS = 5000;
/** A frame this long is a note of its own (ms). */
const HITCH_MS = 400;
const MAX_NOTES = 400;
const MAX_ERRORS = 20;

/** What it takes to build a world of the same layout for a snapshot. */
export interface Place { room: string; checkpoint?: string; party?: PartyState; players: number; runes: boolean; /** The Flame sword trial was on (?sword=1). */ sword?: boolean }

/** The match a leg is of, when it was online. `tunes` is live: the match goes on adding to it. */
export interface Online { match: string; seat: number; tunes: readonly { at: number; map: Record<string, number> }[] }

export interface Note { tick: number; kind: string; [k: string]: string | number | boolean | undefined }

/**
 * [tick, frames a second, longest frame ms, round trip ms, ticks replayed, ticks waited, ticks behind, then of the
 * rewinds since the last row: ticks gone back, median and most, and ms taken, median and most]. Offline all from the
 * round trip on are 0. Older reports end at `ticks behind`.
 */
export type Times = [number, number, number, number, number, number, number, number?, number?, number?, number?];

export interface LegFile extends Place {
  /** Where wizards who join stand (World.starts): the way in sets it, and no snapshot holds it. */
  starts: World['starts'];
  /** Online: the match's id, the same on every player's page, and which seat this page played. */
  match?: string;
  seat?: number;
  /** The first tick, and how many follow. */
  first: number;
  ticks: number;
  /** Seats per tick in `inputs`. */
  seats: number;
  /** base64: INPUT_BYTES per seat per tick, each tick XORed with the one before (inputs repeat, so it packs small). */
  inputs: string;
  /** World snapshots (peer-msg.ts packSnap) at the start of a tick, oldest first; the first is where the leg starts. */
  keyframes: { tick: number; snap: string; edited?: boolean }[];
  /** [tick, hash of the world at its start]. */
  hashes: [number, number][];
  /** The tuning overrides in force from a tick on. */
  tunes: { at: number; map: Record<string, number> }[];
  notes: Note[];
  times: Times[];
}

export interface MatchLogFile { v: 1; legs: LegFile[]; now: { tick: number; snap: string } }

/** An input as a replay reads it back: whole numbers in range, and no -0, which the sim's floats would keep. */
export function plainInput(i: PlayerInput): PlayerInput {
  const q = quantize(i);
  return { buttons: q.buttons + 0, press0: q.press0 + 0, press1: q.press1 + 0, moveX: q.moveX + 0, moveY: q.moveY + 0, aimX: q.aimX + 0, aimY: q.aimY + 0 };
}

/** Each row XORed with the one before it (`undo`: back again). */
export function xorRows(b: Uint8Array, row: number, undo = false): Uint8Array {
  const out = b.slice();
  for (let i = row; i < b.length; i++) out[i] = b[i] ^ (undo ? out : b)[i - row];
  return out;
}

/** The inputs of a leg read back from a file, by tick. */
export function legInputs(f: LegFile): (tick: number) => PlayerInput[] {
  const inputs = xorRows(fromB64(f.inputs), f.seats * INPUT_BYTES, true);
  const replay = { format: 1 as const, seed: 0, players: f.seats, ticks: f.ticks, inputs };
  return (tick) => inputsAt(replay, tick - f.first);
}

/** The median and the largest, to a tenth; 0 and 0 of none. */
function middleAndMost(of: number[]): [number, number] {
  const v = of.sort((a, b) => a - b), tenth = (x: number) => Math.round(x * 10) / 10;
  return v.length ? [tenth(v[v.length >> 1]), tenth(v[v.length - 1])] : [0, 0];
}

interface Keyframe { tick: number; snap: Promise<string>; edited?: boolean }

class Leg {
  private buf = new Uint8Array(1 << 16);
  private view = new DataView(this.buf.buffer);
  /** Ticks held, from `first`. */
  ticks = 0;
  readonly keys: Keyframe[] = [];
  /** The room the world was of. */
  readonly def: string;
  hashes: [number, number][] = [];
  tunes: { at: number; map: Record<string, number> }[] = [];
  notes: Note[] = [];
  times: Times[] = [];
  /** Keyframes taken for the Tools panel's edits. */
  edits = 0;
  readonly starts: World['starts'];

  constructor(readonly place: Place, readonly online: Online | null, public first: number, readonly seats: number, world: World) {
    this.def = world.def.id;
    this.starts = structuredClone(world.starts);
  }

  get end(): number { return this.first + this.ticks; }

  key(tick: number, snap: Snapshot, edited = false): void {
    const packed = packSnap(snap);
    packed.catch(() => { /* reported by whoever awaits it (file) */ });
    this.keys.push({ tick, snap: packed, ...(edited ? { edited } : {}) });
  }

  /** The inputs tick `tick` ran with. A confirmed tick can come again, changed (a late tuning, a rejoin): it is written over. */
  put(tick: number, inputs: readonly PlayerInput[]): void {
    const row = this.seats * INPUT_BYTES, at = (tick - this.first) * row;
    if (at < 0) return;
    if (at + row > this.buf.length) {
      const more = new Uint8Array(Math.max(this.buf.length * 2, at + row));
      more.set(this.buf);
      this.buf = more; this.view = new DataView(more.buffer);
    }
    for (let p = 0; p < this.seats; p++) encodeInput(inputs[p], this.view, at + p * INPUT_BYTES);
    this.ticks = Math.max(this.ticks, tick - this.first + 1);
  }

  hash(tick: number, h: number): void {
    while (this.hashes.length && this.hashes[this.hashes.length - 1][0] >= tick) this.hashes.pop();
    this.hashes.push([tick, h]);
  }

  /** Lets go of the oldest stretch, up to the second keyframe. False when there is only one. */
  dropOldest(): boolean {
    if (this.keys.length < 2) return false;
    this.keys.shift();
    const from = this.keys[0].tick, row = this.seats * INPUT_BYTES;
    this.buf.copyWithin(0, (from - this.first) * row, this.ticks * row);
    this.ticks -= from - this.first; this.first = from;
    this.hashes = this.hashes.filter(([t]) => t >= from);
    this.times = this.times.filter(([t]) => t >= from);
    const on = this.tunes.filter((t) => t.at <= from).at(-1);
    this.tunes = [...(on ? [on] : []), ...this.tunes.filter((t) => t.at > from)];
    return true;
  }

  async file(): Promise<LegFile> {
    const row = this.seats * INPUT_BYTES;
    const inputs = toB64(xorRows(this.buf.slice(0, this.ticks * row), row));
    const { first, ticks, seats } = this;
    const tunes = (this.online?.tunes ?? this.tunes).map(({ at, map }) => ({ at, map: { ...map } }));
    const [hashes, notes, times] = [this.hashes.slice(), this.notes.slice(), this.times.slice()];
    const keyframes = await Promise.all(this.keys.map(async (k) => ({ ...k, snap: await k.snap })));
    return {
      ...this.place, ...(this.online ? { match: this.online.match, seat: this.online.seat } : {}),
      starts: this.starts, first, ticks, seats, inputs, keyframes, hashes, tunes, notes, times,
    };
  }
}

/** What the log reads of the network each frame (netplay.ts and its session). */
export interface NetNow {
  rtt: number;
  /** Per seat: is it here, quiet (its drop is being agreed) or gone. */
  seats: readonly string[];
  replayed: number; waited: number; lag: number;
  desyncs: readonly { tick: number; mine: number; theirs: number; peer: number }[];
  /** Since the last frame. */
  rewinds: readonly { ticks: number; ms: number }[];
}

export class MatchLog {
  private legs: Leg[] = [];
  /** Notes from before there was a leg: the page's load. */
  private early: Note[] = [];
  private errors = 0;
  private lastError: Note | null = null;
  /** Offline: the world's hash after the last step, while the Tools panel edits it between steps. */
  private lastHash: number | null = null;
  private editPending = false;
  private tuned = 0;
  // what the notes last said, to note only changes
  private down: number[] = [];
  /** The checkpoints noted so far: some are told by where the party stands, and come and go. */
  private reached: (string | undefined)[] = [];
  private seatsWere: readonly string[] = [];
  private desyncsSeen = 0;
  private replayedWas = 0;
  private waitedWas = 0;
  private sample = { since: 0, last: 0, frames: 0, worst: 0 };
  private rewinds: { ticks: number; ms: number }[] = [];

  /** `place`: the world as it is now, for an offline leg. */
  constructor(private world: World, private place: () => Place) {}

  /** A match began (or we came into one midway): `world` is its world, at a tick where every input before is real. */
  beginOnline(place: Place, online: Online): void { this.begin(place, online, place.players); }

  private begin(place: Place, online: Online | null, seats: number): void {
    const tick = tickOf(this.world), leg = new Leg(place, online, tick, seats, this.world);
    leg.notes = this.early; this.early = []; this.errors = 0; this.lastError = null;
    leg.key(tick, snapshot(this.world));
    this.legs.push(leg);
    while (this.legs.length > LEGS) this.legs.shift();
    this.tuned = tuningRevision();
    if (!online) leg.tunes.push({ at: tick, map: overrides() });
    // (a cheat used in the leg before says nothing of this one. One used on this world before its first step isn't marked: it is in the first keyframe)
    this.lastHash = online ? null : hashWorld(this.world); this.editPending = false;
    this.down = Array.from({ length: MAX_SEATS }, (_, s) => this.world.bodies.downed[s]);
    this.reached = [this.world.mode.reached?.(this.world)];
    this.seatsWere = []; this.desyncsSeen = this.replayedWas = this.waitedWas = 0;
    this.sample.since = 0;
  }

  /** Offline, before a step. `edited`: the Tools panel has changed the world in this session, so check whether it did since the last step. */
  beforeStep(inputs: readonly PlayerInput[], edited: boolean): void {
    const w = this.world, t = tickOf(w);
    let leg = this.legs.at(-1);
    // a new room, a match left, a bench: the world isn't the one the last leg would step
    if (!leg || leg.online || leg.end !== t || leg.def !== w.def.id) { this.begin(this.place(), null, MAX_SEATS); leg = this.legs.at(-1)!; }
    const tuned = tuningRevision();
    if (tuned !== this.tuned) { this.tuned = tuned; leg.tunes.push({ at: t, map: overrides() }); }
    const due = t - leg.keys.at(-1)!.tick;
    if (edited) {
      if (this.lastHash === null || hashWorld(w) !== this.lastHash) this.editPending = true;
      // a cheat that is held (god mode) edits the world every tick: one keyframe a second follows it, and fewer the
      // longer it goes on, or half an hour of it would be too big to send
      if (this.editPending && due >= HASH_TICKS * Math.max(1, leg.edits / 30)) { leg.key(t, snapshot(w), true); leg.edits++; this.editPending = false; }
    }
    if (due >= KEY_TICKS) leg.key(t, snapshot(w));
    leg.put(t, inputs);
    this.trim();
  }

  /** Offline, after a step. */
  afterStep(edited: boolean): void {
    const leg = this.legs.at(-1), t = tickOf(this.world);
    if (!leg) return;
    const second = t % HASH_TICKS === 0, h = second || edited ? hashWorld(this.world) : 0;
    if (second) leg.hash(t, h);
    this.lastHash = edited ? h : null;
  }

  /** Online: every input of `tick` is real (RollbackSession.onConfirm). */
  confirmed(tick: number, inputs: readonly PlayerInput[], after: () => Snapshot | null): void {
    const leg = this.legs.at(-1);
    if (!leg?.online) return;
    leg.put(tick, inputs);
    const t = tick + 1;
    // confirmed again after a late change: what was kept from there on is of the world before it
    while (leg.keys.length > 1 && leg.keys.at(-1)!.tick >= t) leg.keys.pop();
    const second = t % HASH_TICKS === 0, minute = t - leg.keys.at(-1)!.tick >= KEY_TICKS;
    const w = second || minute ? after() : null;
    if (!w) return;
    if (second) leg.hash(t, hashSnapshot(w));
    if (minute) { leg.key(t, w); this.trim(); }
  }

  private trim(): void {
    let held = 0;
    for (const l of this.legs) held += l.ticks;
    while (held > KEEP_TICKS) {
      const old = this.legs[0], n = old.ticks;
      if (old.dropOldest()) held -= n - old.ticks;
      else if (this.legs.length > 1) { this.legs.shift(); held -= n; }
      else return;
    }
  }

  note(kind: string, data: Record<string, string | number | boolean> = {}): void {
    const notes = this.legs.at(-1)?.notes ?? this.early;
    if (notes.length >= MAX_NOTES) notes.splice(0, MAX_NOTES / 4);
    notes.push({ tick: tickOf(this.world), kind, ...data });
  }

  /** An error the page threw: MAX_ERRORS a leg, and one that repeats is counted on its first note. */
  error(what: unknown): void {
    const text = String((what as Error)?.stack ?? what).slice(0, 1500), last = this.lastError;
    if (last?.text === text) { last.times = Number(last.times ?? 1) + 1; return; }
    if (this.errors++ >= MAX_ERRORS) return;
    this.note('error', { text });
    this.lastError = (this.legs.at(-1)?.notes ?? this.early).at(-1)!;
  }

  /** The tab was hidden or shown: no frames run while it is hidden, so the times start over. */
  visible(on: boolean): void { this.note(on ? 'tab shown' : 'tab hidden'); this.sample.since = 0; }

  /** After a step the player saw (online, a predicted one: the replay has the truth). */
  shown(): void {
    const w = this.world;
    for (let s = 0; s < MAX_SEATS; s++) {
      const d = w.bodies.downed[s];
      if (d !== this.down[s]) { this.down[s] = d; this.note(d ? 'downed' : 'up', { seat: s }); }
    }
    for (const e of w.events) {
      if (e.ev === EV.waveStart || e.ev === EV.waveClear) this.note(e.ev === EV.waveStart ? 'wave' : 'wave clear', { wave: w.enc.state[1] });
      else if (e.ev === EV.wiped) this.note('wiped');
    }
    const at = w.mode.reached?.(w);
    if (at && !this.reached.includes(at)) { this.reached.push(at); this.note('checkpoint', { id: madeFight(at)?.id ?? at }); }
  }

  /** Once a frame. `net` while in a match. */
  frame(now: number, net: NetNow | null): void {
    const s = this.sample, leg = this.legs.at(-1);
    if (net) this.rewinds.push(...net.rewinds);
    if (net && leg?.online) {
      if (net.seats.length !== this.seatsWere.length || net.seats.some((x, i) => x !== this.seatsWere[i])) {
        net.seats.forEach((x, i) => { if (x !== (this.seatsWere[i] ?? 'here')) this.note('seat', { seat: i, is: x }); });
        this.seatsWere = net.seats.slice();
      }
      for (; this.desyncsSeen < net.desyncs.length; this.desyncsSeen++) {
        const d = net.desyncs[this.desyncsSeen];
        if (this.desyncsSeen < 10) this.note('desync', { at: d.tick, mine: d.mine, theirs: d.theirs, seat: d.peer });
      }
    }
    if (!s.since) { s.since = s.last = now; s.frames = s.worst = 0; this.rewinds = []; return; }
    const ms = now - s.last;
    s.last = now; s.frames++; s.worst = Math.max(s.worst, ms);
    if (ms >= HITCH_MS) this.note('long frame', { ms: Math.round(ms) });
    if (now - s.since < SAMPLE_MS || !leg) return;
    // (a paused world adds no rows, or a page left on its menu would grow for ever)
    if (leg.times.at(-1)?.[0] !== tickOf(this.world)) leg.times.push([
      tickOf(this.world), Math.round((s.frames * 1000) / (now - s.since)), Math.round(s.worst), Math.round(net?.rtt ?? 0),
      (net?.replayed ?? 0) - this.replayedWas, (net?.waited ?? 0) - this.waitedWas, net?.lag ?? 0,
      ...middleAndMost(this.rewinds.map((r) => r.ticks)), ...middleAndMost(this.rewinds.map((r) => r.ms)),
    ]);
    this.replayedWas = net?.replayed ?? 0; this.waitedWas = net?.waited ?? 0;
    s.since = now; s.frames = s.worst = 0; this.rewinds = [];
  }

  /** Everything held, as it is now; `last`: only the room or match that is on. */
  async file(last = false): Promise<MatchLogFile> {
    const tick = tickOf(this.world), now = packSnap(snapshot(this.world));
    const legs = this.legs.slice(last ? -1 : 0).map((l) => l.file());
    return { v: 1, legs: await Promise.all(legs), now: { tick, snap: await now } };
  }
}
