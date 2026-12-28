import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { RUNES } from '../src';

const report = JSON.parse(readFileSync(join(__dirname, '../../../tools/balance-report.json'), 'utf8'));

it('the saved balance report was measured with the rune numbers the game has', () => {
  const { regen, max, surviveStart } = report;
  expect({ regen, max, surviveStart }, 'run `npm run balance` and `npm run balance:weapons`, and commit both reports').toEqual({ regen: RUNES.regen, max: RUNES.max, surviveStart: RUNES.surviveStart });
});

it('it says how long every spell takes to kill each enemy', () => {
  // a NaN is null in JSON
  for (const { archetype, spells } of report.ttk) for (const q of spells) expect(q, archetype).toEqual({ spell: q.spell, burst: expect.any(Number), sustained: expect.any(Number) });
});
