// "Play with a friend" (f in the servers tool): the player's own dev server, with the game master, and
// beside it a built copy for the friend, which downloads far less. Both come from one checkout, and the dev server is told
// the friend's address, so the invite link copied in the lobby is the one to send. why: code/2026-12-26-play-with-a-friend
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createSocket } from 'node:dgram';
import { cpSync, existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { FIRST_PORT, HOME, LANDS, formatBehind, killServer, readBuildState, readLogTail, readNetstat, readProcesses, runScript, startBuild, startServer } from './core.mjs';

/** The kinds that make up the pair: `host` is the player's dev server, `friend` the built copy. */
const PAIR = new Set(['host', 'friend']);
const isPrivate = (a) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a);
const UP_MS = 60_000;

/** This machine's address on the home network: the one its way out uses (nothing is sent), else the first private one. */
export async function homeAddress() {
  const out = await new Promise((done) => {
    const s = createSocket('udp4');
    const end = (a) => { try { s.close(); } catch { /* closed */ } done(a); };
    s.on('error', () => end(null));
    try { s.connect(53, '192.0.2.1', () => end(s.address().address)); } catch { end(null); }
  });
  if (out && isPrivate(out)) return out;
  return Object.values(networkInterfaces()).flat().find((a) => a.family === 'IPv4' && !a.internal && isPrivate(a.address))?.address ?? null;
}

/** Whether a worktree's game can point its invite link elsewhere (older ones can't). */
export function canInvite(path) {
  try { return readFileSync(join(path, 'game/packages/client/vite.config.ts'), 'utf8').includes('WIZARD_INVITE_AT'); } catch { return false; }
}

/**
 * What has to stop first: this worktree's own pair, and a dev server of it on the usual port (the page's settings and the
 * player's name are kept by address, so the pair's dev server takes that port). Servers of other worktrees are left alone.
 */
export const toStop = (rows, path) => rows.filter((r) => r.project && !r.deleted && r.worktreePath === path && (PAIR.has(r.kind) || (r.kind === 'dev' && r.ports.includes(FIRST_PORT.host))));

/** The first port from `first` that nothing listens on. */
export function freeFrom(first, listen) {
  const used = new Set(listen.map((l) => l.port));
  while (used.has(first)) first++;
  return first;
}

/**
 * The pairs that run, by worktree; `behind` says why the two may no longer be the same version, null when they are. The
 * player's own server works out its version when it starts, so a build made after that counts too.
 */
export function pairs(rows, worktrees) {
  const paths = [...new Set(rows.filter((r) => PAIR.has(r.kind) && !r.deleted).map((r) => r.worktreePath))];
  return paths.map((path) => {
    const mine = rows.filter((r) => r.worktreePath === path), w = worktrees.find((x) => x.path === path), state = formatBehind(w?.build);
    const host = mine.find((r) => r.kind === 'host') ?? null, friend = mine.find((r) => r.kind === 'friend') ?? null;
    const behind = state !== 'current' ? state : host && w.build.builtAt > Date.parse(host.created) ? 'built again since' : null;
    return { path, name: w?.name ?? '?', host, friend, behind };
  });
}

const FETCHED = join(HOME, 'fetched-lands.json');
const hash = (file) => { try { return createHash('sha1').update(readFileSync(file)).digest('hex'); } catch { return null; } };
const fetched = () => { try { return JSON.parse(readFileSync(FETCHED, 'utf8')); } catch { return {}; } };
const PUBLIC = 'https://magnevan.github.io/wizard-sim/';
const git = (path, ...args) => promisify(execFile)('git', args, { cwd: path, windowsHide: true });
/** The commit the public game was built from, or null when that can't be told. */
async function publicCommit() {
  try {
    const { commit } = await (await fetch(`${PUBLIC}build-info.json`, { cache: 'no-store', signal: AbortSignal.timeout(5000) })).json();
    return /^[0-9a-f]{40}$/.test(commit) ? commit : null;
  } catch { return null; }
}
/** Is that the same game as this checkout's commit? False for a commit this checkout doesn't know. */
const sameGame = (path, commit) => !commit ? Promise.resolve(false) : git(path, 'diff', '--quiet', commit, 'HEAD', '--', 'game', 'tools/kit').then(() => true, () => false);
/**
 * Whether to take the public game's lands. `have`: the checkout has some; `dealtHere`: they aren't ones this tool fetched;
 * `same`: the public game is this version; `old`: the ones here were made before the last change to what makes them, and the
 * public ones weren't. The public game moves on with every merge, so lands from another version don't replace the ones here,
 * unless those are old or missing. why: code/2026-12-29-old-lands-are-replaced
 */
