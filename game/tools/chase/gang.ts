/** The highwaymen's plans on a bare field, for gang.html beside this file: the game's own rules, drawn as shapes. README.md. */
import { ARCH, KIND, MAX_SEATS, MAX_WALLS, NO_INPUT, createTerrain, createWorld, spawnEnemy, step, type World } from '../../packages/sim/src';
import { FOE_STAGE } from '../../packages/sim/src/foes';
import { GANG, GANGS, LAND, PLAN, forgetGang, gangLine, gangNow, newGang, planOf } from '../../packages/sim/src/gang';
import { NOW } from '../../packages/sim/src/plans';
import { isCoachDoor } from '../../packages/sim/src/walls';
import { BOULDERS, GROUNDS, flee, ready, type Line } from './chase';

export { GANG, GANGS, PLAN, flee, gangLine, ready };
export const ROLE = { [ARCH.crossbow]: 'crossbow', [ARCH.roper]: 'roper', [ARCH.doorwoman]: 'door', [ARCH.fencer]: 'fencer', [ARCH.captain]: 'captain' } as Record<number, string>;
/** Who stands on the field, and where, u from the wizard. */
export const WHO: Record<string, readonly [arch: number, x: number, y: number][]> = {
  all: [[ARCH.captain, 0, -12], [ARCH.doorwoman, 3, -10], [ARCH.crossbow, -8, -8], [ARCH.crossbow, 0, -10], [ARCH.crossbow, 8, -8], [ARCH.roper, -9, 2], [ARCH.roper, -9, 6], [ARCH.fencer, -6, -7], [ARCH.fencer, 9, 3]],
  rope: [[ARCH.roper, -3, -9], [ARCH.roper, 3, -9], [ARCH.crossbow, -7, -7], [ARCH.crossbow, 7, -7], [ARCH.fencer, 8, 4]],
  door: [[ARCH.doorwoman, 0, -10], [ARCH.crossbow, -4, -10], [ARCH.crossbow, 4, -10], [ARCH.crossbow, 0, -11]],
  two: [[ARCH.captain, 0, -12], [ARCH.roper, -3, -9], [ARCH.roper, 3, -9], [ARCH.roper, -9, 8], [ARCH.roper, -4, 10], [ARCH.crossbow, 9, -6], [ARCH.crossbow, -9, -6], [ARCH.fencer, 9, 3], [ARCH.fencer, -10, 0]],
};

/** What stands on the field: boulders, the walls of a street, or nothing. */
export const GROUND: Record<string, Line[]> = {
  rocks: GROUNDS.boulders,
  houses: GROUNDS.walls,
  open: [],
};

export function field(seed: number, who: string, ground = 'open'): World {
  const w = createWorld(seed, 1, { room: 'foes', dummies: false }), b = w.bodies;
  for (let i = MAX_SEATS; i < b.kind.length; i++) b.kind[i] = KIND.none;
  w.enc.state[1] = FOE_STAGE.cult; b.x[0] = b.y[0] = 0;
  if (GROUND[ground].length) w.terrain = createTerrain({ ...w.def, rock: [...w.def.rock, ...GROUND[ground]] });
  w.gang = newGang();
  const side = seed % 2 ? 1 : -1;
  for (const [arch, x0, y0] of WHO[who]) {
    let x = x0 * side, y = y0;
    if (ground === 'rocks') for (const [bx, by, br] of BOULDERS) { const d = Math.hypot(x - bx, y - by) || 1; if (d < br + 0.9) { x = bx + (x - bx) / d * (br + 0.9); y = by + (y - by) / d * (br + 0.9); } }
    spawnEnemy(w, arch, x, y);
  }
  for (let i = MAX_SEATS; i < b.kind.length; i++) forgetGang(w, i);
  return w;
}

/** One tick with the wizard going towards (mx, my), at most 1 long, `pace` × as fast as they walk. What it cost them. */
export function tick(w: World, mx: number, my: number, pace: number): number {
  const b = w.bodies, x = b.x[0], y = b.y[0]; b.hp[0] = b.maxHp[0]; w.enc.state[2] = 0;
  const inp = { ...NO_INPUT, moveX: Math.round(mx * 127), moveY: Math.round(my * 127), aimX: Math.round(mx * 200), aimY: Math.round(my * 200) };
  step(w, Array.from({ length: MAX_SEATS }, (_, p) => (p ? NO_INPUT : inp)));
  if (pace > 1 && !b.down[0] && b.root[0] <= 0) { const go = pace - 1, dx = b.x[0] - x, dy = b.y[0] - y; if (Math.hypot(dx, dy) < 0.15) { b.x[0] = Math.max(-29, Math.min(29, b.x[0] + dx * go)); b.y[0] = Math.max(-19, Math.min(19, b.y[0] + dy * go)); } }
  return b.maxHp[0] - b.hp[0];
}

