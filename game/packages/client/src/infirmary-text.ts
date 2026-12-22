/**
 * The infirmary's prompts (sim infirmary.ts has the fix): near a knot still standing, cut it; once Life has come, heal
 * yourself when you are hurt (the battery's prompt), the old soldier by the well (sim patients.ts), and, until it has
 * been done once, the bunch all together. The words are placeholders: the real lines come from the script stage, after the blockout
 * (docs/campaign/README.md, stage 5).
 */
import { KIND, MAX_BODIES, MAX_SEATS, wellFree, wellHeld, wellKnot, type World, LINES, ROAD_GUARD_NEAR, standAt, lineId, OLD, PT, ringPromptOn, WAYSIDE } from '@wizard-sim/sim';
import { HEAL, HURT } from './battery-text';
import type { Token } from './key-caps';

export interface InfPrompt { keys: Token[]; head?: string }

export const CUT: InfPrompt = { head: 'Cut the vines', keys: [{ key: 'rmb' }] };
/** At the well's knots while the drill still runs (yard-gate.ts): they take no blow yet. */
export const HELD: InfPrompt = { head: 'Wait for your friends', keys: [] };
/** The first cast, once Life has come: the old soldier on the stretcher, till he sits up. */
export const HEAL_OLD: InfPrompt = { head: 'Life: heal the old soldier', keys: [{ key: 'life' }, 'then', { key: 'rmb', hold: true }] };
/** By the hurt on the road up (sim wayside.ts), to a wizard who hasn't healed anybody yet. */
export const HEAL_WAY: InfPrompt = { head: 'Life: heal the hurt soldier', keys: [{ key: 'life' }, 'then', { key: 'rmb', hold: true }] };
/** By three or more of the hurt sitting together, until somebody has done it once (sim patients.ts ringPromptOn). */
export const HEAL_RING: InfPrompt = { head: 'Heal them all at once', keys: [{ key: 'life' }, 'then', { key: 'shift' }, 'plus', { key: 'rmb' }] };
/** The guard's two lines (sim lines.ts), as a prompt in a world with no captions: the infirmary on its own. */
export const GUARD_WAIT: InfPrompt = { head: LINES[lineId('notYet')]!.text, keys: [] };
export const GUARD_GO: InfPrompt = { head: LINES[lineId('goOn')]!.text, keys: [] };
/** u: a knot this near shows CUT. */
const NEAR = 4;
/** u: the old soldier this near, from anywhere round the well, shows HEAL_OLD. */
const OLD_NEAR = 15;
/** u: one of the hurt by the road this near shows HEAL_WAY. */
const WAY_NEAR = 9;

/** What seat i should see now, or nothing. */
export function infirmaryPrompt(w: World, i: number): InfPrompt | undefined {
  if (!w.inf || i < 0 || i >= MAX_SEATS) return undefined;
  const b = w.bodies, free = wellFree(w);
  if (free && b.hp[i] < HURT * b.maxHp[i]) return HEAL;
  const old = w.inf.slot[OLD];
  if (free && w.inf.phase[OLD] === PT.down && old >= 0 && Math.hypot(b.x[old] - b.x[i], b.y[old] - b.y[i]) < OLD_NEAR) return HEAL_OLD;
  if (ringPromptOn(w, i)) return HEAL_RING;
  for (let k = MAX_SEATS; k < MAX_BODIES; k++) {
    if (b.kind[k] !== KIND.enemy || !w.inf.tag[k]) continue;
    if (Math.hypot(b.x[k] - b.x[i], b.y[k] - b.y[i]) < NEAR) return wellHeld(w) && wellKnot(w, k) ? HELD : CUT;
  }
  return guardPrompt(w, i);
}

/** Beside one of the hurt on the road up who isn't well yet: to a wizard who has healed nobody so far, since whoever has knows how. */
export function wayPrompt(w: World, i: number): InfPrompt | undefined {
  if (!w.inf || i < 0 || i >= MAX_SEATS) return undefined;
  const b = w.bodies;
  for (let k = 0; k < WAYSIDE.length; k++) {
    const j = w.inf.waySlot[k];
    if (j >= 0 && !w.inf.wayT[k] && Math.hypot(b.x[j] - b.x[i], b.y[j] - b.y[i]) < WAY_NEAR) return b.hp[i] < HURT * b.maxHp[i] ? HEAL : w.inf.hasHealed[i] ? undefined : HEAL_WAY;
  }
  return undefined;
}

/** The guard's line, for a seat beside him: he is far down the road, past where the infirmary's other prompts reach. */
export function guardPrompt(w: World, i: number): InfPrompt | undefined {
  const at = w.inf && !w.talk && i >= 0 && i < MAX_SEATS ? standAt(w.def, 'roadGuard', 'calm') : undefined;
  if (!at || Math.hypot(w.bodies.x[i] - at[0], w.bodies.y[i] - at[1]) > ROAD_GUARD_NEAR) return undefined;
  return wellFree(w) ? GUARD_GO : GUARD_WAIT;
}
