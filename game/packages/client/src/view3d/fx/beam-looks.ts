/** Every element Arcane's beam can carry, by BEAM_EL, each in its own module (beam-core.ts says how one is built). */
import { BEAM_EL, type BeamLookDef } from './beam-core';
import { COLD_BEAM } from './beam-cold';
import { FIRE_BEAM } from './beam-fire';
import { LIGHTNING_BEAM } from './beam-lightning';
import { STEAM_BEAM } from './beam-steam';
import { WATER_BEAM } from './beam-water';

export const BEAM_LOOKS: Record<number, BeamLookDef> = {
  [BEAM_EL.fire]: FIRE_BEAM,
  [BEAM_EL.steam]: STEAM_BEAM,
  [BEAM_EL.water]: WATER_BEAM,
  [BEAM_EL.cold]: COLD_BEAM,
  [BEAM_EL.lightning]: LIGHTNING_BEAM,
};
