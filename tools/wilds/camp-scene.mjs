/**
 * A piece of a generated land as a kit scene, so the game can play it: the ground round a goblin camp and its woodcutters.
 *   node tools/wilds/camp-scene.mjs <seed> [name]     # writes tools/kit/scenes/<name>.scene.json ("wilds"), prints the map
 * Then: python3 tools/kit/compile.py wilds --room, and in game/ npm run content:build.
 * The land (tools/wilds/land/, the "Land from a seed" page's own files) rolls; the game stands on level ground joined by ramps.
 * So the ground is cut into shelves STEP metres apart, the camp on one and its road on another, with a ramp on each way between.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), [seed = '36', name = 'wilds'] = process.argv.slice(2);
/** Metres between shelves; the ramps' rise over run; u per kit corner; u per metre. */
const STEP = 1.5, GRADE = 0.18, G = 2, U = 1 / 0.6;

const files = ['terrain.js', 'features.js', ...['village', 'chalk-tale', 'sunken', 'fern-country', 'foes'].map((f) => `features/${f}.js`)];
const box = { console, Math };
vm.createContext(box);
vm.runInContext(files.map((f) => fs.readFileSync(path.join(HERE, 'land', f), 'utf8')).join('\n;\n') + ';this.Terrain = Terrain; this.Features = Features', box);
const { Terrain, Features } = box, L = Features.apply(Terrain.make(/^\d+$/.test(seed) ? +seed : seed)), rnd = Terrain.mulberry(Terrain.hashSeed(`${seed}/camp`));
const foes = L.sights.filter((o) => o.f.foe).map((o) => o.spot), camp = foes.find((s) => s.group === 'goblins' && s.home), cut = foes.find((s) => s.job === 'cutting');
if (!camp || !cut) throw new Error(`land ${seed} has no goblin camp with woodcutters`);

// ---- the window: the camp and the cutting, with room round both
const PAD = 34, snap = (v) => Math.round(v / G) * G;
const x0 = snap(Math.min(camp.x - camp.r, cut.x - 14) - PAD), y0 = snap(Math.min(camp.y - camp.r, cut.y - 14) - PAD), x1 = snap(Math.max(camp.x + camp.r, cut.x + 14) + PAD), y1 = snap(Math.max(camp.y + camp.r, cut.y + 14) + PAD);
const W = (x1 - x0) / G, H = (y1 - y0) / G, N = (W + 1) * (H + 1), id = (i, j) => j * (W + 1) + i, X = (i) => x0 + i * G, Y = (j) => y0 + j * G, inside = (i, j) => i >= 0 && j >= 0 && i <= W && j <= H;
const cell = (x, y) => [Math.round((x - x0) / G), Math.round((y - y0) / G)], each = (fn) => { for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) fn(i, j, id(i, j)); };
const level = new Int8Array(N), wet = new Uint8Array(N), kind = new Array(N).fill('G'), z0 = L.height(camp.x, camp.y);

each((i, j, k) => { level[k] = Math.max(-2, Math.min(2, Math.round((L.height(X(i), Y(j)) - z0) / U / STEP))); wet[k] = L.lerpAt(L.riverD, X(i), Y(j)) < 0.4 ? 1 : 0; });
for (let pass = 0; pass < 4; pass++) { const was = level.slice(); each((i, j, k) => { const n = {}; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (inside(i + a, j + b)) { const v = was[id(i + a, j + b)]; n[v] = (n[v] || 0) + 1; } level[k] = +Object.entries(n).sort((p, q) => q[1] - p[1])[0][0]; }); }

/** Everything within r u of a line of points gets a level, and a kind of ground if one is given. */
const stamp = (pts, r, lv, what) => each((i, j, k) => { for (let q = 0; q < pts.length; q++) { const [ax, ay] = pts[q], [bx, by] = pts[Math.min(q + 1, pts.length - 1)], ex = bx - ax, ey = by - ay, t = Math.max(0, Math.min(1, ((X(i) - ax) * ex + (Y(j) - ay) * ey) / (ex * ex + ey * ey || 1))); if (Math.hypot(ax + ex * t - X(i), ay + ey * t - Y(j)) <= r) { if (lv !== undefined) level[k] = lv; if (what) kind[k] = what; wet[k] = 0; return; } } });

