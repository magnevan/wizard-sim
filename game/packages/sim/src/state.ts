/**
 * Snapshot, restore and hash. Rollback needs the first two to be cheap; lockstep desync checks
 * need the third. All three walk `buffers(world)`, so any new state array must be added there.
 */
import { buffers, type World } from './world';
import { decodeSurf, encodeSurf, surfEntryFits } from './surf-state';

/** One byte array per buffer, then the floor's live cells as the last (its length varies with what is lit; surf-state.ts). */
export type Snapshot = Uint8Array[];

const bytesOf = (v: ArrayBufferView) => new Uint8Array(v.buffer, v.byteOffset, v.byteLength);

export function snapshot(w: World): Snapshot {
  return [...buffers(w).map((v) => bytesOf(v).slice()), encodeSurf(w)];
}

export function restore(w: World, s: Snapshot): void {
  const bufs = buffers(w);
  if (bufs.length + 1 !== s.length) throw new Error('snapshot does not match this world layout');
  if (!surfEntryFits(s[bufs.length], w.surf.kind.length)) throw new Error('snapshot does not match this world layout'); // before anything is written
  for (let i = 0; i < bufs.length; i++) bytesOf(bufs[i]).set(s[i]);
  decodeSurf(w, s[bufs.length]);
  w.events.length = 0;
}

/** FNV-1a (32-bit) over every state byte. Equal hashes on two peers mean equal worlds. */
export function hashWorld(w: World): number {
  let h = 0x811c9dc5;
  for (const v of buffers(w)) {
    const b = bytesOf(v);
    for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 0x01000193);
  }
  const f = encodeSurf(w);
  for (let i = 0; i < f.length; i++) h = Math.imul(h ^ f[i], 0x01000193);
  return h >>> 0;
}

/**
 * Makes `w` the world `fresh` is, keeping the object (everything holds it). Same layout: a copy
 * of its state. A different layout (a survive world and another room): its pools are swapped in.
 */
export function replaceWorld(w: World, fresh: World): void {
  if (sameLayout(w, fresh)) { restore(w, snapshot(fresh)); w.dims = fresh.dims; w.def = fresh.def; w.terrain = fresh.terrain; w.mode = fresh.mode; w.starts = fresh.starts; w.made = fresh.made; return; }
  Object.assign(w, fresh);
}

/** True when two worlds' `buffers()` match one for one in size, so one's snapshot restores into the other. */
export function sameLayout(a: World, b: World): boolean {
  const x = buffers(a), y = buffers(b);
  if (x.length !== y.length || a.surf.kind.length !== b.surf.kind.length) return false;
  for (let i = 0; i < x.length; i++) if (x[i].byteLength !== y[i].byteLength || x[i].constructor !== y[i].constructor) return false;
  return true;
}

export const hex = (h: number): string => h.toString(16).padStart(8, '0');

/** Snapshot into existing buffers (no garbage): rollback takes one every tick. */
export function snapshotInto(w: World, into: Snapshot | null): Snapshot {
  const bufs = buffers(w);
  if (!into || into.length !== bufs.length + 1) return snapshot(w);
  for (let i = 0; i < bufs.length; i++) into[i].set(bytesOf(bufs[i]));
  into[bufs.length] = encodeSurf(w, into[bufs.length]);
  return into;
}

/** The same hash as hashWorld, of a snapshot. */
export function hashSnapshot(s: Snapshot): number {
  let h = 0x811c9dc5;
  for (const b of s) for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 0x01000193);
  return h >>> 0;
}
