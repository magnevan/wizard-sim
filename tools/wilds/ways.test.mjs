// Roads and footpaths find their own line: node --test tools/wilds/ways.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cheapest, smooth } from './ways.mjs';

const near = (to, r = 1.5) => (x, y) => Math.hypot(x - to[0], y - to[1]) < r;
test('open ground is crossed straight', () => {
  const way = cheapest({ from: [0, 0], done: near([40, 0]), cost: () => 1 });
  assert.ok(way.every(([, y]) => y === 0));
  assert.deepEqual(way[0], [0, 0]);
});
test('a wall is gone round, and never walked into', () => {
  const wall = (x, y) => x > 10 && x < 16 && y > -20, way = cheapest({ from: [0, 0], done: near([30, 0]), cost: (x, y) => (wall(x, y) ? Infinity : 1) });
  assert.ok(way.every((p) => !wall(...p)));
  assert.ok(Math.min(...way.map((p) => p[1])) <= -20);
});
test('a river along the way is crossed once, where it is short', () => {
  // it runs beside the straight line for 60 u and is 6 u wide
  const wet = (x, y) => Math.abs(y - x * 0.05 + 1) < 3, way = cheapest({ from: [0, 10], done: near([60, -10]), cost: (x, y) => (wet(x, y) ? 5 : 1), enter: (p, q) => (!wet(...p) && wet(...q) ? 24 : 0) });
  assert.ok(way.filter((p) => wet(...p)).length <= 4);
});
test('no way, or one that costs too much, is none', () => {
  assert.equal(cheapest({ from: [0, 0], done: near([40, 0]), cost: (x) => (x > 20 ? Infinity : 1), most: 60 }), null);
  assert.equal(cheapest({ from: [0, 0], done: near([40, 0]), cost: () => 1, most: 20 }), null);
});
test('a line keeps its ends when its corners are worn off', () => {
  const line = smooth([[0, 0], [10, 0], [10, 10]], 3);
  assert.deepEqual([line[0], line[2]], [[0, 0], [10, 10]]);
  assert.ok(line[1][0] < 10 && line[1][1] > 0);
});
