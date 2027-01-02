/**
 * Online co-op: a lobby on the bus, then a rollback session over it.
 *
 * Lobby (topic "lobby"):
 *   host   {t: "host", match, name, version, maps, tuning, room, players: [peer...], rejoin?}  every 1.5 s
 *          while open, and during a match with an empty seat (rejoin: true)
 *   join   {t: "join", match, version, maps, tuning}   a page asks to join; the host adds it (up to 4)
 *   start  {t: "start", match, seed, room, delay, players}   sent a few times; seats follow the players order
 * In a match (topic "ls"): {m: match, f: seat, e: the tick that seat plays from (0, or where it rejoined), d: base64
 * packet} from LockstepSession's broadcast mode.
 *
 * Drop-out and rejoin (topic "nc", every message carries m: match):
 *   ready   {f}                          this page has loaded the match's room (holdStarts: nobody steps before all have)
 *   bye     {f}                          a page leaving on purpose (Leave, closing the tab)
 *   lost    {f, e, seat, have, tail}     seat went quiet for 2.5 s (or said bye): we stopped listening,
 *                                        we hold its inputs up to `have`, and here are the last ones
 *   drop    {f, e, seat, end, tail, side, empty}  the coordinator's call, once every live seat reported (or
 *                                        after a second): seat is gone from `end`, the highest tick
 *                                        anyone held, so nobody needs to forget an input; `empty`: since when
 *                                        each seat is empty for the coordinator, -1 for one that plays
 *   rejoin  {peer, to, n, version, maps, tuning}  a page asks `to` (whose call it heard) for an empty seat; n counts its tries at coming back
 *   resume  {f, e, seat, at, since, left, peer}  the coordinator gives it: that seat, empty since `left`, plays again from `at`
 *   welcome {to, seat, at, players, room, delay, tick, snap, inputs, gone}   the world for the newcomer
 * The coordinator is the lowest seat still playing, so it changes by itself when the host leaves.
 *
 * A link that goes quiet both ways makes each side drop the other, and two worlds run on. A drop carries the sender's
 * `side`, and while a seat is empty every page repeats its own,
 *   side    {f, e, side}                 the seats f still plays with, and its tick
 * so once the pages hear each other again one side steps down and rejoins the other (split). One side only: with both
 * gone the match would start over. `lost`, `drop`, `resume` and `side` say who speaks and from when it plays (f, e):
 * word from a seat we dropped, or from before it came back, changes nothing here. why: code/2026-12-23-one-side-steps-down
 *
 * Everyone must run the same build, or the worlds drift apart, so a join is refused on a mismatch:
 * of NET_VERSION, of `build` (SIM_BUILD: a hash of the sim, rules and net code, vite.config.ts), or of `maps` (the
 * sim's CONTENT_HASH over every room's layout, from game/content).
 * Tuning is the host's: the start (and a rejoin's welcome) carries the host's overrides, and during a
 * match only the host may change it. A change is scheduled a moment ahead,
 *   tune    {n, at, map}                  every peer swaps to `map` (the whole tuning) at tick `at`
 * and the match keeps the schedule, so every tick, replays included, runs with the tuning it had
 * (beforeTick). A change heard after its tick rewinds to it.
 * A trial's rules (trial-rules.ts) are part of that tuning: whoever leads picks them for the next match to begin in the fights' rooms, and
 * `own` beside the map is what the tuning was without them. why: code/2027-01-02-a-trial-goes-with-the-matchs-tuning
 * In the lobby of the fights,
 *   made    {f, e, made: {n, by, fight}}  the game master's fight, whole, for the great door to be turned to. No step depends on it, so it needs no tick.
 *   rated   {f, e, rating}                what a player said of such a fight, for the game master beside another's page
 * why: code/2027-01-01-a-made-fight-goes-to-friends
 */
import { RollbackSession, type AimPrediction, type Handover, type Transport } from '@wizard-sim/net';
import { SIM_BUILD } from '../build-id';
import { CONTENT_HASH, N_EL, cheatInput, cheatsOf, checkpointOf, createWorld, inLobby, keepsGround, loadRoom, madeFight, onwardSeats, partyOf, quiet, roomLoaded, overrides, replaceWorld, snapshot, tickOf, tuningHash, type CheatState, type PartyState, type PlayerInput, type Challenge, type World } from '@wizard-sim/sim';
import { loadSaved, replaceTuning } from '../tune-io';
import { dropTrial, ownAfter, ruledBy, type Trial } from '../trial-rules';
import { roomOf, scenarioOfRoom } from '../scenarios';
import type { MatchJourney } from '../journeys';
import { fromB64, toB64, type Bus } from './bus';
import { LinkSim, PRESETS } from './linksim';
import { MAX_SEATS, inputsFit, packSnap, parseControl, parseLobby, snapFits, unpackSnap, type Control, type HostMsg, type JoinMsg, type LobbyMsg, type MadeSaid, type RatingSaid, type Sender, type Side, type StartMsg, type TuneAt, type Welcome } from './peer-msg';
import type { NetNow } from '../match-log';
import type { RtcBus } from './webrtc';
import type { Room } from './lobby';

/** Bump when the sim or the protocol changes in a way that breaks lockstep between builds. */
export const NET_VERSION = 6;
/** Input delay in ticks with rollback: tiny (your own actions are instant); the rest is predicted and corrected. */
export const NET_DELAY = 2;
/** How far rollback may rewind (1 s): past that, a peer waits for the slowest. */
const ROLLBACK_WINDOW = 60;
/**
 * And how far (5.3 s) while nothing goes on (sim quiet.ts), so nobody stands still: past the 2.5 s (SILENT_MS) after which a
 * silent seat is dropped, and past twice that, for when the page that must decide it falls silent too, just before.
 * why: code/2026-12-28-quiet-stretches-play-on
 */
const ROLLBACK_FAR = 320;
/**
 * How many of a lost seat's last inputs each page reports. Another page can be behind on that seat by SILENT_MS, the window and both
 * pages' input delay: one tick short, and it waits for that input for ever. (Too few for a page that never hears a seat that has just come back, which it drops only after 5.5 s: it must step down.) (rollback.ts keeps ROLLBACK_FAR + 70 ticks behind the last confirmed.)
 */
const TAIL = 240;
/** u: a place further off than this doesn't fit an input's aim. */
const PLACE_REACH = 1000;
/** How often each peer sends when nothing in its input changed; a change goes out at once, but in the room, which allows about 40 messages a second per sender (pings share it). */
const FLUSH_MS = 33;
const PING_MS = 1000;
/** A seat we hear nothing from for this long is dropped. */
const SILENT_MS = 2500;
/**
 * A gap this long between two of our own pumps means our page stalled (a hitch, a background tab):
 * the silence was ours. What the others sent meanwhile is still queued behind this frame, so every
 * seat gets a fresh SILENT_MS instead of being dropped (and, as we'd then be our own coordinator,
 * telling the healthy players they were the ones who left).
 */
const STALL_MS = 500;
/** A match that has stood still this long (longer than any drop takes) is stuck: whoever isn't its coordinator comes in anew. */
const STUCK_MS = 7000;
/** The coordinator decides a drop once every live seat has reported, or this long after the first report. */
const DECIDE_MS = 1000;
/** A match held at its start gives up on a page that still hasn't loaded after this long. */
const HELD_MS = 90_000;
/** A page keeps saying it's ready this long after its own match began, for whoever missed it. */
const READY_MS = 5000;
/** A seat asked for this long without an answer went to someone else: wait for the next chance. */
const REJOIN_MS = 15_000;
/** What is said and never answered is said at these times (ms): a message can be lost. */
const SAY_MS = [0, 250, 700, 2000];
/** And a made fight again this often while it waits in the lobby (ms): the host has to have it before the door can lead anywhere. */
const MADE_MS = 4000;
/** Where a trial's rules can be picked; leaving them, the match goes by its own tuning again. */
const FIGHT_ROOMS: readonly string[] = ['challenge', 'lobby'];
/** A newcomer's seat starts this many ticks after the coordinator's present, so the news reaches everyone first. */
const RESUME_AHEAD = 45;
/** What was said during an outage arrives all at once, oldest first or shuffled: wait this long and judge by the newest. */
const JUDGE_MS = 400;
/** A page asking for a seat turns to another page's call once the one it asks has been silent this long. */
const ASK_OTHER_MS = 4000;
/** The match must have waited for a friend this long before the screen says so, and goes on saying it this long after (ms), so it doesn't flicker. */
const HOLDUP_MS = 200, HOLDUP_LINGER_MS = 400;
/** Nothing heard from a seat for this long: silent, not just on a backed-up line that gets a packet through twice a second (webrtc.ts SKIP_MS). */
const UNHEARD_MS = 1000;

/** A transport whose seat is set once it's known (a rejoining page learns it from the welcome). */
type SeatTransport = Omit<Transport, 'self'> & { self: number; since: number };

/** Text from other pages goes into HTML: escape it. */
const esc = (v: unknown): string => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/**
 * The transport the session sees: seats instead of peers, base64 over the bus, through the link simulator.
 * A transport that is no longer `live` (its match was left, dropped or replaced) unsubscribes the first time it hears
 * anything, so dead matches' handlers don't pile up across room switches; until then it ignores what it hears, or its
 * inbox, which nobody drains any more, would grow for as long as the others play.
 * `since`: the tick a seat plays from, as our session has it. A packet from before its page rejoined can still wait here
 * when the seat is given back, with inputs and hashes of the world that page gave up: it is thrown away.
 */
