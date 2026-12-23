// Which casts a wizard has used (used.ts), so a prompt that only teaches one goes for good.
import { describe, expect, it } from 'vitest';
import { BTN, EL, MAX_SEATS, NO_INPUT, N_EL, T, USED, createWorld, quantize, step, type World } from '../src';

const NONE = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
/** Seat 0 queues one rune of `el` and holds `button` a while, at `aim` u to the east. */
function cast(w: World, el: number, button: number, aim: number): void {
  w.seats.runes[el - 1 + 0 * N_EL] = 2;
  const inp = (o: object) => NONE.map((n, i) => (i ? n : quantize({ ...NO_INPUT, aimX: aim * 32, ...o })));
  step(w, inp({ press0: el }));
  for (let t = 0; t < 12; t++) step(w, inp({ buttons: t > 2 ? button : 0 }));
  for (let t = 0; t < T(1); t++) step(w, inp({}));
}

describe('used casts', () => {
  const world = () => createWorld(7, 1, { room: 'opening', checkpoint: 'battery-repair' });

  it('a spray of Fire on foot counts, and a heal on yourself', () => {
    const w = world();
    expect(w.seats.used[0]).toBe(0);
    cast(w, EL.fire, BTN.weapon, 6);
    expect(w.seats.used[0]).toBe(0); // the burst is not the taught cast
    cast(w, EL.fire, BTN.force, 6);
    expect(w.seats.used[0]).toBe(USED.handFire);
    w.bodies.hp[0] *= 0.5;
    cast(w, EL.life, BTN.self, 0);
    expect(w.seats.used[0]).toBe(USED.handFire | USED.healSelf);
  });
});
