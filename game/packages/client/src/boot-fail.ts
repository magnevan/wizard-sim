/**
 * A load that failed (mostly one file that didn't come through: a dropped connection, a busy host): the page reloads
 * itself once, and if that fails too it says so over the loading screen, with a button to try again. A reload and not
 * a second import(): a browser may remember a module that failed for as long as the page lives.
 * Imports nothing, so entry.ts can use it when everything else failed to arrive. why: code/2026-12-26-reload-on-failed-load
 */

/** Set in this tab once the page has reloaded itself, so a load that keeps failing stops at the message. */
const TRIED = 'wizard-sim-reloaded';
/** The message is up this long before the reload, which also gives the network a moment (ms). */
export const RELOAD_AFTER = 2000;

/** The first load got all the way: the next failure reloads by itself again. */
export function loaded(): void {
  try { sessionStorage.removeItem(TRIED); } catch { /* no storage */ }
}

/** Whether this failure may reload by itself. Without storage it can't tell a second time from a first, so no. */
function firstTry(): boolean {
  try {
    if (sessionStorage.getItem(TRIED)) return false;
    sessionStorage.setItem(TRIED, '1');
    return true;
  } catch { return false; }
}

const CSS = `
.bf { position: fixed; inset: 0; z-index: 60; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px;
  background: #1a1726; color: #cfc9e6; font: 14px/1.5 ui-monospace, Consolas, monospace; text-align: center; padding: 20px; box-sizing: border-box; }
.bf b { font-weight: normal; font-size: 22px; color: #ffd860; }
.bf p { margin: 0; max-width: 640px; }
.bf small { max-width: 640px; color: #8a8498; overflow-wrap: anywhere; user-select: text; }
.bf button { font: inherit; color: #ffd860; background: #2a2540; border: 1px solid #ffd860; padding: 6px 18px; cursor: pointer; }
`;

let shown = false;

/** The message is up: offline, the world stands still under it (main3d.ts). */
export const failureUp = (): boolean => shown;

/**
 * Cover the page with what went wrong. The first load reloads by itself, once a tab (never a script's ?shot or ?bench
 * page). `midGame` (a room switch): no reload of its own, as that ends the player's run, and the message can be closed.
 * window.__error tells the scripts (game/scripts) a first load failed.
 */
export function loadFailed(err: unknown, midGame = false): void {
  console.error('load failed', err);
  if (!midGame) (window as unknown as { __error: string }).__error = String(err);
  if (shown) return;
  shown = true;
  const again = !midGame && !/[?&](shot|bench)=/.test(location.search) && firstTry();
  const css = document.createElement('style'), el = document.createElement('div');
  css.textContent = CSS;
  el.className = 'bf';
  el.setAttribute('role', 'alert');
  const add = (tag: string, text: string): HTMLElement => {
    const e = document.createElement(tag);
    e.textContent = text;
    el.append(e);
    return e;
  };
  if (again) {
    add('b', 'A file didn\'t come through');
    add('p', 'Trying again…');
    setTimeout(() => location.reload(), RELOAD_AFTER);
  } else {
    add('b', midGame ? 'This place didn\'t load' : 'The game didn\'t finish loading');
    add('p', 'Usually a file didn\'t come through. Check the connection to the game, then try again.');
    add('button', midGame ? 'Reload the game' : 'Try again').addEventListener('click', () => location.reload());
    if (midGame) add('button', 'Close').addEventListener('click', () => { el.remove(); css.remove(); shown = false; });
    add('small', String(err));
  }
  document.head.append(css);
  document.body.append(el);
}
