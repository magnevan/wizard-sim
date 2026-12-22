/**
 * The flame room's prompts (sim flame.ts), grey-test simple: the next move as keys over a few words. The words are
 * placeholders.
 */
import { FLAME_PHASE, FS, FW, MAX_SEATS, WALL, W_LEN, type World } from '@wizard-sim/sim';
import type { BatteryPrompt } from './battery-text';
import { ALL_DOWN, DOWNED } from './battery-text';

const LIGHT: BatteryPrompt = { head: 'Set the heap alight', keys: [{ key: 'fire' }, 'then', { key: 'rmb', hold: true }] };
const AGAIN: BatteryPrompt = { head: 'It\'s out: light it again', keys: [{ key: 'fire' }, 'then', { key: 'rmb', hold: true }] };
const SHIELD: BatteryPrompt = { head: 'Shield the fire', keys: [{ key: 'shield' }, 'then', { key: 'shift' }, 'plus', { key: 'lmb' }] };
const SHIELDED: BatteryPrompt = { head: 'Shield the fire', keys: [] };
const GUARD: BatteryPrompt = { head: 'Guard the flame', keys: [] };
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
  // how much has burned is the bar's to tell
  if (lit) return phase === FLAME_PHASE.first ? GUARD : w.walls.owner.some((o, k) => o === i && (w.walls.type[k] === WALL.barrier || w.walls.type[k] === WALL.curtain)) ? SHIELDED : SHIELD;
  return burned > 0 ? AGAIN : phase === FLAME_PHASE.first || b.x[i] < 0 ? LIGHT : undefined;
}
