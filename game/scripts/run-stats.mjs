// The statistics of a run, from the reports sent while it was played (F9): plays them again and counts (client run-stats.ts).
// Usage: npm run run-stats -- <report.json.gz> [<a later report of the same run> ...] [--lands <folder>] [--out <stats.json>] [--room <id>]
//   --room: that land's match, when a report holds several.
//   A report holds the last 30 minutes, so a longer run needs the reports sent along the way, oldest first: each is
//   played up to where the next one starts.
// Replay on the commit the reports name (scripts/read-report.mjs says how): a rule changed since plays out differently.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { createServer } from 'vite';

const args = process.argv.slice(2), opt = (n) => { const i = args.indexOf(n); return i < 0 ? undefined : args[i + 1]; };
const files = args.filter((a, i) => !a.startsWith('--') && !['--lands', '--out', '--room'].includes(args[i - 1]));
if (!files.length) { console.error('usage: npm run run-stats -- <report.json.gz> [later reports] [--lands folder] [--out stats.json]'); process.exit(2); }
const here = dirname(fileURLToPath(import.meta.url));
/** Reports come from strangers' machines: they are read as data, with a cap on what they unpack to. */
function load(path) {
  const r = JSON.parse(gunzipSync(readFileSync(path), { maxOutputLength: 64 << 20 }).toString('utf8'));
  if (r?.kind !== 'wizard-sim-report' || r.v !== 1 || !r.log) throw new Error(`${path} is not a report (v1) with a match in it`);
  return r;
}
/** Text of a report, without what a terminal would obey. */
const plain = (s) => String(s).replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '?');
const server = await createServer({ root: join(here, '..'), logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const [sim, replay, stats] = await Promise.all(['/packages/sim/src/index.ts', '/packages/client/src/match-replay.ts', '/packages/client/src/run-stats.ts'].map((p) => server.ssrLoadModule(p)));
  sim.useLands(async (id) => {
    if (!/^[\w-]+$/.test(id)) throw new Error('the report names a land that is no land'); // (it goes into a path and an address)
    const at = join(opt('--lands') ?? join(here, '../packages/client/public/lands'), `${id}.json`);
    if (existsSync(at)) return JSON.parse(readFileSync(at, 'utf8')).room;
    const got = await fetch(`https://magnevan.github.io/wizard-sim/lands/${id}.json`);
    if (!got.ok) throw new Error(`the road ${id} is gone from the public game; give its file with --lands`);
    return (await got.json()).room;
  });
  const run = new stats.RunStats(), legs = [];
  for (const f of files) { // the leg asked for, or the last one, then whatever goes on from it
    const all = load(f).log.legs, was = legs.at(-1);
    const leg = was ? all.filter((l) => l.room === was.room && l.match === was.match && l.first >= was.first && l.first <= was.first + was.ticks && l.first + l.ticks > was.first + was.ticks).at(-1) : all.filter((l) => !opt('--room') || l.room === opt('--room')).at(-1);
    if (!leg) throw new Error(was ? `${f} doesn't follow on from the one before it` : `${f} has no leg in ${opt('--room')}`);
    legs.push(leg);
  }
  for (const [k, leg] of legs.entries()) {
    const next = legs[k + 1];
    const res = await replay.replayLeg(leg, (w) => run.after(w), next ? next.first : Infinity, run);
    console.log(`${files[k]}: ${res.compared} hashes compared, ${res.wrong.length ? `parts from the player's world at ${res.wrong.join(', ')}` : "the same as the player's world"}`);
  }
  const data = run.end();
  if (opt('--out')) writeFileSync(opt('--out'), JSON.stringify(data));
  print(data);

  function print(d) {
    const n = Math.round, time = (t) => `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}`;
    console.log(`\n${time(d.ticks)} played, ${time(d.fightTicks)} of it fighting; ${d.frozen} frozen, ${d.shattered} shattered; hits led back to their cast ${n((100 * d.matched) / Math.max(1, d.matched + d.guessed))} %`);
    for (const [i, s] of d.seats.entries()) {
      if (!s) continue;
      console.log(`\n# Wizard ${i + 1}: ${s.casts} casts, ${n(s.runes)} runes, ${n(s.damage)} damage (${n(s.crowd)} by casts that hit a crowd, ${n(s.big)} to big ones), ${s.kills} kills, ${n(s.taken)} taken, ${s.falls.length} falls, ${s.closeCalls} close calls (least ${n(s.least * 100)} %), ${n(s.walked)} u walked`);
      console.log(`  best hit ${n(s.bestHit)}, ${s.bestHitBy} on ${stats.foeName(s.bestHitOn)}; healed ${s.healed.map(n)} (others ${n(s.healedOthers)}); protection held ${s.heldFor.map(n)}; hurt by friends ${s.fromFriends.map(n)}, self ${n(s.fromSelf)}, ground ${n(s.fromWorld)}`);
      console.log(`  runes by element: ${s.elements.map((v, id) => (v ? `${sim.elementName(id)} ${n(v)}` : '')).filter(Boolean).join(', ')}`);
      console.log('  spell                          casts landed  runes damage  /rune kills best heal held');
      for (const r of Object.values(s.spells).sort((a, b) => b.casts - a.casts)) console.log(`  ${r.title.padEnd(30)}${[r.casts, r.landed, n(r.runes), n(r.damage), (r.damage / Math.max(1, r.runes)).toFixed(1), r.kills, r.bestKills, n(r.heal), n(r.held)].map((v) => String(v).padStart(6)).join('')}`);
      const by = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([a, v]) => `${stats.foeName(+a)} ${n(v)}`).join(', ');
      console.log(`  hurt by: ${by(s.takenBy)}\n  killed: ${by(s.killsBy)}\n  falls: ${s.falls.map((f) => `${time(f.tick)} ${stats.foeName(f.arch)} ${n(f.amount)}`).join('; ')}`);
    }
  }
} catch (err) { console.error(plain(err.message)); process.exitCode = 1; } finally { await server.close(); }
