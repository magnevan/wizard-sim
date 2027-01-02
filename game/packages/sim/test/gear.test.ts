import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AI, ARCH, BTN, CAMP_PRESS, EL, GUARD, NO_INPUT, N_EL, OFF_HAND, PHASE, SAY_SWAP, chainAt, createWorld, loadoutOf, packGear, quantize, sayGear, spawnEnemy, step, unpackGear, type Loadout, type PlayerInput, type World } from '../src';
import { FRONT, LOADOUT } from '../src/config';
import { compile } from '../src/compile';

const ON = { arms: 1, swing: 1, back: 4, mend: 4, any: 2, infuse: 0.25, step: 2.5, leapBack: 3, chain: 1, pays: 0.5, gear: 3 }, OFF = { ...FRONT };
beforeEach(() => void Object.assign(FRONT, ON));
afterEach(() => void Object.assign(FRONT, OFF));

function run(w: World, n: number, input: Partial<PlayerInput> = {}) {
  const events = [];
  for (let t = 0; t < n; t++) { step(w, [quantize({ ...NO_INPUT, aimX: 64, ...input }), NO_INPUT, NO_INPUT, NO_INPUT]); events.push(...w.events); }
  return events;
}
const say = ([kind, n, word]: readonly [number, number, number?]): Partial<PlayerInput> => ({ press0: kind, press1: n + 1, ...(word === undefined ? {} : { aimX: word }) });
/** The empty field of the fights room, with these in hand. */
function carrying(l: Partial<Loadout> = {}, runes: readonly number[] = []) {
  const w = createWorld(3, 1, { room: 'challenge' });
  run(w, 2); run(w, 1, say(sayGear({ arm: EL.fire, other: EL.earth, off: OFF_HAND.none, ...l }))); run(w, 2);
  for (const r of runes) w.seats.weaponEls[r - 1] = 1;
  w.seats.runes.fill(4, 0, N_EL);
  return w;
}
function foe(w: World, arch: number, dx: number, dy = 0, hp = 900) { const i = spawnEnemy(w, arch, w.bodies.x[0] + dx, w.bodies.y[0] + dy); w.bodies.hp[i] = w.bodies.maxHp[i] = hp; return i; }
/** Keeps everybody where they are and harmless. */
function hold(w: World, ids: number[], n: number, input: Partial<PlayerInput> = {}) {
  const at = ids.map((i) => [w.bodies.x[i], w.bodies.y[i]]), events = [];
  for (let t = 0; t < n; t++) { ids.forEach((i, k) => { [w.bodies.x[i], w.bodies.y[i]] = at[k]; w.bodies.kx[i] = w.bodies.ky[i] = 0; w.bodies.stun[i] = 5; }); events.push(...run(w, 1, input)); }
  return events;
}
/** `n` taps, each as soon as the last is over. */
function swings(w: World, ids: number[], n: number, aim: Partial<PlayerInput> = {}) {
  const events = [];
  for (let k = 0; k < n; k++) {
    events.push(...hold(w, ids, 2, { ...aim, buttons: BTN.force }));
    for (let t = 0; t < 200; t++) { events.push(...hold(w, ids, 1, aim)); if (w.seats.phase[0] === PHASE.idle && !w.seats.blowT[0] && !w.seats.handT[0]) break; }
  }
  return events;
}

