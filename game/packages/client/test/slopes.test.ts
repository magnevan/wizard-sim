/** The slopes that join a generated land's shelves (world/slopes.ts), by the same rule as the land's compiler (its half: tools/kit/test_slopes.py). */
import { afterEach, describe, expect, it } from 'vitest';
import { joinedAt, lieOver, setSlopes } from '../src/world/slopes';

const M = 1 / 0.6, G = 2;
/** Heights in metres, a row of corners at a time; `wet`: corners under water. */
function land(rows: number[][], wet: number[] = []): void {
  const flat = rows.flat(), v = new DataView(new ArrayBuffer(flat.length * 2)), bits = new Uint8Array(Math.ceil(flat.length / 8));
  flat.forEach((m, k) => v.setInt16(k * 2, Math.round(m * 100), true)); for (const k of wet) bits[k >> 3] |= 1 << (k & 7);
  const b64 = (b: Uint8Array): string => btoa(String.fromCharCode(...b));
  setSlopes({ step: 1.5, steep: 1.2, h: b64(new Uint8Array(v.buffer)), water: b64(bits) }, G, [(rows[0].length - 1) * G, (rows.length - 1) * G]);
}
/** The drawn ground's height at x u from the west edge, m, over the shelf at `shelf` m. */
const height = (x: number, shelf: number): number => shelf + lieOver(x, 1, shelf * M) / M;

describe('slopes between shelves', () => {
  afterEach(() => setSlopes(undefined));
  it('leaves other lands level', () => { expect(lieOver(1, 1, 0)).toBe(0); expect(joinedAt(0, 1, 2, 1, 0, 1.5)).toBe(false); });
  it('draws two joined shelves as one slope, the same from either', () => {
    land([[0.5, 1], [0.5, 1]]);
    expect(joinedAt(0.5, 1, 1.5, 1, 0, 1.5)).toBe(true);
    for (const x of [0.2, 1, 1.8]) { expect(height(x, 0)).toBeCloseTo(0.5 + x / 4, 5); expect(height(x, 1.5)).toBeCloseTo(0.5 + x / 4, 5); }
  });
  it('breaks off where it is steep, each side at its own height', () => {
    land([[0.2, 3.1], [0.2, 3.1]]);
    expect(joinedAt(0.5, 1, 1.5, 1, 0, 3)).toBe(false);
    expect(height(1, 0)).toBeCloseTo(0.2, 5); expect(height(1, 3)).toBeCloseTo(3.1, 5);
  });
  it('keeps turf that hangs out over a cliff up at the brink, not on the ground below', () => {
    land([[3.1, 3.1, 0.2, 0.2], [3.1, 3.1, 0.2, 0.2]]);
    expect(height(4.4, 3)).toBeCloseTo(3.1, 5); expect(height(4.4, 0)).toBeCloseTo(0.2, 5);
  });
  it('joins nothing to water', () => { land([[0.5, 1], [0.5, 1]], [1, 3]); expect(joinedAt(0.5, 1, 1.5, 1, 0, 1.5)).toBe(false); expect(lieOver(1.9, 1, 1.5 * M)).toBe(0); });
  it('holds two corners on one shelf together, however far apart they are', () => { land([[0.76, 2.2], [0.76, 2.2]]); expect(height(1, 1.5)).toBeCloseTo(1.48, 5); });
});
