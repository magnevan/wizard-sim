#!/usr/bin/env node
// Usage: node tools/servers/studio.mjs <worktree path> <port>
// The VFX Studio's lab server, the same one `npm run studio` (game/scripts/fx-sheet.mjs --serve) starts: Vite's dev
// server with HMR off, so a save never reloads a page mid-render; reload it yourself after a code change. Unlike
// fx-sheet it serves any worktree on any port. fx-sheet's batch runs use the one on 5199 when it answers. Uses the
// worktree's own vite. Started by the servers tool's "VFX Studio" kind.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [path, portText] = process.argv.slice(2);
const port = Number(portText);
if (!path || !Number.isInteger(port)) { console.error('Usage: node tools/servers/studio.mjs <worktree path> <port>'); process.exit(2); }
const root = join(path, 'game/packages/client'), entry = join(path, 'game/node_modules/vite/dist/node/index.js');
if (!existsSync(entry)) { console.error(`No vite in ${path}/game: run npm install there.`); process.exit(1); }
const { createServer } = await import(pathToFileURL(entry).href);

const server = await createServer({ root, configFile: join(root, 'vite.config.ts'), logLevel: 'warn', server: { port, strictPort: true, hmr: false } });
await server.listen();
console.log(`${new Date().toLocaleTimeString('en-GB')} the VFX Studio: http://localhost:${port}/cast3d.html?studio=1 (HMR off: reload after a code change)`);
