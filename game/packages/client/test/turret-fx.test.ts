import { PerspectiveCamera, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { DEVICE, EL, N_EL, RHYTHM, STRUCT, T, createWorld } from '@wizard-sim/sim';
import { Sigil } from '../src/view3d/fx/sigil';
import { Spells3D } from '../src/view3d/spells3d';
import { Batch } from '../src/view3d/fx/standins-batch';
import type { Pal } from '../src/view3d/fx/standins';
import { sprays } from '../src/view3d/fx/from-sim';
import { FIRST_TURRET, turretDry, turretSpell, turretZap } from '../src/view3d/fx/turret';

describe('turret effects', () => {
  // (its spray asks the game's own effects for the floor's height: that once threw, and froze the game)
  it('sprays fire and cold in the game\'s own effects', async () => {
    const fx = new Spells3D(new Scene(), () => 0.5);
    await fx.load();
    for (const el of [EL.fire, EL.cold]) {
      const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), v = w.devices;
      v.type[0] = DEVICE.turret; v.els[el - 1] = 2; v.x2[0] = 5;
      let sprayed = 0;
      for (let t = 1; t <= 30; t++) { w.clock[0]++; v.chan[0] = T(RHYTHM.naturalChannel) - t; fx.afterStep(w); if (sprays(w, true).some((p) => p.seat === FIRST_TURRET)) sprayed++; }
      expect(sprayed, `element ${el}`).toBeGreaterThan(0);
    }
    fx.dispose();
  });

  it('animates the base on the terrain before transparent spell volumes', () => {
    const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
    const fx = new Sigil(), batch = new Batch(), camera = new PerspectiveCamera();
    camera.position.set(0, 12, 10);
    camera.lookAt(0, 0, 0);
    batch.ground = (x, y) => x * 0.2 - y * 0.3;
    const pal: Pal = { deep: [0, 0, 0], mid: [1, 0, 0], light: [1, 1, 1] };
    w.devices.type[0] = DEVICE.turret;
    w.devices.els[EL.fire - 1] = 1;
    w.clock[0] = 60;
    fx.afterStep(w, () => pal, pal);
    const floor = batch.floorBuf;
    const draw = (t: number) => {
      batch.begin(camera);
      fx.draw(w, batch, t, () => [0, 0]);
      batch.end();
      return floor.pos.slice(0, floor.n * 3);
    };
    const first = draw(1);
    expect(floor.mesh.renderOrder).toBeLessThan(0);
    expect(first.length).toBeGreaterThan(0);
    for (let i = 0; i < first.length; i += 3)
      expect(first[i + 1]).toBeCloseTo(batch.gy(first[i], first[i + 2]), 5);
    expect(draw(1.25)).not.toEqual(first);
    expect(draw(1)).toEqual(first);
    batch.dispose();
  });

  it('shows a secondary element even when the primary look is unchanged', () => {
    const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
    const batch = new Batch();
    batch.eye.set(0, 12, 10);
    const pal: Pal = { deep: [0, 0, 0], mid: [1, 0, 0], light: [1, 1, 1] };
    w.devices.type[0] = DEVICE.turret;
    w.devices.look[0] = EL.fire;
    w.devices.els[EL.fire - 1] = 1;
    w.seats.runes.fill(10);
    w.clock[0] = 60;
    const draw = () => {
      const fx = new Sigil();
      fx.afterStep(w, () => pal, pal);
      batch.veilBuf.n = 0;
      fx.draw(w, batch, 1, () => [0, 0]);
      return batch.veilBuf.n;
    };
    const fire = draw();
    w.devices.els[EL.lightning - 1] = 1;
    expect(draw()).toBeGreaterThan(fire);
    batch.dispose();
  });

  it("checks the device owner's component pools, including equality at the shot price", () => {
    const w = createWorld(7, 2, { room: 'sanctum', dummies: false });
    const k = 3, cost = STRUCT.turretShotCost;
    w.devices.owner[k] = 1;
    w.devices.els[k * N_EL + EL.ice - 1] = 2;
    w.devices.els[k * N_EL + EL.water - 1] = 1;
    w.seats.runes.fill(0);
    w.seats.runes[N_EL + EL.water - 1] = 3 * cost;
    w.seats.runes[N_EL + EL.cold - 1] = 2 * cost;
    expect(turretDry(w, k)).toBe(false);
    w.seats.runes[N_EL + EL.cold - 1] -= 0.01;
    expect(turretDry(w, k)).toBe(true);
    w.seats.runes[N_EL + EL.cold - 1] = 2 * cost;
    w.seats.runes[N_EL + EL.water - 1] -= 0.01;
    expect(turretDry(w, k)).toBe(true);
  });

  it('replays the depletion fade and clears it when the prediction changes', () => {
    const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
    const fx = new Sigil(), batch = new Batch();
    batch.eye.set(0, 12, 10);
    const pal: Pal = { deep: [0, 0, 0], mid: [1, 0, 0], light: [1, 1, 1] };
    w.devices.type[0] = DEVICE.turret;
    w.devices.els[EL.fire - 1] = 1;
    const run = (from: number, to: number, pool: number) => {
      w.seats.runes[EL.fire - 1] = pool;
      for (let tick = from; tick <= to; tick++) {
        w.clock[0] = tick;
        fx.afterStep(w, () => pal, pal);
      }
      const b = batch.solidBuf;
      b.n = 0;
      // Hold animation time fixed to isolate the power state.
      fx.draw(w, batch, 2, () => [0, 0]);
      return b.pos.slice(0, b.n * 3);
    };
    const full = run(1, 60, 1);
    const partial = run(61, 69, 0);
    const dry = run(70, 78, 0);
    expect(partial).not.toEqual(full);
    expect(partial).not.toEqual(dry);
    fx.rewind(69);
    expect(run(70, 78, 0)).toEqual(dry);
    expect(run(79, 96, 1)).toEqual(full);
    fx.rewind(60);
    expect(run(61, 78, 1)).toEqual(full);
    batch.dispose();
  });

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
