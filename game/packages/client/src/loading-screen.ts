/**
 * The loading screen: covers the game while a room's scene and art load and its shaders compile (View3D.busy), so
 * neither the first frames nor the first casts hitch in view. Shown at once at boot; on a room change only once the
 * wait passes SHOW_AFTER, so a quick switch doesn't flash. It lists the load's stages (load-timing.ts): the ones done
 * with their times, the one under way with what it is on, then the files, the longest freeze and any time in a hidden
 * tab, all of which Copy puts on the clipboard. The clocks and the bar's motion are CSS transforms, which the browser
 * can move without the page's script, so they run on through a freeze. Between one land and the next (`travel`) it is only the dark
 * the party walked into, a line and a thin bar; what the load did can still be copied from the F4 panel. Colours are the Esc menu's (menu.ts COL).
 * why: code/2026-12-22-loading-detail
 */
import { STAGES, STAGE_TEXT, filesText, freezeText, loadReport, loadTiming, nowText, secs, type Stage } from './load-timing';
import { watchLoads } from './load-watch';

/** A room change shows the screen only once its load has taken this long (ms). */
const SHOW_AFTER = 150;
/** The fade out (ms). */
const FADE = 280;
/** Each stage's share of the bar: roughly its share of a load with Chrome's shader cache warm. */
const SHARE: Record<Stage, number> = { js: 5, setup: 4, fetch: 10, build: 20, batch: 6, bake: 3, start: 1, shaders: 32, ground: 4, settle: 6, rehearsal: 10 };
/** The stages only the page's first load has (or a room switch during it, for the ones still to come). */
const BOOT_ONLY: readonly Stage[] = ['js', 'setup', 'start', 'rehearsal'];

const CSS = `
.ld { position: fixed; inset: 0; z-index: 40; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 14px;
  background: #1a1726; color: #cfc9e6; font: 13px/1.5 ui-monospace, Consolas, monospace; transition: opacity ${FADE}ms ease-out; user-select: none; }
.ld > * { width: min(640px, 92vw); box-sizing: border-box; }
.ld-head { display: flex; justify-content: space-between; align-items: baseline; color: #ffd860; font-size: 22px; letter-spacing: 0.08em; }
.ld-head .ld-clock { font-size: 16px; letter-spacing: 0; }
.ld-bar { height: 12px; background: #0a0810; border: 2px solid #3c3552; overflow: hidden; }
.ld-bar div { height: 100%; background: #ffd860; transform: scaleX(0); transform-origin: left; transition: transform 1.2s ease-out; }
.ld-row { display: grid; grid-template-columns: 2ch minmax(0, 1fr) auto; column-gap: 8px; color: #8a8498; }
.ld-row b { font-weight: normal; }
.ld-row i { font-style: normal; grid-column: 2; font-size: 12px; min-height: 1.5em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ld-row.done { color: #cfc9e6; }
.ld-row.now { color: #ffd860; }
.ld-foot { min-height: 4.5em; font-size: 12px; color: #a9a3bd; }
.ld-foot .bad { color: #ff9a7a; }
.ld button { width: auto; align-self: center; font: inherit; color: #cfc9e6; background: #2a2540; border: 1px solid #3c3552; padding: 4px 12px; cursor: pointer; }
.ld-clock { display: inline-flex; height: 1.5em; line-height: 1.5em; overflow: hidden; }
.ld-clock span { white-space: pre; height: max-content; animation: ld-roll linear infinite; }
/* (the dark of view3d/hud3d.ts, which it takes over from and gives way to) */
.ld.travel { background: #04040c; }
.ld.travel > :not(.ld-head):not(.ld-bar), .ld.travel .ld-head .ld-clock { display: none; }
.ld.travel .ld-head { justify-content: center; font-size: 16px; color: #a9a3bd; }
.ld.travel .ld-bar { width: min(220px, 60vw); height: 3px; border: 0; background: #1a1726; }
.ld.travel .ld-bar div { background: #8a8498; }
@keyframes ld-roll { to { transform: translateY(-100%); } }
`;