// ---- the road on one shelf: the height it mostly has here
const road = L.roads[cut.road].pts.filter(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1), tally = {};
for (const [x, y] of road) { const [i, j] = cell(x, y), v = level[id(i, j)]; tally[v] = (tally[v] || 0) + 1; }
let up = +Object.entries(tally).sort((a, b) => b[1] - a[1])[0][0]; if (!up) up = L.height(cut.x, cut.y) >= z0 ? 1 : -1; up = Math.sign(up);
// the wood starts where the trees stand thick, away from the ways; kept before the ways are laid over it
each((i, j, k) => { if (L.wood(X(i), Y(j)) > 0.5) kind[k] = 'T'; });
stamp([[camp.x, camp.y]], camp.r + 6, 0, 'G');
stamp(road, 11, up, 'G');
const side = L.wood(cut.x - cut.uy * 11, cut.y + cut.ux * 11) > L.wood(cut.x + cut.uy * 11, cut.y - cut.ux * 11) ? 1 : -1, glade = [cut.x - side * cut.uy * 11, cut.y + side * cut.ux * 11];
stamp([glade], 15, up, 'G');

// ---- two ways down from the road to the camp, each with one straight ramp: the goblins' own track, and one round the back
const flights = [], LEN = STEP / GRADE * U, ways = [];
/** Lays a way from the road (a) to the camp (b): along at the road's level, a ramp along x or y, then on at the camp's. */
function way(a, b, label) {
  const dx = b[0] - a[0], dy = b[1] - a[1], alongX = Math.abs(dx) > Math.abs(dy), s = Math.sign(alongX ? dx : dy), run = Math.ceil((LEN + 4) / G) * G, len = Math.abs(alongX ? dx : dy), top = up > 0;
  const lead = snap(Math.max(6, (len - run) / 2)), hx = snap(a[0] + (alongX ? s * lead : dx * 0.5)), hy = snap(a[1] + (alongX ? dy * 0.5 : s * lead)), ex = alongX ? hx + s * run : hx, ey = alongX ? hy : hy + s * run;
  stamp([a, alongX ? [a[0], hy] : [hx, a[1]], [hx, hy]], 5, up, 'G'); stamp([[ex, ey], alongX ? [b[0], hy] : [hx, b[1]], b], 5, 0, 'G');
  // the head's line: the upper side of it is the upper shelf, straight for the ramp's width and more; the ramp lies on the lower
  const hi = top ? [hx, hy, -s] : [ex, ey, s], half = 7;
  each((i, j, k) => { const u = alongX ? X(i) - hi[0] : Y(j) - hi[1], v = alongX ? Y(j) - hy : X(i) - hx; if (Math.abs(v) > half) return; const f = u * hi[2]; if (f >= 0 && f <= 6) { level[k] = top ? up : 0; kind[k] = 'G'; wet[k] = 0; } else if (f < 0 && f >= -run - 2) { level[k] = top ? 0 : up; kind[k] = 'G'; wet[k] = 0; } });
  const line = alongX ? (hi[0] - hi[2] * 1 - x0) / G : (hi[1] - hi[2] * 1 - y0) / G, mid = (alongX ? hy - y0 : hx - x0) / G;
  flights.push({ id: `ramp-${label}`, kind: 'flight', style: 'ramp', gradient: GRADE, mat: 'dirt', bare: true, name: `the way down by the ${label}`, head: alongX ? [[line, mid - 2], [line, mid + 2]] : [[mid - 2, line], [mid + 2, line]] });
  ways.push({ label, pts: [a, alongX ? [a[0], hy] : [hx, a[1]], [hx, hy], [ex, ey], alongX ? [b[0], hy] : [hx, b[1]], b] });
}
const nearest = (x, y, l) => l.reduce((m, p) => (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(m[0] - x, m[1] - y) ? p : m)), head = camp.track[0], rim = (p, r) => { const a = Math.atan2(p[1] - camp.y, p[0] - camp.x); return [camp.x + Math.cos(a) * r, camp.y + Math.sin(a) * r]; };
const first = nearest(head[0], head[1], road);
way(first, rim([camp.x + Math.cos(camp.gate), camp.y + Math.sin(camp.gate)], camp.r + 3), 'track');
const gateA = Math.atan2(ways[0].pts[4][1] - camp.y, ways[0].pts[4][0] - camp.x), others = road.filter((p) => Math.hypot(p[0] - first[0], p[1] - first[1]) > 30 && p[0] > x0 + 14 && p[0] < x1 - 14 && p[1] > y0 + 14 && p[1] < y1 - 14 && Math.hypot(p[0] - camp.x, p[1] - camp.y) > camp.r + LEN + 8);
const back = others.length ? nearest(camp.x, camp.y, others) : null; if (back) way(back, rim(back, camp.r + 3), 'back');

