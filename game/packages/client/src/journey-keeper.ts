/**
 * Keeps the journey the party is on (journeys.ts) whenever nothing is going on around them. Leaving the page in the middle of a fight
 * therefore goes back to before it. why: design/2026-12-30-a-wizard-and-a-journey
 */
import { NIGHT_PHASE, deedsBusy, keepRoad, markerOf, nightPhase, onwardSays, onwardSeats, quiet, roadOf, type PartyState, type World } from '@wizard-sim/sim';
import { copyLand } from './land-copies';
import { fetchLand } from './lands';
import { chooseJourney, journeys, keepJourney, type Journey } from './journeys';
import { LAND_STORIES, isLand } from './scenario-list';

/** ms between two looks. */
const EVERY = 4000;
/** s into a land before a journey that began there counts: a look round mustn't push an old one off the list. */
const COUNTS = 30;
/** s of the game that may be lost without a word. */
const SAFE = 60;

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
  /** The tick at which what there is was last kept, or -1. */
  private last = -1;
  /** The seat they had as this world began (-1: not seen yet), and whether it was in a match with others. */
  private seat = -1;
  private shared = false;

  /** `kept`: told what the party has each time it is kept. */
  constructor(private readonly kept: (party: PartyState) => void = () => undefined) {}

  /** The party is in a world made just now: on journey `id`, or, having brought what they had, on the one they were on. */
  begin(brought: boolean, id?: string): void {
    this.id = id ?? (brought ? this.id : '');
    this.seen = ''; this.next = 0; this.last = -1; this.seat = -1; this.shared = false;
  }
  /** A match with others begins, with what a party had (`brought`) or not. It is this page's journey if the page leads it, or was in the match that it goes on from; anybody else's party begins another here. */
  match(brought: boolean, leads: boolean): void { const on = brought && (leads || this.shared); this.begin(on, on ? this.id : ''); this.shared = true; }

  /** Once a frame, the player in seat `me` (-1: in none), `online` in a match with others, `now` in ms. */
  frame(w: World, me: number, online: boolean, now: number): void {
    if (now < this.next || me < 0 || !w.trip || !isLand(w.def.id) || !w.seats.active[me]) return;
    this.next = now + EVERY;
    if (!online) this.shared = false;
    if (this.seat < 0) this.seat = me;
    // (they left the match and play its world on alone, as the wizard in the first seat: that one isn't theirs)
    if (this.seat !== me) { this.id = ''; return; }
    if (!this.id && w.clock[0] < COUNTS * 60) return;
    const night = nightPhase(w);
    if (!quiet(w) || deedsBusy(w) || (night !== NIGHT_PHASE.cold && night !== NIGHT_PHASE.morning) || onwardSays(w) === 'going') return;
    const road = keepRoad(w, me), key = `${w.def.id} ${me} ${JSON.stringify(road)}`;
    if (key === this.seen) { this.last = w.clock[0]; return; }
    this.id ||= `j${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
    const story = LAND_STORIES.find((s) => markerOf(w.def, `tale-${s.trouble}`))?.id, land = w.def.id;
    if (!keepJourney({ v: 1, id: this.id, at: new Date().toISOString(), land, ...(story ? { story } : {}), me, road })) return;
    this.seen = key; this.last = w.clock[0]; chooseJourney(this.id);
    this.kept({ v: 1, pools: {}, road: roadOf(road) });
    if (this.copied !== land) { this.copied = land; void this.copy(land); }
  }

  /** Would leaving now cost next to nothing? */
  safe(w: World): boolean { return this.last >= 0 && w.clock[0] - this.last < SAFE * 60; }

  private async copy(land: string): Promise<void> {
    void navigator.storage?.persist?.().catch(() => false); // (some browsers clear a page's storage unless asked)
    const all = await fetchLand(land).catch(() => null);
    if (!all || !await copyLand(land, all, journeys().map((j) => j.land))) this.copied = '';
  }
}
