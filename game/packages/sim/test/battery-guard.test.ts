/** The south gate at the battery (battery-guard.ts): the sergeant's one charge, who stands there with her, and that they hold their ground. */
import { describe, expect, it } from 'vitest';
import {
  ARCH, BSTEP, EV, GATE_HOLD, GP, GS, KIND, MAX_SEATS, NO_INPUT, PATIENTS, POST, T, atGate, captionNow, comradeOf, createWorld, sergeantAtGate, sergeantCame, shieldAgainst, soundNow,
  spawnEnemy, step, type World,
} from '../src';
import { siteOf } from '../src/battery';
import { guardPost } from '../src/battery-guard';
import { BWAVES } from '../src/battery-waves';
import { BS } from '../src/bout';
import { inFight } from '../src/encounter';

const NONE = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
const gate = (w: World) => siteOf(w.def).south!;
const people = (w: World): number[] => [...w.bodies.kind.keys()].filter((i) => atGate(w, i));
const foes = (w: World): number[] => [...w.bodies.kind.keys()].filter((i) => inFight(w, i));
const heal = (w: World): void => { for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) w.bodies.hp[i] = w.bodies.maxHp[i]; };

/** `n` wizards by the crystal as it bursts, with nobody left on the field; `saved` of the sinking were mended at the infirmary. */
function dry(n = 1, saved = 0): World {
  const w = createWorld(1, n, { room: 'opening', checkpoint: 'battery-burst' }), [x, y] = siteOf(w.def).well!;
  PATIENTS.forEach((p, k) => { if (p.sinking && saved-- > 0) w.party!.saved[k] = 1; });
  for (let i = 0; i < n; i++) { w.bodies.x[i] = x - 3 + 2 * i; w.bodies.y[i] = y - 6; }
  w.walls.type[0] = 0;
  return w;
}
/** Steps until `done`, the wizards kept healthy, or fails after `s` seconds. */
function until(w: World, done: () => boolean, s: number, each: () => void = () => {}): void {
  for (let t = 0; t < T(s); t++) { if (done()) return; heal(w); step(w, NONE); each(); }
  expect.fail(`nothing in ${s} s: step ${w.enc.state[1]}, guard ${[...w.battery!.guard]}`);
}
/** The first group beaten: the second, and she with it, are next. */
const second = (w: World): void => { until(w, () => w.enc.state[3] > 0, 40, () => { if (w.enc.state[1] === BSTEP.hands && w.clock[0] % 30 === 0) for (const i of foes(w)) w.bodies.kind[i] = KIND.none; }); };
const phase = (w: World): number => w.battery!.guard[GS.phase];

