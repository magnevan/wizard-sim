/** The shades on a bare field, for the page beside this file. The bodies move by the game's own rules; only the wizard's three spells are this page's own. README.md. */
import { AI, ARCH, KIND, MAX_SEATS, SHADE, armOf, footsteps, smoky, spawnEnemy, sunk, type World } from '../../packages/sim/src';
import { clearWay } from '../../packages/sim/src/nav';
import { GROUNDS, field, flee, look, ready, tick } from '../chase/chase';

export { GROUNDS, SHADE, ready };
/** What the player has: health, a shot at a spot, a burst round them, a short Blink. */
export const HANDS = { health: 200, shot: 30, reach: 13, again: 0.8, burst: 100, r: 4, every: 7, blink: 7, blinks: 6 };
export const SCENES: Record<string, { ground: string; who: [arch: number, n: number][] }> = {
  shades: { ground: 'open', who: [[ARCH.shade, 9]] },
  followers: { ground: 'open', who: [[ARCH.follower, 6]] },
  tall: { ground: 'boulders', who: [[ARCH.tallShade, 2], [ARCH.shade, 3]] },
  all: { ground: 'boulders', who: [[ARCH.shade, 7], [ARCH.follower, 4], [ARCH.tallShade, 1]] },
};
export type What = 'shade' | 'follower' | 'tall';
export interface Body { i: number; x: number; y: number; r: number; what: What; smoke: boolean; sunk: boolean; rises: boolean; left: number; arm: { at: number; to: number; u: number } | null }
export interface Field { w: World; hp: number; secs: number; over: '' | 'won' | 'down'; shotT: number; burstT: number; blinkT: number; blows: number }
const S = 60, body = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0;

