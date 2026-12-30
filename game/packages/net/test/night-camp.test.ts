import { expect, it } from 'vitest';
import { AIM_UNIT, BTN, CAMP_PRESS, CAMP_SAY, EL, NIGHT_PHASE, NO_INPUT, SIT, botInput, createWorld, hashWorld, loadRoom, markerOf, N_EL, newBotMemory, nightPhase, packHas, type PlayerInput, type World } from '@wizard-sim/sim';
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
    const n = w.night!, say = (press1: number): PlayerInput => ({ ...NO_INPUT, press0: CAMP_PRESS, press1 }), near = { aimX: 0, aimY: -4 / AIM_UNIT };
    if (phase === NIGHT_PHASE.cold) return p === 0 && t === 40 ? say(CAMP_SAY.key) : p === 1 && t === 90 ? say(CAMP_SAY.key) : { ...NO_INPUT, ...near, buttons: p === 0 && t === 60 ? BTN.force : 0 }; // one puts it down, the other agrees
    if (phase === NIGHT_PHASE.lit && n.hold[p]) return { ...NO_INPUT, aimX: (t % 20 < 6 ? -2 : 2) / AIM_UNIT, aimY: 7 / AIM_UNIT, buttons: t % 20 < 12 ? BTN.force : 0 }; // (drawn 4 u, it goes down as the button comes up)
    if (phase !== NIGHT_PHASE.lit || t % 20) return NO_INPUT;
    // one lays a cord of bells first, then both sit down, choose, and are ready
    if (p === 1 && !n.trap[0] && !n.sit[1]) return say(CAMP_SAY.bell);
    return !n.sit[p] ? say(CAMP_SAY.key) : n.sit[p] !== SIT.sits || n.ready[p] ? NO_INPUT : !n.act[p] ? say(p ? CAMP_SAY.attune + EL.fire : CAMP_SAY.cook) : say(CAMP_SAY.sleep);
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
  expect([...seen[0]].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]); // asked for, made, prepared, slept, fought, won, morning
  expect([a.desyncs, b.desyncs]).toEqual([[], []]);
  expect(a.replayed).toBeGreaterThan(0);
  expect(hashWorld(a.world)).toBe(hashWorld(b.world));
  expect(packHas(a.world, 'provisions')).toBe(0);
  expect(a.world.night!.gift[1 * N_EL + EL.fire - 1]).toBe(1);
}, 60000);
