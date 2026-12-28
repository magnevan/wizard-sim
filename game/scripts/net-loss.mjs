// What a lossy line does to match packets on a WebRTC data channel, with the browser re-sending lost ones (what PeerJS
// opens) and without, and with packets skipped while the channel is backed up (what webrtc.ts does). Chrome talks to itself through a relay here that delays and drops UDP.
// Both ends send 30 packets a second (the game does while nothing changes) or 60 (while every input is a change), each with every input the other hasn't acknowledged. Counted is
// how long an input takes to be there, from the tick it was made. No build, no internet needed.
// Usage: node scripts/net-loss.mjs [--secs 40] [--game]   --game: only the game's own kind, at both rates        why: code/2026-12-28-match-packets-skip-a-full-line
import { createSocket } from 'node:dgram';
import { launchChrome } from './serve.mjs';

const at = process.argv.indexOf('--secs'), secs = at > 0 ? Number(process.argv[at + 1]) : 25, REPS = 3;
/** One way delay and its jitter (ms), the share of packets lost, and how many are lost in a row on average. */
const LINES = [
  { name: '100 ms, no loss', delay: 50, jitter: 5, loss: 0, burst: 1 },
  { name: '100 ms, 5 % lost', delay: 50, jitter: 15, loss: 0.05, burst: 1 },
  { name: '120 ms, 5 % in bursts', delay: 60, jitter: 30, loss: 0.05, burst: 4 },
  { name: '200 ms, 10 % lost', delay: 100, jitter: 30, loss: 0.1, burst: 1 },
  { name: '200 ms, 20 % lost', delay: 100, jitter: 30, loss: 0.2, burst: 1 },
  { name: '100 ms, silent 1 s in 8', delay: 50, jitter: 5, loss: 0, burst: 1, gap: [8000, 1000] },
];

let closed = false;
/** The game's are the second and the third. */
const KINDS = ['re-sends', 're-sends, skips', 're-sends, skips, 60', 'no re-sends', 'no re-sends, skips'].slice(...(process.argv.includes('--game') ? [1, 3] : []));

const socket = () => new Promise((done) => { const s = createSocket('udp4'); s.bind(0, '0.0.0.0', () => done(s)); });
/** Two sockets, each standing in for the far end; what one hears leaves by the other, late or never. */
async function relay(line) {
  const ends = [{ s: await socket(), peer: null }, { s: await socket(), peer: null }];
  const born = performance.now();
  ends.forEach((me, i) => {
    const other = ends[1 - i];
    let bad = false;
    me.s.on('message', (data, from) => {
      me.peer = from;
      if (line.on) { // the line is clean until the channel is up
        // two states, so that losses come `burst` long on average
        bad = bad ? Math.random() < 1 - 1 / line.burst : Math.random() < line.loss / (line.burst * (1 - line.loss));
        if (line.burst === 1) bad = Math.random() < line.loss;
        if (bad || (line.gap && (performance.now() - born) % line.gap[0] < line.gap[1])) return;
      }
      setTimeout(() => { if (other.peer && !closed) other.s.send(data, other.peer.port, other.peer.address); }, line.delay + Math.random() * line.jitter);
    });
  });
  return ends;
}

const browser = await launchChrome({ headless: true, protocolTimeout: 600_000, args: ['--no-proxy-server', '--disable-features=WebRtcHideLocalIpsWithMdns', '--disable-background-timer-throttling'] });
const page = await browser.newPage();
const relays = new Map();
await page.exposeFunction('relayTo', (key, end, port, address) => { const r = relays.get(key)[end]; r.peer = { port, address }; return r.s.address().port; });
await page.exposeFunction('lineOn', (key) => { relays.get(key).line.on = true; });

