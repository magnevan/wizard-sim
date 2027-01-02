// Plays the fights to rate with wizards that think ahead (mind.ts), on every core: README.md beside this file.
// node tools/wizard/run.mjs --skills expert,good --fights two-stones,the-lane --n 4 --out shots/tmp/wizard.jsonl [--set '{"react":20}'] [--rules '{"STRUCT.hasteMult":1.5}'] [--again 4] [--secs 180] [--packs] [--film folder] [--tape folder] [--prof] [--made fight.json,...] [--trial id] [--gear spear,sword,bulwark] [--players 2]
// --made: fights in no list, as the game master writes them (packages/sim/src/made.ts), instead of --fights. --players: how many wizards fight together (1; a made fight says its own). --trial: by the rules of a trial (packages/client/src/trial-rules.ts).
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..'), arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
export const RATED = ['two-stones', 'the-lane', 'on-his-feet', 'far-drum', 'quiet-camp', 'three-calls', 'two-menders', 'open-ends', 'hooks-in-front'];
process.chdir(root); mkdirSync('shots/tmp', { recursive: true });
const file = `shots/tmp/wizard-play-${process.pid}.mjs`, b = await rolldown({ input: 'tools/wizard/play.ts', platform: 'node', logLevel: 'silent' }); await b.write({ file, format: 'esm', codeSplitting: false });
const out = arg('out', 'shots/tmp/wizard.jsonl'), of = Number(arg('cores', availableParallelism())), job = { fights: arg('fights', RATED.join()).split(','), skills: arg('skills', 'expert').split(','), n: Number(arg('n', 4)), again: Number(arg('again', 1)), secs: Number(arg('secs', 180)), of, set: JSON.parse(arg('set', '{}')), rules: JSON.parse(arg('rules', '{}')), packs: process.argv.includes('--packs'), film: arg('film'), tape: arg('tape'), trial: arg('trial'), gear: arg('gear'), players: arg('players') && Number(arg('players')), made: arg('made')?.split(',').map((f) => readFileSync(f, 'utf8')) };
if (job.film && (job.players ?? Math.max(1, ...(job.made ?? []).map((f) => JSON.parse(f).players ?? 1))) > 1) throw new Error('--film follows one wizard');
if (job.tape && (job.rules.runes || job.rules.tough)) throw new Error('--tape keeps the inputs and the knobs of Tune: runes and tough would be lost');
for (const d of [job.film, job.tape]) if (d) mkdirSync(d, { recursive: true });
if (!process.argv.includes('--add')) writeFileSync(out, '');
if (job.packs && (job.film || job.tape)) console.log('--film and --tape are for the made fights, not for --packs');
const at = Date.now(), rows = [];
await Promise.all(Array.from({ length: of }, (_, shard) => new Promise((ok, no) => {
  const p = spawn('node', [...(process.argv.includes('--prof') && !shard ? ['--cpu-prof', '--cpu-prof-dir=shots/tmp/prof'] : []), file, JSON.stringify({ ...job, shard })], { stdio: ['ignore', 'pipe', 'inherit'] }); let rest = '';
  p.stdout.on('data', (d) => { const l = (rest + d).split('\n'); rest = l.pop(); for (const q of l) if (q.startsWith('{')) { rows.push(JSON.parse(q)); appendFileSync(out, q + '\n'); } else console.log(q); });
  p.on('close', (c, sig) => (c || sig ? no(new Error(`exit ${c ?? sig}`)) : ok()));
})));
rmSync(file);
// a page to watch them on: the first try of each
if (job.film && !job.packs) {
  const first = Math.min(...rows.map((r) => r.seed)), films = rows.filter((r) => r.seed === first).map((r) => { const film = JSON.parse(readFileSync(`${job.film}/${r.id}-${r.who}-${r.seed}.json`, 'utf8')); return { id: r.id, name: film.name, who: r.who, label: r.who, film }; });
  writeFileSync(`${job.film}/films.json`, JSON.stringify(films)); writeFileSync(`${job.film}/index.html`, readFileSync('tools/wizard/watch.html'));
}
const mean = (r, g) => r.reduce((a, q) => a + g(q), 0) / Math.max(1, r.length), person = existsSync('tools/wizard/people.json') ? JSON.parse(readFileSync('tools/wizard/people.json', 'utf8')) : [];
if (job.made && !rows.length) process.exit(1);
if (job.made) job.fights = [...new Set(rows.map((r) => r.id))];
if (job.packs) { job.fights = [...new Set(rows.map((r) => r.id))]; person.length = 0; }
const line = (n, r) => `${n.padEnd(24)} won ${String(r.filter((q) => q.over === 'won').length).padStart(2)}/${String(r.length).padEnd(2)} falls ${mean(r, (q) => q.falls).toFixed(2)}  lost ${mean(r, (q) => q.lost).toFixed(2)}  ${mean(r, (q) => q.secs).toFixed(0).padStart(3)} s${job.packs ? '' : `  spells/min ${mean(r, (q) => q.casts.filter((c) => c[0] > 0).length / Math.max(1, q.secs) * 60).toFixed(0).padStart(2)}  near ${mean(r, (q) => q.near).toFixed(1).padStart(4)}  still ${mean(r, (q) => q.still).toFixed(2)}  speed ${mean(r, (q) => q.speed).toFixed(1)}  turns ${mean(r, (q) => q.turns).toFixed(1)}  aim ${mean(r, (q) => q.aim).toFixed(2)}`}`;
for (const id of job.fights) { console.log(`\n${id}`); const p = person.filter((q) => q.id === id); if (p.length) console.log(line('  a person', p)); for (const s of job.skills) console.log(line(`  ${s}`, rows.filter((r) => r.id === id && r.who === s))); }
if (job.fights.length > 1) { console.log('\nall'); const p = person.filter((q) => job.fights.includes(q.id)); if (p.length) console.log(line('  a person', p)); for (const s of job.skills) console.log(line(`  ${s}`, rows.filter((r) => r.who === s))); }
if (job.again > 1 && !job.packs) for (const s of job.skills) { console.log(`\n${s}, by how often it has played the fight`); for (let g = 0; g < job.again; g++) console.log(line(`  go ${g + 1}`, rows.filter((r) => r.who === s && r.go === g))); }
console.log(`\n${((Date.now() - at) / 1000).toFixed(0)} s, ${rows.length} fights`);
