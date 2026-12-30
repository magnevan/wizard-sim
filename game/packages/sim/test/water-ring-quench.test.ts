import { describe, expect, it } from 'vitest';
import { AIM_UNIT, BTN, EL, EV, MAX_SEATS, NO_INPUT, SURF, createWorld, elementId, floorDisc, grantRoute, step, surfAt, type PlayerInput, type World } from '../src';
import { quenchRing } from '../src/surfaces';

type El = 'water' | 'cold' | 'fire' | 'earth';

/** A wizard casts `els` once: a burst aimed east, or aimed at themselves, which makes it a ring; or placed on the eastern fire; fire (or `on`) lies in patches east and west of them, 2 u off. What each is after, and the notes told. */
function cast(els: El[], how: 'ring' | 'burst' | 'place', on: number = EL.fire, far = 2): { east: number; west: number; puffs: number } {
  const w: World = createWorld(1, 1, { room: 'practice' }), b = w.bodies, x = b.x[0], y = b.y[0];
  for (const el of els) grantRoute(w, elementId(el), 4);
  floorDisc(w, x + far, y, 0.6, on);
  floorDisc(w, x - far, y, 0.6, on);
  let puffs = 0;
  for (let t = 0; t < 90; t++) {
    const me: PlayerInput = { ...NO_INPUT, aimX: Math.round((how === 'ring' ? 0 : how === 'place' ? far : 3) / AIM_UNIT), press0: els[t] ? elementId(els[t]) : 0, buttons: t !== 12 ? 0 : how === 'place' ? BTN.area : BTN.weapon };
    step(w, Array.from({ length: MAX_SEATS }, (_, i) => (i ? NO_INPUT : me)));
    puffs += w.events.filter((e) => e.kind === 'note' && e.ev === EV.quench).length;
  }
  return { east: surfAt(w, x + far, y), west: surfAt(w, x - far, y), puffs };
}

describe('a Water ring or burst on burning floor', () => {
  it('a ring puts it out all round, lays no puddle and tells where', () => {
    const r = cast(['water'], 'ring');
    expect(r).toMatchObject({ east: SURF.none, west: SURF.none });
    expect(r.puffs).toBeGreaterThan(1);
  });
  it('a burst puts it out in front only', () => {
    const r = cast(['water'], 'burst');
    expect(r).toMatchObject({ east: SURF.none, west: SURF.fire });
    expect(r.puffs).toBeGreaterThan(0);
  });
  it('Water carried in an Earth ring or burst does too', () => {
    expect(cast(['earth', 'water'], 'ring')).toMatchObject({ east: SURF.none, west: SURF.none });
    expect(cast(['earth', 'water'], 'burst')).toMatchObject({ east: SURF.none, west: SURF.fire });
  });
  it('so does the geyser of Earth and Water, where it comes up', () => {
    expect(cast(['earth', 'water'], 'place', EL.fire, 6)).toMatchObject({ east: SURF.none, west: SURF.fire });
  });
  it('fire out of its reach burns on', () => {
    expect(cast(['water'], 'ring', EL.fire, 6)).toEqual({ east: SURF.fire, west: SURF.fire, puffs: 0 });
  });
  // why: design/2026-12-30-cold-puts-out-fire
  it('Cold does the same in a ring, a burst and a delayed blast', () => {
    const ring = cast(['cold'], 'ring');
    expect(ring).toMatchObject({ east: SURF.none, west: SURF.none });
    expect(ring.puffs).toBeGreaterThan(1);
    expect(cast(['cold'], 'burst')).toMatchObject({ east: SURF.none, west: SURF.fire });
    expect(cast(['earth', 'cold'], 'place', EL.fire, 6)).toMatchObject({ east: SURF.none, west: SURF.fire });
  });
  it('so does Ice in a ring, a burst and as caltrops, but not with Fire in it', () => {
    expect(cast(['water', 'cold'], 'ring')).toMatchObject({ east: SURF.none, west: SURF.none });
    expect(cast(['water', 'cold'], 'burst')).toMatchObject({ east: SURF.none, west: SURF.fire });
    expect(cast(['water', 'cold'], 'place', EL.fire, 6)).toMatchObject({ east: SURF.none, west: SURF.fire });
    expect(cast(['water', 'cold', 'fire'], 'burst').puffs).toBe(0);
  });
  it('a freezing fog puts fire out, lays no ice, and lets none burn in it while it lasts', () => {
    const r = cast(['cold'], 'place', EL.fire, 6);
    expect(r).toMatchObject({ east: SURF.none, west: SURF.fire });
    expect(r.puffs).toBeGreaterThan(0);
    const w: World = createWorld(1, 1, { room: 'practice' }), x = w.bodies.x[0] + 6, y = w.bodies.y[0];
    grantRoute(w, EL.cold, 4);
    for (let t = 0; t < 60; t++) step(w, [{ ...NO_INPUT, aimX: Math.round(6 / AIM_UNIT), press0: t ? 0 : EL.cold, buttons: t === 6 ? BTN.area : 0 }]);
    floorDisc(w, x, y, 0.6, EL.fire);
    expect(surfAt(w, x, y)).toBe(SURF.fire);
    for (let t = 0; t < 31; t++) step(w, [NO_INPUT]);
    expect(surfAt(w, x, y)).toBe(SURF.none);
  });
  it('leaves fire to every other element and to steam, and ice to Water', () => {
    for (const els of [['earth'], ['water', 'fire']] as El[][]) for (const how of ['ring', 'burst'] as const) {
      expect(cast(els, how), els.join('+')).toEqual({ east: SURF.fire, west: SURF.fire, puffs: 0 });
    }
    expect(cast(['water'], 'ring', EL.cold)).toEqual({ east: SURF.ice, west: SURF.ice, puffs: 0 });
  });
  it('tells a wide fire out all over, in no more than 16 notes', () => {
    const w: World = createWorld(1, 1, { room: 'practice' }), b = w.bodies, x = b.x[0], y = b.y[0];
    floorDisc(w, x, y, 4, EL.fire);
    quenchRing(w, 0, x, y, 4);
    const told = w.events.filter((e) => e.kind === 'note' && e.ev === EV.quench);
    expect(told).toHaveLength(16);
    expect(told.some((e) => e.y < y - 2) && told.some((e) => e.y > y + 2)).toBe(true);
  });
});
