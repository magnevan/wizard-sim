/**
 * The bodies' statuses as the view draws them. The sim puts a beam's status (Chill, Shock, Burn, Wet, Frozen) on its
 * target from the beam's first tick, but the beam's line takes a moment to reach out (fx/arcane.ts LIFE.grow). While a
 * line is still on its way, its target (and the body its Lightning chain jumps on to) shows only the statuses it showed in the frame before, so its frost or sparks
 * appear as the beam arrives. Client only: the sim's world is never written.
 * why: code/2026-12-14-beam-status-wait
 */
import type { World } from '@wizard-sim/sim';
import { beamsArriving } from './arcane';

/** The statuses held back, a bit each in `was` (in this order). */
const HELD = ['burn', 'chill', 'frozen', 'stun', 'wet'] as const;

/**
 * Per world drawn (a lab's sheet draws several): each body's statuses shown in the last frame (bits in HELD's order),
 * that frame's effect time, and the answer given for it.
 */
interface Seen { was: Uint8Array; lastT: number; t: number; out: World | null; jump: Map<number, number> }

export class StatusHold {
  private seen = new WeakMap<World, Seen>();

  /**
   * `w` as drawn at effect time t (s): itself, or (while a beam's line is on its way to a body) a copy whose bodies hold
   * that body's new statuses back. Asked again for the same world and time, the same answer, so the bodies and the
   * effects of one frame agree. `devices`: the turrets' beams count too.
   */
  view(w: World, t: number, devices = true): World {
    let s = this.seen.get(w);
    if (s?.out && s.t === t) return s.out;
    const b = w.bodies, n = b.kind.length;
    if (!s || s.was.length !== n) this.seen.set(w, (s = { was: new Uint8Array(n), lastT: -Infinity, t, out: null, jump: new Map() }));
    // the frame before is this one's past only when drawn just before it (not across a seek, a jump or a lab's restart)
    else if (!(t >= s.lastT && t - s.lastT <= 0.25)) { s.was.fill(0); s.jump.clear(); }
    s.lastT = t;
    const was = s.was;
    const held = beamsArriving(w, devices);
    // a Lightning beam's chain jump zaps a second body at once: it waits for the line too, as the bolt does (fx/lightning.ts)
    if (held.size) for (const e of w.events) {
      if (e.kind !== 'zap' || e.x2 === undefined || e.y2 === undefined || !held.has(e.who)) continue;
      for (let i = 0; i < n; i++) if (b.kind[i] && b.x[i] === e.x2 && b.y[i] === e.y2) s.jump.set(i, t + held.get(e.who)!);
    }
    for (const [i, until] of s.jump) { if (until <= t) s.jump.delete(i); else if (!held.has(i)) held.set(i, until - t); }
    let out = w;
    if (held.size) {
      const nb = { ...b, burn: b.burn.slice(), chill: b.chill.slice(), frozen: b.frozen.slice(), stun: b.stun.slice(), wet: b.wet.slice() };
      for (const i of held.keys()) HELD.forEach((k, bit) => { if (!(was[i] & (1 << bit))) nb[k][i] = 0; });
      out = { ...w, bodies: nb };
    }
    const o = out.bodies;
    for (let i = 0; i < n; i++) was[i] = (o.burn[i] > 0 ? 1 : 0) | (o.chill[i] > 0.04 ? 2 : 0) | (o.frozen[i] > 0 ? 4 : 0) | (o.stun[i] > 0 ? 8 : 0) | (o.wet[i] > 0 ? 16 : 0);
    s.t = t; s.out = out;
    return out;
  }
}
