/**
 * Rooms on the same network, shown without a code. A page can't search a home network, but everyone behind one router has
 * the same public address, so those pages meet at a peer id made from it: the board. The first host there holds the board
 * and lists the rooms; other hosts tell it theirs, and start pages (landing.ts) read it. All of it is extra: whatever
 * fails, the code and the link work as before. why: code/2026-12-30-rooms-on-the-same-network
 */
import type Peer from 'peerjs';
import type { DataConnection } from 'peerjs';
import { parseNear, type NearRoom } from './room-msg';
import { signalled } from './webrtc';

const PREFIX = 'wizard-sim-near-v1-';
const STUN = 'stun:stun.l.google.com:19302';
/** How long the STUN server may take to name our public address (ms). */
const ADDRESS_MS = 6000;
/** A page not at a board looks for one this often (ms), and after a failure less and less often, up to the second number. */
const TRY_MS = 4000, REST_MS = 60_000;
/** A board that doesn't answer in this long isn't there (ms). */
const DIAL_MS = 8000;
/** Our board off the signalling server for this many looks: let it go and start over. */
const LOST_AFTER = 4;
/** What a board takes and a reader shows: strangers can write to it. */
const MAX_CONNS = 24, MAX_ROOMS = 8;

/** The IPv4 address a STUN candidate says the internet sees us at, or null for any other candidate. */
export function publicAddress(candidate: string): string | null {
  const p = candidate.split(' ');
  return p[7] === 'srflx' && /^\d+(\.\d+){3}$/.test(p[4]) ? p[4] : null;
}

/** Our public address, or null when it can't be told (no STUN, no router in between). */
async function askAddress(): Promise<string | null> {
  const pc = new RTCPeerConnection({ iceServers: [{ urls: STUN }] });
  try {
    return await new Promise<string | null>((resolve, reject) => {
      setTimeout(() => resolve(null), ADDRESS_MS);
      pc.onicecandidate = (e) => {
        if (!e.candidate) { resolve(null); return; }
        const at = publicAddress(e.candidate.candidate);
        if (at) resolve(at);
      };
      pc.createDataChannel('');
      pc.setLocalDescription().catch(reject);
    });
  } finally { pc.close(); }
}

/** The board's peer id for an address. Hashed so that it isn't written out; not a secret (there are few addresses). */
export function boardId(address: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const c of `wizard-sim ${address}`) { a = Math.imul(a ^ c.charCodeAt(0), 2654435761); b = Math.imul(b ^ c.charCodeAt(0), 1597334677); }
  return PREFIX + [a ^ (b >>> 16), b ^ (a >>> 13)].map((n) => (n >>> 0).toString(36)).join('');
}

const readRooms = (d: unknown): NearRoom[] | null => {
  const rooms = (d as { rooms?: unknown } | null)?.rooms;
  if (!Array.isArray(rooms)) return null;
  const by = new Map<string, NearRoom>();
  for (const r of rooms.slice(0, MAX_ROOMS)) { const n = parseNear(r); if (n) by.set(n.code, n); }
  return [...by.values()];
};

export class Nearby {
  /** The rooms the board lists (a reader's page). */
  rooms: NearRoom[] = [];
  /** We're at a board: what we say reaches the others, and what they say reaches us. */
  get up(): boolean { return !!this.board || !!this.link; }
  private mine: NearRoom | null = null;
  private board: Peer | null = null;
  /** Who is at our board, and the room each of them has open. */
  private at = new Map<DataConnection, NearRoom | null>();
  private peer: Peer | null = null;
  private link: DataConnection | null = null;
  private id = '';
  private busy = false;
  private stopped = false;
  private failures = 0;
  private lost = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  /**
   * `reads`: this page shows the rooms (a start page), so it looks for a board with no room of its own too.
   * `changed`: the rooms are others than before, or we came to a board or lost it.
   */
  constructor(private reads: boolean, private changed: () => void, private address = askAddress) { void this.look(); }

  /** Our room as it is now, or null for none to show. */
  show(room: NearRoom | null): void {
    if (this.stopped || JSON.stringify(room) === JSON.stringify(this.mine)) return;
    const first = !this.mine;
    this.mine = room;
    if (this.board) this.tell(); else if (this.link) this.link.send({ room });
    else if (first && !this.busy) void this.look();
  }

