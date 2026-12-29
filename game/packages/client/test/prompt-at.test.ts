import { describe, expect, it } from 'vitest';
import { promptAt } from '../src/hud-core';

describe("a lesson's prompt (hud-core.ts promptAt)", () => {
  // the painted HUD at 1920 x 1080 (HUD px, 480 x 270): its first key starts at x 189
  const paint = { x: 185.5, y: 210, w: 146, h: 60 };
  it('sits left of the keys, on a line with their foot', () => {
    for (const wd of [60, 107, 160, 172]) {
      const p = promptAt(paint, wd, 30);
      expect(p.x).toBeGreaterThanOrEqual(3); expect(p.x + wd).toBeLessThan(paint.x);
      expect(p.y + 30).toBeLessThanOrEqual(262); expect(p.y).toBeGreaterThan(210);
    }
  });
  it('goes above the whole HUD where a narrow window has no room for a long one', () => {
    // 1440 x 1080 (HUD px, 360 x 270)
    const narrow = { ...paint, x: 125.5 }, p = promptAt(narrow, 160, 30);
    expect(p.x).toBe(3); expect(p.y + 30).toBeLessThanOrEqual(narrow.y);
    expect(promptAt(narrow, 80, 30).y + 30).toBeGreaterThan(narrow.y);
  });
  it('stays on screen in a tiny view', () => {
    const p = promptAt({ x: 5, y: 20, w: 90, h: 20 }, 160, 30);
    expect(p).toEqual({ x: 3, y: 3 });
  });
});