describe('what you carry', () => {
  it('packs and unpacks a choice, and gives two different weapons whatever the number', () => {
    const l = { arm: EL.ice, other: EL.lightning, off: OFF_HAND.hourglass };
    expect(unpackGear(packGear(l))).toEqual(l);
    for (let n = 1; n < 1024; n++) { const u = unpackGear(n); expect(u.arm).not.toBe(u.other); }
  });
  it('puts the choice in hand before a fight, as plain steel, and swaps with one say', () => {
    const w = carrying({ arm: EL.cold, other: EL.lightning, off: OFF_HAND.prism }, [EL.fire]);
    expect([w.seats.weapon[0], w.seats.guard[0], loadoutOf(w, 0).other]).toEqual([EL.cold, GUARD.prism, EL.lightning]);
    run(w, 1, say(SAY_SWAP)); run(w, 20);
    expect(w.seats.weapon[0]).toBe(EL.lightning);
    expect(w.seats.weaponEls.subarray(0, N_EL).every((c) => !c)).toBe(true);
    run(w, 1, say(SAY_SWAP)); run(w, 20);
    expect(w.seats.weapon[0]).toBe(EL.cold);
  });
  it('swaps at the camp key too, and not before the last swing has rested', () => {
    const w = carrying({ arm: EL.earth, other: EL.fire }), i = foe(w, ARCH.brute, 1.6);
    hold(w, [i], 2, { buttons: BTN.force });
    for (let t = 0; t < 200 && w.seats.phase[0] !== PHASE.recover; t++) hold(w, [i], 1);
    const rest = w.seats.timer[0]; expect(rest).toBeGreaterThan(20);
    run(w, 1, { press0: CAMP_PRESS, press1: 0 });
    expect(w.seats.weapon[0]).toBe(EL.fire); expect(w.seats.timer[0]).toBeGreaterThanOrEqual(rest - 2);
  });
  it('turns the spear once for a Sweep, no faster than another weapon\'s', () => {
    const sweeps = (arm: number): number => {
      const w = carrying({ arm }), i = foe(w, ARCH.brute, 1.6); let n = 0;
      for (let t = 0; t < 300; t++) n += hold(w, [i], 1, { buttons: t % 2 ? BTN.area : 0 }).filter((e) => e.kind === 'move' && e.text === 'sweep').length;
      return n;
    };
    const spear = sweeps(EL.cold); expect(spear).toBeGreaterThan(1); expect(spear).toBeLessThanOrEqual(sweeps(EL.fire) + 2);
  });
  it('leaves the aim alone as it is said', () => {
    const w = carrying(); run(w, 3, { aimX: 100, aimY: 50 });
    run(w, 1, say(SAY_SWAP)); const word = sayGear({ arm: EL.ice, other: EL.fire, off: 1 })[2];
    step(w, [{ ...NO_INPUT, press0: CAMP_PRESS, press1: 2, aimX: word }, NO_INPUT, NO_INPUT, NO_INPUT]);
    expect(w.seats.aimX[0]).toBeCloseTo(2);
  });
  it('infuses the one in hand with any runes, and conjures no other weapon or shield', () => {
    const w = carrying({ arm: EL.earth });
    run(w, 1, { press0: EL.sigil, press1: EL.fire }); run(w, 2, { buttons: BTN.weapon }); run(w, 45);
    expect(w.seats.weapon[0]).toBe(EL.earth); expect(w.seats.weaponEls[EL.fire - 1]).toBe(1);
    expect(compile(['shield', 'earth'], 'conjure').shape).toBe('none');
    expect(compile(['sigil', 'life'], 'conjure').shape).toBe('none');
  });
});

