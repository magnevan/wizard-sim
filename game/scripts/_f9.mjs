import { writeFileSync } from 'node:fs';
import { launchChrome } from './serve.mjs';
const [port, land, out] = process.argv.slice(2), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launchChrome({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
  p.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 300)); });
  await p.evaluateOnNewDocument(() => { window.__reportUrl = 'https://reports.test/in'; });
  await p.setRequestInterception(true);
  let posted = null;
  p.on('request', (r) => { if (r.url().startsWith('https://reports.test/')) void r.fetchPostData().then((d) => { posted = d; return r.respond({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' }); }); else void r.continue(); });
  await p.goto(`http://localhost:${port}/?timerloop=1&renderscale=0.5#${land}`, { timeout: 120000 });
  await p.waitForFunction(() => !!window.wizardSim?.menu && window.wizardSim.world.clock[0] > 130, { timeout: 500000, polling: 500 });
  console.log('room', await p.evaluate(() => window.wizardSim.world.def.id));
  const state = () => p.evaluate(() => [...document.querySelectorAll('textarea')].filter((t) => t.getBoundingClientRect().height > 0).map((t) => t.placeholder.slice(0, 50) + ' | ' + t.value + ' | ' + t.parentElement.innerText.slice(0, 200)));
  await p.keyboard.press('F9'); await sleep(4000);
  await p.keyboard.type('Testing from a land'); await sleep(500);
  console.log('after F9', await state()); await p.screenshot({ path: `${out}-open.png` });
  await p.keyboard.press('Enter'); 
  for (let i = 0; i < 4 && !posted; i++) await sleep(1000);
  await sleep(1500); console.log('after Enter', await state(), await p.evaluate(() => [...document.querySelectorAll('.report-notice')].map((e) => e.textContent)));
  await p.screenshot({ path: `${out}-sent.png` });
  if (posted) { const r = JSON.parse(posted); console.log('posted KB', posted.length / 1024 | 0, 'picture', r.picture.length); writeFileSync(`${out}.json.gz`, Buffer.from(r.log, 'base64')); }
  else console.log('NOTHING POSTED');
  // F9 again closes what F9 opened
  await p.keyboard.press('F9'); await sleep(1500); const o = (await state()).length; await p.keyboard.press('F9'); await sleep(1000); console.log('F9 opens', o, 'then', (await state()).length);
} finally { await b.close(); }
