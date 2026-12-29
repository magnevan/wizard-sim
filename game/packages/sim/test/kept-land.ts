/** Lands kept for good (game/kept-lands/), for tests that need a whole one with its story on it. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { Room, RoomDef } from '../src';
import { registerRoom, ROOMS } from '../src/world';

/** Kept land `id` can be played from here on. */
export function kept(id: Room): void {
  if (!ROOMS[id]) registerRoom(id, JSON.parse(gunzipSync(readFileSync(join(__dirname, `../../../kept-lands/${id}.json.gz`))).toString()).room as RoomDef);
}
