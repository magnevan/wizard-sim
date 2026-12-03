/**
 * What a run of profiled frames says (profiler.ts's dump): the frame time's spread, each scope's share (inclusive and
 * self), the GPU passes, the counters, and the spikes, each with the scopes that grew in it and a guess at why
 * (shaders compiled, a garbage collection, sim catch-up). The F7 panel, the bench run and its report all read this.
 */
import type { ProfileDump } from './profiler';

export interface Spread { mean: number; p50: number; p95: number; p99: number; max: number }
export interface ScopeStat extends Spread { path: string; name: string; depth: number; parent: number; self: number; selfP95: number; share: number }
export interface Spike { frame: number; tick: number; cpu: number; wall: number; gpu: number; over: { path: string; ms: number; usual: number }[]; hints: string[] }
export interface ProfileSummary {
  frames: number;
  /** The page's work per frame (ms). In a bench run this includes waiting for the GPU ('gpu wait'). */
  cpu: Spread;
  /** ms between frame starts (live play only: a bench run draws back to back). */
  wall: Spread | null;
  /** Frames whose work took longer than one (16.7 ms) and two (33.3 ms) frames at 60 fps. */
  over16: number;
  over33: number;
  /** Sum of the GPU passes per frame (null without timer queries). */
  gpu: Spread | null;
  scopes: ScopeStat[];
  gpuPasses: (Spread & { name: string })[];
  counters: (Spread & { name: string })[];
  spikes: Spike[];
}

const BUDGET = 1000 / 60;

export function spread(xs: ArrayLike<number>): Spread {
  const a = Array.from(xs).filter((v) => v !== null && Number.isFinite(v)).sort((x, y) => x - y);
  if (!a.length) return { mean: NaN, p50: NaN, p95: NaN, p99: NaN, max: NaN };
  const at = (p: number) => a[Math.min(a.length - 1, Math.floor(p * a.length))];
  return { mean: a.reduce((s, v) => s + v, 0) / a.length, p50: at(0.5), p95: at(0.95), p99: at(0.99), max: a[a.length - 1] };
}

/** Each scope's self time per frame (its time less its children's), [scope][frame]. */
export function selfTimes(d: ProfileDump): number[][] {
  const self = d.frames.ms.map((col) => col.map((v) => v ?? 0));
  for (const s of d.scopes) if (s.parent >= 0) {
    const mine = d.frames.ms[s.id], up = self[s.parent];
    for (let f = 0; f < up.length; f++) up[f] -= mine[f] ?? 0;
  }
  return self;
}

export function summarize(d: ProfileDump, maxSpikes = 12): ProfileSummary {
  const F = d.frames, n = F.cpu.length;
  const self = selfTimes(d);
  const cpu = spread(F.cpu);
  const wall = F.wall.some((v) => v !== null && Number.isFinite(v)) ? spread(F.wall) : null;
  const gpuSum = d.gpuTimer && d.gpuPasses.length ? F.cpu.map((_, f) => {
    let s = 0, any = false;
    for (const col of F.gpu) if (col[f] !== null && Number.isFinite(col[f])) { s += col[f]; any = true; }
    return any ? s : NaN;
  }) : null;
  const scopes: ScopeStat[] = d.scopes.map((s) => {
    const inc = spread(F.ms[s.id]), sf = spread(self[s.id]);
    return { ...inc, path: s.path, name: s.name, depth: s.depth, parent: s.parent, self: sf.mean, selfP95: sf.p95, share: cpu.mean ? sf.mean / cpu.mean : 0 };
  });
  const usual = self.map((col) => spread(col).p50);
  const ci = (name: string) => d.counters.indexOf(name);
  const prog = ci('programs'), heap = ci('heap MB'), steps = ci('sim steps');
  // a spike: well over the run's usual frame, and over the budget
  const limit = Math.max(cpu.p50 * 1.5, cpu.p50 + 4, BUDGET);
  const spikes: Spike[] = [];
  for (let f = 0; f < n; f++) {
    if (!(F.cpu[f] > limit)) continue;
    const over = d.scopes.map((s) => ({ path: s.path, ms: self[s.id][f], usual: usual[s.id] }))
      .filter((o) => o.ms - o.usual > 0.5).sort((a, b) => (b.ms - b.usual) - (a.ms - a.usual)).slice(0, 4);
    const hints: string[] = [];
    if (prog >= 0 && f > 0 && F.n[prog][f] > F.n[prog][f - 1]) hints.push(`${F.n[prog][f] - F.n[prog][f - 1]} shader program(s) compiled`);
    if (heap >= 0 && f > 0 && F.n[heap][f - 1] - F.n[heap][f] > 2) hints.push(`heap fell ${(F.n[heap][f - 1] - F.n[heap][f]).toFixed(0)} MB (a garbage collection)`);
    if (steps >= 0 && F.n[steps][f] > 1) hints.push(`${F.n[steps][f]} sim steps in one frame (catching up)`);
    // many unrelated parts all many times slower at once: the whole page waited (another program, memory pressure, the driver)
    const stalled = over.filter((o) => o.ms > 10 * Math.max(0.5, o.usual) && o.ms > 30).length;
    if (stalled >= 3) hints.push(`${stalled} unrelated parts all 10x slower at once: the page or machine stalled (another program, memory pressure), likely not this code`);
    if (!over.length && !hints.length) hints.push('no scope grew: work outside the marks (GC, browser, driver)');
    spikes.push({ frame: f, tick: F.tick[f], cpu: F.cpu[f], wall: F.wall[f], gpu: gpuSum ? gpuSum[f] : NaN, over, hints });
  }
  spikes.sort((a, b) => b.cpu - a.cpu);
  return {
    frames: n, cpu, wall,
    over16: F.cpu.filter((v) => v > BUDGET).length, over33: F.cpu.filter((v) => v > 2 * BUDGET).length,
    gpu: gpuSum ? spread(gpuSum) : null,
    scopes,
    gpuPasses: d.gpuPasses.map((name, i) => ({ name, ...spread(F.gpu[i]) })),
    counters: d.counters.map((name, i) => ({ name, ...spread(F.n[i]) })),
    spikes: spikes.slice(0, maxSpikes),
  };
}

