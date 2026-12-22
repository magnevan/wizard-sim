import { expect, test } from 'vitest';
import * as THREE from 'three';
import { EL, EV, WALL, createWorld, type SimEvent } from '@wizard-sim/sim';
import { damageWall } from '../../sim/src/walls';
import { Standins } from '../src/view3d/fx/standins';
import { FAMILIES, StandinNotes, type Family } from '../src/view3d/fx/standins-notes';

test.each([WALL.rock, WALL.ice])('cast wall %i grows, fractures and sheds debris only until rewind', type => {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
  const s = new Standins(), cam = new THREE.PerspectiveCamera();
  cam.position.set(2, 7, 10);
  const wl = w.walls;
  wl.type[0] = type;
  wl.owner[0] = 0;
  wl.x1[0] = 1; wl.x2[0] = 2;
  wl.y1[0] = wl.y2[0] = 1;
  wl.born[0] = 60;
  wl.hp[0] = wl.maxHp[0] = 100;
  const draw = (t: number) => {
    s.draw(w, { t, alpha: 0, localSeat: -1, cam });
    const b = s.batch;
    for (const buf of [b.solidBuf, b.stoneBuf, b.tintBuf, b.glowBuf]) {
      expect(buf.pos.subarray(0, buf.n * 3).every(Number.isFinite)).toBe(true);
      expect(buf.col.subarray(0, buf.n * 4).every(Number.isFinite)).toBe(true);
    }
    return b.counts;
  };
  const before = draw(0.9), whole = draw(2);
  expect(whole.solid + whole.tint).toBeGreaterThan(before.solid + before.tint);
  wl.hp[0] = 30;
  expect(draw(2).glow).toBeGreaterThan(whole.glow);
  wl.els[EL.fire - 1] = 1;
  draw(2);
  w.clock[0] = 120;
  damageWall(w, 0, 100);
  s.afterStep(w);
  const broken = draw(2.2);
  s.rewind(119);
  expect(draw(2.2).solid).toBeLessThan(broken.solid);
  s.dispose();
});

test('a hedge catches light from Fire only, once a blaze, and a rewind puts it out', () => {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
  const s = new Standins(), cam = new THREE.PerspectiveCamera(), wl = w.walls;
  cam.position.set(2, 7, 10);
  wl.type[0] = WALL.rock; wl.owner[0] = 0; wl.born[0] = 60;
  wl.x1[0] = 1; wl.x2[0] = 3; wl.y1[0] = wl.y2[0] = 1;
  wl.hp[0] = wl.maxHp[0] = 100;
  const draw = () => s.draw(w, { t: 2.3, alpha: 0, localSeat: -1, cam });
  const plant = (s as unknown as { hedges: { plant: { verts: number; mesh: THREE.Mesh } } }).hedges.plant;
  draw();
  expect(plant.verts, 'a plain rock wall is no plant').toBe(0);
  const stone = s.batch.counts.solid;
  wl.els[EL.life - 1] = 1;
  draw();
  const whole = plant.verts;
  expect(whole).toBeGreaterThan(1000);
  expect(s.batch.counts.solid, 'no rock under it').toBeLessThan(stone);
  wl.hp[0] = 40;
  draw();
  expect(plant.verts, 'hurt, it has fewer leaves').toBeLessThan(whole);
  const blazes = () => (s as unknown as { hedges: { blazes: { length: number } } }).hedges.blazes.length;
  const blow = (fire: number, tick: number) => { w.clock[0] = tick; w.events.length = 0; damageWall(w, 0, 1, fire, 2, 0); s.afterStep(w); };
  blow(0, 120);
  expect(blazes()).toBe(0);
  blow(1, 121); blow(1, 122);
  expect(blazes()).toBe(1);
  const b = s.batch;
  const spots = () => { draw(); return Array.from((plant.mesh.geometry.getAttribute('position') as THREE.BufferAttribute).array.subarray(0, plant.verts * 3)); };
  const hit = spots();
  expect(hit.every(Number.isFinite)).toBe(true);
  for (const buf of [b.solidBuf, b.tintBuf, b.glowBuf, b.veilBuf]) {
    expect(buf.pos.subarray(0, buf.n * 3).every(Number.isFinite)).toBe(true);
    expect(buf.col.subarray(0, buf.n * 4).every(Number.isFinite)).toBe(true);
  }
  s.rewind(120);
  expect(blazes()).toBe(0);
  // the blow at 120 still shakes it; rewound past that, it stands still again
  const shaken = spots();
  s.rewind(119);
  const still = spots();
  expect(Math.max(...still.map((x, i) => Math.abs(x - shaken[i])))).toBeGreaterThan(0.01);
  s.dispose();
});

test('debris follows the sim\'s wall events (a break, a wall run out), not a burst\'s size', () => {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
  const notes = new StandinNotes(Object.fromEntries(FAMILIES.map((f) => [f, false])) as Record<Family, boolean>, () => false);
  const burst = (x: number, ev?: number): SimEvent => ({ tick: w.clock[0], kind: 'burst', who: -1, x, y: 1, amount: 0.8, look: EL.earth, ev });
  w.events.push(burst(1, EV.wallBreak), burst(3, EV.wallExpired), burst(5));
  notes.afterStep(w);
  expect(notes.recs.filter((r) => r.kind === 'wallBreak').map((r) => r.x)).toEqual([1, 3]);
});
