#!/usr/bin/env node
// Runs the queued jobs on the user's laptop. Windows starts it every few minutes (install.mjs); it fetches what is new, and when
// the laptop is on mains and nobody uses it, runs all that waits, one run at a time. Only fetching and sending need a connection.
//   node runner.mjs <the queue's folder> [--dry]     --dry: say what waits and whether the laptop is free, run nothing
// In the folder: tree/ (a worktree of its own), dists/<commit>/ (built clients), jobs/, results/<id>/, runner.log.
// It stops only processes that it started, by their id.
// why: code/2026-12-31-laptop-tests-wait-in-a-queue
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statfsSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { git, headOf, ids, onBranch, readJson, tryGit } from './branch.mjs';
import { again, busy, cameBack, DAYS, disturbed, distsOf, faults, FILE_MB, JOB_MB, KINDS, runsOf, scrub, TRIES } from './rules.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), HOME = resolve(process.argv[2] ?? ''), DRY = process.argv.includes('--dry');
if (!existsSync(join(HOME, 'queue.json'))) { console.error('usage: node runner.mjs <the queue\'s folder, made by install.mjs>'); process.exit(2); }
const { repo } = readJson(join(HOME, 'queue.json')), at = (...p) => join(HOME, ...p), TREE = at('tree'), GAME = join(TREE, 'game'), WIN = process.platform === 'win32';
const LOOK_S = Number(process.env.LAPTOP_LOOK_S ?? 10), FREE_GB = 8, DISTS = 4, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString(), save = (f, v) => { writeFileSync(`${f}.new`, JSON.stringify(v, null, 1)); renameSync(`${f}.new`, f); };
for (const d of ['jobs', 'results', 'dists']) mkdirSync(at(d), { recursive: true });
const log = (m) => { console.log(m); try { if (statSync(at('runner.log')).size > 2e6) renameSync(at('runner.log'), at('runner.old.log')); } catch { /* none yet */ } appendFileSync(at('runner.log'), `${now()} ${m}\n`); };

if (existsSync(at('paused')) && !DRY) process.exit(0);
// One runner at a time: a file touched every half minute.
const LOCK = at('running'), held = () => { try { return Date.now() - statSync(LOCK).mtimeMs < 12 * 60e3; } catch { return false; } };
if (held()) { if (DRY) console.log('a runner is at work'); process.exit(0); }
rmSync(LOCK, { force: true });
try { writeFileSync(LOCK, String(process.pid), { flag: 'wx' }); } catch { process.exit(0); }
const beat = setInterval(() => { try { utimesSync(LOCK, new Date(), new Date()); } catch { /* gone */ } }, 30e3);
const killTree = (pid) => { if (WIN) spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }); else try { process.kill(-pid, 'SIGKILL'); } catch { /* ended */ } };

// --- the branch ---
const resultOf = (id) => { const f = at('results', id, 'result.json'); return existsSync(f) ? readJson(f) : null; }, over = (r) => ['done', 'failed'].includes(r?.state);
const put = (id, r) => { mkdirSync(at('results', id), { recursive: true }); save(at('results', id, 'result.json'), { ...r, at: now(), sent: false }); };
let seen = existsSync(at('seen')) ? readFileSync(at('seen'), 'utf8') : null, online = true;

