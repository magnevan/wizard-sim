#!/usr/bin/env node
/**
 * Mends lands that were dealt by older rules, in their own file: closes the ends of their open ground with today's brush, shuts streams where the ground beside them ends, and lets
 * trees block by their stems. Everything else stays where it is, so what was told, tested or marked there still holds.
 *   node scripts/mend-lands.mjs <land.json | land.json.gz> [...]     # the files themselves are changed: those in kept-lands, or in packages/client/public/lands
 *     --check    changes nothing, and fails if one of them has too many ways that end at nothing one sees
 *     --force    lays the brush anew on those too that are good already (after a change to tools/wilds/hem.mjs)
 * A land that is good is left alone, so it can run over all of them again and again. About 30 s a wide land. Needs Python with the kit's packages (tools/kit/mend_trees.py).
 * why: code/2027-01-02-kept-lands-are-mended
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { GAPS, mendBrush } from '../../tools/wilds/mend.mjs';
import { floorsOf, lookFaults } from './land-looks.mjs';
import { MOST, drawn, stopFaults, unseenShare } from './land-stops.mjs';

const GAME = join(dirname(fileURLToPath(import.meta.url)), '..'), PYTHON = process.platform === 'win32' ? 'python' : 'python3';
/** What a land with one road may have: its ground ends close by on both sides all along, and where a step or a house is near that end nothing can be laid. */
const NARROW = 0.015;

async function main() {
  const args = process.argv.slice(2), check = args.includes('--check'), force = args.includes('--force'), files = args.filter((a) => !a.startsWith('--'));
  const { createServer } = await import('vite'), server = await createServer({ root: GAME, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  const load = (f) => server.ssrLoadModule(f), { createTerrain } = await load('/packages/sim/src/terrain.ts'), { registerRoom } = await load('/packages/sim/src/world.ts'), { landFaults, roadFaults } = await load('/packages/sim/test/road-check.ts'), { room: world } = await load('/packages/sim/test/trip-walk.ts');
  /** What is wrong with a land beyond its looks. */
  const faults = ({ room }, n) => { const id = `land${room.id.startsWith('landb1') ? 'b1' : 'a0'}${(0xfff000 + n).toString(16)}`; registerRoom(id, { ...room, id }); return (room.id.startsWith('landb1') ? landFaults : roadFaults)(world(1, undefined, 3, id)); };
  let bad = 0, asked = 0;
  for (const file of files) {
    const packed = file.endsWith('.gz'), raw = readFileSync(file), text = (packed ? gunzipSync(raw) : raw).toString(), land = JSON.parse(text), { room, kit } = land, most = room.id.startsWith('landb1') ? MOST : NARROW, wrong = () => stopFaults(land, createTerrain(room, true), most), share = () => `${(unseenShare(land, createTerrain(room, true)) * 100).toFixed(2)} %`;
    if (!wrong().length && !force) { console.log(`${room.id}: good (${share()})`); continue; }
    if (check) { console.log(`${room.id}: ${wrong()[0]}`); bad++; continue; }
    const before = share(), was = new Set([...faults(land, asked++), ...lookFaults(land)]);
    const trees = spawnSync(PYTHON, [join(GAME, '../tools/kit/mend_trees.py')], { input: JSON.stringify({ room: { rock: room.rock, propRock: room.propRock, low: room.low }, kit: { size: kit.size, instances: kit.instances } }), maxBuffer: 1 << 28, encoding: 'utf8' });
    if (trees.status !== 0) throw new Error(`${room.id}: ${trees.stderr}`);
    const blocks = JSON.parse(trees.stdout), low = room.low; room.propRock = blocks.propRock; if (low) room.low = blocks.low;
    const top = floorsOf(kit), lay = (gap) => mendBrush(land, { gap, drawn, water: (x, y) => top(x + kit.size[0] / 2, y + kit.size[1] / 2)?.mat === 'water' }), { laid: first, closed } = lay(GAPS[0]);
    const laid = unseenShare(land, createTerrain(room, true)) > MOST ? lay(GAPS[1]).laid : first;
    const now = [...faults(land, asked++), ...lookFaults(land)].filter((f) => !was.has(f)), left = wrong(), mended = JSON.stringify(land);
    if (now.length) { console.log(`${room.id}: left as it was, since mended it has a new fault: ${now[0]}`); bad++; continue; }
    if (mended !== text) writeFileSync(file, packed ? gzipSync(mended, { level: 9 }) : mended);
    console.log(`${room.id}: ${before} -> ${share()}, ${laid} pieces of brush, ${blocks.trees} trees, ${closed} u² of water shut${left.length ? `; still ${left[0]}` : ''}`);
    if (left.length) bad++;
  }
  await server.close();
  if (bad) process.exitCode = 1;
}
await main();
