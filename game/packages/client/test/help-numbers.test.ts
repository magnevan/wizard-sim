// The F1 panel's damage and healing against what the sim's spells do: each spell is cast at somebody and the loss or gain compared.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import { BTN, EL, KIND, SHAPES, STRUCT, NO_INPUT, N_EL, STATUS, T, createWorld, elementId, elementName, quantize, step, type PlayerInput, type World } from '@wizard-sim/sim';
import { spellNumbers, strikeDamage, strikeHeal } from '../src/help-model';

const TARGET = 6;
// (a burst is aimed 3 u out: within SHAPES.selfBurst of your feet it is the ring)
/** Seat 0 at the middle, and somebody 2 u east who can neither die nor be moved: a hurt friend, or a foe. */
function stage(friend: boolean): World {
  const w = createWorld(1, 1, { dummies: false }), b = w.bodies;
  b.x[0] = b.y[0] = 0;
  b.kind[TARGET] = KIND.dummy; b.team[TARGET] = friend ? b.team[0] : 2; b.r[TARGET] = 1; b.maxHp[TARGET] = 1e5; b.hp[TARGET] = 5e4;
  return w;
}
/** What the target gained or lost, fire left burning aside, while seat 0 cast `q` with `buttons` held for `hold` ticks, from tick `from` of the hold to `after` past it. `pools`: with what it was set burning for. */
function cast(q: Element[], buttons: number, hold: number, friend: boolean, from = 0, after = 90, pools = false): number {
  const w = stage(friend), b = w.bodies;
  let sum = 0;
  const tick = (over: Partial<PlayerInput>) => {
    b.hp[TARGET] = 5e4; b.x[TARGET] = 2; b.y[TARGET] = 0; b.kx[TARGET] = b.ky[TARGET] = b.burn[TARGET] = b.burnPool[TARGET] = b.wet[TARGET] = b.chill[TARGET] = b.frozen[TARGET] = 0;
    for (let e = 0; e < N_EL; e++) w.seats.runes[e] = 5;
    step(w, [quantize({ ...NO_INPUT, aimX: (buttons === BTN.weapon ? 3 : 2) * 32, ...over }), NO_INPUT, NO_INPUT, NO_INPUT]);
    const d = Math.abs(b.hp[TARGET] - 5e4);
    if (d < 1e4) sum += d; // more is a dummy, unhurt for a while, standing itself up whole again
    if (pools) sum += b.burnPool[TARGET];
  };
  for (const e of q.flatMap((x): Element[] => (x === 'ice' ? ['water', 'cold'] : x === 'steam' ? ['water', 'fire'] : [x]))) tick({ press0: elementId(e) });
  sum = 0;
  for (let t = 0; t < hold; t++) { if (t === from) sum = 0; tick({ buttons }); }
  for (let t = 0; t < after; t++) tick({});
  return sum;
}
const said = (q: Element[], c: Parameters<typeof spellNumbers>[1]): number => spellNumbers(q, c).metrics.filter((m) => m.key.startsWith('dmg:') || m.key === 'heal').reduce((s, m) => s + m.v, 0);

/** Burning damage is told apart from the hit on the panel (BURN), so nothing burns here. */
const burn = STATUS.burnShareFire;
beforeAll(() => { STATUS.burnShareFire = 0; });
afterAll(() => { STATUS.burnShareFire = burn; });

it("the panel's BURN is what a Fire hit leaves burning", () => {
  STATUS.burnShareFire = burn;
  try {
    const w = stage(false);
    for (const e of ['fire', 'fire'] as Element[]) step(w, [quantize({ ...NO_INPUT, press0: elementId(e), aimX: 96 })]);
    let peak = 0;
    for (let t = 0; t < 60; t++) { step(w, [quantize({ ...NO_INPUT, aimX: 96, buttons: t < 8 ? BTN.weapon : 0 })]); peak = Math.max(peak, w.bodies.burnPool[TARGET]); }
    const b = spellNumbers(['fire', 'fire'], 'conjure').metrics.find((m) => m.key === 'burn')!;
    expect(peak / b.v).toBeCloseTo(1, 1);
  } finally { STATUS.burnShareFire = 0; }
});

