/**
 * The bar while you drive a defence (hud-core.ts `device`), where the rune keyboard was: the device's name, the key that
 * lets go of it, a cap for each rune it holds, filling from the bottom, and under them how fast its source fills it. The
 * painted HUD's own frame, lettering, caps and trough (hud-style.ts), laid out in the same base px and scaled as a whole;
 * a style is written only when its value changed.
 * why: design/2026-12-24-a-defences-bar-is-painted
 */
import type { Element } from '@wizard-sim/rules';
import * as X from './art/px';
import { el as mk, ensureHudStyle, hudUrl, iconOf, img } from './hud-style';

/** What the panel shows this frame. */
export interface DeviceInfo {
  el: Element;
  name: string;
  /** Runes it can hold and holds (a part of one is on its way). */
  max: number;
  held: number;
  /** How fast it refills, how much its source can still give at most (both of a full well's), and whether a cast is draining it. */
  rate: number;
  flow: number;
  drain: boolean;
  /** A cast just found it empty; one just took a rune. */
  dry: boolean;
  spent: boolean;
}

/** The painted HUD's width in base px, which sets the scale (painted-hud.ts ROOT_W). */
const HUD_W = 1130;
/** A cap's size and the row's widest (base px): more runes than fit make every cap smaller. */
const CAP_W = 76, CAP_H = 72, GAP = 6, ROW_W = 5 * CAP_W + 4 * GAP;
/** The source's bar: its trough's inside (base px). */
const FLOW_W = ROW_W - 8;

const CSS = (): string => `
.dev { position: absolute; left: 0; top: 0; transform-origin: 0 0; pointer-events: none; user-select: none; width: ${ROW_W + 76}px; border: solid transparent; border-image: url(${hudUrl('frame')}) 60 84 fill / 27px 38px; border-width: 27px 38px; }
.dev[hidden] { display: none; }
.dev .top { position: relative; display: flex; align-items: center; gap: 8px; height: 34px; margin: -9px 0 5px; font-size: 20px; font-weight: 700; letter-spacing: 1px; white-space: nowrap; text-shadow: 0 1px 2px #000; }
.dev .top > img { position: relative; width: 28px; height: 28px; filter: drop-shadow(0 2px 2px rgba(0,0,0,.55)); transition: transform .1s ease-out; }
.dev.spent .top > img { transform: translateY(-4px) scale(1.12); }
.dev .x { position: relative; margin-left: auto; width: 36px; height: 34px; border: 11px solid transparent; border-image: url(${hudUrl('cap')}) 34 fill; }
.dev .x b { position: absolute; inset: -11px; text-align: center; font-size: 17px; line-height: 32px; color: #ffe2a0; }
.dev .go { font-size: 16px; letter-spacing: .6px; color: #f0dcc0; }
.dev .row { display: flex; justify-content: center; gap: ${GAP}px; }
.dev .r { position: relative; flex: none; }
.dev .r img { left: 0; top: 0; width: 100%; height: 100%; }
.dev .r .i { left: 24%; top: 17%; width: 52%; height: auto; opacity: .35; filter: grayscale(.7); }
.dev .r.whole .i { opacity: 1; filter: drop-shadow(0 2px 2px rgba(0,0,0,.55)); }
.dev .r .l { opacity: 0; } .dev .r.whole .l { opacity: 1; }
.dev .r .f { position: absolute; inset: 12% 11%; border-radius: 8px; background: linear-gradient(var(--c2), var(--c3)); opacity: .55; }
.dev.dry .r .e { filter: drop-shadow(0 0 5px #ff3040) brightness(1.1); }
.dev .flow { position: relative; height: 16px; margin: 5px 0 -8px; }
.dev .flow img { left: 0; top: 0; width: 100%; height: 100%; }
.dev .flow .in { position: absolute; left: 4px; top: 3px; width: ${FLOW_W}px; height: 10px; }
.dev .flow .in > * { position: absolute; inset: 0; width: 100%; height: 100%; }
.dev .flow .gone { background: #5a1620; box-shadow: inset 2px 0 0 #ff6a6a; }
.dev .flow .now { transition: clip-path .25s; }
.dev .flow .ember { position: absolute; inset: 0; border-radius: 5px; background: linear-gradient(var(--c2), var(--c3)); filter: saturate(.9) brightness(.78); opacity: 0; transition: opacity .25s; }
.dev.drain .flow .ember { opacity: 1; }
`;

let styled = false;

