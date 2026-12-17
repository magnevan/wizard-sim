/**
 * The F7 panel's "Measure cost": what a category or a pass costs at the spot you stand in, by taking it away
 * (cost-switches.ts) and putting it back, 30 frames each, for 12 runs (about 6 s at 60 fps). The runs go
 * on, off, off, on, on, off, ... (each pair of runs is compared, and the order flips between pairs), so a slow drift
 * (heat, another tab) cancels out. The first frames of each run are dropped (a shader compiled, a target remade), and
 * one of them counts the draws (census.ts DrawCount; its listening costs a little, so not in a timed frame).
 * why: code/2026-12-17-profiler-cost-switches
 */
import type { Category, DrawCategory, DrawCount, DrawRow } from './census';
import type { CostSwitches, Pass } from './cost-switches';
import type { FrameRec } from './profiler';

export type CostTarget = { cat: Category } | { pass: Pass };
/** A target's key in the panel and its results. */
export const targetKey = (t: CostTarget): string => ('cat' in t ? `cat:${t.cat}` : `pass:${t.pass}`);

/** One mean and its spread: `pm` is two standard errors of the per-pair differences (about 95% sure within). */
export interface Diff { mean: number; pm: number }
export interface CostResult {
  /** What having it on costs: on minus off. CPU: the frame's work (ms); GPU: the timed passes' sum (null: no timer queries). */
  cpu: Diff; gpu: Diff | null;
  calls: number; tris: number;
  frames: number;
}

export const RUN_FRAMES = 30;
export const RUNS = 12;
/** Frames dropped at the start of each run; the last of them counts the draws. */
export const SKIP = 8;
/** Whether the thing is on in run k: on, off, off, on, on, off, off, on, ... */
export const onInRun = (k: number): boolean => ((k + 1) >> 1) % 2 === 0;

/** Mean and two standard errors of `xs` (one value: no spread known, so pm is Infinity). */
export function meanPm(xs: readonly number[]): Diff {
  const n = xs.length;
  if (!n) return { mean: NaN, pm: NaN };
  const mean = xs.reduce((s, x) => s + x, 0) / n;
  if (n < 2) return { mean, pm: Infinity };
  const v = xs.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1);
  return { mean, pm: 2 * Math.sqrt(v / n) };
}

/** The mean (NaN of none). */
const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : NaN);

/** The result, from each run's frames' CPU and GPU ms (GPU NaN where unknown) and its draws. Runs pair 0-1, 2-3, ... */
export function costOf(runs: readonly { on: boolean; cpu: number[]; gpu: number[]; calls: number; tris: number }[]): CostResult {
  const dc: number[] = [], dg: number[] = [], calls: number[] = [], tris: number[] = [];
  let frames = 0;
  for (let k = 0; k + 1 < runs.length; k += 2) {
    const a = runs[k], b = runs[k + 1], on = a.on ? a : b, off = a.on ? b : a;
    dc.push(mean(on.cpu) - mean(off.cpu));
    const g = mean(on.gpu.filter((x) => !Number.isNaN(x))) - mean(off.gpu.filter((x) => !Number.isNaN(x)));
    if (!Number.isNaN(g)) dg.push(g);
    calls.push(on.calls - off.calls); tris.push(on.tris - off.tris);
    frames += a.cpu.length + b.cpu.length;
  }
  return { cpu: meanPm(dc), gpu: dg.length ? meanPm(dg) : null, calls: Math.round(mean(calls)), tris: Math.round(mean(tris)), frames };
}

/** The draws' sum over every category. */
const drawSum = (d: Record<DrawCategory, DrawRow>) => Object.values(d).reduce((s, r) => ({ calls: s.calls + r.calls, tris: s.tris + r.tris }), { calls: 0, tris: 0 });

/** What a measurement needs of the game: the switches, the draws counter and the profiler's frames. */
export interface MeasureHost {
  switches: CostSwitches;
  draws: DrawCount;
  /** The last frame closed (null: none). */
  lastFrame(): FrameRec | null;
  /** The frame with this sequence number, while kept. */
  frame(seq: number): FrameRec | undefined;
}

/**
 * One measurement in progress, stepped once a drawn frame (after the profiler closed it) by `step`, which says when it
 * is done. The switch is left as it was found.
 */
export class CostRun {
  private k = 0;
  private n = 0;
  private seqs: number[][] = Array.from({ length: RUNS }, () => []);
  private draws: { calls: number; tris: number }[] = [];
  private was: boolean;
  private settle = 0;
  result: CostResult | null = null;
  /** Why it stopped short, if it did. */
  failed: string | null = null;

  constructor(readonly target: CostTarget, private host: MeasureHost) {
    this.was = this.isOn();
    host.switches.hold = false;
    this.set(onInRun(0));
  }

  /** Runs done, of RUNS. */
  get progress(): number { return this.k; }
  get done(): boolean { return !!this.result || !!this.failed; }

  /** Once a drawn frame. True when done. */
  step(): boolean {
    if (this.done) return true;
    if (this.k >= RUNS) return this.finish();
    const f = this.host.lastFrame();
    if (!f) { this.stop('the profile was cleared, or the profiler is off'); return true; }
    const d = this.host.draws;
    if (this.n === SKIP - 2) { if (!d.counting) d.start(); }
    else if (this.n === SKIP - 1) { this.draws[this.k] = d.counting ? drawSum(d.stop()) : { calls: NaN, tris: NaN }; }
    else if (this.n >= SKIP) this.seqs[this.k].push(f.seq);
    // the hide plan may be redone in a dropped frame (things added since), never in a timed one
    this.host.switches.hold = ++this.n >= SKIP;
    if (this.n < RUN_FRAMES) return false;
    this.host.switches.hold = false;
    this.n = 0;
    if (++this.k < RUNS) this.set(onInRun(this.k));
    else this.set(this.was);
    return false;
  }

  /** Stop now, the switch put back. */
  stop(why: string): void {
    if (this.done) return;
    if (this.host.draws.counting && this.n === SKIP - 1) this.host.draws.stop();
    this.set(this.was);
    this.host.switches.hold = false;
    this.failed = why;
  }

  /** After the last run: wait a few frames for the GPU timings, then sum up. */
  private finish(): boolean {
    if (++this.settle < 8) return false;
    this.host.switches.hold = false;
    const runs = this.seqs.map((seqs, k) => {
      const fr = seqs.map((s) => this.host.frame(s)).filter((f): f is FrameRec => !!f);
      return {
        on: onInRun(k), cpu: fr.map((f) => f.cpu), calls: this.draws[k]?.calls ?? NaN, tris: this.draws[k]?.tris ?? NaN,
        gpu: fr.map((f) => { let s = 0, any = false; for (const v of f.gpu) if (!Number.isNaN(v)) { s += v; any = true; } return any ? s : NaN; }),
      };
    });
    if (runs.some((r) => r.cpu.length < (RUN_FRAMES - SKIP) / 2)) { this.failed = 'frames were lost (the profile was cleared?)'; return true; }
    this.result = costOf(runs);
    return true;
  }

  private isOn(): boolean {
    const s = this.host.switches, t = this.target;
    return 'cat' in t ? !s.isHidden(t.cat) : !s.isOff(t.pass);
  }

  private set(on: boolean): void {
    const s = this.host.switches, t = this.target;
    if ('cat' in t) s.hide(t.cat, !on); else s.setOff(t.pass, !on);
  }
}
