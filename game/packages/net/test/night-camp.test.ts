import { expect, it } from 'vitest';
import { BTN, CAMP_PRESS, NIGHT_PHASE, NO_INPUT, NS, botInput, createWorld, hashWorld, loadRoom, markerOf, newBotMemory, nightBed, nightFire, nightPhase, packHas, quantize, type PlayerInput, type World } from '@wizard-sim/sim';
import { LoopbackHub, RollbackSession } from '../src';

/** A pair side by side on open road (sim night-camp.ts). */
function onTheRoad(): World {
  const w = createWorld(3, 2, { room: 'trip4', dummies: false }), m = markerOf(w.def, 'way-3')!, b = w.bodies;
  for (const i of [0, 1]) { b.x[i] = m.x + i * 1.5; b.y[i] = m.y; }
  return w;
}

it('a night at a camp, over a slow lossy link, is the same night for both', async () => {
  await loadRoom('trip4');
  const hub = new LoopbackHub(2, { latency: 6, jitter: 3, loss: 0.05, seed: 5 }), END = 60 * 50;
  const s = [0, 1].map((p) => new RollbackSession(onTheRoad(), hub.endpoint(p), [0, 1], 2, false)), mem = s.map(() => newBotMemory()), seen = s.map(() => new Set<number>());
  const inputOf = (w: World, p: number, t: number): PlayerInput => {
    const phase = nightPhase(w), b = w.bodies, press = { ...NO_INPUT, buttons: BTN.use };
    if (phase === NIGHT_PHASE.fight) return botInput(w, p, mem[p]);
    if (phase === NIGHT_PHASE.cold) return t === (p === 0 ? 40 : 60) ? { ...NO_INPUT, press0: CAMP_PRESS } : NO_INPUT; // one asks, the other agrees
    if (phase !== NIGHT_PHASE.lit || w.night!.bed[p]) return NO_INPUT;
    const supper = p === 0 && !w.night!.act[0], to = supper ? nightFire(w)! : nightBed(w, p), dx = to.x - b.x[p], dy = to.y - b.y[p], d = Math.hypot(dx, dy);
    return d > (supper ? 1.7 : 0.8) ? quantize({ ...NO_INPUT, moveX: (dx / d) * 127, moveY: (dy / d) * 127 }) : t % 20 === 0 ? press : NO_INPUT;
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
  expect([...seen[0]].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]); // asked for, set up, slept, fought, won, morning
  expect([a.desyncs, b.desyncs]).toEqual([[], []]);
  expect(a.replayed).toBeGreaterThan(0);
  expect(hashWorld(a.world)).toBe(hashWorld(b.world));
  expect(packHas(a.world, 'provisions')).toBe(0);
}, 60000);
