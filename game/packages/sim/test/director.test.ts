import { describe, expect, it } from 'vitest';
import {
  AI, ARCH, DRILL, DRILL_RULES, KIND, NO_INPUT, ORDER, T, createWorld, groupHit, groupSize, hashWorld, joinGroup, peel, quantize, ruleFired,
  runScript, setOrder, spawnAlly, spawnEnemy, stageDrill, step, tickRules, type Script, type World,
} from '../src';

/** A quiet Sanctum (no waves, no dummies) with `n` wizards put where the test says. */
function arena(...wiz: [number, number][]): World {
  const w = createWorld(1, Math.max(1, wiz.length), { dummies: false });
  wiz.forEach(([x, y], s) => { w.bodies.x[s] = x; w.bodies.y[s] = y; });
  return w;
}
const idle = (w: World) => Array.from({ length: 4 }, () => quantize(NO_INPUT));
/** Steps n ticks, the drill's rules after the mode's director as the dev drill runs them. */
function run(w: World, n: number, rules = true): void {
  for (let k = 0; k < n; k++) {
    if (rules) tickRules(w, DRILL_RULES); // (asked before the step: the same order of state as the wrapped director, one tick early)
    step(w, idle(w));
  }
}
const members = (w: World, g: number): number[] => {
  const out: number[] = [];
  for (let i = 0; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.grp[i] === g) out.push(i);
  return out;
};
const hurtBy = (w: World, n: number, who: number): boolean => {
  for (let k = 0; k < n; k++) { step(w, idle(w)); if (w.events.some((e) => e.kind === 'hit' && e.who === who && (e.amount ?? 0) > 0)) return true; }
  return false;
};

describe('director: groups and orders', () => {
  it('a group ordered to fight a body goes for it, though a wizard stands nearer', () => {
    const w = arena([2, 0]);
    const s = spawnAlly(w, ARCH.soldier, -4, 0), g = spawnEnemy(w, ARCH.swarmer, 0.5, 0);
    joinGroup(w, g, 0); setOrder(w, 0, ORDER.body, { body: s });
    step(w, idle(w));
    expect(w.bodies.target[g]).toBe(s);
    expect(hurtBy(w, T(6), 0)).toBe(false);
    expect(w.bodies.hp[s]).toBeLessThan(w.bodies.maxHp[s]);
  });

  it('without an order, the same goblin goes for the nearest: the wizard', () => {
    const w = arena([2, 0]);
    spawnAlly(w, ARCH.soldier, -4, 0); const g = spawnEnemy(w, ARCH.swarmer, 0.5, 0);
    joinGroup(w, g, 0); // a group with no order is no different
    step(w, idle(w));
    expect(w.bodies.target[g]).toBe(0);
  });

  it('once its body is dead, the order is dropped and the group fights the nearest foe', () => {
    const w = arena([6, 0]);
    const s = spawnAlly(w, ARCH.soldier, 0, 0), g = spawnEnemy(w, ARCH.swarmer, 1.2, 0);
    joinGroup(w, g, 0); setOrder(w, 0, ORDER.body, { body: s });
    w.bodies.hp[s] = 0;
    step(w, idle(w)); step(w, idle(w));
    expect(w.bodies.kind[s]).toBe(KIND.none);
    expect(w.dir.body[0]).toBe(-1);
    expect(w.bodies.target[g]).toBe(0);
  });

  it('a body order is dropped when its slot is reused, and kept while a wizard it names is down', () => {
    const w = arena([6, 0]);
    const s = spawnAlly(w, ARCH.soldier, 0, 0);
    setOrder(w, 0, ORDER.body, { body: s });
    w.bodies.kind[s] = KIND.none; // freed at the end of a tick
    expect(spawnAlly(w, ARCH.soldier, 3, 0)).toBe(s); // and filled before the director looks
    expect(w.dir.body[0]).toBe(-1);
    setOrder(w, 1, ORDER.body, { body: 0 });
    w.bodies.downed[0] = 1; w.bodies.hp[0] = 0;
    step(w, idle(w));
    expect(w.dir.body[1]).toBe(0);
  });

  it('a group ordered to fight the party goes for the nearest wizard, past an ally beside it', () => {
    const w = arena([5, 0]);
    spawnAlly(w, ARCH.soldier, -1, 0); const g = spawnEnemy(w, ARCH.swarmer, 0, 0);
    joinGroup(w, g, 1); setOrder(w, 1, ORDER.party);
    step(w, idle(w));
    expect(w.bodies.target[g]).toBe(0);
  });

  it('a busy group walks to its spot, spreads round it and winds up at nothing; a wizard beside it is left alone', () => {
    const w = arena([4, 2]);
    const gs = [spawnEnemy(w, ARCH.swarmer, -6, -4), spawnEnemy(w, ARCH.swarmer, -6, -3), spawnEnemy(w, ARCH.swarmer, -7, -4)];
    for (const g of gs) joinGroup(w, g, 1);
    setOrder(w, 1, ORDER.busy, { at: [3, 0] });
    let windups = 0, hurt = false;
    for (let k = 0; k < T(8); k++) {
      step(w, idle(w));
      if (w.bodies.ai[gs[0]] === AI.windup && w.bodies.aiT[gs[0]] === 1) windups++;
      if (w.events.some((e) => e.kind === 'hit' && e.who === 0 && (e.amount ?? 0) > 0)) hurt = true;
    }
    for (const g of gs) expect(Math.hypot(w.bodies.x[g] - 3, w.bodies.y[g]), `goblin ${g}`).toBeLessThan(2.6);
    expect(windups).toBeGreaterThan(1);
    expect(hurt).toBe(false);
  });

  it('a fleeing group walks to its spot and stands there', () => {
    const w = arena([0, 0]);
    const g = spawnEnemy(w, ARCH.swarmer, 1, 0);
    joinGroup(w, g, 3); setOrder(w, 3, ORDER.flee, { at: [-8, 5] });
    run(w, T(6), false);
    expect(Math.hypot(w.bodies.x[g] + 8, w.bodies.y[g] - 5)).toBeLessThan(2.1);
    expect(w.bodies.ai[g]).toBe(AI.approach);
  });

  it('peel takes the member nearest each wizard, round the wizards in seat order', () => {
    const w = arena([10, 0], [-10, 0]);
    const far = spawnEnemy(w, ARCH.swarmer, 0, 0), east = spawnEnemy(w, ARCH.swarmer, 6, 0), west = spawnEnemy(w, ARCH.swarmer, -5, 0), east2 = spawnEnemy(w, ARCH.swarmer, 5, 0);
    for (const g of [far, east, west, east2]) joinGroup(w, g, 0);
    expect(peel(w, 0, 2, 3)).toBe(3);
    expect(members(w, 2).sort()).toEqual([east, west, east2].sort());
    expect(members(w, 0)).toEqual([far]);
    expect(peel(w, 0, 2, 5)).toBe(1); // only one left
  });

  it('a hit on a member counts from the order on', () => {
    const w = arena([0, 0]);
    run(w, 10, false);
    const g = spawnEnemy(w, ARCH.swarmer, 5, 0);
    joinGroup(w, g, 1); setOrder(w, 1, ORDER.busy, { at: [5, 0] });
    w.bodies.lastHit[g] = w.clock[0] - 5; // before the order
    expect(groupHit(w, 1)).toBe(false);
    w.bodies.lastHit[g] = w.clock[0];
    expect(groupHit(w, 1)).toBe(true);
  });
});

