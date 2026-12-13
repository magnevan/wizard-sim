import { describe, expect, it } from 'vitest';
import { DEVICE, EL, N_EL, RHYTHM, T, createWorld } from '@wizard-sim/sim';
import { sprays } from '../src/view3d/fx/from-sim';
import { FIRST_TURRET, turretSpell, turretZap } from '../src/view3d/fx/turret';

describe('turret effects', () => {
  it('keeps concurrent sprays distinct and uses the clipped device endpoints', () => {
    const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), d = w.devices;
    for (const k of [0, 3]) {
      d.type[k] = DEVICE.turret;
      d.els[k * N_EL + (k ? EL.cold : EL.fire) - 1] = 1;
      d.chan[k] = T(RHYTHM.naturalChannel) - 30;
      d.x[k] = d.x2[k] = k;
      d.y2[k] = -2;
    }
    expect(sprays(w)).toMatchObject([
      { seat: FIRST_TURRET, kind: 'fire', age: .5, x: 0, ang: -Math.PI / 2, reach: 2 },
      { seat: FIRST_TURRET + 3, kind: 'cold', age: .5, x: 3, ang: -Math.PI / 2, reach: 2 },
    ]);
    expect(sprays(w, false)).toEqual([]);
    d.chan[0] = 0;
    d.chan[3] = T(RHYTHM.naturalChannel);
    expect(sprays(w)).toEqual([]);
  });

  it('distinguishes an arc from the firing cue and leaves Earth to the missile renderer', () => {
    const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), d = w.devices;
    d.type[0] = DEVICE.turret;
    d.chan[0] = 30;
    d.els[EL.lightning - 1] = 1;
    const zap = { tick: 1, kind: 'zap', who: 0, x: 0, y: 0, x2: 3, y2: 0 } as const;
    expect(turretZap(w, zap)).toMatchObject({ shape: 'arc' });
    expect(turretZap(w, { ...zap, y: -.5, x2: 0 })).toBe('cue');
    expect(turretZap(w, { ...zap, x: 1 })).toBeUndefined();
    d.els[EL.lightning - 1] = 0;
    d.els[EL.earth - 1] = 1;
    expect(turretSpell(w, 0).shape).toBe('missile');
  });
});
