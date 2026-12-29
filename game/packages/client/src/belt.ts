/**
 * Which number key uses which of the things a wizard carries to use once (sim pocket.ts): 1 to 5, the player's to change by pointing at a thing
 * on the HUD (worn-chips.ts) and pressing another number, and kept in this browser. Client only: the sim is told the thing, never the key.
 * why: design/2026-12-29-things-to-use-once
 */
import { POCKETS } from '@wizard-sim/sim';

const STORE = 'wizard-sim-belt-v1', KEYS = 5;
/** What storage it needs (a Storage, or a stand-in in tests). */
interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void }

export class Belt {
  /** By a thing's number: its key. */
  private readonly keys = POCKETS.map((_, k) => k);

  constructor(private readonly store: Store | null) {
    try {
      const was = JSON.parse(store?.getItem(STORE) ?? '{}') as Record<string, unknown> | null;
      POCKETS.forEach((x, k) => { const n = Number(x && was?.[x.id]); if (Number.isInteger(n) && n >= 1 && n <= KEYS) this.bind(k, n, false); });
    } catch { /* storage blocked or torn: the usual keys */ }
  }

  keyOf(k: number): number { return this.keys[k]; }
  /** The thing on number `n`; 0: none. */
  at(n: number): number { return Math.max(0, this.keys.indexOf(n, 1)); }

  /** Puts thing `k` on number `n`; what was there goes where it came from. */
  bind(k: number, n: number, keep = true): void {
    if (n < 1 || n > KEYS) return;
    const other = this.at(n);
    if (other) this.keys[other] = this.keys[k];
    this.keys[k] = n;
    if (keep) try { this.store?.setItem(STORE, JSON.stringify(Object.fromEntries(POCKETS.flatMap((x, q) => (x ? [[x.id, this.keys[q]]] : []))))); } catch { /* for this evening */ }
  }
}

/** The number a key is, 0 for any other. */
export const numberKey = (code: string): number => Number(/^(?:Digit|Numpad)([1-5])$/.exec(code)?.[1] ?? 0);
const disk = (): Store | null => { try { return localStorage; } catch { return null; } };
export const belt = new Belt(disk());
