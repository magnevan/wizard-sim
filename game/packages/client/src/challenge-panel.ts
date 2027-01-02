/**
 * The cards of challenge-run.ts on the screen: how hard a fight looks, the rating, the builder's guess, a small sign with the fight's name while
 * it is on, and what one can do then. The list of fights is the book of the lobby (sim lobby.ts): a pick there turns the great door to that fight.
 * The rules picked in the book hold in the hall too, so that they can be tried on its dummies. Alone, the world stands still under a card. With friends it goes on: each answers on their own page, and whoever hosts picks the fights and the rules, which go to everybody's page (net/netplay.ts pickRules).
 */
import { FEELINGS, ROUNDS, T, boonsOf, challengeNow, checkpointOf, doorOpening, fallsBack, fightBehind, findTunable, isMade, roomAt, pieceSays, postNow, strawNow, readMade, inLobby, mineNow, cheatsOf, overrides, type Challenge, type Feeling, type PlayerInput, type Round, type World } from '@wizard-sim/sim';
import { COULD, ChallengeRun, byTrial, FUN, WORDS_MAX, type Ask, guessesOff, knows, madeFor, ratingText, roundOf, setupOf, standing, wentText, type Could, type FightRating, type Met, type Who } from './challenge-run';
import { FightPost, notesHere, ratings, saveNote, saveRating } from './challenge-post';
import { BOON_LOOK } from './view3d/set-piece';
import { climb, climbText, kindsOf, nextStep, offered, wentAt, type Kind } from './challenge-steps';
import { BUILT, CHANGES, KEPT_NOTES, KEPT_RATINGS } from './fight-changes';
import type { FeltLine } from './felt-line';
import { LINE_CSS, LinePad, linePicture } from './felt-line-pad';
import { doorNote } from './fight-doors';
import { fightLog, together, type FightNote } from './fight-log';
import { BUILD_COMMIT } from './build-id';
import { HARD } from './judge';
import { h } from './panel-bar';
import { makeReport, newReportId, type About, type ReportFile } from './report-send';
import type { MatchLogFile } from './match-log';
import { SESSION, sessionNext, sessionRated } from './fight-session';
import { TODAY, TRIALS, playBy, rulesOn, trialNamed, type Trial } from './trial-rules';

/** What each feeling means, for who holds the pointer over it. */
const FELT: Readonly<Record<Feeling, string>> = {
  Powerful: 'Your spells swept them away', Clever: 'You found a good answer', Tested: 'It was close, and up to you',
  Stretched: 'Too many things to see to at once', Powerless: 'There was nothing you could do', Relieved: 'You came through, and could breathe',
};
/** s a replay goes back or on by with a key or the button. */
const SKIP = 5;
const clockText = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** s that a fight's rule is told in full before the harvest's count takes its place. */
const RULE_FOR = 14;
/** What is told of the harvest in a barn: how much of it is left, and a warning when losing what burns now would lose the fight. */
function strawText(w: World): { text: string; warn: string } | null {
  const s = strawNow(w), over = challengeNow(w)?.over;
  if (!s) return null;
  if (s.left < s.keep) return { text: '', warn: `The harvest is lost: ${s.left} of ${s.all} stacks left.` };
  if (over) return { text: '', warn: '' };
  return { text: `Harvest: ${s.left} of ${s.all} stacks left${s.burning ? `, ${s.burning} of them burning` : ''}. Keep at least ${s.keep}.`, warn: s.left - s.burning < s.keep ? 'Put the straw out with Water or Cold, or the harvest is lost!' : '' };
}

/** What a guard post tells while it is held: how long until they come, or until help does, and the hatch. */
function postText(w: World, ready: number): string {
  const p = postNow(w)!, { secs } = challengeNow(w)!;
  if (!secs) return `They come in ${clockText(Math.max(0, Math.ceil(ready - w.clock[0] / T(1))))}. The doors open for you, not for them.`;
  return `Help comes in ${clockText(Math.ceil(p.help))}.${p.rattles && !p.open ? ' Something is under the cellar hatch!' : ''}`;
}

/** What a falling mine tells: how long the next stretch still stands, that your wall holds it, or to get out from under it. */
function mineText(w: World): string {
  const next = mineNow(w)?.next;
  if (!next) return '';
  return next.held ? `Your wall holds the roof: ${Math.ceil(next.held)} s.` : next.cracks ? 'The roof is cracking! Get out from under it.' : `The next stretch falls in ${clockText(Math.ceil(next.secs))}.`;
}

/** The boons a wizard has (a fight's own acts): what, how much, and how long still. */
const boonText = (w: World, seat: number): string => boonsOf(w, seat).map((q) => `${BOON_LOOK[q.kind].word} ${q.kind === 'mend' ? `${q.by > 0 ? '+' : ''}${q.by} a second` : `×${q.by}`}: ${Math.ceil(q.secs)} s.`).join(' ');