/** The summary as plain text (the bench script prints it; the panel's Copy button copies it). */
export function summaryText(s: ProfileSummary, title = ''): string {
  const f = (v: number, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '-');
  const sp = (x: Spread) => `mean ${f(x.mean)}  p50 ${f(x.p50)}  p95 ${f(x.p95)}  p99 ${f(x.p99)}  max ${f(x.max)}`;
  const out: string[] = [];
  if (title) out.push(title);
  out.push(`${s.frames} frames. Frame work (ms): ${sp(s.cpu)}`);
  out.push(`over 16.7 ms: ${s.over16} (${f((100 * s.over16) / Math.max(1, s.frames), 1)}%), over 33.3 ms: ${s.over33}`);
  if (s.wall) out.push(`between frames (ms): ${sp(s.wall)}`);
  if (s.gpu) out.push(`GPU passes (ms): ${sp(s.gpu)}`);
  out.push('', 'scope                                   self   self p95   incl   incl p95    max  share');
  const order = [...s.scopes].sort((a, b) => b.self - a.self).filter((x) => x.self >= 0.005 || x.max >= 0.5);
  for (const x of order.slice(0, 40)) {
    out.push(`${x.path.slice(0, 38).padEnd(38)} ${f(x.self).padStart(6)} ${f(x.selfP95).padStart(9)} ${f(x.mean).padStart(7)} ${f(x.p95).padStart(9)} ${f(x.max).padStart(7)} ${f(x.share * 100, 1).padStart(5)}%`);
  }
  if (s.gpuPasses.length) {
    out.push('', 'GPU pass                 mean    p95    max');
    for (const g of s.gpuPasses) out.push(`${g.name.padEnd(22)} ${f(g.mean).padStart(6)} ${f(g.p95).padStart(6)} ${f(g.max).padStart(6)}`);
  }
  if (s.counters.length) {
    out.push('', 'counter                  mean      max');
    for (const c of s.counters) out.push(`${c.name.padEnd(22)} ${f(c.mean, 1).padStart(8)} ${f(c.max, 1).padStart(8)}`);
  }
  if (s.spikes.length) {
    out.push('', 'worst frames');
    for (const k of s.spikes) {
      const grew = k.over.map((o) => `${o.path} ${f(o.ms, 1)} (usually ${f(o.usual, 1)})`).join(', ');
      out.push(`  tick ${k.tick}: ${f(k.cpu, 1)} ms${Number.isFinite(k.gpu) ? `, GPU ${f(k.gpu, 1)}` : ''}. ${grew}${grew && k.hints.length ? '; ' : ''}${k.hints.join('; ')}`);
    }
  }
  return out.join('\n');
}

/** Two runs' summaries side by side: per scope, how much self time moved (b minus a). */
export function compareText(a: ProfileSummary, b: ProfileSummary, la = 'a', lb = 'b'): string {
  const f = (v: number, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '-');
  const sign = (v: number) => (Number.isFinite(v) ? (v > 0 ? '+' : '') + v.toFixed(2) : '-');
  const out = [`${la} -> ${lb}`];
  const row = (k: string, x: Spread, y: Spread) => out.push(`${k.padEnd(14)} mean ${f(x.mean)} -> ${f(y.mean)} (${sign(y.mean - x.mean)})   p95 ${f(x.p95)} -> ${f(y.p95)} (${sign(y.p95 - x.p95)})   max ${f(x.max)} -> ${f(y.max)}`);
  row('frame work', a.cpu, b.cpu);
  if (a.gpu && b.gpu) row('GPU passes', a.gpu, b.gpu);
  out.push(`over 16.7 ms   ${a.over16} -> ${b.over16}`, '', 'scope (self ms)                          a        b    delta   p95 delta');
  const paths = [...new Set([...a.scopes, ...b.scopes].map((s) => s.path))];
  const get = (s: ProfileSummary, p: string) => s.scopes.find((x) => x.path === p);
  const rows = paths.map((p) => ({ p, x: get(a, p), y: get(b, p) })).map((r) => ({ ...r, d: (r.y?.self ?? 0) - (r.x?.self ?? 0) }))
    .filter((r) => Math.abs(r.d) >= 0.01).sort((p, q) => Math.abs(q.d) - Math.abs(p.d));
  for (const r of rows.slice(0, 30)) out.push(`${r.p.slice(0, 36).padEnd(36)} ${f(r.x?.self ?? NaN).padStart(7)} ${f(r.y?.self ?? NaN).padStart(8)} ${sign(r.d).padStart(8)} ${sign((r.y?.selfP95 ?? 0) - (r.x?.selfP95 ?? 0)).padStart(10)}`);
  return out.join('\n');
}
