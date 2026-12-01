/**
 * Water carried on Arcane's beam (Arcane + Water: a pressure beam that shoves), round combo-3. Not built yet: while `built` is false the beam draws as its stand-in. Build it as beam-fire.ts
 * does: its colours, its own line shader (LINE_HEAD + look()), its parts. Concept:
 * docs/reference/spell-concepts/beams/beam-water-1.jpg.
 */
import { ARCANE_PAL, type BeamLookDef } from './beam-core';

export const WATER_BEAM: BeamLookDef = {
  name: 'water',
  built: false,
  pal: ARCANE_PAL,
  line: null,
};
