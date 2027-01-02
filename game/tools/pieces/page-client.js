// What runs in the page page.mjs makes: the pictures, the table's taps and the small replays. P, F, WALLS, CELL, WHY, ROWN, COLN and COMPANY come from there.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
for (const i of document.querySelectorAll('img[data-p]')) { if (P[i.dataset.p]) i.src = P[i.dataset.p]; }

// ---- the table ----
const pick = document.querySelector('.pick'), face = (p) => `<img class="face" src="${P[p] ?? ''}" alt="">`;
const share = (v) => `${v.toFixed(1)} health bars`;
const show = (b) => {
  for (const o of document.querySelectorAll('.grid [aria-pressed]')) o.removeAttribute('aria-pressed');
  b.setAttribute('aria-pressed', 'true');
  const { g, c } = b.dataset, q = CELL[g][c], [name, p] = COLN[c];
  const than = g === 'open' ? '' : q.clear ? ` ${q.times > 1 ? `That is ${q.times.toFixed(1)} times as much as` : `That is ${q.times < 0.67 ? 'about half of' : 'less than'}`} in the open.` : Math.abs(q.lost - q.open) > 0.1 ? ` Maybe ${q.lost > q.open ? 'more' : 'less'} than the ${q.open.toFixed(1)} in the open, but too close to luck to call.` : ' About the same as in the open.';
  const why = g !== 'open' && q.clear ? WHY[`${c}:${g}`] ?? WHY[c] ?? '' : '';
  pick.innerHTML = `${face(p)}<div><p><b>${name}, ${ROWN[g].toLowerCase()}</b></p><p>Cost ${share(q.lost)}, and the script won ${q.won} of ${q.n}.${than} ${why}</p><p class="small">${COMPANY[c]}. <a href="#g-${g}">See this ground</a></p></div>`;
};
for (const b of document.querySelectorAll('.grid button')) b.addEventListener('click', () => show(b));
show(document.querySelector('.grid [data-g="pillars"][data-c="brutes"]'));

// ---- the replays ----
const PIC = { goblin: 'goblin', skeleton: 'skeleton', archer: 'archer', shieldbearer: 'shieldbearer', brute: 'brute', 'dead knight': 'dead-knight', 'cult bruiser': 'cult-bruiser', cultist: 'cultist', grabber: 'grabber', shaman: 'healer', necromancer: 'necromancer' };
const BIG = { brute: 2, 'dead knight': 1.8, shieldbearer: 1.35, 'cult bruiser': 1.7 }, RING = { skeleton: '#e9e2cf', 'dead knight': '#cfc6e8', archer: '#ffd35c' };
const HUE = { fire: '#ff7a2e', cold: '#7fd6ff', ice: '#7fd6ff', lightning: '#ffe65c', arcane: '#d17bff', earth: '#c99a5b', water: '#4aa8ff', life: '#7ee07a', shield: '#ffe08a', steam: '#dfe8ee' };
const images = {}; for (const k in P) { images[k] = new Image(); images[k].src = P[k]; }
const un = (s, k) => { const c = (i) => { const n = s.charCodeAt(i); return n - 35 - (n > 92 ? 1 : 0); }; return [(c(k * 4) * 92 + c(k * 4 + 1)) * 0.015 - 63, (c(k * 4 + 2) * 92 + c(k * 4 + 3)) * 0.015 - 63]; };
/** Where a track is at t, or nothing once it has ended. */
const at = (s, t) => { const k = t * 5, i = Math.floor(k), n = s.length / 4; if (i < 0 || i >= n) return null; const a = un(s, i), b = un(s, Math.min(n - 1, i + 1)), f = k - i; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };

