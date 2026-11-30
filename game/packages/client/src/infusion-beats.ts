/**
 * The infusion's timing (docs/explorations/2026-11-30-infusion-moment.md), shared by its picture (view3d/fx/infusion.ts)
 * and its sound (audio/recipes.ts composeInfusion), so the two keep in step. No three or Web Audio here.
 *
 * Beats are in the effect's own clock, from the event, per seat. Its hitstop and slow-mo before the release live in that
 * clock only (beatOf): the world never waits.
 */
export const INF = {
  /** Each seat's infusion starts this long after the one before (the user, q-3-coop). */
  stagger: 0.3,
  /**
   * The ball rises out of the source, hangs, spirals in to the catch; the wizard lifts, releases it, lands; the rune leaves for its socket.
   * The hold (catch to release) is 1.08 s of real time with the slow-mo: the chosen core sound's build to its burst (take 2, the user,
   * 2026-11-30: "the wizard floats for a while before the sound starts").
   */
  rise: 0.5, hang: 0.75, catch: 1.85, release: 2.69, land: 2.94, rune: 3.64, runeFly: 0.6, end: 5.14,
  /** The slow-mo before the release: from this beat at this rate; then the hitstop (real s) at the release. */
  slowFrom: 2.56, slowRate: 0.35, stop: 0.09,
  /** The source's light above its foot: the well's crystal, its core 1.26 to 2.96 m up the model (kit.json), 1/0.6 u a metre. */
  crystal: 3.5,
  hover: 1.3, chest: 1.75, lift: 1.0, laps: 2, rIn: 0.3,
} as const;

/** Real seconds since a seat's start -> the effect's clock: slower into the release, held a moment at it. */
export function beatOf(real: number): number {
  const A = INF.slowFrom, B = A + (INF.release - A) / INF.slowRate, C = B + INF.stop;
  if (real < A) return real;
  if (real < B) return A + (real - A) * INF.slowRate;
  if (real < C) return INF.release;
  return INF.release + (real - C);
}

/** The effect's clock -> real seconds since the seat's start (the first moment it reads that beat). */
export function realOf(beat: number): number {
  const A = INF.slowFrom, B = A + (INF.release - A) / INF.slowRate, C = B + INF.stop;
  if (beat < A) return beat;
  if (beat < INF.release) return A + (beat - A) / INF.slowRate;
  return C + (beat - INF.release);
}

/** A seat's whole infusion in real seconds. */
export const REAL_END = realOf(INF.end);
