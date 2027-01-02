/**
 * The page's end of the live game master (gm/hub.ts on the dev server; dev only, so main3d.ts imports it behind DEV), on a trip and at the
 * fights to rate (fights.ts): sends the news, answers what Claude asks, and makes its moves as cheats, so in a match every player's page makes them on the same tick.
 */
import { findTunable, tuningRevision, overrides, type Challenge, type World } from '@wizard-sim/sim';
import { foesText, playersText } from './ask';
import { FightsWatch, NextFight, atFights, ratedText, ratingsText } from './fights';
import { ratings } from '../challenge-post';
import type { FightRating } from '../challenge-run';
import type { RatingSaid } from '../net/peer-msg';
import { changedText, changesText, knobsText, readKnob, withKnob, type KnobMove } from './knobs';
import { met, readMove, refusal, type GmMove } from './moves';
import { GmPanel } from './panel';
import { PanelButton } from '../panel-bar';
import { anyLent, forgetLent, lend, ownTuning } from '../tune-io';
import { rulesOn } from '../trial-rules';
import { usesOf } from '../tune/now';
import { TripWatch, type News } from './watch';
import type { FromPage, GmBoard, ToPage } from './wire';

/** Where a page is that a game master can do something for: a trip, the fights to rate and their hall, or neither. */
export type Place = 'trip' | 'fights' | '';

export interface GmHost {
  world: World;
  seat: () => number;
  /** Not while waiting for a match to begin. */
  playing: () => boolean;
  /** Puts a cheat in the game: in a match through this player's input (lazy-panels.ts ToolsSlot). */
  cheat: (c: GmMove['cheat']) => void;
  /** The game's numbers (sim tuning.ts), for everybody in the match on the same tick. `now`: all that differ from the game's own, those on their way too. */
  tuning: { now: () => Record<string, number>; mine: () => boolean; set: (map: Record<string, number>) => void };
  /** A line on this player's screen. */
  tell: (text: string) => void;
  /** Into the match log, beside the inputs. */
  note: (kind: string, data: Record<string, string>) => void;
  /** The fights to rate: a go is being watched back; the hall's great door turned to a made fight. */
  fights: { watching: () => boolean; turn: (f: Challenge) => void };
}

/** Ticks a move has to be made in: in a match it goes out with an input, and the world may have changed before it runs. */
const MADE_TICKS = 180;
/** Ticks between two looks at whether the players have met a move. */
const MET_TICKS = 30;

/** Ticks a tuning has to stand before it is news: a slider being dragged is one change. */
const SETTLED = 120;

export class GmLink {
  private watch: TripWatch | null = null;
  private ahead: { id: string; move: GmMove; was: number }[] = [];
  /** The move on its way: how many had been made before it, and when it was sent. */
  private sent: { d: ToPage['gm:ask']; move: GmMove; made: number; at: number } | null = null;
  /** The knob on its way, and when it was sent. */
  private turning: { d: ToPage['gm:ask']; knob: KnobMove; at: number } | null = null;
  /** The tuning Claude has been told of, and when a newer one is to be. */
  private told: Record<string, number> | null = null;
  private revision = -1;
  private tellAt = Infinity;
  private hello = '';
  private last = -1;
  private readonly goes = new FightsWatch();
  private readonly next: NextFight;
  private readonly button = new PanelButton('right', 'F10', 'Master', 'Write to the game master', 5);
  private readonly panel: GmPanel;

  constructor(private host: GmHost, private send: <K extends keyof FromPage>(event: K, data: FromPage[K]) => void) {
    this.panel = new GmPanel(this.button, {
      message: (text) => send('gm:message', { seat: host.seat(), text }),
      verdict: (id, good, note) => send('gm:verdict', { id, good, note }),
    });
    this.next = new NextFight({ world: host.world, turn: host.fights.turn, ratings, tell: host.tell });
    // (the key works in every room, and F10 is the grey walk's in one)
    const toggle = this.button.onToggle;
    this.button.onToggle = () => { if (this.at) toggle(); };
    this.greet();
  }

