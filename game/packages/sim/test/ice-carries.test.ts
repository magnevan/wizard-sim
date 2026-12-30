import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import { KIND, createWorld } from '../src';
import { compile } from '../src/compile';
import { fireSpell } from '../src/effects';

// An Ice ring or burst spreads nothing past what it hits (design/2026-12-10-ice-rings-no-spread): a goblin just
// outside the ring, next to one inside it, is untouched whatever the ring carries. Cold and Water still mark the
// struck bodies for the view's shard landings.
function cast(q: Element[], cast: 'area' | 'conjure'): { inside: number; outside: number; pops: number } {
  const w = createWorld(1, 1, { dummies: false });
  const b = w.bodies;
  b.x[0] = 0; b.y[0] = 0;
  const put = (i: number, x: number): void => { b.kind[i] = KIND.dummy; b.team[i] = 2; b.x[i] = x; b.y[i] = 0; b.r[i] = 0.5; b.hp[i] = b.maxHp[i] = 400; };
  // the ring's reach is 4.2 u plus the body's 0.5; the burst's cone of three runes 7.8 u plus the same: each "inside" body is in, the other just past it
  const [a, o] = cast === 'area' ? [4.1, 5.3] : [7.6, 8.6];
  put(4, a); put(5, o);
  fireSpell(w, 0, compile(q, cast), 0, a, 0, 1);
  return { inside: 400 - b.hp[4], outside: 400 - b.hp[5], pops: w.events.filter((e) => e.kind === 'move' && e.text === 'pop').length };
}

describe('Ice rings and bursts carrying an element', () => {
  it('a plain Ice ring hits only inside it', () => {
    const r = cast(['ice'], 'area');
    expect(r.inside).toBeGreaterThan(0);
    expect(r.outside).toBe(0);
    expect(r.pops).toBe(0);
  });
  it('with Arcane or Lightning, no burst or chain reaches the neighbour', () => {
    for (const el of ['arcane', 'lightning'] as const) {
      const r = cast(['ice', el], 'area');
      expect(r.inside).toBeGreaterThan(0);
      expect(r.outside).toBe(0);
      expect(r.pops).toBe(0);
    }
  });
  it('with Cold or Water, nothing past the hit, but the view still hears of it', () => {
    for (const el of ['cold', 'water'] as const) {
      const r = cast(['ice', el], 'area');
      expect(r.outside).toBe(0);
      expect(r.pops).toBe(1);
    }
  });
  it('the Ice burst carrying Arcane does not burst round what it strikes', () => {
    const r = cast(['ice', 'ice', 'arcane'], 'conjure');
    expect(r.inside).toBeGreaterThan(0);
    expect(r.outside).toBe(0);
    expect(r.pops).toBe(0);
  });
});
