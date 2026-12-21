#!/usr/bin/env node
// Copies the pins (tools/kit/scenes/*.pins.json and their pictures in scenes/shots/) to a folder, for agents that can't see this
// machine. Pins are not in git (.gitignore), so this is how they travel: `node tools/map-editor/sync-pins.mjs [dest]`.
// With no dest it prints where the pins are. A session on the machine runs it, then uploads dest to the project's shared folder (pins/).
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scenes = resolve(dirname(fileURLToPath(import.meta.url)), '../kit/scenes');
const dest = process.argv[2];
const files = readdirSync(scenes).filter((f) => f.endsWith('.pins.json'));
if (!dest) {
  console.log(`pins live in ${scenes} (${files.join(', ') || 'none yet'}), pictures in ${join(scenes, 'shots')}; pass a folder to copy them there`);
  process.exit(0);
}
mkdirSync(dest, { recursive: true });
for (const f of files) cpSync(join(scenes, f), join(dest, f));
if (existsSync(join(scenes, 'shots'))) cpSync(join(scenes, 'shots'), join(dest, 'shots'), { recursive: true });
console.log(`copied ${files.length} pin files and the pictures to ${dest}`);
