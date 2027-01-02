#!/usr/bin/env node
/**
 * The live game master's hands and eyes: talks to the dev server the game is played from (packages/client/gm/hub.ts).
 *
 *   npm run gm -- look                              the trip or the fights as they are now, and the news since the last look
 *   npm run gm -- wait [seconds]                    returns when something worth thinking about happens (540 s at most by default)
 *   npm run gm -- fight [stop]                      how the fight going on, or the last try, unfolded, a few seconds at a time
 *   npm run gm -- foes [stop]                       who waits there, or at every stop: kinds, health, damage, speed
 *   npm run gm -- players                           what each player has now: runes, Concentration, wards, weapon
 *   npm run gm -- knobs [words]                     the game's own numbers: what is changed, or those the words are about
 *   npm run gm -- ratings                           at the fights to rate: what the player has said of fights on this machine
 *   npm run gm -- try <fight.json> [n] [skills]     at the fights: scripted wizards fight it first (n goes each, 4; skills: player), with the rules that are on here: --rules <trial id>; as many as it is made for, or --players 2
 *   npm run gm -- make <fight.json> --why "<reason>" at the fights: the next fight for whoever plays
 *   npm run gm -- do <move> ... --why "<reason>"    makes a move; `do` alone lists them
 *   npm run gm -- say "<text>"                      writes to the players' panel (F10)
 *
 * GM_URL says where the dev server is (http://localhost:5187). How to run a trip: .claude/skills/game-master/SKILL.md, the fights: fights.md beside it
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { request } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [what, ...rest] = process.argv.slice(2), base = process.env.GM_URL ?? 'http://localhost:5187';

/** (node's own fetch gives up on an answer after five minutes, and a wait is longer) */
const call = (path, body) => new Promise((ok, fail) => {
  const req = request(new URL(`/__gm${path}`, base), { method: body ? 'POST' : 'GET', headers: { 'x-gm': '1' } }, (res) => {
    let text = '';
    res.setEncoding('utf8'); res.on('data', (c) => { text += c; }); res.on('end', () => ok({ code: res.statusCode, text })); res.on('error', fail);
  });
  req.on('error', fail);
  req.end(body && JSON.stringify(body));
});

const at = rest.indexOf('--why'), why = at < 0 ? '' : rest.slice(at + 1).join(' '), words = at < 0 ? rest : rest.slice(0, at);
/** (npm runs this from game/, whatever folder it was called in) */
const fightFile = (name) => {
  const path = resolve(process.env.INIT_CWD ?? '.', name ?? '');
  if (!name || !existsSync(path)) { console.error(name ? `No file ${path}` : 'Name the file the fight is in.'); process.exit(2); }
  return path;
};
const ways = {
  ratings: () => call('/ratings'),
  make: () => call('/make', { fight: readFileSync(fightFile(rest[0]), 'utf8'), why }),
  try: () => {
    const words = [...rest], flag = (name) => { const i = words.indexOf(name); return i < 0 ? undefined : words.splice(i, 2)[1]; }, rules = flag('--rules'), players = flag('--players'), [file, n = '4', skills = 'player'] = words;
    const run = spawnSync(process.execPath, [fileURLToPath(new URL('../tools/wizard/run.mjs', import.meta.url)), '--made', fightFile(file), '--skills', skills, '--n', n, ...(rules ? ['--trial', rules] : []), ...(players ? ['--players', players] : [])], { stdio: 'inherit' });
    return { code: run.status === 0 ? 200 : 1, text: '' };
  },
  look: () => call('/look'),
  wait: () => call(`/wait/${Number(rest[0]) || 540}`),
  fight: () => call(`/fight/${encodeURIComponent(rest[0] ?? '')}`),
  foes: () => call(`/foes/${encodeURIComponent(rest[0] ?? '')}`),
  players: () => call('/players'),
  knobs: () => call(`/knobs/${encodeURIComponent(rest.join(' '))}`),
  do: () => call('/move', { words, why: why || (words.length ? '' : 'asking what there is') }),
  say: () => call('/say', { text: rest.join(' ') }),
};
if (!ways[what]) { console.error('look, wait [seconds], fight [stop], foes [stop], players, knobs [words], ratings, try <fight.json>, make <fight.json> --why "<reason>", do <move> ... --why "<reason>", or say "<text>"'); process.exit(2); }
try {
  const { code, text } = await ways[what]();
  process.stdout.write(text);
  process.exitCode = code === 200 ? 0 : 1;
} catch (e) {
  if (e.code === 'ENOENT' || !e.code) { console.error(e.message); process.exit(1); }
  console.error(`No dev server at ${base} (${e.code ?? e.message}). Start one with npm run dev, or set GM_URL.`);
  process.exitCode = 1;
}
