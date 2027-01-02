/**
 * What looks wrong on a dealt land though everybody can walk it, read from the drawn scene beside the sim's room (scripts/deal-lands.mjs):
 * an open end of the ground that nothing shows, and a bridge whose rails stand in from its deck's edge.
 *   node scripts/land-looks.mjs <land.json> [...]     # prints them
 * why: code/2026-12-27-where-the-way-ends
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** u of an edge with nothing by it that make an unseen wall; u between two samples; how far off (u) a thing still shows it; the least step between two levels that shows by itself (m). */
const UNSEEN = { run: 9, step: 1, near: 3.4, drop: 0.25 };
/** u a bridge's rail may stand from the edge of its deck. */
const RAIL_OFF = 0.7;

const inRing = (ring, x, y) => { let on = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ax, ay] = ring[i], [bx, by] = ring[j]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) on = !on; } return on; };
/** Asks the kit's floors which one lies on top at a point of the scene (u): its height in m and its material. */
export function floorsOf(kit) {
  const polys = kit.floors.flatMap((f) => f.polys.map((rings) => { const xs = rings[0].map((p) => p[0]), ys = rings[0].map((p) => p[1]); return { h: f.h, mat: f.mat, rings, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; })).sort((a, b) => b.h - a.h);
  return (x, y) => polys.find((p) => x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1 && inRing(p.rings[0], x, y) && !p.rings.slice(1).some((r) => inRing(r, x, y)));
}

/** The looks at fault, in words, with where (the sim's x, y). */
export function lookFaults({ room, kit }) {
  const at = floorsOf(kit), [w, h] = kit.size, ox = w / 2, oy = h / 2, out = [];
  // by squares of 8 u: whatever stands on the ground
  const things = new Map(), key = (x, y) => Math.floor(x / 8) * 4096 + Math.floor(y / 8), add = (x, y) => { const k = key(x, y); if (!things.has(k)) things.set(k, []); things.get(k).push([x, y]); };
  for (const i of kit.instances) if (/^(setpiece|dress|building)\./.test(i.p)) add(i.x - ox, i.y - oy);
  for (const [ax, ay, bx, by] of room.propRock) add((ax + bx) / 2, (ay + by) / 2);
  const shown = (x, y) => { for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (things.get(key(x + a * 8, y + b * 8))?.some((t) => Math.hypot(t[0] - x, t[1] - y) < UNSEEN.near)) return true; return false; };
  // (a ramp's side shows itself, but for its low end)
  const ramps = kit.instances.filter((i) => i.p === 'connector.flight'), beside = (x, y) => ramps.some((r) => { const mx = (r.x + r.x2) / 2 - ox, my = (r.y + r.y2) / 2 - oy, t = (x - mx) * r.dx + (y - my) * r.dy; return t > -1 && t < r.len * 0.75 && Math.abs((x - mx) * r.dy - (y - my) * r.dx) < 8; });
  // (the sun cult's pit has stones all round its rim, which the game draws: view3d/sun.ts)
  const pit = room.markers.find((m) => m.id === 'pit'), rim = (x, y) => !!pit && Math.hypot(x - pit.x, y - pit.y) < 10;
  const bare = [];
  for (const [ax, ay, bx, by] of room.rock) {
    const l = Math.hypot(bx - ax, by - ay), nx = (by - ay) / l, ny = -(bx - ax) / l, n = Math.max(1, Math.round(l / UNSEEN.step));
    for (let q = 0; q < n; q++) {
      const x = ax + ((bx - ax) * (q + 0.5)) / n, y = ay + ((by - ay) * (q + 0.5)) / n, a = at(x + nx * 1.2 + ox, y + ny * 1.2 + oy), b = at(x - nx * 1.2 + ox, y - ny * 1.2 + oy);
      if (a && b && a.mat !== 'water' && b.mat !== 'water' && Math.abs(a.h - b.h) < UNSEEN.drop && !shown(x, y) && !beside(x, y) && !rim(x, y)) bare.push({ x, y, u: l / n });
    }
  }
  // samples that lie together are one stretch
  while (bare.length) {
    const run = [bare.pop()];
    for (let i = 0; i < run.length; i++) for (let j = bare.length - 1; j >= 0; j--) if (Math.hypot(bare[j].x - run[i].x, bare[j].y - run[i].y) < UNSEEN.step * 1.8) run.push(...bare.splice(j, 1));
    const u = run.reduce((s, p) => s + p.u, 0);
    if (u > UNSEEN.run) out.push(`an unseen wall of ${Math.round(u)} u at ${Math.round(run[0].x)}, ${Math.round(run[0].y)}`);
  }
  for (const i of kit.instances) if (i.p === 'fence.run' && /^bridge-/.test(i.src ?? '')) {
    const [[ax, ay], [bx, by]] = i.pts, l = Math.hypot(bx - ax, by - ay), nx = (by - ay) / l, ny = -(bx - ax) / l, x = (ax + bx) / 2, y = (ay + by) / 2, deck = at(x, y)?.mat;
    const edge = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5].find((d) => [1, -1].some((s) => at(x + nx * s * d, y + ny * s * d)?.mat !== deck));
    if (!(edge <= RAIL_OFF)) out.push(`a bridge's rail stands in from its edge at ${Math.round(x - ox)}, ${Math.round(y - oy)}`);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) for (const file of process.argv.slice(2)) { const f = lookFaults(JSON.parse(readFileSync(file, 'utf8'))); console.log(`${file}: ${f.length ? f.join('; ') : 'nothing'}`); }
