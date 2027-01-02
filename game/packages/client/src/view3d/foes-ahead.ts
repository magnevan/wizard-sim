import { ARCH, FOE_ARCH, KIND, MAX_SEATS, STOP_PHASE, challengeNow, fightBehind, foesAt, inLobby, onStep, stopsNow, type Foe, type World } from '@wizard-sim/sim';

/** Every kind of enemy a made fight names, whichever of its parts they come by: all of those list them as [who, x, y]. */
export function foesOf(fight: unknown, found = new Set<number>()): Set<number> {
  if (Array.isArray(fight) && typeof fight[1] === 'number' && Object.hasOwn(FOE_ARCH, fight[0])) found.add(FOE_ARCH[fight[0] as Foe]);
  else if (fight && typeof fight === 'object') for (const part of Object.values(fight)) foesOf(part, found);
  return found;
}
const known = new WeakMap<object, Set<number>>();
const kindsOf = (fight: object): Set<number> => { let k = known.get(fight); if (!k) known.set(fight, k = foesOf(fight)); return k; };

/** The warband, who come anywhere else (the opening, the practice ground's waves). */
const WARBAND: readonly number[] = [ARCH.swarmer, ARCH.caster, ARCH.brute, ARCH.shieldbearer, ARCH.grabber, ARCH.shaman];

/** The kinds of enemy (ARCH) that may yet come where the wizards are: in the fight being played, behind the doors of the hall that somebody stands before, at the stops of a road through the wilds, or the warband. */
export function foesAhead(w: World): Iterable<number> {
  const fight = challengeNow(w)?.fight;
  if (fight) return kindsOf(fight);
  if (!w.trip && !inLobby(w)) return w.mode.id === 'challenge' ? [] : WARBAND;
  const kinds = new Set<number>();
  if (inLobby(w)) for (let s = 0; s < MAX_SEATS; s++) {
    const door = w.seats.active[s] && w.bodies.kind[s] === KIND.wizard ? onStep(w, s) : -1, behind = door < 0 ? undefined : fightBehind(w, door);
    if (behind) for (const arch of kindsOf(behind)) kinds.add(arch);
  }
  else for (const s of stopsNow(w)) if (s.phase === STOP_PHASE.laid || s.phase === STOP_PHASE.fight) for (const { arch } of foesAt(w, s.k)) kinds.add(arch);
  return kinds;
}
