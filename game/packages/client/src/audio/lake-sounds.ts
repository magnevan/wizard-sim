/**
 * The lake and its Landlord as they are heard (sim lake.ts, landlord.ts): lanes that tear open and fall together, walls of water beside you, brass
 * arms that turn and knock home, the bell and the wave behind it, and him as he climbs out, sweeps, runs and dives. The arm coming out of
 * the ground and slipping from him are moments (scene-sounds.ts). Pure, like the set pieces: it reads the sim's state against the
 * last shown step. why: design/2026-12-29-the-land-stories-are-heard
 */
import { LAKE, LANDLORD, LORD, N_ARMS, N_DRY, airAt, armNow, dryNow, lakeX, lakeY, landlordNow, moment, underWater, waveNow, CLIMBS, type LandlordNow, type World } from '@wizard-sim/sim';
import { composeArmStops, composeArmTorn, composeArmTurns, composeBubbles, composeChurchBell, composeLakeFloods, composeLane, composeLord, composeLordSits, composeOxStep, composeRamSwing, composeTelegraph, composeWaterWalls, composeLordWave } from './recipes';
import type { Beat, Hum } from './set-pieces';
import type { Listener, Rand } from './variation';

/** Where the bell hangs, as far as the ear goes: over the square's north side, toward the church. (All of these from the lake's middle.) */
const BELL = { x: LAKE.square.x, y: LAKE.square.y - 14 };
/** Where the square is heard to go under: at the foot of the church, where everybody stands by then. */
const FLOOD = { x: LAKE.square.x, y: LAKE.square.y - 16 };
const inLake = (w: World, p: { x: number; y: number }): { x: number; y: number } => ({ x: lakeX(w, p.x), y: lakeY(w, p.y) });
export const LAKE_SOUNDS = {
  /** How far open a falling lane still is as its walls meet with a slap. */
  meets: 0.3,
  /** u from you to the nearest water within which its walls are heard. */
  walls: 14,
  /** s an arm goes on being heard after it last turned, s it must have turned for its stop to be heard, and s between two stops. */
  turns: 0.12, long: 0.35, stops: 0.8,
  /** u between two of his steps, and u in front of where it starts that the wave is heard to roll. */
  stride: 3.2, rolls: 8,
} as const;
const O = LAKE_SOUNDS;
/** What he runs in, out of the water. */
const RUNS: ReadonlySet<number> = new Set([LORD.comes, LORD.runs, LORD.charges]);
interface Arm { x: number; y: number; a: number; /** s it has turned, and s until it counts as standing. */ turned: number; left: number }

interface Seen { open: number[]; does: number; t: number; round: number; rolls: boolean; x: number; y: number }

export class LakeSounds {
  private was: Seen | null = null;
  /** The arms that stand, and the one on the ground. */
  private arms: (Arm | null)[] = [];
  private rest = 0;
  private walked = 0;

  constructor(private rand: Rand) {}

  reset(): void { this.was = null; this.arms = []; this.rest = this.walked = 0; }

  /** After each shown step, `dt` s after the last one. */
  step(w: World, dt: number): Beat[] {
    if (!w.lake) { this.was = null; return []; }
    const r = this.rand, was = this.was, out: Beat[] = [], open = Array.from({ length: N_DRY }, (_, k) => dryNow(w, k).open), lord = landlordNow(w), wave = waveNow(w), b = w.bodies;
    if (was) {
      // (all by what has changed, not by the step's notes: a friend's late input can put those in a step that is never shown. More than a little in one step is the room set anew)
      const moved = (k: number): number => { const by = open[k] - was.open[k]; return Math.abs(by) < 0.1 ? by : 0; }, shapes = open.map((_, k) => k), lane = (k: number, what: 'opens' | 'shuts'): void => { const { x, y } = dryNow(w, k); out.push({ x, y, make: () => composeLane(what, r) }); };
      // (two at once are one sound)
      const opens = shapes.find((k) => was.open[k] === 0 && moved(k) > 0), shuts = shapes.find((k) => was.open[k] >= O.meets && open[k] < O.meets && moved(k) < 0);
      if (opens !== undefined) lane(opens, 'opens');
      if (shuts !== undefined) lane(shuts, 'shuts');
      if (lord && lord.body >= 0) this.lord(w, lord, was, out);
    }
    if (wave && wave.gone > 0 && was && !was.rolls) out.push({ x: wave.x + wave.ux * O.rolls, y: wave.y + wave.uy * O.rolls, make: () => composeLordWave('rolls', r) });
    this.turning(w, dt, out);
    this.was = { open, does: lord?.does ?? 0, t: lord?.t ?? 0, round: lord?.round ?? 0, rolls: !!wave && wave.gone > 0, x: lord && lord.body >= 0 ? b.x[lord.body] : 0, y: lord && lord.body >= 0 ? b.y[lord.body] : 0 };
    return out;
  }

