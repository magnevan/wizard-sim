import { expect, it } from 'vitest';
import { ARCH, MAX_SEATS, NO_INPUT, createWorld, step, type Room } from '../src';
import { footNear } from '../src/nav';
import { spawnEnemy } from '../src/spawn';

/** Groves where old trees stand close: a tree, which way the wizard is from it (eighths of a turn) and how far beyond it the three who come for them start (u). */
const SPOTS: [Room, number, number, number, number][] = [
  ['trip', 275, 24, 6, 5], ['trip', 326, 47, 3, 5],
  ['trip2', 208, -39, 0, 11], ['trip2', 197, -46, 2, 5], ['trip2', 197, -46, 6, 5],
];

// A root that reaches almost to the next tree makes one long wall of both, with a slit in it that a brute wedges in.
it.each(SPOTS)('two swarmers and a brute find a way past the old tree of %s at %i,%i (%i, %i u)', (room, tx, ty, eighth, far) => {
  const ux = Math.cos(eighth * Math.PI / 4), uy = Math.sin(eighth * Math.PI / 4), wx = tx + ux * 9, wy = ty + uy * 9;
  const w = createWorld(3 + eighth, 1, { room, dummies: false }), b = w.bodies, own: number[] = [], here = new Set<number>();
  for (let i = MAX_SEATS; i < b.kind.length; i++) b.hp[i] = 0;
  for (const o of [-1.8, 0, 1.8]) {
    const x = tx - ux * far - uy * o, y = ty - uy * far + ux * o;
    if (footNear(w, x, y, wx, wy)) own.push(spawnEnemy(w, o ? ARCH.swarmer : ARCH.brute, x, y));
  }
  expect(own.length).toBeGreaterThan(0);
  for (let t = 0; t < 60 * 30 && here.size < own.length; t++) {
    b.x[0] = wx; b.y[0] = wy; b.hp[0] = b.maxHp[0]; b.downed[0] = 0; b.stun[0] = 0;
    step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT));
    for (const i of own) if (Math.hypot(b.x[i] - wx, b.y[i] - wy) < 4) here.add(i);
  }
  expect(here.size).toBe(own.length);
});
