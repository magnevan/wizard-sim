/**
 * How F7 › Census shows what was measured (profile-panel.ts): the words and the bar that say how far a measurement has come, and each
 * thing's cost as two bars on one scale, dearest first. Text and HTML only, so tests can hold it.
 */
import { RUNS, type CostResult, type Diff } from './cost-measure';

/** One press of Measure or Measure all. */
export interface Batch { total: number; done: number; /** Of those done, how many gave no result. */ failed: number; /** Runs done of the one going on. */ runs: number; /** Its name. */ label: string; /** Seconds since the press. */ secs: number; ended: null | 'done' | 'stopped' }

/** Seconds one target takes at 60 fps, until the first runs tell better. */
const USUAL = 6;
const spell = (s: number): string => (s < 55 ? `${Math.max(5, Math.round(s / 5) * 5)} s` : `${Math.floor(Math.round(s / 10) / 6)} min${Math.round(s / 10) % 6 ? ` ${(Math.round(s / 10) % 6) * 10} s` : ''}`);

/** How far it has come, 0 to 1, and in words. */
export function batchState(b: Batch): { part: number; text: string } {
  if (b.ended === 'done' && b.failed) return { part: 1, text: `Ended: ${b.total - b.failed} of ${b.total} measured. Hover "not measured" to see why.` };
  if (b.ended === 'done') return { part: 1, text: b.total > 1 ? `Done: all ${b.total} are measured, dearest first.` : `Done: ${b.label} is measured.` };
  const got = b.done + b.runs / RUNS, part = got / b.total;
  if (b.ended) return { part, text: b.total > 1 ? `Stopped: ${b.done - b.failed} of ${b.total} were measured.` : `Stopped before ${b.label} was measured.` };
  // (a guess from one run is no better than the usual)
  const each = b.done * RUNS + b.runs >= 3 ? b.secs / got : USUAL;
  return { part, text: `Measuring ${b.total > 1 ? `${b.done + 1} of ${b.total}: ` : ''}${b.label}. About ${spell((b.total - got) * each)} left. Stand still.` };
}

/** Whether a cost is clear of its own doubt. */
export const clear = (d: Diff): boolean => d.mean > d.pm;
/** What a cost is sorted by: the dearer of the processor's and the card's, if clear. */
export const weightOf = (r: CostResult): number => Math.max(clear(r.cpu) ? r.cpu.mean : 0, r.gpu && clear(r.gpu) ? r.gpu.mean : 0);

/** The keys, measured ones first and the dearest of them on top; the others as they came. */
export function dearestFirst<T>(keys: readonly T[], result: (k: T) => CostResult | null): T[] {
  const rank = (k: T) => { const r = result(k); return r ? weightOf(r) : -1; };
  return [...keys].sort((a, b) => rank(b) - rank(a));
}

/** ms at the bars' right end: the dearest of them all with its doubt, and never so little that noise fills it. What isn't clear of its doubt has no say. */
export function scaleOf(results: readonly CostResult[]): number {
  return Math.max(1, ...results.flatMap((r) => [r.cpu, ...(r.gpu ? [r.gpu] : [])]).filter((d) => clear(d) && Number.isFinite(d.pm)).map((d) => d.mean + d.pm));
}

/** One cost as a bar: solid as far as it is sure, faint as far as it may be, and its ms beside it. */
function bar(d: Diff | null, scale: number, side: 'cpu' | 'gpu'): string {
  if (!d || !Number.isFinite(d.mean)) return `<div class="cost-bar"><b></b><span>${side === 'gpu' ? 'no clock' : '-'}</span></div>`;
  const at = (ms: number) => Math.max(0, Math.min(100, (100 * ms) / scale)), pm = Number.isFinite(d.pm) ? d.pm : 0, sure = at(d.mean - pm), may = at(d.mean + pm);
  if (d.mean < -d.pm) return `<div class="cost-bar"><b></b><span title="without it the frame takes longer: it hides something dearer">saves ${(-d.mean).toFixed(1)}</span></div>`;
  return `<div class="cost-bar"><b><i class="${side} may" style="width:${may.toFixed(1)}%"></i><i class="${side}" style="width:${sure.toFixed(1)}%"></i></b><span>${clear(d) ? d.mean.toFixed(2) : 'about 0'}</span></div>`;
}
/** A measured thing under its name: the processor's bar and the graphics card's, or a word when neither is clear of nothing. */
export const bars = (r: CostResult, scale: number): string => (weightOf(r) || [r.cpu, r.gpu].some((d) => d && d.mean < -d.pm) ? bar(r.cpu, scale, 'cpu') + bar(r.gpu, scale, 'gpu') : '<div class="cost-none">about 0</div>');

/** A number's cell, the more orange the larger its share of the column's largest. */
export const shareCell = (text: string, v: number, most: number): string => `<td style="background:rgba(231,102,36,${(most > 0 ? 0.6 * Math.max(0, Math.min(1, v / most)) : 0).toFixed(2)})">${text}</td>`;

export const COST_CSS = `
.cost-state { margin: 4px 0 6px; } .cost-state .track { height: 8px; background: #ffffff1c; border-radius: 4px; overflow: hidden; margin-bottom: 4px; }
.cost-state .track i { display: block; height: 100%; background: #e7b524; } .cost-state.done .track i { background: #3fae6a; } .cost-state.stopped .track i { background: #8a8494; }
.cost-bar { display: flex; align-items: center; gap: 6px; height: 11px; } .cost-bar b { position: relative; flex: 1; height: 7px; background: #ffffff12; border-radius: 2px; overflow: hidden; }
.cost-bar i { position: absolute; left: 0; top: 0; bottom: 0; } .cost-bar i.may { opacity: 0.4; } .cost-bar .cpu { background: #338ced; } .cost-bar .gpu { background: #e76624; }
.cost-bar span { width: 52px; text-align: left; font-size: 10px; line-height: 11px; white-space: nowrap; }
.tune-tab.census td.cost-cell { width: 100%; white-space: normal; padding-bottom: 4px; } .cost-none { font-size: 10px; opacity: 0.6; }
.tune-tab.census.frame { font-size: 10px; } .tune-tab.census.frame td:first-child { max-width: 76px; } .tune-tab.census.frame td { color: #e8e4f0; padding-right: 2px; }
.cost-key { font-size: 11px; margin-bottom: 4px; } .cost-key i { display: inline-block; width: 10px; height: 8px; border-radius: 2px; margin: 0 4px 0 10px; } .cost-key i:first-child { margin-left: 0; }
`;
