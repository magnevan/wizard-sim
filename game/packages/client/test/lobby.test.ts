import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_INPUT, createWorld, quantize, type World } from '@wizard-sim/sim';
import { subscribe, type Bus } from '../src/net/bus';
import { Room } from '../src/net/lobby';
import { NetPlay } from '../src/net/netplay';
import { cleanCode, cleanName, parseRoom } from '../src/net/room-msg';
import { inParts, joiner } from '../src/net/webrtc';

/** A moment of real time under the fake clock: a snapshot is gzipped through a stream. */
const realTimeout = setTimeout;
const realTick = () => new Promise<void>((r) => { realTimeout(r, 2); });

const el = () => ({ style: {} as Record<string, string>, dataset: {} as Record<string, string>, innerHTML: '', addEventListener: () => {}, id: '' });

/** An in-memory bus whose pages can vanish without a word. */
function hub() {
  const pages: { self: string; dead: boolean; handlers: Map<string, ((d: unknown, f: string) => void)[]> }[] = [];
  const make = (self: string): Bus => {
    const me = { self, dead: false, handlers: new Map<string, ((d: unknown, f: string) => void)[]>() };
    pages.push(me);
    return {
      kind: 'broadcast', self,
      emit: (topic, data) => { if (!me.dead) for (const p of pages) if (p !== me && !p.dead) for (const fn of p.handlers.get(topic) ?? []) fn(JSON.parse(JSON.stringify(data)), self); },
      on: (topic, fn) => subscribe(me.handlers, topic, fn),
    };
  };
  return { make, kill: (self: string) => { pages.find((p) => p.self === self)!.dead = true; } };
}

interface Page { room: Room; net?: NetPlay; world?: World }

