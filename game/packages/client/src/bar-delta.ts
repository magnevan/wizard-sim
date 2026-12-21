/**
 * The delta cues of a HUD bar (health, Concentration): the fill eases to its value, a loss leaves a lighter chunk at
 * the old value that waits a moment and then drains down to the fill, a gain shows a bright segment at the new value
 * that the fill catches up to, and a big change flashes. Pure client state over a 0..1 value and a time step; the sim
 * never sees it, and every rate is a time constant, so it looks the same at any frame rate.
 * why: code/2026-12-21-hud-delta-cues
 */

/** Seconds: how long the damage chunk waits, how fast the fill falls to a loss and rises to a gain, how fast the chunk drains, how long a flash lasts. */
export const DELTA = { hold: 0.4, fall: 0.07, rise: 0.28, drain: 0.22, flash: 0.35, bigChange: 0.12, maxStep: 0.1, minChange: 0.04 } as const;

export class BarDelta {
  /** The fill, the damage chunk (never below the fill), the heal lead (never below the fill), the flash (1 fresh, 0 gone), the last target. */
  fill = 0; chunk = 0; lead = 0; flash = 0;
  private target = -1;
  private wait = 0;
  /** +1 while the flash is for a gain, -1 for a loss. */
  flashSign = 0;

  /** Jumps to `k` with no animation (first sight, a new seat, the HUD shown again). */
  snap(k: number): void {
    this.fill = this.chunk = this.lead = this.target = k;
    this.wait = 0; this.flash = 0; this.flashSign = 0;
  }

  /** Forgets everything: the next `step` snaps. */
  forget(): void { this.target = -1; }

  /** Advances by `dt` seconds toward the new value `k` (0..1). The first call snaps. */
  step(k: number, dt: number): void {
    if (this.target < 0) { this.snap(k); return; }
    dt = Math.max(0, Math.min(DELTA.maxStep, dt));
    const d = k - this.target;
    if (d < -DELTA.minChange) { // a loss worth showing: the chunk keeps the old top and waits (a steady drain just eases)
      this.chunk = Math.max(this.chunk, this.fill);
      this.wait = DELTA.hold;
    }
    if (Math.abs(d) >= DELTA.bigChange) { this.flash = 1; this.flashSign = d > 0 ? 1 : -1; }
    this.target = k;
    this.fill += (k - this.fill) * (1 - Math.exp(-dt / (k < this.fill ? DELTA.fall : DELTA.rise)));
    if (Math.abs(k - this.fill) < 1 / 400) this.fill = k;
    if (this.wait > 0) this.wait = Math.max(0, this.wait - dt);
    else this.chunk += (this.fill - this.chunk) * (1 - Math.exp(-dt / DELTA.drain));
    if (this.chunk - this.fill < 1 / 400 || this.chunk < this.fill) this.chunk = this.fill;
    this.lead = k - this.fill > DELTA.minChange ? k : this.fill; // a steady regen trickle shows no lead
    this.flash = Math.max(0, this.flash - dt / DELTA.flash);
  }

  /** Whether anything is still moving (a bar at rest needs no style writes). */
  get moving(): boolean { return this.fill !== this.target || this.chunk !== this.fill || this.lead !== this.fill || this.flash > 0; }
}
