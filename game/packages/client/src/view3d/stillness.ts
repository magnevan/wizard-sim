/** What the views need under the Stillness (sim weather.ts), where part of the steps stand still and the drawing goes on smoothly through them. */
import { pace, willStandStill, type World } from '@wizard-sim/sim';

export class Stillness {
  /** The step at hand stands still: it moves nobody, and nothing happens in it. */
  standing = false;
  /** Before each step. */
  before(w: World): boolean { return (this.standing = willStandStill(w)); }
}

/** How far on from the last step that ran to the next one to draw, `alpha` of a step after the last there was. */
export const between = (w: World, alpha: number): number => { const p = pace(w); return p < 1 ? Math.min(1, w.weather.slow[0] + alpha * p) : alpha; };