export function begin(seed: number, scene: string): Field {
  const s = SCENES[scene], w = field(seed, 0, false, s.ground);
  for (const [arch, n] of s.who) for (let k = 0; k < n; k++) { const a = Math.PI + (k - (n - 1) / 2) * 0.28 + ((seed * 0.37) % 1) * 0.3, r = arch === ARCH.tallShade ? 10.5 : arch === ARCH.follower ? 13 : 11; spawnEnemy(w, arch, Math.cos(a) * r, Math.sin(a) * r); }
  return { w, hp: HANDS.health, secs: 0, over: '', shotT: 0, burstT: 0, blinkT: 0, blows: 0 };
}
export function bodies(f: Field): Body[] {
  const { w } = f, b = w.bodies, out: Body[] = [];
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (body(w, i)) out.push({ i, x: b.x[i], y: b.y[i], r: b.r[i], what: b.arch[i] === ARCH.follower ? 'follower' : b.arch[i] === ARCH.tallShade ? 'tall' : 'shade', smoke: smoky(w, i), sunk: sunk(w, i), rises: b.ai[i] === AI.windup, left: b.hp[i] / b.maxHp[i], arm: armOf(w, i) });
  return out;
}
export const steps = (f: Field): ([number, number] | null)[] => footsteps(f.w, 0, 60);
function hurt(f: Field, i: number, dmg: number): void { const b = f.w.bodies; b.hp[i] -= sunk(f.w, i) ? 0 : smoky(f.w, i) ? dmg * SHADE.smoke.share : dmg; b.lastHit[i] = f.w.clock[0]; }
/** A shot towards (x, y): the first enemy near that line, as far as it reaches. */
export function shoot(f: Field, x: number, y: number): [number, number] | null {
  const b = f.w.bodies; if (f.shotT > 0 || f.over) return null;
  f.shotT = HANDS.again * S;
  const dx = x - b.x[0], dy = y - b.y[0], d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d; let best = -1, bk: number = HANDS.reach;
  for (const q of bodies(f)) { const ex = q.x - b.x[0], ey = q.y - b.y[0], k = ex * ux + ey * uy; if (!q.sunk && k > 0 && k < bk && Math.abs(ex * uy - ey * ux) < q.r + 0.35) { bk = k; best = q.i; } }
  const tx = best < 0 ? b.x[0] + ux * HANDS.reach : b.x[best], ty = best < 0 ? b.y[0] + uy * HANDS.reach : b.y[best];
  if (!clearWay(f.w, b.x[0], b.y[0], tx, ty)) return [b.x[0] + (tx - b.x[0]) * 0.5, b.y[0] + (ty - b.y[0]) * 0.5];
  if (best >= 0) hurt(f, best, HANDS.shot);
  return [tx, ty];
}
export function burst(f: Field): boolean {
  const b = f.w.bodies; if (f.burstT > 0 || f.over) return false;
  f.burstT = HANDS.every * S;
  for (const q of bodies(f)) if (Math.hypot(q.x - b.x[0], q.y - b.y[0]) < HANDS.r + q.r) hurt(f, q.i, HANDS.burst);
  return true;
}
export function blink(f: Field, mx: number, my: number): boolean {
  const b = f.w.bodies; if (f.blinkT > 0 || f.over || !(mx || my)) return false;
  for (let d = HANDS.blink; d > 1; d -= 0.5) { const x = b.x[0] + mx * d, y = b.y[0] + my * d; if (Math.abs(x) < 29 && Math.abs(y) < 19 && clearWay(f.w, b.x[0], b.y[0], x, y)) { b.x[0] = x; b.y[0] = y; f.blinkT = HANDS.blinks * S; return true; } }
  return false;
}
/** One tick with the wizard walking towards (mx, my). Returns the health it cost. */
export function play(f: Field, mx: number, my: number): number {
  if (f.over) return 0;
  const { lost, blows } = tick(f.w, mx, my);
  f.hp -= lost; f.blows += blows; f.secs += 1 / S;
  for (const q of ['shotT', 'burstT', 'blinkT'] as const) if (f[q] > 0) f[q]--;
  if (f.hp <= 0) f.over = 'down'; else if (!look(f.w).length) f.over = 'won';
  return lost;
}
/** Scripted wizards: `circle` runs a circle and shoots, `runs` goes where there is room and shoots, `stands` stands and shoots whoever is solid, `fights` walks, turns as they rise, bursts on two solid ones and shoots only the solid. */
export function pilot(f: Field, how: string): [number, number] {
  const b = f.w.bodies, x = b.x[0], y = b.y[0], all = bodies(f), dist = (q: Body): number => Math.hypot(q.x - x, q.y - y), near = [...all].sort((p, q) => dist(p) - dist(q)), solid = near.filter((q) => !q.smoke && !q.sunk);
  const knows = how === 'fights' || how === 'stands', at = (knows ? solid[0] : near[0]) ?? near[0];
  if (at && f.shotT <= 0 && dist(at) < HANDS.reach && (!knows || !at.smoke)) shoot(f, at.x, at.y);
  if ((knows ? solid : near).filter((q) => dist(q) < HANDS.r).length >= (knows ? 2 : 3)) burst(f);
  if (how === 'circle') { const a = (f.secs * 5.5) / 7; return [-Math.sin(a), Math.cos(a)]; }
  if (how === 'stands') return [0, 0];
  const tall = all.find((q) => q.what === 'tall' && dist(q) < 10);
  if (how === 'fights' && tall && tall.arm) { const d = dist(tall) || 1; return d > 2 ? [(tall.x - x) / d, (tall.y - y) / d] : [0, 0]; }
  if (how === 'fights') { const up = all.find((q) => q.what === 'shade' && q.rises && dist(q) < 3); if (up) { const d = dist(up) || 1, v = Math.hypot(b.vx[0], b.vy[0]) || 1, k = (up.x - x) * b.vy[0] - (up.y - y) * b.vx[0] > 0 ? 1 : -1; return [(-b.vy[0] / v) * k || (x - up.x) / d, (b.vx[0] / v) * k || (y - up.y) / d]; } }
  return flee(f.w);
}
