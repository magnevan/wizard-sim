import { expect, it } from 'vitest';
import { ARCH, MAX_SEATS, NO_INPUT, createWorld, restore, snapshot, spawnEnemy, step } from '@wizard-sim/sim';
import { BodyTrack, type Fallen } from '../src/view3d/bodies-track';

it('a goblin killed by a friend\'s late input falls, though its death was only played in a rollback', () => {
  const w = createWorld(3, 1, { room: 'sanctum', dummies: false }), track = new BodyTrack(), falls: Fallen[] = [];
  const idle = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
  track.onFall = (f) => falls.push(f);
  const g = spawnEnemy(w, ARCH.swarmer, 6, 3), run = (again: boolean) => { if (!again) track.beforeStep(w); step(w, idle); if (again) track.replayStep(w); else track.afterStep(w); };
  for (let k = 0; k < 5; k++) run(false);
  const was = snapshot(w);
  for (let k = 0; k < 6; k++) run(false);
  const at = track.simTime(w), tick = w.clock[0];
  expect(falls.length).toBe(0);
  restore(w, was);
  w.bodies.hp[g] = 0; // what the friend's spell did
  for (let k = 0; k < 6; k++) run(true);
  expect(w.clock[0]).toBe(tick);
  expect(falls.map((f) => [f.who, f.arch])).toEqual([[g, ARCH.swarmer]]);
  expect(falls[0].x).toBeCloseTo(6, 0);
  expect(track.simTime(w)).toBe(at); // the drawing's clock doesn't take it for a new match
  // going back once more, and dying a little later this time: it has had its fall
  restore(w, was);
  for (let k = 0; k < 6; k++) { if (k === 3) w.bodies.hp[g] = 0; run(true); }
  expect(falls.length).toBe(1);
});