describe('the numbers on the F1 panel are the sim\'s', () => {
  // design/2027-01-02-stronger-placed-spells
  it('a Fire patch lands as the panel says, also where it lands in full', () => {
    const half = said(['fire'], 'place');
    SHAPES.patchHit = 1;
    try { expect(said(['fire'], 'place')).toBeCloseTo(2 * half); expect(cast(['fire'], BTN.area, 8, false, 0, 10) / said(['fire'], 'place')).toBeCloseTo(1, 1); } finally { SHAPES.patchHit = 0.5; }
  });
  for (const [q, friend] of [
    [['fire'], false], [['fire', 'fire', 'fire'], false], [['cold', 'cold'], false], [['ice'], false], [['ice', 'ice'], false], [['arcane', 'arcane'], false], [['lightning'], false], [['lightning', 'lightning'], false],
    [['life'], true], [['life', 'life'], true], [['life', 'ice'], true], [['life', 'ice', 'ice'], true], [['life', 'lightning'], true],
  ] as [Element[], boolean][]) it(`held: ${q.join(' + ')}`, () => {
    const s = 2, per = cast(q, BTN.force, T(s) + 40, friend, 40, 0) / s;
    expect(per / said(q, 'force')).toBeGreaterThan(0.89);
    expect(per / said(q, 'force')).toBeLessThan(1.1);
  });
  for (const q of [['earth'], ['lightning'], ['cold', 'earth']] as Element[][]) it(`a glyph, every time it goes off: ${q.join(' + ')}`, () => {
    const g: Element[] = ['sigil', ...q];
    expect(cast(g, BTN.area, 8, false, 0, 420) / (said(g, 'place') * STRUCT.glyphCharges)).toBeCloseTo(1, 1);
  });
  for (const q of [['life'], ['ice']] as Element[][]) it(`a glyph's ${q[0] === 'life' ? 'spring heals' : 'caltrops cut'} as much as the cast's, for glyphLasts as long`, () => {
    const g: Element[] = ['sigil', ...q], lasts = (x: Element[]) => spellNumbers(x, 'place').metrics.find((m) => m.key === 'lasts')!.v;
    expect(said(g, 'place')).toBeCloseTo(said(q, 'place'));
    expect(lasts(g) / lasts(q)).toBeCloseTo(STRUCT.glyphLasts);
  });
  for (const [q, c, friend] of [
    [['fire'], 'conjure', false], [['fire', 'fire'], 'conjure', false], [['cold'], 'conjure', false], [['ice'], 'conjure', false], [['earth', 'earth'], 'conjure', false], [['lightning'], 'conjure', false], [['life'], 'conjure', true], [['life', 'life'], 'conjure', true],
    [['lightning'], 'place', false], [['earth'], 'place', false], [['arcane'], 'place', false], [['life', 'lightning'], 'place', true], [['life', 'lightning', 'life'], 'place', true],
  ] as [Element[], 'conjure' | 'place', boolean][]) it(`once: ${q.join(' + ')} ${c === 'place' ? 'placed' : 'burst'}`, () => {
    expect(cast(q, c === 'place' ? BTN.area : BTN.weapon, 8, friend, 0, 150) / said(q, c)).toBeCloseTo(1, 1);
  });
  for (const q of [['fire'], ['fire', 'fire'], ['lightning'], ['lightning', 'lightning'], ['ice'], ['steam']] as Element[][]) it(`an aura, a second: ${q.join(' + ')}`, () => {
    // the panel counts an aura's burning in: what each beat adds to the pool, on top of its hit
    STATUS.burnShareFire = burn;
    const s = 4, g: Element[] = ['sigil', ...q], got = cast(g, BTN.self, 8, false, 0, T(s), true) / s, m = spellNumbers(g, 'self').metrics.filter((x) => x.key.startsWith('dmg:')).reduce((t, x) => t + x.v, 0);
    STATUS.burnShareFire = 0;
    expect(got / m).toBeGreaterThan(0.85);
    expect(got / m).toBeLessThan(1.15);
  });
  for (const q of [['fire'], ['cold', 'cold'], ['earth'], ['arcane'], ['lightning']] as Element[][]) it(`what a blink leaves behind: ${q.join(' + ')}`, () => {
    const g: Element[] = ['shield', ...q];
    expect(cast(g, BTN.force, 4, false, 0, 90) / said(g, 'force')).toBeCloseTo(1, 1);
  });
  for (const id of [0, EL.sigil, EL.fire, EL.earth, EL.water, EL.arcane, EL.ice, EL.life]) it(`a Strike: ${id ? elementName(id) : 'the bare staff'}`, () => {
    const w = stage(id === EL.life), b = w.bodies;
    if (id) { w.seats.weapon[0] = id; w.seats.weaponUses[0] = 30; w.seats.weaponEls[id - 1] = 1; }
    let sum = 0;
    for (let t = 0; t < 40; t++) {
      b.hp[TARGET] = 5e4; b.x[TARGET] = 1.8; b.y[TARGET] = 0; b.burn[TARGET] = b.burnPool[TARGET] = 0;
      step(w, [quantize({ ...NO_INPUT, aimX: 96, buttons: t < 2 ? BTN.force : 0 }), NO_INPUT, NO_INPUT, NO_INPUT]);
      sum += Math.abs(5e4 - b.hp[TARGET]);
    }
    expect(sum / (id === EL.life ? strikeHeal(1) : strikeDamage(id, undefined))).toBeCloseTo(1, 1);
  });
});
