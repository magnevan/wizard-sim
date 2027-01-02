import { expect, it } from 'vitest';
import { ROOMS, loadRooms, type RoomDef } from '@wizard-sim/sim';
import { postsOf, signWords } from '../src/signposts';
import type { LandScene } from '../src/land-map';

await loadRooms(['trip2']);
/** A land of three roads that meet in 0, 0: 100 u east, 80 u north, 120 u west. */
const land = (...places: [string, number, number][]): RoomDef => {
  const like = ROOMS.trip2.markers[0], road = (k: number, dx: number, dy: number, far: number) => Array.from({ length: far / 10 + 1 }, (_, n) => ({ ...like, id: `road-${k}-${n}`, x: dx * n * 10, y: dy * n * 10 }));
  return { ...ROOMS.trip2, markers: [...road(0, 1, 0, 100), ...road(1, 0, -1, 80), ...road(2, -1, 0, 120), ...places.map(([id, x, y]) => ({ ...like, id, x, y }))] };
};
it('a signpost names the nearest places each way, the way out only where there is nothing else, and never goblins', () => {
  const def = land(['calm', 98, 3], ['town', 2, -78], ['bridge', 0, -40], ['camp', -60, 0], ['onward-0', -118, 0], ['onward-1', 100, 0]);
  expect(signWords(def, [2, 2])).toBe('North, the bridge and the town. East, the village. West, the road out.');
  expect(signWords(land(), [2, 2])).toBe('');
});
it('two villages are told apart by where they lie, and a post says nothing of the place it stands in', () => {
  const def = land(['calm', 98, 3], ['calm2', -118, 3]);
  expect(signWords(def, [2, 2])).toBe('East, the east village. West, the west village.');
  expect(signWords(def, [98, 2])).toBe('West, the west village.');
});
it('finds the posts that stand in the scene', () => {
  const scene = { size: [400, 400], instances: [{ p: 'dress.signpost', x: 202, y: 202 }, { p: 'dress.stump', x: 210, y: 202 }] } as unknown as LandScene;
  expect(postsOf(land(['calm', 98, 3]), scene)).toEqual([{ at: [2, 2], text: 'East, the village.' }]);
});
