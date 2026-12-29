// The quarry's hammer (quarry.ts): its beat, what it does to whoever is under it, the fight round it, and Earth, with real inputs.
import { describe, expect, it } from 'vitest';
import { ARCH, BTN, EL, FL, FLOE_PHASE, KIND, MAX_SEATS, N_EL, QS, QUARRY, QUARRY_PHASE, T, atEarthWell, bySlab, createWorld, hammerLift, hammerStopped, hashWorld, liftAt, markerOf, freeRoad, quarryPhase, restore, roadShut, runeMax, snapshot, spawnEnemy, step, type World } from '../src';
import { aimAt, begin, casting, hands, inputs, put } from './ice-play';
import { aliveFoes, atMouth, clearQuarry, fromSlab, mendInput, s, toBlow } from './quarry-play';

const idle = (w: World, secs: number, each?: () => void): void => { for (let t = 0; t < T(secs); t++) { step(w, inputs({})); each?.(); } };
const at = (w: World, i: number, x: number, y: number): void => put(w, i, ...bySlab(w, [x, y]));
const sweep = (w: World): void => { for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) w.bodies.kind[i] = KIND.none; };
const untilBlow = (w: World, each?: () => void): void => { const n = s(w, 'blows'); for (let t = 0; t < T(6) && s(w, 'blows') === n; t++) { step(w, inputs({})); each?.(); } };
/** Past the first blow, nobody on the floor but `n` wizards far from the slab; the second lot stays away. */
function pounding(n = 1): World {
  const w = atMouth(n);
  for (let i = 0; i < n; i++) at(w, i, 11 + i, 12);
  untilBlow(w); sweep(w);
  w.quarry!.state[QS.second] = 1; w.quarry!.state[QS.phase] = QUARRY_PHASE.fight;
  spawnEnemy(w, ARCH.swarmer, ...bySlab(w, [-20, -16]), {}); // (tagged below: somebody is always left)
  for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) { w.quarry!.tag[i] = 1; }
  return w;
}
const brute = (w: World, x: number, y: number): number => spawnEnemy(w, ARCH.brute, ...bySlab(w, [x, y]), {});

