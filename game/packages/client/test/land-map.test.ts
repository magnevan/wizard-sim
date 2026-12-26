import { describe, expect, it } from 'vitest';
import { STOP_PHASE, createWorld, loadRooms, stopsNow, tripMoves, type World } from '@wizard-sim/sim';
import { hasRoad, layNames, placesOn } from '../src/land-map';

const ROADS = ['trip', 'trip2', 'trip3', 'trip4', 'trip5', 'trip6'] as const;
await loadRooms([...ROADS, 'practice']);
describe('the map of a road through generated land', () => {
  it('is drawn for the roads and not for the rooms with a picture of their own', () => {
    expect(hasRoad(createWorld(1, 1, { room: 'trip3' }).def)).toBe(true);
    expect(hasRoad(createWorld(1, 1, { room: 'practice' }).def)).toBe(false);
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
  it('keeps names off the marks, off each other and inside the picture', () => {
    const at: [number, number][] = [[100, 100], [130, 110], [295, 195]], all = layNames(at.map(([x, y]) => ({ x, y, w: 90, h: 18 })), at, 300, 200);
    const hit = (a: typeof all[0], b: typeof all[0]) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    all.forEach((a, i) => { all.forEach((b, j) => { if (i < j) expect(hit(a, b)).toBe(false); }); expect(a.x >= 0 && a.y >= 0 && a.x + a.w <= 300 && a.y + a.h <= 200).toBe(true); });
  });
});
