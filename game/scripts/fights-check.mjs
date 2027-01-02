// The fights to rate in headless Chrome, as a player meets them: the hall's book, its rules, the great door, how hard it looks, the fight, the rating, the
// builder's guess, watching it back, and the report that goes out (with that fight's recording alone); a picture of each card.
// Then two pages in one match: the host picks a fight, both are asked, both rate it, nobody's world stops, and the host goes on.
// Then the hall of doors (#lobby), alone and with a friend: the book turns the great door, everybody walks onto its step, the fight comes up, and there is a way back.
// Usage (after npm run build): node scripts/fights-check.mjs [--out dir] [--fight id] [--draw] [--only alone|steps|friends|hall|hall-friends] [--looks [--settle s]]
//   --draw   with the kit's art and drawn frames, for the pictures (slower)
//   --looks  instead of all that, a picture of every fight as it is first seen (looks-<id>.png), or of those --fight names (id,id); --settle: s waited first (4), more for models that load late, such as the war drum
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { ROOT, launchChrome, startPreview } from './serve.mjs';

const ROOT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, other) => { const i = args.indexOf(name); return i < 0 ? other : args[i + 1]; };
const out = resolve(opt('--out', 'shots')), id = opt('--fight', 'two-stones'), draw = args.includes('--draw');
mkdirSync(out, { recursive: true });
const fail = (msg) => { console.error('FAIL:', msg); process.exitCode = 1; };

