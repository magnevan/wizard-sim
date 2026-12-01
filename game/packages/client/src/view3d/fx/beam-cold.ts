/**
 * Cold carried on Arcane's beam (Arcane + Cold: a freezing beam; it shatters the frozen), round combo-3. Not built yet: while `built` is false the beam draws as its stand-in. Build it as beam-fire.ts
 * does: its colours, its own line shader (LINE_HEAD + look()), its parts. Concept:
 * docs/reference/spell-concepts/beams/beam-cold-1.jpg.
 */
import { ARCANE_PAL, type BeamLookDef } from './beam-core';

export const COLD_BEAM: BeamLookDef = {
  name: 'cold',
  built: false,
  pal: ARCANE_PAL,
  line: null,
};
