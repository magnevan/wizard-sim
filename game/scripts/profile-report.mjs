// The HTML report of one profile run (imported by scripts/profile.mjs; reportHtml(run) returns a standalone page).
// The frames stacked by part across the run (hover: one frame's parts and counters), the enemies and draw calls on a
// strip under it, the parts table (self and inclusive ms), the GPU passes, the worst frames (click: find it), and with
// --cpuprof the heaviest functions. Dark, the dataviz skill's documented categorical steps in their order.

const STACK = [
  { label: 'sim', color: '#338ced' },
  { label: 'render', color: '#e76624' },
  { label: 'effects', color: '#00a888' },
  { label: 'bodies', color: '#d28e05' },
  { label: 'draw, rest', color: '#e24d8b' },
  { label: 'GPU wait', color: '#0aac23' },
  { label: 'other', color: '#9887ef' },
];

export function reportHtml(run) {
  const data = JSON.stringify({ run: { ...run, dump: undefined }, dump: run.dump, stack: STACK }).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Profile: ${esc(run.bench)} (${esc(run.label)})</title>
<style>
.viz-root { color-scheme: dark; --surface-1: #191919; --surface-2: #222; --text-primary: #efefef; --text-secondary: #9c9c9c; --grid: #333; }
body { margin: 0; background: var(--surface-1); color: var(--text-primary); font: 14px/1.45 system-ui, sans-serif; }
main { max-width: 1280px; margin: 0 auto; padding: 24px; }
h1 { font-size: 20px; margin: 0 0 4px; } h2 { font-size: 15px; margin: 28px 0 8px; }
.sub { color: var(--text-secondary); }
.tiles { display: flex; gap: 12px; flex-wrap: wrap; margin: 16px 0; }
.tile { background: var(--surface-2); border-radius: 8px; padding: 10px 14px; min-width: 130px; }
.tile b { display: block; font-size: 22px; font-variant-numeric: tabular-nums; } .tile span { color: var(--text-secondary); font-size: 12px; }
.legend { display: flex; gap: 14px; flex-wrap: wrap; font-size: 12px; color: var(--text-secondary); margin: 6px 0; }
.legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 5px; vertical-align: -1px; }
.chart { position: relative; } canvas { display: block; width: 100%; }
#tip { position: absolute; pointer-events: none; background: #000d; border: 1px solid #444; border-radius: 6px; padding: 6px 9px; font-size: 12px; display: none; white-space: nowrap; font-variant-numeric: tabular-nums; }
table { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; font-size: 13px; }
th, td { text-align: right; padding: 3px 8px; border-bottom: 1px solid var(--grid); } th { color: var(--text-secondary); font-weight: 500; }
td:first-child, th:first-child { text-align: left; }
.bar { display: inline-block; height: 8px; background: #338ced; border-radius: 0 2px 2px 0; vertical-align: 0; }
.spike { cursor: pointer; padding: 4px 0; border-bottom: 1px solid var(--grid); } .spike:hover { color: #fff; }
.note { background: #3a2a10; border-radius: 6px; padding: 8px 12px; margin: 12px 0; }
</style></head>
<body class="viz-root"><main>
<h1>${esc(run.bench)} <span class="sub">· ${esc(run.label)}</span></h1>
<div class="sub">${esc(run.note)}</div>
<div class="sub">${esc(run.gpu.renderer)} · ${run.gpu.size.join('×')} · ${run.options.ticks} ticks · ${run.options.sync ? 'GPU waited on each frame' : 'no GPU sync'}${run.options.warm ? ' · warmed' : ''}${run.options.query ? ' · ' + esc(run.options.query) : ''} · ${esc(run.made)}</div>
${run.diverged !== null ? `<div class="note">The replay played differently from its recording from tick ${run.diverged} (the sim changed since it was recorded). Its frames still count, but they show a different fight.</div>` : ''}
<div class="tiles" id="tiles"></div>
<h2>Frame time across the run (ms)</h2>
<div class="legend" id="legend"></div>
<div class="chart"><canvas id="frames" height="300"></canvas><canvas id="strip" height="70"></canvas><div id="tip"></div></div>
<div class="sub" style="font-size:12px">Each column is the slowest frame in its stretch, so spikes stay visible. The dashed lines are one and two frames at 60 fps. The strip under it: enemies (line) and draw calls (shaded), each on its own scale.</div>
${run.shots?.length ? `<div style="display:flex;gap:8px;margin-top:10px">${run.shots.map((s) => `<figure style="margin:0;flex:1"><img src="${s.url}" alt="the screen at tick ${s.tick}" style="width:100%;border-radius:4px"><figcaption class="sub" style="font-size:12px">tick ${s.tick}</figcaption></figure>`).join('')}</div>` : ''}
<h2>Worst frames</h2><div id="spikes"></div>
<h2>Parts (ms per frame)</h2><table id="parts"></table>
<h2>GPU passes (ms per frame)</h2><div id="gpu"></div>
<h2>Counters</h2><table id="counters"></table>
<div id="hot"></div>
</main>
<script>
const { run, dump, stack } = ${data};
const S = run.summary, F = dump.frames, N = F.cpu.length;
const f2 = (v, d = 2) => (v === null || !isFinite(v) ? '-' : v.toFixed(d));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const sid = (p) => dump.scopes.findIndex((s) => s.path === p), cid = (n) => dump.counters.indexOf(n);
const ms = (id, f) => (id >= 0 ? F.ms[id][f] ?? 0 : 0);
const ids = { sim: sid('sim'), render: sid('draw/render'), fx: sid('draw/spells'), bodies: sid('draw/bodies'), draw: sid('draw'), wait: sid('gpu wait') };
function parts(f) {
  const sim = ms(ids.sim, f), r = ms(ids.render, f), fx = ms(ids.fx, f), bo = ms(ids.bodies, f), d = ms(ids.draw, f), w = ms(ids.wait, f);
  return [sim, r, fx, bo, Math.max(0, d - r - fx - bo), w, Math.max(0, F.cpu[f] - sim - d - w)];
}
// tiles: the headline numbers
const tile = (v, l) => '<div class="tile"><b>' + v + '</b><span>' + l + '</span></div>';
document.getElementById('tiles').innerHTML = tile(f2(S.cpu.mean, 1) + ' ms', 'mean frame') + tile(f2(S.cpu.p95, 1) + ' ms', '95th percentile') + tile(f2(S.cpu.max, 1) + ' ms', 'worst frame')
  + tile(S.over16 + ' <span style="font-size:13px">(' + f2(100 * S.over16 / Math.max(1, N), 1) + '%)</span>', 'frames over 16.7 ms') + (S.gpu ? tile(f2(S.gpu.mean, 1) + ' ms', 'GPU passes, mean') : '');
document.getElementById('legend').innerHTML = stack.map((s) => '<span><i style="background:' + s.color + '"></i>' + s.label + '</span>').join('');
// the stacked frames
const cv = document.getElementById('frames'), strip = document.getElementById('strip'), tip = document.getElementById('tip');
let cols = [];
function draw(mark = -1) {
  const W = cv.width = cv.clientWidth * devicePixelRatio, H = cv.height = 300 * devicePixelRatio;
  strip.width = W; strip.height = 70 * devicePixelRatio;
  const g = cv.getContext('2d'), nc = Math.min(N, Math.floor(W / devicePixelRatio)), cw = W / nc;
  const top = Math.max(2 * 16.67, Math.min(100, S.cpu.max * 1.05)), y = (v) => H - 22 * devicePixelRatio - (Math.min(v, top) / top) * (H - 30 * devicePixelRatio);
  cols = [];
  for (let c = 0; c < nc; c++) {
    const a = Math.floor((c * N) / nc), b = Math.max(a + 1, Math.floor(((c + 1) * N) / nc));
    let worst = a; for (let f = a; f < b; f++) if (F.cpu[f] > F.cpu[worst]) worst = f;
    cols.push(worst);
  }
  g.clearRect(0, 0, W, H);
  g.font = 11 * devicePixelRatio + 'px system-ui'; g.fillStyle = '#9c9c9c'; g.strokeStyle = '#333'; g.lineWidth = 1;
  const step = top > 60 ? 20 : 10;
  for (let v = 0; v <= top; v += step) { g.beginPath(); g.moveTo(0, y(v)); g.lineTo(W, y(v)); g.stroke(); }
  cols.forEach((f, c) => {
    let acc = 0;
    parts(f).forEach((v, k) => { if (v <= 0) return; g.fillStyle = stack[k].color; g.fillRect(c * cw, y(acc + v), Math.max(1, cw - (cw > 3 ? 1 : 0)), Math.max(0, y(acc) - y(acc + v) - (cw > 3 ? 1 : 0))); acc += v; });
  });
  // the axis labels over the bars, on a chip of the surface
  for (let v = step; v <= top; v += step) { const t = v + ' ms', w = g.measureText(t).width; g.fillStyle = '#191919d0'; g.fillRect(2, y(v) - 14 * devicePixelRatio, w + 6, 13 * devicePixelRatio); g.fillStyle = '#9c9c9c'; g.fillText(t, 5, y(v) - 4 * devicePixelRatio); }
  g.setLineDash([6, 6]); g.strokeStyle = '#efefef80';
  for (const v of [16.67, 33.33]) { g.beginPath(); g.moveTo(0, y(v)); g.lineTo(W, y(v)); g.stroke(); }
  g.setLineDash([]);
  // the ticks along the bottom
  g.fillStyle = '#9c9c9c';
  for (let c = 0; c < nc; c += Math.ceil(nc / 10)) g.fillText('tick ' + F.tick[cols[c]], c * cw + 2, H - 6 * devicePixelRatio);
  if (mark >= 0) { const c = cols.findIndex((f) => f >= mark); if (c >= 0) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(c * cw - 2, 2, cw + 4, H - 24 * devicePixelRatio); } }
  // the strip: enemies as a line and draw calls shaded, each on its own scale (labelled at the left)
  const s = strip.getContext('2d'), SH = strip.height, en = cid('enemies'), dc = cid('draw calls');
  s.clearRect(0, 0, W, SH);
  const maxOf = (k) => (k < 0 ? 0 : Math.max(1, ...F.n[k].filter((v) => v !== null)));
  const me = maxOf(en), md = maxOf(dc);
  if (dc >= 0) { s.fillStyle = '#ffffff1a'; cols.forEach((f, c) => { const v = F.n[dc][f] ?? 0; s.fillRect(c * cw, SH - (v / md) * (SH - 4), cw, (v / md) * (SH - 4)); }); }
  if (en >= 0) { s.strokeStyle = '#efefef'; s.lineWidth = 2; s.beginPath(); cols.forEach((f, c) => { const v = F.n[en][f] ?? 0, yy = SH - (v / me) * (SH - 6) - 2; c ? s.lineTo(c * cw + cw / 2, yy) : s.moveTo(c * cw + cw / 2, yy); }); s.stroke(); }
  s.fillStyle = '#9c9c9c'; s.font = 11 * devicePixelRatio + 'px system-ui';
  s.fillText('enemies (up to ' + (en >= 0 ? me : '-') + ')   draw calls (up to ' + (dc >= 0 ? md : '-') + ')', 4, 13 * devicePixelRatio);
}
draw();
addEventListener('resize', () => draw());
const counterAt = (n, f) => { const k = cid(n); return k >= 0 ? F.n[k][f] : null; };
function hover(e) {
  const r = cv.getBoundingClientRect(), c = Math.floor(((e.clientX - r.left) / r.width) * cols.length), f = cols[c];
  if (f === undefined) { tip.style.display = 'none'; return; }
  const p = parts(f);
  tip.innerHTML = '<b>tick ' + F.tick[f] + ': ' + f2(F.cpu[f], 1) + ' ms</b><br>' + stack.map((s, k) => '<i style="display:inline-block;width:8px;height:8px;background:' + s.color + ';margin-right:5px"></i>' + s.label + ' ' + f2(p[k], 2)).join('<br>')
    + '<br>enemies ' + f2(counterAt('enemies', f), 0) + ' · events ' + f2(counterAt('events', f), 0) + ' · draw calls ' + f2(counterAt('draw calls', f), 0);
  tip.style.display = 'block';
  const x = e.clientX - r.left + 14;
  tip.style.left = (x + 240 > r.width ? x - 270 : x) + 'px'; tip.style.top = (e.clientY - r.top + 10) + 'px';
}
for (const el of [cv, strip]) { el.addEventListener('mousemove', hover); el.addEventListener('mouseleave', () => { tip.style.display = 'none'; }); }
// the worst frames
document.getElementById('spikes').innerHTML = S.spikes.length ? S.spikes.map((k) => '<div class="spike" data-f="' + k.frame + '"><b>tick ' + k.tick + ': ' + f2(k.cpu, 1) + ' ms</b>' + (isFinite(k.gpu) ? ', GPU ' + f2(k.gpu, 1) : '') + ' · '
  + esc([...k.over.map((o) => o.path + ' ' + f2(o.ms, 1) + ' (usually ' + f2(o.usual, 1) + ')'), ...k.hints].join('; ')) + '</div>').join('') : '<div class="sub">No frame over the budget.</div>';
for (const el of document.querySelectorAll('.spike')) el.addEventListener('click', () => { draw(+el.dataset.f); cv.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
// the parts: a tree in scope order, children under their parent
const kids = new Map();
for (const s of S.scopes) { const p = dump.scopes.find((x) => x.path === s.path).parent; if (!kids.has(p)) kids.set(p, []); kids.get(p).push(s); }
const maxSelf = Math.max(...S.scopes.map((s) => s.self));
const rows = [];
const walk = (p) => { for (const s of (kids.get(p) ?? []).sort((a, b) => b.mean - a.mean)) { if (s.mean < 0.005 && s.max < 0.2) continue; rows.push(s); walk(dump.scopes.find((x) => x.path === s.path).id); } };
walk(-1);
document.getElementById('parts').innerHTML = '<tr><th>Part</th><th>self</th><th></th><th>self p95</th><th>incl</th><th>incl p95</th><th>max</th><th>share</th></tr>' + rows.map((s) =>
  '<tr><td style="padding-left:' + (8 + s.depth * 16) + 'px" title="' + esc(s.path) + '">' + esc(s.name) + '</td><td>' + f2(s.self) + '</td><td style="width:120px;text-align:left"><span class="bar" style="width:' + (100 * s.self / maxSelf).toFixed(1) + 'px"></span></td><td>' + f2(s.selfP95) + '</td><td>' + f2(s.mean) + '</td><td>' + f2(s.p95) + '</td><td>' + f2(s.max) + '</td><td>' + f2(100 * s.share, 1) + '%</td></tr>').join('');
document.getElementById('gpu').innerHTML = S.gpuPasses.length ? '<table><tr><th>Pass</th><th>mean</th><th>p50</th><th>p95</th><th>max</th></tr>' + S.gpuPasses.map((g) => '<tr><td>' + esc(g.name) + '</td><td>' + f2(g.mean) + '</td><td>' + f2(g.p50) + '</td><td>' + f2(g.p95) + '</td><td>' + f2(g.max) + '</td></tr>').join('') + '</table>'
  : '<div class="sub">No GPU timer queries in this browser: the GPU shows only as "GPU wait", the time spent waiting for it to finish each frame.</div>';
document.getElementById('counters').innerHTML = '<tr><th>Counter</th><th>mean</th><th>p95</th><th>max</th></tr>' + S.counters.map((c) => '<tr><td>' + esc(c.name) + '</td><td>' + f2(c.mean, 1) + '</td><td>' + f2(c.p95, 1) + '</td><td>' + f2(c.max, 1) + '</td></tr>').join('');
if (run.hot) document.getElementById('hot').innerHTML = '<h2>Heaviest functions (self ms over the run, from the CPU profile)</h2><table><tr><th>Function</th><th>ms</th><th>Where</th></tr>'
  + run.hot.slice(0, 40).map((h) => '<tr><td>' + esc(h.fn) + '</td><td>' + f2(h.ms, 0) + '</td><td style="text-align:left">' + esc(h.at) + '</td></tr>').join('') + '</table>';
</script></body></html>
`;
}

function esc(s) { return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }
