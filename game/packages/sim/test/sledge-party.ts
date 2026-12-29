/** A scripted party that fights the warlord's wagon (sledge.ts): for its tests and for measuring it. It dodges what a player would see coming, keeps goblins off, opens the ice and strikes through it. */
import { ARCH, BTN, EL, KIND, MAX_SEATS, N_EL, NO_INPUT, SLEDGE, SLEDGE_DOES, SLEDGE_PHASE, isBucketer, quantize, step, warNow, type PlayerInput, type World } from '../src';
import { wayTo } from '../src/nav';

interface Mind { plan: number[]; button: number; hold: number; rest: number; at: number }
export interface Party { minds: Mind[]; /** What they cast at ice, in this order, if they have the runes. */ ice: readonly number[][]; /** They let the buckets be. */ lazy?: boolean; falls: number; lost: number[]; slides: number; rams: number }
export const party = (o: { ice?: readonly number[][]; lazy?: boolean } = {}): Party => ({ minds: Array.from({ length: MAX_SEATS }, () => ({ plan: [], button: 0, hold: 0, rest: 0, at: -1 })), ice: [[EL.fire, EL.arcane], [EL.earth], [EL.fire], [EL.arcane]], falls: 0, lost: [0, 0, 0, 0], slides: 0, rams: 0, ...o });
const far = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);
const has = (w: World, s: number, els: readonly number[]): boolean => els.every((el) => w.seats.runes[s * N_EL + el - 1] >= 1);
const HARM: readonly number[][] = [[EL.arcane, EL.fire], [EL.arcane, EL.lightning], [EL.earth, EL.fire], [EL.earth], [EL.lightning], [EL.fire], [EL.arcane]];
const channel = (els: readonly number[]): number => (els.includes(EL.earth) || (els.includes(EL.water) && els.includes(EL.cold)) ? 2 : 75);

