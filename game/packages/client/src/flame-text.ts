/**
 * The flame room's prompts (sim flame.ts), grey-test simple: the next move as keys over a few words. The words are
 * placeholders.
 */
import { FLAME, FLAME_PHASE, FS, FW, MAX_SEATS, T, archerOver, arrowsOf, atFlame, atWell, cartHeld, flameOn, flameSite, glassStopped, inTheOpen, resting, shelter, volleyLeft, wallShut, wellClear, type World } from '@wizard-sim/sim';
import type { BatteryPrompt } from './battery-text';
import { THE_END, downPrompt } from './battery-text';

const CLEAR: BatteryPrompt = { head: 'Drive them off the well', keys: [] };
const STEADY: BatteryPrompt = { head: 'Steady the well', keys: [{ key: 'x' }] };
const TO_WELL: BatteryPrompt = { head: 'Go to the well', keys: [] };
const HANDS: BatteryPrompt = { head: 'Steady the well', keys: [{ key: 'x', hold: true }] };
const LIGHT: BatteryPrompt = { head: 'Set the cart alight', keys: [{ key: 'fire' }, 'then', { key: 'rmb', hold: true }] };
const AGAIN: BatteryPrompt = { head: 'It\'s out: light it again', keys: [{ key: 'fire' }, 'then', { key: 'rmb', hold: true }] };
const HELD: BatteryPrompt = { head: 'Burn them off the cart first', keys: [] };
const PANE_KEYS: BatteryPrompt['keys'] = [{ key: 'shield' }, 'then', { key: 'shift' }, 'plus', { key: 'lmb' }];
const TRY: BatteryPrompt = { head: 'Put up a wall of glass', keys: PANE_KEYS };
const ARROWS: BatteryPrompt = { head: 'Arrows! Drag out your glass', keys: PANE_KEYS };
const COVERED: BatteryPrompt = { head: 'Wait for them to land', keys: [] };
const RUN: BatteryPrompt = { head: 'Run for the cart', keys: [] };
const SHIELD: BatteryPrompt = { head: 'Keep them off the fire', keys: PANE_KEYS };
const DONE: BatteryPrompt = { head: 'The wall is shut. Again?', keys: [{ key: 'x' }] };

/** s the word about keeping the goblins off the fire stays up, once they first come for it. */
const FENCE = 5;
/** s after the wall stands shut (the guard has said so) that the opening ends here for now, and how far that is told, u from the line and its ends: over the strip and down the whole ramp. */
const ENDS = 4, SOUTH = 75, ROUND = 30, EAST = 10;
function atEnd(w: World, i: number): boolean {
  const o = flameSite(w.def)!, x = w.bodies.x[i] - o.x, y = w.bodies.y[i] - o.y;
  return wallShut(w) >= T(ENDS) && x > FLAME.shut - ROUND && x < o.pylon + EAST && y > -ROUND && y < SOUTH;
}

/** Is the volley under way stopped at the archers for whoever stands at x? */
const stoppedAt = (w: World, x: number): boolean => { const n = archerOver(x - flameSite(w.def)!.x); return n >= 0 && arrowsOf(w, n, FLAME.ranks - 1) !== 'land'; };

export function flamePrompt(w: World, i: number): BatteryPrompt | undefined {
  const f = w.flame;
  if (!f || !flameOn(w) || i < 0 || i >= MAX_SEATS || !w.seats.active[i]) return undefined;
  const phase = f.state[FS.phase], b = w.bodies, site = flameSite(w.def)!;
  if (phase === FLAME_PHASE.done) return site.grey ? DONE : atEnd(w, i) ? THE_END : undefined;
  if (!atFlame(w, i)) return undefined;
  const down = downPrompt(w, i);
  if (down) return down;
  if (phase === FLAME_PHASE.well) return !wellClear(w) ? (atWell(w, i) ? CLEAR : undefined) : !atWell(w, i) ? TO_WELL : site.grey ? STEADY : HANDS;
  if (resting(w)) return f.state[FS.calm] > T(FLAME.landed) ? TRY : undefined;
  if (!glassStopped(w) && !inTheOpen(w, i)) return undefined;
  const knows = !!(f.state[FS.caught] & (1 << i)); // your own glass has caught a volley: nothing more to tell
  if (inTheOpen(w, i) && (!f.state[FS.held] || volleyLeft(w) > 0)) return knows ? undefined : volleyLeft(w) <= 0 ? RUN : shelter(w, b.x[i], b.y[i]) >= 0 || stoppedAt(w, b.x[i]) ? COVERED : ARROWS;
  if (f.wedge[FW.lit] && !f.state[FS.held]) return knows ? undefined : RUN;
  // how much has burned is the bar's to tell
  if (f.wedge[FW.lit]) return f.state[FS.came] > 0 && f.state[FS.came] < T(FENCE) ? SHIELD : undefined;
  // (with goblins on it, fire goes out again at once)
  return f.wedge[FW.burned] > 0 ? (cartHeld(w) ? HELD : AGAIN) : b.x[i] - site.x < 0 ? LIGHT : undefined;
}
