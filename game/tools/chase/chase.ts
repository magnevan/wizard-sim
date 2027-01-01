/** The goblins' chase on a bare field, for the page beside this file: the game's own rules, drawn as shapes. README.md. */
import { AI, ARCH, HUNT, KIND, MAX_SEATS, NO_INPUT, createWorld, loadRoom, spawnEnemy, step, type World } from '../../packages/sim/src';
import { FAN } from '../../packages/sim/src/config';
import { clearWay } from '../../packages/sim/src/nav';
import { rankOf } from '../../packages/sim/src/roles';

export { FAN, HUNT };
export const ready = loadRoom('foes');
export interface Dot { x: number; y: number; r: number; rank: number; hits: boolean }

/** `n` goblins who begin on one side, or all round. */
export function field(seed: number, n: number, round: boolean): World {
  const w = createWorld(seed, 1, { room: 'foes', dummies: false }), b = w.bodies;
  for (let i = MAX_SEATS; i < b.kind.length; i++) b.kind[i] = KIND.none;
  b.x[0] = b.y[0] = 0;
  for (let k = 0; k < n; k++) {
    const u = (k + seed * 7) * 0.618034 % 1, v = (k + seed * 3) * 0.41421 % 1, a = round ? (k + u * 0.6 + seed * 0.3) / n * 2 * Math.PI : Math.PI + (u - 0.5) * 1.1, r = round ? 10 + 2 * v : 9 + v * 6; // (every seed its own places)
    spawnEnemy(w, ARCH.swarmer, Math.cos(a) * r, Math.sin(a) * r);
  }
  return w;
}
/** One tick with the wizard walking towards (mx, my), at most 1 long. How many blows landed. */
export function tick(w: World, mx: number, my: number): number {
  w.bodies.hp[0] = w.bodies.maxHp[0];
  const inp = { ...NO_INPUT, moveX: Math.round(mx * 127), moveY: Math.round(my * 127), aimX: Math.round(mx * 200), aimY: Math.round(my * 200) };
  step(w, Array.from({ length: MAX_SEATS }, (_, p) => (p ? NO_INPUT : inp)));
  return w.events.filter((e) => e.kind === 'hit' && e.who === 0).length;
}
export function look(w: World): Dot[] {
  const b = w.bodies, out: Dot[] = [];
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0) out.push({ x: b.x[i], y: b.y[i], r: b.r[i], rank: rankOf(i), hits: b.ai[i] === AI.windup });
  return out;
}
/** A runner who looks where there is room: of 32 ways, the one that leads furthest from goblins for the next 1.5 s, rather on than back. */
export function flee(w: World): [number, number] {
  const b = w.bodies, x = b.x[0], y = b.y[0], v = Math.hypot(b.vx[0], b.vy[0]) || 1; let best = -1e9, go: [number, number] = [0, 0];
  for (let k = 0; k < 32; k++) {
    const a = k / 32 * 2 * Math.PI, ux = Math.cos(a), uy = Math.sin(a); let near = 9;
    for (let s = 0.2; s <= 1.5; s += 0.2) for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0) near = Math.min(near, (Math.hypot(b.x[i] + b.vx[i] * Math.min(s, 0.4) - x - ux * 5.5 * s, b.y[i] + b.vy[i] * Math.min(s, 0.4) - y - uy * 5.5 * s) - 0.7) * (0.6 + 0.5 * s));
    const wall = clearWay(w, x, y, x + ux * 4, y + uy * 4) ? 0 : 3, home = Math.hypot(x + ux * 4, y + uy * 4);
    const score = Math.min(near, 3) + 0.5 * (ux * b.vx[0] + uy * b.vy[0]) / v - wall - Math.max(0, home - 12) * 0.3;
    if (score > best) { best = score; go = [ux, uy]; }
  }
  return go;
}
