/**
 * The effects' rehearsal (view3d/fx/rehearsal.ts): every cast it lists goes off in its world, so a rules change that
 * renames or reshapes a spell can't quietly drop an effect from the loading screen's warm-up.
 */
import { describe, expect, test } from 'vitest';
import { MAX_SEATS } from '@wizard-sim/sim';
import { PERIOD } from '../src/demo';
import { REHEARSAL, Rehearsal } from '../src/view3d/fx/rehearsal';

describe('rehearsal', () => {
  test('casts every spell it lists', () => {
    const r = new Rehearsal(), cast = new Set<string>();
    let tick = 0;
    while (r.advance((w) => {
      for (const e of w.events) if (e.kind === 'cast' && e.who >= 0 && e.who < MAX_SEATS) cast.add(`${e.who}:${Math.floor((tick - e.who * 37) / PERIOD)}`);
      tick++;
    }));
    expect(tick).toBe(r.ticks);
    const missing: string[] = [];
    REHEARSAL.forEach((s, seat) => s.split(';').forEach((recipe, i) => { if (!cast.has(`${seat}:${i}`)) missing.push(`seat ${seat}: ${recipe}`); }));
    expect(missing).toEqual([]);
  });
});
