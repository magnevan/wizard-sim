#!/usr/bin/env node
// Runs the queued jobs on the user's laptop. Windows starts it every few minutes (install.mjs); it fetches what is new, and when
// the laptop is on mains and nobody uses it, runs all that waits, one run at a time. Only fetching and sending need a connection.
//   node runner.mjs <the queue's folder> [--dry | --wait]     --dry: say what waits and whether the laptop is free, run nothing
//   --wait: stay for a day, also on battery and when nothing waits, and fetch what comes (for a start by hand: nothing starts it again)
// In the folder: tree/ (a worktree of its own), dists/<commit>/ (built clients), jobs/, results/<id>/, runner.log.
// It stops only processes that it started, by their id.
// why: code/2026-12-31-laptop-tests-wait-in-a-queue
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, closeSync, copyFileSync, cpSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statfsSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { BRANCHES, git, headOf, ids, onBranch, readJson, tryGit } from './branch.mjs';
import { openPanel } from './open-panel.mjs';
import { again, busy, cameBack, DAYS, disturbed, distsOf, faults, FILE_MB, JOB_MB, KINDS, IDLE_S, playing, runsOf, scrub, TRIES, USED, waitList } from './rules.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), HOME = resolve(process.argv[2] ?? ''), DRY = process.argv.includes('--dry'), WAIT = process.argv.includes('--wait');
if (!existsSync(join(HOME, 'queue.json'))) { console.error('usage: node runner.mjs <the queue\'s folder, made by install.mjs>'); process.exit(2); }
const { repo, hold, node } = readJson(join(HOME, 'queue.json')), at = (...p) => join(HOME, ...p), TREE = at('tree'), GAME = join(TREE, 'game'), WIN = process.platform === 'win32';
const BORN = Number(process.env.LAPTOP_BORN ?? Date.now()), LOOK_S = Number(process.env.LAPTOP_LOOK_S ?? 10), FREE_GB = 8, DISTS = 4, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString(), save = (f, v) => { const d = openSync(`${f}.new`, 'w'); writeFileSync(d, JSON.stringify(v, null, 1)); fsyncSync(d); closeSync(d); renameSync(`${f}.new`, f); };
for (const d of ['jobs', 'results', 'dists']) mkdirSync(at(d), { recursive: true });
const log = (m) => { console.log(m); try { if (statSync(at('runner.log')).size > 2e6) renameSync(at('runner.log'), at('runner.old.log')); } catch { /* none yet */ } appendFileSync(at('runner.log'), `${now()} ${m}\n`); };

/** The window's "Off after this test" (the file `finish`): a run that goes is finished, also beside the user; then it is off, as with `paused`. */
const finishing = () => existsSync(at('finish')), off = () => { if (finishing()) { writeFileSync(at('paused'), ''); rmSync(at('finish'), { force: true }); } return existsSync(at('paused')); };
if (!DRY && existsSync(at('paused'))) process.exit(0);
// One runner at a time: a file touched every half minute.
// One whose process is gone doesn't count; one that slept for long and only now wakes does.
const LOCK = at('running'), held = () => {
  try {
    const pid = Number(readFileSync(LOCK, 'utf8')), fresh = Date.now() - statSync(LOCK).mtimeMs < 12 * 60e3;
    if (!pid) return fresh;
    try { process.kill(pid, 0); } catch (e) { if (e.code !== 'EPERM') return false; }
    return fresh || (WIN && /runner\.mjs/.test(spawnSync('powershell', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}').CommandLine`], { encoding: 'utf8', windowsHide: true }).stdout ?? ''));
  } catch { return false; }
};
if (held()) { if (DRY) console.log('a runner is at work'); process.exit(0); }
if (!DRY && off()) process.exit(0); // (pressed, and the runner was ended before it could go off)
rmSync(LOCK, { force: true });
try { writeFileSync(LOCK, String(process.pid), { flag: 'wx' }); } catch { process.exit(0); }
const beat = setInterval(() => { try { utimesSync(LOCK, new Date(), new Date()); } catch { /* gone */ } }, 30e3);
if (node !== process.execPath && !DRY) save(at('queue.json'), { ...readJson(at('queue.json')), node: process.execPath }); // (the window starts a runner with it)
/** What the window shows (panel.ps1). */
let said = '';
const show = (m) => { try { writeFileSync(at('now.txt'), m); tellList(); } catch { /* being read */ } }, say = (m) => { said = m; show(m); };
/** The job that is running or being made ready isn't among those that wait. */
let current = null;
function tellList() {
  const past = ids(at('results')).flatMap((id) => resultOf(id)?.runs ?? []);
  const jobs = waiting().filter((id) => id !== current).map((id) => { const r = resultOf(id); return { title: r.title, left: runsOf(readJson(at('jobs', `${id}.json`))).filter((x) => !r.runs.some((d) => d.key === x.key)) }; });
  try { writeFileSync(at('list.txt'), waitList(jobs, past)); } catch { /* being read; the next one comes soon */ }
}
const killTree = (pid) => { if (WIN) spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }); else try { process.kill(-pid, 'SIGKILL'); } catch { /* ended */ } };

