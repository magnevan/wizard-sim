/**
 * Which key presses which rune: the ten element keys (Q W E R T over A S D F G) and the rune each one holds. There are
 * nine runes, so one key is always empty: T by the rules' layout. A player can swap two runes, or move one onto the
 * empty key (menu.ts, "Rebind runes"), and that is kept in
 * localStorage. Input, the HUD, the help panel and the key pictures all read it, so the letter shown is always the key
 * pressed. Client only: the sim is handed element ids, never keys, so a binding cannot touch determinism.
 * why: code/2026-12-21-painted-hud-dom
 */
import { rules, type Element } from '@wizard-sim/rules';

/** The ten keys, in keyboard order: the top row, then the bottom row (its stagger is the HUD's). */
export const KEY_ROWS: readonly (readonly string[])[] = [['Q', 'W', 'E', 'R', 'T'], ['A', 'S', 'D', 'F', 'G']];
export const KEYS: readonly string[] = KEY_ROWS.flat();
const STORE = 'wizard-sim.rune-keys.v1';

/** The rules' layout: each key's own element. */
export function defaultLayout(): Record<string, Element> {
  const out: Record<string, Element> = {};
  for (const el of rules.BASE) out[rules.ELEMENTS[el].key] = el;
  return out;
}

/** What storage the map needs (a Storage, or a stand-in in tests). */
export interface KeyStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

export class RuneKeys {
  private map: Record<string, Element> = defaultLayout();
  /** Bumped by every change, so a view can redraw only when it moved. */
  version = 0;

  constructor(private store: KeyStore | null = null) { this.load(); }

  /** The rune on key `letter` (upper case), or undefined for the empty key and for one that is not a rune key. */
  elementAt(letter: string): Element | undefined { return this.map[letter]; }

  /** The key that presses `el`; its rules key when the map has none (a combined rune). */
  keyOf(el: Element): string {
    for (const k of KEYS) if (this.map[k] === el) return k;
    return rules.ELEMENTS[el].key;
  }

  /** Whether the layout is the rules' own. */
  isDefault(): boolean { const d = defaultLayout(); return KEYS.every((k) => this.map[k] === d[k]); }

  /** Swaps what is on keys a and b, so a rune dropped on the empty key moves there; saves. */
  swap(a: string, b: string): void {
    const x = this.map[a], y = this.map[b];
    if (a === b || !KEYS.includes(a) || !KEYS.includes(b) || (!x && !y)) return;
    this.put(a, y);
    this.put(b, x);
    this.changed();
  }

  private put(key: string, el: Element | undefined): void {
    if (el) this.map[key] = el;
    else delete this.map[key];
  }

  /** Back to the rules' layout; forgets the saved one. */
  reset(): void {
    this.map = defaultLayout();
    this.version++;
    try { this.store?.removeItem(STORE); } catch { /* storage off: the layout lasts this visit */ }
  }

  private changed(): void {
    this.version++;
    try { this.store?.setItem(STORE, JSON.stringify(this.map)); } catch { /* storage off */ }
  }

  /** Reads the saved layout; anything but the nine runes, each on one key, is dropped for the default. */
  private load(): void {
    let raw: string | null = null;
    try { raw = this.store?.getItem(STORE) ?? null; } catch { return; }
    if (!raw) return;
    try {
      const m = JSON.parse(raw) as Record<string, Element>;
      const used = KEYS.filter((k) => m[k] !== undefined);
      if (used.length === rules.BASE.length && [...rules.BASE].every((el) => used.some((k) => m[k] === el))) this.map = Object.fromEntries(used.map((k) => [k, m[k]]));
    } catch { /* a damaged save: the default stands */ }
  }
}

/** The one the game uses, kept in the browser. */
export const runeKeys = new RuneKeys(typeof localStorage === 'undefined' ? null : localStorage);
