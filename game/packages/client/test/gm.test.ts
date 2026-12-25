/** The live game master: its words made into moves, what it reads, and the dev server's hub between it and the pages. */
import { describe, expect, it } from 'vitest';
import { ARCH, KIND, MAX_SEATS, NO_INPUT, STOPS, STOP_PHASE, TRIP, applyCheat, createWorld, hashWorld, markerOf, step, stopPhase, tripSpots, type World } from '@wizard-sim/sim';
import { GmHub, type PageLine } from '../gm/hub';
import { met, readMove, refusal, type GmMove } from '../src/gm/moves';
import { TripWatch } from '../src/gm/watch';
import type { GmBoard } from '../src/gm/wire';

const trip = (seats = 1): World => createWorld(3, seats, { room: 'trip', dummies: false });
const go = (w: World, ticks: number, each?: () => void): void => { for (let t = 0; t < ticks; t++) { step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); each?.(); } };
const put = (w: World, id: string): void => { const m = markerOf(w.def, id)!; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) { w.bodies.x[s] = m.x + s; w.bodies.y[s] = m.y; } };
const kill = (w: World): void => { for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] !== ARCH.lamp) w.bodies.hp[i] = 0; };
const read = (words: string): GmMove => { const m = readMove(words.split(' ')); if (typeof m === 'string') throw new Error(m); return m; };

describe('the game master\'s moves', () => {
  it('are read from words, and what is wrong with them is said', () => {
    for (const ok of ['reset camp', 'skip town', 'scale village -2', 'scale ambush +3', 'replay camp', 'replay camp 1', 'add pack 14', 'tune swarmer health -3', 'tune shade speed 0']) expect(typeof readMove(ok.split(' ')), ok).toBe('object');
    for (const no of ['', 'burn camp', 'reset', 'reset moon', 'scale camp', 'scale camp 9', 'scale camp 1.5', 'add pack', 'add wolves 3', 'add pack 40', 'tune swarmer luck 1', 'tune swarmer health 4', 'tune wizard health 1']) expect(typeof readMove(no.split(' ')), no).toBe('string');
  });

  it('are refused with a reason, and trying one changes nothing', () => {
    const w = trip(), h = hashWorld(w);
    expect(refusal(w, read('scale camp 1'))).toBeNull();
    expect(refusal(w, read('replay camp'))).toMatch(/not been there/);
    expect(hashWorld(w)).toBe(h);
    put(w, 'cut-0'); go(w, 5);
    expect(refusal(w, read('skip camp'))).toMatch(/fighting/);
    expect(refusal(w, read('add pack 0'))).toMatch(/Free spots/);
    expect(refusal(createWorld(1, 1, { room: 'practice' }), read('reset camp'))).toMatch(/not on the trip/);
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
    kill(w); go(w, 30); fought = 1;
    expect(told()).toEqual([true, true, false, true]);
    w.bodies.x[0] = spot.x; w.bodies.y[0] = spot.y; go(w, 5); kill(w); go(w, 30);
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
    look(60 * (TRIP.again + 1)); put(w, 'trap-0'); look(20); kill(w); look(60);
    expect(woke.at(-1)).toMatch(/Beaten: the cart on the road in \d+ s\. .*falls: 2; all down 1 time$/);
    expect(news.filter((n) => n.startsWith('Beaten'))).toHaveLength(1);
    put(w, 'way-0'); look(60 * 80);
    expect(woke.filter((n) => n.startsWith('Quiet'))).toHaveLength(1);
    const text = watch.text(w);
    for (const s of STOPS) expect(text).toContain(`- ${s.id} (`);
    expect(text).not.toMatch(/NaN|undefined|Infinity/);
  });

  it('counts a fight set up again from its own start', () => {
    const w = trip(), watch = new TripWatch(w), woke: string[] = [];
    const look = (ticks: number): void => go(w, ticks, () => { for (const n of watch.step(w)) if (n.wake) woke.push(n.text); });
    put(w, 'trap-0'); look(60 * 6); w.bodies.hp[0] = 40; look(2);
    applyCheat(w, read('replay ambush').cheat); watch.forget(w, { stop: 'ambush' }); look(30);
    expect(watch.text(w)).not.toMatch(/ambush.*(beaten|FIGHT)/);
    put(w, 'trap-0'); look(20); kill(w); look(20);
    expect(woke.at(-1)).toMatch(/Beaten: the cart on the road in [01] s\. .*falls: 0/);
    expect(watch.beaten).toBe(1);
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
  const page = (hub: GmHub, seat = 0, isTrip = true, local = true) => {
    const got = { board: null as GmBoard | null, asked: [] as string[][] };
    const line: PageLine = { local, send: (e, d) => {
      if (e === 'gm:board') { got.board = d as GmBoard; return; }
      const a = d as { n: number; what: string; words: string[] };
      got.asked.push(a.words);
      hub.from(line, 'gm:answer', { n: a.n, ok: a.words[0] !== 'no', text: a.what === 'look' ? `trip ${seat}` : 'Done.', says: 'Did it' });
    } };
    hub.from(line, 'gm:hello', { trip: isTrip, seat });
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
    const { hub } = start(), friend = page(hub, 1), host = page(hub, 0); page(hub, 0, false);
    expect(await hub.look()).toContain('trip 0');
    hub.from(friend.line, 'gm:news', { news: [{ tick: 1, text: 'from a friend', wake: true }] });
    expect(await hub.look()).not.toContain('from a friend');
    hub.gone(host.line);
    expect(await hub.look()).toContain('trip 1');
    hub.gone(friend.line);
    expect(await hub.look()).toMatch(/No game is on the trip/);
  });

  it('takes a page elsewhere for a player only: it can write, never answer or bring news', async () => {
    const { hub } = start(), far = page(hub, 0, true, false);
    expect(await hub.look()).toMatch(/No game is on the trip/);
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