  private get at(): Place {
    const w = this.host.world;
    if (!this.host.playing()) return '';
    return w.trip ? 'trip' : atFights(w) ? 'fights' : '';
  }

  /** The fight that waits for this player, for the cards (challenge-panel.ts), and whether another may be on its way. */
  get fight(): Challenge | null { return this.at === 'fights' ? this.next.fight : null; }
  get here(): boolean { return this.at === 'fights' && this.gm !== 'away'; }
  private gm: GmBoard['gm'] = 'away';

  /** They rated a fight, or said more of it. */
  rated(r: FightRating, f: Challenge): void {
    if (!atFights(this.host.world)) return;
    this.tellRated(r, f, r.players > 1 ? r.seat : undefined);
    // (with friends its reason, which the guess can be told from, waits until they all have left the fight)
    const id = r.players > 1 ? null : this.next.rated(r);
    if (id) this.send('gm:met', { id });
  }
  /** A friend rated one of its fights, on their own page. */
  friendRated(r: RatingSaid, seat: number): void {
    const on = this.host.world.made, f = this.next.made(r.id) ?? (on?.id === r.id ? on : undefined);
    if (f && atFights(this.host.world)) this.tellRated(r, f, seat);
  }
  private tellRated(r: RatingSaid, f: Challenge, seat?: number): void {
    this.late.push({ tick: this.host.world.clock[0], text: `${seat === undefined ? '' : `PLAYER ${seat + 1} `}RATED ${ratedText(r, `${f.name} (${f.id})`)}\n  guessed: looks ${f.guess.looks}, hard ${f.guess.hard}, fun ${f.guess.fun}`, wake: true });
    this.sendLate();
  }
  /** Ratings not told yet: one that is given as the host goes on comes while the next match still waits for everybody, and the hub hears nobody then. */
  private late: News[] = [];
  private sendLate(): void { if (this.late.length && this.at === 'fights') this.send('gm:news', { news: this.late.splice(0) }); }

  /** Says who we are, when that has changed. */
  greet(again = false): void {
    const d = { at: this.at, seat: this.host.seat() }, s = JSON.stringify(d);
    if (s === this.hello && !again) return;
    this.hello = s;
    this.button.el.style.display = d.at ? '' : 'none';
    if (!d.at && this.panel.isOpen) this.panel.toggle();
    this.send('gm:hello', d);
  }

  /** After a step that rollback made again. */
  stepAgain(): void { if (this.host.world.trip) this.watch?.again(this.host.world); else if (this.at === 'fights') this.goes.again(this.host.world); }

  /** After every step the player saw. */
  step(): void {
    const w = this.host.world, t = w.clock[0];
    this.greet(); this.sendLate();
    const fought = this.at === 'fights' ? this.next.step() : this.next.away();
    if (fought) this.send('gm:met', { id: fought });
    if (this.at === 'fights' && !this.host.fights.watching()) { const news = this.goes.step(w); if (news.length) this.send('gm:news', { news }); }
    if (!w.trip) { this.watch = null; this.ahead = []; this.giveBack(); return; }
    // (another trip: a room switch, a match begun, a rejoin)
    if (!this.watch || t < this.last || t > this.last + 600) { this.watch = new TripWatch(w); this.ahead = []; this.dropped(); this.sent = this.turning = null; this.told = null; this.revision = tuningRevision(); this.tellAt = t; this.send('gm:fresh', {}); }
    this.last = t;
    this.arrived();
    this.turned();
    const news: News[] = [...this.watch.step(w), ...this.retuned(t)];
    if (news.length) this.send('gm:news', { news });
    if (t % MET_TICKS === 0) this.ahead = this.ahead.filter((a) => { if (!met(w, a.move, this.watch!.beaten - a.was)) return true; this.send('gm:met', { id: a.id }); return false; });
  }

