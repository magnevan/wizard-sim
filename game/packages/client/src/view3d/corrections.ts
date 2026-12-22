/**
 * Easing rollback's corrections (net rollback.ts): when a friend's real input differs from the guess, bodies stand
 * somewhere else after the replay than where they were drawn. Each keeps the difference as an offset on its drawn
 * position, and the offset runs out over a moment, so a wrong guess is a glide and not a jump.
 * why: code/2026-12-22-remote-wizards-glide
 */
import { MAX_BODIES, MAX_SEATS, type World } from '@wizard-sim/sim';

/** A small offset halves about every 70 ms (this is its time constant, s). */
const EASE_S = 0.1;
/** But it runs out no faster than this (u/s; a walk is about 4), or this share of itself a second when that is more: a big one is a dash, not a jump. */
const EASE_SPEED = 5, EASE_RATE = 5;
/** Past this (u) a wizard is simply elsewhere (a new start, a seat taken back): shown there at once. */
const SEAT_SNAP = 12;
/** The same for every other body: its slot may hold another creature after the replay, which must not slide across the map. */
const BODY_SNAP = 3;
/** A wizard that blinked in the replay, or was put elsewhere (further in a tick than PLACED u), jumps there, if the correction is at least this far (u): the jump itself, not a late step. */
const PLACED_SNAP = 1, PLACED = 0.8;
/** On a slow page a frame eases no more than this much time (s), or a big offset would run out in one or two of its frames. */
const FRAME_S = 0.05;
/** Nothing eased for this long (s): the page froze or was hidden, and where things were drawn is long gone. */
const STALE_S = 0.5;

/** An offset per body (sim u). */
export interface Offsets { readonly x: Float64Array; readonly y: Float64Array }

export class Corrections implements Offsets {
  /** The offset each body is drawn at (sim u). */
  readonly x = new Float64Array(MAX_BODIES);
  readonly y = new Float64Array(MAX_BODIES);
  private preX = new Float64Array(MAX_BODIES);
  private preY = new Float64Array(MAX_BODIES);
  private preKind = new Uint8Array(MAX_BODIES);
  private placed = new Uint8Array(MAX_BODIES);
  /** When the offsets were last eased (ms). */
  private at = 0;

  /** Rollback is about to rewind `w`. */
  before(w: World): void { this.preX.set(w.bodies.x); this.preY.set(w.bodies.y); this.preKind.set(w.bodies.kind); this.placed.fill(0); }

  /** A tick was replayed; `fromX`, `fromY` are where the bodies stood before it. */
  replayed(w: World, fromX: Float64Array, fromY: Float64Array): void {
    for (const e of w.events) if (e.kind === 'blink' && e.who >= 0) this.placed[e.who] = 1;
    for (let i = 0; i < MAX_SEATS; i++) if (Math.hypot(w.bodies.x[i] - fromX[i], w.bodies.y[i] - fromY[i]) > PLACED) this.placed[i] = 1;
  }

  /** The replay is done, at `now` (ms): every body goes on from where it was drawn. */
  after(w: World, now: number): void {
    this.ease(now); // the time before this correction is the older offsets' alone
    const b = w.bodies;
    for (let i = 0; i < MAX_BODIES; i++) {
      if (!b.kind[i] || b.kind[i] !== this.preKind[i]) { this.x[i] = 0; this.y[i] = 0; continue; }
      const dx = this.preX[i] - b.x[i], dy = this.preY[i] - b.y[i];
      const far = this.placed[i] ? PLACED_SNAP : i < MAX_SEATS ? SEAT_SNAP : BODY_SNAP;
      if (Math.hypot(dx, dy) > far) { this.x[i] = 0; this.y[i] = 0; } else { this.x[i] += dx; this.y[i] += dy; }
    }
  }

  /** Nothing is off: a new match or room. */
  reset(): void { this.x.fill(0); this.y.fill(0); }

  /** The offsets run out up to `now` (ms). */
  ease(now: number): void {
    const past = (now - this.at) / 1000;
    if (!(past > 0)) return;
    this.at = now;
    if (past > STALE_S) { this.reset(); return; }
    const dt = Math.min(past, FRAME_S);
    const share = 1 - Math.exp(-dt / EASE_S);
    for (let i = 0; i < MAX_BODIES; i++) {
      const d = Math.hypot(this.x[i], this.y[i]);
      if (d === 0) continue;
      const k = 1 - Math.min(1, share, (Math.max(EASE_SPEED, d * EASE_RATE) * dt) / d);
      this.x[i] *= k; this.y[i] *= k;
    }
  }
}
