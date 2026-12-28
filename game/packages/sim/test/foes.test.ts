import { describe, expect, it } from 'vitest';
import { AI, ARCH, ARCHETYPES, EL, FOE_ROOM, FOE_STAGE, KIND, MAX_SEATS, NO_INPUT, T, charging, createWorld, quantize, roadRunes, runeMax, startFoes, step, type World } from '../src';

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

  it('has the knight and the bruiser run down a line at whoever keeps away, and past whoever steps out of it', () => {
    for (const arch of [ARCH.deadKnight, ARCH.cultBruiser]) for (const steps of [false, true]) {
      const w = createWorld(7, 1, { room: 'foes' }), b = w.bodies, i = find(w, arch);
      for (const j of foes(w)) if (j !== i) b.kind[j] = KIND.none;
      b.x[0] = b.x[i]; b.y[0] = b.y[i] + 6; b.hp[i] -= 1; b.aiT[i] = T(ARCHETYPES[arch].charge!.rest);
      let ran = false, side = 0;
      for (let k = 0; k < T(3) && !(ran && b.ai[i] !== AI.dash); k++) {
        const c = charging(w, i);
        // (he stops following you after a little over half of his wind-up: the rest is yours to walk out of the line in)
        side = steps && (ran || (c && b.aiT[i] > T(ARCHETYPES[arch].charge!.windup * 0.6))) ? 127 : 0;
        step(w, none.map((n, s) => (s ? n : quantize({ ...n, moveX: side }))));
        ran ||= b.ai[i] === AI.dash;
      }
      expect(ran).toBe(true);
      expect(b.hp[0] < b.maxHp[0]).toBe(!steps);
    }
  });

  it('held where it stands, a knight does not charge', () => {
    const w = createWorld(7, 1, { room: 'foes' }), b = w.bodies, i = find(w, ARCH.deadKnight);
    for (const j of foes(w)) if (j !== i) b.kind[j] = KIND.none;
    b.x[0] = b.x[i]; b.y[0] = b.y[i] + 6; b.hp[i] -= 1; b.aiT[i] = T(3);
    for (let k = 0; k < T(2); k++) { b.root[i] = 5; step(w, none); expect(charging(w, i) || b.ai[i] === AI.dash).toBe(false); }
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

  it('sets the same enemies out from one side and all round, together and apart, one after the other', () => {
    const w = createWorld(7, 1, { room: 'foes', checkpoint: 'ahead' }), b = w.bodies, all: { stage: number; kinds: string; sides: number; gap: number }[] = [];
    for (let n = 0; n < 6; n++) {
      const own = foes(w), far = (i: number, j: number): number => Math.hypot(b.x[i] - b.x[j], b.y[i] - b.y[j]);
      expect([roadRunes(w), b.hp[0]]).toEqual([true, b.maxHp[0]]);
      for (const i of own) { expect(far(i, 0)).toBeGreaterThan(8); expect(far(i, 0)).toBeLessThan(16); }
      all.push({ stage: w.enc.state[1], kinds: own.map((i) => b.arch[i]).sort().join(), sides: new Set(own.map((i) => Math.floor((Math.atan2(b.y[i] - b.y[0], b.x[i] - b.x[0]) / Math.PI + 1) * 2) % 4)).size, gap: Math.min(...own.flatMap((i) => own.filter((j) => j !== i).map((j) => far(i, j)))) });
      for (const i of own) b.hp[i] = 0;
      run(w, FOE_ROOM.rest + 0.1);
    }
    const [ahead, round, bunch, apart, swarm, again] = all;
    expect(all.map((q) => q.stage)).toEqual([FOE_STAGE.ahead, FOE_STAGE.round, FOE_STAGE.bunch, FOE_STAGE.apart, FOE_STAGE.swarm, FOE_STAGE.ahead]);
    expect(round.kinds).toBe(ahead.kinds); expect(apart.kinds).toBe(bunch.kinds); expect(again.kinds).toBe(ahead.kinds);
    expect(round.sides).toBe(4); expect(ahead.sides).toBeLessThan(3);
    expect(bunch.gap).toBeLessThan(1.1); expect(apart.gap).toBeGreaterThan(4);
    expect(swarm.kinds.split(',')).toHaveLength(24);
  });

  it('sends the packs one after the other, each at a wizard who is whole and has the runes of the roads', () => {
    const w = createWorld(7, 1, { room: 'foes', checkpoint: 'line' }), b = w.bodies, seen: number[] = [];
    for (let n = 0; n < 6; n++) {
      seen.push(w.enc.state[1]);
      expect(b.hp[0]).toBe(b.maxHp[0]);
      expect(runeMax(w, 0, EL.fire)).toBe(1);
      expect(w.seats.runes[EL.fire - 1]).toBe(1);
      const own = foes(w);
      expect(own.length).toBeGreaterThan(5);
      expect(w.seats.queueLen[0]).toBe(0);
      b.hp[0] = 5; w.seats.runes[EL.fire - 1] = 0; w.seats.queue[0] = EL.cold; w.seats.queueLen[0] = 1;
      for (const i of own) b.hp[i] = 0;
      run(w, FOE_ROOM.rest + 0.1);
    }
    expect(seen).toEqual([FOE_STAGE.line, FOE_STAGE.camp, FOE_STAGE.mender, FOE_STAGE.chase, FOE_STAGE.pincer, FOE_STAGE.line]);
  });

  it('has the shaman mend the brute, and grabbers come from behind', () => {
    const w = createWorld(7, 1, { room: 'foes', checkpoint: 'mender' }), b = w.bodies, i = find(w, ARCH.brute);
    b.hp[i] = 100;
    for (let k = 0; k < T(8); k++) { step(w, none); b.hp[0] = b.maxHp[0]; }
    expect(b.hp[i]).toBeGreaterThan(100);
    startFoes(w, FOE_STAGE.pincer);
    expect(foes(w).filter((k) => b.y[k] > b.y[0]).map((k) => b.arch[k])).toEqual([ARCH.grabber, ARCH.grabber]);
  });
});