  /** Another land has begun: what was on its way to the last one is not made on this one (lazy-panels.ts dropWaiting). */
  private dropped(): void {
    if (this.sent) this.answer(this.sent.d.n, false, 'It did not happen: they have come to another land. Look again.');
    // (a value is the match's, not the land's: it may still take)
    if (this.turning) this.answer(this.turning.d.n, false, 'They have come to another land before it was in force. It may still take: look again.');
  }

  private answer(n: number, ok: boolean, text: string, says?: string, met?: boolean): void { this.send('gm:answer', { n, ok, text, says, met }); }

  /** Off the trip: what the game master set goes back to what the players had. False: there was nothing to give back. */
  giveBack(): boolean {
    if (!anyLent() || !this.host.tuning.mine()) return false;
    this.host.tuning.set(ownTuning(this.host.tuning.now()));
    forgetLent();
    return true;
  }

  /** What the players have changed in the Tune panel, once it has stood a moment; and at a trip's start, all that is changed. */
  private retuned(t: number): News[] {
    const r = tuningRevision();
    if (r !== this.revision) { this.revision = r; if (this.tellAt === Infinity) this.tellAt = t + SETTLED; else this.tellAt = Math.max(this.tellAt, t + SETTLED); }
    if (t < this.tellAt || this.turning) return [];
    this.tellAt = Infinity;
    const now = overrides(), text = changesText(this.told ?? {}, now), what = this.told ? 'Values changed (Tune panel)' : 'Values that are not the game\'s own';
    this.told = now;
    return text ? [{ tick: t, text: `${what}: ${text}`, wake: false }] : [];
  }

  /** Has the knob on its way been turned? Then it is answered for, and the players read of it at once: it is in force. */
  private turned(): void {
    const s = this.turning, w = this.host.world;
    if (!s) return;
    if (findTunable(s.knob.id)?.get() !== s.knob.value) {
      if (w.trip && w.clock[0] - s.at < MADE_TICKS) return;
      this.turning = null;
      this.answer(s.d.n, false, 'It did not happen: the game had moved on. Look again.');
      return;
    }
    this.turning = null;
    if (this.told) this.told = withKnob(this.told, s.knob.id, s.knob.value);
    this.host.note('game master', { move: s.d.words.join(' '), why: s.d.why.slice(0, 300) });
    this.host.tell(`Game master: ${s.knob.says}`);
    this.answer(s.d.n, true, `Done. ${s.knob.says}.`, s.knob.says, true);
  }

  private turn(d: ToPage['gm:ask']): void {
    const w = this.host.world, tuning = this.host.tuning;
    if (!w.trip) { this.answer(d.n, false, 'The game is not on the trip.'); return; }
    if (!tuning.mine()) { this.answer(d.n, false, 'Only the page that hosts the match can change values, and the host is on another machine.'); return; }
    if (this.turning) { this.answer(d.n, false, 'Another value is on its way. Try again in a moment.'); return; }
    const map = tuning.now(), k = readKnob(d.words.slice(1), map, usesOf(w, this.host.seat()));
    if (typeof k === 'string') { this.answer(d.n, false, k); return; }
    this.turning = { d, knob: k, at: w.clock[0] };
    lend(k.id, map[k.id] ?? findTunable(k.id)!.def, k.value);
    tuning.set(withKnob(map, k.id, k.value));
    this.turned(); // (offline it is in force at once)
  }

  /** Has the move on its way been made? Then it is answered for. */
  private arrived(): void {
    const s = this.sent, w = this.host.world;
    if (!s) return;
    if (!w.trip || w.trip.made[0] <= s.made) {
      if (w.trip && w.clock[0] - s.at < MADE_TICKS) return;
      this.sent = null;
      this.answer(s.d.n, false, 'It did not happen: the game had moved on. Look again.');
      return;
    }
    this.sent = null;
    if (s.move.cheat.do !== 'gmTune' && s.move.about !== 'fights') this.watch!.forget(w, s.move.about);
    this.ahead.push({ id: s.d.id, move: s.move, was: this.watch!.beaten });
    this.host.note('game master', { move: s.d.words.join(' '), why: s.d.why.slice(0, 300) });
    this.answer(s.d.n, true, `Done. ${s.move.says}.`, s.move.says);
  }