export function inputsOf(w: World, p: Party): PlayerInput[] {
  const q = warNow(w)!, b = w.bodies, foes: number[] = [];
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && i !== q.lord && b.arch[i] !== ARCH.iceWall) foes.push(i);
  return Array.from({ length: MAX_SEATS }, (_, s) => {
    if (!w.seats.active[s] || b.downed[s]) return NO_INPUT;
    const m = p.minds[s], mx = b.x[s], my = b.y[s];
    const go = (x: number, y: number): { moveX: number; moveY: number } => { const [px, py] = wayTo(w, s, x, y), dx = px - mx, dy = py - my, n = Math.hypot(dx, dy); return n < 0.3 ? { moveX: 0, moveY: 0 } : { moveX: (dx / n) * 127, moveY: (dy / n) * 127 }; };
    let move = { moveX: 0, moveY: 0 }, aim: [number, number] = [q.x, q.y];
    if (m.at >= 0 && m.at < 1000) aim = b.kind[m.at] === KIND.enemy ? [b.x[m.at], b.y[m.at]] : aim;
    const aims = (): { aimX: number; aimY: number } => ({ aimX: (aim[0] - mx) * 32, aimY: (aim[1] - my) * 32 });
    // out of the wagon's way, and off the line of his swing
    const lane = (q.does === SLEDGE_DOES.slides || q.shakes) && Math.abs(mx - q.x) < SLEDGE.wide + 1.6 && my > q.y - 2;
    if (lane) move = { moveX: mx >= q.x ? 127 : -127, moveY: 0 };
    const lx = b.x[q.lord], ly = b.y[q.lord], fx = Math.cos(q.face * 2 * Math.PI), fy = Math.sin(q.face * 2 * Math.PI), along = (mx - lx) * fx + (my - ly) * fy, side = (my - ly) * fx - (mx - lx) * fy;
    const dodge = q.phase === SLEDGE_PHASE.foot && q.swing > 0.45 && q.swing < 1 && along > -1 && along < SLEDGE.swing.far + 1 && Math.abs(side) < 2;
    if (dodge) { const k = side >= 0 ? 1 : -1; move = { moveX: -fy * k * 127, moveY: fx * k * 127 }; }
    const flees = lane || dodge;
    if (m.plan.length) return quantize({ ...NO_INPUT, ...aims(), ...move, press0: m.plan.shift()! });
    if (m.hold > 0) { m.hold--; return quantize({ ...NO_INPUT, ...aims(), ...move, buttons: m.button }); }
    if (m.rest > 0) { m.rest--; return quantize({ ...NO_INPUT, ...aims(), ...move }); }
    if (flees) return quantize({ ...NO_INPUT, ...aims(), ...move });
    const cast = (els: readonly number[], button: number, at: number, hold = channel(els)): PlayerInput => { Object.assign(m, { plan: [...els], button, hold, rest: 14, at }); if (at >= 0) aim = [b.x[at], b.y[at]]; return quantize({ ...NO_INPUT, ...aims() }); };
    if (b.hp[s] < b.maxHp[s] * 0.55 && has(w, s, [EL.life])) return cast([EL.life], BTN.self, -1, 2);
    const lies = [0, 1, 2, 3].find((i) => i !== s && w.seats.active[i] && b.downed[i]);
    if (lies !== undefined && has(w, s, [EL.life])) { if (far(mx, my, b.x[lies], b.y[lies]) > 4) return quantize({ ...NO_INPUT, ...go(b.x[lies], b.y[lies]) }); m.at = -1; aim = [b.x[lies], b.y[lies]]; Object.assign(m, { plan: [EL.life], button: BTN.force, hold: 80, rest: 10, at: lies }); return NO_INPUT; }
    // whoever is close comes first, then the buckets, by turns
    const near = (list: number[]): number => list.reduce((a, i) => (a < 0 || far(mx, my, b.x[i], b.y[i]) < far(mx, my, b.x[a], b.y[a]) ? i : a), -1);
    const hits = (i: number, reach: number): PlayerInput | null => {
      const d = far(mx, my, b.x[i], b.y[i]);
      aim = [b.x[i], b.y[i]];
      if (d > reach) return quantize({ ...NO_INPUT, ...aims(), ...go(b.x[i], b.y[i]) });
      const els = HARM.find((e) => has(w, s, e));
      return els ? cast(els, BTN.force, i) : d < 3 ? quantize({ ...NO_INPUT, ...aims(), moveX: (-(aim[0] - mx) / (d || 1)) * 127, moveY: (-(aim[1] - my) / (d || 1)) * 127 }) : null;
    };
    const foe = near(foes.filter((i) => !(p.lazy && isBucketer(w, i))));
    if (foe >= 0 && (far(mx, my, b.x[foe], b.y[foe]) < 6 || q.phase === SLEDGE_PHASE.lines || q.phase === SLEDGE_PHASE.waits)) return hits(foe, 7) ?? NO_INPUT;
    if (q.phase === SLEDGE_PHASE.waits) return quantize({ ...NO_INPUT, ...go(q.x, q.y + 16) });
    const bucket = p.lazy || (s === 0 && w.clock[0] % 1200 > 400) ? -1 : near(foes.filter((i) => isBucketer(w, i)));
    if (q.phase === SLEDGE_PHASE.foot) {
      if (bucket >= 0 && q.ice[3].thick < 0.6) return hits(bucket, 7) ?? NO_INPUT;
      if (far(mx, my, lx, ly) > 7) return quantize({ ...NO_INPUT, ...go(lx, ly) });
      const els = (q.ice[3].open ? HARM : p.ice).find((e) => has(w, s, e));
      return els ? cast(els, BTN.force, q.lord) : NO_INPUT;
    }
    if (q.phase !== SLEDGE_PHASE.wagon) return NO_INPUT;
    // the wagon: beside it, at the side with the least ice
    const n = [0, 1, 2, 3].filter((i) => w.seats.active[i]).length, west = n > 1 ? s % 2 === 0 : q.ice[0].thick <= q.ice[1].thick, k = west ? 0 : 1, x = q.x + (west ? -6.4 : 6.4), y = q.does === SLEDGE_DOES.top || q.does === SLEDGE_DOES.slides ? Math.max(q.y, -8) + (s > 1 ? 2 : 0) : q.y + (s > 1 ? 1.6 : n > 2 ? -1.6 : 0);
    if (far(mx, my, x, y) > 1.8) return quantize({ ...NO_INPUT, ...go(x, y) });
    const els = (q.ice[k].open ? HARM : p.ice).find((e) => has(w, s, e));
    return els && Math.abs(my - q.y) < 5 ? cast(els, BTN.force, q.lord) : NO_INPUT;
  });
}
/** Plays on until `done`, for at most `s` seconds. Returns the seconds it took, or -1. */
export function plays(w: World, p: Party, s: number, done: (w: World) => boolean): number {
  const b = w.bodies, was = Float64Array.from(b.hp.subarray(0, MAX_SEATS)), down = Uint8Array.from(b.downed.subarray(0, MAX_SEATS));
  for (let t = 0; t < s * 60; t++) {
    const does = warNow(w)!.does, gate = warNow(w)!.gate;
    step(w, inputsOf(w, p));
    for (let i = 0; i < MAX_SEATS; i++) { if (b.hp[i] < was[i]) p.lost[i] += was[i] - Math.max(0, b.hp[i]); if (b.downed[i] && !down[i]) p.falls++; was[i] = b.hp[i]; down[i] = b.downed[i]; }
    const q = warNow(w)!;
    if (q.does === SLEDGE_DOES.slides && does !== q.does) p.slides++;
    if (q.gate < gate) p.rams++;
    if (done(w)) return t / 60;
  }
  return -1;
}
