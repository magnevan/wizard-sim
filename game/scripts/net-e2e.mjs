// End-to-end co-op test in real Chrome: two pages host, join and start a match through the
// Co-op panel, both players act (keys and mouse), and the script checks they run the same match.
// Then: page A plays over a simulated slow link (the Network test), and page B reloads mid-match,
// is dropped, and rejoins its seat.
// Usage (after npm run build), on the 3D game (index.html):
//   node scripts/net-e2e.mjs --gpu            BroadcastChannel between the two pages (offline, fast)
// (Over WebRTC, through the lobby: scripts/lobby-e2e.mjs.)
//   node scripts/net-e2e.mjs --norender      the same, with no drawing and no GPU (npm run check:net:headless)
// --gpu runs Chrome on the real GPU: two 3D pages drawn on software GL can't hold 60 ticks a second. --norender needs no
// GPU (the pages never draw; why: code/2026-12-14-headless-net-check) and is the one CI runs on every PR.
// (--3d is still accepted, and does nothing: the 3D game is the only one.)
// Exit code 0 on success; prints what each page saw.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, launchChrome, startPreview } from './serve.mjs';

/** --gpu: Chrome on the real GPU (D3D11), not SwiftShader: two 3D pages on software GL can't hold 60 ticks a second. */
const gpu = process.argv.includes('--gpu');
/** --norender: the page never draws (?norender=1), so no GPU is needed and software GL holds 60 ticks a second: the CI-able netcode check. */
const norender = process.argv.includes('--norender');
/** The game's scenarios are the court, the infirmary and the practice ground: the match starts in the court and moves to the practice ground. */
const roomArg = process.argv.indexOf('--room'), moveTo = roomArg > 0 ? process.argv[roomArg + 1] : 'practice'; // --room trip: another scenario to move to
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (msg) => { console.error('FAIL:', msg); process.exitCode = 1; };

