import { describe, expect, it } from 'vitest';
import { HAUL_PHASE, STOPS, ROOMS, STOP_PHASE, createWorld, loadRooms, registerRoom, stopsNow, tripMoves, type Room, type World } from '@wizard-sim/sim';
import { crossingsOf, hasRoad, layNames, linesOf, placesOn } from '../src/land-map';

const ROADS = ['trip', 'trip2', 'trip3', 'trip4', 'trip5', 'trip6'] as const;
await loadRooms([...ROADS, 'practice']);
describe('the map of a road through generated land', () => {
  it('is drawn for the roads and not for the rooms with a picture of their own', () => {
    expect(hasRoad(createWorld(1, 1, { room: 'trip3' }).def)).toBe(true);
    expect(hasRoad(createWorld(1, 1, { room: 'practice' }).def)).toBe(false);
  });
  it('draws the one road of a narrow land, and each road and track of a wide one apart', () => {
    const { def } = createWorld(1, 1, { room: 'trip3' }), one = linesOf(def), at = (id: string, x: number) => ({ ...def.markers![0], id, x, y: 0 });
    expect(one.roads.length).toBe(1);
    expect(one.roads[0].length).toBeGreaterThan(5);
    const wide = linesOf({ ...def, markers: [...def.markers!, at('road-0-0', 1), at('road-0-1', 2), at('road-1-0', 7), at('road-1-1', 8), at('lane-0-0', 4), at('lane-0-1', 5)] });
    expect(wide.roads).toEqual([[[1, 0], [2, 0]], [[7, 0], [8, 0]]]);
    expect(wide.tracks).toEqual([[[4, 0], [5, 0]]]);
  });
  it('names every stop there is on each road, with the start and the merchant', () => {
    for (const room of ROADS) {
      const w: World = createWorld(1, 2, { room }), on = placesOn(w), stops = on.filter((p) => p.key.startsWith('stop'));
      expect(stops.length, room).toBe(stopsNow(w).length);
      expect(stops.every((p) => p.is === 'ahead' && /^[A-Z].* /.test(p.name)), room).toBe(true);
      expect(on.filter((p) => p.is === 'start').length).toBe(1);
      expect(on.some((p) => p.is === 'merchant'), room).toBe(room === 'trip3' || room === 'trip4');
    }
  });
  it('shows a stop as beaten once it is', () => {
    const w = createWorld(1, 1, { room: 'trip3' }), s = stopsNow(w)[0];
    tripMoves.skip(w, s.id);
    expect(stopsNow(w)[0].phase).toBe(STOP_PHASE.won);
    expect(placesOn(w).find((p) => p.key === `stop${s.k}`)!.is).toBe('won');
  });
  it('lights up whoever begins the land\'s story, before anybody has spoken', () => {
    const def = ROOMS.trip2, by = def.markers.find((m) => m.id === 'way-1')!; registerRoom('has-a-gate' as Room, { ...def, id: 'has-a-gate' as Room, markers: [...def.markers, { ...by, id: 'tale-chief' }, { ...by, id: 'morten' }, { ...by, id: 'sissel' }] });
    const w = createWorld(1, 1, { room: 'has-a-gate' as Room }); w.trip!.stops[STOPS.findIndex((q) => q.id === 'calm-gate') * (w.trip!.stops.length / STOPS.length)] = STOP_PHASE.won; // (as quiet places are from the first tick)
    const on = placesOn(w);
    expect(on.filter((p) => p.told).map((p) => p.name)).toEqual(["Morten's gate"]);
    expect(on.some((p) => /handcart/.test(p.name))).toBe(false);
  });
  it('gives no tick for the villager the goblins got away with, and says so', () => {
    const def = ROOMS.trip2; registerRoom('off-with-him' as Room, { ...def, id: 'off-with-him' as Room, markers: [...def.markers, { ...def.markers.find((m) => m.id === 'way-1')!, id: 'carried' }] });
    const w = createWorld(1, 1, { room: 'off-with-him' as Room }), k = STOPS.findIndex((q) => q.id === 'carried');
    tripMoves.skip(w, 'carried'); w.trip!.haul[0] = HAUL_PHASE.gone;
    expect(placesOn(w).find((p) => p.key === `stop${k}`)).toMatchObject({ is: 'find', name: 'They got away with the villager' });
  });
  it('knows a bridge by its planks or its stone, and no other floor', () => {
    const { def } = createWorld(1, 1, { room: 'trip3' }), floor = (mat: string, x: number) => ({ mat, polys: [[[[x, 10], [x + 4, 10], [x + 4, 14], [x, 14]]]] });
    const at = crossingsOf(def, { size: [100, 100], instances: [], floors: [floor('deck', 10), floor('paving', 60), floor('meadow', 30)] });
    expect(at.slice(0, 2)).toEqual([[-38, -38], [12, -38]]);
    expect(at.length).toBe(4); // (and the road's two ends)
  });
  it('keeps a name off a bridge or a fork when there is room elsewhere', () => {
    const lay = (clear: [number, number][]) => layNames([{ x: 150, y: 100, w: 90, h: 18 }], [[150, 100]], 300, 200, [], clear)[0], under = lay([]), other = lay([[150, 124]]);
    expect(under.y).toBeGreaterThan(100);
    expect(other).not.toEqual(under);
  });
  it('keeps names off the marks, off each other and inside the picture', () => {
    const at: [number, number][] = [[100, 100], [130, 110], [295, 195]], all = layNames(at.map(([x, y]) => ({ x, y, w: 90, h: 18 })), at, 300, 200);
    const hit = (a: typeof all[0], b: typeof all[0]) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    all.forEach((a, i) => { all.forEach((b, j) => { if (i < j) expect(hit(a, b)).toBe(false); }); expect(a.x >= 0 && a.y >= 0 && a.x + a.w <= 300 && a.y + a.h <= 200).toBe(true); });
  });
});
