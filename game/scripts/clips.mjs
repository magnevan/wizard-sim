// The clips page's clips (magnevan.github.io/wizard-sim/clips/), on the repository's `clips` branch: the one way to change them.
// Usage: npm run clips -- list | add <folder of make-recording.mjs --clip> | keep <id> | let-go <id> | remove <id>   [--message-file f]
//   A clip goes after 30 days, or earlier, the oldest first, once the branch is over 200 MB; keep stops both, let-go undoes it (clips-rules.mjs).
//   The branch is a single commit, written anew each time, so what is removed doesn't stay in its history. Everything on it is public.
// why: code/2026-12-30-recordings-are-replays
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DAYS, goes, MOST_MB, sorted } from './clips-rules.mjs';

const GAME = join(dirname(fileURLToPath(import.meta.url)), '..'), BRANCH = 'clips';
const args = process.argv.slice(2), mf = args.indexOf('--message-file'), more = mf < 0 ? '' : `\n\n${readFileSync(args.splice(mf, 2)[1], 'utf8').trim()}`, [what, which] = args;
if (!['list', 'add', 'keep', 'let-go', 'remove'].includes(what) || (what !== 'list' && !which)) { console.error('npm run clips -- list | add <folder> | keep <id> | let-go <id> | remove <id>'); process.exit(1); }

const run = (cwd, ...a) => spawnSync('git', a, { cwd, encoding: 'utf8', maxBuffer: 1e8 });
const git = (cwd, ...a) => { const r = run(cwd, ...a); if (r.status) throw new Error(`git ${a[0]}: ${r.stderr.trim()}`); return r.stdout.trim(); };
const origin = process.env.CLIPS_REMOTE ?? git(GAME, 'remote', 'get-url', 'origin'), who = ['user.name', 'user.email'].map((k) => [k, run(GAME, 'config', k).stdout.trim()]).filter(([, v]) => v);
const README = `# Clips

Fights from the game to play again, shown at https://magnevan.github.io/wizard-sim/clips/. Everything here is public.

Change it only with \`npm run clips\` (game/scripts/clips.mjs on main), which keeps these rules:

- Each clip has a topic. It goes after ${DAYS} days unless it is kept (\`npm run clips -- keep <id>\`).
- Over ${MOST_MB} MB, the oldest that aren't kept go first.
- The branch is one commit, written anew at each change. Never merge it or build on it.
`;

// (a huge one would push the others out)
if (what === 'add') {
  const mb = readdirSync(join(resolve(which), 'files')).reduce((n, f) => n + statSync(join(resolve(which), 'files', f)).size, 0) / 1e6;
  if (mb > MOST_MB / 2) throw new Error(`that is ${mb.toFixed(0)} MB, more than half of what the branch may hold: share fewer fights at once`);
}

/** The branch as it is now, changed and tidied. Returns false if somebody else changed it first. */
function change() {
  const dir = mkdtempSync(join(tmpdir(), 'clips-'));
  try {
    const was = git(GAME, 'ls-remote', origin, `refs/heads/${BRANCH}`).split('\t')[0];
    git(dir, 'init', '-q'); git(dir, 'remote', 'add', 'origin', origin);
    for (const [k, v] of who) git(dir, 'config', k, v);
    if (was) { git(dir, 'fetch', '-q', '--depth', '1', 'origin', was); git(dir, 'checkout', '-q', '--detach', was); }
    for (const d of ['clips', 'files']) mkdirSync(join(dir, d), { recursive: true });
    const path = (id) => join(dir, `clips/${id}.json`), read = () => readdirSync(join(dir, 'clips')).map((f) => ({ id: f.slice(0, -5), ...JSON.parse(readFileSync(join(dir, 'clips', f), 'utf8')) }));
    if (what === 'add') for (const d of ['clips', 'files']) cpSync(join(resolve(which), d), join(dir, d), { recursive: true });
    else if (what !== 'list') {
      if (!read().some((c) => c.id === which)) throw new Error(`no clip ${which}`);
      if (what === 'remove') rmSync(path(which));
      else { const { keep: _, ...c } = JSON.parse(readFileSync(path(which), 'utf8')); writeFileSync(path(which), JSON.stringify(what === 'keep' ? { ...c, keep: true } : c)); }
    }
    const { stay, gone, bytes } = sorted(read(), (h) => { const f = join(dir, 'files', h); if (!existsSync(f)) throw new Error(`file ${h} is missing`); return statSync(f).size; });
    if (what !== 'list') {
      for (const c of gone) rmSync(path(c.id));
      const used = new Set(stay.flatMap((c) => Object.values(c.files)));
      for (const f of readdirSync(join(dir, 'files'))) if (!used.has(f)) rmSync(join(dir, 'files', f));
      writeFileSync(join(dir, 'clips.json'), JSON.stringify(stay.map((c) => ({ id: c.id, title: c.title, topic: c.topic, made: c.made, commit: c.commit, sim: c.sim, fights: c.fights, goes: goes(c) }))));
      writeFileSync(join(dir, 'README.md'), README);
      git(dir, 'checkout', '-q', '--orphan', 'new'); git(dir, 'add', '-A');
      git(dir, 'commit', '-q', '-m', `Clips: ${what} ${what === 'add' ? readdirSync(join(resolve(which), 'clips')).map((f) => f.slice(0, -5)).join(', ') : which}${more}`);
      const r = run(dir, 'push', '-q', `--force-with-lease=refs/heads/${BRANCH}:${was}`, 'origin', `HEAD:refs/heads/${BRANCH}`);
      if (r.status) { if (/stale info|rejected|fetch first/.test(r.stderr)) return false; throw new Error(`git push: ${r.stderr.trim()}`); }
    }
    for (const c of stay) console.log(`${c.id}  ${c.topic}: ${c.title}  ${c.keep ? 'kept' : `until ${goes(c).slice(0, 10)}`}`);
    for (const c of gone) console.log(`${what === 'list' ? 'goes at the next change' : 'gone'}: ${c.id}`);
    console.log(`${stay.length} clips, ${(bytes / 1e6).toFixed(0)} of ${MOST_MB} MB`);
    return true;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
for (let n = 0; !change(); n++) if (n > 3) throw new Error('the branch keeps changing: try again');
