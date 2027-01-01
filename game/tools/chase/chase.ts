/** The goblins' chase on a bare field, for the page beside this file: the game's own rules, drawn as shapes. README.md. */
import { AI, ARCH, HUNT, KIND, MAX_SEATS, NO_INPUT, createWorld, loadRoom, spawnEnemy, step, type World } from '../../packages/sim/src';
import { FAN } from '../../packages/sim/src/config';
import { clearWay } from '../../packages/sim/src/nav';
import { createTerrain } from '../../packages/sim/src/terrain';
import { rankOf } from '../../packages/sim/src/roles';

export { FAN, HUNT };
export const ready = loadRoom('foes');
export interface Dot { x: number; y: number; r: number; rank: number; hits: boolean }

type Line = [number, number, number, number];
const boulder = (x: number, y: number, r: number, turn: number): Line[] => Array.from({ length: 6 }, (_, k): Line => { const p = (q: number): [number, number] => { const a = (q / 6 + turn) * 2 * Math.PI, s = r * (q % 2 ? 0.85 : 1); return [x + Math.cos(a) * s, y + Math.sin(a) * s]; }; return [...p(k), ...p((k + 1) % 6)]; });
const BOULDERS = [[-7, 4, 1.8, 0.1], [-5, -6, 2.2, 0], [5, -4.5, 1.6, 0.05], [7, 4.5, 2.3, 0.12], [0, 9, 1.9, 0.02], [14, -2, 2, 0.1], [-15, -1, 2.1, 0.03], [13, -11, 2.4, 0.07], [-14, 11, 2.2, 0.09], [1, -13, 2, 0], [15, 11, 1.8, 0.04], [-17, -12, 1.9, 0.1], [22, 3, 2.2, 0.02], [-23, 4, 2, 0.06]] as const;
/** What may stand on the field (u from its middle, where the wizard begins). */
export const GROUNDS: Record<string, Line[]> = {
  open: [],
  boulders: BOULDERS.flatMap(([x, y, r, t]) => boulder(x, y, r, t)),
  walls: [[-12, -6, -3, -6], [3, -6, 12, -6], [-12, -6, -12, 0], [12, -6, 12, 0], [-8, 6, 2, 6], [7, 6, 13, 6], [13, 6, 13, 12], [-16, 6, -16, 13], [-16, 13, -7, 13], [-4, -13, 5, -13], [20, -10, 20, 3], [-21, -11, -21, 1]],
};

/** `n` goblins who begin on one side, or all round. */
export function field(seed: number, n: number, round: boolean, ground = 'open'): World {
  const w = createWorld(seed, 1, { room: 'foes', dummies: false }), b = w.bodies;
  for (let i = MAX_SEATS; i < b.kind.length; i++) b.kind[i] = KIND.none;
  b.x[0] = b.y[0] = 0;
  if (GROUNDS[ground].length) w.terrain = createTerrain({ ...w.def, rock: [...w.def.rock, ...GROUNDS[ground]] });
  for (let k = 0; k < n; k++) {
    const u = (k + seed * 7) * 0.618034 % 1, v = (k + seed * 3) * 0.41421 % 1, a = round ? (k + u * 0.6 + seed * 0.3) / n * 2 * Math.PI : Math.PI + (u - 0.5) * 1.1, r = round ? 10 + 2 * v : 9 + v * 6; // (every seed its own places)
    let x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (ground === 'boulders') for (const [bx, by, br] of BOULDERS) { const d = Math.hypot(x - bx, y - by); if (d < br + 0.9) { x = bx + (x - bx) / d * (br + 0.9); y = by + (y - by) / d * (br + 0.9); } }
    spawnEnemy(w, ARCH.swarmer, x, y);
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
