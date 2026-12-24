/** The words at the lighthouse (harbor-text.ts): its key only while it is dark and near, then Lightning's, then, on the cliff road, where the opening ends. */
import { describe, expect, it } from 'vitest';
import { EL, FL, FLOE_PHASE, ICE_PHASE, IS, LAMP, LAMP_PHASE, LS, T, byStore, createWorld, grantRoute, type World } from '@wizard-sim/sim';
import { THE_END } from '../src/battery-text';
import { harborPrompt } from '../src/harbor-text';

const world = (phase: number, t = 0): World => { const w = createWorld(5, 1, { room: 'opening', checkpoint: 'lighthouse' }); w.lamp!.state[LS.phase] = phase; w.lamp!.state[LS.t] = t; [w.bodies.x[0], w.bodies.y[0]] = byStore(w, [LAMP.well[0], LAMP.well[1] + 3]); return w; };

describe('the lighthouse\'s words', () => {
  it('say nothing while it is wild or going off', () => { for (const p of [LAMP_PHASE.wild, LAMP_PHASE.flash]) expect(harborPrompt(world(p), 0)).toBeUndefined(); });
  it('show X at the dark well, and only there', () => {
    const w = world(LAMP_PHASE.dark);
    expect(harborPrompt(w, 0)?.keys).toEqual([{ key: 'x' }]);
    // while friends still fight the goblins in the water, too
    w.ice!.state[IS.phase] = ICE_PHASE.swim;
    expect(harborPrompt(w, 0)?.keys).toEqual([{ key: 'x' }]);
    w.bodies.x[0] += 20;
    expect(harborPrompt(w, 0)).toBeUndefined();
  });
  it('show Lightning\'s keys until somebody casts it, and the end only on the cleared road', () => {
    const w = world(LAMP_PHASE.mended, T(5));
    grantRoute(w, EL.lightning, 1);
    expect(harborPrompt(w, 0)?.keys[0]).toEqual({ key: 'lightning' });
    w.lamp!.state[LS.cast] = 1;
    expect(harborPrompt(w, 0)).toBeUndefined();
    [w.bodies.x[0], w.bodies.y[0]] = byStore(w, [-22, -10]);
    expect(harborPrompt(w, 0)).toBeUndefined();
    w.floes!.state[FL.phase] = FLOE_PHASE.won;
    expect(harborPrompt(w, 0)).toBe(THE_END);
  });
});