// ---- what each corner is: water, wood, open ground, or a height nobody walks
for (const p of [road]) stamp(p, 2.6, up, 'R');
each((i, j, k) => { if (i < 3 || j < 3 || i > W - 3 || j > H - 3) { if (kind[k] !== 'R') kind[k] = 'T'; else kind[k] = 'r'; } });
// trees south of where you walk and fight stand between it and the camera: that ground stays open, at whatever height
const PLAY = [[camp.x, camp.y, camp.r + 2], [...glade, 9]]; for (const w of ways) for (let q = 1; q < w.pts.length; q++) { const [a, b] = [w.pts[q - 1], w.pts[q]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4); for (let t = 0; t <= n; t++) PLAY.push([a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n, 4]); }
const VEIL = 16, veils = (x, y) => PLAY.some(([px, py, r]) => Math.abs(x - px) < r + 2 && y > py - 1 && y < py + VEIL + Math.sqrt(Math.max(0, r * r - (x - px) ** 2)));
each((i, j, k) => { if (kind[k] === 'T' && veils(X(i), Y(j)) && i >= 3 && j >= 3 && i <= W - 3 && j <= H - 3) kind[k] = 'B'; });
// trodden earth: the camp, and the goblins' own way up to the road (wide where a ramp meets it, whose whole end lies on one ground)
stamp([[camp.x, camp.y]], camp.r + 1, 0, 'C');
for (const w of ways) each((i, j, k) => { if (kind[k] !== 'G') return; const x = X(i), y = Y(j); for (let q = 1; q < w.pts.length; q++) { const [ax, ay] = w.pts[q - 1], [bx, by] = w.pts[q], ex = bx - ax, ey = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1))), end = Math.min(...[w.pts[2], w.pts[3]].map((p) => Math.max(Math.abs(p[0] - x), Math.abs(p[1] - y)))); if (Math.hypot(ax + ex * t - x, ay + ey * t - y) < (q === 3 ? 6 : 2.2) || end < 6) { kind[k] = 'C'; return; } } });
const names = { '-2': 'l', '-1': 'm', 0: 'n', 1: 'o', 2: 'p' }, terraces = [], seen = new Map(), GLYPHS = 'ABCDEFGHIJKLMNOPQSUVXYZabcdefghijkl'.split('');
const MAT = { G: ['the open ground', 'meadow', true], T: ['the wood', 'meadow', false], B: ['the open bank', 'meadow', false], R: ['the road', 'dirt', true], r: ['the road on out of sight', 'dirt', false], C: ['the trodden earth', 'dirt', true], W: ['the water', 'water', false] };
const low = Math.min(0, up);
/** The ground at a corner as it will be written: water, wood or the rest, and its shelf. */
const groundAt = (k) => { const w = wet[k], lv = w ? low : level[k]; let t = w ? 'W' : kind[k]; if (t === 'G' && lv !== 0 && lv !== up) t = veils(X(k % (W + 1)), Y(Math.floor(k / (W + 1)))) ? 'B' : 'T'; return [t, lv]; };
// two grounds that meet only at a corner's point can't be drawn: one of the four gives way
for (let again = true, pass = 0; again && pass < 20; pass++) { again = false; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const q = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)], g = q.map((k) => groundAt(k).join()); if ((g[0] === g[2] && g[1] !== g[0] && g[3] !== g[0]) || (g[1] === g[3] && g[0] !== g[1] && g[2] !== g[1])) { const [a, b] = g[0] === g[2] ? [q[0], q[1]] : [q[1], q[0]], keep = kind[a] === 'R' || kind[a] === 'C' ? [a, b] : kind[b] === 'R' || kind[b] === 'C' ? [b, a] : [a, b]; kind[keep[1]] = kind[keep[0]]; level[keep[1]] = level[keep[0]]; wet[keep[1]] = wet[keep[0]]; again = true; } } }
const corners = []; for (let j = 0; j <= H; j++) { let row = ''; for (let i = 0; i <= W; i++) { const k = id(i, j), w = wet[k], [t, lv] = groundAt(k), key = t + lv; if (!seen.has(key)) { const [n, mat, walk] = MAT[t], glyph = GLYPHS[seen.size]; seen.set(key, glyph); terraces.push({ id: `t-${t === 'r' ? 'road-out' : { G: 'ground', T: 'wood', B: 'bank', R: 'road', C: 'camp', W: 'water' }[t]}-${names[lv]}`, glyph, name: `${n}, shelf ${lv}`, h: +(lv * STEP - (w ? 1 : 0)).toFixed(2), mat, edge: 'open', ...(walk ? {} : { walk: false }), ...(w ? { shots: 'over' } : {}) }); } row += seen.get(key); } corners.push(row); }

