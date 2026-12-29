import { describe, expect, it } from 'vitest';
import { concMax, createWorld, type World } from '@wizard-sim/sim';
import { barsOn, healthClass } from '../src/self-marks';

const quiet = { mode: 'none', guard: null } as const;
/** A wizard with full health and Concentration. */
function whole(): World {
  const w = createWorld(1, 2, { dummies: false });
  w.bodies.hp[0] = w.bodies.maxHp[0]; w.seats.conc[0] = concMax(w, 0);
  return w;
}

describe('the bars over your own wizard', () => {
  it('are away while all is full and nothing is on', () => { expect(barsOn(whole(), 0, quiet)).toBe(false); });

  it('come with a wound, spent Concentration, a Life ward, frost, queued runes, a cast or a guard', () => {
    const on: ((w: World) => void)[] = [(w) => { w.bodies.hp[0] -= 1; }, (w) => { w.seats.conc[0] -= 5; }, (w) => { w.seats.lifeHp[0] = 20; w.bodies.maxHp[0] += 20; w.bodies.hp[0] += 20; }, (w) => { w.bodies.chill[0] = 0.3; }];
    for (const change of on) { const w = whole(); change(w); expect(barsOn(w, 0, quiet)).toBe(true); }
    for (const info of [{ mode: 'queue', guard: null }, { mode: 'cast', guard: null }, { mode: 'none', guard: { el: 'earth', k: 1 } }] as const) expect(barsOn(whole(), 0, info)).toBe(true);
    expect(barsOn(whole(), 0, { mode: 'fade', guard: null })).toBe(false); // (a spell's name as it fades needs no bars)
  });

  it('leave a downed wizard to the bar over the downed', () => {
    const w = whole(); w.bodies.hp[0] = -10; w.bodies.downed[0] = 1;
    expect(barsOn(w, 0, quiet)).toBe(false);
  });

  it('go from green over amber to red', () => { expect([1, 0.51, 0.5, 0.26, 0.25, 0].map(healthClass)).toEqual(['', '', 'half', 'half', 'low', 'low']); });
});