function busTransport(bus: Bus, match: string, link: LinkSim, heard: (seat: number, e: number) => void, live: (t: SeatTransport) => boolean, since: (seat: number) => number): SeatTransport {
  const inbox: { from: number; e: number; data: Uint8Array }[] = [];
  const t = {
    self: -1,
    since: 0,
    send: (_to: number, data: Uint8Array) => out(data),
    broadcast: (data: Uint8Array) => out(data),
    receive: () => inbox.splice(0).filter((x) => x.e === since(x.from)),
  };
  const off = bus.on('ls', (raw) => {
    if (!live(t)) { off(); return; }
    const m = raw as { m?: string; f?: number; e?: number; d?: string };
    if (m?.m !== match || typeof m.f !== 'number' || typeof m.e !== 'number' || m.f === t.self || typeof m.d !== 'string') return;
    const f = m.f, e = m.e, d = m.d;
    link.pass(() => { if (!live(t)) return; try { inbox.push({ from: f, e, data: fromB64(d) }); heard(f, e); } catch { /* malformed: ignore */ } });
  });
  const out = (data: Uint8Array) => { const d = toB64(data); link.pass(() => bus.emit('ls', { m: match, f: t.self, e: t.since, d })); };
  return t;
}

export type NetState = 'off' | 'hosting' | 'joining' | 'playing';
export type SeatStatus = 'you' | 'here' | 'quiet' | 'gone';
export interface LobbyView {
  kind: Bus['kind']; state: NetState;
  /** The lobby's room code ('' without one), and over WebRTC how many pages we're connected to. */
  code: string; connected: number;
  matches: { match: string; name: string; players: number; room: string; rejoin: boolean }[];
  seats: { seat: number; status: SeatStatus; name: string }[];
  /** Names of pages in the room but not in the match: they come along when the host next picks a scenario. */
  waiting: string[];
  seat: number; isHost: boolean; rejoining: boolean; rtt: number; message: string;
}

export class NetPlay {
  state: NetState = 'off';
  session: RollbackSession | null = null;
  seat = 0;
  players = 1;
  match = '';
  /** Matches others are hosting, by match id, with when we last heard of them. */
  private open = new Map<string, HostMsg & { seen: number; from: string }>();
  private hostTimer = 0;
  /** Where in the room the next match starts (setRoom, switchRoom), or the current match started. */
  private checkpoint: string | undefined = undefined;
  /** What the party brings into that campaign area (sim PartyState). */
  private party: PartyState | undefined = undefined;
  private debugTimer = 0;
  /** The match whose room layout is being fetched before it begins (begin). */
  private beginning = '';
  private beginSeq = 0;
  private lastFlush = 0;
  private joinedPlayers: string[] = [];
  message = '';
  private el: HTMLElement;
  /** Round trip to the slowest peer, smoothed, in ms (0 until measured). */
  rtt = 0;
  /**
   * The latest round trip as measured, unsmoothed (ms), and how many have been measured (one per pong: several a ping
   * with more than two players): net-e2e.mjs reads these. Timed on performance.now(), the clock pump() is given.
   */
  rttLast = 0;
  rttSamples = 0;
  private lastPing = 0;
  /** The lobby this page came through (enterFrom): who is in the room, and their names. */
  private lobbyRoom: Room | null = null;
  /** In the lobby's room but not in a match: take the first start that names us, or the first empty seat. */
  private awaiting = false;
  /**
   * Hold each match at its first tick until every page has loaded the room (ready()): a page still loading can't
   * answer, and would be dropped as silent.
   */
  holdStarts = false;
  private heldNow = false;
  /** Seats emptied while the match was held: a page that begins later hasn't heard, and would wait for them. */
  private heldDrops: Extract<Control, { t: 'drop' }>[] = [];
  /** How long the match has been held (ms), counting only time this page was running. */
  private heldMs = 0;
  private readySeats = new Set<number>();
  /** Seats whose page has been in this match: one of those gone is a lost link, not a load (absent()). */
  private played = new Set<number>();
  private lastReady = 0;
  private readyUntil = Infinity;
  /** Left the match on purpose (the page goes back to the start page when it came from a lobby). */
  onLeft: () => void = () => {};
  /** What a match that this page starts calls its party's journey (journey-keeper.ts), and what this one does. */
  callsIt: (brought: boolean) => MatchJourney = () => ({ name: '' });
  journey: MatchJourney = { name: '' };
  /** The host repeats its start message for the first seconds of a match, in case one was lost. */
  private startMsg: StartMsg | null = null;
  private startSent = 0;
  /** The pretend slow link (tuning panel, Network test). */
  readonly link = new LinkSim();
  /** The input delay this page asks for, in ticks (the panel can change it mid-match). */
  inputDelay = NET_DELAY;
  /** The clock pump() was last called with (ms). Everything timed in a match uses it. */
  private now = 0;
  /** When we last heard each seat, on that clock (unset until the first pump of a match). */
  private heard: number[] = [];
  /** The clock of the previous pump (0 before the first). */
  private lastPump = 0;
  /** Seats given back: seat -> the coordinator who said so. */
  private backBy = new Map<number, number>();
  /** Drops being agreed: seat -> reports by reporting seat, and when the first came in. */
  private reports = new Map<number, { first: number; by: Map<number, { have: number; tail: string }> }>();
  private lastReport = 0;
  /** Rejoining a match: its transport (created early, so no packet is missed), and when we last asked. */
  private rejoin: { match: string; transport: SeatTransport; to: string; toSeen: number; n: number; asked: number; since: number; answered?: boolean } | null = null;
  private transport: (SeatTransport) | null = null;
  /** The tick this page's seat plays from (0, or where it rejoined): what others said about it before that is old news. */
  private seatFrom = 0;
  /** Where our wizard stood in the world we were dropped from, if we may keep that ground (sim quiet.ts). */
  private stood: { match: string; room: string; x: number; y: number } | null = null;
  /** We are back, and the first input of ours the match plays, at `seatFrom`, asks for that place (withPlace). */
  private place: { x: number; y: number; asked: boolean } | null = null;
  /** The match we were last dropped from. */
  private droppedFrom = '';
  /** Seats given back: from which tick, for which try (n), the welcome sent (null while it is being packed), and whether the page came in with it. */
  private admitted = new Map<number, { at: number; n: number; welcome: Welcome | null; used: boolean }>();
  private tries = 0;
  private lastSide = 0;
  private saidSide = '';
  /** What pages playing without us said last, by seat, until it is judged (apart). */
  private others = { since: 0, by: new Map<number, Sender & { side: Side }>() };
  /** The tick last seen, and when it last moved, on pump()'s clock. */
  private moved = { tick: -1, at: 0 };
  /** The seats the match is waiting for, since when, and when it last was. */
  private holdup = { since: 0, last: 0, seats: [] as number[] };
  /** How far our own world was when we stepped down: where to start if the match we meant to rejoin is gone too. */
  private reached: { room: string; checkpoint: string; party: PartyState | undefined } | null = null;
  private lastAnnounce = 0;
  /** The match's tuning schedule, oldest first, and which entry is in force in the world now. */
  private tunes: TuneAt[] = [];
  private tuneOn = -1;
  /** The rules this page's player has picked for the next match, while they lead. */
  private rules: Trial | null = null;
  /** The made fight that the lobby has, and when this page last said it. */
  private made: MadeSaid | null = null;
  private saidMade = 0;
  /** Another player's page has brought a made fight for the great door. */
  onMade: (fight: Challenge) => void = () => {};
  /** Another player rated a fight; and what each has said, so that a repeat isn't told twice. */
  onRated: (rating: RatingSaid, seat: number) => void = () => {};
  private ratingsHeard = new Set<string>();
  /** Called when the match's tuning changes what the panel should show. */
  onTuning: () => void = () => {};
  /** How remote aim is guessed (Network test: world space, or the old repeat-the-last-aim, to compare). */
  aimPrediction: AimPrediction = 'world';
  /** Stats for the Network test section: rewound ticks a second, and the share of guesses that were wrong, over the last second. */
  readonly stat = { at: 0, replayed: 0, rewindsPerS: 0, checked: 0, wrong: 0, wrongPct: 0 };

  constructor(private bus: Bus, private world: World, private room: string, private onStart: () => void) {
    bus.on('lobby', (raw, from) => { const m = parseLobby(raw); if (m) this.lobby(m, from); });
    // Ping / pong between seats in a match: the round trip shown in the panel.
    bus.on('np', (raw) => {
      const m = raw as { m?: string; t?: string; f?: number; to?: number; at?: number };
      if (!this.session || m?.m !== this.match || typeof m.at !== 'number') return;
      this.link.pass(() => {
        if (m.t === 'ping' && m.f !== this.seat) this.link.pass(() => this.bus.emit('np', { m: this.match, t: 'pong', to: m.f, at: m.at }));
        // on the clock at arrival, not pump()'s last `now`: a pump can be over 100 ms old in a background page
        else if (m.t === 'pong' && m.to === this.seat) this.onRtt(performance.now() - m.at!);
      });
    });
    bus.on('nc', (raw) => { const m = parseControl(raw); if (m) this.link.pass(() => void this.control(m), false); });
    bus.onLeave?.((peer) => {
      const s = this.session, p = this.joinedPlayers.indexOf(peer);
      if (s && this.state === 'playing' && p >= 0 && p !== this.seat && !s.isOut(p)) this.lose(p);
    });
    // Closing the tab: tell the others at once, rather than leaving them to notice the silence.
    window.addEventListener('pagehide', () => this.sayBye());
    this.el = this.buildPanel();
    if (bus.kind === 'webrtc') this.el.style.display = 'none'; // the lobby and the Esc menu do its job
    setInterval(() => {
      // A rejoin request repeats until the coordinator answers (the match loop isn't running yet).
      if (this.rejoin && this.state === 'joining' && performance.now() - this.rejoin.asked > 2000) {
        if (this.lobbyRoom && !this.rejoin.answered && performance.now() - this.rejoin.since > REJOIN_MS) this.awaitStart();
        else this.sendRejoin();
      }
      this.leadStart(); // the others may have fallen out of their match without the room's list changing
      this.render();
    }, 500);
  }

