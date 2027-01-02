/**
 * What stops a wizard on a dealt land, beside what is drawn there: sends a body straight ahead in sixteen directions from spots along the roads, the
 * places and the open ground, through the sim's own rock, and asks at every stop how much further it would have got past the things one sees.
 *   node scripts/land-stops.mjs [--list 20] [--json out.json] <land.json> [...]     # counts by what it was that stopped it, and the worst spots
 * `unseen`: nothing to see for UNSEEN u past the stop. `ghost`: something solid to look at that it went GHOST u into.
 * why: code/2027-01-02-what-stops-a-wizard-is-seen
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), GAME = join(HERE, '..'), KIT = JSON.parse(readFileSync(join(GAME, '../tools/kit/kit.json'), 'utf8')).pieces, MODELS = join(GAME, 'content/generated/meshy/kit');
/** A wizard's radius and half a wall's thickness (sim BODY.wizardRadius, STRUCT.wallThickness), u. */
const BODY = 0.45, WALL = 0.25;
/** u between two things asked along a way, how far it goes, and how many ways from a spot. */
const WAY = { step: 0.2, far: 12, turns: 16 };
/** u a body could go on past where it is stopped, by what is drawn, that make the stop one nobody sees; u it goes into a thing before that counts. */
export const UNSEEN = 1.6, GHOST = 0.9;
/** u a body is pushed aside by the edge of a thing, and slides on round it, without anybody minding. */
const GRAZE = 0.35;
/** The share of the ways beside roads and places that may end so on a land. Lands had 1.4 to 12 % of them while only 9 u in a row with nothing by them were asked about. */
export const MOST = 0.007;
/** The slab of a model that a walker meets, u over the ground. */
const SLAB = [0.45, 2.2];
/** u over the ground: what stays under it is stepped over as readily as it stops somebody, so it is no ghost. */
const WAIST = 1;
const M = 1 / 0.6;
/** m of a drop that shows as a bank or a cliff where no ground slopes. */
const BANK = 0.5;

/** The stems of what is grown in code (client world/foliage.ts), m; a bush is as wide as its footprint. */
const STEM = { 'setpiece.tree-pine': 0.3, 'setpiece.tree-oak': 0.42, 'setpiece.tree-birch': 0.16, 'setpiece.tree-thorn': 0.35, 'setpiece.tree-snowpine': 0.75, 'setpiece.tree-cherry': 0.33 };
/** What the client makes in code or paints, and animals (client world/old-gate.ts, crags.ts, kit-river.ts, animals.ts): no model to read, as wide as the footprint. */
const MADE = /\.(light-stone|old-gate|stone-coffer|outcrop|crag|lawn-stone|reeds|sedge|cock|white-hen|brown-hen|goat|goat-ridden)$/;
const models = new Map();
/** A piece's model as points [across, front] of a 0.25 u grid, where it stands in the slab; null if it has none, which is said once where it ought to. */
export function modelOf(piece) {
  const name = piece.split('.')[1];
  if (models.has(name)) return models.get(name);
  if (MADE.test(piece)) return null;
  let out = null;
  try {
    const b = readFileSync(join(MODELS, `${name}.glb`)), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n), cells = new Map();
    const read = (i, size) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType]; if (!T || (v.byteStride && v.byteStride !== size * T.BYTES_PER_ELEMENT)) throw new Error('layout'); return new T(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + a.count * size * T.BYTES_PER_ELEMENT)); };
    const mark = (x, y, z) => { if (y >= SLAB[0] && y <= SLAB[1]) { const p = [Math.round(x * 4) / 4, Math.round(z * 4) / 4, y], was = cells.get(`${p[0]},${p[1]}`); if (!was || was[2] < y) cells.set(`${p[0]},${p[1]}`, p); } };
    const walk = (i, [ox, oy, oz], s) => {
      const q = j.nodes[i], t = q.translation ?? [0, 0, 0], k = s * (q.scale?.[0] ?? 1), o = [ox + t[0] * s, oy + t[1] * s, oz + t[2] * s];
      for (const p of q.mesh === undefined ? [] : j.meshes[q.mesh].primitives) {
        const v = read(p.attributes.POSITION, 3), ix = p.indices === undefined ? v.keys() : read(p.indices, 1), at = (h) => [o[0] + v[h * 3] * k, o[1] + v[h * 3 + 1] * k, o[2] + v[h * 3 + 2] * k], list = [...ix];
        for (let f = 0; f + 2 < list.length; f += 3) { const [a, b2, c] = [at(list[f]), at(list[f + 1]), at(list[f + 2])], m = Math.min(24, Math.ceil(Math.max(Math.hypot(a[0] - b2[0], a[1] - b2[1], a[2] - b2[2]), Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2])) / 0.25)); for (let u = 0; u <= m; u++) for (let w = 0; w <= m - u; w++) { const e = u / m, g = w / m, r = 1 - e - g; mark(a[0] * r + b2[0] * e + c[0] * g, a[1] * r + b2[1] * e + c[1] * g, a[2] * r + b2[2] * e + c[2] * g); } }
      }
      for (const c of q.children ?? []) walk(c, o, k);
    };
    for (const i of j.scenes[j.scene ?? 0].nodes) walk(i, [0, 0, 0], 1);
    out = [...cells.values()];
  } catch (e) { console.warn(`land-stops: no model read for ${piece} (${e.message}): taken to be as wide as its footprint`); out = null; }
  models.set(name, out);
  return out;
}

