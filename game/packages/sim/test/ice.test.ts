// The grey ice room (ice.ts): the bay's surface, who falls in, the gusts, and crossing on your own ice, with real inputs.
import { describe, expect, it } from 'vitest';
import { ARCH, BTN, EL, GAP, ICE, ICE_PHASE, IS, KIND, LAND, MAX_SEATS, N_EL, SURF, T, afloat, hashWorld, onIslet, onLand, openWater, restore, snapshot, spawnEnemy, step, type PlayerInput, type World } from '../src';
import { aimAt, cast, cross, fight, iceRoom, icePhase, inputs, put, rune, walk, type Way } from './ice-play';

const idle = (w: World, ticks: number): void => { for (let t = 0; t < ticks; t++) step(w, inputs({})); };
const floes = (w: World): number => w.surf.kind.filter((k) => k === SURF.floe).length;
/** By the gap with the bay open, seat 0 at the causeway's end. */
const atGap = (n = 1): World => { const w = iceRoom(n, 'gap'); put(w, 0, 1.6, 0); return w; };

describe('laying your own ice', () => {
  it.each(['place', 'ring', 'spray'] as Way[])('one wizard gets over the 16 u gap with %s, straight out of a fight, and never waits a second', (way) => {
    const c = cross(1, way, [], 25, true);
    expect(c.falls).toBe(0);
    expect(c.seconds).toBeGreaterThan(0);
    expect(c.seconds).toBeLessThan(way === 'place' ? 13 : 9); // Place is a freezing fog, and you walk through your own
    expect(c.longest).toBeLessThan(1);
  });

  it('holds for friends who follow 4 to 8 u behind, or all in a line', () => {
    for (const behind of [[4], [6], [8], [2, 4, 6]]) {
      const c = cross(behind.length + 1, 'place', behind);
      expect([behind, c.falls]).toEqual([behind, 0]);
      expect(c.seconds).toBeGreaterThan(0);
    }
  });

  it('stays while a wizard is near, and goes ICE.lasts s after nobody is', () => {
    const w = atGap();
    cast(w, EL.cold, BTN.area, -1, 0);
    const n = floes(w);
    expect(n).toBeGreaterThan(20);
    idle(w, T(ICE.lasts + 2));
    expect(floes(w)).toBeGreaterThan(n / 2);
    put(w, 0, 20, 0);
    idle(w, T(ICE.lasts - 0.5));
    expect(floes(w)).toBeGreaterThan(0);
    idle(w, T(1));
    expect(floes(w)).toBe(0);
  });

  it('chills nobody, and Fire melts it', () => {
    const w = atGap();
    cast(w, EL.cold, BTN.area, -1, 0);
    idle(w, T(9)); // the cast's own fog has gone
    put(w, 0, 0, 0); w.bodies.chill[0] = 0;
    idle(w, 60);
    expect(w.bodies.chill[0]).toBe(0);
    expect(afloat(w, 0)).toBe(false);
    put(w, 0, 3, 0);
    cast(w, EL.fire, BTN.area, -1.5, 0);
    expect(openWater(w, -1.5, 0)).toBe(true);
  });
});

describe('the water', () => {
  it('puts a wizard back at the nearest edge within a second, soaked and a little hurt', () => {
    const w = atGap(), b = w.bodies, hp = b.hp[0];
    let t = 0;
    while (!w.ice!.wetT[0] && t++ < 120) step(w, inputs({ 0: { moveX: -127 } }));
    expect(w.ice!.wetT[0]).toBeGreaterThan(0);
    for (t = 0; w.ice!.wetT[0] && t < 120; t++) step(w, inputs({}));
    expect(t).toBeLessThanOrEqual(60);
    expect(onLand(b.x[0], b.y[0])).toBe(true);
    expect(b.wet[0]).toBe(1);
    expect(b.hp[0]).toBe(hp - ICE.hurt);
  });

  it('never puts anybody down', () => {
    const w = atGap();
    w.bodies.hp[0] = 2; put(w, 0, -3, 0);
    idle(w, 5);
    expect(w.bodies.hp[0]).toBe(1);
  });

  it('takes a teleport that comes down in it, and lets one over the gap land', () => {
    const w = atGap();
    cast(w, EL.shield, BTN.force, -5, 0, 4, 2);
    expect(w.bodies.x[0]).toBeLessThan(0);
    expect(w.ice!.wetT[0]).toBeGreaterThan(0);
    idle(w, 70);
    expect(onLand(w.bodies.x[0], w.bodies.y[0])).toBe(true);
    const o = atGap();
    cast(o, EL.shield, BTN.force, GAP[1] - 3, 0, 4, 20);
    expect(onIslet(o, 0)).toBe(true);
    expect(o.bodies.wet[0]).toBe(0);
  });

  it('a goblin swims, slower than it walks, and climbs out soaked; Cold leaves it standing on ice of its own', () => {
    const w = atGap(), b = w.bodies;
    put(w, 0, 16, 9);
    const i = spawnEnemy(w, ARCH.swarmer, 8, 9), x = b.x[i];
    idle(w, 60);
    expect(b.wet[i]).toBe(1);
    expect(b.x[i] - x).toBeGreaterThan(ICE.swim * 0.5);
    expect(b.x[i] - x).toBeLessThan(ICE.swim * 1.1);
    cast(w, EL.cold, BTN.area, b.x[i], b.y[i], 6, 20);
    expect(b.frozen[i]).toBeGreaterThan(0);
    expect(afloat(w, i)).toBe(false);
  });
});

