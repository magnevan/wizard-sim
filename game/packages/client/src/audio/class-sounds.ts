/**
 * The evening class as it is heard (sim class.ts, lessons.ts). Its last fight: the school bell, a row about to cast, Vidar's Shield as it breaks and closes, chalk off the
 * roof, and his Arcane drawn in and let go; what he casts himself is with the other casters. Along the roads: pupils who are about to cast, a rod
 * filled at its crystal, and all of a class's rods going dark once it is beaten. Pure, like the set pieces: it reads the sim's state and the step's events. why: design/2026-12-29-the-land-stories-are-heard
 */
import { EL, EV, MAX_BODIES, MAX_SEATS, ROW, ROW_EL, T, castNow, closedNow, crystalsNow, rodNow, type SimEvent, type World } from '@wizard-sim/sim';
import { composeArcaneGathers, composeArcaneLetsGo, composeChalkLands, composeCaster, composeGlassDome, composeRodFills, composeRodsDark, composeSchoolBell } from './recipes';
import type { Beat } from './set-pieces';
import type { Rand } from './variation';

/** The panes of his Shield as it breaks are one sound here. */
export const toldByClass = (w: World, e: SimEvent): boolean => !!w.klass && e.kind === 'burst' && e.ev === EV.wallBreak && w.events.some((q) => q.kind === 'note' && q.ev === EV.vidarOpens && q.amount === 1 && q.who === e.who);

/** u from where a pupil's spell is marked within which it is a warning to you. */
const AIMED = 3;
/** s between two times that one pupil's rod is heard to be filled. */
const FILLS = 5;

export class ClassSounds {
  /** The last shown step's: who was casting, whose rod was being filled, which classes were closed, and which crystals stood where. */
  private was: { casts: Uint8Array; fills: Uint8Array; closed: number; stood: ReturnType<typeof crystalsNow> } | null = null;

  /** By pupil: the tick their rod was last heard to be filled. */
  private heard = new Map<number, number>();

  constructor(private rand: Rand) {}

  reset(): void { this.was = null; this.heard.clear(); }

  /** After each shown step. */
  step(w: World): Beat[] {
    // (the numbers of these notes are other stories' too)
    if (!w.klass) { this.was = null; return []; }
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
    this.pupils(w, out);
    return out;
  }

  /** By what has changed, not by the step's notes: a friend's late input can put those in a step that is never shown. */
  private pupils(w: World, out: Beat[]): void {
    const b = w.bodies, r = this.rand, told = new Set<string>(), was = this.was, now = { casts: new Uint8Array(MAX_BODIES), fills: new Uint8Array(MAX_BODIES), closed: w.trip ? closedNow(w) : 0, stood: crystalsNow(w) };
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      const rod = rodNow(w, i), cast = castNow(w, i), x = b.x[i], y = b.y[i];
      now.casts[i] = cast ? 1 : 0; now.fills[i] = rod && rod.fills > 0 && rod.row !== ROW.earth ? 1 : 0; // (on the cliff's road there is no crystal: they only get their breath back)
      if (cast && was && !was.casts[i]) {
        const el = ROW_EL[cast.row], aimed = nearestTo(w, cast.x, cast.y), key = `${cast.row}|${aimed}`;
        // (a row in the mine winds up as one: once for each of you it means)
        if (!told.has(key)) { told.add(key); out.push({ x, y, group: 'attack', aimed, make: () => composeCaster(el === EL.water ? 'water' : el === EL.earth ? 'earth' : 'cold', r) }); }
      }
      // (a blow has them begin again, over and over)
      if (now.fills[i] && was && !was.fills[i] && w.clock[0] - (this.heard.get(i) ?? -Infinity) > T(FILLS)) { this.heard.set(i, w.clock[0]); out.push({ x, y, make: () => composeRodFills(r) }); }
    }
    if (was) for (const c of was.stood) if (now.closed & ~was.closed & (1 << c.row)) out.push({ x: c.x, y: c.y, make: () => composeRodsDark(r) });
    this.was = now;
  }
}

/** The wizard whom a spell marked at (x, y) is meant for, if any is by it. */
function nearestTo(w: World, x: number, y: number): number | undefined {
  let best: number | undefined, near = AIMED;
  for (let s = 0; s < MAX_SEATS; s++) { const d = Math.hypot(w.bodies.x[s] - x, w.bodies.y[s] - y); if (w.seats.active[s] && d < near) { near = d; best = s; } }
  return best;
}