const segD = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0; return Math.hypot(px - ax - dx * t, py - ay - dy * t); };
/** Things by squares of 4 u: [x0, y0, x1, y1, thing]. */
function grid(things) {
  const of = new Map();
  for (const t of things) for (let i = Math.floor(t.box[0] / 4); i <= Math.floor(t.box[2] / 4); i++) for (let j = Math.floor(t.box[1] / 4); j <= Math.floor(t.box[3] / 4); j++) { const k = i * 65536 + j; if (!of.has(k)) of.set(k, []); of.get(k).push(t); }
  return (x, y) => of.get(Math.floor(x / 4) * 65536 + Math.floor(y / 4)) ?? [];
}
const PAD = 0.8;
const line = (ax, ay, bx, by, half, more) => ({ seg: [ax, ay, bx, by], half, box: [Math.min(ax, bx) - half - PAD, Math.min(ay, by) - half - PAD, Math.max(ax, bx) + half + PAD, Math.max(ay, by) + half + PAD], ...more });
const spot = (x, y, r, more) => ({ x, y, r, box: [x - r - PAD, y - r - PAD, x + r + PAD, y + r + PAD], ...more });
const boxD = ([cx, cy, ax, ay, bx, by, hw, hd], x, y) => { const u = Math.abs((x - cx) * ax + (y - cy) * ay) - hw, v = Math.abs((x - cx) * bx + (y - cy) * by) - hd; return u < 0 && v < 0 ? Math.max(u, v) : Math.hypot(Math.max(0, u), Math.max(0, v)); };
const away = (t, x, y) => (t.rect ? boxD(t.rect, x, y) : t.seg ? segD(x, y, ...t.seg) - t.half : Math.hypot(x - t.x, y - t.y) - t.r);

