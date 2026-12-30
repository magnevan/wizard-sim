/**
 * Plays a leg of a match log again (match-log.ts), checking the world against the hashes the player's page kept. With no
 * view, so it runs in node too (scripts/read-report.mjs, the tests).
 *
 * The replay must run the build the report came from: a snapshot fits one world layout, and a rule changed since plays
 * out differently. Where it goes wrong it says so and carries on from the next keyframe.
 */
import { INPUT_BYTES, MAX_SEATS, createWorld, hashWorld, loadRoom, restore, roomLoaded, step, type Room, type Tally, type World } from '@wizard-sim/sim';
import { KEEP_TICKS, legInputs, type LegFile } from './match-log';
import { unpackSnap } from './net/peer-msg';
import { withAllRunes } from './rune-grant';
import { replaceTuning } from './tune-io';

export interface LegReplay {
  world: World;
  /** Hashes compared, and the ticks where the replay's world differed from the player's (picked up again at the next keyframe). */
  compared: number;
  wrong: number[];
}

/** A report comes from anyone: a leg whose sizes don't add up is refused before it is played. */
export function checkLeg(f: LegFile): void {
  const whole = (n: unknown, lo: number, hi: number) => Number.isInteger(n) && (n as number) >= lo && (n as number) <= hi;
  if (!whole(f.seats, 1, MAX_SEATS) || !whole(f.players, 1, MAX_SEATS) || !whole(f.first, 0, 0x7fffffff) || !whole(f.ticks, 0, KEEP_TICKS * 2)
    || typeof f.inputs !== 'string' || atob(f.inputs).length !== f.ticks * f.seats * INPUT_BYTES) throw new Error("the leg's sizes don't add up");
}

/** A world of the leg's layout, for its keyframes to be put back into, and what puts the tuning of a tick in force (`anyway`: also when it is this leg's already, as another may have been played since). */
export async function legWorld(f: LegFile): Promise<{ world: World; tuneTo(tick: number, anyway?: boolean): void }> {
  const room = f.room as Room;
  if (!roomLoaded(room)) await loadRoom(room);
  const tuneAt = (t: number) => f.tunes.filter((x) => x.at <= t).at(-1);
  let tune = tuneAt(f.first);
  replaceTuning(tune?.map ?? {});
  const world = createWorld(7, f.players, { room, checkpoint: f.checkpoint, party: f.party });
  world.starts = structuredClone(f.starts);
  if (f.runes) world.mode = withAllRunes(world.mode);
  if (f.sword) world.mode = { ...world.mode, swordTrial: true };
  return { world, tuneTo: (t, anyway = false) => { const now = tuneAt(t); if (now !== tune || anyway) { tune = now; replaceTuning(now?.map ?? {}); } } };
}

/** `each` sees the world after every step. `until`: stop at the start of this tick. `tally`: told what happens in it (sim tally.ts). */
export async function replayLeg(f: LegFile, each: (w: World) => void = () => {}, until = Infinity, tally?: Tally): Promise<LegReplay> {
  checkLeg(f);
  const { world, tuneTo } = await legWorld(f);
  world.tally = tally;
  const keys = new Map(f.keyframes.map((k) => [k.tick, k]));
  const hashes = new Map(f.hashes), inputs = legInputs(f), wrong: number[] = [];
  let compared = 0, lost = true;
  for (let t = f.first; ; t++) {
    const want = hashes.get(t);
    if (want !== undefined && !lost) {
      compared++;
      if (hashWorld(world) !== want) { wrong.push(t); lost = true; }
    }
    const key = keys.get(t);
    if (key && (lost || key.edited)) { restore(world, await unpackSnap(key.snap)); lost = false; }
    if (t >= f.first + f.ticks || t >= until) break;
    tuneTo(t);
    step(world, inputs(t));
    each(world);
  }
  return { world, compared, wrong };
}
