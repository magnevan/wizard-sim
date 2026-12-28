// Scores the netcode on recorded matches: what a friend's page would have shown over a slow link, and how fast a tick runs.
// How it works, what the numbers mean and what they can't see: tools/net-score/README.md. Usage (from game/):
//   node scripts/net-score.mjs pack <report.json.gz> --lands <dir> --out <dir> [--tree <checkout>]    once per report, with a checkout of the report's build
//   node scripts/net-score.mjs score <pack or dir>... --lands <dir> [--tree <checkout>] [--builds <dir>] [--hands sent|headings] [--links a,b] [--window 60] [--every 1] [--quick old.json] [--jobs 4] [--json out.json]
//   node scripts/net-score.mjs compare <old.json> <new.json>    two of those --json files: the change, and how sure it is
//   node scripts/net-score.mjs speed <pack or dir>... --lands <dir> --old <checkout> --new <checkout> [--every 8] [--rounds 6] [--json out.json]
import { fork } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

const GAME = resolve(dirname(fileURLToPath(import.meta.url)), '..'), TOOL = join(GAME, 'tools/net-score');
const [cmd, ...args] = process.argv.slice(2);
const FLAGS = ['--lands', '--out', '--tree', '--hands', '--links', '--every', '--jobs', '--json', '--old', '--new', '--rounds', '--builds', '--window', '--quick'];
const opt = (name, or) => { const i = args.indexOf(name); return i < 0 ? or : args[i + 1]; };
const files = args.filter((a, i) => !a.startsWith('--') && !FLAGS.includes(args[i - 1]));

const readPack = (path) => JSON.parse(gunzipSync(readFileSync(path)).toString('utf8'));
const packsIn = (paths) => paths.flatMap((p) => (statSync(p).isDirectory() ? readdirSync(p).filter((f) => f.endsWith('.pack.gz')).sort().map((f) => join(p, f)) : [p]));

/** Bundles one of the tool's files with the game code of the checkout `tree`: as the game ships, and a changed copy can be judged without touching this one.
 * `rules`: a checkout to take the sim from instead. */
async function bundle(entry, tree, out, rules = tree) {
  const { build } = await import('vite');
  const game = (t) => (existsSync(join(t, 'game')) ? join(t, 'game') : t), rootOf = (pkg) => game(['sim', 'rules', 'content'].includes(pkg) ? rules : tree);
  const swap = {
    name: 'tree', enforce: 'pre',
    resolveId(id, from) {
      const own = /^@wizard-sim\/(\w+)$/.exec(id);
      if (own) return join(rootOf(own[1]), 'packages', own[1], 'src/index.ts');
      if (from && id.startsWith('.') && dirname(from) === TOOL) {
        const at = resolve(TOOL, id);
        if (at.startsWith(join(GAME, 'packages'))) { const inner = at.slice(GAME.length); return this.resolve(join(rootOf(inner.split(/[\\/]/)[2]), inner), undefined, { skipSelf: true }); }
      }
      return null;
    },
  };
  await build({
    configFile: false, root: GAME, logLevel: 'error', plugins: [swap], ssr: { noExternal: true },
    build: { ssr: join(TOOL, entry), outDir: out, emptyOutDir: true, minify: false, target: 'node22', rollupOptions: { output: { entryFileNames: 'main.mjs', chunkFileNames: '[name]-[hash].mjs' } } },
  });
  return import(pathToFileURL(join(out, 'main.mjs')).href);
}
/** The checkout of the build a recording is from (`--builds <dir>`/build-<commit>): only that build plays its worlds truly. Without it the tree's own rules have to do. */
const rulesFor = (commit, tree) => {
  const dir = opt('--builds'), at = dir && readdirSync(dir).find((d) => d.startsWith('build-') && commit.startsWith(d.slice(6)));
  if (dir && !at) console.log(`No build-${commit} in ${dir}: its worlds go by the rules of ${tree}`);
  return at ? join(dir, at) : tree;
};
const land = (dir) => async (id) => JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf8')).room;

