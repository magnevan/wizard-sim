/** How a runner who looks for room fares against the chase: `node tools/chase/try.mjs`. One line a case. */
import { AI } from '../../packages/sim/src';
import { BLAST, HUNT, FAN, blast, chargeFrom, chargersRun, field, flee, look, ready, tick } from './chase';

const o = JSON.parse(process.argv[2]) as { rules: Record<string, number>; secs: number; n: number; ground: string; who: string; blast: boolean; far: number; pace: number };
for (const [k, v] of Object.entries(o.rules)) { const [t, f, g] = k.split('.'), on = ({ HUNT, FAN } as unknown as Record<string, Record<string, unknown>>)[t]; if (g) (on[f] as Record<string, number>)[g] = v; else on[f] = v; }
await ready; chargeFrom(o.far); chargersRun(o.pace);
const mean = (a: number[]): number => a.reduce((p, q) => p + q, 0) / a.length;
for (const [n, round] of [[16, false], [40, false], [16, true]] as const) {
  const blows: number[] = [], slow: number[] = [], open: number[] = [], first: number[] = [], ahead: number[] = [], lump: number[] = [], idle: number[] = [], cost: number[] = [], left: number[] = [], runs: number[] = [], struck: number[] = [];
  for (let seed = 1; seed <= o.n; seed++) {
    const w = field(seed, n, round, o.ground, o.who), b = w.bodies; let next = 120, alone = o.secs, hit = 0, lost = 0, ran = 0, met = 0, was = new Set<number>(), held = 0, go: [number, number] = [0, 0], at = o.secs, gaps = 0, looks = 0, lead = 0, same = 0, still = 0;
    for (let t = 0; t < o.secs * 60; t++) {
      if (t % 9 === 0) go = flee(w);
      if (o.blast && t >= next && look(w).filter((d) => Math.hypot(d.x - b.x[0], d.y - b.y[0]) < 3).length > 2) { blast(w); next = t + BLAST.every * 60; }
      if (o.blast && !look(w).some((d) => d.hp < 50)) { alone = Math.min(alone, t / 60); }
      const x = b.x[0], y = b.y[0], r = tick(w, go[0], go[1]), h = r.blows; hit += h; lost += r.lost; met += r.charges; const on = new Set<number>(); for (let i = 1; i < b.kind.length; i++) if (b.kind[i] === 3 && b.ai[i] === AI.dash) { on.add(i); if (!was.has(i)) ran++; } was = on; if (h && at === o.secs) at = t / 60;
      if (Math.hypot(b.x[0] - x, b.y[0] - y) < 5.5 / 120) held++;
      if (t % 15 || t < 180 || !look(w).length) continue;
      const d = look(w), a = d.map((q) => Math.atan2(q.y - b.y[0], q.x - b.x[0])).sort((p, q) => p - q); looks++;
      gaps += Math.max(...a.map((v, q) => (q + 1 < a.length ? a[q + 1] : a[0] + 2 * Math.PI) - v)) / 2 / Math.PI;
      const v = Math.hypot(b.vx[0], b.vy[0]);
      let most = 0; for (const p of d) most = Math.max(most, d.filter((q) => Math.hypot(p.x - q.x, p.y - q.y) < 3.5).length); same += most / d.length;
      for (let i = 1; i < b.kind.length; i++) if (b.kind[i] === 3 && b.hp[i] > 0) { const dx = b.x[i] - b.x[0], dy = b.y[i] - b.y[0], dd = Math.hypot(dx, dy), u = Math.hypot(b.vx[i], b.vy[i]); if (v > 3 && u > 3 && dx * b.vx[0] + dy * b.vy[0] > 0.5 * dd * v && b.vx[i] * b.vx[0] + b.vy[i] * b.vy[0] > 0.7 * u * v) lead += 1 / d.length; if (u < 1 && dd > 3) still += 1 / d.length; }
    }
    left.push(alone); blows.push(hit / o.secs * 10); cost.push(lost / o.secs * 10); runs.push(ran / o.secs * 10); struck.push(met / o.secs * 10); slow.push(held / o.secs / 60); open.push(gaps / Math.max(1, looks)); first.push(at); ahead.push(lead / Math.max(1, looks)); lump.push(same / Math.max(1, looks)); idle.push(still / Math.max(1, looks));
  }
  console.log(`${String(n).padStart(3)} ${round ? 'all round' : 'one side '}  blows in 10 s ${mean(blows).toFixed(1).padStart(5)}  health ${mean(cost).toFixed(0).padStart(3)}  charges ${mean(runs).toFixed(1).padStart(4)}, struck ${mean(struck).toFixed(1).padStart(4)}${o.blast ? `  small ones gone ${mean(left).toFixed(0).padStart(2)} s` : ''}  first ${mean(first).toFixed(1).padStart(4)} s  held ${(mean(slow) * 100).toFixed(0).padStart(2)} %  widest gap ${(mean(open) * 360).toFixed(0).padStart(3)} deg  ahead ${(mean(ahead) * 100).toFixed(0).padStart(2)} %  one blast ${(mean(lump) * 100).toFixed(0).padStart(2)} %  idle ${(mean(idle) * 100).toFixed(0).padStart(2)} %`);
}
