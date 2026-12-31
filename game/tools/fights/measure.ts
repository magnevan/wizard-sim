/**
 * Reads from a fight's film (film.ts) what it asked of the wizard and what it may have felt like: how much of each pressure there was, whether
 * or not it did harm, and the moments that feelings come from. The same for a player's replayed fight and a scripted one. What each number
 * means, and what it can't see: README.md beside this file. why: code/2026-12-31-fights-are-measured-by-their-pressures
 */
import { ARCHETYPES, ATTACK, CHALLENGES, type Challenge, type Pressure as Asked } from '../../packages/sim/src';
import type { Film, Unit } from './film';

/** All but the ninth, that a fight breaks a habit: one film can't show it. */
export type Pressure = Exclude<Asked, 'habit'>;
export const PRESSURES: readonly Pressure[] = ['close', 'far', 'room', 'escape', 'react', 'cover', 'helped', 'grows'];
/** What a made fight was meant to be, if its builder said. */
export const aimOf = (id: string): Challenge['aim'] => CHALLENGES.find((f) => f.id === id)?.aim;
export interface Measured {
  secs: number;
  /** Health bars lost, and to what: shots as they land, whatever else an enemy did (blows, the fire it set), or the ground and their own spells. */
  lost: number; by: { blows: number; shots: number; ground: number };
  /** Each in its own unit (AT says which), and as a level from 0 (hardly there) to 3 (the fight is about it). */
  raw: Record<Pressure, number>; level: Record<Pressure, 0 | 1 | 2 | 3>;
  /** s in a grabber's arms. */
  held: number;
  /** Most health lost within 2 s, bars; the longest stretch with no way out or held, s. */
  burst: number; stuck: number;
  /** In the best 1.5 s: how many fell, and how much of all the enemies' health went. */
  felled: number; swept: number;
  /** Lowest health, 0..1. */
  lowest: number;
  /** Share of the fight with two or more of these on the wizard at once: somebody close, a shot or a heavy blow in the last 2 s, no way out. */
  several: number;
  /** Breathing spaces of 3 s or more, with enemies left. */
  lulls: number;
  /** s from the last harm or near miss to the end, and s with a quarter of the enemies or fewer left to beat. */
  tail: number; mopping: number;
  /** Share of the harm that came in the first third. */
  early: number;
  /** Once a second: health left 0..1, how many of those four were on, enemies standing. */
  line: [hp: number, on: number, left: number][];
  /** From when each spell of the same dangers held, and which of the four they were; spells under 1 s are left out. */
  spells: [from: number, dangers: readonly string[]][];
}

/** From which value a pressure is at level 1, 2 and 3. Set by reasoning and by looking at films, not fitted to anybody's ratings. */
export const AT: Record<Pressure, { of: string; from: readonly [number, number, number] }> = {
  close: { of: 'share of the fight with somebody who strikes by hand within 3 u', from: [0.15, 0.35, 0.6] },
  far: { of: 'shots a minute that struck or passed within 1.5 u', from: [4, 12, 24] },
  room: { of: 'mean share of the directions shut within 6 u', from: [0.15, 0.3, 0.45] },
  escape: { of: 'share of the fight held, or with no way out a third of a turn wide', from: [0.05, 0.15, 0.35] },
  react: { of: 'heavy blows, charges and grabs a minute at somebody in their way', from: [2, 5, 10] },
  cover: { of: 'share of the fight in which those who shoot or help stood behind somebody or something', from: [0.1, 0.25, 0.45] },
  helped: { of: 'share of the fight with somebody up who heals, drums or calls', from: [0.15, 0.4, 0.7] },
  grows: { of: 'share of the enemies’ health that came later than 3 s in', from: [0.1, 0.3, 0.5] },
};
const NEAR = 3, SIGHT = 6, MISS = 1.5, HEAVY = 15, WAYS = 24, OPEN = 1 / 3, STEP = 0.1, /** (a rate over a few seconds says little) */ SHORT = 30;
const HELPS = new Set(['drummer', 'shaman', 'dead-drummer']);
const kindOf = (u: Unit) => ARCHETYPES.find((a) => a.id === u.kind);
const shoots = (u: Unit): boolean => { const a = kindOf(u); return !!a && (a.attack === ATTACK.bolt || a.attack === ATTACK.great || a.attack === ATTACK.lob || !!a.rider); };
const helps = (u: Unit): boolean => HELPS.has(u.kind) || (!!kindOf(u)?.calls && u.kind !== 'wardrum');
/** u from a war drum's edge within which somebody is at it. */
const AT_DRUM = 0.8;
const strikes = (u: Unit): boolean => { const a = kindOf(u); return !!a && !a.passive && (a.attack === ATTACK.melee || a.attack === ATTACK.slam || a.attack === ATTACK.grab) && a.damage > 0; };
const heavy = (u: Unit): boolean => { const a = kindOf(u); return !!a && (a.attack === ATTACK.grab || a.damage >= HEAVY || (a.charge?.damage ?? 0) >= HEAVY); };

