// The repository's `laptop` branch, where jobs and results meet: jobs/<id>.json, results/<id>/result.json and its files.
// It is one commit, written anew at each change, as the clips branch is. Everything on it is public.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { staying } from './rules.mjs';

export const BRANCH = 'laptop';
const README = `# Tests for the laptop

Jobs that wait for the user's laptop, and what came of them. Everything here is public.
Change it only with \`node tools/laptop/queue.mjs\` (tools/laptop/README.md on main). The branch is one commit, written anew at each change: never merge it or build on it.
`;
const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' };
export const tryGit = (cwd, ...a) => spawnSync('git', a, { cwd, env, encoding: 'utf8', maxBuffer: 1e8, windowsHide: true, timeout: 5 * 60e3 });
export const git = (cwd, ...a) => { const r = tryGit(cwd, ...a); if (r.status !== 0) throw new Error(`git ${a[0]}: ${(r.stderr || r.error?.message || '').trim()}`); return r.stdout.trim(); };

export const originOf = (repo) => process.env.LAPTOP_REMOTE ?? git(repo, 'remote', 'get-url', 'origin');
/** The branch's commit now, '' when there is none yet. Throws without a connection. */
export const headOf = (repo) => git(repo, 'ls-remote', originOf(repo), `refs/heads/${BRANCH}`).split('\t')[0];

export const bytesIn = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).reduce((n, e) => n + statSync(join(e.parentPath, e.name)).size, 0);
export const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));
/** The ids in jobs/ (x.json) or results/ (a folder x); a file cut off while it was written isn't one. */
export const ids = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() || e.name.endsWith('.json')).map((e) => e.name.replace(/\.json$/, '')).sort() : []);
/** What a fetch in somebody's clone takes: every branch but the two that are written anew each time, which would only fill it. */
export const BRANCHES = ['+refs/heads/*:refs/remotes/origin/*', `^refs/heads/${BRANCH}`, '^refs/heads/clips'];

/** Checks the branch out into a folder that is gone afterwards, and gives it to `use`. With a message, what `use` changed is pushed; again on top if somebody else's change came in between. Returns the branch's commit that `use` saw or made. */
export function onBranch(repo, use, message) {
  const origin = originOf(repo), who = ['user.name', 'user.email'].map((k) => [k, tryGit(repo, 'config', k).stdout.trim()]).filter(([, v]) => v);
  for (let n = 0; n < 6; n++) {
    const dir = mkdtempSync(join(tmpdir(), 'laptop-queue-'));
    try {
      const was = headOf(repo);
      git(dir, 'init', '-q'); git(dir, 'config', 'core.autocrlf', 'false'); git(dir, 'remote', 'add', 'origin', origin);
      for (const [k, v] of who) git(dir, 'config', k, v);
      if (was) { git(dir, 'fetch', '-q', '--depth', '1', 'origin', was); git(dir, 'checkout', '-q', '--detach', was); }
      for (const d of ['jobs', 'results']) mkdirSync(join(dir, d), { recursive: true });
      use(dir);
      if (!message) return was;
      const old = ids(join(dir, 'results')).map((id) => ({ id, made: Date.parse(readJson(join(dir, 'results', id, 'result.json')).at), bytes: bytesIn(join(dir, 'results', id)) })), stay = new Set(staying(old));
      for (const { id } of old) if (!stay.has(id) && !existsSync(join(dir, 'jobs', `${id}.json`))) rmSync(join(dir, 'results', id), { recursive: true });
      writeFileSync(join(dir, 'README.md'), README);
      git(dir, 'add', '-A');
      if (was && !git(dir, 'status', '--porcelain')) return was;
      git(dir, 'checkout', '-q', '--orphan', 'new'); git(dir, 'commit', '-q', '-m', message);
      const r = tryGit(dir, 'push', '-q', `--force-with-lease=refs/heads/${BRANCH}:${was}`, 'origin', `HEAD:refs/heads/${BRANCH}`);
      if (r.status === 0) return git(dir, 'rev-parse', 'HEAD');
      if (!/stale info|rejected|fetch first|cannot lock/.test(r.stderr)) throw new Error(`git push: ${r.stderr.trim()}`);
    } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); }
  }
  throw new Error('the laptop branch keeps changing: try again');
}
