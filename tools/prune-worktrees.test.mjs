// Runs prune-worktrees.mjs --apply in a throwaway repo (never the real one): a merged worktree that
// contains another worktree must be kept, or the inner one is deleted with it (#26); a pruned worktree's ignored
// files go to <repo>-leftovers, its render output (game/shots) doesn't.
//   node tools/prune-worktrees.test.mjs
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
const tmp = mkdtempSync(join(tmpdir(), 'prune-test-'));
const repo = join(tmp, 'repo');
try {
  mkdirSync(repo);
  git(repo, 'init', '-q', '-b', 'main');
  writeFileSync(join(repo, '.gitignore'), 'game/shots/\n.reference/\n');
  git(repo, 'add', '.gitignore');
  git(repo, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'init');
  mkdirSync(join(repo, 'tools'));
  copyFileSync(join(dirname(fileURLToPath(import.meta.url)), 'prune-worktrees.mjs'), join(repo, 'tools', 'prune-worktrees.mjs'));
  const outer = join(repo, '.claude', 'worktrees', 'outer');
  const inner = join(outer, '.claude', 'worktrees', 'inner');
  const plain = join(repo, '.claude', 'worktrees', 'plain');
  git(repo, 'worktree', 'add', '-q', outer, '-b', 'outer');
  git(outer, 'worktree', 'add', '-q', inner, '-b', 'inner');
  git(inner, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'unmerged work');
  git(repo, 'worktree', 'add', '-q', plain, '-b', 'plain');
  for (const f of ['game/shots/a.png', '.reference/b.png']) { mkdirSync(dirname(join(plain, f)), { recursive: true }); writeFileSync(join(plain, f), 'x'); }

  const out = execFileSync(process.execPath, [join(repo, 'tools', 'prune-worktrees.mjs'), '--apply', '--min-age', '0'], { cwd: repo, encoding: 'utf8' });
  const fails = [];
  if (!existsSync(inner)) fails.push('nested worktree was deleted');
  if (!existsSync(outer)) fails.push('outer worktree (holding a nested one) was deleted');
  if (!/keep\s+outer\s+contains worktree inner/.test(out)) fails.push('outer not reported as kept for containing inner');
  if (existsSync(plain)) fails.push('control: plain merged worktree should have been pruned');
  const left = join(tmp, 'repo-leftovers', 'plain');
  if (!existsSync(join(left, '.reference', 'b.png'))) fails.push('ignored .reference file was not saved to leftovers');
  if (existsSync(join(left, 'game', 'shots'))) fails.push('render output (game/shots) was saved to leftovers');
  console.log(out);
  if (fails.length) { console.error('FAIL:\n- ' + fails.join('\n- ')); process.exitCode = 1; } else console.log('ok');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
