/**
 * Links between pages going quiet and coming back, as WebRTC has it: what was said meanwhile lands all at once, in order
 * or shuffled. Two to four real NetPlay pages on delayed links must end up in the match they started, together and in step.
 * To search further, raise the seeds. why: code/2026-12-23-one-side-steps-down
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ARCH, NO_INPUT, cheatInput, createWorld, quantize, quiet } from '@wizard-sim/sim';
import { subscribe, type Bus, type Handlers } from '../src/net/bus';
import type { NetPlay } from '../src/net/netplay';

const el = () => ({ style: {}, dataset: {}, innerHTML: '', addEventListener: () => {}, id: '' });
vi.stubGlobal('document', { createElement: el, body: { appendChild: () => {} } });
vi.stubGlobal('window', { setInterval: () => 0, addEventListener: () => {} });

/** Snapshots being packed or unpacked, which takes real time: a frame waits for them. */
const zip = vi.hoisted(() => ({ busy: 0 }));
vi.mock('../src/net/peer-msg', async (original) => {
  const m = await original<typeof import('../src/net/peer-msg')>();
  const counted = <A extends unknown[], R>(f: (...a: A) => Promise<R>) => async (...a: A): Promise<R> => { zip.busy++; try { return await f(...a); } finally { zip.busy--; } };
  return { ...m, packSnap: counted(m.packSnap), unpackSnap: counted(m.unpackSnap) };
});

let clock = 1000;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
});
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

type Link = [number, number];
const FRAME = 17, LATENCY = 20;

/** `foe`: a brute stands by them from the start, so it is never quiet and a silent friend stops the match after a second. */
async function party(n: number, seed: number, shuffled = false, foe = false) {
  const { NetPlay } = await import('../src/net/netplay');
  let r = seed * 7919 + 1;
  const rnd = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;
  const ids = ['aaaa', 'bbbb', 'cccc', 'dddd'].slice(0, n);
  const key = (a: number, b: number) => (a < b ? `${a}${b}` : `${b}${a}`);
  const cut = new Set<string>();
  let held: { key: string; run: () => void }[] = [], delayed = false;
  const ears: Handlers[] = ids.map(() => new Map());
  const worlds = ids.map((_, i) => createWorld(i + 1, 1));
  const pages: NetPlay[] = ids.map((id, i) => new NetPlay({
    kind: 'broadcast', self: id,
    on: (topic, fn) => subscribe(ears[i], topic, fn),
    emit: (topic, data) => ids.forEach((_, j) => {
      if (j === i) return;
      const copy = structuredClone(data);
      const run = () => { for (const fn of ears[j].get(topic) ?? []) fn(copy, id); };
      const land = () => { if (cut.has(key(i, j))) held.push({ key: key(i, j), run }); else run(); };
      if (delayed) setTimeout(land, LATENCY + rnd() * LATENCY); else land();
    }),
  } satisfies Bus, worlds[i], 'court', () => {}));
  pages[0].host();
  vi.advanceTimersByTime(1700);
  for (const p of pages.slice(1)) p.join(p.lobbyView().matches[0].match);
  pages[0].start();
  vi.advanceTimersByTime(1700);
  const match = pages[0].match;
  delayed = true;
  // the lobby's room, as far as coming back needs it (net/lobby.ts)
  pages.forEach((p, i) => {
    (p as unknown as { lobbyRoom: unknown }).lobbyRoom = {
      members: ids.map((id) => ({ id, name: id })), isHost: i === 0, host: ids[0], code: 'ABCD', nameOf: (id: string) => id, began: () => {},
      get othersPlaying() { return pages.some((q, j) => j !== i && q.state === 'playing'); },
    };
  });

  let now = 0;
  const play = async (ms: number) => {
    for (const end = now + ms; now < end;) {
      now += FRAME; clock += FRAME;
      pages.forEach((p, i) => {
        p.pump(now);
        const s = p.session, w = worlds[i];
        if (!s) return;
        for (let k = 1 + Math.max(0, Math.min(6, s.lag - 2)); k > 0; k--) {
          while (s.nextScheduled <= w.clock[0] + s.delay) {
            const input = quantize({ ...NO_INPUT, moveX: [60, -60, 30, -30][p.seat], aimX: 64, aimY: 0 });
            s.pushLocal(p.withPlace(foe && p.seat === 0 && s.nextScheduled === 5 ? cheatInput(w, 0, input, { do: 'spawn', arg: ARCH.brute, x: w.bodies.x[0] + 8, y: w.bodies.y[0] }) : input));
          }
          s.advance(1);
        }
      });
      vi.advanceTimersByTime(FRAME);
      do await new Promise((done) => setImmediate(done)); while (zip.busy);
    }
  };
  const sever = (links: Link[]) => { for (const [a, b] of links) cut.add(key(a, b)); };
  const heal = (links: Link[]) => {
    for (const [a, b] of links) {
      const k = key(a, b), mine = held.filter((h) => h.key === k);
      cut.delete(k);
      held = held.filter((h) => h.key !== k);
      if (shuffled) mine.sort(() => rnd() - 0.5);
      for (const h of mine) h.run();
    }
  };
  /** Everyone plays the match they began, with everyone, in step, and it moves. */
  const together = async () => {
    const at = worlds.map((w) => w.clock[0]);
    await play(1000);
    expect(pages.map((p) => [p.state, p.match, p.lobbyView().seats.map((x) => x.status).filter((x) => x !== 'you' && x !== 'here'), p.session?.desyncs ?? null]))
      .toEqual(pages.map(() => ['playing', match, [], []]));
    worlds.forEach((w, i) => expect(w.clock[0] - at[i]).toBeGreaterThan(40));
    expect(new Set(pages.map((p) => p.seat)).size).toBe(n);
  };
  return { pages, worlds, play, sever, heal, together, rnd };
}

