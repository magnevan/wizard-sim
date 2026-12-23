/** The last wave's outages across a full party (view3d/battery.ts). */
import { expect, it } from 'vitest';
import { ROOMS, loadRoom, siteOf } from '@wizard-sim/sim';
import { suppliedAt } from '../src/view3d/battery';

await loadRoom('opening');

it('never starves all four lotuses at once, though each goes dark often', () => {
  const site = siteOf(ROOMS.opening), all: string[] = [], dark = [0, 0, 0, 0];
  let n = 0;
  for (let t = 5; t < 905; t += 1 / 30, n++) {
    const fed = site.towers.map((_, k) => suppliedAt(site, k, t));
    fed.forEach((v, k) => { if (v < 0.5) dark[k]++; });
    if (Math.max(...fed) < 0.6) all.push(t.toFixed(1));
  }
  expect(all).toEqual([]);
  for (const d of dark) expect(d / n).toBeGreaterThan(0.25);
});
