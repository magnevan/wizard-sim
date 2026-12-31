import { describe, expect, it } from 'vitest';
import { blame, fairShare, gridOf, pixels, redFrom, scattered, tint, took, worst } from '../src/heat-grid';

describe('heat map: the squares', () => {
  it('cover every pixel once, whatever the picture\'s size', () => {
    const bad: string[] = [];
    for (const [w, h] of [[1920, 1200], [1366, 768], [641, 399], [300, 900]]) {
      const g = gridOf(w, h), hit = new Uint8Array(w * h);
      for (const s of g.squares) { const p = pixels(s, w, h); for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) hit[y * w + x]++; }
      if (hit.some((n) => n !== 1)) bad.push(`${w} x ${h}`);
    }
    expect(bad).toEqual([]);
  });
  it('are timed in an order that visits each once and doesn\'t sweep', () => {
    for (const n of [1, 2, 7, 160]) expect([...scattered(n)].sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i));
    expect(Math.abs(scattered(160)[1] - scattered(160)[0])).toBeGreaterThan(16);
  });
});

describe('heat map: the numbers', () => {
  it('take the middle of the tries, so one stutter moves nothing', () => {
    expect(took([1, 1.1, 0.9, 1, 40]).ms).toBe(1);
    expect(took([1, 1.1, 0.9, 1, 40]).pm).toBeLessThan(0.3);
    expect(took([1, 2]).pm).toBe(Infinity);
  });
  it('tint from nothing over yellow to red, at a fixed place unless most of the picture would be red', () => {
    expect(fairShare(160) * 160).toBeCloseTo(16.667, 2);
    expect(tint(0)[3]).toBe(0); expect(tint(-1)[3]).toBe(0); expect(tint(NaN)[3]).toBe(0);
    expect(tint(1 / 3).slice(0, 2)).toEqual([255, 215]);
    expect(tint(1).slice(0, 3)).toEqual([255, 0, 0]); expect(tint(99)).toEqual(tint(1));
    expect(redFrom(Array(160).fill(0.05))).toBeCloseTo(0.3125);
    expect(redFrom(Array.from({ length: 100 }, (_, i) => i))).toBe(95);
  });
  it('name the kind whose absence saves most, else the one that paints most', () => {
    const parts = [{ kind: 'ground', share: 0.6, saves: { ms: 0.05, pm: 0.02 } }, { kind: 'waterfall', share: 0.3, saves: { ms: 0.4, pm: 0.05 } }];
    expect(blame(0.6, parts)).toEqual({ kind: 'waterfall', saves: 0.4 });
    expect(blame(0.6, parts.map((p) => ({ ...p, saves: { ms: 0.1, pm: 0.3 } })))).toEqual({ kind: 'ground', saves: null });
    expect(blame(1, [])).toBeNull();
  });
  it('list the dearest squares, none beside another', () => {
    const g = gridOf(160, 100), ms = g.squares.map(() => 0.1); ms[0] = 5; ms[1] = 4; ms[16] = 3; ms[8] = 2;
    expect(worst(ms, g, 2)).toEqual([0, 8]);
  });
});
