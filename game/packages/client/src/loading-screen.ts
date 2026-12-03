/**
 * The loading screen: covers the game while a room's scene and art load and its shaders compile (View3D.busy), so
 * neither the first frames nor the first casts hitch in view. Shown at once at boot; on a room change only once the
 * wait passes SHOW_AFTER, so a quick switch doesn't flash. The bar follows the steps it's told and creeps between them.
 * Colours are the Esc menu's (menu.ts COL).
 */

/** A room change shows the screen only once its load has taken this long (ms). */
const SHOW_AFTER = 150;
/** The fade out (ms). */
const FADE = 280;

export class LoadingScreen {
  private el = document.createElement('div');
  private titleEl = document.createElement('div');
  private stepEl = document.createElement('div');
  private fill = document.createElement('div');
  /** Where the bar is (0..1), and where it heads. */
  private at = 0;
  private target = 0;
  private shown = false;
  /** When the view became busy with nothing shown yet (a room change), else -1. */
  private busySince = -1;
  private hideTimer = 0;

  constructor(parent: HTMLElement = document.body) {
    Object.assign(this.el.style, {
      position: 'fixed', inset: '0', zIndex: '40', display: 'none', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', gap: '14px', background: '#1a1726', color: '#cfc9e6',
      font: '14px/1.4 ui-monospace, Consolas, monospace', transition: `opacity ${FADE}ms ease-out`, userSelect: 'none',
    } satisfies Partial<CSSStyleDeclaration>);
    Object.assign(this.titleEl.style, { color: '#ffd860', fontSize: '22px', letterSpacing: '0.08em' });
    Object.assign(this.stepEl.style, { color: '#8a8498', fontSize: '13px', minHeight: '1.4em' });
    const bar = document.createElement('div');
    Object.assign(bar.style, { width: 'min(320px, 60vw)', height: '8px', background: '#0a0810', border: '2px solid #3c3552', boxSizing: 'content-box' });
    Object.assign(this.fill.style, { height: '100%', width: '0%', background: '#ffd860' });
    bar.append(this.fill);
    this.el.append(this.titleEl, bar, this.stepEl);
    this.el.setAttribute('role', 'status');
    this.el.setAttribute('aria-live', 'polite');
    parent.append(this.el);
  }

  get visible(): boolean { return this.shown; }

  /** Cover the game now, loading `title` (a room's name). */
  show(title: string): void {
    clearTimeout(this.hideTimer);
    this.titleEl.textContent = title;
    const start = !this.shown;
    if (start) { this.at = 0; this.target = 0; this.step(''); }
    this.shown = true;
    if (start) requestAnimationFrame(this.tick);
    this.el.style.display = 'flex';
    this.el.style.opacity = '1';
  }

  /** What's being done now, and how far along the whole load it ends (0..1). */
  step(text: string, upTo = this.target): void {
    this.stepEl.textContent = text;
    this.target = Math.max(this.target, Math.min(1, upTo));
  }

  /** Fill the bar and fade out. */
  hide(): void {
    if (!this.shown) return;
    this.shown = false;
    this.at = this.target = 1;
    this.fill.style.width = '100%';
    this.el.style.opacity = '0';
    clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(() => { this.el.style.display = 'none'; }, FADE);
  }

  /** Once a frame: follows the view's busy state (room changes). */
  frame(now: number, busy: boolean, title: () => string): void {
    if (busy && !this.shown) {
      if (this.busySince < 0) this.busySince = now;
      else if (now - this.busySince >= SHOW_AFTER) { this.show(title()); this.step('Loading the scene', 0.9); }
    } else if (!busy) {
      this.busySince = -1;
      if (this.shown) this.hide();
    }
  }

  /** The bar's own animation (boot's loads come before the game loop): creeps toward the target, never quite reaching it, so a long step still shows life. */
  private tick = (): void => {
    if (!this.shown) return;
    this.at += (this.target - this.at) * 0.04;
    this.fill.style.width = `${(this.at * 100).toFixed(1)}%`;
    requestAnimationFrame(this.tick);
  };
}
