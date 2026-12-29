/**
 * How a village of a wide land lies on its ground: by what its people do all day, so that everything in it is there for somebody.
 * The well stands on a green where the roads meet, with the inn beside it; plots lie shoulder to shoulder along the roads, a house at
 * the front of each and its fenced yard behind; past the yards is one shared field in long strips with a lane of its own; a path goes
 * down to the water if there is any; and the dead lie together at the edge. What there is no room for is told, not left out quietly.
 * why: design/2026-12-28-every-place-has-a-reason
 */
import { dist } from './route.mjs';
import { YARDS, furnish, outline, shape, within } from './yards.mjs';

/** u from one strip of field to the next, along its furrows and across them: a little less than its soil (setpiece.field-*), so that they lie as one field. */
const STRIP = [14.9, 9.3];
/** u from the green's middle to its edge, and between two plots. */
const GREEN = 11, GAP = 1.6;
const CROPS = ['setpiece.field-wheat', 'setpiece.field-greens', 'setpiece.field-beans'];

/**
 * `arms`: every road out of the village, as points from its middle outward. `free(x, y, r)`: is this open, level, dry ground with nothing on it?
 * `wet(x, y)`: is there water? `at(x, y)`: the scene's coordinates. `shut(x, y, r)`: nothing else may stand here. `robbed`: somebody has had the dead out of their graves. Returns what was laid and `short`: what there was no room for.
 */
