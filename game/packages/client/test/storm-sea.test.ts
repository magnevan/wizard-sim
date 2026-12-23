import { WAVE_GO } from '@wizard-sim/sim';
import { describe, expect, it } from 'vitest';
import { bakeFoam, bakeWaves, STORM_GO } from '../src/world/sea-bake';

describe('the stormy sea, baked', () => {
  const f = bakeWaves({ n: 32, size: 46, frames: 8, loop: 9.6, short: 4, long: 22, peak: 11, go: STORM_GO, spread: 9, rms: 0.52, chop: 0.75, fold: 0.6, fade: 2.6, seed: 11 });
  /** The height at a texel, u; frames and places wrap. */
  const h = (t: number, i: number, j: number) => ((f.move[((t % 8) * 1024 + ((j + 32) % 32) * 32 + ((i + 32) % 32)) * 4 + 1] / 255) * 2 - 1) * f.moveBy;

  it('runs the way the waves that hit do', () => {
    const l = Math.hypot(...STORM_GO);
    expect(STORM_GO[0] / l).toBeCloseTo(WAVE_GO[0], 3); expect(STORM_GO[1] / l).toBeCloseTo(WAVE_GO[1], 3);
  });

  it('is as tall as asked, about the calm level', () => {
    let sum = 0, sq = 0;
    for (let t = 0; t < 8; t++) for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) { const v = h(t, i, j); sum += v; sq += v * v; }
    expect(Math.abs(sum / 8192)).toBeLessThan(0.02);
    expect(Math.sqrt(sq / 8192)).toBeGreaterThan(0.35);
    expect(Math.sqrt(sq / 8192)).toBeLessThan(0.7);
  });

  it('repeats without a seam, in place and in time', () => {
    // a step over the seam is no bigger than the biggest step anywhere else
    let inside = 0, seam = 0, turn = 0, round = 0;
    for (let t = 0; t < 8; t++) for (let j = 0; j < 32; j++) {
      seam = Math.max(seam, Math.abs(h(t, 31, j) - h(t, 32, j)));
      for (let i = 0; i < 31; i++) inside = Math.max(inside, Math.abs(h(t, i, j) - h(t, i + 1, j)));
      for (let i = 0; i < 32; i++) { const d = Math.abs(h(t, i, j) - h(t + 1, i, j)); if (t === 7) round = Math.max(round, d); else turn = Math.max(turn, d); }
    }
    expect(seam).toBeLessThanOrEqual(inside * 1.05);
    expect(round).toBeLessThanOrEqual(turn * 1.05);
  });

  it('has foam that covers as much of the water as its amount says', () => {
    const b = bakeFoam(128), n = b.length / 4;
    for (const m of [0.2, 0.5, 0.8]) { let on = 0; for (let o = 0; o < n; o++) if (b[o * 4] / 255 > 1 - m) on++; expect(on / n).toBeCloseTo(m, 1); }
  });
});
