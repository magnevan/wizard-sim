// The armillary's ring off its track (court-ring.ts): who moves it, what the first sight holds, and Arcane, with real inputs.
import { describe, expect, it } from 'vitest';
import {
  ARCH, BTN, CF, EL, EV, FIGHT, KIND, LAST, LOOSE, MAX_SEATS, NO_INPUT, RIFT, RING_PHASE, RS, T, byRing, courtCalm, courtHush, createWorld, hashWorld, holdRift, holderSpot, meetRing, onRing, openRift, restore, ringLook, ringLoose, ringPhase, ringSergeant, shutRift, snapshot, spawnEnemy, step, type PlayerInput, type World,
} from '../src';
import { aimAt, cast, goTo, inputs, put } from './ice-play';

const court = (n = 1, seed = 5): World => createWorld(seed, n, { room: 'opening', checkpoint: 'court' });
const idle = (w: World, s: number, each?: () => void): void => { for (let t = 0; t < T(s); t++) { each?.(); step(w, inputs({})); } };
const row = (w: World): number[] => [...w.bodies.kind.keys()].filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.ring);
const goblins = (w: World): number[] => [...w.bodies.kind.keys()].filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] !== ARCH.ring && w.bodies.arch[i] !== ARCH.tear && w.bodies.hp[i] > 0);
const alone = (w: World): void => { for (const i of goblins(w)) w.bodies.kind[i] = KIND.none; };
/** `n` wizards before the ring's low end, the first sight over and nobody else there. */
function atRing(n = 1): World {
  const w = court(n), st = w.ring!.state;
  for (let i = 0; i < n; i++) put(w, i, ...onRing(w, (i - (n - 1) / 2) * 1.6, 16.5));
  step(w, inputs({}));
  st[RS.look] = T(LOOSE.look); alone(w);
  return w;
}
const steps = (w: World): number => w.ring!.state[RS.steps];

describe('on the way in', () => {
  it('leaves the court as it was until the party has Earth, and once it has Arcane', () => {
    for (const at of ['lighthouse', 'free-play']) {
      const w = createWorld(5, 1, { room: 'opening', checkpoint: at });
      put(w, 0, ...byRing(w, [-20, 4]));
      idle(w, 1);
      expect([ringPhase(w), row(w).length, ringSergeant(w)], at).toEqual([RING_PHASE.whole, 0, -1]);
    }
  });

  it('starts west of the round steps with every rune but Arcane, and nothing seen yet', () => {
    const w = court(4);
    idle(w, 2);
    expect(ringPhase(w)).toBe(RING_PHASE.hangs);
    expect(w.party!.pools[EL.arcane - 1]).toBe(0);
    for (const el of [EL.water, EL.life, EL.shield, EL.cold, EL.lightning, EL.earth, EL.fire, EL.sigil]) expect(w.party!.pools[el - 1], `${el}`).toBeGreaterThan(0);
    expect(w.ring!.state[RS.look]).toBe(0);
    expect(row(w).length).toBe(LOOSE.row.n);
    expect(ringSergeant(w)).toBeGreaterThanOrEqual(MAX_SEATS);
  });

  it('is seen once, as somebody walks on to the round steps; nobody is held, and nothing comes for them until it is over', () => {
    const w = court(2), b = w.bodies, [mx, my] = byRing(w, [-14, 5]);
    let from = -1, till = -1, x0 = 0;
    for (let t = 0; t < T(12); t++) {
      step(w, inputs({ 0: goTo(w, 0, mx, my) }));
      if (ringLook(w) !== undefined) { if (from < 0) { from = t; x0 = b.x[0]; } till = t; expect(goblins(w).every((i) => b.arch[i] !== ARCH.swarmer)).toBe(true); expect(b.hp[0]).toBe(b.maxHp[0]); }
      if (from >= 0 && t === from + T(1)) expect(b.x[0]).toBeGreaterThan(x0 + 3);
    }
    expect(from).toBeGreaterThan(0);
    expect((till - from) / 60).toBeCloseTo(LOOSE.look, 0);
    expect(w.magic!.st[0]).toBe(RIFT.open);
    expect(goblins(w).some((i) => b.arch[i] === ARCH.swarmer)).toBe(true);
    // the wide portal stands open and lets nobody through yet
    expect(w.magic!.st[1]).toBe(RIFT.open);
    expect(w.magic!.from.includes(2)).toBe(false);
  });
});

