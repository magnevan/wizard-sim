import { expect, it } from 'vitest';
import { ROOMS, loadRooms, type RoomDef } from '@wizard-sim/sim';
import { postsOf, signWords } from '../src/signposts';
import type { LandScene } from '../src/land-map';
import { villageNames } from '../src/village-names';

await loadRooms(['trip2']);
/** A land of three roads that meet in 0, 0: 100 u east, 80 u north, 120 u west. */
const land = (...places: [string, number, number][]): RoomDef => {
  const like = ROOMS.trip2.markers[0], road = (k: number, dx: number, dy: number, far: number) => Array.from({ length: far / 10 + 1 }, (_, n) => ({ ...like, id: `road-${k}-${n}`, x: dx * n * 10, y: dy * n * 10 }));
  return { ...ROOMS.trip2, markers: [...road(0, 1, 0, 100), ...road(1, 0, -1, 80), ...road(2, -1, 0, 120), ...places.map(([id, x, y]) => ({ ...like, id, x, y }))] };
};
const scene = { size: [400, 400], instances: [{ p: 'dress.signpost', x: 202, y: 202 }, { p: 'dress.stump', x: 210, y: 202 }] } as unknown as LandScene;
const called = (def: RoomDef, id: string): string => villageNames(def, scene).get(id)!.name;
it('a signpost names the nearest places each way, the way out only where there is nothing else, and never goblins', () => {
  const def = land(['calm', 98, 3], ['town', 2, -78], ['bridge', 0, -40], ['camp', -60, 0], ['onward-0', -118, 0], ['onward-1', 100, 0]);
  expect(signWords(def, scene, [2, 2])).toBe(`North, the bridge and the town. East, ${called(def, 'calm')}. West, the road out.`);
  expect(signWords(land(), scene, [2, 2])).toBe('');
});
it('a post at the way into a village says which it is, and then where else the roads go', () => {
  const def = land(['calm', 98, 3], ['calm2', -118, 3]), east = called(def, 'calm'), west = called(def, 'calm2');
  expect(signWords(def, scene, [2, 2])).toBe(`East, ${east}. West, ${west}.`);
  expect(signWords(def, scene, [70, 2])).toBe(`${east}. West, ${west}.`);
});
it('finds the posts that stand in the scene', () => {
  const def = land(['calm', 98, 3]);
  expect(postsOf(def, scene)).toEqual([{ at: [2, 2], text: `East, ${called(def, 'calm')}.` }]);
});
