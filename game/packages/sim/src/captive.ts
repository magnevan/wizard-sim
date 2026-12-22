/**
 * The two at the main gate (docs/campaign/canon.md): a goblin the guards caught, roped to the lamp post and furious, and
 * the guard it hurt, sitting by it with the rope's end in hand. You pass them on the way in to the yard, and one look
 * says what the danger is. Nobody speaks, and there is nothing to do here.
 *
 * Both are ally bodies of archetype `captive`, which is `apart`: nothing hurts, moves, heals or marks them, and no enemy
 * looks for them. A blow at either does no harm (Mode.struck 'skip'). They are laid when a wizard comes near and gone when
 * all have left. As a wizard passes, the goblin throws itself at the rope (CAPTIVE.strain s), sags, and rests before it can
 * do it again. why: code/2026-12-22-gate-goblin
 */
import { ARCH } from './archetypes';
import { T } from './config';
import { len } from './geom';
import type { Mode } from './mode';
import type { RoomDef } from './room';
import { spawnAlly } from './spawn';
import { atan2Turns } from './trig';
import { KIND, MAX_SEATS, type Captive, type World } from './world';

export const CAPTIVE = {
  /** The marker their places are measured from: the main gate's, on the road. */
  marker: 'court--gate-battery',
  /** Where each sits (u from the marker) and faces (turns; 0.25 is down the screen, at the road). */
  goblin: { x: 0.75, y: -1.85, face: 0.3 },
  guard: { x: 3.3, y: -3.3, face: 0.3 },
  /** u from the goblin at which it watches a wizard and throws itself at them, how far round it can turn against the post (turns), and how fast (turns/s). */
  near: 9, turn: [0.15, 0.4], watch: 0.35,
  /** s its throw at the rope takes (the model's `strain`), and s it rests before the next. */
  strain: 4.4, rest: 5,
  /** u: laid with a wizard this near, gone with none within `leave`. */
  lay: 45, leave: 55,
} as const;

/** w.captive.state: each one's body slot + 1, and the ticks since the goblin's throw began (0: at rest). */
const CS = { goblin: 0, guard: 1, t: 2 } as const;
const WHO = ['goblin', 'guard'] as const;
export type CaptiveWho = (typeof WHO)[number];

export const newCaptive = (): Captive => ({ state: new Int32Array(3) });
export const hasCaptive = (def: RoomDef): boolean => def.markers.some((m) => m.id === CAPTIVE.marker);

/** Where one of them sits. */
export function captiveSpot(def: RoomDef, who: CaptiveWho): [number, number] {
  const m = def.markers.find((o) => o.id === CAPTIVE.marker)!;
  return [m.x + CAPTIVE[who].x, m.y + CAPTIVE[who].y];
}
/** One of them's body, or -1 while they aren't there. */
export function captiveBody(w: World, who: CaptiveWho): number {
  const i = w.captive ? w.captive.state[CS[who]] - 1 : -1;
  return i >= 0 && w.bodies.kind[i] === KIND.ally && w.bodies.arch[i] === ARCH.captive ? i : -1;
}
/** Which of them body i is. */
export const captiveOf = (w: World, i: number): CaptiveWho | undefined =>
  (w.bodies.kind[i] === KIND.ally && w.bodies.arch[i] === ARCH.captive ? WHO.find((who) => captiveBody(w, who) === i) : undefined);
/** Ticks into the goblin's throw at its rope, or -1 while it sits. */
export const captiveStrain = (w: World): number => {
  const t = w.captive?.state[CS.t] ?? 0;
  return t > 0 && t <= T(CAPTIVE.strain) ? t - 1 : -1;
};

/** The nearest wizard's distance from (x, y). */
function nearest(w: World, x: number, y: number): number {
  let d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.kind[s] === KIND.wizard) d = Math.min(d, len(w.bodies.x[s] - x, w.bodies.y[s] - y));
  return d;
}

export function tickCaptive(w: World): void {
  const st = w.captive!.state, b = w.bodies, d = nearest(w, ...captiveSpot(w.def, 'goblin'));
  // a slot that is no longer theirs is let go of before anybody new is laid, or one could take the other's
  for (const who of WHO) if (captiveBody(w, who) < 0) st[CS[who]] = 0;
  for (const who of WHO) {
    const i = captiveBody(w, who);
    if (i >= 0 && d > CAPTIVE.leave) { b.kind[i] = KIND.none; st[CS[who]] = 0; }
    else if (i < 0 && d < CAPTIVE.lay) st[CS[who]] = spawnAlly(w, ARCH.captive, ...captiveSpot(w.def, who), { face: CAPTIVE[who].face }) + 1;
  }
  if (st[CS.t] > 0) st[CS.t] = st[CS.t] >= T(CAPTIVE.strain + CAPTIVE.rest) ? 0 : st[CS.t] + 1;
  else if (d < CAPTIVE.near && captiveBody(w, 'goblin') >= 0) st[CS.t] = 1;
  watch(w);
}

/** Sitting, the goblin turns after the nearest wizard as far as its rope lets it; a throw goes the way it faced. */
function watch(w: World): void {
  const b = w.bodies, i = captiveBody(w, 'goblin'), [x, y] = captiveSpot(w.def, 'goblin');
  if (i < 0 || captiveStrain(w) > 0) return;
  let to: number = CAPTIVE.goblin.face, best: number = CAPTIVE.near;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || w.bodies.kind[s] !== KIND.wizard) continue;
    const dx = b.x[s] - x, dy = b.y[s] - y, d = len(dx, dy);
    if (d < best) { best = d; to = ((atan2Turns(dy, dx) % 1) + 1) % 1; }
  }
  // behind it (up the screen) it goes to whichever side is nearer
  const [lo, hi] = CAPTIVE.turn, back = (lo + hi) / 2 + 0.5;
  if (to > back) to -= 1;
  to = Math.min(hi, Math.max(lo, to));
  const step = CAPTIVE.watch / T(1);
  b.face[i] += Math.max(-step, Math.min(step, to - b.face[i]));
}

/** A world with the goblin tied at the gate. */
export function withCaptive(m: Mode): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (hasCaptive(w.def)) w.captive = newCaptive(); },
    director: (w) => { if (w.captive) tickCaptive(w); m.director(w); },
    struck: (w, src, t, o) => (captiveOf(w, t) ? 'skip' : m.struck?.(w, src, t, o)),
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.captive ? [w.captive] : [])],
  };
}