describe('the ring', () => {
  it('takes a step from Earth in any form', () => {
    for (const [name, button, hold, near] of [['thrown', BTN.force, 20, 16.5], ['placed', BTN.area, 10, 16.5], ['ring', BTN.weapon, 6, 14.8]] as const) {
      const w = atRing();
      put(w, 0, ...onRing(w, 0, near));
      cast(w, EL.earth, button, ...onRing(w, 0, button === BTN.weapon ? near : LOOSE.row.out), hold, 60);
      expect(steps(w), name).toBeGreaterThan(0);
    }
  });

  it('takes a step from stone raised under it, and from a cast that mixes Earth with Life', () => {
    const raise = atRing(), at = onRing(raise, 0, LOOSE.row.out);
    put(raise, 0, ...onRing(raise, 0, 16.5));
    step(raise, inputs({ 0: { ...aimAt(raise, 0, ...at), press0: EL.shield } })); step(raise, inputs({ 0: { ...aimAt(raise, 0, ...at), press0: EL.earth } }));
    for (let t = 0; t < 70; t++) step(raise, inputs({ 0: { ...aimAt(raise, 0, ...at), ...(t < 10 ? { buttons: BTN.area } : {}) } }));
    expect(steps(raise)).toBe(1);
    const life = atRing();
    put(life, 0, ...onRing(life, 0, 16.5));
    step(life, inputs({ 0: { ...aimAt(life, 0, ...at), press0: EL.earth } })); step(life, inputs({ 0: { ...aimAt(life, 0, ...at), press0: EL.life } }));
    for (let t = 0; t < 90; t++) step(life, inputs({ 0: { ...aimAt(life, 0, ...at), ...(t < 20 ? { buttons: BTN.area } : {}) } }));
    expect(steps(life)).toBeGreaterThan(0);
  });

  it('has its low end back at once if a cheat clears it away', () => {
    const w = atRing();
    for (const i of row(w)) w.bodies.kind[i] = KIND.none;
    step(w, inputs({}));
    expect(row(w).length).toBe(LOOSE.row.n);
  });

  it('lets everything else glance off, a bare blade too, and says where', () => {
    for (const el of [EL.fire, EL.water, EL.cold, EL.lightning, 0]) for (const button of el ? [BTN.force, BTN.area, BTN.weapon] : [BTN.force]) {
      const w = atRing();
      let glanced = false;
      put(w, 0, ...onRing(w, 0, 14.8));
      const [x, y] = onRing(w, 0, button === BTN.weapon && el ? 14.8 : LOOSE.row.out);
      for (let t = 0; t < 70; t++) { step(w, inputs({ 0: { ...aimAt(w, 0, x, y), ...(t === 0 && el ? { press0: el } : t > 1 && t < 20 ? { buttons: button } : {}) } })); glanced ||= w.ring!.state[RS.glance] < 3; }
      expect(steps(w), `${el} ${button}`).toBe(0);
      expect(glanced, `${el} ${button}`).toBe(true);
      expect(row(w).every((i) => w.bodies.hp[i] === w.bodies.maxHp[i])).toBe(true);
      expect(row(w).every((i) => !w.bodies.burn[i] && !w.bodies.wet[i] && !w.bodies.chill[i]), `${el} ${button} leaves nothing on it`).toBe(true);
    }
  });

  it('takes one step at a time, however many strike it', () => {
    const w = atRing(4), at = Array.from({ length: 4 }, (_, i) => [w.bodies.x[i], w.bodies.y[i]] as const), when: number[] = [];
    for (let t = 0; t < T(8) && ringPhase(w) === RING_PHASE.hangs; t++) {
      const was = steps(w), by: Record<number, Partial<PlayerInput>> = {};
      for (let i = 0; i < 4; i++) { put(w, i, ...at[i]); const k = t % 40; by[i] = { ...aimAt(w, i, ...onRing(w, 0, LOOSE.row.out)), ...(k === 0 ? { press0: EL.earth } : k > 1 && k < 14 ? { buttons: BTN.area } : {}) }; }
      step(w, inputs(by));
      if (steps(w) > was) { expect(steps(w)).toBe(was + 1); when.push(t); }
    }
    expect(when.length).toBe(LOOSE.steps);
    for (let k = 1; k < when.length; k++) expect(when[k] - when[k - 1]).toBeGreaterThanOrEqual(T(LOOSE.swing) - 1);
  });

  it('stands in the way of a wizard, and never moves', () => {
    const w = atRing(), i = row(w)[1], at = [w.bodies.x[i], w.bodies.y[i]];
    for (let t = 0; t < T(3); t++) step(w, inputs({ 0: goTo(w, 0, ...byRing(w, [0, 0])) }));
    expect([w.bodies.x[i], w.bodies.y[i]]).toEqual(at);
  });
});

