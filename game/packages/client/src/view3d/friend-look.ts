/**
 * Sunk as deep as it goes (sim sink.ts), a wizard is out until the fight gets them up: after a moment the view leaves them for a friend who
 * still stands, and keeps to that friend until they fall or the wizard is up again. One whose player left counts only when nobody else stands. Drawn only: the sim doesn't know.
 * why: design/2026-12-29-out-you-watch-a-friend
 */
import { KIND, MAX_SEATS, here, sinkOf, type World } from '@wizard-sim/sim';

/** s out before the view leaves you: long enough to see that you are. */
const DWELL = 1.5;

export class FriendLook {
  /** Did the view go to somebody else this frame? */
  turned = false;
  private out = 0;
  /** Whom the view is with, or -1. */
  seat = -1;

  /** The seat to watch instead of this screen's own wizards, or -1. `mine`: the seats played on this screen; dt in real seconds. */
  frame(w: World, mine: (seat: number) => boolean, dt: number): number {
    const was = this.seat, b = w.bodies, sink = sinkOf(w);
    const plays = (s: number): boolean => w.seats.active[s] === 1 && b.kind[s] === KIND.wizard, up = (s: number): boolean => plays(s) && !mine(s) && !b.downed[s];
    const some = !!sink && Array.from({ length: MAX_SEATS }, (_, s) => s).some((s) => up(s) && here(w, s)), stands = (s: number): boolean => up(s) && (!some || here(w, s));
    let me = -1, all = !!sink;
    for (let s = 0; s < MAX_SEATS; s++) if (plays(s) && mine(s)) { if (me < 0) me = s; if (!b.downed[s] || !sink?.out[s]) all = false; }
    this.out = all && me >= 0 ? this.out + Math.max(0, dt) : 0;
    if (this.out < DWELL) this.seat = -1;
    else if (this.seat < 0 || !stands(this.seat)) {
      this.seat = -1;
      let near = Infinity;
      for (let s = 0; s < MAX_SEATS; s++) {
        const d = Math.hypot(b.x[s] - b.x[me], b.y[s] - b.y[me]);
        if (stands(s) && d < near) { near = d; this.seat = s; }
      }
    }
    this.turned = this.seat !== was;
    return this.seat;
  }
}