const CSS = `
.cf { position: fixed; left: 50%; transform: translateX(-50%); z-index: 28; box-sizing: border-box; border-radius: 10px; background: #1a1726; border: 1px solid #c98b3c; color: #f3e6cc; font: 15px/1.4 'Palatino Linotype', Palatino, Georgia, serif; }
.cf[hidden], .cf-sign[hidden], .cf-sign button[hidden] { display: none !important; } /* (the list's own display would win) */
.cf.card { bottom: 2.5vh; width: max-content; max-width: min(620px, 94vw); max-height: 95vh; overflow-y: auto; padding: 12px 18px 11px; text-align: center; }
.cf.list { top: 6vh; bottom: 6vh; width: min(760px, 94vw); padding: 16px 20px; display: flex; flex-direction: column; gap: 10px; }
.cf h2 { margin: 0; font-size: 21px; color: #ffe2a0; font-weight: 700; }
.cf h3 { margin: 12px 0 4px; font-size: 14px; color: #cdb9a0; font-weight: 400; }
.cf h3.now { font-size: 17px; color: #ffe2a0; }
.cf p { margin: 4px 0; }
.cf .dim { color: #cdb9a0; font-size: 14px; }
.cf button, .cf-sign button { font: inherit; color: #ffe2a0; background: #351a3a; border: 1px solid #c98b3c; border-radius: 7px; cursor: pointer; padding: 4px 12px; }
.cf button:hover, .cf button:focus-visible, .cf-sign button:hover { background: #57295e; }
.cf button.on { background: #c98b3c; color: #1a1726; }
.cf button.main { background: #ffd860; color: #1a1726; font-weight: 700; }
.cf button:disabled { opacity: 0.45; cursor: default; }
.cf .row { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; margin-top: 10px; }
.cf.list .row { justify-content: flex-start; margin: 0; }
.cf.list .row.session { padding-bottom: 18px; margin-bottom: 6px; border-bottom: 1px solid #574560; }
.cf .trials { align-items: center; }
.cf .five { display: flex; gap: 7px; justify-content: center; margin: 3px 0 9px; }
.cf .five button { min-width: 74px; padding: 4px 6px; }
.cf .five i { display: block; font-style: normal; font-weight: 700; font-size: 18px; line-height: 1.2; }
.cf textarea { display: block; width: 100%; min-width: min(560px, 86vw); box-sizing: border-box; min-height: 7.2em; max-height: 38vh; field-sizing: content; resize: vertical; font: inherit; color: #fff; background: #0f0d18; border: 1px solid #6b5638; border-radius: 6px; padding: 6px 9px; text-align: left; }
.cf .scroll { overflow-y: auto; flex: 1; min-height: 0; padding-right: 6px; }
.cf .fight { display: flex; width: 100%; justify-content: space-between; gap: 14px; text-align: left; background: #241f33; border-color: #4a4266; margin-bottom: 5px; padding: 6px 12px; }
.cf .fight span:last-child { color: #cdb9a0; font-size: 14px; white-space: nowrap; }
.cf .line { display: flex; gap: 5px; margin-bottom: 5px; }
.cf .line .fight { margin: 0; flex: 1; min-width: 0; }
.cf .steps { align-items: center; padding: 3px 0; }
.cf .steps .of { flex: 0 0 9.5em; }
.cf .steps button { width: 38px; padding: 4px 0; background: #241f33; border-color: #4a4266; }
.cf .steps button.won { background: #2f5a3a; border-color: #6fae7c; } .cf .steps button.lost { background: #6b2a2a; border-color: #c96a5a; } .cf .steps button.next { outline: 2px solid #ffd860; }
.cf .steps .known { margin-left: 9px; color: #cdb9a0; font-size: 14px; }
.cf .log { list-style: none; margin: 0 0 0 5px; padding: 0 0 0 14px; border-left: 2px solid #4a4266; }
.cf .log li { position: relative; margin: 0 0 10px; }
.cf .log li::before { content: ''; position: absolute; left: -20px; top: 6px; width: 10px; height: 10px; box-sizing: border-box; border-radius: 50%; background: #1a1726; border: 2px solid #6d6390; }
.cf .log li.said::before { background: #ffd860; border-color: #ffd860; }
.cf .log li.change { color: #cdb9a0; font-size: 14px; }
.cf .log .day { color: #cdb9a0; font-size: 13px; margin-right: 8px; }
.cf .log p { margin: 2px 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.cf .why { min-height: 3.4em; max-height: 24vh; margin-top: 10px; }
.cf .write { display: flex; gap: 8px; align-items: flex-end; }
.cf .write textarea { min-width: 0; min-height: 3.4em; max-height: 24vh; margin: 0; flex: 1; }
.cf table { margin: 8px auto; border-collapse: collapse; }
.cf td, .cf th { padding: 2px 14px; font-weight: 400; }
.cf th { color: #cdb9a0; font-size: 14px; }
.cf td:first-child { text-align: right; color: #cdb9a0; }
.cf-sign { position: fixed; left: 50%; top: 10px; transform: translateX(-50%); z-index: 20; box-sizing: border-box; width: max-content; max-width: 96vw; display: flex; gap: 10px; align-items: center; padding: 4px 14px; border-radius: 8px; background: #1a1726cc; color: #f3e6cc; font: 14px/1.4 'Palatino Linotype', Palatino, Georgia, serif; pointer-events: none; }
.cf-sign.hall { left: 10px; transform: none; }
.cf-sign button { pointer-events: auto; padding: 1px 10px; white-space: nowrap; }
.cf-sign .named { display: flex; flex-direction: column; } .cf-sign .rule { color: #cdb9a0; font-size: 13px; line-height: 1.25; max-width: 34em; } .cf-sign .rule:empty, .cf-sign .told:empty, .cf-sign .has:empty { display: none; } .cf-sign .has { color: #ffe2a0; } .cf-sign .told { color: #ffe2a0; font-size: 16px; } .cf-sign .told:not(:empty) + .rule { display: none; }
.cf-replay { display: flex; gap: 10px; align-items: center; }
.cf-replay[hidden] { display: none; }
.cf-replay .bar { width: min(220px, 24vw); padding: 9px 0; cursor: pointer; pointer-events: auto; touch-action: none; }
.cf-replay .bar i { display: block; height: 6px; border-radius: 3px; background: linear-gradient(#ffd860 0 0) 0 / var(--at, 0%) 100% no-repeat #4a4266; }
.cf-replay .time { min-width: 5.6em; text-align: center; font-variant-numeric: tabular-nums; white-space: nowrap; }
/* (clear of the panels' buttons in the corner) */
@media (max-width: 1300px) { .cf-sign.replaying { top: 46px; } }
.cf .felt { flex-wrap: wrap; }
${LINE_CSS}@media (max-width: 520px) { .cf.card { padding: 9px 8px; } .cf .five { gap: 4px; } .cf .five button { min-width: 54px; padding: 4px 1px; font-size: 13px; } .cf .fight { flex-direction: column; gap: 0; } .cf .fight span:last-child { white-space: normal; } }
`;

export interface FightsHost {
  world: World;
  who(): Who;
  /** Something lies over the game: its keys aren't answers. */
  covered(): boolean;
  /** Lets go of every key and button held or pressed while the world stood still. */
  release(): void;
  /** Begins the fight at this checkpoint from its beginning, in a world like every other of it; online, for everybody. */
  play(checkpoint: string): void;
  /** In the lobby: the book is turned to this fight, for everybody. */
  turn(f: Challenge): void;
  /** Opens the choice of weapons (gear-panel.ts). */
  weapons(): void;
  /** In a match: the rules for the next room it goes on to. False out of one, also where several play on this machine. */
  rules(t: Trial): boolean;
  /** Everybody goes to the lobby, or it begins anew. */
  toLobby(): void;
  /** The game master's (gm/link.ts), or null without one: the fight it has ready, and whether it may be making another. */
  master(): { fight: Challenge | null; here: boolean } | null;
  /** A rating was given, or more was said of it. */
  rated(r: FightRating, f: Challenge): void;
  /** Knobs of the Tune panel were turned from here. */
  tuned(): void;
  about(): About;
  /** The recording of the go that is on. */
  log(): Promise<MatchLogFile>;
  /** The view as it is, a JPEG data URL. */
  picture(): string | null;
}

