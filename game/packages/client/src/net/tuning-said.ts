/** Tells a player what the host, or its game master, has changed in the match's tuning (netplay.ts), once it has stood a moment. */
type Tuning = Record<string, number>;

/** ms a tuning has to stand: a slider being dragged is one change, and a replayed tick puts an older one in force for a moment. */
const SETTLED_MS = 1000;

export class TuningSaid {
  /** What this player has been told of; null out of a match. It goes along from room to room. */
  private said: Tuning | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** `start`: the tuning this match began with, or null when there is nobody to tell (out of a match, or the host's own page). */
  constructor(private start: () => Tuning | null, private now: () => Tuning, private say: (from: Tuning, to: Tuning) => void) {}

  /** The tuning in force may have changed. */
  changed(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      const first = this.start(), from = this.said ?? first;
      if (!first || !from) { this.said = null; return; }
      const to = this.said = this.now();
      if (JSON.stringify(Object.entries(from).sort()) !== JSON.stringify(Object.entries(to).sort())) this.say(from, to);
    }, SETTLED_MS);
  }
}
