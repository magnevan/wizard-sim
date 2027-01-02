/**
 * The game master for the fights to rate (gm/link.ts calls it in their room and in the hall of doors): tells how each go went and what the
 * player said of it, and takes the next fight, which then waits behind the hall's great door. With friends it sits beside one page, which passes its fights on (net/netplay.ts).
 * why: design/2027-01-01-a-game-master-for-the-fights
 */
import { KIND, MAX_SEATS, SIM_HZ, challengeNow, createWorld, doorOpening, fightFlaws, inLobby, isMade, loadRoom, readMade, standsBy, turnedToMade, type Challenge, type World, firstFoe } from '@wizard-sim/sim';
import { HARD } from '../judge';
import { COULD, FUN, wentText, type FightRating } from '../challenge-run';
import { rulesOn } from '../trial-rules';
import { FightTally, playerText } from './fight-stats';
import type { RatingSaid } from '../net/peer-msg';
import type { News } from './watch';

/** Goes that can still be asked about. */
const KEPT = 12;
/** The ratings told of at most, the newest. */
const TOLD = 16;
const secs = (ticks: number): number => Math.round(ticks / SIM_HZ);
/** In the fights' room or its lobby. */
export const atFights = (w: World): boolean => inLobby(w) || w.mode.id === 'challenge';
/** Who is in the game, by seat. */
const here = (w: World): number[] => Array.from({ length: MAX_SEATS }, (_, s) => s).filter((s) => w.seats.active[s]);
/** s after its end that a go is told of in a match: until then a friend's late input may still undo it. */
const SURE = 1;
const rules = (): string => rulesOn()?.name ?? 'knobs turned by hand';
const called = (f: Challenge): string => `${f.name} (${f.id})`;

/** A rating in a line or two, as the game master reads it. */
export function ratedText(r: RatingSaid & { made?: Challenge; trial?: string }, name = r.made?.name ?? r.id): string {
  return [`${name}: hard ${r.hard} (${HARD[r.hard - 1]}), fun ${r.fun} (${FUN[r.fun - 1]})${r.looks ? `, looked ${r.looks}` : ''}${r.felt?.length ? `, felt ${r.felt.join(', ').toLowerCase()}` : ''}. ${wentText(r)}${r.could ? `. Could it have been won? ${COULD[r.could]}` : ''}${r.met ? `. Met the choice it was made for: ${r.met}` : ''}`,
    ...(r.trial ? [`  by the rules ${r.trial}`] : []), ...(r.cheats ? ['  WITH CHEATS ON: it says nothing of the fight'] : []),
    ...(r.words ? [`  says: ${JSON.stringify(r.words)}`] : []), ...(r.why ? [`  on the choice: ${JSON.stringify(r.why)}`] : [])].join('\n');
}
export const ratingsText = (all: readonly FightRating[], n = TOLD): string => (all.length ? `${all.length} ratings on this machine, the newest last:\n${all.slice(-n).map((r) => `- ${ratedText(r)}`).join('\n')}` : 'Nothing rated on this machine yet.');

interface Go { fight: Challenge; n: number; began: number; rules: string; over: boolean }

/** Follows the goes at the fights. Only looks. */
export class FightsWatch {
  private go: Go | null = null;
  private last = -1;
  private tally = new FightTally();
  private goes = new Map<string, number>();
  private told: { id: string; how: string; text: string }[] = [];
  private hall = false;

  /** After a step that rollback made again. */
  again(w: World): void { if (this.go && !this.go.over && challengeNow(w)?.fight === this.go.fight) this.tally.note(w); }