// --- the branch ---
const resultOf = (id) => { const f = at('results', id, 'result.json'); return existsSync(f) ? readJson(f) : null; }, fresh = (job) => { const bad = faults(job); return { title: String(job?.title), state: bad.length ? 'failed' : 'waiting', why: bad.length ? bad.join('; ') : 'fetched; it runs when the laptop is free', of: bad.length ? 0 : runsOf(job).length, runs: [] }; }, over = (r) => ['done', 'failed'].includes(r?.state);
const put = (id, r) => { mkdirSync(at('results', id), { recursive: true }); save(at('results', id, 'result.json'), { ...r, at: now(), sent: false }); };
let seen = existsSync(at('seen')) ? readFileSync(at('seen'), 'utf8') : null, online = true;

/** What a power cut left half written goes: a job is fetched again, a lost result begins anew. */
function mend() {
  const broken = (f) => { try { readJson(f); return false; } catch { return true; } };
  for (const id of ids(at('results'))) if (broken(at('results', id, 'result.json'))) { log(`${id}: its result was cut off`); rmSync(at('results', id), { recursive: true }); }
  for (const id of ids(at('jobs'))) if (broken(at('jobs', `${id}.json`))) { log(`${id}: its file was cut off`); rmSync(at('jobs', `${id}.json`)); rmSync(at('results', id), { recursive: true, force: true }); seen = null; } else if (!resultOf(id)) put(id, fresh(readJson(at('jobs', `${id}.json`))));
}
const waiting = () => ids(at('jobs')).filter((id) => !over(resultOf(id)));
const has = (sha) => tryGit(repo, 'cat-file', '-e', `${sha}^{commit}`).status === 0;
/** The commits that waiting jobs name and that aren't here yet, and main's runner with them. */
function commits() {
  const missing = () => [...new Set(waiting().flatMap((id) => Object.values(readJson(at('jobs', `${id}.json`)).builds)))].filter((sha) => !has(sha));
  if (!missing().length) return;
  git(repo, 'fetch', '-q', 'origin', ...BRANCHES); updateSelf();
  // (its branch was merged and deleted while the job waited: GitHub still gives the commit by its hash. That it was on a branch, so
  // pushed by somebody with access and not from a stranger's fork, was checked by queue.mjs, and only they can write a job)
  for (const sha of missing()) tryGit(repo, 'fetch', '-q', 'origin', sha);
}

/** Fetches the jobs and sends the results that changed. Without a connection it leaves both for later. */
function sync() {
  try {
    const unsent = ids(at('results')).filter((id) => !resultOf(id).sent), head = headOf(repo);
    online = true;
    if (!unsent.length && (head === seen || !head)) { commits(); return; }
    const got = onBranch(repo, (dir) => {
      const there = new Set(ids(join(dir, 'jobs')));
      for (const id of ids(at('jobs'))) if (!there.has(id) && !over(resultOf(id))) { log(`${id}: cancelled`); rmSync(at('jobs', `${id}.json`)); rmSync(at('results', id), { recursive: true, force: true }); }
      for (const id of there) if (!existsSync(at('jobs', `${id}.json`)) && !resultOf(id)) {
        const job = readJson(join(dir, 'jobs', `${id}.json`));
        put(id, fresh(job)); save(at('jobs', `${id}.json`), job); log(`${id}: fetched`);
      }
      for (const id of ids(at('results'))) {
        const r = resultOf(id);
        if (r.sent) continue;
        rmSync(join(dir, 'results', id), { recursive: true, force: true }); cpSync(at('results', id), join(dir, 'results', id), { recursive: true });
        const { sent: _, tries: __, trouble: ___, ...told } = r; writeFileSync(join(dir, 'results', id, 'result.json'), JSON.stringify(told, null, 1));
        if (over(r)) rmSync(join(dir, 'jobs', `${id}.json`), { force: true });
      }
    }, `Laptop: news at ${now()}`);
    for (const id of ids(at('results'))) save(at('results', id, 'result.json'), { ...resultOf(id), sent: true });
    seen = got; writeFileSync(at('seen'), seen);
    commits();
  } catch (e) { online = false; log(`nothing fetched or sent: ${e.message.split('\n')[0]}`); }
}

