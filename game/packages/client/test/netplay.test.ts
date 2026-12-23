import { describe, expect, it, vi } from 'vitest';
import { BTN, EL, NO_INPUT, N_EL, applyCheat, cheatsOf, createWorld, hashWorld, partyOf, quantize } from '@wizard-sim/sim';
import { subscribe, type Bus } from '../src/net/bus';

// A minimal DOM for the Co-op panel (it only needs elements to write into).
const el = () => ({ style: {} as Record<string, string>, dataset: {} as Record<string, string>, innerHTML: '', addEventListener: () => {}, id: '' });
vi.stubGlobal('document', { createElement: el, body: { appendChild: () => {} } });
vi.stubGlobal('window', { setInterval: () => 0, addEventListener: () => {} });

/** An in-memory bus: every page hears every other page's messages, in order, at once. */
function hub() {
  const pages: { self: string; handlers: Map<string, ((d: unknown, f: string) => void)[]> }[] = [];
  return (self: string): Bus => {
    const me = { self, handlers: new Map<string, ((d: unknown, f: string) => void)[]>() };
    pages.push(me);
    return {
      kind: 'broadcast', self,
      emit: (topic, data) => { for (const p of pages) if (p !== me) for (const fn of p.handlers.get(topic) ?? []) fn(JSON.parse(JSON.stringify(data)), self); },
      on: (topic, fn) => subscribe(me.handlers, topic, fn),
    };
  };
}

