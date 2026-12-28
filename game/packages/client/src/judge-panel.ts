/**
 * The two questions of judge.ts on the screen, on top of the rune panel so that they hide nobody in the pack: five answers, by click or by the number keys, and two ways past
 * them (Esc skips too). The world stands still while one is up, so the pack can be looked at. Alone only: nobody else's game is stopped for it.
 */
import type { World } from '@wizard-sim/sim';
import { HARD, Judge, type Judged } from './judge';

const CSS = `
.jp { position: fixed; left: 50%; bottom: 2.5vh; transform: translateX(-50%); z-index: 28; width: max-content; max-width: 94vw; padding: 10px 16px 9px; border-radius: 10px; text-align: center;
  background: #1a1726ee; border: 1px solid #c98b3c; color: #f3e6cc; font: 15px/1.4 'Palatino Linotype', Palatino, Georgia, serif; }
.jp[hidden] { display: none; }
.jp.told { bottom: 23vh; pointer-events: none; }
.jp b { display: block; font-size: 19px; color: #ffe2a0; margin-bottom: 7px; }
.jp button { font: inherit; color: #ffe2a0; background: #351a3a; border: 1px solid #c98b3c; border-radius: 7px; cursor: pointer; padding: 4px 10px; }
.jp button:hover { background: #57295e; }
.jp .five { display: flex; gap: 7px; justify-content: center; }
.jp .five button { flex: 1 1 74px; min-width: 0; }
@media (max-width: 480px) { .jp { padding: 8px 6px; } .jp .five { gap: 4px; } .jp .five button { flex-basis: 56px; padding: 4px 1px; font-size: 13px; } }
.jp .five i { display: block; font-style: normal; font-weight: 700; font-size: 19px; line-height: 1.2; }
.jp .past { margin-top: 7px; display: flex; gap: 16px; justify-content: center; }
.jp .past button { background: none; border: 0; color: #cdb9a0; font-size: 14px; padding: 2px 4px; }
.jp .past button:hover { color: #ffe2a0; }
`;
/** ms the word of thanks stays. */
const THANKS = 5000;

export interface JudgeHost {
  world: World;
  /** Not to be asked now: somebody else plays too, here or online. */
  off(): boolean;
  /** Something lies over the game: its keys aren't answers. */
  covered(): boolean;
  /** Lets go of every key and button held or pressed while the world stood still. */
  release(): void;
  note(told: Judged): void;
}

export class JudgePanel {
  private judge = new Judge();
  private el = document.createElement('div');
  private was = '';
  private never = false;
  private thanked = 0;

  constructor(private host: JudgeHost) {
    const css = document.createElement('style');
    css.textContent = CSS;
    this.el.className = 'jp';
    this.el.hidden = true;
    this.el.setAttribute('role', 'dialog');
    for (const kind of ['pointerdown', 'mousedown', 'contextmenu'] as const) this.el.addEventListener(kind, (e) => e.stopPropagation());
    document.body.append(css, this.el);
    addEventListener('keydown', (e) => {
      const n = e.code === 'Escape' ? 0 : Number(/^(?:Digit|Numpad)([0-5])$/.exec(e.code)?.[1] ?? NaN), at = e.target as HTMLElement | null;
      if (Number.isNaN(n) || e.ctrlKey || e.metaKey || e.altKey || at?.closest?.('input, textarea, select') || host.covered() || this.never || host.off() || !this.judge.packed) return;
      if (!this.holds && e.code === 'Escape') return;
      // (a number pressed twice, or too soon, would switch rooms)
      e.preventDefault(); e.stopImmediatePropagation();
      if (this.holds && !e.repeat) this.answer(n);
    }, true);
  }

  /** The world waits for an answer. */
  get holds(): boolean { return this.judge.ask !== null && !this.never && !this.host.off(); }

  step(): void { if (!this.never && !this.host.off()) this.judge.step(this.host.world); }

  /** Every frame. */
  frame(): void {
    this.judge.check(this.host.world);
    const show = this.host.covered() ? '' : this.holds ? this.judge.ask! : performance.now() < this.thanked ? 'thanks' : '';
    if (show === this.was) return;
    this.was = show;
    this.el.hidden = !show;
    this.el.classList.toggle('told', show === 'thanks');
    this.el.replaceChildren();
    if (!show) return;
    if (show === 'thanks') { this.el.append('Noted. F9 sends your answers along when you are done.'); return; }
    const head = document.createElement('b'), five = document.createElement('div'), past = document.createElement('div');
    head.textContent = show === 'looks' ? 'How hard does this look?' : 'How hard was it?';
    five.className = 'five'; past.className = 'past';
    HARD.forEach((name, k) => { const n = document.createElement('i'); n.textContent = String(k + 1); five.append(this.button(() => this.answer(k + 1), n, name)); });
    past.append(this.button(() => this.answer(0), 'Skip (0)'), this.button(() => { this.never = true; this.host.release(); }, 'Stop asking'));
    this.el.append(head, five, past);
  }

  private answer(n: number): void {
    const told = this.judge.answer(n);
    this.host.release();
    if (!told) return;
    this.host.note(told);
    if (!this.thanked) this.thanked = performance.now() + THANKS;
  }

  private button(press: () => void, ...what: (string | Node)[]): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.append(...what);
    b.addEventListener('click', () => { b.blur(); press(); });
    return b;
  }
}