const HALVES: Link[] = [[0, 2], [0, 3], [1, 2], [1, 3]];

it.each([2660, 3140])('four players split two against two for %i ms', async (ms) => {
  const m = await party(4, ms);
  await m.play(1500);
  m.sever(HALVES);
  await m.play(ms);
  m.heal(HALVES);
  await m.play(12000);
  await m.together();
}, 30_000);

it.each([3300, 4800, 6000])('three players, and only the link between two of them stalls for %i ms', async (ms) => {
  const m = await party(3, ms);
  await m.play(1500);
  m.sever([[0, 1]]);
  await m.play(ms);
  m.heal([[0, 1]]);
  await m.play(12000);
  await m.together();
}, 30_000);

// Seeds that froze, split or restarted a match while this was built, and a few beside them.
it.each([7, 11, 17, 44, 110, 116, 125, 308, 319])('random links go twice (seed %i)', async (seed) => {
  const n = 2 + (seed % 3), m = await party(n, seed, seed % 2 === 0);
  await m.play(1500);
  const links: Link[] = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (m.rnd() < 0.5) links.push([a, b]);
  if (!links.length) links.push([0, 1]);
  m.sever(links);
  await m.play(2400 + m.rnd() * 5000);
  for (const l of links) { m.heal([l]); await m.play(m.rnd() * 3000); }
  m.sever(links);
  await m.play(500 + m.rnd() * 9000);
  m.heal(links);
  await m.play(20000);
  await m.together();
}, 60_000);

it('a page slow to fetch the next room is waited for, and nobody is dropped', async () => {
  const m = await party(2, 1);
  for (const p of m.pages) p.holdStarts = true;
  await m.play(1500);
  // the layout's fetch, as begin() has it, but 4 s long
  const b = m.pages[1] as unknown as { begin(s: { match: string }): void; beginNow(s: object): void; beginning: string };
  b.begin = (s) => {
    if (b.beginning === s.match) return;
    b.beginning = s.match;
    setTimeout(() => { b.beginning = ''; b.beginNow(s); }, 4000);
  };
  m.pages[0].switchRoom('court');
  const match = m.pages[0].match;
  m.pages[0].ready();
  await m.play(4500);
  m.pages[1].ready();
  await m.play(1500);
  expect(m.pages.map((p) => [p.state, p.match, p.waiting])).toEqual([['playing', match, false], ['playing', match, false]]);
  expect(m.pages.map((p) => p.lobbyView().seats.map((x) => x.status))).toEqual([['you', 'here'], ['here', 'you']]);
  expect(m.pages[1].session!.tick).toBeGreaterThan(40);
}, 30_000);

it('says whom the match waits for while it stands still, and stops once they are back or dropped', async () => {
  const m = await party(2, 5, false, true), [a, b] = m.pages;
  await m.play(1500);
  m.sever([[0, 1]]);
  await m.play(900);
  expect(a.waitingFor()).toBeNull(); // still playing on
  await m.play(700);
  const at = a.session!.tick;
  expect([a.waitingFor(), b.waitingFor()]).toEqual([{ names: ['bbbb'], all: false }, { names: ['aaaa'], all: false }]);
  await m.play(300);
  expect(a.session!.tick).toBe(at);
  m.heal([[0, 1]]);
  await m.play(700);
  expect([a.waitingFor(), b.waitingFor()]).toEqual([null, null]);
  m.sever([[0, 1]]);
  await m.play(3300);
  expect([a.waitingFor(), a.session!.isOut(1)]).toEqual([null, true]);
}, 30_000);

it('tells a player cut off from everyone that it may be their own link, and the others the one name', async () => {
  const m = await party(3, 6, false, true);
  await m.play(1500);
  m.sever([[0, 2], [1, 2]]);
  await m.play(1700);
  expect(m.pages.map((p) => p.waitingFor())).toEqual([{ names: ['cccc'], all: false }, { names: ['cccc'], all: false }, { names: ['aaaa', 'bbbb'], all: true }]);
}, 30_000);

it('does not blame a player\'s own link when two others stand still for each other', async () => {
  const m = await party(3, 7);
  await m.play(1500);
  m.sever([[0, 2]]);
  for (let k = 0; k < 26; k++) { await m.play(100); expect(m.pages[1].waitingFor()?.all ?? false).toBe(false); }
}, 30_000);