/** The runner's own files, as they are on main now; they count from the next start. */
function updateSelf() {
  const files = tryGit(repo, 'ls-tree', '--name-only', 'origin/main', 'tools/laptop/').stdout.split('\n').filter((f) => /\.(mjs|ps1)$/.test(f) && !/\.test\.|-check\./.test(f));
  if (!files.some((f) => f.endsWith('/runner.mjs')) || resolve(HERE) !== resolve(at('runner'))) return;
  const next = at('runner.new'), names = files.map((f) => f.split('/').pop());
  rmSync(next, { recursive: true, force: true }); mkdirSync(next);
  for (const [i, f] of files.entries()) { const r = tryGit(repo, 'show', `origin/main:${f}`); if (r.status !== 0) return; writeFileSync(join(next, names[i]), r.stdout); }
  if (names.every((n) => existsSync(join(HERE, n)) && readFileSync(join(HERE, n), 'utf8') === readFileSync(join(next, n), 'utf8'))) return;
  for (const n of names) if (n.endsWith('.mjs') && spawnSync(process.execPath, ['--check', join(next, n)], { windowsHide: true }).status !== 0) { log(`main's ${n} doesn't parse: the runner stays as it is`); return; }
  for (const n of names) renameSync(join(next, n), join(HERE, n));
  stale = true; log('the runner is updated');
}

// --- a look at the laptop ---
/** Did the user choose, in the window, that tests go on while they work? Not for a job that must have the laptop alone. */
let alone = false;
const chosen = () => { try { return readFileSync(at('mode'), 'utf8').trim(); } catch { return 'away'; } }, along = () => !alone && chosen() === 'along';
let samples = [], watcher = null, stale = false, shown = false;
function startWatch() {
  const cmd = process.env.LAPTOP_WATCH ? [process.execPath, [process.env.LAPTOP_WATCH, String(LOOK_S)]] : ['powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(HERE, 'watch.ps1'), '-Root', String(process.pid), '-Folder', HOME, '-Every', String(LOOK_S), ...(hold ? ['-Hold'] : [])]];
  watcher = spawn(...cmd, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  createInterface({ input: watcher.stdout }).on('line', (l) => { try { samples.push({ t: Date.now(), ...JSON.parse(l) }); if (samples.length > 5000) samples.splice(0, 1000); } catch { log(`watch: ${l}`); } });
  watcher.stderr.on('data', (d) => log(`watch: ${String(d).trim().slice(0, 300)}`));
}
/** Four fresh looks, then why the laptop isn't free, or null. */
async function look() {
  if (finishing() || existsSync(at('paused'))) return 'paused';
  const from = Date.now(), fresh = () => samples.filter((s) => s.t > from);
  while (fresh().length < 4 && Date.now() - from < 60e3 + LOOK_S * 6e3 && watcher.exitCode === null) await wait(LOOK_S * 20);
  if (WIN && !DRY && !shown && fresh().at(-1)?.mains) { shown = true; openPanel(HERE, HOME); } // (not on battery, where nothing can run)
  return busy(fresh().slice(1), along());
}

/** Stops what a run started and left behind, by the ids in a look just made. */
async function sweep() {
  const from = Date.now();
  while (!samples.some((s) => s.t > from) && Date.now() - from < 30e3 + LOOK_S * 2e3 && watcher.exitCode === null) await wait(LOOK_S * 20);
  for (const pid of samples.findLast((s) => s.t > from)?.left ?? []) { log(`stopping ${pid}, left behind by the run`); if (WIN) spawnSync('taskkill', ['/PID', String(pid), '/F'], { stdio: 'ignore', windowsHide: true }); else try { process.kill(pid, 'SIGKILL'); } catch { /* ended */ } }
}

/** The screensaver, if it was held off for a run: also after a runner that was ended. */
const saverBack = () => { if (WIN && existsSync(at('saver-held'))) spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(HERE, 'panel.ps1'), '-Folder', HOME, '-SaverBack'], { stdio: 'ignore', windowsHide: true }); };

