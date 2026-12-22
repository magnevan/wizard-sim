import { LIFE_KIT, type Kit, type KitLayer } from './kits';

/** The first version. The game's LIFE_KIT mixes parts of these. */
export const LIFE_FIRST = {
  beamStart: [
    { clips: ['y-life-touch'], gain: 0.48, cents: 90 },
    { clips: ['y-life-bloom'], gain: 0.42, at: 0.035, rate: 1.14 },
  ],
  beam: [
    { clips: ['y-life-breath'], gain: 0.42, loop: true, scatter: true, attack: 0.14, release: 0.24 },
    { clips: ['y-life-veil'], gain: 0.15, loop: true, scatter: true, attack: 0.09, release: 0.14 },
  ],
  place: [{ clips: ['y-life-bloom'], gain: 0.68, rate: 0.88, cents: 85 }],
  ground: [{ clips: ['y-life-breath'], gain: 0.115, rate: 0.87, loop: true, scatter: true, attack: 0.48, release: 0.52 }],
  burst: [
    { clips: ['y-life-wave'], gain: 0.83, cents: 80 },
    { clips: ['y-life-bloom'], gain: 0.37, rate: 1.005, at: 0.085 },
  ],
  tick: [{ clips: ['y-life-touch'], gain: 0.14, cents: 170 }],
  land: [{ clips: ['y-life-touch'], gain: 0.36, cents: 120 }],
} satisfies Kit;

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
  { name: 'Current', kit: LIFE_FIRST },
  { name: 'Pulse', kit: study('y-pulse-beat', 'y-pulse-flow', 0.86, 0.46) },
  { name: 'Canopy', kit: study('y-canopy-open', 'y-canopy-flow', 0.69, 0.48) },
  { name: 'Grace', kit: study('y-grace-bow', 'y-grace-flow', 0.38, 0.19) },
];

/** Life's kit at the chosen takes. Take 0 is the part as the game plays it. */
export function lifeStudy(takes: ReadonlyMap<string, number>): Kit {
  const kit: Kit = { ...LIFE_FIRST };
  for (const key of ['beamStart', 'beam', 'place', 'ground', 'tick', 'burst'] as const) {
    const take = takes.get(key) ?? 1;
    kit[key] = take ? LIFE_STUDIES[take - 1].kit[key] : LIFE_KIT[key];
  }
  return kit;
}
