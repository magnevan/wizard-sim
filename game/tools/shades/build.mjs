// The shades page: writes index.html and the game's rules as one script (shades.js) to a folder, ready to publish. README.md beside this file.
// node tools/shades/build.mjs [--out shots/shades] [--try shades,all]   (--try: the scripted wizard plays those fights instead, four ways, and prints what they cost)
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

process.chdir(join(dirname(fileURLToPath(import.meta.url)), '../..'));
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? undefined : process.argv[i + 1]; }, out = arg('out') ?? 'shots/shades'; mkdirSync(out, { recursive: true });
const probe = process.argv.indexOf('--probe');
if (probe > 0 || process.argv.includes('--try')) {
  const file = join(out, `try-${process.pid}.mjs`), b = await rolldown({ input: `tools/shades/${probe > 0 ? 'probe' : 'try'}.ts`, platform: 'node', logLevel: 'silent' }); await b.write({ file, format: 'esm', codeSplitting: false });
  spawnSync('node', [file, ...(probe > 0 ? process.argv.slice(probe + 1) : arg('try') ? [arg('try')] : [])], { stdio: 'inherit' }); rmSync(file);
} else {
  /** Only the bare field's layout goes along; the others are some 30 MB. */
  const bare = { name: 'bare', load: (id) => (/rooms\/[^/]+\.gen\.ts$/.test(id) && !/(foes|loaders|sanctum|survive|rooms)\.gen\.ts$/.test(id) ? 'export const ROOM = null;' : null) };
  const b = await rolldown({ input: 'tools/shades/field.ts', platform: 'browser', logLevel: 'silent', plugins: [bare] }), r = await b.write({ file: join(out, 'shades.js'), format: 'esm', codeSplitting: false, minify: true });
  copyFileSync('tools/shades/index.html', join(out, 'index.html'));
  console.log(`${out}: ${(r.output[0].code.length / 1e6).toFixed(1)} MB`);
}
