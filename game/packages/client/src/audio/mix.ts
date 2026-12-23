/**
 * What matters to you, and how the rest makes room for it. Pure: time is passed in, so the tests run it in node.
 * Three tiers, no more: with many, nothing is clearly on top.
 * why: code/2026-12-23-danger-heard-first
 */
import { clamp } from './variation';

/** `you`: danger to you, and your own doing. `near`: the fight round you. `back`: what you could miss. */
export const TIER = { back: 0, near: 1, you: 2 } as const;
export type Tier = (typeof TIER)[keyof typeof TIER];

export const MIX = {
  /** The last this many seconds of sounds say how busy it is. */
  window: 0.5,
  /** Up to this many in the window nothing is turned down; at `full` everything but yours is turned down all the way. */
  calm: 4, full: 11,
  /** How far each tier goes down in a full crowd (gain): about -9, -4.5 and 0 dB. */
  floor: [0.35, 0.6, 1],
  /** After a warning at you the rest drops to this (about -4.5 dB), for this long, then comes back, s. */
  dip: 0.6, dipIn: 0.02, dipHold: 0.15, dipOut: 0.25,
  /** An attack that starts this close to you counts as aimed at you, whoever it's for: its swing can reach. */
  reach: 3.5,
} as const;

/**
 * Out of room: which of these sounds goes? The least important, then the quietest, then the oldest; held ones stay. `refuse` when
 * even that one matters more than the newcomer.
 */
export function toDrop<V extends { tier: Tier; gain: number; loop: boolean }>(voices: Iterable<V>, newcomer: Tier): V | 'refuse' | null {
  let worst: V | null = null;
  for (const v of voices) if (!v.loop && (!worst || v.tier < worst.tier || (v.tier === worst.tier && v.gain < worst.gain))) worst = v;
  return worst && worst.tier > newcomer ? 'refuse' : worst;
}

/** How busy the last half second was, and what that does to a sound of each tier. */
export class Crowd {
  private at: number[] = [];

  gain(tier: Tier, now: number): number {
    while (this.at.length && this.at[0] <= now - MIX.window) this.at.shift();
    const full = clamp((this.at.length - MIX.calm) / (MIX.full - MIX.calm), 0, 1);
    return 1 - full * (1 - MIX.floor[tier]);
  }

  /** A sound has started. */
  add(now: number): void { this.at.push(now); }

  reset(): void { this.at.length = 0; }
}
