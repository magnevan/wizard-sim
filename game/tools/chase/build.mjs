// The chase page: writes index.html and the game's rules as one script (chase.js) to a folder, ready to publish. README.md beside this file.
// node tools/chase/build.mjs [--out shots/chase]
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

process.chdir(join(dirname(fileURLToPath(import.meta.url)), '../..'));
const at = process.argv.indexOf('--out'), out = at < 0 ? 'shots/chase' : process.argv[at + 1]; mkdirSync(out, { recursive: true });
/** Only the bare field's layout goes along; the others are some 30 MB. */
const bare = { name: 'bare', load: (id) => (/rooms\/[^/]+\.gen\.ts$/.test(id) && !/(foes|loaders|sanctum|survive|rooms)\.gen\.ts$/.test(id) ? 'export const ROOM = null;' : null) };
const b = await rolldown({ input: 'tools/chase/chase.ts', platform: 'browser', logLevel: 'silent', plugins: [bare] }), r = await b.write({ file: join(out, 'chase.js'), format: 'esm', codeSplitting: false, minify: true });
copyFileSync('tools/chase/index.html', join(out, 'index.html'));
console.log(`${out}: ${(r.output[0].code.length / 1e6).toFixed(1)} MB`);