describe('the weapons', () => {
  it('ends the third swing in a burst for whoever stands beside, and spends a share of each rune', () => {
    const w = carrying({}, [EL.fire]), a = foe(w, ARCH.brute, 1.6), by = foe(w, ARCH.brute, 1.9, 2.1);
    hold(w, [a, by], 1); const had = w.seats.runes[EL.fire - 1];
    hold(w, [a, by], 2, { buttons: BTN.force }); let least = had; for (let n = 0; n < 20; n++) { hold(w, [a, by], 1); least = Math.min(least, w.seats.runes[EL.fire - 1]); }
    expect(had - least).toBeGreaterThan(0.15); expect(had - least).toBeLessThanOrEqual(0.25);
    hold(w, [a, by], 20); swings(w, [a, by], 1); expect(w.bodies.hp[by]).toBe(900);
    swings(w, [a, by], 1); expect(w.bodies.hp[by]).toBeLessThan(900);
  });
  it('makes the sword\'s next swing the heavy one after a Blink next to an enemy, and gives most of the Blink back', () => {
    const w = carrying(), i = foe(w, ARCH.brute, 7.5);
    run(w, 1, { press0: EL.shield, aimX: 180 }); hold(w, [i], 2, { buttons: BTN.force, aimX: 180 });
    hold(w, [i], 1, { aimX: 180 });
    expect(Math.abs(w.bodies.x[i] - w.bodies.x[0])).toBeLessThan(4);
    const conc = w.seats.conc[0]; for (let t = 0; t < 40 && w.seats.phase[0] !== PHASE.idle; t++) hold(w, [i], 1, { aimX: 64 });
    hold(w, [i], 2, { buttons: BTN.force }); expect(chainAt(w, 0)).toBe(2); hold(w, [i], 40);
    expect(w.bodies.hp[i]).toBeLessThan(900); expect(w.seats.conc[0]).toBeGreaterThan(conc + 20);
  });
  it('breaks off a brute\'s slam with the maul\'s steel, and throws everybody round down with its third, the same brute once in a while', () => {
    const w = carrying({ arm: EL.earth, other: EL.fire }), i = foe(w, ARCH.brute, 1.5), back = foe(w, ARCH.swarmer, -1.5);
    w.bodies.ai[i] = AI.windup; w.bodies.aiT[i] = 0;
    swings(w, [i, back], 1); expect(w.bodies.ai[i]).not.toBe(AI.windup); expect(w.bodies.down[back]).toBe(0);
    w.gear!.slam[i] = 0;
    swings(w, [i, back], 2); expect(w.bodies.down[back]).toBeGreaterThan(0);
    w.bodies.down[i] = 0; w.bodies.down[back] = 0; swings(w, [i, back], 1);
    expect(w.bodies.down[i]).toBe(0);
  });
  it('stabs through a line from behind a raised shield', () => {
    const w = carrying({ arm: EL.cold, off: OFF_HAND.bulwark }), a = foe(w, ARCH.swarmer, 1.3), b = foe(w, ARCH.swarmer, 2.4), side = foe(w, ARCH.swarmer, 0, 1.5);
    hold(w, [a, b, side], 10, { buttons: BTN.self }); hold(w, [a, b, side], 2, { buttons: BTN.self | BTN.force }); hold(w, [a, b, side], 30, { buttons: BTN.self });
    expect(w.seats.guardT[0]).toBeGreaterThan(0);
    expect([a, b, side].map((i) => w.bodies.hp[i] < 900)).toEqual([true, true, false]);
  });
  it('leaps on with the whip\'s third, steel or not', () => {
    for (const runes of [[], [EL.fire]]) {
      const w = carrying({ arm: EL.lightning }, runes), a = foe(w, ARCH.brute, 2), far = foe(w, ARCH.brute, 4.5, 2.5);
      swings(w, [a, far], 2); expect(w.bodies.hp[far]).toBe(900);
      swings(w, [a, far], 1); expect(w.bodies.hp[far]).toBeLessThan(900);
    }
  });
  it('shoots over the front rank, harder each time, until you take a step or pick another', () => {
    const w = carrying({ arm: EL.ice }, [EL.fire]), front = foe(w, ARCH.brute, 2), t = foe(w, ARCH.brute, 8), aim = { aimX: 256 }, lost: number[] = [];
    const shot = (): void => { w.seats.runes.fill(4, 0, N_EL); w.bodies.burn[t] = 0; const had = w.bodies.hp[t]; swings(w, [front, t], 1, aim); lost.push(had - w.bodies.hp[t]); w.bodies.hp[t] = 900; };
    shot(); shot(); shot(); shot();
    expect(w.bodies.hp[front]).toBe(900);
    expect(lost[1]).toBeGreaterThan(lost[0]); expect(lost[2]).toBeGreaterThan(lost[1]); expect(lost[3]).toBeGreaterThan(lost[1]);
    hold(w, [front, t], 2, { ...aim, moveY: 127 }); shot(); expect(lost[4]).toBeLessThan(lost[1]);
  });
});

describe('the off hand', () => {
  it('stops spells with the Prism, which pays in Concentration, and lets arrows and blows by', async () => {
    const { guardBeam, guardMelee } = await import('../src/guards');
    const w = carrying({ off: OFF_HAND.prism }), i = foe(w, ARCH.brute, 1.5), els = new Uint8Array(N_EL); els[EL.arcane - 1] = 1;
    run(w, 10, { buttons: BTN.self }); const conc = w.seats.conc[0];
    expect(guardBeam(w, 0, i, els, 0, 2, -1, 0, true)).toBe(0);
    expect(w.seats.conc[0]).toBeLessThan(conc); expect(w.seats.guardCharge[0]).toBeGreaterThan(0);
    expect(guardMelee(w, 0, i, 20, -1, 0)).toBe(1);
  });
  it('gives runes back faster for standing still, in a fight alone, for as long as Concentration lasts', () => {
    const gained = (buttons: number, fights: boolean): number[] => {
      const w = carrying({ off: OFF_HAND.hourglass }); w.seats.runes.fill(0, 0, N_EL);
      if (fights) w.seats.fought[0] = w.clock[0] + 1;
      const x = w.bodies.x[0], conc = w.seats.conc[0]; run(w, 120, { buttons, moveX: 127 });
      return [w.seats.runes.subarray(0, N_EL).reduce((a, c) => a + c, 0), w.bodies.x[0] - x, conc - w.seats.conc[0]];
    };
    const plain = gained(0, true), still = gained(BTN.self, true), before = gained(BTN.self, false);
    expect(still[0] / plain[0]).toBeCloseTo(LOADOUT.glassGives, 1); expect(still[1]).toBeLessThan(0.3); expect(still[2]).toBeCloseTo(24, 0);
    expect(before[1]).toBeGreaterThan(3);
  });
});
