/**
 * The lake and its Landlord as they are heard (sim lake.ts, landlord.ts): lanes that tear open and fall together, walls of water beside you, brass
 * arms that turn and knock home, the bell and the wave behind it, and him as he climbs out, sweeps, runs and dives. The arm coming out of
 * the ground and slipping from him are moments (scene-sounds.ts). Pure, like the set pieces: it reads the sim's state against the
 * last shown step. why: design/2026-12-29-the-land-stories-are-heard
 */
import { EV, LAKE, LORD, N_ARMS, N_DRY, airAt, armNow, dryNow, landlordNow, moment, underWater, waveNow, CLIMBS, type World } from '@wizard-sim/sim';
import { composeArmStops, composeArmTorn, composeArmTurns, composeBubbles, composeChurchBell, composeLakeFloods, composeLane, composeLord, composeLordSits, composeOxStep, composeRamSwing, composeTelegraph, composeWaterWalls, composeLordWave } from './recipes';
import type { Beat, Hum } from './set-pieces';
import type { Listener, Rand } from './variation';

/** Where the bell hangs, as far as the ear goes: over the square's north side, toward the church. */
const BELL = { x: LAKE.square.x, y: LAKE.square.y - 14 };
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

export class LakeSounds {
  private was: { open: number[]; does: number; rolls: boolean; x: number; y: number } | null = null;
  /** The shapes that are let go of, until their walls meet. */
  private closing = new Set<number>();
  /** The arms that stand, and the one on the ground. */
  private arms: (Arm | null)[] = [];
  private rest = 0;
  private walked = 0;

  constructor(private rand: Rand) {}

  reset(): void { this.was = null; this.closing.clear(); this.arms = []; this.rest = this.walked = 0; }

  /** After each shown step, `dt` s after the last one. */
  step(w: World, dt: number): Beat[] {
    if (!w.lake) { this.was = null; return []; }
    const r = this.rand, was = this.was, out: Beat[] = [], open = Array.from({ length: N_DRY }, (_, k) => dryNow(w, k).open), lord = landlordNow(w), wave = waveNow(w), b = w.bodies;
    let opened = false;
    for (const e of w.events) {
      if (e.kind !== 'note') continue;
      const { x, y, amount: k = 0 } = e;
      // (two at once are one sound)
      if (e.ev === EV.lakeOpens) { this.closing.delete(k); if (!opened) { opened = true; out.push({ x, y, make: () => composeLane('opens', r) }); } }
      else if (e.ev === EV.lakeCloses) this.closing.add(k);
      else if (e.ev === EV.lakeBell) out.push({ ...BELL, make: () => composeChurchBell(r) });
      else if (e.ev === EV.lakeWave) out.push({ x, y, make: () => composeLordWave('piles', r) });
      else if (e.ev === EV.lakeFloods) { this.closing.clear(); out.push({ x, y, make: () => composeLakeFloods(r) }); }
      else if (e.ev === EV.lakeArmTorn && moment(w)?.name !== 'armTorn') out.push({ x, y, make: () => composeArmTorn('loose', r) });
      else if (e.ev === EV.lakeArmSlips && moment(w)?.name !== 'armSlips') out.push({ x, y, make: () => composeArmTorn('drops', r) });
      else if (e.ev === EV.lakeClimbs) out.push({ x, y, make: () => composeLord('climbs', r) });
      else if (e.ev === EV.lakeSweep) out.push({ x, y, group: 'attack', make: () => composeRamSwing(r) });
      else if (e.ev === EV.lakeDrops) out.push({ x, y, make: () => composeLord('dives', r) });
      else if (e.ev === EV.lakeBeaten) out.push({ x, y, make: () => composeLordSits(r) });
    }
    for (const k of this.closing) {
      if (open[k] >= O.meets) continue;
      this.closing.delete(k);
      // (all of it gone in one step is the room set anew)
      if (was && was.open[k] >= O.meets && was.open[k] - open[k] < 0.1) { const q = dryNow(w, k); out.push({ x: q.x, y: q.y, make: () => composeLane('shuts', r) }); }
    }
    if (wave && wave.gone > 0 && was && !was.rolls) out.push({ x: wave.x + wave.ux * O.rolls, y: wave.y + wave.uy * O.rolls, make: () => composeLordWave('rolls', r) });
    if (lord && lord.body >= 0) {
      const x = b.x[lord.body], y = b.y[lord.body], d = was ? Math.hypot(x - was.x, y - was.y) : 0;
      if (lord.does === LORD.draws && was && was.does !== LORD.draws) out.push({ x, y, group: 'attack', make: () => composeTelegraph('brute', r) });
      if (RUNS.has(lord.does) && d < 1 && !underWater(w, x, y) && (this.walked += d) >= O.stride) { this.walked = 0; out.push({ x, y, group: 'foot', make: () => composeOxStep(r) }); }
    }
    this.turning(w, dt, out);
    this.was = { open, does: lord?.does ?? 0, rolls: !!wave && wave.gone > 0, x: lord && lord.body >= 0 ? b.x[lord.body] : 0, y: lord && lord.body >= 0 ? b.y[lord.body] : 0 };
    return out;
  }

  private turning(w: World, dt: number, out: Beat[]): void {
    const lies = landlordNow(w)?.fallen;
    this.rest -= dt;
    for (let k = 0; k <= N_ARMS; k++) {
      const { there, x, y, a } = k < N_ARMS ? armNow(w, k) : { there: lies !== undefined, ...LAKE.square, a: lies ?? 0 }, q = this.arms[k];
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
    if (lord?.does === LORD.bubbles) { const [x, y] = CLIMBS[lord.spot]; out.push({ id: 'lake|bubbles', x, y, gain: Math.min(1, 0.5 + lord.t / 1.1), plan: () => composeBubbles(this.rand) }); }
    return out;
  }
}
