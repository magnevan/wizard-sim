/** How a runner who looks for room fares against the chase: `node tools/chase/try.mjs`. One line a case. */
import { HUNT, FAN, field, flee, look, ready, tick } from './chase';

const o = JSON.parse(process.argv[2]) as { rules: Record<string, number>; secs: number; n: number; ground: string };
for (const [k, v] of Object.entries(o.rules)) { const [t, f] = k.split('.'); (({ HUNT, FAN }) as unknown as Record<string, Record<string, number>>)[t][f] = v; }
await ready;
const mean = (a: number[]): number => a.reduce((p, q) => p + q, 0) / a.length;
for (const [n, round] of [[16, false], [40, false], [16, true]] as const) {
  const blows: number[] = [], slow: number[] = [], open: number[] = [], first: number[] = [], ahead: number[] = [], lump: number[] = [], idle: number[] = [];
  for (let seed = 1; seed <= o.n; seed++) {
    const w = field(seed, n, round, o.ground), b = w.bodies; let hit = 0, held = 0, go: [number, number] = [0, 0], at = o.secs, gaps = 0, looks = 0, lead = 0, same = 0, still = 0;
    for (let t = 0; t < o.secs * 60; t++) {
      if (t % 9 === 0) go = flee(w);
      const x = b.x[0], y = b.y[0], h = tick(w, go[0], go[1]); hit += h; if (h && at === o.secs) at = t / 60;
      if (Math.hypot(b.x[0] - x, b.y[0] - y) < 5.5 / 120) held++;
      if (t % 15 || t < 180) continue;
      const d = look(w), a = d.map((q) => Math.atan2(q.y - b.y[0], q.x - b.x[0])).sort((p, q) => p - q); looks++;
      gaps += Math.max(...a.map((v, q) => (q + 1 < a.length ? a[q + 1] : a[0] + 2 * Math.PI) - v)) / 2 / Math.PI;
      const v = Math.hypot(b.vx[0], b.vy[0]);
      let most = 0; for (const p of d) most = Math.max(most, d.filter((q) => Math.hypot(p.x - q.x, p.y - q.y) < 3.5).length); same += most / d.length;
      for (let i = 1; i < b.kind.length; i++) if (b.kind[i] === 3 && b.hp[i] > 0) { const dx = b.x[i] - b.x[0], dy = b.y[i] - b.y[0], dd = Math.hypot(dx, dy), u = Math.hypot(b.vx[i], b.vy[i]); if (v > 3 && u > 3 && dx * b.vx[0] + dy * b.vy[0] > 0.5 * dd * v && b.vx[i] * b.vx[0] + b.vy[i] * b.vy[0] > 0.7 * u * v) lead += 1 / d.length; if (u < 1 && dd > 3) still += 1 / d.length; }
    }
    blows.push(hit / o.secs * 10); slow.push(held / o.secs / 60); open.push(gaps / looks); first.push(at); ahead.push(lead / looks); lump.push(same / looks); idle.push(still / looks);
  }
  console.log(`${String(n).padStart(3)} ${round ? 'all round' : 'one side '}  blows in 10 s ${mean(blows).toFixed(1).padStart(5)}  first ${mean(first).toFixed(1).padStart(4)} s  held ${(mean(slow) * 100).toFixed(0).padStart(2)} %  widest gap ${(mean(open) * 360).toFixed(0).padStart(3)} deg  ahead ${(mean(ahead) * 100).toFixed(0).padStart(2)} %  one blast ${(mean(lump) * 100).toFixed(0).padStart(2)} %  idle ${(mean(idle) * 100).toFixed(0).padStart(2)} %`);
}
