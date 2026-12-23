import { describe, expect, it } from 'vitest';
import { ROOMS, loadRoom, siteOf } from '@wizard-sim/sim';
import { BatteryLead, FEED_LEAD, FEED_THEN, LEAD, SOUTH_ROOM, atTurrets } from '../src/view3d/battery-lead';
import { VIEW_H } from '../src/view3d/camera3d';

await loadRoom('opening');
const def = ROOMS.opening, site = siteOf(def), [cx, cy] = site.circles[1], [wx, wy] = site.well!;

/** `s` seconds of frames at 60 Hz with the party's middle at (x, y). */
function stand(l: BatteryLead, x: number, y: number, s: number, half = 0): number {
  let v = 0;
  for (let i = 0; i < s * 60; i++) v = l.frame(def, x, y, half, 1 / 60, VIEW_H);
  return v;
}

describe("the camera's lead at the battery (view3d/battery-lead.ts)", () => {
  it('covers every turret and its circle, not the well behind them or the courtyard', () => {
    for (const [x, y] of [...site.towers, ...site.circles]) expect(atTurrets(def, x, y)).toBe(true);
    expect(atTurrets(def, wx, wy)).toBe(false);
    expect(atTurrets(ROOMS.court, 0, 0)).toBe(false);
  });

  it('eases in as the party walks up and out again as it leaves', () => {
    const l = new BatteryLead();
    expect(stand(l, wx, wy, 1)).toBe(0);
    const early = stand(l, cx, cy, 0.25);
    expect(early).toBeGreaterThan(0); expect(early).toBeLessThan(LEAD * 0.6);
    expect(stand(l, cx, cy, 4)).toBeCloseTo(LEAD, 2);
    expect(stand(l, wx, wy, 6)).toBe(0);
  });

  it("starts settled on a room's first frame, and scales with the view", () => {
    expect(new BatteryLead().frame(def, cx, cy, 0, 0, VIEW_H)).toBeCloseTo(LEAD);
    expect(new BatteryLead().frame(def, cx, cy, 0, 0, VIEW_H * 2)).toBeCloseTo(LEAD * 2);
  });

  it('gives way when a couch party spreads north to south, so nobody goes under the rune panel', () => {
    for (const half of [1, 4, 6]) expect(new BatteryLead().frame(def, cx, cy, half, 0, VIEW_H) + half).toBeLessThanOrEqual(SOUTH_ROOM);
    expect(new BatteryLead().frame(def, cx, cy, 20, 0, VIEW_H)).toBe(0);
  });

  it('holds back for the line as a lotus falters, then goes most of the way north again', () => {
    const l = new BatteryLead(), [x, y] = site.towers[1], held: number[] = []; stand(l, x, y, 1);
    for (let i = 0; i < 9 * 60; i++) held.push(l.frame(def, x, y, 0, 1 / 60, VIEW_H, 'feed'));
    expect(held[3 * 60]).toBeCloseTo(FEED_LEAD, 1); expect(held.at(-1)).toBeCloseTo(FEED_THEN, 1);
  });

  it('stops leading once the crystal runs again', () => {
    const l = new BatteryLead(); stand(l, cx, cy, 1);
    let v = 0; for (let i = 0; i < 6 * 60; i++) v = l.frame(def, cx, cy, 0, 1 / 60, VIEW_H, 'nowhere');
    expect(v).toBe(0);
    expect(stand(l, cx, cy, 4)).toBeCloseTo(LEAD, 2);
  });

  it('keeps the dead crystal clear of the rune panel for whoever is north of it, and leaves the view alone south of it', () => {
    for (let y = wy - 16; y <= wy + 4; y += 2) for (const half of [0, 3]) {
      const aim = y - new BatteryLead().frame(def, wx, y, half, 0, VIEW_H, 'crystal');
      expect(wy - aim).toBeLessThanOrEqual(half ? 8.1 : 6.1);
      if (y > wy - 6) expect(aim).toBe(y);
    }
  });

  it('goes to the crystal as it gives out, from every lotus and from on foot about the battery, and keeps it in the picture', () => {
    for (const [x, y] of [...site.towers, [wx, wy + 14], [wx - 30, wy - 8], [wx + 20, wy + 6]] as const) {
      const l = new BatteryLead(); stand(l, x, y, 1);
      let v = 0; for (let i = 0; i < 1.6 * 60; i++) v = l.frame(def, x, y, 0, 1 / 60, VIEW_H, 'burst');
      expect(Math.abs(wx - (x + l.east))).toBeLessThan(17);
      expect(wy - (y - v)).toBeLessThan(8.6); expect(wy - (y - v)).toBeGreaterThan(-10); // above the rune panel, below the top edge
      expect(Math.abs(stand(l, wx, wy + 4, 6))).toBe(0); expect(l.east).toBe(0);
    }
  });

  it('does not jump when the lotus sets its wizard down by the crystal', () => {
    const [x, y] = site.towers[0], l = new BatteryLead(); stand(l, x, y, 1);
    let v = 0; for (let i = 0; i < 30; i++) v = l.frame(def, x, y, 0, 1 / 60, VIEW_H, 'burst');
    const before = [x + l.east, y - v];
    v = l.frame(def, wx - 2, wy - 5, 0, 1 / 60, VIEW_H, 'burst');
    expect(Math.hypot(wx - 2 + l.east - before[0], wy - 5 - v - before[1])).toBeLessThan(1.5);
  });
});
