// The library's moving plans: picks a typical try of each fight below out of the bench's films and packs it small into films.json.
// Usage: node tools/pieces/films.mjs <folder of films, from run.mjs --film> <rows, from run.mjs --out> [the same two of a run with --ways blocks]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const here = dirname(fileURLToPath(import.meta.url)), [dir, rowsFile, heldDir, heldRows] = process.argv.slice(2);
/** Ground, company, and `blocks` for a wizard told to stand in the gap. */
const SHOWN = [['gap3', 'mixed', 'blocks'], ['open', 'mixed'], ['open', 'goblins'], ['gap3', 'mixed'], ['gap3', 'goblins'], ['gap3', 'archers'], ['flanked', 'mixed'], ['flanked', 'brutes'], ['door', 'brutes'], ['door', 'menders'], ['doors', 'brutes'], ['doors', 'knights'], ['shut', 'brutes'], ['shut', 'goblins'],
  ['pillars', 'archers'], ['pillars', 'knights'], ['corridor', 'archers'], ['corridor', 'brutes'], ['ends', 'knights'], ['ends', 'archers'], ['refuge', 'mixed'], ['cover', 'archers'], ['cover', 'brutes']];
const HZ = 5, SECS = 45, MID = [-74, -51];
const load = async (f) => { const r = await rolldown({ input: f, logLevel: 'silent' }), { output } = await r.generate({ format: 'esm', codeSplitting: false }); return import('data:text/javascript;base64,' + Buffer.from(output[0].code).toString('base64')); };
const { COMPANIES } = await load(join(here, 'companies.ts')), read = (f) => readFileSync(f, 'utf8').trim().split('\n').filter((l) => l.endsWith('}')).map((l) => JSON.parse(l)), free = read(rowsFile), held = heldRows ? read(heldRows) : [];
/** Two characters for a place on one axis, 0.015 u apart, within 63 u of the middle. */
const pack = (v) => { const n = Math.max(0, Math.min(8463, Math.round((v + 63) / 0.015))); const c = (k) => String.fromCharCode(k + 35 + (k + 35 >= 92 ? 1 : 0)); return c(Math.floor(n / 92)) + c(n % 92); };
const out = {};
for (const [layout, company, way = 'free'] of SHOWN) {
  const of = (way === 'free' ? free : held).filter((r) => r.layout === layout && r.company === company), from = way === 'free' ? dir : heldDir; if (!of.length) { console.log('no tries:', layout, company, way); continue; }
  const mean = of.reduce((a, r) => a + r.lost, 0) / of.length, won = of.filter((r) => r.over === 'won').length * 2 >= of.length, files = new Set(readdirSync(from));
  // near the mean, short enough to be seen whole, and ending as most do
  const row = of.filter((r) => files.has(`${layout}-${company}-${way}-${r.seed}.json`)).sort((a, b) => score(a) - score(b))[0];
  function score(r) { return Math.abs(r.lost - mean) + Math.max(0, r.secs - SECS) * 0.02 + (r.secs < 8 ? 0.5 : 0) + ((r.over === 'won') === won ? 0 : 1) + (way === 'blocks' ? 3 * (1 - r.held) : 0); }
  const F = JSON.parse(readFileSync(join(from, `${layout}-${company}-${way}-${row.seed}.json`), 'utf8')), end = Math.min(SECS, F.secs), who = COMPANIES[company].who;
  if (F.units.length !== who.length) console.log(layout, company, 'has', F.units.length, 'units for', who.length);
  const track = (at) => { let s = ''; for (let t = at[0][0]; t <= end + 1e-6; t += 1 / HZ) { const k = Math.round((t - at[0][0]) * 10); if (k >= at.length) break; s += pack(at[k][1] - MID[0]) + pack(at[k][2] - MID[1]); } return s; };
  const r1 = (v) => Math.round(v * 10) / 10;
  out[[layout, company, ...(way === 'free' ? [] : ['hold'])].join(':')] = {
    secs: r1(end), over: row.over, lost: Math.round(row.lost * 100) / 100, whole: Math.round(F.secs), you: track(F.you.at), units: F.units.map((u, k) => [who[k]?.[0] ?? 'goblin', who[k]?.[3] ?? 0, r1(u.at[0][0]), track(u.at)]),
    shots: F.shots.filter((s) => s[0] < end).map((s) => [s[0], s[1], ...[3, 4, 5, 6].map((i) => r1(s[i] - MID[i % 2 ? 0 : 1]))]),
    marks: F.marks.filter((m) => m.a < end && m.x !== undefined && m.kind !== 'way').map((m) => [m.kind, m.a, m.el, r1(m.x - MID[0]), r1(m.y - MID[1]), ...(m.x2 === undefined ? [] : [r1(m.x2 - MID[0]), r1(m.y2 - MID[1])]), m.r ?? m.half ?? 0]),
health: F.you.at.filter((p, k) => p[0] <= end && k % 5 === 0).map((p) => Math.round(p[3])),
  };
  console.log(layout, company, way, `lost ${row.lost.toFixed(2)} of a mean of ${mean.toFixed(2)}, ${F.secs.toFixed(0)} s`);
}
writeFileSync(join(here, 'films.json'), '{\n' + Object.entries(out).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n');
