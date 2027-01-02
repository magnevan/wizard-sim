/**
 * A Blink drawn as a dash: the rules put the wizard at the cursor at once, and the picture has them run the whole way in
 * about a tenth of a second, bent into it. Only where the way is open: through rock, a wall or a big enemy (the rules
 * without CASTING.blinkStops) a Blink keeps the look of vanishing and coming back (fx/blink.ts).
 * The body's offset goes where a rollback's correction goes (corrections.ts), so the camera, the grass, the effects and
 * the HUD go along. why: design/2027-01-02-a-blink-you-run
 */
import { MAX_BODIES, MAX_SEATS, type World } from '@wizard-sim/sim';
import type { BodyFx } from './fx/infusion';
import { DASH, dashAt, dashSecs, dashes } from './fx/dash-time';

interface Run { x: number; y: number; x2: number; y2: number; /** The sim tick it was made at, and the one it is drawn from: a friend's can arrive late. */ tick: number; from: number }

export class Dashes {
  /** How far from where it is each body is drawn (sim u): `add`, and the dash on top. */
  readonly x = new Float64Array(MAX_BODIES);
  readonly y = new Float64Array(MAX_BODIES);
  private runs: (Run | null)[] = new Array(MAX_SEATS).fill(null);
  private came = new Set<number>();

  afterStep(w: World): void { this.note(w, false); }
  /** A step played again after a friend's late input: a Blink in it that wasn't seen yet is run from the present. */
  replayStep(w: World): void { this.note(w, true); }

  private note(w: World, late: boolean): void {
    for (const e of w.events) if (dashes(w, e)) {
      const had = this.runs[e.who];
      if (had && had.tick === e.tick && had.x2 === e.x2 && had.y2 === e.y2) continue;
      this.runs[e.who] = { x: e.x, y: e.y, x2: e.x2!, y2: e.y2!, tick: e.tick, from: e.tick };
      if (late) this.came.add(e.who);
    }
  }
  /** The replay is done: what came late begins now. */
  replayed(w: World): void { for (const i of this.came) { const r = this.runs[i]; if (r) r.from = w.clock[0]; } this.came.clear(); }
  /** Ticks late that seat i's Blink of that tick began to be run. */
  late(i: number, tick: number): number { const r = this.runs[i]; return r?.tick === tick ? r.from - tick : 0; }

  /** Once a frame, before anything asks where a body is drawn: `now` is the sim's tick and its fraction, `add` the other offset. */
  frame(w: World, now: number, add: { readonly x: Float64Array; readonly y: Float64Array }): void {
    this.x.set(add.x); this.y.set(add.y);
    for (let i = 0; i < MAX_SEATS; i++) {
      const r = this.runs[i];
      if (!r) continue;
      const t = (now - r.from) / 60, d = Math.hypot(r.x2 - r.x, r.y2 - r.y);
      if (t < 0 || t > 1) { if (t > 1 || t < -1) this.runs[i] = null; continue; }
      const left = 1 - dashAt(t, d);
      // (a guess taken back: they never left)
      if (left <= 0 || Math.hypot(w.bodies.x[i] - r.x2, w.bodies.y[i] - r.y2) > 2) continue;
      this.x[i] += (r.x - r.x2) * left; this.y[i] += (r.y - r.y2) * left;
    }
  }

  /** The body on its way and as it pulls up: a stride held, bent forward, then back on its heels. `ground` is the floor's height (a gap is leapt straight across). */
  bodyFx(w: World, i: number, now: number, ground: (x: number, y: number) => number): BodyFx | null {
    const r = i < MAX_SEATS ? this.runs[i] : null;
    if (!r || w.bodies.downed[i] || w.bodies.frozen[i]) return null;
    const d = Math.hypot(r.x2 - r.x, r.y2 - r.y), t = (now - r.from) / 60, secs = dashSecs(d);
    if (t < 0 || t > secs + DASH.pullUp || Math.hypot(w.bodies.x[i] - r.x2, w.bodies.y[i] - r.y2) > 2) return null;
    const ux = (r.x2 - r.x) / d, uy = (r.y2 - r.y) / d;
    if (t >= secs) { const k = 1 - (t - secs) / DASH.pullUp; return { lift: 0, lean: DASH.back * k * k, away: [-ux, -uy], flash: 0 }; }
    const p = dashAt(t, d), g0 = ground(r.x, r.y), g1 = ground(r.x2, r.y2), g = ground(r.x + (r.x2 - r.x) * p, r.y + (r.y2 - r.y) * p);
    const turn = Math.atan2(uy, ux) - w.bodies.face[i] * Math.PI * 2;
    return { lift: Math.max(0, g0 + (g1 - g0) * p - g), lean: DASH.lean, away: [ux, uy], flash: 0, move: 'run', t: DASH.stride, turn, soft: 0.005 };
  }
}
