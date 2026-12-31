/**
 * Films a rated fight as its player fought it, from its report: node tools/fights/film-rated.mjs <out folder> <report.json.gz> ... Run it in a
 * checkout of the build the reports came from (their `commit`; a replay fits no other), with this folder copied there first.
 */
import { mkdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
const game = join(dirname(fileURLToPath(import.meta.url)), '../..'), [out, ...files] = process.argv.slice(2).map((p) => resolve(p));
process.chdir(game); mkdirSync('shots/tmp', { recursive: true }); mkdirSync(out, { recursive: true });
// (a checkout may borrow another's node_modules, whose links lead to that one's packages)
const file = `shots/tmp/film-rated-${process.pid}.mjs`, alias = Object.fromEntries(['sim', 'rules', 'content', 'net'].map((p) => [`@wizard-sim/${p}`, join(game, 'packages', p, 'src/index.ts')]));
const b = await rolldown({ input: 'tools/fights/film-rated.ts', platform: 'node', logLevel: 'silent', resolve: { alias } }); await b.write({ file, format: 'esm', codeSplitting: false });
try { process.exitCode = spawnSync('node', [file, out, ...files], { stdio: 'inherit' }).status ?? 1; } finally { rmSync(file); }
