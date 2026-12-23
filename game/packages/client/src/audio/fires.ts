/**
 * What of the world's fire you hear, as two steady crackles: the bodies in flames, and the ground and whatever else burns (a
 * cart, a bale). Each is the sum of the flames round you, the near ones counting most, and it swells and dies rather than
 * switching: burns last about a second, and one after another must not sound like a clip starting and stopping.
 * Pure maths on the sim's state, which it only reads. why: code/2026-12-23-fire-heard-as-one
 */
import { CELL, MAX_BLAZES, MAX_SEATS, SURF, T, burning, type World } from '@wizard-sim/sim';
import { flames } from '../view3d/burning';
import type { Listener } from './variation';

/** One crackle: where it seems to come from, and how loud (0 to 1, before distance and walls). */
export interface FireSound { x: number; y: number; gain: number }

/** u away that a flame counts half as much as one beside you. */
const HALF = 10;
/** s (a time constant) to swell to a new fire, to die away, and to move over to where the fire now is. */
const SWELL_S = 0.12, DIE_S = 0.7, MOVE_S = 0.3;
/** Quieter than this, a dying fire has gone out. */
const OUT = 0.03;
/** Ground cells one blaze (a burning cart or bale) counts as. */
const BLAZE_CELLS = 25;
/** s a blaze must be meant to last to crackle: a spell's own flash has its cast to be heard by. */
const LASTS_S = 2;
/** Frames between looks at the ground: it can't change faster than that matters. */
const LOOK = 15;

/** Flames added up: how much, and their middle, both weighted to the near ones. */
class Pile {
  n = 0; private sx = 0; private sy = 0;
  constructor(private l: Listener) {}
  add(x: number, y: number, much: number): void {
    const dx = x - this.l.cx, dy = y - this.l.cy, k = much / (1 + (dx * dx + dy * dy) / (HALF * HALF));
    this.n += k; this.sx += x * k; this.sy += y * k;
  }
  get x(): number { return this.sx / this.n; }
  get y(): number { return this.sy / this.n; }
}

/** A level and a place that follow what they're told, smoothly. */
class Ember {
  gain = 0; x = 0; y = 0;
  ease(to: FireSound | null, dt: number): FireSound | null {
    if (to) {
      const k = this.gain ? 1 - Math.exp(-dt / MOVE_S) : 1; // a new fire starts where it is
      this.x += (to.x - this.x) * k; this.y += (to.y - this.y) * k;
    }
    const goal = to?.gain ?? 0;
    this.gain += (goal - this.gain) * (1 - Math.exp(-dt / (goal > this.gain ? SWELL_S : DIE_S)));
    if (!to && this.gain < OUT) this.gain = 0;
    return this.gain ? { x: this.x, y: this.y, gain: this.gain } : null;
  }
}

export class FireEar {
  private body = new Ember();
  private ground = new Ember();
  private seen: FireSound | null = null;
  private look = 0;
  private at = -1;

  reset(): void { this.body = new Ember(); this.ground = new Ember(); this.seen = null; this.look = 0; this.at = -1; }

  /** Once a frame; `now` is real time, s. */
  hear(w: World, l: Listener, now: number): { bodies: FireSound | null; ground: FireSound | null } {
    const dt = this.at < 0 ? 1 / 60 : Math.min(0.25, Math.max(0, now - this.at));
    this.at = now;
    const b = w.bodies, p = new Pile(l);
    for (let i = 0; i < b.kind.length; i++) if (b.kind[i]) { const f = flames(w, i); if (f) p.add(b.x[i], b.y[i], f); }
    if (this.look-- <= 0) { this.look = LOOK - 1; this.seen = burningGround(w, l); }
    return {
      bodies: this.body.ease(p.n ? { x: p.x, y: p.y, gain: Math.min(1, 0.6 * Math.min(1, p.n * 2) + 0.08 * p.n) } : null, dt),
      ground: this.ground.ease(this.seen, dt),
    };
  }
}

function burningGround(w: World, l: Listener): FireSound | null {
  const p = new Pile(l), { gw, w: ww, h: wh } = w.dims, live = w.live, z = w.blazes;
  for (let i = 0; i < live.n; i++) {
    const c = live.cells[i];
    if (w.surf.kind[c] === SURF.fire) p.add(((c % gw) + 0.5) * CELL - ww / 2, (Math.floor(c / gw) + 0.5) * CELL - wh / 2, 1);
  }
  for (let k = 0; k < MAX_BLAZES; k++) if (!z.floor[k] && (z.src[k] >= MAX_SEATS || z.until[k] - z.born[k] > T(LASTS_S)) && burning(w, k)) p.add(z.x[k], z.y[k], BLAZE_CELLS);
  return p.n ? { x: p.x, y: p.y, gain: Math.min(1, 0.4 * Math.min(1, p.n / 4) + p.n / 80) } : null;
}
