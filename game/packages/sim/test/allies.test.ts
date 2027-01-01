import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import { ARCH, ARCHETYPES, BTN, EV, HIT_KIND, KIND, NO_INPUT, TEAM, createWorld, elementId, hashWorld, quantize, spawnAlly, spawnEnemy, step, type World } from '../src';
import { friendlyFire } from './friendly-fire';

/** A quiet arena (no wave director) with one wizard at the origin, far from the fight unless the test moves it. */
function arena(wx = 0, wy = 0): World {
  const w = createWorld(1, 1, { dummies: false });
  w.bodies.x[0] = wx; w.bodies.y[0] = wy;
  return w;
}
const run = (w: World, n: number, aim: [number, number] = [1, 0], buttons = 0): void => {
  for (let k = 0; k < n; k++) step(w, [quantize({ ...NO_INPUT, aimX: (aim[0] - w.bodies.x[0]) * 32, aimY: (aim[1] - w.bodies.y[0]) * 32, buttons })]);
};
const queue = (w: World, ...els: Element[]): void => { for (const e of els) step(w, [quantize({ ...NO_INPUT, press0: elementId(e) })]); };
const goblinsAlive = (w: World): number => { let n = 0; for (let i = 0; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) n++; return n; };

describe('allies', () => {
  it('a soldier spawns on the wizards\' side; only an archetype with a sight can be one', () => {
    const w = arena();
    const s = spawnAlly(w, ARCH.soldier, 3, 0);
    expect(s).toBeGreaterThan(0);
    expect(w.bodies.kind[s]).toBe(KIND.ally);
    expect(w.bodies.team[s]).toBe(TEAM.players);
    expect(w.bodies.hp[s]).toBe(ARCHETYPES[ARCH.soldier].hp);
    expect(spawnAlly(w, ARCH.swarmer, 4, 0)).toBe(-1);
  });

  it('goblins go for the sergeant too, who never fights, but not for the ox, whom nothing hurts', () => {
    for (const [arch, wanted] of [[ARCH.sergeant, true], [ARCH.ox, false]] as const) {
      const w = arena(-17, 0), b = w.bodies;
      const s = spawnAlly(w, arch, 6, 0), g = spawnEnemy(w, ARCH.swarmer, 0, 0);
      for (let n = 0; n < 30; n++) run(w, 1);
      expect([arch, b.target[g] === s]).toEqual([arch, wanted]);
    }
  });

  it('a goblin goes for the soldier when he is nearer than any wizard, and he fights it off', () => {
    const w = arena(-20, 0);
    const s = spawnAlly(w, ARCH.soldier, 0, 0), g = spawnEnemy(w, ARCH.swarmer, 3, 0);
    let soldierHit = false, goblinHit = false;
    for (let t = 0; t < 60 * 20 && w.bodies.kind[g] === KIND.enemy; t++) {
      run(w, 1);
      for (const e of w.events) if (e.kind === 'hit' && (e.amount ?? 0) > 0) { if (e.who === s) soldierHit = true; if (e.who === g) goblinHit = true; }
    }
    expect(soldierHit).toBe(true);
    expect(goblinHit).toBe(true);
    expect(w.bodies.kind[g]).toBe(KIND.none); // one goblin loses to him
    expect(w.bodies.lastKind[g]).toBe(HIT_KIND.melee); // he killed it with a blow, and its death says so
    expect(w.bodies.kind[s]).toBe(KIND.ally);
    expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0]); // the far wizard was never touched
  });

  it('alone against three goblins he falls, and his death is an event like an enemy\'s', () => {
    const w = arena(-30, 0);
    const s = spawnAlly(w, ARCH.soldier, 0, 0);
    for (const [x, y] of [[2.5, 0], [-2.5, 0.5], [0, 2.5]]) spawnEnemy(w, ARCH.swarmer, x, y);
    let died = false;
    for (let t = 0; t < 60 * 60 && !died; t++) { run(w, 1); died = w.events.some((e) => e.kind === 'fizzle' && e.ev === EV.death && e.who === s); }
    expect(died).toBe(true);
    expect(w.bodies.kind[s]).toBe(KIND.none);
    expect(goblinsAlive(w)).toBeGreaterThan(0);
  });

  it("a wizard's Life beam heals him, and a Fire beam burns him (friendly fire)", () => { friendlyFire();
    const heal = arena(), s = spawnAlly(heal, ARCH.soldier, 4, 0);
    heal.bodies.hp[s] = 40;
    queue(heal, 'life'); run(heal, 60, [4, 0], BTN.force);
    expect(heal.bodies.hp[s]).toBeGreaterThan(40);

    const burn = arena(), t = spawnAlly(burn, ARCH.soldier, 4, 0);
    queue(burn, 'fire'); run(burn, 60, [4, 0], BTN.force);
    expect(burn.bodies.hp[t]).toBeLessThan(ARCHETYPES[ARCH.soldier].hp);
  });

  it('he stands still with no enemy in sight, ignores straw targets, and leaves a goblin past his sight alone', () => {
    const w = arena(-20, 0);
    const s = spawnAlly(w, ARCH.soldier, 0, 0);
    spawnEnemy(w, ARCH.straw, 2, 0);
    const far = spawnEnemy(w, ARCH.swarmer, (ARCHETYPES[ARCH.soldier].sight ?? 0) + 25, 0);
    w.bodies.speedMult[far] = 0; // it stays out of his sight
    run(w, 120);
    expect(Math.hypot(w.bodies.x[s], w.bodies.y[s])).toBeLessThan(0.05);
    expect(w.bodies.target[s]).toBe(-1);
  });

  it('is deterministic: two runs of the same fight hash the same', () => {
    const fight = () => {
      const w = arena(-4, 0);
      spawnAlly(w, ARCH.soldier, 0, 0);
      for (const [x, y] of [[3, 0], [3, 1.5], [-1, 3]]) spawnEnemy(w, ARCH.swarmer, x, y);
      run(w, 600);
      return hashWorld(w);
    };
    expect(fight()).toBe(fight());
  });
});