/** What a player sees standing on a land and takes for solid, in the sim's u. */
export function drawn(kit) {
  const [ox, oy] = [kit.size[0] / 2, kit.size[1] / 2], out = [];
  for (const i of kit.instances) {
    const x = i.x - ox, y = i.y - oy, k = KIT[i.p], s = i.scale ?? 1;
    if (i.p === 'cliff.face') for (let q = 1; q < i.pts.length; q++) out.push(line(i.pts[q - 1][0] - ox, i.pts[q - 1][1] - oy, i.pts[q][0] - ox, i.pts[q][1] - oy, 0.5, { p: 'cliff', it: i }));
    else if (i.p === 'fence.run') { for (const v of [...(i.spans ?? []).map((v) => [v[0], v[1], v[3], v[4]]), ...(i.gates ?? []).filter((g) => g[6]).map((g) => g.slice(0, 4))]) out.push(line(v[0] - ox, v[1] - oy, v[2] - ox, v[3] - oy, (i.thick ?? 0.4) / 2, { p: `fence ${i.style}`, it: i })); }
    else if (k && ['setpiece', 'vignette', 'dress'].includes(k.class)) {
      const more = { p: i.p, it: i, loose: (i.up ?? 0) > 0, walked: !!k.walked || k.height < 0.3 };
      if (STEM[i.p]) { out.push(spot(x, y, STEM[i.p] * M * s, more)); continue; }
      if (k.height < 0.3) continue;
      const [fw, fd] = k.footprint, c = Math.cos(i.rot), n = Math.sin(i.rot), model = k.grow ? null : modelOf(i.p), at = (u, v) => [x + (u * n + v * c) * s, y + (-u * c + v * n) * s];
      if (model?.length) for (const [u, v, tall] of model) out.push(spot(...at(u, v), 0.15 * s, tall < WAIST ? { ...more, low: true } : more));
      else if (k.grow || k.shape === 'round') out.push(spot(x, y, (fw / 2) * 0.95 * s, more));
      else {
        // (the rock of the chalk hills and the pass lies one way, however the piece was turned: kit-render.ts crag, outcrop)
        const grain = !!kit.land && /\.(crag|outcrop|lawn-stone)$/.test(i.p) && Math.abs(c) <= 0.7, r = Math.hypot(fw, fd) * s / 2; out.push({ rect: [x, y, ...(grain ? [1, 0, 0, 1] : [n, -c, c, n]), (fw * s) / 2 * 0.95, (fd * s) / 2 * 0.95], box: [x - r - PAD, y - r - PAD, x + r + PAD, y + r + PAD], ...more });
      }
    }
  }
  for (const b of kit.buildings ?? []) for (const v of [...b.volumes.filter((q) => q.role === 'block' || (q.role === 'landing' && !q.steps)), ...(b.solid ?? [])]) v.poly.forEach((p, n) => { const q = v.poly[(n + 1) % v.poly.length]; out.push(line(p[0] - ox, p[1] - oy, q[0] - ox, q[1] - oy, 0.05, { p: 'building', it: b })); });
  for (const b of kit.buildings ?? []) for (const v of b.columns ?? []) v.poly.forEach((p, n) => { const q = v.poly[(n + 1) % v.poly.length]; out.push(line(p[0] - ox, p[1] - oy, q[0] - ox, q[1] - oy, 0.05, { p: 'building', it: b })); });
  return out;
}

/** The sim's walls of a land for a body that wades, each with what it belongs to. `terrain`: the sim's createTerrain(room, true). */
export function walls(room, kit, terrain) {
  const [ox, oy] = [kit.size[0] / 2, kit.size[1] / 2], rocks = room.rock.length, firstCliff = rocks - (room.height?.cliffs?.length ?? 0), out = [];
  const feet = grid(kit.instances.filter((i) => KIT[i.p]?.footprint && !(i.up > 0)).map((i) => { const k = KIT[i.p], r = Math.max(Math.hypot(...k.footprint) / 2, ...(k.stem ?? []), k.roots ? 8 : 0) * Math.max(1, i.scale ?? 1); return { it: i, box: [i.x - ox - r, i.y - oy - r, i.x - ox + r, i.y - oy + r] }; }));
  const owner = (x, y) => feet(x, y).map(({ it }) => { const [fw, fd] = KIT[it.p].roots ? [15, 15] : KIT[it.p].footprint, k = Math.max(1, it.scale ?? 1), dx = x - it.x + ox, dy = y - it.y + oy, v = dx * Math.cos(it.rot) + dy * Math.sin(it.rot), u = dx * Math.sin(it.rot) - dy * Math.cos(it.rot); return [Math.max(Math.abs(u) / (fw * k / 2), Math.abs(v) / (fd * k / 2)), it]; }).filter((q) => q[0] < 1.05 && !KIT[q[1].p].walked && KIT[q[1].p].height >= 0.3).sort((a, b) => a[0] - b[0])[0]?.[1];
  const fences = kit.instances.filter((i) => i.p === 'fence.run').flatMap((i) => (i.spans ?? []).map((v) => [v[0] - ox, v[1] - oy, v[3] - ox, v[4] - oy, i]));
  const tier = room.height?.rows, high = (x, y) => room.height?.metres['0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'.indexOf(tier?.[Math.floor((y + room.h / 2) * 2)]?.[Math.floor((x + room.w / 2) * 2)])] ?? 0;
  for (let k = 0; k < terrain.n; k++) {
    if (terrain.bank[k]) continue;
    const s = [terrain.x1[k], terrain.y1[k], terrain.x2[k], terrain.y2[k]], mx = (s[0] + s[2]) / 2, my = (s[1] + s[3]) / 2, len = Math.hypot(s[2] - s[0], s[3] - s[1]) || 1, it = k >= rocks ? owner(mx, my) : null;
    // (a bank or a cliff shows itself by how far it drops: client world/kit-meadow-bank.ts)
    const rise = k < rocks ? Math.abs(high(mx + (s[3] - s[1]) * 0.6 / len, my - (s[2] - s[0]) * 0.6 / len) - high(mx - (s[3] - s[1]) * 0.6 / len, my + (s[2] - s[0]) * 0.6 / len)) : 0;
    const fence = k >= rocks && !it ? fences.find((f) => segD(mx, my, f[0], f[1], f[2], f[3]) < 0.1) : null;
    out.push(line(...s, WALL, { p: k < firstCliff ? 'ground ends' : k < rocks ? 'step' : it?.p ?? (fence ? `fence ${fence[4].style}` : 'building'), it: it ?? fence?.[4], shows: !kit.slopes && rise >= BANK }));
  }
  return out;
}

