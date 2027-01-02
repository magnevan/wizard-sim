// What one layout does to one company of enemies: README.md beside this file.
// node tools/pieces/run.mjs [--layouts open,gap5] [--companies goblins,mixed] [--ways free,holds,blocks; blocks is for the gaps and door] [--skill player] [--n 8] [--from 16, to play other tries than the first 16] [--trial <id of trial-rules.ts, or ''>] [--rules '{"CASTING.blinkStops":2}'] [--out shots/tmp/pieces.jsonl] [--film folder]
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import { table } from './table.mjs';

process.chdir(join(dirname(fileURLToPath(import.meta.url)), '../..')); mkdirSync('shots/tmp', { recursive: true });
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; }, list = (k, d) => arg(k, d).split(',');
const file = `shots/tmp/pieces-${process.pid}.mjs`, b = await rolldown({ input: 'tools/pieces/play.ts', platform: 'node', logLevel: 'silent' }); await b.write({ file, format: 'esm', codeSplitting: false });
const of = Number(arg('cores', availableParallelism())), out = arg('out', 'shots/tmp/pieces.jsonl'), film = arg('film'), rows = [], at = Date.now();
if (film) mkdirSync(film, { recursive: true });
const job = { layouts: list('layouts', 'open,gap8,gap5,gap3,flanked,door,doors,shut,pillars,refuge,cover'), companies: list('companies', 'goblins,skeletons,archers,brutes,knights,mixed,cult'), ways: list('ways', 'free,holds'), skill: arg('skill', 'player'), n: Number(arg('n', 8)), from: Number(arg('from', 0)), trial: arg('trial', 'new-combat-casters') || undefined, rules: JSON.parse(arg('rules', '{}')), film, of };
writeFileSync(out, '');
try {
  await Promise.all(Array.from({ length: of }, (_, shard) => new Promise((ok, no) => {
    const p = spawn('node', [file, JSON.stringify({ ...job, shard })], { stdio: ['ignore', 'pipe', 'inherit'] }); let rest = '';
    p.stdout.on('data', (d) => { const l = (rest + d).split('\n'); rest = l.pop(); for (const q of l) if (q.startsWith('{')) { rows.push(JSON.parse(q)); appendFileSync(out, q + '\n'); } else console.log(q); });
    p.on('close', (c, sig) => (c || sig ? no(new Error(`exit ${c ?? sig}`)) : ok()));
  })));
} finally { rmSync(file, { force: true }); }
console.log(table(rows));
console.log(`\n${((Date.now() - at) / 1000).toFixed(0)} s, ${rows.length} fights, kept in ${out}`);
