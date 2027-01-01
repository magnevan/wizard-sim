// Reads a report sent from the game (F9: packages/client/src/report.ts): prints it in words, plays its match again
// and says what happened tick by tick and where the replay parts from what the player's page had.
// Usage: npm run report -- <report.json.gz> [options]
//   --text             only the words, no replay
//   --at <tick>        also print every body (place, health, state) at the start of this tick
//   --leg <n>          which leg (match or room) to use for --at, --bench and --cut (which wants it said if there are several); the last by default (1 is the oldest)
//   --against <file>   another player's report of the same match: where the two pages first differ
//   --lands <folder>   where the report's random road lies as <id>.json; packages/client/public/lands by default, then the public game
//   --cut <from>-<to>=<out.json>  one fight of the leg (times as printed, 23:10-24:05, or ticks), for npm run recording
//   --bench <out.json> the leg as a bench, to watch it: npm run profile -- <out.json>
// The file may be the .json.gz, its base64 (as a Drive download gives it), or plain JSON.
// Replay on the commit the report names: a rule changed since plays out differently (it says when that is so).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
const file = args.find((a, i) => !a.startsWith('--') && !['--at', '--leg', '--against', '--bench', '--lands', '--cut'].includes(args[i - 1]));
if (!file) { console.error('usage: npm run report -- <report.json.gz> [--text] [--at tick] [--leg n] [--against other] [--bench out.json] [--cut from-to=out.json]'); process.exit(2); }

/** Reports come from strangers' machines: they are read as data, with a cap on what they unpack to. */
function load(path) {
  let b = readFileSync(path);
  const s = b.subarray(0, 64).toString('latin1').trim();
  if (b[0] !== 0x1f && !s.startsWith('{')) b = Buffer.from(b.toString('latin1'), 'base64');
  if (b[0] === 0x1f) b = gunzipSync(b, { maxOutputLength: 64 << 20 });
  const r = JSON.parse(b.toString('utf8'));
  if (r?.kind !== 'wizard-sim-report' || r.v !== 1) throw new Error(`${path} is not a report (v1)`);
  if (!/^([0-9a-f]{7,40}(\+changes)?|dev|unknown|test)$/.test(r.commit)) throw new Error(`${path}: its commit isn't one`); // it goes into a command below
  return r;
}
/** Prints text from a report: no control characters, which could drive the terminal. */
const say = (s) => console.log(String(s).replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '?'));

