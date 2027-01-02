/**
 * The warm-up's wait for shaders (FxStage.render, with `hold`): asks which programs are ready without stopping the
 * page, and waits for one the old way only when they stop reporting. why: code/2026-12-22-shader-wait
 */
import type { loadTiming } from '../../load-timing';
import { nextTask, painted } from '../../slices';

/** What three keeps of a compiled program, as far as the warm-up needs it (`program`: gone once three has deleted it). */
export interface Prog { type: string; program?: unknown; isReady(): boolean; getUniforms(): unknown; getAttributes?(): unknown }
/** Where a warm-up reports: the load that started it. */
type Told = Pick<ReturnType<typeof loadTiming.mine>, 'count' | 'note'>;

/** How long it rests after an answer with none ready (ms), and how many it asks about at once: each ask is a round trip to the GPU process. */
const ASK_EVERY_MS = 50, ASK_AT_ONCE = 8;
/**
 * With no program newly ready for this long (ms), the next one is waited for: an effect's (small to compile, and some
 * never report ready until used), or one of three's lit ones (a stone floor takes Direct3D 10 s or more).
 */
export const STALL_FX_MS = 2000, STALL_LIT_MS = 15_000;
/** Waiting for a program took less than this (ms): it was done and hadn't said so. */
const QUICK_MS = 100;
/** How many programs are asked for their inputs before the page gets a turn. */
const MEET_AT_ONCE = 16;

/** The browser's part of the wait, replaced in tests: time the page was shown, real time, a pause, a painted frame, a task of its own. */
interface Env { shown: () => number; now: () => number; sleep: (ms: number) => Promise<void>; painted: () => Promise<unknown>; nextTask: () => Promise<void> }
const browser = (): Env => ({ shown: shownClock(), now: () => performance.now(), sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)), painted, nextTask });

/**
 * Resolves once every program is ready, or `current` says a later warm-up has taken over. Asking a program for its
 * uniforms, instead of whether it is ready, waits for its link and for whatever is queued before it, which held the
 * page for up to 40 s; that is left for programs that stop reporting. Each such wait takes one off the list, so this
 * ends even on a lost context.
 */
export async function programsReady(all: readonly Prog[], o: { told: Told; names: ReadonlyMap<unknown, string>; current: () => boolean }, env: Env = browser()): Promise<void> {
  const { told, names, current } = o, isFx = (p: Prog) => p.type === 'ShaderMaterial';
  // the lit ones first: an effect waited for while they compile would wait for them all
  const lit = all.filter((p) => !isFx(p)), fx = all.filter(isFx), order = new Map(all.map((p, i) => [p, i]));
  // how long to go without news before waiting for one: none once such a wait was quick, as the rest are likely done too
  let litStall = STALL_LIT_MS, fxStall = STALL_FX_MS;
  let progress = env.shown(), waits = 0, longest = 0;
  while (current()) {
    const list = lit.length ? lit : fx, asked = list.splice(0, ASK_AT_ONCE);
    // (to the back of the list, so each turn asks others: eight slow ones mustn't hide the rest finishing)
    const unready = asked.filter((p) => (!('program' in p) || p.program) && !p.isReady());
    list.push(...unready);
    const news = unready.length < asked.length;
    if (news) progress = env.shown();
    const done = () => all.length - lit.length - fx.length;
    told.count(done(), all.length, 'shaders ready');
    if (!lit.length && !fx.length) break;
    if (!list.length) continue;
    if (news) { await env.nextTask(); continue; }   // (likely more are done: a return visit finds nearly all of them ready)
    if (env.shown() - progress < (list === lit ? litStall : fxStall)) { await env.sleep(ASK_EVERY_MS); continue; }
    const p = list.reduce((a, b) => (order.get(b)! < order.get(a)! ? b : a));   // the first made, so likely the first compiled
    // (its name is on the loading screen before the wait, which may hold the page for seconds)
    told.count(done(), all.length, 'shaders ready', `waiting for ${names.get(p) || p.type}; the page may stop until it is done`);
    await env.painted();
    if (!current()) return;
    const t0 = env.now();
    try { p.getUniforms(); } catch { /* a program that fails says so at its first draw */ }
    const took = env.now() - t0;
    waits++; longest = Math.max(longest, took);
    if (list === lit) litStall = took < QUICK_MS ? 0 : STALL_LIT_MS; else fxStall = took < QUICK_MS ? 0 : STALL_FX_MS;
    list.splice(list.indexOf(p), 1);
    progress = env.shown();
    await env.nextTask();
  }
  // three asks a program for its inputs when it is first drawn, and the answer waits for whatever the driver has in hand then: in play that is
  // the compile of whoever just came into view. Asked here, nothing is in hand. why: code/2027-01-02-programs-met-while-loading
  for (let i = 0; i < all.length && current(); i++) {
    const p = all[i];
    if (!('program' in p) || p.program) try { p.getUniforms(); p.getAttributes?.(); } catch { /* (the same) */ }
    if (i % MEET_AT_ONCE === MEET_AT_ONCE - 1) await env.nextTask();
  }
  if (current()) told.note('shaders', `${all.length} programs, ${waits} waited for${waits ? `, the longest ${Math.round(longest)} ms` : ''}`);
}

/**
 * A clock of the time the page has been shown (ms since it was made). Time in a hidden tab doesn't count, and a late
 * tick after one counts at most 250 ms: there the GPU hardly compiles and timers come once a second or rarer.
 */
function shownClock(): () => number {
  let shown = 0, at = performance.now();
  return () => {
    const t = performance.now();
    if (document.visibilityState !== 'hidden') shown += Math.min(t - at, 250);
    at = t;
    return shown;
  };
}
