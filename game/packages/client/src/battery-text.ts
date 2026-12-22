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
export const STEP_UP: BatteryPrompt = { head: 'Possess a defence', keys: [{ key: 'circle' }, 'then', { key: 'x' }] };

/**
 * For a seat driving a defence, by step. A step with none shows nothing. Each has a few words over its keys for what
 * the cast is for.
 */
export const DRIVING: Partial<Record<number, BatteryPrompt>> = {
  [BSTEP.ring]: { head: 'Fire ring: clear the wall', keys: [F, 'then', { key: 'shift' }, 'plus', { key: 'rmb' }] },
  [BSTEP.spray]: { head: 'Flamethrower', keys: [F, 'then', { key: 'rmb', hold: true }] },
  [BSTEP.place]: { head: 'Drop fire on the archers', keys: [F, 'then', { key: 'shift' }, 'plus', { key: 'lmb' }] },
  [BSTEP.brute]: { head: 'More runes, more fire', keys: [F, F, F, 'then', { key: 'rmb', hold: true }] },
};

/** Hurt, and not driving a defence: Life on yourself, the Life you brought from the infirmary. */
export const HEAL: BatteryPrompt = { head: 'Hurt? Heal yourself', keys: [{ key: 'life' }, 'then', { key: 'space' }] };
/** How hurt you are (a share of your hp) before HEAL shows. */
export const HURT = 0.6;

/** Downed on foot, with someone still up; with nobody up (the step is about to start over); and for a wizard on foot while a friend lies downed. */
export const DOWNED: BatteryPrompt = { head: 'Down! A friend can get you up', keys: [] };
export const ALL_DOWN: BatteryPrompt = { head: 'Down! Get up and try again', keys: [] };
export const FRIEND_DOWN: BatteryPrompt = { head: 'Friend down! Stand by them', keys: [] };

/** Near the well once the fight is over, but short of reach: no key, since it wouldn't work from there. */
export const APPROACH: BatteryPrompt = { head: 'Go to the crystal', keys: [] };

/**
 * For every seat once the well has run dry, by step (beats 6 and 7, and the repair). The infusion's head is approved
 * wording (r2-battery-transition). The repair's names the crystal you see.
 */
export const OWN_FIRE: Partial<Record<number, BatteryPrompt>> = {
  [BSTEP.hands]: { head: 'You\'ve learned to channel fire', keys: [F, 'then', { key: 'rmb' }] },
  [BSTEP.after]: { head: 'Mend the crystal', keys: [{ key: 'x' }] },
};

const LOTUS_STEP_UP: BatteryPrompt = { ...STEP_UP, head: 'Turrets failing! Take manual control' };
const LOTUS_RING: BatteryPrompt = { ...DRIVING[BSTEP.ring]!, head: 'Shield down! Fire nova' };
/** Once the returning glass has jammed; it runs unremarked, for the party to watch. */
const LOTUS_REPAIR: BatteryPrompt = { head: 'Shield jammed! Follow the glass west', keys: [] };

/** The breath before the well fails: its coughs have no sound of their own, so they are told. */
const CHOKING: BatteryPrompt = { head: 'The well is choking...', keys: [] };

export function lessonPrompt(step: number, driving: boolean, lotus: boolean): BatteryPrompt | undefined {
  if (lotus && step === BSTEP.repair) return LOTUS_REPAIR;
  if (step === BSTEP.breath) return CHOKING;
  if (step >= BSTEP.dry) return OWN_FIRE[step];
  if (driving) return lotus && step === BSTEP.ring ? LOTUS_RING : DRIVING[step];
  if (step <= BSTEP.brute) return lotus ? LOTUS_STEP_UP : STEP_UP;
}
