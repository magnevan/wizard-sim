import { describe, expect, it } from 'vitest';
import { promptAt } from '../src/hud-core';

describe("a lesson's prompt (hud-core.ts promptAt)", () => {
  // the painted HUD at 1920 x 1080 (HUD px, 480 x 270): its keyboard starts at x 158, the turret's bar at 179
  const paint = { x: 83, y: 202.5, w: 314, h: 67.5 };
  it("sits over the health panel, left of the keyboard and the turret's bar", () => {
    for (const wd of [60, 107, 160, 172]) {
      const p = promptAt(paint, wd, 30);
      expect(p.x).toBeGreaterThanOrEqual(3); expect(p.x + wd).toBeLessThan(179);
      expect(p.y + 30).toBeLessThanOrEqual(216); expect(p.y).toBeGreaterThan(135);
    }
  });
  it("goes above the queue's banner where a narrow window makes a long prompt reach it", () => {
    // 1440 x 1080 (HUD px, 360 x 270): the banner starts at x 126
    const narrow = { x: 11, y: 197, w: 338, h: 73 }, p = promptAt(narrow, 160, 30);
    expect(p.x + 160).toBeGreaterThan(126); expect(p.y + 30).toBeLessThanOrEqual(narrow.y);
    expect(promptAt(narrow, 80, 30).y + 30).toBeGreaterThan(narrow.y);
  });
  it('stays on screen in a tiny view', () => {
    const p = promptAt({ x: 5, y: 20, w: 90, h: 20 }, 160, 30);
    expect(p).toEqual({ x: 3, y: 3 });
  });
});
