// Whether what we believe holds in rooms nobody drew: node tools/pieces/vary.mjs [--ask walls|sides|waves|later|more] [--kind big|small|bows] [--n 400] [--from 0] [--cores 4] [--trial new-combat-casters, or '' for today's rules] [--out shots/tmp/vary.jsonl]
// Every try has a room, enemies, number of wizards and way of playing of its own, and is played again with one thing changed: its walls, the sides they come from, all at once or in three waves, or more of the same against another kind.
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

process.chdir(join(dirname(fileURLToPath(import.meta.url)), '../..')); mkdirSync('shots/tmp', { recursive: true });
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const file = `shots/tmp/vary-${process.pid}.mjs`, b = await rolldown({ input: 'tools/pieces/vary.ts', platform: 'node', logLevel: 'silent' }); await b.write({ file, format: 'esm', codeSplitting: false });
const of = Number(arg('cores', availableParallelism())), first = Number(arg('from', 0)), last = first + Number(arg('n', 400)), out = arg('out', 'shots/tmp/vary.jsonl'), at = Date.now(); let done = 0;
writeFileSync(out, '');
const share = (from, to, shard) => new Promise((ok, no) => {
  const p = spawn('node', [file, JSON.stringify({ from, to, shard, of, trial: arg('trial', 'new-combat-casters'), ask: arg('ask', 'walls'), kind: arg('kind', '') })], { stdio: ['ignore', 'pipe', 'inherit'] }); let rest = '';
  p.stdout.on('data', (d) => { const l = (rest + d).split('\n'); rest = l.pop(); for (const q of l) if (q.startsWith('{')) { done++; appendFileSync(out, q + '\n'); } });
  p.on('close', (c, sig) => (c || sig ? no(new Error(`exit ${c ?? sig}`)) : ok()));
});
// (a process can hold only so many made fights, so each takes them in rounds)
const ROUND = 16 * of;
try { await Promise.all(Array.from({ length: of }, async (_, shard) => { for (let n = first; n < last; n += ROUND) await share(n, Math.min(last, n + ROUND), shard); })); } finally { rmSync(file, { force: true }); }
console.log(`${done} rooms in ${((Date.now() - at) / 1000).toFixed(0)} s, kept in ${out}`);
