/** Puts filmed fights on one page: node tools/fights/board.mjs <groups.json> <out.html>. A group: { id, tab, title, lead, fights: [{ name, note, film: <path> }] }, paths from the groups file. */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
const [groups, out] = process.argv.slice(2), read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const data = read(groups).map((g) => ({ ...g, fights: g.fights.map((f) => ({ ...f, film: read(resolve(dirname(groups), f.film)) })) }));
writeFileSync(out, readFileSync(new URL('board.html', import.meta.url), 'utf8').replace('/*DATA*/', () => JSON.stringify(data).replace(/</g, '\\u003c')));
