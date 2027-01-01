/** The game master at the fights to rate: what it reads of a go, how a fight it made gets to the player, and the hub's part in it. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CHALLENGES, KIND, MAX_SEATS, NO_INPUT, T, challengeNow, checkpointOf, createWorld, fightBehind, loadRoom, readMade, replaceWorld, step, turnBook, type Challenge, type World } from '@wizard-sim/sim';
import { GmHub, type PageLine } from '../gm/hub';
import type { FightRating } from '../src/challenge-run';
import { roundOf } from '../src/challenge-run';
import { FightsWatch, NextFight, ratedText, ratingsText } from '../src/gm/fights';
import { GmLink } from '../src/gm/link';
import type { News } from '../src/gm/watch';
import type { GmBoard } from '../src/gm/wire';

vi.mock('../src/panel-bar', () => ({ PanelButton: class { el = { style: {} }; onToggle = (): void => {}; } }));
vi.mock('../src/gm/panel', () => ({ GmPanel: class { isOpen = false; toggle(): void {} show(_: GmBoard): void {} } }));

const still = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const sketch = (id: string, more = {}): string => JSON.stringify({ id, name: `The ${id}`, place: 'verge', groups: [{ who: [['goblin', -2, -12], ['goblin', 2, -12]] }, { left: 0, who: [['brute', 0, -21]] }], guess: { looks: 2, hard: 2, fun: 3, choice: 'Near or far.', why: 'To see.' }, ...more });
const beat = (w: World): void => { for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) w.bodies.hp[i] = 0; };
const rating = (f: Challenge, more: Partial<FightRating> = {}): FightRating => ({ id: f.id, setup: '00000000', at: '', looks: 2, hard: 1, fun: 4, words: 'Too few of them', knew: false, players: 1, seat: 0, end: 'won', secs: 12, lost: 0.2, falls: 0, goes: 1, report: 'R-aaaa-bbbb', made: f, ...more });

beforeAll(async () => { await loadRoom('challenge'); await loadRoom('lobby'); });

describe('the game master reads a go', () => {
  it('from standing before it to its end, with the time they took to get ready', () => {
    const w = createWorld(3, 1, { room: 'challenge', checkpoint: 'three-calls' }), watch = new FightsWatch(), news: News[] = [], go = (n: number): void => { for (let t = 0; t < n; t++) { step(w, still); news.push(...watch.step(w)); } };
    go(T(3)); expect(news.map((n) => n.text)).toEqual([expect.stringMatching(/^They stand before .*\(three-calls\)$/)]);
    expect(watch.text(w)).toMatch(/has not begun/);
    for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) { w.bodies.hp[i] -= 1; break; }
    go(T(1)); expect(watch.text(w)).toMatch(/^Fighting .* in, \d+ enemies about, health \d+%/);
    expect(watch.fightText(w)).toMatch(/going on:\n.*the fight began at 3 s/);
    for (let k = 0; k < 6; k++) { beat(w); go(5); }
    const end = news.at(-1)!;
    expect(end).toMatchObject({ wake: true, players: [{ player: 1 }] });
    expect(end.text).toMatch(/^WON .*\(three-calls\), go 1, by the rules "Today's", in \d+ s, after 3 s of getting ready\n {2}Player 1: /);
    go(60); expect(news).toHaveLength(2);
    // (and once more: another go)
    replaceWorld(w, createWorld(3, 1, { room: 'challenge', checkpoint: 'three-calls' })); go(2); expect(news.at(-1)!.text).toMatch(/go 2$/);
    w.bodies.hp[MAX_SEATS] -= 1; for (let t = 0; t < T(60) && !/^LOST/.test(news.at(-1)!.text); t++) { w.bodies.hp[0] = Math.min(w.bodies.hp[0], 1); go(1); }
    expect(news.at(-1)!.text).toMatch(/^LOST .*\d+ enemies still stood, and 1 of \d groups had come/);
    replaceWorld(w, createWorld(3, 1, { room: 'challenge', checkpoint: 'two-stones' })); go(2);
    replaceWorld(w, createWorld(3, 1, { room: 'lobby' })); go(2);
    expect(news.slice(-2).map((n) => [n.text, n.wake])).toEqual([[expect.stringMatching(/^They left .*two-stones/), true], ['They are in the hall of doors', true]]);
    expect(watch.fightText(w, 'three-calls')).toMatch(/go 2, lost:/);
  });

  it('of two together: each of them, and its end once no late input can undo it', () => {
    const w = createWorld(3, 2, { room: 'challenge', checkpoint: 'three-calls' }), watch = new FightsWatch(), news: News[] = [], go = (n: number): void => { for (let t = 0; t < n; t++) { step(w, still); news.push(...watch.step(w)); } };
    go(T(1)); w.bodies.hp[MAX_SEATS] -= 1; w.bodies.hp[1] = w.bodies.maxHp[1] / 2; go(5);
    expect(watch.text(w)).toMatch(/health player 1 \d+%, player 2 \d+%/);
    for (let k = 0; k < 20 && !challengeNow(w)!.over; k++) { beat(w); go(1); for (let t = 0; t < 4 && !challengeNow(w)!.over; t++) go(1); }
    expect([challengeNow(w)!.over, news.filter((n) => /^WON/.test(n.text)).length]).toEqual(['won', 0]);
    go(T(1) + 2); const end = news.filter((n) => /^WON/.test(n.text));
    expect(end).toHaveLength(1); expect(end[0].text).toMatch(/Player 1: [^]*Player 2: /); expect(end[0].players).toHaveLength(2);
  });

  it('and what they said of it', () => {
    const f = CHALLENGES[0], text = ratedText(rating(f, { trial: 'new-combat', felt: ['Clever'], met: 'no', why: 'I ran' }), 'X');
    expect(text).toMatch(/^X: hard 1 \(Trivial\), fun 4 \(Fun\), looked 2, felt clever\. Won after 12 s/);
    expect(text).toContain('new-combat'); expect(text).toContain('"Too few of them"'); expect(text).toContain('"I ran"');
    expect(ratingsText([])).toMatch(/Nothing rated/); expect(ratingsText(Array.from({ length: 30 }, () => rating(f))).split('\n- ')).toHaveLength(17);
  });
});

describe('a fight the game master makes', () => {
  const hall = (players = 1) => {
    const w = createWorld(3, players, { room: 'lobby' }), turned: Challenge[] = [], told: string[] = [], rated: FightRating[] = [];
    return { w, turned, told, rated, next: new NextFight({ world: w, turn: (f) => { turned.push(f); w.made = f; w.enc.state[1] = turnBook(f)[2] + 1; }, ratings: () => rated, tell: (t) => told.push(t) }) };
  };
  const go = (w: World, next: NextFight, n: number): (string | null)[] => { const out: (string | null)[] = []; for (let t = 0; t < n; t++) { step(w, still); out.push(next.step()); } return out.filter(Boolean); };

  it('turns the great door to itself, is taken once begun, and is told of once it is over with', async () => {
    const { w, next, turned, told } = hall(); go(w, next, 10);
    expect(await next.take(sketch('pair'), 'm1', '2027-01-02')).toMatchObject({ ok: true, says: 'Made a fight: The pair', text: expect.stringMatching(/behind the great door/) });
    expect(told).toEqual(['The game master has a fight for you: The pair']);
    expect([turned.length, fightBehind(w, 0)?.id, next.fight?.id, next.fight?.made]).toEqual([1, 'gm-pair', 'gm-pair', '2027-01-02']);
    // (a better one in its place, before anybody has been in)
    expect(await next.take(sketch('trio'), 'm2')).toMatchObject({ ok: true, drops: 'm1', text: expect.stringMatching(/in place of The pair/) });
    expect(go(w, next, 5)).toEqual([]); expect([turned.length, fightBehind(w, 0)?.id]).toEqual([2, 'gm-trio']);
    const f = next.fight!; expect(roundOf(f).by).toBe('the game master');
    replaceWorld(w, createWorld(3, 1, { room: 'challenge', checkpoint: checkpointOf(f) }));
    expect(go(w, next, 5)).toEqual([]); expect(next.fight).toBeNull();
    // (the next one may come while this one is on)
    expect(await next.take(sketch('four'), 'm3')).toMatchObject({ ok: true, text: expect.stringMatching(/after this fight/) });
    expect(next.rated(rating(CHALLENGES[0]))).toBeNull(); expect(next.rated(rating(f))).toBe('m2'); expect(next.rated(rating(f))).toBeNull();
    replaceWorld(w, createWorld(3, 1, { room: 'lobby' })); expect(go(w, next, 5)).toEqual([]);
    expect(fightBehind(w, 0)?.id).toBe('gm-four');
    replaceWorld(w, createWorld(3, 1, { room: 'challenge', checkpoint: checkpointOf(next.fight!) })); go(w, next, 2);
    replaceWorld(w, createWorld(3, 1, { room: 'lobby' })); expect(go(w, next, 5)).toEqual(['m3']);
    expect(fightBehind(w, 0)).toBeUndefined();
  });

  it('is told whether it was guessed for as many as play', async () => {
    const two = hall(2), one = hall(1); go(two.w, two.next, 5); go(one.w, one.next, 5);
    expect((await two.next.take(sketch('pair'), 'm1')).text).toMatch(/guessed for one wizard, and 2 play/);
    expect((await two.next.take(sketch('trio', { players: 2 }), 'm2')).text).toMatch(/great door\.$/);
    expect((await one.next.take(sketch('pair', { players: 2 }), 'm1')).text).toMatch(/great door\. .*two/);
    expect([two.next.made('gm-trio')?.players, two.next.made('gm-none')]).toEqual([2, undefined]);
  });

  it('leaves the door to a player who has turned it to another, and is in the book', async () => {
    const { w, next, turned } = hall(); go(w, next, 5); w.enc.state[1] = 3;
    expect((await next.take(sketch('pair'), 'm1')).text).toMatch(/in the book/);
    go(w, next, 5); expect(turned).toEqual([]); expect(fightBehind(w, 0)).toBe(CHALLENGES[2]); expect(next.text(w)).toMatch(/waits\. The great door: turned by them/);
  });

  it('leaves a player in an older one they picked, and waits while they are elsewhere', async () => {
    const { w, next, turned } = hall(), old = readMade(sketch('older')) as Challenge; go(w, next, 5);
    w.made = old; w.enc.state[1] = turnBook(old)[2] + 1;
    expect((await next.take(sketch('pair'), 'm1')).text).toMatch(/in the book/);
    go(w, next, 5); expect([turned.length, fightBehind(w, 0)?.id]).toEqual([0, 'gm-older']);
    replaceWorld(w, createWorld(3, 1, { room: 'sanctum' })); go(w, next, 5); expect(next.fight?.id).toBe('gm-pair');
    replaceWorld(w, createWorld(3, 1, { room: 'lobby' })); go(w, next, 5); expect(fightBehind(w, 0)?.id).toBe('gm-pair');
    // (and they turn it away from that again)
    w.made = old; go(w, next, 5); expect(fightBehind(w, 0)?.id).toBe('gm-older');
  });

  it('is rated by each of them, also when the host goes on before a card is saved', () => {
    const f = readMade(sketch('pair', { players: 2 })) as Challenge, w = createWorld(3, 2, { room: 'challenge', checkpoint: checkpointOf(f) }), sent: [string, unknown][] = [], on = { playing: true };
    const link = new GmLink({ world: w, seat: () => 0, playing: () => on.playing, fights: { watching: () => false, turn: () => {} }, cheat: () => {}, note: () => {}, tell: () => {}, tuning: { now: () => ({}), mine: () => true, set: () => {} } }, (e, d) => sent.push([e, d]));
    const told = (): string[] => sent.splice(0).flatMap(([e, d]) => (e === 'gm:news' ? (d as { news: News[] }).news.map((n) => n.text) : [])).filter((x) => x.includes('RATED')), { made: _, ...said } = rating(f);
    link.step(); link.friendRated(said, 1); expect(told()).toEqual([expect.stringMatching(/^PLAYER 2 RATED The pair/)]);
    // (the same fight once more: the match waits until both have loaded)
    replaceWorld(w, createWorld(4, 2, { room: 'challenge', checkpoint: checkpointOf(f) })); on.playing = false; link.step();
    link.friendRated({ ...said, met: 'no' }, 1); link.rated(rating(f, { players: 2, made: f }), f); expect(told()).toEqual([]);
    on.playing = true; link.step(); link.step(); expect(told()).toEqual([expect.stringMatching(/^PLAYER 2 RATED/), expect.stringMatching(/^PLAYER 1 RATED/)]);
  });

  it('is not taken with a flaw, under an id they have met, or away from the fights', async () => {
    const { w, next, rated } = hall();
    expect((await next.take('{"id": 1}', 'm')).text).toMatch(/^Not taken: id should be text/);
    expect((await next.take(sketch('near', { groups: [{ who: [['goblin', 0, -3]] }] }), 'm')).text).toMatch(/notices the wizards at once/);
    rated.push(rating({ ...CHALLENGES[0], id: 'gm-old' })); expect((await next.take(sketch('old'), 'm')).text).toMatch(/has been sent before/);
    expect(next.fight).toBeNull();
    replaceWorld(w, createWorld(3, 1, { room: 'sanctum' })); expect((await next.take(sketch('pair'), 'm')).text).toMatch(/left the fights/);
  });
});

it('the hub passes a fight on with its reason, and keeps both from the player until they have rated it', async () => {
  const log: Record<string, unknown>[] = [], hub = new GmHub((r) => log.push(r)), boards: { moves: { id: string; why: string; met: boolean }[] }[] = [];
  let drops: string | undefined, ok = true;
  const line: PageLine = { local: true, send: (e, d) => { if (e === 'gm:board') boards.push(d as never); else { const a = d as { n: number; id: string; what: string }; hub.from(line, 'gm:answer', { n: a.n, ok, text: a.what, says: 'Made a fight: X', drops }); drops = a.id; } } };
  hub.from(line, 'gm:hello', { at: 'fights', seat: 0 });
  expect(await hub.wait(5)).toMatch(/Somebody is at the fights to rate/);
  expect(await hub.make('{}', ' ')).toMatchObject({ ok: false, text: expect.stringMatching(/Say why/) });
  drops = undefined; expect(await hub.make('{}', 'They won in 9 s')).toEqual({ ok: true, text: 'make' });
  expect(boards.at(-1)!.moves).toMatchObject([{ met: false, why: '' }]);
  const first = drops; await hub.make('{}', 'Better'); expect(boards.at(-1)!.moves).toHaveLength(1); expect(boards.at(-1)!.moves[0].id).not.toBe(first);
  hub.from(line, 'gm:met', { id: boards.at(-1)!.moves[0].id }); expect(boards.at(-1)!.moves).toMatchObject([{ met: true, why: 'Better' }]);
  const other: PageLine = { local: true, send: (e, d) => { if (e === 'gm:ask') { const q = d as { n: number }; hub.from(other, 'gm:answer', { n: q.n, ok: true, text: 'made', says: 'Made a fight: Y' }); } } };
  hub.from(other, 'gm:hello', { at: 'fights', seat: 0 }); await hub.make('{}', 'Again'); hub.gone(other);
  hub.show(); expect(boards.at(-1)!.moves).toHaveLength(1); expect(await hub.wait(5)).toMatch(/Nothing new/);
  ok = false; await hub.make('{}', 'Worse'); expect(log.map((r) => r.kind)).toEqual(['fights', 'made', 'made', 'met', 'made', 'refused']);
  hub.from(line, 'gm:hello', { at: 'trip', seat: 0 }); expect(await hub.wait(5)).toMatch(/A trip is on/);
});
