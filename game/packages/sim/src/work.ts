/**
 * Work counters: how much a pass touched (cells visited, triangles a ray tested), by name. The page drains them each
 * frame (F7 Census tab) and scripts/frame-cost.mjs holds them to budgets, so a pass that grows with the map shows as a
 * count whatever machine runs it. The sim only writes them and never reads them: they sit outside the world's state
 * and can't touch determinism. A pass adds its total once, never per item inside its inner loop.
 * why: code/2026-12-21-perf-work-gate
 */
let counts: Record<string, number> = {};
let on = false;

/** Count from now on, or stop (off, workAdd does nothing): on while F7 profiles or frame-cost measures. */
export function workCount(yes: boolean): void { on = yes; }
/** Whether counting is on (the client's raycast hook skips its own test while it is off). */
export const workOn = (): boolean => on;

/** Add `n` to the counter `name`. */
export const workAdd = (name: string, n: number): void => { if (on) counts[name] = (counts[name] ?? 0) + n; };

/** The counters so far, cleared. */
export function workTake(): Record<string, number> {
  const out = counts;
  counts = {};
  return out;
}

let tag = 'other';
/** Name who the raycasts from now on are for (the client's raycast hook counts under it); returns the previous tag, to restore. */
export function rayTag(name: string): string { const prev = tag; tag = name; return prev; }
/** The tag raycasts are counted under now. */
export const rayTagNow = (): string => tag;