  board(b: GmBoard): void { this.gm = b.gm; this.panel.show(b); }

  /** What can be asked and done where the fights are. */
  private askFights(d: ToPage['gm:ask']): void {
    const w = this.host.world, uses = usesOf(w, this.host.seat()), answer = (ok: boolean, text: string): void => this.answer(d.n, ok, text);
    if (d.what === 'make') {
      void this.next.take(d.words[0] ?? '', d.id).then((a) => {
        if (a.ok) this.host.note('game master', { made: a.says!, why: d.why.slice(0, 300) });
        this.send('gm:answer', { n: d.n, ok: a.ok, text: a.text, says: a.says, drops: a.drops });
      }, (e: Error) => answer(false, `The game could not take it: ${e.message}`));
    } else if (d.what === 'look') {
      const rules = rulesOn();
      answer(true, `${this.goes.text(w)} Rules: ${rules ? `${rules.name}${rules.id && ` (${rules.id})`}: ${rules.says}` : 'values turned by hand.'}\n${this.next.text(w)}${rules ? '' : `\n${changedText(uses)}`}`);
    } else if (d.what === 'fight') answer(true, this.goes.fightText(w, d.words[0]));
    else if (d.what === 'players') answer(true, playersText(w));
    else if (d.what === 'knobs') answer(true, knobsText(d.words, uses));
    else if (d.what === 'ratings') answer(true, ratingsText(ratings()));
    else answer(false, 'That is for a trip. At the fights: look, wait, fight, players, knobs, ratings, make and say.');
  }

  ask(d: ToPage['gm:ask']): void {
    const w = this.host.world, answer = (ok: boolean, text: string): void => this.answer(d.n, ok, text);
    // (one that lay waiting while the page built a land: it was asked about the land before, and the hub has given it up)
    if (d.what === 'move' && Date.now() > d.until) { answer(false, 'It came too late: the game was busy. Look again.'); return; }
    if (this.at === 'fights') { this.askFights(d); return; }
    if (d.what === 'make' || d.what === 'ratings') { answer(false, 'They are not at the fights: a fight can be made only for somebody in the hall of doors or the fights\' room.'); return; }
    if (d.what === 'look') { answer(true, w.trip ? `${(this.watch ??= new TripWatch(w)).text(w)}\n${changedText(usesOf(w, this.host.seat()))}` : 'The game is not on the trip.'); return; }
    if (d.what === 'move' && d.words[0] === 'set') { this.turn(d); return; }
    if (d.what !== 'move') {
      if (!w.trip) { answer(false, 'The game is not on the trip.'); return; }
      const id = d.words[0];
      answer(true, d.what === 'players' ? playersText(w) : d.what === 'knobs' ? knobsText(d.words, usesOf(w, this.host.seat())) : d.what === 'foes' ? foesText(w, id) : (this.watch ??= new TripWatch(w)).fightText(w, id));
      return;
    }
    const m = readMove(d.words, w);
    if (typeof m === 'string') { answer(false, m); return; }
    const no = refusal(w, m);
    if (no) { answer(false, no); return; }
    if (this.sent) { answer(false, 'Another move is on its way. Try again in a moment.'); return; }
    this.watch ??= new TripWatch(w);
    this.sent = { d, move: m, made: w.trip!.made[0], at: w.clock[0] };
    this.host.cheat(m.cheat);
    if (w.trip!.made[0] > this.sent.made) this.arrived(); // (offline it is made at once)
  }
}

/** Starts the link on a dev server's page. */
export function startGm(host: GmHost): GmLink | null {
  const hot = import.meta.hot;
  if (!hot) return null;
  const link = new GmLink(host, (event, data) => hot.send(event as string, data));
  hot.on('gm:board', (b: GmBoard) => link.board(b));
  hot.on('gm:ask', (d: ToPage['gm:ask']) => link.ask(d));
  hot.on('vite:ws:connect', () => link.greet(true));
  return link;
}