const here = dirname(fileURLToPath(import.meta.url));
const server = await createServer({ root: join(here, '..'), logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const mod = (p) => server.ssrLoadModule(p);
  const [sim, send, replay, log, msg] = await Promise.all(['/packages/sim/src/index.ts', '/packages/client/src/report-send.ts', '/packages/client/src/match-replay.ts', '/packages/client/src/match-log.ts', '/packages/client/src/net/peer-msg.ts'].map(mod));
  const r = load(file);
  say(send.reportText(r));
  if (!args.includes('--text') && r.log) await play(r);

  async function play(r) {
    const head = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
    const same = r.commit.startsWith(head) || head.startsWith(r.commit.replace(/\+.*/, ''));
    console.log('\n# Replay\n');
    if (!same) console.log(`This checkout is ${head}, the report's build ${r.commit}. If the replay goes wrong, use that commit:\n  git worktree add ../report-${r.commit.replace(/\+.*/, '')} ${r.commit.replace(/\+.*/, '')}\n`);
    if (r.commit.includes('+')) console.log('That build had uncommitted changes, so no commit matches it exactly.\n');
    if (!r.log.legs.length) console.log('Nothing was played before the report.');
    sim.useLands(landRoom);
    for (const leg of r.log.legs) if (r.rated) leg.checkpoint ??= r.rated.id; // (not every report's leg says which fight it is)
    const legs = r.log.legs, pick = Number(opt('--leg') ?? legs.length) - 1;
    if (opt('--cut')) { await cut(r, legs[pick], opt('--cut')); return; }
    for (const [i, leg] of legs.entries()) {
      say(`## Leg ${i + 1} of ${legs.length}: ${leg.room}${leg.match ? `, match ${leg.match}` : ''}, ticks ${leg.first} to ${leg.first + leg.ticks}`);
      let res;
      try { res = await replay.replayLeg(leg, happened(leg)); }
      catch (err) { say(`Can't be replayed here: ${err.message}\n`); continue; }
      console.log(res.wrong.length
        ? `Parts from the player's world at tick ${res.wrong.join(', ')} (${res.compared} hashes checked)${leg.keyframes.some((k) => k.edited) ? '; the Tools panel edited this one, so up to a second after each edit can differ' : ''}.\n`
        : `Same as the player's world throughout (${res.compared} hashes checked).\n`);
    }
    const leg = legs[pick];
    const at = opt('--at');
    if (at !== undefined && leg) await bodiesAt(leg, Number(at));
    if (opt('--against')) await against(leg, load(opt('--against')));
    if (opt('--bench') && leg) await bench(r, leg, opt('--bench'));
  }

  /** The room of a random road: they are in no build (scripts/deal-lands.mjs), and the public game drops its own when new ones are dealt. */
  async function landRoom(id) {
    const at = join(opt('--lands') ?? join(here, '../packages/client/public/lands'), `${id}.json`);
    if (existsSync(at)) return JSON.parse(readFileSync(at, 'utf8')).room;
    const got = await fetch(`https://magnevan.github.io/wizard-sim/lands/${id}.json`);
    if (!got.ok) throw new Error(`the road ${id} is gone from the public game; give its file with --lands`);
    return (await got.json()).room;
  }

  /** Prints what each step's events say, one line a tick. */
  function happened() {
    const name = Object.fromEntries(Object.entries(sim.EV).map(([k, v]) => [v, k]));
    const skip = new Set(['none', 'wallHit', 'bindingBack', 'chargeFull']);
    let down = [];
    return (w) => {
      const t = sim.tickOf(w) - 1, out = [];
      for (const e of w.events) {
        const ev = name[e.ev ?? 0];
        if (ev && !skip.has(ev)) out.push(`${ev}${e.who >= 0 ? ` ${who(w, e.who)}` : ''}`);
      }
      for (let s = 0; s < sim.MAX_SEATS; s++) {
        const d = w.bodies.downed[s];
        if (down[s] !== undefined && d !== down[s] && !d) out.push(`Player ${s + 1} up`);
        down[s] = d;
      }
      if (out.length) console.log(`${send.clock(t)}  (tick ${t})  ${out.join(', ')}`);
    };
  }
  function who(w, i) {
    if (i < sim.MAX_SEATS) return `Player ${i + 1}`;
    const a = sim.ARCHETYPES[w.bodies.arch[i]];
    return `${a && a.id !== 'none' ? a.id : 'body'} ${i}`;
  }

  async function bodiesAt(leg, tick) {
    const { world: w } = await replay.replayLeg(leg, undefined, tick);
    const b = w.bodies, hex = sim.hex(sim.hashWorld(w));
    console.log(`# Tick ${sim.tickOf(w)} (hash ${hex})\n`);
    for (let i = 0; i < b.kind.length; i++) if (b.kind[i]) {
      const st = ['burn', 'frozen', 'stun', 'wet', 'down', 'root'].filter((k) => b[k][i] > 0).map((k) => `${k} ${b[k][i]}`);
      console.log(`${who(w, i).padEnd(18)} at ${b.x[i].toFixed(2)}, ${b.y[i].toFixed(2)}  moving ${b.vx[i].toFixed(2)}, ${b.vy[i].toFixed(2)}  hp ${b.hp[i].toFixed(1)}/${b.maxHp[i]}${b.downed[i] ? '  DOWNED' : ''}  ${st.join(', ')}`);
    }
    console.log('');
  }

  async function against(leg, other) {
    console.log('# The two pages\n');
    const theirs = other.log?.legs.find((l) => l.match && l.match === leg?.match);
    if (!theirs) { say(`The other report (${other.id}) has no leg of match ${leg?.match ?? '(offline)'}.`); return; }
    if (r.sim !== other.sim) say(`Different builds: sim ${r.sim} and ${other.sim}.`);
    const from = Math.max(leg.first, theirs.first), to = Math.min(leg.first + leg.ticks, theirs.first + theirs.ticks);
    const a = log.legInputs(leg), b = log.legInputs(theirs);
    let t = from;
    while (t < to && JSON.stringify(a(t)) === JSON.stringify(b(t))) t++;
    console.log(t < to ? `Inputs first differ at tick ${t}: seat(s) ${a(t).flatMap((x, p) => (JSON.stringify(x) === JSON.stringify(b(t)[p]) ? [] : [p + 1])).join(', ')}.` : `Inputs are the same for ticks ${from} to ${to}.`);
    const h = new Map(theirs.hashes), both = leg.hashes.filter(([k]) => h.has(k)), bad = both.find(([k, v]) => h.get(k) !== v);
    console.log(bad ? `Worlds first differ at tick ${bad[0]} (checked once a second), so it began in the second before.` : `Worlds are the same at all ${both.length} ticks both checked.`);
  }

  async function cut(r, leg, said) {
    const [, from, to, out] = /^([\d:]+)-([\d:]+)=(.+)$/.exec(said) ?? [];
    if (!out || !leg) throw new Error('--cut takes <from>-<to>=<out.json>, such as 23:10-24:05=shots/fight.json');
    if (r.log.legs.length > 1 && !opt('--leg')) { say(`Which leg? --leg ${r.log.legs.map((l, i) => `${i + 1}: ${l.room}, ${send.clock(l.first)} to ${send.clock(l.first + l.ticks)}`).join('; ')}`); process.exitCode = 2; return; }
    const tick = (s) => (s.includes(':') ? Number(s.split(':')[0]) * 3600 + Number(s.split(':')[1]) * 60 : Number(s)), part = await replay.cutLeg(leg, tick(from), tick(to));
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify({ v: 1, legs: [part] }));
    console.log(`Wrote ${out}: ${(part.ticks / 60).toFixed(0)} s of ${leg.room}, the same as the player's world.`);
  }

  async function bench(r, leg, out) {
    const snap = async (k) => (await msg.unpackSnap(k.snap)).map((b) => Buffer.from(b).toString('base64'));
    const start = leg.keyframes[0], ins = log.legInputs(leg), buf = new Uint8Array(leg.ticks * leg.seats * sim.INPUT_BYTES), v = new DataView(buf.buffer);
    for (let t = 0; t < leg.ticks; t++) ins(leg.first + t).forEach((x, p) => sim.encodeInput(x, v, (t * leg.seats + p) * sim.INPUT_BYTES));
    const keyframes = await Promise.all(leg.keyframes.slice(1).map(async (k) => ({ tick: k.tick - leg.first, snapshot: await snap(k) })));
    writeFileSync(out, JSON.stringify({
      kind: 'wizard-sim-bench', v: 1, name: r.id, note: `from report ${r.id}`, room: leg.room, checkpoint: leg.checkpoint, players: leg.players, runes: leg.runes || undefined, sword: leg.sword || undefined,
      ticks: leg.ticks, tuning: leg.tunes.filter((t) => t.at <= leg.first).at(-1)?.map, made: r.made, build: `${r.commit} ${r.sim}`, snapshot: await snap(start),
      inputs: Buffer.from(buf).toString('base64'), seats: leg.seats, keyframes,
      hashes: leg.first % 60 === 0 && leg.hashes.every(([t], i) => t === leg.first + (i + 1) * 60) ? leg.hashes.map(([, h]) => h) : undefined,
    }));
    console.log(`Wrote ${out}: ${leg.ticks} ticks.${leg.tunes.some((t) => t.at > leg.first) ? ' The tuning changed during the leg; a bench keeps only the first.' : ''}`);
  }
} finally { await server.close(); }
