/**
 * What each kind of enemy sounds like as it fights: its small effort before a blow (your warning), the blow through the air,
 * the blow on you, its fall, its step, and the cry it charges with (cries.ts says when). Each has several takes, and none is
 * played twice running. why: design/2026-12-26-enemies-have-voices
 */
import type { Rand } from './variation';

/** One sound's takes: `clip-1` to `clip-<n>`, and how loud. */
export type Takes = readonly [clip: string, n: number, gain: number];

export interface Voice { windup: Takes; swing: Takes; hit: Takes; die: Takes; /** Only the heavy ones' steps are heard. */ step?: Takes }

const GOBLIN = { hit: ['goblin-hit', 3, 0.38], die: ['goblin-die', 5, 0.27] } as const satisfies Partial<Voice>;

export const VOICES = {
  swarmer: { ...GOBLIN, windup: ['goblin-windup', 4, 0.13], swing: ['goblin-swing', 3, 0.19] },
  shieldbearer: { ...GOBLIN, windup: ['shield-windup', 2, 0.35], swing: ['shield-bash', 2, 0.45] },
  caster: { ...GOBLIN, windup: ['archer-draw', 2, 0.37], swing: ['archer-loose', 2, 0.35] },
  brute: { windup: ['brute-windup', 2, 0.66], swing: ['brute-swing', 2, 0.39], hit: ['brute-slam', 2, 0.73], die: ['brute-die', 2, 0.52], step: ['brute-step', 3, 0.31] },
} as const satisfies Record<string, Voice>;

/** The charge cries, each take levelled on its own by ear. */
export const CRIES = {
  goblin: { clip: 'cry-goblin', gains: [0.6, 0.75, 0.84, 0.53, 0.68, 0.6] },
  brute: { clip: 'cry-brute', gains: [0.95, 1.06] },
} as const;

const last = new Map<string, number>();
/** One of `n` takes of `clip`, any but the one heard last. */
export function take(clip: string, n: number, rand: Rand): string {
  const was = last.get(clip) ?? -1;
  const k = n < 2 || was < 0 ? Math.floor(rand() * n) : (was + 1 + Math.floor(rand() * (n - 1))) % n;
  last.set(clip, k);
  return `${clip}-${k + 1}`;
}
