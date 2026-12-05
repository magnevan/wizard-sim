/**
 * Shield's force field (view3d/fx/force-field.ts): a barrier cast through the real sim draws, goblins hitting it leave
 * hit records (EV.wallHit), a replayed step adds none twice, and a rewind drops what came after.
 */
import { describe, expect, test } from 'vitest';
import { ARCH, KEYED_EL, MAX_SEATS, NO_INPUT, QUEUE_MAX, createWorld, devRefillRunes, devSpawnEnemy, step } from '@wizard-sim/sim';
import { demoInput, parseDemo } from '../src/demo';
import { ForceFields } from '../src/view3d/fx/force-field';

describe('force field', () => {
  test('draws a barrier, records its hits once, rewinds', () => {
    const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
    w.bodies.x[0] = -4; w.bodies.y[0] = 0;
    w.mode = { ...w.mode, runeMax: (_w, _i, id) => (id > KEYED_EL ? 0 : QUEUE_MAX) };
    devRefillRunes(w, 0);
    for (const [x, y] of [[-5, -5.5], [-3, -5.5], [-4, -6.5]]) devSpawnEnemy(w, ARCH.swarmer, x, y);
    const d = parseDemo('shield/place@-4,-2.5')!, f = new ForceFields();
    const hits = () => (f as unknown as { hits: { tick: number }[] }).hits;
    let drawn = false, castAt = -1;
    for (let k = 0; k < 360; k++) {
      step(w, Array.from({ length: MAX_SEATS }, (_, p) => (p === 0 && castAt < 0 ? demoInput(w, k, 0, d) : NO_INPUT)));
      if (castAt < 0 && w.events.some((e) => e.kind === 'cast' && e.who === 0)) castAt = k;
      f.afterStep(w);
      const n = hits().length;
      f.afterStep(w);   // the same step again, as a replay would
      expect(hits().length).toBe(n);
      f.update(w, w.clock[0] / 60, () => 0, null);
      drawn ||= f.group.visible;
    }
    expect(drawn).toBe(true);
    expect(hits().length).toBeGreaterThan(0);
    const first = Math.min(...hits().map((h) => h.tick));
    w.clock[0] = first;
    f.rewind(w);
    expect(hits().every((h) => h.tick <= first)).toBe(true);
  });
});
