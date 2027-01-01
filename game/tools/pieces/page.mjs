// The library of fight pieces as one page to read on a phone: library.json's words, plans drawn from LAYOUTS, numbers from measured.json.
// node tools/pieces/page.mjs [--out shots/tmp/fight-pieces.html]   node tools/pieces/page.mjs --keep today.jsonl surround.jsonl (makes measured.json of two runs of run.mjs)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const here = dirname(fileURLToPath(import.meta.url)), keep = process.argv.indexOf('--keep'), at = process.argv.indexOf('--out');
const rowsOf = (f) => readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
/** The companies the bars are about: those both runs played, without the goblins, who die to one burst wherever they are. */
const STURDY = ['brutes', 'knights', 'mixed'];
if (keep > 0) {
  const [today, round] = process.argv.slice(keep + 1, keep + 3).map(rowsOf), out = {};
  for (const [name, rows] of [['today', today], ['surround', round]]) for (const r of rows) {
    const k = r.way === 'holds' ? `${name}-holds` : name, c = (((out[k] ??= {})[r.layout] ??= {})[r.company] ??= { n: 0, won: 0, lost: 0 });
    c.n++; c.won += r.over === 'won' ? 1 : 0; c.lost += r.lost;
  }
  for (const a of Object.values(out)) for (const b of Object.values(a)) for (const c of Object.values(b)) c.lost = Math.round(c.lost / c.n * 100) / 100;
  writeFileSync(join(here, 'measured.json'), JSON.stringify(out, null, 1).replace(/\{\s+"n": (\d+),\s+"won": (\d+),\s+"lost": ([\d.]+)\s+\}/g, '{ "n": $1, "won": $2, "lost": $3 }') + '\n');
  process.exit(0);
}
const b = await rolldown({ input: join(here, '../../packages/sim/src/challenges/layouts.ts'), logLevel: 'silent' }), { output } = await b.generate({ format: 'esm' });
const { LAYOUTS } = await import('data:text/javascript;base64,' + Buffer.from(output[0].code).toString('base64'));
const L = JSON.parse(readFileSync(join(here, 'library.json'), 'utf8')), M = JSON.parse(readFileSync(join(here, 'measured.json'), 'utf8'));

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const tag = (k) => `<span class="tag ${k}">${L.sure[k][0]}</span>`;
const mean = (run, layout) => { const c = STURDY.map((k) => M[run]?.[layout]?.[k]).filter(Boolean); return c.length ? { lost: c.reduce((a, q) => a + q.lost, 0) / c.length, won: c.reduce((a, q) => a + q.won, 0), n: c.reduce((a, q) => a + q.n, 0) } : null; };

