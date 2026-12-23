/**
 * The battery's prompts: the keys for what each step of the lesson asks of you (sim/src/battery-waves.ts has the
 * steps), drawn as pictures (key-caps.ts), with a few words over them for what each is for. No sentences: they're
 * hard to read as you enter a battle. The infusion's and the crystal's lines are approved wording, not placeholders.
 * why: design/2026-11-12-key-prompts-as-pictures
 */
import { BSTEP, KIND, LEAD_PHASE, MAX_SEATS, USED, WELL, WEST_LEAD, alive, allDown, framed, infused, leadBody, leadPhase, lineOver, possessed, risesAlone, sinking, siteOf, wellAway, type World } from '@wizard-sim/sim';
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

/** Which cast (sim used.ts) each step's driving prompt teaches: once a wizard has made it, that prompt is gone for them. */
const TAUGHT_BY: Partial<Record<number, number>> = { [BSTEP.ring]: USED.ring, [BSTEP.spray]: USED.spray, [BSTEP.place]: USED.place, [BSTEP.brute]: USED.brute };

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

/**
 * For every seat once the crystal has burst, by step: with its Fire in hand, and near the crystal while it waits to be
 * lit. The infusion's head is approved wording (r2-battery-transition).
 */
export const OWN_FIRE: Partial<Record<number, BatteryPrompt>> = {
  [BSTEP.hands]: { head: 'You\'ve learned to channel fire', keys: [F, 'then', { key: 'rmb', hold: true }] },
  [BSTEP.after]: { head: 'Light the crystal', keys: [F, 'then', { key: 'rmb', hold: true }] },
};

const LOTUS_STEP_UP: BatteryPrompt = { ...STEP_UP, head: 'Turrets failing! Take manual control' };
const LOTUS_RING: BatteryPrompt = { ...DRIVING[BSTEP.ring]!, head: 'Shield down! Fire nova' };
/** Where the opening ends for now: past the bridge, once whoever led the party there has said their line, for a wizard this near them (u). */
export const THE_END: BatteryPrompt = { head: 'The opening ends here for now', keys: [] };
const END_NEAR = 25;
/** Is seat i at the opening's end, with its guide? */
export function atTheEnd(w: World, i: number): boolean {
  const g = leadBody(w, WEST_LEAD), b = w.bodies;
  return g >= 0 && leadPhase(w, WEST_LEAD) === LEAD_PHASE.there && lineOver(w, 'itsDead', 1.2) && Math.hypot(b.x[g] - b.x[i], b.y[g] - b.y[i]) < END_NEAR;
}

/** u from a wizard within which a free lotus's circle is near enough to ask them onto it, once it is on their screen; and from the crystal within which they are shown the way to one. */
const CIRCLE_NEAR = 12, CIRCLE_WAY = 45;
/** A wizard on foot who could take a lotus: the free circle nearest them, and whether any free one is near and on their screen. */
export function circleFor(w: World, i: number, last = -1): { k: number; at: readonly [number, number]; near: boolean } | undefined {
  const site = siteOf(w.def), b = w.bodies, d = w.battery;
  if (!d || !site.lotus || !site.well || !w.enc.state[0] || w.enc.state[1] > BSTEP.free || possessed(w, i) || !alive(w, i) || b.downed[i]) return undefined;
  if (Math.hypot(site.well[0] - b.x[i], site.well[1] - b.y[i]) > CIRCLE_WAY) return undefined;
  let k = -1, far = Infinity, near = false;
  site.circles.forEach(([x, y], c) => {
    // (the one they were shown a moment ago keeps its place against one no nearer, or the way would flick between two)
    const u = Math.hypot(x - b.x[i], y - b.y[i]) - (c === last ? 3 : 0);
    if (d.drive.includes(c)) return;
    if (u < far) { far = u; k = c; }
    near ||= Math.hypot(x - b.x[i], y - b.y[i]) < CIRCLE_NEAR && framed(w, i, [x, y]);
  });
  return k < 0 ? undefined : { k, at: site.circles[k], near };
}

/** What the lesson asks of seat i at this step. */
export function lessonPrompt(w: World, i: number, driving: boolean, lotus: boolean): BatteryPrompt | undefined {
  const step = w.enc.state[1];
  if (step === BSTEP.repair) return atTheEnd(w, i) ? THE_END : undefined;
  if (step === BSTEP.after && wellAway(w, i) >= WELL.see) return undefined; // it takes no Fire yet, or an arrow stands for the words (view3d/hud3d.ts)
  if (step === BSTEP.hands && !infused(w)) return undefined;
  // (the crystal's is a goal, not a lesson: it stays till the crystal is lit)
  if (step === BSTEP.hands && w.seats.used[i] & USED.handFire) return undefined;
  if (step >= BSTEP.hands) return OWN_FIRE[step];
  if (driving && w.seats.used[i] & (TAUGHT_BY[step] ?? 0)) return undefined;
  if (driving) return lotus && step === BSTEP.ring ? LOTUS_RING : DRIVING[step];
  // (at a lotus the words wait for its circle; till then arrows on the ground lead there: view3d/battery.ts)
  if (step <= BSTEP.free) return !lotus ? STEP_UP : circleFor(w, i)?.near ? LOTUS_STEP_UP : undefined;
}
