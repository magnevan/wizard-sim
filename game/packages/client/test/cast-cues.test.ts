import { describe, expect, it } from 'vitest';
import { EL, EV, createWorld } from '@wizard-sim/sim';
import { CastCues } from '../src/view3d/fx/cast-cues';

describe('the caster\'s cues', () => {
  it('a full charge flashes once through a replayed step and a rewind', () => {
    const w = createWorld(1, 1, { dummies: false }), cues = new CastCues(() => 0);
    const list = () => (cues as unknown as { list: { items: readonly { tick: number }[] } }).list.items.length;
    w.clock[0] = 10;
    w.events.push({ tick: 10, kind: 'note', ev: EV.chargeFull, who: 0, x: 0, y: 0, el: EL.arcane, amount: 0 });
    cues.afterStep(w); cues.afterStep(w);
    expect(list()).toBe(1);
    cues.rewind(9);
    expect(list()).toBe(0);
    cues.afterStep(w);
    expect(list()).toBe(1);
  });
});
