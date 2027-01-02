// The chase page: writes index.html and the game's rules as one script (chase.js) to a folder, ready to publish. README.md beside this file.
// node tools/chase/build.mjs [--page chase|gang|ambush] [--out shots/chase]
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

process.chdir(join(dirname(fileURLToPath(import.meta.url)), '../..'));
const arg = (name, or) => { const at = process.argv.indexOf(name); return at < 0 ? or : process.argv[at + 1]; }, page = arg('--page', 'chase'), out = arg('--out', `shots/${page}`); mkdirSync(out, { recursive: true });
/** Only the bare field's layout goes along; the others are some 30 MB. */
const bare = { name: 'bare', load: (id) => (/rooms\/[^/]+\.gen\.ts$/.test(id) && !/(foes|loaders|sanctum|survive|rooms)\.gen\.ts$/.test(id) ? 'export const ROOM = null;' : null) };
const b = await rolldown({ input: page === 'ambush' ? 'tools/chase/ambush/model.ts' : `tools/chase/${page}.ts`, platform: 'browser', logLevel: 'silent', plugins: [bare] }), r = await b.write({ file: join(out, `${page}.js`), format: 'esm', codeSplitting: false, minify: true });
copyFileSync(`tools/chase/${page === 'chase' ? 'index' : page}.html`, join(out, 'index.html'));
console.log(`${out}: ${(r.output[0].code.length / 1e6).toFixed(1)} MB`);
