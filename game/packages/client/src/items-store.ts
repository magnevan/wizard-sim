/**
 * The items a player owns, in this browser: they outlive the land they came from (sim worn.ts keptOf). It tells a world that hasn't heard
 * (`say`, in the player's own input, so that every page of a match knows), and keeps what they get. An item once kept is never lost again here.
 * why: code/2026-12-29-items-are-a-pool-of-their-own
 */
import { OWNS, WEARS, keptOf, ownsWord, type Kept, type World } from '@wizard-sim/sim';

const KEY = 'wizard-sim-items-v1';
/** ms that what they have must stand unchanged before it is kept: a step of a match that is taken back is gone by then. */
const STEADY = 1500;
/** Ticks until it says so again, if a world still hasn't heard. */
const AGAIN = 60;
/** Kept by the items' names, so that a page of another version still reads it. */
interface Saved { own: Record<string, number>; worn: string[]; rod: number }

const none: Saved = { own: {}, worn: [], rod: 0 };
function read(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null;
    return v && typeof v === 'object' ? { own: { ...v.own }, worn: Array.isArray(v.worn) ? v.worn.map(String) : [], rod: Number(v.rod) || 0 } : none;
  } catch { return none; }
}
const numberOf = (id: string): number => WEARS.findIndex((x) => x.id === id) + 1;
const asKept = (s: Saved): Kept => ({ own: WEARS.map((x) => Math.min(OWNS.perfect, Math.max(0, Number(s.own[x.id]) || 0))), worn: [0, 1].map((n) => numberOf(s.worn[n] ?? '')), rod: s.rod & 3 });

export class ItemsStore {
  private kept = read();
  private seen = '';
  private since = 0;
  /** The world's tick when it last said so. */
  private said = -AGAIN;

  /** `say`: sends sim CAMP_SAY.owns with this word (ownsWord). */
  constructor(private readonly say: (word: number) => void) {}

  /** Once a frame while the player's wizard is in seat `seat`, `now` in ms. */
  frame(w: World, seat: number, now: number): void {
    const it = w.items;
    if (!it || seat < 0 || !w.seats.active[seat]) { this.seen = ''; return; }
    if (!it.told[seat]) {
      const k = asKept(this.kept), t = w.clock[0], has = k.own.some((v) => v);
      if (has && (t < this.said || t - this.said >= AGAIN)) { this.said = t; this.say(ownsWord(k)); }
      if (has) return; // (what the world has them wear is not theirs yet)
    }
    const k = keptOf(w, seat), key = JSON.stringify(k);
    if (key !== this.seen) { this.seen = key; this.since = now; return; }
    if (!this.since || now - this.since < STEADY) return;
    this.since = 0;
    this.keep(k);
  }

  private keep(k: Kept): void {
    const own = { ...this.kept.own };
    WEARS.forEach((x, q) => { if (k.own[q]) own[x.id] = Math.max(own[x.id] ?? 0, k.own[q]); });
    const next: Saved = { own, worn: k.worn.map((n) => WEARS[n - 1]?.id ?? ''), rod: k.rod };
    if (!Object.keys(own).length || JSON.stringify(next) === JSON.stringify(this.kept)) return;
    this.kept = next;
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked: they have it for this evening */ }
  }
}