export class ChallengePanel {
  private run = new ChallengeRun((f) => knows(ratings(), f));
  private post = new FightPost();
  private card = h('div', 'cf');
  private sign = h('div', 'cf-sign');
  private signText = h('span');
  /** The fight's own rule, under its name. */
  private signRule = h('span', 'rule');
  /** What one of the fight's acts says. While it stands there the rule gives way to it. */
  private signTold = h('span', 'told');
  /** The boons they have. */
  private signHas = h('span', 'has');
  private signButton: HTMLButtonElement;
  /** How far a replay is; a click on its bar goes there. */
  private replay = h('div', 'cf-replay');
  private bar = h('div', 'bar');
  private time = h('span', 'time');
  /** The pressure they felt: drawn while the go is shown again, and as it was drawn for this go. */
  private pad = new LinePad(() => this.host.covered());
  private line: FeltLine | null = null;
  private shown = '';
  /** The game master's fight as the card last had it. */
  private ready = '';
  /** The answers of the rating card so far. */
  private hard = 0;
  private fun = 0;
  private felt = new Set<Feeling>();
  private could: Could | null = null;
  /** Comments not saved yet, by fight: another go, or the host going on, doesn't lose them. */
  private words = new Map<string, string>();
  /** The rules picked for the next go. They wait for that go: the one that is on, or is watched back, keeps those it began with. */
  private rules: Trial | null = null;
  /** The rules picked last, which the hall begins with, alone. Before any pick they are those of the next sitting. */
  private picked: Trial = trialNamed(SESSION.rules)!;
  /** The hall has got its rules for who came in. */
  private settled = false;
  /** Every set of rules is offered, not only the few nearest. */
  private allRules = false;
  /** The fight they come from, or the one the great door had when the hall began anew: it is turned to that. */
  private turnedTo: Challenge | null = null;
  /** On the way to the hall. */
  private leaving = false;
  /** The lobby's book lies open before this player. */
  private book = false;
  private picture: string | null = null;
  /** The fight whose log is open, over the list or the guess's card. */
  private logOf: Challenge | null = null;
  /** Taken as the go ended: what its report is made of. */
  private taken: { about: About; log: Promise<MatchLogFile | null>; /** By which rules, and how many knobs stood otherwise: the next match may have others by the time it is saved. */ trial?: string; tuned: number } | null = null;
  /** Saved, and sent once they leave the guess's card. */
  private told: { fight: Challenge; rating: FightRating; report: Promise<ReportFile>; picture: string | null } | null = null;

  constructor(private host: FightsHost) {
    const css = document.createElement('style');
    css.textContent = CSS;
    this.card.hidden = this.sign.hidden = true;
    this.card.setAttribute('role', 'dialog');
    this.signButton = this.button('Leave', () => { if (inLobby(host.world)) this.openBook(); else if (this.run.watching) this.watchEnd(); else this.run.ask = 'list'; });
    this.bar.append(h('i'));
    this.bar.addEventListener('click', (e) => { const r = this.bar.getBoundingClientRect(); this.seek(((e.clientX - r.left) / r.width) * this.run.length); });
    this.pad.strip.addEventListener('click', (e) => { const r = this.pad.strip.getBoundingClientRect(); this.seek(((e.clientX - r.left) / r.width) * this.run.length); });
    this.replay.append(this.pad.strip, this.bar, this.time, this.button(`Skip ${SKIP} s (→)`, () => this.seek(this.run.at + SKIP), 'skip'), this.button(`Back ${SKIP} s (←)`, () => this.seek(this.run.at - SKIP), 'back'), h('span', 'pause', 'Click: pause'));
    const named = h('span', 'named'); named.append(this.signText, this.signTold, this.signRule, this.signHas);
    this.sign.append(named, this.replay, this.signButton);
    for (const el of [this.card, this.sign]) for (const kind of ['pointerdown', 'mousedown', 'contextmenu'] as const) el.addEventListener(kind, (e) => e.stopPropagation());
    document.body.append(css, this.card, this.sign, this.pad.scale);
    addEventListener('keydown', (e) => this.key(e), true);
    this.run.onLook = () => { this.picture = host.picture(); };
    // (the host went on while this player was still at the rating: it counts, if both answers were in)
    this.run.onNew = () => { if (this.run.ask === 'rate') this.save(); this.leave(); };
    void this.post.rest();
    doorNote.of = (f) => { const { players } = host.who(), r = this.ratedHere(f, players); return r && `${r.end === 'won' ? 'Won' : r.end === 'lost' ? 'Lost' : 'Stopped'}. You said: hard ${r.hard}, fun ${r.fun}`; };
  }

  /** The rating a fight has by the rules that are on now. */
  private ratedHere(f: Challenge, players: number): FightRating | undefined {
    const all = ratings(), rules = rulesOn()?.id;
    return rules ? sessionRated(all, f, rules, players) : standing(all, f, players);
  }

  /** What is on the screen now: in the lobby the open book, else what the fights ask. */
  private get now(): Ask | null { return inLobby(this.host.world) ? (this.book ? 'list' : null) : this.run.ask; }

  openBook(): void { this.book = true; }
  /** False if it lay shut already. */
  shutBook(): boolean { if (!this.book) return false; this.book = false; this.logOf = null; this.letGo(); return true; }
  /** Everybody goes in by a door of the lobby, by the hall's rules, which are on already. */
  goIn(): void {
    const w = this.host.world, by = inLobby(w) && doorOpening(w);
    this.book = false; this.rules = null;
    if (!by) return;
    this.turnedTo = fightBehind(w, by.door) ?? null;
  }

  /** The next go is by these rules: they are on from now, in a match once it goes on to another room. True: it has to. */
  private useRules(t: Trial): boolean { if (this.host.rules(t)) return true; playBy(t); this.host.tuned(); return false; }

  /** In the hall the rules are on at once. Where they put something in your hands, or took it away, and always in a match, the hall begins anew with them. */
  private ruleHall(t: Trial): void {
    const gear = (): number => findTunable('front.gear')!.get(), had = gear(), great = fightBehind(this.host.world, 0);
    if (t === rulesOn()) return;
    if (!this.useRules(t) && gear() === had) return;
    this.turnedTo = great ?? this.turnedTo;
    this.host.toLobby();
  }

  /** As they come into the hall: its rules, unless the player's own tuning says otherwise, and the great door as it was. */
  private settle(who: Who): void {
    if (!this.settled) {
      this.settled = true; this.leaving = false;
      // (picked in a fight that they left by the menu, or from before)
      const waits = this.rules; this.rules = null;
      if (waits ? who.leads : who.players === 1 && rulesOn() === TODAY) this.ruleHall(waits ?? this.picked);
    }
    // (shutting the book lets go of every press, this one too)
    if (this.book || !who.leads || !this.turnedTo || fightBehind(this.host.world, 0) || this.host.master()?.fight) return;
    this.host.turn(this.turnedTo); this.turnedTo = null;
  }

  /** The world waits for an answer. */
  get holds(): boolean { const who = this.host.who(); this.run.check(this.host.world, who); return who.players === 1 && (this.now !== null || (this.pad.waits && this.run.watching && !this.run.ahead)); }

  get watching(): boolean { return this.run.watching; }