describe('the quarry\'s hammer', () => {
  it('rises for 1.5 s and comes down every 3.2 s, the same in every world', () => {
    expect(liftAt(0)).toBe(0);
    expect(liftAt(T(QUARRY.beat - QUARRY.falls))).toBe(1);
    expect(liftAt(T(QUARRY.beat - QUARRY.falls - QUARRY.rises))).toBe(0);
    const w = pounding(), blows: number[] = [];
    let n = s(w, 'blows');
    idle(w, 10, () => { if (s(w, 'blows') > n) { n = s(w, 'blows'); blows.push(w.clock[0]); } });
    expect(blows.length).toBe(3);
    expect(blows[1] - blows[0]).toBe(T(QUARRY.beat));
    expect(blows[2] - blows[1]).toBe(T(QUARRY.beat));
  });

  it('waits, head down, until somebody steps on the floor, and its first blow shatters the iced goblin and nobody else', () => {
    const w = atMouth(), b = w.bodies;
    idle(w, 4);
    const iced = [...b.frozen.keys()].find((i) => i >= MAX_SEATS && b.frozen[i] > 0)!;
    expect(quarryPhase(w)).toBe(QUARRY_PHASE.met);
    expect(hammerLift(w)).toBe(0);
    expect(Math.hypot(...fromSlab(w, iced))).toBeLessThan(QUARRY.slab);
    const were = aliveFoes(w);
    at(w, 0, 8, 12);
    untilBlow(w);
    expect(s(w, 'seen') / T(1)).toBeLessThan(3);
    expect(b.hp[iced]).toBeLessThanOrEqual(0);
    expect(aliveFoes(w)).toBe(were - 1);
    expect(quarryPhase(w)).toBe(QUARRY_PHASE.fight);
  });

  it('kills a frozen brute outright and wounds one who isn\'t', () => {
    for (const iced of [true, false]) {
      const w = pounding(), i = brute(w, 1.8, 1.2), hp = w.bodies.hp[i];
      while (toBlow(w) > 0.1) { step(w, inputs({})); [w.bodies.x[i], w.bodies.y[i]] = bySlab(w, [1.8, 1.2]); if (iced) w.bodies.frozen[i] = T(1); }
      untilBlow(w);
      if (iced) expect(w.bodies.hp[i]).toBeLessThanOrEqual(0);
      else { expect(hp - w.bodies.hp[i]).toBeGreaterThan(80); expect(w.bodies.hp[i]).toBeGreaterThan(hp / 2); }
    }
  });

  it('comes round before a brute frozen by one placed Water and one placed Cold has thawed', () => {
    const w = pounding(), b = w.bodies, i = brute(w, 2, 0);
    const h = hands(), still = (): void => { [b.x[i], b.y[i]] = bySlab(w, [2, 0]); b.kx[i] = b.ky[i] = 0; at(w, 0, 4.4, 7); w.quarry!.state[QS.beat] = 2; };
    for (const el of [EL.water, EL.cold]) {
      begin(h, el, BTN.area, 24);
      for (let t = 0; t < T(2) && !b.frozen[i]; t++) { step(w, inputs({ 0: { ...aimAt(w, 0, b.x[i], b.y[i]), ...casting(h) } })); still(); }
    }
    // the worst moment: it had only just come down as he froze
    const hp = b.hp[i];
    expect(b.frozen[i]).toBeGreaterThan(0); expect(hp).toBeGreaterThan(200);
    untilBlow(w);
    expect(b.hp[i]).toBeLessThanOrEqual(0);
  });

  it('hurts a wizard badly on the slab but never kills one in full health, and floors both sides round it', () => {
    const w = pounding(3), b = w.bodies, i = brute(w, -5, 4);
    const hold = (): void => { at(w, 0, 1.9, 0); at(w, 1, 4.6, 3); at(w, 2, 8, 6); [b.x[i], b.y[i]] = bySlab(w, [-5, 4]); };
    while (toBlow(w) > 0.02) { step(w, inputs({})); hold(); }
    const hp = [...b.hp];
    untilBlow(w);
    expect(hp[0] - b.hp[0]).toBeGreaterThan(45); expect(b.downed[0]).toBe(0); expect(b.hp[0]).toBeGreaterThan(0);
    expect(b.hp[1]).toBe(hp[1]); expect(b.down[1]).toBeGreaterThan(0);
    expect(b.down[i]).toBeGreaterThan(0);
    expect(b.down[2]).toBe(0);
  });

  it('hurts one under Bulldoze as much, and floors them not at all', () => {
    const w = pounding(2), b = w.bodies;
    const hold = (): void => { at(w, 0, 1.9, 0); at(w, 1, -1.9, 0); };
    while (toBlow(w) > 0.02) { step(w, inputs({})); hold(); }
    w.seats.aura[0] = 6000; w.seats.auraBy[0] = 0; w.seats.auraEls[0 * N_EL + EL.earth - 1] = 1;
    const hp = [...b.hp];
    untilBlow(w);
    expect(hp[0] - b.hp[0]).toBeGreaterThan(45); expect(b.down[0]).toBe(0); expect(b.down[1]).toBeGreaterThan(0);
  });

  it('spares a frozen wizard in full health too', () => {
    const w = pounding(), b = w.bodies;
    while (toBlow(w) > 0.02) { step(w, inputs({})); at(w, 0, 1.9, 0); b.frozen[0] = T(1); }
    untilBlow(w);
    expect(b.hp[0]).toBeGreaterThan(0); expect(b.downed[0]).toBe(0); expect(b.hp[0]).toBeLessThan(60);
  });

  it('never lets anybody stand inside its head while it is low', () => {
    const w = pounding(), b = w.bodies;
    at(w, 0, 0.2, 0);
    let worst = 9;
    idle(w, 1);
    idle(w, 8, () => { if (hammerLift(w) < QUARRY.low / 2) worst = Math.min(worst, Math.hypot(...fromSlab(w, 0))); });
    expect(worst).toBeGreaterThan(QUARRY.head);
    expect(b.hp[0]).toBeGreaterThan(0);
  });

  it('sleeps while the cliff road is still iced up', () => {
    const w = createWorld(5, 1, { room: 'opening', checkpoint: 'lighthouse' });
    at(w, 0, 15, 14);
    idle(w, 3);
    expect(quarryPhase(w)).toBe(QUARRY_PHASE.asleep);
    expect(aliveFoes(w)).toBe(0);
  });
});

