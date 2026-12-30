/** A scripted party that fights Vidar (class.ts): for its tests and for measuring it. It steps off what lands, breaks rows before their turn, strikes him while his Shield is down, wears it out, and stands behind chalk. */
import { BTN, CLASS_PHASE, EL, KIND, KNOWS, MAX_SEATS, N_EL, NO_INPUT, WALL, castNow, classNow, isVidar, quantize, rowOf, step, type PlayerInput, type World } from '../src';
import { clearLine } from '../src/effects';
import { wayTo } from '../src/nav';

interface Mind { plan: number[]; button: number; hold: number; rest: number; at: number }
export interface Party { minds: Mind[]; /** They leave the rows alone. */ lazy?: boolean; /** They never take cover. */ bare?: boolean; falls: number; lost: number[]; opens: number; /** Where a spell of the class will land or lies: x, y, until. */ marks: [number, number, number][] }
export const party = (o: { lazy?: boolean; bare?: boolean } = {}): Party => ({ minds: Array.from({ length: MAX_SEATS }, () => ({ plan: [], button: 0, hold: 0, rest: 0, at: -1 })), falls: 0, lost: [0, 0, 0, 0], opens: 0, marks: [], ...o });
const far = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);
const has = (w: World, s: number, els: readonly number[]): boolean => els.every((el) => w.seats.runes[s * N_EL + el - 1] >= 1);
const HARM: readonly number[][] = [[EL.arcane, EL.fire], [EL.arcane, EL.lightning], [EL.earth, EL.fire], [EL.earth], [EL.lightning], [EL.fire], [EL.arcane], [EL.cold]];
const channel = (els: readonly number[]): number => (els.includes(EL.earth) ? 2 : 75);

