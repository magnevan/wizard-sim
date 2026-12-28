/** Where a side road joins another, wheels turn off it both ways (world/road-turns.ts), and the weathering sends people along the roads (tools/wilds/traffic.mjs). */
import { describe, expect, it } from 'vitest';
import { type Pt, roadJoin, roadTurns, TURN } from '../src/world/road-turns';
// @ts-expect-error a plain script
import { traffic } from '../../../../tools/wilds/traffic.mjs';

const row = (a: Pt, b: Pt, n = 20): Pt[] => Array.from({ length: n + 1 }, (_, i): Pt => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
const lawn = (): boolean => true;

describe('wheels turning off a side road', () => {
  const main = row([-40, 0], [40, 0]), side = row([0, 40], [0, 1]);
  it('turn both ways into a road that goes by, and end on its middle', () => {
    const t = roadTurns([main, side], new Set(['1:1']), lawn);
    expect(t.curves.length).toBe(2);
    expect(t.curves.map((c) => Math.sign(c[c.length - 1][0])).sort()).toEqual([-1, 1]);
    for (const c of t.curves) { expect(Math.abs(c[c.length - 1][1])).toBeLessThan(0.01); expect(c[0][0]).toBeCloseTo(0, 5); }
    expect(t.ends.get('1:1')).toMatchObject({ kind: 'turns', back: TURN.reach });
  });
  it('start at a bridge\'s last board where one ends close by, and run on where the ways meet on the bridge itself', () => {
    const deck = (_x: number, y: number): boolean => y < 4, on = roadTurns([main, side], new Set(['1:1']), deck), end = on.ends.get('1:1')!;
    expect(end.kind).toBe('turns'); expect(end.back).toBeGreaterThan(2); expect(end.back).toBeLessThan(3.1);
    expect(roadTurns([main, side], new Set(['1:1']), () => false)).toEqual({ ends: new Map([['1:1', { kind: 'runs-on', back: 0 }]]), curves: [] });
  });
  it('join two loose ends at a corner once, and leave a road that ends alone as it was', () => {
    expect(roadTurns([row([-30, 0], [0, 0]), row([0, 1], [0, 30])], new Set(['0:1', '1:0']), lawn).curves.length).toBe(1);
    expect(roadTurns([row([-30, 0], [0, 0])], new Set(['0:0', '0:1']), lawn)).toEqual({ ends: new Map(), curves: [] });
    expect(roadTurns([row([-30, 0], [0, 0])], new Set(['0:0', '0:1']), () => false)).toEqual({ ends: new Map(), curves: [] });
  });
  it('go on over a gap or round a corner between two lines of one road, and add nothing where they simply run on', () => {
    expect(roadJoin(row([0, 0], [-30, 0]), row([0, 0], [30, 0]))).toBeNull();
    const gap = roadJoin(row([0, 0], [-30, 0]), row([4, 0], [30, 0]))!, bent = roadJoin(row([0, 0], [-30, 0]), row([0, 0], [15, 20]))!;
    expect(gap[0][0]).toBeCloseTo(-TURN.join, 5); expect(gap[14][0]).toBeCloseTo(4 + TURN.join, 5); for (const p of gap) expect(Math.abs(p[1])).toBeLessThan(0.01);
    expect(bent[7][1]).toBeGreaterThan(0.2);
  });
  it('start on the road itself where the side road is shorter than a turn', () => {
    const t = roadTurns([main, row([0, 5], [0, 1])], new Set(['1:1']), lawn), back = t.ends.get('1:1')!.back;
    expect(back).toBeLessThan(4); expect(t.curves.length).toBe(2);
    for (const c of t.curves) for (const [x, y] of c) expect(Number.isFinite(x + y)).toBe(true);
  });
});

describe('who goes where', () => {
  type Way = { pts: Pt[]; half: number; use: number };
  // two villages on one road with a bridge's worth of it between them, a way off to nowhere in the middle
  const roads = [row([0, 0], [100, 0]), row([100, 0], [200, 0]), row([100, 0], [100, 90])].map((pts) => ({ pts, half: 1.4 }));
  const ways = traffic(roads, [{ x: 5, y: 8, n: 9 }, { x: 195, y: 8, n: 9 }]) as Way[], use = (x: number, y: number): number => Math.max(0, ...ways.filter((w) => w.pts.some((p) => Math.hypot(p[0] - x, p[1] - y) < 0.1)).map((w) => w.use));
  it('treads the road between two villages most, and a way to nowhere least', () => {
    expect(use(50, 0)).toBe(1); expect(use(150, 0)).toBeGreaterThan(0.9);
    expect(use(100, 45)).toBeGreaterThan(0); expect(use(100, 45)).toBeLessThan(0.6);
  });
  it('cuts the corners people turn at', () => {
    expect(ways.some((w) => w.pts.length === 13 && w.pts[6][0] > 100 && w.pts[6][1] > 0.5)).toBe(true);
  });
  it('crosses an old square between two roads that stop at it, without treading it here', () => {
    const cut = traffic([row([0, 0], [80, 0]), row([130, 0], [200, 0])].map((pts) => ({ pts, half: 1.4 })), [{ x: 5, y: 8, n: 9 }, { x: 195, y: 8, n: 9 }]) as Way[];
    expect(Math.max(...cut.map((w) => w.use))).toBe(1);
    expect(cut.some((w) => w.pts.some((p) => p[0] > 80.1 && p[0] < 129.9))).toBe(false);
  });
});