describe('the lobby', () => {
  let bus: ReturnType<typeof hub>;
  beforeEach(() => {
    vi.stubGlobal('document', { createElement: el, body: { appendChild: () => {} } });
    vi.stubGlobal('window', { setInterval: (f: () => void, ms: number) => setInterval(f, ms), addEventListener: () => {} });
    vi.useFakeTimers();
    bus = hub();
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  const enter = async (id: string, name: string, build = 'b1'): Promise<Page> => {
    const room = new Room(bus.make(id), name, build, { scenario: 'practice' });
    void room.enter('ABCD', () => 'ABCD');
    await vi.advanceTimersByTimeAsync(3500);
    return { room };
  };
  /** The page has loaded the game: it plays with its lobby's people. */
  const load = (p: Page): void => {
    p.world = createWorld(1, 1, { room: 'practice' });
    p.net = new NetPlay(p.room.bus, p.world, 'practice', () => {});
    p.net.enterFrom(p.room);
  };
  /** Run the pages until each world reaches `until`, as main3d.ts does; `loaded`: the pages past their loading screen. */
  const play = async (pages: Page[], frames: number, loaded: Page[] = pages): Promise<void> => {
    for (let f = 0; f < frames; f++) {
      for (const p of pages) {
        const n = p.net!, s = n.session;
        if (n.state !== 'playing' || !s) continue;
        n.pump(performance.now());
        if (loaded.includes(p)) n.ready();
        if (n.waiting) continue;
        for (let r = 1 + Math.max(0, Math.min(6, s.lag - 2)); r > 0; r--) {
          while (s.nextScheduled <= p.world!.clock[0] + s.delay) s.pushLocal(quantize({ ...NO_INPUT, moveX: [60, -60, 30, -30][n.seat] }));
          s.advance(1);
        }
      }
      await vi.advanceTimersByTimeAsync(17);
    }
  };
  /** Every page's confirmed hashes agree, and they're within a few ticks of each other. */
  const inStep = (pages: Page[]) => {
    expect(pages.map((p) => p.net!.session!.desyncs)).toEqual(pages.map(() => []));
    const t = pages.map((p) => p.world!.clock[0]);
    expect(Math.max(...t) - Math.min(...t)).toBeLessThan(20);
    expect(Math.min(...t)).toBeGreaterThan(60);
  };

  it('the first page in is the host; the others see the same people and the host\'s pick', async () => {
    const a = await enter('a', 'Ada'), b = await enter('b', 'Bo'), c = await enter('c', '');
    expect([a, b, c].map((p) => p.room.isHost)).toEqual([true, false, false]);
    a.room.setPick({ scenario: 'opening', at: 'battery' });
    b.room.setPick({ scenario: 'drum' }); // not the host: nothing happens
    c.room.rename('Cy');
    await vi.advanceTimersByTimeAsync(1200);
    for (const p of [a, b, c]) {
      expect(p.room.members.map((m) => m.name)).toEqual(['Ada', 'Bo', 'Cy']);
      expect(p.room.pick).toEqual({ scenario: 'opening', at: 'battery' });
    }
  });

  it('turns away a fifth page and another build', async () => {
    for (const id of ['a', 'b', 'c']) await enter(id, id);
    expect((await enter('x', 'Old', 'b0')).room.status).toBe('build');
    await enter('d', 'd');
    expect((await enter('e', 'e')).room.status).toBe('full');
  });

  it('the next in line is the host when the host leaves, or goes silent', async () => {
    const a = await enter('a', 'Ada'), b = await enter('b', 'Bo'), c = await enter('c', 'Cy');
    a.room.leave();
    await vi.advanceTimersByTimeAsync(1100);
    expect([b.room.isHost, c.room.isHost, c.room.host]).toEqual([true, false, 'b']);
    bus.kill('b');
    await vi.advanceTimersByTimeAsync(95_000);
    expect([c.room.isHost, c.room.members.length]).toEqual([true, 1]);
  });

  it('everyone starts together: nobody steps until the slowest page has loaded', async () => {
    const a = await enter('a', 'Ada'), b = await enter('b', 'Bo'), c = await enter('c', 'Cy');
    a.room.start();
    await vi.advanceTimersByTimeAsync(100);
    expect([b.room.go, c.room.go]).toEqual([true, true]);
    load(b); load(a); // the host isn't the first to load
    await play([a, b], 600); // 10 s, far past the 2.5 s silence limit
    expect(a.net!.state).toBe('playing');
    expect([a.world!.clock[0], b.world!.clock[0]]).toEqual([0, 0]);
    expect(a.net!.waitView()!.people).toEqual([{ name: 'Ada', ready: true }, { name: 'Bo', ready: true }, { name: 'Cy', ready: false }]);
    expect([a.net!.waitView()!.canSkip, b.net!.waitView()!.canSkip]).toEqual([true, false]);
    load(c);
    await play([a, b, c], 300);
    expect([a, b, c].map((p) => p.net!.waitView())).toEqual([null, null, null]);
    inStep([a, b, c]);
  });

  it('the host can start without a page that is still loading, and it gets its seat when it has', async () => {
    const a = await enter('a', 'Ada'), b = await enter('b', 'Bo'), c = await enter('c', 'Cy');
    a.room.start();
    await vi.advanceTimersByTimeAsync(100);
    load(a); load(b);
    await play([a, b], 60);
    a.net!.skipLoading();
    await play([a, b], 300);
    inStep([a, b]);
    expect(a.net!.session!.isOut(2)).toBe(true);
    // Cy's wizard is in the world already, so the others are told why it stands there
    expect([a.net!.absent(), b.net!.absent()]).toEqual([[{ name: 'Cy', lost: false }], [{ name: 'Cy', lost: false }]]);
    load(c);
    for (let i = 0; i < 200 && c.net!.state !== 'playing'; i++) { await play([a, b], 5); await realTick(); }
    expect([c.net!.state, c.net!.seat]).toEqual(['playing', 2]);
    await play([a, b, c], 300);
    expect([a.net!.absent(), c.net!.absent()]).toEqual([[], []]);
    // Cy came in late; a link lost now is a lost link, not a load (to the others, and Cy's page knows who had been in)
    bus.make('ear').emit('nc', { t: 'bye', m: (a.net as unknown as { match: string }).match, f: 2 });
    await play([a, b], 200);
    expect(a.net!.absent()).toEqual([{ name: 'Cy', lost: true }]);
    inStep([a, b]);
  });

  it('a friend who comes mid-match comes in when the host next picks a scenario', async () => {
    const a = await enter('a', 'Ada'), b = await enter('b', 'Bo');
    a.room.start();
    await vi.advanceTimersByTimeAsync(100);
    load(a); load(b);
    await play([a, b], 200);
    const c = { room: new Room(bus.make('c'), 'Cy', 'b1', { scenario: 'practice' }) } as Page;
    void c.room.enter('ABCD', () => 'ABCD');
    await play([a, b], 300);
    expect(c.room.playingIn).toBe('practice');
    expect(a.net!.lobbyView().waiting).toEqual(['Cy']);
    load(c); // its lobby page hears the start naming it, and loads the game (lobby-page.ts)
    expect(a.net!.switchRoom('practice')).toBe(true);
    await play([a, b, c], 300);
    expect(c.net!.seat).toBe(2);
    inStep([a, b, c]);
  });

  it('the host goes while everyone loads: the next one starts the match', async () => {
    const a = await enter('a', 'Ada'), b = await enter('b', 'Bo'), c = await enter('c', 'Cy');
    a.room.start();
    await vi.advanceTimersByTimeAsync(100);
    a.room.leave();
    load(b); load(c);
    await vi.advanceTimersByTimeAsync(1500);
    await play([b, c], 300);
    expect([b.net!.seat, c.net!.seat]).toEqual([0, 1]);
    inStep([b, c]);
  });

  it('the host goes while the match is held for a page still loading: that page still gets the start', async () => {
    const a = await enter('a', 'Ada'), b = await enter('b', 'Bo'), c = await enter('c', 'Cy');
    a.room.start();
    await vi.advanceTimersByTimeAsync(100);
    load(a); load(c);
    await play([a, c], 60);
    a.net!.leave(); a.room.leave();
    await play([c], 60);
    load(b);
    await play([b, c], 400);
    expect([b.net!.seat, c.net!.seat]).toEqual([1, 2]);
    inStep([b, c]);
  });

  it('two pages that fell out of their match start again together', async () => {
    const a = await enter('a', 'Ada'), b = await enter('b', 'Bo');
    a.room.start();
    await vi.advanceTimersByTimeAsync(100);
    load(a); load(b);
    await play([a, b], 200);
    const was = a.net!.match;
    for (const p of [a, b]) (p.net as unknown as { dropped(): void }).dropped();
    await vi.advanceTimersByTimeAsync(2500);
    await play([a, b], 300);
    expect(a.net!.match).not.toBe(was);
    inStep([a, b]);
  });

  it('a page the room turned away cannot start a match for it', async () => {
    const a = await enter('a', 'Ada'), b = await enter('b', 'Bo');
    a.room.start();
    await vi.advanceTimersByTimeAsync(100);
    load(b);
    bus.make('x').emit('lobby', { t: 'start', match: 'evil', seed: 1, room: 'practice', delay: 2, players: ['x', 'b'], tuning: {} });
    expect([b.net!.state, b.net!.match]).toEqual(['joining', '']);
  });
});

describe('what a stranger may send', () => {
  it('cleans codes and names', () => {
    expect(cleanCode(' ab-c0d9 ')).toBe('ABCD');
    expect(cleanName('  Bo\u202e\n the   Bold and Very Long ')).toBe('Bo the Bold and');
  });

  it('refuses lobby messages of the wrong shape', () => {
    const ok = { t: 'state', code: 'ABCD', members: [{ id: 'a', name: 'Ada' }], pick: { scenario: 'opening' }, go: false, playing: '', near: true };
    expect(parseRoom(ok)).toEqual(ok);
    const bad = [null, 3, { t: 'hi' }, { ...ok, members: [] }, { ...ok, members: Array(5).fill({ id: 'a', name: 'x' }) }, { ...ok, members: [{ id: 'a', name: 'x'.repeat(99) }] },
      { ...ok, pick: { scenario: 4 } }, { ...ok, go: 1 }, { ...ok, code: 'x'.repeat(99) }, { t: 'no', code: 'ABCD', to: 'a', why: 'rude' }];
    expect(bad.filter((m) => parseRoom(m) !== null)).toEqual([]);
  });

  it('long messages cross in parts, in any order, and Infinity survives', () => {
    const msg = { t: 'nc', d: { snap: 'x'.repeat(50_000), gone: [null, { from: 3, until: Infinity }] } };
    const parts = inParts(msg, 1);
    expect(parts.length).toBeGreaterThan(3);
    expect(Math.max(...parts.map((p) => JSON.stringify(p).length))).toBeLessThan(16_000);
    const join = joiner();
    const got = [...parts].reverse().map((p) => join(p)).filter((x) => x !== undefined);
    expect(got).toEqual([msg]);
    expect([{ s: 5 }, { s: 'x', id: 1, i: 9, n: 2 }, { s: 'x', id: 1, i: 0, n: 1e9 }, null].map((p) => join(p))).toEqual([undefined, undefined, undefined, undefined]);
  });
});
