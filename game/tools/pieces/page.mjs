// The library of fight pieces as one page to read on a phone: library.json's words, sketches.mjs, pictures/.
// node tools/pieces/page.mjs [--out shots/tmp/fight-pieces.html] [--pictures folder]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import { DEFS, SKETCH } from './sketches.mjs';

const here = dirname(fileURLToPath(import.meta.url)), argv = process.argv, at = argv.indexOf('--out'), pics = argv.includes('--pictures') ? argv[argv.indexOf('--pictures') + 1] : join(here, 'pictures');
const L = JSON.parse(readFileSync(join(here, 'library.json'), 'utf8'));
const bundle = async (f) => { const b = await rolldown({ input: join(here, f), logLevel: 'silent' }), { output } = await b.generate({ format: 'esm', codeSplitting: false }); return import('data:text/javascript;base64,' + Buffer.from(output[0].code).toString('base64')); };
const { CHALLENGES } = await bundle('../../packages/sim/src/challenges/index.ts'), { BODY } = await bundle('../../packages/sim/src/config.ts');
const WALK = BODY.walkSpeed;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const IMG = {}, img = (n) => (IMG[n] ??= existsSync(join(pics, `${n}.webp`)) ? `data:image/webp;base64,${readFileSync(join(pics, `${n}.webp`)).toString('base64')}` : '');
const face = (id, name = '') => img(id) && `<img class="face" data-p="${id}" alt="${esc(name)}">`, secs = (u) => { const v = u / WALK; return v < 3 ? v.toFixed(1) : String(Math.round(v)); };
/** Every made fight named in the words leads to it. */
const PLAY = (at) => `https://magnevan.github.io/wizard-sim/?at=${at}#challenge`, NAMES = [...CHALLENGES].filter((c) => c.name.includes(' ') || c.name === 'Volleys').sort((a, b) => b.name.length - a.name.length);
const fights = (s) => esc(s).replace(new RegExp(NAMES.map((c) => esc(c.name)).join('|'), 'g'), (n) => `<a href="${PLAY(NAMES.find((c) => esc(c.name) === n).id)}">${n}</a>`);
const row = (k, v, c = '') => (v ? `<dt${c && ` class="${c}"`}>${k}</dt><dd>${fights(v)}</dd>` : '');
const PIECE = { played: 'You played it', near: 'You played something like it', measured: 'Scripts only', idea: 'An idea' };
/** A set piece that has no picture in the game, drawn the same way. */
const sketch = (id) => `<svg class="plan${id === 'motes' || id === 'boon' ? '' : ' in-doors'}" viewBox="-12 -12 24 24" aria-hidden="true">${{
  roof: `<path d="M-12 -4H1M5 -4H12M-12 4H12M1 -4V-12M5 -4V-12" fill="none" stroke="#4b3f5c" stroke-width="1.2"/>${[[-10, -1, 2.2], [-7, 2, 1.8], [-9, 2.6, 1.5], [-6, -1.6, 1.6], [-4, 1, 1.1]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#8a7f78" stroke="#4b3f5c" stroke-width=".4"/>`).join('')}<path d="M5 0H10M8 -2L10 0L8 2" fill="none" stroke="#fff" stroke-width="1"/><circle cx="1.5" cy="0" r="1.5" fill="#e8302f" stroke="#fff" stroke-width=".5"/>`,
  opens: `<path d="M-10 -10H10V-4M10 4V10H-10V-10M0 -10V-4M0 4V10" fill="none" stroke="#4b3f5c" stroke-width="1.2"/><path d="M0 -3V-1M0 1V3" stroke="#4b3f5c" stroke-width="1.2" stroke-dasharray="1 1"/>${[[1.8, -2.6], [2.4, 1], [1.4, 3]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".8" fill="#8a7f78"/>`).join('')}${[[6, -4], [7, 0], [6, 4]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1" fill="#2d5a27"/>`).join('')}<circle cx="-5.5" cy="0" r="1.5" fill="#e8302f" stroke="#fff" stroke-width=".5"/>`,
  boon: `<circle cx="4" cy="-4" r="4.5" fill="#ffd34d55"/><path d="M4 -7.2L6.6 -4L4 -.8L1.4 -4Z" fill="#ffd34d" stroke="#8a5a10" stroke-width=".5"/><path d="M-5 6Q-3 0 0 -1.6" fill="none" stroke="#fff" stroke-width=".8" stroke-dasharray="1.4 1.1"/>${[[8, -9], [10, -6], [9, 0]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1" fill="#2d5a27"/>`).join('')}<circle cx="-5.5" cy="7" r="1.5" fill="#e8302f" stroke="#fff" stroke-width=".5"/>`,
  motes: ['#ff7a2e', '#4aa8ff', '#7ee07a', '#d17bff', '#ffe65c'].map((c, k) => `<circle cx="${[-7, 5, -2, 8, -6][k]}" cy="${[-6, -7, -2, 2, 5][k]}" r="1.5" style="fill:${c};stroke:#fff;stroke-width:.6"/>`).join('') + '<circle class="y" cx="2" cy="6" r="2"/>',
  gate: '<g class="w"><path d="M-12 -3H-4M4 -3H12"/></g><path d="M-4 -3H4" style="stroke:#a5652a;stroke-width:2"/><path d="M0 4V-8M-3 -5L0 -8.500L3 -5" style="fill:none;stroke:#fff;stroke-width:1.300;stroke-linecap:round"/><circle class="y" cx="0" cy="7" r="2"/>',
  load: '<g class="w"><path d="M-12 -5H-4M4 -5H12"/></g><circle cx="0" cy="-5" r="5.500" style="fill:#ff7a2e;opacity:.5"/><g style="fill:#a5652a;stroke:#5c3513;stroke-width:.6"><rect x="-4" y="-7" width="3.500" height="4.500" rx="1"/><rect x="1" y="-7" width="3.500" height="4.500" rx="1"/></g><g class="f"><circle cx="-3" cy="-10" r="1.400"/><circle cx="3" cy="-10" r="1.400"/></g><circle class="y" cx="0" cy="7" r="2"/>',
}[id] ?? ''}</svg>`;

