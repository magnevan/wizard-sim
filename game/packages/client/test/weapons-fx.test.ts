import { expect, it } from 'vitest';
import { Mesh, Vector3 } from 'three';
import { sceneX, sceneZ } from '../src/view3d/scene-map';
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

it('samples the current socket for a replayed lash and the end of Siphon', () => {
  const fx = new WeaponFx(() => 0), w = world();
  const socket = new Vector3(sceneX(2), 1.5, sceneZ(-3));
  const draw = () => {
    fx.draw(w, { t: 1.1, alpha: 0, weaponAt: () => socket });
    const geo = (fx.group.children[0] as Mesh).geometry;
    return Array.from(geo.getAttribute('position').array.slice(0, 3 * (1 + 9 * 28)));
  };
  w.clock[0] = 60;
  w.seats.weapon[0] = EL.lightning;
  w.events = [{ tick: 60, kind: 'move', who: 0, x: 0, y: 0, x2: 5, y2: 0, text: 'lash', look: EL.lightning }];
  fx.afterStep(w);
  const first = draw();
  expect(first.slice(0, 3)).toEqual([2, 1.5, -3]);
  fx.rewind(59);
  fx.afterStep(w);
  expect(draw()).toEqual(first);
  socket.y = 2;
  expect(draw().slice(0, 3)).toEqual([2, 2, -3]);
  fx.reset();
  w.seats.weapon[0] = EL.arcane;
  w.seats.specT[0] = 30;
  expect(draw().slice(-3)).toEqual([2, 2, -3]);
  fx.dispose();
});

it('draws a held plain blade out of its hilt, charged or not, even held straight up', () => {
  const fx = new WeaponFx(() => 0),
    w = world(),
    s = w.seats;
  s.weapon[0] = EL.sigil;
  s.active[0] = 1;
  const drawn = (t: number, held: number, tip: Vector3 | null) => {
    s.handT[0] = held;
    fx.draw(w, { t, alpha: 0, weaponAt: () => tip && tip.clone(), weaponBase: () => new Vector3(0, 1, 0) });
    const geo = (fx.group.children[0] as Mesh).geometry, pos = geo.getAttribute('position');
    const n = geo.drawRange.count, at = Array.from({ length: n }, (_, k) => geo.index!.getX(k));
    return at.map((k) => [pos.getX(k), pos.getY(k), pos.getZ(k)]).flat();
  };
  expect(drawn(2, 0, new Vector3(1, 1, 0)).length).toBeGreaterThan(0);
  expect(fx.group.children.length && drawn(2, 0, null).length).toBe(0);
  for (const held of [0, 60, 200]) for (const tip of [new Vector3(1, 1, 0), new Vector3(0, 2, 0)]) expect(drawn(2, held, tip).every(Number.isFinite)).toBe(true);
  fx.dispose();
});
