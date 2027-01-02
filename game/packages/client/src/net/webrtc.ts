/**
 * A WebRTC bus: browsers connected directly, every player to every other (a mesh, up to 4).
 * Signalling (finding each other) goes through PeerJS's free public server; after that the game's
 * packets travel peer to peer, usually 20–80 ms instead of the artifact room's few hundred.
 *
 * A room is a short code. Every page has a peer id of its own, and one page in the room (the lobby's
 * host) also holds the door: a second peer whose id is PREFIX + code. It does nothing but tell whoever
 * knocks which pages are in, and the newcomer connects to those. So the room outlives the page that
 * opened it: when that page goes, another takes the door. why: code/2026-12-22-lobby-before-the-game
 *
 * claude.ai artifact pages block WebRTC, so this is for builds served elsewhere: the dev server
 * (`npm run dev:lan`, then the printed address on any device on the network) or a hosted page.
 */
import type Peer from 'peerjs';
import type { DataConnection } from 'peerjs';
import { subscribe, type Bus, type Handlers } from './bus';
import { CODE_LETTERS } from './room-msg';

/** PeerJS (and its WebRTC shims, about 60 kB gzipped) loads on the first room, not at boot. */
let peerjs: Promise<typeof import('peerjs')> | null = null;
const loadPeer = () => (peerjs ??= import('peerjs'));

const PREFIX = 'wizard-sim-v2-';
/** How long a knock at a room's door may go unanswered (ms). */
const KNOCK_MS = 9000;
/** How long the signalling server may take to answer (ms). */
const SIGNAL_MS = 15000;
/** A page told of the others may still be connecting: the next one in hears of it for this long (ms). */
const FRESH_MS = 30000;
/** PeerJS refuses a JSON message over 16300 bytes, and ends the connection with it. So a longer one goes in parts that are this many bytes at most as they are sent. */
const PART_BYTES = 15000;
/** Unfinished long messages held per connection: a stranger can't fill the memory with halves. */
const MAX_HALVES = 4;
const MAX_PARTS = 512;

/**
 * Topics whose next message says again whatever the last one did (match packets, pings). When a connection still has
 * something to send, they are skipped on it: on a line that loses packets a queue only makes every later one older.
 * why: code/2026-12-28-match-packets-skip-a-full-line
 */
const SAID_AGAIN = new Set(['ls', 'np']);
/** ... but match packets not for longer than this (ms): inputs are only repeated for 2 s (lockstep.ts). */
const SKIP_MS = 500;

export const newCode = (): string => Array.from({ length: 4 }, () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)]).join('');

export interface RtcBus extends Bus {
  readonly kind: 'webrtc';
  readonly code: string;
  /** Go online with an id of our own. Throws when the signalling server can't be reached. */
  connect(): Promise<void>;
  /** Knock at a room: true once its pages are known and being connected to, false when nobody is there. */
  knock(code: string): Promise<boolean>;
  /** Hold the room's door from now on: false when someone else does. */
  holdDoor(code: string): Promise<boolean>;
  peerCount(): number;
  close(): void;
}

/** JSON has no Infinity, and a handover's "gone for good" is one. */
const pack = (v: unknown): string => JSON.stringify(v, (_k, x: unknown) => (x === Infinity ? { $inf: 1 } : x));
const unpack = (s: string): unknown => JSON.parse(s, (_k, x: unknown) => (typeof x === 'object' && x !== null && (x as { $inf?: number }).$inf === 1 ? Infinity : x));

/** Puts one connection's messages back together. A lost part loses its message: whoever needs it asks again. */
export function joiner(): (raw: unknown) => unknown {
  const halves = new Map<number, string[]>();
  return (raw) => {
    const m = raw as { s?: unknown; id?: unknown; i?: unknown; n?: unknown };
    if (typeof m?.s !== 'string') return undefined;
    if (m.n === undefined) return unpack(m.s);
    const { id, i, n } = m as { id: number; i: number; n: number };
    if (![id, i, n].every(Number.isInteger) || n < 2 || n > MAX_PARTS || i < 0 || i >= n) return undefined;
    const parts = halves.get(id) ?? [];
    halves.set(id, parts);
    if (halves.size > MAX_HALVES) halves.delete(halves.keys().next().value!);
    parts[i] = m.s;
    if (Object.keys(parts).length < n) return undefined;
    halves.delete(id);
    return unpack(parts.join(''));
  };
}

/** A message as what goes on the wire: whole, or in parts. */
export function inParts(msg: unknown, id: number): object[] {
  const s = pack(msg);
  // (the text is written as JSON once more on the way: a quote counts two, half an emoji cut off from the other six)
  const cuts = [0]; let bytes = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i), b = c === 34 || c === 92 ? 2 : c < 32 || (c >= 0xd800 && c < 0xe000) ? 6 : c < 0x80 ? 1 : c < 0x800 ? 2 : 3;
    if (bytes + b > PART_BYTES) { cuts.push(i); bytes = 0; }
    bytes += b;
  }
  const n = cuts.length;
  return n === 1 ? [{ s }] : cuts.map((at, i) => ({ id, i, n, s: s.slice(at, cuts[i + 1]) }));
}