  /** Seat 0's moves while the last go is shown again. */
  input(): PlayerInput | null { return this.run.input(this.host.world); }

  /** The replay is to run ahead: steps are taken without waiting for their time. */
  get ahead(): boolean { return this.run.ahead; }

  step(played: PlayerInput): void {
    const before = this.run.ask;
    const ahead = this.run.ahead;
    this.run.step(this.host.world, played, this.host.who());
    if (this.pad.on && this.run.watching && !ahead) this.pad.step(this.host.world.clock[0]);
    if (this.run.ask === 'rate' && before !== 'rate' && !this.taken) this.take();
  }

  /** Every frame. */
  frame(): void {
    const { run, host } = this;
    const who = host.who();
    run.check(host.world, who);
    if (this.pad.on && !run.watching) this.drawn();
    const lobby = inLobby(host.world), live = (lobby || host.world.mode.id === 'challenge') && !host.covered(), ask = live && (lobby || run.fight) ? this.now : null;
    if (!lobby) { this.book = this.settled = false; }
    else if (live) this.settle(who);
    // (no fight here: one is picked in the hall)
    if (live && !lobby && !run.fight && who.leads && !this.leaving) { this.leaving = true; host.toLobby(); return; }
    // (not under somebody's hands while they write)
    if (!(document.activeElement instanceof HTMLTextAreaElement && this.card.contains(document.activeElement))) { const m = host.master(); this.ready = `${m?.fight?.id ?? ''} ${m?.here ?? ''}`; }
    this.sign.hidden = !live || ask === 'list' || (ask !== null && who.players === 1);
    this.sign.classList.toggle('hall', lobby);
    if (!this.sign.hidden && lobby) {
      const text = `Rules in the hall: ${rulesOn()?.name ?? (who.leads ? 'your own tuning' : 'the host\'s own tuning')}`;
      if (this.signText.textContent !== text) this.signText.textContent = text;
      if (this.signButton.textContent !== 'Change') this.signButton.textContent = 'Change';
      this.signRule.textContent = this.signTold.textContent = this.signHas.textContent = ''; this.signButton.hidden = !who.leads; this.replay.hidden = true;
    } else if (!this.sign.hidden) {
      const now = challengeNow(host.world), trial = rulesOn();
      const text = !run.fight ? 'Whoever hosts picks a fight' : this.pad.on ? run.fight.name : run.watching ? `Watching: ${run.fight.name}` : now?.over && !who.leads ? `${run.fight.name}. Whoever hosts picks the next`
        : `${run.fight.name}${trial?.id ? ` (trial: ${trial.name})` : ''}`, act = this.pad.on ? 'Done' : run.watching ? 'Stop' : 'Leave';
      // (over a card it would only lead away from the answers)
      this.signButton.hidden = ask !== null;
      this.replay.hidden = !run.watching;
      this.sign.classList.toggle('replaying', run.watching); this.sign.classList.toggle('drawing', this.pad.on); this.sign.classList.toggle('waits', this.pad.waits);
      this.pad.frame(run.at, run.length);
      if (run.watching) {
        const told = `${clockText(run.at)} / ${clockText(run.length)}`;
        if (this.time.textContent !== told) this.time.textContent = told;
        this.bar.style.setProperty('--at', `${(100 * run.at / run.length).toFixed(1)}%`);
      }
      if (this.signText.textContent !== text) this.signText.textContent = text;
      const straw = now && !run.watching ? strawText(host.world) : null;
      const rule = now?.fight.post && !now.over ? postText(host.world, now.fight.ready ?? 0) : straw && now && now.secs > RULE_FOR ? straw.text : run.watching ? '' : run.fight?.rule ?? '';
      if (this.signRule.textContent !== rule) this.signRule.textContent = rule;
      const told = this.pad.on ? this.pad.says : straw?.warn ? straw.warn : now && !now.over ? (mineNow(host.world)?.next?.cracks ? '' : pieceSays(host.world, now.fight)?.text) || mineText(host.world) || (pieceSays(host.world, now.fight)?.text ?? (this.falls(host.world, who.seat) ? 'Fall back through the door! They can\'t follow yet.' : '')) : '';
      if (this.signTold.textContent !== told) this.signTold.textContent = told;
      const has = now && !now.over ? boonText(host.world, who.seat) : '';
      if (this.signHas.textContent !== has) this.signHas.textContent = has;
      if (this.signButton.textContent !== act) this.signButton.textContent = act;
    }
    // (a panel over the card only hides it)
    if (this.now !== 'list' && this.now !== 'guess') this.logOf = null;
    const show = ask ? `${this.logOf?.id ?? ''} ${ask} ${run.fight?.id} ${who.players} ${who.leads} ${ask === 'list' || ask === 'guess' ? this.ready : ''} ${ask === 'list' && who.players > 1 ? rulesOn()?.id : ''}` : '';
    if (show === this.shown) return;
    this.shown = show;
    this.card.hidden = !ask;
    if (ask) this.draw();
  }

  private fellAt = -1e9; private fellIn = -1;
  /** Is this wizard to be told to fall back, now or a moment ago in the same room? It stays long enough to be read. */
  private falls(w: World, seat: number): boolean {
    const t = w.clock[0];
    if (!w.post) return false;
    const room = roomAt(w, w.bodies.x[seat]);
    if (fallsBack(w, seat)) { this.fellAt = t; this.fellIn = room; }
    return room === this.fellIn && t >= this.fellAt && t - this.fellAt < T(1.5);
  }

  private draw(): void {
    const ask = this.now!;
    if (this.logOf) { this.card.className = 'cf list'; this.card.replaceChildren(...this.log(this.logOf)); return; }
    const book = ask === 'list' && inLobby(this.host.world);
    this.card.className = book ? 'cf list' : 'cf card';
    this.card.replaceChildren(...(book ? this.list() : ask === 'list' ? this.pause() : ask === 'looks' ? this.looks() : ask === 'rate' ? this.rate() : this.guess()));
  }

  private take(): void {
    this.taken = { trial: rulesOn()?.id, tuned: Object.keys(overrides()).length, about: this.host.about(), log: this.host.log().catch((err: unknown) => { console.error('no recording of the fight', err); return null; }) };
  }

