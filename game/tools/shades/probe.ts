/** Blows a wizard takes in 30 s who never casts, by how they move. */
import { SHADE, begin, bodies, play, ready } from './field';
import { flee } from '../chase/chase';
await ready;
for (const a of process.argv.slice(2)) { const [k, v] = a.split('='), [g, n] = k.split('.'); (SHADE as any)[g][n] = Number(v); }
/** Runs a circle, and steps off it once somebody who rises has settled on where (0.15 s to see it), or an arm is laid out: in to its foot. */
const dodges = (t: number, f: any): number[] => { const b = f.w.bodies; for (const q of bodies(f)) {
  if (q.arm) { const d = Math.hypot(q.x - b.x[0], q.y - b.y[0]); return d > 2 ? [(q.x - b.x[0]) / d, (q.y - b.y[0]) / d] : [0, 0]; }
  if (q.what === 'shade' && q.rises && b.aiT[q.i] > (SHADE.rise.aims + 0.15) * 60) { const dx = b.x[0] - b.lockX[q.i], dy = b.y[0] - b.lockY[q.i], d = Math.hypot(dx, dy) || 1; if (d < 3) return [dx / d, dy / d]; } } return c(t, 7); };
const hows = { dodges, stands: () => [0, 0], circle4: (t: number) => c(t, 4), circle7: (t: number) => c(t, 7), circle10: (t: number) => c(t, 10), zigzag: (t: number) => { const a = Math.floor(t / 0.7) * 2.4; return [Math.cos(a), Math.sin(a)]; }, runs: (_: number, f: any) => flee(f.w) } as Record<string, (t: number, f: any) => number[]>;
const c = (t: number, r: number): number[] => { const a = t * 5.5 / r; return [-Math.sin(a), Math.cos(a)]; };
for (const scene of ['shades', 'followers', 'tall', 'all']) console.log(scene.padEnd(10), Object.entries(hows).map(([name, go]) => { let blows = 0, lost = 0; for (let s = 1; s <= 4; s++) { const f = begin(s, scene); let g = [0, 0]; for (let t = 0; t < 1800; t++) { if (t % 3 === 0) g = go(t / 60, f); f.hp = 1e9; const was = f.blows; lost += play(f, g[0], g[1]); blows += f.blows - was; } } return `${name} ${(blows / 4).toFixed(1)}/${(lost / 4).toFixed(0)}`; }).join('  '));
