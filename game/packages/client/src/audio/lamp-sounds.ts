/**
 * What comes out on the lamps' land (sim wolves.ts, road-deer.ts, night-echoes.ts) as it is heard: a pack that calls as it finds you, deer
 * that start and run, and the shot that killed the stag, done over by its shadow. What a wolf does as it goes for you is with the other
 * enemies (enemy-voices.ts). Pure, like the set pieces: it reads the sim's state against the last shown step.
 * why: design/2026-12-29-the-land-stories-are-heard
 */
import { MAX_SEATS, ROAD_DEER, WOLF_PHASE, alive, echoWays, echoesNow, isGreyWolf, roadDeerNow, wolfPhase, wolvesNow, type EchoWays, type World } from '@wizard-sim/sim';
import { composeDeer, composeStrike, composeWolfHowl } from './recipes';
import type { Beat } from './set-pieces';
import type { Rand } from './variation';

export const LAMP_SOUNDS = {
  /** s at least between two deer that are heard to start, and to run. */
  starts: 0.4, runs: 0.5,
} as const;
const L = LAMP_SOUNDS;

export class LampSounds {
  private wolves: number | null = null;
  private deer = new Map<number, number>();
  private fell: boolean | null = null;
  private rest = { starts: 0, runs: 0 };
  private ways: { of: World['def']; ways: EchoWays | undefined } | null = null;

  constructor(private rand: Rand) {}

  reset(): void { this.wolves = this.fell = null; this.deer.clear(); this.rest = { starts: 0, runs: 0 }; }

  /** After each shown step, `dt` s after the last one. */
  step(w: World, dt: number): Beat[] {
    const out: Beat[] = [];
    this.pack(w, out); this.herd(w, dt, out); this.echo(w, out);
    return out;
  }

  private pack(w: World, out: Beat[]): void {
    const was = this.wolves, now = this.wolves = wolfPhase(w), r = this.rand;
    if (was !== WOLF_PHASE.none || (now !== WOLF_PHASE.follows && now !== WOLF_PHASE.hunts)) return;
    const b = w.bodies, i = b.kind.findIndex((_, k) => k >= MAX_SEATS && isGreyWolf(w, k) && alive(w, k)), at = wolvesNow(w)[0] ?? (i >= 0 ? { x: b.x[i], y: b.y[i] } : null);
    if (at) out.push({ x: at.x, y: at.y, make: () => composeWolfHowl(r) });
  }

  private herd(w: World, dt: number, out: Beat[]): void {
    const r = this.rand, rest = this.rest, seen = new Map<number, number>();
    rest.starts -= dt; rest.runs -= dt;
    for (const d of roadDeerNow(w)) {
      const was = this.deer.get(d.n); seen.set(d.n, d.does);
      if (was === undefined || was === d.does) continue;
      if (d.does === ROAD_DEER.starts && rest.starts <= 0) { rest.starts = L.starts; out.push({ x: d.x, y: d.y, group: 'attack', make: () => composeDeer('starts', r) }); }
      if ((d.does === ROAD_DEER.charges || d.does === ROAD_DEER.flees) && rest.runs <= 0) { rest.runs = L.runs; out.push({ x: d.x, y: d.y, group: 'attack', make: () => composeDeer('runs', r) }); }
    }
    this.deer = seen;
  }

  private echo(w: World, out: Beat[]): void {
    if (this.ways?.of !== w.def) this.ways = { of: w.def, ways: echoWays(w) };
    const all = echoesNow(w, this.ways.ways), stag = all.find((e) => e.who === 'stag'), was = this.fell, r = this.rand;
    this.fell = stag ? stag.does === 'falls' : null;
    if (!stag || was !== false || !this.fell) return;
    const hunter = all.find((e) => e.who === 'hunter');
    if (hunter) out.push({ x: hunter.x, y: hunter.y, make: () => composeStrike('caster', r) });
    out.push({ x: stag.x, y: stag.y, make: () => composeDeer('falls', r) });
  }
}
