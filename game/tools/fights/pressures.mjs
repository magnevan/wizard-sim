/** What fights ask of you, and may feel like, from their films: node tools/fights/pressures.mjs <film.json or folder> ... [--json out.json]. README.md beside this file says what each column is. */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';

const args = process.argv.slice(2), j = args.indexOf('--json'), json = j < 0 ? null : resolve(args.splice(j, 2)[1]), paths = args.map((p) => resolve(p));
process.chdir(join(dirname(fileURLToPath(import.meta.url)), '../..')); mkdirSync('shots/tmp', { recursive: true });
const file = `shots/tmp/pressures-${process.pid}.mjs`, b = await rolldown({ input: 'tools/fights/measure.ts', platform: 'node', logLevel: 'silent' }); await b.write({ file, format: 'esm', codeSplitting: false });
let lib; try { lib = await import(pathToFileURL(resolve(file)).href); } finally { rmSync(file); }
const { aimOf, measure, PRESSURES } = lib;
const films = paths.flatMap((p) => { if (!existsSync(p)) throw new Error(`no ${p}`); return statSync(p).isDirectory() ? readdirSync(p).filter((q) => q.endsWith('.json') && q !== 'films.json').map((q) => join(p, q)) : [p]; });
// all tries of one fight by one player make a row
const rows = new Map();
for (const p of films) { const f = JSON.parse(readFileSync(p, 'utf8')), key = `${f.id}\t${f.who}`; if (!rows.has(key)) rows.set(key, []); rows.get(key).push({ ...measure(f, f.began ?? 0), won: f.over === 'won' }); }
const mean = (r, g) => r.reduce((a, q) => a + g(q), 0) / r.length, pct = (v) => `${Math.round(v * 100)}%`, bar = (v) => '▁▂▃▄▅▆▇█'[Math.max(0, Math.min(7, Math.round(v * 7)))];
const out = [], ordinal = (n) => (n ? `${n} stronger` : 'none stronger');
for (const [key, r] of [...rows].sort(([a], [b]) => a.localeCompare(b))) {
  const [id, who] = key.split('\t'), level = Object.fromEntries(PRESSURES.map((p) => [p, mean(r, (q) => q.level[p])])), first = r[0];
  out.push({ id, who, n: r.length, won: r.filter((q) => q.won).length, level, raw: Object.fromEntries(PRESSURES.map((p) => [p, mean(r, (q) => q.raw[p])])), ...Object.fromEntries(['secs', 'lost', 'held', 'burst', 'stuck', 'felled', 'swept', 'lowest', 'several', 'lulls', 'tail', 'mopping', 'early'].map((k) => [k, mean(r, (q) => q[k])])) });
  const o = out.at(-1);
  console.log(`\n${id}, ${who}: won ${o.won}/${o.n}, ${o.secs.toFixed(0)} s, ${o.lost.toFixed(2)} health bars lost (blows ${mean(r, (q) => q.by.blows).toFixed(2)}, shots ${mean(r, (q) => q.by.shots).toFixed(2)}, ground ${mean(r, (q) => q.by.ground).toFixed(2)}), ${pct(o.early)} of it in the first third`);
  console.log(`  pressures  ${PRESSURES.map((p) => `${p} ${level[p].toFixed(r.length > 1 ? 1 : 0)}`).join('  ')}`);
  const aim = aimOf(id);
  if (aim) console.log(`  meant      ${aim.feel.toLowerCase()}; ${[aim.most, aim.beside].filter(Boolean).map((p) => `${p} (${p in level ? `${ordinal(PRESSURES.filter((q) => level[q] > level[p]).length)}` : 'one film can’t show it'})`).join(', then ')}`);
  console.log(`  powerful   at best ${o.felled.toFixed(0)} down in 1.5 s, ${pct(o.swept)} of their health gone`);
  console.log(`  tested     lowest health ${pct(o.lowest)}     stretched  ${pct(o.several)} of the time two or more pressures at once, ${o.lulls.toFixed(1)} breathing spaces`);
  console.log(`  powerless  at worst ${o.burst.toFixed(2)} bars in 2 s, ${o.stuck.toFixed(1)} s with no way out, ${o.held.toFixed(1)} s held`);
  console.log(`  ending     ${o.tail.toFixed(0)} s after the last danger, ${o.mopping.toFixed(0)} s with a quarter or fewer left`);
  if (r.length === 1) console.log(`  health     ${first.line.map((q) => bar(q[0])).join('')}\n  pressures  ${first.line.map((q) => q[1] || '·').join('')}\n  enemies    ${first.line.map((q) => (q[2] > 9 ? '+' : q[2])).join('')}`);
}
if (json) writeFileSync(json, JSON.stringify(out));