describe('Arcane', () => {
  /** The third blow about to land. */
  const last = (n = 1): World => { const w = atRing(n); w.ring!.state[RS.steps] = LOOSE.steps - 1; return w; };
  const blow = (w: World): void => { for (let t = 0; t < 60 && ringPhase(w) === RING_PHASE.hangs; t++) step(w, inputs({ 0: { ...aimAt(w, 0, ...onRing(w, 0, LOOSE.row.out)), ...(t === 0 ? { press0: EL.earth } : t > 1 && t < 12 ? { buttons: BTN.area } : {}) } })); };

  it('comes to everybody, wherever they are and whether they are up, after the ring is home and a breath of silence', () => {
    const w = last(3), b = w.bodies, seen: number[] = [], quiet: number[] = [];
    put(w, 1, ...byRing(w, [-90, 10])); b.hp[2] = 0;
    idle(w, 0.2);
    expect(b.downed[2]).toBeTruthy();
    blow(w);
    expect([ringPhase(w), row(w).length]).toEqual([RING_PHASE.rises, 0]);
    expect(ringLoose(w)).toBe(true);
    for (let t = 0; t < T(4); t++) { alone(w); step(w, inputs({})); if (courtHush(w)) quiet.push(t); for (const e of w.events) if (e.ev === EV.infuse) seen.push(t); }
    expect(quiet.length).toBe(T(LOOSE.hush));
    expect(seen.length).toBe(1);
    expect(seen[0]).toBeGreaterThanOrEqual(quiet.at(-1)!);
    expect(w.party!.pools[EL.arcane - 1]).toBeGreaterThan(0);
    expect(b.downed[2]).toBeFalsy();
    for (const i of [0, 1, 2]) { step(w, [0, 1, 2, 3].map((s) => (s === i ? { ...NO_INPUT, press0: EL.arcane } : NO_INPUT))); expect(w.seats.active[i]).toBe(1); }
    expect(ringPhase(w)).toBe(RING_PHASE.mended);
  });

  it('comes in a calm: the ring lands, whatever of the goblins\' is near goes down, and nobody comes through until its keys have been read', () => {
    const w = last(2), b = w.bodies, st = w.ring!.state;
    blow(w);
    holdRift(w, 1, 0, spawnEnemy(w, ARCH.shaman, ...holderSpot(w, 1, 0)));
    const near = [8, 20].map((d) => spawnEnemy(w, ARCH.swarmer, ...onRing(w, 6, LOOSE.foot + d))), hp = [0, 1].map((s) => b.hp[s]);
    for (const i of near) w.magic!.from[i] = 1;
    let out = 0, first = -1;
    while (ringPhase(w) !== RING_PHASE.mended || st[RS.t] < T(LOOSE.calm + 4)) {
      step(w, inputs({}));
      if (ringPhase(w) === RING_PHASE.rises) { b.hp[0] = hp[0]; b.hp[1] = hp[1]; }
      if (ringPhase(w) === RING_PHASE.mended && st[RS.t] < T(LOOSE.lies) - 1) for (const i of near) expect(b.down[i]).toBeGreaterThan(0);
      if (ringPhase(w) === RING_PHASE.mended && st[RS.t] === T(LOOSE.lies)) expect([b.hp[0], b.hp[1], b.down[0], b.down[1]]).toEqual([...hp, 0, 0]);
      if (w.events.some((e) => e.ev === EV.riftOut)) { out++; if (first < 0) first = ringPhase(w) === RING_PHASE.mended ? st[RS.t] : 0; }
    }
    expect(out).toBeGreaterThan(0);
    expect(first).toBeGreaterThanOrEqual(T(LOOSE.calm));
    expect(goblins(w).filter((i) => w.magic!.from[i] === 2).length).toBeGreaterThan(0);
  });

  it('shuts the portals, and the court is won when both are shut and nobody is left', () => {
    const w = last(), b = w.bodies;
    blow(w); do idle(w, 1, () => { b.hp[0] = b.maxHp[0]; }); while (courtCalm(w));
    for (const k of [0, 1]) {
      const m = w.magic!;
      if (!k) { m.st[k] = RIFT.rip; openRift(w, k); } // (whoever hauled it was taken away for the test)
      put(w, 0, m.x[k] + Math.cos(m.face[k] * 2 * Math.PI) * 5, m.y[k] + Math.sin(m.face[k] * 2 * Math.PI) * 5);
      for (let n = 0; n < 30 && m.st[k] !== RIFT.shut; n++) { alone(w); cast(w, EL.arcane, BTN.force, m.x[k], m.y[k], 30, 10); } // (the wide one: hauled open, his fists, torn open, and then it shuts)
      expect(m.st[k], `${k}`).toBe(RIFT.shut);
      if (k) expect(w.court!.state[CF.phase]).toBe(FIGHT.last);
    }
    alone(w); idle(w, 0.1);
    expect(w.ring!.state[RS.over]).toBe(1);
  });
});

