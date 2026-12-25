/**
 * How one try at a fight unfolded, a few seconds at a time: who hurt whom, what died, who ran dry or fell. Asked for by the game
 * master (gm fight), who otherwise reads only the totals (fight-stats.ts, which feeds this).
 */
import { ARCHETYPES, MAX_SEATS, SIM_HZ } from '@wizard-sim/sim';

/** Ticks a slot covers, and the most rows told: a long fight is told in longer ones. */
const SLOT = 5 * SIM_HZ;
const ROWS = 12;

interface Slot { took: Map<string, number>[]; dealt: number[]; hp: number[]; low: number[]; died: Map<string, number>; notes: { seat: number; what: string; t: number }[]; marks: string[] }
/** How a player's note begins that says a rune is out (fight-stats.ts look). */
export const DRY = 'ran out of ';
const add = (m: Map<string, number>, k: string, n: number): void => { m.set(k, (m.get(k) ?? 0) + n); };
const list = (m: Map<string, number>, text: (k: string, n: number) => string): string => [...m].filter(([, n]) => Math.round(n) > 0).sort((a, b) => b[1] - a[1]).map(([k, n]) => text(k, Math.round(n))).join(', ');
export const kindName = (arch: number): string => (ARCHETYPES[arch]?.name || 'someone').toLowerCase();

export class FightLine {
  private slots: Slot[] = [];
  private last = 0;
  /** `from`: the tick the try began. */
  constructor(readonly from: number) {}

  /** (what came just before belongs to the first slot) */
  private at(tick: number): Slot {
    const n = Math.max(0, Math.floor((tick - this.from) / SLOT));
    while (this.slots.length <= n) this.slots.push({ took: Array.from({ length: MAX_SEATS }, () => new Map()), dealt: new Array<number>(MAX_SEATS).fill(0), hp: new Array<number>(MAX_SEATS).fill(-1), low: new Array<number>(MAX_SEATS).fill(Infinity), died: new Map(), notes: [], marks: [] });
    this.last = Math.max(this.last, tick);
    return this.slots[n];
  }

  /** Something that is nobody's in particular. */
  mark(tick: number, what: string): void { this.at(tick).marks.push(`${what} at ${Math.max(0, Math.round((tick - this.from) / SIM_HZ))} s`); }
  took(tick: number, seat: number, from: string, amount: number): void { add(this.at(tick).took[seat], from, amount); }
  dealt(tick: number, seat: number, amount: number): void { this.at(tick).dealt[seat] += amount; }
  died(tick: number, arch: number): void { add(this.at(tick).died, kindName(arch), 1); }
  /** Player `seat` as they stand, a share of full health, and what became of them in this tick. */
  stands(tick: number, seat: number, health: number, notes: readonly string[]): void {
    const s = this.at(tick), t = Math.max(0, Math.round((tick - this.from) / SIM_HZ));
    s.hp[seat] = health; s.low[seat] = Math.min(s.low[seat], health);
    for (const what of notes) s.notes.push({ seat, what, t });
  }

  text(): string {
    const by = Math.ceil(this.slots.length / ROWS), secs = SLOT / SIM_HZ, end = Math.ceil((this.last - this.from) / SIM_HZ), out: string[] = [];
    for (let i = 0; i < this.slots.length; i += by) {
      const some = this.slots.slice(i, i + by), parts: string[] = [];
      for (let p = 0; p < MAX_SEATS; p++) {
        const took = new Map<string, number>(), dealt = some.reduce((n, s) => n + s.dealt[p], 0), hp = some.map((s) => s.hp[p]).filter((h) => h >= 0).pop(), low = Math.min(...some.map((s) => s.low[p]));
        for (const s of some) for (const [k, n] of s.took[p]) add(took, k, n);
        if (hp === undefined) continue;
        const hurt = list(took, (k, n) => `${n} from ${k}`);
        // (a rune is run out of again and again as it grows back: said once a row; a fall is told each time)
        const notes = some.flatMap((s) => s.notes).filter((n) => n.seat === p), dry = [...new Set(notes.filter((n) => n.what.startsWith(DRY)).map((n) => n.what.slice(DRY.length)))];
        parts.push([`Player ${p + 1} ${hurt ? `took ${hurt}` : 'took nothing'}`, `dealt ${Math.round(dealt)}`, ...(dry.length ? [`${DRY}${dry.join(', ')}`] : []),
          ...notes.filter((n) => !n.what.startsWith(DRY)).map((n) => `${n.what} at ${n.t} s`), `${low < hp - 0.05 ? `down to ${Math.round(low * 100)}%, ` : ''}ends at ${Math.round(hp * 100)}%`].join(', '));
      }
      parts.push(...some.flatMap((s) => s.marks));
      const died = new Map<string, number>();
      for (const s of some) for (const [k, n] of s.died) add(died, k, n);
      if (died.size) parts.push(`died: ${list(died, (k, n) => `${n} ${k}`)}`);
      out.push(`${i * secs}-${Math.min(end, (i + by) * secs)} s: ${parts.join('; ')}`);
    }
    return out.join('\n');
  }
}
