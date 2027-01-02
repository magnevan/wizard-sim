/** Plays the highwaymen's dots with a runner who looks for room and writes what everybody did, ten times a second: `watch.mjs`. */
import { writeFileSync } from 'node:fs';
import { burst, doors, field, flee, GROUND, held, look, plan, ready, shoot, shots, tick } from '../gang';

const o = JSON.parse(process.argv[2]) as { n: number; secs: number; ground: string; who: string; kills: boolean; out: string };
await ready; const out: unknown[] = [];
for (let seed = 1; seed <= o.n; seed++) {
  const w = field(seed, o.who, o.ground), b = w.bodies, film: unknown[] = []; let go: [number, number] = [0, 0], next = 0, again = 0;
  for (let k = 0; k < o.secs * 60; k++) {
    if (k % 9 === 0) go = k < 90 ? [Math.cos(seed * 2.4), Math.sin(seed * 2.4)] : flee(w);
    if (o.kills) {
      const far = (d: { x: number; y: number }): number => Math.hypot(d.x - b.x[0], d.y - b.y[0]), all = look(w).sort((p, q) => far(p) - far(q));
      if (k >= next && all[1] && far(all[1]) < 4) { burst(w); next = k + 360; } else if (k >= again && all[0] && shoot(w, all[0].x, all[0].y)) again = k + 50;
    }
    tick(w, go[0], go[1], 1);
    if (k % 6 === 0) film.push({ t: k / 60, x: b.x[0], y: b.y[0], vx: b.vx[0], vy: b.vy[0], held: held(w), who: look(w).map((d) => ({ i: d.i, role: d.role, x: d.x, y: d.y, does: d.does, down: d.down, with: d.with })), doors: doors(w).map((d) => [d.x1, d.y1, d.x2, d.y2]), shots: shots(w), plan: plan(w).plan });
  }
  out.push({ ground: GROUND[o.ground], film });
}
writeFileSync(o.out, JSON.stringify(out));
