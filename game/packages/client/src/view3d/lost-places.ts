import { challengeNow, type World } from '@wizard-sim/sim';

/** The looks of places that couldn't be had (places.ts): their fights' walls are drawn as raised rock, so that nobody runs into what isn't seen. */
export const lostPlaces = new Set<string>();
/** Has this world's fight a place of its own, drawn or on its way? */
export function hasPlace(w: World): boolean { const look = challengeNow(w)?.fight.look; return !!look && !lostPlaces.has(look); }
