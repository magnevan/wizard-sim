// How much does running circles without a single spell cost in a made fight, and how often are all its enemies on one side? README.md beside this file.
// node tools/wizard/circle.mjs --fights two-stones,pack-around [--n 6] [--secs 30] [--falls 2.5] [--rules '{"HUNT.ring":1}'] [--rounds 8] [--dodge 0] [--tape <dir>: recordings for npm run recording, without --falls]
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
process.chdir(join(dirname(fileURLToPath(import.meta.url)), '../..')); mkdirSync('shots/tmp', { recursive: true }); if (arg('tape', '')) mkdirSync(arg('tape', ''), { recursive: true });
const file = `shots/tmp/circle-${process.pid}.mjs`, b = await rolldown({ input: 'tools/wizard/circle.ts', platform: 'node', logLevel: 'silent' }); await b.write({ file, format: 'esm', codeSplitting: false });
const of = availableParallelism(), job = { fights: arg('fights', 'two-stones').split(','), n: Number(arg('n', 6)), secs: Number(arg('secs', 30)), falls: Number(arg('falls', 1e6)), rules: JSON.parse(arg('rules', '{}')), tape: arg('tape', ''), dodge: arg('dodge', '1') !== '0', rounds: arg('rounds', '') ? arg('rounds', '').split(',').map(Number) : null, of }, rows = [];
try {
  await Promise.all(Array.from({ length: of }, (_, shard) => new Promise((ok, no) => {
    let all = ''; const p = spawn('node', [file, JSON.stringify({ ...job, shard })], { stdio: ['ignore', 'pipe', 'inherit'] });
    p.stdout.on('data', (d) => { all += d; }); p.on('close', (c) => { if (c) return no(new Error(`exit ${c}`)); for (const l of all.split('\n')) if (l) rows.push(JSON.parse(l)); ok(); });
  })));
} finally { rmSync(file, { force: true }); }
const mean = (r, k) => { const v = r.map((q) => q[k]).filter((x) => x !== null); return v.length ? v.reduce((a, x) => a + x, 0) / v.length : NaN; }, share = (v) => (Number.isNaN(v) ? '  -' : `${(v * 100).toFixed(0).padStart(3)} %`);
console.log('health bars lost in 10 s         circling (its best radius)   standing still   all enemies on one side, circling   running on ahead   in reach of one blast   stopped   small ones idle');
for (const id of job.fights) {
  const by = [...new Set(rows.filter((r) => r.id === id).map((r) => r.round))].map((round) => { const r = rows.filter((q) => q.id === id && q.round === round); return { round, lost: mean(r, 'per10'), one: mean(r, 'oneSide'), ahead: mean(r, 'ahead'), blast: mean(r, 'blast'), held: mean(r, 'held'), idle: mean(r, 'idle') }; }), best = by.filter((q) => q.round).sort((p, q) => p.lost - q.lost)[0];
  console.log(`${id.padEnd(32)} ${best.lost.toFixed(2).padStart(8)} (${String(best.round).padStart(2)} u)   ${(by.find((q) => !q.round)?.lost.toFixed(2) ?? '-').padStart(22)}   ${share(best.one).padStart(18)}   ${share(best.ahead).padStart(28)}   ${share(best.blast).padStart(18)}   ${share(best.held).padStart(10)}   ${share(best.idle).padStart(10)}`);
}
