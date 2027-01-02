/** Which water of a dealt land nobody gets to (tools/wilds/shut-water.mjs). */
import { describe, expect, it } from 'vitest';
import { shutWater } from '../../../../tools/wilds/shut-water.mjs';

/**
 * A scene from rows of letters: '.' open ground, 'f' closed ground, 'h' closed ground that lies higher, 'l' lower, 'w' a river, 's' a lake. How far
 * everything lies off open ground and dry land is counted in steps of 2 u. Gives the rows back with 'x' for water that is shut.
 */
function shutIn(rows: string[]): string[] {
  const row = rows[0].length, all = [...rows.join('')], N = all.length, water = all.map((c) => 'ws'.includes(c));
  const away = (from: (k: number) => boolean) => Float32Array.from(all, (_, k) => 2 * Math.min(...all.flatMap((_, o) => (from(o) ? [Math.hypot((k % row) - (o % row), Math.floor(k / row) - Math.floor(o / row))] : []))));
  const shut = shutWater({ row, walk: all.map((c) => c === '.'), water, still: (k: number) => all[k] === 's', openD: away((k) => all[k] === '.'), bankD: away((k) => !water[k]), rank: all.map((c) => 'l f . w s h'.split(' ').indexOf(c) * 10 + (c === 's' ? -10 : 0)) });
  return Array.from({ length: N / row }, (_, j) => all.slice(j * row, (j + 1) * row).map((c, i) => (shut[j * row + i] ? 'x' : c)).join(''));
}

describe('water nobody gets to', () => {
  it('is a river from where the open ground beside it ends', () => {
    const r = shutIn(['ffffffffffffffffffffffffffffff', '.....fffffffffffffffffffffffff', 'wwwwwwwwwwwwwwwwwwwwwwwwwwwwww', 'wwwwwwwwwwwwwwwwwwwwwwwwwwwwww', 'ffffffffffffffffffffffffffffff']);
    expect(r[2]).toMatch(/^w{8,12}x+$/);
  });
  it('is no lake', () => {
    expect(shutIn(['.ffffffffffffffff', 'sssssssssssssssss', 'sssssssssssssssss', 'fffffffffffffffff']).join('')).not.toContain('x');
  });
  it('is also a pool that open ground no longer leads to', () => {
    // (the lake at the far end is waded all over, but only from the river, which is shut before it)
    const r = shutIn(['ffffffffffffffffffffffffffffff', '.....fffffffffffffffffffffffff', 'wwwwwwwwwwwwwwwwwwwwwwwwwsssss', 'fffffffffffffffffffffffffsssss']);
    expect(r[2]).toMatch(/^w+x+$/); expect(r[3]).toMatch(/^f+x+$/);
  });
  it('leaves no cell whose higher corners lie across from each other', () => {
    // (rivers of all shapes between higher and lower ground, that have none themselves)
    const crossed = (r: string[]): boolean => r.some((_, j) => j > 0 && [...r[j]].some((_, i) => { if (!i) return false; const [a, b, c, d] = [r[j - 1][i - 1], r[j - 1][i], r[j][i], r[j][i - 1]].map((q) => 'lf.xwh'.indexOf(q)); return Math.min(a, c) > Math.max(b, d) || Math.min(b, d) > Math.max(a, c); }));
    let asked = 0;
    for (let n = 0; n < 400; n++) {
      const on = (i: number, j: number) => 5 * Math.sin(n + i * (0.2 + (n % 7) * 0.05)) + 3 * Math.sin(n * 2.3 + j * 0.45), wide = 1.2 + (n % 5) * 0.6, slant = (n % 11) / 5 - 1;
      const rows = Array.from({ length: 18 }, (_, j) => Array.from({ length: 24 }, (_, i) => { const d = j - 9 - on(i, j) - slant * (i - 12); return i < 3 && Math.abs(d) < wide + 2 && Math.abs(d) >= wide ? '.' : Math.abs(d) < wide ? 'w' : d > 0 ? 'h' : 'l'; }).join(''));
      if (crossed(rows) || !rows.join('').includes('.')) continue;
      asked++;
      expect(crossed(shutIn(rows)), rows.join('\n')).toBe(false);
    }
    expect(asked).toBeGreaterThan(20);
  });
});
