// node scripts/test-times.mjs <report.json ...>   writes test-times.json, by which the Check workflow deals the test files to its machines.
// A report: npx vitest run --reporter=json --outputFile=shots/tmp/tests.json. Worth doing again when the shares of `tests` there have
// drifted minutes apart. A file that is missing in it, or gone, does no harm.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME = join(dirname(fileURLToPath(import.meta.url)), '..'), FILE = join(GAME, 'test-times.json'), SLOW = 4; // s: quicker files all count as the same

/** Seconds each slow test file takes, and what any other counts as. @type {{ other: number, files: Record<string, number> }} */
export const TIMES = JSON.parse(readFileSync(FILE, 'utf8'));

/**
 * Deals files to `count` machines so that each has about as much to do: the longest first, each to whoever has the least so far.
 * Every machine works this out by itself, so it goes by the names and the times alone, not by the order they come in.
 * @param {readonly string[]} names from game/, with / on every system
 * @param {number} count
 * @returns {string[][]}
 */
export function deal(names, count, times = TIMES) {
  const cost = (n) => times.files[n] ?? times.other, parts = Array.from({ length: count }, () => ({ sum: 0, names: [] }));
  for (const n of [...names].sort((a, b) => cost(b) - cost(a) || (a < b ? -1 : a > b ? 1 : 0))) {
    const least = parts.reduce((a, b) => (b.sum < a.sum ? b : a));
    least.sum += cost(n); least.names.push(n);
  }
  return parts.map((p) => p.names);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const reports = process.argv.slice(2);
  if (!reports.length) { console.error('node scripts/test-times.mjs <vitest json report ...>'); process.exit(1); }
  const took = {};
  for (const r of reports) for (const f of JSON.parse(readFileSync(r, 'utf8')).testResults) took[relative(GAME, f.name).replaceAll('\\', '/')] = (f.endTime - f.startTime) / 1000;
  const names = Object.keys(took).sort(), slow = names.filter((n) => took[n] >= SLOW), quick = names.filter((n) => took[n] < SLOW);
  // (each file also takes about a second to start, whatever is in it)
  const other = Math.round((1 + quick.reduce((n, f) => n + took[f], 0) / Math.max(1, quick.length)) * 10) / 10;
  writeFileSync(FILE, `${JSON.stringify({ other, files: Object.fromEntries(slow.map((n) => [n, Math.round(took[n]) + 1])) }, null, 1)}\n`);
  console.log(`${names.length} files, ${slow.length} of them slow, ${Math.round(names.reduce((n, f) => n + took[f], 0))} s in all`);
}
