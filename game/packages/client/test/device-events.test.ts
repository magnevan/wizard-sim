import { describe, expect, it } from 'vitest';
import { ARCH, DEVICE, EL, EV, MAX_SEATS, NO_INPUT, TEAM, ZONE, createWorld, devSpawnEnemy, step } from '@wizard-sim/sim';
import { DeviceEvents, devicePayload } from '../src/view3d/fx/device-events';
import { RingTracker } from '../src/view3d/fx/ring-shape';
import { isColdNova, isSteamNova } from '../src/view3d/fx/from-sim';

const real = { sigil: false, orbit: false };
const idle = Array.from({ length: MAX_SEATS }, () => NO_INPUT);

function armed(kind: number, el: number, charges = 1) {
  const w = createWorld(7, el === EL.arcane ? 2 : 1, { room: 'sanctum', dummies: false }),
    d = w.devices;
  w.bodies.x[0] = -4;
  w.bodies.y[0] = 0;
  devSpawnEnemy(w, ARCH.swarmer, -2, 0);
  if (el === EL.arcane) { w.bodies.team[1] = TEAM.enemies; w.bodies.x[1] = -2; w.bodies.y[1] = 0; w.seats.aura[1] = 600; } // an Arcane glyph wakes only for a body holding magic
  d.type[0] = kind;
  d.owner[0] = 0;
  d.x[0] = -2;
  d.look[0] = el;
  d.els[el - 1] = charges;
  d.charges[0] = charges;
  const view = new DeviceEvents();
  view.afterStep(w, real);
  return { w, view };
}

describe.each([DEVICE.glyph, DEVICE.lineglyph])('glyph device %i', (kind) => {
  const count = kind === DEVICE.glyph ? 1 : 3;
  it('routes a strike even while another charge remains, including after rewind', () => {
    const { w, view } = armed(kind, EL.lightning, 2);
    step(w, idle);
    expect(w.devices.charges[0]).toBe(1);
    expect(w.devices.type[0]).toBe(kind);
    const fx = view.afterStep(w, real);
    expect(fx.events.filter(e => devicePayload(e)?.shape === 'strike')).toHaveLength(count);
    expect(w.events.some(e => devicePayload(e))).toBe(false);
    view.rewind(0);
    expect(view.afterStep(w, real).events).toEqual(fx.events);
  });

  it.each([EL.fire, EL.cold, EL.water, EL.earth, EL.arcane, EL.ice, EL.lightning])('routes element %i through Place', (el) => {
    const { w, view } = armed(kind, el);
    step(w, idle);
    const fx = view.afterStep(w, real);
    expect(w.events.some((e) => e.kind === 'burst')).toBe(true);
    expect(fx.events.some((e) => e.kind === 'burst')).toBe(false);
    const zone = new Map<number, number>([
      [EL.cold, ZONE.frost],
      [EL.water, ZONE.rain],
      [EL.ice, ZONE.caltrops],
      [EL.earth, ZONE.geyser],
      [EL.arcane, ZONE.blast],
    ]).get(el);
    if (zone) expect(fx.zones.type.filter((t) => t === zone)).toHaveLength(count);
    if (el === EL.lightning) {
      const zaps = fx.events.filter((e) => e.kind === 'zap');
      expect(zaps).toHaveLength(count);
      for (const zap of zaps) expect(devicePayload(zap)?.shape).toBe('strike');
    }
    expect(view.afterStep(w, real).events).toEqual(fx.events);
    view.rewind(0);
    expect(view.afterStep(w, real).events).toEqual(fx.events);
    view.rewind(0);
    expect(view.afterStep(w, { ...real, sigil: true })).toBe(w);
  });
});

describe('orbital impacts', () => {
  it.each([false, true])('anchors one impact at the hit and drops it on rewind (Steam %s)', (steam) => {
    const { w, view } = armed(DEVICE.orbital, steam ? EL.water : EL.cold);
    if (steam) w.devices.els[EL.fire - 1] = 1;
    step(w, idle);
    const fx = view.afterStep(w, real),
      zap = fx.events.find((e) => e.ev === EV.orbital)!;
    expect(w.devices.type[0]).toBe(DEVICE.none);
    const rings = new RingTracker(steam ? isSteamNova : isColdNova, () => 1);
    rings.afterStep(fx);
    rings.afterStep(fx);
    expect(rings.recs).toMatchObject([{ x: zap.x2, y: zap.y2, path: [] }]);
    rings.rewind(0);
    expect(rings.recs).toHaveLength(0);
  });
});
