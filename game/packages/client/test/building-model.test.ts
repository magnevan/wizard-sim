import { describe, expect, it } from 'vitest';
import { chamferAll, defaultRoof, edgeKinds, isConvex, leans, pushEdge, ridge, shell, type Pt, type Volume } from '../src/world/building/model';

const box: Pt[] = [[0, 0], [10, 0], [10, 6], [0, 6]];
const vol = (poly: Pt[], roof: Partial<Volume['roof']>): Volume => ({ id: 'v', name: 'v', poly, base: 0, top: 4, roof: { ...defaultRoof(), eave: 0, verge: 0, thick: 0, ...roof } });
const tops = (v: Volume) => shell(v, 1).roof;

describe('building volumes', () => {
  it('a gable roof over a rectangle: two slopes, the ridge half the span up at 45 degrees', () => {
    const v = vol(box, { kind: 'gable', axis: 'x', pitch: 45 });
    expect(edgeKinds(box, v.roof).filter((k) => k === 'gable')).toHaveLength(2);
    expect(tops(v)).toHaveLength(2);
    expect(ridge(v, 1)).toBeCloseTo(7);
    // the gable walls rise to the ridge
    expect(Math.max(...shell(v, 1).walls.flatMap((w) => w.pts.map((p) => p[2])))).toBeCloseTo(7, 1);
  });
  it('turns with its axis, whichever way the outline is wound', () => {
    const v = vol([...box].reverse(), { kind: 'gable', axis: 'y', pitch: 45 });
    expect(ridge(v, 1)).toBeCloseTo(9);
  });
  it('a hip roof has a slope per edge; over an octagon, eight', () => {
    expect(tops(vol(box, { kind: 'hip' }))).toHaveLength(4);
    const oct = chamferAll([[0, 0], [6, 0], [6, 6], [0, 6]], 2);
    expect(oct).toHaveLength(8);
    expect(isConvex(oct)).toBe(true);
    expect(tops(vol(oct, { kind: 'hip' }))).toHaveLength(8);
  });
  it('a shed roof is one slope, and a flat one sits at the top', () => {
    const v = vol(box, { kind: 'shed', edge: 0, pitch: 45 });
    expect(tops(v)).toHaveLength(1);
    expect(ridge(v, 1)).toBeCloseTo(10);
    expect(ridge(vol(box, { kind: 'flat' }), 1)).toBeCloseTo(4);
  });
  it('an eave reaches past the wall and dips below the wall top; the slab adds an underside and a rim', () => {
    const v = vol(box, { kind: 'gable', axis: 'x', pitch: 45, eave: 0.5, verge: 0.25, thick: 0.2 });
    const pts = shell(v, 1).roof.flatMap((f) => f.pts);
    expect(Math.min(...pts.map((p) => p[1]))).toBeCloseTo(-0.5);
    expect(Math.min(...pts.map((p) => p[0]))).toBeCloseTo(-0.25);
    expect(Math.min(...pts.map((p) => p[2]))).toBeCloseTo(4 - 0.5 - 0.2);
    expect(shell(v, 1).roof.length).toBeGreaterThan(4);
  });
  it('a roof leans on a taller volume beside it: no slope rises from the wall they share', () => {
    // a bay against the north wall of a taller block: its wall at y = 0 lies inside the block
    const bay = vol(box, { kind: 'hip', pitch: 45 }), tall: Volume = { ...vol([[-5, -8], [15, -8], [15, 0.5], [-5, 0.5]], {}), id: 't', top: 9 };
    expect(leans(bay, [bay, tall])).toEqual([true, false, false, false]);
    expect(shell(bay, 1, [bay, tall]).roof).toHaveLength(3);
    // the ridge runs into the block at the height the far slope reaches there
    expect(ridge(bay, 1, [bay, tall])).toBeCloseTo(4 + 5);
    expect(Math.max(...shell(bay, 1, [bay, tall]).roof.flatMap((f) => f.pts).filter((p) => p[1] < 0.1).map((p) => p[2]))).toBeCloseTo(4 + 5);
    // not on one that is no taller, and not when the roof is told to stand alone
    expect(leans(bay, [bay, { ...tall, top: 4 }])).toEqual([false, false, false, false]);
    expect(leans({ ...bay, roof: { ...bay.roof, lean: false } }, [bay, tall])).toEqual([false, false, false, false]);
  });
  it('pushing a wall keeps its neighbours\' angles', () => {
    expect(pushEdge(box, 1, [2, 0])).toEqual([[0, 0], [12, 0], [12, 6], [0, 6]]);
    // an octagon's east wall pulled out: its cut corners stay at 45 degrees, so it shortens
    const oct = chamferAll([[0, 0], [6, 0], [6, 6], [0, 6]], 2), east = oct.findIndex((p, i) => p[0] === 6 && oct[(i + 1) % 8][0] === 6);
    const out = pushEdge(oct, east, [0.5, 0])!;
    expect(out[east][0]).toBe(6.5);
    expect(Math.abs(out[east][1] - out[(east + 1) % 8][1])).toBeCloseTo(1);
    expect(isConvex(out)).toBe(true);
    // pushed in past the far wall, it would fold: refused
    expect(pushEdge(box, 1, [-12, 0])).toBeNull();
  });
  it('knows an outline that bends inward', () => {
    expect(isConvex([[0, 0], [4, 0], [4, 4], [2, 1], [0, 4]])).toBe(false);
  });
});
