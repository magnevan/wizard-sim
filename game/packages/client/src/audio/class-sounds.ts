/**
 * The last fight of the evening class as it is heard (sim class.ts): the school bell, Vidar's Shield as
 * it breaks and closes, chalk off the roof, and his Arcane drawn in and let go. What his class casts is with the other casters. Pure, like the set pieces:
 * it reads the sim's state and the step's events. why: design/2026-12-29-the-land-stories-are-heard
 */
import { EV, type SimEvent, type World } from '@wizard-sim/sim';
import { composeArcaneGathers, composeArcaneLetsGo, composeChalkLands, composeGlassDome, composeSchoolBell } from './recipes';
import type { Beat } from './set-pieces';
import type { Rand } from './variation';

/** The panes of his Shield as it breaks are one sound here. */
export const toldByClass = (w: World, e: SimEvent): boolean => !!w.klass && e.kind === 'burst' && e.ev === EV.wallBreak && w.events.some((q) => q.kind === 'note' && q.ev === EV.vidarOpens && q.amount === 1 && q.who === e.who);

export class ClassSounds {
  constructor(private rand: Rand) {}

  /** After each shown step. */
  step(w: World): Beat[] {
    // (the numbers of these notes are other stories' too)
    if (!w.klass) return [];
    const r = this.rand, out: Beat[] = [];
    for (const e of w.events) {
      if (e.kind !== 'note') continue;
      const { x, y } = e;
      if (e.ev === EV.classBell) out.push({ x, y, make: () => composeSchoolBell(r) });
      else if (e.ev === EV.vidarShuts) out.push({ x, y, make: () => composeGlassDome('shuts', r) });
      else if (e.ev === EV.vidarOpens && e.amount === 1) out.push({ x, y, make: () => composeGlassDome('breaks', r) });
      else if (e.ev === EV.chalkLands) out.push({ x, y, make: () => composeChalkLands(r) });
      else if (e.ev === EV.vidarGlows) out.push({ x, y, group: 'attack', make: () => composeArcaneGathers(r) });
      else if (e.ev === EV.vidarBlast) out.push({ x, y, make: () => composeArcaneLetsGo(r) });
    }
    return out;
  }
}
