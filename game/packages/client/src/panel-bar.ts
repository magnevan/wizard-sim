/**
 * The debug panels' row of buttons at the top right and their keys (F2 Tune, F3 Tools, F4 Stats, F7 Profile, F8 Heat), in the
 * entry chunk. The panels themselves (debug-panel.ts and each panel's file) load on first use: lazy-panels.ts holds
 * a stand-in per panel that the loop talks to, and a button's first press loads its panel.
 * why: code/2026-12-10-lazy-dev-panels
 */

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

let bar: HTMLDivElement | null = null;

function injectBarStyle(): void {
  if (document.getElementById('dbg-bar-css')) return;
  const st = document.createElement('style');
  st.id = 'dbg-bar-css';
  // the HUD's dusk palette, as debug-panel.ts's
  st.textContent = `
.dbg-bar { position: fixed; right: 8px; top: 8px; z-index: 21; display: flex; gap: 4px; }
.tune-btn { font: 600 11px/1 ui-monospace, Consolas, monospace; color: #e8e4f0; background: rgba(20, 18, 32, 0.85); border: 1px solid #3a3450; border-radius: 4px; padding: 5px 8px; cursor: pointer; letter-spacing: 0.04em; }
.tune-btn:hover, .tune-btn.on { border-color: #ffd860; color: #ffd860; }
`;
  document.head.appendChild(st);
}

/** The fixed row of buttons at the top right; `order` sorts them left to right. */
export function topBarAdd(btn: HTMLElement, order: number): void {
  injectBarStyle();
  if (!bar) { bar = h('div', 'dbg-bar'); document.body.appendChild(bar); }
  btn.style.order = String(order);
  bar.appendChild(btn);
}

/** Moves the row left of an open right-edge panel (`px` its width and a gap), or back to the edge (''). */
export function setBarRight(px: string): void { if (bar) bar.style.right = px; }

/** A panel's button and key. `onToggle` is what they do: load the panel at first, then the panel's own toggle. */
export class PanelButton {
  readonly el: HTMLButtonElement;
  onToggle: () => void = () => {};

  constructor(readonly side: 'left' | 'right', readonly key: string, readonly label: string, title: string, order: number) {
    this.el = h('button', 'tune-btn', label);
    this.el.title = `${title} (${key})`;
    this.el.addEventListener('click', () => { this.el.blur(); this.onToggle(); });
    topBarAdd(this.el, order);
    // capture, so the key works even while a field in a panel has focus
    addEventListener('keydown', (e) => { if (e.code === key && !e.shiftKey) { e.preventDefault(); if (!e.repeat) this.onToggle(); } }, true);
  }
}
