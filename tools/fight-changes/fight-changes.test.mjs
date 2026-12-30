// node --test tools/fight-changes/fight-changes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judge } from './rule.mjs';

const CONFIG = { filename: 'game/packages/sim/src/config.ts', status: 'modified', deletions: 4, patch: '' };
const record = (patch, status = 'added') => ({ filename: 'docs/decisions/design/2026-12-30-a.md', status, deletions: 0, patch });
const ok = (files, body = '') => judge({ body, files }).ok;

test('a rewritten rule needs a tag or a line', () => {
  assert.equal(ok([CONFIG]), false);
  assert.equal(ok([CONFIG, record('+---\n+fights: [archer]')]), true);
  assert.equal(ok([CONFIG, record('+---\n+topic: Enemies')]), false);
  assert.equal(ok([CONFIG, record('+fights: [archer]', 'modified')]), false);
  assert.equal(ok([CONFIG], 'No fights changed: only names moved'), true);
  assert.equal(ok([CONFIG], '**No fights changed:** only names moved'), true);
  for (const b of ['No fights changed:', 'No fights changed: n/a', '<!-- No fights changed: only names moved -->']) assert.equal(ok([CONFIG], b), false, b);
});
test('hooks of a line or two, additions, stories, tests and docs pass', () => {
  assert.equal(ok([{ ...CONFIG, filename: 'game/packages/sim/src/archetypes.ts', deletions: 2 }]), true);
  assert.equal(ok([{ ...CONFIG, deletions: 1 }]), false);
  assert.equal(ok([{ ...CONFIG, deletions: 0 }]), true);
  for (const f of ['game/packages/sim/src/oath-king.ts', 'game/packages/sim/test/hit.test.ts', 'game/packages/client/src/config.ts', 'docs/vision.md']) assert.equal(ok([{ ...CONFIG, filename: f, deletions: 90 }]), true, f);
});
