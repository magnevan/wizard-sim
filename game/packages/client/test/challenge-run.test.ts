import { beforeAll, describe, expect, it } from 'vitest';
import { CHALLENGES, KIND, MAX_SEATS, NO_INPUT, createWorld, hashWorld, loadRoom, replaceWorld, step, type PlayerInput, type World } from '@wizard-sim/sim';
import { ChallengeRun, type Who, guessesOff, knows, madeFor, ratingText, setupOf, standing, type FightRating } from '../src/challenge-run';
import { FeltDrawing, lineText } from '../src/felt-line';
import { MatchLog, plainInput } from '../src/match-log';
import { replayLeg } from '../src/match-replay';

const alone: Who = { seat: 0, players: 1, leads: true };
const make = (id?: string, players = 1): World => createWorld(7, players, { room: 'challenge', checkpoint: id });
/** The page's loop: seat 0 plays `move`, or what is shown again, until something is asked, at most `secs`. */
function play(w: World, r: ChallengeRun, secs: number, move: (t: number) => PlayerInput = () => NO_INPUT, log?: MatchLog, who = alone): string | null {
  r.check(w, who);
  for (let k = 0; k < secs * 60 && !r.ask; k++) {
    const mine = plainInput(r.input(w) ?? move(w.clock[0])), all = Array.from({ length: MAX_SEATS }, (_, s) => (s ? NO_INPUT : mine));
    log?.beforeStep(all, false); step(w, all); log?.afterStep(false); r.step(w, mine, who);
  }
  return r.ask;
}
/** One of them is struck, so they come. */
const wake = (w: World): void => { w.bodies.hp[w.bodies.kind.indexOf(KIND.enemy)] -= 1; };
const beat = (w: World): void => { for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) w.bodies.hp[i] = 0; };
const f = CHALLENGES.find((c) => c.id === 'two-brutes')!;
const rated = (over: Partial<FightRating>): FightRating => ({ id: f.id, setup: setupOf(f), at: '', looks: 3, hard: 4, fun: 3, words: '', knew: false, end: 'won', secs: 10, lost: 0, falls: 0, goes: 1, report: 'R-aaaa-bbbb', players: 1, seat: 0, ...over });

beforeAll(async () => { await loadRoom('challenge'); });

describe('what is asked about a fight', () => {
  it('opens the list first, then asks how it looks, then for the rating, and only then shows the guess', () => {
    const r = new ChallengeRun(() => false), w = make();
    expect(play(w, r, 1)).toBe('list');
    replaceWorld(w, make(f.id));
    expect(play(w, r, 1)).toBe('looks');
    r.looked(4);
    expect(play(w, r, 0.2)).toBeNull();
    beat(w);
    expect(play(w, r, 2)).toBe('rate');
    expect(r.went).toMatchObject({ end: 'won', goes: 1, falls: 0 });
    const told = r.rate(2, 5, ' where to stand ', 'R-aaaa-bbbb', alone);
    expect(r.ask).toBe('guess');
    expect(told).toMatchObject({ id: f.id, setup: setupOf(f), looks: 4, hard: 2, fun: 5, words: 'where to stand', knew: false, end: 'won' });
    const text = ratingText(told, f);
    expect(text).toContain(`Looked 4 of 5 (guess ${f.guess.looks}), was 2 of 5 (guess ${f.guess.hard}), fun 5 of 5 (guess ${f.guess.fun})`);
    expect(text).toContain('where to stand');
    expect(text).not.toContain('Why: ');
    expect(ratingText({ ...told, met: 'no', why: 'I ran\nat once' }, f)).toContain('Met it: no\nWhy: I ran\n  at once');
  });

  it('counts a lost go, falls and all, and the goes before the rating', () => {
    const r = new ChallengeRun(() => false), w = make(f.id);
    for (const go of [1, 2]) {
      if (go > 1) replaceWorld(w, make(f.id));
      if (play(w, r, 1) === 'looks') r.looked(0);
      wake(w);
      expect(play(w, r, 90)).toBe('rate');
      expect(r.went).toMatchObject({ end: 'lost', goes: go });
      expect(r.went!.lost).toBeGreaterThan(1);
      expect(r.went!.falls).toBeGreaterThanOrEqual(1);
    }
  });

  it('shows the last go again, move for move, then goes back to where it was asked from', () => {
    const r = new ChallengeRun(() => true), w = make(f.id);
    const move = (t: number): PlayerInput => ({ ...NO_INPUT, moveX: t % 180 < 150 ? 1 : -1, moveY: t % 90 < 45 ? 0.5 : -0.5 });
    expect(play(w, r, 90, move)).toBe('rate');
    const went = r.went, at = w.clock[0], h = hashWorld(w);
    r.watch(); replaceWorld(w, make(f.id));
    expect(play(w, r, 90)).toBe('rate');
    expect([w.clock[0], hashWorld(w)]).toEqual([at, h]);
    expect(r.went).toEqual(went);
  });

  it('keeps the pressure they draw over the replay by the time of the fight, and lets them draw a stretch over', () => {
    const d = new FeltDrawing(60), from = 60;
    expect(d.done()).toBeNull();
    // (four times a second; the last of each quarter counts)
    for (let t = from + 1; t <= from + 120; t++) d.put(t, t <= from + 60 ? 0.2 : 1.4);
    const line = d.done()!;
    expect(line).toMatchObject({ from: 1, every: 0.25 });
    expect(line.v.slice(0, 8)).toEqual([20, 20, 20, 20, 100, 100, 100, 100]);
    // a later stretch, with a gap before it, over the same replay; one over another replay begins anew
    const again = new FeltDrawing(60, line), other = new FeltDrawing(120, line);
    for (let t = from + 180; t < from + 240; t++) { again.put(t, 0.5); other.put(t, 0.5); }
    expect(again.done()!.v).toEqual([...line.v, ...Array.from({ length: 12 - line.v.length }, () => null), 50, 50, 50, 50]);
    expect(other.done()!.v).not.toContain(20);
    expect(line.v).toHaveLength(9);
    expect(lineText(line)).toBe('They drew the pressure they felt: at most 100 of 100, at 2 s, and 100 in the middle, over 2 s');
  });

  it('begins a replay a second before the first thing they did, goes on or back to where it is asked, and ends the same', () => {
    const r = new ChallengeRun(() => true), w = make(f.id), first = 7 * 60;
    // (looking about isn't doing anything yet)
    const move = (t: number): PlayerInput => (t < first ? { ...NO_INPUT, aimX: t } : { ...NO_INPUT, moveX: t % 180 < 150 ? 1 : -1, moveY: t % 90 < 45 ? 0.5 : -0.5 });
    expect(play(w, r, 90, move)).toBe('rate');
    const end = [w.clock[0], hashWorld(w)], ahead = (): number => { while (r.ahead) play(w, r, 1 / 60); return w.clock[0]; };
    const again = (): void => { replaceWorld(w, make(f.id)); r.check(w, alone, true); };
    r.watch(); again();
    expect(r.at).toBe(0);
    expect(ahead()).toBe(first - 60);
    expect(r.seek(3)).toBe(false);
    expect(ahead()).toBe(first + 120);
    expect(r.at).toBe(3);
    expect(r.seek(1)).toBe(true);
    again();
    expect(ahead()).toBe(first);
    expect(r.watching).toBe(true);
    expect(r.seek(r.length + 50)).toBe(false);
    ahead();
    expect([r.watching, r.ask]).toEqual([false, 'rate']);
    expect([w.clock[0], hashWorld(w)]).toEqual(end);
  });

  it('hands over a recording of that fight alone, and it plays again to the same world', async () => {
    const r = new ChallengeRun(() => true), w = make('dozen');
    const log = new MatchLog(w, () => ({ room: w.def.id, players: 1, runes: false, checkpoint: w.mode.reached?.(w) }));
    play(w, r, 3, undefined, log);
    replaceWorld(w, make(f.id)); play(w, r, 5, undefined, log);
    expect((await log.file()).legs).toHaveLength(2);
    const file = await log.file(true);
    expect(file.legs).toHaveLength(1);
    const again = await replayLeg(file.legs[0]);
    expect(again.wrong).toEqual([]);
    expect(hashWorld(again.world)).toBe(hashWorld(w));
  });
});

