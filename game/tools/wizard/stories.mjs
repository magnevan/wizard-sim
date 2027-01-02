// Plays the land stories' fights with wizards that think ahead (mind.ts), on every core: README.md beside this file.
// node tools/wizard/stories.mjs --fights gang/chief,gang/bridge,trip/town --skills player --n 6 [--grown 0,3] [--beaten bridge,village] [--barn] [--set '{"react":20}'] [--rules '{"CHAIR.every":2.5}'] [--secs 240] [--tape <folder, for npm run recording>] [--out shots/tmp/stories.jsonl]
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
process.chdir(join(dirname(fileURLToPath(import.meta.url)), '../..')); mkdirSync('shots/tmp', { recursive: true });
const file = `shots/tmp/stories-play-${process.pid}.mjs`, b = await rolldown({ input: 'tools/wizard/story-fights.ts', platform: 'node', logLevel: 'silent' }); await b.write({ file, format: 'esm', codeSplitting: false });
const of = Number(arg('cores', availableParallelism())), job = { fights: arg('fights', 'gang/chief').split(','), skills: arg('skills', 'player').split(','), n: Number(arg('n', 4)), grown: arg('grown', '0').split(',').map(Number), secs: Number(arg('secs', 240)), beaten: arg('beaten', '').split(',').filter(Boolean), barn: process.argv.includes('--barn'), tape: arg('tape'), set: JSON.parse(arg('set', '{}')), rules: JSON.parse(arg('rules', '{}')), of };
if (job.tape) mkdirSync(job.tape, { recursive: true });
const rows = [], at = Date.now(), out = arg('out', 'shots/tmp/stories.jsonl'); writeFileSync(out, '');
try {
  await Promise.all(Array.from({ length: of }, (_, shard) => new Promise((ok, no) => {
    const p = spawn('node', [file, JSON.stringify({ ...job, shard })], { stdio: ['ignore', 'pipe', 'inherit'] }); let rest = '';
    p.stdout.on('data', (d) => { const l = (rest + d).split('\n'); rest = l.pop(); for (const q of l) if (q.startsWith('{')) { rows.push(JSON.parse(q)); appendFileSync(out, q + '\n'); } else console.log(q); });
    p.on('close', (c, sig) => (c || sig ? no(new Error(`exit ${c ?? sig}`)) : ok()));
  })));
} finally { rmSync(file); }
const mean = (r, g) => r.reduce((a, q) => a + g(q), 0) / Math.max(1, r.length), all = (r, key) => Object.entries(r.reduce((a, q) => { for (const [k, v] of Object.entries(q[key] ?? {})) a[k] = (a[k] ?? 0) + v / r.length; return a; }, {})).sort((p, q) => q[1] - p[1]).map(([k, v]) => `${k} ${v.toFixed(v < 10 ? 2 : 0)}`).join(', ');
for (const id of job.fights) for (const by of job.grown) for (const who of job.skills) {
  const r = rows.filter((q) => q.id === id && q.grown === by && q.who === who);
  console.log(`${id.padEnd(18)} grown ${by} ${who.padEnd(7)} won ${r.filter((q) => q.over === 'won').length}/${r.length} fell ${r.filter((q) => q.over === 'lost').length}  lost ${mean(r, (q) => q.lost).toFixed(2)}  ${mean(r, (q) => q.secs).toFixed(0)} s   by ${all(r, 'by') || 'nobody'}`);
  if (r[0]?.phases) console.log(`  s in each part: ${all(r, 'phases')}\n  lost in each:   ${all(r, 'lostIn')}\n  health left as he gets to his feet: ${r.map((q) => q.foot).join(' ')}`);
}
console.log(`${((Date.now() - at) / 1000).toFixed(0)} s, ${rows.length} fights`);
