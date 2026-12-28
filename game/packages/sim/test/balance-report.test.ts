import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { RUNES } from '../src';

const saved = (file: string) => JSON.parse(readFileSync(join(__dirname, '../../../tools', file), 'utf8'));

it.each([['balance-report.json', 'npm run balance'], ['weapon-dps-report.json', 'npm run balance:weapons']])('%s was measured with the rune numbers the game has', (file, command) => {
  expect(saved(file).runes, `run \`${command}\` and commit the report`).toEqual(RUNES);
});

it('the balance report says how long every spell takes to kill each enemy', () => {
  // a NaN is null in JSON
  for (const { archetype, spells } of saved('balance-report.json').ttk) for (const q of spells) expect(q, archetype).toEqual({ spell: q.spell, burst: expect.any(Number), sustained: expect.any(Number) });
});
