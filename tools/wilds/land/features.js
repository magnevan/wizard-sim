// Where features plug into the land. Each file in features/ calls Features.add({...}); README-features.md says how.
const Features = (() => {
  const list = [];
  /** Finds every feature its spots and lets it shape the ground and clear trees. `on` says which ids are wanted. */
  function apply(L, on = () => true) {
    L.sights = []; L.solids = []; const base = L.height, shapes = [];
    L.height = (x, y) => { let h = base(x, y); for (const s of shapes) { const dx = x - s.x, dy = y - s.y; if (dx * dx + dy * dy < s.r * s.r) h = s.fn(h, x, y, Math.sqrt(dx * dx + dy * dy)); } return h; };
    const tools = {
      /** Change the ground's height within r of x, y: fn(height now, x, y, distance from the middle). It should give the same height back at the rim. */
      shape(x, y, r, fn) { shapes.push({ x, y, r, fn }); for (const l of [L.trees, L.stones]) for (const t of l) if (Math.hypot(t[0] - x, t[1] - y) < r) t[2] = L.height(t[0], t[1]); },
      /** Take away the trees and stones for which test(x, y) holds, within r. */
      clear(x, y, r, test = () => true) { for (const k of ['trees', 'stones']) L[k] = L[k].filter((t) => Math.hypot(t[0] - x, t[1] - y) >= r || !test(t[0], t[1])); L.bare.push([x, y, r, test]); },
      /** Something a wizard can't walk through. */
      solid(x, y, r) { L.solids.push([x, y, r]); },
    };
    L.bare = [];
    for (const f of list) {
      if (!on(f.id)) continue; const rnd = Terrain.mulberry(Terrain.hashSeed(L.seed + '/' + f.id));
      const spots = (f.find(L, rnd) || []).filter((s) => s.within || L.sights.every((o) => Math.hypot(o.spot.x - s.x, o.spot.y - s.y) > o.spot.r + s.r + 10));
      for (const spot of spots) { L.sights.push({ f, spot }); f.shape?.(L, spot, tools, rnd); }
    }
    return L;
  }
  /** Is a disc free of roads, water, places and the map's rim? `room` is the gap to keep from each. */
  function free(L, x, y, r, { road = 6, water = 6, place = 10, rim = 60 } = {}) {
    if (x < r + rim || y < r + rim || x > L.SIZE - r - rim || y > L.SIZE - r - rim) return false;
    if (L.places.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + r + place)) return false;
    for (let k = 0; k < 40; k++) { const d = r * Math.sqrt((k + .5) / 40), a = k * 2.39996, X = x + d * Math.cos(a), Y = y + d * Math.sin(a); if (L.lerpAt(L.roadD, X, Y) < road || L.lerpAt(L.riverD, X, Y) < water) return false; }
    return true;
  }
  /** How far the ground rises and falls within r. */
  function rough(L, x, y, r) { let lo = 1e9, hi = -1e9; for (let k = 0; k < 24; k++) { const d = r * Math.sqrt((k + .5) / 24), a = k * 2.39996, h = L.height(x + d * Math.cos(a), y + d * Math.sin(a)); lo = Math.min(lo, h); hi = Math.max(hi, h); } return hi - lo; }
  return { list, add: (f) => list.push(f), apply, free, rough };
})();
if (typeof module !== 'undefined') module.exports = Features;
