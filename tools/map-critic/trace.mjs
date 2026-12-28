/**
 * From what critics saw to what the generator did: which things stand where a finding points, and which lines of the generator lay such things.
 *   node tools/map-critic/trace.mjs <dir> [findings.json]     # <dir> as look.mjs wrote it; the file as a doubter or a critic wrote it (<dir>/findings.json)
 * Nobody who still has to judge the pictures may see what this prints.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WILDS = join(dirname(fileURLToPath(import.meta.url)), '../wilds'), [dir, file = join(process.argv[2] ?? '.', 'findings.json')] = process.argv.slice(2);
/** px round the point in which a thing is likely meant, and the most to list. */
const NEAR = 150, MOST = 5;
const read = JSON.parse(readFileSync(file, 'utf8')), list = Array.isArray(read) ? read : read.findings;
const code = readdirSync(WILDS).filter((f) => f.endsWith('.mjs') && !f.endsWith('.test.mjs')).map((f) => [f, readFileSync(join(WILDS, f), 'utf8').split('\n')]);

/** Where the generator names a piece: `dress.stone-bench` is written so, or as 'stone-bench'. */
export function linesOf(piece) {
  const short = piece.replace(/^(dress|setpiece|house)\./, '').replace(/^village-/, ''), at = [];
  for (const [f, lines] of code) lines.forEach((l, i) => { if (new RegExp(`['.]${short}'`).test(l)) at.push(`${f}:${i + 1}`); });
  return at;
}

list.forEach((f, n) => {
  if (f.verdict === 'no') return;
  const shot = existsSync(join(dir, 'key', `${f.picture}.json`)) && JSON.parse(readFileSync(join(dir, 'key', `${f.picture}.json`), 'utf8'));
  console.log(`\n${n + 1}. [${f.size}${f.verdict ? `, ${f.verdict}` : `, ${f.weight}`}] ${f.picture}: ${f.what}`);
  if (!shot) return console.log('   no such picture');
  const near = shot.seen.map(([piece, src, x, y, sx, sy]) => ({ piece, src, sx, sy, d: Math.hypot(x - f.at[0], y - f.at[1]) })).filter((t) => t.d < NEAR).sort((a, b) => a.d - b.d).slice(0, MOST);
  if (!near.length) console.log(`   nothing laid within ${NEAR} px: the ground, a road, water or woods (${shot.why}, sim ${Math.round(shot.x)}, ${Math.round(shot.y)})`);
  for (const t of near) console.log(`   ${Math.round(t.d)} px  ${t.piece}  ${t.src}  sim ${t.sx}, ${t.sy}  laid by ${linesOf(t.piece).slice(0, 6).join(' ') || '?'}`);
});
