/**
 * The long furrow as it is heard (sim furrow-yard.ts, roots.ts, boars.ts): the yoke's roots going into the ground, drawn tight and cut,
 * pods, and hedge boars' thorns. What walkers do when they strike is with the other enemies (enemy-voices.ts). Pure, like the set pieces: it reads the sim's state against the last shown step.
 * why: design/2026-12-29-the-land-stories-are-heard
 */
import { AI, ARCH, EV, KIND, MAX_SEATS, MAX_WALLS, ROOT_IS, YOKE_PHASE, boarThorns, oxNow, yokeNow, type OxNow, type World } from '@wizard-sim/sim';
import { composePod, composeRoot, composeThorns, composeYokeBreaks } from './recipes';
import type { Beat } from './set-pieces';
import type { Rand } from './variation';

export const FURROW_SOUNDS = {
  /** s between two stretches of a boar's thorns that are heard to come up. */
  thorns: 0.25,
  /** s a root has to have hung slack before it is heard drawing tight again. */
  slack: 0.6,
} as const;
const F = FURROW_SOUNDS;

interface Root { is: number; x: number; y: number }
interface Seen { roots: Map<number, Root>; cut: number; phase: number; kind: Uint8Array; arch: Uint8Array; ai: Uint8Array; walls: Uint8Array }

export class FurrowSounds {
  private was: Seen | null = null;
  private grew = 0;
  /** s that each root has hung slack, by its number. */
  private slack = new Map<number, number>();

  constructor(private rand: Rand) {}

  reset(): void { this.was = null; this.grew = 0; this.slack.clear(); }

  /** After each shown step, `dt` s after the last one. */
  step(w: World, dt: number): Beat[] {
    const b = w.bodies, r = this.rand, was = this.was, out: Beat[] = [], ox = oxNow(w), yoke = yokeNow(w);
    const now: Seen = {
      roots: new Map(yoke?.roots.map((q) => [q.k, { is: q.is, x: q.x, y: q.y }])), cut: yoke?.cut ?? 0, phase: yoke?.phase ?? 0,
      kind: Uint8Array.from(b.kind), arch: Uint8Array.from(b.arch), ai: Uint8Array.from(b.ai), walls: new Uint8Array(MAX_WALLS),
    };
    for (let k = 0; k < MAX_WALLS; k++) now.walls[k] = boarThorns(w, k) ? 1 : 0;
    if (was) {
      if (yoke) this.yoke(w, dt, ox, yoke, now, was, out);
      this.bodies(w, now, was, out);
      this.grew -= dt;
      const fresh = now.walls.findIndex((v, k) => v > 0 && !was.walls[k]);
      if (fresh >= 0 && this.grew <= 0) { const wl = w.walls; this.grew = F.thorns; out.push({ x: (wl.x1[fresh] + wl.x2[fresh]) / 2, y: (wl.y1[fresh] + wl.y2[fresh]) / 2, make: () => composeThorns('grow', r) }); }
    }
    this.was = now;
    return out;
  }

  private yoke(w: World, dt: number, ox: OxNow | null, q: NonNullable<ReturnType<typeof yokeNow>>, now: Seen, was: Seen, out: Beat[]): void {
    const r = this.rand, at = ox?.chest ?? [0, 0];
    let bites = false;
    for (const root of q.roots) {
      // as it reaches the ground (several go down at once as a round begins: one sound for them)
      if (root.is >= ROOT_IS.holds && (was.roots.get(root.k)?.is ?? 0) < ROOT_IS.holds && !bites) { bites = true; out.push({ x: root.x, y: root.y, make: () => composeRoot('bite', r) }); }
      const slack = this.slack.get(root.k) ?? 0;
      if (!root.taut) this.slack.set(root.k, slack + dt);
      else { if (slack > F.slack && root.is >= ROOT_IS.holds) { const x = (root.x + at[0]) / 2, y = (root.y + at[1]) / 2; out.push({ x, y, make: () => composeRoot('taut', r) }); } this.slack.set(root.k, 0); }
    }
    if (now.cut > was.cut) { const gone = [...was.roots].find(([k]) => !now.roots.has(k))?.[1]; out.push({ x: ((gone?.x ?? at[0]) + at[0]) / 2, y: ((gone?.y ?? at[1]) + at[1]) / 2, make: () => composeRoot('snap', r) }); }
    if (now.phase === YOKE_PHASE.home && was.phase !== YOKE_PHASE.home && was.phase >= YOKE_PHASE.fights) out.push({ x: at[0], y: at[1], make: () => composeYokeBreaks(r) });
  }

  private bodies(w: World, now: Seen, was: Seen, out: Beat[]): void {
    const b = w.bodies, r = this.rand;
    let dropped = false;
    for (let i = MAX_SEATS; i < b.kind.length; i++) {
      if (b.kind[i] !== KIND.enemy || b.arch[i] !== ARCH.pod) continue;
      const fresh = was.kind[i] !== KIND.enemy || was.arch[i] !== ARCH.pod;
      if (fresh && !dropped) { dropped = true; out.push({ x: b.x[i], y: b.y[i], make: () => composePod('drop', r) }); }
      if (!fresh && b.ai[i] === AI.windup && was.ai[i] !== AI.windup) out.push({ x: b.x[i], y: b.y[i], group: 'attack', make: () => composePod('stir', r) });
    }
    for (const e of w.events) if (e.kind === 'note' && e.ev === EV.sprouts) out.push({ x: e.x, y: e.y, make: () => composePod('sprout', r) });
  }
}