describe('director drill (walk B in miniature)', () => {
  it('stages 1 + 2n goblins: n + 1 on the soldier, n busy at the wood edge', () => {
    for (const n of [1, 2]) {
      const w = arena(...([[-8, 6], [-9, 6]] as [number, number][]).slice(0, n));
      const s = stageDrill(w, 0, 2);
      expect(w.bodies.kind[s]).toBe(KIND.ally);
      expect(groupSize(w, DRILL.scrum)).toBe(n + 1);
      expect(groupSize(w, DRILL.skulk)).toBe(n);
      expect(w.dir.order[DRILL.skulk]).toBe(ORDER.busy);
    }
  });

  it('the skulkers turn on the party after DRILL.seenFor s in view, not before', () => {
    const w = arena([-10, 7]);
    stageDrill(w, -2, 2);
    run(w, T(DRILL.seenFor) - 2);
    expect(w.dir.order[DRILL.skulk]).toBe(ORDER.busy);
    run(w, 4);
    expect(w.dir.order[DRILL.skulk]).toBe(ORDER.party);
    const sk = members(w, DRILL.skulk);
    run(w, T(1));
    for (const g of sk) if (w.bodies.kind[g] === KIND.enemy) expect(w.bodies.target[g]).toBe(0);
  });

  it('a hit on a skulker turns them at once', () => {
    const w = arena([-10, 7]);
    stageDrill(w, -2, 2);
    run(w, 10);
    w.bodies.lastHit[members(w, DRILL.skulk)[0]] = w.clock[0];
    run(w, 1);
    expect(w.dir.order[DRILL.skulk]).toBe(ORDER.party);
    expect(ruleFired(w, 1)).toBe(true);
  });

  it('a wizard coming near the scrum draws one goblin per wizard off the soldier, the nearest first, once', () => {
    const w = arena([-10, 7], [-11, 7]);
    const s = stageDrill(w, -2, 2);
    run(w, 30);
    expect(groupSize(w, DRILL.party)).toBe(0);
    expect(members(w, DRILL.scrum).every((g) => w.bodies.target[g] === s || w.bodies.target[g] === -1)).toBe(true);
    w.bodies.x[0] = -2; w.bodies.y[0] = 2 + DRILL.peelAt - 0.5; // wizard 0 walks up from the south
    run(w, 2);
    expect(groupSize(w, DRILL.party)).toBe(2); // two wizards: two peel off
    expect(groupSize(w, DRILL.scrum)).toBe(1);
    expect(ruleFired(w, 0)).toBe(true);
    run(w, T(1));
    expect(groupSize(w, DRILL.party)).toBe(2); // the rule fired once
  });

  it('is deterministic: two runs of the drill hash the same', () => {
    const go = () => { const w = arena([-10, 7], [6, 6]); stageDrill(w, -2, 2); run(w, T(20)); return hashWorld(w); };
    expect(go()).toBe(go());
  });
});

describe('director rules in an encounter script', () => {
  it('the runner asks a script\'s rules each tick once it has started, and each fires once', () => {
    const w = arena([0, 0]);
    let fired = 0;
    const script: Script = {
      steps: [{ id: 'wait', end: true }], every: 1, pause: 0, open: () => {}, spawn: () => {},
      rules: [{ id: 'near', when: (x) => x.bodies.x[0] > 2, then: () => { fired++; } }],
    };
    runScript(w, script); // the first tick lays out the start
    runScript(w, script);
    expect(fired).toBe(0);
    w.bodies.x[0] = 3;
    for (let k = 0; k < 5; k++) runScript(w, script);
    expect(fired).toBe(1);
    expect(ruleFired(w, 0)).toBe(true);
  });
});