export function inputsOf(w: World, p: Party): PlayerInput[] {
  const q = classNow(w)!, b = w.bodies, foes: number[] = [], v = q.vidar, vx = b.x[v], vy = b.y[v];
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && !isVidar(w, i)) foes.push(i);
  p.marks = p.marks.filter((m) => m[2] > w.clock[0]);
  for (const i of foes) { const c = castNow(w, i); if (c && c.winds > 0.3 && !p.marks.some((m) => far(m[0], m[1], c.x, c.y) < 0.1)) p.marks.push([c.x, c.y, w.clock[0] + (c.row === 3 ? 70 : 150)]); }
  return Array.from({ length: MAX_SEATS }, (_, s) => {
    if (!w.seats.active[s] || b.downed[s]) return NO_INPUT;
    const m = p.minds[s], mx = b.x[s], my = b.y[s];
    const go = (x: number, y: number): { moveX: number; moveY: number } => { const [px, py] = wayTo(w, s, x, y), dx = px - mx, dy = py - my, n = Math.hypot(dx, dy); return n < 0.3 ? { moveX: 0, moveY: 0 } : { moveX: (dx / n) * 127, moveY: (dy / n) * 127 }; };
    let move = { moveX: 0, moveY: 0 }, aim: [number, number] = [vx, vy];
    if (m.at >= 0) aim = b.kind[m.at] ? [b.x[m.at], b.y[m.at]] : aim;
    const aims = (): { aimX: number; aimY: number } => ({ aimX: (aim[0] - mx) * 32, aimY: (aim[1] - my) * 32 });
    // off whatever is about to land, once it has been there to be seen for a moment
    let flees = false;
    const bad = [...p.marks.map(([x, y]) => [x, y, 2.1]), ...q.chalk.filter((c) => c.t < 1.1).map((c) => [c.x, c.y, 2.3])], worst = (x: number, y: number): number => bad.reduce((m2, [bx, by, r]) => Math.min(m2, far(x, y, bx, by) - r), 0);
    if (worst(mx, my) < 0) {
      flees = true;
      let best = -9;
      for (let k = 0; k < 16; k++) for (const u of [1.2, 2.6]) { const dx = Math.cos((k / 8) * Math.PI), dy = Math.sin((k / 8) * Math.PI), v2 = worst(mx + dx * u, my + dy * u) - u * 0.05 + (clearLine(w, mx, my, mx + dx * u, my + dy * u, 0) ? 0 : -3); if (v2 > best) { best = v2; move = { moveX: dx * 127, moveY: dy * 127 }; } }
    }
    if (q.phase === CLASS_PHASE.all && q.does === KNOWS.glow && !p.bare) {
      const wl = w.walls, mids: [number, number][] = [];
      for (let k = 0; k + 3 < wl.type.length; k++) if (wl.type[k] === WALL.rock && wl.owner[k] === v) mids.push([(wl.x1[k] + wl.x2[k]) / 2, (wl.y1[k] + wl.y2[k]) / 2]);
      const c = mids.sort((a, z) => far(mx, my, ...a) - far(mx, my, ...z))[0];
      if (c) { const d = far(...c, vx, vy) || 1; move = go(c[0] + ((c[0] - vx) / d) * 1.7, c[1] + ((c[1] - vy) / d) * 1.7); flees = true; }
    }
    if (!flees && q.phase === CLASS_PHASE.all && q.does === KNOWS.rocks) { const d = far(mx, my, vx, vy) || 1; move = { moveX: (-(my - vy) / d) * 127, moveY: ((mx - vx) / d) * 127 }; }
    if (m.plan.length) return quantize({ ...NO_INPUT, ...aims(), ...move, press0: m.plan.shift()! });
    if (m.hold > 0) { m.hold--; return quantize({ ...NO_INPUT, ...aims(), ...move, buttons: m.button }); }
    if (m.rest > 0) { m.rest--; return quantize({ ...NO_INPUT, ...aims(), ...move }); }
    if (flees) return quantize({ ...NO_INPUT, ...aims(), ...move });
    const cast = (els: readonly number[], button: number, at: number, hold = channel(els)): PlayerInput => { Object.assign(m, { plan: [...els], button, hold, rest: 14, at }); if (at >= 0) aim = [b.x[at], b.y[at]]; return quantize({ ...NO_INPUT, ...aims() }); };
    if (b.hp[s] < b.maxHp[s] * 0.6 && has(w, s, [EL.life])) return cast([EL.life], BTN.self, -1, 2);
    const lies = [0, 1, 2, 3].find((i) => i !== s && w.seats.active[i] && b.downed[i]);
    if (lies !== undefined && has(w, s, [EL.life])) { if (far(mx, my, b.x[lies], b.y[lies]) > 4) return quantize({ ...NO_INPUT, ...go(b.x[lies], b.y[lies]) }); Object.assign(m, { plan: [EL.life], button: BTN.force, hold: 80, rest: 10, at: lies }); return NO_INPUT; }
    const near = (list: number[]): number => list.reduce((a, i) => (a < 0 || far(mx, my, b.x[i], b.y[i]) < far(mx, my, b.x[a], b.y[a]) ? i : a), -1);
    const hits = (i: number, reach: number, list = HARM, x = b.x[i], y = b.y[i]): PlayerInput => {
      aim = [b.x[i], b.y[i]];
      if (far(mx, my, b.x[i], b.y[i]) > reach || (!(i === v && q.shield) && !clearLine(w, mx, my, b.x[i], b.y[i], 0))) return quantize({ ...NO_INPUT, ...aims(), ...go(x, y) });
      const els = list.find((e) => has(w, s, e) && (i !== v || !q.ward || !e.includes(q.ward)));
      return els ? cast(els, BTN.force, i) : NO_INPUT;
    };
    if (v < 0 || q.phase === CLASS_PHASE.waits) return quantize({ ...NO_INPUT, ...go(0, 1) });
    const loose = near(foes.filter((i) => rowOf(w, i) === 5));
    if (loose >= 0 && far(mx, my, b.x[loose], b.y[loose]) < 4) return hits(loose, 6);
    if (q.phase === CLASS_PHASE.won) return NO_INPUT;
    if (q.phase === CLASS_PHASE.lesson) {
      if (!q.shield) return hits(v, 6.5, HARM, vx + (s % 2 ? 1.5 : -4) , vy + (s > 1 ? 4.5 : -4.5));
      if (p.lazy) return quantize({ ...NO_INPUT, ...go(vx + 5.5, vy + 4) });
      // from the floor under the benches: a row that has yet to cast, the nearest first; those furthest up only a rock reaches
      const up = foes.filter((i) => rowOf(w, i) <= 3 && b.y[i] < -20), next = near(up.filter((i) => rowOf(w, i) === (s % 2) + 1)), any = next >= 0 ? next : near(up);
      if (any < 0) return quantize({ ...NO_INPUT, ...go(vx - 4, vy - 7) });
      return hits(any, rowOf(w, any) === 3 ? 13 : 9, rowOf(w, any) === 3 ? [[EL.earth]] : HARM, b.x[any] * 0.8, -17.6);
    }
    if (q.phase === CLASS_PHASE.place) return hits(v, 6.5, HARM, vx + (s % 2 ? 4 : -5), vy + (s > 1 ? 4.5 : -3.5));
    return q.does === KNOWS.spent || q.does === KNOWS.rocks || q.does === KNOWS.wards ? hits(v, 7) : NO_INPUT;
  });
}
/** Plays on until `done`, for at most `s` seconds. Returns the seconds it took, or -1. */
export function plays(w: World, p: Party, s: number, done: (w: World) => boolean): number {
  const b = w.bodies, was = Float64Array.from(b.hp.subarray(0, MAX_SEATS)), down = Uint8Array.from(b.downed.subarray(0, MAX_SEATS));
  for (let t = 0; t < s * 60; t++) {
    const shut = classNow(w)!.shield;
    step(w, inputsOf(w, p));
    for (let i = 0; i < MAX_SEATS; i++) { if (b.hp[i] < was[i]) p.lost[i] += was[i] - Math.max(0, b.hp[i]); if (b.downed[i] && !down[i]) p.falls++; was[i] = b.hp[i]; down[i] = b.downed[i]; }
    if (shut && !classNow(w)!.shield) p.opens++;
    if (done(w)) return t / 60;
  }
  return -1;
}
