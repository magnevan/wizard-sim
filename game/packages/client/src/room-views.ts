/**
 * A mode's own banner, the client's half of the sim's modes (sim mode.ts): what the battery, the yard or the infirmary
 * show in place of the wave count: a prompt just over the rune panel. The HUD calls this hook and never asks which mode it's in,
 * so a new chapter's banner is a new RoomView here, not another branch in hud-core.ts.
 */
import { atInfirmary, type ModeId, type World } from '@wizard-sim/sim';
import type { Token } from './key-caps';
import { yardPrompt } from './yard-text';
import { infirmaryPrompt } from './infirmary-text';

/** What the HUD lends a mode for its banner (hud-core.ts). */
export interface BannerKit {
  /** The battery's lesson: what to do now and its keys (hud-core.ts drawLesson). */
  lesson(w: World, t: number, viewW: number): void;
  /** The seat the HUD is drawn for. */
  seat(): number;
  /** Any lesson's prompt (a few words over its keys), or nothing (the yard's: yard-text.ts). */
  prompt(p: { keys: Token[]; head?: string } | undefined, t: number, viewW: number): void;
}

export interface RoomView {
  /** The banner, drawn by the mode instead of the wave count. */
  banner?(k: BannerKit, w: World, t: number, viewW: number): void;
}

const NONE: RoomView = {};

const VIEWS: Partial<Record<ModeId, RoomView>> = {
  battery: { banner: (k, w, t, viewW) => k.lesson(w, t, viewW) },
  infirmary: { banner: (k, w, t, viewW) => k.prompt(infirmaryPrompt(w, k.seat()), t, viewW) },
  yard: { banner: (k, w, t, viewW) => k.prompt(yardPrompt(w, k.seat()), t, viewW) },
  // the one world: the yard's prompt where its stations are, the infirmary's near its well, else the battery's lesson once it has begun
  opening: {
    banner: (k, w, t, viewW) => {
      const p = yardPrompt(w, k.seat()) ?? (atInfirmary(w) ? infirmaryPrompt(w, k.seat()) : undefined);
      if (p || !w.battery) k.prompt(p, t, viewW); else k.lesson(w, t, viewW);
    },
  },
};

/** The world's mode's view (an empty one for modes that add nothing). */
export const roomView = (w: World): RoomView => VIEWS[w.mode.id] ?? NONE;
