import { describe, expect, it } from 'vitest';
import { BTN, CAMP_PRESS, elementId } from '@wizard-sim/sim';
import { PAD, PadSeats, padStep, type PadState } from '../src/gamepad';

const pad = (pressed: number[] = [], axes: number[] = [0, 0, 0, 0]): PadState => {
  const buttons: boolean[] = [];
  for (const b of pressed) buttons[b] = true;
  return { buttons, axes };
};

describe('padStep', () => {
  it('maps face buttons to the first element row, and LB to the second', () => {
    const mem = { prev: pad(), aimX: 3, aimY: 0 };
    expect(padStep(mem, pad([PAD.A])).press0).toBe(elementId('water'));
    padStep(mem, pad());
    expect(padStep(mem, pad([PAD.LB, PAD.X])).press0).toBe(elementId('sigil'));
    padStep(mem, pad());
    expect(padStep(mem, pad([PAD.LB, PAD.RB])).press0).toBe(elementId('earth'));
  });

  it('asks for a camp with the right stick pressed, once a press', () => {
    const mem = { prev: pad(), aimX: 3, aimY: 0 };
    expect(padStep(mem, pad([11])).press0).toBe(CAMP_PRESS);
    expect(padStep(mem, pad([11])).press0).toBe(0);
  });

  it('holds RT as Force, LB + RT as Weapon, LT as Area', () => {
    const mem = { prev: pad(), aimX: 3, aimY: 0 };
    expect(padStep(mem, pad([PAD.RT])).buttons & BTN.force).toBeTruthy();
    expect(padStep(mem, pad([PAD.LB, PAD.RT])).buttons & BTN.weapon).toBeTruthy();
    expect(padStep(mem, pad([PAD.LT])).buttons & BTN.area).toBeTruthy();
  });

  it('goes on with the cast LT began, whatever LB does, until LT comes up', () => {
    const mem = { prev: pad(), aimX: 3, aimY: 0 }, both = BTN.world | BTN.area, lt = (...b: number[]) => padStep(mem, pad(b)).buttons & both;
    expect([lt(PAD.LB, PAD.LT), lt(PAD.LT), lt(), lt(PAD.LT), lt(PAD.LB, PAD.LT), lt(PAD.LB), lt(PAD.LB, PAD.LT)]).toEqual([BTN.world, BTN.world, 0, BTN.area, BTN.area, 0, BTN.world]);
  });

  it('keeps the last aim when the right stick is centred', () => {
    const mem = { prev: pad(), aimX: 3, aimY: 0 };
    const a = padStep(mem, pad([], [0, 0, 0, 1]));
    const b = padStep(mem, pad([], [0, 0, 0, 0]));
    expect(a.aimY).toBeGreaterThan(0);
    expect(b.aimY).toBe(a.aimY);
  });
});

describe('PadSeats', () => {
  it('a pad that presses a button takes the next free seat and sends join once', () => {
    let state: PadState | null = pad([PAD.A]);
    const seats = new PadSeats((i) => (i === 0 ? state : null));
    seats.poll((s) => s === 0);
    expect(seats.has(1)).toBe(true);
    const first = seats.sample(1)!;
    expect(first.buttons & BTN.join).toBeTruthy();
    expect(first.press0).toBe(0); // the joining press doesn't also queue Water
    state = pad();
    expect(seats.sample(1)!.buttons & BTN.join).toBe(0);
  });

  it('Start (the menu button) never seats a pad, and a press made in the menu does not join on closing it', () => {
    let state: PadState | null = pad([PAD.START]);
    const seats = new PadSeats((i) => (i === 0 ? state : null));
    seats.poll(() => false);
    expect(seats.has(1)).toBe(false);
    // A held to pick Resume: the menu closes (main.ts calls resync), the button is still down
    state = pad([PAD.A]);
    seats.resync();
    seats.poll(() => false);
    expect(seats.has(1)).toBe(false);
    // a fresh press joins
    state = pad();
    seats.poll(() => false);
    state = pad([PAD.B]);
    seats.poll(() => false);
    expect(seats.has(1)).toBe(true);
  });
});
