/**
 * How a brute throws a small goblin, and how that one kicks in his hand and flies (sim hurl.ts says when). He has a move of his own for it
 * (tools/sprites-3d/swing_moves.py `overarm`, on sim HURL's times): down for it with his left hand, back over his shoulder, and thrown
 * overarm, with the hammer low in his right all the while.
 */
import { HURL, HURLED, hurlNow, type World } from '@wizard-sim/sim';
import type * as THREE from 'three';
import type { BodyFx } from './fx/infusion';

/** s into it that his hand closes on the goblin, which it has reached by HURL.lifts; and s before it lets go that the goblin begins to stream out behind the hand. */
const TAKES = 0.18, WHIPS = 0.14;
/** u from its feet to the scruff he holds it by; u over the straight line at the middle of its flight; how flat it flies (radians) and which share of the flight it takes to get its feet down again; how much faster it starts than it would at an even pace; times its run that it kicks; and how high it leaves his hand before one has been seen held, u. */
const HELD = 0.95, HIGH = 1.5, FLAT = 1.25, LANDS = 0.3, DART = 2.2, KICKS = 1.6, FROM = 1.9;

const eased = (u: number): number => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };

export class HurlView {
  /** Where each stood when he bent for it, in the sim (u). */
  private readonly stood = new Map<number, readonly [x: number, y: number]>();
  /** Where each was drawn in his hand last, off its place in the world (u) and up: it flies from there. */
  private readonly from = new Map<number, readonly [x: number, y: number, up: number]>();

  /** What a throw does to body i, drawn at sim (x, y), or null. `fists`: a body's left and right as drawn, `ground`: the scene point there. */
  bodyFx(w: World, i: number, alpha: number, x: number, y: number, fists: (i: number) => readonly THREE.Vector3[] | null, ground: (x: number, y: number) => THREE.Vector3): BodyFx | null {
    const h = hurlNow(w, i, alpha);
    if (!h) { this.from.delete(i); this.stood.delete(i); return null; }
    if (h.does === HURLED.throws) return { lift: 0, lean: 0, away: [1, 0], flash: 0, move: 'hurl', t: h.s, soft: 0.05 };
    const f = w.bodies.face[i] * Math.PI * 2, ax = Math.cos(f), ay = Math.sin(f), kick = { flash: 0, move: 'run', t: h.s * KICKS, loop: true, away: [ax, ay] as [number, number] } as const;
    if (h.does === HURLED.held) {
      let at = this.stood.get(i);
      if (!at) this.stood.set(i, at = [x, y]);
      const fist = fists(h.with)?.[0], here = ground(x, y), k = eased((h.s - TAKES) / (HURL.lifts - TAKES)), lean = FLAT * eased((h.s - HURL.throws + WHIPS) / WHIPS);
      // (it leans about its feet, and it is its scruff that stays in the hand)
      const hangs = fist ? [fist.x - here.x - ax * Math.sin(lean) * HELD, fist.z - here.z - ay * Math.sin(lean) * HELD, Math.max(0, fist.y - here.y - Math.cos(lean) * HELD)] as const : [0, 0, FROM] as const;
      this.from.set(i, hangs);
      return { ...kick, off: [(at[0] - x) * (1 - k) + hangs[0] * k, (at[1] - y) * (1 - k) + hangs[1] * k], lift: hangs[2] * k, lean };
    }
    // (off fast, as his hand was going, and slower towards the end: it lands when and where the sim says)
    const [ox, oy, up] = this.from.get(i) ?? [0, 0, FROM], q = w.hurls!, k = 1 - Math.pow(1 - h.k, DART), at = (from: number, to: number): number => from + (to - from) * k;
    return { ...kick, off: [at(q.x0[i] + ox, q.x1[i]) - x, at(q.y0[i] + oy, q.y1[i]) - y], lift: up * (1 - k) + 4 * HIGH * k * (1 - k), lean: FLAT * eased((1 - h.k) / LANDS) };
  }
}