/** Sends the bodies out. Every stop that isn't seen and everything gone into: { kind, p, x, y, ux, uy, more, zone }, and how many ways went out. Without `wilds` only along the roads and round the places. */
export function stopsOf(room, kit, terrain, wilds = true) {
  const see = drawn(kit), solid = walls(room, kit, terrain), seen = grid(see), shut = grid(solid), w = room.w / 2 - 6, h = room.h / 2 - 6;
  const hit = (g, x, y, r, only) => { let best = null, d = r; for (const t of g(x, y)) { if (only && !only(t)) continue; const q = away(t, x, y); if (q < d) { d = q; best = t; } } return best; };
  // where one can get to
  const S = 1, key = (i, j) => (i + 2048) * 4096 + j + 2048, [sx, sy] = room.starts[0], open = new Set([key(0, 0)]), stack = [[0, 0]];
  const free = (x, y) => Math.abs(x) < w && Math.abs(y) < h && !hit(shut, x, y, BODY);
  while (stack.length) { const [i, j] = stack.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(i + a, j + b); if (open.has(k) || !free(sx + (i + a) * S, sy + (j + b) * S) || !free(sx + (i + a / 2) * S, sy + (j + b / 2) * S)) continue; open.add(k); stack.push([i + a, j + b]); } }
  const reached = (x, y) => open.has(key(Math.round((x - sx) / S), Math.round((y - sy) / S)));
  // the spots: along the roads and tracks and to both sides of them, round the places, and a net over the open ground
  const at = new Map(room.markers.map((m) => [m.id, m])), from = [], roads = [];
  // (a land with one road names it `way`)
  for (const line of [...['road', 'lane'].flatMap((what) => { const all = []; for (let r = 0; at.has(`${what}-${r}-0`); r++) all.push(`${what}-${r}`); return all; }), ...(at.has('road-0-0') ? [] : ['way'])]) for (let n = 1; at.has(`${line}-${n}`); n++) { const a = at.get(`${line}-${n - 1}`), b = at.get(`${line}-${n}`); if (!a) continue; const l = Math.hypot(b.x - a.x, b.y - a.y) || 1; for (let u = 0; u < l; u += 4) { const x = a.x + ((b.x - a.x) * u) / l, y = a.y + ((b.y - a.y) * u) / l; roads.push([x, y]); for (const o of [0, 5, -5, 10, -10]) from.push([x - ((b.y - a.y) / l) * o, y + ((b.x - a.x) / l) * o, 'road']); } }
  for (const m of room.markers) if (/^glade-\d+$/.test(m.id) || (m.id.startsWith('before-') && at.has(m.id.slice(7)))) { const c = m.id.startsWith('before-') ? at.get(m.id.slice(7)) : m; for (const r of [0, 8, 16]) for (let q = 0; q < (r ? 8 : 1); q++) from.push([c.x + Math.cos(q * 0.785) * r, c.y + Math.sin(q * 0.785) * r, 'place']); }
  const byRoad = grid(roads.map(([x, y]) => spot(x, y, 18)));
  if (wilds) for (let x = -w; x < w; x += 9) for (let y = -h; y < h; y += 9) if (!byRoad(x, y).some((t) => away(t, x, y) < 0)) from.push([x, y, 'open']);
  // (the sun cult's pit has stones all round its rim, which the game draws: view3d/sun.ts)
  const pit = at.get('pit'), rim = (x, y) => !!pit && Math.hypot(x - pit.x, y - pit.y) < 12;
  const out = [], ways = { road: 0, place: 0, open: 0 }, stopped = { road: 0, place: 0, open: 0 };
  for (const [x, y, zone] of from) if (reached(x, y) && free(x, y)) for (let q = 0; q < WAY.turns; q++) {
    const a = (q + 0.5) * ((2 * Math.PI) / WAY.turns), ux = Math.cos(a), uy = Math.sin(a), inside = hit(seen, x, y, 0);
    ways[zone]++;
    let d = 0, into = null, stop = null;
    for (; d < WAY.far; d += WAY.step) {
      const px = x + ux * d, py = y + uy * d;
      if ((stop = hit(shut, px, py, BODY))) break;
      if (!into && !inside) { const t = hit(seen, px, py, -0.05, (v) => !v.walked && !v.low); if (t) into = { t, d }; }
    }
    if (into && (stop ? d : WAY.far) - into.d > GHOST) out.push({ kind: 'ghost', p: `${into.t.p}${into.t.loose ? ' (loose)' : ''}`, x: x + ux * into.d, y: y + uy * into.d, ux, uy, more: d - into.d, zone });
    if (!stop) continue;
    stopped[zone]++;
    if (stop.shows) continue;
    let more = 0; const wide = stop.p === 'ground ends' ? BODY : BODY + GRAZE;
    for (; more < 6; more += WAY.step) if (hit(seen, x + ux * (d + more), y + uy * (d + more), wide, (v) => !v.walked || v.it === stop.it)) break;
    if (more > UNSEEN && !rim(x + ux * d, y + uy * d) && Math.abs(x + ux * d) < w - 2 && Math.abs(y + uy * d) < h - 2) out.push({ kind: 'unseen', p: stop.p, x: x + ux * d, y: y + uy * d, ux, uy, more, zone });
  }
  return { ways, stopped, out };
}

