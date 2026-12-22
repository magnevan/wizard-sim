import { LIFE_KIT, type Kit, type KitLayer } from './kits';

// Only the Sound Lab selects these. Keep the first take and its saved ratings intact.
function study(onset: string, flow: string, gain: number, sustain: number): Kit {
  const strike = (level: number, rate = 1, at = 0): KitLayer => ({ clips: [onset], gain: gain * level, rate, at });
  const stream = (level: number, attack: number, release: number): KitLayer =>
    ({ clips: [flow], gain: sustain * level, loop: true, scatter: true, attack, release });
  return {
    beamStart: [strike(0.82)],
    beam: [stream(1, 0.23, 0.24)],
    place: [strike(1, 0.89)],
    ground: [stream(0.25, 0.55, 0.54)],
    tick: [{ ...strike(0.2, 1.32), hold: 0.065, release: 0.12, cents: 60 }],
    burst: [strike(1.12), strike(0.68, 1.5, 0.11), strike(0.45, 0.75, 0.19)],
  };
}

export const LIFE_STUDIES = [
  { name: 'Current', kit: LIFE_KIT },
  { name: 'Pulse', kit: study('y-pulse-beat', 'y-pulse-flow', 0.86, 0.46) },
  { name: 'Canopy', kit: study('y-canopy-open', 'y-canopy-flow', 0.69, 0.48) },
  { name: 'Grace', kit: study('y-grace-bow', 'y-grace-flow', 0.38, 0.19) },
];

/** Life's kit at the chosen takes. Take 0 (the game's own sound) isn't here: the Lab takes that part out. */
export function lifeStudy(takes: ReadonlyMap<string, number>): Kit {
  const kit: Kit = { ...LIFE_KIT };
  for (const key of ['beamStart', 'beam', 'place', 'ground', 'tick', 'burst'] as const) {
    kit[key] = LIFE_STUDIES[(takes.get(key) || 1) - 1].kit[key];
  }
  return kit;
}