/** A running m:ss clock, `from` ms along: strips of digits rolled by CSS, so it needs nothing from the page's script. */
function clock(from: number): HTMLElement {
  const el = document.createElement('span');
  el.className = 'ld-clock';
  const wheel = (digits: number, every: number) => {
    const s = document.createElement('span');
    s.textContent = Array.from({ length: digits }, (_, i) => i).join('\n');
    s.style.animationDuration = `${digits * every}s`;
    s.style.animationTimingFunction = `steps(${digits})`;
    s.style.animationDelay = `${-from}ms`;
    return s;
  };
  el.append(wheel(10, 60), ':', wheel(6, 10), wheel(10, 1));
  return el;
}

interface Row { el: HTMLElement; mark: HTMLElement; time: HTMLElement; on: HTMLElement }

export class LoadingScreen {
  private el = document.createElement('div');
  private titleEl = document.createElement('span');
  private totalEl = document.createElement('span');
  private fill = document.createElement('div');
  private list = document.createElement('div');
  private foot = document.createElement('div');
  private copy = document.createElement('button');
  private rows = new Map<Stage, Row>();
  /** The load the rows are for, by its start, and the stage whose clock runs. */
  private rowsFor = -1;
  private running: Stage | null = null;
  /** How far the bar is (0..1): it never goes back within a load. */
  private at = 0;
  private shown = false;
  /** When the view became busy with nothing shown yet (a room change), else -1. */
  private busySince = -1;
  private hideTimer = 0;
  /** The lines above a copied load: the build, the browser, the graphics card (main3d.ts fills it in). */
  about: () => string[] = () => [navigator.userAgent];

  constructor(parent: HTMLElement = document.body) {
    const css = document.createElement('style');
    css.textContent = CSS;
    this.el.className = 'ld';
    const head = document.createElement('div'), bar = document.createElement('div');
    head.className = 'ld-head'; bar.className = 'ld-bar'; this.foot.className = 'ld-foot';
    head.append(this.titleEl, this.totalEl);
    bar.append(this.fill);
    this.copy.textContent = 'Copy details';
    this.copy.addEventListener('click', () => {
      void navigator.clipboard?.writeText(loadReport(this.about())).then(() => { this.copy.textContent = 'Copied'; }, () => { this.copy.textContent = 'Copy refused by the browser'; });
    });
    this.el.append(head, bar, this.list, this.foot, this.copy);
    this.el.setAttribute('role', 'status');
    this.el.setAttribute('aria-live', 'off');   // (its counts change many times a second)
    parent.append(css, this.el);
    watchLoads();
  }

  get visible(): boolean { return this.shown; }
  /** How far this load is, 0 to 1. */
  get done(): number { return this.shown ? this.at : 0; }

  /** Cover the game now, loading `title` (a room's name); `travel`: they are walking there from another land. */
  show(title: string, travel = false): void {
    clearTimeout(this.hideTimer);
    this.el.classList.toggle('travel', travel);
    this.titleEl.textContent = title;
    if (!this.shown) { this.shown = true; requestAnimationFrame(this.tick); }
    this.el.style.display = 'flex';
    this.el.style.opacity = '1';
    this.draw();
  }

  /** Fill the bar and fade out. */
  hide(): void {
    if (!this.shown) return;
    this.shown = false;
    this.fill.style.transform = 'scaleX(1)';
    this.el.style.opacity = '0';
    clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(() => { this.el.style.display = 'none'; }, FADE);
  }

  /** Once a frame of the game: follows the view's busy state (room changes). */
  frame(now: number, busy: boolean, title: () => string, travel = false): void {
    if (busy && !this.shown) {
      if (this.busySince < 0) this.busySince = now;
      else if (now - this.busySince >= SHOW_AFTER) this.show(title(), travel);
    } else if (!busy) {
      this.busySince = -1;
      if (this.shown) this.hide();
    }
  }

