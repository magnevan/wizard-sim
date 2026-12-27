/**
 * Styles of old paving (tools/kit/stone_styles.py has why and their laying): floor materials laid and painted as
 * `weathered` is, each with its own stones, wear and look. The client's half: each style's sheet of painted stones
 * (textures/src/stones-<sheet>.png), the tile drawn under its gaps (a floor texture the kit already has) and, with
 * `fray: 'sand'`, the ground it frays into at its edge (else the lawn's); `damp`: its bare earth is the dark, mossy soil under old trees. No
 * imports, so the build (kit-art-for.ts, run by vite.config.ts) can read it too.
 */
export const STONE_STYLES: Record<string, { sheet: string; ground: string; fray?: 'sand'; damp?: true }> = {
  flags: { sheet: 'weathered', ground: 'weathered' },
  coast: { sheet: 'weathered', ground: 'weathered', fray: 'sand' },
  setts: { sheet: 'sett', ground: 'weathered' },
  sandsetts: { sheet: 'sett', ground: 'weathered' },
  ruin: { sheet: 'weathered', ground: 'weathered' },
  oldroad: { sheet: 'weathered', ground: 'weathered', damp: true },
  cobbles: { sheet: 'weathered', ground: 'weathered' },
};
