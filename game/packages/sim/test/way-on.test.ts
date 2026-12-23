// Where next (way-on.ts): the road up opens with the nurse's line once the well is free, and shows itself to whoever stays.
import { describe, expect, it } from 'vitest';
import { NO_INPUT, PATIENT, PATIENTS, PT, WAY_ON, captionNow, createWorld, infirmaryWell, speakerAt, roadOpen, roadOpenFor, step, wayOnHint, type World } from '../src';
import { IS } from '../src/infirmary';
import { CARE, ROAD_LEN, nearestOnRoad, roadAt } from '../src/patients';
import { guideBody } from '../src/way-on';
import { T } from '../src/config';
import { restore, snapshot } from '../src/state';

const still = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
/** The opening with its well free and the hurt from the road setting out, seat 0 standing `x`, `y` u from it for `s` s. */
function freed(saved: number[] = []): World {
  const w = createWorld(7, 1, { room: 'opening', checkpoint: 'infirmary-free' });
  for (const k of saved) w.party!.saved[k] = 1;
  step(w, still);
  w.inf!.state[IS.free] = T(PATIENT.setOut);
  return w;
}
function stay(w: World, s: number, x = 4, y = 5, each: () => void = () => {}): void {
  const at = infirmaryWell(w.def)!;
  for (let t = 0; t < T(s); t++) { w.bodies.x[0] = at.x + x; w.bodies.y[0] = at.y + y; step(w, still); each(); }
}

describe('where next, once the well is free', () => {
  it('opens the road after a while, with the line from one of the hurt by the well, looking up it', () => {
    const w = freed();
    stay(w, WAY_ON.wait - 1);
    expect(roadOpen(w)).toBe(false);
    let said = -1, shut = 0;
    stay(w, 6, 4, 5, () => { if (!roadOpen(w)) shut++; if (said < 0 && captionNow(w, [0])?.key === 'moreUp') said = roadOpenFor(w); });
    expect(shut).toBeLessThan(T(3));
    expect(said).toBeGreaterThanOrEqual(0);
    expect(said).toBeLessThan(1);   // the first lamps come on as they say it
    const at = infirmaryWell(w.def)!, i = guideBody(w), b = w.bodies, a = b.face[i] * Math.PI * 2;
    expect(Math.hypot(b.x[i] - at.x, b.y[i] - at.y)).toBeLessThan(16);
    expect(speakerAt(w, 'wellSoldier')).toEqual([b.x[i], b.y[i]]);
    expect(Math.cos(a)).toBeGreaterThan(0.3); expect(Math.sin(a)).toBeGreaterThan(0.3);   // down and right, to the lamps
  });

  it('opens it sooner for the first of the hurt mended, but never over one who is sinking', () => {
    const w = freed();
    let t = 0;
    stay(w, 14, 4, 5, () => { t++; });
    const down = PATIENTS.findIndex((p, k) => p.sinking && w.inf!.phase[k] === PT.down);
    expect(down).toBeGreaterThan(0);
    const other = PATIENTS.findIndex((p, k) => k > 0 && !p.sinking && w.inf!.slot[k] >= 0);
    w.inf!.phase[other] = PT.safe;
    stay(w, 0.1);
    expect(roadOpen(w)).toBe(false);
    PATIENTS.forEach((p, k) => { if (p.sinking && w.inf!.slot[k] >= 0) w.bodies.hp[w.inf!.slot[k]] = w.bodies.maxHp[w.inf!.slot[k]]; });
    stay(w, 0.2);
    expect(roadOpen(w)).toBe(true);
    expect(w.inf!.care[CARE.since]).toBeLessThan(T(WAY_ON.wait));
  });

  it('is not kept shut by one sinking whom nobody is near', () => {
    const w = freed(), k = PATIENTS.findIndex((p) => p.id === 'shield'), far = PATIENTS.findIndex((p) => p.id === 'archer');
    stay(w, 14, -9, 4);
    w.bodies.hp[w.inf!.slot[k]] = w.bodies.maxHp[w.inf!.slot[k]];
    stay(w, 0.5, -9, 4);
    expect(w.inf!.phase[far]).toBe(PT.down);   // his clock stands: they are too far off to see him
    expect(roadOpen(w)).toBe(true);
  });

  it("does not count whoever an old save brings back mended, unless that is everyone", () => {
    const one = freed([4]);
    stay(one, 5);
    expect(one.inf!.phase[4]).toBe(PT.safe);
    expect(roadOpen(one)).toBe(false);
    const all = freed(PATIENTS.map((_, k) => k));
    stay(all, 1);
    expect(roadOpen(all)).toBe(true);
  });

  it('finds the nearest point of the road', () => {
    for (const d of [0, 7, 30, 62, ROAD_LEN]) {
      const [x, y] = roadAt(d), [at, off] = nearestOnRoad(x, y);
      expect(at).toBeCloseTo(d, 6); expect(off).toBeCloseTo(0, 6);
    }
    expect(nearestOnRoad(60, 40)[1]).toBeCloseTo(5, 6);   // off the straight along y = 35
  });

  it('points up the road once nobody has moved that way for a while, and stops for good when somebody does', () => {
    const w = freed();
    stay(w, WAY_ON.wait + 2);
    expect(wayOnHint(w, 0)).toBeUndefined();
    stay(w, WAY_ON.hint + 3);
    const at = infirmaryWell(w.def)!, h = wayOnHint(w, 0)!;
    expect(h[0]).toBeGreaterThan(at.x + 4); expect(h[1]).toBeGreaterThan(at.y + 5);
    stay(w, 0.1, 30, 34);
    expect(wayOnHint(w, 0)).toBeUndefined();
    stay(w, WAY_ON.hint + 3);
    expect(wayOnHint(w, 0)).toBeUndefined();
  });

  it('is open to whoever is on it already', () => {
    const w = freed();
    stay(w, 1, 48, 35);
    expect(roadOpen(w)).toBe(true);
  });

  it('is all in the snapshot', () => {
    const w = freed();
    stay(w, WAY_ON.wait - 0.5);
    const s = snapshot(w);
    stay(w, 5);
    const first = [...w.inf!.state];
    restore(w, s);
    expect(roadOpen(w)).toBe(false);
    stay(w, 5);
    expect([...w.inf!.state]).toEqual(first);
  });
});
