/**
 * Keeps the journey the party is on (journeys.ts) whenever nothing is going on around them. Leaving the page in the middle of a fight
 * therefore goes back to before it. why: design/2026-12-30-a-wizard-and-a-journey
 */
import { NIGHT_PHASE, deedsBusy, keepRoad, markerOf, nightPhase, onwardSays, onwardSeats, quiet, roadOf, type PartyState, type World } from '@wizard-sim/sim';
import { copyLand } from './land-copies';
import { fetchLand } from './lands';
import { chooseJourney, journeyShared, journeys, keepJourney, type Journey, type MatchJourney } from './journeys';
import { LAND_STORIES, isLand } from './scenario-list';

/** ms between two looks. */
const EVERY = 4000;
/** s into a land before a journey that began there counts: a look round mustn't push an old one off the list. */
const COUNTS = 30;
/** s of the game that may be lost without a word. */
const SAFE = 60;

/** What a world takes to go on with `j` (WorldOpts.party): by yourself as it was, or with your own wizard in seat `at` and everybody else new. */
export function partyFor(j: Journey, alone = true, at = 0): PartyState {
  const road = roadOf(j.road);
  return { v: 1, pools: {}, road: alone && j.me === 0 ? road : onwardSeats(road, [0, 1, 2, 3].map((i) => (i === at ? j.me : -1))) };
}

const newId = (kind: string): string => `${kind}${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

export class JourneyKeeper {
  private id = '';
  private seen = '';
  private next = 0;
  private copied = '';
  /** The tick at which what there is was last kept, or -1. */
  private last = -1;
  /** The tick up to which the time alone is counted (Journey.alone), or -1. */
  private wrote = -1;
  /** The seat they had as this world began (-1: not seen yet). */
  private seat = -1;
  /** What the match they are in calls the journey. */
  private shared = '';
  /** A later state of it came from a file. */
  private over = false;
  /** The state of it that this page knows of (Journey.at). */
  private at = '';

  /** `kept`: told what the party has each time it is kept. */
  constructor(private readonly kept: (party: PartyState) => void = () => undefined) {}

  /** The party is in a world made just now: on journey `id`, or, having brought what they had, on the one they were on. */
  begin(brought: boolean, id?: string): void {
    this.id = id ?? (brought ? this.id : '');
    this.shared = '';
    this.seen = ''; this.next = 0; this.last = this.wrote = -1; this.seat = -1; this.over = false;
    this.at = this.stored()?.at ?? '';
  }
  private stored(): Journey | undefined { return this.id ? journeys().find((j) => j.id === this.id) : undefined; }
  /** What a match that this page leads calls its journey: a new name, and, going on with what the party has (`brought`) or with journey `id`, the match that was played in. */
  callsIt(brought: boolean, id?: string): MatchJourney {
    const name = newId('s');
    if (!brought) return { name };
    if (!id && this.shared) return { name, was: this.shared };
    const j = journeys().find((o) => o.id === (id ?? this.id));
    return j?.shared ? { name, was: j.shared, wasAt: j.sharedAt } : { name };
  }
  /** A match with others begins. The page that leads it into what its own party had (`brought`) goes on with that journey, or with `id`; anybody else with their copy of it, or, without one, begins it here. */
  match(m: MatchJourney, brought: boolean, leads: boolean, id?: string): void {
    this.begin(true, brought && leads ? id : (m.was && m.was === this.shared && this.id) || (journeyShared(m)?.id ?? ''));
    this.shared = m.name;
  }
  /** Journeys came in from a file. Is one of them this one? Then it stays as it came, and nothing of what goes on here is kept any more. */
  cameIn(): boolean { const j = this.stored(); return (this.over ||= !!j && j.at !== this.at); }

  /** Once a frame, the player in seat `me` (-1: in none), `company`: others are there, `now` in ms. */
  frame(w: World, me: number, company: boolean, now: number): void {
    if (this.over || now < this.next || me < 0 || !w.trip || !isLand(w.def.id) || !w.seats.active[me]) return;
    this.next = now + EVERY;
    if (this.seat < 0) this.seat = me;
    // (they left the match and play its world on alone, as the wizard in the first seat: that one isn't theirs)
    if (this.seat !== me) { this.id = ''; return; }
    if (company) this.wrote = w.clock[0];
    if (!this.id && w.clock[0] < COUNTS * 60) return;
    const night = nightPhase(w);
    if (!quiet(w) || deedsBusy(w) || (night !== NIGHT_PHASE.cold && night !== NIGHT_PHASE.morning) || onwardSays(w) === 'going') return;
    const road = keepRoad(w, me), key = `${w.def.id} ${me} ${JSON.stringify(road)}`;
    if (key === this.seen) { this.last = w.clock[0]; return; }
    this.id ||= newId('j');
    const story = LAND_STORIES.find((s) => markerOf(w.def, `tale-${s.trouble}`))?.id, land = w.def.id;
    const had = this.stored(), at = new Date().toISOString();
    const shared = company && this.shared ? { shared: this.shared, sharedAt: w.clock[0] } : had?.shared ? { shared: had.shared, sharedAt: had.sharedAt, alone: (had.alone ?? 0) + (this.wrote < 0 ? 0 : w.clock[0] - this.wrote) } : {};
    if (!keepJourney({ v: 1, id: this.id, at, land, ...(story ? { story } : {}), me, road, ...shared })) return;
    this.seen = key; this.at = at; this.wrote = w.clock[0]; this.last = w.clock[0]; chooseJourney(this.id);
    this.kept({ v: 1, pools: {}, road: roadOf(road) });
    if (this.copied !== land) { this.copied = land; void this.copy(land); }
  }

  /** Would leaving now cost next to nothing? */
  safe(w: World): boolean { return !this.over && this.last >= 0 && w.clock[0] - this.last < SAFE * 60; }

  private async copy(land: string): Promise<void> {
    void navigator.storage?.persist?.().catch(() => false); // (some browsers clear a page's storage unless asked)
    const all = await fetchLand(land).catch(() => null);
    if (!all || !await copyLand(land, all, journeys().map((j) => j.land))) this.copied = '';
  }
}
