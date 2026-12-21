import { describe, expect, it } from 'vitest';
import { flowOf, MAX_D, shoreField } from '../src/world/kit-water';

const decode = (v: number) => (v / 255 - 0.5) * 2 * MAX_D;

describe('kit water', () => {
  it('measures the distance to the shore, but not to the map edge', () => {
    // a 10 x 10 sea in the corner of a 10 x 20 map: its left, top and right sides are the map's edge, its bottom is shore
    const sea = [[[0, 0], [10, 0], [10, 10], [0, 10]]];
    const f = shoreField(sea, { x0: 0, y0: 0, x1: 10, y1: 12 }, 1, [10, 20]);
    const at = (x: number, y: number) => decode(f.data[(y * f.W + x) * 2]);   // R: the shore's distance (G is a lip's cut)
    expect(at(5, 9)).toBeCloseTo(1, 1);        // a cell from the shore
    expect(at(5, 2)).toBeCloseTo(MAX_D, 1);    // far from the shore (the map edge doesn't count)
    expect(at(0, 5)).toBeGreaterThan(3);       // on the map edge: no foam there
    expect(at(5, 11)).toBeLessThan(0);         // beyond the shore: outside the water
  });

  it('stops the water at a fall lip, with no shore foam along it', () => {
    // a stream 4 wide running down to a lip along its bottom edge (y = 10), on a 20 x 20 map
    const stream = [[[8, 0], [12, 0], [12, 10], [8, 10]]];
    const lip = (ax: number, ay: number, bx: number, by: number) => ay === 10 && by === 10;
    const f = shoreField(stream, { x0: 6, y0: 0, x1: 14, y1: 12 }, 1, [20, 20], undefined, lip);
    const sd = (x: number, y: number) => decode(f.data[((y - 0) * f.W + (x - 6)) * 2]);
    const cut = (x: number, y: number) => f.data[((y - 0) * f.W + (x - 6)) * 2 + 1] / 255;
    expect(sd(10, 9)).toBeGreaterThan(1.5);    // a cell before the lip: as far from a shore as its banks are (no foam)
    expect(sd(10, 11)).toBeGreaterThan(1.5);   // past the lip it still reads as water (no foam where the field blends)
    expect(cut(10, 9)).toBeLessThan(0.5);      // before the lip: kept
    expect(cut(10, 10)).toBeCloseTo(0.5, 1);   // the cut lies on the lip's line
    expect(cut(10, 11)).toBeGreaterThan(0.5);  // past it: cut
    expect(cut(10, 5)).toBe(0);                // far up the stream: no cut
    expect(cut(4 + 2, 5)).toBe(0);             // beside the stream, outside its bank: not water past a lip
  });

  it('flows a stream along its length, and lets the sea drift', () => {
    const stream = [[0, 0], [40, 0], [40, 2], [0, 2]];
    const [sx, sy] = flowOf(stream);
    expect(Math.abs(sx)).toBeGreaterThan(Math.abs(sy) * 10);
    expect(flowOf([[0, 0], [20, 0], [20, 18], [0, 18]])).toEqual([0.012, 0.007]);
  });
});
