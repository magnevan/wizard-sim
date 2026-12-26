import { describe, expect, it } from 'vitest';
import { EL, N_EL } from '@wizard-sim/sim';
import { extrasOf } from '../src/art/accent';
import { ARCANE, STEAM, addedEls, blowEls } from '../src/art/infuse';
import { packInlay } from '../src/art/inlay';

describe('added elements', () => {
  it('are read from the right wizard\'s block, whichever seat', () => {
    const els = new Uint8Array(4 * N_EL);
    els[3 * N_EL + EL.earth - 1] = 1; els[3 * N_EL + EL.fire - 1] = 2; els[2 * N_EL + EL.life - 1] = 1;
    expect(extrasOf(els, 3, EL.earth)).toEqual([EL.fire]);
    expect(extrasOf(els, 2)).toEqual([EL.life]);
    expect(extrasOf(els, 1)).toEqual([]);
  });
  it('show strongest first, without the lead, Water and Fire as Steam', () => {
    expect([ARCANE, STEAM]).toEqual([EL.arcane, EL.steam]);
    expect(addedEls(EL.earth, [EL.water, EL.fire, EL.arcane])).toEqual([EL.arcane, EL.steam]);
    expect(addedEls(EL.water, [EL.fire])).toEqual([EL.steam]);
    expect(addedEls(EL.life, [EL.life, EL.cold, EL.ice])).toEqual([EL.ice, EL.cold]);
    expect(addedEls(EL.earth, [])).toEqual([]);
  });
  it('give a blow one colour, Arcane only when it is alone', () => {
    expect(blowEls(EL.earth, [EL.arcane, EL.fire])).toEqual([EL.fire]);
    expect(blowEls(EL.earth, [EL.arcane])).toEqual([EL.arcane]);
    expect(blowEls(EL.earth, [])).toEqual([]);
  });
  it('pack into one number: four bits an element, then the rune', () => {
    expect(packInlay(EL.earth, [])).toBe(0);
    expect(packInlay(EL.earth, [EL.fire])).toBe(EL.fire);
    expect(packInlay(EL.life, [EL.lightning, EL.fire])).toBe(EL.lightning | (EL.fire << 4));
    expect(packInlay(EL.earth, [EL.arcane, EL.fire])).toBe(EL.fire | (1 << 12));
  });
});
