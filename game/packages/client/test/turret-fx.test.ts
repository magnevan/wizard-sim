import { describe, expect, it } from 'vitest';
import { DEVICE, EL, N_EL, RHYTHM, T, createWorld } from '@wizard-sim/sim';
import { Sigil } from '../src/view3d/fx/sigil';
import { Batch } from '../src/view3d/fx/standins-batch';
import type { Pal } from '../src/view3d/fx/standins';
import { sprays } from '../src/view3d/fx/from-sim';
import { FIRST_TURRET, turretSpell, turretZap } from '../src/view3d/fx/turret';

describe('turret effects', () => {
  it('removes a predicted kick on rewind and reproduces it on replay', () => {
    const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
    const fx = new Sigil(), batch = new Batch();
    batch.eye.set(0, 12, 10);
    const pal: Pal = { deep: [0, 0, 0], mid: [1, 0, 0], light: [1, 1, 1] };
    w.devices.type[0] = DEVICE.turret;
    w.devices.owner[0] = 0;
    w.clock[0] = 59;
    fx.afterStep(w, () => pal, pal);
    const pose = (t: number) => {
      const b = batch.solidBuf;
      b.n = 0;
      fx.draw(w, batch, t, () => [0, 0]);
      return b.pos.slice(0, b.n * 3);
    };
    const idle = pose(1.07);
    expect(pose(1.5)).not.toEqual(idle);
    w.clock[0] = 60;
    w.events.push({ tick: 59, kind: 'zap', who: 0, x: 0, y: -0.5, x2: 0, y2: 0, look: EL.earth });
    fx.afterStep(w, () => pal, pal);
    const kick = pose(1.07);
    expect(kick).not.toEqual(idle);
    fx.rewind(59);
    expect(pose(1.07)).toEqual(idle);
    fx.afterStep(w, () => pal, pal);
    expect(pose(1.07)).toEqual(kick);
    batch.dispose();
  });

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
