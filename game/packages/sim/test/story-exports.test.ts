/** A name that two lists of exports share is lost, or stands for the wrong one, without a type error in sight. */
import { expect, it } from 'vitest';
import * as sim from '../src/index';

const files = import.meta.glob<Record<string, unknown>>('../src/stories/*.ts', { eager: true });
it('every story shows the game its own things under their own names', () => {
  expect(Object.keys(files).length).toBeGreaterThan(8);
  const lost = Object.entries(files).flatMap(([file, all]) => Object.entries(all).filter(([name, v]) => (sim as Record<string, unknown>)[name] !== v).map(([name]) => `${file}: ${name}`));
  expect(lost).toEqual([]);
});
