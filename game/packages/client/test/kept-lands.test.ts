/** The lands kept for good (game/kept-lands): what stops a wizard there is seen, and mending them (tools/wilds/mend.mjs) moves nothing. */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { RoomDef } from '@wizard-sim/sim';
import { createTerrain } from '../../sim/src/terrain';
import { mendBrush } from '../../../../tools/wilds/mend.mjs';
import { floorsOf } from '../../../scripts/land-looks.mjs';
import { drawn, unseenShare } from '../../../scripts/land-stops.mjs';

type Land = { room: RoomDef; kit: { size: number[]; instances: { p: string; src?: string }[] } };
const KEPT = join(__dirname, '../../../kept-lands'), read = (id: string): Land => JSON.parse(gunzipSync(readFileSync(join(KEPT, `${id}.json.gz`))).toString());
/**
 * The % of the ways by a land's roads and places that may end at nothing one sees: a little over what it has. A new land here gets a line of its own, 0.7 for a wide one.
 * One that goes over: `node scripts/mend-lands.mjs --force kept-lands/<id>.json.gz` (without --force one under the limit for new lands is skipped).
 */
const MOST: Record<string, number> = {
  land4b50356a: 1.0, land4c4a7cea: 0.85, land7c533666: 0.95, land7f37ab4c: 0.95, landa7a11490: 1.4, landb1046f2f: 0.2,
  landb10beb84: 0.6, landb1114e04: 0.2, landb116a559: 0.2, landb146d4e2: 0.15, landb1594692: 0.3, landb166bef1: 0.15,
  landb168bd3c: 0.35, landb1755313: 0.85, landb188c8d4: 0.25, landb18fe3d9: 0.2, landb1be0042: 0.15, landb1c30afe: 0.65,
  landb1c40033: 0.55, landc5494e2a: 0.9, landc8895892: 0.75, lande571184c: 0.95, landf33367cf: 0.95,
};
const share = (land: Land): number => 100 * unseenShare(land as never, createTerrain(land.room, true));

describe('the kept lands', () => {
  it('all have their line here', () => { expect(readdirSync(KEPT).filter((f) => f.endsWith('.json.gz')).map((f) => f.slice(0, -8)).sort()).toEqual(Object.keys(MOST).sort()); });
  it.each(Object.entries(MOST))('%s ends where one sees it', (id, most) => { expect(share(read(id))).toBeLessThan(most); }, 60_000);
  it('keep everything but the brush where it is when they are mended, and are the same mended twice', () => {
    const land = read('land4c4a7cea'), rest = (l: Land) => JSON.stringify([l.room, l.kit.instances.filter((i) => !i.src?.startsWith('hem-'))]), was = rest(land), bare = { ...land, kit: { ...land.kit, instances: land.kit.instances.filter((i) => !i.src?.startsWith('hem-')) } };
    expect(share(bare)).toBeGreaterThan(5);
    const top = floorsOf(land.kit as never), mend = () => { mendBrush(land as never, { drawn, water: (x: number, y: number) => top(x + land.kit.size[0] / 2, y + land.kit.size[1] / 2)?.mat === 'water' } as never); return JSON.stringify(land); };
    const once = mend();
    expect(rest(land)).toBe(was); expect(share(land)).toBeLessThan(2.5);
    expect(mend()).toBe(once);
  }, 60_000);
});
