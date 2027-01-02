/**
 * What the field of rated fights asks a player, and when (sim challenge.ts plays the fights, challenge-panel.ts draws this and stops
 * the world while something is asked): how hard a fight looks as it stands before them, then, once it is over, how hard and how
 * much fun it was, and only then what its builder had guessed. It counts what the fight cost and keeps the player's moves, so the
 * fight can be watched back. It only reads the world.
 * why: design/2026-12-28-fights-to-rate
 */
import { ROUNDS, T, challengeNow, isMade, type Challenge, type Feeling, type PlayerInput, type Round, type World } from '@wizard-sim/sim';
import { lineText, type FeltLine } from './felt-line';
import { trialNamed } from './trial-rules';

export const FUN = ['Dull', 'So-so', 'Fine', 'Fun', 'Great'] as const;
export type Met = 'yes' | 'partly' | 'no';
/** What they say of a fight they lost: whether it could have been won. */
export const COULD = { yes: 'Yes, I know what I did wrong', practice: 'Maybe, with practice', no: 'No, it was too much' } as const;
export type Could = keyof typeof COULD;

/** What a player said of one fight, beside what it cost them. */
export interface FightRating {
  id: string;
  /** Which version of the fight (setupOf): a fight changed since is a new one. */
  setup: string;
  /** ISO time. */
  at: string;
  /** 1 to 5 each; `looks` is 0 where they passed over the question. */
  looks: number; hard: number; fun: number;
  /** What it felt like, as many of FEELINGS as fit; none where they passed over the question. */
  felt?: Feeling[];
  /** The pressure they felt through the fight, drawn while it was shown again. */
  line?: FeltLine;
  /** After a loss: could they have won it? */
  could?: Could;
  /** What they say of it in their own words, as many lines as they like. */
  words: string;
  /** Whether they met the choice the builder had in mind, once told of it. */
  met?: Met;
  /** Why they met it or didn't, or what they decided instead, in their own words. */
  why?: string;
  /** They had seen the guess before they rated: worth less to a comparison. */
  knew: boolean;
  /** How many played, whatever the fight is made for. `seat`: which of them this was. */
  players: number; seat: number;
  /** A cheat was on: it says nothing of the fight. */
  cheats?: boolean;
  /** Knobs of the Tune panel that weren't at the game's own value. */
  tuned?: number;
  /** The trial of other rules it was fought by (trial-rules.ts). */
  trial?: string;
  end: 'won' | 'lost' | 'stopped';
  /** s, health bars lost (falls and all), falls, and how many goes they had at it since the last rating. */
  secs: number; lost: number; falls: number; goes: number;
  /** The whole fight, where it is in no list: the game master's (sim made.ts). */
  made?: Challenge;
  /** The report it went out with. */
  report: string;
}

