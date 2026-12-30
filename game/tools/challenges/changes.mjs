// The changes to the game that fights feel: the decision records with `fights:` in their head, each with when it reached main. For log.mjs
// and for the game's own build (packages/client/vite.config.ts), which shows them in the fights room.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { load } from '../../../tools/docs-check/decisions.mjs';

/** Before the first made fight. */
export const FROM = '2026-12-27';

/** When the commits of these builds were made, by commit: the ones git doesn't know are left out. `at`: the same for the build being made. */
export function builds(root, commits) {
  const when = (c) => { try { return new Date(execFileSync('git', ['show', '-s', '--format=%cI', c], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()).toISOString(); } catch { return null; } };
  const of = [...new Set(commits)].filter((c) => /^[0-9a-f]{7,40}(\+changes)?$/.test(c ?? '')).map((c) => [c, when(c.replace(/\+.*/, ''))]);
  return { at: when('HEAD'), of: Object.fromEntries(of.filter(([, at]) => at)) };
}

/** `at` is when the record's commit reached main, or, where git doesn't go back that far, the end of the record's day. */
export function changes(root) {
  const landed = new Map();
  let commit, at;
  try {
    // (a shallow clone's oldest commit seems to add every file, so what it adds has no known time)
    const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
    const cut = new Set(git('rev-parse', '--is-shallow-repository').trim() === 'true' ? git('log', '--max-parents=0', '--format=%H').split('\n') : []);
    for (const l of git('log', `--since=${FROM}`, '--no-renames', '--diff-filter=A', '--name-only', '--format=@%H %cI', '--', 'docs/decisions/design', 'docs/decisions/code').split('\n')) {
      if (l[0] === '@') { [commit, at] = l.slice(1).split(' '); at = new Date(at).toISOString(); } else if (l && !cut.has(commit) && !landed.has(l)) landed.set(l, { commit, at });
    }
  } catch { /* no git: the days are still told */ }
  return load(root).records.filter((r) => r.fights).map((r) => ({
    id: r.id, line: r['fights-line'] ?? r.title, tags: [r.fights].flat(), ...(landed.get(join('docs/decisions', `${r.id}.md`).replace(/\\/g, '/')) ?? { commit: null, at: `${r.date}T23:59:59.000Z` }),
  }));
}
