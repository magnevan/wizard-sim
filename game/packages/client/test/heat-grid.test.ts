import { describe, expect, it } from 'vitest';
import { blame, blurred, enough, fairShare, gridOf, holds, intricate, level, low, pixels, redFrom, scattered, tint, took, triangleSize, worst } from '../src/heat-grid';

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

describe('heat map: whether the times hold', () => {
  const tries = (each: number[][]) => Array.from({ length: 144 }, (_, k) => each[k % each.length]);
  it('takes squares that add up to the picture', () => {
    expect(holds(tries([[0.1, 0.11, 0.12, 0.1, 0.09], [0.2, 0.21, 0.19, 0.2, 0.2]]), 22).ok).toBe(true);
  });
  it('refuses noise: squares that come to less than nothing (the first report from a real card), or that swing more than they cost', () => {
    expect(holds(tries([[-1.2, -1.1, -1.3, -1.2, -1.2]]), 22.5).ok).toBe(false);
    expect(holds(tries([[-2, 2.3, 0.15, -1, 1.4]]), 22).ok).toBe(false);
    expect(holds(tries([[0.15, 0.15]]), 22).ok).toBe(false);   // (two tries tell nothing of the doubt)
    expect(holds(tries([[0.15, 0.15, 0.15]]), NaN).ok).toBe(false);
  });
  it('forgives a lost square and a very cheap picture, and says what is wrong', () => {
    const good = tries([[0.15, 0.16, 0.14, 0.15, 0.15]]); good[7] = [];
    expect(holds(good, 21.6)).toMatchObject({ ok: true, why: null }); expect(holds(good, 21.6).sum).toBeCloseTo(21.3, 1);
    expect(holds(tries([[0.007, 0.017, -0.003, 0.007, 0.012]]), 1).ok).toBe(true);
    expect(holds(tries([[], [0.1, 0.1, 0.1]]), 14).why).toBe('lost'); expect(holds(tries([[-1.2, -1.1, -1.3]]), 22.5).why).toBe('sum'); expect(holds(tries([[0.05, 0.4, 0.06, 0.45, 0.05, 0.5]]), 14).why).toBe('noise');   // (every other round tells another story)
  });
  it('reads a square low among its tries and takes off what disturbed them all alike', () => {
    expect(low([0.5, 0.1, 0.12, 0.3, 0.11, 0.9])).toBeCloseTo(0.11); expect(low([])).toBeNaN();
    const ms = level([0.05, 0.15, 0.35, NaN], 0.4);
    expect(ms[0] + ms[1] + ms[2]).toBeCloseTo(0.4); expect(ms[2] - ms[1]).toBeCloseTo(0.2); expect(ms[3]).toBeNaN();
    expect(level([0, 0.1, 0.5], 0.3).map((x) => +x.toFixed(4))).toEqual([0, 0, 0.3]);
    expect(level([0, 0.1, -0.01], 0.3)).toEqual([0, 0.1, 0]);   // (never more than was timed)
    const h = holds(tries([[0.05, 0.06, 0.05, 0.3, 0.05], [0.2, 0.21, 0.2, 0.2, 0.9]]), 12);
    expect(h.ok).toBe(true); expect(h.ms.reduce((a, b) => a + b)).toBeCloseTo(12); expect(h.sum).toBeGreaterThan(17);
    expect(holds(tries([[0.5, 0.5, 0.5, 0.5]]), 12).why).toBe('sum');
  });
  it('finds how much useless work takes a wanted time, within a bound', () => {
    expect(enough(4, 1, 12, 400)).toBe(48); expect(enough(4, 0, 12, 400)).toBe(400); expect(enough(4, 0.01, 12, 400)).toBe(400); expect(enough(4, 100, 12, 400)).toBe(1);
  });
});

describe('heat map: triangles', () => {
  it('are sized from how many of their edges run through a pixel', () => {
    // a wall of squares of 10 pixels, each cut in two: every edge is drawn by both its triangles, 50 pixels each
    const n = new Uint8Array(400 * 400);
    for (let y = 0; y < 400; y++) for (let x = 0; x < 400; x++) n[y * 400 + x] = (x % 10 === 0 ? 2 : 0) + (y % 10 === 0 ? 2 : 0) + (x % 10 === y % 10 ? 2 : 0);
    const size = triangleSize(blurred(n, 400, 400, 15)[200 * 400 + 200]);
    expect(size).toBeGreaterThan(35); expect(size).toBeLessThan(65);
    expect([intricate(1), intricate(4), intricate(400), intricate(Infinity)]).toEqual([1, 1, 0, 0]); expect(intricate(40)).toBeCloseTo(0.5);
  });
  it('are averaged over a box that stops at the picture\'s edge', () => {
    const w = 7, hh = 5, n = Array.from({ length: w * hh }, (_, i) => (i * 7) % 11), r = 2, bad: number[] = [], got = blurred(n, w, hh, r);
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
      let sum = 0, of = 0; for (let j = Math.max(0, y - r); j <= Math.min(hh - 1, y + r); j++) for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++) { sum += n[j * w + i]; of++; }
      if (Math.abs(got[y * w + x] - sum / of) > 1e-5) bad.push(y * w + x);
    }
    expect(bad).toEqual([]);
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
