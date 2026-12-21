import { expect, it, vi } from 'vitest';
import kit from '../../../../tools/kit/kit.json';
import { Foliage, bed, bush, cascade, patch, rng, tree, type Recipe } from '../src/world/foliage';

function sample(name: string, seed: number) {
  const recipe = kit.pieces[name as keyof typeof kit.pieces] as { grow: Recipe };
  const o = recipe.grow, f = new Foliage(rng(seed));
  const cards = vi.spyOn(f, 'card');
  if (o.kind === 'bed') bed(f, o);
  else if (o.kind === 'bush') bush(f, o);
  else if (o.kind === 'patch') patch(f, o);
  else if (o.kind === 'tree') tree(f, o);
  else if (o.kind === 'cascade') cascade(f, { ...o, w: 4, drop: 1.5 });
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

it.each([
  ['setpiece.tree-bloom', 1007, 238.11], ['setpiece.tree-cherry', 2454, 693.48],
  ['setpiece.tree-birch', 2107, 371.63], ['setpiece.tree-wisteria', 2621, 433.30],
  ['vine.violet', 766, 52.95], ['vine.grow-violet', 804, 55.84],
] as const)('%s fits its seed 42 card and area budgets', (name, count, area) => {
  const cards = sample(name, 42);
  expect(cards).toEqual(sample(name, 42));
  expect(cards.length).toBeLessThanOrEqual(count);
  const sum = cards.reduce((a, [, , size, , , , opt]) => a + 4 * size ** 2 * (opt?.aspect ?? 1), 0);
  expect(sum).toBeLessThanOrEqual(area);
});

it('gives spires narrow cards and white bushes the painted daisies', () => {
  const spikes = sample('setpiece.lavender', 42).filter(c => c[6]?.glow);
  expect(spikes.length).toBeGreaterThan(0);
  expect(spikes.every(c => (c[6]?.aspect ?? 1) < 0.7)).toBe(true);
  expect(sample('setpiece.bush-white', 42).some(c => c[3] === 'pg12' || c[3] === 'pg13')).toBe(true);
});