async function pack() {
  const out = opt('--out'), report = JSON.parse(gunzipSync(readFileSync(files[0]), { maxOutputLength: 64 << 20 }).toString('utf8'));
  if (!out) throw new Error('--out <dir>: outside the repository, a recording is somebody\'s own play');
  mkdirSync(out, { recursive: true });
  const tmp = mkdtempSync(join(tmpdir(), 'net-score-'));
  try {
    const m = await bundle('pack.ts', opt('--tree', GAME), tmp);
    m.useLands(land(opt('--lands', join(GAME, 'packages/client/public/lands'))));
    for (const [i, leg] of report.log.legs.entries()) {
      const name = `${report.id}-${i + 1}-${leg.room}`, r = await m.packLeg(leg, name);
      const ticks = r.pack.stretches.reduce((a, s) => a + s.to - s.from, 0);
      console.log(`${name}: ${r.pack.minutes.toFixed(1)} min, ${(ticks / 3600).toFixed(1)} of them busy, in ${r.pack.stretches.length} stretches; ${r.wrong.length} of ${r.compared} hashes differ from the player's, ${r.left} stretches left out`);
      if (r.pack.stretches.length) writeFileSync(join(out, `${name}.pack.gz`), gzipSync(JSON.stringify({ ...r.pack, commit: report.commit })));
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

/** Runs `count` jobs in child processes of this script, `at once` at a time: each gets its message, and answers with one. */
async function inChildren(messages, atOnce) {
  const out = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(atOnce, messages.length) }, async () => {
    while (next < messages.length) {
      const i = next++;
      out[i] = await new Promise((ok, no) => {
        const child = fork(fileURLToPath(import.meta.url), ['child'], { execArgv: [] });
        child.on('message', (m) => ok(m)); child.on('error', no); child.on('exit', (code) => no(new Error(`a job ended with code ${code}`)));
        child.send(messages[i]);
      });
    }
  }));
  return out;
}
/** Every `every`th stretch of the packs, the same ones each time: [file, index]. */
function pick(every) {
  const all = packsIn(files).flatMap((f) => readPack(f).stretches.map((_, i) => [f, i]));
  return all.filter((_, k) => k % every === 0);
}
/** For a quick look: of the stretches scored in `file` (an old version's --json), the fifth in which a friend's page was corrected the most. */
function telling(file) {
  const { by, total } = JSON.parse(readFileSync(file, 'utf8')), counts = ['friendMoved', 'othersMoved', 'hitsUndone', 'damageUndone'];
  const much = (at) => Object.entries(by[at]).reduce((a, [link, c]) => a + counts.reduce((b, n) => b + c[n] / (total[link].count[n] || 1), 0), 0);
  const top = new Set(Object.keys(by).map((at) => [at, much(at)]).sort((a, b) => b[1] - a[1]).slice(0, Math.ceil(Object.keys(by).length / 5)).map(([at]) => at));
  const work = packsIn(files).flatMap((f) => { const p = readPack(f); return p.stretches.flatMap((x, i) => (top.has(`${p.name} ${x.tick}`) ? [[f, i]] : [])); });
  if (work.length < top.size) throw new Error(`${file} was scored on other packs: ${top.size - work.length} of its ${top.size} most telling stretches aren't in these`);
  return work;
}
const lands = () => resolve(opt('--lands', join(GAME, 'packages/client/public/lands')));
const per = (n, minutes, digits = 1) => (n / minutes).toFixed(digits);

