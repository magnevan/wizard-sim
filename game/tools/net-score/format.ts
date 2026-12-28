/** What pack.ts writes and score.ts reads. */
import type { LegFile } from '../../packages/client/src/match-log';

/** Ticks played before a stretch is scored, so the guesses have a history to work from. */
export const LEAD = 60;
/** The longest stretch (ticks). Each starts from the recorded world again, so what a changed rule moves can't add up. */
export const SPAN = 600;
/** Ticks kept after it, for the inputs still on their way as it ends. */
export const TAIL = 180;

export interface Stretch {
  /** The tick the world is of; scored are `from` to `to` - 1. */
  tick: number; from: number; to: number;
  /** Per tick from `tick`, for each seat: buttons, press0, press1, moveX, moveY, aimX, aimY. */
  rows: number[][];
  /** base64 of the deflated snapshot, its buffers end to end (`names`), then the floor. */
  world: string;
  tuning: Record<string, number>;
}

export interface Pack extends Pick<LegFile, 'room' | 'checkpoint' | 'party' | 'players' | 'runes' | 'sword' | 'starts' | 'seats'> {
  v: 1;
  name: string;
  /** The build it was played on. */
  commit?: string;
  /** How long the recording was, still stretches and all. */
  minutes: number;
  /** Every buffer of the world, in the snapshot's order: where it sits, and its bytes. */
  names: [string, number][];
  stretches: Stretch[];
}
