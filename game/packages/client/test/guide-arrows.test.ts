// The gold arrows on the ground (view3d/guide.ts): they point at the road, never through what stands between.
import { expect, it } from 'vitest';
import { LEAD_GUARD, clearWay, createWorld, leadRoutes, loadRoom, routeAt } from '@wizard-sim/sim';
import { arrowTo } from '../src/view3d/guide';

it('point at a place on the road with nothing in between, along it and off it, and back to it from behind the garden\'s railing', async () => {
  await loadRoom('opening');
  const w = createWorld(3, 1, { room: 'opening' }), r = leadRoutes(w.def)[LEAD_GUARD]!, bad: string[] = [];
  let ahead = 0, all = 0;
  for (let x = 0; x <= 41; x += 1.5) for (let y = 4; y <= 16; y += 1.5) {
    const mine = routeAt(r, x, y), to = arrowTo(w, r, x, y, mine);
    if (!to || !clearWay(w, x - 0.3, y, x + 0.3, y)) continue;
    all++;
    if (!clearWay(w, x, y, to[0], to[1])) bad.push(`${x},${y}`);
    if (routeAt(r, ...to) > mine) ahead++;
  }
  expect(bad).toEqual([]);
  expect(ahead).toBeGreaterThan(all / 2);
  // by the bent railing the road is nearest on its far side, where it comes back up
  const mine = routeAt(r, 40, 9), to = arrowTo(w, r, 40, 9, mine)!;
  expect(routeAt(r, ...to)).toBeLessThan(mine);
  expect(to[1]).toBeGreaterThan(15);
});
