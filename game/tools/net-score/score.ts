/**
 * Plays recorded stretches through the real rollback session, one page per wizard over a pretend link, and counts what a
 * friend's page showed that the match then took back. What each count means: README.md.
 */
import { MAX_BODIES, MAX_SEATS, NO_INPUT, hashSnapshot, hashWorld, inWay, restore, step, useLands, type PlayerInput, type Snapshot, type World } from '../../packages/sim/src';
import { RollbackSession } from '../../packages/net/src';
import { encodeInputs } from '../../packages/net/src/rollback';
import { blank, carry } from './carry';
import type { Pack, Stretch } from './format';
import { handsOf, type Hands } from './hands';
import { LINKS, Net } from './link';

export { useLands };
export const LINK_NAMES = Object.keys(LINKS);

/** The page's own numbers (netplay.ts, main3d.ts). The input delay is not a version's to change: it is what your own hands feel. */
export const NET_DELAY = 2, WINDOW = 60;
const FRAME = 1000 / 60, FLUSH_MS = 33, CATCH_UP_S = 0.15;
/** Bodies this far (u) from the wizard being watched are on the screen, or nearly. */
const NEAR = 20;
/** A hit or a death within this many ticks of the real one is the same one, early or late. */
const SAME = 15;
/** A correction from here on (u) can be seen, and from here on is a jump. */
const SEEN = 0.1, JUMP = 1;

/** What pages showed, added up over stretches. */
export interface Count {
  /** Ticks scored. */
  ticks: number;
  /** How far corrections moved friends and everybody else (u), how many of those moves could be seen, and how many were jumps. */
  friendMoved: number; friendSeen: number; friendJumps: number;
  othersMoved: number; othersSeen: number; othersJumps: number;
  /** Hits and deaths that were shown, and those of them that never happened. */
  hits: number; hitsUndone: number; deaths: number; deathsUndone: number;
  /** The damage of the hits shown, and of those that never happened (hp). */
  damage: number; damageUndone: number;
  /** Hits first known in a replay, and how late they came, in ticks, all added up. */
  hitsLate: number; hitsLateBy: number;
  /** Ticks run again on the page's own thread and on any other, and the bytes copied between the two. */
  again: number; againAway: number; copied: number;
  /** Rewinds, and how many frames passed from the input that called for one to the frame that showed it, all added up. */
  rewinds: number; shownAfter: number;
  /** How many frames ran N ticks again on the page's own thread, by N. */
  frames: Record<number, number>;
  /** Frames the page stood still, waiting. */
  frozen: number;
  /** Inputs guessed, and how many of them wrong. */
  guesses: number; wrong: number;
  /** Bytes a page sent. */
  sent: number;
}
export const none = (): Count => ({
  ticks: 0, friendMoved: 0, friendSeen: 0, friendJumps: 0, othersMoved: 0, othersSeen: 0, othersJumps: 0, hits: 0, hitsUndone: 0, deaths: 0, deathsUndone: 0, damage: 0, damageUndone: 0, hitsLate: 0, hitsLateBy: 0,
  again: 0, againAway: 0, copied: 0, rewinds: 0, shownAfter: 0, frames: {}, frozen: 0, guesses: 0, wrong: 0, sent: 0,
});

/** What a session that also replays on another thread would tell (none does yet): ticks run there and bytes copied, since the start. */
interface Away { away?: { ticks: number; bytes: number } }

interface Hit { tick: number; who: number; src: number; hp: number }
/** The match as it really went: what every page must end up with. */
interface Truth { sent: PlayerInput[][]; hash: Map<number, number>; there: Uint8Array[]; hits: Hit[]; x: Float64Array[]; y: Float64Array[] }

const hitsOf = (w: World): Hit[] => w.events.filter((e) => e.kind === 'hit' && e.who >= 0).map((e) => ({ tick: e.tick, who: e.who, src: e.src ?? -1, hp: e.amount ?? 0 }));
const inputOf = (row: number[], seat: number): PlayerInput => { const o = seat * 7; return { buttons: row[o], press0: row[o + 1], press1: row[o + 2], moveX: row[o + 3], moveY: row[o + 4], aimX: row[o + 5], aimY: row[o + 6] }; };
const padded = (ins: PlayerInput[]): PlayerInput[] => Array.from({ length: Math.max(MAX_SEATS, ins.length) }, (_, i) => ins[i] ?? NO_INPUT);