/** A plan from above, as the camera sees it: up is where they come from. */
function plan(id) {
  const l = LAYOUTS[id], from = (dx, dy) => [-6, -2, 2, 6].map((x, k) => `<circle class="foe" cx="${x + dx}" cy="${-12.5 + dy - (k % 2) * 2}" r="1"/>`).join('');
  const other = l.other && (id === 'doors' ? [[16, 1], [17.5, 3.5], [16.5, 6]] : [[18, -11], [20, -9], [20.5, -12]]).map(([x, y]) => `<circle class="foe" cx="${x}" cy="${y}" r="1"/>`).join('');
  return `<svg viewBox="-24 -18 48 36" role="img" aria-label="Plan: ${esc(l.says)}"><rect class="floor" x="-24" y="-18" width="48" height="36"/>${(l.rocks ?? []).map(([x, y, u, v]) => `<line class="wall" x1="${x}" y1="${y}" x2="${u}" y2="${v}"/>`).join('')}${from(0, 0)}${other ?? ''}<circle class="you" cx="0" cy="4" r="1.3"/></svg>`;
}
const most = Math.max(...Object.keys(LAYOUTS).map((k) => mean('today', k)?.lost ?? 0), ...Object.keys(LAYOUTS).map((k) => mean('surround', k)?.lost ?? 0));
const cost = (id) => {
  const a = mean('today', id), c = mean('surround', id); if (!a) return '';
  const bar = (q, name, cls) => q ? `<div class="bar"><span>${name}</span><i class="${cls}" style="width:${(q.lost / most * 37).toFixed(1)}%"></i><b>${q.lost.toFixed(2)}</b><em>${q.won} of ${q.n} won</em></div>` : '';
  return `<div class="cost">${bar(a, 'Enemies now', 'a')}${bar(c, 'Surrounding', 'b')}</div>`;
};
const facts = (p) => [['Helps', p.helps], ['Asks of you', p.asks], ['Broken by', p.broken]].filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('');
const layout = (p) => `<article id="l-${p.id}"><header><h3>${esc(p.name)}</h3>${tag(p.sure)}</header>${plan(p.id)}<p>${esc(p.does)}</p><dl>${facts(p)}</dl>${cost(p.id)}${p.from ? `<p class="from">${p.near ? 'Nearest you have played: ' : ''}${esc(p.from)}</p>` : ''}</article>`;
const kinds = [...new Set(L.pieces.map((p) => p.kind))];

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Fight pieces</title>
<style>
:root{--bg:#f4f1ea;--card:#fffdf8;--ink:#25211c;--soft:#6a6257;--line:#ddd5c7;--you:#c8352b;--foe:#4b7a2b;--wall:#6b5f52;--floor:#e6e2cf;--a:#8b7f70;--b:#b0612a;--link:#8a3c12}
@media(prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#1a1815;--card:#24211d;--ink:#eee8dd;--soft:#aaa092;--line:#3b362f;--you:#ff7a68;--foe:#9ccb70;--wall:#b9ab98;--floor:#2f2e25;--a:#9a8e7e;--b:#e0935a;--link:#f0a878}}
:root[data-theme=dark]{--bg:#1a1815;--card:#24211d;--ink:#eee8dd;--soft:#aaa092;--line:#3b362f;--you:#ff7a68;--foe:#9ccb70;--wall:#b9ab98;--floor:#2f2e25;--a:#9a8e7e;--b:#e0935a;--link:#f0a878}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.5 Georgia,"Iowan Old Style",serif}
main{max-width:1080px;margin:0 auto;padding:28px 16px 64px}h1{font-size:34px;line-height:1.1;margin:0 0 12px}h2{font-size:25px;line-height:1.2;margin:52px 0 8px}h3{font-size:19px;line-height:1.25;margin:0}h4{font-size:17px;margin:24px 0 8px}
p{margin:8px 0;max-width:66ch}a{color:var(--link)}.soft,.from{color:var(--soft)}.from{font-size:15.5px;border-top:1px solid var(--line);padding-top:8px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,310px),1fr));gap:14px}
article,.fig{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px}article header{display:flex;justify-content:space-between;gap:10px;align-items:flex-start;margin-bottom:8px}
svg{display:block;width:100%;height:auto;border-radius:6px}.floor{fill:var(--floor)}.wall{stroke:var(--wall);stroke-width:1.1;stroke-linecap:round}.foe{fill:var(--foe)}.you{fill:var(--you)}
dl{margin:10px 0;display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:15.5px}dt{color:var(--soft)}dd{margin:0}
.tag{flex:none;font:600 13px/1 system-ui,sans-serif;padding:5px 8px;border-radius:5px;border:1.5px solid var(--ink)}.tag.played{background:var(--ink);color:var(--bg)}.tag.idea{border-style:dashed;border-color:var(--soft);color:var(--soft)}
.key{display:flex;flex-wrap:wrap;gap:10px 20px;margin:16px 0;font-size:15.5px}.key span:not(.tag){margin-left:6px}
.cost{font:14px/1.3 system-ui,sans-serif;margin-top:10px}.bar{display:flex;align-items:center;gap:6px;margin:5px 0}.bar span{width:88px;flex:none;color:var(--soft)}.bar i{height:12px;border-radius:0 3px 3px 0;flex:none}.bar i.a{background:var(--a)}.bar i.b{background:var(--b)}.bar em{font-style:normal;font-size:13px;color:var(--soft);margin-left:auto;white-space:nowrap}
.fig text{font:600 15px system-ui,sans-serif;fill:var(--ink)}.fig .num{fill:var(--card);text-anchor:middle;font-size:15px}.fig .dot{fill:var(--ink)}.burst{fill:var(--b);opacity:.28}.way{fill:none;stroke:var(--foe);stroke-width:2.5;stroke-dasharray:6 5}.shot{stroke:var(--b);stroke-width:2;fill:none}
.two{display:grid;grid-template-columns:minmax(0,1fr);gap:18px;margin-top:14px}@media(min-width:820px){.two{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr)}}
ol{padding-left:24px;margin:0}li{margin:0 0 8px}table{border-collapse:collapse;width:100%;font-size:16px}td{border-top:1px solid var(--line);padding:8px 10px 8px 0;vertical-align:top}td:first-child{font-weight:700;width:38%}
</style></head><body><main>
<h1>Fight pieces</h1>
<p>What the ground, the set pieces and the start of a fight do to it, whoever the enemies are. Enemies have their own table in <a href="https://claude.ai/artifact/S1KCSGuizf1sAWhxt4FKau">How we build a fight</a>.</p>
<div class="key">${Object.entries(L.sure).map(([k, [, v]]) => `<div>${tag(k)}<span>${esc(v)}</span></div>`).join('')}</div>
${L.found ? `<h2>What we know so far</h2><ol>${L.found.map((f) => `<li>${esc(f)}</li>`).join('')}</ol>` : ''}
<h2>A chokepoint, taken apart</h2>
<div class="two"><div class="fig"><svg viewBox="0 0 400 430" role="img" aria-label="A gap in a wall seen from above, with what each side can do there"><rect class="floor" width="400" height="430"/>
<path d="M0 215H150M250 215H330" stroke="var(--wall)" stroke-width="14"/><circle class="burst" cx="200" cy="165" r="52"/>
${[[175, 185], [200, 175], [225, 187], [183, 155], [214, 150], [200, 128]].map(([x, y]) => `<circle class="foe" cx="${x}" cy="${y}" r="9"/>`).join('')}
<path class="way" d="M110 120Q130 250 172 290"/><circle class="foe" cx="110" cy="112" r="9"/><path class="shot" d="M262 62L206 300"/><circle class="foe" cx="264" cy="52" r="9"/><circle class="foe" cx="140" cy="48" r="9"/><path class="shot" d="M148 56L178 120" stroke-dasharray="3 4"/>
<path class="way" d="M330 110Q385 200 345 260Q310 300 250 310"/><circle class="foe" cx="326" cy="100" r="9"/><circle class="you" cx="200" cy="318" r="12"/><path d="M168 246Q200 262 232 246" fill="none" stroke="var(--you)" stroke-width="5"/>
${[[1, 250, 250], [2, 262, 150], [3, 290, 52], [4, 84, 130], [5, 112, 48], [6, 372, 160], [7, 200, 372]].map(([n, x, y]) => `<circle class="dot" cx="${x}" cy="${y}" r="13"/><text class="num" x="${x}" y="${y + 5}">${n}</text>`).join('')}</svg></div>
<ol><li><b>Block it</b> with your body, a wall or a shield. Few reach you, and you stand still for it.</li><li><b>Let them bunch up</b> and burst the heap. The further back you stand, the more come through.</li><li><b>Bows shoot through it</b>, so its middle line is the worst place to stand.</li><li><b>Skeletons leap past</b> whoever blocks it.</li><li><b>Casters behind</b> mend the front, so waiting costs you.</li><li><b>A way round</b> puts a clock on holding it.</li><li><b>Room behind you</b> decides what happens when it breaks: run, or fight where you are.</li></ol></div>
<h4>Who answers a gap you hold</h4><table>${L.breach.map(([a, c]) => `<tr><td>${esc(a)}</td><td>${esc(c)}</td></tr>`).join('')}</table>
<h2>Layouts</h2><p>Red is you, green are they. The bars are health bars a scripted wizard of about your level loses, over three groups: two brutes with goblins, two dead knights with skeletons, and goblins with shields and bows. "Surrounding" is with the new moves from the test page, where they get round you and charges turn. Both are by the trial rules for Blink: walls and big enemies stop it, and long ones cost more.</p>
<div class="grid">${L.layouts.map(layout).join('')}</div>
<h2>Set pieces</h2>${kinds.map((k) => `<h4>${esc(k)}</h4><div class="grid">${L.pieces.filter((p) => p.kind === k).map((p) => `<article><header><h3>${esc(p.name)}</h3>${tag(p.sure)}</header><p>${esc(p.does)}</p>${p.from ? `<p class="from">${esc(p.from)}</p>` : ''}</article>`).join('')}</div>`).join('')}
<h2>How it starts</h2><p>The same room is another fight when you had time to make ready.</p><div class="grid">${L.starts.map((p) => `<article><header><h3>${esc(p.name)}</h3>${tag(p.sure)}</header><p>${esc(p.does)}</p><dl><dt>Suits</dt><dd>${esc(p.suits)}</dd></dl></article>`).join('')}</div>
${L.next ? `<h2>Next</h2><ol>${L.next.map((f) => `<li>${esc(f)}</li>`).join('')}</ol>` : ''}
</main></body></html>`;
const out = resolve(at < 0 ? join(here, '../../shots/tmp/fight-pieces.html') : process.argv[at + 1]);
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, html); console.log(out);