const token = (g, pic, x, y, r, ring) => {
  g.fillStyle = '#0005'; g.beginPath(); g.ellipse(x + r * 0.18, y + r * 0.35, r * 1.05, r * 0.9, 0, 0, 7); g.fill();
  g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = ring; g.fill(); g.clip();
  const im = images[pic]; if (im?.complete && im.naturalWidth) g.drawImage(im, x - r, y - r, r * 2, r * 2);
  g.restore(); g.lineWidth = Math.max(1.5, r * 0.16); g.strokeStyle = ring; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
};
const hat = (g, x, y, r) => {
  g.fillStyle = '#0006'; g.beginPath(); g.ellipse(x + r * 0.2, y + r * 0.4, r * 1.25, r, 0, 0, 7); g.fill();
  g.fillStyle = '#e8342f'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, r * 1.25, r, 0, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#ffca45'; g.beginPath(); g.ellipse(x, y - r * 0.12, r * 0.68, r * 0.5, 0, 0, 7); g.fill();
  g.fillStyle = '#c92420'; g.beginPath(); g.moveTo(x - r * 0.6, y - r * 0.15); g.quadraticCurveTo(x - r * 0.2, y - r * 1.1, x + r * 0.5, y - r * 1.35); g.quadraticCurveTo(x + r * 0.35, y - r * 0.6, x + r * 0.6, y - r * 0.15); g.closePath(); g.fill();
};
/** How far the view has slid to keep the wizard in it, for every 0.2 s. */
const slides = {};
const slide = (id, t) => {
  const [, , [vx, vy, vw, vh]] = WALLS[id.split(':')[0]], all = slides[id] ??= (() => { const out = [[0, 0]], n = F[id].you.length / 4; let x = 0, y = 0; for (let i = 0; i < n; i++) { const [a, b] = un(F[id].you, i), want = (v, lo, hi) => (v < lo ? v - lo : v > hi ? v - hi : 0); x += want(a - x, vx + vw * 0.24, vx + vw * 0.76) * 0.3; y += want(b - y, vy + vh * 0.3, vy + vh * 0.8) * 0.3; out.push([x, y]); } return out; })();
  const k = Math.min(all.length - 1, Math.max(0, t * 5)), i = Math.floor(k), a = all[i], b = all[Math.min(all.length - 1, i + 1)], f = k - i; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
};
const draw = (c, id, t, still) => {
  const film = F[id], [walls, indoors, [wx, wy, vw, vh]] = WALLS[id.split(':')[0]], [sx, sy] = slide(id, t), vx = wx + sx, vy = wy + sy, W = c.clientWidth, d = Math.min(3, devicePixelRatio || 1), H = W * vh / vw;
  if (!W) return;
  if (c.width !== Math.round(W * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); }
  const g = c.getContext('2d'), k = W / vw, X = (x) => (x - vx) * k, Y = (y) => (y - vy) * k; g.setTransform(d, 0, 0, d, 0, 0);
  g.fillStyle = indoors ? '#a79cb6' : '#a3b462'; g.fillRect(0, 0, W, H);
  if (indoors && walls.length) { const xs = walls.flatMap((w) => [w[0], w[2]]), ys = walls.flatMap((w) => [w[1], w[3]]); g.fillStyle = '#cfc7da'; g.fillRect(X(Math.min(...xs)), Y(Math.min(...ys)), (Math.max(...xs) - Math.min(...xs)) * k, (Math.max(...ys) - Math.min(...ys)) * k); g.strokeStyle = '#bdb3cb'; g.lineWidth = 1; for (let y = Math.min(...ys) + 2; y < Math.max(...ys); y += 2) { g.beginPath(); g.moveTo(X(Math.min(...xs)), Y(y)); g.lineTo(X(Math.max(...xs)), Y(y)); g.stroke(); } }
  else { g.fillStyle = '#93a654'; for (let i = Math.floor(vx / 4); i * 4 < vx + vw + 4; i++) for (let j = Math.floor(vy / 3); j * 3 < vy + vh + 3; j++) { const q = Math.abs(Math.sin(i * 12.9 + j * 78.2) * 43758.5) % 1; g.beginPath(); g.ellipse(X(i * 4 + q * 4), Y(j * 3 + (q * 7 % 1) * 3), k * (0.4 + q * 0.9), k * 0.28, 0, 0, 7); g.fill(); } }
  // where they have just been
  const trail = calm ? 6 : 1.6;
  g.lineCap = 'round'; g.lineJoin = 'round';
  const tail = (s, from, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); let on = false; for (let q = Math.max(0, t - from - trail); q <= t - from; q += 0.2) { const p = at(s, q); if (p) { on ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])); on = true; } } g.stroke(); };
  for (const [, , from, s] of film.units) if (at(s, t - from)) tail(s, from, '#2c1d4238', k * 0.45);
  tail(film.you, 0, '#e8342f88', k * 0.5);
  for (const [kind, a, el, x, y, x2, y2, r] of film.marks.map((m) => (m.length === 6 ? [...m.slice(0, 5), m[3], m[4], m[5]] : m))) {
    const age = t - a; if (age < 0 || age > 0.9) continue;
    const f = age / 0.9; g.globalAlpha = (1 - f) * 0.85; g.strokeStyle = g.fillStyle = HUE[el] ?? '#fff';
    if (kind === 'ring' || kind === 'zone') { g.beginPath(); g.arc(X(x), Y(y), Math.max(1, (r || 2) * k * (0.4 + 0.6 * Math.min(1, f * 3))), 0, 7); g.globalAlpha *= 0.55; g.fill(); }
    else if (kind === 'cone') { const q = Math.atan2(y2 - y, x2 - x), l = Math.hypot(x2 - x, y2 - y) * k, h = r || 0.2; g.beginPath(); g.moveTo(X(x), Y(y)); g.arc(X(x), Y(y), l * Math.min(1, 0.3 + f * 2), q - h, q + h); g.closePath(); g.fill(); }
    else { g.lineWidth = kind === 'blink' ? 2 : k * 0.4; if (kind === 'blink') { g.setLineDash([5, 5]); g.strokeStyle = '#fff'; } g.beginPath(); g.moveTo(X(x), Y(y)); g.lineTo(X(x2), Y(y2)); g.stroke(); g.setLineDash([]); }
    g.globalAlpha = 1;
  }
  // walls: their top, and the side towards you
  for (const [o, col] of [[0.55, '#3d3349'], [0, '#857a92']]) { g.strokeStyle = col; g.lineWidth = k * 0.95; g.lineCap = 'round'; for (const [a, b, e, f] of walls) { g.beginPath(); g.moveTo(X(a), Y(b + o)); g.lineTo(X(e), Y(f + o)); g.stroke(); } }
  const all = film.units.map(([kind, el, from, s]) => [kind, el, at(s, t - from)]).filter((u) => u[2]).sort((a, b) => a[2][1] - b[2][1]);
  for (const [kind, el, [x, y]] of all) token(g, el === 'fire' ? 'fire-shaman' : PIC[kind] ?? 'goblin', X(x), Y(y), Math.max(9, k * 0.95) * (BIG[kind] ?? 1), RING[kind] ?? '#35512a');
  for (const [a, b, x, y, x2, y2] of film.shots) if (t >= a && t <= b) { const f = (t - a) / (b - a), l = 0.16; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(X(x + (x2 - x) * f), Y(y + (y2 - y) * f)); g.lineTo(X(x + (x2 - x) * Math.min(1, f + l)), Y(y + (y2 - y) * Math.min(1, f + l))); g.stroke(); }
  const you = at(film.you, Math.min(t, film.you.length / 20 - 0.21));
  if (you) { const x = Math.max(12, Math.min(W - 12, X(you[0]))), y = Math.max(16, Math.min(H - 12, Y(you[1]))), r = Math.max(8, k * 0.95); hat(g, x, y, r); const h = film.health[Math.min(film.health.length - 1, Math.floor(t * 2))] / 100; g.fillStyle = '#2c1d42'; g.fillRect(x - 17, y - r * 2 - 5, 34, 6); g.fillStyle = h > 0.35 ? '#6fe08a' : '#ff6a5c'; g.fillRect(x - 16, y - r * 2 - 4, 32 * Math.max(0, h), 4); }
  if (still) { g.fillStyle = '#2c1d42cc'; g.beginPath(); g.arc(W / 2, H / 2, 26, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(W / 2 - 8, H / 2 - 13); g.lineTo(W / 2 + 15, H / 2); g.lineTo(W / 2 - 8, H / 2 + 13); g.fill(); }
  g.fillStyle = '#ffffff55'; g.fillRect(0, H - 4, W, 4); g.fillStyle = '#ffca45'; g.fillRect(0, H - 4, W * Math.min(1, t / film.secs), 4);
};
const films = [...document.querySelectorAll('.film')].map((el) => {
  const o = { el, c: el.querySelector('canvas'), ids: el.dataset.f.split(' ').filter((i) => F[i]), k: 0, t: calm ? 6 : 0, on: false, stopped: calm }, cap = el.querySelector('figcaption');
  const say = () => { const f = F[o.ids[o.k]]; cap.textContent = `${o.ids[o.k].endsWith(':hold') ? 'Told to stand in the gap, and driven out of it again and again. ' : ''}${f.whole > f.secs + 1 ? `The first ${Math.round(f.secs)} of ${f.whole} seconds. It` : 'The script'} ${f.over === 'won' ? `won in ${f.whole} seconds and lost ${f.lost.toFixed(1)} health bars.` : `lost in ${f.whole} seconds.`}`; };
  for (const b of el.querySelectorAll('.chips button')) b.addEventListener('click', () => { o.k = +b.dataset.k; o.t = calm ? 6 : 0; for (const q of el.querySelectorAll('.chips button')) q.setAttribute('aria-pressed', q === b); say(); draw(o.c, o.ids[o.k], o.t, o.stopped); });
  o.c.addEventListener('click', () => { o.stopped = !o.stopped; draw(o.c, o.ids[o.k], o.t, o.stopped); }); say();
  return o;
});
const seen = new IntersectionObserver((es) => { for (const e of es) { const o = films.find((f) => f.c === e.target); o.on = e.isIntersecting; if (o.on) draw(o.c, o.ids[o.k], o.t, o.stopped); } }, { rootMargin: '80px' });
for (const o of films) { draw(o.c, o.ids[o.k], o.t, o.stopped); seen.observe(o.c); }
let last = 0, drawn = 0;
const step = (now) => { const dt = Math.min(0.1, (now - last) / 1000); last = now; if (now - drawn > 30) { for (const o of films) if (o.on && !o.stopped) { o.t += Math.min(0.06, (now - drawn) / 1000) * 1.5; if (o.t > F[o.ids[o.k]].secs + 0.8) o.t = 0; draw(o.c, o.ids[o.k], o.t, o.stopped); } drawn = now; } requestAnimationFrame(step); };
requestAnimationFrame(step);
addEventListener('resize', () => { for (const o of films) draw(o.c, o.ids[o.k], o.t, o.stopped); });

// a link to a card opens it
const reach = () => { const d = document.getElementById(location.hash.slice(1)); if (d?.matches('details')) { d.open = true; d.scrollIntoView(); } };
addEventListener('hashchange', reach); reach();
for (const d of document.querySelectorAll('details')) d.addEventListener('toggle', () => { for (const o of films) if (d.contains(o.c)) { o.t = calm ? 6 : 0; draw(o.c, o.ids[o.k], o.t, o.stopped); } });

// ---- where you are ----
const links = [...document.querySelectorAll('nav a')], parts = links.map((a) => document.querySelector(a.getAttribute('href')));
const here = new IntersectionObserver(() => { const k = Math.max(0, parts.findLastIndex((p) => p.getBoundingClientRect().top < innerHeight * 0.4)); links.forEach((a, i) => { if (i === k && parts[0].getBoundingClientRect().top < innerHeight * 0.4) { if (!a.hasAttribute('aria-current')) { a.setAttribute('aria-current', 'true'); a.parentNode.scrollTo({ left: a.offsetLeft - 40 }); } } else a.removeAttribute('aria-current'); }); }, { threshold: [0, 0.01, 0.05, 0.1, 0.2, 0.3, 0.5] });
for (const p of parts) here.observe(p);
