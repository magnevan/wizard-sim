// The fight at the main gate (gate-fight.ts): it waits to be seen, plays once, and leaves her where her lesson needs her.
import { describe, expect, it } from 'vitest';
import {
  ARCH, BOUT_PHASE, BS, DRUM, EL, EV, GATE_FIGHT, GATE_PHASE, KIND, NO_INPUT, T, alive, barrelSpot, createWorld, drumAt, gateBody, gatePhase, gateSpot, gateWho, hashWorld, leadBody, restore,
  sergeantAway, snapshot, spawnAlly, spawnEnemy, spokenIn, step, type PlayerInput, type SimEvent, type World,
} from '@wizard-sim/sim';
import { applyHit } from '../src/hit';
import { floorDisc } from '../src/surfaces';
import { weaponBlow } from '../src/blows';
import { YARD_LESSON } from '../src/yard-lesson';

const run = (w: World, ticks: number, each?: () => void, input: PlayerInput = NO_INPUT) => { for (let i = 0; i < ticks; i++) { step(w, [input, NO_INPUT, NO_INPUT, NO_INPUT]); each?.(); } };
/** The opening, with a wizard (dx, dy) from the goblin. */
function at(dx: number, dy: number, seats = 1): World {
  const w = createWorld(7, seats, { room: 'opening' });
  put(w, dx, dy);
  for (let s = 1; s < seats; s++) put(w, dx, dy, s);
  step(w, [NO_INPUT]);
  return w;
}
function put(w: World, dx: number, dy: number, seat = 0): void {
  const [x, y] = gateSpot(w.def, 'goblin');
  w.bodies.x[seat] = x + dx; w.bodies.y[seat] = y + dy;
}
const both = (w: World) => [gateBody(w, 'goblin'), gateBody(w, 'guard')];
const count = (w: World) => [...w.bodies.arch].filter((a, i) => a === ARCH.actor && w.bodies.kind[i] === KIND.ally).length;
const her = (w: World) => w.bout!.state[BS.her];
const home = (w: World) => { const [x, y] = drumAt(w); return Math.hypot(w.bodies.x[her(w)] - x - YARD_LESSON.herX, w.bodies.y[her(w)] - y - YARD_LESSON.herY); };
/** Where you stand as it starts: on the road, in the gate. */
const NEAR = [-11, 3] as const, FAR = [-20, 3] as const;
const until = (w: World, phase: number, max = 20) => { let n = 0; while (gatePhase(w) !== phase && n < T(max)) { run(w, 1); n++; } return n; };

