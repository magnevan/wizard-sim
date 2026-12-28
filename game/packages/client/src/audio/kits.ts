/**
 * An element's own sound kit: one small set of clips, played in a different arrangement for each thing
 * the element does, in place of the element-times-shape mix in recipes.ts. A held flame and a ball of
 * flame are not the same noise at two lengths: they need their own starts, bodies and ends, and a kit
 * says so. The clips are shared, so a kit is about a dozen files, not one recording per spell.
 *
 * A kit takes over for spells its element leads. Built-in kits are registered below. Other kits wait for useKit: on the dev server
 * that's the local baseline (baseline.ts) and the Sound Lab (lab.ts). An element's kit joins the public
 * game once its own clips are approved.
 */
import type { ElementName, Layer, Plan } from './recipes';
import { pick, type Rand } from './variation';

export interface KitLayer {
  /** One of these, at random. */
  clips: readonly string[];
  gain: number;
  /** Seconds after the sound's start. */
  at?: number;
  /** Random pitch either way, in cents. */
  cents?: number;
  loop?: boolean;
  /** Playback rate, and where it glides to. */
  rate?: number;
  glide?: number;
  /** Keep a timed cue aligned with the simulation as rune count changes. */
  fixedRate?: boolean;
  attack?: number;
  /** For a one-shot that should fade out before the end of the recording. */
  hold?: number;
  release?: number;
  /** A loop that starts at a random point in its clip each time, so it never opens the same way. */
  scatter?: boolean;
  /**
   * Local kits only, for the Sound Lab: `takes`, a layer under review (its clips end -1, -2, -3, one per take), or `ref`, the
   * reference's own layer it's compared with. The Lab plays one side or the other; the game plays only `ref` until a take is chosen.
   */
  set?: 'takes' | 'ref';
  /** Lab only: each clip in words, in the same order (the prompt it was generated from, and what was done to it since). */
  about?: readonly string[];
}

/** What a kit can cover. Anything it leaves out falls through to the element's stage 1 sound. */
export interface Kit {
  /** A held spell catching, then what it sounds like held, then its dying breath. */
  start?: readonly KitLayer[];
  hold?: readonly KitLayer[];
  stop?: readonly KitLayer[];
  /** A beam catching, and held. */
  beamStart?: readonly KitLayer[];
  beam?: readonly KitLayer[];
  /** A quick shove of it, at arm's length. Shield's is the Blink (played by the blink itself, so its cast is `spells.blink`, silent). */
  force?: readonly KitLayer[];
  /** Something thrown leaving the hand. */
  launch?: readonly KitLayer[];
  /** Going off all around you. */
  burst?: readonly KitLayer[];
  /** Set down at a distance. */
  place?: readonly KitLayer[];
  /** Raised as a barrier. */
  wall?: readonly KitLayer[];
  /** Cast on yourself. */
  self?: readonly KitLayer[];
  /** Landing on something. Shield's is a blow turned aside by a barrier or ward. */
  land?: readonly KitLayer[];
  /** A body with this on it. */
  status?: readonly KitLayer[];
  /** The floor, burning or otherwise covered in it: Fire's burning floor, Life's healing spring, Cold's freezing fog. */
  ground?: readonly KitLayer[];
  /** A small touch of it on a body, heard again and again: each tick of a heal (Life). */
  tick?: readonly KitLayer[];
  /** Building up in the hand, and in the air on its way. Empty means silent. */
  charge?: readonly KitLayer[];
  flight?: readonly KitLayer[];
  /** A device taken back. */
  dismiss?: readonly KitLayer[];
  /**
   * One spell's own cast, in place of its shape's, by the sim's shape: `turret`, or `aura+lightning` for that
   * one with Lightning in it. A spell is its own thing on screen, so it wants a sound cut to what you see.
   * Empty means silent, for a spell with no sound of its own yet that shouldn't borrow a wrong one.
   * `hold:aura+fire` is what plays for as long as that aura lasts, after its cast. `queue`, in Sigil's
   * kit, is the tick of any rune being queued, pitched by its element. `land:missile` is a thrown missile's landing (a fireball's,
   * in Fire's kit), `strike:orbitals` (Sigil's) an orb striking (circling orbs are silent).
   */
  spells?: Readonly<Record<string, readonly KitLayer[]>>;
}

const FIRE_PUFFS = ['fire-puff-1', 'fire-puff-2', 'fire-puff-3'];