const runs = [];
for (const [i, line] of LINES.entries()) for (const kind of KINDS) for (let rep = 0; rep < REPS; rep++) {
  const key = `${i}${kind}${rep}`, l = { ...line };
  relays.set(key, Object.assign(await relay(l), { line: l }));
  runs.push({ key, kind, name: line.name });
}
const run = ({ key, kind }, ms) => page.evaluate(async (key, kind, ms) => {
  const pcs = [new RTCPeerConnection(), new RTCPeerConnection()];
  pcs.forEach((pc, i) => {
    pc.onicecandidate = async ({ candidate: c }) => {
      if (!c?.address || c.protocol !== 'udp' || c.address.includes(':')) return;
      await window.relayTo(key, i, c.port, c.address);
      const far = await window.relayPort(key, 1 - i);
      await pcs[1 - i].addIceCandidate({ candidate: `candidate:1 1 udp 2122260223 ${c.address} ${far} typ host`, sdpMid: '0', sdpMLineIndex: 0 });
    };
  });
  const skips = kind.includes('skips');
  const opts = !kind.startsWith('no') ? { ordered: false } : { ordered: false, maxRetransmits: 0 };
  const chans = pcs.map((pc) => pc.createDataChannel('m', { negotiated: true, id: 5, ...opts }));
  const strip = (d) => ({ type: d.type, sdp: d.sdp.replace(/a=candidate.*\r\n/g, '') });
  const offer = await pcs[0].createOffer(), answerer = pcs[1];
  await answerer.setRemoteDescription(strip(offer));
  const answer = await answerer.createAnswer();
  await pcs[0].setLocalDescription(offer); await pcs[0].setRemoteDescription(strip(answer)); await answerer.setLocalDescription(answer);
  await Promise.all(chans.map((c) => (c.readyState === 'open' ? null : new Promise((ok, no) => { c.onopen = ok; setTimeout(() => no(new Error('never opened')), 20000); }))));
  await window.lineOn(key);
  // the game's exchange (lockstep.ts): send from the first input not acknowledged, 9 bytes each before base64. An end
  // whose world is 60 ticks past the other's inputs stands still, and makes none.
  const TICK = 1000 / 60, t0 = performance.now(), ages = [], stood = [0, 0];
  const born = [[], []], have = [new Set(), new Set()], next = [0, 0], acked = [0, 0], due = [0, 0], sentAt = [0, 0];
  chans.forEach((c, i) => { c.onmessage = ({ data }) => {
    const now = performance.now() - t0, m = JSON.parse(data);
    acked[i] = Math.max(acked[i], m.ack);
    for (let t = m.first; t < m.first + m.n; t++) if (!have[i].has(t)) { have[i].add(t); ages.push(now - born[1 - i][t]); }
    while (have[i].has(next[i])) next[i]++;
  }; });
  await new Promise((end) => { let last = 0; const timer = setInterval(() => {
    const now = performance.now() - t0, dt = now - last;
    last = now;
    if (now > ms) { clearInterval(timer); end(); return; }
    chans.forEach((c, i) => {
      if (born[i].length - next[i] > 60) stood[i] += dt;
      else for (due[i] += dt; due[i] >= TICK; due[i] -= TICK) born[i].push(now - due[i] + TICK);
      if (skips && c.bufferedAmount > 0 && now - sentAt[i] < 500) return;
      const upto = born[i].length, first = Math.max(acked[i], upto - 120), n = upto - first;
      c.send(JSON.stringify({ ack: next[i], first, n, d: 'x'.repeat(Math.ceil((n * 9 * 4) / 3)) }));
      sentAt[i] = now;
    });
  }, kind.endsWith('60') ? 1000 / 60 : 33); });
  pcs.forEach((pc) => pc.close());
  ages.sort((a, b) => a - b);
  const q = (p) => Math.round(ages[Math.min(ages.length - 1, Math.floor(ages.length * p))]);
  return { median: q(0.5), p95: q(0.95), p99: q(0.99), worst: q(1), late: ages.filter((a) => a > 400).length / ages.length, waits: (stood[0] + stood[1]) / (2 * ms) };
}, key, kind, ms);
await page.exposeFunction('relayPort', (key, end) => relays.get(key)[end].s.address().port);

console.log(`${secs} s a line; how long an input takes to arrive (ms)\n`);
console.log('line                       channel               median      95 %    99 %   worst  over 0.4 s  match stands still');
const out = await Promise.all(runs.map((r) => run(r, secs * 1000).catch((e) => ({ error: e.message }))));
runs.forEach((r, k) => {
  const x = out[k], c = (v) => String(v).padStart(8);
  console.log(`${r.name.padEnd(26)} ${r.kind.padEnd(20)}${x.error ? `  ${x.error}` : `${c(x.median)}${c(x.p95)}${c(x.p99)}${c(x.worst)}${`${(x.late * 100).toFixed(1)} %`.padStart(11)}${`${(x.waits * 100).toFixed(1)} %`.padStart(12)}`}`);
});
closed = true;
await browser.close();
for (const r of relays.values()) for (const e of r) e.s.close();
