#!/usr/bin/env node
// Git merge driver for generated files (.gitattributes `merge=generated`): a merge never stops on them. (When only one side changed a file, git takes that side without calling the driver; regen rebuilds it either way.)
//   node tools/merge-generated.mjs %O %A %B %P    (git passes: ancestor, ours (written back), theirs, path)
//   node tools/merge-generated.mjs --install      registers the driver in this clone's git config, once per clone
//                                                 (without it git falls back to a plain text merge)
// It keeps this branch's copy ("ours"), so after the merge the file is stale until `node tools/regen.mjs` rebuilds it
// from the merged sources; the driver says so on stderr.
// GitHub's own merge button ignores drivers: when a PR shows a conflict, merge main locally and run regen.
// why: code/2026-12-21-regen-after-merge
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

if (process.argv[2] === '--install') {
  const git = (...a) => execFileSync('git', a, { cwd: ROOT });
  git('config', 'merge.generated.name', 'keep ours, then node tools/regen.mjs');
  git('config', 'merge.generated.driver', 'node tools/merge-generated.mjs %O %A %B %P');
  process.exit(0);
}

const [, ours, theirs, path] = process.argv.slice(2);
if (!theirs) { console.error('usage: node tools/merge-generated.mjs %O %A %B %P | --install'); process.exit(2); }
const read = (f) => readFileSync(f, 'utf8');
const same = read(ours) === read(theirs);

// Keep ours as it is (git already wrote it to %A).
if (!same) console.error(`merge-generated: ${path}: kept this branch's copy; run node tools/regen.mjs before committing`);
process.exit(0);
