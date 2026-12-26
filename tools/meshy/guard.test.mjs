// node --test tools/meshy/guard.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { refuse } from './guard.mjs';

const chrome = (name, input) => refuse(`mcp__claude-in-chrome__${name}`, input, { tabs: [1] });
const type = (text) => chrome('computer', { action: 'type', text, tabId: 1 });
const attach = (file, more = '') => chrome('javascript_tool', { action: 'javascript_exec', tabId: 1, text: `${more}
const r = await fetch('https://raw.githubusercontent.com/magnevan/wizard-sim/abc/x/${file}');
const d = new DataTransfer(); d.items.add(new File([await r.blob()], '${file}')); i.files = d.files;` });
const ASK = 'Make a 3D model from this picture. Use this picture as it is. Use Meshy 7.5 with textures. Make one model, then stop.';

test('a picture of a building is not attached or asked for', () => {
  assert.match(attach('farmhouse.jpg', '// Shows: a prop.'), /farmhouse.*Nothing was sent/s);
  assert.match(attach('a-1.jpg', '// Shows: a village inn.'), /"inn" is a building/);
  assert.match(type(`${ASK} Shows: a barn.`), /"barn" is a building/);
  assert.match(type(`${ASK} Shows: a cart, a sawmill and a table.`), /"sawmill"/);
});

test('nothing goes without saying what it shows', () => {
  assert.match(attach('a-1.jpg'), /say what each picture shows/i);
  assert.match(type(ASK), /say what each picture shows/i);
  assert.match(type('That worked. Now do exactly the same once with this sheet'), /say what each picture shows/i);
  assert.match(type('Run image-to-3D once, directly on this picture exactly as it is'), /say what each picture shows/i);
});

test('a prop goes through, and so does everything else in the browser', () => {
  assert.equal(attach('drum.jpg', "// Shows: a goblin's drum."), null);
  assert.equal(type(`${ASK} Shows: a goblin's drum, a cart and a lamp.`), null);
  assert.equal(type(`${ASK} Shows: a lighthouse.`), null);   // an exception on the list
  assert.equal(type('Remesh all of them to 20,000 triangles'), null);
  assert.equal(chrome('computer', { action: 'left_click', coordinate: [1, 2], tabId: 1 }), null);
  assert.equal(chrome('javascript_tool', { text: 'document.title; i.files == null', tabId: 1 }), null);
  assert.equal(chrome('navigate', { url: 'https://www.meshy.ai/discover?mode=agent' }), null);
});

test('a batch is read step by step', () => {
  const batch = (text) => chrome('browser_batch', { actions: [{ name: 'computer', input: { action: 'left_click' } }, { name: 'computer', input: { action: 'type', text, tabId: 1 } }] });
  assert.match(batch(`${ASK} Shows: a hut.`), /"hut"/);
  assert.equal(batch(`${ASK} Shows: a cart.`), null);
});

test('the hosted tools need it said first', () => {
  assert.match(refuse('mcp__meshy__meshy_image_to_3d', { image_url: 'x.png' }), /--shows/);
  assert.match(refuse('mcp__meshy__meshy_image_to_3d', { image_url: 'x/barn.png' }, { said: 'a prop' }), /"barn"/);
  assert.equal(refuse('mcp__meshy__meshy_image_to_3d', { image_url: 'x.png' }, { said: 'a cart' }), null);
  assert.equal(refuse('mcp__meshy__meshy_check_balance', {}), null);
});

test('the whole of what it shows is read', () => {
  assert.match(type("Make it. Shows: a goblin's house."), /"house"/);
  assert.match(type('Make it. Shows: a ruin (2.5 m wide) and\na barn.'), /"barn"/);
  assert.match(refuse('mcp__claude_ai_Meshy__text_to_3d', { prompt: 'a farmhouse' }, { said: 'a cart' }), /"farmhouse"/);
});

test('only tabs on meshy.ai are read', () => {
  const state = {}, go = (name, input) => refuse(`mcp__claude-in-chrome__${name}`, { tabId: 7, ...input }, state);
  const words = { action: 'type', text: 'Make a 3D model of a barn from this' };
  assert.equal(go('computer', words), null);
  go('navigate', { url: 'https://www.meshy.ai/discover?mode=agent' });
  assert.match(go('computer', words), /say what each/i);
  assert.equal(go('computer', { ...words, tabId: 8 }), null);
  go('navigate', { url: 'https://example.com' });
  assert.equal(go('computer', words), null);
});

test('a call of your own to the API is sent to meshy.py', () => {
  assert.match(refuse('Bash', { command: "curl -X POST https://api.meshy.ai/openapi/v2/image-to-3d -d '{}'" }), /meshy\.py/);
  assert.equal(refuse('Bash', { command: 'curl https://api.meshy.ai/openapi/v1/balance' }), null);
  assert.match(refuse('Bash', { command: 'curl https://api.meshy.ai/openapi/v2/image-to-3d -d@body.json' }), /meshy\.py/);
  assert.equal(refuse('Bash', { command: 'git commit -m "refuse POST to api.meshy.ai image-to-3d with curl"' }), null);
  assert.equal(refuse('Bash', { command: 'grep -rn "api.meshy.ai.*image-to-3d.*POST" tools' }), null);
});

test('hand-over.mjs refuses a building, and what it prints passes the guard', () => {
  const run = (...a) => spawnSync('node', [fileURLToPath(new URL('./hand-over.mjs', import.meta.url)), ...a], { encoding: 'utf8' });
  const picture = fileURLToPath(new URL('../kit/buildings/stone-demo.concept.jpg', import.meta.url));   // any committed picture
  const bad = run(picture, 'a small barn');
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /"barn" is a building/);
  const good = run(picture, "a goblin's drum, a cart");
  if (/push the last commit/.test(good.stderr)) return;   // CI's merge commit is on no branch
  const [script, message] = good.stdout.split('Then type:');
  assert.equal(chrome('javascript_tool', { text: script, tabId: 1 }), null);
  assert.equal(type(message), null);
});