/** Fetches the jobs and sends the results that changed. Without a connection it leaves both for later. */
function sync() {
  try {
    const unsent = ids(at('results')).filter((id) => !resultOf(id).sent), head = headOf(repo);
    online = true;
    if (!unsent.length && head === seen) return;
    if (!head && !unsent.length) return;
    git(repo, 'fetch', '-q', 'origin');
    updateSelf();
    onBranch(repo, (dir) => {
      const there = new Set(ids(join(dir, 'jobs')));
      for (const id of ids(at('jobs'))) if (!there.has(id) && !over(resultOf(id))) { log(`${id}: cancelled`); rmSync(at('jobs', `${id}.json`)); rmSync(at('results', id), { recursive: true, force: true }); }
      for (const id of there) if (!existsSync(at('jobs', `${id}.json`)) && !resultOf(id)) {
        const job = readJson(join(dir, 'jobs', `${id}.json`)), bad = faults(job);
        save(at('jobs', `${id}.json`), job); log(`${id}: fetched`);
        put(id, { title: String(job.title), state: bad.length ? 'failed' : 'waiting', why: bad.length ? bad.join('; ') : 'fetched; it runs when the laptop is free', of: bad.length ? 0 : runsOf(job).length, runs: [] });
      }
      for (const id of ids(at('results'))) {
        const r = resultOf(id);
        if (r.sent) continue;
        rmSync(join(dir, 'results', id), { recursive: true, force: true }); cpSync(at('results', id), join(dir, 'results', id), { recursive: true });
        const { sent: _, tries: __, ...told } = r; writeFileSync(join(dir, 'results', id, 'result.json'), JSON.stringify(told, null, 1));
        if (over(r)) rmSync(join(dir, 'jobs', `${id}.json`), { force: true });
      }
    }, `Laptop: news at ${now()}`);
    for (const id of ids(at('results'))) save(at('results', id, 'result.json'), { ...resultOf(id), sent: true });
    seen = headOf(repo); writeFileSync(at('seen'), seen);
  } catch (e) { online = false; log(`not connected: ${e.message.split('\n')[0]}`); }
}

/** The runner's own files, as they are on main now; they count from the next start. */
function updateSelf() {
  const files = tryGit(repo, 'ls-tree', '--name-only', 'origin/main', 'tools/laptop/').stdout.split('\n').filter((f) => /\.(mjs|ps1)$/.test(f));
  if (!files.some((f) => f.endsWith('/runner.mjs')) || resolve(HERE) !== resolve(at('runner'))) return;
  for (const f of files) { const r = tryGit(repo, 'show', `origin/main:${f}`), to = join(HERE, f.split('/').pop()); if (r.status === 0 && (!existsSync(to) || readFileSync(to, 'utf8') !== r.stdout)) { writeFileSync(`${to}.new`, r.stdout); renameSync(`${to}.new`, to); log(`${f} updated`); } }
}

// --- a look at the laptop ---
let samples = [], watcher = null;
function startWatch() {
  const cmd = process.env.LAPTOP_WATCH ? [process.execPath, [process.env.LAPTOP_WATCH, String(LOOK_S)]] : ['powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(HERE, 'watch.ps1'), '-Root', String(process.pid), '-Every', String(LOOK_S)]];
  watcher = spawn(...cmd, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  createInterface({ input: watcher.stdout }).on('line', (l) => { try { samples.push({ t: Date.now(), ...JSON.parse(l) }); if (samples.length > 5000) samples.splice(0, 1000); } catch { log(`watch: ${l}`); } });
  watcher.stderr.on('data', (d) => log(`watch: ${String(d).trim().slice(0, 300)}`));
}
/** Four fresh looks, then why the laptop isn't free, or null. */
async function look() {
  if (existsSync(at('paused'))) return 'paused';
  const from = Date.now(), fresh = () => samples.filter((s) => s.t > from);
  while (fresh().length < 4 && Date.now() - from < 60e3 + LOOK_S * 6e3 && watcher.exitCode === null) await wait(LOOK_S * 20);
  return busy(fresh().slice(1));
}

// --- one command, stopped when somebody comes back ---
const GONE = 'somebody came back';
function command(cmd, args, { minutes, shell = false }) {
  return new Promise((done) => {
    const from = Date.now(), child = spawn(cmd, args, { cwd: GAME, shell, windowsHide: true, detached: !WIN, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, LAPTOP_QUEUE: '1' } });
    let out = '', stopped = null;
    const stop = (why) => { stopped ??= why; killTree(child.pid); };
    for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { out += d; if (out.length > 400e3) out = `${out.slice(0, 100e3)}\n[...]\n${out.slice(-250e3)}`; });
    const guard = setInterval(() => { if (cameBack(samples, from) || existsSync(at('paused'))) stop(GONE); else if (Date.now() - from > minutes * 60e3) stop(`stopped after ${minutes} minutes`); }, LOOK_S * 200);
    const end = (code) => { clearInterval(guard); done({ code: stopped ? stopped : code, out: scrub(out, homedir()), from, to: Date.now() }); };
    child.on('error', (e) => { out += e.message; end('did not start'); }); child.on('close', end);
  });
}

