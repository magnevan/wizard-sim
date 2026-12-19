/**
 * The battery's prompts: the keys for what each step of the lesson asks of you (sim/src/battery-waves.ts has the
 * steps), drawn as pictures (key-caps.ts), with a few words over them for what each is for. No sentences: they're
 * hard to read as you enter a battle. The infusion's and the repair's lines are approved wording, not placeholders.
 * why: design/2026-11-12-key-prompts-as-pictures
 */
import { BSTEP } from '@wizard-sim/sim';
import type { Token } from './key-caps';

export interface BatteryPrompt { keys: Token[]; head?: string }

const F: Token = { key: 'fire' };

/** For a seat away from the defences while the lesson is on: stand in a glyph circle, press X. */
export const STEP_UP: BatteryPrompt = { head: 'Turrets failing! Take manual control', keys: [{ key: 'circle' }, 'then', { key: 'x' }] };

/**
 * For a seat driving a defence, by step. A step with none shows nothing. Each has a few words over its keys for what
 * the cast is for.
 */
export const DRIVING: Partial<Record<number, BatteryPrompt>> = {
  [BSTEP.ring]: { head: 'Shield down! Fire nova', keys: [F, 'then', { key: 'shift' }, 'plus', { key: 'lmb' }] },
  [BSTEP.spray]: { head: 'Flamethrower', keys: [F, 'then', { key: 'rmb', hold: true }] },
  [BSTEP.place]: { head: 'Drop fire on the archers', keys: [F, 'then', { key: 'shift' }, 'plus', { key: 'rmb' }] },
  [BSTEP.brute]: { head: 'More runes, more fire', keys: [F, F, F, 'then', { key: 'rmb', hold: true }] },
};

/** Hurt, and not driving a defence: Life on yourself, the Life you brought from the infirmary. */
export const HEAL: BatteryPrompt = { head: 'Hurt? Heal yourself', keys: [{ key: 'life' }, 'then', { key: 'space' }] };
/** How hurt you are (a share of your hp) before HEAL shows. */
export const HURT = 0.6;

/**
 * For every seat once the well has run dry, by step (beats 6 and 7, and the repair). The infusion's head is approved
 * wording (r2-battery-transition), and so is the repair's ("press X to stabilize", the opening's settled notes).
 */
export const OWN_FIRE: Partial<Record<number, BatteryPrompt>> = {
  [BSTEP.hands]: { head: 'You\'ve learned to channel fire', keys: [F, 'then', { key: 'rmb' }] },
  [BSTEP.repair]: { head: 'Shield still down! Follow the road west', keys: [] },
  [BSTEP.after]: { head: 'Stabilize the well', keys: [{ key: 'x' }] },
};
