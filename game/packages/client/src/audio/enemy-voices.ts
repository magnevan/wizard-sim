/**
 * What each kind of enemy sounds like as it fights: its small effort before a blow (your warning), the blow through the air,
 * the blow on you, its fall, its step, and the cry it charges with (cries.ts says when). Each has several takes, dealt
 * like cards (vary.ts). why: design/2026-12-26-enemies-have-voices, design/2026-12-26-the-cult-and-the-dead-have-voices
 */
import { deal } from './vary';
import type { Rand } from './variation';

/** One sound's takes: `clip-1` to `clip-<n>`, and how loud. Where they differ between themselves, vary.ts TAKES evens them. */
export type Takes = readonly [clip: string, n: number, gain: number];

export interface Voice { windup: Takes; swing: Takes; hit: Takes; die: Takes; /** Only the heavy ones' steps are heard. */ step?: Takes }

const GOBLIN = { hit: ['goblin-hit', 6, 0.38], die: ['goblin-die', 5, 0.27] } as const satisfies Partial<Voice>;
const CULT = { hit: ['cultist-hit', 5, 0.31], die: ['cultist-die', 4, 0.26] } as const satisfies Partial<Voice>;
const BONES = { hit: ['skeleton-hit', 6, 0.23], die: ['skeleton-die', 4, 0.3] } as const satisfies Partial<Voice>;

export const VOICES = {
  swarmer: { ...GOBLIN, windup: ['goblin-windup', 6, 0.13], swing: ['goblin-swing', 5, 0.19] },
  shieldbearer: { ...GOBLIN, windup: ['shield-windup', 4, 0.35], swing: ['shield-bash', 4, 0.45] },
  caster: { ...GOBLIN, windup: ['archer-draw', 4, 0.37], swing: ['archer-loose', 4, 0.35] },
  brute: { windup: ['brute-windup', 4, 0.66], swing: ['brute-swing', 4, 0.39], hit: ['brute-slam', 4, 0.73], die: ['brute-die', 4, 0.52], step: ['brute-step', 3, 0.31] },
  grabber: { ...GOBLIN, windup: ['grabber-windup', 3, 0.4], swing: ['grabber-swing', 3, 0.33] },
  imp: { ...GOBLIN, windup: ['imp-windup', 4, 0.35], swing: ['imp-swing', 4, 0.32] },
  cultist: { ...CULT, windup: ['cultist-windup', 4, 0.1], swing: ['cultist-swing', 5, 0.15] },
  cultPriest: { ...CULT, windup: ['priest-windup', 4, 0.27], swing: ['priest-loose', 2, 0.21] },
  cultBruiser: { windup: ['bruiser-windup', 3, 0.41], swing: ['bruiser-swing', 5, 0.27], hit: ['bruiser-hit', 5, 0.53], die: ['bruiser-die', 4, 0.36], step: ['bruiser-step', 3, 0.2] },
  skeleton: { ...BONES, windup: ['skeleton-windup', 4, 0.15], swing: ['skeleton-swing', 5, 0.08] },
  necromancer: { ...BONES, windup: ['necromancer-windup', 4, 0.37], swing: ['necromancer-loose', 2, 0.2] },
  deadKnight: { windup: ['knight-windup', 3, 0.45], swing: ['knight-swing', 5, 0.32], hit: ['knight-hit', 5, 0.51], die: ['knight-die', 4, 0.55], step: ['knight-step', 4, 0.21] },
  king: { windup: ['king-windup', 2, 0.89], swing: ['king-swing', 5, 0.47], hit: ['king-hit', 2, 0.57], die: ['knight-die', 4, 0.55], step: ['knight-step', 4, 0.21] },
  shade: { windup: ['shade-windup', 5, 0.28], swing: ['shade-swing', 4, 0.36], hit: ['shade-hit', 4, 0.4], die: ['shade-die', 5, 0.29] },
  // the long furrow's, all wood and earth (why: design/2026-12-29-the-land-stories-are-heard)
  rootwalker: { windup: ['walker-windup', 3, 1.4], swing: ['walker-strike', 4, 1.09], hit: ['walker-strike', 4, 0.9], die: ['walker-die', 4, 1.05], step: ['foot-leaves', 8, 0.2] },
  rootling: { windup: ['thorn-grow', 7, 0.2], swing: ['goblin-swing', 5, 0.19], hit: ['vine-hit', 3, 0.35], die: ['pod-sprout', 3, 0.7] },
  // beasts by their feet and weight alone: no throat made for them yet sounds like an animal's
  boar: { windup: ['scuff', 4, 0.35], swing: ['deer-runs', 3, 0.65], hit: ['brute-slam', 4, 0.55], die: ['thud', 4, 0.5], step: ['ox-step', 3, 0.35] },
  wolf: { windup: ['scuff', 4, 0.26], swing: ['wolf-lunge', 2, 0.58], hit: ['wolf-bite', 3, 1.44], die: ['thud', 4, 0.36] },
  // the lake's land. The pike's own moves are lakeside-sounds.ts's: it never winds up as the others do, so only its blow and its fall are heard from here
  highwayman: { windup: ['archer-draw', 4, 0.22], swing: ['crossbow-looses', 3, 0.52], hit: ['arrow-body', 6, 0.56], die: ['cultist-die', 4, 0.26] },
  pike: { windup: ['pike-coils', 1, 0.28], swing: ['pike-leaps', 1, 0.53], hit: ['brute-slam', 4, 0.5], die: ['pike-slaps', 2, 0.5] },
  // the supper bell's: bell-sounds.ts has all its moves, so only what a blow of its does to you and its steps are heard from here
  troll: { windup: ['brute-windup', 4, 0.75], swing: ['brute-swing', 4, 0.39], hit: ['punch-heavy', 5, 0.3], die: ['chief-sulks', 1, 0.51], step: ['brute-step', 3, 0.42] },
  // the goblins with a job (why: design/2026-12-26-the-road-has-sounds)
  wheeler: { ...GOBLIN, windup: ['wheel-windup', 3, 0.38], swing: ['goblin-swing', 5, 0.19], hit: ['wheel-shove', 3, 0.55] },
  firepot: { ...GOBLIN, windup: ['pot-windup', 3, 0.37], swing: ['pot-throw', 3, 0.18] },
  boltcart: { ...GOBLIN, windup: ['ballista-aim', 3, 0.51], swing: ['ballista-loose', 3, 0.49], hit: ['ballista-hit', 4, 0.75] },
  beekeeper: { ...GOBLIN, windup: ['hive-stir', 2, 0.48], swing: ['goblin-swing', 5, 0.19] },
} as const satisfies Record<string, Voice>;

/** The charge cries, each take levelled on its own by ear. */
export const CRIES = {
  goblin: { clip: 'cry-goblin', gains: [0.6, 0.75, 0.84, 0.53, 0.68, 0.6, 0.58, 0.62, 0.61, 0.58, 0.62, 0.61] },
  brute: { clip: 'cry-brute', gains: [0.95, 1.06] },
} as const;

/** One of `n` takes of `clip`, dealt so that none comes back until the others have been heard. */
export const take = (clip: string, n: number, rand: Rand): string => `${clip}-${deal(clip, n, rand) + 1}`;
