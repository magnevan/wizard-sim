/** The world a stretch starts from, in the build under test. */
import { inflateSync } from 'node:zlib';
import { createWorld, loadRoom, restore, roomLoaded, snapshot, type Room, type Snapshot, type World } from '../../packages/sim/src';
import { buffers } from '../../packages/sim/src/world';
import { replaceTuning } from '../../packages/client/src/tune-io';
import { withAllRunes } from '../../packages/client/src/rune-grant';
import type { Pack, Stretch } from './format';
import { layout } from './layout';

/** An empty world of the pack's room, as match-replay.ts makes one. */
export function blank(p: Pack): World {
  const w = createWorld(7, p.players, { room: p.room as Room, checkpoint: p.checkpoint, party: p.party });
  w.starts = structuredClone(p.starts);
  if (p.runes) w.mode = withAllRunes(w.mode);
  if (p.sword) w.mode = { ...w.mode, swordTrial: true };
  return w;
}

/**
 * The stretch's world as a snapshot of this build's layout. Every buffer goes to the one of the same name; one that has
 * grown or shrunk since is copied as far as both go, and one that is new keeps what a fresh room has. `differ` names those.
 */
export async function carry(p: Pack, s: Stretch): Promise<{ snap: Snapshot; differ: string[] }> {
  if (!roomLoaded(p.room as Room)) await loadRoom(p.room as Room);
  replaceTuning(s.tuning);
  const w = blank(p), raw = new Uint8Array(inflateSync(Buffer.from(s.world, 'base64'))), had = new Map<string, Uint8Array>();
  let o = 0;
  for (const [name, bytes] of p.names) { had.set(name, raw.subarray(o, o + bytes)); o += bytes; }
  const names = layout(w), snap = snapshot(w), differ: string[] = [];
  names.forEach(([name], i) => {
    const old = had.get(name);
    if (!old || old.length !== snap[i].length) differ.push(name);
    if (old) snap[i].set(old.subarray(0, snap[i].length));
    had.delete(name);
  });
  differ.push(...had.keys());
  snap[buffers(w).length] = raw.slice(o);
  restore(w, snap); // (throws if the floor doesn't fit)
  return { snap: snapshot(w), differ };
}
