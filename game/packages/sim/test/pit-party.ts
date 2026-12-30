/** A scripted party that fights the high priest in his light (sun.ts): for its tests and for measuring it. It keeps out of the light and off the marks, keeps cultists off, and breaks the mirrors in the order it is given. */
import { ARCH, BTN, EL, HOLDS, KIND, MAX_SEATS, N_EL, NO_INPUT, SUN, SUN_PHASE, quantize, step, sunNow, type PlayerInput, type World } from '../src';
import { wayTo } from '../src/nav';

interface Mind { plan: number[]; button: number; hold: number; rest: number; at: number }
export interface Party { minds: Mind[]; /** Which mirror first. */ order: readonly number[]; falls: number; lost: number[] }
export const party = (order: readonly number[] = [0, 2, 1]): Party => ({ minds: Array.from({ length: MAX_SEATS }, () => ({ plan: [], button: 0, hold: 0, rest: 0, at: -1 })), order, falls: 0, lost: Array.from({ length: MAX_SEATS }, () => 0) });

const far = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);
const has = (w: World, s: number, els: readonly number[]): boolean => els.every((el) => w.seats.runes[s * N_EL + el - 1] >= 1);
const HARM: readonly number[][] = [[EL.arcane, EL.lightning], [EL.arcane, EL.fire], [EL.earth, EL.fire], [EL.earth], [EL.lightning], [EL.fire], [EL.arcane], [EL.cold]];
const channel = (els: readonly number[]): number => (els.includes(EL.earth) ? 2 : 75);
/** [how far off the line from a to b, on which side]. */
const off = (x: number, y: number, ax: number, ay: number, bx: number, by: number): [number, number] => {
  const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (l * l))), side = (dx * (y - ay) - dy * (x - ax)) / l;
  return [far(x, y, ax + dx * t, ay + dy * t), side];
};