// --- the tree ---
class Later extends Error {}
/** The tree at a commit, with its packages. */
async function checkout(sha) {
  if (!existsSync(join(TREE, '.git'))) { git(repo, 'worktree', 'prune'); git(repo, 'worktree', 'add', '-q', '--detach', '--lock', '--reason', 'keep: the laptop queue', TREE, sha); }
  if (tryGit(repo, 'cat-file', '-e', `${sha}^{commit}`).status !== 0) { if (online) throw new Error(`commit ${sha} isn't here`); throw new Later('its commits come with the next connection'); }
  // (a branch of a stranger's fork can be fetched by its hash too: only what somebody with access pushed may run)
  if (!git(repo, 'branch', '-r', '--contains', sha)) throw new Error(`commit ${sha} isn't on a branch of the repository`);
  git(TREE, 'checkout', '-q', '--force', '--detach', sha); git(TREE, 'clean', '-fdq');
  const lock = createHash('sha256').update(readFileSync(join(GAME, 'package-lock.json'))).update(process.version).digest('hex');
  if (existsSync(at('packages')) && readFileSync(at('packages'), 'utf8') === lock && existsSync(join(GAME, 'node_modules'))) return;
  rmSync(at('packages'), { force: true });
  const r = await command('npm ci --prefer-offline --no-audit --no-fund', [], { minutes: 20, shell: true });
  if (r.code === GONE) throw new Later(GONE);
  if (r.code !== 0) { sync(); if (!online) throw new Later('its packages come with the next connection'); throw new Error(`npm ci (${r.code}): ${r.out.slice(-2000)}`); }
  writeFileSync(at('packages'), lock);
}
/** The built client of a commit: made once, the ones used longest ago go. */
async function dist(sha, needed) {
  const dir = at('dists', sha);
  if (!existsSync(join(dir, 'index.html'))) {
    for (const old of readdirSync(at('dists')).filter((d) => !needed.includes(d)).sort((a, b) => statSync(at('dists', b)).mtimeMs - statSync(at('dists', a)).mtimeMs).slice(Math.max(0, DISTS - needed.length))) rmSync(at('dists', old), { recursive: true });
    await checkout(sha);
    log(`building ${sha.slice(0, 8)}`);
    const r = await command('npm run build', [], { minutes: 20, shell: true });
    if (r.code === GONE) throw new Later(GONE);
    if (r.code !== 0) throw new Error(`npm run build at ${sha.slice(0, 8)} (${r.code}): ${r.out.slice(-2000)}`);
    rmSync(`${dir}.new`, { recursive: true, force: true }); cpSync(join(GAME, 'packages/client/dist'), `${dir}.new`, { recursive: true }); renameSync(`${dir}.new`, dir);
  }
  utimesSync(dir, new Date(), new Date());
  return dir;
}

/** The files that a run left in the folders it names, into the result's own folder. */
function keep(id, run, from, r) {
  let sum = 0;
  const mine = at('results', id, 'files');
  if (existsSync(mine)) for (const f of readdirSync(mine, { recursive: true, withFileTypes: true })) if (f.isFile()) sum += statSync(join(f.parentPath, f.name)).size;
  for (const k of run.keep ?? []) {
    if (!existsSync(join(GAME, k))) continue;
    for (const e of readdirSync(join(GAME, k), { recursive: true, withFileTypes: true })) {
      const f = join(e.parentPath, e.name), name = relative(join(GAME, 'shots'), f).replaceAll('\\', '/');
      if (!e.isFile() || statSync(f).mtimeMs < from) continue;
      const { size } = statSync(f), to = join(mine, run.key, name);
      if (!KINDS.test(name) || size > FILE_MB * 1e6 || sum + size > JOB_MB * 1e6) { (r.left ??= []).push(name); continue; }
      sum += size; mkdirSync(dirname(to), { recursive: true });
      if (/\.(json|txt|html|csv)$/i.test(name)) writeFileSync(to, scrub(readFileSync(f, 'utf8'), homedir())); else copyFileSync(f, to);
    }
  }
}

