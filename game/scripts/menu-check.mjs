// The Esc menu in real Chrome: Esc opens it on an empty queue (and pauses the sim), clears a queue
// that holds runes, closes it again; the keyboard hosts a match and switches the scenario in place;
// screenshots of the menu at the default size and on a small screen.
// Usage (after npm run build): node scripts/menu-check.mjs [--out dir]
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { ROOT, launchChrome, startPreview } from './serve.mjs';

const outArg = process.argv.indexOf('--out');
const out = resolve(outArg > 0 ? process.argv[outArg + 1] : 'shots');
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (msg) => { console.error('FAIL:', msg); process.exitCode = 1; };

const stop = await startPreview();
const browser = await launchChrome({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const p = await browser.newPage();
  p.on('pageerror', (e) => fail('page error: ' + e.message));
  await p.setViewport({ width: 1280, height: 800 });
  await p.goto(`${ROOT}?net=bc&timerloop=1#practice`);
  await p.waitForFunction(() => !!window.wizardSim?.menu, { timeout: 90000, polling: 100 });
  const st = () => p.evaluate(() => { const g = window.wizardSim; return { open: g.menu.open, tick: g.world.clock[0], queue: g.world.seats.queueLen[0], run: !!g.world.run, net: g.net?.state, room: g.net?.roomName, hash: location.hash }; });
  await p.waitForFunction(() => window.wizardSim.world.clock[0] > 5, { timeout: 90000, polling: 100 }); // past the loading screen

  // Esc on an empty queue: the menu opens, and the sim stands still
  await p.keyboard.press('Escape');
  const a = await st(); await sleep(600); const b = await st();
  console.log('after Esc', a, b);
  if (!a.open) fail('Esc on an empty queue did not open the menu');
  if (b.tick !== a.tick) fail(`the sim ran while the menu was open offline (${a.tick} -> ${b.tick})`);
  await p.keyboard.press('Escape');
  await sleep(400);
  const c = await st();
  if (c.open) fail('Esc did not close the menu');
  if (!(c.tick > b.tick)) fail('the sim did not resume');

  // Esc with runes queued: cleared, no menu
  await p.keyboard.press('KeyF'); await p.keyboard.press('KeyF'); // (not F then R: opposites cancel)
  await sleep(500);
  const q = await st();
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !window.wizardSim.world.seats.queueLen[0] || window.wizardSim.menu.open, { timeout: 8000, polling: 100 }).catch(() => {}); // software-drawn frames are slow
  const d = await st();
  console.log('queue', q.queue, '-> Esc ->', d.queue, 'menu open', d.open);
  if (q.queue < 1) fail('the runes did not queue');
  if (d.queue !== 0 || d.open) fail('Esc with runes queued should clear them and leave the menu shut');

  // Keyboard: Multiplayer -> Host a match (BroadcastChannel), then a screenshot
  await p.keyboard.press('Escape');
  for (const k of ['ArrowDown', 'ArrowDown', 'ArrowRight', 'Enter']) { await p.keyboard.press(k); await sleep(60); }
  await sleep(700);
  const h = await st();
  console.log('after Host', h);
  if (h.net !== 'hosting') fail(`Host a match did not host (net ${h.net})`);
  await p.screenshot({ path: `${out}/menu-multiplayer-1280.png` });

  // Scenarios -> the opening, in place: the lobby stays open and now announces it
  await p.keyboard.press('ArrowLeft');
  await p.keyboard.press('ArrowUp');
  await p.keyboard.press('ArrowRight');
  // walk to the opening by its label: the list grows (chapters, checkpoints, Continue), so no fixed count
  const OPENING = 'The opening';
  const focusedLabel = () => p.evaluate(() => { const m = window.wizardSim.menu; return m.nav.focus === 'items' ? m.items[m.nav.item]?.label ?? '' : ''; });
  for (let i = 0; i < 30 && !(await focusedLabel()).startsWith(OPENING); i++) await p.keyboard.press('ArrowDown');
  if (!(await focusedLabel()).startsWith(OPENING)) fail('could not find the opening in the Scenarios list');
  await p.screenshot({ path: `${out}/menu-scenarios-focus-1280.png` });
  // its checkpoints are folded away: right lists them, left hides them again
  const rows = () => p.evaluate(() => window.wizardSim.menu.items.length);
  const shut = await rows();
  await p.keyboard.press('ArrowRight'); await sleep(400);
  const open = await rows();
  await p.screenshot({ path: `${out}/menu-scenarios-open-1280.png` });
  await p.keyboard.press('ArrowLeft'); await sleep(400);
  const again = await rows();
  console.log('rows folded', shut, 'unfolded', open, 'folded again', again);
  if (!(open > shut + 10) || again !== shut) fail('right and left should list and hide the opening\'s checkpoints');
  if (!(await focusedLabel()).startsWith(OPENING)) fail('folding lost the selection');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => window.wizardSim.world.def.id === 'opening', { timeout: 120000, polling: 200 });
  await sleep(1500);
  const s = await st();
  console.log('after the opening', s);
  if (s.open) fail('picking the opening did not close the menu');
  if (s.net !== 'hosting' || s.room !== 'opening') fail(`the lobby should stay open and announce the opening (${s.net}, ${s.room})`);
  if (!/opening/.test(s.hash)) fail('the URL anchor did not follow');
  // the number keys go through the same registry
  await p.keyboard.press('Digit1');
  await sleep(1500);
  const n = await st();
  if (n.room !== 'practice') fail(`key 1 did not switch to the practice ground (${n.room})`);

  // Settings and Controls screenshots, then a small screen
  await p.keyboard.press('Escape');
  for (const k of ['ArrowUp', 'ArrowRight']) { await p.keyboard.press(k); await sleep(60); }
  await sleep(300);
  await p.screenshot({ path: `${out}/menu-settings-1280.png` });
  await p.keyboard.press('Backspace'); await p.keyboard.press('ArrowUp'); // back to the tabs, then Controls
  await sleep(300);
  await p.screenshot({ path: `${out}/menu-controls-1280.png` });
  await p.setViewport({ width: 640, height: 400 });
  await sleep(600);
  await p.screenshot({ path: `${out}/menu-controls-640.png` });
  await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp');
  await sleep(300);
  await p.screenshot({ path: `${out}/menu-scenarios-640.png` });
  if (!process.exitCode) console.log('OK: Esc opens, pauses, clears and closes; the keyboard hosts and switches scenarios in place. Shots in', out);
} catch (e) {
  fail(e.stack ?? e);
} finally {
  await browser.close();
  stop();
}
