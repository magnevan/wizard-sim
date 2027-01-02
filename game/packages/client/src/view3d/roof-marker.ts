/** In a falling mine: how long until the roof reaches where you stand, always in sight. Off the screen it is a number on the left edge, in a glow that grows as it comes; on it, it rides on the roof's edge. why: design/2027-01-02-the-wall-the-crowd-and-the-roof */
import { MAX_SEATS, PLACES, challengeNow, mineLeft, mineNow, type World } from '@wizard-sim/sim';

/** s left at which it turns amber, and red. */
const WARNS = 20, SCREAMS = 10;

/** `x`: where the wizard is drawn, the world's u; `wide`, `high`: of the picture that is free, px. */
export function paintRoof(c: CanvasRenderingContext2D, w: World, seat: number, x: number, wide: number, high: number, now: number, project: (x: number, y: number) => { x: number; y: number }): void {
  const q = mineNow(w);
  if (!q?.begun || seat < 0 || seat >= MAX_SEATS || challengeNow(w)?.over) return;
  const [px, py] = PLACES[w.mine!.fight.place], left = mineLeft(w, x - px), edge = project(px + q.to, py), k = Math.max(0.62, high / 900), red = left <= SCREAMS, color = red ? '255,64,40' : left <= WARNS ? '255,176,60' : '214,222,240';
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
  say('until the roof is here', 15 * k, at, mid + size * 0.72);
  c.restore();
}
