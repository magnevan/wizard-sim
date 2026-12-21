import { describe, expect, it } from 'vitest';
import { promptAt } from '../src/hud-core';

describe("a lesson's prompt (hud-core.ts promptAt)", () => {
  // the painted HUD at 1920 x 1080 (HUD px, 480 x 270): its keyboard starts at x 158, the turret's bar at 179
  const paint = { x: 83, y: 202.5, w: 314, h: 67.5 };
  it("sits over the health panel, left of the keyboard and the turret's bar", () => {
    for (const wd of [60, 107, 160]) {
      const p = promptAt(paint, wd, 30);
      expect(p.x).toBeGreaterThanOrEqual(3); expect(p.x + wd).toBeLessThan(179);
      expect(p.y + 30).toBeLessThanOrEqual(216); expect(p.y).toBeGreaterThan(135);
    }
  });
  it('stays on screen in a tiny view', () => {
    const p = promptAt({ x: 5, y: 20, w: 90, h: 20 }, 160, 30);
    expect(p).toEqual({ x: 3, y: 3 });
  });
});
