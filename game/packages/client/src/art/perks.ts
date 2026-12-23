/**
 * Survive's power-ups as the player sees them: a name, a one-line rule, a colour ramp and a picture. The altars
 * (view3d/survive.ts), the HUD's lists and the run's last card (wave-panel.ts) draw from here.
 */
import { PERKS as SIM_PERKS, PU, elementName } from '@wizard-sim/sim';
import * as X from './px';
import type { Ramp } from './px';

export interface PerkArt { name: string; rule: string; ramp: Ramp; /** its painted HUD picture (public/hud) */ picture: string }

export const PERKS: Record<number, PerkArt> = {
  [PU.three]: { name: '+1 to three', rule: '+1 max rune of three elements you tap', ramp: X.EL.sigil, picture: 'ring-lit' },
  [PU.deepEl]: { name: 'Deep', rule: '+2 max runes of one element', ramp: X.EL.arcane, picture: 'arcane' },
  [PU.wellspring]: { name: 'Wellspring', rule: `Runes regenerate ${Math.round(SIM_PERKS.wellspring * 100)}% faster`, ramp: X.EL.water, picture: 'water' },
  [PU.shieldSigil]: { name: 'Shield and Sigil', rule: '+25 Concentration and +1 Binding', ramp: X.EL.shield, picture: 'sigil' },
  [PU.bedrock]: { name: 'Bedrock', rule: 'Your rock walls last twice as long', ramp: X.EL.earth, picture: 'b-rockwall' },
  [PU.pyre]: { name: 'Pyre', rule: 'Foes you set burning explode on death', ramp: X.EL.fire, picture: 'fire' },
  [PU.charm]: { name: 'Charm', rule: 'A ward regrows on you, softening all magic', ramp: X.EL.shield, picture: 'shield' },
  [PU.clockwork]: { name: 'Clockwork', rule: 'Your turrets hold no Binding', ramp: X.EL.shield, picture: 'b-turret' },
  [PU.echo]: { name: 'Echo', rule: 'Next wave, every spell goes off twice', ramp: X.EL.sigil, picture: 'arcane' },
  [PU.lingering]: { name: 'Lingering', rule: `What you place lasts ${Math.round((SIM_PERKS.lingerLife - 1) * 100)}% longer, ${Math.round((SIM_PERKS.lingerSize - 1) * 100)}% bigger`, ramp: X.EL.earth, picture: 'b-glyph' },
  [PU.quickstep]: { name: 'Quickstep', rule: `A lasting haste: ${Math.round(SIM_PERKS.quickstep * 100)}% faster steps and casts`, ramp: X.EL.lightning, picture: 'b-haste' },
  [PU.glass]: { name: 'Glass heart', rule: `+${Math.round(SIM_PERKS.glassDmg * 100)}% damage, -${Math.round(SIM_PERKS.glassHp * 100)}% max health`, ramp: X.EL.fire, picture: 'health' },
};

/** What a pick shows: Deep (one element) takes its element's colour, icon and name. */
export function perkOf(pu: number, el: number): PerkArt {
  const p = PERKS[pu] ?? PERKS[PU.three];
  if (pu !== PU.deepEl || el < 1) return p;
  const name = elementName(el);
  return { ...p, name: `Deep ${name}`, rule: `+2 max ${name} runes`, ramp: X.EL[name] ?? p.ramp, picture: name };
}
