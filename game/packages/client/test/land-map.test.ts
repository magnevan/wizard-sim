import { describe, expect, it } from 'vitest';
import { BTN, HAUL_PHASE, MAX_SEATS, NO_INPUT, STOPS, ROOMS, STOP_PHASE, THING, bellTaken, createWorld, loadRooms, moveThing, oxNow, quantize, registerRoom, step, stopsNow, taleEnded, taleOf, thingOf, tripMoves, type Room, type World } from '@wizard-sim/sim';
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
  it('gives no tick for a place whose people went home when the story ended, if the party never met them', () => {
    const def = ROOMS.trip2, by = def.markers.find((m) => m.id === 'way-1')!; registerRoom('they-went-home' as Room, { ...def, id: 'they-went-home' as Room, markers: [...def.markers, ...['tale-war', 'drill', 'callers', 'village'].map((id) => ({ ...by, id }))] });
    const w = createWorld(1, 1, { room: 'they-went-home' as Room }), S = 14, k = (id: string): number => STOPS.findIndex((q) => q.id === id), is = (id: string) => placesOn(w).find((p) => p.key === `stop${k(id)}`)!;
    w.trip!.stops[k('drill') * S] = w.trip!.stops[k('callers') * S] = STOP_PHASE.won; w.trip!.stops[k('callers') * S + 7] = 1;
    expect(is('drill').is).toBe('won'); // (the story isn't over)
    w.trip!.stops[k(taleOf(w)!.ends) * S] = STOP_PHASE.won;
    expect(taleEnded(w)).toBe(true);
    expect([is('drill').is, is('drill').name]).toEqual(['left', expect.stringMatching(/\(nobody there now\)$/)]);
    expect(is('callers').is).toBe('won');
    w.trip!.stops[k('village') * S] = STOP_PHASE.won; expect([is('village').is, is('village').name]).toEqual(['home', 'The village']); // (they left it, and its people are at home)
  });
  it('rings the village of a land without a story once its trouble is over, as it has something for the party', () => {
    const def = ROOMS.trip2, by = def.markers.find((m) => m.id === 'way-1')!; registerRoom('quiet-now' as Room, { ...def, id: 'quiet-now' as Room, markers: [...def.markers, { ...by, id: 'calm' }, { ...by, id: 'camp' }] });
    const w = createWorld(1, 1, { room: 'quiet-now' as Room }), S = 14, k = (id: string): number => STOPS.findIndex((q) => q.id === id), rung = () => !!placesOn(w).find((p) => p.key === `stop${k('calm')}`)!.told;
    w.trip!.stops[k('calm') * S] = STOP_PHASE.won; expect(rung()).toBe(false);
    w.trip!.stops[k('camp') * S] = STOP_PHASE.won; expect(rung()).toBe(false); // (the dead have a place of their own here)
    w.trip!.stops[k('barrow') * S] = STOP_PHASE.won; expect(rung()).toBe(true);
  });
  it('gives no tick for the villager the goblins got away with, and says so', () => {
    const def = ROOMS.trip2; registerRoom('off-with-him' as Room, { ...def, id: 'off-with-him' as Room, markers: [...def.markers, { ...def.markers.find((m) => m.id === 'way-1')!, id: 'carried' }] });
    const w = createWorld(1, 1, { room: 'off-with-him' as Room }), k = STOPS.findIndex((q) => q.id === 'carried');
    tripMoves.skip(w, 'carried'); w.trip!.haul[0] = HAUL_PHASE.gone;
    expect(placesOn(w).find((p) => p.key === `stop${k}`)).toMatchObject({ is: 'find', name: 'They got away with the villager' });
  });
  it('shows the ox and his bell from when a wizard has had the bell, until it hangs at home', async () => {
    await loadRooms(['furrow']); const def = ROOMS['furrow' as Room], has = (id: string) => def.markers.some((m) => m.id === id), spot = def.markers.find((m) => m.id === 'ox-0')!;
    registerRoom('oxmap' as Room, { ...def, id: 'oxmap' as Room, markers: [...def.markers, ...['tale-furrow', 'way-0', 'bell-walk-0', 'bell-walk-1', 'bell-walk-2', 'bell-end-0', 'bell-end-1', 'bell', 'farm-yard-0', 'farm-door-0', 'farm-held-0', 'farm-from-0', 'farm-from-1', 'farm-to-0', 'farm-to-1', 'farm-turid-0', 'roadhome'].filter((id) => !has(id)).map((id, n) => ({ ...spot, id, x: spot.x + n * 3 }))] });
    const w = createWorld(1, 1, { room: 'oxmap' as Room, dummies: false }), shown = () => placesOn(w).filter((p) => p.is === 'ox' || p.is === 'bell').map((p) => p.key), bell = thingOf(w, THING.bell)!;
    const fence = () => placesOn(w).some((p) => p.name === 'The log fence on the road home');
    expect(shown()).toEqual([]); expect(fence()).toBe(false); // (nobody is there yet)
    moveThing(w, bell.k, w.bodies.x[0], w.bodies.y[0]); const no = Array.from({ length: MAX_SEATS }, () => NO_INPUT); step(w, no); step(w, no.map((q, i) => (i ? q : quantize({ ...NO_INPUT, buttons: BTN.use })))); step(w, no);
    expect(bellTaken(w)).toBe(true); expect(shown()).toEqual(['ox', 'bell']); expect(fence()).toBe(true);
    const at = placesOn(w).find((p) => p.key === 'ox')!; expect(Math.hypot(at.x - oxNow(w)!.middle[0], at.y - oxNow(w)!.middle[1])).toBeLessThan(3);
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
