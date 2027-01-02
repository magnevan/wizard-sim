/** The lands dealt for the public game: which one comes next, and that a land's id does all that a room's name does. */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { modeOf, type Room } from '@wizard-sim/sim';
import { OWN_LAST, STORY_SHARE, isCurrent, landsFor, nextLand, rollLand } from '../src/lands';
import { ANY_LAND, ANY_WIDE, LAND_STORIES, rolls } from '../src/scenario-list';
// @ts-expect-error -- a plain script without types
import { TROUBLES } from '../../../../tools/wilds/land-story.mjs';
import { fromLocation, hashFor, isPlayable, roomOf, scenarioById, scenarioOfRoom } from '../src/scenarios';

describe('a road nobody has walked', () => {
  it('is one you have not had while there are any, and never the same twice in a row', () => {
    const ids = ['landaaaaaaaa', 'landbbbbbbbb', 'landcccccccc'];
    for (const dice of [0, 0.5, 0.99]) {
      expect(nextLand(ids, ['landaaaaaaaa', 'landcccccccc'], () => dice)).toBe('landbbbbbbbb');
      expect(nextLand(ids, ['landcccccccc', 'landaaaaaaaa', 'landbbbbbbbb'], () => dice)).toBe('landcccccccc');
    }
    expect(nextLand([], [])).toBeUndefined();
    expect(nextLand(['landaaaaaaaa'], ['landaaaaaaaa'])).toBe('landaaaaaaaa');
  });

  it('is always one of the prepared roads when no dealt land can be had', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
    for (let i = 0; i < 40; i++) expect((await rollLand(ANY_LAND))?.id).toMatch(/^trip[2-6]$/);
    vi.unstubAllGlobals();
  });

  it('is known by its id in the invite, on a reload and to a friend who comes late', () => {
    const id = 'land0f1e2d3c', s = scenarioById(id)!;
    expect(isPlayable(s)).toBe(true);
    expect(s.room).toBe(id);
    expect(fromLocation('', hashFor(s, false)).scenario.room).toBe(id);
    expect(scenarioOfRoom(id).id).toBe(id);
    expect(roomOf(id)).toBe(id);
    expect(modeOf(id as Room).id).toBe('road');
    expect(roomOf('land-nonsense')).toBe('opening');
  });

  it('is a road or a wide land by its id', () => {
    expect(scenarioById('landb1e2d3c4')!.name).toBe(scenarioById('wide')!.name);
    expect(scenarioById('landb2e2d3c4')!.name).toBe(scenarioById('land')!.name);
    expect(isPlayable(scenarioById('wide')!)).toBe(true);
  });
  it('tells a finished story more often than not, one as often as the next, and never the one they come from', () => {
    const [a, b] = LAND_STORIES.map((s) => s.trouble), stories = { landb1000001: a, landb1000002: a, landb1000003: a, landb1000004: b, landb1000005: 'unwritten' }, lands = [...Object.keys(stories), 'landb1000006', 'land0f1e2d3c'], dealt = { lands, stories };
    const dice = (...at: number[]) => () => at.shift()!;
    expect(landsFor(ANY_WIDE, dealt, [], undefined, dice(0, 0))).toEqual(['landb1000001', 'landb1000002', 'landb1000003']);
    expect(landsFor(ANY_WIDE, dealt, [], undefined, dice(0, 0.5))).toEqual(['landb1000004']);
    // (a story that isn't finished is one of the others)
    expect(landsFor(ANY_WIDE, dealt, [], undefined, dice(STORY_SHARE))).toEqual(['landb1000005', 'landb1000006']);
    expect(landsFor(ANY_WIDE, dealt, ['landb1000001'], 'landb1000001', dice(0, 0))).toEqual(['landb1000004']);
    expect(landsFor(ANY_WIDE, dealt, ['landb1000004'], undefined, dice(0, 0.99))).toEqual(['landb1000001', 'landb1000002', 'landb1000003']);
    // (a kept land isn't on the list, and tells its story all the same)
    expect(landsFor(ANY_WIDE, dealt, [], LAND_STORIES[0].kept, dice(0, 0))).toEqual(['landb1000004']);
    // all of them had: any, the longest ago first (nextLand)
    expect(landsFor(ANY_WIDE, dealt, lands)).toEqual(lands.slice(0, 6));
    // a list that says nothing of stories, and a road
    expect(landsFor(ANY_WIDE, { lands }, [])).toEqual(lands.slice(0, 6));
    expect(landsFor(ANY_LAND, dealt, [])).toEqual(['land0f1e2d3c']);
  });
  it('is walked into about the way they left the last one, where there is such a land', () => {
    const lands = ['landb1000001', 'landb1000002', 'landb1000003'], dealt = { lands, ways: { landb1000001: 3.1, landb1000002: 0.2 } }, to = (heading?: number, been: string[] = []): string[] => landsFor(ANY_WIDE, dealt, been, undefined, () => 0, heading);
    expect([to(-3), to(0), to(), to(1.6)]).toEqual([['landb1000001'], ['landb1000002'], lands, lands]);
    expect(to(-3, ['landb1000001'])).toEqual(['landb1000002', 'landb1000003']);
  });
  it('is one that tells the story they picked, or the kept one when none was dealt', () => {
    const s = LAND_STORIES[0], of = `story.${s.id}`;
    expect(landsFor(of, { lands: ['landb1000001', 'landb1000002'], stories: { landb1000001: s.trouble } }, [])).toEqual(['landb1000001']);
    expect(landsFor(of, { lands: [] }, [])).toEqual([s.kept]);
  });
  it('is not rolled from a list that has lain on a dev server for days, or that is from before lists had a date', () => {
    const now = OWN_LAST * 100, lands = ['landb1600008'];
    expect([isCurrent({ lands }, now), isCurrent({ lands, at: now - OWN_LAST }, now), isCurrent({ lands: [], at: now }, now), isCurrent(null, now)]).toEqual([false, false, false, false]);
    expect(isCurrent({ lands, at: now - 1000 }, now)).toBe(true);
  });
  it('has for every finished story a trouble the dealer deals and a kept land that tells it', () => {
    for (const s of LAND_STORIES) {
      expect(Object.keys(TROUBLES as object)).toContain(s.trouble);
      expect(rolls(`story.${s.id}`)).toBe(true);
      expect(s.id).toMatch(/^[a-z]+$/); // (the address splits at a dash, and entry.ts looks for letters)
      const { room } = JSON.parse(gunzipSync(readFileSync(join(__dirname, `../../../kept-lands/${s.kept}.json.gz`))).toString()) as { room: { markers: { id: string }[] } };
      expect(room.markers.some((m) => m.id === `tale-${s.trouble}`), s.id).toBe(true);
    }
  });
  it('stands nothing that the kit no longer has, on the roads that are kept', () => {
    const game = join(__dirname, '../../..'), kept = join(game, 'kept-lands'), kit = join(game, '../tools/kit'), pieces = JSON.parse(readFileSync(join(kit, 'kit.json'), 'utf8')).pieces, buildings = new Set(readdirSync(join(kit, 'buildings'))), models = new Set(readdirSync(join(game, 'content/generated/meshy/kit'))), gone = new Set<string>();
    for (const f of readdirSync(kept).filter((n) => n.endsWith('.json.gz'))) for (const { p } of JSON.parse(gunzipSync(readFileSync(join(kept, f))).toString()).kit.instances as { p: string }[]) {
      const [kind, name] = p.split('.');
      if (kind === 'building' ? !buildings.has(`${name}.building.json`) : kind === 'dress' && (!pieces[p] || !(models.has(`${name}.glb`) || pieces[p].animal || pieces[p].note?.includes('made in code')))) gone.add(`${f}: ${p}`);
    }
    expect([...gone]).toEqual([]);
  });
});