describe('the walk to the store', () => {
  const out = (w: World): number[] => [...w.bodies.kind.keys()].filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0);

  it('keeps so many goblins coming, counts a frozen one, and never thaws it while the store is wild', () => {
    const w = iceRoom(2), b = w.bodies, most = ICE.walkers[0] + ICE.walkers[1];
    const live = (ticks: number): void => { for (let t = 0; t < ticks; t++) { b.hp[0] = b.hp[1] = 100; step(w, inputs({})); } };
    live(1);
    expect(out(w)).toHaveLength(most);
    for (const i of out(w)) b.frozen[i] = 5;
    live(T(ICE.every * 3));
    expect(out(w)).toHaveLength(most);
    expect(out(w).every((i) => b.frozen[i])).toBe(true);
    for (const i of out(w).slice(0, 2)) b.hp[i] = 0;
    live(T(ICE.every) + 4);
    expect(out(w)).toHaveLength(most);
  });

  it('holds a wizard back going up into the wind, not across it or down', () => {
    const gone = (dir: Partial<PlayerInput>): number => { const w = iceRoom(), b = w.bodies; put(w, 0, 24, 8); w.ice!.state[IS.gust] = T(99); for (let t = 0; t < 60; t++) { b.chill[0] = 0; step(w, inputs({ 0: dir })); } return Math.hypot(b.x[0] - 24, b.y[0] - 8); };
    const up = gone({ moveY: -127 }), down = gone({ moveY: 127 }), over = gone({ moveX: 127 });
    expect(up / down).toBeCloseTo(ICE.wind, 1);
    expect(over / down).toBeCloseTo(1, 1);
  });

  it('ends when the crystal is calm: by Fire from near it, or by hauling the shutters to', () => {
    const calm = (by: number, how: (t: number) => Partial<PlayerInput>, limit: number): number => {
      const w = iceRoom(), b = w.bodies;
      for (let t = 0; t < limit; t++) {
        for (const i of out(w)) b.kind[i] = KIND.none;
        b.hp[0] = 100; b.frozen[0] = 0; put(w, 0, ICE.store[0], by);
        step(w, inputs({ 0: { ...aimAt(w, 0, ...ICE.crystal), ...how(t) } }));
        if (icePhase(w) === ICE_PHASE.store) return t / 60;
      }
      return -1;
    };
    const fire = (t: number): Partial<PlayerInput> => (t % 100 === 0 ? { press0: EL.fire } : t % 100 > 1 && t % 100 < 9 ? { buttons: BTN.area } : {});
    const fires = calm(ICE.store[1], fire, T(25)), hauls = calm(ICE.store[1], () => ({ buttons: BTN.use }), T(25));
    for (const button of [BTN.force, BTN.weapon]) expect(calm(ICE.store[1], (t) => ({ ...fire(t), ...(t % 100 > 1 && t % 100 < 60 ? { buttons: button } : {}) }), T(25))).toBeGreaterThan(0);
    expect(fires).toBeGreaterThan((ICE.casts - 1) * ICE.between);
    expect(hauls).toBeCloseTo(ICE.haul, 0);
    expect(calm(ICE.store[1] + 8, fire, T(20))).toBe(-1);
  });

  it('keeps its statues through the quiet after it, and thaws them soaked as the ice breaks', () => {
    const w = iceRoom(), b = w.bodies, st = w.ice!.state;
    step(w, inputs({}));
    for (const i of out(w)) b.frozen[i] = 5;
    st[IS.haul] = T(ICE.haul);
    idle(w, T(6));
    expect(st[IS.phase]).toBe(ICE_PHASE.store);
    expect(out(w)).toHaveLength(ICE.walkers[0]);
    expect(out(w).every((i) => b.frozen[i])).toBe(true);
    st[IS.phase] = ICE_PHASE.crack; st[IS.since] = 0;
    idle(w, T(ICE.cracks) + 1);
    // the rows make up the number
    expect(out(w)).toHaveLength(Math.max(ICE.walkers[0] + ICE.row[0], ICE.rows * ICE.row[0]));
    expect(out(w).some((i) => b.frozen[i])).toBe(false);
    expect(out(w).filter((i) => b.wet[i]).length).toBeGreaterThanOrEqual(ICE.walkers[0]);
  });

  it('is won by freezing them on the way, for less health than a dash costs', () => {
    const cold = walk(iceRoom(), 1, 'freeze', 40), dash = walk(iceRoom(), 1, 'run', 40);
    expect(cold.seconds).toBeGreaterThan(0);
    expect(cold.seconds).toBeLessThan(dash.seconds * 1.15);
    expect(cold.hurt).toBeLessThan(dash.hurt * 0.6);
    expect(cold.selfFroze).toBeLessThanOrEqual(2);
  });
});

