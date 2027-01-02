// What the highwaymen seem to be doing: film strips, a number for each one's job, and readers who know nothing of the design. README.md, "Watching".
// node tools/chase/watch/watch.mjs [--n 10] [--secs 60] [--ground rocks|houses|open] [--kills: the wizard fights back] [--readers 2: needs the claude command] [--by-hand: the fight moved by hand]
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const here = dirname(fileURLToPath(import.meta.url)), has = (k) => process.argv.includes(`--${k}`), arg = (k, d) => (has(k) ? process.argv[process.argv.indexOf(`--${k}`) + 1] : d);
process.chdir(join(here, '../../..')); const hand = has('by-hand'), out = `shots/watch/${hand ? 'by-hand' : arg('ground', 'rocks') + (has('kills') ? '-kills' : '')}`; rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true }); mkdirSync('shots/tmp', { recursive: true });
const run = (...a) => { const r = spawnSync(a[0], a.slice(1), { stdio: 'inherit' }); if (r.status !== 0) throw new Error(`${a[0]} ${a[1]}: ${r.error?.message ?? r.signal ?? `exit ${r.status}`}`); }, film = `${out}/film.json`, python = process.platform === 'win32' ? 'python' : 'python3';
if (hand) run(python, `${here}/by_hand.py`, film);
else {
  const file = `shots/tmp/watch-${process.pid}.mjs`, b = await rolldown({ input: 'tools/chase/watch/play.ts', platform: 'node', logLevel: 'silent' });
  await b.write({ file, format: 'esm', codeSplitting: false });
  try { run('node', file, JSON.stringify({ n: Number(arg('n', 10)), secs: Number(arg('secs', 60)), ground: arg('ground', 'rocks'), who: 'all', kills: has('kills'), out: film })); } finally { rmSync(file, { force: true }); }
  run(python, `${here}/jobs.py`, film);
}
// A reader starts in an empty folder outside the repo, with the strip alone: inside it they could be handed the project's notes.
const strips = hand ? [[0, 0]] : [[0, 2], [1, 19]].slice(0, Number(arg('n', 10))).map(([f, s]) => [f, Math.min(s, Math.max(0, Number(arg('secs', 60)) - 15))]);
for (const [fight, from] of strips) { mkdirSync(`${out}/${fight}`); run(python, `${here}/strip.py`, film, String(fight), String(from), `${out}/${fight}/film.png`); console.log(`${out}/${fight}/film.png`); }
const readers = Number(arg('readers', 0)), ask = readFileSync(`${here}/ask.txt`, 'utf8');
const said = await Promise.all(strips.flatMap(([fight]) => Array.from({ length: readers }, () => new Promise((ok) => {
  const at = mkdtempSync(join(tmpdir(), 'reader-')); copyFileSync(`${out}/${fight}/film.png`, `${at}/film.png`);
  const p = spawn('claude', ['-p', '--model', 'opus', '--setting-sources', '', '--strict-mcp-config', '--allowedTools', 'Read', '--', ask], { cwd: at, stdio: ['ignore', 'pipe', 'inherit'] }); let text = '';
  p.stdout.on('data', (d) => { text += d; }); p.on('error', (e) => ok(`no reader: ${e.message}`)); p.on('close', () => { rmSync(at, { recursive: true, force: true }); ok(`\n=== a reader of ${out}/${fight}/film.png\n${text}`); });
}))));
for (const s of said) console.log(s);
