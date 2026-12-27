import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CLIFF, CLIFF_MAP, cliffCopies, cliffCover, cliffDepthMap, cliffOut, cliffScale, cliffStops, cliffStretches, cliffTop, cliffViews, rockAlong, runPart } from '../src/world/kit-cliff';
import { SIDE_EARTH, sides } from '../src/world/kit-render';

// a staircase traced on the grid: 1 u east, 1 u south, twenty times (the drop on the run's right: south-west)
const stair = (n = 20) => { const p: number[][] = [[0, 0]]; for (let k = 0; k < n; k++) { p.push([k + 1, k]); p.push([k + 1, k + 1]); } return p; };
const inside = (q: number[], r: number[][]) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > q[1]) !== (r[j][1] > q[1]) && q[0] < ((r[j][0] - r[i][0]) * (q[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
};
/** Points every 0.25 u along a line, and each pushed `back` u to the left of the way it runs (the lawn's side). */
function samples(pts: number[][], back: number) {
  const out: number[][] = [];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(l / 0.25));
    for (let k = 0; k <= n; k++) out.push([ax + ((bx - ax) * k) / n + ((by - ay) / l) * back, ay + ((by - ay) * k) / n - ((bx - ax) / l) * back]);
  }
  return out;
}

describe('the shade a side takes close to the rock', () => {
  it('maps how far the rock stands out, sloping off past its edge', () => {
    // a flat plate at z 2, 6 u wide and 10 tall, round the model's middle
    const D = cliffDepthMap([-3, 0, 2, 3, 0, 2, 3, 10, 2, -3, 0, 2, 3, 10, 2, -3, 10, 2]), { W, H, x, y, none } = CLIFF_MAP;
    const at = (u: number, v: number) => D[Math.floor(((v - y[0]) / (y[1] - y[0])) * H) * W + Math.floor(((u - x[0]) / (x[1] - x[0])) * W)];
    expect(at(0, 5)).toBeCloseTo(2, 3);
    expect(at(8, 5)).toBeCloseTo(none, 3);
    expect(at(3.3, 5)).toBeLessThan(at(2.7, 5)); expect(at(3.8, 5)).toBeLessThan(at(3.3, 5)); expect(at(3.8, 5)).toBeGreaterThan(none);
  });
  it('places a side on the copies as cliffFace draws them', () => {
    const M = 1 / 0.6;
    for (const inset of [false, true]) for (const v of cliffViews([[0, 0], [60, 0]], 4, -4, inset, CLIFF.sink, M)) {
      const { p, d, t, span, flip } = v.copy, end = [p[0] + d[0] * (t + span / 2), p[1] + d[1] * (t + span / 2)];
      const [x, y, z] = v.at(end[0], end[1], (-4 - CLIFF.sink) * M);
      expect(x).toBeCloseTo((flip ? -1 : 1) * CLIFF.len / 2, 6); expect(y).toBeCloseTo(0, 6);
      expect(z).toBeCloseTo(-cliffOut(inset) * CLIFF.deep / CLIFF.depth, 6);
    }
  });
  it('gives an edge the copies beside it, none across it or away from it', () => {
    const v = cliffViews([[0, 0], [60, 0]], 4, -4, true, CLIFF.sink, 1 / 0.6);
    expect(rockAlong(v, 10, 0, 11, 0).length).toBeGreaterThan(0);
    expect(rockAlong(v, 10, 0, 10, 1)).toEqual([]);
    expect(rockAlong(v, 10, 8, 11, 8)).toEqual([]);
  });
});