  /** The guess's card is left: the rating goes out. */
  private leave(): void {
    // (a box still being written in says so as it loses the keys, also where a friend began the next fight)
    if (this.card.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    // (the drawing of a rating that is saved goes with it, however the replay is left)
    if (this.told && this.pad.on) this.drawn();
    const told = this.told;
    this.told = this.taken = null;
    this.hard = this.fun = 0; this.felt.clear(); this.could = null;
    this.line = null; this.pad.end();
    this.letGo();
    if (told) void told.report.then((r) => this.post.send(r, told.picture));
    if (told && (told.rating.met || told.rating.why)) this.host.rated(told.rating, told.fight);
  }

  private play(f: Challenge): void {
    this.leave();
    if (this.rules) this.useRules(this.rules);
    this.rules = null;
    if (inLobby(this.host.world)) { this.shutBook(); this.turnedTo = null; this.host.turn(f); return; }
    this.turnedTo = f;
    this.begin(f);
  }
  private watch(): void { this.run.watch(); this.letGo(); this.begin(this.run.fight!); }
  /** The last go is shown again, and they draw over it. */
  private draws(): void { this.pad.begin(this.run.from, this.line); this.watch(); }
  /** They have drawn: the line goes with the rating, also where that is saved already. */
  private drawn(): void {
    const line = this.pad.end();
    if (!line) return;
    this.line = line;
    if (this.told) { this.told.rating.line = line; this.keep(this.told); }
    this.shown = '';
  }
  /** Offline the world is this fight's at once; online, once everybody's page has it. */
  private begin(f: Challenge): void { this.host.play(checkpointOf(f)); if (challengeNow(this.host.world)?.fight === f && this.host.world.clock[0] === 0) this.run.check(this.host.world, this.host.who(), true); }
  /** The keys held while the world stood still are let go of; with friends it never stood still. */
  private letGo(): void { if (this.host.who().players === 1) this.host.release(); }
  private seek(secs: number): void { if (this.run.watching && this.run.seek(secs)) this.begin(this.run.fight!); }
  private watchEnd(): void { this.run.stopWatching(); this.letGo(); }
  private toLobby(): void {
    this.leave();
    if (this.rules) this.useRules(this.rules);
    this.rules = null;
    this.turnedTo = this.run.fight ?? this.turnedTo;
    this.host.toLobby();
  }
  /** Done with this go: whoever leads takes everybody to the hall, the others wait for them. */
  private done(): void { if (this.host.who().leads) this.toLobby(); else { this.leave(); this.run.ask = null; } }

  /** What one can do in the middle of a fight. */
  private pause(): Node[] {
    const who = this.host.who(), f = this.run.fight!, row = h('div', 'row');
    if (this.run.on) row.append(this.button('Back to the fight', () => { this.run.ask = null; this.letGo(); }, 'main'), this.button('Stop here and rate it', () => { this.take(); this.run.stop(this.host.world, this.host.who()); }));
    else row.append(this.button('Close', () => { this.run.ask = null; this.letGo(); }));
    if (who.leads) row.append(this.button('Begin it again', () => this.play(f)), this.button('To the hall of doors', () => this.toLobby()));
    return [h('h2', '', f.name), ...(who.leads ? [] : [h('p', 'dim', 'Whoever hosts picks the next fight, or takes everybody to the hall of doors.')]), ...(who.leads ? this.trials() : []), row];
  }

  /** The rounds in the order they are listed: first those made for as many as play, and of the others alone those for one. */
  private rounds(): { fit: readonly Round[]; other: readonly Round[] } {
    const n = this.host.who().players === 1 ? 1 : 2, fits = (r: Round): boolean => (r.players ?? 1) === n;
    return { fit: ROUNDS.filter(fits), other: ROUNDS.filter((r) => !fits(r)) };
  }

  /** The next of the play session's, while they go by its rules or through its fights. */
  private planned(): Challenge | undefined {
    const last = this.run.fight, rules = this.trial();
    return this.host.who().players === 1 && (rules === SESSION.rules || (last && SESSION.fights.includes(last))) ? sessionNext(ratings(), last, rules) : undefined;
  }

  /** The next one not rated yet; one made for another number of players only when they pick it. */
  private next(): Challenge | undefined {
    const all = ratings(), { players } = this.host.who(), every = this.rounds().fit.flatMap((r) => r.fights);
    const planned = this.planned();
    if (planned) return planned;
    const step = nextStep(all, every, this.kind(this.run.fight), players, this.trial());
    if (step) return step;
    const fights = every.filter((f) => !f.step), at = this.run.fight ? fights.indexOf(this.run.fight) : -1;
    const open = fights.filter((f) => !standing(all, f, players) && !byTrial(all, f, players));
    return open.find((f) => fights.indexOf(f) > at) ?? open[0];
  }

  /** Which rules the next go is by ('' today's): the steps climbed by each are counted apart. */
  private trial(): string { return (this.rules ?? rulesOn())?.id ?? ''; }
  /** The kind this fight is a step of. */
  private kind(f: Challenge | null): Kind | undefined { return f?.step && kindsOf(roundOf(f).fights).find((k) => k.of === f.step!.of); }

  private list(): Node[] {
    const all = ratings(), who = this.host.who(), { fit, other } = this.rounds(), fits = fit.flatMap((r) => r.fights), off = guessesOff(all, fits, who.players), next = this.next();
    const planned = this.planned(); // (one button stands out at a time)
    const top = h('div', 'row'), scroll = h('div', 'scroll');
    if (next) top.append(this.button(`Turn the great door to: ${next.name}`, () => this.play(next), planned ? '' : 'main'));
    top.append(this.button('Close (Esc)', () => this.shutBook()));
    const one = (n: number): string => n.toFixed(1);
    if (off) scroll.append(h('p', '', `${off.n} of ${fits.length} rated. The guesses are off by ${one(off.hard)} on how hard and ${one(off.fun)} on fun, out of 5${Math.abs(off.harder) >= 0.3 ? `; the fights are ${off.harder > 0 ? 'harder' : 'easier'} than guessed` : ''}.`));
    scroll.append(...this.session(planned));
    const theirs = this.masters(all);
    if (theirs.length) scroll.append(h('h3', '', 'Made for you by the game master'), ...theirs.map((f) => this.fightLine(f, all, who)));
    for (const r of [...fit, ...other]) {
      scroll.append(h('h3', '', `For ${r.players === 2 ? 'two wizards' : 'one wizard'}, made ${r.made} by ${r.by}${kindsOf(r.fights).length ? '. Each has six steps, with more or stronger enemies in each' : ''}`));
      for (const k of kindsOf(r.fights)) scroll.append(this.steps(k));
      scroll.append(...r.fights.filter((q) => !q.step).map((f) => this.fightLine(f, all, who)));
    }
    return [
      h('h2', '', 'The book of fights'),
      h('p', 'dim', `Pick a fight and the great door turns to it. It opens once everybody stands on its step. You say how hard it looks, fight it, then rate it, and only then see what its builder guessed.${who.players > 1 ? ' You can also pick the fights made for one, with the same enemies: those ratings are kept apart from the ones you give alone.' : ''}`),
      ...this.trials(), ...(top.childElementCount ? [top] : []), scroll,
    ];
  }

  private fightLine(f: Challenge, all: readonly FightRating[], who: Who): Node {
    const b = this.button('', () => this.play(f), 'fight'), done = standing(all, f, who.players), other = byTrial(all, f, who.players), g = f.guess, line = h('div', 'line');
    b.append(h('span', '', f.name), h('span', '', done ? `hard ${done.hard} (guessed ${g.hard}), fun ${done.fun} (guessed ${g.fun})` : other ? `by trial rules: hard ${other.hard}, fun ${other.fun}` : 'not rated'));
    line.append(b, ...(all.some((r) => r.id === f.id) ? [this.logButton(f)] : []));
    return line;
  }

  /** The game master's fights: the one that waits, the one the great door has (a friend's page knows of no other), then those rated on this machine, the newest first. */
  private masters(all: readonly FightRating[]): Challenge[] {
    const seen = new Map<string, Challenge>();
    for (const f of [this.host.master()?.fight, this.host.world.made]) if (f) seen.set(f.id, f);
    for (const r of [...all].reverse()) if (r.made && !seen.has(r.id)) { const f = readMade(r.made); if (typeof f !== 'string') seen.set(f.id, f); }
    return [...seen.values()];
  }

  /** The fights chosen for the next sitting, which are the six small doors'. Alone only: with friends those hold fights for two. */
  private session(next: Challenge | undefined): Node[] {
    if (this.host.who().players > 1) return [];
    const all = ratings(), row = h('div', 'row session');
    row.append(...SESSION.fights.map((f, k) => {
      const r = sessionRated(all, f, this.trial());
      return this.button(`${k + 1}. ${f.name}${r ? `: hard ${r.hard}, fun ${r.fun}` : ''}`, () => this.play(f), f === next ? 'main' : '');
    }));
    return [h('h3', 'now', SESSION.name), h('p', 'dim', SESSION.says), row];
  }

  /** A kind of fight with a button for each of its steps, and what is known of it so far. */
  private steps(k: Kind): Node {
    const all = ratings(), who = this.host.who(), trial = this.trial(), { next } = climb(all, k, who.players, trial), line = h('div', 'line steps');
    const buttons = k.steps.map((f) => {
      const went = wentAt(all, f, who.players, trial), b = this.button(String(f.step!.n), () => this.play(f), `${went ?? ''}${f === next && offered(k) ? ' next' : ''}`);
      b.title = `${f.name}${went ? `: ${went}` : ''}`; b.setAttribute('aria-label', b.title);
      return b;
    });
    line.append(h('span', 'of', k.of), ...buttons, h('span', 'known', climbText(all, k, who.players, trial)));
    // (the log of the step rated last)
    const last = all.filter((r) => k.steps.some((f) => f.id === r.id)).at(-1), of = last && k.steps.find((f) => f.id === last.id);
    if (of) line.append(this.logButton(of));
    return line;
  }

  /** Which rules the next go is fought by, and the hall is under at once. With friends whoever hosts picks them. */
  private trials(): Node[] {
    if (!this.host.who().leads) return [h('p', 'dim', `Rules: ${rulesOn()?.name ?? 'the host\'s own tuning'}. Whoever hosts picks them.`)];
    const box = h('div'), row = h('div', 'row trials'), on = this.rules ?? rulesOn(), every = [TODAY, ...TRIALS];
    const all = this.allRules ? every : every.filter((t) => t === TODAY || t.id === SESSION.rules || t === on);
    // (only this box changes: what was written or answered beside it stays)
    const again = (open: boolean): void => { this.allRules = open; box.replaceWith(...this.trials()); };
    row.append(h('span', '', inLobby(this.host.world) ? 'Rules, here and behind every door:' : 'Rules for the next go:'), ...all.map((t) => {
      const b = this.button(t.name, () => {
        this.picked = t;
        if (inLobby(this.host.world)) this.ruleHall(t); else this.rules = t;
        again(false);
        if (this.now === 'list' || this.run.fight?.step) this.draw();
      }, t === on ? 'on' : '');
      b.setAttribute('aria-pressed', String(t === on));
      return b;
    }));
    row.append(this.button(this.allRules ? 'Fewer' : `Other rules (${every.length - all.length})`, () => again(!this.allRules)));
    box.append(row, h('p', 'dim', on?.says ?? 'The Tune panel has these knobs set some other way.'));
    if ((on?.set['front.gear'] ?? 0) >= 3) { const arms = h('div', 'row'); arms.append(this.button('Choose your weapons (I)', () => this.host.weapons())); box.append(arms); }
    return [box];
  }

  private logButton(f: Challenge): HTMLButtonElement { const b = this.button('Log', () => { this.logOf = f; }); b.setAttribute('aria-label', `Log: ${f.name}`); return b; }

  /** The fight's story so far: guess, ratings and notes, with the game's changes in between, and a place for one more note. */
  private log(f: Challenge): Node[] {
    const list = h('ul', 'log'), scroll = h('div', 'scroll'), write = h('div', 'write'), row = h('div', 'row'), words = h('textarea'), key = `log ${f.id}`, setup = setupOf(f), open = knows(ratings(), f);
    const entries = fightLog(f, roundOf(f), { ratings: together(KEPT_RATINGS, ratings()), notes: together(KEPT_NOTES, notesHere()), changes: CHANGES });
    for (const e of entries) {
      const li = h('li', e.kind === 'change' ? 'change' : e.kind === 'made' ? '' : 'said');
      li.append(h('span', 'day', new Date(e.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(e.at.length === 10 ? { timeZone: 'UTC' } : {}) })));
      if (e.kind === 'made') li.append(`Made by ${e.by}. ${open ? `Guessed: looks ${e.guess.looks}, hard ${e.guess.hard}, fun ${e.guess.fun}` : 'It has changed since you rated it: rate it again to see the guess'}`);
      else if (e.kind === 'change') li.append(`The game changed: ${e.change.line}`);
      else {
        const r = e.kind === 'rating' ? e.rating : null, said = e.kind === 'rating' ? e.rating.words : e.note.words, n = e.since.length;
        li.append(r ? `Rated${r.trial ? ` by trial rules (${trialNamed(r.trial)?.name ?? r.trial})` : ''}: ${r.looks ? `looks ${r.looks}, ` : ''}hard ${r.hard}, fun ${r.fun}${r.felt?.length ? `, felt ${r.felt.join(', ').toLowerCase()}` : ''}. ${wentText(r)}${r.could ? `. Could you have won it? ${COULD[r.could]}` : ''}${r.players > 1 ? `, ${r.players} played` : ''}${r.setup === setup ? '' : '. The fight was set up differently then'}` : e.kind === 'note' && e.note.by !== 'the player' ? `Note by ${e.note.by}` : 'Note');
        if (said) li.append(h('p', '', said));
        if (r?.why) li.append(h('p', '', `On the choice: ${r.why}`));
        if (n) li.append(h('p', 'dim', `${n} change${n === 1 ? '' : 's'} since`));
      }
      list.append(li);
    }
    words.maxLength = WORDS_MAX; words.value = this.words.get(key) ?? ''; words.placeholder = 'Add a note on this fight';
    const save = this.button('Save note', () => this.note(f, key), 'main');
    save.disabled = !words.value.trim();
    words.addEventListener('input', () => { this.words.set(key, words.value); save.disabled = !words.value.trim(); });
    write.append(words, save);
    row.append(this.button('Back', () => { this.logOf = null; }));
    scroll.append(list);
    // (the newest is what they came for)
    requestAnimationFrame(() => { scroll.scrollTop = scroll.scrollHeight; });
    return [h('h2', '', f.name), scroll, write, h('p', 'dim', 'Saving sends your note with the game\'s version, and your browser and graphics card. No name.'), row];
  }

