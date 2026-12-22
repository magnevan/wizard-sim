// Scripted play of the flame room (flame.ts) for its tests: real inputs, plus placing a wizard where a player would stand.
import { AIM_UNIT, ARCH, BTN, EL, FLAME, FS, FW, KIND, MAX_SEATS, NO_INPUT, W_LEN, createWorld, heapSpan, quantize, stamping, step, type PlayerInput, type World } from '../src';

export const flame = (players = 1, seed = 7): World => createWorld(seed, players, { room: 'flame' });
export const phase = (w: World): number => w.flame!.state[FS.phase];
export const burned = (w: World, k: number): number => w.flame!.wedge[k * W_LEN + FW.burned];
export const lit = (w: World, k: number): boolean => !!w.flame!.wedge[k * W_LEN + FW.lit];
export const inputs = (by: Record<number, Partial<PlayerInput>>): PlayerInput[] => [0, 1, 2, 3].map((s) => (by[s] ? { ...NO_INPUT, ...by[s] } : NO_INPUT));

export const put = (w: World, i: number, x: number, y: number): void => {
  const b = w.bodies;
  b.x[i] = x; b.y[i] = y; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
};
export const aimAt = (w: World, i: number, x: number, y: number): Partial<PlayerInput> => {
  const q = quantize({ ...NO_INPUT, aimX: (x - w.bodies.x[i]) / AIM_UNIT, aimY: (y - w.bodies.y[i]) / AIM_UNIT });
  return { aimX: q.aimX, aimY: q.aimY };
};

/** The nearest enemy of seat i's within `r` that isn't the heap or (unless `all`) an archer: [x, y, distance]. */
export function foe(w: World, i: number, r: number, arch?: number): [number, number, number] | undefined {
  const b = w.bodies, f = w.flame!;
  let best: [number, number, number] | undefined;
  for (let t = MAX_SEATS; t < b.kind.length; t++) {
    if (b.kind[t] !== KIND.enemy || f.tag[t] === 1 || (arch !== undefined && b.arch[t] !== arch)) continue;
    const d = Math.hypot(b.x[t] - b.x[i], b.y[t] - b.y[i]);
    if (d < r && (!best || d < best[2])) best = [b.x[t], b.y[t], d];
  }
  return best;
}

/** The solo script's memory: what it is in the middle of casting. */
export interface Hands { t: number; cast?: 'light' | 'nova' | 'pane' | 'heal'; }

/**
 * One tick of a plain player: stands `back` u south of the live heap, lights it with Fire when it is out, throws a Fire
 * nova when goblins are close, heals itself when hurt, and at the second heap
 * the first wizard keeps a pane up beyond it.
 */
export function botInput(w: World, i: number, h: Hands, o: { pane?: boolean } = {}): Partial<PlayerInput> {
  const b = w.bodies, s = w.seats, k = Math.min(1, phase(w));
  if (b.downed[i] || phase(w) >= 2) { h.cast = undefined; return {}; }
  const [x0, x1] = heapSpan(k), hx = (x0 + x1) / 2 + (i - 1.5) * 1.6, hy = FLAME.lineY + 3.2;
  const near = foe(w, i, 4.2);
  let on: number | undefined;
  for (let t = MAX_SEATS; t < b.kind.length; t++) if (b.kind[t] === KIND.enemy && stamping(w, t)) on = t;
  let paneUp = false;
  for (let n = 0; n < w.walls.type.length; n++) if (w.walls.type[n] && w.walls.owner[n] === i) paneUp = true;
  // with a pane on the second heap: the first wizard holds its west end, the others the open east one
  const shields = o.pane !== false && k === 1 && i === 0;
  const post = o.pane !== false && k === 1 ? (x0 + x1) / 2 + (i === 0 ? -1.5 : 2 + (i - 1) * 0.6) : hx;
  // go to whoever is stamping, else to the post
  const gx = on === undefined ? post : b.x[on], gy = on === undefined ? hy : b.y[on] + 1.8;
  // round the two stumps, which stand on the straight way west
  const far = k === 1 && b.x[i] > -15;
  const dx = (far ? -18 : gx) - b.x[i], dy = (far ? 6.6 : gy) - b.y[i], d = Math.hypot(dx, dy);
  const move = d > 0.6 ? { moveX: Math.round((dx / d) * 127), moveY: Math.round((dy / d) * 127) } : {};
  const fire = s.runes[i * 11 + EL.fire - 1], life = s.runes[i * 11 + EL.life - 1];

  if (!h.cast) {
    h.t = 0;
    if (b.hp[i] < b.maxHp[i] * 0.5 && life >= 1) h.cast = 'heal';
    else if (shields && !paneUp && d < 1.5 && s.conc[i] > 30 && (!near || near[2] > 1.6)) h.cast = 'pane';
    else if (near && near[2] < 2.6 && fire >= 1) h.cast = 'nova';
    else if (d < 1.5 && !lit(w, k) && fire >= 1) h.cast = 'light';
    else return { ...move, ...aimAt(w, i, hx, FLAME.lineY) };
  }
  const t = h.t++, cast = h.cast;
  const el = cast === 'heal' ? EL.life : cast === 'pane' ? EL.shield : EL.fire;
  const button = cast === 'heal' ? BTN.self : cast === 'pane' ? BTN.area : cast === 'nova' ? BTN.weapon : BTN.force;
  // a pane goes up beyond the heap
  const at = cast === 'pane' ? aimAt(w, i, b.x[i], FLAME.lineY - 1.8) : cast === 'nova' && near ? aimAt(w, i, near[0], near[1]) : aimAt(w, i, (x0 + x1) / 2, FLAME.lineY);
  const hold = cast === 'light' ? 50 : 14;
  if (t >= hold + 30) h.cast = undefined;
  if (t === 0) return { press0: el, ...at, ...move };
  return { ...(t > 1 && t < hold ? { buttons: button } : {}), ...at, ...(cast === 'pane' ? {} : move) };
}

export function play(w: World, ticks: number, hands: Hands[], until?: (w: World) => boolean, o: { pane?: boolean } = {}): number {
  for (let t = 0; t < ticks; t++) {
    step(w, inputs(Object.fromEntries(hands.map((h, i) => [i, botInput(w, i, h, o)]))));
    if (until?.(w)) return t;
  }
  return -1;
}
