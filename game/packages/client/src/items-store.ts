/**
 * The items a player owns, in this browser: they outlive the land they came from (sim worn.ts keptOf). It tells the world as the
 * player comes in (`say`, in their own input, so that every page of a match knows), and keeps what they get. An item once kept is never lost again here; what is used once is gone.
 * why: code/2026-12-29-items-are-a-pool-of-their-own
 */
import { OWNS, POCKETS, WEARS, keptOf, pocketBit, type Kept, type World } from '@wizard-sim/sim';

const KEY = 'wizard-sim-items-v1';
/** ms that what they have must stand unchanged before it is kept: a step of a match that is taken back is gone by then. */
const STEADY = 800;
/** Ticks until it says so again, if a world still hasn't heard. */
const AGAIN = 60;
/** Kept by the items' names, so that a page of another version still reads it. */
export interface Saved { own: Record<string, number>; worn: string[]; rod: number; once?: string[] }

const none: Saved = { own: {}, worn: [], rod: 0 };
function read(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null;
    return v && typeof v === 'object' ? { own: { ...v.own }, worn: Array.isArray(v.worn) ? v.worn.map(String) : [], rod: Number(v.rod) || 0, once: Array.isArray(v.once) ? v.once.map(String) : [] } : none;
  } catch { return none; }
}
const numberOf = (id: string): number => WEARS.findIndex((x) => x.id === id) + 1;
const asKept = (s: Saved): Kept => ({ own: WEARS.map((x) => Math.min(OWNS.perfect, Math.max(0, Number(s.own[x.id]) || 0))), worn: [0, 1].map((n) => numberOf(s.worn[n] ?? '')), rod: s.rod & 3, once: POCKETS.reduce((all, x, k) => (x && s.once?.includes(x.id) ? all | pocketBit(k) : all), 0) });

export class ItemsStore {
  private seen = '';
  private since = 0;
  /** The world has their word since they came in; the tick it was last said at (-1: not yet) and w.items.told before that. */
  private heard = false;
  private said = -1;
  private told = 0;
  /** What to use once it said they carry: the world must have heard that too, or it would be kept as gone. */
  private once = 0;
  private online = false;

  /** More came in from a file: the world is told anew. */
  again(): void { this.heard = false; this.said = -1; this.seen = ''; }

  /** `say`: tells the sim (worn.ts tellCarries, then tellOwns). */
  constructor(private readonly say: (kept: Kept) => void) {}

  /** Once a frame while the player's wizard is in seat `seat` (-1: in none yet), `online` in a match with others, `now` in ms. */
  frame(w: World, seat: number, online: boolean, now: number): void {
    const it = w.items;
    // (another match, or their own game again: whoever had this seat may have been somebody else)
    if (online !== this.online || seat < 0) { this.online = online; this.heard = false; this.said = -1; this.seen = ''; }
    if (!it || seat < 0 || !w.seats.active[seat]) { this.seen = ''; return; }
    if (this.heard && !it.told[seat]) { this.heard = false; this.said = -1; } // (a new game)
    if (!this.heard) {
      const t = w.clock[0];
      if (this.said >= 0 && it.told[seat] !== this.told && keptOf(w, seat).once === this.once) { this.heard = true; this.seen = ''; }
      else { if (this.said < 0 || t < this.said || t - this.said >= AGAIN) { this.said = t; this.told = it.told[seat]; const k = asKept(read()); this.once = k.once ?? 0; this.say(k); } return; }
    }
    const k = keptOf(w, seat), key = JSON.stringify(k);
    if (key !== this.seen) { this.seen = key; this.since = now; return; }
    if (!this.since || now - this.since < STEADY) return;
    this.since = 0;
    keep(k);
  }
}

/** What is kept, for a file. */
export const itemsKept = (): Saved => read();
/** Everything of a file's that is more than what is kept. How many items came in, or got better; -1 if the browser won't. */
export function addItems(from: unknown): number {
  if (typeof from !== 'object' || from === null || Array.isArray(from)) return 0;
  const was = read(), v = from as Partial<Saved>, theirs = typeof v.own === 'object' && v.own ? v.own : {}, names = (l: unknown): string[] => (Array.isArray(l) ? l.map(String).filter((id) => WEARS.some((x) => x.id === id)) : []);
  const own = { ...was.own }, once = [...new Set([...(was.once ?? []), ...names(v.once)])];
  let more = 0;
  for (const x of WEARS) { const n = Math.min(OWNS.perfect, Math.max(0, Math.floor(Number(theirs[x.id]) || 0))); if (n > (own[x.id] ?? 0)) { own[x.id] = n; more++; } }
  const next: Saved = { own, worn: was.worn.some((id) => id) ? was.worn : [0, 1].map((n) => (Array.isArray(v.worn) ? names([v.worn[n]])[0] : undefined) ?? ''), rod: was.rod || (Number(v.rod) & 3), once };
  if (JSON.stringify(next) === JSON.stringify(was)) return 0;
  try { localStorage.setItem(KEY, JSON.stringify(next)); return more; } catch { return -1; }
}

/** Puts it to what is kept by now, by another tab too. */
function keep(k: Kept): void {
  const was = read(), own = { ...was.own };
  WEARS.forEach((x, q) => { if (k.own[q]) own[x.id] = Math.max(own[x.id] ?? 0, k.own[q]); });
  const next: Saved = { own, worn: k.worn.map((n) => WEARS[n - 1]?.id ?? ''), rod: k.rod, once: POCKETS.flatMap((x, q) => (x && (k.once ?? 0) & pocketBit(q) ? [x.id] : [])) };
  if (!Object.keys(own).length || JSON.stringify(next) === JSON.stringify(was)) return;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked: they have it for this evening */ }
}
