/**
 * Long work split into slices, so the page answers between them. A step generator does its work in pieces and yields
 * between them; `runSliced` runs it for `budget` ms at a time, then gives the event loop a turn (input, the loading
 * screen's frame) before going on. Chrome offers to kill a page whose one task runs past its hang timeout while the
 * player clicks or presses keys, which a scene build of several seconds did. `runAll` runs the same steps at once.
 * why: code/2026-12-21-sliced-scene-build
 */

/** A task of its own for what's waiting: a message, not a timer (timers are clamped and throttled in a hidden tab). */
export const nextTask = (): Promise<void> => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });

/** Run the steps to the end at once (the editor and labs, which build in one go). */
export function runAll<T>(steps: Generator<void, T>): T {
  for (;;) { const r = steps.next(); if (r.done) return r.value; }
}

/** Run the steps, `budget` ms at a time, a task for each slice. */
export async function runSliced<T>(steps: Generator<void, T>, budget = 40): Promise<T> {
  let t0 = performance.now();
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
    if (performance.now() - t0 >= budget) { await nextTask(); t0 = performance.now(); }
  }
}
