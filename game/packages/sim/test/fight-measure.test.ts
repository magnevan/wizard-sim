import { describe, expect, it } from 'vitest';
import type { Film, Unit } from '../../../tools/fights/film';
import { measure } from '../../../tools/fights/measure';

// films drawn by hand: the wizard stands at 0, 0 for 20 s, and each test puts one thing round them
const SECS = 20, each = <T>(from: number, make: (t: number) => T): T[] => Array.from({ length: Math.round((SECS - from) * 10) + 1 }, (_, k) => make(Math.round((from + k / 10) * 10) / 10));
const unit = (id: number, kind: string, x: number, y: number, max: number, from = 0): Unit => ({ id, kind, max, r: 0.4, at: each(from, (t) => [t, x, y, max]) });
const film = (more: Partial<Film>): Film => ({ secs: SECS, you: { max: 100, most: 100, at: each(0, (t) => [t, 0, 0, 100, 7, 100]) }, units: [], casts: [], kept: [], marks: [], on: [], hurt: [], shots: [], blows: [], held: [], dealt: [], healed: [], rock: [], falls: [], ...more });

describe('what a filmed fight asked of the wizard', () => {
  it('finds nothing in a fight that never comes near', () => {
    const m = measure(film({ units: [unit(0, 'swarmer', 30, 0, 30)] }));
    expect(Object.values(m.level)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(m.lost).toBe(0); expect(m.tail).toBe(SECS);
  });
  it('tells blows from shots, and a shot that flies by from one far off', () => {
    const near = measure(film({ units: [unit(0, 'caster', 10, 0, 68)], shots: [[1, 2, 0, 10, 0, 0, 0], [5, 6, 0, 10, 0, -4, 1], [9, 10, 0, 10, 0, 6, 9]], hurt: [[2, 0, 16], [15, -1, 4]] }));
    expect(near.raw.far).toBe(2 / 30 * 60); expect(near.raw.close).toBe(0);
    expect(near.by).toEqual({ blows: 0, shots: 0.16, ground: 0.04 });
    const hand = measure(film({ units: [unit(0, 'swarmer', 1, 0, 30)], hurt: [[2, 0, 5]] }));
    expect(hand.level.close).toBe(3); expect(hand.by.blows).toBe(0.05);
  });
  it('sees no way out in a lane shut at both ends, and one when an end is open', () => {
    const rock: Film['rock'] = [[-20, -2, 20, -2], [-20, 2, 20, 2]], ends = [unit(0, 'brute', 4, 0, 345), unit(1, 'brute', -4, 0, 345)];
    expect(measure(film({ rock, units: ends })).raw.escape).toBe(1);
    expect(measure(film({ units: ends })).raw.escape).toBe(0);
  });
  it('counts arms that hold as no way out', () => {
    const m = measure(film({ units: [unit(0, 'grabber', 8, 0, 90)], held: [[4, 7, 0]] }));
    expect(m.held).toBeCloseTo(3); expect(m.stuck).toBeCloseTo(3, 0);
  });
  it('knows who stands behind whom, who helps, and who came late', () => {
    const m = measure(film({ units: [unit(0, 'shieldbearer', 5, 0, 100), unit(1, 'shaman', 9, 0, 50), unit(2, 'swarmer', 30, 30, 50, 10)] }));
    expect(m.raw.cover).toBe(1); expect(m.raw.helped).toBe(1); expect(m.raw.grows).toBe(0.25);
  });
  it('counts heavy blows at the wizard, not those across the field', () => {
    const units = [unit(0, 'brute', 3, 0, 345), unit(1, 'brute', 25, 0, 345), unit(2, 'swarmer', 1, 0, 30)];
    expect(measure(film({ units, blows: [[2, 0, 0], [4, 1, 0], [6, 2, 1]] })).raw.react).toBe(2);
  });
  it('counts a shot the wizard stepped out of the way of, and a charge that missed', () => {
    const you: Film['you'] = { max: 100, most: 100, at: each(0, (t) => [t, 0, Math.max(0, Math.min(4, (t - 1.5) * 8)), 100, 7, 100]) };
    expect(measure(film({ you, units: [unit(0, 'caster', 10, 0, 68)], shots: [[1, 2, 0, 10, 0, -10, 0]] })).raw.far).toBe(2);
    expect(measure(film({ units: [unit(0, 'dead-knight', 8, 0, 345)], blows: [[2, 0, 0]] })).raw.react).toBe(2);
  });
  it('hears a drum only while somebody is at it, and books a slam as a blow while an arrow flies', () => {
    const drum = unit(0, 'wardrum', 12, 0, 90);
    expect(measure(film({ units: [drum] })).raw.helped).toBe(0);
    expect(measure(film({ units: [drum, unit(1, 'swarmer', 13, 0, 30)] })).raw.helped).toBe(1);
    const rider = measure(film({ units: [unit(0, 'carrier', 2, 0, 345)], shots: [[1, 3, 0, 2, 0, 30, 0]], hurt: [[1.5, 0, 30]] }));
    expect(rider.by).toEqual({ blows: 0.3, shots: 0, ground: 0 });
  });
  it('leaves out what came before the fight began, and finds the best moment', () => {
    const down = (id: number, t: number): Unit => ({ ...unit(id, 'swarmer', 20, id, 30), at: unit(id, 'swarmer', 20, id, 30).at.filter((q) => q[0] < t), died: [t, 20, id] });
    const m = measure(film({ units: [down(0, 12), down(1, 12.5), down(2, 13), down(3, 19)], hurt: [[2, -1, 50]], dealt: [[12, 0, 30], [12.5, 1, 30], [13, 2, 30], [19, 3, 30]] }), 10);
    expect(m.secs).toBe(10); expect(m.lost).toBe(0); expect(m.felled).toBe(3); expect(m.swept).toBe(0.75); expect(m.mopping).toBeCloseTo(6, 0);
  });
});
