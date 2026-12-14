import { afterEach, describe, expect, it } from 'vitest';
import { ROOMS, markerOf, type RoomDef } from '@wizard-sim/sim';
import { setOpt } from '../src/dev-options';
import { LEAD_MAX, Lookout } from '../src/view3d/lookout';

/** A second of frames at 60 Hz, standing at (x, y). */
function stand(l: Lookout, def: RoomDef, x: number, y: number, s = 1) {
  let v = l.frame(def, x, y, 1 / 60);
  for (let i = 1; i < s * 60; i++) v = l.frame(def, x, y, 1 / 60);
  return v;
}

describe('the lookout pull-out (view3d/lookout.ts)', () => {
  afterEach(() => { setOpt('lookout', null, false); setOpt('lookoutLead', null, false); });
  const court = ROOMS.court, bay = markerOf(court, 'lookout-plaza')!, at = markerOf(court, 'lookout-plaza-at')!;

  it("the court's overlook bay and the grey walk carry lookouts with what they show", () => {
    expect(bay?.tag).toBe('lookout');
    expect(at).toBeTruthy();
    for (const id of ['lookout-infirmary', 'lookout-harbor', 'lookout-ward']) {
      expect(markerOf(ROOMS.district, id)?.tag).toBe('lookout');
      expect(markerOf(ROOMS.district, id + '-at')).toBeTruthy();
    }
  });

  it('is off unless asked for: the view stays on the party', () => {
    const v = stand(new Lookout(), court, bay.x, bay.y, 3);
    expect(v).toEqual({ pull: 1, x: bay.x, y: bay.y });
  });

  it('eases out to the factor and halfway towards what it shows, then back when the party walks away', () => {
    setOpt('lookout', '3', false);
    const l = new Lookout();
    expect(stand(l, court, bay.x - 30, bay.y, 0.5).pull).toBe(1);
    const early = stand(l, court, bay.x, bay.y, 0.25);
    expect(early.pull).toBeGreaterThan(1); expect(early.pull).toBeLessThan(2);
    const v = stand(l, court, bay.x, bay.y, 4);
    expect(v.pull).toBeCloseTo(3, 2);
    expect(v.x).toBeCloseTo((bay.x + at.x) / 2, 1); expect(v.y).toBeCloseTo((bay.y + at.y) / 2, 1);
    const away = { x: bay.x - 30, y: bay.y };
    const gone = stand(l, court, away.x, away.y, 6);
    expect(gone).toEqual({ pull: 1, x: away.x, y: away.y });
  });

  it("starts settled on a room's first frame, as the camera jumps there", () => {
    setOpt('lookout', '3', false);
    expect(new Lookout().frame(court, bay.x, bay.y, 0).pull).toBe(3);
  });

  it('leads no further than keeps the party on screen (LEAD_MAX of the ground shown)', () => {
    setOpt('lookout', '3', false);
    const inf = markerOf(ROOMS.district, 'lookout-infirmary')!, far = markerOf(ROOMS.district, 'lookout-infirmary-at')!;
    expect(Math.hypot(far.x - inf.x, far.y - inf.y) / 2).toBeGreaterThan(LEAD_MAX * 30 * 3);   // halfway would overshoot
    const l = new Lookout();
    let v = l.frame(ROOMS.district, inf.x, inf.y, 1 / 60, 30);
    for (let i = 0; i < 240; i++) v = l.frame(ROOMS.district, inf.x, inf.y, 1 / 60, 30);
    expect(Math.hypot(v.x - inf.x, v.y - inf.y)).toBeCloseTo(LEAD_MAX * 30 * v.pull, 1);
  });

  it('lead 0 pulls out without moving the aim', () => {
    setOpt('lookout', '2', false); setOpt('lookoutLead', '0', false);
    const v = stand(new Lookout(), court, bay.x, bay.y, 4);
    expect(v.pull).toBeCloseTo(2, 2);
    expect(v).toMatchObject({ x: bay.x, y: bay.y });
  });
});
