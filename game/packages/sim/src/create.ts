/**
 * createWorld: a new world of a room, under that room's mode (modes.ts), and come in by a gate when its checkpoint says
 * so (arrive.ts). Kept apart from world.ts so world.ts never imports the modes (which import it), and the cycle can't
 * bite at load time.
 */
import { arrive } from './arrive';
import type { WorldOpts } from './mode';
import { modeOf } from './modes';
import { createWorldWith, type World } from './world';

export function createWorld(seed: number, players: number, opts: WorldOpts = {}): World {
  const w = createWorldWith(modeOf(opts.room ?? 'sanctum'), seed, players, opts);
  arrive(w, opts.checkpoint);
  return w;
}
