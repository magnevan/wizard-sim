/** The live game master: its words made into moves, what it reads, and the dev server's hub between it and the pages. */
import { describe, expect, it } from 'vitest';
import { ARCH, ARCHETYPES, BTN, EL, KIND, MAX_SEATS, NO_INPUT, RHYTHM, STOPS, STOP_PHASE, T, TRIP, applyCheat, createWorld, hashWorld, markerOf, step, stopPhase, stopsNow, tripSpots, type World } from '@wizard-sim/sim';
import { GmHub, type PageLine } from '../gm/hub';
import type { Place } from '../src/gm/link';
import { met, readMove, refusal, type GmMove } from '../src/gm/moves';
import { foesText, playersText } from '../src/gm/ask';
import { FightLine } from '../src/gm/fight-line';
import { FightTally, PlayerTally, playerText } from '../src/gm/fight-stats';
import { TripWatch, type News } from '../src/gm/watch';
import type { GmBoard } from '../src/gm/wire';

const trip = (seats = 1): World => createWorld(3, seats, { room: 'trip', dummies: false });
const go = (w: World, ticks: number, each?: () => void): void => { for (let t = 0; t < ticks; t++) { step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); each?.(); } };
const put = (w: World, id: string): void => { const m = markerOf(w.def, id)!; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) { w.bodies.x[s] = m.x + s; w.bodies.y[s] = m.y; } };
/** (twice, with a moment between: those who close the way out come once the others are beaten) */
const kill = (w: World): void => { for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] !== ARCH.lamp) w.bodies.hp[i] = 0; };
const read = (words: string): GmMove => { const m = readMove(words.split(' ')); if (typeof m === 'string') throw new Error(m); return m; };

describe('the game master\'s moves', () => {
  it('are read from words, and what is wrong with them is said', () => {
    for (const ok of ['reset camp', 'skip town', 'scale village -2', 'scale ambush +3', 'replay camp', 'replay camp 1', 'add pack 14', 'tune swarmer health -3', 'tune shade speed 0']) expect(typeof readMove(ok.split(' ')), ok).toBe('object');
    for (const no of ['', 'burn camp', 'reset', 'reset moon', 'scale camp', 'scale camp 9', 'scale camp 1.5', 'add pack', 'add wolves 3', 'add pack 40', 'tune swarmer luck 1', 'tune swarmer health 4', 'tune wizard health 1']) expect(typeof readMove(no.split(' ')), no).toBe('string');
  });

  it('are refused with a reason, and trying one changes nothing', () => {
    const w = trip(), h = hashWorld(w);
    expect(refusal(w, read('scale cutters 1'))).toBeNull();
    expect(refusal(w, read('replay cutters'))).toMatch(/not been there/);
    expect(refusal(w, read('scale toll 1'))).toMatch(/not on this road/);
    expect(hashWorld(w)).toBe(h);
    put(w, 'cut-0'); go(w, 5);
    expect(refusal(w, read('skip cutters'))).toMatch(/fighting/);
    expect(refusal(w, read('add pack 0'))).toMatch(/Free spots/);
    expect(refusal(createWorld(1, 1, { room: 'practice' }), read('reset cutters'))).toMatch(/not on the trip/);
  });

  it('say how a new size compares with the one it had, not with how it was built', () => {
    const w = trip(), says = (words: string): string => { const m = readMove(words.split(' '), w); return typeof m === 'string' ? m : m.says; };
    expect(says('scale camp 2')).toMatch(/busier \(\+2, from 0\)/);
    applyCheat(w, read('scale camp 3').cheat);
    expect(says('scale camp 1')).toMatch(/emptier \(\+1, from \+3\)/);
    expect(says('scale camp 0')).toMatch(/emptier \(its usual size, from \+3\)/);
    expect(says('scale camp 3')).toMatch(/as big as it was/);
  });

  it('reach a crew that was added, by its spot', () => {
    const w = trip(), spot = tripSpots(w).at(-1)!, skip = read(`skip ${spot.id}`);
    expect(refusal(w, skip)).toMatch(/No added crew/);
    applyCheat(w, read(`add pack ${spot.id}`).cheat);
    expect(refusal(w, skip)).toBeNull();
    expect(applyCheat(w, skip.cheat)).toBe(true);
    expect(met(w, skip, 0)).toBe(false);
    w.bodies.x[0] = spot.x; w.bodies.y[0] = spot.y; expect(met(w, skip, 0)).toBe(true);
    w.bodies.x[0] += 100; expect(refusal(w, read(`reset ${spot.id}`))).toBeNull();
  });

  it('are told to the players only once they have come to what changed', () => {
    const w = trip(), spot = tripSpots(w).at(-1)!, all = ['scale ambush 1', 'skip ambush', `add pack ${spot.id}`, 'tune swarmer health 1'].map(read);
    let fought = 0;
    const told = (): boolean[] => all.map((m) => met(w, m, fought));
    for (const m of [all[0], all[2], all[3]]) applyCheat(w, m.cheat);
    expect(told()).toEqual([false, false, false, false]);
    put(w, 'trap-0'); go(w, 5);
    expect(stopPhase(w, 'ambush')).toBe(STOP_PHASE.fight);
    put(w, 'trap'); go(w, 1);
    expect(told()).toEqual([false, true, false, false]);
    kill(w); go(w, 10); kill(w); go(w, 30); fought = 1;
    expect(told()).toEqual([true, true, false, true]);
    w.bodies.x[0] = spot.x; w.bodies.y[0] = spot.y; go(w, 5); kill(w); go(w, 10); kill(w); go(w, 30);
    expect(told()[2]).toBe(true);
    expect(met(w, read('replay camp'), 0)).toBe(true);
  });
});

