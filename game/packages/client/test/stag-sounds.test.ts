import { DEER_DOES, NO_INPUT, MAX_SEATS, T, createWorld, deerNow, glowsNow, step, stonesNow } from '@wizard-sim/sim';
import { expect, it } from 'vitest';
import { StagSounds } from '../src/audio/stag-sounds';
import { seeded } from '../src/audio/variation';

it('the stag as it hits a stone and each lamp it puts out is heard once, and nothing else before the wolves', () => {
  const w = createWorld(7, 1, { room: 'stag', checkpoint: 'start' }), b = w.bodies, s = new StagSounds(seeded(3)), idle = Array.from({ length: MAX_SEATS }, () => NO_INPUT), m = stonesNow(w)[5];
  let out = 0, crash = 0, beats = 0, lit = glowsNow(w).filter((l) => l.lit).length, x = m.x * 0.81, y = m.y * 0.81, ux = 0, uy = 0, lay = false;
  s.step(w);
  for (let k = 0; k < T(30) && !lay; k++) {
    const g = deerNow(w, 0), aside = g.does === DEER_DOES.charges ? 3.4 : 0;
    if (g.does === DEER_DOES.paws) { const d = Math.hypot(m.x - g.x, m.y - g.y); ux = (m.x - g.x) / d; uy = (m.y - g.y) / d; x = m.x - ux * 2.6; y = m.y - uy * 2.6; }
    b.hp[0] = b.maxHp[0]; b.x[0] = x - uy * aside; b.y[0] = y + ux * aside; b.kx[0] = b.ky[0] = 0;
    step(w, idle);
    const now = glowsNow(w).filter((l) => l.lit).length;
    if (now !== lit) { out++; lit = now; }
    lay = deerNow(w, 0).does === DEER_DOES.lies;
    if (lay) crash++;
    const made = s.step(w); beats += made.length;
    for (const q of made) expect(q.make()).toBeTruthy();
  }
  expect(crash).toBe(1);
  expect(beats).toBe(out + crash);
  expect(s.step(w)).toEqual([]);
});