it('a wait of one slow frame is not worth a word', async () => {
  const m = await party(2, 8), a = m.pages[0];
  await m.play(1500);
  m.sever([[0, 1]]);
  await m.play(1070);
  m.heal([[0, 1]]);
  for (let k = 0; k < 30; k++) { await m.play(20); expect(a.waitingFor()).toBeNull(); }
}, 30_000);

it('plays on in a quiet stretch while a friend is silent, and neither is put back when the link returns', async () => {
  const m = await party(2, 9), [a, b] = m.pages;
  await m.play(1500);
  const from = a.session!.tick;
  m.sever([[0, 1]]);
  for (let k = 0; k < 22; k++) { await m.play(100); expect([a.waitingFor(), b.waitingFor()]).toEqual([null, null]); }
  expect(a.session!.tick - from).toBeGreaterThan(120);
  const walked = [m.worlds[0].bodies.x[0], m.worlds[1].bodies.x[1]];
  m.heal([[0, 1]]);
  await m.play(100);
  expect([a.session!.isOut(1), b.session!.isOut(0)]).toEqual([false, false]);
  expect(m.worlds[0].bodies.x[0]).toBeGreaterThanOrEqual(walked[0]);
  expect(m.worlds[1].bodies.x[1]).toBeLessThanOrEqual(walked[1]);
  await m.together();
}, 30_000);

it.each([[false, 'where they had walked'], [true, 'where they were left, in a fight']])('a player dropped and back stands (enemy near: %s) %s', async (foe) => {
  const m = await party(2, 10, false, foe), [a, b] = m.pages;
  await m.play(1200);
  m.sever([[0, 1]]);
  await m.play(3600);
  expect([a.session!.isOut(1), b.session!.isOut(0)]).toEqual([true, true]);
  const left = m.worlds[0].bodies.x[1], walked = m.worlds[1].bodies.x[1];
  expect(left - walked).toBeGreaterThan(2);
  m.heal([[0, 1]]);
  let back = NaN;
  for (let k = 0; k < 200 && Number.isNaN(back); k++) { await m.play(20); if (b.state === 'playing' && !b.returnsTo && !a.session!.isOut(1) && b.session!.confirmed > b.session!.goneSeats()[1]!.until + 5) back = m.worlds[0].bodies.x[1]; }
  expect(quiet(m.worlds[0])).toBe(!foe);
  if (foe) expect(back).toBeGreaterThan(left - 1); else expect(back).toBeLessThan(walked + 0.5);
  await m.together();
}, 30_000);

it('a page that missed a drop learns of it from the next coordinator, also when that one had once given the seat back', async () => {
  const m = await party(4, 12), [, b, c] = m.pages;
  await m.play(1500);
  // seats 0 and 3 fall out, and seat 1 gives both their seats back
  m.sever([[0, 1], [0, 2], [0, 3], [1, 3], [2, 3]]);
  await m.play(3500);
  m.heal([[1, 3], [2, 3]]); await m.play(3000);
  m.heal([[0, 1], [0, 2], [0, 3]]); await m.play(4000);
  await m.together();
  // seat 3 is lost again; seat 0 says so, to seat 1 only, and then is lost itself
  m.sever([[0, 3], [1, 3], [2, 3]]);
  await m.play(2300);
  m.sever([[0, 2]]);
  for (let k = 0; k < 60 && b.session!.goneSeats()[3]?.until !== Infinity; k++) await m.play(20);
  expect([b, c].map((p) => p.session!.goneSeats()[3]?.until === Infinity)).toEqual([true, false]);
  m.sever([[0, 1]]);
  const was = c.session;
  await m.play(4200);
  expect(c.session!.goneSeats().map((g) => g?.until === Infinity)).toEqual([true, false, false, true]);
  expect(c.session).toBe(was); // (made right on the spot, not by coming in anew)
  expect(Math.abs(c.session!.confirmed - b.session!.confirmed)).toBeLessThan(20);
}, 30_000);

// (seat 0 leads the match, so it falling silent second is the longest: nobody drops seat 1 before seat 0 is out as well)
it.each([[2, 1000], [2, 2400], [0, 800], [0, 1500], [0, 2450]])('nobody stands still in a quiet stretch when seat 1 falls silent and seat %i %i ms after', async (second, apart) => {
  const m = await party(3, 13), a = m.pages[2 - second].session!;
  await m.play(1500);
  m.sever([[0, 1], [1, 2]]);
  let last = a.tick, stood = 0;
  const watch = async (ms: number) => { for (const end = clock + ms; clock < end;) { await m.play(FRAME); if (a.tick === last) stood++; last = a.tick; } };
  await watch(apart);
  m.sever([[0, 2]]);
  await watch(5500);
  expect([a.isOut(1), a.isOut(second), stood]).toEqual([true, true, 0]);
  m.heal([[0, 1], [1, 2], [0, 2]]);
  await m.play(12000);
  await m.together();
}, 30_000);
