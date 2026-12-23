// Scripted play of the flame room (flame.ts) for its tests: real inputs, plus placing a wizard where a player would stand.
import { AIM_UNIT, BTN, CART, EL, FLAME, FLAME_PHASE, FS, FTAG, FW, KIND, MAX_SEATS, N_EL, NO_INPUT, T, WALL, createWorld, flameSite, glassStopped, inTheOpen, quantize, shelter, stamping, step, warnTicks, wellClear, type PlayerInput, type World } from '../src';

export const flame = (players = 1, seed = 7): World => createWorld(seed, players, { room: 'flame' });
export const phase = (w: World): number => w.flame!.state[FS.phase];
export const burned = (w: World): number => w.flame!.wedge[FW.burned];
export const lit = (w: World): boolean => !!w.flame!.wedge[FW.lit];
export const inputs = (by: Record<number, Partial<PlayerInput>>): PlayerInput[] => [0, 1, 2, 3].map((s) => (by[s] ? { ...NO_INPUT, ...by[s] } : NO_INPUT));

export const put = (w: World, i: number, x: number, y: number): void => {
  const b = w.bodies;
  b.x[i] = x; b.y[i] = y; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
};
export const aimAt = (w: World, i: number, x: number, y: number): Partial<PlayerInput> => {
  const q = quantize({ ...NO_INPUT, aimX: (x - w.bodies.x[i]) / AIM_UNIT, aimY: (y - w.bodies.y[i]) / AIM_UNIT });
  return { aimX: q.aimX, aimY: q.aimY };
};

/** The nearest goblin of seat i's within `r` that isn't the cart or an archer: [x, y, distance]. */
export function foe(w: World, i: number, r: number): [number, number, number] | undefined {
  const b = w.bodies, f = w.flame!;
  let best: [number, number, number] | undefined;
  for (let t = MAX_SEATS; t < b.kind.length; t++) {
    if (b.kind[t] !== KIND.enemy || f.tag[t] === FTAG.heap || f.tag[t] === FTAG.archer) continue;
    const d = Math.hypot(b.x[t] - b.x[i], b.y[t] - b.y[i]);
    if (d < r && (!best || d < best[2])) best = [b.x[t], b.y[t], d];
  }
  return best;
}

type Cast = 'light' | 'nova' | 'pane' | 'fence' | 'heal' | 'ward' | 'long';
/** A script's memory: what it is in the middle of casting. */
export interface Hands { t: number; cast?: Cast }
/** How a script crosses: plants a pane at each shout, just walks, or walks with a ward on itself, or behind one long pane the first of them drags along the whole stretch; and whether it shields the fire. */
export interface Plan { cross?: 'pane' | 'walk' | 'ward' | 'long'; fence?: boolean }

const CASTS: Record<Cast, [number, number, number]> = {
  light: [EL.fire, BTN.force, 50], nova: [EL.fire, BTN.weapon, 14], pane: [EL.shield, BTN.area, 8], fence: [EL.shield, BTN.area, 14], heal: [EL.life, BTN.self, 14], ward: [EL.shield, BTN.self, 14], long: [EL.shield, BTN.area, 14],
};
/** Seat i has a pane standing at the cart (one left on the open stretch is no help there). */
const paneUp = (w: World, i: number): boolean => w.walls.owner.some((o, k) => o === i && w.walls.type[k] === WALL.barrier && w.walls.x1[k] - flameSite(w.def)!.x < CART[1]);