/** A short mark of who stands where and when they come. */
export function setupOf(f: Challenge): string {
  const text = JSON.stringify([f.start, f.rocks, f.sees, f.sudden, f.groups, ...(f.tough ? [f.tough] : []), ...(f.thorns ? [f.thorns] : []), ...(f.indoors ? ['indoors'] : []), ...(f.ready === undefined ? [] : [`ready ${f.ready}`]), ...(f.hurls ? ['hurls'] : []), ...(f.spent ? [f.spent] : []), ...(f.twist ? [f.twist] : []), ...(f.roams ? ['roams'] : []), ...(f.again ? [f.again] : []), ...(f.sends ? [f.sends] : []), ...(f.stone ? [f.stone] : []), ...(f.outside ? ['outside'] : []), ...(f.push ? [f.push] : []), ...(f.might ? [f.might] : []), ...(f.post ? [f.post] : []), ...(f.straw ? [f.straw] : []), ...(f.rooms ? [f.rooms, f.doors, f.dark] : []), ...(f.things ? [f.things] : []), ...(f.acts ? [f.acts] : []), ...(f.mine ? [f.mine] : []), ...(f.water ? [f.water] : [])]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}
/** (a made fight is a round of its own) */
export const roundOf = (f: Challenge): Round => ROUNDS.find((r) => r.fights.includes(f)) ?? { made: f.made ?? '', by: 'the game master', ...(f.players ? { players: f.players } : {}), fights: [f] };
/** How many wizards a fight is made and guessed for. */
export const madeFor = (f: Challenge): number => roundOf(f).players ?? 1;

/** A fight's rating by so many players: the first one given without knowing the guess, or else the first. Those of a fight changed since, or made with cheats or by a trial's rules, don't count: the guess is for the game as it is. */
export function standing(all: readonly FightRating[], f: Challenge, players = 1): FightRating | undefined {
  const mine = all.filter((r) => r.id === f.id && r.setup === setupOf(f) && r.players === players && !r.cheats && !r.trial);
  return mine.find((r) => !r.knew) ?? mine[0];
}

/** The newest rating given by a trial's rules, as it is now and by so many players. */
export const byTrial = (all: readonly FightRating[], f: Challenge, players = 1): FightRating | undefined =>
  all.filter((r) => r.trial && r.id === f.id && r.setup === setupOf(f) && r.players === players && !r.cheats).at(-1);

/** Has the player rated this fight, and so seen its guess? */
export const knows = (all: readonly FightRating[], f: Challenge): boolean => all.some((r) => r.id === f.id && r.setup === setupOf(f));

/** How far the guesses were off so far in fights fought by as many as they are made for, in steps of the five, or null before the first rating. `harder`: above 0 the fights were harder than guessed. */
export function guessesOff(all: readonly FightRating[], fights: readonly Challenge[], players = 1): { n: number; hard: number; fun: number; harder: number } | null {
  const pairs = fights.flatMap((f) => { const r = madeFor(f) === players ? standing(all, f, players) : undefined; return r ? [[r, f.guess] as const] : []; }), n = pairs.length;
  if (!n) return null;
  const mean = (of: (r: FightRating, g: Challenge['guess']) => number): number => pairs.reduce((s, [r, g]) => s + of(r, g), 0) / n;
  return { n, hard: mean((r, g) => Math.abs(r.hard - g.hard)), fun: mean((r, g) => Math.abs(r.fun - g.fun)), harder: mean((r, g) => r.hard - g.hard) };
}

const plural = (n: number, what: string): string => `${n} ${what}${n === 1 ? '' : 's'}`;
export const wentText = (r: Pick<FightRating, 'end' | 'secs' | 'lost' | 'falls' | 'goes'>): string =>
  `${r.end === 'won' ? 'Won' : r.end === 'lost' ? 'Lost' : 'Stopped'} after ${r.secs} s, ${r.lost.toFixed(1)} health bars lost, ${plural(r.falls, 'fall')}${r.goes > 1 ? `, go ${r.goes}` : ''}`;

/** The report's note: the whole rating in words. */
export function ratingText(r: FightRating, f: Challenge): string {
  const g = f.guess, round = roundOf(f);
  return [
    `RATED FIGHT: ${f.name} (${f.id}, setup ${r.setup}, made ${round.made} by ${round.by})`,
    ...(r.players > 1 ? [`WITH FRIENDS: ${r.players} played, this is player ${r.seat + 1}`] : []),
    ...(r.players !== madeFor(f) ? [`NOT AS MADE: the guess is for ${madeFor(f) === 1 ? 'one' : 'two'}`] : []),
    ...(r.trial ? [`WITH TRIAL RULES: ${trialNamed(r.trial)?.name ?? 'gone since'} (${r.trial})`] : []),
    ...(r.cheats ? ['WITH CHEATS ON'] : []), ...(r.tuned ? [`With ${plural(r.tuned, 'knob')} tuned (the recording says which)`] : []),
    wentText(r),
    `Looked ${r.looks || '?'} of 5 (guess ${g.looks}), was ${r.hard} of 5 (guess ${g.hard}), fun ${r.fun} of 5 (guess ${g.fun})${r.knew ? '. They knew the guess already' : ''}`,
    ...(r.felt?.length ? [`It felt: ${r.felt.join(', ').toLowerCase()}`] : []),
    ...(r.line ? [lineText(r.line)] : []),
    ...(r.could ? [`Could they have won it: ${COULD[r.could]}`] : []),
    ...(r.words ? [`In their words: ${r.words.replace(/\n/g, '\n  ')}`] : []),
    `The choice it was meant to force: ${g.choice} Met it: ${r.met ?? 'not said'}`,
    ...(r.why ? [`Why: ${r.why.replace(/\n/g, '\n  ')}`] : []),
  ].join('\n');
}

export type Ask = 'list' | 'looks' | 'rate' | 'guess';
/** s after a fight is set out until the first question, and after it is over until the second. With friends the world goes on, and the first is dropped this long after the fight has begun. */
const LOOK = 0.4, OVER = 0.8, LATE = 3;
/** s shown before the first thing the player did, when the fight is shown again. */
const LEAD = 1;
/** The most a comment holds, characters. */
export const WORDS_MAX = 20000;

/** Who is at this page: their seat, how many play, and whether they pick the fights. Alone the world waits for them. */
export interface Who { seat: number; players: number; leads: boolean }

type Went = Pick<FightRating, 'end' | 'secs' | 'lost' | 'falls' | 'goes'>;

export class ChallengeRun {
  ask: Ask | null = null;
  /** The fight that is on, or was last; null on the empty field. */
  fight: Challenge | null = null;
  /** How the go that is to be rated went. */
  went: Went | null = null;
  /** The last go is being shown again: its moves play, nobody asks. */
  watching = false;
  /** Called as a fight stands before the player, asked about or not. */
  onLook: () => void = () => {};
  /** Called as another go begins, with the last one's answers still in. */
  onNew: () => void = () => {};
  private looks = new Map<string, number>();
  private goes = new Map<string, number>();
  private tape: PlayerInput[] = [];
  private lost = 0;
  private falls = 0;
  private hp = 0;
  private down = false;
  private clock = -1;
  private back: Ask = 'rate';
  /** The tick a replay runs ahead to. */
  private to = 0;

  /** `knows`: they have rated this fight, so they know its guess. */
  constructor(private knows: (f: Challenge) => boolean) {}

  /** The last go is to be shown again, in the world that comes next. */
  watch(): void { if (this.ask === 'guess' || this.ask === 'rate') { this.back = this.ask; this.watching = true; this.to = this.from; } }

  /** The tick a replay begins at: just before the player first moved, cast or pressed anything. */
  get from(): number {
    const first = this.tape.findIndex((i) => i.buttons || i.press0 || i.press1 || i.moveX || i.moveY);
    return Math.max(0, first - T(LEAD));
  }
  /** How far the replay is, s from where it begins, and how long it is in all. */
  get at(): number { return Math.max(0, Math.max(this.clock, this.to) - this.from) / T(1); }
  get length(): number { return (this.tape.length - this.from) / T(1); }
  /** Go on from `secs` into the replay. True: that is behind, so the fight has to begin again first. */
  seek(secs: number): boolean {
    this.to = Math.min(this.tape.length, this.from + T(Math.max(0, secs)));
    return this.to < this.clock;
  }
  /** The replay hasn't come to where it is wanted: its steps are run without waiting for their time. */
  get ahead(): boolean { return this.watching && this.clock < this.to; }


  /** Every frame: has another go begun, or the field been emptied? `anew`: the world was just made for this fight. */
  check(w: World, who: Who, anew = false): void {
    const now = challengeNow(w), t = w.clock[0];
    if (now && now.fight === this.fight && t >= this.clock && !anew) return;
    if (!now && !this.fight && t >= this.clock) { this.clock = t; this.ask = w.mode.id === 'challenge' && who.leads ? 'list' : null; return; }
    if (!this.watching || !now) this.onNew();
    this.fight = now?.fight ?? null; this.clock = t; this.ask = null;
    this.lost = this.falls = 0; this.hp = w.bodies.hp[who.seat]; this.down = false;
    if (!now) { this.watching = false; this.went = null; this.ask = w.mode.id === 'challenge' && who.leads ? 'list' : null; return; }
    if (this.watching) return;
    this.tape = []; this.went = null;
    this.goes.set(now.fight.id, (this.goes.get(now.fight.id) ?? 0) + 1);
  }

  /** Enough of watching: back to the card it was asked from. */
  stopWatching(): void { if (this.watching) { this.watching = false; this.ask = this.back; } }

  /** Seat 0's moves for the next tick while the last go is shown again. */
  input(w: World): PlayerInput | null { return this.watching ? this.tape[w.clock[0]] ?? null : null; }

  /** After every step; `input` is what seat 0 played in it. */
  step(w: World, input: PlayerInput, who: Who): void {
    this.check(w, who);
    const now = challengeNow(w), t = w.clock[0], b = w.bodies, s = who.seat;
    if (!now || !this.fight) return;
    const was = this.clock;
    this.clock = t;
    if (this.watching) {
      if (t >= this.tape.length || (now.over && now.since >= OVER)) this.stopWatching();
      return;
    }
    if (who.players === 1) this.tape.push(input);
    const hp = Math.max(0, b.hp[s]), down = b.downed[s] > 0;
    if (down && !this.down) this.falls++;
    this.lost += Math.max(0, this.hp - hp);
    this.hp = hp; this.down = down;
    // (online a page that fell behind may come in late, or skip a tick)
    if (was < T(LOOK) && t >= T(LOOK) && !now.over) { this.onLook(); if (!this.looks.has(this.fight.id) && !this.knows(this.fight)) this.ask = 'looks'; }
    if (this.ask === 'looks' && who.players > 1 && now.secs > LATE) this.ask = null;
    if (now.over && now.since >= OVER && !this.went) this.end(w, now.over, who);
  }

  /** `n`: 1 to 5, or 0 to pass over it. */
  looked(n: number): void { if (this.ask === 'looks') { this.looks.set(this.fight!.id, n); this.ask = null; } }

  /** They have had enough of this go and rate it as it is. */
  stop(w: World, who: Who): void { if (this.fight && !this.went) this.end(w, 'stopped', who); }

  /** Is there a go to go back to, behind the list? */
  get on(): boolean { return !!this.fight && !this.went; }

  private end(w: World, end: Went['end'], who: Who): void {
    this.went = { end, secs: Math.round(challengeNow(w)!.secs), lost: Math.round((this.lost / w.bodies.maxHp[who.seat]) * 100) / 100, falls: this.falls, goes: this.goes.get(this.fight!.id) ?? 1 };
    this.ask = 'rate';
  }

  /** The rating is in: the guess may be seen. `looksBefore`: what an earlier rating said of its looks. */
  rate(hard: number, fun: number, words: string, report: string, who: Who, looksBefore = 0): FightRating {
    const f = this.fight!;
    const r: FightRating = {
      id: f.id, setup: setupOf(f), at: new Date().toISOString(), looks: this.looks.get(f.id) ?? looksBefore, hard, fun, words: words.trim(),
      knew: this.knows(f), players: who.players, seat: who.seat, ...this.went!, ...(isMade(f) ? { made: f } : {}), report,
    };
    this.goes.delete(f.id);
    this.ask = 'guess';
    return r;
  }
}
