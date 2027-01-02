/** What a door to a fight (sim lobby.ts) says of it: which of the painted places is seen through it, and how the fight begins. */
import type { Challenge, Foe } from '@wizard-sim/sim';

/** What is written on a door of how this player rated the fight behind it, if they did (challenge-panel.ts knows). */
export const doorNote: { of: (f: Challenge) => string | undefined } = { of: () => undefined };

export type Seen = 'road' | 'bows' | 'dead' | 'brutes' | 'rule' | 'street' | 'crossing';
const DEAD: readonly Foe[] = ['skeleton', 'dead knight', 'necromancer'], BIG: readonly Foe[] = ['brute', 'brute with rider', 'dead knight', 'cult bruiser', 'wheel bearer'];

/** The places that suit a fight, the best first, and none that doesn't: one with a rule of its own, or hedges of thorns, has the stone in its thorn garden, a town or a crossing says itself, and of the others whoever there are most of says. */
export function seenThrough(f: Challenge): Seen[] {
  const all = f.groups.flatMap((g) => g.who.map(([who]) => who)), share = (of: readonly Foe[]): number => all.filter((q) => of.includes(q)).length / Math.max(1, all.length);
  const fits: Readonly<Record<Seen, number>> = { rule: f.rule || f.twist ? 9 : f.thorns ? 2 : 0, street: f.place === 'town' || f.place === 'village' ? 3 : 0, dead: share(DEAD) * 1.25, crossing: f.place === 'crossroads' ? 0.7 : 0,
    bows: Math.max(share(['archer', 'ballista']) * 1.6, share(DEAD) ? 0 : 0.4), brutes: share(BIG) * 2, road: 0.5 };   // (bows: a goblins' palisade, which suits any of theirs)
  return (Object.keys(fits) as Seen[]).filter((s) => fits[s] > 0.25).sort((a, b) => fits[b] - fits[a]);
}

/** What they will have time for: known before anybody walks in. */
export const howItBegins = (f: Challenge): string =>
  f.push ? 'You walk on, and they come at you' : f.sudden ? 'It begins at once' : f.ready !== undefined ? `You have ${f.ready} s to get ready` : 'They wait until you walk up';