/** Fire, as it stands in the lab. */
export const FIRE_KIT: Required<Pick<Kit, 'start' | 'hold' | 'stop' | 'beam' | 'launch' | 'burst' | 'land' | 'status' | 'ground' | 'charge' | 'flight'>> = {
  start: [{ clips: ['fire-catch'], gain: 0.9, cents: 100 }],
  hold: [{ clips: ['fire-jet'], gain: 0.95, loop: true, attack: 0.05 }, { clips: ['fire-jet-sub'], gain: 0.7, loop: true, attack: 0.08 }],
  stop: [{ clips: ['fire-die-1', 'fire-die-2', 'fire-die-3', 'fire-die-4'], gain: 0.5, cents: 150 }],
  beam: [{ clips: ['fire-jet'], gain: 0.85, loop: true, attack: 0.04 }],
  launch: [{ clips: ['fire-launch'], gain: 0.75, cents: 100 }, { clips: ['fire-rush'], gain: 0.5, cents: 100 }, { clips: FIRE_PUFFS, gain: 0.5, cents: 200 }, { clips: ['fire-catch'], gain: 0.8, cents: 100 }],
  burst: [{ clips: ['fire-bloom-1', 'fire-bloom-2'], gain: 0.85, cents: 100 }, { clips: FIRE_PUFFS, gain: 0.6, cents: 200 }, { clips: ['fire-thud'], gain: 0.8, at: 0.05, cents: 100 }],
  land: [{ clips: FIRE_PUFFS, gain: 0.85, cents: 200 }],
  status: [{ clips: ['fire-lick'], gain: 0.7, loop: true, attack: 0.3, release: 0.3 }],
  ground: [{ clips: ['fire-lick'], gain: 0.45, rate: 1.15, loop: true, attack: 0.3, release: 0.3 }, { clips: ['fire-crackle'], gain: 0.3, rate: 0.8, loop: true, attack: 0.3, release: 0.3 }],
  charge: [{ clips: ['fire-jet'], gain: 0.5, rate: 0.7, glide: 1.25, loop: true, attack: 0.15 }],
  flight: [{ clips: ['fire-jet'], gain: 0.28, rate: 1.2, loop: true, attack: 0.05 }],
};

/** Every layer in a kit. */
export const layersOf = (kit: Kit): readonly KitLayer[] => {
  const { spells, ...roles } = kit;
  return [...Object.values(roles), ...Object.values(spells ?? {})].flat();
};

/**
 * Sigil's built-in sounds. The Sound Lab can compare them with a local kit.
 */
export const SIGIL_KIT: Kit = {
  spells: {
    // Match the plinth drawing and the obelisk rising at 0.19–0.40 s (view3d/fx/sigil.ts).
    turret: [
      { clips: ['y-turret-base'], gain: 0.44 },
      { clips: ['y-turret-lift'], gain: 0.42, at: 0.14 },
      { clips: ['y-turret-lock'], gain: 0.34, at: 0.33 },
    ],
    // temporary: a placeholder until Haste has a sound of its own (content/audio/README.md)
    'hold:aura+lightning': [{ clips: ['haste-hum'], gain: 0.13, loop: true, at: 0.5, attack: 0.8, release: 0.8 }],
  },
};

/** Offset the wind and the ice independently so the spray never starts on the same crack. */
export const COLD_KIT = {
  start: [{ clips: ['y-frost-puff'], gain: 0.52, cents: 120 }],
  hold: [
    { clips: ['y-frost-wind'], gain: 0.54, loop: true, scatter: true, attack: 0.075, release: 0.18 },
    { clips: ['y-frost-crackle'], gain: 0.52, loop: true, scatter: true, cents: 110, attack: 0.08, release: 0.14 },
  ],
  place: [{ clips: ['y-frost-fog'], gain: 0.64, cents: 75 }],
  ground: [{ clips: ['y-frost-crackle'], gain: 0.085, rate: 0.91, cents: 90, loop: true, scatter: true, attack: 0.65, release: 0.65 }],
  burst: [
    { clips: ['y-frost-ring'], gain: 0.84, cents: 95 },
    { clips: ['y-frost-snap'], gain: 0.57, rate: 0.73, cents: 125, at: 0.025 },
    { clips: ['y-sub'], gain: 0.29 },
  ],
  land: [{ clips: ['y-frost-snap'], gain: 0.39, rate: 1.25, cents: 185 }],
} satisfies Kit;

/** A zap can recur on every chain tick. Save the thunder tail for the sky strike. */
export const LIGHTNING_KIT = {
  beamStart: [{ clips: ['y-arc-flash'], gain: 0.79, cents: 100 }],
  beam: [
    { clips: ['y-arc-current'], gain: 0.89, scatter: true, loop: true, attack: 0.04, release: 0.09 },
    { clips: ['y-arc-sparks'], gain: 0.41, scatter: true, loop: true, cents: 150, attack: 0.07, release: 0.14 },
  ],
  land: [{ clips: ['y-arc-hop-1', 'y-arc-hop-2', 'y-arc-hop-3', 'arc-hop-1', 'arc-hop-2', 'arc-hop-3'], gain: 0.54, cents: 280 }],
  place: [
    { clips: ['y-arc-strike'], gain: 0.93, cents: 95 },
    { clips: ['y-sub'], gain: 0.54, at: 0.022 },
    { clips: ['thunder-crack'], gain: 0.48, at: 0.045, rate: 1.38, cents: 80, hold: 0.17, release: 1.05 },
  ],
  burst: [
    { clips: ['y-arc-discharge'], gain: 0.9, cents: 100 },
    { clips: ['y-arc-flash'], gain: 0.38, at: 0.055, rate: 0.78, cents: 120 },
    { clips: ['y-sub'], gain: 0.21 },
  ],
  force: [
    { clips: ['y-arc-flash'], gain: 0.68, rate: 1.18, cents: 160 },
    { clips: ['y-arc-hop-3'], gain: 0.4, at: 0.074, cents: 240 },
  ],
  self: [{ clips: ['y-arc-discharge'], gain: 0.59, rate: 1.1, cents: 160 }],
} satisfies Kit;

