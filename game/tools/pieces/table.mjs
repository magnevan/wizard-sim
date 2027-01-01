// The bench's rows as a table: for each company and way of playing, a layout's wins, health bars lost and most felled at one stroke. node tools/pieces/table.mjs <out.jsonl>
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const mean = (r, g) => r.reduce((a, q) => a + g(q), 0) / Math.max(1, r.length), uniq = (r, g) => [...new Set(r.map(g))];
export function table(rows) {
  const layouts = uniq(rows, (r) => r.layout), out = [];
  for (const way of uniq(rows, (r) => r.way)) {
    out.push(`\n${way}: won of ${rows.filter((r) => r.way === way && r.layout === layouts[0] && r.company === rows[0].company).length}, health bars lost, most felled in 1.5 s, s`, `${''.padEnd(11)}${layouts.map((l) => l.padStart(18)).join('')}`);
    for (const c of uniq(rows, (r) => r.company)) out.push(c.padEnd(11) + layouts.map((l) => { const r = rows.filter((q) => q.way === way && q.layout === l && q.company === c); return `${r.filter((q) => q.over === 'won').length} ${mean(r, (q) => q.lost).toFixed(2)} ${mean(r, (q) => q.felled).toFixed(1)} ${mean(r, (q) => q.secs).toFixed(0).padStart(3)}`.padStart(18); }).join(''));
  }
  return out.join('\n');
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) console.log(table(readFileSync(process.argv[2], 'utf8').trim().split('\n').map((l) => JSON.parse(l))));
