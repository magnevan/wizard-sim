#!/usr/bin/env node
// Packs the repo by hand. Automatic gc is off for this checkout (`git config gc.auto 0`, set 2026-12-16): it rewrote
// the whole 4.4 GB pack in the middle of other work and needed as much again free, which filled the disk.
//
//   node tools/git-gc.mjs          run `git gc` when there is room for it
//   node tools/git-gc.mjs --check  only say whether there is room
//
// Room means free space of at least twice the packs' size plus 5 GB. Run it when few sessions are working.

import { execFileSync } from 'node:child_process';
import { readdirSync, statfsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const git = (...a) => execFileSync('git', a, { cwd: here, encoding: 'utf8', windowsHide: true }).trim();
const common = resolve(git('rev-parse', '--show-toplevel'), git('rev-parse', '--git-common-dir'));
const packDir = join(common, 'objects', 'pack');
const GB = 2 ** 30;
const packs = readdirSync(packDir).filter((f) => f.endsWith('.pack')).reduce((s, f) => s + statSync(join(packDir, f)).size, 0) / GB;
const s = statfsSync(common);
const free = (s.bavail * s.bsize) / GB;
const need = 2 * packs + 5;
console.log(`packs ${packs.toFixed(1)} GB, free ${free.toFixed(1)} GB, gc needs ${need.toFixed(1)} GB free`);
if (free < need) { console.log('not enough room: free some space first (tools/disk-tidy.mjs, old worktrees)'); process.exit(1); }
if (process.argv.includes('--check')) process.exit(0);
execFileSync('git', ['gc'], { cwd: here, stdio: 'inherit' });
