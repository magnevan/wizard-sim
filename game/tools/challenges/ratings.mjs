// Collects the ratings of made fights from reports and sets them beside their builders' guesses.
// Usage: npm run fight-ratings -- [report files or folders ...] [--save]
//   files: a report's .json.gz as it lies in the reports inbox, its base64 (as a Drive download gives it), or plain JSON
//   --save: adds the new ones to tools/challenges/ratings.json, the record builders read before they guess, and notes sent by themselves to notes.json
// With no files it prints that record. How to read it: tools/challenges/README.md
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { createServer } from 'vite';

const args = process.argv.slice(2), here = dirname(fileURLToPath(import.meta.url)), record = join(here, 'ratings.json');
const files = args.filter((a) => !a.startsWith('--')).flatMap((p) => (statSync(p).isDirectory() ? readdirSync(p).map((f) => join(p, f)).filter((f) => statSync(f).isFile()) : [p]));

const whole = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const num = (n) => (Number.isFinite(n) ? n : 0);
/** Text without control characters but its line ends; a comment is up to WORDS_MAX long (challenge-run.ts). */
const words = (s) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n]|\p{Cf}/gu, ' ').slice(0, 20000);
/** Reports come from anyone: only the known fields are taken, each of the right kind. */
function open(path) {
  let b = readFileSync(path);
  if (b[0] !== 0x1f && !b.subarray(0, 64).toString('latin1').trim().startsWith('{')) b = Buffer.from(b.toString('latin1'), 'base64');
  if (b[0] === 0x1f) b = gunzipSync(b, { maxOutputLength: 64 << 20 });
  return JSON.parse(b.toString('utf8'));
}
const FEELINGS = ['Powerful', 'Clever', 'Tested', 'Stretched', 'Powerless', 'Relieved'];
const felt = (q) => { const f = Array.isArray(q) ? FEELINGS.filter((x) => q.includes(x)) : []; return f.length ? { felt: f } : {}; };
/** The pressure they drew (client felt-line.ts): at most 30 minutes of it. */
const line = (q) => (q && Number.isFinite(q.from) && q.from >= 0 && q.every === 0.25 && Array.isArray(q.v) && q.v.length <= 7200 && q.v.every((x) => x === null || whole(x, 0, 100)) ? { line: { from: q.from, every: q.every, v: q.v } } : {});
function ratingIn(r) {
  const q = r?.rated;
  if (r?.kind !== 'wizard-sim-report' || !q) return null;
  if (!/^[a-z0-9-]{1,60}$/.test(q.id) || !/^[0-9a-f]{8}$/.test(q.setup) || !/^R-[a-z0-9]{4,10}-[a-z0-9]{4}$/.test(r.id) || !whole(q.hard, 1, 5) || !whole(q.fun, 1, 5) || !whole(q.looks, 0, 5)) throw new Error('its rating is malformed');
  return {
    report: r.id, at: words(q.at).slice(0, 24), id: q.id, setup: q.setup, commit: /^[0-9a-f]{7,40}(\+changes)?$/.test(r.commit) ? r.commit : 'unknown', looks: q.looks, hard: q.hard, fun: q.fun, words: words(q.words),
    ...(['yes', 'partly', 'no'].includes(q.met) ? { met: q.met } : {}), ...(words(q.why).trim() ? { why: words(q.why).trim() } : {}), ...felt(q.felt), ...line(q.line), ...(['yes', 'practice', 'no'].includes(q.could) ? { could: q.could } : {}), knew: !!q.knew, ...(q.cheats || r.log?.legs?.some?.((l) => l?.keyframes?.some?.((k) => k?.edited)) ? { cheats: true } : {}), ...(whole(q.tuned, 1, 9999) ? { tuned: q.tuned } : {}), ...(/^[a-z0-9-]{1,40}$/.test(q.trial ?? '') ? { trial: q.trial } : {}), players: whole(q.players, 1, 4) ? q.players : 1, seat: whole(q.seat, 0, 3) ? q.seat : 0,
    ...(q.made && typeof q.made === 'object' && JSON.stringify(q.made).length < 16000 ? { made: q.made } : {}),
    end: ['won', 'lost', 'stopped'].includes(q.end) ? q.end : 'stopped', secs: num(q.secs), lost: num(q.lost), falls: num(q.falls), goes: num(q.goes),
  };
}

/** A note on a fight sent by itself from the game (challenge-panel.ts). */
function noteIn(r) {
  const n = r?.kind === 'wizard-sim-report' ? r.noted : null;
  if (!n) return null;
  if (!/^[a-z0-9-]{1,60}$/.test(n.fight) || !/^R-[a-z0-9]{4,10}-[a-z0-9]{4}$/.test(r.id) || Number.isNaN(Date.parse(n.at)) || !words(n.words).trim()) throw new Error('its note is malformed');
  return { fight: n.fight, at: new Date(n.at).toISOString(), ...(/^[0-9a-f]{7,40}(\+changes)?$/.test(r.commit) ? { build: r.commit } : {}), by: 'the player', words: words(n.words).trim(), report: r.id };
}

