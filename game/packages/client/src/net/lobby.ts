/**
 * The lobby's room: the people who came to a room code, by name, and where they're headed. It is up before the game is
 * loaded (lobby-page.ts) and stays with the page into the match, so a friend can come in late and a page that reloads
 * finds the others again. NetPlay.enterFrom takes the match from here. why: code/2026-12-22-lobby-before-the-game
 *
 * One page is the host: it says who is in and where to (state), once a second; the others say they're here (hi). When
 * the host goes, the next in the list is the host: every page holds the same list, so none has to ask.
 */
import type { Bus } from './bus';
import type { RtcBus } from './webrtc';
import { MAX_MEMBERS, parseRoom, type Member, type Pick, type RoomMsg } from './room-msg';

const BEAT_MS = 1000;
/** A page silent this long is gone (WebRTC tells sooner). Loading the game can block a page for tens of seconds. */
const SILENT_MS = 90_000;
/** How long to wait for a room to answer once we've found its pages. */
const ANSWER_MS = 10_000;
/** With no door to knock at (tabs on one machine): how long to listen before the room is ours. */
const LISTEN_MS = 2500;
/** A page that vanished holds its room's code on the signalling server for about a minute. */
const ENTER_MS = 80_000;

export type RoomStatus = 'connecting' | 'in' | 'offline' | 'build' | 'full';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class Room {
  status: RoomStatus = 'connecting';
  code = '';
  members: Member[] = [];
  /** The host's page ('' until we're in). */
  host = '';
  pick: Pick;
  /** The host pressed Start: every page loads the game. */
  go = false;
  /** The sim room somebody's match is in ('' when nobody plays), as far as this page knows. */
  playingIn = '';
  /** People on the host's network see this room on their start page (nearby.ts). The host's choice; it outlives the host. */
  near = true;
  /** What this page is playing: NetPlay fills it in once the game is up. */
  playing: () => string = () => '';
  private seen = new Map<string, number>();
  /** Per page, the sim room its match is in. */
  private where = new Map<string, string>();
  private watchers: (() => void)[] = [];
  private timer = 0;
  private lastDoor = 0;
  private left = false;

  constructor(readonly bus: Bus, private name: string, private build: string, pick: Pick, private clock: () => number = () => performance.now()) {
    this.pick = pick;
    bus.on('room', (raw, from) => { const m = parseRoom(raw); if (m && m.code === this.code && !this.left) this.hear(m, from); });
    bus.onLeave?.((peer) => this.gone(peer));
  }

  get isHost(): boolean { return this.host !== '' && this.host === this.bus.self; }
  /** Somebody else in the room is in a match. */
  get othersPlaying(): boolean { return this.isHost ? this.members.some((m) => m.id !== this.bus.self && !!this.where.get(m.id)) : this.playingIn !== ''; }
  nameOf(id: string): string { return this.members.find((m) => m.id === id)?.name ?? ''; }
  /** Called after anything here changed. */
  onChange(fn: () => void): void { this.watchers.push(fn); }
  private changed(): void { for (const fn of this.watchers) fn(); }

  /** Go into the room `code` (opening it when nobody is there), or a new one when `code` is ''. */
  async enter(code: string, fresh: () => string): Promise<void> {
    this.code = code || fresh();
    this.timer = window.setInterval(() => this.beat(), BEAT_MS);
    try {
      if (this.bus.kind === 'webrtc') await this.enterRtc(this.bus as RtcBus, !code, fresh);
      else {
        if (code) { this.beat(); await sleep(LISTEN_MS); }
        if (this.status === 'connecting' && !this.left) this.open();
      }
    } catch { this.fail('offline'); }
  }

  private async enterRtc(bus: RtcBus, anew: boolean, fresh: () => string): Promise<void> {
    await bus.connect();
    const t0 = this.clock();
    while (this.status === 'connecting' && !this.left && this.clock() - t0 < ENTER_MS) {
      if (!anew && await bus.knock(this.code)) {
        this.beat();
        for (let t = 0; t < ANSWER_MS && this.status === 'connecting'; t += 200) await sleep(200);
        continue;
      }
      if (this.status !== 'connecting' || this.left) return;
      if (await bus.holdDoor(this.code)) { this.open(); return; }
      if (anew) this.code = fresh(); else await sleep(1000);
    }
    if (this.status === 'connecting') this.fail('offline');
  }

  /** The room is ours: nobody else is in it. */
  private open(): void {
    this.status = 'in';
    this.host = this.bus.self;
    this.members = [{ id: this.bus.self, name: this.name }];
    this.beat();
    this.changed();
  }

  private fail(why: RoomStatus): void {
    if (this.left) return;
    this.status = why;
    clearInterval(this.timer);
    this.changed();
  }

  leave(): void {
    if (this.left) return;
    this.left = true;
    clearInterval(this.timer);
    this.emit({ t: 'bye', code: this.code });
  }

  // ---- what the host does ----

  setPick(pick: Pick): void {
    if (!this.isHost || this.go) return;
    this.pick = pick;
    this.beat(); this.changed();
  }

  setNear(near: boolean): void {
    if (!this.isHost) return;
    this.near = near;
    this.beat(); this.changed();
  }

  start(): void {
    if (!this.isHost || this.go) return;
    this.go = true;
    this.beat(); this.changed();
  }

  /** The match is under way: a page that comes now is a latecomer, not part of the start. */
  began(): void { this.go = false; this.beat(); this.changed(); }

  // ---- everyone ----

  rename(name: string): void {
    this.name = name;
    const me = this.members.find((m) => m.id === this.bus.self);
    if (me) me.name = name;
    this.beat(); this.changed();
  }

  private emit(m: RoomMsg): void { this.bus.emit('room', m); }

  private beat(): void {
    if (this.left) return;
    const now = this.clock();
    this.emit({ t: 'hi', code: this.code, name: this.name, build: this.build, playing: this.playing() });
    if (this.status !== 'in') return;
    for (const m of [...this.members]) if (m.id !== this.bus.self && now - (this.seen.get(m.id) ?? now) > SILENT_MS) this.gone(m.id);
    if (!this.isHost) return;
    const was = this.playingIn;
    this.playingIn = this.playing() || this.members.map((m) => this.where.get(m.id) ?? '').find((r) => r) || '';
    this.emit({ t: 'state', code: this.code, members: this.members, pick: this.pick, go: this.go, playing: this.playingIn, near: this.near });
    if (this.playingIn !== was) this.changed();
    this.bus.reach?.(this.members.map((m) => m.id));
    if (this.bus.kind === 'webrtc' && now - this.lastDoor > 3000) { // (at once when the door is ours already)
      this.lastDoor = now;
      void (this.bus as RtcBus).holdDoor(this.code).catch(() => { /* the signalling server is away: again in a moment */ });
    }
  }

  private gone(peer: string): void {
    this.seen.delete(peer); this.where.delete(peer);
    const before = this.members.length;
    this.members = this.members.filter((m) => m.id !== peer);
    if (this.members.length === before) return;
    if (peer === this.host) {
      this.host = this.members[0]?.id ?? '';
      for (const m of this.members) this.seen.set(m.id, this.clock());
    }
    if (this.isHost) this.beat();
    this.changed();
  }

  private hear(m: RoomMsg, from: string): void {
    const now = this.clock();
    if (m.t === 'bye') { this.gone(from); return; }
    if (m.t === 'no') { if (m.to === this.bus.self && this.status === 'connecting') this.fail(m.why); return; }
    if (m.t === 'hi') {
      const known = this.members.find((x) => x.id === from);
      if (known) { this.seen.set(from, now); this.where.set(from, m.playing); }
      if (!this.isHost) return;
      if (!known) {
        const why = m.build !== this.build ? 'build' : this.members.length >= MAX_MEMBERS ? 'full' : null;
        if (why) { this.emit({ t: 'no', code: this.code, to: from, why }); return; }
        this.members = [...this.members, { id: from, name: m.name }];
        this.seen.set(from, now); this.where.set(from, m.playing);
      } else if (known.name !== m.name) this.members = this.members.map((x) => (x.id === from ? { id: from, name: m.name } : x));
      else return;
      this.beat(); this.changed();
      return;
    }
    // The host's word. A page not in yet takes the first that names it; two hosts of one code (two tabs opened it at once): the lower id stays.
    const names = m.members.some((x) => x.id === this.bus.self), hosts = m.members.some((x) => x.id === from);
    if (!hosts || !(from === this.host || (this.status === 'connecting' && names) || (this.isHost && from < this.bus.self))) return;
    if (this.status !== 'connecting' && this.status !== 'in') return;
    const was = JSON.stringify([this.status, this.host, this.members, this.pick, this.go, this.playingIn, this.near]);
    this.host = from; this.status = 'in';
    this.members = m.members; this.pick = m.pick; this.go = m.go; this.playingIn = m.playing; this.near = m.near;
    this.seen.set(from, now);
    this.bus.reach?.(m.members.map((x) => x.id));
    if (JSON.stringify([this.status, this.host, this.members, this.pick, this.go, this.playingIn, this.near]) !== was) this.changed();
  }
}

/** The room this page came through, and the journey its host goes on with (Journey.id), handed from the lobby page to the game (main3d.ts) in the same page. */
export const party: { room: Room | null; journey: string } = { room: null, journey: '' };
