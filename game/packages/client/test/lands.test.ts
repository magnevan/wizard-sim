/** The lands dealt when the game is published: which one comes next, and that a land's id does all that a room's name does. */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { modeOf, type Room } from '@wizard-sim/sim';
import { nextLand } from '../src/lands';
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
  it('stands nothing that the kit no longer has, on the roads that are kept', () => {
    const game = join(__dirname, '../../..'), kept = join(game, 'kept-lands'), kit = join(game, '../tools/kit'), pieces = JSON.parse(readFileSync(join(kit, 'kit.json'), 'utf8')).pieces, buildings = new Set(readdirSync(join(kit, 'buildings'))), models = new Set(readdirSync(join(game, 'content/generated/meshy/kit'))), gone = new Set<string>();
    for (const f of readdirSync(kept).filter((n) => n.endsWith('.json.gz'))) for (const { p } of JSON.parse(gunzipSync(readFileSync(join(kept, f))).toString()).kit.instances as { p: string }[]) {
      const [kind, name] = p.split('.');
      if (kind === 'building' ? !buildings.has(`${name}.building.json`) : kind === 'dress' && (!pieces[p] || !(models.has(`${name}.glb`) || pieces[p].animal || pieces[p].note?.includes('made in code')))) gone.add(`${f}: ${p}`);
    }
    expect([...gone]).toEqual([]);
  });
});