/** Runs what is left of a job. Returns why it had to stop for now, or null when the job is over. */
async function work(id) {
  const job = readJson(at('jobs', `${id}.json`)), needed = [...new Set(Object.values(job.builds))];
  const fail = (why) => { log(`${id}: failed: ${why.split('\n')[0]}`); put(id, { ...resultOf(id), state: 'failed', why: scrub(why, homedir()) }); return null; };
  for (const run of runsOf(job)) {
    let r = resultOf(id);
    if (!r) return null; // (cancelled)
    if (r.runs.some((x) => x.key === run.key)) continue;
    for (;;) {
      const why = await look();
      if (why) return why;
      r = resultOf(id);
      const tries = (r.tries?.[run.key] ?? 0) + 1;
      if (tries > TRIES) return fail(`run ${run.key} was cut off ${TRIES} times`);
      put(id, { ...r, state: 'running', why: '', tries: { ...r.tries, [run.key]: tries } });
      const back = (e) => { put(id, { ...r, state: 'waiting', why: 'it goes on when the laptop is free' }); return e; };
      let args;
      try {
        const dists = {}; for (const n of distsOf(run)) dists[n] = await dist(job.builds[n], needed);
        await checkout(job.builds[run.at]);
        args = run.run.map((a) => a.replace(/\{([a-z0-9-]+)\}/g, (_, n) => dists[n]));
      } catch (e) { if (e instanceof Later) return back(e.message); return fail(e.message); }
      const still = await look(); // (a build leaves the processor warm and busy for a moment)
      if (still) return back(still);
      log(`${id}: run ${run.key}, try ${tries}`);
      const from = Date.now(), got = await command(process.execPath, args, { minutes: run.minutes ?? 45 });
      if (got.code === GONE) return back(GONE);
      const why2 = disturbed(samples, from, got.to);
      if (again(why2) && tries < TRIES) { log(`${id}: run ${run.key} again: ${why2.join('; ')}`); continue; }
      r = resultOf(id);
      keep(id, run, from, r);
      r.runs.push({ key: run.key, at: run.at, run: run.run, began: new Date(from).toISOString(), seconds: Math.round((got.to - from) / 1000), code: got.code, disturbed: why2, out: got.out });
      put(id, r);
      if (got.code !== 0) return fail(`run ${run.key} ended with ${got.code}`);
      break;
    }
    sync();
  }
  if (resultOf(id)) { log(`${id}: done`); put(id, { ...resultOf(id), state: 'done', why: '' }); }
  return null;
}

const waiting = () => ids(at('jobs')).filter((id) => !over(resultOf(id)));
try {
  if (!DRY) sync();
  if (DRY) { startWatch(); const why = await look(); console.log(`waiting: ${waiting().join(', ') || 'nothing'}\nthe laptop is ${why ? `not free: ${why}` : 'free'}\n${JSON.stringify(samples.at(-1))}`); }
  else if (waiting().length) {
    startWatch();
    for (let id; (id = waiting()[0]);) {
      const free = (() => { const s = statfsSync(HOME); return (s.bavail * s.bsize) / 2 ** 30; })();
      if (free < FREE_GB) { log(`only ${free.toFixed(1)} GB free: nothing runs`); break; }
      const why = await work(id);
      sync();
      if (why) { log(`not now: ${why}`); break; }
    }
  }
  if (!DRY) for (const id of ids(at('results'))) { const r = resultOf(id); if (over(r) && r.sent && Date.now() - Date.parse(r.at) > DAYS * 864e5) { rmSync(at('results', id), { recursive: true }); rmSync(at('jobs', `${id}.json`), { force: true }); } }
} catch (e) { log(`stopped: ${e.stack}`); process.exitCode = 1; } finally {
  clearInterval(beat); watcher?.kill(); rmSync(LOCK, { force: true });
}