  private note(f: Challenge, key: string): void {
    const words = this.words.get(key)?.trim();
    if (!words) return;
    const about = this.host.about(), id = newReportId(), noted: FightNote = { fight: f.id, at: new Date().toISOString(), by: 'the player', words, build: BUILD_COMMIT, ...BUILT, report: id };
    // (without room for it here, it still goes out)
    saveNote(noted);
    this.words.delete(key);
    const report: ReportFile = { ...makeReport(`NOTE ON A FIGHT: ${f.name} (${f.id})\n${words}`, id, about, null), noted };
    void this.post.keep(report, null).then(() => this.post.send(report, null));
    this.draw();
  }

  private looks(): Node[] {
    const past = h('div', 'row');
    past.append(this.button('Skip (0)', () => this.looked(0)));
    return [h('h2', '', this.run.fight!.name), ...this.made(), ...this.ruled(), h('p', '', 'How hard does this look?'), this.five(HARD, () => 0, (n) => this.looked(n)), past];
  }
  /** Said where a fight is made for another number than play. */
  private made(): Node[] {
    const n = madeFor(this.run.fight!), { players } = this.host.who();
    return n === players ? [] : [h('p', 'dim', `Made for ${n === 1 ? 'one wizard' : 'two wizards'}`)];
  }
  /** A fight's own rule, told before it begins. */
  private ruled(): Node[] { const { rule } = this.run.fight!; return rule ? [h('p', 'rule', rule)] : []; }
  private looked(n: number): void { this.run.looked(n); this.letGo(); }

