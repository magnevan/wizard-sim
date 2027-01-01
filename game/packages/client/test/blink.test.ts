import { afterEach, expect, it } from 'vitest';
import { BTN, CASTING, EL, NO_INPUT, createWorld, quantize, specOf, step } from '@wizard-sim/sim';
import { blinkArea, isArcaneNova, isColdNova, isFireNova, isIceNova, isLifeNova, isSteamNova, isWaterNova } from '../src/view3d/fx/from-sim';
import { HudCore } from '../src/hud-core';
import { RingTracker, centerAt } from '../src/view3d/fx/ring-shape';
import { FAMILIES, StandinNotes, type Family } from '../src/view3d/fx/standins-notes';

function blink(...elements: number[]) {
  const w = createWorld(1, 1, { dummies: false });
  const tick = (press0: number, buttons = 0) => step(w, [quantize({ ...NO_INPUT, aimX: 192, press0, buttons }), NO_INPUT, NO_INPUT, NO_INPUT]);
  for (const id of [EL.shield, ...elements]) tick(id);
  tick(0, BTN.force);
  return w;
}

const cases = [
  ['fire', [EL.fire], isFireNova],
  ['cold', [EL.cold], isColdNova],
  ['water', [EL.water], isWaterNova],
  ['arcane', [EL.arcane], isArcaneNova],
  ['steam', [EL.water, EL.fire], isSteamNova],
  ['ice', [EL.water, EL.cold], isIceNova],
  ['life', [EL.life], isLifeNova],
  ['earth', [EL.earth], null],
] as const;

for (const [family, ids, match] of cases) {
  it(`routes the ${family} blink to its Area effect`, () => {
    const w = blink(...ids), jump = w.events.find(e => e.kind === 'blink')!;
    const flags = Object.fromEntries(FAMILIES.map(f => [f, false])) as Record<Family, boolean>;
    const notes = new StandinNotes(flags, () => false);
    notes.afterStep(w);
    expect(notes.recs.find(r => r.kind === 'burst')?.real).toContain(family);
    if (!match) return; // Earth has its own quake tracker.
    const rings = new RingTracker(match, () => 1);
    rings.afterStep(w);
    rings.afterStep(w);
    expect(rings.recs).toHaveLength(1);
    const tick = w.clock[0];
    step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]);
    rings.afterStep(w);
    expect(centerAt(rings.recs[0], .3)).toEqual(family === 'life' ? [jump.x2, jump.y2] : [jump.x, jump.y]);
    rings.rewind(tick - 1);
    expect(rings.recs).toHaveLength(0);
  });
}

it('resolves Lightning as a discharge at departure and leaves pure Blink alone', () => {
  const w = blink(EL.lightning), jump = w.events.find(e => e.kind === 'blink')!;
  expect(blinkArea(w, 0, specOf(w, 0))).toMatchObject({ spec: { shape: 'discharge' }, x: jump.x, y: jump.y });
  const pure = blink();
  expect(blinkArea(pure, 0, specOf(pure, 0))).toBeUndefined();
});

afterEach(() => { CASTING.blinkCharge = 0; });
it('charged by its way, it is drawn where it lands, for the plain rings and the discharge', () => {
  CASTING.blinkCharge = 2;
  for (const el of [EL.fire, EL.lightning]) {
    const w = blink(el), jump = w.events.find(e => e.kind === 'blink')!;
    expect(blinkArea(w, 0, specOf(w, 0))).toMatchObject({ x: jump.x2, y: jump.y2 });
  }
});

it('says for how long there is no Blink as soon as Shield is queued, and not without it', () => {
  const w = createWorld(1, 1, { dummies: false }), core = new HudCore();
  const barred = (press0 = 0): number => { step(w, [quantize({ ...NO_INPUT, press0 }), NO_INPUT, NO_INPUT, NO_INPUT]); core.update(w, w.clock[0] / 60); return core.info.barred; };
  w.seats.noBlink[0] = 150;
  expect(barred()).toBe(0);
  expect(barred(EL.shield)).toBe(3);
  w.clock[0] = 150;
  expect(barred()).toBe(0);
});

it('a lock that slows you too shows at once, with nothing queued', () => {
  const w = createWorld(1, 1, { dummies: false }), core = new HudCore(), still = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
  const told = (): [number, boolean] => { step(w, still); core.update(w, w.clock[0] / 60); return [core.info.barred, core.info.slowed]; };
  w.seats.noBlink[0] = 150;
  expect(told()).toEqual([0, false]);
  CASTING.blinkLockPace = 0.5;
  try { expect(told()).toEqual([3, true]); w.bodies.downed[0] = 1; core.update(w, w.clock[0] / 60); expect(core.info.slowed).toBe(false); w.bodies.downed[0] = 0; w.clock[0] = 150; expect(told()).toEqual([0, false]); } finally { CASTING.blinkLockPace = 1; }
});
