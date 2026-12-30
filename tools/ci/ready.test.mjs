import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { ready, ALWAYS, HOLD } from './ready.mjs';

let id = 0;
const run = (name, conclusion = 'success', status = 'completed') => ({ id: ++id, name, status, conclusion: status === 'completed' ? conclusion : null, html_url: `run/${id}` });
const green = () => ALWAYS.map((n) => run(n));

test('all green is ready, also with a check that only some PRs have', () => {
  assert.equal(ready(green()).state, 'success');
  assert.equal(ready([...green(), run('Regen check')]).state, 'success');
});
test('a check that has not started or not ended keeps it waiting', () => {
  assert.equal(ready([]).state, 'pending');
  assert.equal(ready(green().slice(1)).state, 'pending');
  assert.equal(ready([...green(), run('Motion check', null, 'in_progress')]).state, 'pending');
});
test('a red or cancelled check stops it, and is named', () => {
  for (const c of ['failure', 'cancelled', 'timed_out', 'action_required']) {
    const r = ready([...green(), run('Regen check', c)]);
    assert.equal(r.state, 'failure');
    assert.match(r.description, /Regen check/);
  }
});
test('the hold label stops a green PR', () => {
  assert.equal(ready(green(), ['bug', HOLD]).state, 'pending');
  assert.equal(ready(green(), ['bug']).state, 'success');
});
test('only the newest run of a check counts, whatever order they come in', () => {
  const old = run('Pictures', 'failure'), all = green();
  assert.equal(ready([...all, old]).state, 'success');
  assert.equal(ready([...all, run('Pictures', 'failure')]).state, 'failure');
});
test('ready.yml listens to every workflow that runs on a PR, and ALWAYS names those without a path filter', () => {
  const dir = new URL('../../.github/workflows/', import.meta.url);
  const heard = JSON.parse(readFileSync(new URL('ready.yml', dir), 'utf8').match(/workflows: (\[.*\])/)[1].replaceAll("'", '"'));
  const onPr = [], always = [];
  for (const f of readdirSync(dir)) {
    const text = readFileSync(new URL(f, dir), 'utf8');
    const pr = text.match(/^ {2}pull_request:\s*\n((?: {4,}.*\n)*)/m);
    if (!pr) continue;
    const name = text.match(/^name: (.*)$/m)[1];
    onPr.push(name);
    if (!/^ {4}paths/m.test(pr[1])) always.push(name);
  }
  assert.deepEqual(heard.sort(), onPr.sort());
  assert.deepEqual([...ALWAYS].sort(), always.sort());
});
