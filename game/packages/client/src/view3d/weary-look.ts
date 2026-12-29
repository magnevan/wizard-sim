/**
 * How tired you look to be (sim tired.ts), for the edges of the view: 0 rested, 1 tired, 2 exhausted, moving slowly from one to
 * the next so it creeps in. FxStage.weary (fx/stage.ts) draws it.
 * why: design/2026-12-29-tired-shows-at-the-edges
 */
import { tiredState, type World } from '@wizard-sim/sim';

/** s to go from one stretch to the next. */
const CREEP = 2.5;

export class WearyLook {
  private at = -1;
  private last = 0;
  /** This frame's; `now` in ms. The first takes the wizard's own at once. */
  update(w: World, seat: number, now: number): number {
    const to = tiredState(w, seat), step = Math.max(0, now - this.last) / 1000 / CREEP;
    this.last = now;
    return this.at = this.at < 0 || !w.tired ? to : to > this.at ? Math.min(to, this.at + step) : Math.max(to, this.at - step);
  }
}
