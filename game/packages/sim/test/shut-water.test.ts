/** Water nobody gets to ('='): rock to everybody, and the river runs on through it as if it were open. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { RoomDef } from '../src';
import { currentOf } from '../src/flow';
import { createTerrain } from '../src/terrain';

const kept = JSON.parse(gunzipSync(readFileSync(join(__dirname, '../../../kept-lands/landb1046f2f.json.gz'))).toString()).room as RoomDef;
/** A land whose water is open to its end. */
const land: RoomDef = { ...kept, terrain: kept.terrain.map((r) => r.replaceAll('=', '~')) };
/** The land with its rivers shut from a third of the way out to its rim. */
const shut = (as: string): RoomDef => {
  const gh = land.terrain.length, gw = land.terrain[0].length, out = (x: number, y: number) => Math.max(Math.abs(x / gw - 0.5), Math.abs(y / gh - 0.5)) > 0.33;
  return { ...land, terrain: land.terrain.map((r, y) => [...r].map((c, x) => (c === '~' && out(x, y) ? as : c)).join('')) };
};
const cells = (def: RoomDef, c: string): number => def.terrain.reduce((n, r) => n + r.split(c).length - 1, 0);

describe('a river whose far water nobody gets to', () => {
  const open = currentOf(land), past = shut('='), now = currentOf(past);
  it('comes in, goes out and runs as it did', () => {
    expect(cells(past, '=')).toBeGreaterThan(1000); expect(cells(past, '~')).toBeGreaterThan(1000);
    expect(now.ends).toEqual(open.ends);
    expect(now.x).toEqual(open.x); expect(now.y).toEqual(open.y);
  });
  it('would end at the cut, were that rock', () => { expect(currentOf(shut('#')).ends).not.toEqual(open.ends); });
  it('is as deep as it was where one wades it, and past that no water to anybody', () => {
    const was = createTerrain(land, true), is = createTerrain(past, true), chars = past.terrain.join('');
    expect(is.depth.every((d, c) => d === (chars[c] === '=' ? 0 : was.depth[c]))).toBe(true);
    expect(is.water.every((w, c) => w === (chars[c] === '=' ? 0 : was.water[c]))).toBe(true);
    expect(is.churn.every((w, c) => w === (chars[c] === '=' ? 0 : was.churn[c]))).toBe(true);
  });
});