describe('with friends', () => {
  const guest: Who = { seat: 1, players: 2, leads: false };
  it('asks a guest too, drops the first question once the fight is on, and hands on what was answered when the host goes on', () => {
    const r = new ChallengeRun(() => false), w = make(undefined, 2);
    expect(play(w, r, 1, undefined, undefined, guest)).toBeNull();
    replaceWorld(w, make(f.id, 2));
    expect(play(w, r, 1, undefined, undefined, guest)).toBe('looks');
    wake(w);
    for (let t = 0; t < 5 * 60 && r.ask; t++) { step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); r.step(w, NO_INPUT, guest); }
    expect(r.ask).toBeNull();
    beat(w);
    expect(play(w, r, 2, undefined, undefined, guest)).toBe('rate');
    let asked: string | null = null;
    r.onNew = () => { asked = r.ask; };
    replaceWorld(w, make('dozen', 2)); r.check(w, guest);
    expect([asked, r.ask, r.fight?.id]).toEqual(['rate', null, 'dozen']);
  });
  it('keeps those ratings apart from the ones given alone', () => {
    const two = rated({ players: 2 });
    expect(standing([two], f)).toBeUndefined();
    expect(standing([two], f, 2)).toBe(two);
    expect(guessesOff([two], CHALLENGES)).toBeNull();
    expect(guessesOff([two], CHALLENGES, 2)).toBeNull();
    expect(ratingText(two, f)).toContain('NOT AS MADE: the guess is for one');
    const pair = CHALLENGES.find((c) => madeFor(c) === 2)!, theirs = rated({ id: pair.id, setup: setupOf(pair), hard: pair.guess.hard, fun: pair.guess.fun, players: 2 });
    expect(guessesOff([two, theirs], CHALLENGES, 2)).toEqual({ n: 1, hard: 0, fun: 0, harder: 0 });
    expect(guessesOff([{ ...theirs, players: 1 }], CHALLENGES)).toBeNull();
    expect(ratingText(theirs, pair)).not.toContain('NOT AS MADE');
    expect(knows([two], f)).toBe(true);
    expect(ratingText(two, f)).toContain('2 played');
  });
});

describe('ratings beside the guesses', () => {
  it('counts the first rating given blind, and none of a fight that has changed', () => {
    const blind = rated({ hard: 5 }), before = rated({ knew: true, hard: 1 });
    expect(standing([before, blind, rated({ hard: 2 })], f)).toBe(blind);
    expect(standing([before], f)).toBe(before);
    expect(standing([rated({ setup: 'other' })], f)).toBeUndefined();
    expect(standing([rated({ cheats: true })], f)).toBeUndefined();
    expect(setupOf({ ...f, start: [1, 1] })).not.toBe(setupOf(f));
    expect(setupOf({ ...f, name: 'x', guess: { ...f.guess, hard: 1 } })).toBe(setupOf(f));
  });
  it('says how far off they are', () => {
    expect(guessesOff([], CHALLENGES)).toBeNull();
    expect(guessesOff([rated({ hard: f.guess.hard + 1, fun: f.guess.fun })], CHALLENGES)).toEqual({ n: 1, hard: 1, fun: 0, harder: 1 });
  });
});
