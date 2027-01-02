// The lobby in real Chrome, start to finish: page A opens a room from the start page, B comes by the invite link, A picks
// the practice ground and starts, both load, and the match begins for both at once. Their link goes quiet for a while and
// comes back: the match goes on. Then C comes mid-match and is brought
// in by the host's next scenario, B reloads and gets its seat back, and A (the host) closes its page: the room goes on and
// its link still works.
// Usage (after npm run build):
//   node scripts/lobby-e2e.mjs                 BroadcastChannel between the pages, nothing drawn, no GPU (npm run check:lobby)
//   node scripts/lobby-e2e.mjs --webrtc        real WebRTC through PeerJS's public signalling server
//   ... --signal <host:port>                   WebRTC with a PeerJS server of your own there (TLS), in place of the public one
//                                              (and a STUN server of the script's, so the start page finds the room without its code)
//   ... --shots <dir>                          screenshots of the lobby on the way
// Exit code 0 on success.
import { createSocket } from 'node:dgram';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, launchChrome, startPreview } from './serve.mjs';

const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const signal = arg('--signal'), shots = arg('--shots');
const webrtc = process.argv.includes('--webrtc') || !!signal;
const fail = (msg) => { console.error('FAIL:', msg); process.exitCode = 1; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (shots) mkdirSync(shots, { recursive: true });

/** What step a hang was in. */
const step = (s) => console.log(`${(performance.now() / 1000).toFixed(1)}s ${s}`);
/** Just enough of a STUN server: it tells every page that the internet sees it at 203.0.113.7, as one router would. */
const stun = signal ? createSocket('udp4') : null;
stun?.on('message', (m, from) => {
  const xor = [203, 0, 113, 7].map((b, i) => b ^ m[4 + i]), port = from.port ^ m.readUInt16BE(4);
  stun.send(Buffer.concat([Buffer.from([1, 1, 0, 12]), m.subarray(4, 20), Buffer.from([0, 0x20, 0, 8, 0, 1, port >> 8, port & 255, ...xor])]), from.port, from.address);
});
stun?.bind(19302);
const stop = await startPreview();
const browser = await launchChrome({
  headless: true, protocolTimeout: 120_000,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    ...(signal ? [`--host-resolver-rules=MAP 0.peerjs.com:443 ${signal}`, '--ignore-certificate-errors', '--no-proxy-server', '--disable-features=WebRtcHideLocalIpsWithMdns'] : [])],
});
step('browser up');
/** A page of this browser. With the script's own STUN server, pages ask that one (Chrome's host rules don't reach WebRTC's lookups). */
const newPage = async () => {
  const p = await browser.newPage();
  if (stun) await p.evaluateOnNewDocument(() => {
    const Real = window.RTCPeerConnection;
    window.RTCPeerConnection = class extends Real { constructor(c) { super({ ...c, iceServers: [{ urls: 'stun:127.0.0.1:19302' }] }); } };
  });
  return p;
};
const OPTS = `&timerloop=1&kitart=0&norender=1${webrtc ? '' : '&net=bc'}`;
const wait = (p, f, what, ...args) => p.waitForFunction(f, { timeout: 60_000, polling: 100 }, ...args).catch(async () => { throw new Error(`timed out: ${what}: ${await p.evaluate(() => { const g = window.wizardSim, n = g?.net; return JSON.stringify(n ? { state: n.state, waiting: n.waiting, wait: n.waitView(), message: n.message, busy: g.view.busy, tick: n.session?.tick } : document.body.innerText.slice(0, 600)); })}`); });
const open = async (join_, name) => {
  const p = await newPage();
  await p.setViewport({ width: 1100, height: 700 });
  p.on('pageerror', (e) => fail(`${name}: page error: ${e.message}`));
  await p.goto(`${ROOT}?join=${join_}${OPTS}`, { waitUntil: 'domcontentloaded' });
  // (found and filled in one go: who joins a match that is on sees the lobby for a moment only)
  await p.waitForFunction((n) => { const e = document.querySelector('#lb-name'); if (!e) return false; e.value = n; e.dispatchEvent(new Event('input')); return true; }, { timeout: 60_000, polling: 20 }, name);
  return p;
};
/** A click by script: a real one waits for the page to be drawn, which a page behind another never is. */
const press = (p, sel) => p.$eval(sel, (e) => e.click());
const playing = (p, what) => { step(`waiting: ${what}`); return wait(p, () => { const n = window.wizardSim?.net; return n?.state === 'playing' && !n.waiting && n.session.tick > 30; }, what); };
const seen = (p) => p.evaluate(() => { const n = window.wizardSim.net, s = n.session; return { match: n.match, seat: n.seat, players: n.players, room: n.roomName, tick: s.tick, desyncs: s.desyncs.length, names: n.lobbyView().seats.map((x) => `${x.name} ${x.status}`), message: n.message }; });
/** The pages play one match, in step. A page that has just come in may still be catching up: it gets CATCH_UP ms for that, and the line says how long it took. */
const APART = 90, CATCH_UP = 20_000;
const together = async (label, ...pages) => {
  await sleep(2000);
  const from = performance.now(), gap = (x) => Math.max(...x.map((y) => y.tick)) - Math.min(...x.map((y) => y.tick));
  let all = await Promise.all(pages.map(seen)), took = 0;
  const first = gap(all);
  while (gap(all) > APART && took < CATCH_UP) { await sleep(250); all = await Promise.all(pages.map(seen)); took = performance.now() - from; }
  if (took) console.log(`${label} ${first} ticks apart at first, ${gap(all)} after ${(took / 1000).toFixed(1)} s more`);
  console.log(label, JSON.stringify(all.map(({ match: _m, ...x }) => x)));
  if (new Set(all.map((x) => x.match)).size !== 1) fail(`${label}: different matches`);
  if (all.some((x) => x.desyncs)) fail(`${label}: desync`);
  if (gap(all) > APART) fail(`${label}: still apart (${all.map((x) => x.tick)}) after ${CATCH_UP / 1000} s`);
  return all;
};
/** The link between the pages goes quiet for `ms`, and what they said meanwhile lands all at once after it (WebRTC sends lost messages again). */
const outage = async (ms, meanwhile, ...pages) => {
  await Promise.all(pages.map((p) => p.evaluate(() => {
    const bus = window.wizardSim.net.bus, emit = bus.emit, held = [];
    bus.emit = (...m) => { held.push(m); };
    window.heal = () => { bus.emit = emit; for (const m of held) bus.emit(...m); };
  })));
  const from = performance.now();
  await meanwhile();
  await sleep(ms - (performance.now() - from));
  await Promise.all(pages.map((p) => p.evaluate(() => window.heal())));
};
const shoot = async (p, name) => { if (!shots) return; await p.bringToFront(); await p.screenshot({ path: join(shots, `${name}.png`) }); };

