import { ARCH, FOE_ARCH, STOP_PHASE, challengeNow, foesAt, inLobby, stopsNow, type Foe, type World } from '@wizard-sim/sim';

/** Every kind of enemy a made fight names, whichever of its parts they come by: all of those list them as [who, x, y]. */
export function foesOf(fight: unknown, found = new Set<number>()): Set<number> {
  if (Array.isArray(fight) && typeof fight[1] === 'number' && Object.hasOwn(FOE_ARCH, fight[0])) found.add(FOE_ARCH[fight[0] as Foe]);
  else if (fight && typeof fight === 'object') for (const part of Object.values(fight)) foesOf(part, found);
  return found;
}
let last: { fight: unknown; kinds: Set<number> } | null = null;

/** The warband, who come anywhere else (the opening, the practice ground's waves). */
const WARBAND: readonly number[] = [ARCH.swarmer, ARCH.caster, ARCH.brute, ARCH.shieldbearer, ARCH.grabber];

/** The kinds of enemy (ARCH) that may yet come where the wizards are: in the fight being played, at the stops of a road through the wilds, or the warband. */
export function foesAhead(w: World): Iterable<number> {
  const fight = challengeNow(w)?.fight;
  if (fight) return (last?.fight === fight ? last : (last = { fight, kinds: foesOf(fight) })).kinds;
  if (!w.trip) return w.mode.id === 'challenge' || inLobby(w) ? [] : WARBAND;
  const kinds = new Set<number>();
  for (const s of stopsNow(w)) if (s.phase === STOP_PHASE.laid || s.phase === STOP_PHASE.fight) for (const { arch } of foesAt(w, s.k)) kinds.add(arch);
  return kinds;
}