const stop = await startPreview();
const browser = await launchChrome({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
try {
  const only = opt('--only');
  if (args.includes('--looks')) await looks();
  else {
    if (!only || only === 'alone') await alone();
    if (!only || only === 'steps') await steps();
    if (!only || only === 'friends') await friends();
    if (!only || only === 'hall') await hall(1);
    if (!only || only === 'hall-friends') await hall(2);
  }
  console.log(process.exitCode ? 'fights-check failed' : `fights-check ok; pictures in ${out}`);
} catch (err) { fail(err.stack ?? err); }
finally { await browser.close(); await stop?.(); }

/** Walks up the screen until the page's wizard stands on the great door's step. */
async function toStep(p) {
  await p.mouse.move(450, 60); await p.mouse.down();
  await p.waitForFunction(() => { const w = window.wizardSim.world, s = window.wizardSim.net?.seat ?? 0, d = w.def.markers.find((m) => m.id === 'door-0'); return w.bodies.y[s] < d.y + 5; }, { timeout: 40000, polling: 50 }).catch(() => { throw new Error('never came to the step'); });
  await p.mouse.up();
}
async function inHall(p) {
  await p.waitForFunction(() => window.wizardSim?.world.mode.id === 'lobby' && !!window.wizardSim.menu && !window.wizardSim.view.busy && !!document.querySelector('.cf')?.hidden, { timeout: 240000, polling: 100 }).catch(() => { throw new Error('never came to the hall'); });
}
/** Alone: opens the book. */
async function read(p) {
  await p.keyboard.press('x');
  await p.waitForFunction(() => { const c = document.querySelector('.cf'); return !c.hidden && c.innerText.includes('The book of fights'); }, { timeout: 20000, polling: 50 }).catch(() => { throw new Error('the book does not open'); });
}
/** Alone: once the great door has turned, by the test's hand onto its step, and through. */
async function goIn(p) {
  await p.waitForFunction(() => window.wizardSim.world.enc.state[1] > 0, { timeout: 20000, polling: 50 });
  await p.evaluate(() => { const w = window.wizardSim.world, d = w.def.markers.find((m) => m.id === 'door-0'); w.bodies.x[0] = d.x; w.bodies.y[0] = d.y + 3.6; });
  await p.waitForFunction(() => window.wizardSim.world.mode.id === 'challenge' && !window.wizardSim.view.busy, { timeout: 120000, polling: 100 }).catch(() => { throw new Error('the great door did not open'); });
}

async function looks() {
  const p = await browser.newPage();
  p.on('pageerror', (e) => fail('page error: ' + e.message));
  await p.setViewport({ width: 1280, height: 760, deviceScaleFactor: draw ? 2 : 1 });
  await p.evaluateOnNewDocument(() => { window.__reportUrl = 'https://reports.test/in'; });
  const src = readFileSync(join(ROOT_DIR, 'packages/sim/src/challenges/index.ts'), 'utf8');
  const all = [...src.matchAll(/from '\.\/([a-z0-9-]+)'/g)].flatMap(([, f]) => [...readFileSync(join(ROOT_DIR, `packages/sim/src/challenges/${f}.ts`), 'utf8').matchAll(/id: '([a-z0-9-]+)'/g)].map((m) => m[1]));
  for (const k of ['crowd', 'bows', 'knights', 'waves']) for (let n = 1; n <= 6; n++) all.push(`edge-${k}-${n}`); // (edge-1.ts puts its ids together)
  for (const f of args.includes('--fight') ? id.split(',') : all) {
    await p.goto('about:blank');
    await p.goto(`${ROOT}?timerloop=1&at=${f}#challenge`);
    await p.waitForFunction(() => window.wizardSim?.menu && !window.wizardSim.view.busy && document.querySelector('.cf')?.innerText.includes('How hard does this look?'), { timeout: 240000, polling: 200 });
    await new Promise((r) => setTimeout(r, 1000 * Number(opt('--settle', 4))));
    await p.screenshot({ path: join(out, `looks-${f}.png`) });
    console.log(f);
  }
}

async function alone() {
  const p = await browser.newPage();
  p.on('pageerror', (e) => fail('page error: ' + e.message));
  await p.setViewport({ width: 1280, height: 760, deviceScaleFactor: draw ? 2 : 1 });
  await p.evaluateOnNewDocument(() => { window.__reportUrl = 'https://reports.test/in'; });
  await p.setRequestInterception(true);
  const posted = [];
  let answer = { ok: false, error: 'closed for the test' };
  p.on('request', (req) => {
    if (!req.url().startsWith('https://reports.test/')) { void req.continue(); return; }
    void req.fetchPostData().then((d) => { posted.push(JSON.parse(d)); return req.respond({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(answer) }); });
  });
  const open = async () => {
    await p.goto('about:blank');
    await p.goto(`${ROOT}?timerloop=1${draw ? '' : '&kitart=0&norender=1'}#challenge`);
    // (the old address of the list leads to the hall)
    await p.waitForFunction(() => !!window.wizardSim?.menu && !window.wizardSim.view.busy && window.wizardSim.world.mode.id === 'lobby' && !!document.querySelector('.cf'), { timeout: 240000, polling: 200 });
  };
  const text = () => p.evaluate(() => { const c = document.querySelector('.cf'); return !c || c.hidden ? '' : c.innerText; });
  const tick = () => p.evaluate(() => window.wizardSim.world.clock[0]);
  const press = async (label) => {
    const hit = await p.evaluate((l) => { const b = [...document.querySelectorAll('.cf button, .cf-sign button')].find((x) => x.offsetParent !== null && x.innerText.trim().startsWith(l)); b?.click(); return !!b; }, label);
    if (!hit) fail(`no button "${label}" on: ${await text()}`);
  };
  const until = async (what, secs = 60) => {
    await p.waitForFunction((w) => { const c = document.querySelector('.cf'); return !!c && !c.hidden && c.innerText.includes(w); }, { timeout: secs * 1000, polling: 100 }, what)
      .catch(async () => { throw new Error(`"${what}" never came up; the card says: ${await text()}`); });
  };
  const still = async (name) => { await new Promise((r) => setTimeout(r, draw ? 2500 : 50)); await p.screenshot({ path: join(out, `fights-${name}.png`) }); };

  const rules = async (name) => { await press('Other rules'); await press(name); };
  const book = () => read(p), enter = () => goIn(p);
  const sign = () => p.evaluate(() => document.querySelector('.cf-sign span')?.textContent ?? ''), signed = (w) => p.waitForFunction((x) => document.querySelector('.cf-sign span')?.textContent.endsWith(x), { timeout: 60000, polling: 100 }, w).catch(async () => fail(`the sign does not end in "${w}": ${await sign()}`));
  await open();
  // the hall begins by the rules of the next sitting
  await signed(': New combat');
  await book(); await press("Today's");
  const t0 = await tick();
  await new Promise((q) => setTimeout(q, 400));
  if (await tick() !== t0) fail('the world ran on under the book');
  await still('list');
  const label = { 'two-stones': 'Two stones on the field', 'quiet-camp': 'They have not seen you', 'the-lane': 'A lane between rocks' }[id];
  if (!label) throw new Error(`give --fight one of the names this script knows, not ${id}`);
  await press(label); await enter();
  await until('How hard does this look?');
  const held = await tick();
  await new Promise((r) => setTimeout(r, 400));
  if (await tick() !== held) fail('the world ran on under the question');
  await still('looks');
  await p.keyboard.press('4');
  // they wait a moment, then walk: the replay begins at the walk
  await p.waitForFunction((t) => window.wizardSim.world.clock[0] > t + 180, { timeout: 120000, polling: 100 }, held);
  const walked = await tick();
  await p.mouse.move(640, 200); await p.mouse.down(); await new Promise((r) => setTimeout(r, 1200)); await p.mouse.up();
  await p.waitForFunction((t) => window.wizardSim.world.clock[0] > t + 420, { timeout: 240000, polling: 100 }, walked);
  await still('on');
  await press('Leave');
  await until('Back to the fight');
  await press('Back to the fight');
  // the fight's end, by the test's hand: everybody of every group falls
  await p.evaluate(() => { window.__beat = setInterval(() => { const b = window.wizardSim.world.bodies; for (let i = 4; i < b.kind.length; i++) if (b.kind[i] === 3) b.hp[i] = 0; }, 50); });
  await until('How hard was it?', 120);
  await p.evaluate(() => clearInterval(window.__beat));
  if (/guess/i.test(await text())) fail('the guess is told before the rating');
  const room = await p.evaluate(() => location.hash);
  await p.keyboard.press('3'); await p.keyboard.press('4');
  // (two feelings, and one taken back)
  await p.evaluate(() => { for (const q of ['Tested', 'Powerful', 'Clever', 'Clever']) [...document.querySelectorAll('.cf .felt button')].find((b) => b.textContent === q).click(); });
  await p.click('.cf textarea');
  const said = `Dash for 1 of the bows, or wait\n${'They walked after me and never spread out. '.repeat(40)}\nThe end`;
  await p.keyboard.type('Dash for 1 of the bows, or wait'); await p.keyboard.press('Enter');
  await p.evaluate((rest) => document.execCommand('insertText', false, rest), said.slice(said.indexOf('\n') + 1));
  await still('rate');
  // Esc only leaves the box, and Enter outside it doesn't send what is still being written
  await p.keyboard.press('Escape'); await p.keyboard.press('Enter');
  if (await p.evaluate(() => document.activeElement?.tagName) === 'TEXTAREA' || !/How hard was it/.test(await text())) fail(`Esc or Enter did more than leave the box: ${await text()}`);
  if (await p.evaluate(() => location.hash) !== room) fail('a number led to another room');
  // the pressure they felt: the fight waits for a click, then plays while the mouse's height draws
  const told = () => p.evaluate(() => document.querySelector('.cf-sign .told')?.textContent ?? ''), says = (w) => p.waitForFunction((x) => document.querySelector('.cf-sign .told')?.textContent.includes(x), { timeout: 60000, polling: 50 }, w).catch(async () => fail(`the sign does not say "${w}": ${await told()}`));
  await press('Draw it while'); await says('Click anywhere');
  await new Promise((r) => setTimeout(r, 600)); const waits = await tick(); await new Promise((r) => setTimeout(r, 400));
  if (await tick() !== waits) fail('the fight does not wait for the click');
  await still('draw-waits');
  await p.mouse.move(640, 700); await p.mouse.down(); await p.mouse.up();
  const drawnTo = async (s, y) => { await p.mouse.move(640, y); await p.waitForFunction((t) => window.wizardSim.world.clock[0] >= t, { timeout: 120000, polling: 20 }, waits + s * 60); };
  await drawnTo(1.5, 700); await drawnTo(3, 100); await still('draw');
  // a click stops it, and only then it can be left or gone back in; what the mouse does there isn't drawn
  if (await p.evaluate(() => [...document.querySelectorAll('.cf-sign button')].some((b) => b.offsetParent !== null))) fail('there are buttons to reach for while the line is drawn');
  await p.mouse.down(); await p.mouse.up(); await says('go on'); await p.mouse.move(640, 700); const held2 = await tick(); await new Promise((r) => setTimeout(r, 400));
  if (await tick() !== held2) fail('a click does not stop the drawing');
  await still('draw-stopped'); await press('Done'); await until('How hard was it?');
  if (!/Draw it again/.test(await text())) fail(`the card does not show the line: ${await text()}`);
  await still('drawn');
  await p.keyboard.down('Control'); await p.keyboard.press('Enter'); await p.keyboard.up('Control');
  await until('Did you face that choice?');
  await press('Partly');
  await p.type('.cf .why', 'I ran before I thought of it');
  await still('guess');
  // its log, with a note added to it
  await press('Log');
  await until('Made by');
  if (!/The game changed: /.test(await text()) || !/Rated: looks 4, hard 3, fun 4/.test(await text())) fail(`the log lacks a change or the rating: ${await text()}`);
  await p.type('.cf .write textarea', 'Easier 2 days later');
  await press('Save note');
  await until('Easier 2 days later');
  await p.waitForFunction(() => document.querySelector('.report-notice')?.textContent.includes('Note not sent'), { timeout: 30000, polling: 100 }).catch(() => fail('the note was not sent'));
  const note = JSON.parse(gunzipSync(Buffer.from(posted.at(-1).log, 'base64')).toString('utf8'));
  if (note.noted?.fight !== id || note.noted.words !== 'Easier 2 days later' || note.log) fail(`the note went out wrong: ${JSON.stringify(note.noted)}`);
  posted.length = 0;
  await p.evaluate((n) => { const at = 'wizard-sim-fights-unsent'; localStorage.setItem(at, JSON.stringify(JSON.parse(localStorage.getItem(at)).filter((k) => k.id !== n))); document.querySelectorAll('.report-notice').forEach((x) => x.remove()); }, note.id);
  await still('log');
  await press('Back');
  await until('Did you face that choice?');
  await press('Watch it back');
  await p.waitForFunction(() => document.querySelector('.cf-sign span')?.textContent.startsWith('Watching'), { timeout: 20000, polling: 50 });
  // it runs ahead to the walk by itself, in far less than the 3 s they stood there
  const began = Date.now();
  await p.waitForFunction((t) => window.wizardSim.world.clock[0] >= t - 65, { timeout: 60000, polling: 20 }, walked);
  if (!draw && Date.now() - began > 2000) fail(`the replay took ${Date.now() - began} ms to come to the first thing they did`);
  if (!/^0:0[0-2] /.test(await p.evaluate(() => document.querySelector('.cf-replay .time').textContent))) fail('the replay does not count from the first thing they did');
  const from = await tick();
  await press('Skip');
  await p.waitForFunction((t) => window.wizardSim.world.clock[0] >= t + 290, { timeout: 20000, polling: 20 }, from).catch(() => fail('the replay did not skip ahead'));
  await still('replay');
  await p.keyboard.press('ArrowLeft');
  await p.waitForFunction((t) => window.wizardSim.world.clock[0] < t + 200, { timeout: 20000, polling: 20 }, from).catch(() => fail('the replay did not go back'));
  await press('Stop');
  await until('Did you face that choice?');
  if (posted.length) fail('the rating went out before its card was left');
  await press('To the hall of doors');
  await inHall(p); await book();
  await until('1 of ');
  if (!/hard 3 \(guessed/.test(await text())) fail('the book does not say how the fight was rated');
  await p.keyboard.press('Escape');
  const great = () => p.evaluate(() => window.wizardSim.world.enc.state[1]);
  await p.waitForFunction(() => window.wizardSim.world.enc.state[1] > 0, { timeout: 10000, polling: 50 }).catch(() => fail('the great door was not left as it was'));
  await p.waitForFunction(() => document.querySelector('.report-notice')?.textContent.includes('not sent'), { timeout: 30000, polling: 100 });
  // what couldn't be sent goes on the next visit
  answer = { ok: true };
  await open();
  await p.waitForFunction(() => localStorage.getItem('wizard-sim-fights-unsent') === '[]', { timeout: 30000, polling: 100 }).catch(() => fail('the unsent rating was not sent on the next visit'));
  await book(); await until('1 of ');
  await still('list-after');
  // the same fight again by a trial's rules: on in the hall at once, and in the fight
  await rules('Both');
  await still('trial');
  await press(label); await signed(': Both'); await enter(); await signed('(trial: Both)');
  // other rules picked in the middle of a go wait for the next
  await press('Leave'); await until('Back to the fight');
  await press("Today's");
  await press('Back to the fight'); await new Promise((r) => setTimeout(r, 1000));
  if (!/trial: Both/.test(await sign())) fail('the go that was on changed its rules');
  await press('Leave'); await until('Back to the fight');
  await press('Begin it again'); await signed(label);
  // a sword that the rules put in your hands is there in the hall, and goes with them; the great door stays as it was
  const arm = () => p.evaluate(() => window.wizardSim.world.seats.weapon[0]);
  await press('Leave'); await until('Back to the fight'); await press('To the hall of doors'); await inHall(p);
  await signed(": Today's"); if (await arm()) fail("today's rules put a sword in their hands");
  await p.waitForFunction(() => window.wizardSim.world.enc.state[1] > 0, { timeout: 10000, polling: 50 });
  const turned = await great();
  await book(); await rules('Runes built into the sword'); await until('The book of fights');
  await p.waitForFunction(() => window.wizardSim.world.seats.weapon[0] > 0, { timeout: 20000, polling: 50 }).catch(() => fail('no sword in the hall by the rules that give one'));
  await still('sword');
  await p.keyboard.press('Escape');
  await p.waitForFunction((n) => window.wizardSim.world.enc.state[1] === n, { timeout: 10000, polling: 50 }, turned).catch(() => fail('the great door forgot its fight as the rules changed'));
  await book(); await rules('Both'); await until('The book of fights');
  await p.waitForFunction(() => !window.wizardSim.world.seats.weapon[0], { timeout: 20000, polling: 50 }).catch(() => fail('the sword stayed without its rules'));
  const after = posted.length;
  // another scenario, picked in the Esc menu, takes the sign off the screen
  const showing = () => p.evaluate(() => ['.cf', '.cf-sign'].some((q) => getComputedStyle(document.querySelector(q)).display !== 'none'));
  await p.keyboard.press('Escape'); await p.waitForFunction(() => document.querySelector('.cf').hidden, { timeout: 10000, polling: 50 });
  await p.keyboard.press('Escape');
  const focused = () => p.evaluate(() => { const m = window.wizardSim.menu; return m.nav.focus === 'items' ? m.items[m.nav.item]?.label ?? '' : ''; });
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowRight');
  for (let i = 0; i < 40 && !(await focused()).startsWith('The practice ground'); i++) await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => window.wizardSim.world.def.id === 'practice' && !window.wizardSim.view.busy && !window.wizardSim.menu.open, { timeout: 120000, polling: 200 })
    .catch(async () => { throw new Error(`the practice ground never came up from the menu (on "${await focused()}")`); });
  await new Promise((r) => setTimeout(r, 4000));
  if (await showing()) fail('the book stayed up on the practice ground');
  await still('left');
  const kept = await p.evaluate(async () => (await window.wizardSim.log.file(false)).legs.at(-1).tunes.at(-1)?.map ?? {});
  if (Object.keys(kept).length) fail(`the trial went along out of the room: ${JSON.stringify(kept)}`);
  if (posted.length !== after) fail('leaving sent something');
  const r = JSON.parse(gunzipSync(Buffer.from(posted.at(-1).log, 'base64')).toString('utf8'));
  if (posted.length !== 2 || posted[0].id !== posted[1].id) fail(`${posted.length} posts, not the same report twice`);
  const want = { id, looks: 4, hard: 3, fun: 4, met: 'partly', why: 'I ran before I thought of it', knew: false, end: 'won', words: said };
  if (r.rated?.felt?.join() !== 'Powerful,Tested') fail(`the report says it felt ${r.rated?.felt}`);
  // (low for a second and a half, then high)
  const line = r.rated?.line?.v ?? [];
  if (line.length < 11 || line[2] > 30 || line.at(-1) !== 100 || !/They drew the pressure/.test(r.note)) fail(`the report has their line as ${JSON.stringify(r.rated?.line)}`);
  for (const [k, v] of Object.entries(want)) if (r.rated?.[k] !== v) fail(`the report's ${k} is ${r.rated?.[k]}, not ${v}`);
  if (!posted.at(-1).text.includes('Why: I ran before I thought of it')) fail('the text sent lacks why');
  if (r.log?.legs.length !== 1 || r.log.legs[0].checkpoint !== id && r.about.checkpoint !== id) fail('the report does not hold that one fight');
  if (!posted.at(-1).picture) fail('no picture went with it');
  console.log(posted.at(-1).text.split('\n').slice(0, 14).join('\n'));
  await p.evaluate(() => localStorage.clear());
  await p.close();
}

/** Two steps of one kind, picked by hand: one won, one lost, which is asked about. The kind is laid to rest, so none of it is offered. */
async function steps() {
  const p = await browser.newPage(), posted = [];
  p.on('pageerror', (e) => fail('page error: ' + e.message));
  await p.setViewport({ width: 1280, height: 800 });
  await p.evaluateOnNewDocument(() => { window.__reportUrl = 'https://reports.test/in'; });
  await p.setRequestInterception(true);
  p.on('request', (req) => {
    if (!req.url().startsWith('https://reports.test/')) { void req.continue(); return; }
    void req.fetchPostData().then((d) => { posted.push(JSON.parse(d)); return req.respond({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' }); });
  });
  const until = (w, secs = 120) => p.waitForFunction((x) => { const c = document.querySelector('.cf'); return !!c && !c.hidden && c.innerText.includes(x); }, { timeout: secs * 1000, polling: 100 }, w)
    .catch(async () => { throw new Error(`"${w}" never came up; the card says: ${await p.evaluate(() => document.querySelector('.cf')?.innerText)}`); });
  const press = async (l) => { if (!await p.evaluate((x) => { const b = [...document.querySelectorAll('.cf button')].find((q) => q.innerText.trim().startsWith(x) && !/^\d\. /.test(q.innerText.trim())); b?.click(); return !!b; }, l)) fail(`no button "${l}"`); }; // (a digit and a stop is one of the play session's)
  const still = async (name) => { await new Promise((r) => setTimeout(r, draw ? 2500 : 50)); await p.screenshot({ path: join(out, `fights-${name}.png`) }); };
  // the fight's end by the test's hand: all of them fall, or the wizard does
  const end = async (won) => {
    await until('How hard does this look?'); await p.keyboard.press('0');
    await p.evaluate((w) => { window.__end = setInterval(() => { const b = window.wizardSim.world.bodies; if (!w) b.hp[0] = -b.maxHp[0]; else for (let i = 4; i < b.kind.length; i++) if (b.kind[i] === 3) b.hp[i] = 0; }, 50); }, won);
    await until('How hard was it?');
    await p.evaluate(() => clearInterval(window.__end));
  };
  await p.goto(`${ROOT}?timerloop=1${draw ? '' : '&kitart=0&norender=1'}#challenge`);
  await inHall(p); await read(p); await press("Today's");
  if (/Next: A goblin crowd/.test(await p.evaluate(() => document.querySelector('.cf').innerText))) fail('a kind laid to rest is offered');
  await press('3'); await goIn(p); await end(true);
  if (/Could you have won it/.test(await p.evaluate(() => document.querySelector('.cf').innerText))) fail('a won fight is asked about as a lost one');
  await p.keyboard.press('2'); await p.keyboard.press('3'); await p.keyboard.press('Enter');
  await until('won step 3');
  await press('To the hall of doors'); await inHall(p); await read(p); await press('5'); await goIn(p); await end(false);
  await until('Could you have won it?'); await press('Maybe, with practice');
  await p.keyboard.press('5'); await p.keyboard.press('2');
  await still('step-lost');
  await p.keyboard.press('Enter');
  await until('won step 3, lost step 5');
  const card = await p.evaluate(() => document.querySelector('.cf').innerText);
  if (/Next: A goblin crowd/.test(card)) fail('a kind laid to rest is offered after a fight of it');
  if (!/The choice it was meant to force/.test(card)) fail('the guess of a kind laid to rest is kept back');
  await still('step-guess');
  await press('To the hall of doors'); await inHall(p); await read(p);
  await still('step-list');
  await p.waitForFunction(() => localStorage.getItem('wizard-sim-fights-unsent') === '[]', { timeout: 30000, polling: 100 }).catch(() => fail('a step was not sent'));
  const r = JSON.parse(gunzipSync(Buffer.from(posted.at(-1).log, 'base64')).toString('utf8'));
  if (r.rated?.id !== 'edge-crowd-5' || r.rated.end !== 'lost' || r.rated.could !== 'practice') fail(`the lost step went out as ${JSON.stringify(r.rated)}`);
  await p.evaluate(() => localStorage.clear());
  await p.close();
}

async function friends() {
  const [a, b] = await Promise.all([browser.newPage(), browser.newPage()]), posted = [];
  const wait = (p, f, secs, arg) => p.waitForFunction(f, { timeout: secs * 1000, polling: 100 }, arg);
  for (const p of [a, b]) {
    p.on('pageerror', (e) => fail('page error: ' + e.message));
    await p.setViewport({ width: 900, height: 620 });
    await p.evaluateOnNewDocument(() => { window.__reportUrl = 'https://reports.test/in'; });
    await p.setRequestInterception(true);
    p.on('request', (req) => {
      if (!req.url().startsWith('https://reports.test/')) { void req.continue(); return; }
      void req.fetchPostData().then((d) => { posted.push(JSON.parse(gunzipSync(Buffer.from(JSON.parse(d).log, 'base64')).toString('utf8'))); return req.respond({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' }); });
    });
  }
  await Promise.all([a, b].map((p) => p.goto(`${ROOT}?timerloop=1&net=bc&kitart=0&norender=1#lobby`, { waitUntil: 'domcontentloaded', timeout: 180000 })));
  await Promise.all([a, b].map((p) => wait(p, () => !!window.wizardSim?.net && !window.wizardSim.view.busy, 120)));
  const co = async (p, act) => { await wait(p, (x) => !!document.querySelector(`#netplay [data-act="${x}"]`), 20, act); await p.evaluate((x) => document.querySelector(`#netplay [data-act="${x}"]`).click(), act); };
  await co(a, 'toggle'); await co(b, 'toggle'); await co(a, 'host'); await co(b, 'join');
  await wait(a, () => window.wizardSim.net.joinedPlayers?.length === 2, 15);
  await co(a, 'start');
  await Promise.all([a, b].map((p) => wait(p, () => window.wizardSim.net.state === 'playing', 20)));
  await co(a, 'toggle'); await co(b, 'toggle');
  const card = (p) => p.evaluate(() => { const c = document.querySelector('.cf'), s = document.querySelector('.cf-sign'); return `${c && !c.hidden ? c.innerText : ''}|${s && !s.hidden ? s.innerText : ''}`; });
  const says = (p, what, secs = 20) => wait(p, (x) => [...document.querySelectorAll('.cf, .cf-sign')].some((e) => !e.hidden && e.innerText.includes(x)), secs, what)
    .catch(async () => { throw new Error(`${p === a ? 'host' : 'guest'}: "${what}" never came up; it shows: ${await card(p)}`); });
  const press = async (p, label) => {
    if (!await p.evaluate((l) => { const x = [...document.querySelectorAll('.cf button, .cf-sign button')].find((y) => y.offsetParent !== null && !y.disabled && y.innerText.trim().startsWith(l)); x?.click(); return !!x; }, label)) fail(`${p === a ? 'host' : 'guest'}: no button "${label}" on ${await card(p)}`);
  };
  const tick = (p) => p.evaluate(() => window.wizardSim.world.clock[0]);
  await a.keyboard.press('x'); await says(a, 'The book of fights');
  await a.screenshot({ path: join(out, 'fights-friends-list.png') });
  await press(a, 'Both ends of a passage');
  await Promise.all([a, b].map((p) => toStep(p)));
  await Promise.all([says(a, 'How hard does this look?'), says(b, 'How hard does this look?')]);
  const t0 = await tick(b);
  await b.screenshot({ path: join(out, 'fights-friends-looks.png') });
  await a.keyboard.press('4'); await b.keyboard.press('2');
  // the host walks up to them, and nobody fights back, so it is soon lost, on both pages
  await a.mouse.move(700, 280); await a.mouse.down(); await new Promise((r) => setTimeout(r, 2500)); await a.mouse.up();
  await Promise.all([says(a, 'How hard was it?', 90), says(b, 'How hard was it?', 90)]);
  const t1 = await tick(b);
  if (t1 <= t0) fail('the match stood still');
  await a.keyboard.press('5'); await a.keyboard.press('2'); await a.keyboard.press('Enter');
  await says(a, 'Did you face that choice?');
  // the guest has answered but not saved when the host goes on: it counts all the same
  await b.keyboard.press('3'); await b.keyboard.press('4');
  await b.screenshot({ path: join(out, 'fights-friends-rate.png') });
  if (await tick(b) <= t1) fail('the match stood still under the rating');
  await press(a, 'Next: ');
  await Promise.all([says(a, 'A drum at either end'), says(b, 'A drum at either end')]);
  for (let k = 0; k < 100 && posted.length < 2; k++) await new Promise((r) => setTimeout(r, 100));
  const said = posted.map((r) => r.rated).sort((x, y) => x.seat - y.seat).map((r) => `${r.id} seat ${r.seat} of ${r.players}: ${r.looks} ${r.hard} ${r.fun} ${r.end}`);
  console.log(said.join('\n'));
  if (said.join() !== 'an-end-each seat 0 of 2: 4 5 2 lost,an-end-each seat 1 of 2: 2 3 4 lost') fail('the two ratings are not what the two players said');
  if (posted.some((r) => r.log?.legs.length !== 1 || !r.log.legs[0].match)) fail("a friend's report does not hold that one match");
  const off = await Promise.all([a, b].map((p) => p.evaluate(() => window.wizardSim.net.session.desyncs.length)));
  if (off.some(Boolean)) fail(`desyncs: ${off.join(', ')}`);
}

async function hall(n) {
  const pages = await Promise.all(Array.from({ length: n }, () => browser.newPage())), [a] = pages, each = (f) => Promise.all(pages.map(f));
  const wait = (p, what, f, secs, arg) => p.waitForFunction(f, { timeout: secs * 1000, polling: 50 }, arg).catch(async () => { throw new Error(`${p === a ? 'first' : 'second'} page: never ${what}; it shows: ${await p.evaluate(() => `${location.hash} ${document.querySelector('.cf')?.innerText.slice(0, 200)}`)}`); });
  const click = async (p, label) => { if (!await p.evaluate((l) => { const x = [...document.querySelectorAll('.cf button')].find((y) => y.offsetParent !== null && !y.disabled && y.innerText.trim().startsWith(l)); x?.click(); return !!x; }, label)) fail(`no button "${label}" in the hall`); };
  const says = (p, what, secs = 30) => wait(p, `said "${what}"`, (x) => { const c = document.querySelector('.cf'); return !!c && !c.hidden && c.innerText.includes(x); }, secs, what);
  const shut = (p) => p.evaluate(() => !document.querySelector('.cf') || document.querySelector('.cf').hidden);
  const walk = toStep;
  for (const p of pages) { p.on('pageerror', (e) => fail('page error: ' + e.message)); await p.setViewport({ width: 900, height: 620 }); }
  await each((p) => p.goto(`${ROOT}?timerloop=1${n > 1 ? '&net=bc' : ''}&kitart=0&norender=1#lobby`, { waitUntil: 'domcontentloaded', timeout: 180000 }));
  await each((p) => wait(p, 'loaded', () => !!window.wizardSim?.menu && !window.wizardSim.view.busy && window.wizardSim.world.mode.id === 'lobby' && !!document.querySelector('.cf'), 120));
  if (n > 1) {
    const co = async (p, act) => { await wait(p, `offered ${act}`, (x) => !!document.querySelector(`#netplay [data-act="${x}"]`), 20, act); await p.evaluate((x) => document.querySelector(`#netplay [data-act="${x}"]`).click(), act); };
    const b = pages[1];
    await co(a, 'toggle'); await co(b, 'toggle'); await co(a, 'host'); await co(b, 'join');
    await wait(a, 'saw the friend', () => window.wizardSim.net.joinedPlayers?.length === 2, 15);
    await co(a, 'start'); await each((p) => wait(p, 'played', () => window.wizardSim.net.state === 'playing', 20));
    await co(a, 'toggle'); await co(b, 'toggle');
  }
  if (!await shut(a)) fail('the book lies open before anybody reads it');
  // the last page to come turns the book: anybody may
  const reader = pages.at(-1);
  await reader.keyboard.press('x'); await says(reader, 'The book of fights');
  await reader.screenshot({ path: join(out, `fights-hall-book-${n}.png`) });
  await reader.keyboard.press('Escape'); await new Promise((r) => setTimeout(r, 300));
  if (!await shut(reader)) fail('Esc does not close the book');
  await reader.keyboard.press('x'); await says(reader, 'The book of fights'); await click(reader, 'Two stones on the field');
  await each((p) => wait(p, 'saw the great door turn', () => window.wizardSim.world.enc.state[1] > 0, 15));
  if (!await shut(reader)) fail('the book stays open once it is turned');
  await walk(a);
  if (n > 1) { await new Promise((r) => setTimeout(r, 2500)); if (await a.evaluate(() => window.wizardSim.world.mode.id) !== 'lobby') fail('the door did not wait for the friend'); await walk(pages[1]); }
  await each((p) => says(p, 'How hard does this look?', 60));
  const name = await a.evaluate(() => document.querySelector('.cf').innerText);
  if (!name.includes('Two stones on the field')) fail(`the door led to ${name.slice(0, 80)}`);
  await each((p) => p.keyboard.press('0')); await wait(a, 'showed the sign', () => [...document.querySelectorAll('.cf-sign button')].some((b) => b.offsetParent !== null && b.innerText.trim() === 'Leave'), 20);
  await a.evaluate(() => [...document.querySelectorAll('.cf-sign button')].find((b) => b.innerText.trim() === 'Leave').click());
  await says(a, 'Back to the fight'); await click(a, 'To the hall of doors');
  await each((p) => wait(p, 'came back to the hall', () => window.wizardSim.world.mode.id === 'lobby' && !window.wizardSim.view.busy, 60));
  if (n > 1) {
    // (the host picks New combat in the book: the hall begins anew by it on both pages, the friend can only read which it is, and the fight behind the door goes by it)
    const sign = (x) => [...document.querySelectorAll('.cf-sign')].some((s) => !s.hidden && s.innerText.includes(x)), b = pages[1], rules = 'New combat, with a sword of your runes and a shield you hold up';
    await each((p) => wait(p, 'showed the rules of the hall', sign, 20, 'Rules in the hall: Today'));
    await b.keyboard.press('x'); await says(b, 'Whoever hosts picks them'); await b.keyboard.press('Escape');
    if (await b.evaluate(() => [...document.querySelectorAll('.cf-sign button')].some((x) => x.offsetParent !== null))) fail('the friend is offered to change the rules');
    await a.keyboard.press('x'); await says(a, 'The book of fights'); await click(a, 'Other rules'); await click(a, rules); // (no picture here: it would hold up a page that has just begun a match, and the friend would drop it)
    await each((p) => wait(p, 'had the rules in force', () => window.wizardSim.world.mode.id === 'lobby' && !window.wizardSim.view.busy && [0, 1].every((s) => window.wizardSim.world.seats.weapon[s] > 0), 40));
    await says(a, rules); await a.keyboard.press('Escape');
    await each((p) => wait(p, 'named the rules', sign, 20, rules));
    await each((p) => wait(p, 'had the great door turned again', () => window.wizardSim.world.enc.state[1] > 0, 20));
    await Promise.all(pages.map((p) => walk(p)));
    // (how hard it looks was asked the first time)
    await each((p) => wait(p, 'came to the fight again', () => window.wizardSim.world.mode.id === 'challenge', 60));
    await each((p) => wait(p, 'named the rules in the fight', sign, 20, `trial: ${rules}`)); await b.screenshot({ path: join(out, 'fights-hall-rules-fight.png') });
    if ((await each((p) => p.evaluate(() => window.wizardSim.net.session.desyncs.length))).some(Boolean)) fail('desyncs by the picked rules');
  }
  if (n > 1) { const off = await each((p) => p.evaluate(() => window.wizardSim.net.session.desyncs.length)); if (off.some(Boolean)) fail(`desyncs in the hall: ${off.join(', ')}`); }
  console.log(`the hall of doors, ${n === 1 ? 'alone' : 'with a friend'}: book, door, fight and back`);
  await each((p) => p.close());
}
