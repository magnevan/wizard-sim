/**
 * The pressure a player felt through a fight, as a line: drawn while the fight is shown again (felt-line-pad.ts) and sent with its rating.
 * why: design/2027-01-02-draw-the-pressure-over-the-replay
 */
import { T } from '@wizard-sim/sim';

export interface FeltLine {
  /** s of the fight at which its first value stands, and s from one value to the next. */
  from: number; every: number;
  /** 0 (none) to 100 (too much); null where nothing was drawn. */
  v: (number | null)[];
}
/** s from one value to the next, and the fewest values that are a line (1 s). */
const EVERY = 0.25, FEWEST = 4;

/** A line while it is drawn. `old`: the line drawn before over the same replay, which stays where nothing new is drawn. */
export class FeltDrawing {
  private v: (number | null)[];
  private drawn = 0;
  /** `from`: the tick at which the replay begins. */
  constructor(private from: number, old: FeltLine | null = null) { this.v = old?.from === from / T(1) ? [...old.v] : []; if (this.v.length) this.drawn = T(EVERY * FEWEST); }

  /** `level` (0 to 1) was felt at this tick. What was there is drawn over. */
  put(tick: number, level: number): void {
    const k = Math.floor((tick - this.from) / T(EVERY));
    if (k < 0) return;
    while (this.v.length < k) this.v.push(null);
    this.v[k] = Math.round(100 * Math.min(1, Math.max(0, level)));
    this.drawn++;
  }
  get line(): FeltLine { return { from: this.from / T(1), every: EVERY, v: this.v }; }
  /** The line, if enough was drawn for one. */
  done(): FeltLine | null { return this.drawn >= T(EVERY * FEWEST) ? this.line : null; }
}

/** The line in words, for the report's note. */
export function lineText(l: FeltLine): string {
  const all = l.v.flatMap((x, k) => (x === null ? [] : [[x, l.from + k * l.every] as const])), [most, at] = all.reduce((p, q) => (q[0] > p[0] ? q : p), [-1, 0] as const);
  const mid = all.map((q) => q[0]).sort((a, b) => a - b)[all.length >> 1];
  return `They drew the pressure they felt: at most ${most} of 100, at ${at.toFixed(0)} s, and ${mid} in the middle, over ${(all.length * l.every).toFixed(0)} s`;
}
