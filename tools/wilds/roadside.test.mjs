// What stands by a generated road has a reason to: node --test tools/wilds/roadside.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { armsAlong, layRoadside } from './roadside.mjs';

const road = Array.from({ length: 301 }, (_, i) => [i * 2, 0]), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Lays the roadside of a straight road with a village at each end and returns what was put and the paths trodden. */
function lay(more = {}) {
  const put = [], paths = [];
  layRoadside({ roads: [road], villages: [{ x: 0, y: 0, r: 26 }, { x: 600, y: 0, r: 26 }], forks: [], watched: [], free: () => true, dir: () => [1, 0], put: (piece, x, y) => { put.push([piece.split('.')[1], x, y]); return true; }, trodden: (pts) => paths.push(pts), ...more });
  return { put, paths, of: (name) => put.filter((q) => q[0] === name) };
}

test('a plain road has a shrine outside each village, a stone half way, and nothing else', () => {
  const { put, paths, of } = lay();
  assert.equal(put.length, 3);
  assert.equal(of('wayside-shrine').length, 2);
  for (const [, x] of of('wayside-shrine')) assert.ok(Math.min(x, 600 - x) > 26 && Math.min(x, 600 - x) < 60, `a shrine at ${x}`);
  assert.ok(Math.abs(of('standing-stone')[0][1] - 300) < 14);
  assert.equal(paths.length, 2);
  for (const pts of paths) assert.ok(of('wayside-shrine').some(([, x, y]) => dist(pts.at(-1), [x, y]) < 2), 'the path stops short of its shrine');
});
test('nobody puts a bench by a road', () => assert.ok(!lay({ forks: [[300, 0]], watched: [{ x: 200, y: 0, far: 6 }] }).put.some(([piece]) => /bench/.test(piece))));
test('a signpost stands at a fork and one ruin at a bridge', () => {
  const { of } = lay({ forks: [[300, 0]], watched: [{ x: 200, y: 0, far: 6 }, { x: 420, y: 0, far: 6 }] });
  assert.equal(of('signpost').length, 1);
  assert.equal(of('meadow-ruin').length, 1);
  assert.ok(Math.abs(Math.abs(of('meadow-ruin')[0][1] - 200) - 22) < 10);
});
test('villages that nearly touch get no boundary stone', () => assert.equal(lay({ villages: [{ x: 0, y: 0, r: 26 }, { x: 120, y: 0, r: 26 }] }).of('standing-stone').length, 0));
test('a signpost sees the road that leaves the land, and roads that end a little short of the fork', () => {
  const line = (a, b) => Array.from({ length: 21 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / 20, a[1] + ((b[1] - a[1]) * i) / 20]), turns = [];
  // (one road comes from the west, a side road from the south, and the one out goes on east)
  lay({ roads: [line([0, 0], [37, 0]), line([40, 43], [40, 3])], out: [line([42, 0], [82, 0])], villages: [], forks: [[40, 0]], put: (piece, x, y, r, more) => { if (piece === 'dress.signpost') turns.push(more.turn); return true; } });
  assert.deepEqual(turns, [0]);
});
test("a signpost's arms lie along the road that goes on, its face to the camera", () => {
  const way = (deg) => (deg * Math.PI) / 180;
  assert.equal(armsAlong([way(0), way(180), way(90)]), 0);
  assert.equal(armsAlong([way(60), way(-120), way(150)]), 60);
  assert.equal(armsAlong([way(130), way(-50), way(20)]), 310);
  assert.equal(armsAlong([way(90), way(-90)]), 60, 'seen edge on it would have no arms');
  assert.equal(armsAlong([way(0), way(90)]), null, 'a corner is no road going on');
});
