// How much a scripted wizard plays like the player it copies, and whether it finds the same fights hard: node tools/wizard/like.mjs <folder of films> ... [--each]
// --fights prints the ids to play. The films come from run.mjs --film (one folder for each way of playing). The player's own fights are in played.json, made by --save <folder> <ratings...>:
// films from tools/fights/film-rated.mjs, each in a folder named by its report, and the reports themselves for what the player answered.
// Every film in a folder counts, so give each way of playing a new one.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

/** Never fit anything to these: they are the check on what was fitted to the others. A newly rated fight is in neither list until somebody puts it in one. */
export const KEPT = ['the-lane', 'far-drum', 'three-calls', 'open-ends', 'bows-stones', 'gang-corner', 'crowd-gap', 'edge-crowd-5', 'edge-bows-5', 'edge-knights-5', 'edge-waves-5', 'hold-the-stone', 'stone-under-fire'];
export const FIT = ['two-stones', 'on-his-feet', 'quiet-camp', 'two-menders', 'hooks-in-front', 'gang-open', 'crowd-open', 'bows-open', 'edge-crowd-3', 'edge-bows-3', 'edge-knights-3', 'edge-waves-3', 'powder-runners', 'kegs-and-bones', 'empty-in-the-ring'];

const here = dirname(fileURLToPath(import.meta.url)), sum = (a) => a.reduce((p, q) => p + q, 0), mean = (a) => sum(a) / Math.max(1, a.length), at = (a, p) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(p * a.length))] ?? 0;
/** Attacks by what they aren't: names of everything else a wizard casts. */
const OTHER = /ward|heal|aura|haste|opening|regen|blink|barrier|wall|bulwark|armour|turret|orbital|glyph/i;
const films = (d) => readdirSync(d, { recursive: true }).filter((f) => f.endsWith('.json') && !f.endsWith('films.json')).map((f) => ({ file: join(d, f), ...JSON.parse(readFileSync(join(d, f), 'utf8')) }));

/** One fight in numbers, counted the same way for a person and a script, from when the enemies noticed the wizard. */
export function row(film) {
  const f = film, t0 = f.began ?? 0, you = f.you.at.filter((a) => a[0] >= t0), secs = Math.max(1, (you.at(-1)?.[0] ?? t0) - t0), max = f.you.max, near = [], round = []; let still = 0, walked = 0, before;
  const where = (u, t) => { if (!u.at.length || t < u.at[0][0] - 0.05 || (u.died && t > u.died[0])) return; let a = 0, b = u.at.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (u.at[m][0] <= t) a = m; else b = m - 1; } return u.at[a]; };
  for (const a of you) {
    const [t, x, y] = a;
    if (before) { const d = Math.hypot(x - before[1], y - before[2]), s = t - before[0]; if (d < 2.5 * Math.max(s / 0.1, 1)) { walked += d; if (d < 0.05) still += s; } } // (further is a Blink)
    before = a; const ds = f.units.map((u) => where(u, t)).filter((u) => u && u[3] > 0).map((u) => Math.hypot(u[1] - x, u[2] - y));
    if (ds.length) { near.push(Math.min(...ds)); round.push(ds.filter((d) => d < 6).length); }
  }
  const casts = f.casts.filter((c) => c[0] >= t0), runes = (c) => sum(c[7].filter((r) => r[0] !== 'sigil' && r[0] !== 'shield').map((r) => r[1])), hits = casts.filter((c) => !OTHER.test(c[1]) && runes(c) > 0), dealt = f.dealt.filter((d) => d[0] >= t0), blinks = f.marks.filter((m) => m.kind === 'blink' && m.a >= t0);
  const per = hits.map((c, i) => { const to = Math.min(c[0] + 2.5, hits[i + 1]?.[0] ?? Infinity), h = dealt.filter((d) => d[0] >= c[0] - 0.05 && d[0] < to); return [sum(h.map((d) => d[2])), new Set(h.map((d) => d[1])).size]; });
  let warded = 0, n = 0; const wards = f.on.filter((o) => o.r === 0 && o.name !== 'Haste'); for (let t = t0; t < t0 + secs; t += 0.2) { n++; if (wards.some((o) => o.a <= t && (o.b ?? Infinity) >= t)) warded++; }
  const r = { won: +(f.over === 'won'), secs, lost: sum(f.hurt.filter((h) => h[0] >= t0).map((h) => h[2])) / max, falls: f.falls.length, attacks: hits.length / secs * 60, runes: mean(hits.map(runes)), damage: mean(per.map((p) => p[0])), struck: mean(per.map((p) => p[1])), blinks: blinks.length / secs * 60, leap: mean(blinks.map((m) => Math.hypot(m.x2 - m.x, m.y2 - m.y))), warded: warded / n, near: at(near, 0.5), round: mean(round), still: still / secs, speed: walked / secs, lowest: Math.min(1, ...you.map((a) => a[3] / max)) };
  return { id: f.id, ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, +v.toFixed(3)])) };
}
const SAYS = { won: 'fights won, share', secs: 'seconds', lost: 'health bars lost', falls: 'falls', attacks: 'attacks a minute', runes: 'runes in one', damage: 'damage of one', struck: 'enemies struck by one', blinks: 'Blinks a minute', leap: 'u in a Blink', warded: 'ward up, share', near: 'u to the nearest, median', round: 'enemies within 6 u', still: 'stands still, share', speed: 'u walked a second', lowest: 'lowest health, share' };