describe('the cliff kit along a traced edge', () => {
  it('lays a staircase traced on the grid as one straight, not a stretch per jog', () => {
    for (const inset of [false, true]) {
      const s = cliffStretches(stair(), inset);
      expect(s.length).toBe(1);
      const [[ax, ay], [bx, by]] = s[0];
      expect(Math.abs(Math.atan2(by - ay, bx - ax) - Math.PI / 4)).toBeLessThan(0.1);
    }
  });
  it('stops a face short of its corner where it meets a deeper one, and nowhere else', () => {
    const low = { pts: [[0, 0], [30, 0]], h: 0, low: -4 }, deep = { pts: [[30, 0], [30, 30]], h: 0, low: -8 }, level = { pts: [[-30, 0], [0, 0]], h: 0, low: -4 };
    const stops = cliffStops([low, deep, level]);
    expect([...stops]).toEqual([[low, [false, true]]]);
    // a deeper face whose top is below this one's foot closes nothing here
    const under = { pts: [[30, 0], [30, 30]], h: -4, low: -8 };
    expect(cliffStops([low, under]).size).toBe(0);
    // stopped at both ends, a face as short as one step still has a copy of some length
    for (const c of cliffCopies([[0, 0], [1, 0]], 0, -4, true, CLIFF.sink, [true, true])) expect(c.span).toBeGreaterThan(0);
    const reach = (stop?: [boolean, boolean]) => { const c = cliffCopies(low.pts, 0, -4, true, CLIFF.sink, stop); return [Math.min(...c.map((k) => k.t - k.span / 2)), Math.max(...c.map((k) => k.t + k.span / 2))]; };
    expect(reach([false, true])[1]).toBeCloseTo(30 - CLIFF.stop, 6); expect(reach([false, true])[0]).toBeCloseTo(-CLIFF.inset, 6);
    expect(reach()[1]).toBeCloseTo(30 + CLIFF.inset, 6);
  });
  it('keeps a straight edge and a real corner as they are', () => {
    expect(cliffStretches([[0, 0], [10, 0], [20, 0]], false)).toEqual([[[0, 0], [20, 0]]]);
    expect(cliffStretches([[0, 0], [20, 0], [20, 20]], false).length).toBe(2);
  });
  it('covers every notch of a staircase edge with rock, so no floor side shows behind it', () => {
    for (const inset of [false, true]) {
      const rects = cliffCover(stair(), 4, -4, inset);
      for (const q of samples(stair(), 0.05)) expect(rects.some((r) => inside(q, r))).toBe(true);
    }
  });
  it('gives a lawn\'s side a broken earth top over rock, and other floors\' sides plain rock', () => {
    const M = 1 / 0.6, ring = [[0, 0], [10, 0], [10, 10], [0, 10]], top = 4 * M, bottom = -4 * M;
    const g = sides([ring], top, bottom, true)!.geometry, pos = g.getAttribute('position'), soil = g.getAttribute('aSoil');
    const feet = new Set<number>();
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > top - 1e-6) expect(soil.getX(i)).toBeGreaterThan(1);
      else if (pos.getY(i) > bottom + 1e-6) { expect(soil.getX(i)).toBe(0); feet.add(Math.round((top - pos.getY(i)) * 1000)); }
    }
    // the earth's foot: within its depths, and broken (not one ruled line)
    for (const f of feet) { expect(f / 1000).toBeGreaterThan(SIDE_EARTH[0] * 0.6 * M - 1e-3); expect(f / 1000).toBeLessThan(SIDE_EARTH[1] * 1.2 * M + 1e-3); }
    expect(feet.size).toBeGreaterThan(4);
    const plain = sides([ring], top, bottom, false)!.geometry.getAttribute('aSoil');
    expect(sides([ring], top, bottom, true)!.castShadow).toBe(false);
    for (let i = 0; i < plain.count; i++) expect(plain.getX(i)).toBe(0);
  });
  it('stands its rock up to the floor and never through it', () => {
    // the model's tallest point as the asset has it (a glb: its JSON chunk's position accessor max)
    const b = readFileSync(new URL('../../../content/generated/meshy/kit/cliff-run.glb', import.meta.url)), n = b.readUInt32LE(12);
    const j = JSON.parse(b.subarray(20, 20 + n).toString()), top = Math.max(...j.meshes[0].primitives.map((p: { attributes: { POSITION: number } }) => j.accessors[p.attributes.POSITION].max[1]));
    expect(top).toBeLessThanOrEqual(CLIFF.top);
    expect(top).toBeGreaterThan(CLIFF.top - 0.05);
    for (const h of [0, 4]) for (const drop of [1.5, 4, 8.5, 13, 17]) {
      expect(cliffTop(h, h - drop)).toBeLessThan(h - 0.005);
      expect(cliffTop(h, h - drop)).toBeGreaterThan(h - 0.2);
    }
  });
  it('draws a tall face\'s copies longer than their spacing, holding the run\'s ends where they were', () => {
    const line = [[0, 0], [120, 0]];
    for (const [low, tall] of [[-3, false], [-17, true]] as const) {
      const cs = cliffCopies(line, 0, low, false);
      expect(cs.length).toBeGreaterThan(1);
      const ends = (c: (typeof cs)[number]) => [c.t - c.span / 2, c.t + c.span / 2];
      const lo = Math.min(...cs.map((c) => ends(c)[0])), hi = Math.max(...cs.map((c) => ends(c)[1])), ext = CLIFF.depth * 0.8;
      expect(lo).toBeCloseTo(-ext, 5); expect(hi).toBeCloseTo(120 + ext, 5);
      for (let k = 1; k < cs.length; k++) {
        const gap = ends(cs[k])[0] - ends(cs[k - 1])[1];
        if (tall) expect(gap).toBeLessThan(-0.2 * cs[k].each); else expect(gap).toBeCloseTo(0, 5);
      }
    }
  });
  it('shows of the pass\'s beds a part about as long as it is high, and the floor\'s side reads the same part', () => {
    const line = [[0, 0], [9, 0]], sh = cliffScale(3, 0, CLIFF.sink, true), [copy] = cliffCopies(line, 3, 0, true);
    const { from, to } = runPart(copy, sh, true), squeeze = copy.span / (to - from) / sh;
    expect(squeeze).toBeGreaterThan(0.65); expect(squeeze).toBeLessThan(1.5);
    expect(from).toBeGreaterThanOrEqual(-CLIFF.len / 2); expect(to).toBeLessThanOrEqual(CLIFF.len / 2 + 1e-9);
    const [view] = cliffViews(line, 3, 0, true, CLIFF.sink, 1 / 0.6, undefined, true), at = (u: number) => view.at(copy.p[0] + copy.d[0] * (copy.t + u), copy.p[1] + copy.d[1] * (copy.t + u), 0)[0];
    const ends = [at(-copy.span / 2), at(copy.span / 2)].sort((a, b) => a - b);
    expect(ends[0]).toBeCloseTo(from, 5); expect(ends[1]).toBeCloseTo(to, 5);
    // (the other rock is always shown whole)
    expect(runPart(copy, sh, false)).toMatchObject({ n: 1, from: -CLIFF.len / 2, to: CLIFF.len / 2 });
  });
});
