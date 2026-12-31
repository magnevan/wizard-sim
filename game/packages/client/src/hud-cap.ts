/**
 * One rune cap of the painted HUD and of the rebind screen: a painted key with its element's icon, its letter and its
 * pips. It writes to the DOM only what changed (the HUD calls it every frame), and sizes itself in CSS, so the HUD
 * (76 px a cap) and the rebind screen (124 px) share it.
 * why: code/2026-12-21-painted-hud-dom
 */
import type { Element } from '@wizard-sim/rules';
import { FILL_COLOR, PIP_FILTER, el as mk, iconOf, img } from './hud-style';

/** The most runes shown as pips: more of them can't be counted at a glance (nor fit the key), so a bigger pool is a number. */
const PIPS = 8;
/** The least a pool may lack of its limit and still count as full (sums of a rate a tick). */
const EPS = 1e-6;
/** How a key with `v` runes to spend, at most `limit` now, shows them: its whole runes, and how far the next one is (0..1; 0 when none is coming). */
export function capFill(v: number, limit: number): { whole: number; next: number } {
  const whole = Math.max(0, Math.floor(v + EPS));
  return { whole, next: v >= limit - EPS ? 0 : Math.max(0, v - whole) };
}
/** The classes for that: `none` (no rune to spend: grey), `part` (some, not full), `solo` (a pool of one, whose whole key is the gauge), `feed` (regen is going in, at `rate`). */
export function capClasses(v: number, limit: number, max: number, rate: number): string {
  const { whole } = capFill(v, limit), full = v >= limit - EPS;
  return `${whole < 1 ? ' none' : full ? '' : ' part'}${max === 1 ? ' solo' : ''}${rate > 0 && !full ? ' feed' : ''}`;
}

/**
 * The classes for where the regen goes, at `rate` into this key: `want` (a queued rune waits for this element, which takes
 * all of it), `held` (it waits for another one, so this key stands still), `rich` (the place feeds this element).
 */
export function regenSigns(waits: boolean, wanted: boolean, rate: number, fed: number): string {
  return `${wanted ? ' want' : waits && !(rate > 0) ? ' held' : ''}${fed > 0 ? ' rich' : ''}`;
}

/** A rune is ready: a flash that settles back from `k` times its size. */
export const pop = (e: HTMLElement, k: number): void => { e.animate([{ transform: `scale(${k})`, filter: 'brightness(2.2)' }, { transform: 'scale(1)', filter: 'brightness(1)' }], { duration: 380, easing: 'ease-out' }); };

export class CapView {
  readonly root = mk('div', 'cap');
  private readonly icon = img('water', 'icon');
  private readonly key = mk('div', 'key');
  private readonly pips = mk('div', 'pips');
  private readonly free = mk('div', 'free');
  private readonly fill = mk('s');
  /** The crown's jewel of this element (sim worn.ts), on the cap's top edge. */
  private readonly gem = mk('div', 'gem');
  private jewelled: 'lit' | 'dim' | 'dark' | null = null;
  private on: HTMLImageElement[] = [];
  /** The whole runes shown (-1: none yet, so the first look pops nothing), and the fill in 1/60. */
  private whole = -1; private fillQ = 0;
  private element: Element | null = null;
  private letter = '';
  private cls = '';
  private freeText = '';
  private pipN = -1;

  constructor() {
    const face = mk('div', 'face', img('cap', 'c-n'), img('cap-down', 'c-d'), img('cap-lit', 'c-l'), mk('div', 'fill', this.fill), mk('div', 'halo'), this.icon);
    this.root.append(face, this.key, this.pips, this.free, this.gem);
  }

  /** No rune on this key: the HUD shows nothing there, the rebind screen an empty place to drop one. */
  empty(letter: string): void {
    this.element = null;
    this.whole = -1;
    this.cls = 'empty';
    this.root.className = 'cap empty';
    if (letter !== this.letter) { this.letter = letter; this.key.textContent = letter; }
  }

