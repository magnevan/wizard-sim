/**
 * Long work split into slices, so the page answers between them. A step generator does its work in pieces and yields
 * between them; `runSliced` runs it for `budget` ms at a time, then gives the event loop a turn (input, the loading
 * screen's frame) before going on. Chrome offers to kill a page whose one task runs past its hang timeout while the
 * player clicks or presses keys, which a scene build of several seconds did. `runAll` runs the same steps at once.
 * why: code/2026-12-21-sliced-scene-build
 */

/** A task of its own for what's waiting: a message, not a timer (timers are clamped and throttled in a hidden tab). */
export const nextTask = (): Promise<void> => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });

/** What a step says it is about to do, for the loading screen: `done` of `total` `unit`s, and in words. */
export interface Step { done?: number; total?: number; unit?: string; text?: string }

/** Run the steps to the end at once (the editor and labs, which build in one go). */
export function runAll<T>(steps: Generator<Step | void, T>): T {
  for (;;) { const r = steps.next(); if (r.done) return r.value; }
}

/** Run the steps, `budget` ms at a time, a task for each slice; `says` hears what each step is about to do. */
export async function runSliced<T>(steps: Generator<Step | void, T>, says?: (s: Step) => void, budget = 40): Promise<T> {
  let t0 = performance.now();
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
    if (r.value) says?.(r.value);
    if (performance.now() - t0 >= budget) { await nextTask(); t0 = performance.now(); }
  }
}

/**
 * Once the page has drawn a frame, so what was just written on the loading screen is up before a long step holds the
 * page. In a hidden tab nothing is drawn: a task is enough. (The timer is for a page that draws no frames.)
 */
export function painted(): Promise<void> {
  if (document.visibilityState === 'hidden') return nextTask();
  return new Promise((ok) => {
    const late = setTimeout(ok, 250);
    requestAnimationFrame(() => { clearTimeout(late); void nextTask().then(ok); });
  });
}