describe('a shaman beaten before he has hauled his portal open', () => {
  it('leaves a rip nobody minds: the court is won without it', () => {
    const w = court(), b = w.bodies;
    put(w, 0, ...onRing(w, 0, 16.5));
    idle(w, LOOSE.haul + 0.5);
    alone(w);
    idle(w, 4);
    expect(w.magic!.st[0]).toBe(RIFT.rip);
    w.ring!.state[RS.steps] = LOOSE.steps - 1;
    meetRing(w, row(w)[0], true, 0);
    do idle(w, 1, () => { b.hp[0] = b.maxHp[0]; }); while (courtCalm(w));
    expect(w.ring!.state[RS.over]).toBe(0);
    shutRift(w, 1); idle(w, LAST.hauls + 0.2, () => { b.hp[0] = b.maxHp[0]; }); // (the first hit has it hauled open)
    idle(w, 2, () => { b.hp[0] = b.maxHp[0]; }); alone(w); shutRift(w, 1); idle(w, 9, () => { b.hp[0] = b.maxHp[0]; }); // (the second has the brute tear it open)
    alone(w); shutRift(w, 1); alone(w); idle(w, 0.1);
    expect(w.ring!.state[RS.over]).toBe(1);
  });
});

describe('everybody down', () => {
  it('starts them again by the steps, with the ring as far along as it was', () => {
    const w = atRing(2), b = w.bodies;
    w.ring!.state[RS.steps] = 2;
    b.hp[0] = b.hp[1] = 0;
    for (let t = 0; t < T(LOOSE.retry + 0.5); t++) step(w, inputs({ 0: { aimX: 60 }, 1: { aimX: 60 } })); // (somebody is at each)
    expect([b.downed[0], b.downed[1]].map(Boolean)).toEqual([false, false]);
    expect(b.x[0]).toBeCloseTo(byRing(w, LOOSE.back)[0], 0);
    expect(steps(w)).toBe(2);
    expect(ringSergeant(w)).toBeGreaterThanOrEqual(0);
  });
});

it('replays the same from a snapshot', () => {
  const w = court(2), walk = (n: number): string[] => { const out: string[] = []; for (let t = 0; t < n; t++) { step(w, inputs({ 0: goTo(w, 0, ...byRing(w, [-14, 5])), 1: goTo(w, 1, ...byRing(w, [-12, 9])) })); if (t % 60 === 0) out.push(String(hashWorld(w))); } return out; };
  walk(200);
  const s = snapshot(w), a = walk(600);
  restore(w, s);
  expect(walk(600)).toEqual(a);
});
