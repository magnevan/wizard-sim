// The shield fight at the opening's dark pylon (flame.ts withFlame): the same fight as the grey room's (flame.test.ts), where the map has it.
import { describe, expect, it } from 'vitest';
import { ARCH, BTN, EL, FLAME, FLAME_PHASE, FS, FTAG, FW, KIND, MAX_SEATS, T, armsRoped, atWell, createWorld, flameFought, flameOn, flameSite, glassEnd, glassStopped, guardSits, hashWorld, lineId, restore, snapshot, spawnEnemy, step, WALL, type World } from '../src';
import { inputs, phase, play, put, type Plan } from './flame-play';

const open = (players: number): World => createWorld(3, players, { room: 'opening', checkpoint: 'shield' });
const hands = (n: number): { t: number }[] => Array.from({ length: n }, () => ({ t: 0 }));
const site = (w: World) => flameSite(w.def)!;
const tagged = (w: World, tag: number): number[] => [...w.bodies.kind.keys()].filter((i) => i >= MAX_SEATS && w.bodies.kind[i] !== KIND.none && w.flame!.tag[i] === tag);
/** Plays until somebody is at the cart or everyone has gone down once; the health they got there with. */
function crossing(n: number, cross: Plan['cross']): { hp: number[]; fell: boolean } {
  const w = open(n);
  let fell = false;
  play(w, T(60), hands(n), (x) => { for (let i = 0; i < n; i++) fell ||= !!x.bodies.downed[i]; return fell || x.flame!.state[FS.held] === 1; }, { cross });
  return { hp: Array.from({ length: n }, (_, i) => w.bodies.hp[i]), fell };
}