async function score() {
  const tree = resolve(opt('--tree', GAME)), hands = opt('--hands', 'sent'), jobs = Number(opt('--jobs', availableParallelism())), tmp = mkdtempSync(join(tmpdir(), 'net-score-'));
  const names = opt('--links'), work = opt('--quick') ? telling(opt('--quick')) : pick(Number(opt('--every', 1)));
  try {
    const made = new Map(), of = new Map(packsIn(files).map((f) => [f, rulesFor(readPack(f).commit, tree)]));
    for (const rules of new Set(of.values())) { const at = join(tmp, `${made.size}`); made.set(rules, { at: join(at, 'main.mjs'), m: await bundle('score.ts', tree, at, rules) }); }
    const m = [...made.values()][0].m, links = names ? names.split(',') : m.LINK_NAMES, parts = [];
    for (const [rules, { at }] of made) {
      const mine = work.filter(([f]) => of.get(f) === rules), n = Math.ceil(mine.length / Math.max(4, Math.ceil(work.length / jobs / 3)));
      for (let j = 0; j < n; j++) parts.push({ do: 'score', at, lands: lands(), part: mine.filter((_, k) => k % n === j), links, hands, window: Number(opt('--window', 60)) });
    }
    const got = (await inChildren(parts, jobs)).flat();
    const total = {};
    for (const r of got.flatMap((g) => g.results)) {
      const t = (total[r.link] ??= { count: m.none(), checked: 0, wrongWorlds: 0, unfinished: 0 });
      m.addTo(t.count, r.count); t.checked += r.checked; t.wrongWorlds += r.wrongWorlds; t.unfinished += r.unfinished;
    }
    const differ = [...new Set(got.flatMap((g) => g.differ))];
    const rows = {};
    for (const [link, t] of Object.entries(total)) rows[link] = table(t);
    console.log(`${got.length} stretches, inputs ${hands}, ${tree}`);
    if (differ.length) console.log(`State that isn't the recording's build's: ${differ.join(', ')}`);
    console.table(rows);
    const bad = Object.entries(total).filter(([, t]) => t.wrongWorlds || t.unfinished);
    for (const [link, t] of bad) console.log(`REFUSED over ${link}: ${t.wrongWorlds} of ${t.checked} settled worlds differ from the match, ${t.unfinished} stretches never settled`);
    if (!bad.length) console.log(`Every settled world is the match's own (${Object.values(total).reduce((a, t) => a + t.checked, 0)} compared).`);
    if (opt('--json')) writeFileSync(opt('--json'), JSON.stringify({ tree, hands, stretches: got.length, differ, total, by: Object.fromEntries(got.map((g) => [g.at, Object.fromEntries(g.results.map((r) => [r.link, r.count]))])) }));
    if (bad.length) process.exitCode = 1;
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
/** The counts of one link, a minute of play. */
function table({ count: c }) {
  const min = c.ticks / 3600, frames = Object.entries(c.frames).map(([n, v]) => [Number(n), v]), all = frames.reduce((a, [, v]) => a + v, 0);
  const over = (k) => `${((100 * frames.reduce((a, [n, v]) => a + (n > k ? v : 0), 0)) / all).toFixed(1)}%`;
  return {
    'friend moved, u': per(c.friendMoved, min), 'friend jumps': per(c.friendJumps, min), 'others moved, u': per(c.othersMoved, min), 'others jumps': per(c.othersJumps, min),
    'moves seen': per(c.friendSeen + c.othersSeen, min), 'hits undone': `${per(c.hitsUndone, min)} of ${per(c.hits, min, 0)}`, 'damage undone': `${per(c.damageUndone, min)} of ${per(c.damage, min, 0)}`, 'deaths undone': `${per(c.deathsUndone, min, 2)} of ${per(c.deaths, min)}`,
    'replayed ticks': per(c.again, min, 0), 'elsewhere': per(c.againAway, min, 0), 'most in a frame': Math.max(...frames.map(([n]) => n)), 'frames over 3': over(3), 'frames over 10': over(10),
    'shown after, frames': c.rewinds ? (c.shownAfter / c.rewinds).toFixed(1) : '-', 'frozen, s': per(c.frozen / 60, min, 2), 'wrong guesses': `${((100 * c.wrong) / Math.max(1, c.guesses)).toFixed(0)}%`,
  };
}

const RATES = {
  'friend moved': (c) => c.friendMoved, 'others moved': (c) => c.othersMoved, 'moves seen': (c) => c.friendSeen + c.othersSeen, jumps: (c) => c.friendJumps + c.othersJumps,
  'damage undone': (c) => c.damageUndone, 'hits undone': (c) => c.hitsUndone, 'deaths undone': (c) => c.deathsUndone, 'replayed ticks': (c) => c.again, frozen: (c) => c.frozen, 'wrong guesses': (c) => c.wrong,
};
/** Two scores (--json files) of the same stretches: the change of each count, and between what bounds it lies when the stretches are drawn again at random (19 times out of 20). */
function compare() {
  const read = files.map((f) => JSON.parse(readFileSync(f, 'utf8')));
  if (read.some((r) => Object.values(r.total).some((t) => t.wrongWorlds || t.unfinished))) { console.error('REFUSED: one of these scores was refused'); process.exitCode = 1; return; }
  const [a, b] = read.map((r) => r.by), at = Object.keys(a).filter((k) => b[k]);
  if (!at.length) { console.error('REFUSED: the two scores have no stretch in common'); process.exitCode = 1; return; }
  if (read[0].hands !== read[1].hands) console.log(`Old with inputs ${read[0].hands}, new with inputs ${read[1].hands}.`);
  if (at.length !== Object.keys(a).length || at.length !== Object.keys(b).length) console.log(`Only the ${at.length} stretches both have are compared.`);
  let seed = 1;
  const luck = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) / 2 ** 24; };
  const rows = {};
  for (const link of Object.keys(a[at[0]]).filter((l) => b[at[0]][l])) for (const [name, of] of Object.entries(RATES)) {
    const x = at.map((k) => of(a[k][link])), y = at.map((k) => of(b[k][link])), sum = (v) => v.reduce((p, q) => p + q, 0);
    if (!sum(x)) { if (sum(y)) (rows[name] ??= {})[link] = `none, now ${sum(y).toFixed(1)} in all`; continue; }
    const drawn = Array.from({ length: 2000 }, () => { let p = 0, q = 0; for (let i = 0; i < at.length; i++) { const k = Math.floor(luck() * at.length); p += x[k]; q += y[k]; } return p ? 100 * (q / p - 1) : 0; }).sort((p, q) => p - q);
    (rows[name] ??= {})[link] = `${(100 * (sum(y) / sum(x) - 1)).toFixed(0)}% (${drawn[50].toFixed(0)} to ${drawn[1949].toFixed(0)})`;
  }
  console.table(rows);
}

