// The page: writes it, the game's rules as one script (engine.js) and measure.js to a folder, ready to publish with the fights' data beside them. README.md beside this file.
// node tools/pressure/build.mjs [--out shots/pressure/page]
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

process.chdir(join(dirname(fileURLToPath(import.meta.url)), '../..')); const i = process.argv.indexOf('--out'), out = i < 0 ? 'shots/pressure/page' : process.argv[i + 1]; mkdirSync(out, { recursive: true });
/** Only the bare field's layout goes along; the others are some 30 MB. */
const bare = { name: 'bare', load: (id) => (/rooms\/[^/]+\.gen\.ts$/.test(id) && !/(foes|loaders|sanctum|survive|rooms)\.gen\.ts$/.test(id) ? 'export const ROOM = null;' : null) };
const b = await rolldown({ input: 'tools/pressure/engine.ts', platform: 'browser', logLevel: 'silent', plugins: [bare] }), r = await b.write({ file: join(out, 'engine.js'), format: 'esm', codeSplitting: false, minify: true, banner: 'globalThis.process ??= { env: {}, argv: [] };' });
for (const f of readdirSync('tools/pressure/page')) copyFileSync(`tools/pressure/page/${f}`, join(out, f)); copyFileSync('tools/pressure/measure.js', join(out, 'measure.js'));
console.log(`${out}: the rules are ${(r.output[0].code.length / 1e6).toFixed(1)} MB`);
