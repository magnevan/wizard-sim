#!/usr/bin/env node
// Keeps the laptop's disk from filling: runs at every session start (SessionStart hook), beside prune-worktrees.mjs.
//
//   node tools/disk-tidy.mjs            warnings; old renders and temp profiles go in the background
//   node tools/disk-tidy.mjs --full     turn off the sparse checkout an older worktree was given (it left out the source
//                                       meshes, which are out of git since 2026-12-21)
//   node tools/disk-tidy.mjs --dry      say what would go, delete nothing
//
// What it does:
//   - New worktrees are no longer made sparse: the source meshes they left out are out of the git history.
//     why: code/2026-12-16-disk-budget, code/2026-12-21-source-meshes-out-of-history
//   - A worktree's copy of the main checkout's old .claude/worktree-leftovers (the app copies .claude in) is deleted.
//   - Files in game/shots older than SHOT_DAYS, in every checkout, are deleted (render output, gitignored).
//   - Headless Chrome profiles in Temp older than a day are deleted (ours and puppeteer's, left by killed runs).
//   - The `clips` branch (game/scripts/clips.mjs: up to 200 MB) and the `laptop` one (tools/laptop), written anew each time, are left out of this clone's fetches.
//   - It warns when C: has under WARN_GB free, and names dev servers running for over SERVER_HOURS.

import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readdirSync, renameSync, rmdirSync, rmSync, statfsSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SHOT_DAYS = 7;
const PROFILE_HOURS = 24;
const WARN_GB = 20;
const SERVER_HOURS = 2;

const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }).trim();
const tryGit = (cwd, ...a) => { try { return git(cwd, ...a); } catch { return null; } };

const here = dirname(fileURLToPath(import.meta.url));
const HERE = git(here, 'rev-parse', '--show-toplevel');
const gitDir = resolve(HERE, git(HERE, 'rev-parse', '--git-dir'));
const linked = gitDir !== resolve(HERE, git(HERE, 'rev-parse', '--git-common-dir'));
const FULL_MARK = join(gitDir, 'full-checkout');
const checkouts = git(HERE, 'worktree', 'list', '--porcelain').split('\n').filter((l) => l.startsWith('worktree ')).map((l) => l.slice(9));

if (args.includes('--background')) { background(); process.exit(0); }

// --- this worktree: slim or full ---
const sparse = tryGit(HERE, 'config', '--get', 'core.sparseCheckout') === 'true';
if (args.includes('--full')) {
  if (!linked) { console.log('the main checkout always has every file'); process.exit(0); }
  writeFileSync(FULL_MARK, 'source meshes wanted here (disk-tidy --full)\n');
  if (sparse) git(HERE, 'sparse-checkout', 'disable');
  console.log('this worktree has every file again');
  process.exit(0);
}
// --- the clips and laptop branches stay out of the clone ---
const FETCHED = ['--get-all', 'remote.origin.fetch'];
for (const b of ['clips', 'laptop']) if (tryGit(HERE, 'config', ...FETCHED)?.includes('refs/heads/*') && !tryGit(HERE, 'config', ...FETCHED).split('\n').includes(`^refs/heads/${b}`)) {
  if (DRY) console.log(`would leave the ${b} branch out of fetches`);
  else { tryGit(HERE, 'config', '--add', 'remote.origin.fetch', `^refs/heads/${b}`); tryGit(HERE, 'update-ref', '-d', `refs/remotes/origin/${b}`); }
}

// --- the app's copy of the old leftovers in this worktree ---
if (linked) for (const f of ['.claude/worktree-leftovers', '.claude/worktree-prune.log']) {
  const p = join(HERE, f);
  if (existsSync(p)) { if (DRY) console.log(`would delete ${f} (a copy of the main checkout's)`); else rmSync(p, { recursive: true, force: true }); }
}

