// The log of each made fight: its guess, ratings and notes, with the changes to the game that touch it in between.
// Usage: npm run fight-log -- [fight ids ...]     (without ids: every fight that has a rating or a note)
// A change is a decision record with `fights:` in its head; a note is a line of notes.json. How to write either: README.md beside this file
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { load } from '../../../tools/docs-check/decisions.mjs';
import { fightLog } from './fight-log.mjs';

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '../../..'), wanted = process.argv.slice(2);
const read = (f) => JSON.parse(readFileSync(join(here, f), 'utf8')), ratings = read('ratings.json'), notes = read('notes.json');
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }).trim();

// (a cloud clone holds the last commits only; there were no made fights before this day)
if (git('rev-parse', '--is-shallow-repository') === 'true') {
  try { git('fetch', '-q', '--shallow-since=2026-12-27', 'origin', 'main'); } catch { console.error("Couldn't fetch the history: some changes may be told as newer than they are."); }
}
const records = load(root).records.filter((r) => r.fights), landed = new Map();
let commit, at;
for (const l of git('log', '--no-renames', '--diff-filter=A', '--name-only', '--format=@%H %cI', '--', 'docs/decisions/design', 'docs/decisions/code').split('\n')) {
  if (l[0] === '@') { [commit, at] = l.slice(1).split(' '); at = new Date(at).toISOString(); } else if (l && !landed.has(l)) landed.set(l, { commit, at });
}
const changes = records.map((r) => ({ id: r.id, line: r['fights-line'] ?? r.title, tags: [r.fights].flat(), ...(landed.get(`docs/decisions/${r.id}.md`) ?? { commit: null, at: new Date().toISOString() }) }));

const known = new Map();
function has(build, c) {
  const b = build.replace(/\+.*/, ''), key = `${b} ${c.commit}`;
  if (!c.commit || !/^[0-9a-f]{7,40}$/.test(b)) return null;
  if (!known.has(key)) {
    let is = null;
    try { git('merge-base', '--is-ancestor', c.commit, b); is = true; } catch (err) { if (err.status === 1) is = false; }
    known.set(key, is);
  }
  return known.get(key);
}

const server = await createServer({ root: join(here, '../..'), logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const [sim, run] = await Promise.all(['/packages/sim/src/index.ts', '/packages/client/src/challenge-run.ts'].map((p) => server.ssrLoadModule(p)));
  for (const id of wanted) if (!sim.CHALLENGES.some((f) => f.id === id)) throw new Error(`no fight ${id}`);
  const told = new Set([...ratings.map((r) => r.id), ...notes.map((n) => n.fight)]);
  /** `shown`: the changes told so far. One of those that a build lacks (an old page, or a branch) is named; the rest stand further down. */
  const after = (since, shown) => {
    const without = since.filter((c) => shown.has(c)), n = since.length;
    return `${n ? `\n              ${n} change${n > 1 ? 's' : ''} since` : ''}${without.length ? `, and played without: ${without.map((c) => c.line).join('; ')}` : ''}`;
  };
  const quote = (s) => (s ? `\n              "${s.replace(/\n+/g, ' ')}"` : '');
  for (const f of sim.CHALLENGES.filter((x) => (wanted.length ? wanted.includes(x.id) : told.has(x.id)))) {
    console.log(`\n${f.name} (${f.id})`);
    const shown = new Set();
    for (const e of fightLog(f, run.roundOf(f), { ratings, notes, changes, has })) {
      const day = e.at.slice(0, 10);
      if (e.kind === 'made') console.log(`  ${day}  made by ${e.by}, guessed looks ${e.guess.looks}, hard ${e.guess.hard}, fun ${e.guess.fun}`);
      if (e.kind === 'change') { shown.add(e.change); console.log(`  ${day}  CHANGE  ${e.change.line}  (${e.change.id})`); }
      if (e.kind === 'rating') { const r = e.rating; console.log(`  ${day}  rated looks ${r.looks || '?'}, hard ${r.hard}, fun ${r.fun}. ${run.wentText(r)}${r.knew ? '; knew the guess' : ''}${r.cheats ? '; WITH CHEATS' : ''}${r.tuned ? `; ${r.tuned} knobs tuned` : ''}${r.setup === run.setupOf(f) ? '' : '; ITS LAYOUT HAS CHANGED SINCE'}  (${r.report}, build ${r.commit})${quote(r.words)}${after(e.since, shown)}`); }
      if (e.kind === 'note') console.log(`  ${day}  note by ${e.note.by}${quote(e.note.words)}${after(e.since, shown)}`);
    }
  }
} finally { await server.close(); }