describe('what the game master reads', () => {
  it('says when a fight begins, how it went, who fell, and when the road is quiet', () => {
    const w = trip(2), watch = new TripWatch(w), news: string[] = [], woke: string[] = [];
    const look = (ticks: number): void => go(w, ticks, () => { for (const n of watch.step(w)) { news.push(n.text); if (n.wake) woke.push(n.text); } });
    put(w, 'trap-0'); look(20);
    expect(news.join()).toMatch(/A fight began: the cart on the road, \d+ enemies/);
    expect(woke).toEqual([]);
    w.bodies.hp[1] = -50; look(5);
    expect(news.at(-1)).toMatch(/Player 2 fell at the cart/);
    w.bodies.hp[0] = -50; look(5);
    expect(woke.at(-1)).toMatch(/Everybody is down at the cart/);
    look(60 * (TRIP.again + 1)); put(w, 'trap-0'); look(20); kill(w); look(10); kill(w); look(60);
    expect(woke.at(-1)).toMatch(/Beaten: the cart on the road in \d+ s\. .*falls: 2; all down 1 time(; [^.]*)?\. In the last try\n  Player 1: /);
    expect(news.filter((n) => n.startsWith('Beaten'))).toHaveLength(1);
    put(w, 'way-0'); look(60 * 80);
    expect(woke.filter((n) => n.startsWith('Quiet'))).toHaveLength(1);
    const text = watch.text(w);
    for (const s of stopsNow(w)) expect(text).toContain(`- ${s.id} (`);
    expect(text).not.toMatch(/NaN|undefined|Infinity/);
  });

  it('keeps a fight that the party is drawn away from, until it gives up', () => {
    const w = trip(), watch = new TripWatch(w), told: string[] = [];
    const run = (ticks: number, dx: number): void => { const m = markerOf(w.def, 'cut-0')!; for (let t = 0; t < ticks; t++) { w.bodies.x[0] = m.x + dx; w.bodies.y[0] = m.y; w.bodies.hp[0] = w.bodies.maxHp[0]; step(w, [NO_INPUT]); told.push(...watch.step(w).map((n) => n.text)); } };
    run(30, 0); expect(told.some((s) => s.startsWith('A fight began'))).toBe(true);
    told.length = 0;
    run(120, (TRIP.lay * (1 + TRIP.leaves)) / 2);
    expect(stopPhase(w, 'cutters')).toBe(STOP_PHASE.fight);
    expect(told).toEqual([]);
  });

  it('counts a fight set up again from its own start', () => {
    const w = trip(), watch = new TripWatch(w), woke: string[] = [];
    const look = (ticks: number): void => go(w, ticks, () => { for (const n of watch.step(w)) if (n.wake) woke.push(n.text); });
    put(w, 'trap-0'); look(60 * 6); w.bodies.hp[0] = 40; look(2);
    applyCheat(w, read('replay ambush').cheat); watch.forget(w, { stop: 'ambush' }); look(30);
    expect(watch.text(w)).not.toMatch(/ambush.*(beaten|FIGHT)/);
    put(w, 'trap-0'); look(20); kill(w); look(10); kill(w); look(20);
    expect(woke.at(-1)).toMatch(/Beaten: the cart on the road in [01] s\. .*falls: 0/);
    expect(watch.beaten).toBe(1);
  });

  const practice = () => {
    const w = createWorld(3, 1, { room: 'practice', dummies: false }), tally = new PlayerTally(0);
    const run = (ticks: number, input = NO_INPUT): void => { for (let t = 0; t < ticks; t++) { step(w, Array.from({ length: MAX_SEATS }, (_, s) => (s ? NO_INPUT : input))); for (const e of w.events) tally.take(e, false); tally.look(w); } };
    const press = (el: number): void => { run(1, { ...NO_INPUT, press0: el }); run(3); };
    run(30);
    return { w, tally, run, press };
  };
  const HOLD = { ...NO_INPUT, aimX: 40, buttons: BTN.force };

  it('counts a rune when it is cast, not while it is queued, and gives a cancelled one back', () => {
    const { tally, run, press } = practice(), full = tally.report().lowRunes;
    press(EL.water); press(EL.lightning);
    expect(tally.report().runes).toBe(0);
    expect(tally.report().lowRunes).toEqual(full);
    press(EL.fire); run(T(RHYTHM.naturalChannel), HOLD); run(120); // (held through its free time: sooner, some of it comes back)
    const p = tally.report();
    expect(p.casts).toBe(1); expect(p.runesBy).toEqual({ fire: 1 }); expect(p.lowRunes.fire).toBeCloseTo(full.fire - 1, 0);
  });

  it('takes off what a beam let go early gives back', () => {
    const { tally, run, press } = practice();
    press(EL.fire); press(EL.fire); run(60, HOLD); run(5);
    expect(tally.report().runes).toBeGreaterThan(0.4); expect(tally.report().runes).toBeLessThan(1);
  });

  it('counts what a held beam takes, though it grows back meanwhile', () => {
    const { tally, run, press } = practice();
    press(EL.fire); run(60 * 12, HOLD);
    const over = 12 - RHYTHM.naturalChannel;
    expect(tally.report().runesBy.fire).toBeGreaterThan(1 + RHYTHM.upkeep * over * 0.8);
    expect(tally.report().runesBy.fire).toBeLessThan(1 + RHYTHM.upkeep * over * 1.1);
    const before = tally.report().runes; run(60 * 5);
    expect(tally.report().runes).toBeCloseTo(before, 1);
  });

  it('says who hurt a player, which spell did the damage, and how low they got', () => {
    const { w, tally } = practice(), at = { tick: 0, x: 0, y: 0 };
    const hit = (who: number, src: number | undefined, amount: number, look: number = EL.arcane, foe = true): void => tally.take({ ...at, kind: 'hit', who, src, amount, look }, foe);
    tally.take({ ...at, kind: 'cast', who: 0, text: 'Turret', look: EL.fire }, false);
    tally.take({ ...at, kind: 'cast', who: 0, text: 'Beam', look: EL.arcane }, false);
    hit(9, 0, 40); hit(9, 0, 10, EL.fire); hit(8, 0, 5, EL.arcane, false); hit(0, 0, 7); hit(0, 1, 6); hit(0, undefined, 5); hit(0, -1, 4);
    tally.take({ ...at, kind: 'hit', who: 0, by: 9, amount: 3, look: 0 }, false, ARCH.brute);
    w.bodies.hp[0] = 30; w.seats.conc[0] = 0; tally.look(w); w.bodies.hp[0] = 50; tally.look(w);
    const p = tally.report();
    expect(p).toMatchObject({ damage: 50, regained: 20, casts: 2, hurt: { own: 7, friends: 6, enemies: 8, other: 4 }, hurtBy: { enemies: 5, brute: 3 }, lowConcentration: 0 });
    expect(p.spells).toEqual([{ name: 'Beam', casts: 1, damage: 40 }, { name: 'Turret', casts: 1, damage: 10 }]);
    expect(p.lowHealth).toBeCloseTo(30 / w.bodies.maxHp[0]);
    expect(playerText(p)).toMatch(/^Player 1: lowest health \d+%, lowest Concentration 0%, spent no runes.*Dealt 50/);
  });

  it('counts a friend\'s spell that came late once, and nothing from before the try', () => {
    const w = trip(2), tally = new FightTally(), cast = (who: number): void => { w.events.length = 0; w.events.push({ tick: w.clock[0], kind: 'cast', who, x: 0, y: 0, text: 'Rock', look: EL.earth }); };
    const go1 = (fight: boolean, who = -1): void => { go(w, 1); if (who >= 0) cast(who); tally.step(w, fight); };
    go1(true, 0); go1(true); w.clock[0]--; cast(0); w.events.push({ ...w.events[0], who: 1 }); tally.note(w); w.clock[0]++;
    tally.report(w); // (a look in between closes nothing)
    expect(tally.done(w).map((p) => p.casts)).toEqual([1, 1]);
    cast(0); tally.note(w); go1(true);
    expect(tally.done(w).map((p) => p.casts)).toEqual([0, 0]);
  });

  it('counts the spell that began a fight, and drops what was long before', () => {
    const w = trip(), tally = new FightTally();
    const seconds = (n: number, fight: boolean, casts = false): void => go(w, 60 * n, () => { if (casts && w.clock[0] % 60 === 0) w.events.push({ tick: w.clock[0], kind: 'cast', who: 0, x: 0, y: 0, text: 'Rock', look: EL.earth }); tally.step(w, fight); });
    seconds(1, false, true); seconds(10, false); seconds(1, false, true); seconds(2, true);
    const [p] = tally.done(w);
    expect(p.casts).toBe(1); expect(p.secs).toBeGreaterThan(2); expect(p.secs).toBeLessThan(10);
  });

  it('counts each try for itself, and a lone player\'s first fall as the same try', () => {
    for (const seats of [1, 2]) {
      const w = trip(seats), watch = new TripWatch(w), ends: News[] = [];
      const look = (ticks: number): void => go(w, ticks, () => { for (const n of watch.step(w)) if (n.players?.length) ends.push(n); });
      put(w, 'trap-0'); look(20);
      for (let s = 0; s < seats; s++) w.bodies.hp[s] = -50;
      look(60 * (TRIP.again + 1)); put(w, 'trap-0'); look(20); kill(w); look(10); kill(w); look(30);
      expect(ends[0].players![0].lowHealth).toBe(0);
      if (ends[1]) expect(ends[1].players![0].lowHealth).toBeGreaterThan(0);
      expect(ends.map((n) => n.text.split(' ')[0]), `${seats}`).toEqual(seats === 1 ? ['Beaten:'] : ['Everybody', 'Beaten:']);
    }
  });

  it('tells how a fight unfolded: which enemy hurt whom, when, and what died', () => {
    const w = trip(), watch = new TripWatch(w);
    const look = (ticks: number): void => go(w, ticks, () => { watch.step(w); });
    expect(watch.fightText(w)).toMatch(/Nobody has fought/);
    put(w, 'trap-0'); look(60 * 4);
    const now = watch.fightText(w);
    expect(now).toMatch(/^the cart on the road, going on:\n0-\d+ s: Player 1 took \d+ from (goblin|shieldbearer|grabber|archer)/);
    kill(w); look(10); kill(w); look(60);
    const over = watch.fightText(w, 'ambush');
    expect(over).toMatch(/^the cart on the road, try 1, won:/); expect(over).toMatch(/died: .*\d goblin/);
    expect(watch.fightText(w, 'camp')).toMatch(/Nobody has fought at camp yet\. There are: ambush/);
  });

  it('tells what died also when rollback plays that tick again, and a fight they walked away from', () => {
    const w = trip(), watch = new TripWatch(w), look = (ticks: number, again = false): void => go(w, ticks, () => { watch.step(w); if (again) watch.again(w); });
    put(w, 'trap-0'); look(60 * 2); kill(w); look(10, true); look(60);
    expect(watch.fightText(w, 'ambush')).toMatch(/died: .*\d goblin/);
    const v = trip(), other = new TripWatch(v), see = (ticks: number): void => go(v, ticks, () => { other.step(v); });
    put(v, 'trap-0'); see(60 * 2); put(v, 'way-0'); see(20);
    expect(other.fightText(v)).toMatch(/^the cart on the road, try 1, left behind:\n0-/);
  });

  it('sends help to a fight, says who only comes if fetched, and tells what became of the runner', () => {
    const w = trip(), watch = new TripWatch(w), news: string[] = [], look = (ticks: number): void => go(w, ticks, () => { w.bodies.hp[0] = w.bodies.maxHp[0]; for (const n of watch.step(w)) news.push(n.text); });
    for (const [words, no] of [['help town pack', /fetch nobody/], ['help camp pack', /Nobody runs/], ['help 3 pack', /No added crew/]] as const) expect(refusal(w, read(words))).toMatch(no);
    for (const bad of ['help', 'help cutters', 'help cutters nobody', 'help moon pack']) expect(readMove(bad.split(' ')), bad).toMatch(/^help <stop/);
    expect(foesText(w, 'camp')).not.toMatch(/fetched/);
    expect(refusal(w, read('help cutters pack'))).toBeNull(); applyCheat(w, read('help cutters pack').cheat);
    expect(foesText(w, 'cutters')).toMatch(/One of them will run for the others\. You sent more to fetch:\n.*\. 6 of them only if fetched/);
    expect(watch.text(w)).toMatch(/cutters .* 13 enemies wait, 9 of them only if one runs for them/);
    applyCheat(w, read('help village none').cheat);
    expect(foesText(w, 'village')).toMatch(/Nobody runs for help/);
    put(w, 'watch'); look(60 * 20);
    expect(news.join('\n')).toMatch(/one of them ran for help[^]*help was fetched/);
    expect(watch.fightText(w)).toMatch(/one of them ran for help at \d+ s[^]*help was fetched at \d+ s/);
    // (told once, also when they fall and come back)
    w.bodies.hp[0] = -200; go(w, 60 * (TRIP.again + 1), () => { watch.step(w); }); put(w, 'watch'); w.bodies.hp[0] = -200; go(w, 60 * (TRIP.again + 1), () => { watch.step(w); }); put(w, 'watch'); look(60);
    expect(news.filter((n) => /help was fetched/.test(n))).toHaveLength(1);
    kill(w); look(10); kill(w); look(20);
    expect(news.at(-1)).toMatch(/^Beaten: .*; help was fetched/);
  });

  it('tells a long fight in no more than a dozen rows, and a rune that keeps running out once a row', () => {
    const line = new FightLine(0);
    for (let t = 0; t <= 60 * 300; t += 60) line.stands(t, 0, t === 600 ? 0.1 : 0.5, t % 120 ? [] : ['ran out of fire', ...(t === 600 ? ['fell'] : [])]);
    const rows = line.text().split('\n');
    expect(rows.length).toBeLessThanOrEqual(12);
    expect(rows[0].match(/ran out of fire/g)).toHaveLength(1);
    expect(rows[0]).toMatch(/fell at 10 s, down to 10%, ends at 50%/);
  });

  it('tells who waits at a stop as they will be, changed or not, and as they are once laid', () => {
    const w = trip(), count = (text: string): number => [...text.matchAll(/^ {2}(\d+) /gm)].reduce((n, m) => n + Number(m[1]), 0), all = (id: string): number => { const s = stopsNow(w).find((q) => q.id === id)!; return s.foes + s.later; };
    for (const by of [0, 2, -2]) {
      applyCheat(w, read(`scale ambush ${by}`).cheat);
      expect(count(foesText(w, 'ambush')), `${by}`).toBe(all('ambush'));
    }
    applyCheat(w, read('scale ambush 1').cheat); applyCheat(w, read('tune swarmer health 2').cheat);
    const ahead = foesText(w, 'ambush');
    expect(ahead).toContain(`(swarmer): ${Math.round(ARCHETYPES[ARCH.swarmer].hp * 1.4)} health`);
    expect(count(foesText(w, 'town'))).toBe(all('town'));
    put(w, 'before-ambush'); go(w, 3);
    const laid = foesText(w, 'ambush');
    expect(laid).toContain('noticed nobody'); expect(laid.split('\n').slice(1)).toEqual(ahead.split('\n').slice(1));
    expect(foesText(w, 'moon')).toMatch(/No stop or crew called moon/);
  });

  it('tells what each player has', () => {
    const w = trip(2);
    w.seats.runes[EL.fire - 1] = 0.7; w.seats.queue[0] = EL.fire; w.seats.queueLen[0] = 1; w.seats.weapon[1] = EL.fire; w.seats.weaponUses[1] = 6;
    const text = playersText(w);
    expect(text).toMatch(/Player 1: 100\/100 health, 100% Concentration, \d free Bindings\n {2}runes: .*fire 1\/1 \(1 queued\)/);
    expect(text).toMatch(/Player 2: [^P]*a fire weapon, 6 uses left/);
  });

  it('offers spots only ahead of the party', () => {
    const w = trip(); w.trip!.far[0] = 0; put(w, 'way-12');
    const n = [...new TripWatch(w).text(w).matchAll(/\((-?\d+) u ahead\)/g)].map((m) => Number(m[1]));
    expect(n.length).toBeGreaterThan(2);
    expect(Math.min(...n)).toBeGreaterThan(0);
  });
});

