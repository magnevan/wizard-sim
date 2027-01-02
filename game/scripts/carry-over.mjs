// node scripts/carry-over.mjs [room ...]   does anything that one match leaves behind in the page change the next, or one beside it?
// Two friends' pages have played different things before they meet, so whatever the sim keeps outside a world's state (kept ways, marks,
// scratch) must never show. Each room is played by two scripted wizards who are set down all over it:
//   alone, then beside other matches and with every sixth tick gone back to, as rollback does: the state must be the same every tick;
//   on a page that has just played it with (nearly) every tunable number changed: the state must be as on the page without that. The
//   two pages take the rooms in opposite order, so that what one room leaves for another shows too.
// All rooms take about a minute and a half; it stops with an error if any differs. why: code/2027-01-02-quicker-steps
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const SELF = fileURLToPath(import.meta.url), GAME = join(dirname(SELF), '..'), TICKS = 900, N = 2, BACK = 6;

async function child(mode, rooms) {
  const server = await createServer({ root: GAME, logLevel: 'error', server: { middlewareMode: true, ws: false, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, appType: 'custom' });
  const sim = await server.ssrLoadModule('/packages/sim/src/index.ts'), ids = Object.keys(sim.ROOM_DIMS);
  const make = (room, seed) => sim.createWorld(seed, N, { room });
  const bots = () => { const b = Array.from({ length: N }, () => sim.newBotMemory()); return (w) => Array.from({ length: sim.MAX_SEATS }, (_, p) => (p < N ? { ...sim.botInput(w, p, b[p]) } : sim.NO_INPUT)); };
  /** Whole again each tick, and set down by another of the room's markers every two seconds, so that what stands about wakes. */
  const nudge = (w, t, off) => {
    for (let p = 0; p < N; p++) sim.devHeal(w, p);
    const marks = w.def.markers, m = marks[(Math.floor(t / 120) * 7 + off) % marks.length];
    if (t % 120 === 60 && m) for (let p = 0; p < N; p++) { w.bodies.x[p] = m.x + p * 1.5; w.bodies.y[p] = m.y + 1; }
    if (t === 300) try { sim.devStartWave(w, 6, 1); } catch { /* a room without waves */ }
  };
  for (const room of rooms.length ? rooms : ids) {
    await sim.loadRoom(room);
    const ins = [], hashes = [];
    const alone = () => { const w = make(room, 7), bot = bots(); for (let t = 0; t < TICKS; t++) { nudge(w, t, 0); ins[t] = bot(w); sim.step(w, ins[t]); hashes[t] = sim.hashWorld(w); } };
    if (mode === 'tuned') {
      for (const k of sim.tunables()) if (k.def) k.set(Math.min(k.max, Number.isInteger(k.def) && k.def >= 2 ? k.def + 1 : k.def * 1.3));
      alone(); sim.resetTuning();
    }
    alone();
    let wrong = '';
    if (mode === 'plain') {
      const other = ids[(ids.indexOf(room) + 7) % ids.length];
      await sim.loadRoom(other);
      const w = make(room, 7), b = make(room, 99), c = make(other, 3), botB = bots(), botC = bots();
      let snap;
      for (let t = 0; t < TICKS && !wrong; t++) {
        if (t % BACK === 0) snap = sim.snapshot(w);
        nudge(w, t, 0); sim.step(w, ins[t]);
        if (sim.hashWorld(w) !== hashes[t]) wrong = `beside other matches, from tick ${t}`;
        nudge(b, t, 3); sim.step(b, botB(b)); nudge(c, t, 5); sim.step(c, botC(c));
        if (t % BACK !== BACK - 1) continue;
        sim.restore(w, snap);
        for (let q = t - BACK + 1; q <= t && !wrong; q++) { nudge(w, q, 0); sim.step(w, ins[q]); if (sim.hashWorld(w) !== hashes[q]) wrong = `after going back, from tick ${q}`; }
      }
    }
    process.send({ room, mode, hashes, wrong });
  }
  await server.close();
}

async function main(rooms) {
  const got = {}, parts = Math.max(1, Math.min(4, availableParallelism()) >> 1);
  if (!rooms.length) rooms = [...(await import('node:fs')).readFileSync(join(GAME, 'packages/sim/src/rooms.gen.ts'), 'utf8').matchAll(/^ {2}'?([\w-]+)'?: \{/gm)].map((m) => m[1]);
  if (!rooms.length) throw new Error('found no rooms in rooms.gen.ts');
  const run = (mode, k) => new Promise((done, no) => {
    const mine = rooms.filter((_, q) => q % parts === k);
    if (mode === 'tuned') mine.reverse();
    if (!mine.length) return done();
    const p = spawn(process.execPath, [SELF, `--${mode}`, ...mine], { cwd: GAME, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    p.on('message', (m) => { (got[m.room] ??= {})[m.mode] = m; });
    p.on('exit', (code) => (code ? no(new Error(`the ${mode} run stopped with ${code}`)) : done()));
  });
  await Promise.all(['plain', 'tuned'].flatMap((mode) => Array.from({ length: parts }, (_, k) => run(mode, k))));
  let bad = 0;
  for (const room of rooms) {
    const { plain, tuned } = got[room], at = plain.hashes.findIndex((h, t) => h !== tuned.hashes[t]);
    const wrong = plain.wrong || (at >= 0 ? `after a match with other numbers, from tick ${at}` : '');
    if (wrong) { bad++; console.error(`${room}: not the same ${wrong}`); }
  }
  console.log(bad ? `${bad} of ${rooms.length} rooms differ` : `${rooms.length} rooms, the same every time`);
  process.exitCode = bad ? 1 : 0;
}

const mode = /^--(plain|tuned)$/.exec(process.argv[2] ?? '')?.[1];
await (mode ? child(mode, process.argv.slice(3)) : main(process.argv.slice(2)));
