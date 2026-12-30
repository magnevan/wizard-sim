/**
 * The old stones (sim stag.ts) as they are heard, all of it in sounds the roads already have: a lamp put out or catching, the stag as it hits
 * a stone, wolves gathering out of the dark, and the antlers coming off the goblins' shaman. Pure, like the set pieces: it reads the sim's state against the last shown step.
 */
import { ARCH, DEER_DOES, KIND, MAX_SEATS, STAG_PHASE, THING, deerNow, glowsNow, moment, stagPhase, stagT, thingOf, type World } from '@wizard-sim/sim';
import { composeAntlersFall, composeLampCatch, composeLampOut, composeRockBreak, composeShadesCome } from './recipes';
import type { Beat } from './set-pieces';
import type { Rand } from './variation';

export class StagSounds {
  private was: { lit: boolean[]; lay: boolean; wolves: number; t: number; worn: boolean } | null = null;
  constructor(private rand: Rand) {}
  reset(): void { this.was = null; }

  /** After each shown step. */
  step(w: World): Beat[] {
    if (!w.stag) { this.was = null; return []; }
    const b = w.bodies, r = this.rand, was = this.was, out: Beat[] = [], lamps = glowsNow(w), stag = deerNow(w, 0), lay = stag.does === DEER_DOES.lies;
    let wolves = 0, last = -1;
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.wolf) { wolves++; last = i; }
    // (a round that starts over lights them all: nobody lit those. As the stag has its antlers again they catch one by one: scene-sounds.ts; or, where nobody stands still for that, all with one sound)
    const changed = was && moment(w)?.name !== 'whole' && (stagT(w) >= was.t || stagPhase(w) === STAG_PHASE.over) ? lamps.filter((l, n) => l.lit !== was.lit[n]) : [];
    if (changed.length) { const [l] = changed; out.push({ x: l.x, y: l.y, make: () => (l.lit ? composeLampCatch(r) : composeLampOut(r)) }); }
    if (was && lay && !was.lay) out.push({ x: stag.x, y: stag.y, make: () => composeRockBreak(r) });
    if (was && wolves > was.wolves) out.push({ x: b.x[last], y: b.y[last], make: () => composeShadesCome(r) });
    // (he wears them for as long as they are `fixed`)
    const antlers = thingOf(w, THING.antlers), worn = !!antlers?.fixed;
    if (antlers && was?.worn && !worn && stagPhase(w) !== STAG_PHASE.over) out.push({ x: antlers.x, y: antlers.y, make: () => composeAntlersFall(r) });
    this.was = { lit: lamps.map((l) => l.lit), lay, wolves, t: stagT(w), worn };
    return out;
  }
}