const notesFile = join(here, 'notes.json'), notes = JSON.parse(readFileSync(notesFile, 'utf8')), hadNotes = notes.length;
const kept = existsSync(record) ? JSON.parse(readFileSync(record, 'utf8')) : [], all = new Map(kept.map((r) => [r.report, r]));
for (const f of files) {
  try {
    const file = open(f), r = ratingIn(file), n = noteIn(file);
    if (r) all.set(r.report, r);
    if (n && !notes.some((x) => x.report === n.report)) notes.push(n);
  } catch (err) { console.error(`${f}: passed over, ${err.message}`); }
}
const server = await createServer({ root: join(here, '../..'), logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
const [sim, run] = await Promise.all(['/packages/sim/src/index.ts', '/packages/client/src/challenge-run.ts'].map((p) => server.ssrLoadModule(p)));
// (a game master's fight comes with its rating: kept as the game reads it, or not at all)
for (const r of all.values()) if (r.made) { const f = sim.readMade(r.made); if (typeof f !== 'string' && f.id === r.id) r.made = f; else delete r.made; }
const list = [...all.values()].sort((a, b) => (a.at < b.at ? -1 : 1));
// (their words go into the public game with --save: read them first)
const had = new Set(kept.map((r) => r.report));
for (const r of list) if (r.made && !had.has(r.report)) console.log(`made fight ${r.id}  ${r.report}\n    its maker's reason: "${r.made.guess.why}"`);
for (const n of notes.slice(hadNotes)) console.log(`note on ${n.fight}  ${n.report}\n    "${n.words.replace(/\n/g, '\n     ')}"`);
if (args.includes('--save')) {
  writeFileSync(notesFile, `[\n${notes.map((n) => `  ${JSON.stringify(n)}`).join(',\n')}\n]\n`);
  if (notes.length > hadNotes) console.log(`${notes.length - hadNotes} new notes in ${notesFile}: npm run fight-log`);
  writeFileSync(record, `[\n${list.map((r) => `  ${JSON.stringify(r)}`).join(',\n')}\n]\n`); console.log(`${list.length - kept.length} new, ${list.length} in ${record}\n`); }

  const made = new Map(list.filter((r) => r.made).map((r) => [r.id, r.made]));
  for (const f of [...sim.CHALLENGES, ...made.values()]) {
    const mine = list.filter((r) => r.id === f.id);
    if (!mine.length) continue;
    const g = f.guess, now = run.setupOf(f);
    console.log(`${f.id}${made.has(f.id) ? ` (the game master's: ${f.name})` : ''}${run.madeFor(f) === 2 ? ' (for two)' : ''}: guessed looks ${g.looks}, hard ${g.hard}, fun ${g.fun}`);
    for (const r of mine) console.log(`  looks ${r.looks || '?'}, hard ${r.hard}, fun ${r.fun}; ${run.wentText(r)}${r.felt ? `; felt ${r.felt.join(', ').toLowerCase()}` : ''}${r.could ? `; could have won: ${r.could}` : ''}; met the choice: ${r.met ?? 'not said'}${r.players > 1 ? `; ${r.players} played` : ''}${r.knew ? '; knew the guess' : ''}${r.cheats ? '; WITH CHEATS' : ''}${r.tuned ? `; ${r.tuned} knobs tuned` : ''}${r.trial ? `; TRIAL RULES: ${r.trial}` : ''}${r.setup === now ? '' : '; the fight has changed since'}  ${r.report}${r.words ? `\n    "${r.words.replace(/\n/g, '\n     ')}"` : ''}${r.why ? `\n    on the choice: "${r.why.replace(/\n/g, '\n     ')}"` : ''}`);
  }
  for (const n of [1, 2]) {
    const off = run.guessesOff(list, sim.CHALLENGES, n), who = n === 1 ? 'one' : 'two', all = sim.CHALLENGES.filter((f) => run.madeFor(f) === n).length;
    console.log(off ? `\nMade for ${who} and fought by ${who}, rated blind where there is such a rating: ${off.n} of ${all} fights. The guesses are off by ${off.hard.toFixed(1)} on hard (${off.harder >= 0 ? '+' : ''}${off.harder.toFixed(1)}: above 0 they were harder than guessed) and ${off.fun.toFixed(1)} on fun.` : `\nNo fight made for ${who} rated by ${who} yet.`);
  }
  // (the game master guesses for the rules that are on, so here a trial counts)
  const theirs = run.guessesOff(list.map((r) => (r.made ? { ...r, trial: undefined } : r)), [...made.values()], 1);
  if (theirs) console.log(`\nMade by the game master: ${theirs.n} fights rated. The guesses are off by ${theirs.hard.toFixed(1)} on hard (${theirs.harder >= 0 ? '+' : ''}${theirs.harder.toFixed(1)}) and ${theirs.fun.toFixed(1)} on fun.`);
} finally { await server.close(); }
