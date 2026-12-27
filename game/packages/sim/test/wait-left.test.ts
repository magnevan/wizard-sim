/** waitLeft says when a queued spell can go and when its last rune is in, to the tick. why: design/2026-12-27-a-ring-shows-the-wait */
import { describe, expect, it } from 'vitest';
import { CASTING, EL, MAX_BIND, NO_INPUT, T, createWorld, freeBindings, paidSlots, queueOf, step, waitLeft, type World } from '../src';

const tick = (w: World, press0 = 0) => step(w, [{ ...NO_INPUT, press0 }, NO_INPUT, NO_INPUT, NO_INPUT]);
/** A wizard with `have` runes (none of the rest) who queues `els`. */
function queued(have: Partial<Record<keyof typeof EL, number>>, els: (keyof typeof EL)[]): World {
  const w = createWorld(3, 1, { room: 'practice' });
  for (let id = 1; id <= 9; id++) if (id !== EL.shield && id !== EL.sigil) w.seats.runes[id - 1] = 0;
  for (const [el, n] of Object.entries(have)) w.seats.runes[EL[el as keyof typeof EL] - 1] = n!;
  for (const el of els) { tick(w, EL[el]); tick(w); }
  return w;
}
/** Ticks until `there`. */
const until = (w: World, there: () => boolean): number => { let n = 0; while (!there() && n < 3000) { tick(w); n++; } return n; };
const oneOfEach = (w: World) => { const q = queueOf(w, 0), p = paidSlots(w, 0); return q.every((el) => q.some((e, k) => e === el && p[k])); };
const paid = (w: World) => paidSlots(w, 0).every(Boolean);

describe('waitLeft', () => {
  it('is nothing with every rune paid, or nothing queued', () => {
    expect(waitLeft(queued({}, []), 0)).toBeNull();
    expect(waitLeft(queued({ fire: 2 }, ['fire', 'fire']), 0)).toBeNull();
  });

  it.each([
    ['one rune', { fire: 0.3 }, ['fire']],
    ['two elements, one there', { water: 1 }, ['water', 'life']],
    ['two elements at once', { cold: 0.5 }, ['cold', 'arcane']],
    ['three of one', {}, ['life', 'life', 'life']],
    ['an Ice', { water: 0.4 }, ['water', 'cold']],
  ] as const)('is right to the tick for %s', (_, have, els) => {
    const w = queued(have, [...els]), at = waitLeft(w, 0)!;
    const first = until(w, () => oneOfEach(w)), all = first + until(w, () => paid(w));
    expect(first).toBeGreaterThan(5);
    expect(Math.abs(at.cast * 60 - first)).toBeLessThanOrEqual(1.5);
    expect(Math.abs(at.full * 60 - all)).toBeLessThanOrEqual(2.5);
    expect(waitLeft(w, 0)).toBeNull();
  });

  it('can go now but still grows with one of three runes there', () => {
    const at = waitLeft(queued({ fire: 1 }, ['fire', 'fire', 'fire']), 0)!;
    expect([at.cast, at.el]).toEqual([0, EL.fire]);
    expect(at.full).toBeGreaterThan(1);
  });

  it('only waits on for a Binding with a weapon in hand, whose own a new weapon takes', () => {
    const w = queued({ fire: 1 }, []);
    for (let j = 0; j < CASTING.bindings - 1; j++) w.seats.bindCool[j] = 90;
    w.seats.weapon[0] = EL.fire; w.seats.weaponUses[0] = 9;
    tick(w, EL.sigil); tick(w, EL.fire);
    const at = waitLeft(w, 0)!;
    expect([at.cast, at.el]).toEqual([0, EL.sigil]);
    expect(at.full).toBeCloseTo(88 / 60, 1);
  });

  it('waits for a Binding under a queued Sigil', () => {
    const w = queued({ fire: 1 }, []);
    for (let j = 0; j < MAX_BIND; j++) w.seats.bindCool[j] = T(CASTING.bindCooldown) - j * 20; // more than it has: a count that shrank
    tick(w, EL.sigil); tick(w, EL.fire);
    const at = waitLeft(w, 0)!, n = until(w, () => freeBindings(w, 0) > 0);
    expect(at.el).toBe(EL.sigil);
    expect(Math.abs(at.cast * 60 - n)).toBeLessThanOrEqual(1);
    expect(waitLeft(w, 0)).toBeNull();
  });
});
