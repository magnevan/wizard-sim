/** Which pictures to take of a dealt land, from its room and drawn scene: the same ones each time for the same land. */

/** Pieces of nature. They stand everywhere, so nobody is sent to look at one. */
export const WILD = /^setpiece\.(tree|bush|grass|meadow-flowers|fern|root|mushroom)|^dress\.(crag|outcrop|lawn-stone|chalk-boulder|down-flowers|dry-boulder|fern|moss-stone|mushroom|leaves|log-old|reed|field-stones|molehills|mossy|dead-|stream-boulders|root-)/;
/** u between two spots, at the least. */
const APART = 14;
/** u within which nothing else made stands by a thing that stands by itself; u from a spot's middle that its picture shows well. */
const ALONE = 10, SEEN = 11;
/** The widest a footpath is, u; u from the land's edge where nothing is pictured, since nobody gets there. */
const NARROW = 6, RIM = 45;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The roads and tracks of a land as lines of points (its markers `road-<r>-<n>`, `lane-<r>-<n>`), in the sim's u. */
export function roadsOf(room) {
  const lines = new Map();
  for (const m of room.markers) { const [, what, r, n] = /^(road|lane)-(\d+)-(\d+)$/.exec(m.id) ?? []; if (what) { const k = `${what}-${r}`; if (!lines.has(k)) lines.set(k, []); lines.get(k)[+n] = [m.x, m.y]; } }
  // (a single road, trip-scene.mjs, has `way-<n>` along it and `track-<n>` along its track instead)
  if (!lines.size) for (const m of room.markers) { const [, what, n] = /^(way|track)-(\d+)$/.exec(m.id) ?? []; if (what) { if (!lines.has(what)) lines.set(what, []); lines.get(what)[+n] = [m.x, m.y]; } }
  return [...lines].map(([id, pts]) => ({ id, pts: pts.filter(Boolean) }));
}

/** The ground's height (m) at a point of the sim: the nearest drawn thing's. */
export function heightOf(kit, x, y) {
  let best = 0, d = Infinity;
  for (const i of kit.instances) if (Number.isFinite(i.h) && Number.isFinite(i.x)) { const q = dist([i.x - kit.size[0] / 2, i.y - kit.size[1] / 2], [x, y]); if (q < d) { d = q; best = i.h; } }
  return best;
}

/**
 * Pictures: `land-*` the whole land, `place-*` each village, town and camp, `spot-*` what a player sees. The spots are by
 * turns where many kinds of made things stand, things that stand by themselves, crossings, bridges and plain stretches of road.
 */
export function shotsOf({ room, kit, spots = 36 }) {
  const [w, h] = kit.size, out = [], roads = roadsOf(room), on = (i) => [i.x - w / 2, i.y - h / 2], S = Math.sin((46 * Math.PI) / 180), W = 1280, H = 960;
  // (as large as one picture allows, and then its quarters)
  const k = Math.min(W / w, H / (h * S));
  out.push({ scale: 'land', name: 'land-0-whole', x: 0, y: 0, k, why: 'the whole land' });
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b], n) => out.push({ scale: 'land', name: `land-${n + 1}-${['north-west', 'north-east', 'south-west', 'south-east'][n]}`, x: (a * w) / 4, y: (b * h) / 4, k: Math.min(W / w, H / (h * S)) * 2, why: 'a quarter of it' }));
  const heightAt = (x, y) => heightOf(kit, x, y);
  const homes = room.markers.filter((m) => /^(village|taken|besieged|town)$/.test(m.id)), stops = room.markers.filter((m) => room.markers.some((o) => o.id === `before-${m.id}`) && !homes.includes(m));
  homes.forEach((m, n) => out.push({ scale: 'place', name: `place-${n}`, x: m.x, y: m.y, h: heightAt(m.x, m.y), k: 10, why: `the ${m.id}` }));
  stops.slice(0, 5).forEach((m, n) => out.push({ scale: 'place', name: `place-${homes.length + n}`, x: m.x, y: m.y, h: heightAt(m.x, m.y), k: 16, why: `the stop ${m.id}` }));

  const taken = [], spot = (x, y, why) => { if (taken.length >= spots || taken.some((t) => dist(t, [x, y]) < APART)) return false; taken.push([x, y]); out.push({ scale: 'spot', name: `spot-${String(taken.length - 1).padStart(2, '0')}`, x, y, h: heightAt(x, y), wizard: [x, y + 3.5], why }); return true; };
  const line = roads.flatMap((r) => r.pts), near = (p) => Math.min(...line.map((q) => dist(p, q)));
  const mix = (s) => [...s].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261), things = kit.instances.filter((i) => /^(dress|setpiece)\./.test(i.p) && !WILD.test(i.p)).map((i) => ({ piece: i.p, src: i.src ?? '', p: on(i) })).filter((t) => near(t.p) < 30).sort((a, b) => mix(a.src + a.piece) - mix(b.src + b.piece));
  // what stands by itself beside a road, one of each kind first; and the places where most kinds not yet pictured stand together
  const kinds = new Map(), alone = things.filter((t) => !things.some((o) => o !== t && dist(o.p, t.p) < ALONE)).map((t) => { const turn = kinds.get(t.piece) ?? 0; kinds.set(t.piece, turn + 1); return { ...t, turn }; }).sort((a, b) => a.turn - b.turn).map((t) => [t.p, `${t.piece}, by itself`]);
  const left = new Set(things.map((t) => t.piece)), crowds = [];
  while (left.size) { let best = null; for (const t of things) { const has = new Set(things.filter((o) => dist(o.p, t.p) < SEEN && left.has(o.piece)).map((o) => o.piece)); if (has.size > (best?.has.size ?? 0)) best = { p: t.p, has }; } if (!best) break; for (const k of best.has) left.delete(k); crowds.push([best.p, [...best.has].slice(0, 4).join(', ')]); }
  const ends = roads.flatMap((r) => [r.pts[0], r.pts.at(-1)]), crossings = ends.filter((p, i) => ends.findIndex((q) => dist(p, q) < 4) === i && ends.filter((q) => dist(p, q) < 4).length > 2).map((p) => [p, 'a crossing']);
  const bridges = [...new Map(kit.instances.filter((i) => i.p === 'fence.run' && /^bridge-/.test(i.src ?? '')).map((i) => [i.src.split('-')[1], [(i.pts[0][0] + i.pts.at(-1)[0]) / 2 - w / 2, (i.pts[0][1] + i.pts.at(-1)[1]) / 2 - h / 2]])).values()].map((p) => [p, 'a bridge']);
  const plain = line.filter((_, i) => i % 9 === 5).map((p) => [p, 'a stretch of road']);
  const by = [crowds, alone, crossings, alone, crowds, alone, bridges, alone, plain], at = new Map(by.map((l) => [l, 0]));
  for (let n = 0, idle = 0; taken.length < spots && idle < by.length; n++) { const l = by[n % by.length]; let got = false; while (!got && at.get(l) < l.length) { const [p, why] = l[at.get(l)]; at.set(l, at.get(l) + 1); got = spot(...p, why); } idle = got ? 0 : idle + 1; }
  return out;
}

