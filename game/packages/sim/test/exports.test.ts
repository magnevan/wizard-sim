/** Two modules of the sim that export the same name: in index.ts a named export wins over an `export *` with no type error, and whoever imports the other one gets the wrong thing. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const SRC = join(__dirname, '../src'), read = (f: string): string => readFileSync(join(SRC, f), 'utf8');
/** Taken twice before this was looked at: nobody wants the other one. */
const KNOWN = ['PLACES'];

it('gives every exported name to one module', () => {
  const index = read('index.ts'), from: Record<string, string[]> = {}, add = (name: string, module: string): void => { const all = (from[`${name}`] ??= []); if (!all.includes(module)) all.push(module); };
  for (const m of index.matchAll(/export (?:type )?\{([^}]*)\} from '\.\/([\w/-]+)'/g)) for (const n of m[1].split(',')) { const name = n.trim().split(' as ').pop()!.replace(/^type /, '').trim(); if (name) add(name, m[2]); }
  for (const m of index.matchAll(/export \* from '\.\/([\w/-]+)'/g)) for (const n of read(`${m[1]}.ts`).matchAll(/^export (?:const|function|class|interface|type|let) (\w+)/gm)) add(n[1], m[1]);
  expect(Object.keys(from).length).toBeGreaterThan(300);
  expect(Object.entries(from).filter(([name, all]) => all.length > 1 && !KNOWN.includes(name))).toEqual([]);
});
