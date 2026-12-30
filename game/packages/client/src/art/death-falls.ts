/**
 * How each body of a crowd falls when it dies (view3d/bodies.ts draws it): which fall clip, which way it is thrown and
 * how far, when it starts and how fast it goes. Bodies killed by one blast share a tick and mostly a pose, so with one
 * clip they fell in step. Only the view reads this. It is worked out from the tick's deaths alone, never from a running
 * random number or an earlier frame, so the same deaths fall the same way on every player's screen.
 * why: code/2026-12-23-crowd-deaths
 */
import { HIT_KIND } from '@wizard-sim/sim';

/** A body as it died. Directions are in the sim's plane; angles in radians. */
export interface Death {
  who: number; tick: number; x: number; y: number; face: number;
  /** The killing hit: where it pushed (a unit vector), how it was delivered (HIT_KIND), and the damage past zero as a share of full health. None for a body that burned away or was removed. */
  blow: { x: number; y: number; kind: number; over: number } | null;
  /** How far it was from the middle of the burst that killed it (u), 0 when there was none. */
  from: number;
  /** The fall clips its model has (FALLS' names), and how far it flies against a goblin. */
  clips: readonly string[]; light: number;
}
export interface FallPlan {
  clip: string;
  /** Seconds it still stands after the blow, how fast its clip then runs, and how much longer than usual it lies there. */
  delay: number; rate: number; linger: number;
  /** The facing it falls with, and where the throw takes it from where it died (u). */
  face: number; dx: number; dy: number;
}

/**
 * The falls (clip s): where each starts, off balance already, so a killing blow shows at once; when the body is down;
 * the last frame. `back`: it goes over backwards, so its back turns the way it is thrown. The others fold forward where
 * they stand. `far`: how far it is thrown against the rest.
 */
export const FALLS: Readonly<Record<string, { from: number; land: number; end: number; rate: number; back: boolean; far: number }>> = {
  death: { from: 0.15, land: 0.95, end: 2.4, rate: 1, back: true, far: 1.15 },       // off the ground, onto its back
  fallover: { from: 0.68, land: 1.25, end: 2.2, rate: 1, back: true, far: 1 },       // feet from under it, legs over its head
  fallface: { from: 0.95, land: 1.72, end: 2.1, rate: 1.25, back: false, far: 0.6 }, // to its knees, then its face
  fallside: { from: 2.0, land: 3.0, end: 3.6, rate: 1.4, back: true, far: 0.8 },     // turning as it goes, onto its side
};
/** The falls of a body nothing threw (it burned away): the ones that give way instead of flying. */
const LIMP: readonly string[] = ['fallface', 'fallside'];

/** How far (u) a hit throws the body it kills, by HIT_KIND. */
const THROW: Readonly<Record<number, number>> = {
  [HIT_KIND.burst]: 1.2, [HIT_KIND.wave]: 1.2, [HIT_KIND.melee]: 0.8, [HIT_KIND.missile]: 0.8, [HIT_KIND.arc]: 0.3, [HIT_KIND.channel]: 0.4, [HIT_KIND.smash]: 4,
};
/** Seconds a blast takes to cross a unit of ground, the scatter on top, and the most a body stands dead for. */
const SPREAD = 0.022, SCATTER = 0.07, STAND_MAX = 0.16;
/** The most a dying body turns to fall along the blow: past this it reads as a pirouette. */
const TURN_MAX = 1.9;

/** 0 to 1, from the death alone. */
function chance(who: number, tick: number, salt: number): number {
  let h = Math.imul(who + 1, 0x9e3779b1) ^ Math.imul(tick + 1, 0x85ebca6b) ^ Math.imul(salt + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 0x100000000;
}
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** The falls of one tick's dead, in their order. */
export function planFalls(dead: readonly Death[]): FallPlan[] {
  const plans: FallPlan[] = [];
  dead.forEach((d, n) => {
    const r = (salt: number) => chance(d.who, d.tick, salt), b = d.blow;
    const flat = b !== null && Math.hypot(b.x, b.y) > 1e-6, way = flat ? Math.atan2(b!.y, b!.x) : d.face + Math.PI;
    // struck from behind it can't go over backwards without spinning right round
    const behind = flat && Math.abs(wrap(way - d.face)) < Math.PI / 3;
    const can = d.clips.filter((c) => FALLS[c]), fits = can.filter((c) => (!b ? LIMP.includes(c) : !behind || c === 'fallface' || c === 'fallside'));
    // of the falls that fit, the one whose like is furthest away among those already falling
    let clip = 'death', best = -1;
    for (const c of fits.length ? fits : can) {
      let near = 50;
      for (let k = 0; k < n; k++) if (plans[k].clip === c) near = Math.min(near, Math.hypot(dead[k].x - d.x, dead[k].y - d.y));
      const score = near + r(10 + Object.keys(FALLS).indexOf(c)) * 0.5;
      if (score > best) { best = score; clip = c; }
    }
    const f = FALLS[clip], crowd = dead.length > 1;
    const turn = f.back && !behind ? wrap(way + Math.PI - d.face) : 0;
    const far = b && flat ? (THROW[b.kind] ?? 0) * f.far * d.light * (0.7 + 0.6 * r(1)) * (1 + 0.5 * Math.min(1, b.over)) : 0;
    const to = way + (r(2) - 0.5) * 0.5;
    plans.push({
      clip,
      delay: crowd ? Math.min(STAND_MAX, d.from * SPREAD + r(3) * SCATTER) : 0,   // a lone kill answers at once
      rate: f.rate * (0.88 + 0.28 * r(4)), linger: r(5) * 0.9,
      face: d.face + Math.max(-TURN_MAX, Math.min(TURN_MAX, turn)) + (r(6) - 0.5) * 0.7,
      dx: Math.cos(to) * far, dy: Math.sin(to) * far,
    });
  });
  return plans;
}

/** How long (s) a dying body takes from the pose it died in to its fall, and to turn into it. */
export const FALL_EASE = 0.1, FALL_TURN = 0.18;
/** A fall `s` seconds after the death: its clip time (null while it still stands), how far of its throw it has gone (0..1), how high the throw lifts it (0..1), and whether it is over. */
export function fallAt(p: FallPlan, s: number): { t: number; gone: number; up: number; over: number } | null {
  const run = s - p.delay;
  if (run < 0) return null;
  const f = FALLS[p.clip], t = f.from + run * p.rate, u = Math.min(1, (t - f.from) / (f.land - f.from));
  return { t: Math.min(t, f.end), gone: 1 - (1 - u) * (1 - u), up: 4 * u * (1 - u), over: run - (f.end - f.from) / p.rate };
}
