import { describe, expect, it } from 'vitest';
import { ARCH, ARMS, BTN, EL, EV, KIND, NO_INPUT, T, createWorld, devConjure, quantize, spawnEnemy, step, type SimEvent, type World } from '../src/index';

/** A wizard at the origin with the weapon of `el` in hand, facing east. */
function armed(el: number): World {
  const w = createWorld(3, 1, { room: 'sanctum', dummies: false });
  w.bodies.x[0] = w.bodies.y[0] = 0;
  devConjure(w, 0, el);
  return w;
}
/** Holds `buttons` for `held` ticks, runs on till the blow is over, and gives back what happened. */
function press(w: World, buttons: number, held = 2): SimEvent[] {
  const out: SimEvent[] = [], aim = { aimX: 100, aimY: 0 };
  for (let k = 0; k < held + T(1.5); k++) { step(w, [quantize({ ...NO_INPUT, ...aim, buttons: k < held ? buttons : 0 })]); out.push(...w.events); }
  return out;
}
const foe = (w: World, x: number, y = 0) => spawnEnemy(w, ARCH.straw, x, y, { hp: 999 });
const swing = (ev: SimEvent[], text: string) => ev.find((e) => e.kind === 'move' && e.text === text);

describe('a blow that misses', () => {
  it('says it met nobody, and one that lands says how many', () => {
    const w = armed(EL.sigil);
    expect(swing(press(w, BTN.force), 'strike')!.met).toBe(0);
    foe(w, 1.4);
    expect(swing(press(w, BTN.force), 'strike')!.met).toBe(1);
  });

  it('costs the plain blade nothing, whichever swing it was; one that lands does', () => {
    const w = armed(EL.sigil), uses = () => w.seats.weaponUses[0], full = uses();
    press(w, BTN.force); press(w, BTN.force, T(0.6)); press(w, BTN.area);
    expect(uses()).toBe(full);
    foe(w, 1.4);
    press(w, BTN.force);
    expect(uses()).toBe(full - 1);
  });

  it('costs the plain blade its Sweep once it has met somebody', () => {
    const w = armed(EL.sigil), full = w.seats.weaponUses[0];
    foe(w, -1.4);
    press(w, BTN.area);
    expect(w.seats.weaponUses[0]).toBe(full - 2);
  });

  it('still costs a weapon of an element its use', () => {
    const w = armed(EL.fire), full = w.seats.weaponUses[0];
    press(w, BTN.force);
    expect(w.seats.weaponUses[0]).toBe(full - 1);
  });
});

it('a blow that meets a body and does it no harm is noted where it landed', () => {
  const w = armed(EL.sigil), i = foe(w, 1.4);
  w.mode = { ...w.mode, struck: () => 'skip' };
  const ev = press(w, BTN.force), knock = ev.find((e) => e.ev === EV.knock);
  expect(w.bodies.kind[i]).toBe(KIND.enemy);
  expect(knock).toMatchObject({ who: i, src: 0 });
  expect(swing(ev, 'strike')!.met).toBe(1);
  expect(ev.some((e) => e.kind === 'hit')).toBe(false);
});

describe('a swing hits what the blade passes over', () => {
  /** A foe `deg` degrees off the aim, 1.6 u away. */
  const beside = (w: World, deg: number) => foe(w, 1.6 * Math.cos(deg * Math.PI / 180), 1.6 * Math.sin(deg * Math.PI / 180));
  const hurt = (w: World, i: number) => w.bodies.hp[i] < 999;

  it('takes an enemy well off the aim, on either side, and none behind', () => {
    for (const el of [EL.sigil, EL.fire]) for (const [deg, yes] of [[75, true], [-75, true], [130, false]] as const) {
      const w = armed(el), i = beside(w, deg);
      press(w, BTN.force);
      expect(hurt(w, i), `${el} at ${deg}`).toBe(yes);
    }
  });

  it('takes one that way, the nearest the aim', () => {
    const w = armed(EL.sigil), far = beside(w, -70), near = beside(w, 55);
    press(w, BTN.force);
    expect([hurt(w, near), hurt(w, far)]).toEqual([true, false]);
  });

  it('leaves the rest alone when the aim itself finds an enemy', () => {
    const w = armed(EL.sigil), on = beside(w, 0), off = beside(w, 60);
    press(w, BTN.force);
    expect([hurt(w, on), hurt(w, off)]).toEqual([true, false]);
  });

  it('never takes a friend off the aim', () => {
    const w = armed(EL.sigil), i = beside(w, 60);
    w.bodies.team[i] = w.bodies.team[0];
    press(w, BTN.force);
    expect(hurt(w, i)).toBe(false);
    expect(ARMS.swingHalf.blade! * 360).toBeGreaterThan(60);
  });
});