  private rate(): Node[] {
    const who = this.host.who(), f = this.run.fight!, went = this.run.went!, row = h('div', 'row'), words = h('textarea');
    words.maxLength = WORDS_MAX; words.value = this.words.get(f.id) ?? ''; words.placeholder = 'How did it go, and what did you have to decide? As much as you like, or nothing.';
    words.addEventListener('input', () => { this.words.set(f.id, words.value); });
    const save = this.button('Save (Ctrl+Enter)', () => this.save(), 'main');
    const mark = (): void => { save.disabled = !this.hard || !this.fun; };
    mark();
    row.append(save, ...(who.leads ? [this.button('Fight again first', () => this.play(f))] : []), ...(who.players === 1 ? [this.button('Watch it back', () => this.watch())] : []), this.button('Don\'t rate', () => this.done()));
    return [
      h('h2', '', `${f.name}: ${went.end === 'won' ? 'you won' : went.end === 'lost' ? 'you lost' : 'stopped'}`), h('p', 'dim', wentText(went)),
      h('p', '', 'How hard was it?'), this.five(HARD, () => this.hard, (n) => { this.hard = n; mark(); }),
      h('p', '', 'How much fun was it?'), this.five(FUN, () => this.fun, (n) => { this.fun = n; mark(); }),
      h('p', '', 'What did it feel like? Any that fit, or none.'), this.feelings(),
      ...(went.end === 'lost' ? this.lost() : []), ...this.pressure(),
      words, row, h('p', 'dim', `Saving sends your answers with a recording of this fight, the game's version, and your browser and graphics card. No name.${who.players > 1 && isMade(f) ? ' If a game master is here, it reads them at once.' : ''}`),
    ];
  }

  /** Asked after a loss: hard, or not to be won? */
  private lost(): Node[] {
    const row = h('div', 'row'), says = Object.entries(COULD) as [Could, string][];
    const buttons = says.map(([c, name]) => this.button(name, () => { this.could = this.could === c ? null : c; mark(); }));
    const mark = (): void => says.forEach(([c], k) => { buttons[k].classList.toggle('on', c === this.could); buttons[k].setAttribute('aria-pressed', String(c === this.could)); });
    row.append(...buttons); mark();
    return [h('p', '', 'Could you have won it?'), row, h('p')];
  }

  private save(): void {
    if (!this.hard || !this.fun || this.run.ask !== 'rate') return;
    const f = this.run.fight!, id = newReportId(), { about, log, trial, tuned } = this.taken!, picture = this.picture, who = this.host.who();
    const rating = this.run.rate(this.hard, this.fun, this.words.get(f.id) ?? '', id, who, ratings().find((r) => r.id === f.id && r.setup === setupOf(f) && r.looks)?.looks);
    if (cheatsOf(this.host.world)) rating.cheats = true;
    if (tuned) rating.tuned = tuned;
    if (trial) rating.trial = trial;
    if (this.could && rating.end === 'lost') rating.could = this.could;
    if (this.line) rating.line = this.line;
    if (this.felt.size) rating.felt = FEELINGS.filter((q) => this.felt.has(q));
    saveRating({ ...rating, ...BUILT });
    this.words.delete(f.id);
    this.told = { fight: f, rating, picture, report: log.then((l) => ({ ...makeReport(ratingText(rating, f), id, about, l), rated: rating })) };
    void this.told.report.then((r) => this.post.keep(r, picture));
    this.host.rated(rating, f);
  }

  /** More was said of a rating that is saved: its report says it too. */
  private keep(told: NonNullable<ChallengePanel['told']>): void {
    const { rating: r, fight: f } = told;
    saveRating({ ...r, ...BUILT });
    told.report = told.report.then((rep) => ({ ...rep, note: ratingText(r, f), rated: { ...r } }));
    void told.report.then((rep) => this.post.keep(rep, told.picture));
  }

  /** The pressure they felt, drawn over the replay: alone, as only then it is kept. */
  private pressure(): Node[] {
    if (this.host.who().players !== 1) return [];
    const row = h('div', 'row');
    row.append(this.button(this.line ? 'Draw it again' : 'Draw it while the fight plays again', () => this.draws()));
    return [h('p', '', 'How much pressure were you under, from start to end?'), ...(this.line ? [linePicture(this.line, this.run.length)] : []), row, h('p')];
  }

