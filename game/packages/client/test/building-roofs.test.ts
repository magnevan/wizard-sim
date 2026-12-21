import { describe, expect, it } from 'vitest';
import { blank, defaultRoof, roofAt, type Building, type Pt, type Volume } from '../src/world/building/model';
import { newDormers, peaks, roofLines, roofParts } from '../src/world/building/roofs';

// 10 m east–west by 6 m, walls to 8 m
const box = (id: string, x0 = 0, x1 = 10): Volume => ({ id, name: id, poly: [[x0, 0], [x1, 0], [x1, 6], [x0, 6]] as Pt[], base: 0, top: 8, roof: { ...defaultRoof(), kind: 'gable', axis: 'x', pitch: 45, eave: 0.3, verge: 0.2 } });
const doc = (...volumes: Volume[]): Building => ({ ...blank('t'), cell: 1, volumes });

describe('roof extras', () => {
  it('an A roof has one ridge, from verge to verge; a hip roof a ridge and four hips', () => {
    const v = box('a'), lines = roofLines(v, doc(v));
    expect(lines).toHaveLength(1);
    expect(lines[0].kind).toBe('ridge');
    expect(Math.abs(lines[0].a[0] - lines[0].b[0])).toBeCloseTo(10.4);
    expect(lines[0].a[2]).toBeCloseTo(11);
    v.roof.kind = 'hip';
    const hip = roofLines(v, doc(v));
    expect(hip.filter((l) => l.kind === 'ridge')).toHaveLength(1);
    expect(hip.filter((l) => l.kind === 'hip')).toHaveLength(4);
    v.roof.kind = 'flat';
    expect(roofLines(v, doc(v))).toHaveLength(0);
  });
  it('finials stand on gable ends and on a spire\'s tip, not on a hip roof\'s ridge ends', () => {
    const v = box('a');
    expect(peaks(v, doc(v))).toHaveLength(2);
    expect(peaks(v, doc(v)).every((k) => Math.abs(k.p[2] - 11) < 1e-6 && Math.abs(k.p[1] - 3) < 1e-6)).toBe(true);
    v.roof.kind = 'hip';
    expect(peaks(v, doc(v))).toHaveLength(0);
    const sq: Volume = { ...box('s'), poly: [[0, 0], [6, 0], [6, 6], [0, 6]], roof: { ...defaultRoof(), kind: 'hip', pitch: 45 } };
    const tip = peaks(sq, doc(sq));
    expect(tip).toHaveLength(1);
    expect(tip[0].p[0]).toBeCloseTo(3); expect(tip[0].p[2]).toBeCloseTo(11);
  });
  it('no finial where the ridge runs into a taller volume', () => {
    const v = box('a'), tall: Volume = { ...box('t', 9, 14), top: 14 };
    expect(peaks(v, doc(v, tall))).toHaveLength(1);
  });
  it('capping and finials are drawn only when asked for', () => {
    const v = box('a');
    expect(roofParts(v, doc(v))).toHaveLength(0);
    v.roof.cap = 0.2; v.roof.finial = 1;
    const parts = roofParts(v, doc(v)), cap = parts.find((p) => p.key === 'r:cap')!, fin = parts.find((p) => p.key === 'r:finial')!;
    expect(cap.roof).toBe(true);
    expect(Math.max(...cap.faces.flatMap((f) => f.pts).map((q) => q[2]))).toBeCloseTo(11.1);
    expect(Math.max(...fin.faces.flatMap((f) => f.pts).map((q) => q[2]))).toBeCloseTo(12);
    const all = parts.flatMap((p) => p.faces).flatMap((f) => [...f.pts.flat(), ...f.out]);
    expect(all.every(Number.isFinite)).toBe(true);
  });
  it('a raking cornice runs up each gable under the roof, and an emblem sits in a gable that can hold it', () => {
    const v = box('a'); v.roof.rake = 0.3; v.roof.emblem = 1;
    const parts = roofParts(v, doc(v)), rake = parts.find((p) => p.key === 'r:rake')!, emb = parts.find((p) => p.key === 'r:emblem')!;
    // two gables of two slopes, two steps of five faces on each
    expect(rake.faces).toHaveLength(40);
    const zs = rake.faces.flatMap((f) => f.pts).map((q) => q[2]);
    // under the slab at the peak (11 less its 0.2), and it stands out of the end walls
    expect(Math.max(...zs)).toBeCloseTo(10.8);
    expect(Math.min(...rake.faces.flatMap((f) => f.pts).map((q) => q[0]))).toBeCloseTo(-0.18);
    // a rim and a boss on each gable, on its centre line
    expect(emb.faces).toHaveLength(84);
    expect(emb.faces.flatMap((f) => f.pts).every((q) => Math.abs(q[1] - 3) <= 0.5 + 1e-9 && q[2] > 8 && q[2] < 11)).toBe(true);
    expect(parts.flatMap((p) => p.faces).flatMap((f) => [...f.pts.flat(), ...f.out]).every(Number.isFinite)).toBe(true);
    // too big for the gable: left out
    v.roof.emblem = 3;
    expect(roofParts(v, doc(v)).find((p) => p.key === 'r:emblem')!.faces).toHaveLength(0);
    // a hip roof has no gables
    v.roof.kind = 'hip';
    expect(roofParts(v, doc(v)).flatMap((p) => p.faces)).toHaveLength(0);
  });
  it('dormers stand on the slope and their roofs run back onto it', () => {
    const v = box('a'); v.roof.dormers = [{ ...newDormers(v), count: 2, width: 1.4, height: 1.2, back: 0.5, pitch: 45, walls: [0] }];
    // each front holds a window unless told not to: a pane apiece, inside the front
    const panes = roofParts(v, doc(v)).find((p) => p.mat === 'glass')!.faces;
    expect(panes).toHaveLength(2);
    for (const f of panes) expect(f.pts.every((q) => q[2] > 8.5 && q[2] < 8.5 + 1.2 + 0.7 && Math.abs(q[1] - 0.6) < 1e-6)).toBe(true);
    v.roof.dormers[0].window = false;
    const d = doc(v), parts = roofParts(v, d), walls = parts.find((p) => p.key === 'd:d1' && !p.roof && !p.mat)!, roof = parts.find((p) => p.key === 'd:d1' && p.roof)!;
    // two dormers: a front and two cheeks each
    expect(walls.faces).toHaveLength(2 * 3);
    const surface = roofAt(v, 1), front = walls.faces[0].pts;
    // the front's foot is on the slope half a metre in, its peak 1.2 m of wall and 0.7 m of gable above that
    expect(Math.min(...front.map((q) => q[2]))).toBeCloseTo(8.5);
    expect(Math.max(...front.map((q) => q[2]))).toBeCloseTo(8.5 + 1.2 + 0.7);
    expect(front.every((q) => Math.abs(q[1] - 0.5) < 1e-6)).toBe(true);
    // centred on the two halves of the wall
    expect([...new Set(walls.faces.filter((f) => f.pts.length === 5).map((f) => +(f.pts.reduce((s, q) => s + q[0], 0) / 5).toFixed(2)))].sort()).toEqual([2.5, 7.5]);
    // each roof plane's back corners lie on the main roof
    const tops = roof.faces.filter((f) => f.out[2] === 1);
    expect(tops).toHaveLength(4);
    for (const f of tops) for (const q of [f.pts[1], f.pts[2]]) expect(Math.abs(surface([q[0], q[1]]) - q[2])).toBeLessThan(1e-6);
    // too wide a dormer for the slope it has is left out, not drawn through the ridge
    v.roof.dormers[0].height = 6;
    expect(roofParts(v, d).find((p) => !p.roof)!.faces).toHaveLength(0);
    v.roof.dormers[0].hidden = true;
    expect(roofParts(v, d)).toHaveLength(0);
  });
});
