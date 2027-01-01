// A runner who looks for room, chased by goblins on a bare field: how often they get him. README.md beside this file.
// node tools/chase/try.mjs [--rules '{"HUNT.block":1}'] [--secs 20] [--n 6] [--ground boulders] [--who knights] [--far 1.8: bigger charges] [--pace 6: the big ones run faster] [--blast: bursts every 6 s]
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
process.chdir(join(dirname(fileURLToPath(import.meta.url)), '../..')); mkdirSync('shots/tmp', { recursive: true });
const file = `shots/tmp/chase-${process.pid}.mjs`, b = await rolldown({ input: 'tools/chase/try.ts', platform: 'node', logLevel: 'silent' });
await b.write({ file, format: 'esm', codeSplitting: false });
try { spawnSync('node', [file, JSON.stringify({ rules: JSON.parse(arg('rules', '{}')), secs: Number(arg('secs', 20)), n: Number(arg('n', 6)), ground: arg('ground', 'open'), who: arg('who', 'goblins'), far: Number(arg('far', 1)), pace: Number(arg('pace', 0)), blast: process.argv.includes('--blast') })], { stdio: 'inherit' }); } finally { rmSync(file, { force: true }); }
