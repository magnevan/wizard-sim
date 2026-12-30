import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLACES, ROOMS, createWorld, loadRoom, type RoomDef } from '../src/index';
import { CELL } from '../src/config';
import { OPEN, TREES } from '../src/open-ground';
import { firstCliff } from '../src/room';
import { wallAt } from '../src/walls';

const kit = JSON.parse(readFileSync(new URL('../../client/src/world/kit-trip.json', import.meta.url), 'utf8')) as { instances: { p: string; x: number; y: number }[] };
const cell = (rows: readonly string[], d: RoomDef, x: number, y: number): string | undefined => rows[Math.floor((y + d.h / 2) / CELL)]?.[Math.floor((x + d.w / 2) / CELL)];

describe('the ground round the places of the rated fights', async () => {
  await loadRoom('trip'); await loadRoom('challenge');
  const trip = ROOMS.trip, room = ROOMS.challenge, w = createWorld(1, 1, { room: 'challenge' });
  // (the kit counts from the room's corner)
  const trees = kit.instances.flatMap((i) => { const m = /^setpiece\.tree-(\w+)/.exec(i.p); return m ? [{ kind: m[1], x: i.x - trip.w / 2, y: i.y - trip.h / 2 }] : []; });

  it('is outlined just where floor meets rock, and the cliffs are still the last walls', () => {
    const edges = new Set<string>(), t = room.terrain, wrong: string[] = [];
    for (let j = 1; j < t.length; j++) for (let i = 1; i < t[0].length; i++) {
      if ((t[j][i] === '.') !== (t[j][i - 1] === '.')) edges.add(`d${i},${j}`);
      if ((t[j][i] === '.') !== (t[j - 1][i] === '.')) edges.add(`a${j},${i}`);
    }
    const n = edges.size, seen = new Set<string>();
    for (const [x1, y1, x2, y2] of room.rock.slice(0, firstCliff(room))) {
      const a = Math.round((Math.min(x1, x2) + room.w / 2) / CELL), b = Math.round((Math.max(x1, x2) + room.w / 2) / CELL), c = Math.round((Math.min(y1, y2) + room.h / 2) / CELL), d = Math.round((Math.max(y1, y2) + room.h / 2) / CELL);
      for (let k = a; k < b; k++) seen.add(`a${c},${k}`);
      for (let k = c; k < d; k++) seen.add(`d${a},${k}`);
    }
    for (const e of seen) if (!edges.has(e) && !/^[ad]0,|,0$/.test(e)) wrong.push(e);
    expect([wrong, n - [...edges].filter((e) => seen.has(e)).length]).toEqual([[], 0]);
    expect(room.rock.slice(firstCliff(room))).toEqual(trip.rock.slice(firstCliff(trip)));
  });

  it('stops nobody on a place\'s own shelf but at a trunk or a thing that stands there', () => {
    for (const id of Object.keys(TREES) as (keyof typeof TREES)[]) {
      const [px, py] = PLACES[id], shelf = cell(room.height!.rows, room, px, py), shut: string[] = [];
      for (let x = -OPEN.x + 1; x < OPEN.x; x++) for (let y = -OPEN.y + 1; y < OPEN.y; y++) if (cell(room.height!.rows, room, px + x, py + y) === shelf && cell(room.terrain, room, px + x, py + y) !== '.') shut.push(`${id} ${x},${y}`);
      expect(shut).toEqual([]);
    }
  });

  it('has a trunk for every tree that stood in the closed ground, and for no other', () => {
    for (const [id, list] of Object.entries(TREES)) {
      const [px, py] = PLACES[id as keyof typeof PLACES], shelf = cell(trip.height!.rows, trip, px, py);
      const stood = trees.filter((t) => Math.abs(t.x - px) <= OPEN.x && Math.abs(t.y - py) <= OPEN.y && cell(trip.terrain, trip, t.x, t.y) !== '.' && cell(trip.height!.rows, trip, t.x, t.y) === shelf);
      const named = Object.entries(list).flatMap(([kind, spots]) => spots.map(([x, y]) => `${kind} ${x} ${y}`)).sort();
      expect(stood.map((t) => `${t.kind} ${+(t.x - px).toFixed(1)} ${+(t.y - py).toFixed(1)}`).sort()).toEqual(named);
      for (const t of stood) expect(wallAt(w, t.x + 0.9, t.y, 0.5, -1, true)).toBeGreaterThanOrEqual(0);
    }
  });
});
