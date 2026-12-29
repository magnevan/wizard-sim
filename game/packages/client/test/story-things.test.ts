/** The things a story's end changes (view3d/story-things.ts): each is a piece of the kit and becomes one, and whatever a scene leaves to the game to draw is drawn by somebody. */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AFTERWARDS, AT_ONCE } from '../src/view3d/story-pairs';

const REPO = join(__dirname, '../../../..'), pieces = JSON.parse(readFileSync(join(REPO, 'tools/kit/kit.json'), 'utf8')).pieces;
describe('the things of a land\'s story', () => {
  it('are in the kit, before and after', () => {
    expect([...Object.keys(AFTERWARDS), ...Object.values(AFTERWARDS), ...AT_ONCE].filter((p) => !pieces[p])).toEqual([]);
  });
  it('are all drawn on the land that is kept with the story of the taken', () => {
    const live = (JSON.parse(gunzipSync(readFileSync(join(REPO, 'game/kept-lands/landb116a559.json.gz'))).toString()).kit.instances as { p: string; live?: boolean }[]).filter((i) => i.live).map((i) => i.p);
    // (the log is a camp's fire: view3d/campfire.ts)
    expect(live.filter((p) => p !== 'dress.mossy-log' && !AFTERWARDS[p])).toEqual([]);
    expect(live).toContain('dress.name-book'); expect(live).toContain('dress.grave-burst');
  });
});