describe('online co-op over the bus', () => {
  it('host, join, start: both pages run the same world', async () => {
    vi.useFakeTimers();
    const { NetPlay } = await import('../src/net/netplay');
    const bus = hub();
    const wa = createWorld(1, 1), wb = createWorld(2, 1);
    const a = new NetPlay(bus('aaaa'), wa, 'court', () => {});
    const b = new NetPlay(bus('bbbb'), wb, 'court', () => {});
    a.host();
    vi.advanceTimersByTime(1600);
    b.join([...(b as unknown as { open: Map<string, unknown> }).open.keys()][0]);
    a.start();
    vi.advanceTimersByTime(1500);
    expect(a.state).toBe('playing');
    expect(b.state).toBe('playing');
    expect([a.seat, b.seat]).toEqual([0, 1]);
    expect(hashWorld(wa)).toBe(hashWorld(wb)); // both started from the same seed and room

    // Play 300 ticks; each page only knows its own input.
    let now = 0;
    for (let f = 0; f < 900 && (wa.clock[0] < 300 || wb.clock[0] < 300); f++) {
      now += 17;
      for (const [p, w] of [[a, wa], [b, wb]] as const) {
        p.pump(now);
        const s = p.session!;
        if (w.clock[0] < 300 && s.nextScheduled <= w.clock[0] + s.delay) {
          s.pushLocal(quantize({ ...NO_INPUT, moveX: p.seat ? -60 : 60, buttons: f % 90 < 3 ? BTN.force : 0, press0: f % 90 === 50 ? 8 : 0, aimX: 64, aimY: 0 }));
        }
        if (w.clock[0] < 300) s.advance(1);
      }
    }
    expect([wa.clock[0], wb.clock[0]]).toEqual([300, 300]);
    expect(hashWorld(wa)).toBe(hashWorld(wb));
    expect(a.session!.desyncs).toEqual([]);
    vi.useRealTimers();
  });

  it('a player leaves, the others carry on, and a new page takes the seat back', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const { NetPlay } = await import('../src/net/netplay');
    type Page = InstanceType<typeof NetPlay>;
    const bus = hub();
    const worlds = [createWorld(1, 1), createWorld(2, 1), createWorld(3, 1)];
    const [a, b, c] = ['aaaa', 'bbbb', 'cccc'].map((id, i) => new NetPlay(bus(id), worlds[i], 'court', () => {}));
    a.host();
    vi.advanceTimersByTime(1600);
    const match = [...(b as unknown as { open: Map<string, unknown> }).open.keys()][0];
    b.join(match); c.join(match);
    a.start();
    vi.advanceTimersByTime(1500);
    expect([a.state, b.state, c.state]).toEqual(['playing', 'playing', 'playing']);

    let now = 0, f = 0;
    const play = (pages: [Page, ReturnType<typeof createWorld>][], until: number) => {
      for (let n = 0; n < until * 3 && pages.some(([, w]) => w.clock[0] < until); n++, f++) {
        now += 17;
        for (const [p, w] of pages) {
          p.pump(now);
          const s = p.session;
          if (!s) continue;
          for (let r = 1 + Math.max(0, Math.min(6, s.lag - 2)); r > 0 && w.clock[0] < until; r--) {
            while (s.nextScheduled <= w.clock[0] + s.delay) s.pushLocal(quantize({ ...NO_INPUT, moveX: [60, -60, 30][p.seat], buttons: f % 90 < 3 ? BTN.force : 0, press0: f % 90 === 50 ? 8 : 0, aimX: 64, aimY: 0 }));
            s.advance(1);
          }
        }
        vi.advanceTimersByTime(17);
      }
    };
    play([[a, worlds[0]], [b, worlds[1]], [c, worlds[2]]], 200);
    c.leave(); // says bye: the others agree on the drop at once
    play([[a, worlds[0]], [b, worlds[1]]], 400);
    expect([worlds[0].clock[0], worlds[1].clock[0]]).toEqual([400, 400]);
    expect(a.session!.isGone(399, 2) && b.session!.isGone(399, 2)).toBe(true);
    expect(hashWorld(worlds[0])).toBe(hashWorld(worlds[1]));

    // A new page sees the empty seat in the lobby (the coordinator announces it) and takes it.
    const wd = createWorld(9, 1);
    const d = new NetPlay(bus('dddd'), wd, 'court', () => {});
    const ear = bus('ear'), resumes: unknown[] = [];
    let ask: unknown;
    ear.on('nc', (m) => { if ((m as { t: string }).t === 'rejoin') ask = m; if ((m as { t: string }).t === 'resume') resumes.push(m); });
    play([[a, worlds[0]], [b, worlds[1]]], 500);
    expect((d as unknown as { open: Map<string, { rejoin?: boolean }> }).open.get(match)?.rejoin).toBe(true);
    d.join(match);
    await vi.waitFor(() => expect(d.state).toBe('playing'), { timeout: 5000 });
    expect(d.seat).toBe(2);
    ear.emit('nc', ask); // it had asked twice, and the second comes after it was let in: its seat keeps the time it was given
    play([[a, worlds[0]], [b, worlds[1]], [d, wd]], 800);
    expect([worlds[0].clock[0], worlds[1].clock[0], wd.clock[0]]).toEqual([800, 800, 800]);
    // The news of the resume is sent three times: a copy that comes once the seat's inputs are in must not throw them away.
    expect(resumes.length).toBe(3);
    ear.emit('nc', resumes[0]);
    play([[a, worlds[0]], [b, worlds[1]], [d, wd]], 900);
    expect([worlds[0].clock[0], worlds[1].clock[0], wd.clock[0]]).toEqual([900, 900, 900]);
    expect(hashWorld(wd)).toBe(hashWorld(worlds[0]));
    expect(hashWorld(worlds[1])).toBe(hashWorld(worlds[0]));
    expect([a, b, d].every((p) => p.session!.desyncs.length === 0)).toBe(true);
    vi.useRealTimers();
  });

  it('cheats set before the match go into it, and follow their players when someone has left and the room changes', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const { NetPlay } = await import('../src/net/netplay');
    const bus = hub(), worlds = [1, 2, 3].map((seed) => createWorld(seed, 1));
    const pages = ['aaaa', 'bbbb', 'cccc'].map((id, i) => new NetPlay(bus(id), worlds[i], 'court', () => {})), [a, b, c] = pages;
    a.host();
    vi.advanceTimersByTime(1600);
    const match = [...(b as unknown as { open: Map<string, unknown> }).open.keys()][0];
    b.join(match); c.join(match);
    applyCheat(worlds[0], { do: 'god' });
    applyCheat(worlds[0], { do: 'take', who: 1, arg: EL.earth }); applyCheat(worlds[0], { do: 'take', who: 2, arg: EL.water });
    a.start();
    vi.advanceTimersByTime(1500);
    const changed = (w: (typeof worlds)[0], id: number) => [0, 1, 2].map((s) => w.cheats.runes[s * N_EL + id - 1]);
    expect(worlds.map((w) => [[...w.cheats.flags], changed(w, EL.earth), changed(w, EL.water)])).toEqual(worlds.map(() => [[2, 2, 2, 2], [0, -1, 0], [0, 0, -1]]));
    b.leave();
    let now = 0;
    for (let f = 0; f < 200; f++) {
      now += 17;
      for (const [p, w] of [[a, worlds[0]], [c, worlds[2]]] as const) {
        p.pump(now);
        const s = p.session!;
        while (s.nextScheduled <= w.clock[0] + s.delay) s.pushLocal(NO_INPUT);
        s.advance(1);
      }
      vi.advanceTimersByTime(17);
    }
    expect(a.switchRoom('court')).toBe(true);
    vi.advanceTimersByTime(50);
    expect([a.players, c.seat]).toEqual([2, 1]);
    expect(changed(worlds[0], EL.water)).toEqual([0, -1, 0]);
    expect(hashWorld(worlds[0])).toBe(hashWorld(worlds[2]));
    vi.useRealTimers();
  });

  it('a joiner takes the host tuning, and the host can retune mid-match without a desync', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const { NetPlay } = await import('../src/net/netplay');
    const { findTunable, resetTuning, overrides, applyOverrides } = await import('@wizard-sim/sim');
    const bus = hub();
    const wa = createWorld(1, 1), wb = createWorld(2, 1);
    const a = new NetPlay(bus('h'), wa, 'court', () => {});
    const b = new NetPlay(bus('j'), wb, 'court', () => {});
    // Two pages in one process share the tuning tables, so each page's tuning is swapped in around its own steps.
    const own = new Map<unknown, Record<string, number>>();
    const swap = (p: unknown) => { resetTuning(); applyOverrides(own.get(p) ?? {}); };
    const keep = (p: unknown) => own.set(p, overrides());
    findTunable('runes.regen')!.set(0.9); keep(a);
    a.host();
    vi.advanceTimersByTime(1600);
    resetTuning(); keep(b);
    swap(b); b.join([...(b as unknown as { open: Map<string, unknown> }).open.keys()][0]);
    expect(b.state).toBe('joining'); // a different tuning no longer refuses the join
    swap(a); a.start(); keep(a);
    vi.advanceTimersByTime(1500); keep(b);
    expect(own.get(b)!['runes.regen']).toBe(0.9); // the joiner took the host tuning
    for (const p of [a, b]) p.session!.hooks = { before: (w) => p.beforeTick(w.clock[0]) }; // as main.ts does
    let now = 0;
    for (let f = 0; f < 600 && (wa.clock[0] < 400 || wb.clock[0] < 400); f++) {
      now += 17;
      for (const [p, w] of [[a, wa], [b, wb]] as const) {
        swap(p);
        p.pump(now);
        const s = p.session!;
        if (w.clock[0] < 400) {
          if (s.nextScheduled <= w.clock[0] + s.delay) s.pushLocal(quantize({ ...NO_INPUT, moveX: p.seat ? -60 : 60, buttons: f % 60 < 3 ? BTN.force : 0, press0: f % 60 === 30 ? 8 : 0, aimX: 64, aimY: 0 }));
          s.advance(1);
        }
        if (p === a && f === 120) p.proposeTuning({ 'runes.regen': 0.4, 'body.walkSpeed': 6 }); // the host retunes
        keep(p);
      }
      vi.advanceTimersByTime(17);
    }
    expect([wa.clock[0], wb.clock[0]]).toEqual([400, 400]);
    expect(own.get(b)!['body.walkSpeed']).toBe(6);
    expect(hashWorld(wa)).toBe(hashWorld(wb));
    expect(a.session!.desyncs).toEqual([]);
    expect(b.canTune).toBe(false);
    resetTuning();
    vi.useRealTimers();
  });
  it('the host moves the match to another scenario and everyone follows', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const { NetPlay } = await import('../src/net/netplay');
    type Page = InstanceType<typeof NetPlay>;
    const bus = hub();
    const wa = createWorld(1, 1), wb = createWorld(2, 1);
    const a = new NetPlay(bus('hh'), wa, 'practice', () => {});
    const b = new NetPlay(bus('jj'), wb, 'court', () => {});
    a.host();
    vi.advanceTimersByTime(1600);
    b.join([...(b as unknown as { open: Map<string, unknown> }).open.keys()][0]);
    a.start();
    vi.advanceTimersByTime(1500);
    expect(b.roomName).toBe('practice');
    expect(a.isHost && !b.isHost).toBe(true);
    let now = 0, f = 0;
    const play = (pages: [Page, ReturnType<typeof createWorld>][], until: number) => {
      for (let n = 0; n < until * 3 && pages.some(([, w]) => w.clock[0] < until); n++, f++) {
        now += 17;
        for (const [p, w] of pages) {
          p.pump(now);
          const s = p.session!;
          if (w.clock[0] >= until) continue;
          while (s.nextScheduled <= w.clock[0] + s.delay) s.pushLocal(quantize({ ...NO_INPUT, moveX: p.seat ? -60 : 60, buttons: f % 90 < 3 ? BTN.force : 0, press0: f % 90 === 50 ? 8 : 0, aimX: 64, aimY: 0 }));
          s.advance(1);
        }
        vi.advanceTimersByTime(17);
      }
    };
    play([[a, wa], [b, wb]], 150);
    const old = a.match;
    expect(b.switchRoom('court')).toBe(false); // only the host
    expect(a.switchRoom('court')).toBe(true);
    vi.advanceTimersByTime(50);
    expect(b.state).toBe('playing');
    expect(b.match).toBe(a.match);
    expect(a.match).not.toBe(old);
    expect(b.roomName).toBe('court');
    expect([wa.def.id, wb.def.id]).toEqual(['court', 'court']); // both are court worlds now
    expect([wa.clock[0], wb.clock[0]]).toEqual([0, 0]);
    play([[a, wa], [b, wb]], 300);
    expect([wa.clock[0], wb.clock[0]]).toEqual([300, 300]);
    expect(hashWorld(wa)).toBe(hashWorld(wb));
    expect(a.session!.desyncs.length + b.session!.desyncs.length).toBe(0);
    // the chapter jump: the host puts everyone into the infirmary with its well cut free, and both pages build that place
    applyCheat(wa, { do: 'give', who: 1, arg: EL.earth }); // and the cheats that are on go along
    expect(a.switchRoom('infirmary', 'free', { v: 1, pools: { fire: 1, water: 2 } })).toBe(true);
    vi.advanceTimersByTime(50);
    expect(b.roomName).toBe('infirmary');
    expect(b.checkpointName).toBe('free');
    expect([wa.mode.reached?.(wa), wb.mode.reached?.(wb)]).toEqual(['free', 'free']);
    expect(partyOf(wa)).toEqual(partyOf(wb));
    expect(cheatsOf(wa)).toBeDefined();
    expect(cheatsOf(wa)).toEqual(cheatsOf(wb));
    play([[a, wa], [b, wb]], 120);
    expect(hashWorld(wa)).toBe(hashWorld(wb));
    expect(a.session!.desyncs.length + b.session!.desyncs.length).toBe(0);
    vi.useRealTimers();
  });

  it('a page that left stops queuing its old match\'s packets, and Leave during a rejoin stays left', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const { NetPlay } = await import('../src/net/netplay');
    type Page = InstanceType<typeof NetPlay>;
    const bus = hub();
    const worlds = [createWorld(1, 1), createWorld(2, 1), createWorld(3, 1)];
    const [a, b, c] = ['ka', 'kb', 'kc'].map((id, i) => new NetPlay(bus(id), worlds[i], 'court', () => {}));
    a.host();
    vi.advanceTimersByTime(1600);
    const match = [...(b as unknown as { open: Map<string, unknown> }).open.keys()][0];
    b.join(match); c.join(match);
    a.start();
    vi.advanceTimersByTime(1500);
    let now = 0;
    const play = (pages: [Page, ReturnType<typeof createWorld>][], until: number) => {
      for (let n = 0; n < until * 3 && pages.some(([, w]) => w.clock[0] < until); n++) {
        now += 17;
        for (const [p, w] of pages) {
          p.pump(now);
          const s = p.session;
          if (!s || w.clock[0] >= until) continue;
          while (s.nextScheduled <= w.clock[0] + s.delay) s.pushLocal(quantize({ ...NO_INPUT, moveX: p.seat ? -60 : 60, aimX: 64, aimY: 0 }));
          s.advance(1);
        }
        vi.advanceTimersByTime(17);
      }
    };
    const ab: [Page, ReturnType<typeof createWorld>][] = [[a, worlds[0]], [b, worlds[1]]];
    play([...ab, [c, worlds[2]]], 100);
    const old = (c as unknown as { transport: { receive(): unknown[] } }).transport;
    c.leave();
    old.receive();
    play(ab, 300);
    expect(old.receive()).toEqual([]); // nobody reads that inbox any more: it must not fill

    // A page asks for the empty seat, then cancels while the welcome is being unpacked: it stays out.
    const db = bus('kd');
    let d: Page | null = null;
    const on = db.on.bind(db);
    db.on = (topic, fn) => on(topic, (data, from) => {
      fn(data, from);
      if (topic === 'nc' && (data as { t?: string }).t === 'welcome') d!.leave();
    });
    d = new NetPlay(db, createWorld(9, 1), 'court', () => {});
    play(ab, 400);
    d.join(match);
    await vi.waitFor(() => expect(d!.message).toBe('Left the match.'), { timeout: 5000 });
    // let the unpacking finish (real time: only the timers are faked)
    await new Promise<void>((r) => { const t0 = Date.now(); const k = () => (Date.now() - t0 > 300 ? r() : setImmediate(k)); k(); });
    expect(d.state).toBe('off');
    expect(d.session).toBe(null);
    vi.useRealTimers();
  });

  /** Pages on links that can go quiet: what crosses a cut link is held, and lands all at once when it heals (as WebRTC does). */
  async function cutMatch(ids: string[]) {
    const { NetPlay } = await import('../src/net/netplay');
    const cut = new Set<string>(), held: { key: string; run: () => void }[] = [];
    const link = hub();
    const worlds = ids.map((_, i) => createWorld(i + 1, 1));
    const pages = ids.map((id, i) => {
      const bus = link(id);
      return new NetPlay({ ...bus, on: (topic, fn) => bus.on(topic, (d, from) => {
        const key = [id, from].sort().join();
        if (cut.has(key)) held.push({ key, run: () => fn(d, from) }); else fn(d, from);
      }) }, worlds[i], 'court', () => {});
    });
    pages[0].host();
    vi.advanceTimersByTime(1600);
    for (const p of pages.slice(1)) p.join([...(p as unknown as { open: Map<string, unknown> }).open.keys()][0]);
    pages[0].start();
    vi.advanceTimersByTime(1500);
    let now = 0;
    /** `ms` of everyone's frames; the pages in `asleep` run none. */
    const play = (ms: number, asleep: number[] = []) => {
      for (const end = now + ms; now < end;) {
        now += 17;
        pages.forEach((p, i) => {
          if (asleep.includes(i)) return;
          p.pump(now);
          const s = p.session, w = worlds[i];
          if (!s) return;
          for (let r = 1 + Math.max(0, Math.min(6, s.lag - 2)); r > 0; r--) {
            while (s.nextScheduled <= w.clock[0] + s.delay) s.pushLocal(quantize({ ...NO_INPUT, moveX: [60, -60, 30][p.seat], aimX: 64, aimY: 0 }));
            s.advance(1);
          }
        });
        vi.advanceTimersByTime(17);
      }
    };
    const sever = (a: string, b: string) => cut.add([a, b].sort().join());
    const heal = () => { cut.clear(); for (const h of held.splice(0)) h.run(); };
    return { pages, worlds, play, sever, heal, states: () => pages.map((p) => p.state) };
  }

  it.each([2600, 3000, 3400, 6000, 14000])('two pages that give each other up over %i ms of silence: one goes on, one steps down', async (ms) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const m = await cutMatch(['aaaa', 'bbbb']);
    m.play(2000);
    m.sever('aaaa', 'bbbb');
    m.play(ms);
    const tick = m.worlds[0].clock[0];
    m.heal();
    m.play(6000);
    expect(m.states().filter((s) => s === 'playing').length).toBe(1);
    expect(m.states()[0]).toBe('playing'); // two alike: the lowest seat's world
    expect(m.worlds[0].clock[0]).toBeGreaterThan(tick);
    expect(m.pages[0].session!.goneSeats()[1]?.until).toBe(Infinity); // and the seat is there to come back to
    vi.useRealTimers();
  });

  it('a page cut off from two others steps down, even the host, and they stay together', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const m = await cutMatch(['aaaa', 'bbbb', 'cccc']);
    m.play(2000);
    m.sever('aaaa', 'bbbb'); m.sever('aaaa', 'cccc');
    m.play(6000);
    m.heal();
    m.play(6000);
    expect(m.states()).toEqual(['off', 'playing', 'playing']);
    expect(m.pages[1].session!.isOut(2) || m.pages[2].session!.isOut(1)).toBe(false);
    expect(m.pages[1].session!.desyncs).toEqual([]);
    vi.useRealTimers();
  });

  it('a page that slept through the others going on without it steps down', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const m = await cutMatch(['aaaa', 'bbbb']);
    m.play(2000);
    m.sever('aaaa', 'bbbb');
    m.play(20000, [0]);
    m.heal();
    m.play(5000);
    expect(m.states()).toEqual(['off', 'playing']);
    vi.useRealTimers();
  });

  it('a page that steps down comes back in step, though its old packets were still waiting to be read', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const m = await cutMatch(['aaaa', 'bbbb']), [a, b] = m.pages;
    const room = { members: [], isHost: false, othersPlaying: true, host: 'aaaa', code: 'ABCD', nameOf: () => '' };
    for (const p of m.pages) (p as unknown as { lobbyRoom: unknown }).lobbyRoom = { ...room, members: ['aaaa', 'bbbb'].map((id) => ({ id, name: id })) };
    m.play(2000);
    m.sever('aaaa', 'bbbb');
    m.play(4500);
    m.play(2000, [0]); // the page that goes on freezes a while, so the other's world is ahead of the tick its seat will come back at
    m.heal(); // and everything lands before its next frame
    await vi.waitFor(() => { m.play(17); expect(b.state).toBe('playing'); }, { timeout: 5000 });
    expect(b.message).toMatch(/Rejoined/);
    m.play(5000);
    expect([a.state, b.state]).toEqual(['playing', 'playing']);
    expect([...a.session!.desyncs, ...b.session!.desyncs]).toEqual([]);
    expect(Math.abs(m.worlds[0].clock[0] - m.worlds[1].clock[0])).toBeLessThan(5);
    vi.useRealTimers();
  });
});
