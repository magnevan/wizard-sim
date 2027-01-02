// Plays and films the ambush: node tools/chase/ambush/watch.mjs [--readers 1]. Results and strips go to shots/ambush-watch. README.md in the folder above.
import { execFile } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const here = dirname(fileURLToPath(import.meta.url)), out = join(here, '../../../shots/ambush-watch'), at = process.argv.indexOf('--readers'), readers = at < 0 ? 0 : +process.argv[at + 1];
mkdirSync(out, { recursive: true });
const run = (cmd, args, cwd) => new Promise((ok, no) => { const p = execFile(cmd, args, { cwd, maxBuffer: 1e8 }, (e, text, err) => (e ? no(new Error(`${cmd}: ${err || e.message}`)) : ok(text))); p.stdin?.end(); });
const b = await rolldown({ input: join(here, 'play.ts'), platform: 'node', logLevel: 'silent' }); await b.write({ file: join(out, 'play.mjs'), format: 'esm' });
// who flees, on foot, with Blink, with fire, with both; who shoots their way out, without and with both; who stays and fights; who goes for the captain; and who flees from a gang placed by chance
console.log((await Promise.all(['1,0,0', '1,0,1', '1,0,3', '1,0,4', '0,0,0', '0,0,4', '0,0,2', '0,0,5', '1,1,0'].map((a) => run('node', [join(out, 'play.mjs'), a, out])))).join('\n'));
await Promise.all(['flees-1', 'escapes-3', 'fights-3'].map(async (n) => {
  const png = join(out, `${n}.png`); await run('python3', [join(here, 'strip.py'), join(out, `${n}.json`), '3', '1.5', png, '20']);
  for (let k = 1; k <= readers; k++) { const dir = mkdtempSync(join(tmpdir(), 'reader-')); copyFileSync(png, join(dir, 'film.png')); writeFileSync(join(out, `${n}-reader-${k}.txt`), await run('claude', ['-p', '--model', 'opus', '--setting-sources', '', '--strict-mcp-config', '--allowedTools', 'Read', '--', readFileSync(join(here, 'ask.txt'), 'utf8')], dir)); }
}));
console.log(`strips in ${out}`);
