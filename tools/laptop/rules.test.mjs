import assert from 'node:assert/strict';
import { test } from 'node:test';
import { again, busy, cameBack, disturbed, distsOf, faults, playing, runsOf, scrub, staying, waitList } from './rules.mjs';

const A = 'a'.repeat(40), B = 'b'.repeat(40);
const job = (more = {}) => ({ title: 'Two builds', builds: { old: A, new: B }, steps: [{ at: 'new', run: ['scripts/pixel-cost.mjs', 'builds', '{old}', '{new}'], keep: ['shots/pixel-cost'] }], ...more });
const step = (s) => job({ steps: [{ at: 'new', run: ['scripts/a.mjs'], ...s }] });

test('a job that can run has no faults', () => { assert.deepEqual(faults(job({ rounds: 2 })), []); });
test('only the game\'s own scripts run, at a commit, keeping only what lies under shots', () => {
  for (const bad of [null, job({ title: '' }), job({ builds: { old: 'main' } }), job({ steps: [] }), job({ rounds: 0 }), step({ at: 'other' }), step({ run: ['scripts/../../x.mjs'] }), step({ run: ['-e', 'x'] }), step({ run: ['/tmp/x.mjs'] }), step({ run: ['scripts/a.mjs', '{gone}'] }), step({ keep: ['shots/../..'] }), step({ keep: ['packages'] }), step({ minutes: 999 }), step({ at: 'constructor' })]) assert.notDeepEqual(faults(bad), [], JSON.stringify(bad));
});
test('rounds take the steps in turn', () => {
  const two = job({ rounds: 2, steps: [{ at: 'old', run: ['scripts/a.mjs'] }, { at: 'new', run: ['scripts/a.mjs'] }] });
  assert.deepEqual(runsOf(two).map((r) => [r.key, r.at]), [['1.1', 'old'], ['1.2', 'new'], ['2.1', 'old'], ['2.2', 'new']]);
  assert.deepEqual(distsOf(job().steps[0]), ['old', 'new']);
});

const quiet = { idle: 1000, mains: true, screen: true, gpu: 1, cpu: 5 }, looks = (...s) => s.map((x, i) => ({ t: (i + 1) * 10e3, ...quiet, ...x }));
test('the laptop is free on mains, untouched, with nothing else drawing', () => {
  assert.equal(busy(looks({}, {}, {})), null);
  assert.equal(busy(looks({}, { gpu: 60 }, {})), null, 'one spike');
  for (const x of [{ idle: 5 }, { mains: false }, { screen: false }, { saver: true }, { gpu: 30 }, { cpu: 70 }]) assert.ok(busy(looks(x, x, x)), JSON.stringify(x));
  assert.ok(busy([]));
});
test('beside the user\'s work, by their choice, light use fits in and is told; a game doesn\'t', () => {
  const work = { idle: 1, gpu: 8 };
  assert.equal(busy(looks(work, work, work), true), null); assert.ok(busy(looks({ gpu: 60 }, { gpu: 60 }, { gpu: 60 }), true)); assert.ok(busy(looks({ mains: false }), true));
  const told = disturbed(looks(work, { idle: 2, gpu: 12 }), 0, 30e3, true); assert.match(told.join(), /in 2 of 2 looks[^]*12% at most/); assert.equal(again(told), false);
  assert.equal(again(disturbed(looks({ idle: 1, gpu: 60 }, { idle: 1, gpu: 60 }), 0, 30e3, true)), true);
  assert.deepEqual(disturbed(looks({}, {}), 0, 30e3, true), []);
  assert.equal(playing(looks({ gpu: 60 }, { gpu: 60 }, { gpu: 60 }), 0), true); assert.equal(playing(looks({ gpu: 60 }, {}, { gpu: 60 }), 0), false);
});
test('the window names what waits, with a rough time where there is one to go by', () => {
  const past = [{ run: ['scripts/pixel-cost.mjs', 'parts', 'wood'], seconds: 600, code: 0 }, { run: ['scripts/load.mjs'], seconds: 9, code: 1 }], left = (...run) => ({ run });
  const text = waitList([{ title: 'Same again', left: [left('scripts/pixel-cost.mjs', 'parts', 'wood')] }, { title: 'Of the same kind, with a title that goes on for longer than the window is wide', left: [left('scripts/pixel-cost.mjs', 'parts', 'lake'), left('scripts/pixel-cost.mjs', 'parts', 'camp')] }, { title: 'Failed before', left: [left('scripts/load.mjs')] }, { title: 'Says itself', left: [{ run: ['scripts/x.mjs'], about: 4 }] }], past);
  assert.match(text, /^Waiting: 4 \(about 40 min, and 1 whose time isn't known\)\n-  Same again: about 10 min\n-  Of the same[^\n]*\.\.\.: about 20 min\n-  Failed before: time not known, 45 min at most\n-  Says itself: about 5 min$/);
  assert.equal(waitList([], past), '');
});
test('a run stops for somebody who came back, not for one bump of the mouse', () => {
  assert.equal(cameBack(looks({}, {}, {}), 0), false);
  assert.equal(cameBack(looks({}, { idle: 2 }, { idle: 12 }), 0), false);
  assert.equal(cameBack(looks({}, { idle: 2 }, { idle: 1 }), 0), true);
});
test('what spoils a run is told, and a touch alone is no reason to run it again', () => {
  assert.deepEqual(disturbed(looks({}, {}, {}), 0, 40e3), []);
  assert.equal(again(disturbed(looks({}, {}), 0, 300e3)), true);
  assert.equal(again(disturbed(looks({ gpu: 50 }, { gpu: 50 }), 0, 30e3)), true);
  assert.equal(again(disturbed(looks({}, { screen: false }), 0, 30e3)), true);
  const touched = disturbed(looks({}, { idle: 1 }), 0, 30e3);
  assert.equal(touched.length, 1); assert.equal(again(touched), false);
});
test('the home folder does not reach the public branch', () => {
  const home = 'C:\\Users\\some.one';
  for (const s of ['at C:\\Users\\some.one\\Code\\x', '"C:\\\\Users\\\\some.one\\\\Code"', 'file:///C:/Users/some.one/Code', 'c:/users/Some.One', '/c/Users/some.one/x', 'C%3A%5CUsers%5Csome.one']) assert.doesNotMatch(scrub(s, home), /some.?one/i);
  assert.equal(scrub('nothing here', home), 'nothing here');
});
test('old results go, and the oldest first when there is too much', () => {
  const day = 864e5, now = 100 * day;
  assert.deepEqual(staying([{ id: 'old', made: now - 20 * day, bytes: 1 }, { id: 'a', made: now - 2 * day, bytes: 40e6 }, { id: 'b', made: now - day, bytes: 40e6 }], now), ['b']);
});