try {
  const front = await newPage();
  await front.goto(ROOT);
  await front.waitForSelector('.together .host'); // the page is built by a script that can land after the load event
  if (await front.$eval('.together .host', (a) => a.getAttribute('href')) !== './?join=new') fail('the start page has no way into a room');
  await shoot(front, 'start-page');
  await front.close();
  step('start page seen');

  const a = await open('new', 'Ada');
  await a.waitForSelector('.lb-code');
  const code = await a.$eval('.lb-code', (e) => e.textContent);
  if (!new RegExp(`join=${code}(&|$)`).test(a.url())) fail(`the address is not the invite (${a.url()})`);
  step(`room ${code} open`);
  if (webrtc) { // the start page of somebody on the same network finds the room, and loses it when the host hides it
    const c = await newPage();
    await c.setViewport({ width: 1100, height: 700 });
    await c.goto(ROOT);
    const listed = (on) => wait(c, (r, want) => !!document.querySelector(`.near [data-room="${r}"]`) === want, `the start page ${on ? 'shows' : 'drops'} the room on this network`, code, on);
    await listed(true);
    await wait(c, () => /Ada's room.*1 of 4 wizards/.test(document.querySelector('.near').textContent), "the room's name and size");
    await shoot(c, 'near');
    await wait(a, () => !!document.querySelector('.lb-near-tick'), 'the host can hide the room');
    await press(a, '.lb-near-tick'); await listed(false);
    // the choice is kept for the next room, which must still offer the way back
    const n = await open('new', 'Ada');
    await n.waitForSelector('.lb-near-tick');
    if (await n.$eval('.lb-near-tick', (e) => e.checked)) fail('a hidden room did not stay hidden for the next one');
    await n.close();
    await press(a, '.lb-near-tick'); await listed(true);
    if (await c.$eval(`[data-room="${code}"]`, (e) => e.getAttribute('href')) !== `./?join=${code}`) fail('the room on this network is not a way in');
    await c.close();
    step('found without its code');
  }
  const b = await open(code, 'Bo');
  await wait(b, () => document.querySelectorAll('.lb-seat:not(.free)').length === 2, 'B in the room');
  await press(a, '[data-scenario="practice"]');
  await wait(b, () => /practice ground/i.test(document.querySelector('.lb-place.on')?.textContent ?? ''), "B sees A's pick");
  await wait(a, () => /Bo/.test(document.body.textContent), "A sees B's name");
  await shoot(a, 'host'); await shoot(b, 'guest');
  step('both in the lobby');
  if (await b.$('.lb-start')) fail('B can start the match, and is not the host');
  await press(a, '.lb-start');
  await Promise.all([playing(a, 'A playing'), playing(b, 'B playing')]);
  const first = await together('started:', a, b);
  if (first.some((x) => x.room !== 'practice' || x.players !== 2)) fail('not the match that was picked');

  // The connection goes quiet for long enough that each page gives the other up: the match goes on, it doesn't start over.
  const before = await seen(a);
  // Nothing goes on there, so nobody stands still meanwhile: each page plays on past the second after which a fight would wait.
  await outage(4000, () => Promise.all([a, b].map(async (p) => {
    const at = (await seen(p)).tick;
    await wait(p, (t) => window.wizardSim.net.session.tick > t + 100, 'playing on through the silence', at);
    if (await p.evaluate(() => /Waiting for/.test(document.querySelector('.wp-late')?.textContent ?? ''))) fail('waits for the other in a quiet stretch');
  })), a, b);
  await sleep(4000);
  await Promise.all([playing(a, 'A after 4 s of silence, nothing going on'), playing(b, 'B after 4 s of silence, nothing going on')]);
  await together('the link was gone for 4 s, nothing going on:', a, b);

  // As in a fight: while it stands still, each page says whom it waits for.
  for (const p of [a, b]) await p.evaluate(() => { window.wizardSim.net.session.quiet = () => false; });
  await outage(4000, () => Promise.all([[a, 'Bo'], [b, 'Ada']].map(([p, name]) => wait(p, (n) => document.querySelector('.wp-late')?.textContent.startsWith(`Waiting for ${n}`), `the line that ${name} is waited for`, name))), a, b);
  for (const p of [a, b]) if (await p.evaluate(() => /Waiting for/.test(document.querySelector('.wp-late').textContent))) fail('still says whom it waits for, after the drop');
  await sleep(4000);
  await Promise.all([playing(a, 'A after 4 s of silence'), playing(b, 'B after 4 s of silence')]);
  const after = await together('the link was gone for 4 s:', a, b);
  if (after[0].match !== before.match || after[0].tick < before.tick) fail('the match started over after 4 s of silence');
  if (after.some((x) => x.names.some((n) => !/ (you|here)$/.test(n)))) fail('a seat stayed empty after 4 s of silence');

  const c = await open(code, 'Cy');
  await wait(c, () => /playing now/.test(document.body.textContent), 'C sees the match is on');
  await wait(a, () => window.wizardSim.net.lobbyView().waiting.includes('Cy'), 'A sees C waiting');
  await a.evaluate(() => window.wizardSim.net.switchRoom('court'));
  await Promise.all([playing(a, 'A in the court'), playing(b, 'B in the court'), playing(c, 'C playing')]);
  await together('with a third:', a, b, c);

  await b.reload({ waitUntil: 'domcontentloaded' });
  await playing(b, 'B back in the match');
  const back = await together('after B reloaded:', a, b, c);
  if (back[1].seat !== 1) fail(`B came back in seat ${back[1].seat + 1}, not 2`);

  await a.close();
  await wait(c, () => window.wizardSim.net.lobbyView().seats[0].status === 'gone', "the host's seat empties");
  await sleep(4000); // the next host takes the room's code
  const d = await open(code, 'Di');
  await playing(d, 'D in by the same link, after the host left');
  const last = await together('the host left, a new friend came:', b, c, d);
  if (last[2].seat !== 0) fail(`D took seat ${last[2].seat + 1}, not the empty one`);
  if (!process.exitCode) console.log(`OK: ${webrtc ? 'WebRTC' : 'BroadcastChannel'} lobby: opened, joined by link, started together, a late friend came in, a reload and the host leaving were survived`);
} catch (e) {
  fail(e.stack ?? e);
} finally {
  await browser.close();
  stun?.close();
  stop();
}