  /** After a step that wasn't a replay's. */
  step(w: World): News[] {
    const out: News[] = [], t = w.clock[0], say = (text: string, wake = false): void => { out.push({ tick: t, text, wake }); };
    const now = challengeNow(w), anew = t < this.last || (!!now && now.fight !== this.go?.fight);
    this.last = t;
    if (this.go && !this.go.over && (anew || !now)) { say(`They left ${called(this.go.fight)} before it was over`, true); this.keep(w, 'left'); }
    if (inLobby(w) !== this.hall) { this.hall = !this.hall; if (this.hall) say('They are in the hall of doors', true); }
    if (!now) { this.go = null; return out; }
    if (anew || !this.go) {
      const n = (this.goes.get(now.fight.id) ?? 0) + 1;
      this.goes.set(now.fight.id, n); this.tally = new FightTally();
      this.go = { fight: now.fight, n, began: -1, rules: rules(), over: false };
      say(`They stand before ${called(now.fight)}${n > 1 ? `, go ${n}` : ''}`);
    }
    const go = this.go;
    if (go.over) return out;
    if (go.began < 0 && now.secs > 0) { go.began = t; this.tally.mark(w, 'the fight began'); }
    this.tally.step(w, true);
    if (!now.over || (here(w).length > 1 && now.since < SURE)) return out;
    const left = this.left(w), came = this.came(w), groups = go.fight.groups.length, unfolded = this.keep(w, now.over), players = unfolded.players;
    out.push({
      tick: t, wake: true, players,
      text: [`${now.over === 'won' ? 'WON' : 'LOST'} ${called(go.fight)}, go ${go.n}, by the rules "${go.rules}", in ${Math.round(now.secs)} s, after ${secs(Math.max(0, go.began))} s of getting ready${now.over === 'lost' ? `. ${left} enemies still stood, and ${came} of ${groups} groups had come` : ''}`, ...players.map(playerText)].join('\n  '),
    });
    return out;
  }

  private left(w: World): number { let n = 0; for (let i = firstFoe(w); i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0 && !standsBy(w.bodies.arch[i])) n++; return n; }
  /** (sim challenge.ts: a bit from 8 up for each group that has come) */
  private came(w: World): number { let n = 0; for (let bits = w.enc.state[1] >> 8; bits; bits >>= 1) n += bits & 1; return n; }

  private keep(w: World, how: string): { players: ReturnType<FightTally['done']> } {
    const go = this.go!, text = this.tally.unfolded(w, true);
    go.over = true;
    if (text) this.told = [...this.told, { id: go.fight.id, how: `${called(go.fight)}, go ${go.n}, ${how}`, text }].slice(-KEPT);
    return { players: this.tally.done(w) };
  }

  /** How the go that is on, or the last one (at `id`), unfolded. */
  fightText(w: World, id?: string): string {
    const go = this.go, text = go && !go.over && (!id || go.fight.id === id) ? this.tally.unfolded(w) : null;
    if (text) return `${called(go!.fight)}, going on:\n${text}`;
    const last = this.told.filter((q) => !id || q.id === id).at(-1);
    return last ? `${last.how}:\n${last.text}` : `No go${id ? ` at ${id}` : ''} to tell of yet.${this.told.length ? ` There are: ${[...new Set(this.told.map((q) => q.id))].join(', ')}` : ''}`;
  }

  text(w: World): string {
    const now = challengeNow(w);
    if (inLobby(w)) return `In the hall of doors for ${secs(w.clock[0])} s${here(w).length > 1 ? `, ${here(w).length} players` : ''}.`;
    if (!now || !this.go) return 'In the fights\' room, with no fight on.';
    return now.over ? `${called(now.fight)} is ${now.over}: they are at its cards, or looking about.` : now.secs ? `Fighting ${called(now.fight)}, ${Math.round(now.secs)} s in, ${this.left(w)} enemies about, health ${here(w).map((s) => `${here(w).length > 1 ? `player ${s + 1} ` : ''}${Math.round((100 * Math.max(0, w.bodies.hp[s])) / w.bodies.maxHp[s])}%`).join(', ')}.` : `Before ${called(now.fight)}: it has not begun.`;
  }
}

export interface FightsDoor {
  world: World;
  /** Turns the hall's great door to the made fight, as a reader of the book does. */
  turn(f: Challenge): void;
  ratings(): readonly FightRating[];
  tell(text: string): void;
}

/** The fight the game master has ready, from when it comes until somebody begins it. */
export class NextFight {
  /** Waiting to be fought. */
  fight: Challenge | null = null;
  /** The id of the move that brought it, and the one that is being fought. */
  private id = '';
  private on: { id: string; fight: Challenge } | null = null;
  private bare: World | null = null;
  /** The fights sent from this page, by id. */
  private sent = new Map<string, Challenge>();
  private turned = false;
  /** The fight this turned the great door to. */
  private put: Challenge | null = null;
  private last = 0;

  constructor(private door: FightsDoor) {}

  /** One that came by this page. */
  made(id: string): Challenge | undefined { return this.sent.get(id); }

