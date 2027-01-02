import { EL, EV, GUARD, MAX_SEATS, blinkOpen, type SimEvent, type World } from '@wizard-sim/sim';

/** The timing of a Blink drawn as a dash, shared by the body that runs it (view3d/dash.ts) and what it leaves behind (fx/blink.ts). */
export const DASH = {
  /** u: a shorter one is no dash. */ least: 1,
  /** s it takes, and s more for each u. */ base: 0.06, perU: 0.003, most: 0.12,
  /** How far it bends into it, and back on its heels as it pulls up (radians), and how long that takes, s. */
  lean: 0.55, back: 0.3, pullUp: 0.2,
  /** u from its side at which a small enemy rocks aside as it goes by. */ brushes: 1.1,
  /** s into the run's clip: the widest stride. */ stride: 0.2,
} as const;

/** How long a dash of `d` u is drawn, s. */
export const dashSecs = (d: number): number => Math.min(DASH.most, DASH.base + DASH.perU * d);
/** How much of the way is behind it at `t` s, 0..1: off at full speed, slowing a little as it gets there. */
export const dashAt = (t: number, d: number): number => 1 - (1 - Math.min(1, Math.max(0, t / dashSecs(d)))) ** 1.5;
/** When it passed the share `p` of the way, s. */
export const dashPast = (p: number, d: number): number => (1 - (1 - p) ** (1 / 1.5)) * dashSecs(d);

/** Is this event a Blink to be drawn as a dash? */
export function dashes(w: World, e: SimEvent): boolean {
  const i = e.who;
  if (e.kind !== 'blink' || i < 0 || i >= MAX_SEATS || e.ev === EV.back || e.look === EL.fire || (w.battery && w.battery.drive[i] >= 0)) return false; // (back after a lost connection; into a lotus and out of it)
  if (w.seats.guard[i] === GUARD.spark && w.events.some((m) => m.kind === 'move' && m.who === i && m.text === 'spark')) return false; // (the Spark's Retreat: fx/guards.ts)
  return Math.hypot(e.x2! - e.x, e.y2! - e.y) > DASH.least && blinkOpen(w, i, e.x, e.y, e.x2!, e.y2!);
}