export class DevicePanel {
  private readonly root = mk('div', 'ph dev');
  private readonly icon = mk('div');
  private readonly name = mk('span');
  private readonly row = mk('div', 'row');
  private readonly now = mk('div', 'now', img('fill-gold'), mk('div', 'ember'));
  private readonly gone = mk('div', 'gone');
  private cells: { root: HTMLElement; fill: HTMLElement }[] = [];
  private made = '';
  /** What each cell, the flow and its lost end were last drawn at. */
  private drawn: number[] = [];
  private flowQ = -1; private goneQ = -1;
  private flags = '';
  private view = { x: 0, h: 0, k: 1 };
  /** Where it lies on the view (CSS px); null while it is hidden. */
  lies: { x: number; y: number; w: number; h: number } | null = null;

  constructor(host: HTMLElement) {
    ensureHudStyle();
    if (!styled) { styled = true; document.head.append(mk('style', '', CSS())); }
    this.root.hidden = true;
    const flow = mk('div', 'flow', img('trough'), mk('div', 'in', this.gone, this.now));
    this.root.append(mk('div', 'top', this.icon, this.name, mk('div', 'x', mk('b', '', 'X')), mk('span', 'go', 'Step away')), this.row, flow);
    host.append(this.root);
  }

  /** The view's size, and where the painted HUD lies on it, shown or not (CSS px). */
  resize(w: number, h: number, paint: { w: number }): void { this.view = { x: w / 2, h, k: paint.w / HUD_W }; this.put(); }

  update(d: DeviceInfo | null): void {
    if (!d) { if (!this.root.hidden) { this.root.hidden = true; this.lies = null; } return; }
    const what = `${d.el}|${d.name}|${d.max}`;
    if (what !== this.made) { this.made = what; this.make(d); }
    if (this.root.hidden) { this.root.hidden = false; this.put(); }
    const flags = `ph dev${d.drain ? ' drain' : ''}${d.dry ? ' dry' : ''}${d.spent ? ' spent' : ''}`;
    if (flags !== this.flags) this.root.className = this.flags = flags;
    this.cells.forEach((c, n) => {
      const q = Math.round(Math.max(0, Math.min(1, d.held - n)) * 60);
      if (q === this.drawn[n]) return;
      if ((q === 60) !== (this.drawn[n] === 60)) c.root.classList.toggle('whole', q === 60);
      c.fill.style.clipPath = q === 60 ? '' : `inset(${100 - (q / 60) * 100}% 0 0 0)`;
      this.drawn[n] = q;
    });
    // while a cast drains it, no longer than what is left to burn: it shrinks from the right as the runes go
    const f = Math.round(Math.max(0, Math.min(1, d.rate, d.drain ? d.held / Math.max(1, d.max) : 1)) * 200), g = Math.round(Math.max(0, Math.min(1, d.flow)) * 200);
    if (f !== this.flowQ) { this.flowQ = f; this.now.style.clipPath = `inset(0 ${100 - f / 2}% 0 0)`; }
    if (g !== this.goneQ) { this.goneQ = g; this.gone.style.left = `${g / 2}%`; this.gone.style.width = `${100 - g / 2}%`; }
  }

  private make(d: DeviceInfo): void {
    const icon = img(iconOf(d.el));
    (this.root.querySelector('.top')!.firstChild as HTMLElement).replaceWith(icon);
    this.name.textContent = d.name;
    X.EL[d.el].slice(1, 4).forEach((c, n) => this.root.style.setProperty(`--c${n + 1}`, c));
    const k = Math.min(1, (ROW_W - GAP * (d.max - 1)) / (d.max * CAP_W));
    this.cells = Array.from({ length: d.max }, () => {
      const fill = mk('div', 'f'), root = mk('div', 'r', img('cap', 'e'), img('cap-lit', 'l'), fill, img(iconOf(d.el), 'i'));
      root.style.width = `${CAP_W * k}px`; root.style.height = `${CAP_H * k}px`;
      return { root, fill };
    });
    this.drawn = this.cells.map(() => -1);
    this.row.replaceChildren(...this.cells.map((c) => c.root));
    this.put();
  }

  /** Puts it at the bottom of the view, in the middle: measured only here, as it changes. */
  private put(): void {
    if (this.root.hidden) return;
    const { x, h, k } = this.view, w = this.root.offsetWidth * k, t = this.root.offsetHeight * k;
    this.root.style.transform = `translate(${x - w / 2}px, ${h - t}px) scale(${k})`;
    this.lies = { x: x - w / 2, y: h - t, w, h: t };
  }
}
