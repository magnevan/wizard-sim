#!/usr/bin/env node
// Tests that need the user's laptop (its graphics card), queued from any session. How a job is written: README.md.
//   node tools/laptop/queue.mjs add <job.json>          queue a job; prints its id
//   node tools/laptop/queue.mjs list                    what waits, runs and is done
//   node tools/laptop/queue.mjs show <id> [--to <dir>]  its result; --to copies its files there too
//   node tools/laptop/queue.mjs cancel <id>             take it away; one that is running stops before its next step
// why: code/2026-12-31-laptop-tests-wait-in-a-queue
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRANCHES, git, ids, onBranch, readJson, tryGit } from './branch.mjs';
import { faults } from './rules.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), [what, which, ...rest] = process.argv.slice(2);
const fail = (m) => { console.error(m); process.exit(1); };
if (!['add', 'list', 'show', 'cancel'].includes(what) || (what !== 'list' && !which)) fail('node tools/laptop/queue.mjs add <job.json> | list | show <id> [--to <dir>] | cancel <id>');

if (what === 'add') {
  const job = JSON.parse(readFileSync(which, 'utf8'));
  git(HERE, 'fetch', '-q', 'origin', ...BRANCHES);
  for (const [n, ref] of Object.entries(job.builds ?? {})) {
    const sha = [`origin/${ref}`, ref].map((r) => tryGit(HERE, 'rev-parse', '--verify', '-q', `${r}^{commit}`).stdout.trim()).find(Boolean);
    if (!sha) fail(`builds.${n}: there is no commit ${ref}`);
    if (!git(HERE, 'branch', '-r', '--contains', sha)) fail(`builds.${n}: ${ref} isn't on any branch on GitHub, so the laptop can't get it: push it first`);
    job.builds[n] = sha;
  }
  const bad = faults(job);
  if (bad.length) fail(bad.join('\n'));
  const at = new Date().toISOString(), id = `${at.slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}-${job.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30).replace(/^-|-$/g, '')}`;
  onBranch(HERE, (dir) => writeFileSync(join(dir, 'jobs', `${id}.json`), JSON.stringify({ ...job, at }, null, 1)), `Laptop: ${id} waits`);
  console.log(id);
} else if (what === 'cancel') {
  onBranch(HERE, (dir) => {
    const job = join(dir, 'jobs', `${which}.json`);
    if (!existsSync(job)) fail(`no job ${which} waits or runs`);
    rmSync(job); rmSync(join(dir, 'results', which), { recursive: true, force: true });
  }, `Laptop: ${which} is cancelled`);
  console.log(`${which} is cancelled`);
} else onBranch(HERE, (dir) => {
  const result = (id) => { const f = join(dir, 'results', id, 'result.json'); return existsSync(f) ? readJson(f) : null; }, jobs = ids(join(dir, 'jobs')), all = [...new Set([...jobs, ...ids(join(dir, 'results'))])].sort();
  if (what === 'list') { for (const id of all) { const r = result(id); console.log(`${id}  ${r ? `${r.state}, ${r.runs.length} of ${r.of} runs, last word ${r.at}` : 'the laptop has not fetched it yet'}`); } if (!all.length) console.log('nothing waits'); return; }
  if (!all.includes(which)) fail(`no job ${which}`);
  const r = result(which);
  if (!r) { console.log('the laptop has not fetched it yet'); return; }
  console.log(`${r.title}: ${r.state}, ${r.runs.length} of ${r.of} runs, last word ${r.at}${r.why ? `\n${r.why}` : ''}`);
  for (const x of r.runs) console.log(`\n--- ${x.key} at ${x.at}: ${x.run.join(' ')}\n${x.began}, ${x.seconds} s, exit code ${x.code}${x.disturbed.length ? `\nDISTURBED: ${x.disturbed.join('; ')}` : ''}\n${x.out}`);
  if (r.left?.length) console.log(`\nfiles left on the laptop (too big, or not a kind that is sent): ${r.left.join(', ')}`);
  const to = rest[0] === '--to' && rest[1];
  if (to) { cpSync(join(dir, 'results', which), resolve(to), { recursive: true }); console.log(`\nfiles: ${resolve(to)}`); }
});