// ---- what stands there: the trees where the land has them, and a camp made of what goblins could take
const objects = [], at = (x, y) => [+((x - x0) / G).toFixed(2), +((y - y0) / G).toFixed(2)], ground = (x, y) => { const [i, j] = cell(x, y); return inside(i, j) && !wet[id(i, j)] ? kind[id(i, j)] : ''; }, taken = [];
const clear = (x, y, r) => taken.every((t) => Math.hypot(t[0] - x, t[1] - y) > t[2] + r) && !ways.some((w) => w.pts.some((p, q) => { const n = w.pts[Math.min(q + 1, w.pts.length - 1)], ex = n[0] - p[0], ey = n[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * ex + (y - p[1]) * ey) / (ex * ex + ey * ey || 1))); return Math.hypot(p[0] + ex * t - x, p[1] + ey * t - y) < 5 + r; }));
/** Is all the ground within r u one shelf and one kind? */
const flat = (x, y, r) => { const g = new Set(), [a, b] = [(x - x0) / G, (y - y0) / G], c = r / G; for (let j = Math.floor(b - c); j <= Math.ceil(b + c); j++) for (let i = Math.floor(a - c); i <= Math.ceil(a + c); i++) g.add(corners[j]?.[i]); return g.size === 1; };
let n = 0; const put = (piece, x, y, r, turn = 'S', more = {}) => { if (!clear(x, y, r) || !flat(x, y, Math.min(r, 1.6))) return false; taken.push([x, y, r]); objects.push({ id: `${piece.split('.')[1]}-${n++}`, kind: piece.startsWith('setpiece') ? 'setpiece' : 'vignette', piece, at: at(x, y), front: turn, name: piece.split('.')[1].replace(/-/g, ' '), ...more }); return true; };
const facing = (a) => 'ESWN'[((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4], ringAt = (a, r) => [camp.x + Math.cos(a) * r, camp.y + Math.sin(a) * r], mark = (mid, x, y) => { taken.push([x, y, 1.1]); objects.push({ id: mid, kind: 'marker', at: at(x, y) }); };
const away = gateA + Math.PI, openings = ways.map((w) => { const p = w.pts[4]; return Math.atan2(p[1] - camp.y, p[0] - camp.x); }), offGate = (a) => Math.min(...openings.map((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g)))));
// who is where before anyone notices you
put('dress.mossy-log', camp.x, camp.y, 1.4, 'E', { scale: 0.42, live: true, name: 'the fire (view3d/campfire.ts lays the rest and lights it)' });
mark('fire', camp.x, camp.y); mark('chief', ...ringAt(away, 7.5)); mark('shaman', ...ringAt(away + 0.8, 7));
for (let i = 0; i < 6; i++) mark(`camp-${i}`, ...ringAt(gateA + 0.6 + i * 0.95, 4.6)); for (const q of [0, 1]) mark(`guard-${q}`, ...ringAt(gateA + (q ? 0.2 : -0.2), camp.r - 1.5));
const along = (a, o) => [cut.x + cut.ux * a - side * cut.uy * o, cut.y + cut.uy * a + side * cut.ux * o];
[[-6, 9], [-1, 13], [4, 9], [7, 14]].forEach((p, i) => mark(`cut-${i}`, ...along(...p))); mark('watch', ...along(-8, 5));
mark('camp-way', ways[0].pts[2][0], ways[0].pts[2][1]);
// the party comes in along the road, from the end that leads past the woodcutters first
const ends = [road[0], road[road.length - 1]].sort((a, b) => Math.hypot(b[0] - camp.x, b[1] - camp.y) - Math.hypot(a[0] - camp.x, a[1] - camp.y)), from = road[0] === ends[0] ? road : [...road].reverse(), s0 = from.findIndex(([x, y]) => { const [i, j] = cell(x, y); return i > 5 && j > 5 && i < W - 5 && j < H - 5; });
[0, 1, 2, 3].forEach((q) => { const p = from[s0 + 1 + (q >> 1)], b = from[s0 + 4], l = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1, e = q % 2 ? 0.9 : -0.9; mark(`start-${q}`, p[0] - (b[1] - p[1]) / l * e, p[1] + (b[0] - p[0]) / l * e); });
for (const q of [-1.1, -0.35, 0.4, 1.15]) { const a = away + q; if (offGate(a) > 0.55) put('dress.tent-canvas', ...ringAt(a, camp.r * 0.68), 2.6, facing(a + Math.PI)); }
for (const [piece, a, d] of [['dress.weapon-rack', gateA + 1.1, 0.72], ['dress.crates', gateA - 1.05, 0.74], ['dress.barrel', gateA - 1.3, 0.62], ['dress.cart', gateA - 1.6, 0.74], ['dress.straw-bales', gateA + 1.6, 0.76], ['dress.crates', away + 1.8, 0.8], ['dress.camp-stool', gateA + 0.3, 0.3], ['dress.camp-stool', away - 0.2, 0.3]]) if (offGate(a) > 0.4 || d < 0.5) put(piece, ...ringAt(a, camp.r * d), 1.1, facing(a + Math.PI));
for (const g of openings) for (const q of [-0.36, 0.36]) put('dress.spiked-barricade', ...ringAt(g + q, camp.r + 1.5), 0.6, facing(g));
// the palisade, a run between each pair of openings
const cuts = [...openings].sort((a, b) => a - b); cuts.forEach((g, i) => { const e = (i + 1 < cuts.length ? cuts[i + 1] : cuts[0] + Math.PI * 2) - 0.27, b = g + 0.27, k = Math.max(3, Math.round((e - b) / 0.32)); objects.push({ id: `palisade-${i}`, kind: 'fence', name: "the camp's palisade", style: 'paling', h: 1.9, pts: Array.from({ length: k + 1 }, (_, q) => at(...ringAt(b + (e - b) * q / k, camp.r - 0.5))) }); });
for (const [a, o] of [[2, 7], [-4, 15], [9, 9]]) put('dress.mossy-log', ...along(a, o), 1.4, 'E'); put('dress.cart', ...along(9, 5.5), 1.4, 'E');
for (const t of L.trees) if (!veils(t[0], t[1]) && ground(t[0], t[1]) === 'G' && t[0] > x0 + 6 && t[1] > y0 + 6 && Math.hypot(t[0] - glade[0], t[1] - glade[1]) > 15 && L.lerpAt(L.roadD, t[0], t[1]) > 6) put(t[5] ? 'setpiece.tree-pine' : 'setpiece.tree-oak', t[0], t[1], 2.4);
for (const t of terraces.filter((q) => q.id.startsWith('t-wood'))) objects.push({ id: `trees-${t.id}`, kind: 'scatter', name: 'the wood', terrace: t.id, pieces: ['setpiece.tree-pine', 'setpiece.tree-oak', 'setpiece.tree-pine', 'setpiece.tree-birch'], spacing: 4.6, margin: 1.4, seed: 5 });
objects.push(...flights);