// --- warnings ---
const free = (() => { try { const s = statfsSync(HERE); return (s.bavail * s.bsize) / 2 ** 30; } catch { return Infinity; } })();
if (free < WARN_GB) console.log(`disk: only ${free.toFixed(1)} GB free. Avoid long renders and new worktrees; see tools/disk-tidy.mjs`);
for (const s of staleServers()) console.log(`disk: a dev server has run ${s.hours.toFixed(0)} h (pid ${s.pid}): ${s.cmd}. Stop it if nobody uses it (memory grows the pagefile)`);

// --- the slow walks run on their own ---
if (DRY) background();
else spawn(process.execPath, [fileURLToPath(import.meta.url), '--background'], { detached: true, stdio: 'ignore', windowsHide: true }).unref();

function background() {
  const now = Date.now();
  let shots = 0, bytes = 0;
  for (const c of checkouts) {
    const dir = join(c, 'game', 'shots');
    if (!existsSync(dir)) continue;
    // game/shots is gitignored as a whole: nothing in it is tracked. Check anyway, in case that changes.
    if (tryGit(c, 'ls-files', 'game/shots')) continue;
    const walk = (d) => {
      let es; try { es = readdirSync(d, { withFileTypes: true }); } catch { return; }
      for (const e of es) {
        const p = join(d, e.name);
        if (e.isSymbolicLink()) continue;
        // A folder goes only once empty and old: a script makes its output folder before it waits for a render slot.
        if (e.isDirectory()) { walk(p); try { if (!DRY && (now - statSync(p).mtimeMs) / 86400e3 >= SHOT_DAYS) rmdirSync(p); } catch { /* not empty */ } continue; }
        let st; try { st = statSync(p); } catch { continue; }
        if ((now - st.mtimeMs) / 86400e3 < SHOT_DAYS) continue;
        shots++; bytes += st.size;
        if (!DRY) try { unlinkSync(p); } catch { /* in use */ }
      }
    };
    walk(dir);
  }
  let profiles = 0;
  const tmp = tmpdir();
  for (const name of readdirSync(tmp)) {
    if (!/^(wizard-sim-chrome-|puppeteer_dev_chrome_profile-)/.test(name)) continue;
    const p = join(tmp, name);
    try { if ((now - statSync(p).mtimeMs) / 3600e3 < PROFILE_HOURS) continue; } catch { continue; }
    // A profile Chrome still has open can't be renamed on Windows: leave it (the map editor's page lives for days).
    try { renameSync(p, `${p}-x`); renameSync(`${p}-x`, p); } catch { continue; }
    profiles++;
    if (!DRY) try { rmSync(p, { recursive: true, force: true }); } catch { /* in use */ }
  }
  if (DRY) console.log(`would delete ${shots} shot file(s) older than ${SHOT_DAYS} days (${(bytes / 2 ** 30).toFixed(2)} GB) and ${profiles} old Chrome profile(s)`);
}

/** Dev servers (vite, the game's preview, the map editor) running for over SERVER_HOURS. */
function staleServers() {
  if (process.platform !== 'win32') return [];
  let rows = [];
  try {
    const out = execFileSync('powershell', ['-NoProfile', '-Command',
      "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | ForEach-Object { '{0}|{1}|{2}' -f $_.ProcessId, $_.CreationDate.ToString('o'), $_.CommandLine }"],
    { encoding: 'utf8', windowsHide: true, timeout: 20000 });
    rows = out.split(/\r?\n/).filter(Boolean).map((l) => { const [pid, t, ...cmd] = l.split('|'); return { pid, hours: (Date.now() - Date.parse(t)) / 3600e3, cmd: cmd.join('|') }; });
  } catch { return []; }
  return rows.filter((r) => r.hours > SERVER_HOURS && /vite|serve\.mjs|preview|map-editor/i.test(r.cmd))
    .map((r) => ({ ...r, cmd: r.cmd.replace(/\s+/g, ' ').slice(-90) }));
}
