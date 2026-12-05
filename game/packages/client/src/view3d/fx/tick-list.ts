// The records an effect keeps from the sim's events, by the tick each belongs to: forgotten some seconds after it, and
// cut back by a rewind (the replay makes the dropped ones again).

/** What a record is kept by: its sim tick, and `cast`, if set, the earlier tick it was cast on (one that waits to go off). */
export interface Ticked { tick: number; cast?: number }

/**
 * A list of records, oldest first. `recOf(item)` gives an item's ticks (the item itself, or a record it holds);
 * `keepFor(item)` how long (s, the sim clock) it is kept after its tick, any grace for drawing included.
 */
export class TickList<R> {
  items: R[] = [];

  constructor(private readonly recOf: (item: R) => Ticked, private readonly keepFor: (item: R) => number) {}

  get length(): number { return this.items.length; }

  push(item: R): void { this.items.push(item); }

  some(pred: (item: R) => boolean): boolean { return this.items.some(pred); }

  /** After each sim step: forget the ones kept long enough. */
  prune(tick: number): void { this.items = this.items.filter((r) => (tick - this.recOf(r).tick) / 60 < this.keepFor(r)); }

  /** A rewind put the world back to `tick`: ones cast after it go. */
  rewind(tick: number): void { this.items = this.items.filter((r) => { const k = this.recOf(r); return (k.cast ?? k.tick) <= tick; }); }

  reset(): void { this.items = []; }
}
