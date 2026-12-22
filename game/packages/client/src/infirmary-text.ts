/**
 * The infirmary's prompts (sim infirmary.ts has the fix): near a knot still standing, cut it; once Life has come, heal
 * yourself when the thorns have hurt you (the battery's prompt). The words are placeholders: the real lines come from
 * the script stage, after the blockout (docs/campaign/README.md, stage 5).
 */
import { KIND, MAX_BODIES, MAX_SEATS, wellFree, wellHeld, wellKnot, type World } from '@wizard-sim/sim';
import { HEAL, HURT } from './battery-text';
import type { Token } from './key-caps';

export interface InfPrompt { keys: Token[]; head?: string }

export const CUT: InfPrompt = { head: 'Cut the vines', keys: [{ key: 'rmb' }] };
/** At the well's knots while the drill still runs (yard-gate.ts): they take no blow yet. */
export const HELD: InfPrompt = { head: 'Wait for your friends', keys: [] };
/** The first cast, right as Life comes: what it is for. */
export const FIRST_HEAL: InfPrompt = { head: 'Life: heal yourself', keys: HEAL.keys };
/** u: a knot this near shows CUT. */
const NEAR = 4;
/** ticks after the well comes free that FIRST_HEAL shows, hurt or not. */
const FIRST = 6 * 60;

/** When this world's well came free (its tick), null not yet, or -Infinity if it already was when first seen. */
let freedAt: number | null = null, freedWorld: World | null = null;

/** What seat i should see now, or nothing. */
export function infirmaryPrompt(w: World, i: number): InfPrompt | undefined {
  if (!w.inf || i < 0 || i >= MAX_SEATS) return undefined;
  const b = w.bodies, free = wellFree(w), now = w.clock[0];
  if (freedWorld !== w) { freedWorld = w; freedAt = free ? -Infinity : null; }
  if (free && freedAt === null) freedAt = now;
  if (free && now - (freedAt ?? 0) < FIRST) return FIRST_HEAL;
  if (free && b.hp[i] < HURT * b.maxHp[i]) return HEAL;
  for (let k = MAX_SEATS; k < MAX_BODIES; k++) {
    if (b.kind[k] !== KIND.enemy || !w.inf.tag[k]) continue;
    if (Math.hypot(b.x[k] - b.x[i], b.y[k] - b.y[i]) < NEAR) return wellHeld(w) && wellKnot(w, k) ? HELD : CUT;
  }
  return undefined;
}
