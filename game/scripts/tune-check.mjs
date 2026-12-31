// The Tune panel in real Chrome: cast and fight a little, then F2: it opens at full size on what you just did, the sim
// stands still and the game gets no keys; a knob writes the config; the search; the side view runs the game; Esc closes it.
// Screenshots of each page as tune-*.png. The game itself isn't drawn, which takes software GL minutes; --draw does, for
// stills with the game behind the panel.
// Usage (after npm run build): node scripts/tune-check.mjs [--out dir] [--scale 2] [--draw]
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { ROOT, launchChrome, startPreview } from './serve.mjs';
import { takeOpt } from './lab-page.mjs';

const args = process.argv.slice(2), draw = args.includes('--draw');
const out = resolve(takeOpt(args, 'out', 'shots/tune')), deviceScaleFactor = Number(takeOpt(args, 'scale', '1'));
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (msg) => { console.error('FAIL:', msg); process.exitCode = 1; };

const stop = await startPreview();
const browser = await launchChrome({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const p = await browser.newPage();
  p.on('pageerror', (e) => fail('page error: ' + e.message));
  await p.setViewport({ width: 1600, height: 900, deviceScaleFactor });
  await p.goto(`${ROOT}?timerloop=1${draw ? '&norehearse=1&scale=0.5' : '&norender=1'}#practice`);
  await p.waitForFunction(() => !!window.wizardSim?.menu && !window.wizardSim.view.busy && window.wizardSim.world.clock[0] > 5, { timeout: 90000, polling: 100 });
  const shot = (name) => p.screenshot({ path: `${out}/tune-${name}.png` });
  const tick = () => p.evaluate(() => window.wizardSim.world.clock[0]);
  const covering = () => p.evaluate(() => window.wizardSim.tune.covering);
  const queue = () => p.evaluate(() => window.wizardSim.world.seats.queueLen[0]);
  const tab = (name) => p.evaluate((n) => { [...document.querySelectorAll('.tune-tabb')].find((b) => b.firstChild.textContent === n).click(); }, name);
  const steps = async (n) => { const t = await tick(); await p.waitForFunction((t) => window.wizardSim.world.clock[0] >= t, { polling: 50, timeout: 60000 }, t + n); };

  // nothing done yet
  await p.keyboard.press('F2');
  await p.waitForSelector('.tune-panel.wide .tune-knob', { timeout: 20000 });
  await shot('empty');
  await p.keyboard.press('Escape');
  if (await covering()) fail('Esc did not close the panel');

  // small while playing: the drawn game keeps up
  if (draw) await p.setViewport({ width: 480, height: 270 });
  const full = () => p.setViewport({ width: 1600, height: 900, deviceScaleFactor });
  // a Flamethrower, a Frost spray and a wave of goblins to fight
  await p.mouse.move(300, 120);
  await p.evaluate(() => window.wizardSim.startWave(1));
  await p.keyboard.press('KeyF'); await p.keyboard.press('KeyF'); await steps(20);
  await p.mouse.down({ button: 'right' }); await steps(120); await p.mouse.up({ button: 'right' }); await steps(30);
  await p.keyboard.press('KeyR'); await steps(20);
  await p.mouse.down({ button: 'right' }); await steps(30); await p.mouse.up({ button: 'right' }); await steps(400);
  await full();

  await p.keyboard.press('F2'); await sleep(300);
  if (!(await covering())) fail('F2 did not open the panel at full size');
  const a = await tick(); await sleep(500);
  if (await tick() !== a) fail('the sim ran under the full panel offline');
  const heads = await p.$$eval('.tune-chip b', (hs) => hs.map((x) => x.textContent)), title = () => p.$eval('.tune-block h3', (x) => x.textContent);
  console.log('Now:', heads.join(' | '));
  if ((await p.$$eval('.tune-pickrow', (rows) => rows[0].childElementCount)) !== 2) fail('the Now page did not pick up the casts');
  if (await title() !== heads[0]) fail('Now does not open on the newest');
  await p.evaluate(() => document.querySelectorAll('.tune-chip')[1].click());
  if (await title() !== heads[1]) fail('picking from the list did not show it');
  await p.evaluate(() => document.querySelectorAll('.tune-chip')[1].click());
  // what plays no part here is folded away, and opens
  const gone = () => p.$$eval('.tune-tabb.shut', (bs) => bs.map((b) => b.firstChild.textContent));
  const away = await gone();
  console.log('Folded:', away.join(' | '));
  if (!away.includes('Survive power-ups')) fail('the Survive page is not folded away outside Survive');
  await p.click('.tune-away'); if ((await gone()).length) fail('the fold did not open');
  await p.click('.tune-away');
  await p.keyboard.press('KeyF'); await sleep(200);
  if (await queue()) fail('a key reached the game under the full panel');
  await shot('now');
  // how the spell works, in its knobs: a value opens its knob
  if (!(await p.$('.tune-how .tune-ref'))) fail('the first spell does not say how it works');
  await p.click('.tune-how .tune-ref'); await sleep(100);
  if (!(await p.$$eval('.tune-main button', (bs) => bs.some((b) => b.textContent === '← Back')))) fail('a value in the lines did not open its knob');
  await p.evaluate(() => { [...document.querySelectorAll('.tune-main button')].find((b) => b.textContent === '← Back').click(); }); await sleep(100);
  await p.click('.tune-knob .tune-reach.some'); await sleep(100); await shot('reach');
  // a knob beside the ones it works with, and back
  await p.evaluate(() => { [...document.querySelectorAll('.tune-knob')].find((k) => k.querySelector('.tune-name').textContent === 'Channel rate').querySelector('.tune-with').click(); }); await sleep(100);
  if (!(await p.$$eval('.tune-block h3', (hs) => hs.some((x) => x.textContent === 'Works with')))) fail('"Works with" did not open the knob\'s page');
  await shot('with');
  await p.evaluate(() => { [...document.querySelectorAll('.tune-main button')].find((b) => b.textContent === '← Back').click(); }); await sleep(100);
  if ((await title()) !== heads[0]) fail('Back did not return to Now');
  // clicks on the panel over the rune bar stay on the panel; the Esc menu and the report take the keys while they are up
  await tab('Changed'); await p.mouse.click(800, 780); await sleep(100);
  if (await p.evaluate(() => window.wizardSim.menu.open)) fail('a click on the panel opened the rune keys under it');
  await p.keyboard.press('F9'); await sleep(1500); await p.keyboard.press('Escape'); await sleep(100);
  if (!(await covering())) fail('Esc for the report box closed the panel');
  await p.evaluate(() => window.wizardSim.menu.show()); await sleep(100); await p.keyboard.press('Escape'); await sleep(100);
  if (!(await covering()) || await p.evaluate(() => window.wizardSim.menu.open)) fail('Esc should close the menu over the panel, and only it');
  // the Tune button shuts it
  const bar = await p.evaluate(() => { const r = [...document.querySelectorAll('.dbg-bar button')].find((b) => b.textContent === 'Tune').getBoundingClientRect(); return [r.x + 5, r.y + 5]; });
  await p.mouse.click(...bar); await sleep(100);
  if (await covering()) fail('the Tune button did not close the panel');
  await p.keyboard.press('F2'); await sleep(200);

  // a knob writes the config, and Changed lists it
  await tab('Starred');
  await p.evaluate(() => { const n = document.querySelector('.tune-knob input[type=number]'); n.value = '1.2'; n.dispatchEvent(new Event('change', { bubbles: true })); });
  // typing a number, then straight to a page: one click is enough
  await p.$eval('.tune-knob input[type=number]', (n) => { n.focus(); n.select(); }); await p.keyboard.type('1.3');
  const at = await p.evaluate(() => { const b = [...document.querySelectorAll('.tune-tabb')].find((b) => b.firstChild.textContent === 'Changed'); b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return [r.x + 20, r.y + 12]; });
  await p.mouse.click(...at); await sleep(100);
  if (await p.$$eval('.tune-knob.chg', (x) => x.length) !== 1) fail('Changed does not list the one changed knob');
  await shot('changed');
  // the changes to try together: on and off as one, and the knob turned before stays
  const said = () => p.$eval('.tune-body .tune-line .tune-k', (x) => x.textContent), count = () => p.$eval('.tune-hash', (x) => x.textContent), press = (t) => p.evaluate((t) => [...document.querySelectorAll('.tune-main button')].find((b) => b.textContent === t).click(), t);
  await tab('Try together'); await sleep(100); await shot('together-off');
  await press('Turn on'); await sleep(100);
  if (await said() !== 'On' || !/^[2-9]/.test(await count())) fail(`the set did not turn on (${await said()}, ${await count()})`);
  await shot('together');
  await press('Turn off'); await sleep(100);
  if (await said() !== 'Off' || await count() !== '1 changed') fail(`the set did not turn off as one (${await said()}, ${await count()})`);
  await tab('Weapons & guards'); await sleep(100); await shot('weapons');
  await tab('Damage & healing'); await sleep(100); await shot('group');
  await tab('Enemies'); await sleep(100); await shot('enemies');
  await tab('URL options'); await sleep(100); await shot('options');

  // search from the keyboard, then the side view
  await p.keyboard.press('Slash'); await p.keyboard.type('burn'); await sleep(200);
  if (!(await p.$('.tune-knob'))) fail('the search found nothing for "burn"');
  await shot('search');
  await p.keyboard.press('Escape'); await sleep(50);
  if (!(await covering())) fail('the first Esc should only clear the search');
  await tab('Now');
  await p.click('.tune-size'); await p.mouse.move(500, 400); await steps(60);
  await shot('side');
  await p.keyboard.press('KeyF'); await steps(20);
  if (!(await queue())) fail('the side view should leave the keys to the game');
  await p.keyboard.press('Escape'); await p.click('.tune-size'); await sleep(100);
  await p.mouse.click(5, 450); await sleep(100);
  if (await covering()) fail('a click beside the panel did not close it');
  console.log('done', out);
} finally { await browser.close(); await stop(); }
