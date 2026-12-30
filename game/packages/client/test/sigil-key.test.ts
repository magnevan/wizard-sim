import { describe, expect, it } from 'vitest';
import { CASTING, EL, MAX_BIND, STRUCT, T, bindMax, createWorld, type World } from '@wizard-sim/sim';
import { sigilClasses, sigilPool } from '../src/painted-hud';

/** Seat 0 with `held` auras on itself and these Bindings cooling (share of the way back). */
function sigils(held: number, ...back: number[]): World {
  const w = createWorld(1, 4, { dummies: false }), s = w.seats;
  for (let n = 0; n < held; n++) { s.aura[n * s.active.length] = T(STRUCT.auraTime); s.auraBy[n * s.active.length] = 0; s.auraEls[n * s.active.length * (s.auraEls.length / s.aura.length) + EL.life - 1] = 1; }
  back.forEach((k, n) => { s.bindCool[n] = Math.round(T(CASTING.bindCooldown) * (1 - k)); });
  s.bindHeld[0] = held;
  return w;
}
const key = (w: World, queued = false): string => sigilClasses(w, 0, sigilPool(w, 0), queued).trim();

describe('the Sigil key', () => {
  it('counts the free ones as whole runes, and the soonest to come back as a part of one', () => {
    const all = bindMax(sigils(0), 0);
    expect(all).toBeGreaterThan(2); expect(all).toBeLessThanOrEqual(MAX_BIND);
    expect(sigilPool(sigils(0), 0)).toEqual({ v: all, limit: all });
    expect(sigilPool(sigils(1), 0)).toEqual({ v: all - 1, limit: all - 1 });
    const p = sigilPool(sigils(1, 0.25, 0.75), 0);
    expect(p.v).toBeCloseTo(all - 3 + 0.75); expect(p.limit).toBe(all - 2);
  });

  it('is grey with none free, glows while a queued one waits, also with a weapon in hand', () => {
    const all = bindMax(sigils(0), 0);
    expect(key(sigils(0))).toBe(''); expect(key(sigils(1, 0.5))).toBe('part');
    expect(key(sigils(all))).toBe('none'); expect(key(sigils(all - 1, 0.5))).toBe('none');
    expect(key(sigils(all - 1, 0.5), true)).toBe('none want');
    const armed = sigils(all - 1); armed.seats.weapon[0] = EL.fire; armed.seats.bindHeld[0] = all;
    expect(key(armed)).toBe('none'); expect(key(armed, true)).toBe('none');
    armed.seats.bindHeld[0] = all - 1; armed.seats.aura.fill(0, armed.seats.active.length * (all - 2)); armed.seats.bindCool[0] = 60;
    expect(key(armed, true)).toBe('none want');
  });
});
