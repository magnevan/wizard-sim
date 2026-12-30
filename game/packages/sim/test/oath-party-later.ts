/** What a scripted wizard wants in the second and third rounds of the king's fight (oath-party.ts casts and walks for it). */
import { MARCH, MAX_SEATS, OATH_PHASE, SLAB, SLAB_MOVE, cosTurns, marchNow, oathNow, sinTurns, slabCovers, slabNow, oathSite, type World } from '../src';

/** Where to go, what to look at (a body), how far off that is, and whether something is about to hit: then it only moves. */
export interface Wants { x: number; y: number; at: number; d: number; flees: boolean }
const far = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);

export function laterWants(w: World, s: number): Wants | null {
  const now = oathNow(w)!, b = w.bodies, site = oathSite(w), x = b.x[s], y = b.y[s], k = now.king, m = marchNow(w), slab = slabNow(w);
  if (now.round < 2 || k < 0) return null;
  const away = (fx: number, fy: number, by: number): Wants => { const l = far(x, y, fx, fy), ux = l > 0.1 ? (x - fx) / l : 1, uy = l > 0.1 ? (y - fy) / l : 0; return { x: x + ux * by, y: y + uy * by, at: k, d: far(x, y, b.x[k], b.y[k]), flees: true }; };
  const stone = m?.stones.find((q) => q.k > 0.3 && far(x, y, q.x2, q.y2) < MARCH.stones.r + 0.7);
  if (stone) return away(stone.x2, stone.y2, 3);
  if (m) for (const q of m.blocks) if (q.on) for (const i of q.members) {
    // the nearest fork that comes on: into the lane beside it
    const u = (y - b.y[i]) * q.goes, dx = x - b.x[i];
    if (u > -0.3 && u < 4.5 && Math.abs(dx) < 1) { const side = Math.abs(dx) > 0.05 ? Math.sign(dx) : s % 2 ? 1 : -1; return { x: b.x[i] + side * 2, y, at: k, d: 99, flees: u < 2.4 }; }
  }
  if (now.phase === OATH_PHASE.climbs || now.phase === OATH_PHASE.march) {
    const alive = m?.blocks.map((q) => q.drummer) ?? [], mine = alive[s % 2] >= 0 ? alive[s % 2] : alive[1 - (s % 2)];
    if (mine === undefined || mine < 0) return { x: site.mid.x, y: site.mid.y - 8, at: k, d: 99, flees: false };
    return { x: b.x[mine] + (b.x[mine] < site.mid.x ? 1 : -1) * (0.4 + (s >> 1) * 4), y: b.y[mine] + 5.5 - (s >> 1) * 1.5, at: mine, d: far(x, y, b.x[mine], b.y[mine]), flees: false };
  }
  const d = far(x, y, b.x[k], b.y[k]);
  if (now.phase === OATH_PHASE.down) {
    if (now.stage === 0) return { x: site.barrow.x + (s % 2 ? 5 : -5), y: site.barrow.y + 9, at: k, d, flees: false };
    const seats = [0, 1, 2, 3].filter((i) => w.seats.active[i]).length; if (seats > 2) { const a = 0.25 + (s - 1.5) * 0.13; return { x: b.x[k] + cosTurns(a) * 5.6, y: b.y[k] + sinTurns(a) * 5.6, at: k, d, flees: false }; }
    const l = d || 1, want = d < 4.8 ? 6 : d > 6 ? 5.5 : d;
    return { x: b.x[k] + ((x - b.x[k]) / l) * want, y: b.y[k] + ((y - b.y[k]) / l) * want, at: k, d, flees: false };
  }
  if (slab) {
    if (slab.rushes) { const c = cosTurns(b.face[k]), si = sinTurns(b.face[k]), off = (y - b.y[k]) * c - (x - b.x[k]) * si; if (Math.abs(off) < SLAB.rush.half + 1) { const side = off >= 0 ? 1 : -1; return { x: x - si * side * 3, y: y + c * side * 3, at: k, d, flees: true }; } }
    if (slab.move === SLAB_MOVE.swing && slab.t < SLAB.swing.winds && d < SLAB.swing.reach + 1) return away(b.x[k], b.y[k], 3);
    // at his back, spread out a little; whoever he has turned on keeps clear of his door
    const seats = [0, 1, 2, 3].filter((i) => i < MAX_SEATS && w.seats.active[i]), off = (seats.indexOf(s) - (seats.length - 1) / 2) * 0.1, a = b.face[k] + 0.5 + off, r = slab.who === s ? 6.2 : 5.4;
    let gx = b.x[k] + cosTurns(a) * r, gy = b.y[k] + sinTurns(a) * r;
    if (slabCovers(w, x - b.x[k], y - b.y[k]) && far(gx, gy, b.x[k], b.y[k]) > far((x + gx) / 2, (y + gy) / 2, b.x[k], b.y[k])) {
      // round him, not through him
      const side = (x - b.x[k]) * -sinTurns(b.face[k]) + (y - b.y[k]) * cosTurns(b.face[k]) >= 0 ? 1 : -1, r2 = 6; gx = b.x[k] + cosTurns(b.face[k] + side * 0.27) * r2; gy = b.y[k] + sinTurns(b.face[k] + side * 0.27) * r2;
    }
    return { x: gx, y: gy, at: slabCovers(w, x - b.x[k], y - b.y[k]) ? -1 : k, d, flees: false };
  }
  return { x: site.mid.x + (s - 1.5) * 1.5, y: site.mid.y + 4, at: k, d: 99, flees: false };
}
