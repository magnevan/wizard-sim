/**
 * A Blink drawn as a dash: the rules put the wizard at the cursor at once, and the picture has them run the whole way in
 * about a tenth of a second, bent into it. Only where the way is open: through rock, a wall or a big enemy (the rules
 * without CASTING.blinkStops) a Blink keeps the look of vanishing and coming back (fx/blink.ts).
 * The body's offset goes where a rollback's correction goes (corrections.ts), so the camera, the grass, the effects and
 * the HUD go along. why: design/2027-01-02-a-blink-you-run
 */
import { MAX_BODIES, MAX_SEATS, type World } from '@wizard-sim/sim';
import type { Offsets } from './corrections';
import type { BodyFx } from './fx/infusion';
import { DASH, dashAt, dashSecs, dashes } from './fx/dash-time';

const NONE: Offsets = { x: new Float64Array(MAX_BODIES), y: new Float64Array(MAX_BODIES) };

interface Run { x: number; y: number; x2: number; y2: number; /** The sim's tick once it was made (w.clock after the step, as fx/standins-notes.ts counts), and the one it is drawn from: a friend's can arrive late. */ tick: number; from: number }

export class Dashes {
  /** How far from where it is each body is drawn (sim u): `add`, and the dash on top. */
  readonly x = new Float64Array(MAX_BODIES);
  readonly y = new Float64Array(MAX_BODIES);
  private runs: (Run | null)[] = new Array(MAX_SEATS).fill(null);
  /** Seats whose Blink was first seen in this replay, those whose Blink was seen in it again, and the tick it began at. */
  private came = new Set<number>();
  private again = new Set<number>();
  private since = Infinity;
  /** The dash alone, as last drawn: what a Blink taken back leaves to be eased. */
  private ownX = new Float64Array(MAX_SEATS);
  private ownY = new Float64Array(MAX_SEATS);

  afterStep(w: World): void { this.note(w, false); }
  /** A step played again after a friend's late input: a Blink in it that wasn't seen yet is run from the present. */
  replayStep(w: World): void { this.since = Math.min(this.since, w.clock[0]); this.note(w, true); }

  private note(w: World, late: boolean): void {
    const tick = w.clock[0];
    for (const e of w.events) if (dashes(w, e)) {
      const had = this.runs[e.who];
      if (had?.tick === tick) { had.x = e.x; had.y = e.y; had.x2 = e.x2!; had.y2 = e.y2!; this.again.add(e.who); continue; } // (a friend's late step may have moved its ends a little)
      if (late && had && tick < had.tick) continue; // (the one before it, seen long ago)
      this.runs[e.who] = { x: e.x, y: e.y, x2: e.x2!, y2: e.y2!, tick, from: tick };
      if (late) { this.came.add(e.who); this.again.add(e.who); }
    }
  }
  /** The replay is done: what came late begins now, and a Blink that didn't happen after all (or not over open ground) is over. Its body glides on from where it was drawn, if `add` (corrections.ts) has it glide. */
  replayed(w: World, add: Offsets = NONE): void {
    for (const i of this.came) { const r = this.runs[i]; if (r) r.from = w.clock[0]; }
    for (let i = 0; i < MAX_SEATS; i++) {
      const r = this.runs[i];
      if (!r || r.tick < this.since || this.again.has(i)) continue;
      this.runs[i] = null;
      if (add.x[i] || add.y[i]) { add.x[i] += this.ownX[i]; add.y[i] += this.ownY[i]; }
    }
    this.came.clear(); this.again.clear(); this.since = Infinity;
  }
  /** Another world, or another moment of it. */
  reset(): void { this.runs.fill(null); this.came.clear(); this.again.clear(); this.since = Infinity; }
  /** Ticks late that seat i's Blink of that tick began to be run. */
  late(i: number, tick: number): number { const r = this.runs[i]; return r?.tick === tick ? r.from - tick : 0; }

  /** Once a frame, before anything asks where a body is drawn: `now` is the sim's tick and its fraction, `add` the other offset. */
  frame(w: World, now: number, add: Offsets = NONE): void {
    this.x.set(add.x); this.y.set(add.y);
    for (let i = 0; i < MAX_SEATS; i++) {
      const r = this.runs[i];
      this.ownX[i] = this.ownY[i] = 0;
      if (!r) continue;
      const t = (now - r.from) / 60, d = Math.hypot(r.x2 - r.x, r.y2 - r.y);
      if (t < 0 || t > 1) { if (t > 1 || t < -1) this.runs[i] = null; continue; }
      const left = 1 - dashAt(t, d);
      // (put elsewhere since)
      if (left <= 0 || Math.hypot(w.bodies.x[i] - r.x2, w.bodies.y[i] - r.y2) > 2) continue;
      this.ownX[i] = (r.x - r.x2) * left; this.ownY[i] = (r.y - r.y2) * left;
      this.x[i] += this.ownX[i]; this.y[i] += this.ownY[i];
    }
  }

  /** The body on its way: a stride held, bent forward. `ground` is the floor's height (a gap is leapt straight across). */
  bodyFx(w: World, i: number, now: number, ground: (x: number, y: number) => { readonly y: number }): BodyFx | null {
    const r = i < MAX_SEATS ? this.runs[i] : null;
    if (!r || w.bodies.downed[i] || w.bodies.frozen[i]) return null;
    const d = Math.hypot(r.x2 - r.x, r.y2 - r.y), t = (now - r.from) / 60, secs = dashSecs(d);
    if (t < 0 || t >= secs || Math.hypot(w.bodies.x[i] - r.x2, w.bodies.y[i] - r.y2) > 2) return null;
    const ux = (r.x2 - r.x) / d, uy = (r.y2 - r.y) / d;
    const p = dashAt(t, d), g0 = ground(r.x, r.y).y, g1 = ground(r.x2, r.y2).y, g = ground(r.x + (r.x2 - r.x) * p, r.y + (r.y2 - r.y) * p).y;
    const turn = Math.atan2(uy, ux) - w.bodies.face[i] * Math.PI * 2;
    return { lift: Math.max(0, g0 + (g1 - g0) * p - g), lean: DASH.lean, away: [ux, uy], flash: 0, move: 'run', t: DASH.stride, turn, soft: 0.005 };
  }

  /** And back on its heels as it pulls up, for who does nothing else with their body by then. */
  pullUp(w: World, i: number, now: number): BodyFx | null {
    const r = i < MAX_SEATS ? this.runs[i] : null;
    if (!r || w.bodies.downed[i] || w.bodies.frozen[i]) return null;
    const d = Math.hypot(r.x2 - r.x, r.y2 - r.y), past = (now - r.from) / 60 - dashSecs(d);
    if (past < 0 || past > DASH.pullUp) return null;
    const k = 1 - past / DASH.pullUp;
    return { lift: 0, lean: DASH.back * k * k, away: [(r.x - r.x2) / d, (r.y - r.y2) / d], flash: 0 };
  }
}
