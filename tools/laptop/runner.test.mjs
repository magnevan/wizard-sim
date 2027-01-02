// The queue and the runner together, against a small repository in a temporary folder, with a stand-in for the look at the laptop.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), DIR = mkdtempSync(join(tmpdir(), 'laptop-test-')), REPO = join(DIR, 'repo'), REMOTE = join(DIR, 'remote.git'), HOME = join(DIR, 'queue');
after(() => rmSync(DIR, { recursive: true, force: true }));
const env = { ...process.env, LAPTOP_REMOTE: REMOTE, LAPTOP_LOOK_S: '0.05', LAPTOP_STAY: '0', LAPTOP_WATCH: join(DIR, 'watch.mjs') };
const git = (...a) => { const r = spawnSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', ...a], { cwd: REPO, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
const queue = (...a) => spawnSync(process.execPath, [join(REPO, 'tools/laptop/queue.mjs'), ...a], { env, encoding: 'utf8' });
const runner = () => spawnSync(process.execPath, [join(HERE, 'runner.mjs'), HOME], { env, encoding: 'utf8', timeout: 60e3 });
const laptop = (state) => writeFileSync(join(DIR, 'state.json'), JSON.stringify(state)), FREE = { idle: 9999, mains: true, screen: true, gpu: 0, cpu: 0 };
const commit = (what) => { writeFileSync(join(REPO, 'game/what.txt'), what); git('add', '-A'); git('commit', '-qm', what); return git('rev-parse', 'HEAD'); };
const add = (job) => { writeFileSync(join(DIR, 'job.json'), JSON.stringify(job)); const r = queue('add', join(DIR, 'job.json')); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
const until = async (ok) => { for (let i = 0; i < 300; i++) { if (ok()) return; await new Promise((r) => setTimeout(r, 50)); } assert.fail('it never happened'); };

mkdirSync(join(REPO, 'game/scripts'), { recursive: true }); cpSync(HERE, join(REPO, 'tools/laptop'), { recursive: true });
writeFileSync(join(DIR, 'watch.mjs'), `import { readFileSync } from 'node:fs'; setInterval(() => { try { const s = JSON.parse(readFileSync(${JSON.stringify(join(DIR, 'state.json'))}, 'utf8')); if (s.dead) process.exit(); console.log(JSON.stringify(s)); } catch {} }, 50);`);
writeFileSync(join(REPO, 'game/package.json'), JSON.stringify({ name: 'toy', version: '1.0.0', scripts: { build: 'node scripts/build.mjs' } }));
writeFileSync(join(REPO, 'game/package-lock.json'), JSON.stringify({ name: 'toy', version: '1.0.0', lockfileVersion: 3, requires: true, packages: { '': { name: 'toy', version: '1.0.0' } } }));
writeFileSync(join(REPO, 'game/scripts/build.mjs'), `import { cpSync, mkdirSync } from 'node:fs'; mkdirSync('packages/client/dist', { recursive: true }); cpSync('what.txt', 'packages/client/dist/index.html');`);
writeFileSync(join(REPO, 'game/scripts/time.mjs'), `import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { homedir } from 'node:os';
console.log('here', readFileSync('what.txt', 'utf8'), ...process.argv.slice(2).map((d) => readFileSync(d + '/index.html', 'utf8')), homedir() + '/secret'); mkdirSync('shots/t', { recursive: true }); writeFileSync('shots/t/a.txt', homedir()); writeFileSync('shots/t/a.exe', 'x');`);
writeFileSync(join(REPO, 'game/scripts/slow.mjs'), `import { writeFileSync } from 'node:fs'; writeFileSync(${JSON.stringify(join(DIR, 'began'))}, ''); setTimeout(() => console.log('slow done'), 1500);`);
writeFileSync(join(REPO, 'game/scripts/hang.mjs'), `import { spawn } from 'node:child_process'; import { writeFileSync } from 'node:fs';
const c = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'inherit', detached: true }); writeFileSync(${JSON.stringify(join(DIR, 'child'))}, String(c.pid)); c.unref(); console.log('parent done');`);
writeFileSync(join(REPO, '.gitignore'), 'shots\ndist\nnode_modules\n');
spawnSync('git', ['init', '-q', '--bare', '-b', 'main', REMOTE]); git('init', '-q', '-b', 'main'); git('config', 'user.name', 'T'); git('config', 'user.email', 't@example.com'); git('remote', 'add', 'origin', REMOTE);
const OLD = commit('one'), NEW = commit('two'); git('push', '-q', 'origin', 'main');
mkdirSync(HOME); writeFileSync(join(HOME, 'queue.json'), JSON.stringify({ repo: REPO }));
const timed = { title: 'Timed', builds: { old: OLD, new: 'main' }, rounds: 2, steps: [{ at: 'old', run: ['scripts/time.mjs', '{old}', '{new}'], keep: ['shots/t'] }] };
const slow = { title: 'Slow', builds: { new: NEW }, steps: [{ at: 'new', run: ['scripts/slow.mjs'] }] };

test('jobs wait for a free laptop, run without a connection, and are sent when it is back', () => {
  laptop({ ...FREE, idle: 1 });
  const id = add(timed);
  runner();
  assert.match(queue('show', id).stdout, /waiting, 0 of 2 runs/);
  laptop(FREE); renameSync(REMOTE, `${REMOTE}-away`);
  runner();
  renameSync(`${REMOTE}-away`, REMOTE);
  assert.match(queue('show', id).stdout, /waiting, 0 of 2/);
  runner();
  const { stdout } = queue('show', id, '--to', join(DIR, 'got'));
  assert.match(stdout, /done, 2 of 2 runs/); assert.match(stdout, /here one one two ~\/secret/); assert.match(stdout, /a\.exe/);
  assert.equal(readFileSync(join(DIR, 'got/files/1.1/t/a.txt'), 'utf8'), '~'); assert.ok(!stdout.includes(`${homedir()}/secret`));
});
test('somebody who comes back gets the laptop at once, and the run is made later', async () => {
  const id = add(slow), child = spawn(process.execPath, [join(HERE, 'runner.mjs'), HOME], { env, stdio: 'ignore' }), over = new Promise((r) => child.on('exit', r));
  await until(() => existsSync(join(DIR, 'began'))); rmSync(join(DIR, 'began'));
  for (let i = 0; i < 20; i++) { laptop({ ...FREE, idle: 0.01 }); await new Promise((r) => setTimeout(r, 50)); }
  await over;
  assert.match(queue('show', id).stdout, /waiting, 0 of 1/);
  laptop(FREE); runner();
  assert.match(queue('show', id).stdout, /done, 1 of 1 runs[^]*slow done/);
});
test('a runner that finds somebody at the laptop stays until they leave', async () => {
  laptop({ ...FREE, idle: 1 });
  const id = add(slow), child = spawn(process.execPath, [join(HERE, 'runner.mjs'), HOME], { env: { ...env, LAPTOP_STAY: '1' }, stdio: 'ignore' }), over = new Promise((r) => child.on('exit', r));
  await until(() => queue('show', id).stdout.includes('waiting')); laptop(FREE); await over;
  assert.match(queue('show', id).stdout, /done, 1 of 1/);
});
test('a runner started by a button stays when nothing waits, runs what comes, and goes at Off', async () => {
  laptop(FREE); rmSync(join(DIR, 'began'), { force: true });
  const child = spawn(process.execPath, [join(HERE, 'runner.mjs'), HOME, '--wait'], { env: { ...env, LAPTOP_STAY: '1' }, stdio: 'ignore' }), over = new Promise((r) => child.on('exit', r)), idle = () => until(() => existsSync(join(HOME, 'now.txt')) && /^Nothing waits/.test(readFileSync(join(HOME, 'now.txt'), 'utf8')));
  for (const title of ['First', 'Second']) { await idle(); const id = add({ ...slow, title }); await until(() => existsSync(join(DIR, 'began'))); rmSync(join(DIR, 'began')); await idle(); assert.match(queue('show', id).stdout, /done, 1 of 1/); assert.equal(child.exitCode, null); }
  writeFileSync(join(HOME, 'paused'), ''); await over; rmSync(join(HOME, 'paused')); assert.ok(!existsSync(join(HOME, 'running')));
});
test('Stop gives the try back, and a run that nobody watches is ended', async () => {
  const began = join(DIR, 'began'), job = { ...slow, title: 'Stopped' }, tries = (id) => Object.values(JSON.parse(readFileSync(join(HOME, 'results', id, 'result.json'), 'utf8')).tries ?? {})[0] ?? 0;
  const during = async (what) => { rmSync(began, { force: true }); const child = spawn(process.execPath, [join(HERE, 'runner.mjs'), HOME], { env, stdio: 'ignore' }), over = new Promise((r) => child.on('exit', r)); await until(() => existsSync(began)); what(); await over; };
  laptop(FREE); const id = add(job);
  await during(() => writeFileSync(join(HOME, 'paused'), '')); assert.equal(tries(id), 0); rmSync(join(HOME, 'paused'));
  await during(() => laptop({ dead: true })); assert.equal(tries(id), 1);
  laptop(FREE); runner(); assert.match(queue('show', id).stdout, /done, 1 of 1/);
});
test('with "also while I work" a run goes on beside the user, and a job that needs the laptop alone waits', async () => {
  writeFileSync(join(HOME, 'mode'), 'along'); laptop({ ...FREE, idle: 0.01, gpu: 6 });
  const single = add({ ...slow, title: 'Load', alone: true }), id = add(slow); runner();
  const { stdout } = queue('show', id); assert.match(stdout, /done, 1 of 1/); assert.match(stdout, /somebody touched the laptop meanwhile, by choice, in \d+ of \d+ looks/);
  assert.match(queue('show', single).stdout, /waiting, 0 of 1/);
  const other = add(slow), began = join(DIR, 'began'); rmSync(began, { force: true });
  const child = spawn(process.execPath, [join(HERE, 'runner.mjs'), HOME], { env, stdio: 'ignore' }), over = new Promise((r) => child.on('exit', r)); await until(() => existsSync(began)); laptop({ ...FREE, idle: 0.01, gpu: 80 }); await over;
  assert.match(queue('show', other).stdout, /waiting, 0 of 1/); assert.deepEqual(JSON.parse(readFileSync(join(HOME, 'results', other, 'result.json'), 'utf8')).tries ?? {}, {}); assert.equal(queue('cancel', other).status, 0);
  writeFileSync(join(HOME, 'running'), '999999999'); // (a runner that a power cut ended)
  rmSync(join(HOME, 'mode')); laptop(FREE); runner(); assert.match(queue('show', single).stdout, /done, 1 of 1/);
});
test('"off after this test" finishes the run beside the user, sends it, and starts nothing more', async () => {
  const began = join(DIR, 'began'), finish = join(HOME, 'finish'), paused = join(HOME, 'paused'); rmSync(began, { force: true }); laptop(FREE);
  const id = add({ ...slow, title: 'Finished', rounds: 2 }), child = spawn(process.execPath, [join(HERE, 'runner.mjs'), HOME], { env, stdio: 'ignore' }), over = new Promise((r) => child.on('exit', r));
  await until(() => existsSync(began)); writeFileSync(finish, ''); laptop({ ...FREE, idle: 0.01 }); await over;
  assert.match(queue('show', id).stdout, /waiting, 1 of 2 runs[^]*slow done/); assert.ok(existsSync(paused) && !existsSync(finish));
  laptop(FREE); runner(); assert.match(queue('show', id).stdout, /waiting, 1 of 2/);
  rmSync(paused); writeFileSync(finish, ''); runner(); assert.ok(existsSync(paused)); assert.match(queue('show', id).stdout, /waiting, 1 of 2/); // (pressed while nothing ran)
  rmSync(paused); runner(); assert.match(queue('show', id).stdout, /done, 2 of 2/);
});
test('a cancelled job is dropped; a build that nobody pushed is refused', () => {
  rmSync(join(DIR, 'began'), { force: true });
  laptop({ ...FREE, mains: false }); const id = add(slow); runner(); assert.equal(queue('cancel', id).status, 0);
  laptop(FREE); runner();
  assert.ok(!existsSync(join(DIR, 'began'))); assert.doesNotMatch(queue('list').stdout, new RegExp(id));
  writeFileSync(join(DIR, 'job.json'), JSON.stringify({ ...slow, builds: { new: commit('mine alone') } }));
  assert.match(queue('add', join(DIR, 'job.json')).stderr, /push it first/);
});
test('what a power cut or a stray program leaves behind doesn\'t stop the queue', async () => {
  laptop({ ...FREE, mains: false }); const id = add(timed), other = add({ ...slow, title: 'Hangs', steps: [{ at: 'new', run: ['scripts/hang.mjs'] }] }); runner();
  writeFileSync(join(HOME, 'results', id, 'result.json'), ''); writeFileSync(join(HOME, 'jobs/x.json.new'), '{'); writeFileSync(join(REPO, '.git/worktrees/tree/index.lock'), '');
  laptop(FREE); runner();
  assert.match(queue('show', id).stdout, /done, 2 of 2/);
  assert.match(queue('show', other).stdout, /done, 1 of 1 runs[^]*parent done/);
  process.kill(Number(readFileSync(join(DIR, 'child'), 'utf8')));
});
test('a job still runs when its branch was deleted while it waited', () => {
  spawnSync('git', ['config', 'uploadpack.allowAnySHA1InWant', 'true'], { cwd: REMOTE });
  const lone = commit('short-lived'); git('push', '-q', 'origin', 'HEAD:refs/heads/lone'); git('fetch', '-q'); const id = add({ ...slow, builds: { new: lone } });
  git('push', '-q', 'origin', ':lone'); git('fetch', '-q', '--prune'); git('reset', '-q', '--hard', NEW);
  const clone = join(DIR, 'clone'), other = join(DIR, 'queue-2'); spawnSync('git', ['clone', '-q', `file://${REMOTE}`, clone]); for (const [k, v] of [['user.name', 'T'], ['user.email', 't@example.com']]) spawnSync('git', ['config', k, v], { cwd: clone }); mkdirSync(other); writeFileSync(join(other, 'queue.json'), JSON.stringify({ repo: clone }));
  spawnSync(process.execPath, [join(HERE, 'runner.mjs'), other], { env, timeout: 60e3 });
  assert.match(queue('show', id).stdout, /done, 1 of 1/);
});
test('a runner that stays goes on with main\'s newer files once nothing waits', async () => {
  const clone = join(DIR, 'clone-3'), other = join(DIR, 'queue-3'), lock = join(other, 'running'); spawnSync('git', ['clone', '-q', REMOTE, clone]); for (const [k, v] of [['user.name', 'T'], ['user.email', 't@example.com']]) spawnSync('git', ['config', k, v], { cwd: clone });
  cpSync(HERE, join(other, 'runner'), { recursive: true }); writeFileSync(join(other, 'queue.json'), JSON.stringify({ repo: clone })); const mine = join(other, 'runner/runner.mjs'); writeFileSync(mine, `${readFileSync(mine, 'utf8')}// old\n`);
  laptop(FREE); const later = commit('later'); git('push', '-q', 'origin', 'HEAD:refs/heads/later'); git('reset', '-q', '--hard', NEW); git('fetch', '-q'); const id = add({ ...slow, builds: { new: later } });
  const child = spawn(process.execPath, [mine, other, '--wait'], { env: { ...env, LAPTOP_STAY: '1' }, stdio: 'ignore' });
  await new Promise((r) => child.on('exit', r)); await until(() => existsSync(lock) && readFileSync(lock, 'utf8') !== String(child.pid) && /^Nothing waits/.test(readFileSync(join(other, 'now.txt'), 'utf8')));
  assert.match(queue('show', id).stdout, /done, 1 of 1/); assert.doesNotMatch(readFileSync(mine, 'utf8'), /\/\/ old/);
  writeFileSync(join(other, 'paused'), ''); await until(() => !existsSync(lock));
});
test('a job that can\'t be got ready lets the others go first, and fails after three tries', () => {
  writeFileSync(join(REPO, 'game/scripts/build.mjs'), 'process.exit(1);'); const broken = commit('no build'); git('push', '-q', 'origin', 'HEAD:refs/heads/broken'); git('fetch', '-q'); git('reset', '-q', '--hard', NEW);
  const bad = add({ ...timed, builds: { old: broken, new: broken } }), good = add(slow); runner();
  assert.match(queue('show', good).stdout, /done, 1 of 1/); assert.match(queue('show', bad).stdout, /failed, 0 of 2 runs[^]*3 tries[^]*npm run build/);
});
test('a script that fails ends its job, with what it printed', () => {
  const id = add({ ...timed, rounds: 1, steps: [{ at: 'new', run: ['scripts/time.mjs', 'no-such-folder'] }] }); runner();
  assert.match(queue('show', id).stdout, /failed, 1 of 1 runs[^]*exit code 1[^]*no-such-folder/);
});