describe('the hub', () => {
  /** A page that answers every ask, and what it was shown last. */
  const page = (hub: GmHub, seat = 0, at: Place = 'trip', local = true) => {
    const got = { board: null as GmBoard | null, asked: [] as string[][] };
    const line: PageLine = { local, send: (e, d) => {
      if (e === 'gm:board') { got.board = d as GmBoard; return; }
      const a = d as { n: number; what: string; words: string[] };
      got.asked.push(a.words);
      hub.from(line, 'gm:answer', { n: a.n, ok: a.words[0] !== 'no', text: a.what === 'look' ? `trip ${seat}` : 'Done.', says: 'Did it' });
    } };
    hub.from(line, 'gm:hello', { at, seat });
    return { line, got };
  };
  const start = () => { const log: Record<string, unknown>[] = []; return { log, hub: new GmHub((r) => log.push(r)) }; };

  it('wakes the game master for what matters, with the rest of the news along', async () => {
    const { hub } = start(), a = page(hub);
    expect(await hub.wait(5)).toMatch(/A trip is on/);
    const w = hub.wait(1000);
    expect(a.got.board!.gm).toBe('listening');
    hub.from(a.line, 'gm:news', { news: [{ tick: 1, text: 'one fell', wake: false }] });
    hub.from(a.line, 'gm:message', { seat: 0, text: ' too hard ' });
    const text = await w;
    expect(text).toContain('- one fell\n- Player 1 writes: "too hard"');
    expect(text).toContain('trip 0');
    expect(await hub.wait(5)).toMatch(/Nothing new/);
  });

  it('answers a question over the wire, from this machine only', async () => {
    const { hub } = start(), a = page(hub);
    const get = async (url: string, from = '127.0.0.1'): Promise<[number, string]> => {
      let text = ''; const res = { statusCode: 0, setHeader: () => {}, on: () => {}, end: (t: string) => { text = t; } };
      await hub.http({ url, method: 'GET', headers: { 'x-gm': '1' }, socket: { remoteAddress: from } } as never, res as never);
      return [res.statusCode, text];
    };
    expect(await get('/fight/camp')).toEqual([200, 'Done.\n']); expect(a.got.asked.at(-1)).toEqual(['camp']);
    expect(await get('/players')).toEqual([200, 'Done.\n']); expect(await get('/foes/')).toEqual([200, 'Done.\n']);
    expect(a.got.asked.slice(-2)).toEqual([[], []]);
    expect((await get('/moon'))[0]).toBe(404); expect((await get('/players', '192.168.1.9'))[0]).toBe(403);
  });

  it('passes on a question about a stop, and logs it', async () => {
    const { hub, log } = start(); page(hub);
    expect((await hub.question('foes', 'camp')).text).toBe('Done.');
    expect(log.at(-1)).toEqual({ kind: 'asked', what: 'foes', about: 'camp' });
  });

  it('keeps the news when whoever waited has hung up', async () => {
    const { hub } = start(), a = page(hub);
    await hub.look();
    let hangUp = (): void => {};
    const w = hub.wait(1000, (stop) => { hangUp = stop; });
    hangUp(); await w;
    hub.from(a.line, 'gm:message', { seat: 0, text: 'hello' });
    expect(await hub.wait(5)).toContain('hello');
  });

  it('asks and believes one page: the lowest seat on a trip', async () => {
    const { hub } = start(), friend = page(hub, 1), host = page(hub, 0); page(hub, 0, '');
    expect(await hub.look()).toContain('trip 0');
    hub.from(friend.line, 'gm:news', { news: [{ tick: 1, text: 'from a friend', wake: true }] });
    expect(await hub.look()).not.toContain('from a friend');
    hub.gone(host.line);
    expect(await hub.look()).toContain('trip 1');
    hub.gone(friend.line);
    expect(await hub.look()).toMatch(/No game is on a trip/);
  });

  it('takes a page elsewhere for a player only: it can write, never answer or bring news', async () => {
    const { hub } = start(), far = page(hub, 0, 'trip', false);
    expect(await hub.look()).toMatch(/No game is on a trip/);
    const own = page(hub, 1);
    hub.from(far.line, 'gm:news', { news: [{ tick: 1, text: 'false news', wake: true }] });
    hub.from(far.line, 'gm:message', { seat: -5, text: 'from afar' });
    hub.from(far.line, 'gm:hello', null as never);
    const text = await hub.look();
    expect(text).toContain('from afar'); expect(text).toContain('trip 1'); expect(text).not.toContain('false news');
    expect(far.got.asked).toHaveLength(0); expect(own.got.asked).toHaveLength(2 - 1);
  });

  it('forgets what waited on a trip that is over', async () => {
    const { hub, log } = start(), a = page(hub);
    await hub.move(['reset', 'camp'], 'why');
    hub.from(a.line, 'gm:fresh', {});
    expect(a.got.board!.moves).toEqual([]);
    expect(log.at(-1)!.kind).toBe('never met');
  });

  it('wants a reason, hides a move until it is met, and logs it with the verdict', async () => {
    const { hub, log } = start(), a = page(hub);
    expect((await hub.move(['reset', 'camp'], ' ')).ok).toBe(false);
    expect((await hub.move(['no'], 'why')).ok).toBe(false);
    expect((await hub.move(['reset', 'camp'], 'they liked it')).ok).toBe(true);
    const row = a.got.board!.moves[0];
    expect(row).toEqual({ id: row.id, says: '', why: '', met: false });
    hub.from(a.line, 'gm:verdict', { id: row.id, good: true, note: '' });
    expect(log.some((r) => r.kind === 'verdict')).toBe(false);
    hub.from(a.line, 'gm:met', { id: row.id });
    expect(a.got.board!.moves[0]).toMatchObject({ says: 'Did it', why: 'they liked it', met: true });
    hub.from(a.line, 'gm:verdict', { id: row.id, good: false, note: 'dull' });
    expect(log.map((r) => r.kind)).toEqual(['trip', 'refused', 'move', 'met', 'verdict']);
    expect(log.at(-1)).toMatchObject({ good: false, note: 'dull', why: 'they liked it' });
    expect(await hub.wait(5)).toContain('bad, "dull"');
  });
});
