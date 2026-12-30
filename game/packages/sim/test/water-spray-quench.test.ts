import { describe, expect, it } from 'vitest';
import { AIM_UNIT, BTN, EL, EV, MAX_SEATS, NO_INPUT, SURF, createWorld, elementId, floorDisc, grantRoute, step, surfAt, type PlayerInput, type World } from '../src';

/** A wizard with `el` sprays east for half a second over a patch of fire 3 u off; what the floor is there after, and the notes told. */
function sprayed(el: 'water' | 'cold' | 'ice' | 'steam', on: number = EL.fire): { floor: number; puffs: number } {
  const w: World = createWorld(1, 1, { room: 'practice' }), b = w.bodies, x = b.x[0] + 3, y = b.y[0];
  const els = el === 'ice' ? [EL.water, EL.cold] : [elementId(el)];
  for (const e of els) grantRoute(w, e, 4);
  floorDisc(w, x, y, 1, on);
  let puffs = 0;
  for (let t = 0; t < 70; t++) {
    const me: PlayerInput = { ...NO_INPUT, aimX: Math.round(3 / AIM_UNIT), aimY: 0, press0: els[t] ?? 0, buttons: t > 3 ? BTN.force : 0 };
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
  it('so do Cold and Ice, and lay no ice', () => {
    for (const el of ['cold', 'ice'] as const) {
      const r = sprayed(el);
      expect(r.floor, el).toBe(SURF.none);
      expect(r.puffs, el).toBeGreaterThan(0);
    }
  });
  it('so does a rock that carries Water or Cold, where it splashes', () => {
    for (const el of [0, EL.water, EL.cold]) {
      const w: World = createWorld(1, 1, { room: 'practice' }), x = w.bodies.x[0], y = w.bodies.y[0], lit = (): number => w.surf.kind.reduce((n, k) => n + +(k === SURF.fire), 0);
      for (const e of el ? [EL.earth, el] : [EL.earth]) grantRoute(w, e, 4);
      for (let d = 2; d < 30; d++) floorDisc(w, x + d, y, 0.6, EL.fire);
      const had = lit();
      for (let t = 0; t < 120; t++) step(w, [{ ...NO_INPUT, aimX: Math.round(6 / AIM_UNIT), press0: [EL.earth, el][t] ?? 0, buttons: t > 5 && t < 60 ? BTN.force : 0 }]);
      if (el) expect(lit(), `${el}`).toBeLessThan(had); else expect(lit()).toBe(had); // (a plain rock leaves it)
    }
  });
  it('leaves fire to steam, and ice to Water', () => {
    expect(sprayed('steam').puffs).toBe(0);
    expect(sprayed('water', EL.cold)).toEqual({ floor: SURF.ice, puffs: 0 });
  });
});
