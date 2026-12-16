/**
 * The grey walk's route on the ground (room `district`): the walk you are on drawn as a line with arrows from where
 * you stand to its end, where a label names the next stop, and the other walks faint. It starts on the walk whose
 * route passes nearest the party, and moves to the next walk when the party reaches the end of this one. F10 steps to
 * the next walk, Shift+F10 hides or shows it. A review aid: it draws over everything, so it is never in a build's
 * look; the routes are walk_check.py's shortest paths (game/packages/client/src/walk-guide-paths.json, written by
 * `python tools/opening-paper-map/walk_check.py --paths <file> --every 3`, points rounded to 0.5 u).
 */
import PATHS from './walk-guide-paths.json';

export interface WalkGuideHost {
  room(): string;
  party(): [number, number];
  toScreen(x: number, y: number): { x: number; y: number };
}

type Walk = { id: string; name: string; points: [number, number][] };
const WALKS: Walk[] = Object.entries(PATHS as unknown as Record<string, { name: string; points: [number, number][] }>)
  .map(([id, w]) => ({ id, name: w.name, points: w.points }));
const ROOM = 'district';
const ARRIVE = 6;      // u from a walk's end that counts as arrived
const ARROW_EVERY = 4; // an arrow every this many points (3 u apart)

export class WalkGuide {
  private canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private walk = -1;
  private hidden = false;
  private note = '';
  private noteUntil = 0;

  constructor(private host: WalkGuideHost) {
    this.canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:38;';
    document.body.appendChild(this.canvas);
    addEventListener('keydown', (e) => {
      if (e.code !== 'F10' || this.host.room() !== ROOM) return;
      e.preventDefault();
      if (e.repeat) return;
      if (e.shiftKey) this.hidden = !this.hidden;
      else { this.hidden = false; this.walk = (this.walk + 1) % WALKS.length; }
      this.say(this.hidden ? 'Route hidden (Shift+F10 shows it)' : `Walk ${WALKS[this.walk].id}: ${WALKS[this.walk].name}`);
    });
  }

  private say(text: string): void { this.note = text; this.noteUntil = performance.now() + 2500; }

  /** The walk whose route passes nearest (x, y), and the index of its nearest point. */
  private nearest(x: number, y: number, only?: number): { walk: number; at: number; d: number } {
    let best = { walk: 0, at: 0, d: Infinity };
    WALKS.forEach((w, wi) => {
      if (only !== undefined && wi !== only) return;
      w.points.forEach(([px, py], i) => {
        const d = Math.hypot(px - x, py - y);
        if (d < best.d) best = { walk: wi, at: i, d };
      });
    });
    return best;
  }