/** A peer on the signalling server, kept there until `closed`: a blip in its socket would shut the room to newcomers. */
export async function signalled(id: string | undefined, closed: () => boolean): Promise<Peer> {
  const { default: PeerCtor } = await loadPeer();
  return new Promise((resolve, reject) => {
    const p = id ? new PeerCtor(id, { debug: 0 }) : new PeerCtor({ debug: 0 });
    let opened = false;
    const timer = setTimeout(() => { p.destroy(); reject(new Error('no answer')); }, SIGNAL_MS);
    p.on('open', () => { opened = true; clearTimeout(timer); resolve(p); });
    // (one that never got in must go: left alone it would keep trying, and one day hold the id with nobody listening)
    p.on('error', (e) => { clearTimeout(timer); if (!opened) p.destroy(); reject(e); });
    p.on('disconnected', () => { if (!closed() && !p.destroyed) setTimeout(() => { if (!closed() && !p.destroyed && p.disconnected) p.reconnect(); }, 2000); });
  });
}

export function webrtcBus(): RtcBus {
  let peer: Peer | null = null, door: Peer | null = null;
  let code = '', partId = 0, closed = false;
  const conns = new Map<string, DataConnection>();
  /** When each connection last took a match packet. */
  const sentAt = new WeakMap<DataConnection, number>();
  /** The connections that were backed up as this turn of the page's loop began: what we send in it counts as waiting until the next. */
  const full = new Map<DataConnection, boolean>();
  const backedUp = (c: DataConnection): boolean => {
    if (!full.size) queueMicrotask(() => full.clear());
    if (!full.has(c)) full.set(c, c.dataChannel?.bufferedAmount > 0);
    return full.get(c)!;
  };
  const skips = (c: DataConnection, topic: string): boolean => backedUp(c) && SAID_AGAIN.has(topic) && (topic !== 'ls' || performance.now() - (sentAt.get(c) ?? 0) < SKIP_MS);
  /** Pages we've asked for a connection, and when. */
  const asked = new Map<string, number>();
  const handlers: Handlers = new Map();
  const leavers: ((peer: string) => void)[] = [];

  const attach = (conn: DataConnection) => {
    const join = joiner();
    const lost = () => {
      if (conns.get(conn.peer) !== conn) return; // a second connection to the same page took over
      conns.delete(conn.peer); asked.delete(conn.peer);
      for (const fn of leavers) fn(conn.peer);
    };
    conn.on('open', () => { conns.set(conn.peer, conn); });
    conn.on('data', (d) => {
      let m: { t?: unknown; d?: unknown } | undefined;
      try { m = join(d) as typeof m; } catch { return; /* malformed: ignore */ }
      if (typeof m?.t !== 'string') return;
      for (const fn of handlers.get(m.t) ?? []) fn(m.d, conn.peer);
    });
    conn.on('close', lost);
    conn.on('error', lost);
  };
  const reach = (ids: readonly string[]) => {
    const now = Date.now();
    for (const id of ids) {
      if (!peer || peer.disconnected || id === peer.id || conns.has(id) || now - (asked.get(id) ?? -Infinity) < KNOCK_MS) continue;
      asked.set(id, now);
      attach(peer.connect(id, { reliable: false, serialization: 'json' }));
    }
  };

  const online = (id?: string): Promise<Peer> => signalled(id, () => closed);

  return {
    kind: 'webrtc',
    get self() { return peer?.id ?? 'pending'; },
    get code() { return code; },
    emit(topic, data) {
      const parts = inParts({ t: topic, d: data }, partId++);
      for (const c of conns.values()) {
        if (!c.open || skips(c, topic)) continue;
        if (topic === 'ls') sentAt.set(c, performance.now());
        for (const p of parts) { try { c.send(p); } catch { /* dropped: whoever needs it asks again */ } }
      }
    },
    tell(to, topic, data) {
      const c = conns.get(to);
      if (c?.open) for (const p of inParts({ t: topic, d: data }, partId++)) { try { c.send(p); } catch { /* dropped: it is asked for again */ } }
    },
    on: (topic, fn) => subscribe(handlers, topic, fn),
    onLeave: (fn) => { leavers.push(fn); },
    reach,
    peerCount: () => conns.size,
    async connect() {
      if (peer) return;
      const p = await online();
      if (closed) { p.destroy(); return; }
      peer = p;
      p.on('connection', attach);
    },
    async knock(c) {
      const p = peer;
      if (!p) return false;
      code = c;
      const id = PREFIX + c;
      return new Promise((resolve) => {
        const conn = p.connect(id, { reliable: true, serialization: 'json' });
        const done = (ok: boolean) => { clearTimeout(timer); p.off('error', none); conn.close(); resolve(ok); };
        const none = (e: { type?: string; message?: string }) => { if (e.type === 'peer-unavailable' && String(e.message).includes(id)) done(false); };
        const timer = setTimeout(() => done(false), KNOCK_MS);
        p.on('error', none);
        conn.on('data', (d) => {
          const ids = (d as { ids?: unknown })?.ids;
          if (!Array.isArray(ids)) return;
          reach(ids.filter((x): x is string => typeof x === 'string').slice(0, 8));
          done(true);
        });
      });
    },
    async holdDoor(c) {
      if (door && !door.destroyed && code === c) return true;
      code = c;
      let d: Peer;
      try { d = await online(PREFIX + c); } catch (e) {
        if ((e as { type?: string }).type === 'unavailable-id') return false;
        throw e;
      }
      if (closed) { d.destroy(); return false; }
      door = d;
      const told = new Map<string, number>();
      d.on('connection', (conn) => conn.on('open', () => {
        const now = Date.now();
        const fresh = [...told].filter(([, at]) => now - at < FRESH_MS).map(([id]) => id);
        conn.send({ ids: [...new Set([peer!.id, ...conns.keys(), ...fresh])].filter((id) => id !== conn.peer) });
        told.set(conn.peer, now);
      }));
      return true;
    },
    close() { closed = true; peer?.destroy(); door?.destroy(); },
  };
}