/** How far along the way (dx, dy), of length 1, from (x, y) the line a-b is met, or Infinity. */
function meets(x: number, y: number, dx: number, dy: number, [x1, y1, x2, y2]: readonly number[]): number {
  const ex = x2 - x1, ey = y2 - y1, d = dx * ey - dy * ex;
  if (Math.abs(d) < 1e-9) return Infinity;
  const t = ((x1 - x) * ey - (y1 - y) * ex) / d, u = ((x1 - x) * dy - (y1 - y) * dx) / d;
  return t >= 0 && u >= 0 && u <= 1 ? t : Infinity;
}
/** How far (x, y) is from the line a-b. */
function off(x: number, y: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1, dy = y2 - y1, k = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - x1 - dx * k, y - y1 - dy * k);
}

/** `began`: when the enemies noticed the wizard; what came before is no part of the fight. */
export function measure(f: Film, began = 0): Measured {
  const end = f.secs, secs = Math.max(STEP, end - began), max = f.you.max, foes = f.units.filter((u) => u.max < 999), fights = foes.filter((u) => u.kind !== 'wardrum'), byId = new Map(f.units.map((u) => [u.id, u]));
  const you = f.you.at.filter((q) => q[0] >= began), hurt = f.hurt.filter((q) => q[0] >= began), last = you.at(-1) ?? f.you.at.at(-1)!;
  // where each stood at each look, by tenths of a second
  const spot = new Map(foes.map((u) => [u.id, new Map(u.at.map((q) => [Math.round(q[0] * 10), q]))]));
  const at = (u: Unit, t: number) => spot.get(u.id)?.get(Math.round(t * 10));
  const youAt = (t: number) => you[Math.max(0, Math.min(you.length - 1, Math.round((t - you[0]?.[0]) * 10)))] ?? last;
  // shots that struck or nearly did
  const passed = (q: Film['shots'][number]): boolean => { for (let t = Math.max(q[0], began); t <= q[1] + 1e-6; t += 0.05) { const k = q[1] > q[0] ? (t - q[0]) / (q[1] - q[0]) : 1, y = youAt(t); if (Math.hypot(q[3] + (q[5] - q[3]) * k - y[1], q[4] + (q[6] - q[4]) * k - y[2]) < MISS) return true; } return false; };
  const shots = f.shots.filter((q) => q[1] >= began && (passed(q) || hurt.some((h) => h[1] === q[2] && Math.abs(h[0] - q[1]) < 0.15))).map((q) => q[1]);
  // (a charge is filmed as it sets off, from as far as it may)
  const blows = f.blows.filter((b) => { const u = byId.get(b[1]), a = u && kindOf(u); if (b[0] < began || !u || !a || !heavy(u)) return false; const p = at(u, b[0]), y = youAt(b[0]); return !!b[2] || (!!p && Math.hypot(p[1] - y[1], p[2] - y[2]) < Math.max(a.reach + (a.slamRadius ?? 0) + 2, a.charge?.to ?? 0)); });
  const inArms = (t: number): boolean => (f.held ?? []).some((h) => t >= h[0] && t <= h[1]);
  let close = 0, room = 0, noWay = 0, cover = 0, helped = 0, several = 0, stuck = 0, run = 0, lulls = 0, calm = 0, mopping = 0, lowest = 1;
  const line: Measured['line'] = [], every: [number, string][] = [];
  you.forEach(([t, x, y, hp], k) => {
    const up = foes.map((u) => ({ u, p: at(u, t)! })).filter((q) => q.p), left = up.filter(({ u }) => u.kind !== 'wardrum').length;
    const byHand = up.some(({ u, p }) => strikes(u) && Math.hypot(p[1] - x, p[2] - y) - u.r < NEAR);
    // which ways are shut: by rock, or by somebody standing there
    const shut = Array.from({ length: WAYS }, (_, d) => {
      const a = (d / WAYS) * 2 * Math.PI, dx = Math.cos(a), dy = Math.sin(a);
      return f.rock.some((r) => meets(x, y, dx, dy, r) < SIGHT) || up.some(({ u, p }) => { const gx = p[1] - x, gy = p[2] - y, on = gx * dx + gy * dy; return on > 0 && on < SIGHT && Math.abs(gx * dy - gy * dx) < u.r + 0.6; });
    });
    let gap = 0, g = 0; for (let d = 0; d < WAYS * 2; d++) { g = shut[d % WAYS] ? 0 : g + 1; gap = Math.max(gap, Math.min(g, WAYS)); }
    const arms = inArms(t), boxed = arms || (left > 0 && gap / WAYS < OPEN), rear = up.filter(({ u }) => shoots(u) || helps(u));
    const covered = rear.filter(({ u, p }) => up.some((o) => o.u !== u && off(o.p[1], o.p[2], x, y, p[1], p[2]) < o.u.r + 0.2 && Math.hypot(o.p[1] - x, o.p[2] - y) < Math.hypot(p[1] - x, p[2] - y))
      || f.rock.some((r) => { const n = Math.hypot(p[1] - x, p[2] - y) || 1; return meets(x, y, (p[1] - x) / n, (p[2] - y) / n, r) < n; }));
    const aid = up.some(({ u, p }) => helps(u) || (u.kind === 'wardrum' && up.some((o) => kindOf(o.u)?.drums && Math.hypot(o.p[1] - p[1], o.p[2] - p[2]) < u.r + o.u.r + AT_DRUM))), shot = shots.some((q) => t - q >= 0 && t - q < 2), blow = blows.some((b) => t - b[0] >= 0 && t - b[0] < 2);
    if (left) { room += shut.filter(Boolean).length / WAYS; if (byHand) close++; if (rear.length) cover += covered.length / rear.length; if (aid) helped++; }
    if (left && left <= fights.length / 4) mopping += STEP;
    if (boxed) { noWay++; run += STEP; stuck = Math.max(stuck, run); } else run = 0;
    const on = +(byHand && !arms) + +shot + +blow + +boxed;
    if (on > 1) several++;
    every.push([t, [byHand && !arms ? 'close' : '', shot ? 'shots' : '', blow ? 'heavy' : '', arms ? 'held' : boxed ? 'no way out' : ''].filter(Boolean).join()]);
    calm = left && !on && !hurt.some((h) => t - h[0] >= 0 && t - h[0] < 1) ? calm + STEP : 0;
    if (Math.abs(calm - 3) < STEP / 2) lulls++;
    lowest = Math.min(lowest, hp / max);
    if (k % 10 === 0) line.push([Math.max(0, hp / max), on, left]);
  });
  const n = Math.max(1, you.length), sum = (list: readonly (readonly number[])[], k: number): number => list.reduce((a, q) => a + q[k], 0), total = fights.reduce((a, u) => a + u.max, 0) || 1;
  const isShot = (h: Film['hurt'][number]): boolean => f.shots.some((s) => s[2] === h[1] && Math.abs(h[0] - s[1]) < 0.15), blown = hurt.filter((h) => h[1] >= 0 && !isShot(h)), shotAt = hurt.filter((h) => h[1] >= 0 && isShot(h)), lost = sum(hurt, 2);
  // the best moment and the worst
  const died = fights.filter((u) => u.died && u.died[0] >= began - 0.5).map((u) => u.died![0]).sort((a, b) => a - b), struck = f.dealt.filter((q) => q[0] >= began - 0.5 && byId.get(q[1])?.kind !== 'wardrum'), within = (t: number, from: number): boolean => t >= from && t <= from + 1.5;
  const felled = Math.max(0, ...died.map((t) => died.filter((q) => within(q, t)).length)), swept = Math.max(0, ...struck.map((q) => sum(struck.filter((o) => within(o[0], q[0])), 2))) / total;
  let burst = 0; for (const a of hurt) burst = Math.max(burst, sum(hurt.filter((h) => h[0] >= a[0] && h[0] <= a[0] + 2), 2));
  // the ending
  const harm = Math.max(began, ...hurt.filter((h) => h[1] >= 0).map((h) => h[0]), ...shots, ...blows.map((b) => b[0]));
  const spells: Measured['spells'] = [];
  for (let k = 0, q = 0; k < every.length; k = q) { while (q < every.length && every[q][1] === every[k][1]) q++; if ((q - k) * STEP >= 1 && spells.at(-1)?.[1].join() !== every[k][1]) spells.push([every[k][0], every[k][1] ? every[k][1].split(',') : []]); }
  const raw: Record<Pressure, number> = {
    close: close / n, far: shots.length / Math.max(secs, SHORT) * 60, room: room / n, escape: noWay / n, react: blows.length / Math.max(secs, SHORT) * 60, cover: cover / n, helped: helped / n,
    grows: foes.filter((u) => (u.at[0]?.[0] ?? 0) > began + 3).reduce((a, u) => a + u.max, 0) / total,
  };
  const level = Object.fromEntries(PRESSURES.map((p) => [p, AT[p].from.filter((v) => raw[p] >= v).length])) as Measured['level'];
  return {
    secs, lost: lost / max, by: { blows: sum(blown, 2) / max, shots: sum(shotAt, 2) / max, ground: sum(hurt.filter((h) => h[1] < 0), 2) / max }, raw, level,
    held: (f.held ?? []).reduce((a, h) => a + Math.max(0, h[1] - Math.max(began, h[0])), 0), burst: burst / max, stuck, felled, swept, lowest, several: several / n, lulls,
    tail: end - harm, mopping, spells, early: lost ? sum(hurt.filter((h) => h[0] < began + secs / 3), 2) / lost : 0, line,
  };
}
