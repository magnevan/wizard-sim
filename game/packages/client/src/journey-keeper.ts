/**
 * Keeps the journey the party is on (journeys.ts) whenever nothing is going on around them. Leaving the page in the middle of a fight
 * therefore goes back to before it. why: design/2026-12-30-a-wizard-and-a-journey
 */
import { NIGHT_PHASE, keepRoad, markerOf, nightPhase, onwardSays, onwardSeats, quiet, roadOf, type PartyState, type World } from '@wizard-sim/sim';
import { copyLand } from './land-copies';
import { fetchLand } from './lands';
import { journeys, keepJourney, type Journey } from './journeys';
import { LAND_STORIES, isLand } from './scenario-list';

/** ms between two looks. */
const EVERY = 4000;
/** s into a land before a journey that began there counts: a look round mustn't push an old one off the list. */
const COUNTS = 30;

/** What a world takes to go on with `j` (WorldOpts.party): by yourself as it was, or with your own wizard in the first seat and everybody else new. */
export function partyFor(j: Journey, alone = true): PartyState {
  const road = roadOf(j.road);
  return { v: 1, pools: {}, road: alone && j.me === 0 ? road : onwardSeats(road, [j.me, -1, -1, -1]) };
}

export class JourneyKeeper {
  private id = '';
  private seen = '';
  private next = 0;
  private copied = '';

  /** The party is in a world made just now: on journey `id`, or, having brought what they had, on the one they were on. */
  begin(brought: boolean, id?: string): void {
    this.id = id ?? (brought ? this.id : '');
    this.seen = ''; this.next = 0;
  }

  /** Once a frame, the player in seat `me` (-1: in none), `now` in ms. */
  frame(w: World, me: number, now: number): void {
    if (now < this.next || me < 0 || !w.trip || !isLand(w.def.id) || !w.seats.active[me]) return;
    this.next = now + EVERY;
    if (!this.id && w.clock[0] < COUNTS * 60) return;
    const night = nightPhase(w);
    if (!quiet(w) || (night !== NIGHT_PHASE.cold && night !== NIGHT_PHASE.morning) || onwardSays(w) === 'going') return;
    const road = keepRoad(w), key = `${w.def.id} ${me} ${JSON.stringify(road)}`;
    if (key === this.seen) return;
    this.id ||= `j${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
    const story = LAND_STORIES.find((s) => markerOf(w.def, `tale-${s.trouble}`))?.id, land = w.def.id;
    if (!keepJourney({ v: 1, id: this.id, at: new Date().toISOString(), land, ...(story ? { story } : {}), me, road })) return;
    this.seen = key;
    if (this.copied !== land) { this.copied = land; void this.copy(land); }
  }

  private async copy(land: string): Promise<void> {
    void navigator.storage?.persist?.().catch(() => false); // (some browsers clear a page's storage unless asked)
    const all = await fetchLand(land).catch(() => null);
    if (!all || !await copyLand(land, all, journeys().map((j) => j.land))) this.copied = '';
  }
}
