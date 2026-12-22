import { describe, expect, it } from 'vitest';
import { ARCH, BTN, KIND, botInput, cheatInput, createWorld, devWavesFromStart, hashWorld, newBotMemory, quantize, NO_INPUT, type World } from '@wizard-sim/sim';

/** Waves on the Sanctum's open floor (no dummies), wave 1's lull first. */
const waves = (seed: number, players: number): World => { const w = createWorld(seed, players, { room: 'sanctum', dummies: false }); devWavesFromStart(w); return w; };
import { LoopbackHub, RollbackSession } from '../src';

/** N bot-piloted peers on rollback over a slow, lossy, jittery link (latency in ticks). */
function play(peers: number, ticks: number, net: { latency?: number; jitter?: number; loss?: number }) {
  const hub = new LoopbackHub(peers, { ...net, seed: 5 });
  const seats = Array.from({ length: peers }, (_, i) => i);
  const sessions = seats.map((s) => new RollbackSession(waves(11, peers), hub.endpoint(s), seats, 1, false));
  const mems = seats.map(() => newBotMemory());
  let frame = 0;
  // Each frame every peer runs one tick (no waiting); after `ticks`, everyone idles until all inputs are confirmed.
  for (; frame < ticks * 4 && sessions.some((x) => x.tick < ticks + 60); frame++) {
    sessions.forEach((x, p) => {
      x.poll();
      if (x.tick < ticks + 60 && x.nextScheduled <= x.tick + x.delay) x.pushLocal(x.tick < ticks ? botInput(x.world, p, mems[p]) : NO_INPUT);
      if (frame % 2 === 0) x.flush();
      if (x.tick < ticks + 60) x.advance(1);
    });
    hub.tick();
  }
  // Let the last corrections land.
  for (let k = 0; k < 60; k++) { sessions.forEach((x) => { x.poll(); x.flush(); x.advance(0); }); hub.tick(); }
  return sessions;
}

describe('rollback', () => {
  it('two peers 6 ticks apart (100 ms) end in the same world, never waiting', () => {
    const [a, b] = play(2, 600, { latency: 6, jitter: 3 });
    expect(a.tick).toBe(b.tick);
    expect(hashWorld(a.world)).toBe(hashWorld(b.world));
    expect(a.replayed).toBeGreaterThan(0); // predictions were corrected
    expect(a.waitedTicks).toBe(0);
    expect(a.desyncs).toEqual([]);
  });

  it('four peers over a 15%-loss, 200 ms link still agree', () => {
    const s = play(4, 600, { latency: 12, jitter: 6, loss: 0.15 });
    expect(new Set(s.map((x) => x.tick)).size).toBe(1);
    expect(new Set(s.map((x) => hashWorld(x.world))).size).toBe(1);
    expect(s.every((x) => x.desyncs.length === 0)).toBe(true);
  });

  it('cheats from both players, over a slow lossy link, run once each and on the same tick', () => {
    const hub = new LoopbackHub(2, { latency: 10, jitter: 5, loss: 0.1, seed: 5 });
    const [a, b] = [0, 1].map((s) => new RollbackSession(createWorld(3, 2, { room: 'sanctum', dummies: false }), hub.endpoint(s), [0, 1], 2, false));
    const at = new Map<number, Parameters<typeof cheatInput>[3]>([[40, { do: 'god' }], [60, { do: 'spawn', arg: ARCH.brute, x: 4, y: 2 }], [90, { do: 'noRunes', who: 0 }], [91, { do: 'infinite', who: 1 }]]);
    let most = 0;
    for (let f = 0; f < 900 && (a.tick < 300 || b.tick < 300); f++) {
      [a, b].forEach((x, p) => {
        x.poll();
        while (x.tick < 300 && x.nextScheduled <= x.tick + x.delay) {
          const c = at.get(x.nextScheduled - p); // the second player's a tick later
          const walk = quantize({ ...NO_INPUT, moveX: x.nextScheduled % 50 < 25 ? 90 : -90 });
          x.pushLocal(c ? cheatInput(x.world, p, walk, c) : walk);
        }
        if (f % 2 === 0) x.flush();
        if (x.tick < 300) x.advance(1);
        most = Math.max(most, x.world.bodies.kind.filter((k) => k === KIND.enemy).length); // a guess that repeated one would flash more
      });
      hub.tick();
    }
    for (let k = 0; k < 60; k++) { for (const x of [a, b]) { x.poll(); x.flush(); x.advance(0); } hub.tick(); }
    expect([a.tick, b.tick, most]).toEqual([300, 300, 2]);
    expect(hashWorld(a.world)).toBe(hashWorld(b.world));
    expect([...a.world.cheats.flags]).toEqual([2, 3, 2, 2]);
    expect([a.desyncs, b.desyncs]).toEqual([[], []]);
  });

  it('your own input takes effect at once, however slow the link', () => {
    const hub = new LoopbackHub(2, { latency: 20 });
    const a = new RollbackSession(createWorld(1, 2), hub.endpoint(0), [0, 1], 1, false);
    const x0 = a.world.bodies.x[0];
    for (let k = 0; k < 10; k++) { a.pushLocal(quantize({ ...NO_INPUT, moveX: 127, aimX: 32 })); a.advance(1); }
    expect(a.world.bodies.x[0]).toBeGreaterThan(x0 + 0.3);
    void BTN;
  });

  it('a friend whose page froze is guessed to walk on for a moment, then to stand still', () => {
    const hub = new LoopbackHub(2, { latency: 0 });
    const [a, b] = [0, 1].map((s) => new RollbackSession(createWorld(1, 2), hub.endpoint(s), [0, 1], 1, false, 60));
    const east = quantize({ ...NO_INPUT, moveX: 127, aimX: 32 });
    const run = (x: RollbackSession, input: typeof east) => { x.poll(); x.pushLocal(input); x.flush(); x.advance(1); };
    for (let k = 0; k < 20; k++) { run(a, NO_INPUT); run(b, east); hub.tick(); }
    // b's page freezes: a hears nothing more, and plays on
    const at: number[] = [];
    for (let k = 0; k < 50; k++) { run(a, NO_INPUT); hub.tick(); at.push(a.world.bodies.x[1]); }
    expect(at[10]).toBeGreaterThan(at[0] + 0.3);
    expect(at[49] - at[30]).toBeLessThan(0.05); // (it was a walk of 1.3 u)
    expect(a.waitedTicks).toBe(0);
  });
});