/** The share of the ways along a land's roads and round its places that end at nothing one sees. */
export function unseenShare({ room, kit }, terrain) { const { ways, out } = stopsOf(room, kit, terrain, false); return out.filter((s) => s.kind === 'unseen').length / (ways.road + ways.place); }

/** What a wide land is thrown away for: too many of the ways along its roads and round its places end at nothing one sees. `kit`: with the scene it is drawn from. */
export function stopFaults({ room, kit }, terrain, most = MOST) {
  const { ways, out } = stopsOf(room, kit, terrain, false), bad = out.filter((s) => s.kind === 'unseen'), all = ways.road + ways.place, share = bad.length / all;
  if (!all) return ['no road or place on it that one gets to from the start, so nothing could be asked about what stops one'];
  return share > most ? [`${(share * 100).toFixed(1)} % of the ways by its roads end at nothing one sees, as at ${Math.round(bad[0].x)}, ${Math.round(bad[0].y)}`] : [];
}

async function main() {
  const args = process.argv.slice(2), take = (n, or) => { const i = args.indexOf(`--${n}`); return i < 0 ? or : args.splice(i, 2)[1]; }, list = +take('list', 0), json = take('json', '');
  const { createServer } = await import('vite'), server = await createServer({ root: GAME, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  const { createTerrain } = await server.ssrLoadModule('/packages/sim/src/terrain.ts'), all = {}, ways = { road: 0, place: 0, open: 0 }, stopped = { ...ways }, kept = [];
  for (const file of args) {
    const { room, kit } = JSON.parse(readFileSync(file, 'utf8')), r = stopsOf(room, kit, createTerrain(room, true)), id = room.id;
    for (const z of Object.keys(ways)) { ways[z] += r.ways[z]; stopped[z] += r.stopped[z]; }
    for (const s of r.out) { const k = `${s.kind} ${s.p}`; all[k] ??= { n: 0, road: 0, place: 0, open: 0, lands: new Set() }; all[k].n++; all[k][s.zone]++; all[k].lands.add(id); kept.push({ id, land: kit.land ?? 'wood', ...s }); }
  }
  await server.close();
  console.log('ways', ways, 'stopped', stopped);
  for (const [k, v] of Object.entries(all).sort((a, b) => b[1].n - a[1].n).slice(0, 70)) console.log(`${k.padEnd(44)} ${String(v.n).padStart(6)}  road ${v.road} place ${v.place} open ${v.open}  on ${v.lands.size}`);
  for (const s of kept.slice(0, list)) console.log(JSON.stringify(s));
  if (json) writeFileSync(json, JSON.stringify(kept.map((s) => ({ ...s, x: +s.x.toFixed(1), y: +s.y.toFixed(1), ux: +s.ux.toFixed(2), uy: +s.uy.toFixed(2), more: +s.more.toFixed(1) }))));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