  /** Takes a fight, or says why not. */
  async take(text: string, id: string, today = new Date().toISOString().slice(0, 10)): Promise<{ ok: boolean; text: string; says?: string; drops?: string }> {
    const f = readMade(text), no = (why: string): { ok: boolean; text: string } => ({ ok: false, text: why });
    if (typeof f === 'string') return no(`Not taken: ${f}.`);
    if (this.fight?.id !== f.id && (this.sent.has(f.id) || this.door.ratings().some((r) => r.id === f.id))) return no(`Not taken: ${f.id} has been sent before. Another fight needs another id, or its ratings would be mixed.`);
    if (!this.bare) { await loadRoom('challenge'); this.bare = createWorld(1, 1, { room: 'challenge' }); }
    const flaws = fightFlaws(f, this.bare);
    if (flaws.length) return no(`Not taken:\n${flaws.slice(0, 12).map((q) => `- ${q}`).join('\n')}${flaws.length > 12 ? `\nand ${flaws.length - 12} more` : ''}`);
    const w = this.door.world;
    if (!atFights(w)) return no('They have left the fights.');
    if (this.onIt(w) && doorOpening(w)?.door === 0) return no('They are walking in by the great door. Look again once they are out.');
    const whole = readMade({ ...f, made: today });
    if (typeof whole === 'string') return no(`Not taken: ${whole}.`);
    const drops = this.fight ? this.id : undefined, again = this.fight ? ` in place of ${this.fight.name}` : '';
    this.fight = whole; this.id = id; this.turned = false; this.sent.set(f.id, whole);
    // (in the fights' room the card after the fight offers it)
    if (inLobby(w)) this.door.tell(`The game master has a fight for you: ${f.name}`);
    this.offer(w);
    return { ok: true, text: `Taken${again}. It waits for them${inLobby(w) ? (this.onIt(w) || this.free(w) ? ' behind the great door' : ' in the book: they have turned the great door to another') : ', on the card after this fight and behind the great door'}.${here(w).length > 1 && !f.players ? ` It is guessed for one wizard, and ${here(w).length} play: say "players": 2 in the next.` : here(w).length === 1 && f.players ? ' It is guessed for two wizards, and one plays.' : ''}`, says: `Made a fight: ${f.name}`, drops };
  }

  /** Is the great door this one's to turn? Not once somebody has turned it to a fight of their own. */
  private free(w: World): boolean { return !w.enc.state[1] || (turnedToMade(w) && w.made === this.put); }
  /** Is it on the one that waits? */
  private onIt(w: World): boolean { return inLobby(w) && turnedToMade(w) && !!w.made && w.made === this.fight; }

  /** In the hall the great door turns to it: once for each time they come in, after that the book is theirs. */
  private offer(w: World): void {
    if (!inLobby(w) || !this.fight || w.clock[0] < this.last) this.turned = false;
    this.last = w.clock[0];
    if (!inLobby(w) || !this.fight) return;
    if (this.turned || w.clock[0] < 3) return;
    this.turned = true;
    if (this.free(w)) { this.put = this.fight; this.door.turn(this.fight); }
  }

  /** After every step. Gives the id of a move that may be told of: its fight is rated or left. */
  step(): string | null {
    const w = this.door.world, now = challengeNow(w);
    if (!atFights(w)) return this.away();
    this.offer(w);
    const was = this.on;
    if (now && isMade(now.fight) && this.fight && now.fight.id === this.fight.id) { this.on = { id: this.id, fight: now.fight }; this.fight = null; return was?.id ?? null; }
    if (was && now?.fight.id !== was.fight.id) { this.on = null; return was.id; }
    return null;
  }
  /** They are somewhere else. What waits goes on waiting; the one they were in is over with. */
  away(): string | null { const on = this.on; this.on = null; this.turned = false; return on?.id ?? null; }
  /** They have rated it: its guess is no secret any more. */
  rated(r: FightRating): string | null { const on = this.on; if (on?.fight.id !== r.id) return null; this.on = null; return on.id; }

  text(w: World): string {
    const door = inLobby(w) ? ` The great door: ${this.onIt(w) ? 'on it' : w.enc.state[1] ? 'turned by them to another fight' : 'shut'}.` : '';
    return this.fight ? `Your next fight, ${called(this.fight)}, waits.${door}` : `No fight of yours waits.${door}`;
  }
}
