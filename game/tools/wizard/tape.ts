/** Records a fight as one leg of a match log (packages/client/src/match-log.ts), so that whatever plays a report's match plays this. */
import { INPUT_BYTES, encodeInput, hashWorld, overrides, snapshot, tickOf, type PlayerInput, type World } from '../../packages/sim/src';
import { xorRows, type LegFile } from '../../packages/client/src/match-log';
import { toB64 } from '../../packages/client/src/net/bus';
import { packSnap } from '../../packages/client/src/net/peer-msg';

export function taper(w: World, checkpoint: string, room = 'challenge', players = 1) {
  const first = tickOf(w), snap = packSnap(snapshot(w)), starts = structuredClone(w.starts), rows: Uint8Array[] = [], hashes: [number, number][] = [], map = overrides();
  let seats = 0;
  return {
    /** Before each step. The wizard's inputs are whole numbers already (quantize), so the recording is what was played. */
    put(all: readonly PlayerInput[]): void {
      seats = all.length; if (tickOf(w) % 60 === 0) hashes.push([tickOf(w), hashWorld(w)]);
      const row = new Uint8Array(seats * INPUT_BYTES), v = new DataView(row.buffer); all.forEach((i, s) => encodeInput(i, v, s * INPUT_BYTES)); rows.push(row);
    },
    async leg(): Promise<LegFile> {
      const row = seats * INPUT_BYTES, all = new Uint8Array(rows.length * row); rows.forEach((r, n) => all.set(r, n * row));
      return { room, checkpoint, players, runes: false, starts, first, ticks: rows.length, seats, inputs: toB64(xorRows(all, row)), keyframes: [{ tick: first, snap: await snap }], hashes, tunes: Object.keys(map).length ? [{ at: first, map }] : [], notes: [], times: [] };
    },
  };
}