export const takeLands = ({ have, dealtHere, same, old = false }) => !have || old || (!dealtHere && same);
/** What makes a land, from the repo's root. */
const MAKERS = ['tools/wilds', 'tools/kit/*.py', 'tools/kit/kit.json', 'game/scripts/deal-lands.mjs', 'game/scripts/land-looks.mjs', 'game/scripts/land-stops.mjs', 'game/packages/content/src/scene-room.mjs'];
/** Were lands dealt at `dealt` (ms) made before the generator last changed (`changed`: git's %ct in s, '' when it can't tell)? */
export const outOfDate = (dealt, changed) => Number(changed) * 1000 > dealt;
/** Has `commit` the change `change`? One this checkout doesn't know is newer than it, so yes. */
export const hasChange = (path, commit, change) => git(path, 'merge-base', '--is-ancestor', change, commit).then(() => true, (e) => e.code !== 1);
/** Are the lands here older than the last change to what makes them, and the public game's not? `made`: the commit of the public game they were fetched from, if they were. */
async function areOld(path, index, made, now) {
  try {
    const [change, at] = (await git(path, 'log', '-1', '--format=%H %ct', '--', ...MAKERS)).stdout.trim().split(' ');
    if (!change || !now || !await hasChange(path, now, change)) return false;
    return made ? !await hasChange(path, made, change) : outOfDate(statSync(index).mtimeMs, at);
  } catch { return false; }
}
/** Copies the lands here aside, in place of the last such copy of this checkout; `own`: ones dealt by hand, which can't be fetched again. */
function keepCopy(path, own) {
  const to = join(HOME, 'replaced-lands', createHash('sha1').update(path).digest('hex').slice(0, 8) + (own ? '' : '-fetched')), next = `${to}-new`;
  rmSync(next, { recursive: true, force: true });
  cpSync(join(path, LANDS), next, { recursive: true });
  rmSync(to, { recursive: true, force: true });
  renameSync(next, to);
  return to;
}

/** The public game's random lands into the checkout, so both copies have the same ones: the friend's has only what it was built with. Returns a warning, or null. */
export async function getLands(w) {
  if (!existsSync(join(w.path, 'game/scripts/deal-lands.mjs'))) return null;
  const index = join(w.path, LANDS, 'index.json'), have = hash(index), known = fetched(), now = await publicCommit(), same = await sameGame(w.path, now);
  const was = typeof known[w.path] === 'string' ? { hash: known[w.path] } : known[w.path] ?? {}, dealtHere = have !== was.hash;
  const old = !!have && await areOld(w.path, index, dealtHere ? null : was.made, now);
  if (!takeLands({ have: !!have, dealtHere, same, old })) return null;
  let kept = null;
  try { if (have) kept = keepCopy(w.path, dealtHere); } catch { return 'Ready, but the random lands here are old and could not be replaced (is the disk full, or a file open?), so they are used as they are.'; }
  const { code } = await runScript(w, 'lands', ['scripts/deal-lands.mjs', '--fetch']);
  if (code !== 0) {
    if (!have) return 'Ready, but no random lands could be fetched: pick a prepared road, not "A road nobody has walked".';
    // (it may have stopped halfway)
    try { if (hash(index) !== have) cpSync(kept, join(w.path, LANDS), { recursive: true }); } catch { return `Ready, but the random lands could not be fetched, and the ones that were here are in ${kept}: pick a prepared road.`; }
    return 'Ready, but the newest random lands could not be fetched, so the ones already here are used.';
  }
  if (kept && !dealtHere) rmSync(kept, { recursive: true, force: true });
  writeFileSync(FETCHED, JSON.stringify({ ...known, [w.path]: { hash: hash(index), made: now } }));
  return same ? null : 'Ready. The random lands may come from another version of the game: if one looks wrong, pick a prepared road.';
}

const answers = (url) => fetch(url, { signal: AbortSignal.timeout(3000) }).then((r) => r.ok, () => false);
async function up(url, server) {
  for (const t = Date.now(); Date.now() - t < UP_MS;) {
    if (server.exited()) break;
    if (await answers(url)) return;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`the server at ${url} did not come up: ${readLogTail(server.log, 1)[0] ?? 'no output'}`);
}

/**
 * Lands, build, both servers. `stop` are the rows from toStop, ended only once the build is done, so a failed build leaves
 * them running. `say` hears each step. Returns { lobby, friendAt, warning }; throws with a sentence for the user.
 */
export async function playWithFriend(w, stop, say) {
  const address = await homeAddress();
  if (!address) throw new Error('this computer is not on a home network, so a friend could not reach it.');
  say('1 of 3: getting the random lands...');
  const warning = await getLands(w);
  const build = await readBuildState(w.path);
  if (formatBehind(build) !== 'current' || build.dirty) {   // (made with uncommitted edits: they may have been taken back since)
    say('2 of 3: building your friend\'s copy. This takes a minute or two...');
    const { code, log } = await new Promise((done) => { startBuild(w, (c, l) => done({ code: c, log: l })); });
    if (code !== 0) throw new Error(`the build failed: ${readLogTail(log, 1)[0] ?? 'no output'}  Log: ${log}`);
  }
  say('3 of 3: starting both servers...');
  const procs = await readProcesses();   // (fresh, so a reused pid is never the one ended)
  for (const r of stop) { const res = killServer(r, procs); if (!res.ok) throw new Error(`could not stop the server on ${r.ports[0]}: ${res.error}`); }
  await new Promise((r) => setTimeout(r, 500));   // (Windows frees a port a moment after its process ends)
  const { listen } = await readNetstat();
  const friendPort = freeFrom(FIRST_PORT.friend, listen), hostPort = freeFrom(FIRST_PORT.host, listen);
  const friendAt = `http://${address}:${friendPort}/`, home = `http://localhost:${hostPort}/`;
  const started = [];
  const run = (...args) => { const s = startServer(w, ...args); started.push(s); return s; };
  try {
    await up(friendAt, run('friend', friendPort));
    await up(home, run('host', hostPort, { WIZARD_INVITE_AT: friendAt }));
  } catch (e) { for (const s of started) s.stop(); throw e; }   // (half a pair would only confuse)
  return { lobby: `${home}?join=new`, friendAt, warning };
}
