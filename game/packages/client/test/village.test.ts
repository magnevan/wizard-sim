/** How a wide land's village is laid out (tools/wilds/village.mjs) and what stands in its yards (yards.mjs). */
import { describe, expect, it } from 'vitest';
import kit from '../../../../tools/kit/kit.json';
// @ts-expect-error -- a plain script without types
import * as village from '../../../../tools/wilds/village.mjs';
// @ts-expect-error -- a plain script without types
import * as yards from '../../../../tools/wilds/yards.mjs';

type Pt = [number, number];
interface Yard { size: Pt; groups: { by: string; things?: [string, number, number, number?, number?][] }[] }
interface Thing { piece: string; at: Pt; turn: number; scale?: number }
const { YARDS, outline, shape, within, furnish, ground, meet } = yards as {
  ground: (it: Thing) => Pt[]; meet: (a: Pt[], b: Pt[]) => boolean;
  YARDS: Record<string, Yard>; outline: (rnd: () => number, hw: number, size: number) => Pt[]; shape: (corners: Pt[], hw: number) => Pt[]; within: (poly: Pt[], p: Pt, off?: number) => boolean;
  furnish: (yard: Yard, corners: Pt[], hw: number) => { things: Thing[] } | null;
};
const PIECES = (kit as { pieces: Record<string, { footprint?: number[] }> }).pieces;

/** A village on open ground with one road through it, and a lake to the south if `lake`. */
function lay(lake: boolean, room = 200) {
  const taken: [number, number, number][] = [], road = (sx: number): Pt[] => Array.from({ length: 34 }, (_, i) => [sx * i * 2, 0]);
  const wet = (_x: number, y: number) => lake && y > 70, near = (x: number, y: number) => (Math.abs(x) > 66 ? Math.hypot(Math.abs(x) - 66, y) : Math.abs(y));
  const free = (x: number, y: number, r: number) => Math.hypot(x, y) < room && !wet(x, y + r) && near(x, y) > r + 3.4 && taken.every(([a, b, q]) => Math.hypot(a - x, b - y) > q + r);
  const objects: { id?: string; kind: string; piece?: string; at: Pt; turn?: number; scale?: number }[] = [], ways: string[] = [], lines: { what: string; pts: Pt[]; w: number }[] = [], fences: Pt[][] = [];
  let n = 0;
  const got = village.layVillage({
    hub: { id: 'village', x: 0, y: 0, r: 58, i: 0 }, arms: [road(1), road(-1)], kinds: ['inn', 'farmhouse', 'croft', 'smithy', 'farmhouse', 'corner', 'hut', 'farmhouse', 'croft', 'shed'], rnd: () => (n = (n * 7 + 3) % 11) / 11, builders: {},
    halfOf: () => [5, 4], put: (piece: string, x: number, y: number, r: number) => { taken.push([x, y, r]); objects.push({ kind: 'put', piece, at: [x, y] }); return true; },
    shut: (x: number, y: number, r: number) => taken.push([x, y, r]), free, wet, roadNear: near, trackNear: () => 1e9, trodden: (pts: Pt[], w: number, what: string) => { ways.push(what); lines.push({ what, pts, w }); }, fence: (what: string, pts: Pt[]) => { if (what === 'yard') fences.push(pts); }, objects, at: (x: number, y: number) => [x, y] as Pt,
  });
  return { got, objects, ways, lines, near, fences };
}