async function speed() {
  const tmp = mkdtempSync(join(tmpdir(), 'net-score-')), rounds = Number(opt('--rounds', 6)), work = pick(Number(opt('--every', 8)));
  try {
    const trees = { old: resolve(opt('--old', GAME)), new: resolve(opt('--new', opt('--old', GAME))) };
    await bundle('score.ts', trees.old, join(tmp, 'old')); await bundle('score.ts', trees.new, join(tmp, 'new'));
    // A process of its own for every round, and which version loads and runs first takes turns: the compiler treats two copies of the same code unalike.
    const got = await inChildren(Array.from({ length: rounds }, (_, r) => ({ do: 'speed', at: ['old', 'new'].map((v) => join(tmp, v, 'main.mjs')), lands: lands(), part: work, flip: r % 2 === 1 })), Number(opt('--jobs', 1)));
    if (!got[0].ticks && !got[0].differ) throw new Error('none of these stretches can be played by these rules');
    if (rounds < 3) console.log('Too few rounds to know the noise.');
    const differ = got.reduce((a, g) => a + g.differ, 0), out = { trees, rounds, stretches: work.length, ticks: got[0].ticks, differ };
    for (const what of ['step', 'page']) {
      const by = got.map((g) => 100 * (g.new[what] / g.old[what] - 1)), mean = by.reduce((a, b) => a + b, 0) / rounds;
      const noise = (2 * Math.sqrt(by.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, rounds - 1))) / Math.sqrt(rounds);
      out[what] = { change: mean, noise, rounds: by, msPerTick: { old: got.reduce((a, g) => a + g.old[what], 0) / rounds / got[0].ticks, new: got.reduce((a, g) => a + g.new[what], 0) / rounds / got[0].ticks } };
      console.log(`${what === 'step' ? 'One tick of the rules' : 'A friend\'s page, 200 ms link'}: ${mean >= 0 ? '+' : ''}${mean.toFixed(1)}% time, give or take ${noise.toFixed(1)} (${out[what].msPerTick.old.toFixed(3)} to ${out[what].msPerTick.new.toFixed(3)} ms a tick on this machine)`);
    }
    console.log(differ ? `REFUSED: ${differ} stretches end in another world, or a page of theirs does` : `Worlds identical in all ${work.length - got[0].unplayed} stretches (${got[0].unplayed} from older builds can't be played by these rules).`);
    if (opt('--json')) writeFileSync(opt('--json'), JSON.stringify(out, null, 1));
    if (differ) process.exitCode = 1;
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

/** A job in a process of its own. */
async function child() {
  const msg = await new Promise((ok) => process.once('message', ok)), packs = new Map();
  const stretch = ([f, i]) => { if (!packs.has(f)) packs.set(f, readPack(f)); return [packs.get(f), packs.get(f).stretches[i], i]; };
  let out;
  if (msg.do === 'score') {
    const m = await import(pathToFileURL(msg.at).href);
    m.useLands(land(msg.lands));
    out = [];
    for (const x of msg.part) { const [p, s, i] = stretch(x); out.push({ at: `${p.name} ${s.tick}`, ...(await m.scoreStretch(p, s, msg.links, msg.hands, i + 1, msg.window)) }); }
  } else {
    const at = msg.flip ? [msg.at[1], msg.at[0]] : msg.at, got = [];
    for (const f of at) { const m = await import(pathToFileURL(f).href); m.useLands(land(msg.lands)); got.push({ m, step: 0, page: 0 }); }
    let ticks = 0, differ = 0, unplayed = 0;
    for (let pass = 0; pass < 2; pass++) for (const [k, x] of msg.part.entries()) { // (the first pass warms the compiler up)
      const [p, s] = stretch(x), order = (k + pass) % 2 ? [1, 0] : [0, 1], hashes = [];
      const times = [];
      // (a world of an older build that these rules can't go on from is left out, if both versions agree that they can't)
      for (const v of order) { try { times[v] = await got[v].m.timeStretch(p, s); } catch { times[v] = null; } hashes.push(times[v]?.hash); }
      if (!pass) continue;
      if (times.some((t) => !t)) { if (times.some((t) => t)) differ++; else unplayed++; continue; }
      for (const v of order) { got[v].step += times[v].step; got[v].page += times[v].page; }
      ticks += times[0].ticks;
      if (hashes[0] !== hashes[1] || !times[0].right || !times[1].right) differ++;
    }
    const [a, b] = msg.flip ? [got[1], got[0]] : got;
    out = { ticks, differ, unplayed, old: { step: a.step, page: a.page }, new: { step: b.step, page: b.page } };
  }
  process.send(out, () => process.exit(0));
}

const RUN = { pack, score, compare, speed, child };
if (!RUN[cmd] || (cmd !== 'child' && !files.length)) { console.error(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n')); process.exit(2); }
await RUN[cmd]();