/** The seats somebody plays, and with only one of them, a second page that watches. */
function pagesOf(p: Pack, live: number[]): { seats: number[]; watching: number[] } {
  const n = Math.max(p.seats === 1 ? 1 : 0, ...live.map((s) => s + 1)), alone = live.length < 2;
  const seats = Array.from({ length: alone ? Math.max(2, n) : n }, (_, i) => i);
  return { seats, watching: alone ? [seats.find((s) => !live.includes(s))!] : live };
}

function truthOf(p: Pack, s: Stretch, w: World, seats: number[], hands: Hands): Truth {
  const n = s.rows.length, sent: PlayerInput[][] = [], hash = new Map<number, number>(), there: Uint8Array[] = [], hits: Hit[] = [], x: Float64Array[] = [], y: Float64Array[] = [];
  const hand = seats.map(() => handsOf(hands)), raw = (k: number, seat: number) => (seat < p.seats && k < n ? inputOf(s.rows[k], seat) : NO_INPUT);
  for (let k = 0; k < Math.min(NET_DELAY, n); k++) sent[k] = seats.map((seat, i) => hand[i](w, seat, raw(k, seat)));
  for (let k = 0; k <= n; k++) {
    there[k] = Uint8Array.from({ length: MAX_BODIES }, (_, i) => (inWay(w, i) ? 1 : 0));
    x[k] = w.bodies.x.slice(); y[k] = w.bodies.y.slice();
    if (k % 60 === 0 || k === n || s.tick + k === s.to + SAME) hash.set(s.tick + k, hashWorld(w));
    if (k === n) break;
    if (k + NET_DELAY < n) sent[k + NET_DELAY] = seats.map((seat, i) => hand[i](w, seat, raw(k + NET_DELAY, seat)));
    step(w, padded(sent[k]));
    hits.push(...hitsOf(w));
  }
  return { sent, hash, there, hits, x, y };
}

/** One page: its session, stepped as main3d.ts netSteps does, and what it shows. */
class Page {
  readonly s: RollbackSession;
  readonly count = none();
  private last: number;
  private acc = 0;
  private flushed = -Infinity;
  private pre = { x: new Float64Array(MAX_BODIES), y: new Float64Array(MAX_BODIES), kind: new Uint8Array(MAX_BODIES), arch: new Uint8Array(MAX_BODIES) };
  private shown: Hit[] = [];
  private late: Hit[] = [];
  private was: Uint8Array;
  private frame = 0;
  private asked = -1;
  /** Every tick before this is settled here. */
  confirmed = 0;
  /** ms in the session's own work, when that is what is wanted. */
  ms = 0;
  /** Confirmed worlds that aren't the match's. */
  wrongWorlds = 0;
  checked = 0;

  constructor(readonly w: World, net: Net, private readonly me: number, seats: number[], live: number[], start: Snapshot, private readonly st: Stretch, private readonly truth: Truth, private readonly scored: boolean, readonly offset: number, private readonly timed = false, window = WINDOW) {
    this.s = new RollbackSession(w, net.page(me), seats, NET_DELAY, false, window);
    this.s.startMidway({ tick: st.tick, snap: start, inputs: encodeInputs(st.tick, truth.sent.slice(0, NET_DELAY), seats.length), gone: seats.map(() => null) }, st.tick + NET_DELAY);
    // (startMidway leaves its own seat empty up to where it joins; here it was playing all along)
    (this.s.goneSeats() as (unknown | null)[])[seats.indexOf(me)] = null;
    this.last = offset - FRAME;
    this.was = truth.there[0].slice();
    this.confirmed = st.tick;
    this.s.onConfirm = (t, _i, after) => {
      this.confirmed = t + 1;
      if (timed) return;
      const want = truth.hash.get(t + 1), got = want === undefined ? null : after();
      if (got) { this.checked++; if (hashSnapshot(got) !== want) this.wrongWorlds++; }
    };
    const c = this.count, b = w.bodies;
    if (scored) this.s.hooks = {
      after: (x) => {
        if (this.s.replaying) this.late.push(...hitsOf(x));
        else if (this.on(x.clock[0] - 1)) this.shown.push(...hitsOf(x));
      },
      preRewind: () => {
        this.pre.x.set(b.x); this.pre.y.set(b.y); this.pre.kind.set(b.kind); this.pre.arch.set(b.arch); this.late = [];
        if (this.on(w.clock[0])) { c.rewinds++; c.shownAfter += this.asked < 0 ? 0 : this.frame - this.asked; }
        this.asked = -1;
      },
      postRewind: () => {
        const t = w.clock[0];
        if (this.on(t)) for (let i = 0; i < MAX_BODIES; i++) {
          if (i === me || !b.kind[i] || b.kind[i] !== this.pre.kind[i] || b.arch[i] !== this.pre.arch[i] || !this.near(i, t, live)) continue;
          const d = Math.hypot(b.x[i] - this.pre.x[i], b.y[i] - this.pre.y[i]);
          if (i < MAX_SEATS) { c.friendMoved += d; if (d >= SEEN) c.friendSeen++; if (d >= JUMP) c.friendJumps++; }
          else { c.othersMoved += d; if (d >= SEEN) c.othersSeen++; if (d >= JUMP) c.othersJumps++; }
        }
        for (const h of this.late) if (this.on(h.tick) && !take(this.shown, h, false)) { c.hitsLate++; c.hitsLateBy += t - h.tick; this.shown.push(h); }
      },
    };
  }

