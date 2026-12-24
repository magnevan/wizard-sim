/**
 * The infirmary's prompts (sim infirmary.ts has the fix): where a swing reaches a knot still standing, cut it; once Life has come, the keys
 * of the cast that the people in front of you need (sim camp.ts). The words are placeholders: the real lines come from the script stage, after the blockout
 * (docs/campaign/README.md, stage 5).
 */
import { KIND, strikeReach, MAX_BODIES, MAX_SEATS, wellFree, wellHeld, wellKnot, type World, LINES, ROAD_GUARD_NEAR, standAt, lineId, WAYSIDE, castHint, ringMissed, type Taught } from '@wizard-sim/sim';
import { HEAL } from './battery-text';
import type { Token } from './key-caps';

export interface InfPrompt { keys: Token[]; head?: string }

export const CUT: InfPrompt = { head: 'Cut the vines', keys: [{ key: 'rmb' }] };
/** At the well's knots while the drill still runs (yard-gate.ts): they take no blow yet. */
export const HELD: InfPrompt = { head: 'Wait for your friends', keys: [] };
/** The cast the people in front of you need (sim camp.ts castHint): its keys and no more, once for each wizard. */
export const CAST: Readonly<Record<Taught, InfPrompt>> = {
  beam: { keys: [{ key: 'life' }, 'then', { key: 'rmb', hold: true }] },
  spring: { keys: [{ key: 'life' }, 'then', { key: 'shift' }, 'plus', { key: 'lmb' }] },
  ring: { keys: [{ key: 'life' }, 'then', { key: 'shift' }, 'plus', { key: 'rmb' }] },
  self: HEAL,
};
/** The ring again, after the palm went out instead: the cursor goes on yourself. */
export const RING_ON_YOU: InfPrompt = { keys: [{ key: 'life' }, 'then', { key: 'you' }, 'plus', { key: 'shift' }, 'plus', { key: 'rmb' }] };
/** By the hurt on the road up (sim wayside.ts), to a wizard who hasn't healed anybody yet. */
export const HEAL_WAY: InfPrompt = { head: 'Life: heal the hurt soldier', keys: [{ key: 'life' }, 'then', { key: 'rmb', hold: true }] };
/** The guard's two lines (sim lines.ts), as a prompt in a world with no captions: the infirmary on its own. */
export const GUARD_WAIT: InfPrompt = { head: LINES[lineId('notYet')]!.text, keys: [] };
export const GUARD_GO: InfPrompt = { head: LINES[lineId('goOn')]!.text, keys: [] };
/** u: one of the well's knots this near shows HELD while the drill runs. */
const NEAR = 4;
/** u: one of the hurt by the road this near shows HEAL_WAY. */
const WAY_NEAR = 9;

/** What seat i should see now, or nothing. */
export function infirmaryPrompt(w: World, i: number): InfPrompt | undefined {
  if (!w.inf || i < 0 || i >= MAX_SEATS) return undefined;
  const b = w.bodies, cast = castHint(w, i);
  if (cast) return cast === 'ring' && ringMissed(w, i) ? RING_ON_YOU : CAST[cast];
  for (let k = MAX_SEATS; k < MAX_BODIES; k++) {
    if (b.kind[k] !== KIND.enemy || !w.inf.tag[k]) continue;
    const d = Math.hypot(b.x[k] - b.x[i], b.y[k] - b.y[i]);
    if (wellHeld(w) && wellKnot(w, k)) { if (d < NEAR) return HELD; }
    else if (d <= strikeReach(w, i) + b.r[k]) return CUT;
  }
  return guardPrompt(w, i);
}

/** Beside one of the hurt on the road up who isn't well yet: to a wizard who has healed nobody so far, since whoever has knows how. With nobody hurt near, a hurt wizard is shown how to heal themselves, once. */
export function wayPrompt(w: World, i: number): InfPrompt | undefined {
  if (!w.inf || i < 0 || i >= MAX_SEATS) return undefined;
  const b = w.bodies;
  for (let k = 0; k < WAYSIDE.length; k++) {
    const j = w.inf.waySlot[k];
    if (j >= 0 && !w.inf.wayT[k] && Math.hypot(b.x[j] - b.x[i], b.y[j] - b.y[i]) < WAY_NEAR) return w.inf.hasHealed[i] ? undefined : HEAL_WAY;
  }
  return castHint(w, i) === 'self' ? HEAL : undefined;
}

/** The guard's line, for a seat beside him: he is far down the road, past where the infirmary's other prompts reach. */
export function guardPrompt(w: World, i: number): InfPrompt | undefined {
  const at = w.inf && !w.talk && i >= 0 && i < MAX_SEATS ? standAt(w.def, 'roadGuard', 'calm') : undefined;
  if (!at || Math.hypot(w.bodies.x[i] - at[0], w.bodies.y[i] - at[1]) > ROAD_GUARD_NEAR) return undefined;
  return wellFree(w) ? GUARD_GO : GUARD_WAIT;
}