const rank = (a) => { const s = [...a].sort((x, y) => x - y); return a.map((v) => (s.indexOf(v) + s.lastIndexOf(v)) / 2); };
const order = (a, b) => { const p = rank(a), q = rank(b), m = mean(p), n = mean(q); return sum(p.map((v, i) => (v - m) * (q[i] - n))) / (Math.sqrt(sum(p.map((v) => (v - m) ** 2)) * sum(q.map((v) => (v - n) ** 2))) || 1); };
/** Of the pairs of fights the player rated at least `gap` apart, the share the other puts the same way round. */
const pairs = (d, h, gap) => { let ok = 0, n = 0; for (let i = 0; i < d.length; i++) for (let j = 0; j < i; j++) if (Math.abs(h[i] - h[j]) >= gap) { n++; ok += d[i] === d[j] ? 0.5 : +((d[i] > d[j]) === (h[i] > h[j])); } return ok / n; };
/** What a fight did to whoever fought it: health bars lost, a fall counted as one more. */
const harm = (r) => r.lost + r.falls;

function main() {
  const args = process.argv.slice(2), each = args.includes('--each');
  if (args[0] === '--fights') { console.log([...FIT, ...KEPT].join()); return; }
  if (args[0] === '--save') {
    const answers = new Map(args.slice(2).map((f) => { const r = JSON.parse(gunzipSync(readFileSync(f)).toString('utf8')); return [r.id, r.rated]; }));
    const rows = films(args[1]).map((f) => { const report = basename(dirname(f.file)), a = answers.get(report); if (!a) throw new Error(`no report for ${f.file}`); return { report, hard: a.hard, fun: a.fun, ...row(f) }; }).sort((a, b) => a.report.localeCompare(b.report));
    writeFileSync(join(here, 'played.json'), `[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`); console.log(`${rows.length} fights saved`); return;
  }
  const by = (rows) => { const g = new Map(); for (const r of rows) g.set(r.id, [...g.get(r.id) ?? [], r]); return g; }, his = by(JSON.parse(readFileSync(join(here, 'played.json'), 'utf8')));
  const sets = args.filter((a) => !a.startsWith('--')).map((d) => [basename(d), by(films(d).map(row))]), all = [['the player', his], ...sets], wide = (s) => String(s).padStart(14);
  for (const [name, ids] of [['fights it was fitted to', FIT], ['fights kept aside', KEPT]]) {
    const both = ids.filter((i) => all.every(([, g]) => g.has(i))); if (!both.length) continue;
    // (every fight weighs the same, however often it was played)
    const of = (g, k) => both.map((i) => mean(g.get(i).map((r) => (k === 'harm' ? harm(r) : r[k])))), hard = of(his, 'hard'), harmed = of(his, 'harm');
    console.log(`\n${both.length} ${name}`.padEnd(37) + all.map(([n]) => wide(n.slice(0, 13))).join(''));
    for (const [k, says] of Object.entries(SAYS)) console.log(`  ${says}`.padEnd(36) + all.map(([, g]) => wide(mean(of(g, k)).toFixed(2))).join(''));
    console.log('  lost and falls together'.padEnd(36) + all.map(([, g]) => wide(mean(of(g, 'harm')).toFixed(2))).join(''));
    console.log('  ... off the player, fight by fight'.padEnd(36) + all.map(([, g]) => wide(mean(of(g, 'harm').map((v, i) => Math.abs(v - harmed[i]))).toFixed(2))).join(''));
    console.log('  in his order of hard (1: the same)'.padEnd(36) + all.map(([, g]) => wide(order(of(g, 'harm'), hard).toFixed(2))).join(''));
    for (const gap of [1, 2]) console.log(`  pairs ${gap} or more apart, right`.padEnd(36) + all.map(([, g]) => wide(pairs(of(g, 'harm'), hard, gap).toFixed(2))).join(''));
    if (each) for (const i of both) console.log(`    ${i} (hard ${mean(his.get(i).map((r) => r.hard)).toFixed(1)})`.padEnd(36) + all.map(([, g]) => wide(`${mean(g.get(i).map(harm)).toFixed(2)} ${sum(g.get(i).map((r) => r.won))}/${g.get(i).length}`)).join(''));
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