  // ---- the lobby's room (net/lobby.ts) ----

  /** This page came from a lobby: play with the people in its room, by name, and start together. */
  enterFrom(room: Room): void {
    this.lobbyRoom = room;
    this.holdStarts = true;
    room.playing = () => (this.state === 'playing' ? this.room : '');
    this.awaitStart();
    room.onChange(() => this.leadStart());
    this.leadStart();
  }

  private awaitStart(): void {
    this.rejoin = null; this.match = ''; this.state = 'joining'; this.awaiting = true;
    this.render();
  }

  /** The room's host starts the match for everyone in it, unless some of them are already in one. */
  private leadStart(): void {
    const room = this.lobbyRoom;
    if (!room || !this.awaiting || this.beginning || !room.isHost || room.othersPlaying) return;
    this.awaiting = false;
    this.state = 'hosting';
    this.match = this.newMatch();
    this.joinedPlayers = room.members.map((m) => m.id);
    if (this.reached?.room === this.room) { this.checkpoint = this.reached.checkpoint; this.party = this.reached.party; }
    this.start();
    room.began();
  }

  private newMatch(): string { return `${this.bus.self.slice(0, 6)}${Date.now().toString(36).slice(-4)}`; }

  /** The world must not run: we're waiting for the match, or the match for someone's page. */
  get waiting(): boolean { return this.heldNow || (this.awaiting && this.state !== 'playing') || (!!this.lobbyRoom && this.state === 'joining'); }

  /** Who is being waited for: null when nobody. `canSkip`: this page may start without them. */
  waitView(): { title: string; people: { name: string; ready: boolean }[]; canSkip: boolean } | null {
    if (!this.waiting) return null;
    if (!this.heldNow) {
      const room = this.lobbyRoom!;
      return { title: this.rejoin || room.othersPlaying ? 'Joining the match' : `Waiting for ${room.nameOf(room.host) || 'the host'}`, people: [], canSkip: false };
    }
    const live = this.joinedPlayers.map((_, p) => p).filter((p) => !this.session!.isOut(p));
    return { title: 'Waiting for everyone', people: live.map((p) => ({ name: this.who(p), ready: this.readySeats.has(p) })), canSkip: this.canSkip };
  }

  /**
   * In a match under way: the room's people who aren't playing in it yet, to tell the others about (wait-panel.ts).
   * Their page is still loading, or had loaded and lost its link. Meanwhile their
   * wizard stands idle. A newcomer with no empty seat to take isn't listed: they wait in the lobby.
   */
  absent(): { name: string; lost: boolean }[] {
    const s = this.session, room = this.lobbyRoom;
    if (!room || !s || this.state !== 'playing' || this.heldNow) return [];
    const inRoom = new Set(room.members.map((m) => m.id));
    // empty seats nobody here owns: a newcomer (or a reloaded page, under its new name) is on its way to one
    let spare = s.goneSeats().filter((g, p) => g?.until === Infinity && !inRoom.has(this.joinedPlayers[p])).length;
    return room.members.flatMap((m) => {
      if (m.id === this.bus.self) return [];
      const p = this.joinedPlayers.indexOf(m.id);
      if (p >= 0 && !s.isOut(p)) return [];
      if (p < 0 && spare-- <= 0) return [];
      return [{ name: m.name || 'A wizard', lost: p >= 0 && this.played.has(p) }];
    });
  }

  /** The match stands still, or crawls, until these players' inputs come (null: it runs). `all`: not a word comes from any other player, of two or more, so it is likely our own link. */
  waitingFor(): { names: string[]; all: boolean } | null {
    const s = this.session, h = this.holdup;
    if (!s || this.state !== 'playing' || this.fetching || !h.since || h.last - h.since < HOLDUP_MS) return null;
    const seats = h.seats.filter((p) => s.goneSeats()[p]?.until !== Infinity);
    if (!seats.length) return null;
    const others = Array.from({ length: this.players }, (_, p) => p).filter((p) => p !== this.seat && s.goneSeats()[p]?.until !== Infinity);
    return { names: seats.map((p) => this.who(p)), all: others.length > 1 && others.every((p) => seats.includes(p) && this.now - this.heard[p] > UNHEARD_MS) };
  }

  /** Only the room's host may start without someone, once its own page has loaded. */
  private get canSkip(): boolean { return !!this.lobbyRoom?.isHost && this.readySeats.has(this.seat); }

  /** This page has loaded the match's room and can play. */
  ready(): void { if (this.heldNow) { this.readySeats.add(this.seat); this.release(); } }

  /** Start without the pages still loading: their seats empty, and they can take them back. */
  skipLoading(): void {
    if (!this.heldNow || !this.canSkip) return;
    for (let p = 0; p < this.players; p++) if (!this.readySeats.has(p) && !this.session!.isOut(p)) this.lose(p);
    this.release();
  }

  private release(): void {
    const s = this.session;
    if (!this.heldNow || !s) return;
    for (let p = 0; p < this.players; p++) if (!this.readySeats.has(p) && !s.isOut(p)) return;
    this.heldNow = false;
    for (let p = 0; p < this.players; p++) if (!s.isOut(p)) this.played.add(p);
    this.readyUntil = this.now + READY_MS;
    this.heard = [];
    this.lastReady = 0;
  }

  /** A seat's player, by name when they came through the lobby. */
  who(p: number): string { return this.lobbyRoom?.nameOf(this.joinedPlayers[p] ?? '') || `Player ${p + 1}`; }

  // ---- lobby ----

  host(): void {
    if (this.state !== 'off') return;
    this.match = this.newMatch();
    this.state = 'hosting';
    this.joinedPlayers = [this.bus.self];
    const announce = () => {
      if (this.state !== 'hosting') return;
      this.bus.emit('lobby', { t: 'host', match: this.match, name: `Wizard ${this.bus.self.slice(0, 4)}`, version: NET_VERSION, build: SIM_BUILD, maps: CONTENT_HASH, tuning: tuningHash(), room: this.room, players: this.joinedPlayers } satisfies HostMsg);
    };
    announce();
    this.hostTimer = window.setInterval(announce, 1500);
    this.render();
  }

  join(match: string): void {
    const h = this.open.get(match);
    if (!h || this.state !== 'off') return;
    if (h.version !== NET_VERSION || h.build !== SIM_BUILD) { this.message = `That host runs a different version of the game (build ${h.build ?? 'older'}, yours ${SIM_BUILD}): you would drift apart at the first step. Both players need the same build.`; this.render(); return; }
    if (h.maps !== CONTENT_HASH) { this.message = 'That host has different maps (another version of the game).'; this.render(); return; }
    if (h.rejoin) { this.askRejoin(match, h.from); return; }
    this.match = match; this.state = 'joining';
    this.bus.emit('lobby', { t: 'join', match, version: NET_VERSION, build: SIM_BUILD, maps: CONTENT_HASH, tuning: tuningHash() } satisfies JoinMsg);
    this.render();
  }

  /** The host starts the match for everyone who joined. */
  start(): void {
    if (this.state !== 'hosting') return;
    clearInterval(this.hostTimer);
    dropTrial(); // (picked alone: in the match whoever leads picks anew)
    const msg: StartMsg = { t: 'start', match: this.match, seed: (Date.now() & 0x7fffffff) >>> 0, room: this.room, checkpoint: this.checkpoint, party: this.party, cheats: cheatsOf(this.world), delay: NET_DELAY, players: this.joinedPlayers, tuning: overrides(), journey: this.callsIt(!!this.party?.road) };
    this.sayStart(msg);
    this.startMsg = msg;
    this.begin(msg);
  }

  /** The room can drop a moment: say the start a few times (pump() goes on with it). */
  private sayStart(msg: StartMsg): void {
    this.bus.emit('lobby', msg);
    if (!this.holdStarts) for (const ms of [250, 600, 1200]) setTimeout(() => this.bus.emit('lobby', msg), ms);
  }

  leave(): void {
    this.beginSeq++; this.beginning = '';
    this.sayBye();
    this.restoreOwnTuning();
    clearInterval(this.hostTimer);
    this.state = 'off'; this.session = null; this.match = ''; this.startMsg = null; this.rejoin = null; this.transport = null; this.reports.clear();
    this.message = 'Left the match.';
    this.awaiting = false; this.heldNow = false;
    this.render();
    this.onLeft();
  }

  // ---- scenarios ----

  /** The scenario's room this page plays (or would host). */
  get roomName(): string { return this.room; }
  /** The checkpoint the match started from (none: the room's beginning). */
  get checkpointName(): string | undefined { return this.checkpoint; }

  /** Is this page the one that decides for the match: the lobby's host, or the coordinator (lowest live seat) in a match? */
  get isHost(): boolean {
    if (this.state === 'hosting') return true;
    return this.state === 'playing' && !!this.session && this.coordinator() === this.seat;
  }

  /** Out of a match (alone, or hosting a lobby that hasn't started): the room this page announces and will start. */
  setRoom(room: string, checkpoint?: string, party?: PartyState): void {
    if (this.state === 'playing') return;
    this.room = room; this.checkpoint = checkpoint; this.party = party; this.reached = null;
    this.render();
  }