describe('the frozen bay', () => {
  it('Fire melts a hole that drops who is on it in, and the next gust closes it', () => {
    const w = iceRoom(), st = w.ice!.state;
    st[IS.phase] = ICE_PHASE.store;
    put(w, 0, 14, 0); st[IS.gust] = T(5);
    cast(w, EL.fire, BTN.area, 8, 5);
    expect(openWater(w, 8, 5)).toBe(true);
    const i = spawnEnemy(w, ARCH.swarmer, 8, 5);
    idle(w, 3);
    expect(w.bodies.wet[i]).toBe(1);
    st[IS.gust] = 1;
    idle(w, 90);
    expect(openWater(w, 8, 5)).toBe(false);
  });

  it('a gust freezes whoever is wet, does no damage, and can\'t freeze a wizard again right after thawing', () => {
    const w = iceRoom(), b = w.bodies, st = w.ice!.state, hp = b.hp[0];
    st[IS.phase] = ICE_PHASE.store;
    const gust = (): void => { b.wet[0] = 1; b.soak[0] = 1; b.chill[0] = 0; st[IS.gust] = 1; idle(w, 75); };
    gust();
    expect(b.frozen[0]).toBeGreaterThan(0);
    while (b.frozen[0]) step(w, inputs({}));
    gust();
    expect(b.frozen[0]).toBe(0);
    expect(b.hp[0]).toBe(hp);
    w.ice!.thaw[0] = 0;
    gust();
    expect(b.frozen[0]).toBeGreaterThan(0);
  });

  it('a gust reaches everyone once, also who runs with it or into it', () => {
    const wrong: string[] = [];
    for (const dir of [-127, 0, 127]) for (let k = 0; k < 20; k++) {
      const w = iceRoom(), b = w.bodies;
      w.ice!.state[IS.phase] = ICE_PHASE.store;
      put(w, 0, 25, 6 + k * 0.05); w.ice!.state[IS.gust] = 1;
      let hits = 0;
      for (let t = 0, was = 0; t < 70; t++) { step(w, inputs({ 0: { moveY: dir } })); if (b.chill[0] > was + 0.05) hits++; was = b.chill[0]; }
      if (hits !== 1) wrong.push(`${dir}/${k}: ${hits}`);
    }
    expect(wrong).toEqual([]);
  });

  it('starts over with nothing left of the last time', () => {
    const w = atGap(), b = w.bodies, st = w.ice!.state;
    put(w, 0, -21, 0);
    step(w, inputs({ 0: { press0: EL.cold } }));
    b.wet[0] = 60; b.soak[0] = 1; b.chill[0] = 0.2;
    idle(w, 2);
    step(w, inputs({ 0: { buttons: BTN.use } }));
    expect([st[IS.phase], w.seats.queueLen[0], b.wet[0], b.chill[0], floes(w)]).toEqual([ICE_PHASE.quay, 0, 0, 0, 0]);
  });

  it('breaks up under the goblins on it, and leaves a piece under a wizard', () => {
    const w = iceRoom(1, 'cold'), st = w.ice!.state;
    put(w, 0, ICE.store[0], ICE.store[1]);
    step(w, inputs({ 0: { buttons: BTN.use } }));
    expect(rune(w, 0, EL.cold)).toBe(1);
    put(w, 0, -6, 21);
    cast(w, EL.cold, BTN.area, -8, 21);
    expect(icePhase(w)).toBe(ICE_PHASE.crack);
    idle(w, T(ICE.cracks));
    expect(st[IS.open]).toBe(1);
    expect(afloat(w, 0)).toBe(false);
    const foes = Array.from(w.bodies.kind).flatMap((k, i) => (k === KIND.enemy ? [i] : []));
    expect(foes).toHaveLength(ICE.rows * ICE.row[0]);
    expect(foes.every((i) => w.bodies.wet[i] === 1)).toBe(true);
  });
});

