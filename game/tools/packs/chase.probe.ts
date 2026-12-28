/**
 * Archers after a wizard who runs from them and then turns: how far behind they are, and how many one blast or one beam would hit.
 * npx vitest run --config vitest.probe.config.ts tools/packs/chase.probe.ts (SET='run=2.4,abreast=4' tries other numbers)
 */
import { it } from 'vitest';
import { ARCH, HUNT, KIND, MAX_SEATS, NO_INPUT, createWorld, loadRoom, spawnEnemy, step } from '../../packages/sim/src';

it('chase', async () => {
  await loadRoom('foes');
  const set = Object.fromEntries((process.env.SET ?? '').split(',').filter(Boolean).map((q) => q.split('=')));
  if (set.run) HUNT.run.caster = +set.run;
  if (set.abreast) HUNT.abreast = +set.abreast;
  for (const n of [3, 5]) for (const way of ['straight', 'circle']) {
    const sum = { gap: 0, blast: 0, beam: 0, hits: 0 }; let ticks = 0;
    for (let seed = 0; seed < 8; seed++) {
      const w = createWorld(seed + 1, 1, { room: 'foes', dummies: false }), b = w.bodies;
      for (let i = MAX_SEATS; i < b.kind.length; i++) b.kind[i] = KIND.none;
      b.x[0] = b.y[0] = 0;
      if (way === 'straight') b.x[0] = -18;
      for (let k = 0; k < n; k++) spawnEnemy(w, ARCH.caster, b.x[0] - 5 + ((seed * 3 + k * 5) % 7) * 0.4, (k - (n - 1) / 2) * 2.5);
      for (let t = 0; t < 60 * 7; t++) {
        const a = way === 'straight' ? 0 : t / 60 / 9 * 2 * Math.PI, inp = { ...NO_INPUT, moveX: Math.round(127 * Math.cos(a)), moveY: Math.round(127 * Math.sin(a)), aimX: 32 };
        b.hp[0] = b.maxHp[0];
        step(w, Array.from({ length: MAX_SEATS }, (_, p) => (p === 0 ? inp : NO_INPUT)));
        sum.hits += w.events.filter((e) => e.kind === 'hit' && e.who === 0).length;
        if (t < 60 * 3) continue;
        const us = Array.from({ length: n }, (_, k) => MAX_SEATS + k), far = (i: number, j: number) => Math.hypot(b.x[i] - b.x[j], b.y[i] - b.y[j]);
        ticks++;
        sum.gap += us.reduce((q, i) => q + far(i, 0), 0) / n;
        sum.blast += Math.max(...us.map((i) => us.filter((j) => far(i, j) <= 2.5).length));
        sum.beam += Math.max(...us.map((i) => { const d = far(i, 0), ux = (b.x[i] - b.x[0]) / d, uy = (b.y[i] - b.y[0]) / d; return us.filter((j) => { const x = b.x[j] - b.x[0], y = b.y[j] - b.y[0]; return x * ux + y * uy > 0 && Math.abs(x * uy - y * ux) < 0.8; }).length; }));
      }
    }
    console.log(`${n} archers, ${way}: ${(sum.gap / ticks).toFixed(1)} u behind, ${(sum.blast / ticks).toFixed(1)} in one blast, ${(sum.beam / ticks).toFixed(1)} on one line, ${(sum.hits / 8).toFixed(1)} hits`);
  }
});
