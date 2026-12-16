/**
 * The lightning whip's lash as a rope: a chain of points hung from the handle's tip, stepped with Verlet at a fixed
 * substep (gravity, drag, the floor, length constraints), so the handle's own motion sends a wave down it. At a blow
 * the rope is driven toward a straight line out along the blow (the crack), pulled hardest at the tip and released at
 * contact, so the tip outruns the hand, snaps straight on the contact tick and falls back. Drawn only: the drive is
 * keyed to the sim's blow (the seat's countdown and the blow's tick), so every seat's screen cracks on the same tick.
 * why: code/2026-12-15-whip-rope
 */
import type { Point } from './weapon-surface';

/** Points along the lash, its length (sim units: the tip reaches about the sim's whip reach at the crack). */
const N = 18, LEN = 2.9, SEG = LEN / (N - 1);
/** The fixed substep (s), the most substeps one frame may take, constraint passes per substep. */
const DT = 1 / 240, MAX_STEPS = 48, ITER = 10;
const GRAVITY = 11, DRAG = 0.978;

/** A drive toward a straight line: from `at` along unit (dx, dy) in the sim plane, dropping `fall` over the length. */
export interface Drive { dx: number; dy: number; k: number; fall: number }

export class WhipRope {
  private x = new Float64Array(N);
  private y = new Float64Array(N);
  private h = new Float64Array(N);
  private px = new Float64Array(N);
  private py = new Float64Array(N);
  private ph = new Float64Array(N);
  private t = NaN;
  private hand: Point = [0, 0, 0];
  private live = false;

  /** Lays the rope out straight behind `face` from `hand` (a fresh rope, or one that lost track). */
  reset(hand: Point, face: number, t: number): void {
    for (let j = 0; j < N; j++) {
      const d = j * SEG * 0.9;
      this.x[j] = this.px[j] = hand[0] + Math.cos(face) * d * 0.5;
      this.y[j] = this.py[j] = hand[2] + Math.sin(face) * d * 0.5;
      this.h[j] = this.ph[j] = Math.max(0.03, hand[1] - d);
    }
    this.hand = [...hand];
    this.t = t;
    this.live = true;
  }

  /**
   * Steps the rope to time `t` (s) with the handle's tip at `hand`, moved in a line from where it was; `drive` (or null)
   * pulls it toward the blow's line; `ground` is the floor's height.
   */
  step(t: number, hand: Point, face: number, drive: Drive | null, ground: (x: number, y: number) => number): void {
    if (!this.live || !(t >= this.t) || t - this.t > 0.5) { this.reset(hand, face, t); return; }
    const steps = Math.min(MAX_STEPS, Math.floor((t - this.t) / DT));
    const h0 = this.hand;
    for (let s = 1; s <= steps; s++) {
      const k = s / steps;
      const ax = h0[0] + (hand[0] - h0[0]) * k, ah = h0[1] + (hand[1] - h0[1]) * k, ay = h0[2] + (hand[2] - h0[2]) * k;
      for (let j = 1; j < N; j++) {
        const vx = (this.x[j] - this.px[j]) * DRAG, vy = (this.y[j] - this.py[j]) * DRAG, vh = (this.h[j] - this.ph[j]) * DRAG;
        this.px[j] = this.x[j]; this.py[j] = this.y[j]; this.ph[j] = this.h[j];
        this.x[j] += vx; this.y[j] += vy; this.h[j] += vh - GRAVITY * DT * DT;
        if (drive) {
          // the pull grows toward the tip, so the tip leads and the wave runs out along the lash
          const u = j / (N - 1), w = drive.k * u * u;
          const d = j * SEG;
          const tx = ax + drive.dx * d, ty = ay + drive.dy * d, th = ah - drive.fall * u;
          this.x[j] += (tx - this.x[j]) * w; this.y[j] += (ty - this.y[j]) * w; this.h[j] += (th - this.h[j]) * w;
        }
      }
      this.x[0] = this.px[0] = ax; this.y[0] = this.py[0] = ay; this.h[0] = this.ph[0] = ah;
      for (let it = 0; it < ITER; it++) {
        for (let j = 0; j < N - 1; j++) {
          const dx = this.x[j + 1] - this.x[j], dy = this.y[j + 1] - this.y[j], dh = this.h[j + 1] - this.h[j];
          const len = Math.hypot(dx, dy, dh) || 1e-6, e = (len - SEG) / len;
          if (j === 0) { this.x[1] -= dx * e; this.y[1] -= dy * e; this.h[1] -= dh * e; }
          else {
            this.x[j] += dx * e * 0.5; this.y[j] += dy * e * 0.5; this.h[j] += dh * e * 0.5;
            this.x[j + 1] -= dx * e * 0.5; this.y[j + 1] -= dy * e * 0.5; this.h[j + 1] -= dh * e * 0.5;
          }
        }
      }
      // the floor: the lash lies on it and drags (friction)
      for (let j = 1; j < N; j++) {
        const g = ground(this.x[j], this.y[j]) + 0.03;
        if (this.h[j] < g) {
          this.h[j] = g;
          this.px[j] = this.x[j] - (this.x[j] - this.px[j]) * 0.6; this.py[j] = this.y[j] - (this.y[j] - this.py[j]) * 0.6;
        }
      }
    }
    this.t += steps * DT;
    this.hand = [...hand];
  }

  /** The rope at u (0 the handle, 1 the tip), between its points. */
  at(u: number): Point {
    const f = Math.min(N - 1, Math.max(0, u * (N - 1))), j = Math.min(N - 2, Math.floor(f)), k = f - j;
    return [this.x[j] + (this.x[j + 1] - this.x[j]) * k, this.h[j] + (this.h[j + 1] - this.h[j]) * k, this.y[j] + (this.y[j + 1] - this.y[j]) * k];
  }
  /** The tip's speed (sim units a second), for the crack's brightness. */
  tipSpeed(): number {
    const j = N - 1;
    return Math.hypot(this.x[j] - this.px[j], this.y[j] - this.py[j], this.h[j] - this.ph[j]) / DT;
  }
}