/** One tick of a plain player, through the whole room. */
export function botInput(w: World, i: number, h: Hands, o: Plan = {}): Partial<PlayerInput> {
  // every place here is counted from the fight's origin, as in FLAME
  const b = w.bodies, s = w.seats, at = phase(w), st = w.flame!.state, site = flameSite(w.def)!, X = (x: number) => x - site.x, Y = (y: number) => y - site.y;
  const bx = X(b.x[i]), by = Y(b.y[i]), aim0 = (x: number, y: number) => aimAt(w, i, x + site.x, y + site.y);
  if (b.downed[i] || at === FLAME_PHASE.done) { h.cast = undefined; return {}; }
  const rune = (el: number) => s.runes[i * N_EL + el - 1], near = foe(w, i, 4.2), mid = (CART[0] + CART[1]) / 2;
  const go = (x: number, y: number, slack = 0.6): Partial<PlayerInput> => {
    const dx = x - bx, dy = y - by, d = Math.hypot(dx, dy);
    return d > slack ? { moveX: Math.round((dx / d) * 127), moveY: Math.round((dy / d) * 127) } : {};
  };
  if (h.cast) {
    const t = h.t++, [el, button, hold] = CASTS[h.cast];
    const aim = h.cast === 'long' ? aim0(t < 6 ? 5 : FLAME.stretch[0], 2) : h.cast === 'pane' ? aim0(bx, by - 2.5) : h.cast === 'fence' ? aim0(mid - 0.5, FLAME.lineY - 1.8) : h.cast === 'nova' && near ? aimAt(w, i, near[0], near[1]) : aim0(mid, FLAME.lineY);
    if (t >= hold + (h.cast === 'pane' || h.cast === 'long' ? 10 : 30)) h.cast = undefined;
    return t === 0 ? { press0: el, ...aim } : { ...(t > 1 && t < hold ? { buttons: button } : {}), ...aim };
  }
  const start = (c: Cast): Partial<PlayerInput> => { h.cast = c; h.t = 0; return {}; };
  const covered = shelter(w, b.x[i], b.y[i]) >= 0, open = glassStopped(w) && inTheOpen(w, i) && !st[FS.held];
  if (b.hp[i] < b.maxHp[i] * 0.5 && rune(EL.life) >= 1 && (!open || covered)) return start('heal');
  // its ring burns friends too: not beside one who is low (without this, parties of four burned each other down and one had to win it alone)
  const lowFriend = [0, 1, 2, 3].some((j) => j !== i && b.kind[j] === KIND.wizard && !b.downed[j] && b.hp[j] < 45 && Math.hypot(b.x[j] - b.x[i], b.y[j] - b.y[i]) < 4);
  if (near && !lowFriend && near[2] < 2.6 && rune(EL.fire) >= 1 && at === FLAME_PHASE.cart) return start('nova');
  if (at === FLAME_PHASE.well) {
    const round = Math.atan2(by - site.well[1], bx - site.well[0]) + 0.6; // on round the well, to whoever is left behind it
    if (!wellClear(w)) return near ? { ...go(X(near[0]), Y(near[1]), 1.2), ...aimAt(w, i, near[0], near[1]), ...(near[2] < 1.9 && w.clock[0] % 30 < 6 ? { buttons: BTN.force } : {}) } : go(site.well[0] + Math.cos(round) * 3.8, site.well[1] + Math.sin(round) * 3.8);
    const d = Math.hypot(bx - site.well[0], by - site.well[1]);
    return { ...go(site.well[0], site.well[1] + 3), ...(d < 3.6 && (!site.grey || w.clock[0] % 20 < 3) ? { buttons: BTN.use } : {}) };
  }
  if (!glassStopped(w)) return go(FLAME.pylons[1] + 2, 4 + i * 0.7);
  if (o.cross === 'ward' && !s.ward[i] && !st[FS.held] && s.conc[i] > 40) return start('ward');
  if (o.cross === 'long' && glassStopped(w) && !st[FS.held] && bx > FLAME.stretch[1] && !w.walls.owner.some((n, k) => n === 0 && w.walls.type[k] === WALL.barrier)) return i === 0 && s.conc[0] > 60 ? start('long') : go(FLAME.stretch[1] + 2, 3.4 + i * 0.7);
  if (open) {
    // somebody's glass is enough: only whoever has none over them plants
    if ((o.cross ?? 'pane') === 'pane' && st[FS.volley] && st[FS.volley] - warnTicks(w) <= T(FLAME.rankSpan)) {
      if (covered) return {};
      if (st[FS.volley] > warnTicks(w) - T(1.1) - i * 3) return start('pane');
    }
    return go(FLAME.stretch[0] - 1, 3.4 + i * 0.7);
  }
  if (bx > CART[1] + 6) return go(CART[1] + 2, 3.4);
  let on = -1;
  for (let t = MAX_SEATS; t < b.kind.length; t++) if (stamping(w, t)) on = t;
  const px = mid + (i === 0 ? -1.5 : 2 + (i - 1) * 0.6), d = Math.hypot(bx - px, by - 3.2);
  if (d < 1.5 && !lit(w) && rune(EL.fire) >= 1) return start('light');
  if (o.fence !== false && i === 0 && lit(w) && d < 1.5 && !paneUp(w, 0) && s.conc[0] > 30) return start('fence');
  return on < 0 ? go(px, 3.2) : { ...go(X(b.x[on]), Y(b.y[on]) + 1.8), ...aimAt(w, i, b.x[on], b.y[on]) };
}

export function play(w: World, ticks: number, hands: Hands[], until?: (w: World) => boolean, o: Plan = {}): number {
  for (let t = 0; t < ticks; t++) {
    step(w, inputs(Object.fromEntries(hands.map((h, i) => [i, botInput(w, i, h, o)]))));
    if (until?.(w)) return t;
  }
  return -1;
}