  /**
   * The host moves the whole match to another scenario: a new match with everyone still playing
   * (in their seat order), which their pages follow by themselves (the start names this match as
   * `prev`). Returns false when this page can't (not in a match, or not the host).
   */
  switchRoom(room: string, checkpoint?: string, party?: PartyState): boolean {
    const s = this.session;
    if (this.state !== 'playing' || !s || !this.isHost) return false;
    const players = this.joinedPlayers.filter((_, p) => p === this.seat || !s.isOut(p));
    for (const m of this.lobbyRoom?.members ?? []) if (players.length < MAX_SEATS && !players.includes(m.id)) players.push(m.id);
    const cheats = this.cheatsBySeat(), { from, stay } = this.seatsNext();
    if (party?.road) party = { ...party, road: onwardSeats(party.road, from.map((p, i) => (i < stay ? p : -1))) };
    const prev = this.match, tuned = this.tuningIn(room);
    this.room = room; this.checkpoint = checkpoint; this.party = party;
    this.match = this.newMatch();
    const msg: StartMsg = { t: 'start', match: this.match, seed: (Date.now() & 0x7fffffff) >>> 0, room, checkpoint, party, cheats, delay: NET_DELAY, players, ...tuned, prev, journey: this.callsIt(!!party?.road) };
    this.sayStart(msg);
    this.startMsg = msg; this.startSent = 0;
    this.reports.clear(); this.rejoin = null;
    this.begin(msg);
    this.message = `Moved the match to ${scenarioOfRoom(room).name}.`;
    return true;
  }

  /** Whoever leads picks the rules for the next match they begin in the fights' rooms; until they do, those go on that are on. */
  pickRules(t: Trial): void { this.rules = t; }
  /** The tuning of the next match, in `room`: under the rules picked for the fights, and elsewhere without them. */
  private tuningIn(room: string): { tuning: Record<string, number>; own?: Record<string, number> } {
    const map = this.tuning, t = this.rules, [first] = this.tunes;
    const own = !first?.own ? map : this.tunes.length > 1 && !Object.keys(map).length ? {} : ownAfter(first.own, first.map, map);
    if (!FIGHT_ROOMS.includes(roomOf(room))) return { tuning: own };
    return t ? { tuning: ruledBy(own, t), own } : { tuning: map, own: first?.own && own };
  }

  /** The cheats on now, for the next match's seats: they follow their players, who close up over the seats of any who left. */
  private cheatsBySeat(): CheatState | undefined {
    const c = cheatsOf(this.world);
    if (!c) return undefined;
    const { from } = this.seatsNext();
    return { flags: from.map((p) => c.flags[p]), runes: from.flatMap((p) => c.runes.slice(p * N_EL, (p + 1) * N_EL)) };
  }
  /** Which of today's seats each of the next match's takes after, and how many of them are the same players. */
  private seatsNext(): { from: number[]; stay: number } {
    const s = this.session!;
    // 0: stays; 1: a seat nobody has had (a newcomer gets what was given to everyone); 2: left
    const rank = (p: number): number => (p >= this.players ? 1 : p === this.seat || !s.isOut(p) ? 0 : 2);
    const from = Array.from({ length: MAX_SEATS }, (_, p) => p).sort((p, q) => rank(p) - rank(q) || p - q);
    return { from, stay: from.filter((p) => rank(p) === 0).length };
  }

  /** Is anybody else in the match now? */
  get company(): boolean { const s = this.session; return !!s && Array.from({ length: this.players }, (_, p) => p).some((p) => p !== this.seat && !s.isGone(s.tick, p)); }

  // ---- for the Esc menu (menu.ts): the same lobby as the panel, as data ----

  /** What the menu shows: how we're connected, the room code, the open matches and who is in ours. */
  lobbyView(): LobbyView {
    const rtc = this.bus.kind === 'webrtc' ? (this.bus as RtcBus) : null;
    const s = this.session;
    const now = Date.now();
    const matches = [...this.open.values()].filter((h) => now - h.seen <= 5000 && !(h.match === this.match && this.state === 'hosting'))
      .map((h) => ({ match: h.match, name: String(h.name), players: Array.isArray(h.players) ? h.players.length : 0, room: String(h.room), rejoin: !!h.rejoin }));
    const seats = s
      ? Array.from({ length: this.players }, (_, p) => ({ seat: p, name: this.lobbyRoom ? this.who(p) : '', status: (p === this.seat ? 'you' : s.isGone(s.tick, p) ? 'gone' : s.isOut(p) ? 'quiet' : 'here') as SeatStatus }))
      : this.state === 'hosting' || this.state === 'joining'
        ? this.joinedPlayers.map((peer, p) => ({ seat: p, name: this.lobbyRoom ? this.who(p) : '', status: (peer === this.bus.self ? 'you' : 'here') as SeatStatus }))
        : [];
    return {
      kind: this.bus.kind, state: this.state, code: this.lobbyRoom?.code ?? '', connected: rtc ? rtc.peerCount() : 0,
      waiting: s ? (this.lobbyRoom?.members ?? []).filter((m) => !this.joinedPlayers.includes(m.id)).map((m) => m.name || 'A wizard') : [],
      matches, seats, seat: this.seat, isHost: this.isHost, rejoining: !!this.rejoin, rtt: Math.round(this.rtt), message: this.message,
    };
  }

  private sayBye(): void {
    if (this.session) this.bus.emit('nc', { t: 'bye', m: this.match, f: this.seat } satisfies Control);
  }

  private lobby(m: LobbyMsg, from: string): void {
    if (this.lobbyRoom && !this.lobbyRoom.members.some((x) => x.id === from)) return; // a page the room turned away is still connected
    if (m.t === 'host') {
      if (m.match === this.match && this.state === 'playing') return; // our own match's rejoin call
      this.open.set(m.match, { ...m, seen: Date.now(), from });
      // A joiner waiting on this host sees itself in the list once accepted.
      if (this.state === 'joining' && m.match === this.match && Array.isArray(m.players)) this.joinedPlayers = m.players.slice(0, 4);
      if (this.awaiting && m.rejoin && this.state === 'joining' && m.version === NET_VERSION && m.build === SIM_BUILD && m.maps === CONTENT_HASH) {
        this.awaiting = false;
        this.askRejoin(m.match, from);
      } else if (m.rejoin && this.rejoin?.match === m.match && !this.rejoin.answered) {
        const r = this.rejoin, t = performance.now();
        if (from === r.to) r.toSeen = t;
        else if (t - r.toSeen > ASK_OTHER_MS) { r.to = from; r.toSeen = t; }
      }
      this.render();
    } else if (m.t === 'join' && this.state === 'hosting' && m.match === this.match) {
      if (m.version !== NET_VERSION || m.build !== SIM_BUILD || m.maps !== CONTENT_HASH || this.joinedPlayers.length >= 4 || this.joinedPlayers.includes(from)) return;
      this.joinedPlayers.push(from);
      this.render();
    } else if (m.t === 'start' && m.match === this.droppedFrom) { // a late copy: we get back into that match by our seat, not from its first tick
    } else if (m.t === 'start' && this.lobbyRoom && this.state === 'joining' && m.players.includes(this.bus.self)) {
      this.awaiting = false; this.rejoin = null; this.match = m.match;
      this.begin(m);
    } else if (m.t === 'start' && this.state === 'joining' && m.match === this.match && Array.isArray(m.players) && m.players.includes(this.bus.self)) {
      this.begin(m);
    } else if (m.t === 'start' && this.state === 'playing' && m.prev && m.prev === this.match && Array.isArray(m.players) && m.players.includes(this.bus.self)) {
      // The host moved the match to another scenario: follow it into the new one.
      this.match = m.match; this.reports.clear(); this.rejoin = null;
      this.begin(m);
      this.message = `The host moved the match to ${scenarioOfRoom(m.room).name}.`;
    }
  }

  private newTransport(match: string): SeatTransport {
    return busTransport(this.bus, match, this.link, (f, e) => {
        if (!this.session || this.sinceOf(f) !== e) return; // from the world it gave up: not a sign of life in this one
        if (this.heard[f] !== undefined) this.heard[f] = Math.max(this.heard[f], this.now);
        const a = this.admitted.get(f);
        if (a?.at === e) a.used = true;
      },
      (t) => t === this.transport || t === this.rejoin?.transport,
      (p) => this.sinceOf(p));
  }

  /** The tick seat p plays from, as we have it (0, or where it rejoined); -1 while it is empty. */
  private sinceOf(p: number): number {
    const until = this.session?.goneSeats()[p]?.until ?? 0;
    return until === Infinity ? -1 : until;
  }
  private get me(): Sender { return { f: this.seat, e: this.seatFrom }; }
  /** Is the sender playing with us, and speaking since it last came in? */
  private withUs(m: Sender): boolean { return !this.session!.isOut(m.f) && this.sinceOf(m.f) === m.e; }

  /** Following the match to a room whose layout is on its way: the session is still the last match's, and has no say in the new one. */
  private get fetching(): boolean { return this.beginning !== '' && this.beginning === this.match; }

  private begin(m: StartMsg): void {
    const seq = ++this.beginSeq; // a later begin, or leaving, cancels one still waiting for its layout
    // the room's layout is its own chunk: a first visit waits for it, then the match starts as usual
    if (!roomLoaded(roomOf(m.room))) {
      if (this.beginning === m.match) { this.beginSeq--; return; } // the start message repeats while the layout is on its way
      this.beginning = m.match;
      void loadRoom(roomOf(m.room)).then(
        () => { if (seq === this.beginSeq) { this.beginning = ''; this.beginNow(m); } },
        () => { if (seq === this.beginSeq) { this.beginning = ''; this.message = 'That room could not be loaded.'; this.render(); } },
      );
      return;
    }
    this.beginNow(m);
  }