describe('the fight at the gate', () => {
  it('waits for somebody to see it, the goblin beating at him all the while', () => {
    const w = at(...FAR), blows: SimEvent[] = [];
    run(w, T(10), () => blows.push(...w.events.filter((e) => e.ev === EV.knock && e.who === gateBody(w, 'guard'))));
    expect(gatePhase(w)).toBe(GATE_PHASE.wait);
    expect(blows.length).toBe(Math.floor(10 / GATE_FIGHT.beat));
    expect(both(w).every((i) => i >= 0)).toBe(true);
    expect(home(w)).toBeLessThan(0.1);
    // near, but with the panel along the bottom of the picture over them
    put(w, -8, -8.5);
    run(w, 5);
    expect(gatePhase(w)).toBe(GATE_PHASE.wait);
  });

  it('is over in one swing about two seconds after it starts, and the goblin does not get up', () => {
    const w = at(...FAR);
    run(w, 60);
    const g = gateBody(w, 'goblin'), [x0, y0] = gateSpot(w.def, 'goblin');
    put(w, ...NEAR);
    until(w, GATE_PHASE.come);
    let hit = 0, died = 0;
    run(w, T(8), () => { if (!w.bodies.down[g] && !hit) died++; else hit++; });
    expect(died / 60).toBeGreaterThan(1);
    expect(died / 60).toBeLessThan(2.4);
    expect(gateBody(w, 'goblin')).toBe(-1);
    void x0; void y0;
  });

  it('throws the goblin clear of the guard, who gets up and sits on his barrel', () => {
    const w = at(...NEAR);
    until(w, GATE_PHASE.look);
    const g = gateBody(w, 'goblin'), b = w.bodies, [x, y] = gateSpot(w.def, 'goblin');
    expect(Math.hypot(b.x[g] - x, b.y[g] - y)).toBeGreaterThan(3);
    run(w, T(GATE_FIGHT.sat));
    const h = gateBody(w, 'guard'), [bx, by] = barrelSpot(w.def);
    expect(Math.hypot(b.x[h] - bx, b.y[h] - by)).toBeLessThan(0.01);
  });

  it('never touches a wizard, wherever they stand', () => {
    for (const [dx, dy] of [[1, 2], [-3, 1], [2, 0.5], [0, 3]]) {
      const w = at(...NEAR), b = w.bodies;
      until(w, GATE_PHASE.come);
      put(w, dx, dy);
      run(w, T(8), () => { expect(b.hp[0]).toBe(b.maxHp[0]); expect(b.down[0]).toBe(0); });
    }
  });

  it('sends her back to her place, and only then does she teach', () => {
    const w = at(...NEAR), said: string[] = [];
    until(w, GATE_PHASE.home);
    const [cx, cy] = drumAt(w);
    w.bodies.x[0] = cx + 4; w.bodies.y[0] = cy + 10;   // you ran on ahead of her
    let away = 0;
    run(w, T(12), () => {
      const l = spokenIn(w, 'yard')?.key;
      if (l && said.at(-1) !== l) said.push(l);
      if (sergeantAway(w)) { away++; expect(said).not.toContain('dangerous'); }
    });
    expect(away / 60).toBeLessThan(6);
    expect(home(w)).toBeLessThan(0.1);
    expect(w.bout!.state[BS.phase]).toBe(BOUT_PHASE.wait);
    expect(said).toContain('dangerous');
  });

  it('plays to its end behind whoever runs past', () => {
    const w = at(...NEAR);
    until(w, GATE_PHASE.come);
    put(w, 24, 10);
    expect(until(w, GATE_PHASE.over)).toBeLessThan(T(GATE_FIGHT.latest));
    expect(home(w)).toBeLessThan(0.1);
  });

  it('puts her there when she cannot get back', () => {
    const w = at(...NEAR), b = w.bodies;
    until(w, GATE_PHASE.home);
    const x = b.x[her(w)], y = b.y[her(w)];
    let n = 0;
    while (sergeantAway(w) && n < T(20)) { b.x[her(w)] = x; b.y[her(w)] = y; run(w, 1); n++; }
    expect(n).toBeLessThanOrEqual(T(GATE_FIGHT.latest) + 1);
    expect(home(w)).toBeLessThan(0.1);
  });

  it('is over for a friend who comes later: he sits there, and nothing starts again', () => {
    const w = at(...NEAR);
    until(w, GATE_PHASE.over);
    w.bodies.x[0] = -200; w.bodies.y[0] = 0;
    run(w, 5);
    expect(count(w)).toBe(0);
    put(w, ...NEAR);
    run(w, T(3));
    expect(gatePhase(w)).toBe(GATE_PHASE.over);
    const h = gateBody(w, 'guard'), [bx, by] = barrelSpot(w.def);
    expect(gateBody(w, 'goblin')).toBe(-1);
    expect([w.bodies.x[h], w.bodies.y[h]]).toEqual([bx, by]);
  });

  it('is over from a start past it', () => {
    const w = createWorld(7, 1, { room: 'opening' });
    w.mode.checkpoints!.find((c) => c.id === 'infirmary')!.apply(w);
    put(w, ...NEAR);
    run(w, T(1));
    expect(gatePhase(w)).toBe(GATE_PHASE.over);
    expect(gateBody(w, 'goblin')).toBe(-1);
    expect(gateBody(w, 'guard')).toBeGreaterThanOrEqual(0);
  });

  it('lets nothing hurt, move, heal or mark either of them', () => {
    const w = at(-20, 3), b = w.bodies;
    for (const i of both(w)) {
      const [x, y] = [b.x[i], b.y[i]];
      for (const el of [EL.fire, EL.water, EL.cold, EL.lightning, EL.earth, EL.arcane, EL.life]) {
        const els = new Uint8Array(9); els[el - 1] = 4;
        applyHit(w, i, els, 0, { scale: 1, heal: el === EL.life, scald: false, freeze: false, frontal: false, dirX: 1, dirY: 0, push: 5, source: 0 } as Parameters<typeof applyHit>[4]);
      }
      weaponBlow(w, 0, 0, { half: 0.5, reach: 22, dmg: 50, knock: 20, scale: 1, look: 0, p: null, move: 'sweep' });
      // the blow shows that it did no harm, and no number
      expect(w.events.filter((e) => e.who === i && e.ev === EV.knock)).toHaveLength(1);
      expect(w.events.some((e) => e.who === i && (e.kind === 'hit' || e.kind === 'heal'))).toBe(false);
      run(w, 30);
      expect([b.x[i], b.y[i], b.hp[i]]).toEqual([x, y, b.maxHp[i]]);
      expect([b.burn[i], b.wet[i], b.chill[i], b.frozen[i], b.stun[i], b.down[i]]).toEqual([0, 0, 0, 0, 0, 0]);
    }
  });

  it('stands in a fire, a puddle or the rain and shows nothing of it', () => {
    for (const el of [EL.fire, EL.water, EL.ice]) {
      const w = at(-20, 3), b = w.bodies;
      for (let k = 0; k < 90; k++) { for (const i of both(w)) floorDisc(w, b.x[i], b.y[i], 1, el); step(w, [NO_INPUT]); }
      for (const i of both(w)) expect([b.hp[i], b.burn[i], b.wet[i], b.chill[i], b.frozen[i]], `floor ${el}`).toEqual([b.maxHp[i], 0, 0, 0, 0]);
    }
  });

  it('is in the way of nothing you cast, but nobody walks through them', () => {
    const w = at(-20, 3), b = w.bodies, g = gateBody(w, 'goblin');
    expect(alive(w, g)).toBe(false);
    const from = b.x[g] - 0.5;
    b.x[0] = from; b.y[0] = b.y[g] + 0.1;
    run(w, 5);
    expect(Math.hypot(b.x[0] - b.x[g], b.y[0] - b.y[g])).toBeGreaterThan(b.r[g] + b.r[0] - 0.05);
  });

  it('is laid again after their slots went to somebody else', () => {
    const w = at(...FAR), b = w.bodies, [g, h] = both(w);
    b.kind[g] = b.kind[h] = KIND.none;
    expect(spawnAlly(w, ARCH.soldier, b.x[0] - 6, b.y[0], {})).toBe(Math.min(g, h));
    run(w, 2);
    expect(count(w)).toBe(2);
    expect(new Set(both(w)).size).toBe(2);
  });

  it('has nobody in it an enemy goes for', () => {
    const w = at(...FAR), [g, h] = both(w);
    const e = spawnEnemy(w, ARCH.swarmer, w.bodies.x[g] + 3, w.bodies.y[g] + 3, {});
    run(w, 60);
    expect([g, h]).not.toContain(w.bodies.target[e]);
    expect(w.bodies.target[e]).toBe(0);
  });

  it('rolls back in the middle of her swing', () => {
    const w = at(...NEAR);
    until(w, GATE_PHASE.swing);
    run(w, 10);
    const s = snapshot(w);
    run(w, 200);
    const h = hashWorld(w);
    restore(w, s);
    run(w, 200);
    expect(hashWorld(w)).toBe(h);
  });
});