  private guess(): Node[] {
    const who = this.host.who(), told = this.told!, r = told.rating, f = this.run.fight!, g = f.guess, table = h('table'), next = this.next();
    const line = (cells: string[], tag: 'td' | 'th'): void => { const tr = h('tr'); tr.append(...cells.map((c) => h(tag, '', c))); table.append(tr); };
    line(['', 'you', 'guessed'], 'th');
    line(['It looked', r.looks ? HARD[r.looks - 1] : 'not said', HARD[g.looks - 1]], 'td');
    line(['It was', HARD[r.hard - 1], HARD[g.hard - 1]], 'td');
    line(['Fun', FUN[r.fun - 1], FUN[g.fun - 1]], 'td');
    const met = h('div', 'row'), why = h('textarea', 'why');
    let soon = 0;
    const keep = (): void => this.keep(told);
    why.maxLength = WORDS_MAX; why.value = r.why ?? ''; why.placeholder = 'Why, or why not? What did you decide instead?';
    // (`change` comes as the box is left, so before any button beside it does its work)
    why.addEventListener('input', () => { if (why.value.trim()) r.why = why.value.trim(); else delete r.why; clearTimeout(soon); soon = window.setTimeout(() => { if (this.told === told) keep(); }, 400); });
    why.addEventListener('change', () => { clearTimeout(soon); keep(); });
    const say: [Met, string][] = [['yes', 'Yes'], ['partly', 'Partly'], ['no', 'No']];
    const buttons = say.map(([m, name]) => {
      const b = this.button(name, () => {
        r.met = m;
        for (const o of buttons) o.classList.toggle('on', o === b);
        keep();
      });
      b.classList.toggle('on', r.met === m);
      return b;
    });
    met.append(...buttons);
    const row = h('div', 'row'), kind = this.kind(f), up = kind && offered(kind) && climb(ratings(), kind, who.players, this.trial()).next;
    const master = this.host.master(), ready = master?.fight, making = !ready && !!master?.here;
    if (ready && who.leads) row.append(this.button(`The game master's next: ${ready.name}`, () => this.play(ready), 'main'));
    if (next && who.leads) row.append(this.button(`Next: ${next.name}`, () => this.play(next), ready || making ? '' : 'main'));
    if (who.leads) row.append(this.button('Fight it again', () => this.play(f)));
    if (who.players === 1) row.append(this.button('Watch it back', () => this.watch()));
    row.append(this.logButton(f), ...(who.leads ? [] : [this.button('Close', () => this.done())]), ...(who.leads ? [this.button('To the hall of doors', () => this.toLobby(), making ? 'main' : '')] : []));
    return [
      h('h2', '', f.name), ...this.made(), ...(kind ? [h('p', '', `${kind.of}: ${climbText(ratings(), kind, who.players, this.trial())}`)] : []), table,
      // (the guess says where the edge of the whole kind should lie: told once it is found, or at once for a kind laid to rest, which nobody is asked to climb)
      ...(up ? [] : [h('p', '', `The choice it was meant to force: ${g.choice}`), h('p', 'dim', `Why they thought so: ${g.why}`)]),
      // (all steps of a kind have one choice: asked of each it would only be in the way)
      ...(kind ? [] : [h('p', '', 'Did you face that choice?'), met, why]), ...this.pressure(), ...this.trials(), ...(making ? [h('p', 'dim', `The game master may be making your next fight. It comes to ${who.leads ? 'this card, and to ' : ''}the great door in the hall.`)] : ready && !who.leads ? [h('p', 'dim', `The game master has a fight for you: ${ready.name}. It waits behind the great door in the hall, where whoever hosts can take you.`)] : []), row, ...(who.players > 1 && who.leads ? [h('p', 'dim', 'Give the others a moment to rate: the next fight begins for everybody.')] : []),
    ];
  }

  /** Five answers in a row; the one that `now` gives is lit. */
  private feelings(): HTMLElement {
    const row = h('div', 'five felt');
    row.append(...FEELINGS.map((q) => {
      const b = this.button(q, () => { if (!this.felt.delete(q)) this.felt.add(q); b.classList.toggle('on', this.felt.has(q)); b.setAttribute('aria-pressed', String(this.felt.has(q))); });
      b.title = FELT[q]; b.classList.toggle('on', this.felt.has(q)); b.setAttribute('aria-pressed', String(this.felt.has(q)));
      return b;
    }));
    return row;
  }
  private five(names: readonly string[], now: () => number, pick: (n: number) => void): HTMLElement {
    const row = h('div', 'five');
    const mark = (): void => { [...row.children].forEach((b, k) => b.classList.toggle('on', now() === k + 1)); };
    names.forEach((name, k) => { const b = this.button('', () => { pick(k + 1); mark(); }); b.append(h('i', '', String(k + 1)), name); row.append(b); });
    mark();
    return row;
  }

  private button(text: string, press: () => void, cls = ''): HTMLButtonElement {
    const b = h('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', () => { b.blur(); press(); });
    return b;
  }

  private key(e: KeyboardEvent): void {
    const lobby = inLobby(this.host.world);
    if ((!lobby && this.host.world.mode.id !== 'challenge') || this.host.covered()) return;
    const ask = this.now, typing = e.target instanceof HTMLTextAreaElement && this.card.contains(e.target);
    if (ask === 'rate' && e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); this.save(); return; }
    const n = /^(?:Digit|Numpad)([0-9])$/.exec(e.code)?.[1];
    if (typing) {
      // (its keys are neither the game's nor the menu's)
      e.stopImmediatePropagation();
      if (e.key === 'Escape') (e.target as HTMLElement).blur();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // (the book's own keys, Esc and X, are main3d.ts's: they have to come before the menu; its numbers are no rooms to go to)
    if (lobby) { if (ask && n !== undefined) { e.preventDefault(); e.stopImmediatePropagation(); } return; }
    const skip = e.code === 'ArrowRight' ? SKIP : e.code === 'ArrowLeft' ? -SKIP : 0;
    if (skip && this.run.watching) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.seek(this.run.at + skip); return; }
    // a number, here, never leads to another room
    if (n !== undefined) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat && ask && !this.logOf) this.digit(Number(n)); return; }
    if (e.repeat) return;
    if (this.pad.on && (e.code === 'Space' || e.key === 'Enter')) { e.preventDefault(); e.stopImmediatePropagation(); this.pad.press(); return; }
    if (ask === 'looks' && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.looked(0); }
    // (with a comment begun, Enter alone is taken for a new line in it)
    else if (ask === 'rate' && e.key === 'Enter' && !this.words.get(this.run.fight!.id) && !this.card.contains(document.activeElement)) { e.preventDefault(); e.stopImmediatePropagation(); this.save(); }
  }

  /** On the rating card the first number says how hard it was, the next how much fun. */
  private digit(n: number): void {
    if (n > 5) return;
    if (this.run.ask === 'looks') this.looked(n);
    else if (this.run.ask === 'rate' && n) { if (!this.hard) this.hard = n; else this.fun = n; this.draw(); }
  }

  /** What is asked now (scripts/fights-check.mjs). */
  get asks(): string | null { return this.now; }
}
