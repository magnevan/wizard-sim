/**
 * The battery's prompts: the keys for what each step of the lesson asks of you (sim/src/battery-waves.ts has the
 * steps), drawn as pictures (key-caps.ts), with a few words over them for what each is for. No sentences: they're
 * hard to read as you enter a battle. The infusion's and the repair's lines are approved wording, not placeholders.
 * why: design/2026-11-12-key-prompts-as-pictures
 */
import { BSTEP, KIND, MAX_SEATS, allDown, risesAlone, sinking, type World } from '@wizard-sim/sim';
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

/** Below zero with someone still up; sunk too deep; alone, about to rise; and with nobody up (the step is about to start over). */
const DOWNED: BatteryPrompt = { head: 'Down! A friend can heal you up', keys: [] };
const OUT: BatteryPrompt = { head: 'Out until this part is won', keys: [] };
const RISING: BatteryPrompt = { head: 'Down! Getting back up', keys: [] };
const ALL_DOWN: BatteryPrompt = { head: 'Down! Try that part again', keys: [] };
/** On foot while a friend lies where healing still reaches them. */
const FRIEND_DOWN: BatteryPrompt = { head: 'Friend down! Heal them', keys: [{ key: 'life' }, 'then', { key: 'rmb', hold: true }] };

/** What seat i is told while it, or a friend it can heal, is down (sim sink.ts). `final`: there is no part left to win, so the fallen get up by themselves. */
export function downPrompt(w: World, i: number, final = false): BatteryPrompt | undefined {
  const b = w.bodies;
  if (b.downed[i]) return allDown(w) ? ALL_DOWN : risesAlone(w, i) ? RISING : sinking(w, i) ? DOWNED : final ? RISING : OUT;
  for (let s = 0; s < MAX_SEATS; s++) if (s !== i && b.kind[s] === KIND.wizard && sinking(w, s)) return FRIEND_DOWN;
  return undefined;
}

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
