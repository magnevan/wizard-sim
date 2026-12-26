import { expect, it } from 'vitest';
import { BTN, NIGHT_PHASE, NO_INPUT, NS, botInput, createWorld, hashWorld, loadRoom, markerOf, newBotMemory, nightPhase, packHas, quantize, type PlayerInput, type World } from '@wizard-sim/sim';
import { LoopbackHub, RollbackSession } from '../src';

/** A pair at a cold fire (sim night-camp.ts), the first beside it and the second on a bedroll. */
function atTheFire(): World {
  const w = createWorld(3, 2, { room: 'trip4', dummies: false }), f = markerOf(w.def, 'night-fire')!, bed = markerOf(w.def, 'night-bed-1')!, b = w.bodies;
  b.x[0] = f.x - 1.9; b.y[0] = f.y + 0.6; b.x[1] = bed.x; b.y[1] = bed.y;
  w.night!.state[NS.side] = 1; w.night!.state[NS.lost] = 9; // (up the path, and as few as ever come)
  return w;
}

it('a night at a camp, over a slow lossy link, is the same night for both', async () => {
  await loadRoom('trip4');
  const hub = new LoopbackHub(2, { latency: 6, jitter: 3, loss: 0.05, seed: 5 }), END = 60 * 50;
  const s = [0, 1].map((p) => new RollbackSession(atTheFire(), hub.endpoint(p), [0, 1], 2, false)), mem = s.map(() => newBotMemory()), seen = s.map(() => new Set<number>());
  const inputOf = (w: World, p: number, t: number): PlayerInput => {
    const phase = nightPhase(w), b = w.bodies, press = { ...NO_INPUT, buttons: BTN.use };
    if (phase === NIGHT_PHASE.fight) return botInput(w, p, mem[p]);
    if (phase === NIGHT_PHASE.cold) return p === 0 && t === 60 ? press : NO_INPUT;
    if (phase !== NIGHT_PHASE.lit || w.night!.bed[p]) return NO_INPUT;
    if (p === 1) return t === 200 ? press : NO_INPUT;
    if (t <= 140) return t === 140 ? press : NO_INPUT; // supper
    const bed = markerOf(w.def, 'night-bed-0')!, dx = bed.x - b.x[0], dy = bed.y - b.y[0], d = Math.hypot(dx, dy);
    return d > 0.8 ? quantize({ ...NO_INPUT, moveX: (dx / d) * 127, moveY: (dy / d) * 127 }) : t % 20 === 0 ? press : NO_INPUT;
  };
  for (let f = 0; f < END * 2 && s.some((x) => x.tick < END); f++) {
    s.forEach((x, p) => {
      x.poll();
      while (x.tick < END && x.nextScheduled <= x.tick + x.delay) x.pushLocal(inputOf(x.world, p, x.nextScheduled));
      if (f % 2 === 0) x.flush();
      if (x.tick < END) x.advance(1);
      seen[p].add(nightPhase(x.world));
    });
    hub.tick();
  }
  for (let k = 0; k < 60; k++) { for (const x of s) { x.poll(); x.flush(); x.advance(0); } hub.tick(); }
  const [a, b] = s;
  expect([...seen[0]].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]); // lit, slept, fought, won, morning
  expect([a.desyncs, b.desyncs]).toEqual([[], []]);
  expect(a.replayed).toBeGreaterThan(0);
  expect(hashWorld(a.world)).toBe(hashWorld(b.world));
  expect(packHas(a.world, 'provisions')).toBe(0);
}, 60000);
