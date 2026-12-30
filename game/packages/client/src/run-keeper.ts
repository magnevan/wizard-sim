/**
 * Counts the land the party is on while they play (run-stats.ts), alone or in a match, for the page after it (after-land.ts), and
 * keeps the little that later lands are compared with (run-history.ts). why: design/2026-12-30-the-page-after-a-land
 */
import { MAX_SEATS, markerOf, tickOf, type World } from '@wizard-sim/sim';
import { RunStats } from './run-stats';
import { LAND_STORIES } from './scenario-list';
import { asPast, runView, type Run } from './after-land-model';
import { keepRun, pastRuns } from './run-history';

/** s of a land, some of it fighting, before it has a page after it, and before it is kept to compare with. */
export const WORTH = 90, KEEPS = 300;

/** A land as it went: which, what to call it, and the count of it. */
export interface Went { land: string; title: string; run: Run }

export class RunKeeper {
  private stats: RunStats | null = null;
  private online = false;
  private land = '';
  private title = '';
  /** Who sits where, asked while the match is on: in the next one the seats may have closed up. */
  private seats: { name: string; mine: boolean }[] = [];
  /** The last tick of the match whose inputs are all known. */
  private known = -1;

  /** Who sits where: names as the players gave them, and this page's own seats. */
  constructor(private readonly who: (seat: number) => string, private readonly mine: (seat: number) => boolean) {}

  /** The party is in a world made just now. (The land before it is over.) */
  begin(w: World, online: boolean): void {
    this.close();
    w.tally = undefined; this.stats = null; this.land = w.def.id; this.online = online; this.known = -1; this.seats = [];
    this.title = LAND_STORIES.find((s) => markerOf(w.def, `tale-${s.trouble}`))?.name ?? 'The land behind you';
    if (w.trip) w.tally = this.stats = new RunStats(online);
  }
  /** Before a step of a match, a repeated one too. */
  before(w: World): void { this.stats?.tickBegins(tickOf(w)); }
  /** After every step, a repeated one too; `online`: of a match. */
  after(w: World, online: boolean): void {
    if (!this.stats) return;
    if (this.online && !online) { this.stats.alone(); this.online = false; } // (they left the match and play its world on alone)
    this.stats.after(w);
    if (!this.seats.length || tickOf(w) % 60 === 0) this.seats = Array.from({ length: MAX_SEATS }, (_, s) => ({ name: this.who(s), mine: this.mine(s) }));
  }
  confirmed(tick: number): void { this.known = tick; this.stats?.confirmed(tick); }

  /** What the run comes to so far, or null when there is too little to tell. */
  look(): Went | null {
    if (!this.stats) return null;
    if (this.online) this.stats.confirmed(this.known, 0);
    const data = this.stats.sofar();
    if (data.ticks < WORTH * 60 || !data.fightTicks) return null;
    const run = runView(data, (s) => this.seats[s]?.name ?? '', (s) => !!this.seats[s]?.mine);
    return run.seats.length ? { land: this.land, title: this.title, run } : null;
  }
  /** The lands before this one. */
  past(): ReturnType<typeof pastRuns> { return pastRuns().filter((r) => r.land !== this.land); }
  /** The land is over: keep what later ones are compared with. How it went, if there is enough to tell. */
  close(): Went | null {
    const got = this.look();
    if (got && got.run.ticks >= KEEPS * 60) keepRun(asPast(got.run, this.land));
    this.stats = null;
    return got;
  }
}