  private on(t: number): boolean { return this.scored && t >= this.st.from && t < this.st.to; }

  private near(i: number, t: number, live: number[]): boolean {
    const k = Math.min(t - this.st.tick, this.truth.x.length - 1), x = this.truth.x[k], y = this.truth.y[k], b = this.w.bodies;
    return live.some((p) => Math.hypot(b.x[i] - x[p], b.y[i] - y[p]) <= NEAR);
  }

  run(now: number, end: number): void {
    const { s, w, count: c, truth, st } = this, replayed = s.replayed, away = (s as Away).away, awayWas = away ? { ...away } : null;
    this.frame++;
    const wrong = s.guesses.wrong, checked = s.guesses.checked, was = w.clock[0], on = this.on(was);
    s.poll();
    if (s.guesses.wrong > wrong && this.asked < 0) this.asked = this.frame;
    const tick = () => {
      while (s.nextScheduled <= w.clock[0] + s.delay) s.pushLocal(truth.sent[s.nextScheduled - st.tick]?.[this.me] ?? NO_INPUT);
      const t0 = this.timed ? performance.now() : 0, went = s.advance(1) > 0;
      if (this.timed) this.ms += performance.now() - t0;
      return went;
    };
    const dt = (now - this.last) / 1000;
    this.last = now; this.acc += dt;
    let ran = 0, stuck = false;
    while (this.acc >= 1 / 60 - 1e-9 && w.clock[0] < end) {
      if (!tick()) { this.acc = 1 / 60; stuck = true; break; }
      this.acc -= 1 / 60; ran++;
    }
    for (let k = Math.min(6, Math.ceil((s.lag - 2) * Math.min(1, dt / CATCH_UP_S))); k > 0 && w.clock[0] < end; k--) if (!tick()) break;
    if (w.clock[0] >= end) s.advance(0);
    if (s.news || now - this.flushed >= FLUSH_MS) { s.flush(); this.flushed = now; }
    if (!this.timed && this.scored) this.deaths(on);
    if (!on) return;
    c.ticks += Math.min(w.clock[0], st.to) - was;
    c.guesses += s.guesses.checked - checked; c.wrong += s.guesses.wrong - wrong;
    const n = s.replayed - replayed;
    c.again += n; c.frames[n] = (c.frames[n] ?? 0) + 1;
    if (away && awayWas) { c.againAway += away.ticks - awayWas.ticks; c.copied += away.bytes - awayWas.bytes; }
    if (stuck && !ran) c.frozen++;
  }

  /** Who left the screen since the last frame, and did they? */
  private deaths(on: boolean): void {
    const { w, truth, st, count: c } = this, k = w.clock[0] - st.tick, lo = Math.max(0, k - SAME), hi = Math.min(truth.there.length - 1, k + SAME);
    for (let i = 0; i < MAX_BODIES; i++) {
      const here = inWay(w, i) ? 1 : 0;
      if (on && this.was[i] && !here) {
        c.deaths++;
        let real = false;
        for (let t = lo; t <= hi && !real; t++) real = !truth.there[t][i];
        if (!real) c.deathsUndone++;
      }
      this.was[i] = here;
    }
  }

  /** The stretch is over: which of the hits shown were real? */
  settle(): void {
    const real = this.truth.hits.slice();
    const c = this.count;
    for (const h of this.shown) {
      c.hits++; c.damage += h.hp;
      if (!take(real, h, true)) { c.hitsUndone++; c.damageUndone += h.hp; }
    }
  }
}

/** Finds the hit in `list` nearest to `h` within SAME ticks, and with `out` takes it off, so it answers for one only. */
function take(list: Hit[], h: Hit, out: boolean): boolean {
  let best = -1;
  for (let i = 0; i < list.length; i++) {
    const x = list[i], d = Math.abs(x.tick - h.tick);
    if (x.who === h.who && x.src === h.src && d <= SAME && (best < 0 || d < Math.abs(list[best].tick - h.tick))) best = i;
  }
  if (best >= 0 && out) list.splice(best, 1);
  return best >= 0;
}

