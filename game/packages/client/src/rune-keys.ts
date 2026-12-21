/**
 * Which key presses which rune: the nine element keys (Q W E R over A S D F G) and the rune each one holds. The rules
 * give the default layout; a player can swap any two runes (menu.ts, "Rebind runes"), and the swap is kept in
 * localStorage. Input, the HUD, the help panel and the key pictures all read it, so the letter shown is always the key
 * pressed. Client only: the sim is handed element ids, never keys, so a binding cannot touch determinism.
 * why: code/2026-12-21-painted-hud-dom
 */
import { rules, type Element } from '@wizard-sim/rules';

/** The nine keys, in keyboard order: the top row, then the bottom row (its stagger is the HUD's). */
export const KEY_ROWS: readonly (readonly string[])[] = [['Q', 'W', 'E', 'R'], ['A', 'S', 'D', 'F', 'G']];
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

  /** The rune on key `letter` (upper case), or undefined for a key that is not a rune key. */
  elementAt(letter: string): Element | undefined { return this.map[letter]; }

  /** The key that presses `el`; its rules key when the map has none (a combined rune). */
  keyOf(el: Element): string {
    for (const k of KEYS) if (this.map[k] === el) return k;
    return rules.ELEMENTS[el].key;
  }

  /** Whether the layout is the rules' own. */
  isDefault(): boolean { const d = defaultLayout(); return KEYS.every((k) => this.map[k] === d[k]); }

  /** Swaps the runes on keys a and b; saves. */
  swap(a: string, b: string): void {
    if (a === b || !this.map[a] || !this.map[b]) return;
    [this.map[a], this.map[b]] = [this.map[b], this.map[a]];
    this.changed();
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

  /** Reads the saved layout; anything that is not a permutation of the nine runes is dropped for the default. */
  private load(): void {
    let raw: string | null = null;
    try { raw = this.store?.getItem(STORE) ?? null; } catch { return; }
    if (!raw) return;
    try {
      const m = JSON.parse(raw) as Record<string, Element>;
      const got = KEYS.map((k) => m[k]);
      if (new Set(got).size === KEYS.length && [...rules.BASE].every((el) => got.includes(el))) this.map = Object.fromEntries(KEYS.map((k) => [k, m[k]]));
    } catch { /* a damaged save: the default stands */ }
  }
}

/** The one the game uses, kept in the browser. */
export const runeKeys = new RuneKeys(typeof localStorage === 'undefined' ? null : localStorage);
