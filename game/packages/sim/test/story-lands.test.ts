/** The land kept for each finished story passes the dealer's own check (road-check.ts landFaults). One that fails it by what every land of its story has, as when Egil got his tree, means that no new land of that story is dealt. */
import { describe, expect, it } from 'vitest';
import stories from '../../client/src/land-stories.json';
import type { Room } from '../src';
import { kept } from './kept-land';
import { landFaults } from './road-check';
import { room } from './trip-walk';

describe('the kept land of a finished story', () => {
  for (const s of stories) it(`${s.name}: everybody on it can be walked up to`, () => {
    kept(s.kept as Room);
    // (some are older than the rule for how far off help may come from)
    expect(landFaults(room(1, undefined, 3, s.kept as Room)).filter((f) => !f.includes('fetches somebody'))).toEqual([]);
  });
});
