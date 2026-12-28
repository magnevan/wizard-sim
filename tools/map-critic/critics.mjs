/**
 * Has critics look at a land's pictures, and then a doubter at what they found.
 *   node tools/map-critic/critics.mjs <dir>     # <dir> as look.mjs wrote it; writes <dir>/critics/a.json, b.json, c.json and <dir>/findings.json
 * Each is a Claude started on its own in an empty folder with its brief and its pictures. A subagent won't do: it is handed the project's rules, notes
 * and chat, so it knows what the user has complained about, and what it then finds says nothing about what it sees. Takes 2 to 4 minutes.
 * why: design/2026-12-28-agents-that-look-at-maps
 */
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), dir = resolve(process.argv[2] ?? ''), MODEL = 'opus', LATE = 12 * 60_000;
if (!process.argv[2] || !existsSync(join(dir, 'pictures'))) throw new Error('critics.mjs <dir>, with <dir>/pictures from look.mjs');
const all = readdirSync(join(dir, 'pictures')).sort(), spots = all.filter((f) => f.startsWith('spot-')), half = Math.ceil(spots.length / 2);
const SHARE = { a: all.filter((f) => !f.startsWith('spot-')), b: ['land-0-whole.jpg', ...spots.slice(0, half)], c: ['land-0-whole.jpg', ...spots.slice(half)] };

/** Runs one Claude that knows nothing but its folder, and returns the JSON it wrote to out.json there. */
async function ask(name, files, prompt) {
  const at = mkdtempSync(join(tmpdir(), 'map-critic-'));
  try {
    for (const [from, to] of files) { mkdirSync(dirname(join(at, to)), { recursive: true }); copyFileSync(from, join(at, to)); }
    const args = ['-p', prompt, '--model', MODEL, '--setting-sources', '', '--strict-mcp-config', '--no-session-persistence', '--tools', 'Read,Write,Bash', '--allowedTools', 'Read', 'Write', 'Bash(python3 *)'];
    const said = await new Promise((done, fail) => { let s = ''; const p = spawn('claude', args, { cwd: at, stdio: ['ignore', 'pipe', 'pipe'], timeout: LATE }); for (const o of [p.stdout, p.stderr]) o.on('data', (d) => { s += d; }); p.on('error', fail); p.on('close', () => done(s)); });
    if (!existsSync(join(at, 'out.json'))) throw new Error(`${name} wrote nothing: ${said.slice(-600)}`);
    return JSON.parse(readFileSync(join(at, 'out.json'), 'utf8'));
  } finally { rmSync(at, { recursive: true, force: true }); }
}
/** A round about the ways (look.mjs --ways) has a second page to its brief. */
const ways = all.some((f) => f.startsWith('way-')), briefs = [[join(HERE, 'brief.md'), 'brief.md'], ...(ways ? [[join(HERE, 'brief-ways.md'), 'brief-ways.md']] : [])], read = ways ? 'brief.md and then brief-ways.md in this folder and follow them' : 'brief.md in this folder and follow it';
const pictures = (list) => list.map((f) => [join(dir, 'pictures', f), `pictures/${f}`]), CROPS = 'To enlarge a part of a picture, crop a copy with python3 and PIL into this folder.';

mkdirSync(join(dir, 'critics'), { recursive: true });
const ran = await Promise.allSettled(Object.entries(SHARE).map(async ([name, list]) => {
  const file = join(dir, 'critics', `${name}.json`);
  if (existsSync(file) || !list.length) return;
  writeFileSync(file, JSON.stringify(await ask(`critic ${name}`, [...briefs, ...pictures(list)], `You are a map critic. Read ${read}. The folder "pictures" holds your share of the land's pictures: look at every one. ${CROPS} Write your JSON to out.json in this folder.`), null, 1));
  console.log(`critic ${name} is done`);
}));
const failed = ran.find((r) => r.status === 'rejected');
if (failed) throw failed.reason; // (the others' answers are kept, and a second run asks only the one that failed)
const wrote = Object.keys(SHARE).filter((n) => existsSync(join(dir, 'critics', `${n}.json`)));
const held = await ask('the doubter', [[join(HERE, 'doubter.md'), 'doubter.md'], ...briefs, ...wrote.map((n) => [join(dir, 'critics', `${n}.json`), `${n}.json`]), ...pictures(all)], `You are a doubter. Read doubter.md in this folder, then ${briefs.map((b) => b[1]).join(' and ')}, and follow the first. The critics' files are ${wrote.map((n) => `${n}.json`).join(', ')}; the folder "pictures" holds the land's pictures. ${CROPS} Write your JSON to out.json in this folder.`);
writeFileSync(join(dir, 'findings.json'), JSON.stringify(held, null, 1));
const count = (v) => held.filter((f) => f.verdict === v).length;
console.log(`${held.length} findings: ${count('holds')} hold, ${count('small')} are small, ${count('no')} don't`);
