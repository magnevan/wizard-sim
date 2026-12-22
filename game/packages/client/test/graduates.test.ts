// The graduates' run out of the start court (view3d/teaching.ts): beside each other, never inside each other (#562).
import { expect, it } from 'vitest';
import { benchAt, createWorld, leadRoutes, LEAD_GUARD, loadRoom, routePoint } from '@wizard-sim/sim';
import { graduateRun } from '../src/view3d/teaching';

it('keeps the graduates two bodies apart all the way out, and clear of where the guard stops', async () => {
  await loadRoom('opening');
  const w = createWorld(7, 1, { room: 'opening' }), at = benchAt(w)!, [gx, gy] = routePoint(leadRoutes(w.def)[LEAD_GUARD]!, 0);
  let apart = Infinity, guard = Infinity, together = 0, left = 0;
  for (let t = 0; t < 30; t += 1 / 60) {
    const run = [0, 1].map((n) => graduateRun(n, at, t));
    if (run[0] && run[1]) { together++; apart = Math.min(apart, Math.hypot(run[0].x - run[1].x, run[0].y - run[1].y)); }
    for (const g of run) if (g) guard = Math.min(guard, Math.hypot(g.x - gx, g.y - gy));
    left = run.filter(Boolean).length;
  }
  expect(together).toBeGreaterThan(300);
  expect(apart).toBeGreaterThan(2);
  expect(guard).toBeGreaterThan(1);
  expect(left).toBe(0);   // in at the gate hall
});
