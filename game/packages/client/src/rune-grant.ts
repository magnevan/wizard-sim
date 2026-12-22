/**
 * ?runes=1: the usual rune pools (config RUNES.max) in any room, whatever its mode allows: the mode, with that rule
 * lifted, and every seat filled. Client-side: without it the sim is untouched; online, every peer needs it. A replay of
 * a report made with it needs it too (scripts/read-report.mjs).
 */
import { CASTING, EL, KEYED_EL, MAX_SEATS, RUNES, devRefillRunes, elementName, type Mode, type World } from '@wizard-sim/sim';

export function withAllRunes(mode: Mode): Mode {
  return { ...mode, runeMax: (_w, _i, id) => (id > KEYED_EL ? 0 : id === EL.shield ? CASTING.concMax / CASTING.concPerRune : id === EL.sigil ? CASTING.bindings : RUNES.max[elementName(id)]) };
}

export function fillRunes(world: World): void {
  if (world.party) world.party.sigilFull[0] = 1; // and a campaign area's limited Sigil
  for (let s = 0; s < MAX_SEATS; s++) if (world.seats.active[s]) devRefillRunes(world, s);
}