  /** Every frame drawn while it's up, the game's loop running or not: what the load has reported by now. */
  private tick = (): void => {
    if (!this.shown) return;
    this.draw();
    requestAnimationFrame(this.tick);
  };

  /** The open load as it stands. (A load that just ended leaves its last picture for the fade.) */
  private draw(): void {
    const o = loadTiming.open;
    if (!o) return;
    const { now } = o;
    if (this.rowsFor !== o.at) this.build(o.at, o.boot);
    if (!this.rows.has(now.stage)) this.makeRows(o.boot, now.stage);
    const k = STAGES.indexOf(now.stage);
    let sum = 0, before = 0;
    for (const [s, row] of this.rows) {
      const i = STAGES.indexOf(s), state = i < k ? 'done' : i === k ? 'now' : '';
      sum += SHARE[s];
      if (i < k) before += SHARE[s];
      row.el.className = `ld-row ${state}`;
      set(row.mark, state === 'done' ? '✓' : state === 'now' ? '▸' : '·');
      row.on.style.display = state === 'now' ? '' : 'none';
      if (state === 'now') set(row.on, nowText(now));
      else set(row.time, state === 'done' && o.stages[s] !== undefined ? secs(o.stages[s]) : '');
    }
    if (this.running !== now.stage) {
      this.running = now.stage;
      this.rows.get(now.stage)?.time.replaceChildren(clock(performance.now() - now.since));
    }
    const at = (before + (now.total ? now.done / now.total : 0) * SHARE[now.stage]) / sum;
    if (at > this.at) { this.at = Math.min(1, at); this.fill.style.transform = `scaleX(${this.at.toFixed(3)})`; }
    const [files, freeze, hidden] = this.foot.children;
    set(files, o.files ? filesText(o) : '');
    set(freeze, o.freezes.length ? `Longest freeze so far: ${freezeText(o.freezes[0])}` : 'No freeze so far');
    freeze.className = (o.freezes[0]?.ms ?? 0) >= 2000 ? 'bad' : '';
    set(hidden, o.hidden ? `This tab was hidden for ${secs(o.hidden)}, which slows the load` : '');
  }

  /** A new load: its rows, its clock and an empty bar. */
  private build(at: number, boot: boolean): void {
    this.rowsFor = at; this.running = null; this.at = 0;
    this.fill.style.transform = 'scaleX(0)';
    this.copy.textContent = 'Copy details';
    this.totalEl.replaceChildren(clock(performance.now() - at));
    this.foot.replaceChildren(...[0, 1, 2].map(() => document.createElement('div')));
    this.makeRows(boot);
  }

  /** The rows: the stages this load has, and `also`. */
  private makeRows(boot: boolean, also?: Stage): void {
    this.rows.clear();
    for (const s of STAGES) {
      if (!boot && s !== also && BOOT_ONLY.includes(s)) continue;
      const el = document.createElement('div'), mark = document.createElement('span'), name = document.createElement('b'), time = document.createElement('span'), on = document.createElement('i');
      name.textContent = STAGE_TEXT[s];
      el.append(mark, name, time, on);
      this.rows.set(s, { el, mark, time, on });
    }
    this.list.replaceChildren(...[...this.rows.values()].map((r) => r.el));
  }
}

const set = (el: Element, text: string): void => { if (el.textContent !== text) el.textContent = text; };

let screen: LoadingScreen | null = null;
/** The page's own: up from entry.ts, before the game's code has arrived. */
export function loadingScreen(): LoadingScreen { return (screen ??= new LoadingScreen()); }

/** Show it for the page's own load, unless the game's code came first and has it up already. */
export function openAtBoot(): void {
  if (screen) return;
  loadTiming.page();
  loadingScreen().show('Wizard Sim');
}
