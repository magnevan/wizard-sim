import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { ROOMS, VILLAGES, createWorld, loadRooms, registerRoom, type Room, type RoomDef } from '@wizard-sim/sim';
import { placesOn, type LandScene } from '../src/land-map';
import { postsOf } from '../src/signposts';
import { villageNames, withNames } from '../src/village-names';

await loadRooms(['trip2']);
/** A land of 600 by 600 u with two villages, far apart, and whatever else stands on it. */
function land(id: string, { spans = [] as number[][], wet = (_x: number, _y: number): boolean => false, kind = undefined as string | undefined, things = [] as [string, number, number][] } = {}): [RoomDef, LandScene] {
  const like = ROOMS.trip2.markers[0], terrain = Array.from({ length: 300 }, (_, y) => Array.from({ length: 300 }, (_, x) => (wet(x * 2 - 299, y * 2 - 299) ? '~' : '.')).join(''));
  return [{ ...ROOMS.trip2, id: id as Room, w: 600, h: 600, terrain, spans, markers: [{ ...like, id: 'calm', x: -150, y: 0 }, { ...like, id: 'village', x: 150, y: 0 }] }, { size: [600, 600], land: kind, instances: things.map(([p, x, y]) => ({ p, x: x + 300, y: y + 300 })) }];
}
const names = (...at: Parameters<typeof land>): string[] => [...villageNames(...land(...at)).values()].map((v) => v.name);
const end = (n: string): string => /(ford|bridge|hallow|stone|mere|shore|water|brook|beck|bank|down|combe|croft|fold|gate|garth|fell|stead|step|holt|hurst|shaw|wick|by|ton|ham)$/.exec(n)![1];
const KEPT = join(__dirname, '../../../kept-lands'), ids = Array.from({ length: 60 }, (_, n) => `land${n}`);

describe('the names of the villages', () => {
  it('are the same every time, and two on a land neither begin nor end alike', () => {
    const met = new Set<string>();
    for (const id of ids) for (const kind of [undefined, 'chalk', 'pass']) {
      const [a, b] = names(id, { kind });
      expect(names(id, { kind })).toEqual([a, b]);
      expect(a[0]).not.toBe(b[0]); expect(end(a)).not.toBe(end(b));
      met.add(a).add(b);
    }
    expect(met.size).toBeGreaterThan(15);
  });
  it('promise nothing that is not there', () => {
    for (const id of ids) {
      for (const kind of [undefined, 'chalk', 'pass']) for (const n of names(id, { kind })) expect(n).not.toMatch(/(ford|bridge|hallow|stone|mere|shore|water|brook|beck|bank|fold|holt|hurst|shaw)$/);
      const [by, far] = names(id, { kind: 'chalk', spans: [[-150, 60, 1, 0, 9, 4]] });
      expect(by).toMatch(/(ford|bridge)$/); expect(far).not.toMatch(/(ford|bridge)$/);
      expect(names(id, { wet: (x, y) => Math.abs(y - 80) < 5 && x < 0 })[0]).toMatch(/(brook|beck|bank)$/);
      expect(names(id, { wet: (x, y) => Math.hypot(x + 150, y - 110) < 45 })[0]).toMatch(/(mere|shore|water)$/);
      expect(names(id, { wet: (x, y) => x < -215 && Math.abs(y) < 200 })[0]).toMatch(/(shore|water)$/); // (off the edge: it may be the sea)
    }
  });
  it('are short, of one word, and never about a well', () => {
    const all = ids.flatMap((id) => [undefined, 'chalk', 'pass'].flatMap((kind) => [...names(id, { kind, spans: [[-150, 60, 1, 0, 9, 4]], things: [['dress.straw-hives', 160, 5], ['dress.hay-rick', 160, 9]] }), ...names(id, { kind, wet: (x) => Math.abs(x) < 80 })]));
    for (const n of all) { expect(n).toMatch(/^[A-Z][a-z]{5,12}$/); expect(n).not.toMatch(/well|spring|font/i); }
  });
  it('stand on the signs and the map of the kept lands, and fit there', () => {
    for (const f of readdirSync(KEPT).filter((q) => q.endsWith('.json.gz'))) {
      const { room, kit } = JSON.parse(gunzipSync(readFileSync(join(KEPT, f))).toString()) as { room: RoomDef; kit: LandScene }, own = [...villageNames(room, kit).values()].map((v) => v.name);
      expect(own.length, f).toBe(VILLAGES.filter((id) => room.markers.some((m) => m.id === id)).length);
      if (!own.length || !room.markers.some((m) => m.id === 'road-0-0')) continue;
      const signs = postsOf(room, kit).map((p) => p.text);
      for (const n of own) expect(signs.some((s) => s.includes(n)), `${f} ${n}`).toBe(true);
      for (const s of signs) { expect(s).not.toMatch(/village|undefined/); expect(s.length).toBeLessThan(150); }
    }
  }, 200000);
  it('are what the map calls them, with what it said besides', () => {
    const like = ROOMS.trip2.markers.find((m) => m.id === 'way-1')!, def = { ...ROOMS.trip2, id: 'named' as Room, markers: [...ROOMS.trip2.markers.filter((m) => !VILLAGES.some((v) => v === m.id)), { ...like, id: 'calm' }, { ...like, id: 'besieged', x: like.x + 90 }] }, scene: LandScene = { size: [100, 100], instances: [] };
    registerRoom('named' as Room, def);
    const w = createWorld(1, 1, { room: 'named' as Room }), [calm, held] = [...villageNames(w.def, scene).values()].map((v) => v.name), on = (s?: LandScene) => placesOn(w, s).map((p) => p.name);
    expect(on(scene)).toEqual(expect.arrayContaining([`${calm} (quiet)`, `${held} and the dead`]));
    expect(on()).toEqual(expect.arrayContaining(['The quiet village', 'The village and the dead']));
  });
  it('go into what people say, and until the land is there it is the village', () => {
    const [def, scene] = land('land7'), [calm] = names('land7');
    expect(withNames('They had {village:calm}. {village:calm}!', def, scene)).toBe(`They had ${calm}. ${calm}!`);
    expect(withNames('{village:calm} is west. I am from {village:calm}.', def, undefined)).toBe('The village is west. I am from the village.');
  });
});