export interface Result { link: string; hands: Hands; count: Count; checked: number; wrongWorlds: number; unfinished: number }

/** One stretch over each link. `differ`: the state the recording's build had otherwise. */
export async function scoreStretch(p: Pack, s: Stretch, links: string[], hands: Hands, seed: number, window = WINDOW): Promise<{ results: Result[]; differ: string[]; truthHash: number }> {
  const { snap, differ } = await carry(p, s);
  const w = blank(p);
  restore(w, snap);
  const live = Array.from({ length: MAX_SEATS }, (_, i) => i).filter((i) => w.seats.active[i] && i < p.seats);
  const { seats, watching } = pagesOf(p, live), truth = truthOf(p, s, w, seats, hands);
  const worlds = seats.map(() => blank(p)); // (a world's whole state is in its snapshot, so every link can use the same ones)
  const results = links.map((name): Result => {
    const net = new Net(LINKS[name], seats.length, seed, (s.from - s.tick) * FRAME);
    const pages = seats.map((seat, i) => {
      const x = worlds[i];
      restore(x, snap);
      return new Page(x, net, seat, seats, live, snap, s, truth, watching.includes(seat), (i * FRAME) / seats.length, false, window);
    });
    const end = s.tick + s.rows.length, done = Math.min(end, s.to + SAME), frames = s.rows.length + 1200;
    let f = 0;
    for (; f < frames && pages.some((x) => x.w.clock[0] < done || x.confirmed < done); f++) for (const x of pages) { net.now = f * FRAME + x.offset; x.run(net.now, end); }
    const count = none();
    for (const x of pages) if (watching.includes(seats[pages.indexOf(x)])) { x.settle(); addTo(count, x.count); }
    count.sent = (net.bytes / pages.length) * watching.length;
    return { link: name, hands, count, checked: pages.reduce((a, x) => a + x.checked, 0), wrongWorlds: pages.reduce((a, x) => a + x.wrongWorlds, 0), unfinished: f >= frames ? 1 : 0 };
  });
  return { results, differ, truthHash: truth.hash.get(s.tick + s.rows.length)! };
}
export function addTo(a: Count, b: Count): Count {
  for (const k of Object.keys(b) as (keyof Count)[]) {
    if (k === 'frames') for (const [n, v] of Object.entries(b.frames)) a.frames[+n] = (a.frames[+n] ?? 0) + v;
    else a[k] += b[k];
  }
  return a;
}

/**
 * How long a stretch takes, in ms: the bare rules (`step`), and all the work the session does on a watching page over a
 * 200 ms link (`page`: ticks, snapshots, rewinds). `hash`: what the worlds were, once a second, for the comparison that
 * decides whether two versions may be compared at all. `right`: every page ended in the world of the bare rules.
 */
export async function timeStretch(p: Pack, s: Stretch): Promise<{ ticks: number; step: number; page: number; hash: string; right: boolean }> {
  const { snap } = await carry(p, s), w = blank(p);
  restore(w, snap);
  const live = Array.from({ length: MAX_SEATS }, (_, i) => i).filter((i) => w.seats.active[i] && i < p.seats);
  const { seats, watching } = pagesOf(p, live), rows = s.rows.map((row) => padded(seats.map((seat) => (seat < p.seats ? inputOf(row, seat) : NO_INPUT))));
  const truth = truthOf(p, s, w, seats, 'sent');
  restore(w, snap);
  const t0 = performance.now();
  for (const r of rows) step(w, r);
  const stepMs = performance.now() - t0;
  const net = new Net(LINKS.overseas, seats.length, 1, Infinity), end = s.tick + s.rows.length;
  const pages = seats.map((seat, i) => { const x = blank(p); restore(x, snap); return new Page(x, net, seat, seats, live, snap, s, truth, false, (i * FRAME) / seats.length, true); });
  for (let f = 0; f < s.rows.length + 1200 && pages.some((x) => x.w.clock[0] < end || x.confirmed < end); f++) for (const x of pages) { net.now = f * FRAME + x.offset; x.run(net.now, end); }
  return { ticks: rows.length, step: stepMs, page: pages[seats.indexOf(watching[0])].ms, hash: [...truth.hash.values()].join(), right: pages.every((x) => hashWorld(x.w) === truth.hash.get(end)) };
}