export function inputsOf(w: World, p: Party): PlayerInput[] {
  const q = sunNow(w)!, b = w.bodies, foes: number[] = [], ms = q.mirrors.map((m) => m.body);
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && i !== q.priest && b.arch[i] !== ARCH.mirror) foes.push(i);
  const dx = b.x[q.priest], dy = b.y[q.priest], a = q.turn * 2 * Math.PI;
  const lights: [number, number, number, number][] = ms.filter((i) => i >= 0).map((i) => [b.x[i], b.y[i], dx, dy]);
  if (q.holds === HOLDS.on || q.holds === HOLDS.warns) lights.push([0, 0, Math.cos(a) * (SUN.edge.r + SUN.holds.far), Math.sin(a) * (SUN.edge.r + SUN.holds.far)]);
  const pit = [w.def.markers!.find((m) => m.id === 'pit')!].map((m) => [m.x, m.y])[0];
  if (lights.length && q.holds) { const l = lights[lights.length - 1]; l[0] += pit[0]; l[1] += pit[1]; l[2] += pit[0]; l[3] += pit[1]; }
  return Array.from({ length: MAX_SEATS }, (_, s) => {
    if (!w.seats.active[s] || b.downed[s]) return NO_INPUT;
    const m = p.minds[s], mx = b.x[s], my = b.y[s];
    const go = (x: number, y: number): { moveX: number; moveY: number } => { const [px, py] = wayTo(w, s, x, y), ex = px - mx, ey = py - my, n = Math.hypot(ex, ey); return n < 0.3 ? { moveX: 0, moveY: 0 } : { moveX: (ex / n) * 127, moveY: (ey / n) * 127 }; };
    let move = { moveX: 0, moveY: 0 }, aim: [number, number] = [dx, dy];
    if (m.at >= 0 && b.kind[m.at] === KIND.enemy) aim = [b.x[m.at], b.y[m.at]];
    const aims = (): { aimX: number; aimY: number } => ({ aimX: (aim[0] - mx) * 32, aimY: (aim[1] - my) * 32 });
    // off a mark, and out of the light
    let flees = false;
    for (const k of q.marks) if (k.k > 0.25 && far(mx, my, k.x, k.y) < SUN.falls.r + b.r[s] + 0.3) { const ex = mx - k.x, ey = my - k.y, n = Math.hypot(ex, ey); move = n < 0.2 ? { moveX: s % 2 ? 127 : -127, moveY: 0 } : { moveX: (ex / n) * 127, moveY: (ey / n) * 127 }; flees = true; }
    if (!flees) for (const l of lights) { const [d, side] = off(mx, my, ...l), n = Math.hypot(l[2] - l[0], l[3] - l[1]) || 1; if (d < SUN.beam.wide + b.r[s] + 0.35) { const k = side >= 0 ? 1 : -1; move = { moveX: (-(l[3] - l[1]) / n) * k * 127, moveY: ((l[2] - l[0]) / n) * k * 127 }; flees = true; break; } }
    if (m.plan.length) return quantize({ ...NO_INPUT, ...aims(), ...move, press0: m.plan.shift()! });
    if (m.hold > 0) { m.hold--; return quantize({ ...NO_INPUT, ...aims(), ...move, buttons: m.button }); }
    if (m.rest > 0) { m.rest--; return quantize({ ...NO_INPUT, ...aims(), ...move }); }
    if (flees) return quantize({ ...NO_INPUT, ...aims(), ...move });
    const cast = (els: readonly number[], button: number, at: number, hold = channel(els)): PlayerInput => { Object.assign(m, { plan: [...els], button, hold, rest: 14, at }); if (at >= 0) aim = [b.x[at], b.y[at]]; return quantize({ ...NO_INPUT, ...aims() }); };
    if (b.hp[s] < b.maxHp[s] * 0.55 && has(w, s, [EL.life])) return cast([EL.life], BTN.self, -1, 2);
    const lies = [0, 1, 2, 3].find((i) => i !== s && w.seats.active[i] && b.downed[i]);
    if (lies !== undefined && has(w, s, [EL.life])) { if (far(mx, my, b.x[lies], b.y[lies]) > 4) return quantize({ ...NO_INPUT, ...go(b.x[lies], b.y[lies]) }); m.at = lies; aim = [b.x[lies], b.y[lies]]; Object.assign(m, { plan: [EL.life], button: BTN.force, hold: 110, rest: 10, at: lies }); return quantize({ ...NO_INPUT, ...aims() }); }
    const near = (list: number[]): number => list.reduce((u, i) => (u < 0 || far(mx, my, b.x[i], b.y[i]) < far(mx, my, b.x[u], b.y[u]) ? i : u), -1);
    const hits = (i: number, reach: number): PlayerInput => {
      const d = far(mx, my, b.x[i], b.y[i]);
      aim = [b.x[i], b.y[i]];
      if (d > reach) return quantize({ ...NO_INPUT, ...aims(), ...go(b.x[i], b.y[i]) });
      const els = HARM.find((e) => has(w, s, e));
      return els ? cast(els, BTN.force, i) : d < 3.5 ? quantize({ ...NO_INPUT, ...aims(), moveX: (-(aim[0] - mx) / (d || 1)) * 127, moveY: (-(aim[1] - my) / (d || 1)) * 127 }) : quantize({ ...NO_INPUT, ...aims() });
    };
    if (q.phase === SUN_PHASE.waits) return quantize({ ...NO_INPUT, ...go(pit[0] - 2, pit[1] + 14) });
    const foe = near(foes);
    if (foe >= 0 && far(mx, my, b.x[foe], b.y[foe]) < 5.5) return hits(foe, 6.5);
    if (q.phase === SUN_PHASE.edge) return q.lit ? quantize({ ...NO_INPUT, ...aims() }) : hits(q.priest, 7);
    const next = p.order.map((k) => ms[k]).find((i) => i >= 0);
    return next === undefined ? NO_INPUT : hits(next, 6.5);
  });
}
/** Plays on until `done`, for at most `s` seconds. Returns the seconds it took, or -1. */
export function plays(w: World, p: Party, s: number, done: (w: World) => boolean): number {
  const b = w.bodies, was = Float64Array.from(b.hp.subarray(0, MAX_SEATS)), down = Uint8Array.from(b.downed.subarray(0, MAX_SEATS));
  for (let t = 0; t < s * 60; t++) {
    step(w, inputsOf(w, p));
    for (let i = 0; i < MAX_SEATS; i++) { if (b.hp[i] < was[i]) p.lost[i] += was[i] - Math.max(0, b.hp[i]); if (b.downed[i] && !down[i]) p.falls++; was[i] = b.hp[i]; down[i] = b.downed[i]; }
    if (done(w)) return t / 60;
  }
  return -1;
}
