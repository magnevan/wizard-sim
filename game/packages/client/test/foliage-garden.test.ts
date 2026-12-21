import { expect, it, vi } from 'vitest';
import kit from '../../../../tools/kit/kit.json';
import { Foliage, bed, bush, patch, rng, type Recipe } from '../src/world/foliage';

function sample(name: string, seed: number) {
  const recipe = kit.pieces[name as keyof typeof kit.pieces] as { grow: Recipe };
  const o = recipe.grow, f = new Foliage(rng(seed));
  const cards = vi.spyOn(f, 'card');
  if (o.kind === 'bed') bed(f, o);
  else if (o.kind === 'bush') bush(f, o);
  else if (o.kind === 'patch') patch(f, o);
  else throw new Error(name);
  return cards.mock.calls;
}

it.each([
  ['setpiece.flowerbed', 88], ['setpiece.bush-pink', 20], ['setpiece.bush-gold', 15],
  ['setpiece.lavender', 228], ['setpiece.meadow-flowers', 247],
] as const)('%s is seeded and fits its card budget', (name, budget) => {
  const cards = sample(name, 42);
  expect(cards).toEqual(sample(name, 42));
  expect(cards).not.toEqual(sample(name, 43));
  expect(cards.length).toBeLessThanOrEqual(budget);
});

it('each flowering drift has one flower colour above its leaves', () => {
  for (const name of ['setpiece.lavender', 'setpiece.meadow-flowers', 'setpiece.bush-pink']) {
    const cards = sample(name, 7);
    const flowers = cards.filter(c => c[6]?.glow);
    expect(new Set(flowers.map(c => c[4])).size).toBe(1);
    expect(cards.some(c => c[4] === 'hosta')).toBe(true);
  }
});