  /** Which rune is on this cap, and the key it answers to. */
  set(element: Element, letter: string): void {
    this.root.classList.remove('empty');
    if (element !== this.element) {
      this.element = element;
      this.icon.src = this.icon.src.replace(/[^/]*$/, `${iconOf(element)}.webp`);
      this.root.style.setProperty('--fill', FILL_COLOR[element] ?? 'transparent');
      this.whole = -1;
      this.pips.style.setProperty('--lit', PIP_FILTER[element] ?? 'none');
      this.root.classList.toggle('sigil', element === 'sigil');
    }
    if (letter !== this.letter) { this.letter = letter; this.key.textContent = letter; }
  }

  /** The state classes (locked, barred, lit, down, dry, spent, drain, fresh, and capClasses'), as one string. */
  state(cls: string): void {
    if (cls === this.cls) return;
    this.cls = cls;
    this.root.className = `cap${this.element === 'sigil' ? ' sigil' : ''}${cls ? ' ' + cls : ''}`;
  }

  /**
   * The pool: `max` pips, one lit for each whole rune of `v` (more than PIPS: a number, of how many), and the next one rising behind the
   * icon. `limit`: the most the pool can hold now (a queued rune's place waits for its cast). A rune that comes in pops.
   */
  pool(max: number, v: number, limit = max): void {
    const n = max > PIPS ? 0 : Math.max(0, Math.round(max));
    const { whole, next } = capFill(v, limit);
    if (n !== this.pipN) {
      this.pipN = n;
      this.whole = -1;
      this.pips.replaceChildren();
      this.on = [];
      const w = n > 5 ? 6 : 8;
      for (let p = 0; p < n; p++) {
        const on = img('pip-lit');
        const pip = mk('div', 'pip', img('pip-off'), on);
        pip.style.width = `${w}px`;
        this.pips.append(pip);
        this.on.push(on);
      }
      if (max <= PIPS) this.setFree('');
    }
    const q = Math.round(next * 60);
    if (q !== this.fillQ) { this.fillQ = q; this.fill.style.transform = `translateY(${100 - (q / 60) * 100}%)`; }
    if (max > PIPS) this.setFree(`${whole}/${Math.round(max)}`);
    if (whole === this.whole) return;
    this.on.forEach((e, p) => { e.style.visibility = p < whole ? '' : 'hidden'; });
    if (this.whole >= 0 && whole > this.whole) {
      if (this.whole === 0) pop(this.icon, 1.5);
      const pip = this.on[whole - 1]?.parentElement;   // (not the image: its own filter is its hue)
      if (pip) pop(pip, 1.8);
      else if (max > PIPS) pop(this.free, 1.35);
    }
    this.whole = whole;
  }

  /** The HUD was hidden: what came in meanwhile doesn't pop. */
  forget(): void { this.whole = -1; }

  /** The line in place of pips (a big pool's count); empty clears it. */
  setFree(text: string): void {
    if (text === this.freeText) return;
    this.freeText = text;
    this.free.textContent = text;
  }

  /** The crown's jewel of this element: lit (its rune is there), dim (used, with one use left), dark (spent until a rest) or none. One that is used shows it. */
  jewel(is: 'lit' | 'dim' | 'dark' | null): void {
    if (is === this.jewelled) return;
    if (this.jewelled && this.jewelled !== 'dark' && (is === 'dark' || is === 'dim') && is !== this.jewelled) this.gem.animate([{ transform: 'rotate(45deg) scale(2.4)', filter: 'brightness(3)' }, { transform: 'rotate(45deg) scale(1)', filter: 'brightness(1)' }], { duration: 600, easing: 'ease-in' });
    this.jewelled = is;
    this.gem.className = `gem${is ? ' ' + is : ''}`;
  }

  /** Something on this key is barred for a while: what and for how long (`text`, empty when nothing is), and how much of the key the bar covers (0..1). */
  bar(share: number, text: string): void {
    const q = Math.round(Math.min(1, share) * 60);
    if (q !== this.fillQ) { this.fillQ = q; this.fill.style.transform = `translateY(${100 - (q / 60) * 100}%)`; }
    this.setFree(text);
  }

  /** No pips at all (Shield). */
  noPool(): void {
    if (this.pipN !== 0) { this.pipN = 0; this.pips.replaceChildren(); this.on = []; }
  }
}
