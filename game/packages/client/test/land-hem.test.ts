/** Where open ground ends (tools/wilds/hem.mjs), and what the check of a dealt land makes of ends that nothing shows (scripts/land-stops.mjs). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { createTerrain } from '../../sim/src/terrain';
import { brush } from '../../../../tools/wilds/hem.mjs';
import { stopFaults } from '../../../scripts/land-stops.mjs';

const W = 60, G = 2, row = W + 1;
/** A meadow of 36 by 20 u closed all round, with a stream across it and a strip of closed ground on the far side. */
function meadow() {
  const walk = new Uint8Array(row * row), kind = Array.from({ length: row * row }, () => 'T'), level = new Float32Array(row * row), objects: { piece: string; at: number[]; scale: number }[] = [];
  for (let i = 20; i < 38; i++) for (let j = 20; j < 30; j++) walk[j * row + i] = 1;
  for (let i = 20; i < 38; i++) for (let j = 17; j < 20; j++) kind[j * row + i] = 'W';
  brush({ walk, kind, level, sided: new Uint8Array(row * row), W, G, X: (k: number) => (k % row) * G, Y: (k: number) => Math.floor(k / row) * G, high: () => 0, at: (x: number, y: number) => [x, y], roadNear: () => 99, wave: () => 0, seed: 'hem-test' } as never, objects as never);
  return objects;
}
/** The widest stretch (u) along a line with nothing within reach of it. */
const widest = (objects: { at: number[] }[], at: (t: number) => [number, number], to: number) => { let run = 0, most = 0; for (let t = 0; t <= to; t += 0.25) { const [x, y] = at(t); run = objects.some((o) => Math.hypot(o.at[0] - x, o.at[1] - y) < 2.4) ? 0 : run + 0.25; most = Math.max(most, run); } return most; };

describe('the end of open ground', () => {
  it('has something standing by it all along, with no gap a wizard would try', () => {
    expect(widest(meadow(), (t) => [40 + t, 29 * G + 1.5], 34)).toBeLessThan(0.5);
  });
  it('is shown on the far side of water too, which one wades', () => {
    expect(widest(meadow(), (t) => [40 + t, 17 * G - 1.5], 34)).toBeLessThan(0.5);
  });
  it('gets a land thrown away where much of it is shown by nothing', () => {
    const { room, kit } = JSON.parse(gunzipSync(readFileSync(join(__dirname, '../../../kept-lands/landb1046f2f.json.gz'))).toString());
    expect(stopFaults({ room, kit }, createTerrain(room, true))[0]).toMatch(/end at nothing one sees/);
  }, 60_000);
});