describe('the shield fight in the opening', () => {
  it('lies dormant until the battery\'s glass is back and somebody comes near', () => {
    const w = createWorld(3, 1, { room: 'opening', checkpoint: 'battery-repair' }), o = site(w);
    put(w, 0, o.x + o.pylon, o.y + 5);
    for (let t = 0; t < 30; t++) step(w, inputs({}));
    expect(flameOn(w)).toBe(false);
    const back = open(1);
    step(back, inputs({}));
    expect(flameOn(back)).toBe(true);
  });

  it.each([1, 2, 4])('a scripted party of %i clears it: the wall shuts, with the guard inside and no goblin left', (n) => {
    const w = open(n), o = site(w);
    expect(play(w, T(150), hands(n), (x) => flameOn(x) && phase(x) === FLAME_PHASE.done)).toBeGreaterThan(0);
    for (let t = 0; t < T(13); t++) step(w, inputs({}));
    expect(glassEnd(w)).toBe(FLAME.shut);
    for (let i = 0; i < n; i++) expect(w.bodies.downed[i]).toBe(0);
    for (const i of tagged(w, FTAG.guard)) expect(w.bodies.y[i]).toBeGreaterThan(o.y);
    for (const tag of [FTAG.archer, FTAG.stamper, FTAG.angry, FTAG.pusher, FTAG.late]) expect(tagged(w, tag)).toEqual([]);
    expect(tagged(w, FTAG.slipped).length).toBe(3); // on their way to the well
  }, 60000);

  it('a plain walk across costs about half your health; a ward takes less; glass gets you there whole', () => {
    const walk = crossing(1, 'walk'), ward = crossing(1, 'ward'), glass = crossing(1, 'long');
    expect(walk.fell || ward.fell || glass.fell).toBe(false);
    expect(walk.hp[0]).toBeLessThan(55);
    expect(ward.hp[0]).toBeGreaterThan(walk.hp[0]);
    expect(ward.hp[0]).toBeLessThan(75);
    expect(glass.hp[0]).toBeGreaterThan(80);
  }, 60000);

  it('goblins on ropes let go when somebody comes, and hands held on the well steady it', () => {
    const w = open(1), o = site(w), b = w.bodies;
    step(w, inputs({}));
    expect(armsRoped(w)).toEqual([true, true]);
    put(w, 0, o.x + o.pylon + 8, o.y + 3);
    step(w, inputs({}));
    expect(armsRoped(w)).toEqual([true, false]);
    for (const tag of [FTAG.roped, FTAG.hauler]) for (const i of tagged(w, tag)) b.kind[i] = KIND.none;
    put(w, 0, o.x + o.well[0], o.y + o.well[1] + 3.2);
    const hold = (s: number): void => { for (let t = 0; t < T(s); t++) step(w, inputs({ 0: { buttons: BTN.use } })); };
    hold(1); step(w, inputs({}));
    expect(phase(w)).toBe(FLAME_PHASE.well);
    hold(FLAME.hands);
    expect(phase(w)).toBe(FLAME_PHASE.cart);
  });

  it('the well is solid, and four wizards round it all reach it, wherever they stand', () => {
    const w = open(4), o = site(w), b = w.bodies, x = o.x + o.well[0], y = o.y + o.well[1];
    step(w, inputs({}));
    for (let i = 0; i < 4; i++) put(w, i, x + (i & 1 ? 0.4 : -0.4), y + (i >> 1 ? 0.4 : -0.4));
    step(w, inputs({}));
    for (let i = 0; i < 4; i++) {
      expect(Math.hypot(b.x[i] - x, b.y[i] - y)).toBeGreaterThan(FLAME.wellBody[0]);
      expect(atWell(w, i)).toBe(true);
    }
    put(w, 0, x, y);
    step(w, inputs({}));
    expect(Math.hypot(b.x[0] - x, b.y[0] - y)).toBeGreaterThan(FLAME.wellBody[0]);
  });

  it.each([[0, 1], [1, 0], [0.7, -0.7]])('a goblin with the well between it and a wizard at (%d, %d) walks round it', (ux, uy) => {
    const w = open(1), o = site(w), b = w.bodies, x = o.x + o.well[0], y = o.y + o.well[1];
    step(w, inputs({}));
    // (with nobody else there: it would go for the guard)
    const all = [...b.kind.keys()].filter((i) => i >= MAX_SEATS && b.kind[i] !== KIND.none), i = all.find((k) => w.flame!.tag[k] === FTAG.hauler)!;
    for (const k of all) if (k !== i) b.kind[k] = KIND.none;
    put(w, 0, x + ux * 4, y + uy * 4); put(w, i, x - ux * 4, y - uy * 4);
    let t = 0;
    for (; t < T(8) && Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) > 2; t++) step(w, inputs({}));
    expect(t / T(1)).toBeLessThan(4);
  });

  it('Shield comes in the quiet: this pylon\'s own glass closes, and the wall runs on once somebody has put one up, or after a while', () => {
    const wait = (up: boolean): number => {
      const w = open(1), o = site(w);
      play(w, T(60), hands(1), (x) => flameOn(x) && phase(x) === FLAME_PHASE.cart);
      let t = 0;
      for (; glassEnd(w) > o.pylon - 1 && t < T(30); t++) step(w, inputs({ 0: up && t >= T(4) ? { aimY: -90, ...(t === T(4) ? { press0: EL.shield } : t < T(4) + 14 ? { buttons: BTN.area } : {}) } : {} }));
      return t / T(1);
    };
    expect(wait(true)).toBeLessThan(6);
    expect(wait(false)).toBeGreaterThan(FLAME.calm);
  }, 60000);

  it('running ahead of the wall does not skip the archers', () => {
    const w = open(1), o = site(w);
    play(w, T(60), hands(1), (x) => flameOn(x) && phase(x) === FLAME_PHASE.cart);
    const hp = w.bodies.hp[0];
    for (let t = 0; t < T(16) && w.bodies.hp[0] === hp; t++) step(w, inputs({ 0: { moveX: -127, moveY: w.bodies.y[0] > o.y + 4.5 ? -30 : 0 } }));
    expect(w.bodies.hp[0]).toBeLessThan(hp);
    expect(w.flame!.state[FS.held]).toBe(0);
  });

  it.each([['north of it', -1.5, -3], ['on the party\'s side, the glass still running', 1.2, 3]] as const)('a goblin %s, shut in by somebody\'s own glass, breaks it and is off up the log road', (_, y, pane) => {
    const w = open(1), o = site(w), b = w.bodies, wl = w.walls;
    play(w, T(110), hands(1), (x) => flameOn(x) && phase(x) === FLAME_PHASE.done);
    const i = spawnEnemy(w, ARCH.swarmer, o.x - 24, o.y + y), k = wl.type.indexOf(WALL.none);
    w.flame!.tag[i] = FTAG.stamper; put(w, i, o.x - 24, o.y + y);
    for (const j of tagged(w, FTAG.guard)) b.kind[j] = KIND.none;
    wl.type[k] = WALL.barrier; wl.owner[k] = 0; wl.born[k] = 1; wl.hp[k] = wl.maxHp[k] = 100;
    wl.x1[k] = o.x - 33; wl.x2[k] = o.x - 15; wl.y1[k] = wl.y2[k] = o.y + pane;
    let t = 0;
    for (; t < T(15) && b.kind[i] === KIND.enemy && w.flame!.tag[i] === FTAG.pusher || t < 2; t++) step(w, inputs({}));
    expect([t < T(12), b.kind[i]]).toEqual([true, KIND.none]);
  }, 60000);

  it('a goblin caught inside the shut wall fights on', () => {
    const w = open(1), o = site(w), b = w.bodies;
    play(w, T(110), hands(1), (x) => flameOn(x) && phase(x) === FLAME_PHASE.done);
    for (let t = 0; t < T(5); t++) step(w, inputs({}));
    const i = spawnEnemy(w, ARCH.swarmer, o.x - 40, o.y + 4);
    w.flame!.tag[i] = FTAG.stamper;
    for (let t = 0; t < 5; t++) step(w, inputs({}));
    expect(w.flame!.tag[i]).toBe(FTAG.none);
    expect(b.target[i]).toBeGreaterThanOrEqual(0);
  }, 60000);

  it('a wizard among the archers when the wall shuts can walk back in by the log road', () => {
    const w = open(1), o = site(w), b = w.bodies;
    play(w, T(110), hands(1), (x) => flameOn(x) && phase(x) === FLAME_PHASE.done);
    put(w, 0, o.x - 12, o.y - 12);
    const go = (x: number, y: number): void => { for (let t = 0; t < T(8); t++) { const dx = o.x + x - b.x[0], dy = o.y + y - b.y[0], d = Math.hypot(dx, dy); if (d < 0.5) return; step(w, inputs({ 0: { moveX: Math.round((dx / d) * 127), moveY: Math.round((dy / d) * 127) } })); } };
    go(-28, -12); go(-28, 6);
    expect(b.y[0]).toBeGreaterThan(o.y + 4);
  }, 60000);

  it('the first volley is a warning: it lands in front of the glass\'s end as somebody comes, and hurts nobody', () => {
    const w = open(1), o = site(w), st = w.flame!.state;
    play(w, T(60), hands(1), (x) => glassStopped(x));
    expect(st[FS.warning]).toBeGreaterThan(0);
    st[FS.warning] = 0; w.bodies.hp[0] = w.bodies.maxHp[0];
    put(w, 0, o.x + 14, o.y + 5);
    for (let t = 0; t < T(4); t++) step(w, inputs({}));
    expect(st[FS.warning]).toBeGreaterThan(T(FLAME.firstWarn));
    expect([st[FS.volleys], w.bodies.hp[0]]).toEqual([0, w.bodies.maxHp[0]]);
    // out in the open before it is down, the next waits for it
    st[FS.warning] = 1;
    put(w, 0, o.x - 5, o.y + 5);
    for (let t = 0; t < T(FLAME.firstWarn) - 2; t++) step(w, inputs({}));
    expect(st[FS.volleys]).toBe(0);
    for (let t = 0; t < 5; t++) step(w, inputs({}));
    expect(st[FS.volleys]).toBe(1);
  }, 60000);

  it('the guard out of health sits down, is left alone, and gets up once healed', () => {
    const w = open(1), o = site(w), b = w.bodies, st = w.flame!.state;
    play(w, T(60), hands(1), (x) => flameOn(x) && phase(x) === FLAME_PHASE.cart);
    const [i] = tagged(w, FTAG.guard);
    put(w, 0, o.x + o.pylon, o.y + 5); put(w, i, o.x + o.pylon + 2, o.y + 5);
    b.hp[i] = -5;
    for (let t = 0; t < T(2); t++) step(w, inputs({}));
    expect([b.kind[i], b.hp[i], guardSits(w, i)]).toEqual([KIND.ally, 1, true]);
    const at = b.x[i];
    // fire on him changes nothing; Life does
    const cast = (el: number, s: number): void => { for (let t = 0; t < T(s); t++) step(w, inputs({ 0: { ...(t === 0 ? { press0: el } : {}), ...(t > 1 && t < T(s) - 30 ? { buttons: BTN.force } : {}), aimX: 64 } })); };
    cast(EL.fire, 2);
    for (let t = 0; t < T(1); t++) step(w, inputs({ 0: { aimX: 64, ...(t % 30 < 6 ? { buttons: BTN.force } : {}) } }));
    expect([b.hp[i], b.x[i]]).toEqual([1, at]);
    expect(w.talk!.told[lineId('needLife')]).toBeGreaterThan(0);
    cast(EL.life, 4);
    for (let t = 0; t < T(1); t++) step(w, inputs({}));
    expect(b.hp[i]).toBeGreaterThanOrEqual(b.maxHp[i] * FLAME.mended);
    expect([guardSits(w, i), b.down[i], st[FS.sat]]).toEqual([false, 0, 0]);
  }, 60000);

  it('he calls for the cart to burn only once somebody has it in view, and says so when the wall holds', () => {
    const w = open(1), o = site(w), told = (key: 'cantClose' | 'itHolds'): boolean => w.talk!.told[lineId(key)] > 0;
    play(w, T(60), hands(1), (x) => flameOn(x) && phase(x) === FLAME_PHASE.cart);
    put(w, 0, o.x + o.pylon + 2, o.y + 5);
    for (let t = 0; t < T(30); t++) step(w, inputs({}));
    expect([glassStopped(w), told('cantClose')]).toEqual([true, false]);
    // with nobody coming he has gone ahead to the glass's end
    expect(w.bodies.x[tagged(w, FTAG.guard)[0]] - o.x).toBeLessThan(16);
    put(w, 0, o.x + 12, o.y + 5);
    for (let t = 0; t < T(2); t++) step(w, inputs({}));
    expect(told('cantClose')).toBe(true);
    w.flame!.state[FS.held] = 1; w.flame!.wedge[FW.lit] = 1; w.flame!.wedge[FW.burned] = 0.9999;
    for (let t = 0; t < T(3); t++) step(w, inputs({}));
    expect([phase(w), told('itHolds')]).toEqual([FLAME_PHASE.done, false]);
    for (let t = 0; t < T(5); t++) step(w, inputs({}));
    expect([glassEnd(w), told('itHolds')]).toEqual([FLAME.shut, true]);
  }, 60000);

  it('with everybody back over the bridge the fight leaves the fallen to the battery', () => {
    const w = open(1), o = site(w);
    step(w, inputs({}));
    expect(flameFought(w)).toBe(true);
    put(w, 0, o.x + o.pylon + 60, o.y + 5);
    expect(flameFought(w)).toBe(false);
  });

  it('archers who fall are replaced, until somebody has been across', () => {
    const w = open(1), o = site(w), b = w.bodies;
    play(w, T(60), hands(1), (x) => glassStopped(x));
    const kill = (): void => { for (const i of tagged(w, FTAG.archer)) b.kind[i] = KIND.none; };
    const wait = (): void => { for (let t = 0; t < T(FLAME.relief + 4); t++) { put(w, 0, o.x + 14, o.y + 5); step(w, inputs({})); } };
    kill(); wait();
    expect(tagged(w, FTAG.archer).length).toBe(FLAME.archers.length);
    w.flame!.state[FS.crossed] = 1;
    kill(); wait();
    expect(tagged(w, FTAG.archer)).toEqual([]);
  }, 60000);

  it('restores and replays to the same world, from the glass running to the crossing', () => {
    const w = open(2), hold = inputs({ 0: { moveX: -100 }, 1: { moveX: -90 } });
    play(w, T(60), hands(2), (x) => flameOn(x) && phase(x) === FLAME_PHASE.cart);
    const s = snapshot(w);
    for (let t = 0; t < T(9); t++) step(w, hold);
    const end = hashWorld(w);
    restore(w, s);
    for (let t = 0; t < T(9); t++) step(w, hold);
    expect(hashWorld(w)).toBe(end);
  });
});
