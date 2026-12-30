/**
 * The land of "The supper bell" as it is heard beside the knocks and the troll's blows (sim bell-land.ts; those are bell-sounds.ts): Kaja's quilt pulled at, the sledge full of
 * goats, the troll's pot, its supper, the two dead watchmen, and, once all of it is over, four knocks from somewhere outside the land.
 * Pure, like the set pieces: it reads the sim's state against the last shown step. why: design/2026-12-29-the-land-stories-are-heard
 */
import { ARCH, BELL_LINK, MAX_SEATS, POT, TROLL, archesAll, bellSite, inBell, loadNow, markerOf, potNow, quiltOff, taleEnded, trollNow, watchmanLies, type World } from '@wizard-sim/sim';
import { composeDeadRise, composeFarKnocks, composeGoats, composeSupperPot, composeQuilt, composeSledge, composeSledgeDrag, composeTroll, composeWatchmanFalls } from './recipes';
import type { Beat, Hum } from './set-pieces';
import type { Rand } from './variation';

export const BELL_LAND_SOUNDS = {
  /** s between two tugs at the quilt, two mouthfuls of its supper, two bleats from the sledge, and two pulls at the pot while it eats: at least, and at most. */
  tugs: [0.9, 1.5], eats: [2.1, 3.1], bleats: [1.8, 4.5], pulls: [0.9, 1.4],
  /** u from you that the goats are heard. */
  near: 26,
  /** The four knocks: u from the washtub that you have to be, s of quiet there first, and u north of you that they come from. */
  four: { near: 16, quiet: 16, off: 9 },
} as const;
const O = BELL_LAND_SOUNDS;
type Pt = { x: number; y: number };
type Loop = 'tugs' | 'eats' | 'bleats' | 'pulls';
interface Seen { sledge: Pt | undefined; pot: Pt | undefined; quilt: number; is: number; taken: number; /** The bodies of the watchmen who lie there. */ lies: number[] }

function watchmen(w: World): number[] {
  const out: number[] = [];
  for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.arch[i] === ARCH.deadKnight && watchmanLies(w, i)) out.push(i);
  return out;
}

export class BellLandSounds {
  private was: Seen | null = null;
  private wait: Record<Loop, number> = { tugs: 0, eats: 0, bleats: 0, pulls: 0 };
  /** s you have been by the washtub, and whether the four knocks have been heard. */
  private quiet = 0;
  private knocked = false;
  private drags: Pt | null = null;

  constructor(private rand: Rand) {}

  reset(): void { this.was = this.drags = null; this.quiet = 0; this.knocked = false; this.wait = { tugs: 0, eats: 0, bleats: 0, pulls: 0 }; }

