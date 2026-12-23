/**
 * The flame room's prompts (sim flame.ts), grey-test simple: the next move as keys over a few words. The words are
 * placeholders.
 */
import { FLAME, FLAME_PHASE, FS, FW, MAX_SEATS, T, archerOver, arrowsOf, atFlame, atWell, flameOn, flameSite, glassStopped, inTheOpen, resting, shelter, volleyLeft, wellClear, type World } from '@wizard-sim/sim';
import type { BatteryPrompt } from './battery-text';
import { THE_END, downPrompt } from './battery-text';

const CLEAR: BatteryPrompt = { head: 'Drive them off the well', keys: [] };
const STEADY: BatteryPrompt = { head: 'Steady the well', keys: [{ key: 'x' }] };
const HANDS: BatteryPrompt = { head: 'Steady the well', keys: [{ key: 'x', hold: true }] };
const LIGHT: BatteryPrompt = { head: 'Set the cart alight', keys: [{ key: 'fire' }, 'then', { key: 'rmb', hold: true }] };
const AGAIN: BatteryPrompt = { head: 'It\'s out: light it again', keys: [{ key: 'fire' }, 'then', { key: 'rmb', hold: true }] };
const PANE_KEYS: BatteryPrompt['keys'] = [{ key: 'shield' }, 'then', { key: 'shift' }, 'plus', { key: 'lmb' }];
const TRY: BatteryPrompt = { head: 'Put up a wall of glass', keys: PANE_KEYS };
const ARROWS: BatteryPrompt = { head: 'Arrows! Drag out your glass', keys: PANE_KEYS };
const COVERED: BatteryPrompt = { head: 'Wait for them to land', keys: [] };
const RUN: BatteryPrompt = { head: 'Run for the cart', keys: [] };
const SHIELD: BatteryPrompt = { head: 'Keep them off the fire', keys: PANE_KEYS };
const DONE: BatteryPrompt = { head: 'The wall is shut. Again?', keys: [{ key: 'x' }] };

/** s the word about keeping the goblins off the fire stays up, once they first come for it. */
const FENCE = 5;
/** u: how near the ramp down west of the cart a wizard is told that the opening ends here for now. */
const RAMP = 14;
function atRamp(w: World, i: number): boolean {
  const o = flameSite(w.def)!, x = w.bodies.x[i] - o.x;
  return x < FLAME.pylons[3] - RAMP && x > FLAME.shut && Math.abs(w.bodies.y[i] - o.y) < 60;
}

/** Is the volley under way stopped at the archers for whoever stands at x? */
const stoppedAt = (w: World, x: number): boolean => { const n = archerOver(x - flameSite(w.def)!.x); return n >= 0 && arrowsOf(w, n, FLAME.ranks - 1) !== 'land'; };

export function flamePrompt(w: World, i: number): BatteryPrompt | undefined {
  const f = w.flame;
  if (!f || !flameOn(w) || i < 0 || i >= MAX_SEATS || !w.seats.active[i] || !atFlame(w, i)) return undefined;
  const phase = f.state[FS.phase], b = w.bodies, site = flameSite(w.def)!;
  if (phase === FLAME_PHASE.done) return site.grey ? DONE : atRamp(w, i) ? THE_END : undefined;
  const down = downPrompt(w, i);
  if (down) return down;
  if (phase === FLAME_PHASE.well) return wellClear(w) ? (site.grey ? STEADY : HANDS) : atWell(w, i) ? CLEAR : undefined;
  if (resting(w)) return f.state[FS.calm] > T(FLAME.landed) ? TRY : undefined;
  if (!glassStopped(w) && !inTheOpen(w, i)) return undefined;
  const knows = !!(f.state[FS.caught] & (1 << i)); // your own glass has caught a volley: nothing more to tell
  if (inTheOpen(w, i) && (!f.state[FS.held] || volleyLeft(w) > 0)) return knows ? undefined : volleyLeft(w) <= 0 ? RUN : shelter(w, b.x[i], b.y[i]) >= 0 || stoppedAt(w, b.x[i]) ? COVERED : ARROWS;
  if (f.wedge[FW.lit] && !f.state[FS.held]) return knows ? undefined : RUN;
  // how much has burned is the bar's to tell
  if (f.wedge[FW.lit]) return f.state[FS.came] > 0 && f.state[FS.came] < T(FENCE) ? SHIELD : undefined;
  return f.wedge[FW.burned] > 0 ? AGAIN : b.x[i] - site.x < 0 ? LIGHT : undefined;
}
