// Plays futures in four processes: node tools/pressure/run.mjs <report|whatif|moments|sends> [what that one takes] [--out shots/pressure/<name>.json]. README.md beside this file.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const args = process.argv.slice(2), j = args.indexOf('--out'), to = j < 0 ? null : resolve(args.splice(j, 2)[1]), [what, ...more] = args, OF = 4;
if (!['report', 'whatif', 'moments', 'sends'].includes(what)) throw new Error('say report, whatif, moments or sends');
if (/\.gz$/.test(more[0] ?? '')) more[0] = resolve(more[0]);
process.chdir(join(dirname(fileURLToPath(import.meta.url)), '../..')); mkdirSync('shots/tmp', { recursive: true });
const out = to ?? resolve(`shots/pressure/${/\.gz$/.test(more[0] ?? '') ? `${what}-${basename(more[0], '.json.gz')}` : what}.json`); mkdirSync(dirname(out), { recursive: true });
// (a checkout may borrow another's node_modules, whose links lead to that one's packages)
const file = resolve(`shots/tmp/pressure-${process.pid}.mjs`), alias = Object.fromEntries(['sim', 'rules', 'content', 'net'].map((p) => [`@wizard-sim/${p}`, resolve(`packages/${p}/src/index.ts`)]));
const b = await rolldown({ input: `tools/pressure/${what}.ts`, platform: 'node', logLevel: 'silent', resolve: { alias } }); await b.write({ file, format: 'esm', codeSplitting: false });
const parts = Array.from({ length: OF }, (_, k) => resolve(`shots/tmp/pressure-${process.pid}-${k}.json`));
try {
  const codes = await Promise.all(parts.map((p, k) => new Promise((ok) => spawn('node', [file, p, String(k), String(OF), ...more], { stdio: 'inherit' }).on('exit', ok)))); if (codes.some(Boolean)) throw new Error('a run stopped before its end (see above)');
  const all = parts.map((p) => JSON.parse(readFileSync(p, 'utf8')));
  const whole = what === 'report' ? { ...all[0], rows: all[0].rows.map((r, i) => all.map((a) => a.rows[i]).find((q) => q.f) ?? r) } : what === 'whatif' ? all[0].map((r, i) => ({ ...r, e: Object.assign({}, ...all.map((a) => a[i].e)) })) : all.flat().sort((p, q) => p.k - q.k);
  writeFileSync(out, JSON.stringify(whole)); console.log(out);
} finally { for (const p of [file, ...parts]) rmSync(p, { force: true }); }
