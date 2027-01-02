/** The goblins' chase on a bare field, for the page beside this file: the game's own rules, drawn as shapes. README.md. */
import { AI, ARCH, ARCHETYPES, HUNT, KIND, MAX_SEATS, NO_INPUT, createWorld, loadRoom, spawnEnemy, step, type World } from '../../packages/sim/src';
import { FAN } from '../../packages/sim/src/config';
import { FOE_STAGE } from '../../packages/sim/src/foes';
import { charging } from '../../packages/sim/src/enemies';
import { clearWay } from '../../packages/sim/src/nav';
import { createTerrain } from '../../packages/sim/src/terrain';
import { rankOf } from '../../packages/sim/src/roles';

export { FAN, HUNT };
export const SKELETON = ARCH.skeleton;
export const ready = loadRoom('foes');
export interface Dot { x: number; y: number; r: number; rank: number; hits: boolean; arch: number; hp: number; left: number; /** The line it is about to charge down, or runs down now: where that ends. */ line: [number, number] | null; runs: boolean }
/** Who comes: goblins alone, with others among them, or skeletons in their place. */
export const WHO: Record<string, readonly [arch: number, n: number][]> = { goblins: [], knights: [[ARCH.deadKnight, 2]], bruisers: [[ARCH.cultBruiser, 4]], skeletons: [], mixed: [[ARCH.cultBruiser, 2], [ARCH.deadKnight, 1]] };

const CHARGERS = [ARCH.deadKnight, ARCH.cultBruiser], OWN = CHARGERS.map((a) => ({ ...ARCHETYPES[a].charge! })), PACE = CHARGERS.map((a) => (HUNT.run as Record<string, number>)[ARCHETYPES[a].id]);
/** How far off the big ones begin a charge, as a multiple of today's; each runs that much further too. A trial of the page's own, not a rule of the game. */
export function chargeFrom(far: number): void { CHARGERS.forEach((a, k) => { const c = ARCHETYPES[a].charge!; c.to = OWN[k].to * far; c.time = OWN[k].time * far; }); }
/** How fast the big ones run after you, u/s (0: as today). A trial of the page's own. */
export function chargersRun(v: number): void { const run = HUNT.run as Record<string, number>; CHARGERS.forEach((a, k) => { run[ARCHETYPES[a].id] = v || PACE[k]; }); }
export type Line = [number, number, number, number];
const boulder = (x: number, y: number, r: number, turn: number): Line[] => Array.from({ length: 6 }, (_, k): Line => { const p = (q: number): [number, number] => { const a = (q / 6 + turn) * 2 * Math.PI, s = r * (q % 2 ? 0.85 : 1); return [x + Math.cos(a) * s, y + Math.sin(a) * s]; }; return [...p(k), ...p((k + 1) % 6)]; });
export const BOULDERS = [[-7, 4, 1.8, 0.1], [-5, -6, 2.2, 0], [5, -4.5, 1.6, 0.05], [7, 4.5, 2.3, 0.12], [0, 9, 1.9, 0.02], [14, -2, 2, 0.1], [-15, -1, 2.1, 0.03], [13, -11, 2.4, 0.07], [-14, 11, 2.2, 0.09], [1, -13, 2, 0], [15, 11, 1.8, 0.04], [-17, -12, 1.9, 0.1], [22, 3, 2.2, 0.02], [-23, 4, 2, 0.06]] as const;
/** What may stand on the field (u from its middle, where the wizard begins). */
export const GROUNDS: Record<string, Line[]> = {
  open: [],
  boulders: BOULDERS.flatMap(([x, y, r, t]) => boulder(x, y, r, t)),
  walls: [[-12, -6, -3, -6], [3, -6, 12, -6], [-12, -6, -12, 0], [12, -6, 12, 0], [-8, 6, 2, 6], [7, 6, 13, 6], [13, 6, 13, 12], [-16, 6, -16, 13], [-16, 13, -7, 13], [-4, -13, 5, -13], [20, -10, 20, 3], [-21, -11, -21, 1]],
};