  /** After each shown step, `dt` s after the last one. `me`: the seat it is heard by, or -1. */
  step(w: World, dt: number, me: number): Beat[] {
    if (!inBell(w)) { this.reset(); return []; }
    const r = this.rand, b = w.bodies, was = this.was, out: Beat[] = [], pot = potNow(w), troll = trollNow(w);
    const near = (p: Pt, u: number): boolean => me >= 0 && Math.hypot(p.x - b.x[me], p.y - b.y[me]) < u;
    const again = (what: Loop, on: boolean): boolean => { this.wait[what] -= dt; if (!on || this.wait[what] > 0) return false; const [a, z] = O[what]; this.wait[what] = a + (z - a) * r(); return true; };
    const now: Seen = { sledge: loadNow(w, 'goatroad'), pot: loadNow(w, 'trollpot'), quilt: quiltOff(w), is: pot?.is ?? POT.theirs, taken: pot?.taken ?? 0, lies: watchmen(w) };
    this.was = now;
    if (!was) return out;
    // (by the state and not by the sim's notes: a friend's late input can put a note in a step that is never shown)
    for (const i of now.lies) if (!was.lies.includes(i)) out.push({ x: b.x[i], y: b.y[i], make: () => composeWatchmanFalls(r) });
    // (not when both are dead at last, nor when the party has gone and left him lying)
    for (const i of was.lies) if (!now.lies.includes(i) && b.arch[i] === ARCH.deadKnight && b.hp[i] > 1) out.push({ x: b.x[i], y: b.y[i], make: () => composeDeadRise(r) });
    if (pot && ((was.is === POT.theirs && now.is === POT.back) || (was.is === POT.eaten && now.is === POT.empty))) out.push({ x: pot.x, y: pot.y, make: () => composeSupperPot('set', r) });
    // (they have it, and he is not pleased; with the party gone he is gone too, and nobody has taken anything)
    if (pot && troll && was.is === POT.eaten && now.is === POT.back) out.push({ x: pot.x, y: pot.y, make: () => composeSupperPot('drops', r) }, { x: b.x[troll.i], y: b.y[troll.i], group: 'attack', make: () => composeTroll('hears', r) });
    const quilt = archesAll(w).find((a) => a.id === 'quilt');
    if (quilt && again('tugs', now.quilt > was.quilt && now.quilt < 1)) out.push({ x: quilt.x + BELL_LINK.x, y: quilt.y + BELL_LINK.y, make: () => composeQuilt('tug', r) });
    if (was.sledge && !now.sledge) { const { x, y } = was.sledge; out.push({ x, y, make: () => composeSledge('stop', r) }, { x, y, make: () => composeGoats('loose', r) }); }
    this.drags = now.sledge && was.sledge && Math.hypot(now.sledge.x - was.sledge.x, now.sledge.y - was.sledge.y) > 1e-4 ? now.sledge : null;
    if (now.sledge && near(now.sledge, O.near) && again('bleats', true)) out.push({ ...now.sledge, group: 'foot', make: () => composeGoats('bleat', r) });
    if (was.pot && !now.pot) out.push({ x: was.pot.x, y: was.pot.y, make: () => composeSupperPot('drops', r) });
    if (pot && again('pulls', pot.is === POT.eaten && now.taken > was.taken)) out.push({ x: pot.x, y: pot.y, group: 'attack', make: () => composeSupperPot('pulled', r) });
    if (pot && again('eats', pot.is === POT.eaten && pot.eaten > 0 && troll?.does === TROLL.eats)) out.push({ x: pot.x, y: pot.y, make: () => composeTroll('eats', r) });
    this.outside(w, dt, me, near, out);
    return out;
  }

  /** Four slow knocks, once, for whoever has stayed a while by the washtub when it is all over. Only the dead watchmen use four. */
  private outside(w: World, dt: number, me: number, near: (p: Pt, u: number) => boolean, out: Beat[]): void {
    const tub = this.knocked || !taleEnded(w) ? undefined : markerOf(w.def, 'thursday-troll');
    if (!tub || !near(tub, O.four.near)) { this.quiet = 0; return; }
    if ((this.quiet += dt) < O.four.quiet) return;
    this.knocked = true;
    out.push({ x: w.bodies.x[me], y: w.bodies.y[me] - O.four.off, make: () => composeFarKnocks(this.rand) });
  }

  /** The runners under the goats, for as long as somebody pulls them. */
  hums(): Hum[] { return this.drags ? [{ id: 'goats|drag', ...this.drags, gain: 1, plan: () => composeSledgeDrag(this.rand) }] : []; }
}
/** Where a wizard hears the troll set out from, by the arch it is called to: on its side of it, and not so far off that nobody would hear it at all. */
export function calledFrom(w: World, arch: number, x: number, y: number, most = 14): Pt {
  const a = bellSite(w).arches[arch];
  if (!a) return { x, y };
  const d = Math.hypot(x - a.x, y - a.y), k = d > most ? most / d : 1;
  return { x: a.x + (x - a.x) * k, y: a.y + (y - a.y) * k };
}
