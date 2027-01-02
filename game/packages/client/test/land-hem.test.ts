/** Where open ground ends (tools/wilds/hem.mjs), and what the check of a dealt land makes of ends that nothing shows (scripts/land-stops.mjs). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { createTerrain } from '../../sim/src/terrain';
import { brush, cornerOf } from '../../../../tools/wilds/hem.mjs';
import { stopFaults } from '../../../scripts/land-stops.mjs';

const W = 60, G = 2, row = W + 1;
/**
 * A meadow of 36 by 20 u closed all round, with a stream across it and a strip of closed ground on the far side. `more` adds to what the brush is told;
 * `up`: the stream also leads off to the north, and its water is shut from row 12 on.
 */
function meadow(more = {}, up = false) {
  const walk = new Uint8Array(row * row), shut = new Uint8Array(row * row), kind = Array.from({ length: row * row }, () => 'T'), level = new Float32Array(row * row), objects: { piece: string; at: number[]; scale: number }[] = [];
  for (let i = 20; i < 38; i++) for (let j = 20; j < 30; j++) walk[j * row + i] = 1;
  for (let i = 20; i < 38; i++) for (let j = 17; j < 20; j++) kind[j * row + i] = 'W';
  if (up) for (let i = 28; i < 31; i++) for (let j = 2; j < 17; j++) { kind[j * row + i] = 'W'; if (j < 12) shut[j * row + i] = 1; }
  brush({ walk, kind, level, shut, sided: new Uint8Array(row * row), W, G, X: (k: number) => (k % row) * G, Y: (k: number) => Math.floor(k / row) * G, high: () => 0, at: (x: number, y: number) => [x, y], roadNear: () => 99, wave: (x: number, y: number) => Math.sin(x / 9) + Math.cos(y / 7), seed: 'hem-test', ...more } as never, objects as never);
  return objects;
}
const onMeadow = ([x, y]: number[]) => x > 39 && x < 75 && y > 33 && y < 59;
/** The widest stretch (u) along a line with nothing within reach of it. */
const widest = (objects: { at: number[] }[], at: (t: number) => [number, number], to: number) => { let run = 0, most = 0; for (let t = 0; t <= to; t += 0.25) { const [x, y] = at(t); run = objects.some((o) => Math.hypot(o.at[0] - x, o.at[1] - y) < 2.4) ? 0 : run + 0.25; most = Math.max(most, run); } return most; };

describe('the end of open ground', () => {
  it('has something standing by it all along, with no gap a wizard would try', () => {
    expect(widest(meadow(), (t) => [40 + t, 29 * G + 1.5], 34)).toBeLessThan(0.5);
  });
  it('is shown on the far side of water too, which one wades', () => {
    expect(widest(meadow(), (t) => [40 + t, 17 * G - 1.5], 34)).toBeLessThan(0.5);
  });
  it('grows reeds and sedge on a far shore, with bushes and stones only now and then', () => {
    const far = meadow().filter((o) => o.at[1] < 33 && !/bush/.test(o.piece)), all = meadow().filter((o) => o.at[1] < 33);
    expect(far.filter((o) => /reeds|sedge/.test(o.piece)).length).toBeGreaterThan(all.length / 2);
    expect(Math.max(...all.map((o) => o.at[1])) - Math.min(...all.map((o) => o.at[1]))).toBeGreaterThan(1);
  });
  it('shuts a stream that leads off into closed country with boulders across it, and leaves its banks beyond alone', () => {
    const north = meadow({}, true).filter((o) => o.at[0] > 53 && o.at[0] < 63 && o.at[1] < 24);
    expect(widest(north, (t) => [55 + t, 22], 6)).toBeLessThan(0.5);
    expect(north.filter((o) => o.at[1] < 18)).toEqual([]);
  });
  it('is heaps of large and small stones on rocky ground', () => {
    const stones = meadow({ stony: true }).filter((o) => /boulder|outcrop/.test(o.piece) && o.at[1] > 33).map((o) => o.scale);
    expect(Math.max(...stones)).toBeGreaterThan(2.5 * Math.min(...stones));
  });
  it('has no stone or log where one walks or wades, nor a bush that the land changes for a stone', () => {
    for (const more of [{}, { stony: true }, { turned: 0.9 }]) expect(meadow(more).filter((o) => /boulder|outcrop|log/.test(o.piece) || ('turned' in more && /bush/.test(o.piece))).filter((o) => onMeadow(o.at))).toEqual([]);
  });
  it('tells whose ground a point of a cell is, as the compiler cuts it', () => {
    // (one corner that lies higher has only the half of its quarter, one that lies lower too)
    expect(cornerOf([1, 2, 1, 1], 0.9, 0.2)).toBe(1); expect(cornerOf([1, 2, 1, 1], 0.65, 0.3)).toBe(0);
    expect(cornerOf([2, 1, 2, 2], 0.9, 0.2)).toBe(1); expect(cornerOf([2, 1, 2, 2], 0.65, 0.3)).toBe(0);
    // (and between a higher and a lower one, ground reaches along under the higher)
    expect(cornerOf([5, 7, 3, 3], 0.9, 0.45)).toBe(0); expect(cornerOf([5, 7, 3, 3], 0.9, 0.55)).toBe(2);
  });
  it('gets a land thrown away where much of it is shown by nothing', () => {
    const { room, kit } = JSON.parse(gunzipSync(readFileSync(join(__dirname, '../../../kept-lands/land4c4a7cea.json.gz'))).toString());
    kit.instances = kit.instances.filter((i: { src?: string }) => !i.src?.startsWith('hem-'));
    expect(stopFaults({ room, kit }, createTerrain(room, true))[0]).toMatch(/end at nothing one sees/);
  }, 60_000);
  it('gets a land thrown away where nothing could be asked', () => {
    const { room, kit } = JSON.parse(gunzipSync(readFileSync(join(__dirname, '../../../kept-lands/land4c4a7cea.json.gz'))).toString());
    expect(stopFaults({ room: { ...room, markers: [] }, kit }, createTerrain(room, true))[0]).toMatch(/nothing could be asked/);
  }, 60_000);
});