// --- one command, stopped when somebody comes back ---
/** So long somebody who comes back has to press "Off after this test" before the run is stopped. */
const GRACE_MS = LOOK_S * 3e3;
const GONE = 'somebody came back', PLAYING = 'another program needs the graphics card', yields = (code) => [GONE, PLAYING].includes(code), SILENT = 'nobody could tell whether somebody came back';
/** Called as soon as a run is stopped for somebody: Stop doesn't wait for ever, and the try shouldn't count. */
let atOnce = null;
function command(cmd, args, { minutes, shell = false }) {
  return new Promise((done) => {
    const from = Date.now(), child = spawn(cmd, args, { cwd: GAME, shell, windowsHide: true, detached: !WIN, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, LAPTOP_QUEUE: '1' } });
    writeFileSync(at('testing'), ''); // (for the watch and the window)
    let out = '', stopped = null;
    const stop = (why) => { if (!stopped) { stopped = why; if (yields(why)) atOnce?.(); } killTree(child.pid); };
    for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { out += d; if (out.length > 400e3) out = `${out.slice(0, 100e3)}\n[...]\n${out.slice(-250e3)}`; });
    let tick = from, heard = from, back = 0; // (after a sleep the watch gets time to say something first)
    const guard = setInterval(() => { const t = Date.now(); if (t - tick > 30e3) heard = t; tick = t;
      const ready = !shell, beside = along() || (ready && finishing()); // (a build isn't the test: with "off after this test" it stops at once)
      if (beside) { if (back) { back = 0; show(said); } } else if (!back && cameBack(samples, from)) { back = t; show(ready ? 'You\'re back, so this test stops in half a minute and is made again later. "Off after this test" lets it finish.' : 'You\'re back, so this stops in half a minute. The test hadn\'t begun yet.'); }
      if ((back && t - back > GRACE_MS) || existsSync(at('paused')) || (!ready && finishing())) stop(GONE); else if (beside && playing(samples, from)) stop(PLAYING); else if (watcher.exitCode !== null || t - Math.max(heard, samples.at(-1)?.t ?? 0) > 60e3 + LOOK_S * 3e3) stop(SILENT); else if (Date.now() - from > minutes * 60e3) stop(`stopped after ${minutes} minutes`); }, LOOK_S * 200);
    // (its end counts, not that of its output: something it started may hold that open. Its id is never used again after it)
    let ended = false;
    const end = async (code) => { if (ended) return; ended = true; clearInterval(guard); const to = Date.now(); await new Promise((r) => { child.on('close', r); setTimeout(r, 2000); }); child.stdout?.destroy(); child.stderr?.destroy(); await sweep(); done({ code: stopped ? stopped : code, out: scrub(out, homedir()), from, to }); };
    child.on('error', (e) => { out += e.message; end('did not start'); }); child.on('exit', end);
  });
}

