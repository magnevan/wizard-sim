import { expect, test } from 'vitest';
import * as THREE from 'three';
import { EL, WALL, createWorld } from '@wizard-sim/sim';
import { damageWall } from '../../sim/src/walls';
import { Standins } from '../src/view3d/fx/standins';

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
