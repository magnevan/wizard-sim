#!/usr/bin/env node
/**
 * The live game master's hands and eyes: talks to the dev server the game is played from (packages/client/gm/hub.ts).
 *
 *   npm run gm -- look                              the trip as it is now, and the news since the last look
 *   npm run gm -- wait [seconds]                    returns when something worth thinking about happens (540 s at most by default)
 *   npm run gm -- fight [stop]                      how the fight going on, or the last try, unfolded, a few seconds at a time
 *   npm run gm -- foes [stop]                       who waits there, or at every stop: kinds, health, damage, speed
 *   npm run gm -- players                           what each player has now: runes, Concentration, wards, weapon
 *   npm run gm -- knobs [words]                     the game's own numbers: what is changed, or those the words are about
 *   npm run gm -- do <move> ... --why "<reason>"    makes a move; `do` alone lists them
 *   npm run gm -- say "<text>"                      writes to the players' panel (F10)
 *
 * GM_URL says where the dev server is (http://localhost:5187). How to run a trip: .claude/skills/game-master/SKILL.md
 */
import { request } from 'node:http';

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
const ways = {
  look: () => call('/look'),
  wait: () => call(`/wait/${Number(rest[0]) || 540}`),
  fight: () => call(`/fight/${encodeURIComponent(rest[0] ?? '')}`),
  foes: () => call(`/foes/${encodeURIComponent(rest[0] ?? '')}`),
  players: () => call('/players'),
  knobs: () => call(`/knobs/${encodeURIComponent(rest.join(' '))}`),
  do: () => call('/move', { words, why: why || (words.length ? '' : 'asking what there is') }),
  say: () => call('/say', { text: rest.join(' ') }),
};
if (!ways[what]) { console.error('look, wait [seconds], fight [stop], foes [stop], players, knobs [words], do <move> ... --why "<reason>", or say "<text>"'); process.exit(2); }
try {
  const { code, text } = await ways[what]();
  process.stdout.write(text);
  process.exitCode = code === 200 ? 0 : 1;
} catch (e) {
  console.error(`No dev server at ${base} (${e.code ?? e.message}). Start one with npm run dev, or set GM_URL.`);
  process.exitCode = 1;
}
