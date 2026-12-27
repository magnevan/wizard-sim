// The report box in real Chrome: F9 opens it and pauses the sim; typing (digits too) stays in the box and
// doesn't switch rooms, from the first key after F9 on the first open (the box's chunk is held back while those
// keys are pressed); Esc closes it without opening the menu; Enter closes it and play goes on while
// what the box showed is sent; a refusal says why and Try again sends the same report; and
// the match log that was sent replays to the same world (read-report.mjs); the GitHub button opens a pre-filled issue
// URL and puts the frame on the clipboard; screenshots of the open box.
// Usage (after npm run build): node scripts/report-check.mjs [--out dir]
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ROOT, launchChrome, startPreview } from './serve.mjs';

const outArg = process.argv.indexOf('--out');
const out = resolve(outArg > 0 ? process.argv[outArg + 1] : 'shots');
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (msg) => { console.error('FAIL:', msg); process.exitCode = 1; };

const stop = await startPreview();
const browser = await launchChrome({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  await browser.defaultBrowserContext().overridePermissions(new URL(ROOT).origin, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']);
  const p = await browser.newPage();
  p.on('pageerror', (e) => fail('page error: ' + e.message));
  await p.setViewport({ width: 1280, height: 800 });
  await p.evaluateOnNewDocument(() => { window.__reportUrl = 'https://reports.test/in'; window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; });
  // the box's chunk waits for release(), so the first keys are pressed while it still loads
  let release, held = false;
  const gate = new Promise((ok) => { release = ok; });
  await p.setRequestInterception(true);
  const posted = [];
  let answer = { ok: true };
  // the inbox answers when let: it is slow in life
  let slow = Promise.resolve();
  p.on('request', (req) => {
    if (req.url().startsWith('https://reports.test/')) {
      if (req.method() !== 'POST') fail(`the report was sent with ${req.method()} (a preflight the receiver can't answer?)`);
      void req.fetchPostData().then(async (d) => { posted.push(d); await slow; return req.respond({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(answer) }); });
      return;
    }
    if (/\/report-[^/]*\.js$/.test(new URL(req.url()).pathname)) { held = true; void gate.then(() => req.continue()); }
    else void req.continue();
  });
  await p.goto(`${ROOT}?timerloop=1&at=free&kitart=0&norender=1#infirmary`);
  await p.waitForFunction(() => !!window.wizardSim?.menu, { timeout: 90000, polling: 100 });
  const st = () => p.evaluate(() => ({ tick: window.wizardSim.world.clock[0], menu: window.wizardSim.menu.open, hash: location.hash }));
  const field = () => p.evaluate(() => document.querySelector('textarea')?.value ?? null);
  // some play for the log first (two seconds of it, however slow the machine)
  await p.waitForFunction(() => window.wizardSim.world.clock[0] > 130, { timeout: 120000, polling: 100 });

  await p.keyboard.press('F9');
  await p.keyboard.type('Maul clipz');
  await p.keyboard.press('Backspace');
  await p.keyboard.type('s the robe 8 times');
  const a = await st(); await sleep(500); const b = await st();
  if (!held) fail('the box\'s chunk was never asked for (is it still named report-*.js?), so first-open typing went untested');
  if (await field() !== null) fail('the box was there before its chunk arrived');
  if (a.tick !== b.tick) fail(`the sim kept running while the box loaded (${a.tick} -> ${b.tick})`);
  if (b.hash !== '#infirmary') fail(`typing while the box loaded switched the room to ${b.hash}`);
  release();
  await p.waitForFunction(() => !!document.querySelector('textarea'), { timeout: 10000, polling: 20 });
  await p.keyboard.type(' and 1 more');
  await sleep(200);
  const first = await field();
  if (first !== 'Maul clips the robe 8 times and 1 more') fail(`typed right after F9 on the first open, the box holds ${JSON.stringify(first)}`);
  // the field lost the focus (a click on the game): the next key goes back into it
  await p.evaluate(() => document.activeElement?.blur());
  await p.keyboard.type('!');
  await sleep(100);
  if (await field() !== `${first}!`) fail(`a key pressed with the field unfocused was lost: ${JSON.stringify(await field())}`);
  const c = await st(); await sleep(300);
  if (c.tick !== (await st()).tick) fail('the sim kept running under the open box');
  if (c.hash !== '#infirmary') fail(`typing switched the room to ${c.hash}`);
  await p.screenshot({ path: join(out, 'report-box.png') });

  await p.keyboard.press('Escape');
  await sleep(300);
  const d = await st();
  if (d.menu) fail('Esc in the box opened the menu');
  await p.waitForFunction((t) => window.wizardSim.world.clock[0] > t, { timeout: 15000, polling: 50 }, d.tick).catch(() => fail('the sim stayed paused after the box closed'));

  // Enter sends the report where __reportUrl says
  await p.keyboard.press('F9');
  await sleep(300);
  if (await field() !== '') fail(`the box reopened holding ${JSON.stringify(await field())}`);
  await p.keyboard.press('Enter');
  await sleep(200);
  if (posted.length) fail('an empty report was sent');
  await p.keyboard.type('Second note');
  await p.keyboard.down('Shift'); await p.keyboard.press('Enter'); await p.keyboard.up('Shift');
  await p.keyboard.type('More detail here');
  await p.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'Read all of it').click());
  await p.waitForFunction(() => document.querySelector('pre')?.textContent.includes('More detail here'), { timeout: 10000, polling: 50 });
  await p.screenshot({ path: join(out, 'report-text.png') });
  const shown = await p.evaluate(() => document.querySelector('pre').textContent);
  const says = (text, ms = 20000) => p.waitForFunction((t) => [...document.querySelectorAll('.report-notice')].some((e) => e.textContent.includes(t)), { timeout: ms, polling: 50 }, text);
  const boxShown = () => p.evaluate(() => document.querySelector('textarea').getBoundingClientRect().height > 0);
  answer = { ok: false, error: 'the inbox is full for now' };
  let letAnswer; slow = new Promise((ok) => { letAnswer = ok; });
  await p.keyboard.press('Enter');
  if (await boxShown()) fail('the box stayed open while the report was sent');
  await says('Sending your report').catch(() => fail('nothing says the report is being sent'));
  const e = await st();
  await p.waitForFunction((t) => window.wizardSim.world.clock[0] > t + 10, { timeout: 15000, polling: 50 }, e.tick).catch(() => fail('the sim did not run while the report was sent'));
  await p.screenshot({ path: join(out, 'report-sending.png') });
  letAnswer();
  await says('Report not sent: the inbox is full for now').catch(() => fail('a refused report did not say so'));
  await p.screenshot({ path: join(out, 'report-refused.png') });
  answer = { ok: true };
  const again = await p.evaluate(() => { const r = [...document.querySelectorAll('.report-notice button')].find((b) => b.textContent === 'Try again').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await p.mouse.click(...again);
  if (await p.evaluate(() => document.activeElement?.tagName === 'BUTTON')) fail('Try again kept the focus: Space and Enter would press it');
  await says('Report sent, thank you').catch(() => fail('a sent report did not say so'));
  await p.screenshot({ path: join(out, 'report-sent.png') });
  if (posted.length === 2 && JSON.parse(posted[0]).id !== JSON.parse(posted[1]).id) fail('Try again sent it under another id');
  if (posted.length !== 2) fail(`expected two posts (one refused), got ${posted.length}`);
  const sent = JSON.parse(posted.at(-1));
  // the time it was made is the only line that may differ from what the player read
  const same = (t) => t.replace(/^Made: .*$/m, '');
  if (same(sent.text) !== same(shown)) fail('what was sent is not what the box showed');
  if (!sent.picture.startsWith('/9j/')) fail('no JPEG with the report');
  if (!/^Standing at: -?[\d.]+, -?[\d.]+ \(to start there: \?at=here:-?[\d.]+,-?[\d.]+#infirmary\)$/m.test(sent.text)) fail('the report does not say where the party stands');
  const report = join(out, 'report.json.gz');
  writeFileSync(report, Buffer.from(sent.log, 'base64'));
  console.log(`sent ${sent.id}: ${Math.round(posted.at(-1).length / 1024)} KB, log ${Math.round((sent.log.length * 0.75) / 1024)} KB`);
  const read = execFileSync(process.execPath, [join(import.meta.dirname, 'read-report.mjs'), report], { encoding: 'utf8' });
  if (!/Same as the player's world throughout \([1-9]/.test(read)) fail(`the sent match does not replay:\n${read.slice(-1500)}`);
  await p.waitForFunction(() => !document.querySelector('.report-notice'), { timeout: 15000, polling: 100 }).catch(() => fail('the notice stayed after the report was sent'));

  // the GitHub button: a pre-filled issue, the picture on the clipboard
  await p.keyboard.press('F9');
  await sleep(300);
  await p.keyboard.type('Third note');
  await p.keyboard.down('Shift'); await p.keyboard.press('Enter'); await p.keyboard.up('Shift');
  await p.keyboard.type('Even more');
  await p.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'GitHub issue').click());
  await sleep(500);
  const opened = await p.evaluate(() => window.__opened);
  if (opened.length !== 1) fail(`expected one issue page, got ${opened.length}`);
  const u = new URL(opened[0] ?? 'about:blank');
  const title = u.searchParams.get('title'), body = u.searchParams.get('body') ?? '', labels = u.searchParams.get('labels');
  console.log('title:', title, '| labels:', labels);
  if (!u.href.startsWith('https://github.com/magnevan/wizard-sim/issues/new')) fail('wrong repo URL');
  if (title !== 'Third note') fail('title is not the first line');
  if (!body.includes('Even more')) fail('the second line is missing from the body');
  if (!/checkpoint `[a-z-]+`/.test(body)) fail('no checkpoint in the body');
  if (!/commit `[0-9a-f]{7,}/.test(body)) fail('no commit in the body');
  await sleep(1500);
  const clip = await p.evaluate(async () => { try { const items = await navigator.clipboard.read(); return items.flatMap((i) => i.types); } catch (e) { return ['error: ' + e.message]; } });
  console.log('clipboard:', clip.join(', '));
  if (!clip.includes('image/png')) fail('no screenshot on the clipboard');
  if (!process.exitCode) console.log('report box OK');
} finally {
  await browser.close();
  stop();
}
