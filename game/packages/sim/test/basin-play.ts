// Scripted play of the dry basin (basin.ts) for its tests: real inputs, walking and all.
import { BA, BASIN, BASIN_PHASE, BTN, EL, KIND, MAX_SEATS, NO_INPUT, T, ARCH, N_EL, atBasinWell, basinPhase, basinSite, basinWellClear, byWell, createWorld, inPond, step, type PlayerInput, type World } from '@wizard-sim/sim';
import { aimAt } from './flame-play';

export const atBasin = (players = 1, seed = 5): World => createWorld(seed, players, { room: 'opening', checkpoint: 'water' });
export const phase = basinPhase;
/** The living torchbearers' slots. */
export const torchbearers = (w: World): number[] => [...w.bodies.kind.keys()].filter((i) => i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.torchbearer && w.bodies.hp[i] > 0);

/** How a script clears the well: with its blade, or by burning the ground away from it. */
export interface Plan { clear?: 'blade' | 'lure' }
/** What a script is in the middle of casting: its element, ticks into it, and where at. */
export interface Hand { el?: number; t: number; at?: [number, number]; lured?: number }

/** One tick of a plain player. */
export function botInput(w: World, i: number, h: Hand, o: Plan = {}): Partial<PlayerInput> {
  const b = w.bodies, p = basinPhase(w), x = b.x[i], y = b.y[i];
  if (b.downed[i]) return {};
  const go = (tx: number, ty: number, slack = 0.5): Partial<PlayerInput> => {
    const dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy);
    if (d <= slack) return {};
    // round the burning cart, not into it
    const [cx, cy] = byWell(w, BASIN.cart), ox = x - cx, oy = y - cy, near = p === BASIN_PHASE.well && Math.hypot(ox, oy) < 1.8 && ox * dx + oy * dy < 0, side = -oy * dx + ox * dy > 0 ? 1 : -1;
    const [ux, uy] = near ? [-oy * side, ox * side] : [dx, dy], l = Math.hypot(ux, uy) || 1;
    return { moveX: Math.round((ux / l) * 127), moveY: Math.round((uy / l) * 127) };
  };
  const near = torchbearers(w).map((k) => [k, Math.hypot(b.x[k] - x, b.y[k] - y)] as const).sort((a, c) => a[1] - c[1])[0];
  const rune = (el: number) => w.seats.runes[i * N_EL + el - 1];
  if (h.el !== undefined) {
    const t = h.t++, foe = near && h.el === EL.water ? aimAt(w, i, b.x[near[0]], b.y[near[0]]) : aimAt(w, i, ...(h.at ?? [x, y + 3]));
    const hold = h.el === EL.water ? 90 : 14;
    if (t >= hold) h.el = undefined;
    const follow = near && near[1] > 4 ? go(b.x[near[0]], b.y[near[0]]) : {};
    return t === 0 ? { press0: h.el ?? 0, ...foe } : { buttons: t > 1 && t < hold ? (h.el === EL.water ? BTN.force : BTN.area) : 0, ...foe, ...(h.el === EL.water ? follow : {}) };
  }
  const strike = (): Partial<PlayerInput> => ({ ...(near[1] > 1.3 ? go(b.x[near[0]], b.y[near[0]]) : {}), ...aimAt(w, i, b.x[near[0]], b.y[near[0]]), ...(near[1] < 2.1 && w.clock[0] % 30 < 6 ? { buttons: BTN.force } : {}) });
  const [wx, wy] = basinSite(w.def)!.well;
  if (p === BASIN_PHASE.dormant) return go(x + 5, y);
  if (p === BASIN_PHASE.well) {
    if (Math.hypot(x - wx, y - wy) > 10) return go(...byWell(w, [-6, -4]));
    if (basinWellClear(w)) { // from the keeper's stone, round the fire in front of it; or through the fire, from the other side of the well
      if (atBasinWell(w, i)) return { buttons: BTN.use };
      if (y < wy + 4.5) return go(wx - 1, wy - 3);
      return y > wy + 7.4 || x > wx + 1 ? go(...byWell(w, [4.2 + (i & 1) * 1.4, 5.6])) : go(...byWell(w, [1.5, 8]));
    }
    if (o.clear === 'lure') {
      if (rune(EL.fire) >= 1 && w.clock[0] > (h.lured ?? 0)) { h.el = EL.fire; h.t = 0; h.at = byWell(w, [-13, 5]); h.lured = w.clock[0] + T(8); }
      return go(...byWell(w, [-2, -3.2]));
    }
    return near ? strike() : {};
  }
  if (p === BASIN_PHASE.calm || !near) return {};
  if (near[1] < 5.5 && rune(EL.water) >= 1) { h.el = EL.water; h.t = 0; return {}; }
  return near[1] < 2 ? strike() : go(b.x[near[0]], b.y[near[0]]);
}

/** Plays until `until`, or for so many ticks: the ticks it took, or -1. */
export function play(w: World, ticks: number, until: (w: World) => boolean, o: Plan = {}, seats = 4): number {
  const hands: Hand[] = Array.from({ length: 4 }, () => ({ t: 0 }));
  for (let t = 0; t < ticks; t++) {
    step(w, [0, 1, 2, 3].map((s) => (w.seats.active[s] && s < seats ? { ...NO_INPUT, ...botInput(w, s, hands[s], o) } : NO_INPUT)));
    if (until(w)) return t + 1;
  }
  return -1;
}
export { BA, BASIN, inPond };
