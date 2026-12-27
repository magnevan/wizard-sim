import * as THREE from 'three';
import { expect, test, vi } from 'vitest';
import { createWorld, EL, MAX_SEATS, N_EL } from '@wizard-sim/sim';
import { Standins } from '../src/view3d/fx/standins';
import { auraStrength } from '../src/view3d/fx/sigil-body';

function setup() {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
  const fx = new Standins(), cam = new THREE.PerspectiveCamera(), mesh = new THREE.Mesh();
  cam.position.set(2, 7, 10);
  w.seats.aura[0] = 240;
  const draw = () => fx.draw(w, { t: w.clock[0] / 60, alpha: 0, localSeat: -1, cam, wardMesh: () => mesh });
  return { w, fx, draw };
}

test('Bulldoze keeps ground coordinates across a cell boundary and a rewind', () => {
  const { w, fx, draw } = setup();
  w.seats.auraEls[EL.earth - 1] = 1;
  const balls = vi.spyOn(fx.batch, 'ball');
  const stones = (x: number, tick: number) => {
    w.clock[0] = tick;
    w.bodies.x[0] = x;
    balls.mockClear();
    draw();
    return balls.mock.calls.filter(args => args[5]).map(([px, , pz]) => [px, pz]);
  };
  const first = stones(-0.12, 60), next = stones(0.12, 64);
  expect(next.filter(([x, z]) => first.some(([u, v]) => x === u && z === v)).length).toBeGreaterThan(15);
  expect(next).not.toEqual(first);
  expect(stones(-0.12, 60)).toEqual(first);
  fx.dispose();
});

test('Haste echoes rewind with the trail and hide when Haste ends', () => {
  const { w, fx, draw } = setup();
  const echoes = (tick: number) => {
    w.clock[0] = tick;
    draw();
    const shifts: number[][] = [];
    fx.group.traverseVisible(o => {
      if (o.name === 'haste.echo') {
        const material = (o as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material;
        shifts.push(material.uniforms.shift.value.toArray());
      }
    });
    return shifts;
  };
  w.bodies.vx[0] = 5;
  for (let tick = 1; tick <= 65; tick++) {
    w.clock[0] = tick;
    w.bodies.x[0] += 5 / 60;
    fx.afterStep(w);
  }
  const first = echoes(45);
  expect(first.length).toBeGreaterThan(1);
  expect(echoes(60)).not.toEqual(first);
  expect(echoes(45)).toEqual(first);
  // Input velocity persists against a wall, but the wearer has stopped.
  const ribbons = vi.spyOn(fx.batch, 'ribbon');
  w.clock[0] = 66;
  fx.afterStep(w);
  expect(echoes(66)).toEqual([]);
  expect(ribbons).not.toHaveBeenCalled();
  expect(echoes(45)).toEqual(first);
  w.seats.aura[0] = 0;
  expect(echoes(46)).toEqual([]);
  fx.dispose();
});

test('a buff alone is drawn whole, a mix too, and several kinds on one wizard each fainter', () => {
  const { w, fx } = setup();
  /** The strength with these buffs on, each a list of elements (none for Haste). */
  const drawn = (...buffs: number[][]): number => {
    w.seats.aura.fill(0); w.seats.auraEls.fill(0);
    buffs.forEach((els, p) => { w.seats.aura[p * MAX_SEATS] = 240; for (const e of els) w.seats.auraEls[p * MAX_SEATS * N_EL + e - 1] = 1; });
    return auraStrength(w, 0);
  };
  for (const alone of [[EL.fire], [EL.fire, EL.life], [EL.arcane, EL.cold], []]) expect(drawn(alone)).toBe(1);
  expect(drawn([EL.fire], [EL.fire])).toBe(1); // the same buff twice
  expect(drawn([EL.fire, EL.water], [EL.life])).toBe(1); // Steam is a cloud of its own
  const two = drawn([EL.fire], [EL.life]), three = drawn([EL.fire], [EL.life], [EL.arcane]), four = drawn([EL.fire], [EL.life], [EL.arcane], []);
  expect([two, three, four].map((x) => Number(x.toFixed(2)))).toEqual([0.55, 0.39, 0.31]);
  drawn([EL.fire], [EL.life]); w.seats.aura[MAX_SEATS] = 1;
  expect(auraStrength(w, 0)).toBeGreaterThan(0.95); // one about to end lets the other back up
  fx.dispose();
});

test('Fire aura stops feeding the fluid when the fire turns to Steam or the buff expires', () => {
  const { w, fx, draw } = setup();
  const flames = fx.fireAuras;
  w.seats.auraEls[EL.fire - 1] = 1;
  draw();
  expect(flames.has(0)).toBe(true);
  const source = flames.get(0)!;
  expect(source.at!(source.x, source.z)).toBe(0);
  expect(source.at!(source.x + 2.25, source.z)).toBeGreaterThan(0.7);
  expect(source.emits?.some((e) => e.hot > 0 && e.v[1] > 0)).toBe(true);
  w.seats.auraEls[EL.water - 1] = 1;
  draw();
  expect(flames.has(0)).toBe(false);
  w.seats.auraEls[EL.fire - 1] = 2;
  draw();
  expect(flames.has(0)).toBe(true);
  w.seats.aura[0] = 0;
  draw();
  expect(flames.has(0)).toBe(false);
  fx.dispose();
});
