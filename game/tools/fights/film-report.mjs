/**
 * Films one fight of an F9 report, and scripted wizards in the very same spot: node tools/fights/film-report.mjs <report.json.gz>
 * <folder with its lands> <leg> <from s> <to s> <out folder> [pilot of tools/packs/bench.ts ...]. `person*8` lets it start in eight
 * slightly different moments and keeps the film in the middle by health lost. Run it in a checkout of the report's build (a
 * replay fits no other); tools/reports-inbox/README.md says how to get the files. Copy tools/fights and tools/packs there first.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
const game = join(dirname(fileURLToPath(import.meta.url)), '../..'), [file, lands, leg, from, to, out, ...ways] = process.argv.slice(2);
const { createServer } = await import(join(game, 'node_modules/vite/dist/node/index.js'));
const server = await createServer({ root: game, logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const load = (p) => server.ssrLoadModule(p), sim = await load('/packages/sim/src/index.ts'), { replayLeg } = await load('/packages/client/src/match-replay.ts'), { Camera } = await load('/tools/fights/film.ts'), { PILOTS, pilot, newMem, fell } = await load('/tools/packs/bench.ts');
sim.useLands(async (id) => { const p = join(lands, `${id}.json`); if (!existsSync(p)) throw new Error(`no land ${id} in ${lands}`); return (ground = JSON.parse(readFileSync(p, 'utf8')).room); });
let ground;
const log = JSON.parse(gunzipSync(readFileSync(file)).toString('utf8')).log.legs[Number(leg)], start = Math.round(from * 60), end = Math.round(to * 60), { KIND, MAX_SEATS } = sim;
const { legInputs } = await load('/packages/client/src/match-log.ts'), inputs = legInputs(log);
// first the fight as it was, to know who was in it: those who died, attacked, dealt or took harm
let cam;
const res = await replayLeg(log, (w) => { const t = w.clock[0]; if (t < start || t > end) return; if (!cam) { cam = new Camera(w); return; } const i = inputs(t - 1)[0]; cam.tick(w, [i.aimX, i.aimY]); }, end + 2);
console.log(`replayed: ${res.compared} hashes compared, ${res.wrong.length} wrong`);
const keep = (film) => { const inn = new Set([...film.dealt.map((q) => q[1]), ...film.hurt.map((q) => q[1]), ...film.shots.map((q) => q[2]), ...film.blows.map((q) => q[1])]); const list = film.units.filter((u) => u.died || inn.has(u.id)); return { ...film, units: list }; };
mkdirSync(out, { recursive: true });
const real = keep(cam.ground(res.world, [...ground.rock, ...ground.propRock])); writeFileSync(join(out, 'player.json'), JSON.stringify(real));
const sum = (list, k) => list.reduce((a, q) => a + q[k], 0), tell = (f) => `${f.units.length} foes ${f.secs.toFixed(0)} s ${f.casts.length} casts ${sum(f.hurt, 2).toFixed(0)} lost ${sum(f.healed, 1).toFixed(0)} healed${f.falls.length ? `, falls at ${f.falls.map((t) => t.toFixed(0))}` : ''}`;
for (const q of ways) {
  const [way, many = '1'] = q.split('*'), p = PILOTS[way], films = [];
  for (let k = 0; k < Number(many); k++) {
    const { world: w } = await replayLeg(log, () => {}, start + k * 20), b = w.bodies;
    // whoever comes near: groups that arrive later, as they did in the real fight, count too
    const mine = new Set(), meet = () => { for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < 32) mine.add(i); else if (b.kind[i] !== KIND.enemy || b.hp[i] <= 0) mine.delete(i); }; meet();
    const c = new Camera(w, (_w, i) => mine.has(i), !p.falls), mem = newMem(k % 2 ? -1 : 1); let t = 0;
    for (; t < 100 * 60; t++) {
      meet(); const foes = [...mine];
      if (!foes.length && t > 15 * 60) break;
      const i = foes.length ? pilot(w, p, foes, mem) : sim.NO_INPUT, was = b.hp[0]; sim.step(w, [i, ...Array.from({ length: log.seats - 1 }, () => sim.NO_INPUT)]);
      const down = p.falls && fell(w); if (down) b.hp[0] = 0; const lost = Math.max(0, was - b.hp[0]); if (!p.falls) b.hp[0] = b.maxHp[0]; c.tick(w, [i.aimX, i.aimY], lost);
      if (down) { if (!c.film.falls.length) c.film.falls.push(c.film.secs); break; }
    }
    films.push(keep(c.ground(w, [...ground.rock, ...ground.propRock]))); console.log(way, k, tell(films[k]));
  }
  films.sort((a, c) => sum(a.hurt, 2) - sum(c.hurt, 2)); writeFileSync(join(out, `${way}.json`), JSON.stringify(films[films.length >> 1]));
}
console.log('player', tell(real), real.casts.map((q) => `${q[0]} ${q[1]}`).join(', ')); await server.close();