  private beginNow(m: StartMsg): void {
    // The host's tuning, before the world is made (spawn-time numbers read it).
    dropTrial();
    this.tunes = [{ n: 0, at: 0, map: m.tuning ?? {}, own: m.own }]; this.tuneOn = -1; this.rules = null;
    this.applyTuning(0);
    this.seat = m.players.indexOf(this.bus.self);
    this.players = m.players.length;
    // The match plays the host's room (a joiner's own page may have been elsewhere): a rejoin's welcome must name it.
    this.room = m.room; this.checkpoint = m.checkpoint; this.party = m.party; this.journey = m.journey ?? { name: '' };
    this.joinedPlayers = m.players.slice();
    // A fresh world, put into the one everything already holds (a copy; or, from or to Survive, its pools swapped in).
    replaceWorld(this.world, createWorld(m.seed, this.players, { room: roomOf(m.room), checkpoint: m.checkpoint, party: m.party, cheats: m.cheats }));
    const seats = m.players.map((_, i) => i);
    this.transport = this.newTransport(m.match);
    this.transport.self = this.seat;
    this.session = new RollbackSession(this.world, this.transport, seats, m.delay, false, ROLLBACK_WINDOW, ROLLBACK_FAR);
    this.session.quiet = () => quiet(this.world);
    this.session.delay = this.inputDelay;
    this.session.aimPrediction = this.aimPrediction;
    this.session.clock = () => performance.now();
    this.seatFrom = 0; this.reached = null; this.place = this.stood = null; this.made = null;
    if (this.holdStarts) this.startMsg = m;
    this.heldNow = this.holdStarts; this.heldMs = 0; this.heldDrops = []; this.readySeats.clear(); this.played.clear(); this.readyUntil = Infinity;
    this.playing(`Playing as seat ${this.seat + 1} of ${this.players}. ${this.seat === 0 ? 'Your tuning changes go to everyone.' : 'The host sets the tuning.'}`);
  }