describe('the whole of it', () => {
  it('plays through and starts over from the islet', () => {
    const w = iceRoom(2);
    expect(walk(w, 2, 'freeze', 60).seconds).toBeGreaterThan(0);
    put(w, 0, ICE.store[0], ICE.store[1]); idle(w, 1);
    step(w, inputs({ 0: { buttons: BTN.use } }));
    put(w, 0, 18, 8); put(w, 1, 18, 11);
    cast(w, EL.cold, BTN.area, 10, 8);
    expect(fight(w, 2, 'cold', (v) => icePhase(v) === ICE_PHASE.over, 90).seconds).toBeGreaterThan(0);
    put(w, 0, -21, 0); idle(w, 2);
    step(w, inputs({ 0: { buttons: BTN.use } }));
    expect(icePhase(w)).toBe(ICE_PHASE.quay);
    expect(w.party!.pools[EL.cold - 1]).toBe(0);
    expect(w.seats.runes[EL.cold - 1]).toBe(0);
    expect(floes(w)).toBe(0);
  });

  it('is laid by Cold and its mixes with Water and Life, but for a healing touch', () => {
    const dry: string[] = [];
    for (const more of [0, EL.water, EL.life]) for (const [how, button] of [['place', BTN.area], ['spray', BTN.force], ['burst', BTN.weapon]] as const) {
      const w = atGap();
      let most = 0;
      for (let t = 0; t < 130; t++) {
        step(w, inputs({ 0: { ...aimAt(w, 0, -3, 0), ...(t === 0 ? { press0: EL.cold } : t === 3 && more ? { press0: more } : t > 8 && t < 70 ? { buttons: button } : {}) } }));
        most = Math.max(most, floes(w));
      }
      if (!most) dry.push(`${how} with ${more}`);
    }
    expect(dry).toEqual([`burst with ${EL.life}`]);
  });

  it('lets a Blink out of the water', () => {
    const w = atGap(), b = w.bodies;
    put(w, 0, -1, 0);
    for (let t = 0; t < 45; t++) step(w, inputs({ 0: { ...aimAt(w, 0, 8, 0), ...(t === 0 ? { press0: EL.shield } : t > 1 && t < 12 ? { buttons: BTN.force } : {}) } }));
    expect(b.x[0]).toBeGreaterThan(6);
    expect(w.ice!.wetT[0]).toBe(0);
  });

  it('comes out the same after a rollback in the middle of a crossing', () => {
    const run = (w: World, from: number, to: number): void => { for (let t = from; t < to; t++) step(w, inputs({ 0: { moveX: -127, ...aimAt(w, 0, w.bodies.x[0] - 3, 0), ...(t % 60 === 0 ? { press0: EL.cold } : t % 60 > 1 && t % 60 < 9 ? { buttons: BTN.area } : {}) }, 1: { moveX: -100 } })); };
    const w = atGap(2);
    run(w, 0, 90);
    const mid = snapshot(w);
    run(w, 90, 300);
    const end = hashWorld(w);
    restore(w, mid);
    run(w, 90, 300);
    expect(hashWorld(w)).toBe(end);
    // a fresh world given the snapshot gets there too: nothing hangs on the order the ice was laid in
    const o = atGap(2);
    restore(o, mid);
    run(o, 90, 300);
    expect(hashWorld(o)).toBe(end);
  });

  it('has land where the scene has its quay, causeway and islet, and one rune of each but Cold', () => {
    const w = iceRoom();
    expect(LAND.map(([x0, y0, x1, y1]) => onLand((x0 + x1) / 2, (y0 + y1) / 2))).toEqual([true, true, true]);
    expect(onLand((GAP[0] + GAP[1]) / 2, 0)).toBe(false);
    for (const el of [EL.life, EL.fire, EL.water]) expect(w.seats.runes[el - 1]).toBe(1);
    expect(w.seats.runes[EL.cold - 1]).toBe(0);
    expect(w.party!.pools).toHaveLength(N_EL);
    expect(MAX_SEATS).toBe(4);
  });
});