const scene = { schema: 1, name, G, notes: `Generated by tools/wilds/camp-scene.mjs from land ${seed} (${L.story.kind}): a goblin camp, its woodcutters by the road, and two ways between. Change the script, not this file. Sim x, y = the scene's u less (${W * G / 2}, ${H * G / 2}).`, terraces, corners, objects };
// The one layout every scene file has (tools/kit/scene.py dump()): one terrace, corner row or object to a line.
const line = (v) => Array.isArray(v) ? `[${v.map(line).join(', ')}]` : v && typeof v === 'object' ? `{${Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${JSON.stringify(k)}: ${line(x)}`).join(', ')}}` : JSON.stringify(v);
const settings = Object.entries(scene).filter(([k]) => !['terraces', 'corners', 'objects'].includes(k)), lists = Object.entries({ terraces, corners, objects });
const out = ['{', ...settings.map(([k, v]) => `  ${JSON.stringify(k)}: ${line(v)},`), ...lists.flatMap(([k, rows], i) => [`  "${k}": [`, ...rows.map((v, n) => `    ${line(v)}${n < rows.length - 1 ? ',' : ''}`), i < lists.length - 1 ? '  ],' : '  ]']), '}', ''];
fs.writeFileSync(path.join(HERE, '..', 'kit', 'scenes', `${name}.scene.json`), out.join('\n'));
console.log(`${name}: land ${seed}, ${W * G} x ${H * G} u, road on shelf ${up}, ${objects.length} objects, ${ways.length} ways`);
const show = corners.map((r) => [...r].map((g) => { const t = terraces.find((q) => q.glyph === g); return t.id.includes('water') ? '~' : t.id.includes('wood') ? '^' : t.id.includes('road') ? '=' : t.id.includes('camp') ? 'c' : t.h > 0 ? "'" : t.h < 0 ? ',' : '.'; }));
for (const o of objects) if (o.at && o.kind !== 'setpiece') { const [i, j] = o.at.map(Math.round); if (show[j]?.[i]) show[j][i] = o.kind === 'marker' ? o.id[0] : '#'; } for (const f of flights) for (const [i, j] of f.head) if (show[Math.round(j)]) show[Math.round(j)][Math.round(i)] = '%';
console.log(show.map((r) => r.join('')).join('\n'));
