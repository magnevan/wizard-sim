import { expect, test } from 'vitest';
import { SnowTracks } from '../src/world/snow-tracks';

const on = (x: number, z: number) => [{ id: 1, x, z, r: 0.5 }];
const walk = (t: SnowTracks, x0: number, x1: number, z: number): void => { for (let x = x0; x <= x1; x += 0.09) t.sync(on(x, z), x, z); };

test('who walks through snow leaves a furrow with prints in it, on the squares walked and no others', () => {
  const t = new SnowTracks(() => 0);
  walk(t, 10, 20, 5.5);
  expect(t.at(15, 5.5)).toBeGreaterThan(0.3);
  let deepest = 0;
  for (let x = 12; x < 18; x += 0.05) for (const side of [-0.2, 0.2]) deepest = Math.max(deepest, t.at(x, 5.5 + side));
  expect(deepest).toBeGreaterThan(0.9);
  expect(t.at(15, 8)).toBe(0);
  expect(t.squares).toBeLessThan(45);
});

test('a square 64 u on takes over the picture of the one before it, without its tracks', () => {
  const t = new SnowTracks(() => 0);
  walk(t, 10, 14, 5.5);
  const squares = t.squares;
  t.press(12.5 + 64, 5.9, 0.05, 1);
  expect(t.at(12.5 + 64, 5.2)).toBe(0);
  expect(t.at(12.5, 5.5)).toBe(0);
  expect(t.squares).toBe(squares);
});

test('a leap or a blink leaves no furrow between', () => {
  const t = new SnowTracks(() => 0);
  t.sync(on(10, 5), 15, 5); t.sync([{ ...on(12, 5)[0], up: true }], 15, 5); t.sync(on(13.5, 5), 15, 5); t.sync(on(23.5, 5), 15, 5);
  expect(t.at(12, 5)).toBe(0); expect(t.at(18, 5)).toBe(0); expect(t.at(23.5, 5)).toBeGreaterThan(0.3);
});

test('who is so far off that they would write over the tracks in view leaves none', () => {
  const t = new SnowTracks(() => 0);
  walk(t, 10, 14, 5.5);
  t.sync(on(12 + 64, 5.5), 12, 5.5);
  expect(t.at(12 + 64, 5.5)).toBe(0); expect(t.at(12, 5.5)).toBeGreaterThan(0.3);
});

test('another land starts without tracks', () => {
  const t = new SnowTracks(() => 0);
  walk(t, 10, 14, 5.5); t.clear();
  expect(t.squares).toBe(0); expect(t.at(12, 5.5)).toBe(0);
});