  frame(): void {
    const dpr = devicePixelRatio || 1, W = innerWidth, H = innerHeight;
    if (this.canvas.width !== Math.round(W * dpr) || this.canvas.height !== Math.round(H * dpr)) {
      this.canvas.width = Math.round(W * dpr); this.canvas.height = Math.round(H * dpr);
    }
    const c = this.ctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    if (this.host.room() !== ROOM) { this.walk = -1; return; }
    const [px, py] = this.host.party();
    if (this.walk < 0) this.walk = this.nearest(px, py).walk;
    const cur = WALKS[this.walk], end = cur.points[cur.points.length - 1];
    if (Math.hypot(end[0] - px, end[1] - py) < ARRIVE && this.walk < WALKS.length - 1) {
      this.walk++;
      this.say(`Arrived. Next, walk ${WALKS[this.walk].id}: ${WALKS[this.walk].name}`);
    }
    if (!this.hidden) {
      const on = (s: { x: number; y: number }) => s.x > -200 && s.y > -200 && s.x < W + 200 && s.y < H + 200;
      // the other walks, faint
      c.lineCap = 'round'; c.lineJoin = 'round';
      WALKS.forEach((w, wi) => {
        if (wi === this.walk) return;
        c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 3; c.setLineDash([6, 10]);
        this.stroke(w.points, 0, on);
      });
      c.setLineDash([]);
      // this walk: from the nearest point on it to its end
      const w = WALKS[this.walk];
      let from = this.nearest(px, py, this.walk).at;
      // skip points already behind you, so the line runs forward from your feet
      while (from + 1 < w.points.length) {
        const [ax, ay] = w.points[from], [bx, by] = w.points[from + 1];
        if ((bx - ax) * (ax - px) + (by - ay) * (ay - py) >= 0) break;
        from++;
      }
      const ahead: [number, number][] = [[px, py], ...w.points.slice(from)];   // from where you stand
      c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 9; this.stroke(ahead, 0, on);
      c.strokeStyle = '#ffd860'; c.lineWidth = 5; this.stroke(ahead, 0, on);
      c.fillStyle = '#ffd860';
      for (let i = from + ARROW_EVERY; i + 1 < w.points.length; i += ARROW_EVERY) {
        const a = this.host.toScreen(...w.points[i]), b = this.host.toScreen(...w.points[i + 1]);
        if (!on(a)) continue;
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        c.save(); c.translate(a.x, a.y); c.rotate(ang);
        c.beginPath(); c.moveTo(12, 0); c.lineTo(-7, -10); c.lineTo(-7, 10); c.closePath();
        c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 2; c.stroke(); c.fill();
        c.restore();
      }
      // the end: a ring and the next stop's name, or an arrow at the screen's edge pointing to it
      const e = this.host.toScreen(...end);
      const label = `${w.id}: ${w.name.replace(/^.* to /, 'to ')}`;
      c.font = '600 15px system-ui, sans-serif';
      if (e.x > 0 && e.y > 0 && e.x < W && e.y < H) {
        c.strokeStyle = '#ffd860'; c.lineWidth = 3; c.beginPath(); c.arc(e.x, e.y, 14, 0, Math.PI * 2); c.stroke();
        this.tag(label, e.x + 20, e.y - 10);
      } else {
        const cx = W / 2, cy = H / 2, ang = Math.atan2(e.y - cy, e.x - cx);
        const k = Math.min((W / 2 - 40) / Math.abs(Math.cos(ang) || 1e-6), (H / 2 - 40) / Math.abs(Math.sin(ang) || 1e-6));
        const x = cx + Math.cos(ang) * k, y = cy + Math.sin(ang) * k;
        c.save(); c.translate(x, y); c.rotate(ang);
        c.beginPath(); c.moveTo(14, 0); c.lineTo(-8, -11); c.lineTo(-8, 11); c.closePath(); c.fillStyle = '#ffd860'; c.fill();
        c.restore();
        this.tag(label, Math.min(Math.max(x - 60, 8), W - 260), y + (y > cy ? -34 : 20));
      }
    }
    if (performance.now() < this.noteUntil) {
      c.font = '600 16px system-ui, sans-serif';
      const tw = c.measureText(this.note).width;
      this.tag(this.note, (W - tw) / 2, 70);
    }
  }

  private stroke(pts: [number, number][], from: number, on: (s: { x: number; y: number }) => boolean): void {
    const c = this.ctx;
    c.beginPath();
    let pen = false;
    for (let i = from; i < pts.length; i++) {
      const s = this.host.toScreen(pts[i][0], pts[i][1]);
      if (!on(s)) { pen = false; continue; }
      if (pen) c.lineTo(s.x, s.y); else { c.moveTo(s.x, s.y); pen = true; }
    }
    c.stroke();
  }

  private tag(text: string, x: number, y: number): void {
    const c = this.ctx, tw = c.measureText(text).width;
    c.fillStyle = 'rgba(0,0,0,0.65)'; c.fillRect(x - 6, y - 4, tw + 12, 24);
    c.fillStyle = '#ffd860'; c.textBaseline = 'top'; c.fillText(text, x, y);
  }
}
