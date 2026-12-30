/** The crown cut in the chalk (view3d/chalk-figure.ts): all there, on its sheet, and drawn by hand. */
import { describe, expect, it } from 'vitest';
import { SHEET, toEdge } from '../src/view3d/chalk-figure';

describe('the crown in the chalk', () => {
  it('has five points, a band with turf over it, and a sword to either side', () => {
    for (const [x, y] of [[-9.9, -2.2], [-5.2, -2.8], [0.2, -3.2], [4.75, -2.6], [10.1, -2.5], [0, 1.4], [0, 4], [-13.5, 0], [13.7, 0]]) expect(toEdge(x, y), `${x}, ${y}`).toBeLessThan(0);
    for (const [x, y] of [[-7.35, -1.5], [2.7, -1.5], [0, 2.78], [-11.7, 1], [11.9, 1]]) expect(toEdge(x, y), `${x}, ${y}`).toBeGreaterThan(0);
  });
  it('ends inside its sheet all round', () => {
    for (let x = -SHEET.w; x <= SHEET.w; x += 0.1) for (const y of [SHEET.top, SHEET.foot]) expect(toEdge(x, y)).toBeGreaterThan(0.35);
    for (let y = SHEET.top; y <= SHEET.foot; y += 0.1) for (const x of [-SHEET.w, SHEET.w]) expect(toEdge(x, y)).toBeGreaterThan(0.35);
  });
  it('is not the same to both sides', () => { let off = 0; for (let x = 0.2; x < 10; x += 0.2) off = Math.max(off, Math.abs(toEdge(x, -1) - toEdge(-x, -1))); expect(off).toBeGreaterThan(0.2); });
});