  private playing(message: string): void {
    this.state = 'playing';
    this.heard = []; this.moved = { tick: -1, at: 0 }; this.holdup = { since: 0, last: 0, seats: [] }; this.saidSide = ''; this.others.by.clear(); this.admitted.clear(); this.backBy.clear();
    this.message = message;
    // Hand the keyboard back to the game: focus left on a panel button would swallow every key.
    if (document.activeElement && this.el.contains?.(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.onStart();
    this.render();
  }

  /** How the match this page is in began, for the match log (match-log.ts). `tunes` is the live schedule. */
  get began(): { match: string; seat: number; players: number; room: string; checkpoint?: string; party?: PartyState; tunes: readonly TuneAt[] } {
    return { match: this.match, seat: this.seat, players: this.players, room: roomOf(this.room), checkpoint: this.checkpoint, party: this.party, tunes: this.tunes };
  }

  // ---- drop-out and rejoin ----

  /** The lowest seat still playing (from this page's view) speaks for everyone. */
  private coordinator(): number {
    const s = this.session!;
    // Held: a page still loading can't answer for anyone, so the lowest seat that has loaded does.
    if (this.heldNow) for (let p = 0; p < this.players; p++) if (this.readySeats.has(p) && !s.isOut(p)) return p;
    for (let p = 0; p < this.players; p++) if (!s.isOut(p)) return p;
    return this.seat;
  }

  /** Stop listening to a quiet seat and report what we hold of it. */
  private lose(p: number): void {
    if (this.fetching) return;
    const s = this.session!;
    if (!this.reports.has(p)) this.reports.set(p, { first: this.now, by: new Map() });
    s.mute(p);
    this.report(p);
  }

  private report(p: number): void {
    const s = this.session!;
    const have = s.heldFrom(p);
    const tail = toB64(s.inputsOf(p, Math.max(0, have - TAIL), have));
    this.reports.get(p)!.by.set(this.seat, { have, tail });
    this.bus.emit('nc', { t: 'lost', m: this.match, ...this.me, seat: p, have, tail } satisfies Control);
  }

  private async control(m: Control): Promise<void> {
    if (m.m !== this.match && !(m.t === 'welcome' && this.rejoin?.match === m.m)) return;
    const s = this.session;
    if (m.t === 'welcome') { if (m.to === this.bus.self && this.rejoin) await this.welcomed(m); return; }
    if (!s || this.state !== 'playing' || this.fetching) return;
    // Seats beyond this match's, and inputs that don't decode, are a stranger's (peer-msg.ts checked only the shape).
    if (('f' in m && m.f >= this.players) || ('seat' in m && m.seat >= this.players)) return;
    if ((m.t === 'lost' || m.t === 'drop') && !inputsFit(fromB64(m.tail), this.players)) return;
    if (m.t === 'ready') {
      for (const d of this.heldDrops) this.bus.emit('nc', d);
      this.readySeats.add(m.f); this.release();
      return;
    }
    if (m.t === 'bye' && m.f !== this.seat && !s.isOut(m.f)) this.lose(m.f);
    else if (m.t === 'lost' && m.seat !== this.seat) {
      if (!this.withUs(m)) return; // the other side of a split speaks for itself only
      if (!s.isOut(m.seat)) this.lose(m.seat); // someone else noticed first: agree
      this.reports.get(m.seat)?.by.set(m.f, { have: m.have, tail: m.tail });
    } else if (m.t === 'drop') {
      if (!m.side.live.includes(this.seat)) { this.apart(m); return; }
      // Ours to follow only from a page that plays with us, and once: not already applied, nor from before the seat was given back.
      const g = s.goneSeats()[m.seat];
      if (!this.withUs(m) || m.seat === this.seat) return;
      if (g?.until === Infinity && m.end > g.from) { this.dropped(); return; } // it was back and left again, and we never heard
      if (m.end < (g?.until ?? 0)) return;
      if (!s.canChange(m.end)) { this.dropped(); return; } // we played on past it: their world is the match's
      if (!this.agreed(m)) { this.dropped(); return; }
      if (this.heldNow) this.heldDrops.push(m);
      s.dropSeat(m.seat, m.end, fromB64(m.tail));
      this.reports.delete(m.seat);
      this.release();
      this.message = `${this.who(m.seat)} disconnected. Their seat is kept for them.`;
    } else if (m.t === 'side') {
      if (!m.side.live.includes(this.seat)) this.apart(m);
    } else if (m.t === 'resume') {
      if (!this.withUs(m)) return;
      // (it is sent three times: a later copy would throw away the inputs the seat has sent since, which it won't send again)
      if (m.seat === this.seat || s.goneSeats()[m.seat]?.until === m.at) return;
      if (!s.canChange(m.at) || !s.leftAt(m.seat, m.left)) { this.dropped(); return; }
      this.heldDrops = this.heldDrops.filter((d) => d.seat !== m.seat);
      s.resumeSeat(m.seat, m.at, m.since);
      this.backBy.set(m.seat, m.f);
      this.joinedPlayers[m.seat] = m.peer;
      this.played.add(m.seat); // (a page asks for a seat once it has loaded)
      this.heard[m.seat] = this.now + 3000; // the newcomer needs a moment to load
      this.message = `${this.who(m.seat)} rejoined.`;
    } else if (m.t === 'tune') {
      this.addTune({ n: m.n, at: m.at, map: m.map });
    } else if (m.t === 'made') {
      if (this.withUs(m)) this.takeMade(m.made);
    } else if (m.t === 'rated') {
      const key = JSON.stringify(m.rating);
      if (!this.withUs(m) || this.ratingsHeard.has(key)) return;
      if (this.ratingsHeard.size > 100) this.ratingsHeard.clear();
      this.ratingsHeard.add(key);
      this.onRated(m.rating, m.f);
    } else if (m.t === 'rejoin') {
      if (m.to !== this.bus.self || this.coordinator() !== this.seat || m.version !== NET_VERSION || m.build !== SIM_BUILD || m.maps !== CONTENT_HASH) return;
      await this.admit(m.peer, m.n);
    }
  }

  /**
   * The coordinator itself is dropped, so the page that says so coordinates from now on, and the seats it has empty are the
   * empty ones: the old one may have told only some of us otherwise, as its links went one by one. False: our past can't be made the same.
   */
  private agreed(m: Control & { t: 'drop' }): boolean {
    const s = this.session!, gone = s.goneSeats();
    if (m.seat > m.f) return true;
    return m.empty.every((left, p) => {
      if (p === m.seat || p === this.seat || p >= this.players) return true;
      const here = gone[p]?.until === Infinity ? gone[p].from : -1;
      if (here === left) return true;
      // (it gave the seat back itself after this left it: the return is the later word)
      return here < 0 && ((gone[p]?.from === left && this.backBy.get(p) === m.f) || s.leftAt(p, left));
    });
  }

  /** The seats this page still plays with, its own included, and how far its world is. */
  private side(): Side {
    const s = this.session!;
    return { live: Array.from({ length: this.players }, (_, p) => p).filter((p) => !s.isOut(p)), tick: s.tick };
  }

  /** A page of our match says it plays without us: kept, the newest of each page, and judged in a moment (judge). */
  private apart(m: Sender & { side: Side }): void {
    if (this.heldNow) { this.dropped(); return; }
    if (m.side.tick < this.seatFrom || m.side.live.some((p) => p >= this.players)) return; // from before we came back
    const was = this.others.by.get(m.f);
    if (!this.others.by.size) this.others.since = this.now;
    if (!was || m.e > was.e || (m.e === was.e && m.side.tick >= was.side.tick)) this.others.by.set(m.f, { f: m.f, e: m.e, side: m.side });
  }

  private judge(now: number): void {
    if (!this.others.by.size || now - this.others.since < JUDGE_MS) return;
    const said = [...this.others.by.values()];
    this.others.by.clear();
    for (const m of said) {
      // Old news: from before the sender came back, or about a seat just given back.
      if (!this.session!.isOut(m.f) && this.sinceOf(m.f) !== m.e) continue;
      if (m.side.live.some((p) => (this.heard[p] ?? 0) > now)) continue;
      this.split(m.side.live);
      if (this.state !== 'playing') return;
    }
  }

  /**
   * The pages of `theirs` go on without us, on a world of their own: one side must step down and rejoin the other. The
   * larger goes on; of two as large, a side that never noticed the split gives way, then the one without the lowest
   * seat. Each page judges alone, so the order must never let both sides step down.
   */
  private split(theirs: number[]): void {
    const s = this.session!;
    const ours = this.side().live.filter((p) => !theirs.includes(p));
    const stay = ours.length !== theirs.length ? ours.length > theirs.length
      : theirs.every((p) => s.isOut(p)) && Math.min(...ours) < Math.min(...theirs);
    if (!stay) { this.dropped(); return; }
    for (const p of theirs) if (!s.isOut(p)) this.lose(p); // so they hear from us that we go on without them
  }

  /** Coordinator: decide a drop once everyone still playing has reported, or after DECIDE_MS. */
  private decide(now: number): void {
    const s = this.session!;
    if (this.coordinator() !== this.seat) return;
    for (const [p, r] of this.reports) {
      const live = Array.from({ length: this.players }, (_, q) => q).filter((q) => q !== p && !s.isOut(q));
      if (!live.every((q) => r.by.has(q)) && now - r.first < DECIDE_MS) continue;
      let best = { have: -1, tail: '' };
      for (const x of r.by.values()) if (x.have > best.have) best = x;
      const msg = { t: 'drop', m: this.match, ...this.me, seat: p, end: best.have, tail: best.tail, side: this.side(), empty: s.goneSeats().map((g) => (g?.until === Infinity ? g.from : -1)) } satisfies Control;
      for (const ms of [0, 300, 800]) setTimeout(() => { if (this.session === s) this.bus.emit('nc', msg); }, ms); // (not once we've stepped down)
      if (this.heldNow) this.heldDrops.push(msg);
      s.dropSeat(p, best.have, fromB64(best.tail));
      this.reports.delete(p);
      this.release();
      this.message = `${this.who(p)} disconnected. Their seat is kept for them.`;
    }
  }

  /** We were dropped (our link went quiet too long): back to the lobby, where Rejoin waits. */
  private dropped(): void {
    const b = this.world.bodies, me = this.seat;
    // (dropped again before the match played our first input: that place still stands)
    const at = this.place && tickOf(this.world) <= this.seatFrom ? this.place : keepsGround(this.world, me) ? { x: b.x[me], y: b.y[me] } : null;
    this.stood = at && !this.heldNow ? { match: this.match, room: this.room, x: at.x, y: at.y } : null;
    this.place = null;
    clearInterval(this.hostTimer);
    const checkpoint = this.world.mode.reached?.(this.world);
    if (checkpoint) this.reached = { room: this.room, checkpoint, party: partyOf(this.world) };
    this.restoreOwnTuning();
    this.state = 'off'; this.session = null; this.transport = null; this.reports.clear();
    this.message = 'Your connection dropped and the match went on without you. Rejoin it below.';
    this.droppedFrom = this.match;
    this.match = ''; this.heldNow = false;
    if (this.lobbyRoom) { this.message = 'Your connection dropped. Getting your seat back…'; this.awaitStart(); }
    this.render();
  }

  /** Ask the match's coordinator for an empty seat (repeated until it answers). */
  private askRejoin(match: string, to: string): void {
    this.rejoin = { match, transport: this.newTransport(match), to, toSeen: performance.now(), n: ++this.tries, asked: 0, since: performance.now() };
    this.state = 'joining';
    this.message = 'Rejoining…';
    this.sendRejoin();
    this.render();
  }

  private sendRejoin(): void {
    if (!this.rejoin) return;
    this.rejoin.asked = performance.now();
    this.bus.emit('nc', { t: 'rejoin', m: this.rejoin.match, peer: this.bus.self, to: this.rejoin.to, n: this.rejoin.n, version: NET_VERSION, build: SIM_BUILD, maps: CONTENT_HASH, tuning: tuningHash() } satisfies Control);
  }

  /** Coordinator: give a newcomer the first empty seat, from a little ahead of now. */
  private async admit(peer: string, n: number): Promise<void> {
    const s = this.session!;
    if (this.heldNow) return; // not begun yet: the request repeats
    const gone = s.goneSeats();
    let seat = this.joinedPlayers.indexOf(peer);
    const back = this.admitted.get(seat);
    if (back && gone[seat]?.until === back.at) {
      // The same try again, its welcome lost or still on the way: a second seat time would leave its page and ours apart.
      if (n <= back.n) { if (n === back.n && back.welcome && !back.used) this.bus.emit('nc', back.welcome); }
      // A new try: it came in and stepped down since. Empty the seat first; it asks again.
      else if (!s.isOut(seat)) this.lose(seat);
      return;
    }
    // Its own seat isn't empty yet: it left before we noticed. Empty it, and it asks again; another player's empty seat isn't for it.
    if (seat >= 0 && seat !== this.seat && gone[seat]?.until !== Infinity) { if (!s.isOut(seat)) this.lose(seat); return; }
    if (seat < 0) seat = gone.findIndex((g) => g?.until === Infinity);
    if (seat < 0) return;
    const at = s.tick + RESUME_AHEAD, left = gone[seat]!.from;
    s.resumeSeat(seat, at, s.tick);
    const h: Handover = s.handover();
    s.resumeSeat(seat, at, h.tick);
    this.heldDrops = this.heldDrops.filter((d) => d.seat !== seat);
    this.joinedPlayers[seat] = peer;
    this.played.add(seat);
    this.heard[seat] = this.now + 3000;
    const entry: { at: number; n: number; welcome: Welcome | null; used: boolean } = { at, n, welcome: null, used: false };
    this.admitted.set(seat, entry);
    const resume = { t: 'resume', m: this.match, ...this.me, seat, at, since: h.tick, left, peer } satisfies Control;
    for (const ms of [0, 300, 800]) setTimeout(() => this.bus.emit('nc', resume), ms);
    const snap = await packSnap(h.snap);
    if (this.session !== s) return; // left (or moved the match) while the snapshot packed: that match isn't ours to hand out
    const welcome: Welcome = {
      t: 'welcome', m: this.match, to: peer, seat, at, players: this.joinedPlayers.slice(), room: this.room, delay: NET_DELAY,
      tick: h.tick, snap, inputs: toB64(h.inputs), gone: h.gone, tunes: this.tunes, journey: this.journey, checkpoint: this.checkpoint, ...(this.made ? { made: this.made } : {}),
    };
    entry.welcome = welcome;
    this.bus.emit('nc', welcome);
    this.message = `${this.who(seat)} is rejoining.`;
  }

  /** Newcomer: the coordinator's handover arrived; start inside the match. */
  private async welcomed(m: Welcome): Promise<void> {
    const r = this.rejoin!;
    r.answered = true;
    // A welcome that doesn't unpack, or doesn't fit the room's world, is ignored: the rejoin request keeps repeating.
    const snap = await unpackSnap(m.snap).catch(() => null);
    // Cancelled (Leave), or another welcome already taken, while the snapshot unpacked: stay out of the match.
    if (!snap) { r.answered = false; return; }
    if (this.rejoin !== r || this.state !== 'joining') return;
    const inputs = fromB64(m.inputs);
    // A layout that doesn't come (a dealt land, on a poor line) is asked for again with the next welcome.
    if (!await loadRoom(roomOf(m.room)).then(() => true, () => false)) { r.answered = false; this.message = 'That room could not be loaded. Trying again.'; this.render(); return; }
    if (this.rejoin !== r || this.state !== 'joining') return;
    // (made under the tuning it was made with for the others)
    dropTrial();
    this.tunes = m.tunes.slice(); this.tuneOn = -1; this.rules = null; this.applyTuning(0);
    const fresh = createWorld(0, m.players.length, { room: roomOf(m.room), checkpoint: m.checkpoint }); // the snapshot's layout
    if (!snapFits(snap, snapshot(fresh)) || !inputsFit(inputs, m.players.length)) { this.restoreOwnTuning(); r.answered = false; return; }
    this.rejoin = null;
    this.match = m.m; this.seat = m.seat; this.players = m.players.length; this.joinedPlayers = m.players.slice();
    this.room = m.room; this.checkpoint = m.checkpoint; this.journey = m.journey ?? { name: '' };
    const seats = m.players.map((_, i) => i);
    r.transport.self = m.seat; r.transport.since = m.at;
    this.transport = r.transport;
    replaceWorld(this.world, fresh);
    this.made = null;
    this.session = new RollbackSession(this.world, r.transport, seats, m.delay, false, ROLLBACK_WINDOW, ROLLBACK_FAR);
    this.session.quiet = () => quiet(this.world);
    this.session.startMidway({ tick: m.tick, snap, inputs, gone: m.gone }, m.at);
    this.seatFrom = m.at; this.reached = null;
    this.place = this.stood?.match === m.m && this.stood.room === m.room ? { x: this.stood.x, y: this.stood.y, asked: false } : null;
    this.stood = null;
    this.played = new Set(seats.filter((p) => !this.session!.isOut(p)));
    this.applyTuning(m.tick);
    this.session.delay = this.inputDelay;
    this.session.aimPrediction = this.aimPrediction;
    this.session.clock = () => performance.now();
    if (m.made) this.takeMade(m.made);
    this.playing(`Rejoined as seat ${this.seat + 1} of ${this.players}.`);
  }

  /** Our next input, asking for the place we had walked to when it is the first since we came back. The match decides (sim quiet.ts comeBack). */
  withPlace(input: PlayerInput): PlayerInput {
    const p = this.place, s = this.session;
    if (!p || p.asked || !s) return input;
    p.asked = true;
    const b = this.world.bodies;
    if (Math.max(Math.abs(p.x - b.x[this.seat]), Math.abs(p.y - b.y[this.seat])) > PLACE_REACH) return input;
    return cheatInput(this.world, this.seat, input, { do: 'back', who: this.seat, x: p.x, y: p.y });
  }

  /** Just back: where our wizard will stand if the match agrees. The view waits there, so it needn't slide over from where they were left. */
  get returnsTo(): { x: number; y: number } | null { return this.place && tickOf(this.world) <= this.seatFrom ? this.place : null; }

  /** Send the others our inputs: at once when they changed, else ~30 times a second. why: code/2026-12-28-a-changed-input-goes-out-at-once */
  flush(now: number): void {
    if (!this.session || this.heldNow || (now - this.lastFlush < FLUSH_MS && !(this.session.news && this.bus.kind !== 'room'))) return;
    this.session.flush(); this.lastFlush = now;
  }

  /**
   * Call every frame while playing: read packets, send ours (flush), ping once a second. A loop that samples
   * this frame's inputs after it passes `send` false and calls flush() once they're in: on a slow page a frame is a long wait.
   */
  pump(now: number, send = true): void {
    this.now = now;
    const s = this.session;
    if (!s || this.fetching) return;
    for (let p = 0; p < this.players; p++) this.heard[p] ??= now;
    if (this.heldNow) this.heldMs += Math.min(100, now - (this.lastPump || now));
    if (this.lastPump && now - this.lastPump > STALL_MS) for (let p = 0; p < this.players; p++) this.heard[p] = Math.max(this.heard[p], now);
    if (s.tick !== this.moved.tick || this.heldNow || now - this.lastPump > STALL_MS) this.moved = { tick: s.tick, at: now };
    this.lastPump = now;
    // The lowest seat of all is always its own coordinator, so somebody always stays.
    if (now - this.moved.at > STUCK_MS && this.coordinator() !== this.seat) { this.dropped(); return; }
    s.poll();
    const slow = s.holdingUp();
    if (slow.length) this.holdup = { since: this.holdup.since || now, last: now, seats: slow };
    else if (now - this.holdup.last > HOLDUP_LINGER_MS) this.holdup.since = 0;
    if (this.readySeats.has(this.seat) && now < this.readyUntil && now - this.lastReady > 300) { this.lastReady = now; this.bus.emit('nc', { t: 'ready', m: this.match, f: this.seat } satisfies Control); }
    if (send) this.flush(now);
    // The host repeats the start for ~10 s, in case a joiner missed it (it starts a joiner still waiting, nobody else).
    // A held match says it until it begins (its coordinator does: the page that made it may be gone), and not after: a page it began without must come in by an empty seat, mid-match.
    if (this.startMsg && now - this.startSent >= 1000 && (this.holdStarts ? this.heldNow && this.coordinator() === this.seat : s.tick < 600)) { this.bus.emit('lobby', this.startMsg); this.startSent = now; }
    if (now - this.lastPing >= PING_MS) { this.link.pass(() => this.bus.emit('np', { m: this.match, t: 'ping', f: this.seat, at: now })); this.lastPing = now; }
    // Quiet seats: stop listening, report, and (coordinator) decide.
    for (let p = 0; p < this.players; p++) {
      const quiet = this.heldNow ? !this.readySeats.has(p) && this.heldMs > HELD_MS : now - this.heard[p] > SILENT_MS;
      if (p !== this.seat && !s.isOut(p) && quiet) this.lose(p);
    }
    if (this.reports.size && now - this.lastReport > 500) { this.lastReport = now; for (const p of this.reports.keys()) this.report(p); }
    this.decide(now);
    this.judge(now);
    if (this.session !== s) return;
    const side = this.side(), live = side.live.join();
    if (!this.heldNow && (live !== this.saidSide || (side.live.length < this.players && now - this.lastSide > 1500))) {
      this.lastSide = now; this.saidSide = live;
      this.bus.emit('nc', { t: 'side', m: this.match, ...this.me, side } satisfies Control);
    }
    // An empty seat: say so in the lobby, so a dropped player (or anyone) can take it. Not while the match is held: a page still loading must take the start, not the empty seat.
    if (!this.heldNow && this.coordinator() === this.seat && s.goneSeats().some((g) => g?.until === Infinity) && now - this.lastAnnounce > 1500) {
      this.lastAnnounce = now;
      this.bus.emit('lobby', { t: 'host', match: this.match, name: `Wizard ${this.bus.self.slice(0, 4)}`, version: NET_VERSION, build: SIM_BUILD, maps: CONTENT_HASH, tuning: tuningHash(), room: this.room, players: this.joinedPlayers, rejoin: true } satisfies HostMsg);
    }
    if (this.made?.by === this.seat && now - this.saidMade > MADE_MS) { this.saidMade = now; if (inLobby(this.world)) this.bus.emit('nc', { t: 'made', m: this.match, ...this.me, made: this.made } satisfies Control); }
    if (now - this.stat.at >= 1000) {
      this.stat.rewindsPerS = (s.replayed - this.stat.replayed) / ((now - this.stat.at) / 1000 || 1);
      this.stat.replayed = s.replayed; this.stat.at = now;
      const c = s.guesses.checked - this.stat.checked, x = s.guesses.wrong - this.stat.wrong;
      this.stat.wrongPct = c > 0 ? (x * 100) / c : 0;
      this.stat.checked = s.guesses.checked; this.stat.wrong = s.guesses.wrong;
    }
  }

  // ---- the game master's fights ----

  /** This page turns the lobby's great door to a made fight: every other page gets it, so that it can show it, and the host lead there. */
  sayMade(fight: string): void {
    if (!this.session || (this.made?.fight === fight && this.made.by === this.seat)) return;
    this.made = { n: (this.made?.n ?? 0) + 1, by: this.seat, fight };
    this.sayAgain(() => ({ t: 'made', m: this.match, ...this.me, made: this.made! }), this.made);
    this.saidMade = this.now;
  }
  /** `made`: said only as long as that is the fight the lobby has. */
  private sayAgain(msg: () => Control, made?: MadeSaid): void {
    const s = this.session;
    for (const ms of SAY_MS) setTimeout(() => { if (this.session && (!made || (this.session === s && this.made === made))) this.bus.emit('nc', msg()); }, ms);
  }
  private takeMade(made: MadeSaid): void {
    const had = this.made, fight = madeFight(made.fight);
    if (!fight || !inLobby(this.world) || (had && (made.n < had.n || (made.n === had.n && made.by <= had.by)))) return;
    this.made = made;
    const same = this.world.made && checkpointOf(this.world.made) === made.fight;
    this.world.made = fight;
    if (!same) this.onMade(fight);
  }
  /** This player rated a made fight: the game master may sit beside another's page. The next match may have begun by now, with the same players. */
  sayRated(rating: RatingSaid): void { if (this.session) this.sayAgain(() => ({ t: 'rated', m: this.match, ...this.me, rating })); }

  // ---- tuning, the host's ----

  /** Only the host's page changes the tuning in a match (and anyone's, out of one). */
  get canTune(): boolean { return !this.session || this.seat === 0; }

  /** All that is tuned in this match, with what is scheduled but not yet in force. */
  get tuning(): Record<string, number> { return this.tunes[this.tunes.length - 1]?.map ?? overrides(); }

  /** The host's panel changed the tuning to `map` (all of it): schedule it for everyone, a moment ahead. */
  proposeTuning(map: Record<string, number>): void {
    const s = this.session;
    if (!s || this.seat !== 0) return;
    const last = this.tunes[this.tunes.length - 1];
    const t: TuneAt = { n: (last?.n ?? 0) + 1, at: s.tick + s.delay + 30, map };
    this.addTune(t);
    const msg = { t: 'tune', m: this.match, ...t } satisfies Control;
    for (const ms of [0, 250, 700]) setTimeout(() => this.bus.emit('nc', msg), ms);
  }

  private addTune(t: TuneAt): void {
    if (this.tunes.some((x) => x.n === t.n)) return;
    this.tunes.push(t);
    this.tunes.sort((a, b) => a.at - b.at || a.n - b.n);
    // heard after its tick: those ticks ran with the old tuning, so run them again
    if (this.session && t.at < this.session.tick) this.session.rewindFrom(t.at);
  }

  /** Call before every sim step of the match, replays included: the tuning in force at that tick. */
  beforeTick(tick: number): void { this.applyTuning(tick); }

  private applyTuning(tick: number): void {
    let k = -1;
    for (let j = 0; j < this.tunes.length; j++) if (this.tunes[j].at <= tick) k = j;
    if (k === this.tuneOn || k < 0) return;
    this.tuneOn = k;
    replaceTuning(this.tunes[k].map);
    this.onTuning();
  }

  /** Out of the match: back to this page's own saved tuning. */
  private restoreOwnTuning(): void {
    if (!this.tunes.length) return;
    this.tunes = []; this.tuneOn = -1;
    replaceTuning({}); loadSaved();
    this.onTuning();
  }

  /** A measured round trip, smoothed. */
  private onRtt(ms: number): void {
    this.rttLast = ms; this.rttSamples++;
    this.rtt = this.rtt ? this.rtt * 0.8 + ms * 0.2 : ms;
  }

  /** The network as the match log samples it (match-log.ts), once a frame: the rewinds are handed over, so nobody else may ask. */
  sample(): NetNow | null {
    const s = this.session;
    if (!s) return null;
    const seats = Array.from({ length: this.players }, (_, p) => (s.isGone(s.tick, p) ? 'gone' : s.isOut(p) ? 'quiet' : 'here'));
    return { rtt: this.rtt, seats, replayed: s.replayed, waited: s.waitedTicks, lag: s.lag, desyncs: s.desyncs, rewinds: s.takeRewinds() };
  }

  /** The debug line's network part. */
  flags(): string {
    if (!this.session) return this.state === 'off' ? '' : `  net ${this.state}`;
    const s = this.session;
    return `  net seat ${this.seat + 1}/${this.players} rtt ${Math.round(this.rtt)}ms rollback replays ${s.replayed}t waited ${s.waitedTicks}t${this.link.active ? ` sim +${this.link.lag}ms` : ''}${s.desyncs.length ? `  DESYNC at tick ${s.desyncs[0].tick}` : ''}`;
  }

  // ---- Network test (a section of the tuning panel) ----

  /** Fills the tuning panel's Network test section: the pretend slow link, input delay and live numbers. */
  attachDebug(body: HTMLElement, view?: { catchUp: boolean; readonly caught: Readonly<{ missiles: number; channels: number; casts: number }> }): void {
    body.innerHTML = `
      <div class="tune-hint">Pretend this page is far away: lag, jitter and loss on its match traffic, both ways. Only this page changes, so set it on one window.</div>
      <div class="tune-line" data-presets></div>
      <div class="tune-row"><span class="tune-k" style="min-width:7em">Added lag</span><input type="range" min="0" max="500" step="10" data-k="lag"><span data-v="lag"></span></div>
      <div class="tune-row"><span class="tune-k" style="min-width:7em">Jitter</span><input type="range" min="0" max="200" step="5" data-k="jitter"><span data-v="jitter"></span></div>
      <div class="tune-row"><span class="tune-k" style="min-width:7em">Loss</span><input type="range" min="0" max="30" step="1" data-k="loss"><span data-v="loss"></span></div>
      <div class="tune-row" title="How far ahead your inputs are scheduled. Higher: fewer corrections of remote players, but your own actions start later."><span class="tune-k" style="min-width:7em">Input delay</span><input type="range" min="0" max="8" step="1" data-k="delay"><span data-v="delay"></span></div>
      <div class="tune-line" title="How the other players' aim is guessed until their input arrives. World: their cursor stays on the same spot of the floor (or a steady sweep carries on). Repeat: their last aim relative to their wizard (the old way). Compare the rewinds."><span class="tune-k" style="min-width:7em">Remote aim</span><button class="seg" data-aim="world">World point</button><button class="seg" data-aim="relative">Repeat last</button></div>
      <div class="tune-line" title="A remote spell that arrives late: play it from its first frame, fast-forwarded over 0.15 s (on), or let it pop in where it already is (off)."><span class="tune-k" style="min-width:7em">Late spells</span><button class="seg" data-catch="1">Catch up</button><button class="seg" data-catch="0">Pop in</button></div>
      <div class="tune-hint" data-stats></div>`;
    const modes = () => {
      body.querySelectorAll<HTMLElement>('[data-aim]').forEach((b) => b.classList.toggle('on', b.dataset.aim === this.aimPrediction));
      body.querySelectorAll<HTMLElement>('[data-catch]').forEach((b) => b.classList.toggle('on', (b.dataset.catch === '1') === (view?.catchUp ?? true)));
    };
    body.querySelectorAll<HTMLElement>('[data-aim]').forEach((b) => b.addEventListener('click', () => {
      this.aimPrediction = b.dataset.aim as AimPrediction;
      if (this.session) this.session.aimPrediction = this.aimPrediction;
      modes();
    }));
    body.querySelectorAll<HTMLElement>('[data-catch]').forEach((b) => b.addEventListener('click', () => { if (view) view.catchUp = b.dataset.catch === '1'; modes(); }));
    modes();
    const presets = body.querySelector('[data-presets]')!;
    for (const p of PRESETS) {
      const b = document.createElement('button');
      b.className = 'seg'; b.textContent = p.name;
      b.addEventListener('click', () => { this.link.lag = p.lag; this.link.jitter = p.jitter; this.link.loss = p.loss; sync(); });
      presets.appendChild(b);
    }
    const inputs = [...body.querySelectorAll<HTMLInputElement>('input[data-k]')];
    const sync = () => {
      for (const i of inputs) {
        const k = i.dataset.k!;
        const v = k === 'delay' ? this.inputDelay : this.link[k as 'lag' | 'jitter' | 'loss'];
        i.value = String(v);
        body.querySelector(`[data-v="${k}"]`)!.textContent = k === 'loss' ? `${v} %` : k === 'delay' ? `${v} ticks (${Math.round((v * 1000) / 60)} ms)` : `${v} ms`;
      }
      presets.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', PRESETS[i].lag === this.link.lag && PRESETS[i].jitter === this.link.jitter && PRESETS[i].loss === this.link.loss));
    };
    for (const i of inputs) i.addEventListener('input', () => {
      const k = i.dataset.k!, v = Number(i.value);
      if (k === 'delay') { this.inputDelay = v; if (this.session) this.session.delay = v; }
      else this.link[k as 'lag' | 'jitter' | 'loss'] = v;
      sync();
    });
    sync();
    const stats = body.querySelector<HTMLElement>('[data-stats]')!;
    clearInterval(this.debugTimer); // the section was filled before: one ticker, on the newest body
    this.debugTimer = window.setInterval(() => {
      const s = this.session;
      stats.textContent = !s ? 'Not in a match: start one from the Co-op panel to see the numbers.'
        : `Round trip ${Math.round(this.rtt)} ms · rewinds ${this.stat.rewindsPerS.toFixed(0)} ticks/s · wrong guesses ${this.stat.wrongPct.toFixed(0)} % · waited ${(s.waitedTicks / 60).toFixed(1)} s · behind ${Math.max(0, s.lag)} ticks` +
          (view ? ` · late spells caught up: ${view.caught.missiles} missiles, ${view.caught.channels} channels, ${view.caught.casts} casts` : '');
    }, 500);
  }

  // ---- panel ----

  private buildPanel(): HTMLElement {
    const el = document.createElement('div');
    el.id = 'netplay';
    el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:20;font:12px/1.4 ui-monospace,Consolas,monospace;color:#ecebf2;background:rgba(13,11,20,.88);border:1px solid #3c3552;border-radius:6px;padding:6px 8px;max-width:300px;';
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('keydown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const a = t.dataset.act;
      if (a === 'host') this.host();
      else if (a === 'start') this.start();
      else if (a === 'leave') this.leave();
      else if (a === 'join' && t.dataset.match) this.join(t.dataset.match);
      else if (a === 'toggle') { el.dataset.open = el.dataset.open === '1' ? '' : '1'; this.render(); }
    });
    document.body.appendChild(el);
    return el;
  }

  private render(): void {
    const now = Date.now();
    for (const [k, v] of this.open) if (now - v.seen > 5000 || k === this.match && this.state === 'hosting') this.open.delete(k);
    const btn = (act: string, label: string, extra = '') => `<button data-act="${act}" ${extra} style="font:inherit;color:inherit;background:#1f1b2e;border:1px solid #3c3552;border-radius:4px;padding:2px 7px;margin:2px 4px 2px 0;cursor:pointer">${label}</button>`;
    const via = this.bus.kind === 'room' ? 'everyone with this page open' : 'other tabs on this machine';
    let body = '';
    if (this.el.dataset.open !== '1') { this.el.innerHTML = btn('toggle', this.state === 'playing' ? `Online: seat ${this.seat + 1}/${this.players}` : 'Co-op online'); return; }
    const list = () => [...this.open.values()].map((h) => `<div>${esc(h.name)} · ${Array.isArray(h.players) ? h.players.length : '?'}/4 · ${esc(h.room)} ${btn('join', h.rejoin ? 'Rejoin' : 'Join', `data-match="${esc(h.match)}"`)}</div>`).join('');
    if (this.state === 'off') {
      body = `<div style="color:#a8a3bb">Play with ${via}.</div>${btn('host', 'Host a match')}${list() || '<div style="color:#6f6a85">No open matches yet.</div>'}<div style="color:#6f6a85">Build ${SIM_BUILD}</div>`;
    } else if (this.state === 'hosting') {
      body = `<div>Hosting · ${this.joinedPlayers.length}/4 joined</div>${btn('start', 'Start')}${btn('leave', 'Cancel')}`;
    } else if (this.state === 'joining') {
      body = this.rejoin ? `<div>Rejoining · waiting for the match</div>${btn('leave', 'Cancel')}` : `<div>Joined · waiting for the host to start (${this.joinedPlayers.length} in)</div>${btn('leave', 'Leave')}`;
    } else {
      const s = this.session!;
      const seats = Array.from({ length: this.players }, (_, p) => {
        const st = p === this.seat ? 'you' : s.isGone(s.tick, p) ? '<span style="color:#e69191">disconnected</span>' : s.isOut(p) ? '<span style="color:#e6c36a">not responding</span>' : 'here';
        return `P${p + 1} ${st}`;
      }).join(' · ');
      body = `<div>${seats}</div><div>Round trip ${this.rtt ? Math.round(this.rtt) + ' ms' : '…'}${this.link.active ? ` <span style="color:#e6c36a">(+${this.link.lag} ms simulated)</span>` : ''} · waited ${(s.waitedTicks / 60).toFixed(1)} s · rewound ${s.replayed} ticks</div>${s.desyncs.length ? `<div style="color:#e69191">Desync at tick ${s.desyncs[0].tick}</div>` : ''}<div style="color:#6f6a85">Simulate a slow link: F1 → Network test · build ${SIM_BUILD}</div>${btn('leave', 'Leave')}`;
    }
    this.el.innerHTML = `${btn('toggle', 'Co-op ▾')}${body}${this.message ? `<div style="color:#e6c36a">${esc(this.message)}</div>` : ''}`;
  }
}