/** Pictures for a round about the ways: the land, then of every footpath one from above (`way-*`) and what a player sees at its ends, and by turns bends of footpaths, crossings and places where a road stops. */
export function wayShots({ room, kit, spots = 30 }) {
  const [w, h] = kit.size, out = shotsOf({ room, kit, spots: 0 }).filter((s) => s.scale === 'land');
  const lines = kit.instances.filter((i) => i.p === 'ground.wear').map((i) => ({ w: i.w, pts: i.pts.map(([x, y]) => [x - w / 2, y - h / 2]), src: i.src }));
  const long = (l) => l.pts.reduce((sum, p, i) => sum + (i ? dist(p, l.pts[i - 1]) : 0), 0), paths = lines.filter((l) => l.w <= NARROW && long(l) > 3).sort((a, b) => long(b) - long(a)), roads = lines.filter((l) => l.w > NARROW && l.src.startsWith('road-'));
  const inside = ([x, y]) => Math.abs(x) < w / 2 - RIM && Math.abs(y) < h / 2 - RIM, middle = (l) => l.pts[l.pts.length >> 1];
  const high = []; // (footpaths close together share a picture)
  for (const l of paths) { const m = middle(l); if (high.length < 10 && inside(m) && !high.some((o) => dist(o, m) < 34)) { high.push(m); out.push({ scale: 'way', name: `way-${high.length - 1}`, x: m[0], y: m[1], h: heightOf(kit, ...m), k: 16, why: l.src }); } }
  const ends = paths.map((l) => [l.pts[0], l.pts.at(-1)].map((p) => [p, `an end of ${l.src}`])), bends = paths.flatMap((l) => l.pts.filter((_, i) => i % 10 === 8).map((p) => [p, `along ${l.src}`])), tips = roads.flatMap((l) => [[l.pts[0], l], [l.pts.at(-1), l]]);
  const others = (p, l) => roads.filter((o) => o !== l && o.pts.some((q) => dist(p, q) < 5)).length, crossings = tips.filter(([p, l]) => others(p, l) > 1).map(([p]) => [p, 'a crossing']), stops = tips.filter(([p, l]) => !others(p, l)).map(([p, l]) => [p, `${l.src} stops`]);
  // (the last of a road that leaves the land lies past where the party is taken on: no player sees it stop)
  const gone = room.markers.filter((m) => m.id.startsWith('onward-')), left = (p) => gone.some((m) => dist([m.x, m.y], p) < 60);
  const by = [ends.map((e) => e[0]), ends.map((e) => e[1]), crossings, bends, stops.filter(([p]) => !left(p))], taken = [];
  for (let n = 0, idle = 0; taken.length < spots && idle < by.length; n++) {
    const l = by[n % by.length]; let got = false;
    while (!got && l.length) { const [p, why] = l.shift(); if (!inside(p) || taken.some((t) => dist(t, p) < APART)) continue; got = true; out.push({ scale: 'spot', name: `spot-${String(taken.length).padStart(2, '0')}`, x: p[0], y: p[1], h: heightOf(kit, ...p), wizard: [p[0], p[1] + 3.5], why }); taken.push(p); }
    idle = got ? 0 : idle + 1;
  }
  return out;
}
