import { describe, expect, it } from 'vitest';
import { AIM_UNIT, BTN, EL, EV, MAX_SEATS, NO_INPUT, SURF, createWorld, elementId, floorDisc, grantRoute, step, surfAt, type PlayerInput, type World } from '../src';

/** A wizard with `el` sprays east for half a second over a patch of fire 3 u off; what the floor is there after, and the notes told. */
function sprayed(el: 'water' | 'cold' | 'steam', on: number = EL.fire): { floor: number; puffs: number } {
  const w: World = createWorld(1, 1, { room: 'practice' }), b = w.bodies, x = b.x[0] + 3, y = b.y[0];
  grantRoute(w, elementId(el), 4);
  floorDisc(w, x, y, 1, on);
  let puffs = 0;
  for (let t = 0; t < 40; t++) {
    const me: PlayerInput = { ...NO_INPUT, aimX: Math.round(3 / AIM_UNIT), aimY: 0, press0: t === 0 ? elementId(el) : 0, buttons: t > 3 ? BTN.force : 0 };
    step(w, Array.from({ length: MAX_SEATS }, (_, i) => (i ? NO_INPUT : me)));
    puffs += w.events.filter((e) => e.kind === 'note' && e.ev === EV.quench).length;
  }
  return { floor: surfAt(w, x, y), puffs };
}

describe('a Water or Cold spray on burning floor', () => {
  it('puts it out, lays no puddle and tells where', () => {
    const r = sprayed('water');
    expect(r.floor).toBe(SURF.none);
    expect(r.puffs).toBeGreaterThan(0);
  });
  it('so does Cold, and lays no ice', () => {
    const r = sprayed('cold');
    expect(r.floor).toBe(SURF.none);
    expect(r.puffs).toBeGreaterThan(0);
  });
  it('leaves fire to steam, and ice to Water', () => {
    expect(sprayed('steam').puffs).toBe(0);
    expect(sprayed('water', EL.cold)).toEqual({ floor: SURF.ice, puffs: 0 });
  });
});
