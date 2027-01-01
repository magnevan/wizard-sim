/** What a door to a fight (sim lobby.ts) says of it: which of the painted places is seen through it, and how the fight begins. */
import type { Challenge, Foe } from '@wizard-sim/sim';

export type Seen = 'road' | 'bows' | 'dead' | 'brutes' | 'rule';
const DEAD: readonly Foe[] = ['skeleton', 'dead knight', 'necromancer'], BIG: readonly Foe[] = ['brute', 'brute with rider', 'dead knight', 'cult bruiser', 'wheel bearer'];

/** The place behind the door: a fight with a rule of its own has its own, and of the others whoever there are most of says. */
export function seenThrough(f: Challenge): Seen {
  if (f.rule || f.twist) return 'rule';
  const all = f.groups.flatMap((g) => g.who.map(([who]) => who)), share = (of: readonly Foe[]): number => all.filter((q) => of.includes(q)).length / all.length;
  return share(DEAD) > 0.4 ? 'dead' : share(['archer', 'ballista']) >= 0.3 ? 'bows' : share(BIG) >= 0.25 ? 'brutes' : 'road';
}

/** What they will have time for: known before anybody walks in. */
export const howItBegins = (f: Challenge): string =>
  f.push ? 'You walk on, and they come at you' : f.sudden ? 'It begins at once' : f.ready !== undefined ? `You have ${f.ready} s to get ready` : 'They wait until you walk up';
