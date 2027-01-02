/**
 * What the game master reads of a trip: the news as it happens (step), and the whole of it as text (text). Pure, and only
 * ever looks at the world. Healths are shares of one wizard's full health; places are u along the road.
 */
import { isCalm, STOPS, allDown, FOE_STATS, TRIP, HOUR, MAX_SEATS, SIM_HZ, STOP_PHASE, TRIP_MOVES, TRIP_CREWS, FOES, BODY, foeSteps, isWideLand, markerOf, stopsNow, tripSpots, type Errand, type StopNow, type World } from '@wizard-sim/sim';
import { FightTally, playerText, type PlayerFight } from './fight-stats';
import { foeName, stopName } from './moves';

/**
 * Something that happened. `wake`: worth the game master's thinking about now; the rest it reads along with the next one that is.
 * `players`: at the end of a try at a fight, how it went for each, as numbers for the log.
 */
export interface News { tick: number; text: string; wake: boolean; players?: PlayerFight[] }
interface Fight { name: string; from: number; secs: number | null; lost: number; low: number; falls: number; wipes: number; size: number; runner: string; errand: Errand }
/** What became of the one who runs for help, as it is told. */
const RUNNER: Partial<Record<Errand, string>> = { off: 'one of them ran for help', stopped: 'the one who runs for help was stopped', there: 'help was fetched' };