const draw = (q, k) => `<figure class="${k ? 'not' : 'yes'}"><svg viewBox="0 0 100 64" role="img" aria-label="${esc((k ? q.bad : q.good)[0])}">${SKETCH[q.id][k]}</svg><figcaption>${esc((k ? q.bad : q.good)[0])}</figcaption></figure>`;
const principles = L.principles.map((q, i) => `<article class="rule" id="${q.id}"><div class="pair">${draw(q, 0)}${draw(q, 1)}</div><div><h3><span>${i + 1}</span>${esc(q.name)}</h3><p>${esc(q.why)}</p><dl>${row('Stops when', q.ends)}${row('Ask of a fight', q.ask, 'askit')}</dl><details class="why"><summary>${[q.tested && `<span class="tested">Tested: ${esc(q.verdict)}</span>`, q.plays && `<span class="plays">Your plays${q.against ? ', for and against' : ''}</span>`, q.guess && '<span class="guess">Part guess</span>'].filter(Boolean).join('')}</summary><dl>${row('Tested', q.tested, 'tested')}${row('Your plays', q.plays, 'plays')}${row('Against it', q.against, 'against')}${row('A guess', q.guess, 'guess')}</dl></details></div></article>`).join('');
const most = Math.max(...L.ruler.map(([, u]) => [u].flat().at(-1)));
const ruler = L.ruler.map(([n, u, k]) => { const [a, b] = [u].flat(); return `<div class="${k}"><b>${esc(n)}</b><span>${b ? `${secs(a)} to ${secs(b)}` : secs(a)} seconds</span><i style="width:${a / most * 100}%">${b ? `<u style="width:${(b - a) / a * 100}%"></u>` : ''}</i></div>`; }).join('');
const card = (group, id, thumb, name, says, k, body) => `<details class="card" name="${group}" id="${id}"><summary>${thumb}<span><b>${esc(name)}</b><span>${esc(says)}</span>${k ? `<span class="sure ${k}">${PIECE[k]}</span>` : ''}</span></summary><div class="body">${body}</div></details>`;
const pieces = L.families.map((f) => `<section class="family"><h3>${esc(f.name)}</h3><p>${esc(f.says)}</p><div class="cards">${f.pieces.map((p) => card('pieces', `p-${p.id}`, img(p.id) ? `<img data-p="${p.id}" alt="">` : sketch(p.id), p.name, p.does, p.sure, `${img(p.id) ? `<img class="shot" data-p="${p.id}" alt="${esc(p.name)}, in the game">` : ''}<dl>${row('Good with', p.with)}${row('Watch out', p.tradeoff)}${row('You said', p.said)}${row('Fights', p.fights)}</dl>`)).join('')}</div></section>`).join('');
const enemies = L.enemies.map((e) => card('enemies', `e-${e.id}`, face(e.id), e.name, e.job, '', `<dl>${row('Asks you', e.asks)}${row('Use', e.use)}${row('You said', e.said)}</dl>`)).join('');

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Fight pieces</title>
<meta name="claude:search" content="What makes a fight in Wizard Sim hard or good, as eight principles: each with its reason, when it stops being true, and whether it was tested, rests on the player's own fights or is a guess. With distances in seconds and Blinks, and the enemies and set pieces to build from.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Alegreya+Sans:ital,wght@0,400;0,500;0,700;0,800;1,500&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light dark;--bg:light-dark(#fff,#17121f);--ink:light-dark(#241a33,#f0ebf7);--soft:light-dark(#655b75,#b3a8c4);--line:light-dark(#ddd6e6,#3a3049);--card:light-dark(#f5f2f9,#221a2e);--gold:#ffca45;--plum:#2c1d42;--red:light-dark(#c62f2c,#ff8a7d);--link:light-dark(#6a34b8,#c9a6ff);--h2:light-dark(#e0403a,#d8443e);--good:light-dark(#1d7044,#7fdca6);--grass:light-dark(#dfe7c6,#39452a)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}html{scroll-padding-top:64px;-webkit-text-size-adjust:100%}body{margin:0;background:var(--bg);color:var(--ink);font:500 18px/1.45 "Alegreya Sans","Gill Sans","Trebuchet MS",sans-serif;overflow-x:clip}
.band{padding:0 max(5vw,16px)}.in{max-width:1120px;margin:0 auto}h1,h2,h3{font-weight:800;line-height:1.1;margin:0;text-wrap:balance}h2{font-size:clamp(30px,4.4vw,42px);margin-bottom:10px}p{margin:8px 0;max-width:64ch}img{max-width:100%;display:block}a{color:var(--link)}
.top{background:var(--plum);color:#fff}.hero img{width:100%;aspect-ratio:16/10;object-fit:cover;object-position:50% 30%;max-height:440px}.hero h1{font-size:clamp(46px,9vw,84px)}.head{padding-top:18px;padding-bottom:26px}.head p{font-size:20px;color:#e3d9f2;margin:6px 0 0}
nav{position:sticky;top:0;z-index:5;background:var(--bg);border-bottom:1px solid var(--line)}nav div{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none}nav a{flex:none;padding:12px 10px;color:var(--ink);text-decoration:none;font-weight:700;font-size:17px;border-bottom:3px solid transparent}nav a[aria-current]{border-color:var(--h2)}
section.part{padding-top:clamp(36px,6vw,64px)}section.part:last-of-type{padding-bottom:60px}
.sures{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:12px 34px;margin:18px 0 8px;font-size:17px;line-height:1.35}.sures p{margin:0}
.tested,.plays,.guess,.against{font-weight:700}.tested{color:var(--good)}.plays{color:var(--link)}.guess{color:var(--soft);font-style:italic}.against{color:var(--red)}
.rule{border-top:1px solid var(--line);padding:26px 0 30px;display:grid;gap:16px}.rule h3{font-size:clamp(25px,3vw,31px)}.rule h3 span{color:var(--h2);margin-right:.4em}.rule>div>p{font-size:19px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:start}figure{margin:0}figure svg{display:block;width:100%;border-radius:10px;background:var(--grass)}figcaption{font-size:16px;line-height:1.25;margin-top:6px}.yes figcaption::before{content:"Works: ";font-weight:800;color:var(--good)}.not figcaption::before{content:"Does little: ";font-weight:800;color:var(--red)}
.hat{fill:#e8342f;stroke:#fff;stroke-width:.8}.band2{fill:#ffca45}.small{fill:light-dark(#35632a,#86c46a)}.bone{fill:#f3edda;stroke:#4a4057;stroke-width:.8}.bow{fill:#ffcf3f;stroke:#5c4a10;stroke-width:.8}.big{fill:light-dark(#6b3fa0,#b48be6)}.keg{fill:#a5652a;stroke:#ff7a2e;stroke-width:1.2}.rock{fill:#8d8794}.wall{fill:none;stroke:light-dark(#4a4057,#b8aec9);stroke-width:2.6;stroke-linecap:round}.go{fill:none;stroke:light-dark(#35512a,#cfe0a8);stroke-width:1.3}.go.you,.tip.you{stroke:#e8342f}.tip{fill:light-dark(#35512a,#cfe0a8)}.tip.you{fill:#e8342f;stroke:none}.shot{fill:none;stroke:light-dark(#8a6a00,#ffe08a);stroke-width:1;stroke-dasharray:2.5 1.8}.burst{fill:#d17bff;opacity:.4}.rune{fill:none;stroke:#b04fe8;stroke-width:1.2}.dark{fill:#2c1d42;opacity:.85}.spot{fill:#ffca4566;stroke:#d99a00;stroke-width:.8}.stone{fill:#8ad0ff;stroke:#2c5f8a;stroke-width:.7}figure text{font:700 6px "Alegreya Sans",sans-serif;fill:var(--ink)}.dark~text{fill:#fff}
dl{display:grid;grid-template-columns:92px 1fr;gap:8px 12px;margin:12px 0 0;font-size:17px;line-height:1.36}dt{color:var(--soft)}dt.tested{color:var(--good)}dt.plays{color:var(--link)}dt.against{color:var(--red)}dt.askit,dt.askit+dd{color:var(--ink);font-weight:800}dd{margin:0;max-width:64ch}
.ruler{display:grid;gap:14px;max-width:760px;margin-top:18px}.ruler div{display:grid;grid-template-columns:1fr auto;gap:2px 12px}.ruler b{font-weight:800}.ruler span{color:var(--soft)}.ruler i{grid-column:1/-1;display:block;height:16px;border-radius:4px;background:light-dark(#b9aecb,#584a70)}.ruler .blink i{background:var(--link);position:relative}.ruler .blink u{position:absolute;left:100%;height:100%;background:var(--link);opacity:.4;border-radius:0 4px 4px 0}.ruler .bad i{background:var(--h2)}
.family{margin-top:34px}.family>h3{font-size:27px;color:var(--red)}.family>p{margin:4px 0 0}.body .shot{width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:10px;margin-bottom:10px;stroke:none}
.cards>.card[open]{grid-column:1/-1}.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,350px),1fr));gap:0 36px;margin-top:14px;align-items:start}.sure{font-size:15px;color:var(--soft)}
.face{aspect-ratio:1;border-radius:24%;object-fit:cover;background:var(--card)}.card{border-top:1px solid var(--line);align-self:start}.why{margin-top:14px}.why summary{display:flex;flex-wrap:wrap;gap:4px 18px;padding:9px 26px 9px 0;border-top:1px dashed var(--line)}.why summary::before{content:"How we know";color:var(--soft)}.why[open] summary::after{transform:rotate(-135deg)}summary{position:relative;display:grid;grid-template-columns:96px 1fr;gap:14px;align-items:center;padding:12px 22px 12px 0;cursor:pointer;list-style:none}summary::-webkit-details-marker{display:none}summary b{display:block;font-weight:800;font-size:22px;line-height:1.1}summary b~span{display:block;line-height:1.3;margin-top:3px}summary img,.plan{width:96px;height:96px;border-radius:10px;object-fit:cover;display:block}summary::after{content:"";position:absolute;right:4px;top:calc(50% - 7px);width:9px;height:9px;border:solid var(--soft);border-width:0 2.5px 2.5px 0;transform:rotate(45deg)}.card[open] summary::after{transform:rotate(-135deg);top:calc(50% - 2px)}.body{padding:2px 0 22px}
.plan{background:#a3b462}.plan.in-doors{background:#c4bbd0}.plan .w{stroke:#4a4057;stroke-width:1.5;stroke-linecap:round}.plan .f{fill:#2f5a24}.plan .y{fill:#e8342f;stroke:#fff;stroke-width:.7}
:focus-visible{outline:3px solid var(--link);outline-offset:2px}
@media(min-width:760px){.card .body:has(>.shot){display:grid;grid-template-columns:1fr 1fr;gap:4px 36px;align-items:start}.hero{display:grid;grid-template-columns:1.25fr 1fr;align-items:end}.hero img{grid-column:1/3;grid-row:1}.rule{grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:36px}}
</style></head><body>${DEFS}
<div class="top"><div class="hero">${img('hero') ? '<img data-p="hero" alt="A wizard holds a doorway against a brute and goblins, in the game">' : ''}</div><div class="band"><div class="in head"><h1>Fight pieces</h1><p>${esc(L.lead)}</p></div></div></div>
<nav aria-label="Parts of the page"><div class="band">${[['rules', 'Principles'], ['far', 'Distances'], ['enemies', 'Enemies'], ['pieces', 'Set pieces'], ['trust', 'How we tested']].map(([i, n]) => `<a href="#${i}">${n}</a>`).join('')}</div></nav>
<main class="band"><div class="in">
<section class="part" id="rules"><h2>Eight principles</h2><div class="sures">${Object.entries(L.sure).map(([k, [n, t]]) => `<p><span class="${k}">${esc(n)}.</span> ${esc(t)}</p>`).join('')}</div>${principles}</section>
<section class="part" id="far"><h2>Distances are seconds</h2><p>${esc(L.rulersays)}</p><div class="ruler">${ruler}</div></section>
<section class="part" id="enemies"><h2>Enemies</h2><p>${esc(L.enemysays)}</p><div class="cards">${enemies}</div></section>
<section class="part" id="pieces"><h2>Set pieces</h2><p>${esc(L.piecesays)}</p>${pieces}</section>
<section class="part" id="trust"><h2>How we tested</h2>${L.how.map((h) => `<p>${esc(h)}</p>`).join('')}</section>
</div></main>
<script>{
const P=${JSON.stringify(shown())};
${readFileSync(join(here, 'page-client.js'), 'utf8')}
}</script></body></html>`;
/** Every picture the page names, once. */
function shown() { return Object.fromEntries(Object.entries(IMG).filter(([, v]) => v)); }
const out = resolve(at > 0 ? argv[at + 1] : 'shots/tmp/fight-pieces.html'); mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, html); console.log(out, Math.round(html.length / 1024), 'KB');