const urlArg = process.argv.indexOf('--url');
const base = urlArg > 0 ? process.argv[urlArg + 1] : ROOT;
const stop = urlArg > 0 ? () => {} : await startPreview();
const browser = await launchChrome({
  headless: true,
  protocolTimeout: 180_000,
  args: [
    ...(gpu ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
    // Both pages must keep running at full speed, as two visible windows would.
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
  ],
});
try {
  // the court as its greybox (kitart=0): the art's build blocks a page for longer than the check's polling waits, and
  // this is a test of the netcode, not of the art
  const url = `${base}?timerloop=1&net=bc&kitart=0${norender ? '&norender=1' : ''}#court`; // small and light: two pages share one machine
  const [a, b] = await Promise.all([browser.newPage(), browser.newPage()]);
  for (const p of [a, b]) {
    await p.setViewport({ width: 640, height: 400 }); p.on('pageerror', (e) => console.error('page error:', e.message));
    // The longest the page's event loop went without running a timer (ms, since the last net() read): a
    // page that stalls past the game's 2.5 s silence limit is dropped by design, and this says so.
    await p.evaluateOnNewDocument(() => { const g = (window.__gap = { max: 0, last: performance.now() }); setInterval(() => { const n = performance.now(); g.max = Math.max(g.max, n - g.last); g.last = n; }, 50); });
  }
  // the page's load event waits on its loading screen's blocking work (see loaded): navigations end at the DOM, loaded() does the rest
  const nav = { waitUntil: 'domcontentloaded', timeout: 180000 };
  await Promise.all([a.goto(url, nav), b.goto(url, nav)]);
  const net = (p) => p.evaluate(() => {
    const n = window.wizardSim?.net, s = n?.session, stall = Math.round(window.__gap?.max ?? 0);
    if (window.__gap) window.__gap.max = 0;
    return n && { state: n.state, seat: n.seat, players: n.players, rtt: Math.round(n.rtt), message: n.message, tick: s ? s.world.clock[0] : -1, gone: s ? [0, 1].map((p) => s.isGone(s.tick, p)) : [], lag: s ? s.lag : 0, desyncs: s ? s.desyncs.length : 0, waited: s ? s.waitedTicks : 0, replayed: s ? s.replayed : 0, status: n.bus?.status ?? '', stall };
  });
  // Click through the DOM, not the mouse: the panel re-renders every half second. Waits poll on a
  // timer: a headless page that is not in front never runs requestAnimationFrame, Puppeteer's default.
  const click = async (p, act) => {
    console.log('click', act);
    await p.waitForFunction((a) => !!document.querySelector(`#netplay [data-act="${a}"]`), { timeout: 20000, polling: 100 }, act)
      .catch(async (e) => { console.log('panel:', await p.evaluate(() => document.getElementById('netplay')?.outerHTML.slice(0, 300) ?? 'none')); throw e; });
    await p.evaluate((a) => document.querySelector(`#netplay [data-act="${a}"]`).click(), act);
  };
  // Loaded means past the loading screen (view.busy, loading-screen.ts): the shader warm-up blocks the page for tens
  // of seconds with two pages on one GPU, and the Co-op panel stays empty until it ends.
  const loaded = (p) => p.waitForFunction(() => !!window.wizardSim?.net && !window.wizardSim.view.busy, { timeout: 180000, polling: 100 });
  await Promise.all([loaded(a), loaded(b)]);

  console.log('pages loaded');
  // Open the panels, host, join.
  await click(a, 'toggle'); await click(b, 'toggle');
  await click(a, 'host');
  await b.waitForSelector('#netplay [data-act="join"]', { timeout: 10000 });
  await click(b, 'join');
  await a.waitForFunction(() => window.wizardSim.net.joinedPlayers?.length === 2 || window.wizardSim.net['joinedPlayers']?.length === 2, { timeout: 15000, polling: 100 }).catch(() => {});
  console.log('joined');
  await click(a, 'start');
  await Promise.all([a.waitForFunction(() => window.wizardSim.net.state === 'playing', { timeout: 15000, polling: 100 }), b.waitForFunction(() => window.wizardSim.net.state === 'playing', { timeout: 15000, polling: 100 })]);
  console.log('started:', await net(a), await net(b));

  // Both players act: B walks with the mouse (hold LMB right of its wizard), A queues fire and casts.
  const bx0 = await a.evaluate(() => window.wizardSim.net.session.world.bodies.x[1]);
  await b.mouse.move(600, 200); await b.mouse.down();
  await a.keyboard.press('KeyF'); await a.mouse.move(500, 150); await a.mouse.down({ button: 'right' });
  await sleep(2500);
  await b.mouse.up(); await a.mouse.up({ button: 'right' });
  await sleep(2500);

  const [na, nb] = [await net(a), await net(b)];
  console.log('A', na); console.log('B', nb);
  const bx1 = await a.evaluate(() => window.wizardSim.net.session.world.bodies.x[1]);
  // Same match: both advanced, no desync; A saw B's wizard move; B's keyboard reached B's game.
  if (na.tick < 200 || nb.tick < 200) fail(`ticks too low (${na.tick}, ${nb.tick}): the match stalled`);
  if (Math.abs(na.tick - nb.tick) > 90) fail(`pages drifted apart (${na.tick} vs ${nb.tick})`);
  if (na.desyncs || nb.desyncs) fail('desync reported');
  if (!(bx1 > bx0 + 1)) fail(`A didn't see B's wizard walk (x ${bx0.toFixed(2)} -> ${bx1.toFixed(2)})`);
  const casts = await b.evaluate(() => Array.from(window.wizardSim.net.session.world.bodies.hp.slice(0, 2), (v) => Math.round(v)));
  console.log('wizard hp as B sees it', casts.join(', '));
  const fast = na.rtt;

  // 2. A slow link: page A pretends to be far away (the Network test section's values).
  const LAG = 150;
  const pings0 = await a.evaluate((lag) => { const n = window.wizardSim.net, l = n.link; l.lag = lag; l.jitter = 40; l.loss = 3; return n.rttSamples; }, LAG);
  await b.mouse.move(40, 200); await b.mouse.down();
  await sleep(4000);
  await b.mouse.up();
  await sleep(1500);
  // A pings once a second, and a ping or its pong can be lost: wait for two round trips measured after the lag was set
  // (the first may have left before it), then the latest must have taken the whole added lag at least (each half is
  // held back by lag / 2 plus jitter, never less). The panel's smoothed rtt climbs to it over several pings.
  const pinged = await a.waitForFunction((n0) => window.wizardSim.net.rttSamples >= n0 + 2, { timeout: 20000, polling: 100 }, pings0).then(() => true, () => false);
  const [sa, sb] = [await net(a), await net(b)];
  const rttLast = await a.evaluate(() => window.wizardSim.net.rttLast);
  console.log('slow link: A', sa, 'B', sb, `latest round trip ${Math.round(rttLast)} ms`);
  if (!pinged) fail('no round trip measured over the slow link in 20 s');
  else if (rttLast < LAG) fail(`the simulated lag didn't show in the round trip (${rttLast.toFixed(1)} ms, under the added ${LAG} ms)`);
  if (sa.desyncs || sb.desyncs) fail('desync over the slow link');
  if (Math.abs(sa.tick - sb.tick) > 90) fail(`pages drifted apart over the slow link (${sa.tick} vs ${sb.tick}; A: "${sa.message}", B: "${sb.message}"; longest stall A ${sa.stall} ms, B ${sb.stall} ms)`);

  // 2b. Still on the slow link: how remote aim is guessed. B walks to a spot and back with the mouse
  // still (the cursor rests on the floor while the wizard moves), once per guess; A counts its rewinds.
  const rewinds = {};
  for (const mode of ['relative', 'world']) {
    // as the panel's switch does (a page whose session is gone fails below, not with a TypeError here)
    await Promise.all([a, b].map((p) => p.evaluate((m) => { const n = window.wizardSim.net; n.aimPrediction = m; if (n.session) n.session.aimPrediction = m; }, mode)));
    if ((await net(a)).tick < 0 || (await net(b)).tick < 0) throw new Error(`a page left the match on the slow link: A "${(await net(a)).message}", B "${(await net(b)).message}"`);
    const r0 = await a.evaluate(() => { const s = window.wizardSim.net.session; return { t: s.tick, replayed: s.replayed, checked: s.guesses.checked, wrong: s.guesses.wrong }; });
    for (const x of [600, 40]) { await b.mouse.move(x, 200); await b.mouse.down(); await sleep(2000); await b.mouse.up(); }
    await sleep(800);
    const r1 = await a.evaluate(() => { const s = window.wizardSim.net.session; return { t: s.tick, replayed: s.replayed, checked: s.guesses.checked, wrong: s.guesses.wrong }; });
    const secs = (r1.t - r0.t) / 60;
    rewinds[mode] = { perS: Math.round((r1.replayed - r0.replayed) / secs), wrongPct: Math.round(((r1.wrong - r0.wrong) * 100) / Math.max(1, r1.checked - r0.checked)) };
  }
  const [ca, cb] = [await net(a), await net(b)];
  console.log(`slow link, B walking with the mouse still: A rewound ${rewinds.relative.perS} ticks/s guessing aim as before (${rewinds.relative.wrongPct}% of guesses wrong), ${rewinds.world.perS} ticks/s in world space (${rewinds.world.wrongPct}% wrong)`);
  if (ca.desyncs || cb.desyncs) fail('desync while comparing aim guesses');

  // 2c. Cheats, still on the slow link, from both pages' own Tools panels: A gives B a rune, B turns god mode on for
  // everyone and spawns an enemy. Both pages end with the same.
  const press = async (p, sel) => { await p.waitForSelector(sel, { timeout: 15000 }); await p.evaluate((q) => document.querySelector(q).click(), sel); };
  const cheats = (p) => p.evaluate(() => { const w = window.wizardSim.net.session.world; return { flags: [...w.cheats.flags].join(), runes: [...w.cheats.runes].join(), enemies: w.bodies.kind.filter((k) => k === 3).length }; });
  const c0 = await cheats(a);
  await Promise.all([a, b].map((p) => p.evaluate(() => { window.wizardSim.tools.toggle(); })));
  await press(a, '[data-who="1"]'); await press(a, '[data-rune="take-sigil"]'); await press(a, '[data-rune="give-arcane"]');
  await press(b, '[data-cheat="god"]'); await press(b, '[data-cheat="spawn"]');
  await sleep(2000);
  const [xa, xb] = [await cheats(a), await cheats(b)];
  console.log('cheats: A', xa, 'B', xb);
  if (JSON.stringify(xa) !== JSON.stringify(xb)) fail('the pages disagree about the cheats');
  if (xa.flags !== '2,2,2,2') fail(`god mode is not on for everyone (${xa.flags})`);
  if (!/[1-9]/.test(xa.runes) || xa.runes === c0.runes) fail("A's rune cheats did not run");
  if (xa.enemies !== c0.enemies + 1) fail(`B's one enemy: ${c0.enemies} -> ${xa.enemies}`);
  if ((await net(a)).desyncs || (await net(b)).desyncs) fail('desync after cheats');
  await Promise.all([a, b].map((p) => p.evaluate(() => { window.wizardSim.tools.toggle(); })));

  // 2d. The Tune panel's changes to try together (tune/sets.ts), from the host's button for the first of them, "New combat": both pages play by them, also in the next room (3b).
  const together = (p) => p.evaluate(() => { const n = window.wizardSim.net; return n.tuneOn === n.tunes.length - 1 ? n.tuning['hunt.block'] : 'waiting'; });
  const setButton = (text) => a.evaluate((t) => [...document.querySelectorAll('.tune-main button')].find((x) => x.textContent === t).click(), text);
  await a.evaluate(() => window.wizardSim.tune.toggle());
  await a.waitForSelector('.tune-tabb', { timeout: 20000 });
  await a.evaluate(() => [...document.querySelectorAll('.tune-tabb')].find((x) => x.firstChild.textContent === 'Try together').click());
  for (const [text, want] of [['Turn on', 12], ['Turn off', undefined], ['Turn on', 12]]) {
    await setButton(text);
    await sleep(2000);
    const [ta, tb] = [await together(a), await together(b)];
    console.log(`changes to try together, "${text}": ${ta ?? 'no'} small ones surround A, ${tb ?? 'no'} B`);
    if (ta !== want || tb !== want) fail(`"${text}" did not reach both pages`);
  }
  if ((await net(a)).desyncs || (await net(b)).desyncs) fail('desync after the changes to try together');
  await a.evaluate(() => window.wizardSim.tune.toggle());
  await a.evaluate(() => { const l = window.wizardSim.net.link; l.lag = 0; l.jitter = 0; l.loss = 0; });

  // 3. B reloads mid-match: A drops it (the seat shows as gone), then B rejoins its seat.
  await b.reload(nav);
  await loaded(b);
  await a.waitForFunction(() => { const s = window.wizardSim.net.session; return s.isGone(s.tick, 1); }, { timeout: 15000, polling: 100 });
  const ta = (await net(a)).tick;
  console.log('A dropped B at about tick', ta);
  await click(b, 'toggle');
  await b.waitForFunction(() => /Rejoin/.test(document.querySelector('#netplay [data-act="join"]')?.textContent ?? ''), { timeout: 15000, polling: 100 });
  await click(b, 'join');
  await b.waitForFunction(() => window.wizardSim.net.state === 'playing', { timeout: 20000, polling: 100 });
  const rb = await net(b);
  console.log('B rejoined:', rb);
  if (rb.seat !== 1) fail(`B came back in seat ${rb.seat + 1}, not 2`);
  await sleep(1500); // B catches up
  const rx0 = await a.evaluate(() => window.wizardSim.net.session.world.bodies.x[1]);
  await b.mouse.move(600, 200); await b.mouse.down();
  await sleep(2500);
  await b.mouse.up();
  await sleep(2000);
  const [ra, rb2] = [await net(a), await net(b)];
  const rx1 = await a.evaluate(() => window.wizardSim.net.session.world.bodies.x[1]);
  console.log('after rejoin: A', ra, 'B', rb2);
  if (ra.desyncs || rb2.desyncs) fail('desync after the rejoin');
  if (ra.gone[1]) fail('A still sees seat 2 as gone');
  if (Math.abs(ra.tick - rb2.tick) > 90) fail(`the rejoined page didn't catch up (${ra.tick} vs ${rb2.tick})`);
  if (!(Math.abs(rx1 - rx0) > 1)) fail(`A didn't see the rejoined wizard walk (x ${rx0.toFixed(2)} -> ${rx1.toFixed(2)})`);

  // 3b. The host moves the match to the practice ground from the Esc menu's Scenarios: B follows into the new match.
  const before = await a.evaluate(() => window.wizardSim.net.match);
  const moved = await a.evaluate((m) => window.wizardSim.net.switchRoom(m), moveTo);
  if (!moved) fail('the host could not switch the scenario');
  await b.waitForFunction((m) => { const n = window.wizardSim.net; return n.state === 'playing' && n.match !== m.before && n.roomName === m.to; }, { timeout: 15000, polling: 100 }, { before, to: moveTo })
    .catch(() => fail(`B did not follow the host into ${moveTo}`));
  await b.mouse.move(600, 200); await b.mouse.down();
  await sleep(2000);
  await b.mouse.up();
  await sleep(1000);
  const [ma, mb] = [await net(a), await net(b)];
  console.log(`after the move to ${moveTo}: A`, ma, 'B', mb);
  if (ma.desyncs || mb.desyncs) fail('desync after the scenario switch');
  if (ma.tick < 60 || Math.abs(ma.tick - mb.tick) > 90) fail(`the moved match did not run in step (${ma.tick} vs ${mb.tick})`);
  if ((await together(a)) !== 12 || (await together(b)) !== 12) fail('the changes to try together did not come along to the next room');
  const roomB = await b.evaluate(() => window.wizardSim.net.roomName);
  if (roomB !== moveTo) fail(`B's page plays ${roomB}, not ${moveTo}`);

  // 3c. The match logs a report would carry (client match-log.ts): each page's replays to the world that page had, and
  // the two agree. The leg is the match before the move, slow link, drop and rejoin included.
  const tmp = mkdtempSync(join(tmpdir(), 'net-e2e-'));
  try {
    const files = await Promise.all([a, b].map(async (p, i) => {
      const log = await p.evaluate(() => window.wizardSim.log.file()), out = join(tmp, `${i}.json`);
      writeFileSync(out, JSON.stringify({ kind: 'wizard-sim-report', v: 1, id: `R-${i}`, note: '', made: '', commit: 'test', sim: '', about: { where: { name: '', id: '' }, rows: [], machine: [] }, log }));
      return { out, leg: log.legs.findIndex((l) => l.match === before) + 1 };
    }));
    const read = execFileSync(process.execPath, [join(import.meta.dirname, 'read-report.mjs'), files[0].out, '--leg', String(files[0].leg), '--against', files[1].out], { encoding: 'utf8' });
    console.log(read.split('\n').filter((l) => /^(## Leg|Same|Parts|Can't|Inputs|Worlds|The other)|is (gone|back|quiet)$/.test(l)).join('\n'));
    if (/^(Parts|Can't)/m.test(read) || !/^Same as/m.test(read)) fail("a match log doesn't replay to the world its page had");
    if (!/^Inputs are the same/m.test(read) || !/^Worlds are the same at all [1-9]/m.test(read)) fail("the two pages' match logs differ");
  } finally { rmSync(tmp, { recursive: true, force: true }); }

  // 4. B's page hitches for 3.5 s (its loop and its messages both stall, as a frozen tab's would). A
  // rightly drops it; B, catching up, must see that the silence was its own and not drop A in turn
  // (it would be its own coordinator then, and its "drop" would kick the host out of the match).
  await b.evaluate(() => { const t = performance.now(); while (performance.now() - t < 3500); });
  await sleep(3000);
  const [ha, hb] = [await net(a), await net(b)];
  console.log('after B hitched: A', ha, 'B', hb);
  if (ha.state !== 'playing' || ha.tick < 0) fail(`the host left the match after B's hitch: "${ha.message}"`);
  if (ha.tick < ma.tick + 200) fail(`the host stalled after B's hitch (tick ${ma.tick} -> ${ha.tick})`);
  if (hb.state === 'playing' && !ha.gone[1]) console.log('(A kept B: the hitch was under the drop limit)');
  else if (hb.state === 'playing') fail('B still plays but A dropped it');
  if (!process.exitCode) console.log(`OK: BroadcastChannel match ran in both pages (rtt ${fast} ms; ${Math.round(rttLast)} ms with the simulated link), B rejoined after a reload, followed the host to ${moveTo}, and a hitch on B didn't drop the host`);
} catch (e) {
  fail(e.stack ?? e);
} finally {
  await browser.close();
  stop();
}
