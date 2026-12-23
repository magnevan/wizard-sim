/**
 * The flame room's prompts (sim flame.ts), grey-test simple: the next move as keys over a few words. The words are
 * placeholders.
 */
import { CART, FLAME, FLAME_PHASE, FS, FW, MAX_SEATS, WALL, archerOver, arrowsOf, atWell, glassStopped, inTheOpen, shelter, volleyLeft, wellClear, type World } from '@wizard-sim/sim';
import type { BatteryPrompt } from './battery-text';
import { downPrompt } from './battery-text';

const CLEAR: BatteryPrompt = { head: 'Drive them off the well', keys: [] };
const STEADY: BatteryPrompt = { head: 'Steady the well', keys: [{ key: 'x' }] };
const LIGHT: BatteryPrompt = { head: 'Set the cart alight', keys: [{ key: 'fire' }, 'then', { key: 'rmb', hold: true }] };
const AGAIN: BatteryPrompt = { head: 'It\'s out: light it again', keys: [{ key: 'fire' }, 'then', { key: 'rmb', hold: true }] };
const PANE_KEYS: BatteryPrompt['keys'] = [{ key: 'shield' }, 'then', { key: 'shift' }, 'plus', { key: 'lmb' }];
const ARROWS: BatteryPrompt = { head: 'Arrows! Drag out your glass', keys: PANE_KEYS };
const COVERED: BatteryPrompt = { head: 'Wait for them to land', keys: [] };
const RUN: BatteryPrompt = { head: 'Run for the cart', keys: [] };
const SHIELD: BatteryPrompt = { head: 'Keep them off the fire', keys: PANE_KEYS };
const SHIELDED: BatteryPrompt = { head: 'Keep them off the fire', keys: [] };
const DONE: BatteryPrompt = { head: 'The wall is shut. Again?', keys: [{ key: 'x' }] };

/** Is the volley under way stopped at the archers for whoever stands at x? */
const stoppedAt = (w: World, x: number): boolean => { const n = archerOver(x); return n >= 0 && arrowsOf(w, n, FLAME.ranks - 1) !== 'land'; };

export function flamePrompt(w: World, i: number): BatteryPrompt | undefined {
  const f = w.flame;
  if (!f || i < 0 || i >= MAX_SEATS || !w.seats.active[i]) return undefined;
  const phase = f.state[FS.phase], b = w.bodies;
  if (phase === FLAME_PHASE.done) return DONE;
  const down = downPrompt(w, i);
  if (down) return down;
  if (phase === FLAME_PHASE.well) return wellClear(w) ? STEADY : atWell(w, i) ? CLEAR : undefined;
  if (!glassStopped(w)) return undefined;
  if (inTheOpen(w, i) && (!f.state[FS.held] || volleyLeft(w) > 0)) return volleyLeft(w) <= 0 ? RUN : shelter(w, b.x[i], b.y[i]) >= 0 || stoppedAt(w, b.x[i]) ? COVERED : ARROWS;
  if (f.wedge[FW.lit] && !f.state[FS.held]) return RUN;
  // how much has burned is the bar's to tell
  if (f.wedge[FW.lit]) return w.walls.owner.some((o, k) => o === i && w.walls.x1[k] < CART[1] + 1 && (w.walls.type[k] === WALL.barrier || w.walls.type[k] === WALL.curtain)) ? SHIELDED : SHIELD;
  return f.wedge[FW.burned] > 0 ? AGAIN : b.x[i] < 0 ? LIGHT : undefined;
}