/** `n` goblins who begin on one side, or all round. */
export function field(seed: number, n: number, round: boolean, ground = 'open', who = 'goblins'): World {
  const w = createWorld(seed, 1, { room: 'foes', dummies: false }), b = w.bodies;
  for (let i = MAX_SEATS; i < b.kind.length; i++) b.kind[i] = KIND.none;
  w.enc.state[1] = FOE_STAGE.cult; // (in the room's first stage, its row to look at, the dead and the cult keep to their places until a wizard is near)
  b.x[0] = b.y[0] = 0;
  if (GROUNDS[ground].length) w.terrain = createTerrain({ ...w.def, rock: [...w.def.rock, ...GROUNDS[ground]] });
  for (const [arch, many] of WHO[who]) for (let k = 0; k < many; k++) { const a = Math.PI + (round ? k / many * 2 * Math.PI : (k - (many - 1) / 2) * 0.5) + seed * 0.1; spawnEnemy(w, arch, Math.cos(a) * 12, Math.sin(a) * 12); }
  for (let k = 0; k < n; k++) {
    const u = (k + seed * 7) * 0.618034 % 1, v = (k + seed * 3) * 0.41421 % 1, a = round ? (k + u * 0.6 + seed * 0.3) / n * 2 * Math.PI : Math.PI + (u - 0.5) * 1.1, r = round ? 10 + 2 * v : 9 + v * 6; // (every seed its own places)
    let x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (ground === 'boulders') for (const [bx, by, br] of BOULDERS) { const d = Math.hypot(x - bx, y - by); if (d < br + 0.9) { x = bx + (x - bx) / d * (br + 0.9); y = by + (y - by) / d * (br + 0.9); } }
    spawnEnemy(w, who === 'skeletons' || (who === 'mixed' && k % 2) ? ARCH.skeleton : ARCH.swarmer, x, y);
  }
  return w;
}
/** Who ran down a line in the tick before, to know a charge that struck. */
const ran0 = new WeakMap<World, Set<number>>();
/** One tick with the wizard walking towards (mx, my), at most 1 long: how many blows landed, charges among them, and the health they cost. */
export function tick(w: World, mx: number, my: number): { blows: number; charges: number; lost: number } {
  w.bodies.hp[0] = w.bodies.maxHp[0]; w.enc.state[2] = 0; // (and no next stage comes)
  const inp = { ...NO_INPUT, moveX: Math.round(mx * 127), moveY: Math.round(my * 127), aimX: Math.round(mx * 200), aimY: Math.round(my * 200) };
  step(w, Array.from({ length: MAX_SEATS }, (_, p) => (p ? NO_INPUT : inp)));
  const b = w.bodies, ran = ran0.get(w) ?? new Set<number>(), now = new Set<number>();
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && b.ai[i] === AI.dash) now.add(i);
  const blows = w.events.filter((e) => e.kind === 'hit' && e.who === 0).length, ended = [...ran].filter((i) => !now.has(i) && Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < b.r[i] + b.r[0] + 1).length;
  ran0.set(w, now);
  return { blows, charges: Math.min(blows, ended), lost: b.maxHp[0] - b.hp[0] };
}
/** The end of the line enemy i marks for a charge or runs down. */
const lineOf = (w: World, i: number): [number, number] | null => (charging(w, i) || (ARCHETYPES[w.bodies.arch[i]].charge && w.bodies.ai[i] === AI.dash) ? [w.bodies.lockX[i], w.bodies.lockY[i]] : null);
/** About a big spell of a player's: what it takes from everybody within so many u of the wizard, and s until the next. A goblin has 30 health, a cult bruiser 130, a dead knight 345. */
export const BLAST = { hurts: 100, r: 4, every: 6 };
/** The wizard bursts. How many fell. */
export function blast(w: World): number {
  const b = w.bodies; let fell = 0;
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < BLAST.r + b.r[i]) { b.hp[i] -= BLAST.hurts; b.lastHit[i] = w.clock[0]; if (b.hp[i] <= 0) fell++; }
  return fell;
}
export function look(w: World): Dot[] {
  const b = w.bodies, out: Dot[] = [];
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0) out.push({ x: b.x[i], y: b.y[i], r: b.r[i], rank: rankOf(i), hits: b.ai[i] === AI.windup, arch: b.arch[i], hp: b.maxHp[i], left: b.hp[i], line: lineOf(w, i), runs: b.ai[i] === AI.dash });
  return out;
}
/** A runner who looks where there is room: of 32 ways, the one that leads furthest from goblins for the next 1.5 s, rather on than back, and off any line that somebody is about to charge down. */
export function flee(w: World): [number, number] {
  const b = w.bodies, x = b.x[0], y = b.y[0], v = Math.hypot(b.vx[0], b.vy[0]) || 1; let best = -1e9, go: [number, number] = [0, 0];
  const lines = look(w).filter((d) => d.line).map((d) => ({ x: d.x, y: d.y, dx: d.line![0] - d.x, dy: d.line![1] - d.y, wide: d.r + 0.9 }));
  for (let k = 0; k < 32; k++) {
    const a = k / 32 * 2 * Math.PI, ux = Math.cos(a), uy = Math.sin(a); let near = 9;
    for (let s = 0.2; s <= 1.5; s += 0.2) for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0) near = Math.min(near, (Math.hypot(b.x[i] + b.vx[i] * Math.min(s, 0.4) - x - ux * 5.5 * s, b.y[i] + b.vy[i] * Math.min(s, 0.4) - y - uy * 5.5 * s) - 0.7) * (0.6 + 0.5 * s));
    let under = 0;
    for (const l of lines) for (const s of [0.3, 0.6]) { const px = x + ux * 5.5 * s - l.x, py = y + uy * 5.5 * s - l.y, k = Math.max(0, Math.min(1, (px * l.dx + py * l.dy) / (l.dx * l.dx + l.dy * l.dy || 1))); if (Math.hypot(px - l.dx * k, py - l.dy * k) < l.wide) under += 1; }
    const wall = clearWay(w, x, y, x + ux * 4, y + uy * 4) ? 0 : 3, home = Math.hypot(x + ux * 4, y + uy * 4);
    const score = Math.min(near, 3) + 0.5 * (ux * b.vx[0] + uy * b.vy[0]) / v - wall - 1.5 * under - Math.max(0, home - 12) * 0.3;
    if (score > best) { best = score; go = [ux, uy]; }
  }
  return go;
}
