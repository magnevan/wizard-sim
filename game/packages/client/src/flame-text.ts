/**
 * The flame room's prompts (sim flame.ts), grey-test simple: the next move as keys over a few words. The words are
 * placeholders.
 */
import { EL, FLAME_PHASE, FS, FW, MAX_SEATS, W_LEN, type World } from '@wizard-sim/sim';
import type { BatteryPrompt } from './battery-text';
import { ALL_DOWN, DOWNED } from './battery-text';

const LIGHT: BatteryPrompt = { head: 'Set the heap alight', keys: [{ key: 'fire' }, 'then', { key: 'rmb', hold: true }] };
const AGAIN: BatteryPrompt = { head: 'It\'s out: light it again', keys: [{ key: 'fire' }, 'then', { key: 'rmb', hold: true }] };
const PANE: BatteryPrompt = { head: 'Arrows! Plant a pane', keys: [{ key: 'shield' }, 'then', { key: 'shift' }, 'plus', { key: 'lmb' }] };
const DONE: BatteryPrompt = { head: 'Silence. Again?', keys: [{ key: 'x' }] };

export function flamePrompt(w: World, i: number): BatteryPrompt | undefined {
  const f = w.flame;
  if (!f || i < 0 || i >= MAX_SEATS || !w.seats.active[i]) return undefined;
  const phase = f.state[FS.phase], b = w.bodies;
  if (phase === FLAME_PHASE.done) return DONE;
  if (b.downed[i]) {
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && !b.downed[s]) return DOWNED;
    return ALL_DOWN;
  }
  const v = f.wedge, at = phase * W_LEN, lit = !!v[at + FW.lit], burned = v[at + FW.burned];
  if (phase === FLAME_PHASE.second && !(f.state[FS.planted] & (1 << i)) && w.party!.pools[EL.shield - 1] > 0) return PANE;
  if (lit) return { head: `Guard the flame: ${Math.floor(burned * 100)}%`, keys: [] };
  return burned > 0 ? AGAIN : phase === FLAME_PHASE.first || b.x[i] < 0 ? LIGHT : undefined;
}
