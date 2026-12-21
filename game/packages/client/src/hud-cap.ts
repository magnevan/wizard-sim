/**
 * One rune cap of the painted HUD and of the rebind screen: a painted key with its element's icon, its letter and its
 * pips. It writes to the DOM only what changed (the HUD calls it every frame), and sizes itself in CSS, so the HUD
 * (76 px a cap) and the rebind screen (124 px) share it.
 * why: code/2026-12-21-painted-hud-dom
 */
import type { Element } from '@wizard-sim/rules';
import { PIP_FILTER, el as mk, iconOf, img } from './hud-style';

export class CapView {
  readonly root = mk('div', 'cap');
  private readonly icon = img('water', 'icon');
  private readonly key = mk('div', 'key');
  private readonly pips = mk('div', 'pips');
  private readonly free = mk('div', 'free');
  private on: HTMLImageElement[] = [];
  private lvl: number[] = [];
  private element: Element | null = null;
  private letter = '';
  private cls = '';
  private freeText = '';
  private pipN = -1;

  constructor() {
    const face = mk('div', 'face', img('cap', 'c-n'), img('cap-down', 'c-d'), img('cap-lit', 'c-l'), this.icon);
    this.root.append(face, this.key, this.pips, this.free);
  }

  /** Which rune is on this cap, and the key it answers to. */
  set(element: Element, letter: string): void {
    if (element !== this.element) {
      this.element = element;
      this.icon.src = this.icon.src.replace(/[^/]*$/, `${iconOf(element)}.webp`);
      this.pips.style.filter = PIP_FILTER[element] ?? 'none';
      this.root.classList.toggle('sigil', element === 'sigil');
    }
    if (letter !== this.letter) { this.letter = letter; this.key.textContent = letter; }
  }

  /** The state classes (locked, lit, down, dry, spent, drain, fresh), as one string. */
  state(cls: string): void {
    if (cls === this.cls) return;
    this.cls = cls;
    this.root.className = `cap${this.element === 'sigil' ? ' sigil' : ''}${cls ? ' ' + cls : ''}`;
  }

  /** The pool's pips: `max` of them, `v` runes in the pool (the next one fills from the bottom). More than 10: a number. */
  pool(max: number, v: number): void {
    const n = max > 10 ? 0 : Math.max(0, Math.round(max));
    if (n !== this.pipN) {
      this.pipN = n;
      this.pips.replaceChildren();
      this.on = []; this.lvl = [];
      const w = n > 8 ? 5 : n > 5 ? 6 : 8;
      for (let p = 0; p < n; p++) {
        const on = img('pip-lit');
        const pip = mk('div', 'pip', img('pip-off'), on);
        pip.style.width = `${w}px`;
        this.pips.append(pip);
        this.on.push(on); this.lvl.push(-1);
      }
      if (max > 10) { this.setFree(String(Math.floor(v))); return; }
      this.setFree('');
    }
    for (let p = 0; p < n; p++) {
      const q = Math.round(Math.max(0, Math.min(1, v - p)) * 8);
      if (q === this.lvl[p]) continue;
      this.lvl[p] = q;
      this.on[p].style.clipPath = q >= 8 ? '' : q <= 0 ? 'inset(0 0 100% 0)' : `inset(${(1 - q / 8) * 100}% 0 0 0)`;
    }
    if (max > 10) this.setFree(String(Math.floor(v)));
  }

  /** The line in place of pips (Sigil's free Bindings; a big pool's count); empty clears it. */
  setFree(text: string): void {
    if (text === this.freeText) return;
    this.freeText = text;
    this.free.textContent = text;
  }

  /** No pips at all (Shield and Sigil). */
  noPool(): void {
    if (this.pipN !== 0) { this.pipN = 0; this.pips.replaceChildren(); this.on = []; this.lvl = []; }
  }
}