/** Every so many ticks the stops are looked at. */
const LOOK = 10;
/** s of quiet road that is news. */
const QUIET = 75;
/** Free spots told of: the next ones. */
const SPOTS = 10;
/** Tries at fights that can still be asked about. */
const KEPT = 12;
const at = (w: World, n: number) => markerOf(w.def, `way-${n}`);
const pct = (v: number): string => `${Math.round(v * 100)}%`;
const clock = (ticks: number): string => { const s = Math.floor(ticks / SIM_HZ); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export class TripWatch {
  private phases = new Map<number, number>();
  private fights = new Map<number, Fight>();
  private hp = new Float64Array(MAX_SEATS);
  private down = new Uint8Array(MAX_SEATS);
  private on: number | null = null;
  /** Fights beaten so far, by fighting. */
  beaten = 0;
  private tally = new FightTally();
  /** How the last tries at each stop unfolded, the newest last. */
  private told: { id: string; name: string; how: string; text: string }[] = [];
  private quietFrom = 0;
  private saidQuiet = false;
  private wiped = false;
  /** How far along the road each `way-<n>` is, u. */
  private readonly road: number[] = [];

  constructor(w: World) {
    for (let n = 0; ; n++) { const m = at(w, n), p = at(w, n - 1); if (!m) break; this.road.push(p ? this.road[n - 1] + Math.hypot(m.x - p.x, m.y - p.y) : 0); }
    this.quietFrom = w.clock[0];
    for (const s of stopsNow(w)) this.phases.set(s.k, s.phase);
    for (let i = 0; i < MAX_SEATS; i++) { this.hp[i] = w.bodies.hp[i]; this.down[i] = w.bodies.downed[i]; }
  }

  /** u along the road of the marker nearest a point. */
  private along(w: World, x: number, y: number): number {
    let best = 0, d = Infinity;
    for (let n = 0; n < this.road.length; n++) { const m = at(w, n)!, e = Math.hypot(m.x - x, m.y - y); if (e < d) { d = e; best = n; } }
    return this.road[best] ?? 0;
  }
  /** How far the party has come, in words. */
  private where(w: World): string { return isWideLand(w) ? `${Math.round(w.trip!.far[0] * 100)}% of its roads' length` : `${Math.round(this.party(w))} u along the road`; }
  private party(w: World): number { let far = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) far = Math.max(far, this.along(w, w.bodies.x[s], w.bodies.y[s])); return far; }

  /** Stop `id` (or the crew at `spot`) is made anew: what was fought there before is another fight's. */
  forget(w: World, about: { stop: string } | { spot: number }): void {
    for (const s of stopsNow(w)) if ('stop' in about ? s.spot < 0 && s.id === about.stop : s.spot === about.spot) { this.fights.delete(s.k); this.phases.set(s.k, STOP_PHASE.ahead); if (s.k === this.on) this.tally.reset(); }
  }

  /** Keeps how the try at stop `id` unfolded, and gives everybody's numbers of it. */
  private over(w: World, id: string, how: string): PlayerFight[] {
    const text = this.tally.unfolded(w, true); // (null when they leave right after a lost try: that one is kept already)
    if (text !== null) this.told = [...this.told, { id, name: stopName(id), how, text }].slice(-KEPT);
    return this.tally.done(w);
  }

  /** How the fight going on has unfolded, or the last try at one that is over, at stop or crew `id` if given. */
  fightText(w: World, id?: string): string {
    const on = this.on === null ? undefined : stopsNow(w).find((s) => s.k === this.on), now = on && (!id || on.id === id) ? this.tally.unfolded(w) : null;
    if (on && now) return `${stopName(on.id)}, going on:\n${now}`;
    const last = this.told.filter((t) => !id || t.id === id).pop();
    return last ? `${last.name}, ${last.how}:\n${last.text}` : `Nobody has fought ${id ? `at ${id}` : ''} yet.${this.told.length ? ` There are: ${[...new Set(this.told.map((t) => t.id))].join(', ')}` : ''}`.replace('  ', ' ');
  }

  /** After a step that rollback made again: only what happened in it may differ. */
  again(w: World): void { this.tally.note(w); }

  /** After a step of a trip's world. */
  step(w: World): News[] {
    const out: News[] = [], t = w.clock[0], b = w.bodies, say = (text: string, wake = false): void => { out.push({ tick: t, text, wake }); };
    const tell = (text: string, players: PlayerFight[]): void => { out.push({ tick: t, text: [text, ...players.map(playerText)].join('\n  '), wake: true, players }); };
    const fight = this.on === null ? undefined : this.fights.get(this.on);
    let up = 0;
    for (let s = 0; s < MAX_SEATS; s++) {
      if (!w.seats.active[s]) continue;
      if (!b.downed[s]) up++;
      const lost = Math.max(0, this.hp[s] - Math.max(0, b.hp[s])) / b.maxHp[s];
      if (fight) { fight.lost += lost; fight.low = Math.min(fight.low, Math.max(0, b.hp[s]) / b.maxHp[s]); }
      if (b.downed[s] !== this.down[s]) {
        if (b.downed[s] && fight) fight.falls++;
        say(`Player ${s + 1} ${b.downed[s] ? 'fell' : 'is up again'}${fight ? ` at ${fight.name}` : ''}`);
      }
      this.hp[s] = Math.max(0, b.hp[s]); this.down[s] = b.downed[s];
    }
    if (!this.wiped) this.tally.step(w, !!fight);
    const beat = allDown(w); // (not a lone player's first fall: they get up where they lie)
    if (beat && !this.wiped) {
      this.wiped = true;
      if (fight) fight.wipes++;
      tell(`Everybody is down${fight ? ` at ${fight.name}, ${clock(t - fight.from)} in` : ''}. They get up at its start and try again.`, fight ? this.over(w, stopsNow(w).find((s) => s.k === this.on)!.id, `try ${fight.wipes}, lost`) : []);
    }
    if (!beat) this.wiped = false;
    if (t % LOOK) return out;
    const stops = stopsNow(w), cur = stops.find((s) => s.k === this.on);
    if (fight && cur && cur.runner !== fight.errand && !beat) {
      const what = RUNNER[fight.errand = cur.runner];
      if (what) { fight.runner = what; this.tally.mark(w, what); say(`At ${fight.name}, ${what}`); }
    }
    let on: StopNow | null = null, stays: StopNow | null = null, near: number = TRIP.lay; // (one they ran past is not the one they are in; one they are drawn away from stays theirs until it gives up, trip.ts shakenOff)
    for (const s of stops) {
      const was = this.phases.get(s.k) ?? STOP_PHASE.ahead;
      this.phases.set(s.k, s.phase);
      if (s.phase === STOP_PHASE.fight) {
        for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) { const d = Math.hypot(b.x[i] - s.x, b.y[i] - s.y); if (d < near) { near = d; on = s; } if (d < TRIP.lay * TRIP.leaves && s.k === this.on) stays = s; }
        // (one they fell in goes on when they come back: its own count goes on too)
        if (was !== STOP_PHASE.fight && (!this.fights.has(s.k) || this.fights.get(s.k)!.secs !== null)) this.fights.set(s.k, { name: stopName(s.id), from: t, secs: null, lost: 0, low: 1, falls: 0, wipes: 0, size: s.size, runner: '', errand: 'here' });
        if (was !== STOP_PHASE.fight) say(`A fight began: ${stopName(s.id)}, ${s.foes} enemies${s.coming ? `, ${s.coming} of them still to be fetched` : ''}`);
      }
      if (s.phase === STOP_PHASE.ahead && was === STOP_PHASE.fight) say(`They gave up at ${stopName(s.id)}: everybody is far away. All of them wait there again`);
      if (s.phase === STOP_PHASE.won && was === STOP_PHASE.fight) {
        const f = this.fights.get(s.k);
        this.beaten++;
        if (f) { f.secs = Math.round((t - f.from) / SIM_HZ); tell(`Beaten: ${f.name} in ${this.sumText(f)}${f.wipes ? '. In the last try' : ''}`, s.k === this.on ? this.over(w, s.id, `try ${f.wipes + 1}, won`) : []); }
      }
    }
    if (on || this.on !== null) { this.quietFrom = t; this.saidQuiet = false; }
    const k = (stays ?? on)?.k ?? null;
    if (this.on !== null && k !== this.on) {
      const was = stops.find((s) => s.k === this.on);
      if (was?.phase === STOP_PHASE.fight || was?.phase === STOP_PHASE.ahead) this.over(w, was.id, `try ${(this.fights.get(was.k)?.wipes ?? 0) + 1}, left behind`); else this.tally.reset();
    }
    this.on = k;
    if (!this.saidQuiet && up && t - this.quietFrom > QUIET * SIM_HZ) { this.saidQuiet = true; say(`Quiet for ${QUIET} s, ${this.where(w)}`, true); }
    return out;
  }

  private sumText(f: Fight): string {
    return `${f.secs} s${f.size ? ` (size ${f.size})` : ''}. Health lost: ${pct(f.lost)} of one wizard's; lowest anybody got: ${pct(f.low)}; falls: ${f.falls}${f.wipes ? `; all down ${f.wipes} time${f.wipes > 1 ? 's' : ''}` : ''}${f.runner ? `; ${f.runner}` : ''}`;
  }

  /** The trip as it is now. */
  text(w: World): string {
    const b = w.bodies, me = this.party(w), out: string[] = [], hour = w.day?.pos[0], end = this.road.at(-1) ?? 0, wide = isWideLand(w);
    /** u from a place to the nearest player. */
    const off = (p: { x: number; y: number }): number => { let d = Infinity; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) d = Math.min(d, Math.hypot(b.x[s] - p.x, b.y[s] - p.y)); return d; };
    const seats = Array.from({ length: MAX_SEATS }, (_, s) => s).filter((s) => w.seats.active[s]);
    out.push(`${clock(w.clock[0])} on the clock. ${wide ? `A wide land: they wander, and have walked ${this.where(w)}` : `${Math.round(me)} of ${Math.round(end)} u along the road (${Math.round((end - me) / (BODY.walkSpeed * BODY.pace))} s of walking left)`}.${hour === undefined ? '' : ` Light: ${hour < HOUR.sunset - 0.3 ? 'day' : hour < HOUR.dusk - 0.2 ? 'sunset' : 'dusk'}.`}`);
    out.push(seats.map((s) => `Player ${s + 1}: ${b.downed[s] ? 'down' : `${pct(b.hp[s] / b.maxHp[s])} health`}`).join('; '));
    out.push(wide ? 'Stops, the nearest first (as the crow flies):' : 'Stops, in the order of the road:');
    const stops = stopsNow(w).map((s) => ({ ...s, u: wide ? off(s) : this.along(w, s.x, s.y) })).sort((p, q) => p.u - q.u);
    for (const s of stops) {
      const f = this.fights.get(s.k), name = s.spot < 0 ? `${s.id} (${stopName(s.id)})` : `added at spot ${s.spot}: ${stopName(s.id)}`, sized = s.size ? `, size ${s.size}` : '';
      const d = Math.round(s.u - me), where = wide ? `${Math.round(s.u)} u away` : d > 0 ? `${d} u ahead` : `${-d} u back`;
      if (s.phase === STOP_PHASE.won) out.push(`- ${name}, ${where}: ${f?.secs != null ? `beaten in ${this.sumText(f)}` : s.spot < 0 && isCalm(STOPS[s.k]) ? 'at peace' : 'nobody there'}`);
      else if (s.phase === STOP_PHASE.fight && f) out.push(`- ${name}, ${where}: FIGHT, ${clock(w.clock[0] - f.from)} in, ${s.foes} left${s.coming ? ` (${s.coming} of them not here yet)` : ''}${s.later ? `, up to ${s.later} more to come` : ''}${sized}. Lost so far ${pct(f.lost)}, falls ${f.falls}, all down ${f.wipes}${s.k === this.on ? this.tally.report(w).map((p) => `\n  ${playerText(p)}`).join('') : ''}`);
      else out.push(`- ${name}, ${where}: ${s.foes} enemies wait${s.coming ? `, ${s.coming} of them only if one runs for them` : ''}${s.later ? `, and up to ${s.later} more come once it has begun` : ''}${sized}${f?.wipes ? `. The party has been beaten here ${f.wipes} time${f.wipes > 1 ? 's' : ''}` : ''}`);
    }
    const tuned = FOES.flatMap((_, f) => FOE_STATS.flatMap((s, n) => { const by = foeSteps(w, f, n); return by ? [`${foeName(f)} ${s.id} ${by > 0 ? '+' : ''}${by}`] : []; }));
    out.push(`Tuned: ${tuned.join(', ') || 'nothing'}`);
    const free = tripSpots(w).map((s) => ({ id: s.id, u: wide ? off(s) : this.along(w, s.x, s.y) - me })).filter((s) => s.u > 0).sort((p, q) => p.u - q.u).slice(0, SPOTS).map((s) => `${s.id} (${Math.round(s.u)} u ${wide ? 'away' : 'ahead'})`);
    out.push(`Next free spots for a crew: ${free.join(', ') || 'none'}. Nothing changes within ${TRIP_MOVES.unseen} u of a player.`);
    out.push(`Crews: ${TRIP_CREWS.map((c) => c.id).join(', ')}`);
    return out.join('\n');
  }
}