export function layVillage({ hub, arms, kinds, rnd, builders, halfOf, put, shut, free, wet, roadNear, trackNear, trodden, fence, objects, at, robbed = false }) {
  const c = [hub.x, hub.y], dealt = {}, got = { plots: 0, lanes: 0, yards: 0, strips: 0, water: false, graves: 0 }, short = [];
  const along = (pts, i) => { const a = pts[Math.max(0, i - 3)], b = pts[Math.min(pts.length - 1, i + 3)], l = dist(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  /** A place from its middle: `s` u along `u`, `t` u across it. */
  const from = ([x, y], [ux, uy], s, t) => [x + ux * s - uy * t, y + uy * s + ux * t];
  /** Is a rectangle round [x, y], `a` and `b` u to its sides, all free ground? */
  const open = (m, u, a, b, r = 1) => { for (let s = -a; ; s = Math.min(a, s + 2.4)) { for (let t = -b; ; t = Math.min(b, t + 2.4)) { if (!free(...from(m, u, s, t), r)) return false; if (t >= b) break; } if (s >= a) return true; } };
  const fill = (m, u, a, b) => { for (let s = -a + 1; s < a + 1; s += 2.4) for (let t = -b + 1; t < b + 1; t += 2.4) shut(...from(m, u, Math.min(s, a - 0.6), Math.min(t, b - 0.6)), 1.5); };
  const line = (a, b, step = 2) => { const n = Math.max(1, Math.ceil(dist(a, b) / step)); return Array.from({ length: n + 1 }, (_, q) => [a[0] + ((b[0] - a[0]) * q) / n, a[1] + ((b[1] - a[1]) * q) / n]); };
  /** A way people have worn, a little crooked, kept free of anything else. */
  const path = (a, b, w, what, sway = 1.2) => { const l = dist(a, b) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, pts = line(a, b, 3).map(([x, y], q, all) => { const o = Math.sin((q / (all.length - 1)) * Math.PI * 2) * Math.min(sway, l / 24); return [x + nx * o, y + ny * o]; }); trodden(pts, w, what); for (const p of pts) shut(...p, w / 2 + 0.6); };
  /** The compass bearing of a direction: 0 is up the screen, 90 to the right. */
  const bearing = ([x, y]) => (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360;

  // ---- the way down to the water, first of all: it is why the village is here. From the green, or off a road that goes some of the way
  let down = null;
  {
    let best = null;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 36) for (let d = 30; d < 104; d += 2) {
      const p = [c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d];
      if (!wet(...p)) continue;
      const end = [c[0] + Math.cos(a) * (d - 3), c[1] + Math.sin(a) * (d - 3)], green = [c[0] + Math.cos(a) * GREEN * 0.7, c[1] + Math.sin(a) * GREEN * 0.7];
      // (it keeps well off the roads once it has left them: nobody wears a second way beside the first)
      for (const { head, far } of [{ head: green, far: 0 }, ...arms.flatMap((pts) => pts.map((head, i) => ({ head, far: i * 2 })).filter((q) => q.far > GREEN + 3 && q.far < hub.r && q.far % 6 === 0))]) {
        const way = line(head, end), cost = far + dist(head, end);
        if (best && cost >= best.cost || way.length < 7 || !way.slice(4).every((q) => free(...q, 0.8)) || way.slice(9).some((q) => roadNear(...q) < 9)) continue;
        best = { cost, a: Math.atan2(end[1] - head[1], end[0] - head[0]), head, end, far };
      }
      break;
    }
    if (best) {
      const { head, end, a, far } = best, u = [Math.cos(a), Math.sin(a)];
      path(head, from(end, u, 2.2, 0), 2.2, 'the way down to the water', 2.6); if (!far) trodden([c, head], 2.2, 'the way down to the water'); got.water = true; down = line(far ? head : c, end);
      const first = (piece, r, spots, more) => spots.some(([s, t]) => put(piece, ...from(end, u, s, t), r, { keep: 0, ...more }));
      if (!first('dress.old-boat', 2.2, [-3, -4.6, -6.4, -8.4].flatMap((s) => [[s, 4.8], [s, -4.8], [s, 7], [s, -7]]), { turn: bearing([-u[1], u[0]]), name: "a boat of the village's" })) short.push('a boat');
      first('dress.wash-tub', 1.1, [-2.5, -4.5, -7, -9, -12].flatMap((s) => [[s, 3], [s, -3]]), { turn: 'S', name: 'where they wash' });
    }
  }

  // ---- a village with few roads has a lane or two of its own from the green, where there is most room, and people live along those
  arms = [...arms];
  const own = [], doors = [], beside = down ? [down] : [];
  while (arms.length < 3) {
    let best = null;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 24) {
      const turn = Math.min(...[...arms, ...beside].map((pts) => { const [x, y] = pts[Math.min(pts.length - 1, 12)], q = Math.atan2(y - c[1], x - c[0]) - a; return Math.abs(Math.atan2(Math.sin(q), Math.cos(q))); }));
      if (turn < 1.05) continue;
      const pts = [];
      for (let d = 0; d < hub.r - 8; d += 2) { const b = a + 0.22 * Math.sin((d / hub.r) * Math.PI * 1.4), q = [c[0] + Math.cos(b) * d, c[1] + Math.sin(b) * d]; if (d > GREEN + 4 && (!free(...q, 2) || (d > GREEN + 10 && beside.some((all) => all.some((o) => dist(o, q) < 11))))) break; pts.push(q); }
      const score = pts.length + turn * 4;
      if (pts.length > 15 && (!best || score > best.score)) best = { score, pts };
    }
    if (!best) break;
    for (const [i, q] of best.pts.entries()) if (i > 3) shut(...q, 2.2);
    arms.push(best.pts); own.push(best.pts); got.lanes++;
  }

  // ---- the shared field, on the largest stretch of open ground behind the plots, its furrows along the road it belongs to
  const roads = arms.flatMap((pts, n) => pts.map((p, i) => ({ p, n, i, u: along(pts, i) })));
  // (behind a row of plots if it can be, however small; right by the road only where there is no such place)
  field: for (const [long, wide, near] of [[3, 3], [3, 2], [2, 3], [2, 2], [3, 1], [3, 2, true], [2, 2, true], [2, 1, true]]) {
    const a = (long * STRIP[0]) / 2, b = (wide * STRIP[1]) / 2;
    let best = null;
    for (const { p, u, i } of roads) if (i % 2 === 0) for (const side of [1, -1]) for (const off of near ? [16, 12, 8] : [26, 29, 32, 36, 40]) {
      const m = from(p, u, 0, side * (off + b)), d = dist(m, c);
      if (d > hub.r + 18 || roads.some((q) => { const x = q.p[0] - m[0], y = q.p[1] - m[1]; return Math.hypot(Math.max(0, Math.abs(x * u[0] + y * u[1]) - a), Math.max(0, Math.abs(-x * u[1] + y * u[0]) - b)) < off - 5; })) continue;
      const score = Math.abs(d - 46) + off;
      if (best && score >= best.score || !open(m, u, a + 1.6, b + 1.6)) continue;
      best = { score, m, u, p, side, off };
    }
    if (!best) continue;
    // (which crop lies nearest the lane is every village's own)
    const { m, u, p, side } = best, n = Math.floor(Math.abs(c[0] * 7 + c[1] * 13)), first = CROPS[n % 3], rest = CROPS.filter((q) => q !== first), crops = [first, ...(n % 2 ? rest : rest.reverse())];
    for (let t = 0; t < wide; t++) for (let s = 0; s < long; s++) {
      const [x, y] = from(m, u, (s + 0.5) * STRIP[0] - a, (t + 0.5) * STRIP[1] - b);
      objects.push({ id: `field-${hub.id}-${t}-${s}`, kind: 'setpiece', piece: crops[t % 3], at: at(x, y), turn: Math.round(bearing([-u[1], u[0]])) % 360, name: "a strip of the village's field" });
      got.strips++;
    }
    fill(m, u, a + 2, b + 2);
    // the lane to it, and a wall round the other three sides, open at the back
    const gate = from(m, u, 0, -side * (b + 1));
    path(p, gate, 2.6, 'the lane to the field');
    // (and along the front of it, where the plough turns and each goes to a strip of their own)
    trodden([from(m, u, -a * 0.86, -side * (b + 1.3)), from(m, u, -a * 0.3, -side * (b + 0.9)), from(m, u, a * 0.4, -side * (b + 1.4)), from(m, u, a * 0.86, -side * (b + 1))], 2.2, "the headland of the village's field");
    const w = 2.2;
    fence('field-wall', [from(m, u, -a - w, -side * (b + 0.6)), from(m, u, -a - w, side * (b + w)), from(m, u, -a * 0.2, side * (b + w))], "the wall of the village's field", 0.9, 'field');
    fence('field-wall', [from(m, u, a * 0.2, side * (b + w)), from(m, u, a + w, side * (b + w)), from(m, u, a + w, -side * (b + 0.6))], "the wall of the village's field", 0.9, 'field');
    // the barn stands by its gate
    barn: for (const s of [9, -9, 13, -13]) for (const t of [6.5, 9, 12]) if (put('house.barn', ...from(gate, u, s, -side * t), 6, { turn: bearing([-u[0] * Math.sign(s), -u[1] * Math.sign(s)]), look: builders, name: "the village's barn" })) {
      // (carts go in at its front, which looks to the lane)
      trodden([from(gate, u, s - Math.sign(s) * halfOf('barn')[1], -side * t), from(gate, u, s * 0.2, -side * (t + 0.6)), from(gate, u, 0, -side * (t + 1.4))], 2.6, 'the way into the barn');
      got.plots++; break barn;
    }
    break field;
  }
  if (!got.strips) short.push('a field');
  if (!got.plots) short.push('a barn'); // (no house stands yet)

  const slots = roads.map((q) => ({ ...q, d: dist(q.p, c) })).filter((q) => q.d > GREEN && q.d < hub.r - 4).sort((a, b) => a.d - b.d);
  // ---- the graves, together at the edge, their wall open towards the road
  grave: for (const want of [hub.r * 0.8, hub.r * 0.6, hub.r * 0.95]) for (const { p, u, d } of slots) for (const side of [1, -1]) {
    if (Math.abs(d - want) > 6) continue;
    const n = [-u[1] * side, u[0] * side], m = [p[0] + n[0] * 13, p[1] + n[1] * 13];
    if (!open(m, u, 8.4, 6, 1)) continue;
    const spot = (s, t) => from(m, u, s, t * side);
    for (const [q, h] of (robbed ? ['cross', 'scratched', 'round', 'scratched', 'broken'] : ['round', 'cross', 'round', 'broken', 'cross', 'round', 'round']).entries()) { const [x, y] = spot(-5 + (q % 4) * 3.3, q < 4 ? 2.6 : -0.8); if (put(`dress.headstone-${h}`, x, y, 0.6, { turn: Math.round(bearing([-n[0], -n[1]]) + ((q * 37) % 11) - 5 + 360) % 360, keep: -9, level: 1, name: 'a headstone' })) got.graves++; }
    // (`live`: once the land's story is over they lie filled in again, view3d/story-things.ts)
    if (robbed) { for (const s of [-1.7, 4.9]) put('dress.grave-burst', ...spot(s, -0.1), 1.8, { turn: Math.round(bearing([-n[0], -n[1]])), keep: -9, level: 1, live: true, name: 'a grave somebody has come out of' }); put('dress.coffin-lid', ...spot(1.6, -1.2), 1, { turn: 35, keep: -9, level: 1, live: true, name: 'a coffin lid' }); }
    put('setpiece.tree-oak', ...spot(5.6, 4), 1.4, { keep: -9, scale: 0.8 });
    fence('grave-wall', [spot(-1.8, -6), spot(-8, -6), spot(-8, 6), spot(8, 6), spot(8, -6), spot(1.8, -6)], "the wall round the village's graves", 0.8, 'field');
    path(p, spot(0, -4), 1.6, 'the way to the graves'); fill(m, u, 8, 6);
    break grave;
  }
  if (!got.graves) short.push('graves');
  // ---- plots: a house to the road with a yard behind it, the nearest to the green first
  /** A yard's own coordinates (yards.mjs) on the land; `k` -1: the way in is by the house's other corner. */
  const onLand = (house, f, u, hd, k) => ([s, t]) => [house[0] + u[0] * s * k - f[0] * (hd + t), house[1] + u[1] * s * k - f[1] * (hd + t)];
  /** Places all over a yard, `off` u inside its fence and `step` u apart. */
  const allOver = (poly, off, step) => { const got = [], x = poly.map((q) => q[0]), y = poly.map((q) => q[1]); for (let s = Math.min(...x); s <= Math.max(...x); s += step) for (let t = Math.min(...y); t <= Math.max(...y); t += step) if (within(poly, [s, t], off)) got.push([s, t]); return got; };
  /** The yards a house could have, the best first: who lives there (each household once before any comes again), in a yard that suits them. */
  const yardsFor = (hw, hd) => {
    const names = Object.keys(YARDS).filter((name) => !YARDS[name].not?.includes(builders)).map((name) => ({ name, by: (dealt[name] ?? 0) + rnd() * 0.9 })).sort((a, b) => a.by - b.by), got = [];
    for (const { name } of names) for (const q of [rnd(), rnd() * 0.5, 0]) { const [least, most] = YARDS[name].size, corners = outline(rnd, hw, least + (most - least) * q), has = furnish(YARDS[name], corners, hw); if (has) { const poly = shape(corners, hw); got.push({ name, corners, has, poly, over: [...allOver(poly, 0.5, 2), ...fenceLine(corners), ...round(hw, hd)] }); } }
    return got;
  };
  /** Along a yard's fence, a step of 1 u. */
  const fenceLine = (corners) => corners.slice(1).flatMap((q, i) => line(corners[i], q, 1));
  /** Round the house from its front to the way in: people come by here, so nothing else may stand here. */
  const round = (hw, hd) => [[hw + 1.2, -2 * hd], [hw + 1.2, -hd], [hw + 1.2, 0], [hw + 1.2, 1.8]];
  const back = ({ name, corners, has, poly }, house, f, u, hw, hd, k, road) => {
    // (`flip`: is the yard laid mirrored? It is so with the way in by one corner on this side of the road, by the other on that)
    const on = onLand(house, f, u, hd, k), n = got.yards, flip = Math.sign(k * (f[0] * u[1] - f[1] * u[0]));
    dealt[name] = (dealt[name] ?? 0) + 1;
    fence('yard', corners.map(on), 'the fence of a yard', 1.1, 'rail');
    // (by hand, for they stand closer than things by a road do)
    for (const [q, { piece, at: p, turn, scale }] of has.things.entries()) objects.push({ id: `yard-${hub.id}-${n}-${q}`, kind: 'vignette', piece, at: at(...on(p)), turn: Math.round(bearing(f) + flip * turn + 720) % 360, ...(scale !== 1 ? { scale } : {}), name: `in a yard (${name})` });
    for (const [w, ...pts] of has.worn) trodden(pts.map(on), w, 'worn ground in a yard');
    // (from the way to the door, round the house's corner and in: `road` u lie between the house and the road)
    const front = [[0, -2 * hd - road * 0.7], [hw * 0.7, -2 * hd - road * 0.5], [hw + 1.1, -1.9 * hd]];
    trodden([...front, [hw + 1.1, 0.4], [hw * 0.75, 2.1], [0, 3]].map(on), 1.4, 'worn ground in a yard');
    for (const p of front.slice(1).flatMap((q, i) => line(front[i], q, 1))) shut(...on(p), 0.8);
    for (const p of allOver(poly, 0.7, 2)) shut(...on(p), 1.5);
    for (const p of [...fenceLine(corners), ...round(hw, hd)]) shut(...on(p), 0.7);
  };
  /** Stands one house at the first place with room for it: with its yard if there is any, else (`bare`) without. */
  const plot = (building, bare) => {
    const [hw, hd] = halfOf(building), yards = bare ? [] : yardsFor(hw, hd), k = got.plots % 2 ? 1 : -1;
    for (const { p, u, d } of slots) for (const side of [1, -1]) {
      // (the inn is on the green; a smithy keeps to the edge, for its fire)
      if (building === 'smithy' ? d < hub.r * 0.45 : building === 'inn' && d > GREEN + 14) continue;
      const n = [-u[1] * side, u[0] * side], f = [-n[0], -n[1]];
      // (south of the road a house stands further off: a roof hides as much ground behind it as it is high)
      const set = 4.6 + hd + Math.max(0, 5 * n[1]), house = [p[0] + n[0] * set, p[1] + n[1] * set], on = onLand(house, f, u, hd, k);
      if (dist(house, c) < GREEN + hd || !open(house, u, hw + GAP / 2, hd, 0.8)) continue;
      const yard = yards.find(({ over }) => over.every((q) => free(...on(q), 0.6)));
      if ((!yard && !bare) || !put(`house.${building}`, ...house, hd, { turn: bearing(f), look: builders, name: building === 'inn' ? "the village's inn" : building === 'smithy' ? "the village's smithy" : 'a village house' })) continue;
      trodden([[house[0] + f[0] * hd, house[1] + f[1] * hd], p], 1.7, 'the way to a door'); doors.push(p);
      if (yard) { back(yard, house, f, u, hw, hd, k, set - hd); got.yards++; }
      // (nothing else stands across its front)
      for (let q = hd + 1; q < set - 3; q += 2) shut(house[0] + f[0] * q, house[1] + f[1] * q, 1.4);
      got.plots++;
      return true;
    }
    return false;
  };
  const left = kinds.filter((k) => !plot(k, false));
  for (const k of left) if ((got.plots >= 8 && !['inn', 'smithy'].includes(k)) || !plot(k, true)) if (k === 'inn' || k === 'smithy') short.push(`a ${k}`);
  if (got.plots < 6) short.push(`houses (${got.plots})`);

  // ---- a lane of the village's own goes as far as the last door on it, and is only a path by then
  for (const pts of own) {
    const last = Math.max(8, ...doors.map((p) => pts.indexOf(p))), narrow = last - 3, some = (from, to) => pts.filter((_, i) => i >= from && i <= to && (i % 3 === 0 || i === from || i === to));
    trodden(some(0, narrow), 3.4, "the village's own lane"); trodden(some(narrow - 1, last), 2.2, "the village's own lane");
  }

  return { ...got, short };
}