// --- the tree ---
class Later extends Error {}
/** The tree at a commit, with its packages. */
async function checkout(sha) {
  if (!has(sha)) { if (online) throw new Error(`commit ${sha} can't be fetched`); throw new Later('its commits come with the next connection'); }
  if (!existsSync(join(TREE, '.git'))) git(repo, 'worktree', 'add', '-q', '--detach', '--lock', '--reason', 'keep: the laptop queue', TREE, sha);
  rmSync(resolve(TREE, git(TREE, 'rev-parse', '--git-path', 'index.lock')), { force: true }); // (only this runner works in the tree, so a lock is one that a cut left)
  git(TREE, 'checkout', '-q', '--force', '--detach', sha); git(TREE, 'clean', '-ffdxq', '-e', 'node_modules', '-e', 'shots');
  const lock = createHash('sha256').update(readFileSync(join(GAME, 'package-lock.json'))).update(process.version).digest('hex');
  if (existsSync(at('packages')) && readFileSync(at('packages'), 'utf8') === lock && existsSync(join(GAME, 'node_modules'))) return;
  rmSync(at('packages'), { force: true });
  const r = await command('npm ci --prefer-offline --no-audit --no-fund', [], { minutes: 20, shell: true });
  if (yields(r.code)) throw new Later(r.code);
  if (r.code !== 0) { sync(); if (!online) throw new Later('its packages come with the next connection'); throw new Error(`npm ci (${r.code}): ${r.out.slice(-2000)}`); }
  writeFileSync(at('packages'), lock);
}
/** The built client of a commit: made once, the ones used longest ago go. */
async function dist(sha, needed) {
  const dir = at('dists', sha);
  if (!existsSync(join(dir, 'index.html'))) {
    for (const old of readdirSync(at('dists')).filter((d) => !needed.includes(d)).sort((a, b) => statSync(at('dists', b)).mtimeMs - statSync(at('dists', a)).mtimeMs).slice(Math.max(0, DISTS - needed.length))) rmSync(at('dists', old), { recursive: true });
    await checkout(sha);
    log(`building ${sha.slice(0, 8)}`); say(`Getting ready: ${resultOf(current)?.title ?? ''} (building version ${sha.slice(0, 8)})`);
    const r = await command('npm run build', [], { minutes: 20, shell: true });
    if (yields(r.code)) throw new Later(r.code);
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

/** Jobs whose last try to get ready failed: the others go first. */
const aside = new Set();
/** Runs what is left of a job. Returns why it had to stop for now, or null when the job is over. */
async function work(id) {
  const job = readJson(at('jobs', `${id}.json`)); alone = job.alone === true;
  const needed = [...new Set(Object.values(job.builds))];
  // (a job's runs may leave things for each other under shots/; the next job starts without them)
  if (!existsSync(at('shots-of')) || readFileSync(at('shots-of'), 'utf8') !== id) { rmSync(join(GAME, 'shots'), { recursive: true, force: true }); writeFileSync(at('shots-of'), id); }
  const fail = (why) => { log(`${id}: failed: ${why.split('\n')[0]}`); put(id, { ...resultOf(id), state: 'failed', why: scrub(why, homedir()) }); return null; };
  for (const run of runsOf(job)) {
    let r = resultOf(id);
    if (!r) return null; // (cancelled)
    if (r.runs.some((x) => x.key === run.key)) continue;
    for (;;) {
      const why = await look();
      r = resultOf(id);
      if (why) { if (r?.state === 'running') put(id, { ...r, state: 'waiting', why: 'it goes on when the laptop is free' }); return why; }
      const tries = (r.tries?.[run.key] ?? 0) + 1;
      if (tries > TRIES) return fail(`run ${run.key} didn't get through in ${TRIES} tries: ${r.trouble ?? 'it was cut off'}`);
      current = id;
      put(id, { ...r, state: 'running', why: `getting run ${r.runs.length + 1} of ${r.of} ready`, tries: { ...r.tries, [run.key]: tries } });
      const back = atOnce = (e) => { put(id, { ...r, state: 'waiting', why: 'it goes on when the laptop is free' }); return e; };
      let args;
      try {
        const dists = {}; for (const n of distsOf(run)) dists[n] = await dist(job.builds[n], needed);
        await checkout(job.builds[run.at]);
        args = run.run.map((a) => a.replace(/\{([a-z0-9-]+)\}/g, (_, n) => dists[n]));
      } catch (e) { if (e instanceof Later) return back(e.message); aside.add(id); log(`${id}: ${e.message}`); put(id, { ...resultOf(id), state: 'waiting', why: scrub(e.message.split('\n')[0], homedir()), trouble: e.message }); return e.message.split('\n')[0]; }
      put(id, { ...resultOf(id), why: `run ${r.runs.length + 1} of ${r.of} began at ${now().slice(11, 16)} UTC` }); sync(); // (so that others can follow it)
      if (!resultOf(id)) return null;
      const still = await look(); // (a build leaves the processor warm and busy for a moment)
      if (still) return back(still);
      log(`${id}: run ${run.key}, try ${tries}`); say(`Testing since ${new Date().toTimeString().slice(0, 5)}: ${job.title} (${r.runs.length + 1} of ${r.of})`);
      const from = Date.now(), got = await command(process.execPath, args, { minutes: run.minutes ?? 45 });
      if (yields(got.code)) return back(got.code);
      if (got.code === SILENT) { put(id, { ...resultOf(id), state: 'waiting', why: SILENT, trouble: SILENT }); return SILENT; }
      const why2 = disturbed(samples, from, got.to, along() || finishing());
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

let anew = false;
const day = () => Date.now() - BORN > 24 * 36e5;
/** Nothing waits: until a job comes, only the branch is looked at, and the laptop may sleep as always. False when it is time to end, or to begin anew with the runner that came from main. */
async function more() {
  current = null; rmSync(at('testing'), { force: true }); watcher?.kill(); watcher = null; saverBack();
  if (stale) { anew = true; return false; }
  say('Nothing waits. New tests are fetched every 5 minutes.');
  for (let last = Date.now(); !waiting().length; await wait(LOOK_S * 500)) {
    if (off() || day()) return false;
    if (Date.now() - last > LOOK_S * 30e3) { last = Date.now(); sync(); }
  }
  return true;
}

try {
  if (!DRY) { rmSync(at('testing'), { force: true }); saverBack(); mend(); sync(); }
  if (DRY) { startWatch(); const why = await look(); console.log(`waiting: ${waiting().join(', ') || 'nothing'}\nthe laptop is ${why ? `not free: ${why}` : 'free'}\n${JSON.stringify(samples.at(-1))}`); }
  else {
    let last = Date.now(), full = false;
    // (while the user works beside the tests, a job that needs the laptop alone lets the others go first)
    const next = () => { const all = waiting(), fit = all.filter((i) => !aside.has(i)); return (chosen() === 'along' && fit.find((i) => !readJson(at('jobs', `${i}.json`)).alone)) || fit[0] || all[0]; };
    for (;;) {
      const id = next();
      if (!id) { if (WAIT && await more()) continue; break; }
      if (!watcher) { say('Looking whether the laptop is free'); startWatch(); await sweep(); } // (sweep: what a runner that was ended left running)
      const free = (() => { const s = statfsSync(HOME); return (s.bavail * s.bsize) / 2 ** 30; })();
      if (free < FREE_GB) {
        if (!full) log(`only ${free.toFixed(1)} GB free: nothing runs`);
        full = true; if (!WAIT || off() || day()) break;
        say(`Not now: only ${free.toFixed(1)} GB free on the disk, and tests need ${FREE_GB}.`); await wait(LOOK_S * 500); continue;
      }
      full = false;
      const was = chosen(), why = await work(id);
      if (finishing()) sync(); // (what was finished is sent before it goes off)
      if (off()) break;
      if (why === 'paused') continue; // (taken back meanwhile)
      if (day()) break; // (a fresh one starts within minutes; the task's own limit would cut a run off)
      sync();
      if (!why) continue;
      // (it goes on at once with the next job, or after a minute with this one again; the laptop is free, and its screen stays on)
      if (aside.has(id) && why === resultOf(id)?.trouble?.split('\n')[0]) { if (waiting().every((i) => aside.has(i))) { aside.clear(); await wait(LOOK_S * 6e3); } continue; }
      rmSync(at('testing'), { force: true }); current = null;
      const top = why.includes('graphics card') && samples.slice(-4).sort((a, b) => b.gpu - a.gpu)[0]?.top;
      log(`not now: ${why}${top ? ` (most: ${top})` : ''}`); say(`${was === 'along' && !alone ? `Not now: ${why}.` : was === 'along' ? 'What is left needs the laptop alone, for 3 minutes first.' : 'They start when you have used the laptop and then left it alone for 3 minutes.'}`);
      // It stays while anything waits, and has asked Windows to leave the screen on: started after somebody left, it could find it off.
      const over = () => (stale && !WAIT) || off() || watcher.exitCode !== null || (!WAIT && !samples.at(-1)?.mains), here = [USED, GONE].includes(why);
      if (process.env.LAPTOP_STAY === '0') break;
      for (const from = Date.now(); !over() && chosen() === was && next() === id && (here ? samples.at(-1).idle < IDLE_S : Date.now() - from < (WAIT ? 60e3 : 5 * 60e3)); await wait(LOOK_S * 500)) if (Date.now() - last > 5 * 60e3) { last = Date.now(); sync(); tellList(); }
      if (over()) break;
      say('Looking whether the laptop is free');
    }
  }
  if (!DRY) for (const id of ids(at('results'))) { const r = resultOf(id); if (over(r) && r.sent && Date.now() - Date.parse(r.at) > DAYS * 864e5) { rmSync(at('results', id), { recursive: true }); rmSync(at('jobs', `${id}.json`), { force: true }); } }
} catch (e) { log(`stopped: ${e.stack}`); process.exitCode = 1; } finally {
  clearInterval(beat); current = null; try { if (!DRY) tellList(); } catch { /* the window shows the old list */ }
  rmSync(at('testing'), { force: true }); rmSync(LOCK, { force: true });
  watcher?.kill();
  // (the same day goes on; the button's choice still holds)
  if (anew) spawn(process.execPath, process.argv.slice(1), { detached: true, windowsHide: true, stdio: 'ignore', env: { ...process.env, LAPTOP_BORN: String(BORN) } }).unref();
  if (WIN) { if (!DRY) saverBack(); process.exit(); }
}