  private lord(w: World, now: LandlordNow, was: Seen, out: Beat[]): void {
    const r = this.rand, does = now.does, x = w.bodies.x[now.body], y = w.bodies.y[now.body], d = Math.hypot(x - was.x, y - was.y), begins = (what: number): boolean => does === what && was.does !== what, bell = LANDLORD.waits - LANDLORD.bell;
    if (begins(LORD.bell) || (does === LORD.waits && was.does === LORD.waits && was.t < bell && now.t >= bell)) out.push({ ...inLake(w, BELL), make: () => composeChurchBell(r) });
    if (begins(LORD.piles)) { const wave = waveNow(w); out.push({ x: wave?.x ?? x, y: wave?.y ?? y, make: () => composeLordWave('piles', r) }); }
    if (begins(LORD.climbs)) out.push({ x, y, make: () => composeLord('climbs', r) });
    if (begins(LORD.draws)) out.push({ x, y, group: 'attack', make: () => composeTelegraph('brute', r) });
    if (begins(LORD.winded)) out.push({ x, y, group: 'attack', make: () => composeRamSwing(r) });
    if (begins(LORD.drops)) out.push({ x, y, make: () => composeLord('dives', r) });
    if (does === LORD.beaten && was.does === LORD.beaten && was.t < LANDLORD.staggers && now.t >= LANDLORD.staggers) out.push({ x, y, make: () => composeLordSits(r) });
    // (seen once already, nothing stands still for it: the arm is out of the ground, or on it, at once)
    if (begins(LORD.grips) && !moment(w)) out.push({ x, y, make: () => composeArmTorn(now.round === 0 ? 'loose' : 'drops', r) });
    if (was.does === LORD.grips && was.round === 0 && now.round === 1) out.push({ ...inLake(w, FLOOD), make: () => composeLakeFloods(r) });
    if (RUNS.has(does) && d < 1 && !underWater(w, x, y) && (this.walked += d) >= O.stride) { this.walked = 0; out.push({ x, y, group: 'foot', make: () => composeOxStep(r) }); }
  }

  private turning(w: World, dt: number, out: Beat[]): void {
    const lies = landlordNow(w)?.fallen;
    this.rest -= dt;
    for (let k = 0; k <= N_ARMS; k++) {
      const { there, x, y, a } = k < N_ARMS ? armNow(w, k) : { there: lies !== undefined, ...inLake(w, LAKE.square), a: lies ?? 0 }, q = this.arms[k];
      if (!there || !q) { this.arms[k] = there ? { x, y, a, turned: 0, left: 0 } : null; continue; }
      const by = Math.abs(((a - q.a + 1.5) % 1) - 0.5);
      q.a = a;
      // (it is set to somebody's aim at once as they take hold of it: a jump is no turning)
      if (by > 1e-6 && by < 0.01) { q.left = O.turns; q.turned += dt; continue; }
      if (q.left <= 0 || (q.left -= dt) > 0) continue;
      if (q.turned >= O.long && this.rest <= 0) { this.rest = O.stops; out.push({ x, y, make: () => composeArmStops(this.rand) }); }
      q.turned = 0;
    }
  }

  /** The water beside you, the arms that turn, and the bubbles over him. */
  hums(w: World, l: Listener): Hum[] {
    if (!w.lake) return [];
    const out: Hum[] = [], lord = landlordNow(w), near = 1 - Math.max(0, airAt(w, l.cx, l.cy)) / O.walls;
    if (near > 0) out.push({ id: 'lake|walls', x: l.cx, y: l.cy, gain: near, plan: () => composeWaterWalls(this.rand) });
    this.arms.forEach((q, k) => { if (q && q.left > 0 && q.turned > 0.1) out.push({ id: `lake|arm-${k}`, x: q.x, y: q.y, gain: 1, plan: () => composeArmTurns(this.rand) }); });
    if (lord?.does === LORD.bubbles) { const [x, y] = CLIMBS[lord.spot]; out.push({ id: 'lake|bubbles', ...inLake(w, { x, y }), gain: Math.min(1, 0.5 + lord.t / 1.1), plan: () => composeBubbles(this.rand) }); }
    return out;
  }
}
