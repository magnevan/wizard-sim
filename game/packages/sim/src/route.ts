/**
 * What the campaign's route gives the party, in order: Sigil from the start, but only its weapon casts (cast.ts,
 * world.ts sigilWeaponsOnly), then Life at the infirmary's well, Fire at the battery's infusion and Shield at the
 * dark pylon's well past the bridge (flame.ts), then Water at the dry basin (basin.ts) Cold at the harbor's cold store (harbor.ts), Lightning at its lighthouse (lighthouse.ts) and Earth at the quarry's hammer (quarry.ts). Arcane comes last, in the court (court-ring.ts). Each grant raises the party's pool
 * (world.ts unlock) and fills it in everyone here. why: code/2026-12-21-route-progression
 */
import { CAMPAIGN, CASTING, RUNES, WELL } from './config';
import { EL, KEYED_EL, N_EL, elementName } from './elements';
import { MAX_SEATS, concMax, runeMax, unlock, type World } from './world';

/** What each stop gives: Bindings for Sigil, runes for an element, old rune units (CASTING.concPerRune) for Shield. */
export const ROUTE = {
  // read when a stop gives it, so a tuned value counts
  get sigil(): number { return CAMPAIGN.sigil; },
  life: CAMPAIGN.life, fire: WELL.own, water: CAMPAIGN.water, cold: CAMPAIGN.cold, lightning: CAMPAIGN.lightning, earth: CAMPAIGN.earth, arcane: CAMPAIGN.arcane,
  get shield(): number { return CASTING.concMax / CASTING.concPerRune; },
};

export function grantRoute(w: World, id: number, max: number): void {
  unlock(w, id, max);
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s]) continue;
    if (id === EL.shield) w.seats.conc[s] = concMax(w, s);
    else if (id !== EL.sigil) w.seats.runes[s * N_EL + id - 1] = runeMax(w, s, id);
  }
}

/** Free play, for testing: every element at the config's pools and all of Sigil. */
export function grantEverything(w: World): void {
  if (!w.party) return;
  w.party.sigilFull[0] = 1;
  for (let id = 1; id <= KEYED_EL; id++) grantRoute(w, id, id === EL.sigil ? CASTING.bindings : id === EL.shield ? ROUTE.shield : RUNES.max[elementName(id)]);
}