describe('a village of a wide land', () => {
  it('has houses with yards, one field in strips, graves and lanes, wherever there is room', () => {
    const { got, objects, ways } = lay(false);
    expect(got.short).toEqual([]);
    expect(got.plots).toBeGreaterThanOrEqual(8);
    expect(got.yards).toBeGreaterThanOrEqual(6);
    expect(got.strips).toBeGreaterThanOrEqual(4);
    expect(got.graves).toBeGreaterThan(0);
    expect(ways).toContain('the lane to the field');
    // every strip lies against another
    const strips = objects.filter((o) => o.piece?.startsWith('setpiece.field-'));
    for (const a of strips) expect(Math.min(...strips.filter((b) => b !== a).map((b) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1])))).toBeLessThan(15.5);
  });
  it('has a way down to water that is near, with a boat', () => {
    const { got, objects, ways } = lay(true);
    expect(got.water).toBe(true);
    expect(ways).toContain('the way down to the water');
    expect(objects.some((o) => o.piece === 'dress.old-boat')).toBe(true);
  });
  it('has every yard whole on the land: nothing through its fence, and no fence through another', () => {
    const { objects, fences } = lay(false);
    expect(fences.length).toBeGreaterThanOrEqual(6);
    const side = (a: Pt, b: Pt, c: Pt): number => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    const crosses = (a: [Pt, Pt][], b: [Pt, Pt][]): boolean => a.some(([p, q]) => b.some(([r, t]) => side(p, q, r) !== side(p, q, t) && side(r, t, p) !== side(r, t, q)));
    const edges = fences.map((f) => f.slice(1).map((q, i): [Pt, Pt] => [f[i], q]));
    for (const [i, a] of edges.entries()) {
      for (const it of objects.filter((o) => o.id?.startsWith(`yard-village-${i}-`))) expect(crosses(a, ground(it as Thing).map((c, q, all): [Pt, Pt] => [c, all[(q + 1) % 4]])), `${it.piece} through the fence of yard ${i}`).toBe(false);
      for (const b of edges.slice(i + 1)) expect(crosses(a, b)).toBe(false);
    }
  });
  /** u from a point to a line. */
  const off = ([x, y]: Pt, pts: Pt[]): number => Math.min(...pts.slice(1).map(([bx, by], i) => { const [ax, ay] = pts[i], q = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1))); return Math.hypot(x - ax - (bx - ax) * q, y - ay - (by - ay) * q); }));
  for (const lake of [false, true]) it(`has no path that joins nothing${lake ? ', by a lake' : ''}`, () => {
    const { lines, near } = lay(lake);
    expect(lines.map((l) => l.what)).toContain('the way into the barn');
    // (spread from the roads and the green over every path that touches one already reached; ground worn round a thing in a yard is no path)
    const paths = lines.filter((l) => l.pts.length > 2 || l.what !== 'worn ground in a yard'), reached = new Set(paths.filter((l) => l.pts.some(([x, y]) => near(x, y) < 3 || Math.hypot(x, y) < 11)));
    for (let more = true; more;) { more = false; for (const a of paths) if (!reached.has(a) && [...reached].some((b) => a.pts.some((q) => off(q, b.pts) < (a.w + b.w) / 2) || b.pts.some((q) => off(q, a.pts) < (a.w + b.w) / 2))) { reached.add(a); more = true; } }
    expect(paths.filter((l) => !reached.has(l)).map((l) => l.what)).toEqual([]);
  });
  it("has no lane of its own beside the way to the water", () => {
    const { lines } = lay(true), down = lines.find((l) => l.what === 'the way down to the water')!, lanes = lines.filter((l) => l.what === "the village's own lane");
    expect(lanes.length).toBeGreaterThan(0);
    for (const l of lanes) for (const p of l.pts) if (Math.hypot(...p) > 22) expect(off(p, down.pts)).toBeGreaterThan(8);
  });
  it('says what there was no room for', () => {
    expect(lay(false, 14).got.short.length).toBeGreaterThan(0);
  });
});

describe("the yards behind a village's houses", () => {
  /** The same numbers every time. */
  const dice = (n: number) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  for (const [name, yard] of Object.entries(YARDS)) it(`${name}: pieces of the kit, that stand inside its fence and off each other`, () => {
    for (const g of yard.groups) for (const [piece] of g.things ?? []) expect(PIECES[piece]?.footprint, piece).toBeDefined();
    let laid = 0;
    const most = new Set<number>();
    for (let q = 0; q < 60; q++) {
      const rnd = dice(q + 1), hw = 4 + (q % 4), [least, top] = yard.size, corners = outline(rnd, hw, least + (top - least) * rnd()), has = furnish(yard, corners, hw);
      if (!has) continue;
      laid++; most.add(has.things.length);
      for (const [i, a] of has.things.entries()) {
        for (const c of ground(a)) expect(within(shape(corners, hw), c), `${a.piece} in ${JSON.stringify(corners)}`).toBe(true);
        for (const b of has.things.slice(i + 1)) expect(meet(ground(a), ground(b)), `${a.piece} in ${b.piece}`).toBe(false);
      }
    }
    expect(laid, 'yards with room for the first group').toBeGreaterThan(20);
    if (yard.groups.length > 1) expect(most.size, 'a small yard holds less than a big one').toBeGreaterThan(1);
  });
  it('are not all of one size', () => {
    const rnd = dice(5), deep = Array.from({ length: 40 }, () => Math.max(...outline(rnd, 5, rnd()).map((p) => p[1])));
    expect(Math.max(...deep) - Math.min(...deep)).toBeGreaterThan(5);
  });
});
