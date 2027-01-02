/** In a falling mine: how long until the roof reaches where you stand, always in sight, and how many seconds' walk it is to what there is to take nearby, so that the two can be weighed. Off the screen it is a number on the left edge, in a glow that grows as it comes; on it, it rides on the roof's edge. why: design/2027-01-02-the-wall-the-crowd-and-the-roof */
import { BODY, MAX_SEATS, PLACES, challengeNow, mineBlock, mineLeft, mineNow, type World } from '@wizard-sim/sim';

/** s left at which it turns amber, and red. */
const WARNS = 12, SCREAMS = 6;

/** u of walking within which something to take is told of. */
const TELLS = 90;
/** And none further behind you than this, u: the roof is there first. */
const BEHIND = 9;

/** `x`: where the wizard is drawn, the world's u; `wide`, `high`: of the picture that is free, px. */
export function paintRoof(c: CanvasRenderingContext2D, w: World, seat: number, x: number, wide: number, high: number, now: number, project: (x: number, y: number) => { x: number; y: number }): void {
  const roof = mineNow(w);
  if (!roof?.begun || seat < 0 || seat >= MAX_SEATS || challengeNow(w)?.over) return;
  const [px, py] = PLACES[w.mine!.fight.place], left = mineLeft(w, x - px), edge = project(px + roof.to, py), k = Math.max(0.62, high / 900), red = left <= SCREAMS, color = red ? '255,64,40' : left <= WARNS ? '255,176,60' : '214,222,240';
  const size = (red ? 62 : left <= WARNS ? 54 : 46) * k, beat = red ? 0.5 + 0.5 * Math.sin(now * (left < 5 ? 15 : 9)) : 0, near = Math.max(0, 1 - left / 30), here = edge.x > 20 * k;
  c.save();
  const light = here ? 0.45 : 1, deep = (40 + 210 * near) * light * k, from = Math.max(0, edge.x), back = Math.min(from, deep), g = c.createLinearGradient(from - back, 0, from + deep, 0), peak = back / (back + deep);
  g.addColorStop(0, `rgba(${color},${peak ? 0 : (0.1 + 0.36 * near + 0.14 * beat) * light})`); g.addColorStop(peak, `rgba(${color},${(0.1 + 0.36 * near + 0.14 * beat) * light})`); g.addColorStop(1, `rgba(${color},0)`); c.fillStyle = g; c.fillRect(from - back, 0, back + deep, c.canvas.height);
  const at = Math.min(wide - 90 * k, from + 20 * k), mid = high * 0.5;
  // a roof in pieces, coming this way
  c.lineJoin = 'round'; c.strokeStyle = 'rgba(8,8,14,0.9)'; c.fillStyle = `rgb(${color})`;
  const shift = here ? 0 : 5 * k * (0.5 + 0.5 * Math.sin(now * 5));
  for (const n of [0, 1]) { const ax = at + shift + n * 15 * k; c.beginPath(); c.moveTo(ax, mid - 15 * k); c.lineTo(ax + 13 * k, mid); c.lineTo(ax, mid + 15 * k); c.lineTo(ax + 7 * k, mid + 15 * k); c.lineTo(ax + 20 * k, mid); c.lineTo(ax + 7 * k, mid - 15 * k); c.closePath(); c.lineWidth = 5 * k; c.stroke(); c.fill(); }
  c.textBaseline = 'middle'; c.textAlign = 'left'; c.lineWidth = 7 * k;
  const say = (text: string, s: number, tx: number, ty: number): void => { c.font = `700 ${Math.round(s)}px 'Palatino Linotype', Palatino, Georgia, serif`; c.strokeText(text, tx, ty); c.fillText(text, tx, ty); };
  say(`${Math.ceil(left)}`, size * (1 + 0.08 * beat), at + 46 * k, mid);
  const blocks = w.mine!.fight.mine!.blocks;
  say(mineBlock(w, blocks.length - 1).whole > 0 ? 'until the roof is here' : 'all of it is coming down: run!', 18 * k, at, mid + size * 0.72);
  // what there is to take, where it isn't in view: as far as it is along galleries, which run straight up and across
  const p = w.piece, f = w.mine!.fight, b = w.bodies, me = project(x, b.y[seat]);
  for (let q = 0; p && q < p.what.length; q++) {
    if (!p.what[q] || p.st[q] <= 0 || p.x[q] < Math.max(px + roof.edge, x - BEHIND)) continue;
    const t = f.things![p.what[q] - 1], ends = f.mine!.deadEnds?.includes(t.id), walk = Math.abs(p.x[q] - x) + Math.abs(p.y[q] - b.y[seat]), spot = project(p.x[q], p.y[q]), pad = 70 * k;
    if (walk > TELLS || (spot.x > 0 && spot.x < wide && spot.y > 30 * k && spot.y < high)) continue;
    // (on the line to it, at the edge of the free picture)
    const dx = spot.x - me.x, dy = spot.y - me.y, u = Math.min(1, dx > 0 ? (wide - pad - me.x) / dx : dx < 0 ? (pad - me.x) / dx : 1, dy > 0 ? (high - pad - me.y) / dy : dy < 0 ? (pad - me.y) / dy : 1), ex = me.x + dx * u, ey = me.y + dy * u, a = Math.atan2(dy, dx);
    c.fillStyle = t.parts?.[0]?.color ?? '#fff'; c.beginPath(); c.moveTo(ex + Math.cos(a) * 20 * k, ey + Math.sin(a) * 20 * k); c.lineTo(ex + Math.cos(a + 2.3) * 13 * k, ey + Math.sin(a + 2.3) * 13 * k); c.lineTo(ex + Math.cos(a - 2.3) * 13 * k, ey + Math.sin(a - 2.3) * 13 * k); c.closePath(); c.lineWidth = 5 * k; c.stroke(); c.fill();
    c.lineWidth = 5 * k; c.textAlign = ex > wide * 0.75 ? 'right' : ex < wide * 0.25 ? 'left' : 'center';
    say(`${t.label ?? ''}: ${Math.max(1, Math.round((walk * (ends ? 2 : 1)) / BODY.walkSpeed))} s${ends ? ' there and back' : ''}`, 23 * k, ex, ey + 36 * k);
  }
  c.restore();
}