  stop(): void {
    this.stopped = true;
    clearTimeout(this.timer);
    this.board?.destroy(); this.peer?.destroy();
    this.board = this.peer = this.link = null;
  }

  /** Come to a board if we aren't at one, and look again later. */
  private async look(): Promise<void> {
    clearTimeout(this.timer);
    this.busy = true;
    try {
      if (this.board?.disconnected && ++this.lost >= LOST_AFTER) this.close();
      else if (!this.board?.disconnected) this.lost = 0;
      if (!this.up && (this.mine || (this.reads && !document.hidden))) await this.come();
      this.failures = 0;
    } catch { this.failures++; }
    this.busy = false;
    if (!this.stopped) this.timer = setTimeout(() => void this.look(), Math.min(REST_MS, TRY_MS * 2 ** this.failures));
  }

  private async come(): Promise<void> {
    if (!this.id) {
      const address = await this.address();
      if (!address) throw new Error('no public address');
      this.id = boardId(address);
    }
    if (this.stopped) return;
    if (this.mine && await this.hold()) return;
    if (this.stopped) return;
    if (!this.peer || this.peer.destroyed) {
      const p = await signalled(undefined, () => this.stopped);
      if (this.stopped) { p.destroy(); return; }
      this.peer = p;
    }
    await this.dial(this.peer);
  }

  /** Hold the board: false when somebody else does. */
  private async hold(): Promise<boolean> {
    let p: Peer;
    let gone = false;
    try { p = await signalled(this.id, () => this.stopped || gone); } catch (e) {
      if ((e as { type?: string }).type === 'unavailable-id') return false;
      throw e;
    }
    if (this.stopped) { p.destroy(); return true; }
    this.board = p;
    p.on('close', () => { gone = true; });
    p.on('connection', (c) => {
      if (this.at.size >= MAX_CONNS) { c.close(); return; }
      const left = (): void => { if (this.at.delete(c)) this.tell(); };
      this.at.set(c, null);
      c.on('open', () => c.send({ rooms: this.list() }));
      c.on('data', (d) => {
        if (!this.at.has(c)) return;
        this.at.set(c, parseNear((d as { room?: unknown } | null)?.room));
        this.tell();
      });
      c.on('close', left); c.on('error', left);
    });
    this.changed();
    return true;
  }

  private close(): void {
    this.board?.destroy();
    this.board = null; this.lost = 0; this.said = '';
    this.at.clear();
    this.changed();
  }

  private list(): NearRoom[] { return [this.mine, ...this.at.values()].filter((r) => r !== null).slice(0, MAX_ROOMS); }
  private said = '';
  /** The board's word to everyone at it, when it is another than the last. */
  private tell(): void {
    const rooms = this.list(), said = JSON.stringify(rooms);
    if (said === this.said) return;
    this.said = said;
    for (const c of this.at.keys()) if (c.open) c.send({ rooms });
  }

  /** Read the board, and tell it our room. Resolves once we're at it or it isn't there. */
  private dial(p: Peer): Promise<void> {
    return new Promise((resolve) => {
      const c = p.connect(this.id, { reliable: true, serialization: 'json' });
      const end = (): void => {
        clearTimeout(timer); p.off('error', none);
        if (this.link === c) { this.link = null; this.rooms = []; if (!this.stopped) this.changed(); }
        c.close(); resolve();
      };
      const none = (e: { type?: string; message?: string }): void => { if (e.type === 'peer-unavailable' && String(e.message).includes(this.id)) end(); };
      const timer = setTimeout(end, DIAL_MS);
      p.on('error', none);
      c.on('data', (d) => {
        const rooms = readRooms(d);
        if (!rooms || this.stopped) return;
        if (!this.link) {
          clearTimeout(timer); p.off('error', none);
          this.link = c;
          if (this.mine) c.send({ room: this.mine });
          resolve();
        }
        this.rooms = rooms;
        this.changed();
      });
      c.on('close', end); c.on('error', end);
    });
  }
}
