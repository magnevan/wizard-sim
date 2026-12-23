import { describe, expect, it } from 'vitest';
import {
  ARCH, BTN, CHEATS, EL, KEYED_EL, KIND, MAX_SEATS, N_EL, NO_INPUT, RUNES, applyCheat, bindMax, cheatInput, cheatsOf, concMax, createWorld, grantRoute, hashWorld,
  partyOf, runeCap, runeMax, runesOf, sigilWeaponsOnly, step, unlock, type Cheat, type PlayerInput, type World,
} from '../src';

const campaign = (players = 2): World => createWorld(3, players, { room: 'opening' });
/** One step in which seat `s` sends `c`, as a match would run it. */
const send = (w: World, s: number, c: Cheat, input: PlayerInput = NO_INPUT): void => {
  const ins = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
  ins[s] = cheatInput(w, s, input, c);
  step(w, ins);
};

describe('cheats', () => {
  it('sent in an input does what it does applied by hand, for every cheat', () => {
    const off: string[] = [];
    for (const what of CHEATS) {
      const c: Cheat = { do: what, who: 1, arg: 2, x: 3, y: 4 };
      const a = createWorld(5, 2, { room: 'survive' }), b = createWorld(5, 2, { room: 'survive' });
      a.seats.runes.fill(1); b.seats.runes.fill(1);
      // the same aim, so the worlds differ only by how the cheat came
      const sent = cheatInput(a, 0, NO_INPUT, c), x = a.bodies.x[0] + sent.aimX / 32, y = a.bodies.y[0] + sent.aimY / 32;
      step(a, [sent]);
      applyCheat(b, { ...c, x, y });
      step(b, [{ ...NO_INPUT, aimX: sent.aimX, aimY: sent.aimY }]);
      if (hashWorld(a) !== hashWorld(b)) off.push(what);
    }
    expect(off).toEqual([]);
  });

  it('casts nothing and lets go of nothing: held buttons and walking go on under it', () => {
    const w = campaign();
    step(w, [{ ...NO_INPUT, buttons: BTN.use, moveX: 100 }]);
    send(w, 0, { do: 'spawn', arg: 255 }, { ...NO_INPUT, buttons: BTN.use, moveX: 100 });
    expect(w.seats.prevButtons[0]).toBe(BTN.use);
    expect(w.seats.queueLen[0]).toBe(0);
    expect(w.bodies.vx[0]).toBeGreaterThan(0);
  });

  it('a number that means nothing, or an empty seat, does nothing', () => {
    const w = campaign(1), v = campaign(1);
    step(w, [{ ...NO_INPUT, buttons: BTN.cheat | (31 << 8) }, cheatInput(w, 1, NO_INPUT, { do: 'allRunes' })]);
    step(v, [NO_INPUT, NO_INPUT]);
    expect(hashWorld(w)).toBe(hashWorld(v));
  });

  it('spawns where it is told, on the floor', () => {
    const w = createWorld(3, 1, { room: 'sanctum', dummies: false });
    applyCheat(w, { do: 'spawn', arg: ARCH.brute, x: 1e6, y: 0 });
    const i = w.bodies.kind.indexOf(KIND.enemy);
    expect(w.bodies.arch[i]).toBe(ARCH.brute);
    expect(w.bodies.x[i]).toBeLessThan(w.dims.w / 2);
  });

  it('spawns a training dummy that outlives any blow, and Clear takes it but not the room\'s own', () => {
    const w = createWorld(3, 1, { room: 'sanctum' });
    const count = () => w.bodies.kind.filter((k) => k === KIND.dummy).length;
    const own = count();
    applyCheat(w, { do: 'dummy', x: 2, y: 3 });
    expect(count()).toBe(own + 1);
    const i = w.bodies.kind.lastIndexOf(KIND.dummy);
    w.bodies.hp[i] = -1e4;
    step(w, [NO_INPUT]);
    expect([w.bodies.kind[i], w.bodies.hp[i]]).toEqual([KIND.dummy, 1]);
    applyCheat(w, { do: 'clear' });
    expect(count()).toBe(own);
  });

  it('gives a rune to one player, full, and takes it again', () => {
    const w = campaign(), at = 1 * N_EL + EL.fire - 1;
    expect(runeMax(w, 1, EL.fire)).toBe(0);
    send(w, 0, { do: 'give', who: 1, arg: EL.fire });
    expect([runeMax(w, 0, EL.fire), runeMax(w, 1, EL.fire), w.seats.runes[at]]).toEqual([0, 1, 1]);
    send(w, 1, { do: 'take', who: 1, arg: EL.fire });
    send(w, 1, { do: 'take', who: 1, arg: EL.fire });
    expect([runeMax(w, 1, EL.fire), w.seats.runes[at]]).toEqual([0, 0]);
    send(w, 1, { do: 'give', who: 1, arg: EL.fire });
    expect(runeMax(w, 1, EL.fire)).toBe(1); // taking from none is not remembered
  });

  it('gives everyone everything, a player who joins later too, and back to what the level gave', () => {
    const w = campaign(), usual = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((id) => (id <= KEYED_EL ? runesOf(w, 0, id) : 0));
    expect(sigilWeaponsOnly(w, 0)).toBe(true);
    applyCheat(w, { do: 'allRunes' });
    step(w, [NO_INPUT, NO_INPUT, { ...NO_INPUT, buttons: BTN.join }]);
    for (const s of [0, 1, 2]) {
      expect([runeMax(w, s, EL.fire), runeMax(w, s, EL.life), sigilWeaponsOnly(w, s)]).toEqual([RUNES.max.fire, RUNES.max.life, false]);
      expect(w.seats.runes[s * N_EL + EL.fire - 1]).toBe(RUNES.max.fire);
      expect([concMax(w, s), w.seats.conc[s]]).toEqual([100, 100]);
    }
    applyCheat(w, { do: 'usualRunes' });
    expect(usual.map((_, k) => (k + 1 <= KEYED_EL ? runesOf(w, 0, k + 1) : 0))).toEqual(usual);
    expect(cheatsOf(w)).toBeUndefined();
    applyCheat(w, { do: 'noRunes', who: 0 });
    expect([bindMax(w, 0), bindMax(w, 1)]).toEqual([0, usual[EL.sigil - 1]]);
  });

  it('the level still teaches: what it gives comes back when taken, and is not added on top of what a cheat gave', () => {
    const w = campaign();
    grantRoute(w, EL.life, 2);
    applyCheat(w, { do: 'take', who: 0, arg: EL.life });
    applyCheat(w, { do: 'take', who: 0, arg: EL.life });
    applyCheat(w, { do: 'give', arg: EL.fire });
    expect(runeMax(w, 0, EL.life)).toBe(0);
    unlock(w, EL.life, 2); unlock(w, EL.fire, 1);
    expect([runeMax(w, 0, EL.life), runeMax(w, 0, EL.fire)]).toEqual([2, 1]);
  });

  it("someone driving a defence: the cheat is about their own runes, for when they step away", () => {
    const w = createWorld(3, 1, { room: 'battery' }), b = w.battery!;
    const own = runeMax(w, 0, EL.life);
    b.drive[0] = 0;
    applyCheat(w, { do: 'give', who: 0, arg: EL.water }); applyCheat(w, { do: 'take', who: 0, arg: EL.life });
    expect([b.drive[0], runeMax(w, 0, EL.water), runeMax(w, 0, EL.fire)]).toEqual([0, 0, RUNES.max.fire]);
    b.drive[0] = -1;
    expect([runeMax(w, 0, EL.water), runeMax(w, 0, EL.life)]).toEqual([1, own - 1]);
  });

  it('infinite runes and god mode hold for whoever they are for', () => {
    const w = createWorld(3, 2, { room: 'sanctum', dummies: false });
    send(w, 1, { do: 'infinite', who: 1 }); send(w, 1, { do: 'god', who: 0 });
    w.seats.runes.fill(0); w.bodies.hp[0] = w.bodies.hp[1] = 5;
    step(w, []);
    expect([w.seats.runes[EL.fire - 1] < 1, w.seats.runes[N_EL + EL.fire - 1]]).toEqual([true, RUNES.max.fire]);
    expect([w.bodies.hp[0], w.bodies.hp[1] < 10]).toEqual([w.bodies.maxHp[0], true]);
    send(w, 0, { do: 'mortal' });
    w.bodies.hp[0] = 5; step(w, []);
    expect(w.bodies.hp[0]).toBeLessThan(10);
  });

  it('go on to the next room, and through a new Survive run, but never into a save', () => {
    const w = campaign();
    applyCheat(w, { do: 'give', arg: EL.earth }); applyCheat(w, { do: 'noRunes', who: 1 }); applyCheat(w, { do: 'god' });
    expect(partyOf(w)!.pools).not.toHaveProperty('earth');
    const next = createWorld(3, 2, { room: 'infirmary', party: partyOf(w), cheats: cheatsOf(w) });
    expect(cheatsOf(next)).toEqual(cheatsOf(w));
    expect([next.seats.runes[EL.earth - 1], bindMax(next, 1)]).toEqual([1, 0]);
    const s = createWorld(3, 1, { room: 'survive' });
    applyCheat(s, { do: 'allRunes' }); applyCheat(s, { do: 'newRun' });
    expect([runeMax(s, 0, EL.fire), s.seats.runes[EL.fire - 1]]).toEqual([runeCap(s, 0, EL.fire), RUNES.max.fire]);
  });
});