export interface Dot { i: number; x: number; y: number; r: number; role: string; left: number; does: number; s: number; /** The plan it acts on. */ plan: number; down: boolean; face: number; with: number }
export function look(w: World): Dot[] {
  const b = w.bodies, out: Dot[] = [];
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0) { const g = gangNow(w, i); out.push({ i, x: b.x[i], y: b.y[i], r: b.r[i], role: ROLE[b.arch[i]] ?? '', left: b.hp[i] / b.maxHp[i], does: g?.does ?? 0, s: g?.s ?? 0, plan: planOf(w, i), down: b.down[i] > 0 || b.stun[i] > 0, face: b.face[i] * 2 * Math.PI, with: w.gang!.with[i] }); }
  return out;
}
export const doors = (w: World): { x1: number; y1: number; x2: number; y2: number; left: number }[] => { const q = w.walls, out = []; for (let k = 0; k < MAX_WALLS; k++) if (isCoachDoor(w, k)) out.push({ x1: q.x1[k], y1: q.y1[k], x2: q.x2[k], y2: q.y2[k], left: q.hp[k] / q.maxHp[k] }); return out; };
export const shots = (w: World): [number, number][] => { const m = w.missiles, out: [number, number][] = []; for (let j = 0; j < m.alive.length; j++) if (m.alive[j] && m.wait[j] <= 0) out.push([m.x[j], m.y[j]]); return out; };
/** The plan that is called or on: its number, whether it is out, and who called it. */
export const plan = (w: World): { plan: number; out: boolean; by: number } => { const n = w.gang!.now; return { plan: n[NOW.plan], out: !!n[NOW.told], by: n[NOW.caller] }; };
/** Where the rope will lie, once they have settled on a place for it. */
export const site = (w: World): number[] | null => { const L = w.gang!.land, p = w.gang!.now[NOW.plan]; return L[LAND.rope] > 0 && (p === PLAN.rope || p === PLAN.pin || p === PLAN.back) ? [L[LAND.ax], L[LAND.ay], L[LAND.bx], L[LAND.by]] : null; };
export const held = (w: World): boolean => w.bodies.down[0] > 0 || w.bodies.root[0] > 0;

const hurts = (w: World, i: number, much: number): void => { const b = w.bodies; b.hp[i] -= much; b.lastHit[i] = w.clock[0]; b.down[i] = Math.max(b.down[i], 55); };
/** The wizard shoots at whoever stands nearest to (x, y): it hurts them and throws them down. A coach door in between takes it instead. Where it struck, or null. */
export function shoot(w: World, x: number, y: number): [number, number] | null {
  const b = w.bodies; let at = -1, d = 2;
  for (const q of look(w)) { const e = Math.hypot(q.x - x, q.y - y); if (e < d) { d = e; at = q.i; } }
  if (at < 0) return null;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!isCoachDoor(w, k)) continue;
    const q = w.walls, side = (ax: number, ay: number, bx: number, by: number, px: number, py: number): number => (bx - ax) * (py - ay) - (by - ay) * (px - ax);
    if (side(q.x1[k], q.y1[k], q.x2[k], q.y2[k], b.x[0], b.y[0]) * side(q.x1[k], q.y1[k], q.x2[k], q.y2[k], b.x[at], b.y[at]) < 0 && side(b.x[0], b.y[0], b.x[at], b.y[at], q.x1[k], q.y1[k]) * side(b.x[0], b.y[0], b.x[at], b.y[at], q.x2[k], q.y2[k]) < 0) {
      q.hp[k] -= 36; if (q.hp[k] <= 0) q.type[k] = 0;
      return [(q.x1[k] + q.x2[k]) / 2, (q.y1[k] + q.y2[k]) / 2];
    }
  }
  hurts(w, at, 30);
  return [b.x[at], b.y[at]];
}
export const BURST = 4;
/** Everybody within BURST u is hurt and thrown down. */
export function burst(w: World): void { const b = w.bodies; for (const q of look(w)) if (Math.hypot(q.x - b.x[0], q.y - b.y[0]) < BURST + q.r) hurts(w, q.i, 60); }