describe('the sergeant at the battery', () => {
  it('comes with the second group, calls from the gate, and floors the goblin nearest a wizard', () => {
    const w = dry(), [gx, gy] = gate(w), said: string[] = [];
    const hear = () => { const c = (captionNow(w, [0, 1]) ?? soundNow(w))?.key; if (c && said.at(-1) !== c) said.push(c); expect(w.events.some((e) => e.ev === EV.horn)).toBe(false); };
    until(w, () => w.enc.state[1] === BSTEP.hands, 10, hear);
    for (let t = 0; t < T(12); t++) { heal(w); step(w, NONE); hear(); }
    expect(sergeantCame(w)).toBe(false); // the first group is yours
    second(w);
    until(w, () => sergeantCame(w), 3, hear);
    const her = sergeantAtGate(w);
    expect(w.bodies.y[her]).toBeGreaterThan(gy + 10); // down the road, not in front of you
    expect(foes(w).length + w.enc.left.reduce((a, c) => a + c, 0)).toBeGreaterThan(0);
    let through = false, prey = -1;
    const pass = () => { hear(); if (Math.abs(w.bodies.y[her] - gy) < 0.5) through ||= Math.abs(w.bodies.x[her] - gx) < 3.5; };
    until(w, () => captionNow(w, [0, 1])?.key === 'keepAt', 30, pass);
    expect(Math.abs(w.bodies.y[her] - gy)).toBeLessThan(GATE_HOLD.hail + 1); // as she comes in
    until(w, () => phase(w) === GP.lean, 30, () => {
      pass();
      if (phase(w) === GP.swing) prey = w.battery!.guard[GS.prey];
    });
    expect(through).toBe(true);
    expect(w.bodies.down[prey]).toBeGreaterThan(0);
    expect(w.bodies.hp[prey]).toBeGreaterThan(0); // yours to finish
    until(w, () => { const p = guardPost(w, her)!; return phase(w) === GP.post && Math.hypot(w.bodies.x[her] - p[0], w.bodies.y[her] - p[1]) < 0.3; }, 40);
    expect(w.battery!.guard[GS.charged]).toBe(1);
    expect(said).toEqual(['keepAt']);
  });

  it('gets as far as a wizard fighting at the furthest lotus, so whoever fights there sees her', () => {
    const w = dry(), towers = siteOf(w.def).towers, [gx, gy] = gate(w);
    const [x, y] = [...towers].sort((p, q) => Math.hypot(q[0] - gx, q[1] - gy) - Math.hypot(p[0] - gx, p[1] - gy))[0];
    w.bodies.x[0] = x; w.bodies.y[0] = y + 3;
    second(w);
    until(w, () => phase(w) === GP.lean, 40);
    const her = sergeantAtGate(w);
    expect(Math.hypot(w.bodies.x[her] - w.bodies.x[0], w.bodies.y[her] - w.bodies.y[0])).toBeLessThan(9);
  });

  it('the fight won, walks up beside the crystal before she speaks of it, and goes back once she has sent you west', () => {
    const w = createWorld(1, 1, { room: 'opening', checkpoint: 'battery-repair' }), [x, y] = siteOf(w.def).well!, [, gy] = gate(w);
    w.bodies.x[0] = x - 2; w.bodies.y[0] = y - 6;
    until(w, () => captionNow(w, [0])?.key === 'getItLit', 6);
    const her = sergeantAtGate(w), off = () => Math.hypot(w.bodies.x[her] - x, w.bodies.y[her] - y);
    expect(off()).toBeLessThan(6);
    until(w, () => w.battery!.mend[2] > 0, 1);
    w.bodies.burn[w.battery!.mend[2] - 1] = 60;
    until(w, () => captionNow(w, [0])?.key === 'goWest', 20);
    expect(off()).toBeLessThan(6);
    until(w, () => Math.abs(w.bodies.y[her] - gy) < 5, 20);
  });

  it('brings one guard, and whoever of the sinking was saved', () => {
    for (const [n, saved] of [[1, 0], [2, 2], [4, 3]]) {
      const w = dry(n, saved);
      second(w);
      until(w, () => sergeantCame(w), 40);
      const who = people(w);
      expect(who.length).toBe(2 + saved);
      expect(who.filter((i) => comradeOf(w, i)).map((i) => comradeOf(w, i)!.id)).toEqual(PATIENTS.filter((p) => p.sinking).slice(0, saved).map((p) => p.id));
      const spots = who.map((i) => guardPost(w, i)!.join());
      expect(new Set(spots).size).toBe(who.length);
    }
  });

  it('they hold the gate: they go for what comes near and back, never out to the well', () => {
    const w = dry(2, 2), b = w.bodies, [gx, gy] = gate(w), [wx, wy] = siteOf(w.def).well!;
    second(w);
    until(w, () => w.battery!.guard[GS.charged] === 1 && phase(w) === GP.post, 60);
    until(w, () => people(w).every((i) => { const p = guardPost(w, i)!; return Math.hypot(b.x[i] - p[0], b.y[i] - p[1]) < 1; }), 40);
    for (const i of foes(w)) b.kind[i] = KIND.none;
    w.enc.left.fill(0);
    const far = spawnEnemy(w, ARCH.straw, wx, wy - 4, {}), by = spawnEnemy(w, ARCH.swarmer, gx, gy - 8, {}), out: number[] = [];
    for (let t = 0; t < T(8); t++) { heal(w); step(w, NONE); for (const i of people(w)) { const p = guardPost(w, i)!; out.push(Math.hypot(b.x[i] - p[0], b.y[i] - p[1])); } }
    expect(b.kind[by]).toBe(KIND.none);
    expect(b.hp[far]).toBe(b.maxHp[far]);
    expect(Math.max(...out)).toBeLessThan(GATE_HOLD.keep + 2);
  });

  it('answers an archer shooting at them: the shield stops its bolts, she puts it on its back and comes back', () => {
    const w = dry(), b = w.bodies, [gx, gy] = gate(w);
    second(w);
    until(w, () => sergeantCame(w), 40);
    until(w, () => people(w).every((i) => { const p = guardPost(w, i)!; return Math.hypot(b.x[i] - p[0], b.y[i] - p[1]) < 1 && phase(w) === GP.post; }), 40);
    const clear = () => { for (const i of foes(w)) b.kind[i] = KIND.none; w.enc.left.fill(0); };
    clear();
    for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) { b.x[i] = gx; b.y[i] = gy - 45; } // nobody else to shoot at
    const guard = people(w).find((k) => w.battery!.post[k] === POST.guard)!, her = sergeantAtGate(w);
    const archer = spawnEnemy(w, ARCH.caster, b.x[guard] + 9, b.y[guard] - 6, {});
    let raised = false, stopped = 0, floored = false;
    for (let t = 0; t < T(25) && !floored; t++) {
      b.frozen[her] = t < T(8) ? 2 : 0; // held a while, so that it gets its shots off
      heal(w); step(w, NONE);
      if (shieldAgainst(w, guard) === archer) raised = true;
      for (const e of w.events) if (e.ev === EV.blocked && e.who === guard) stopped++;
      floored = b.down[archer] > 0;
    }
    expect(raised).toBe(true);
    expect(floored).toBe(true);
    expect(stopped).toBeGreaterThan(0);
    clear();
    until(w, () => { const p = guardPost(w, her)!; return phase(w) === GP.post && Math.hypot(b.x[her] - p[0], b.y[her] - p[1]) < 0.3; }, 20);
    expect(shieldAgainst(w, guard)).toBe(-1);
  });

  it('nobody there dies: at the last of their health they go down, nothing goes for them, and they get up', () => {
    const w = dry(1, 1), b = w.bodies;
    second(w);
    until(w, () => sergeantCame(w), 40);
    const i = people(w).find((k) => w.battery!.post[k] === POST.guard)!;
    b.hp[i] = -50;
    step(w, NONE); step(w, NONE);
    expect(b.kind[i]).toBe(KIND.ally);
    expect(b.down[i]).toBeGreaterThan(0);
    const gob = spawnEnemy(w, ARCH.swarmer, b.x[i] + 1, b.y[i], {});
    step(w, NONE);
    expect(b.target[gob]).not.toBe(i);
    until(w, () => b.down[i] === 0, GATE_HOLD.out + 1);
    expect(b.hp[i]).toBeGreaterThan(1);
  });

  it('is held by a wizard\'s cold or lightning, and goes on after', () => {
    const w = dry(), b = w.bodies;
    second(w);
    until(w, () => phase(w) === GP.charge, 40);
    const her = sergeantAtGate(w), t = w.battery!.guard[GS.t], y = b.y[her];
    b.frozen[her] = 60;
    for (let k = 0; k < 30; k++) step(w, NONE);
    expect([w.battery!.guard[GS.t], b.y[her]]).toEqual([t, y]);
    until(w, () => phase(w) === GP.lean, 10);
  });

  it('looks west with you once the glass runs, and stays', () => {
    const w = createWorld(1, 1, { room: 'opening', checkpoint: 'battery-repair' }), [x, y] = siteOf(w.def).well!;
    w.bodies.x[0] = x; w.bodies.y[0] = y + 3;
    step(w, NONE); step(w, NONE);
    const her = sergeantAtGate(w);
    expect(her).toBeGreaterThan(0);
    const other = people(w).find((i) => i !== her)!;
    for (let t = 0; t < 60; t++) step(w, NONE);
    expect(w.bodies.face[other]).toBe(0.75);
    w.battery!.wellT[2] = 1;
    for (let t = 0; t < T(12); t++) { step(w, NONE); }
    expect(w.bodies.face[her]).toBe(0.5); // (the other has left to lead)
  });

  it('is gone from the world while nobody is near, back at her post when somebody is, and in the yard no more', () => {
    const w = createWorld(1, 1, { room: 'opening', checkpoint: 'battery-repair' }), b = w.bodies, [gx, gy] = gate(w);
    step(w, NONE); step(w, NONE);
    expect(people(w).length).toBe(2);
    b.x[0] = w.def.markers!.find((m) => m.id === 'drum')!.x; b.y[0] = w.def.markers!.find((m) => m.id === 'drum')!.y + 12;
    for (let t = 0; t < 30; t++) step(w, NONE);
    expect(people(w)).toEqual([]);
    expect(w.bout!.state[BS.her]).toBe(-1);
    expect([...b.kind.keys()].filter((i) => b.kind[i] !== KIND.none && b.arch[i] === ARCH.sergeant)).toEqual([]);
    b.x[0] = gx; b.y[0] = gy - 12;
    step(w, NONE); step(w, NONE);
    expect(people(w).length).toBe(2);
  });

  it('has no part in the battery\'s own room', () => {
    const w = createWorld(1, 1, { room: 'battery', checkpoint: 'repair' });
    for (let t = 0; t < 120; t++) step(w, NONE);
    expect(sergeantCame(w)).toBe(false);
    expect(people(w)).toEqual([]);
  });
});