/** Bowed strings and leaves for the beam, bows over soft air for the spring, a double heartbeat for the ring. */
export const LIFE_KIT = {
  beamStart: [{ clips: ['y-grace-bow'], gain: 0.3116 }],
  beam: [{ clips: ['y-canopy-flow'], gain: 0.48, loop: true, scatter: true, attack: 0.23, release: 0.24 }],
  place: [{ clips: ['y-grace-bow'], gain: 0.38, rate: 0.89 }],
  // the healing burst: the beam's bow and leaves in one breath
  force: [
    { clips: ['y-grace-bow'], gain: 0.52 },
    { clips: ['y-canopy-flow'], gain: 0.75, loop: true, scatter: true, attack: 0.05, hold: 0.16, release: 0.42 },
  ],
  ground: [{ clips: ['y-life-breath'], gain: 0.115, rate: 0.87, loop: true, scatter: true, attack: 0.48, release: 0.52 }],
  tick: [{ clips: ['y-grace-bow'], gain: 0.076, rate: 1.32, hold: 0.065, release: 0.12, cents: 60 }],
  burst: [
    { clips: ['y-pulse-beat'], gain: 0.9632 },
    { clips: ['y-pulse-beat'], gain: 0.5848, rate: 1.5, at: 0.11 },
    { clips: ['y-pulse-beat'], gain: 0.387, rate: 0.75, at: 0.19 },
  ],
  land: [{ clips: ['y-life-touch'], gain: 0.36, cents: 120 }],
} satisfies Kit;

export const ARCANE_KIT = {
  beamStart: [{ clips: ['y-plasma-break'], gain: 0.86, cents: 85 }],
  beam: [
    { clips: ['y-plasma-core'], gain: 0.36, loop: true, scatter: true, attack: 0.045, release: 0.115 },
    { clips: ['y-plasma-edge'], gain: 0.43, loop: true, scatter: true, attack: 0.065, release: 0.16 },
  ],
  place: [
    { clips: ['y-plasma-break'], gain: 0.42, rate: 1.24, cents: 100 },
    { clips: ['y-plasma-fuse'], gain: 0.39, fixedRate: true },
  ],
  burst: [
    { clips: ['y-plasma-blast'], gain: 0.98, cents: 90 },
    { clips: ['y-plasma-break'], gain: 0.56, rate: 1.34, at: 0.018, cents: 130 },
  ],
  land: [{ clips: ['y-plasma-break'], gain: 0.52, rate: 1.45, cents: 185 }],
} satisfies Kit;

export const BUILT_IN_KITS = { arcane: ARCANE_KIT, life: LIFE_KIT, sigil: SIGIL_KIT, cold: COLD_KIT, lightning: LIGHTNING_KIT };
const live: Partial<Record<ElementName, Kit>> = { ...BUILT_IN_KITS };

/** A kit without its layers under review: what the game plays while they're judged. */
export function settled(kit: Kit): Kit {
  const keep = (ls: readonly KitLayer[]) => ls.filter((l) => l.set !== 'takes');
  const { spells, ...roles } = kit;
  return { ...Object.fromEntries(Object.entries(roles).map(([k, v]) => [k, keep(v)])), spells: Object.fromEntries(Object.entries(spells ?? {}).map(([k, v]) => [k, keep(v)])) };
}

/** Gives an element a kit, or takes it away again. */
export function useKit(el: ElementName, kit: Kit | null): void {
  if (kit) live[el] = kit; else delete live[el];
}
/** Is an element's kit the game's own, not one under trial? */
export const isBuiltIn = (el: ElementName): boolean => !!live[el] && live[el] === (BUILT_IN_KITS as Partial<Record<ElementName, Kit>>)[el];
export const kitOf = (el: ElementName | undefined): Kit | undefined => (el ? live[el] : undefined);

/** Layers to a plan. `rate` and `gain` are the spell's own, from its rune count. */
export function kitPlan(name: string, ls: readonly KitLayer[], rand: Rand, rate = 1, gain = 1, wet = 0): Plan {
  const layers = ls.map((l): Layer => ({
    clip: pick(l.clips, rand),
    gain: l.gain * gain,
    rate: (l.fixedRate ? 1 : rate) * (l.rate ?? 1) * Math.pow(2, ((rand() * 2 - 1) * (l.cents ?? 0)) / 1200),
    fixedRate: l.fixedRate,
    rateTo: l.glide ? rate * l.glide : undefined,
    at: l.at ?? 0,
    attack: l.attack ?? 0.002,
    hold: l.hold ?? 0,
    release: l.release ?? 0.1,
    loop: l.loop,
    offset: l.scatter ? rand() : undefined,
  }));
  return { name, layers, wet };
}