describe('mending the Earth well', () => {
  /** `n` wizards at the well, nobody left to fight. */
  const atWell = (n = 1): World => {
    const w = pounding(n), { x, y } = markerOf(w.def, 'earth-well')!;
    sweep(w); step(w, inputs({}));
    for (let i = 0; i < n; i++) put(w, i, x - i * 1.3, y + 3.6);
    return w;
  };

  it('takes X held between two blows, and a blow throws whoever holds it off', () => {
    const w = atWell();
    expect(quarryPhase(w)).toBe(QUARRY_PHASE.clear);
    expect(atEarthWell(w, 0)).toBe(true);
    // begun too late in the beat
    while (toBlow(w) > QUARRY.hold / 2) step(w, inputs({}));
    while (toBlow(w) > 0.05) step(w, inputs({ 0: { buttons: BTN.use } }));
    expect(s(w, 'hold')).toBeGreaterThan(20);
    untilBlow(w);
    expect(w.bodies.down[0]).toBeGreaterThan(0); expect(s(w, 'hold')).toBe(0); expect(hammerStopped(w)).toBe(false);
    // held on, it works in the next one
    const n = s(w, 'blows');
    for (let t = 0; t < T(4) && !hammerStopped(w); t++) step(w, inputs({ 0: mendInput(w, 0) }));
    expect(hammerStopped(w)).toBe(true); expect(s(w, 'blows')).toBe(n);
    idle(w, 5);
    expect(s(w, 'blows')).toBe(n);
    expect(hammerLift(w)).toBe(1);
  });

  it('gives Earth to everybody, also to who is down, once', () => {
    const w = atWell(3), b = w.bodies;
    expect([0, 1, 2].map((i) => runeMax(w, i, EL.earth))).toEqual([0, 0, 0]);
    b.hp[2] = -20; b.downed[2] = 1;
    at(w, 1, 11, 12);
    for (let t = 0; t < T(9) && !hammerStopped(w); t++) step(w, inputs({ 0: mendInput(w, 0) }));
    let told = 0;
    idle(w, 4, () => { told += w.events.filter((e) => e.text === 'earth').length; });
    expect(told).toBe(1);
    expect([0, 1, 2].map((i) => runeMax(w, i, EL.earth))).toEqual([1, 1, 1]);
    expect(b.downed[2]).toBe(0);
  });
});

describe('the fight on the quarry floor', () => {
  it('starts over from the haul road when everybody is down', () => {
    const w = atMouth(2), b = w.bodies;
    at(w, 0, 8, 12); at(w, 1, 9, 12);
    untilBlow(w);
    expect(quarryPhase(w)).toBe(QUARRY_PHASE.fight);
    for (const i of [0, 1]) { b.hp[i] = -20; b.downed[i] = 1; }
    let back = false;
    for (let t = 0; t < T(12) && !back; t++) { step(w, inputs({})); back = quarryPhase(w) === QUARRY_PHASE.met; }
    expect(back).toBe(true);
    expect([b.downed[0], b.downed[1]]).toEqual([0, 0]);
    expect(b.hp[0]).toBeGreaterThan(50);
  });

  it('begins, hammer and all, as soon as somebody hurts one of them from outside the floor', () => {
    const w = atMouth(), b = w.bodies;
    idle(w, 1);
    expect(quarryPhase(w)).toBe(QUARRY_PHASE.met); expect(s(w, 'seen')).toBe(0);
    const i = [...b.kind.keys()].find((k) => k >= MAX_SEATS && b.arch[k] === ARCH.brute && w.quarry!.tag[k])!;
    b.lastHit[i] = 5; step(w, inputs({}));
    expect(quarryPhase(w)).toBe(QUARRY_PHASE.fight); expect(s(w, 'seen')).toBeGreaterThan(0);
  });

  // (two of these scripts go round and round the last brute on half the seeds, and did before the source moved: 7 isn't one)
  it('is won by one, two and four scripted wizards with Water, Cold and Lightning', () => {
    for (const [n, how] of [[1, 'hammer'], [2, 'hammer'], [4, 'hammer']] as const) {
      const told = clearQuarry(n, how, 7, 100);
      expect(told.seconds, `${n}`).toBeGreaterThan(20); expect(told.retries, `${n}`).toBe(0);
    }
  }, 60000);

  it('sleeps behind the iced road, and waits for you once the harbor\'s last fight has opened it', () => {
    const w = createWorld(5, 1, { room: 'opening', checkpoint: 'floes' });
    at(w, 0, 15.5, 16.4); idle(w, 0.2);
    expect(quarryPhase(w)).toBe(QUARRY_PHASE.asleep);
    w.floes!.state[FL.phase] = FLOE_PHASE.won; freeRoad(w); // (what winning it does)
    idle(w, 6);
    expect(roadShut(w)).toBe(false);
    at(w, 0, 15.5, 16.4); idle(w, 0.2);
    expect(quarryPhase(w)).toBe(QUARRY_PHASE.met);
  });

  it('comes out the same from a snapshot', () => {
    const w = atMouth(2), run = (v: World): string => { for (let t = 0; t < 400; t++) step(v, inputs({ 0: { moveY: -90, moveX: -40 }, 1: { moveX: -90 } })); return String(hashWorld(v)); };
    idle(w, 1);
    const snap = snapshot(w), one = run(w);
    restore(w, snap);
    expect(run(w)).toBe(one);
  });
});
