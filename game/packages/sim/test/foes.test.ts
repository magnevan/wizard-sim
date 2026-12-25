import { describe, expect, it } from 'vitest';
import { ARCH, FOE_ROOM, FOE_STAGE, KIND, MAX_SEATS, NO_INPUT, T, createWorld, startFoes, step, type World } from '../src';

const none = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const run = (w: World, s: number) => { for (let k = 0; k < T(s); k++) step(w, none); };
const foes = (w: World) => [...w.bodies.kind.keys()].filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0);
const find = (w: World, arch: number) => foes(w).find((i) => w.bodies.arch[i] === arch)!;

describe('the room of the dead and the sun cult', () => {
  it('stands all six in a row, and they keep to it while nobody comes near', () => {
    const w = createWorld(7, 1, { room: 'foes' });
    expect(new Set(foes(w).map((i) => w.bodies.arch[i]))).toEqual(new Set([ARCH.skeleton, ARCH.cultist, ARCH.cultBruiser, ARCH.cultPriest, ARCH.necromancer, ARCH.deadKnight]));
    const at = foes(w).map((i) => [w.bodies.x[i], w.bodies.y[i]]);
    run(w, 4);
    expect(foes(w).map((i) => [w.bodies.x[i], w.bodies.y[i]])).toEqual(at);
    expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0]);
  });

  it('wakes only the one a wizard walks up to, or hurts', () => {
    const w = createWorld(7, 1, { room: 'foes' }), sk = find(w, ARCH.skeleton), cu = find(w, ARCH.cultist);
    w.bodies.x[0] = w.bodies.x[sk]; w.bodies.y[0] = w.bodies.y[sk] + 2;
    run(w, 3);
    expect(w.bodies.hp[0]).toBeLessThan(w.bodies.maxHp[0]);
    expect(w.bodies.y[cu]).toBe(FOE_ROOM.row);
    const v = createWorld(7, 1, { room: 'foes' }), kn = find(v, ARCH.deadKnight);
    v.bodies.hp[kn] -= 1;
    run(v, 1);
    expect(v.bodies.y[kn]).toBeGreaterThan(FOE_ROOM.row + 0.5);
  });

  it('goes on to the cult, the dead, and round again once nobody is left', () => {
    const w = createWorld(7, 1, { room: 'foes' }), seen = [w.enc.state[1]];
    for (let n = 0; n < 3; n++) { for (const i of foes(w)) w.bodies.hp[i] = 0; run(w, FOE_ROOM.rest + 0.5); seen.push(w.enc.state[1]); expect(foes(w).length).toBeGreaterThan(5); }
    expect(seen).toEqual([FOE_STAGE.row, FOE_STAGE.cult, FOE_STAGE.dead, FOE_STAGE.row]);
  });

  it('has priests and necromancers cast at whoever walks up, backing off as they do', () => {
    for (const arch of [ARCH.cultPriest, ARCH.necromancer]) {
      const w = createWorld(7, 1, { room: 'foes' });
      startFoes(w, FOE_STAGE.row);
      const i = find(w, arch);
      for (const j of foes(w)) if (j !== i) w.bodies.kind[j] = KIND.none;
      w.bodies.x[0] = w.bodies.x[i]; w.bodies.y[0] = w.bodies.y[i] + FOE_ROOM.wakes - 0.2;
      let thrown = false;
      for (let k = 0; k < T(8) && !thrown; k++) { step(w, none); thrown = w.missiles.alive.some(Boolean); }
      expect(thrown).toBe(true);
    }
  });
});
