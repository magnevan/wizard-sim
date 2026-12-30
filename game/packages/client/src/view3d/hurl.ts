/**
 * How a brute lifts a small goblin and throws it, and how that one kicks in his hand and flies (sim hurl.ts says when). He plays the
 * first half of his own slam: bent down, up with both arms, then the whole body over, and the goblin leaves his empty hand on the way.
 */
import { HURL, HURLED, hurlNow, type World } from '@wizard-sim/sim';
import type * as THREE from 'three';
import type { BodyFx } from './fx/infusion';

/** His slam's clip (s) by the time of the throw (s): bent down, upright with his arms high, still there, the hand coming over as it lets go, and as far as he follows through. */
const CLIP = 'attack0', PATH = [[0, 0.02], [HURL.lifts, 0.42], [HURL.aims, 0.8], [HURL.throws, 1.04], [HURL.throws + 0.08, 1.1], [HURL.throws + 0.3, 1.12]] as const;
/** s after it has left his hand that he straightens up, and how softly (s, half-life). */
const RISES = 0.28, SOFT = 0.09;
/** u from its feet to the scruff he holds it by; u over the straight line at the middle of its flight; how flat it flies (radians) and which share of the flight it takes to lie so and to get its feet down again; times its run that it kicks; and how it leaves his hand before one has been seen held: u up. */
const HELD = 0.95, HIGH = 2.6, FLAT = 1.25, LAYS = 0.25, KICKS = 1.6, FROM = 1.9;

const clipAt = (s: number): number => {
  for (let k = 1; k < PATH.length; k++) if (s < PATH[k][0]) { const [a, u] = PATH[k - 1], [b, v] = PATH[k]; return u + ((s - a) / (b - a)) * (v - u); }
  return PATH[PATH.length - 1][1];
};

export class HurlView {
  /** Where each was drawn in his hand last, off its place in the world (u) and up: it flies from there. */
  private readonly from = new Map<number, readonly [x: number, y: number, up: number]>();

  /** What a throw does to body i, drawn at sim (x, y), or null. `fists`: a body's left and right as drawn, `ground`: the scene point there. */
  bodyFx(w: World, i: number, alpha: number, x: number, y: number, fists: (i: number) => readonly THREE.Vector3[] | null, ground: (x: number, y: number) => THREE.Vector3): BodyFx | null {
    const h = hurlNow(w, i, alpha);
    if (!h) { this.from.delete(i); return null; }
    if (h.does === HURLED.throws) {
      const body = { lift: 0, lean: 0, away: [1, 0] as [number, number], flash: 0 };
      return h.s < HURL.throws + RISES ? { ...body, move: CLIP, t: clipAt(h.s), soft: 0.05 } : { ...body, move: 'walk', t: 0, soft: SOFT };
    }
    const f = w.bodies.face[i] * Math.PI * 2, kick = { flash: 0, move: 'run', t: h.s * KICKS, loop: true } as const;
    if (h.does === HURLED.held) {
      const fist = fists(h.with)?.[0], here = ground(x, y), near = Math.min(1, h.s / HURL.lifts), k = near * near * (3 - 2 * near);
      const at = fist ? [fist.x - here.x, fist.z - here.z, Math.max(0, fist.y - here.y - HELD)] as const : [0, 0, FROM * k] as const;
      this.from.set(i, at);
      return { ...kick, off: [at[0] * k, at[1] * k], lift: at[2] * k, lean: 0, away: [1, 0] };
    }
    const [ox, oy, up] = this.from.get(i) ?? [0, 0, FROM], k = h.k, lies = Math.min(1, k / LAYS, (1 - k) / LAYS);
    return { ...kick, off: [ox * (1 - k), oy * (1 - k)], lift: up * (1 - k) + 4 * HIGH * k * (1 - k), lean: FLAT * lies, away: [Math.cos(f), Math.sin(f)] };
  }
}
