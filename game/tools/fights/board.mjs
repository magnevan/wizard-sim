/** Puts filmed fights on one page: node tools/fights/board.mjs <groups.json> <out.html>. A group: { id, tab, title, lead, fights: [{ name, note, film: <path> }] }, paths from the groups file. */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
const [groups, out] = process.argv.slice(2), read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const data = read(groups).map((g) => ({ ...g, fights: g.fights.map((f) => ({ ...f, film: read(resolve(dirname(groups), f.film)) })) }));
const runes = Object.fromEntries(['water', 'life', 'shield', 'cold', 'lightning', 'arcane', 'sigil', 'fire', 'earth'].map((e) => [e, `data:image/webp;base64,${readFileSync(new URL(`../../packages/client/public/hud/${e}.webp`, import.meta.url)).toString('base64')}`]));
writeFileSync(out, readFileSync(new URL('board.html', import.meta.url), 'utf8').replace('/*RUNES*/', () => JSON.stringify(runes)).replace('/*DATA*/', () => JSON.stringify(data).replace(/</g, '\\u003c')));
