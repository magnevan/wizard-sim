// node --test tools/ci/same-code.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checked, sameTree, verdict } from './same-code.mjs';

const chain = (...rows) => new Map(rows.map(([sha, tree, parent]) => [sha, { tree, parent }]));

test('pictures added and taken out again lead back to the code they were pushed on', () => {
  const c = chain(['drop2', 'T', 'add2'], ['add2', 'P2', 'drop1'], ['drop1', 'T', 'add1'], ['add1', 'P1', 'code'], ['code', 'T', 'old'], ['old', 'S', 'older']);
  assert.deepEqual(sameTree('drop2', c), ['drop1', 'code']);
  assert.deepEqual(sameTree('code', c), []);
});

test('a head that isn\'t in the list has no earlier code', () => assert.deepEqual(sameTree('x', chain()), []));

test('a run that only took another\'s result, or never got past looking, checked nothing', () => {
  const look = { name: 'same / look', conclusion: 'success' };
  assert.equal(checked([look, { name: 'check', conclusion: 'skipped' }]), false);
  assert.equal(checked([{ ...look, conclusion: 'failure' }]), false);
  assert.equal(checked([look, { name: 'check', conclusion: null }]), true);
  assert.equal(checked([look, { name: 'check', conclusion: 'failure' }]), true);
});

test('only a fresh run that finished by itself says anything', () => {
  const now = Date.parse('2026-12-29T12:00:00Z'), run = (status, conclusion, created_at = '2026-12-29T11:00:00Z') => verdict({ status, conclusion, created_at }, now);
  assert.equal(run('completed', 'success'), 'passed');
  assert.equal(run('completed', 'failure'), 'failed');
  assert.equal(run('completed', 'timed_out'), 'failed');
  assert.equal(run('completed', 'cancelled'), 'nothing');
  assert.equal(run('in_progress', null), 'wait');
  assert.equal(run('completed', 'success', '2026-12-29T08:00:00Z'), 'nothing');
});
