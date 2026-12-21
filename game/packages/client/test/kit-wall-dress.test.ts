import { describe, expect, test } from 'vitest';
import { climbSpots, MASON, quoins, runFaces, wallRuns, type WallSeg } from '../src/world/kit-masonry';
import { RAMP_FOOT, sideDress, toeKerb, TOE_REACH } from '../src/world/kit-render';
import type { V3 } from '../src/world/building/model';

// Walls dressed by rule (why: code/2026-12-18-walls-dressed-by-rule): what a run wears by what lies in front of it.
// A straight wall 30 u (18 m) long along y = 10 u, 4 m tall, its lower floor on +y.
const seg = (x: number, y: number, x2: number, y2: number, h = 4, low = 0): WallSeg => ({ x, y, x2, y2, h, low });
const long = wallRuns(Array.from({ length: 15 }, (_, i) => seg(i * 2, 10, i * 2 + 2, 10)))[0];

describe('masonry runs dressed by rule', () => {
  test('a run over walked ground gets doorways in its arch bays; elsewhere sunk niches and no door leaf', () => {
    const door = runFaces(long, false, [null, null], { door: true })!, niche = runFaces(long)!;
    expect(door.door.length).toBeGreaterThan(0);
    expect(niche.door.length).toBe(0);
    // the leaf stands on the lower floor, MASON.leaf behind the face (the face is MASON.front out of the edge line at 6 m)
    const leaf = door.door[0].pts;
    expect(Math.min(...leaf.map((p) => p[2]))).toBeCloseTo(0, 6);
    expect(leaf.every((p) => Math.abs(p[1] - (6 + MASON.front - MASON.leaf)) < 1e-6)).toBe(true);
  });
  test('a wall a ramp runs along gets pilasters (flat, MASON.pilaster proud), never buttresses', () => {
    const plain = runFaces(long, true)!, bare = runFaces({ ...long, h: 0.8 }, true)!;
    const proud = Math.max(...plain.trim.flatMap((f) => f.pts.map((p) => p[1])));
    expect(proud).toBeLessThan(6 + MASON.front + 0.35);   // (the cornice's own overhang; a buttress stands 0.4 m or more)
    expect(plain.trim.length).toBeGreaterThan(bare.trim.length);
  });
  test('a string course on any wall from MASON.band tall without arches', () => {
    const r = { ...long, pts: long.pts.slice(0, 3) };   // 4 u: too short for an arch bay
    const low = runFaces({ ...r, h: MASON.band - 0.1 })!, band = runFaces({ ...r, h: MASON.band + 0.1 })!;
    expect(band.trim.length).toBeGreaterThan(low.trim.length);
  });
  test('a free end is toothed: courses running on past it by turns long and short', () => {
    const plain = runFaces(long)!, toothed = runFaces(long, false, [null, null], { rock: [false, true] })!;
    const reach = (f: typeof plain) => Math.max(...f.trim.flatMap((x) => x.pts.map((p) => p[0])));
    expect(reach(toothed)).toBeGreaterThan(reach(plain) + 0.25);
    const q = quoins([0, 0], [1, 0], [0, 1], 0.7, 3);
    const lens = q.filter((f) => f.out[0] === 1).map((f) => f.pts[0][0]);
    expect(new Set(lens.map((l) => l.toFixed(2))).size).toBeGreaterThan(1);
    expect(Math.max(...q.flatMap((f) => f.pts.map((p) => p[2])))).toBeLessThanOrEqual(3);
  });
  test('climbers stand on the face line at the foot, in free bays, never in the end bays, at least one a long stretch', () => {
    const front: [number, number][] = [[0, 6.32], [18, 6.32]], spots = climbSpots(front, false, 4, [[18 / 4 * 2.5, 6.32]]);
    expect(spots.length).toBeGreaterThan(0);
    const bays = Math.round(18 / MASON.spacing), bay = 18 / bays;
    for (const s of spots) {
      expect(s.at[1]).toBeCloseTo(6.32, 6);
      expect(s.out[0]).toBeCloseTo(0, 9);
      expect(s.out[1]).toBeCloseTo(1, 9);
      expect(Math.floor(s.at[0] / bay)).not.toBe(2);   // (the bay holding a hole)
      expect(s.at[0]).toBeGreaterThan(bay * 0.7);
      expect(s.at[0]).toBeLessThan(18 - bay * 0.7);
      expect(s.h).toBeLessThanOrEqual(4);
    }
    expect(climbSpots([[0, 0], [MASON.climbMin - 0.5, 0]], false, 4)).toHaveLength(0);
  });
  test('climbers on a built wall stay out of its arch bays, whichever end the building code counts its bays from', () => {
    for (const len of [18, 24, 28.8, 33.6]) for (const flip of [false, true]) {
      const m = len / 0.6, pts: [number, number][] = flip ? [[m, 0], [0, 0]] : [[0, 0], [m, 0]];
      const made = runFaces({ pts, closed: false, h: 4.5, low: 0 }, false, [null, null], { door: true, climb: true });
      expect(made).not.toBeNull();
      const holes = made!.door.flatMap((f) => f.pts.map((p) => [p[0], p[1]]));
      expect(holes.length).toBeGreaterThan(0);
      expect(made!.climb.length).toBeGreaterThan(0);
      for (const c of made!.climb) for (const h of holes) expect(Math.hypot(h[0] - c.at[0], h[1] - c.at[1])).toBeGreaterThan(c.w / 2);
    }
  });
});

describe("a ramp's open side dressed as the walls are", () => {
  // the side wall's face at c = 2 u, out toward +x, along t 0..40 u, its top falling from 5 m to 0.5 m over a floor at 0
  const P = (c: number, t: number, z: number): V3 => [c * 0.6, t * 0.6, z];
  const top = (t: number) => 5 - (4.5 * t) / 40;
  test('pilasters stand on the plinth up under the coping, only where the wall is tall; the string course ends before the slope', () => {
    const d = sideDress(P, top, 1, 2, 0, 40, 0, [1, 0], [0, 1]);
    expect(d.piers.length).toBeGreaterThan(0);
    for (const f of d.piers) for (const p of f.pts) expect(p[2]).toBeLessThanOrEqual(top(p[1] / 0.6) + 1e-6);
    const band = d.wall.flatMap((f) => f.pts);
    expect(band.length).toBeGreaterThan(0);
    for (const p of band) expect(p[2]).toBeLessThan(top(p[1] / 0.6) - 0.1);
    expect(d.climb.length).toBe(1);
  });
  test('the toe runs a kerb on to paving within reach, and none when the paving is out of reach', () => {
    const paved = (at: number) => (_c: number, t: number) => t >= at;
    const k = toeKerb(P, 1, 2, 40, 0, -0.25, [1, 0], [0, 1], paved(41));
    expect(k.length).toBeGreaterThan(0);
    expect(Math.max(...k.flatMap((f) => f.pts.map((p) => p[2])))).toBeCloseTo(RAMP_FOOT.footBase, 6);
    expect(Math.max(...k.flatMap((f) => f.pts.map((p) => p[1] / 0.6)))).toBeGreaterThan(41);
    expect(toeKerb(P, 1, 2, 40, 0, -0.25, [1, 0], [0, 1], paved(40 + TOE_REACH + 1))).toHaveLength(0);
    expect(toeKerb(P, 1, 2, 40, 0, -0.25, [1, 0], [0, 1], paved(0))).toHaveLength(0);
  });
});
