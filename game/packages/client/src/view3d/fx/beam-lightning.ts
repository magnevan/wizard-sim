/**
 * Lightning carried on Arcane's beam (Arcane + Lightning: a charged beam that chains), round combo-3. Not built yet: while `built` is false the beam draws as its stand-in. Build it as beam-fire.ts
 * does: its colours, its own line shader (LINE_HEAD + look()), its parts. Concept:
 * docs/reference/spell-concepts/beams/beam-lightning-1.jpg.
 */
import { ARCANE_PAL, type BeamLookDef } from './beam-core';

export const LIGHTNING_BEAM: BeamLookDef = {
  name: 'lightning',
  built: false,
  pal: ARCANE_PAL,
  line: null,
};
