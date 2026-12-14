import { expect, it } from 'vitest';
import { Mesh } from 'three';
import { ARMS, EL, PF, SURF, createWorld } from '@wizard-sim/sim';
import { WeaponFx } from '../src/view3d/fx/weapons';

const world = () => createWorld(7, 1, { room: 'sanctum', dummies: false });

it('rebuilds the same Sweep surface after rollback and clears it on reset', () => {
  const fx = new WeaponFx(() => 0),
    w = world();
  w.clock[0] = 60;
  w.events = [{ tick: 60, kind: 'move', who: 0, x: 0, y: 0, x2: 3, y2: 0, text: 'sweep', look: EL.water }];
  const draw = () => {
    fx.draw(w, { t: 1.1, alpha: 0 });
    const mesh = fx.group.children[0] as Mesh;
    const geo = mesh.geometry;
    const n = geo.drawRange.count;
    const pos = geo.getAttribute('position');
    return Array.from({ length: n }, (_, i) => pos.getY(geo.index!.getX(i)));
  };
  fx.afterStep(w);
  const first = draw();
  expect(first.some((h) => h > 0.5)).toBe(true);
  expect(first.every(Number.isFinite)).toBe(true);
  fx.rewind(59);
  expect(draw()).toEqual([]);
  fx.afterStep(w);
  fx.afterStep(w);
  expect(draw()).toEqual(first);
  fx.reset();
  expect(draw()).toEqual([]);
  fx.dispose();
});

it('keeps one live lance through successive contacts and rewinds only the later impacts', () => {
  const fx = new WeaponFx(() => 0),
    w = world(),
    m = w.missiles;
  m.alive[0] = m.pierce[0] = 1;
  m.type[0] = 2;
  m.owner[0] = 0;
  m.els[EL.ice - 1] = 1;
  m.vx[0] = ARMS.arrowSpeed;
  m.r[0] = ARMS.lanceRadius;
  for (const i of [1, 2, 3]) {
    const tick = 60 + i * 4;
    w.clock[0] = tick;
    m.lastHit[0] = i;
    m.x[0] = i * 1.5;
    w.events = [{ tick, kind: 'hit', src: 0, who: i, x: m.x[0], y: m.y[0], look: EL.ice }];
    fx.afterStep(w);
    expect(fx.traces.length).toBe(i);
  }
  fx.rewind(64);
  expect(fx.traces.items.map((r) => r.x)).toEqual([1.5]);
  fx.reset();
  fx.draw(w, { t: 1.2, alpha: 0 });
  expect(fx.group.children.some((m) => m.visible)).toBe(true);
  fx.dispose();
});

it('draws only surviving frost under a pin and releases the cells on rewind', () => {
  const fx = new WeaponFx(() => 0);
  const w = world(),
    m = w.missiles;
  w.clock[0] = 60;
  m.flags[0] = PF.pin;
  m.owner[0] = 0;
  m.lastHit[0] = 1;
  m.x[0] = m.y[0] = 0;
  w.surf.kind.fill(SURF.ice);
  w.surf.life.fill(960);
  w.events = [{ tick: 60, kind: 'fizzle', who: 0, x: 0, y: 0, look: EL.cold }];
  fx.afterStep(w);
  const draw = () => fx.draw(w, { t: 2, alpha: 0 });
  draw();
  const cells = [...fx.frostCells];
  expect(cells.length).toBeGreaterThan(1);
  w.surf.kind[cells[0]] = SURF.water;
  draw();
  expect([...fx.frostCells]).toEqual(cells.slice(1));
  fx.rewind(59);
  draw();
  expect(fx.frostCells.size).toBe(0);
  fx.dispose();
});