describe('the fight on foot', () => {
  /** How many come out of the trees in all with `about` goblins still on the field. */
  const come = (n: number, about: number): number => {
    const w = dry(n), [x, y] = siteOf(w.def).well!;
    for (let k = 0; k < about; k++) spawnEnemy(w, ARCH.swarmer, x + 20 + k, y - 20, {});
    until(w, () => w.enc.state[1] === BSTEP.hands, 10);
    return w.enc.left.reduce((s, c) => s + c, 0) + foes(w).length - about;
  };
  it('counts the goblins already about, so a party that let many by isn\'t buried', () => {
    expect(come(1, 0)).toBe(BWAVES.hands);
    expect(come(1, 3)).toBe(BWAVES.hands - 3);
    expect(come(4, 25)).toBe(1 + 4 * BWAVES.fresh);
    expect(come(4, 0)).toBe(BWAVES.hands + 3 * BWAVES.friend);
  });

  it('keeps the last archer round the well instead of backing off across the map', () => {
    const w = dry(), b = w.bodies, [x, y] = siteOf(w.def).well!;
    until(w, () => w.enc.state[1] === BSTEP.hands, 10);
    for (const i of foes(w)) b.kind[i] = KIND.none;
    w.enc.left.fill(0);
    const a = spawnEnemy(w, ARCH.caster, x - 12, y, {});
    let far = 0;
    for (let t = 0; t < T(20); t++) { heal(w); b.x[0] = b.x[a] + 5; b.y[0] = b.y[a]; step(w, NONE); far = Math.max(far, Math.hypot(b.x[a] - x, b.y[a] - y)); }
    expect(far).toBeLessThan(BWAVES.footStand + 2);
  });
});
