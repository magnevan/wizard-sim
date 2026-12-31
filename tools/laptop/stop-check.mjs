#!/usr/bin/env node
// Windows only, by hand after a change to panel.ps1 or watch.ps1: does Stop end a runner that hangs, and what its run left behind,
// and nothing else? It plays a hanging runner in a temporary folder; no game, no graphics card. About half a minute.
//   node tools/laptop/stop-check.mjs [--window]     --window: the window opens too, and Stop is pressed by you
//   node tools/laptop/stop-check.mjs --saver        on mains: does the screensaver come back when a runner is ended in the middle of a run?
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), dir = mkdtempSync(join(tmpdir(), 'laptop-stop-')), saver = process.argv.includes('--saver'), window = saver || process.argv.includes('--window'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ps = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File'], alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } }, sleeper = `setTimeout(() => {}, 300e3)`;
mkdirSync(join(dir, 'hangs'));
writeFileSync(join(dir, 'hangs/runner.mjs'), `import { spawn } from 'node:child_process'; import { writeFileSync } from 'node:fs'; import { join } from 'node:path'; import { pathToFileURL } from 'node:url';
const [dir, here, window, saver] = process.argv.slice(2), ps = ${JSON.stringify(ps)};
writeFileSync(join(dir, 'running'), String(process.pid)); writeFileSync(join(dir, 'now.txt'), 'Only a check of this window by Claude, over in half a minute. No test runs.'); if (saver === 'true') writeFileSync(join(dir, 'testing'), '');
if (window === 'true') (await import(pathToFileURL(join(here, 'open-panel.mjs')))).openPanel(here, dir);
spawn('powershell', [...ps, join(here, 'watch.ps1'), '-Root', String(process.pid), '-Folder', dir, '-Every', '2', '-Quiet', '0', ...(saver === 'true' ? ['-Hold'] : [])], { stdio: 'inherit', windowsHide: true });
const child = spawn(process.execPath, ['-e', ${JSON.stringify(sleeper)}], { stdio: 'ignore', windowsHide: true });
// one whose own parent ends at once, as a server that a run leaves behind
const between = spawn(process.execPath, ['-e', "const c = require('child_process').spawn(process.execPath, ['-e', '${sleeper}'], { detached: true, stdio: 'ignore', windowsHide: true }); console.log(c.pid); c.unref(); setTimeout(() => {}, 12e3)"], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
between.stdout.on('data', (d) => writeFileSync(join(dir, 'pids'), JSON.stringify([process.pid, child.pid, Number(d)])));
setTimeout(() => {}, 300e3);`);
const stranger = spawn(process.execPath, ['-e', sleeper], { stdio: 'ignore', windowsHide: true }), runner = spawn(process.execPath, [join(dir, 'hangs/runner.mjs'), dir, HERE, String(window), String(saver)], { stdio: 'inherit', windowsHide: true, detached: true });
try {
  await wait(20e3); // (the orphan's parent has ended by now, and a look has seen it both ways)
  if (saver) {
    const held = () => existsSync(join(dir, 'saver-held')), was = held() ? `yes, ${readFileSync(join(dir, 'saver-held'), 'utf8').trim() === '1' ? 'one was switched on' : 'none was switched on'}` : ''; runner.kill(); await wait(15e3); // (the watch or the window gives it back)
    console.log('held off:', was || 'no', '| still after the runner ended:', held(), was ? '' : '(is it on mains, and did the window open?)');
    process.exitCode = was && !held() ? 0 : 1; console.log(process.exitCode ? 'FAILED' : 'OK');
  }
  const pids = JSON.parse(readFileSync(join(dir, 'pids'), 'utf8'));
  console.log('before:', pids.map(alive).join(' '), '(runner, child, orphan)');
  if (window && !saver) { console.log('press Stop in the window (two minutes)'); for (let i = 0; i < 240 && alive(pids[0]); i++) await wait(500); await wait(3000); }
  else console.log(spawnSync('powershell', [...ps, join(HERE, 'panel.ps1'), '-Folder', dir, '-Stop'], { encoding: 'utf8', windowsHide: true }));
  if (!saver) {
  const ok = pids.every((p) => !alive(p)) && alive(stranger.pid) && existsSync(join(dir, 'paused')) && !existsSync(join(dir, 'running'));
  console.log('after:', pids.map(alive).join(' '), '| a stranger still runs:', alive(stranger.pid), '| paused:', existsSync(join(dir, 'paused')));
  console.log(ok ? 'OK' : 'FAILED'); process.exitCode = ok ? 0 : 1;
  }
} finally { stranger.kill(); runner.kill(); await wait(1000); try { rmSync(dir, { recursive: true, force: true }); } catch { console.log(`left: ${dir}`); } }
