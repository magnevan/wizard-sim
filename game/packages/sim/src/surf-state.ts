/**
 * The floor's live cells: the few cells holding water, ice or fire, kept as a list so a tick ages only those, and a
 * snapshot, restore and hash carry only those (not every cell of a map of 1.4M). The dense `w.surf` grids stay for
 * reading by cell; every cell outside the list is all zero, so the list says exactly what the grids hold.
 * Ageing order doesn't matter (each cell is independent), but snapshots write the cells sorted, so equal worlds
 * give equal bytes whatever order the cells were lit in. why: code/2026-12-21-sparse-surfaces
 */
import type { World } from './world';

/** The live cells: `cells[0..n)`, and `listed[c]` = 1 for each (a cell stays listed until a tick finds it dry). */
export interface LiveCells { cells: Int32Array; n: number; listed: Uint8Array }

export const liveCells = (gridCells: number): LiveCells => ({ cells: new Int32Array(256), n: 0, listed: new Uint8Array(gridCells) });

/** Puts a cell on the list (once). Call wherever a cell goes from empty to holding a surface. */
export function liveAdd(w: World, c: number): void {
  const l = w.live;
  if (l.listed[c]) return;
  l.listed[c] = 1;
  if (l.n === l.cells.length) { const g = new Int32Array(l.n * 2); g.set(l.cells); l.cells = g; }
  l.cells[l.n++] = c;
}

const REC = 12;

/** The floor as bytes: the grid's cell count, the live count, then each lit cell (sorted): cell, life, kind, heat, wear. */
export function encodeSurf(w: World, into?: Uint8Array | null): Uint8Array {
  const { kind, life, heat, wear } = w.surf, l = w.live;
  const lit: number[] = [];
  for (let i = 0; i < l.n; i++) if (kind[l.cells[i]]) lit.push(l.cells[i]);
  lit.sort((a, b) => a - b);
  const len = 8 + lit.length * REC;
  const out = into && into.length === len ? into : new Uint8Array(len);
  const v = new DataView(out.buffer, out.byteOffset, out.byteLength);
  v.setUint32(0, kind.length, true); v.setUint32(4, lit.length, true);
  for (let i = 0, o = 8; i < lit.length; i++, o += REC) {
    const c = lit[i];
    v.setUint32(o, c, true); v.setInt32(o + 4, life[c], true); v.setUint8(o + 8, kind[c]); v.setUint8(o + 9, heat[c]); v.setUint16(o + 10, wear[c] | 0, true);
  }
  return out;
}

/** True when `b` is a floor entry for a grid of `cells` cells: its length adds up and every cell is on the grid (a peer's snapshot is checked, not trusted). */
export function surfEntryFits(b: Uint8Array, cells: number): boolean {
  if (b.byteLength < 8) return false;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), n = v.getUint32(4, true);
  if (v.getUint32(0, true) !== cells || b.byteLength !== 8 + n * REC) return false;
  for (let i = 0, o = 8; i < n; i++, o += REC) if (v.getUint32(o, true) >= cells) return false;
  return true;
}

/** Makes the floor what `b` says: the cells now lit are cleared, then the saved ones laid back. */
export function decodeSurf(w: World, b: Uint8Array): void {
  const { kind, life, heat, wear } = w.surf, l = w.live;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (!surfEntryFits(b, kind.length)) throw new Error('snapshot does not match this world layout');
  const n = v.getUint32(4, true);
  for (let i = 0; i < l.n; i++) { const c = l.cells[i]; kind[c] = 0; life[c] = 0; heat[c] = 0; if (wear.length) wear[c] = 0; l.listed[c] = 0; }
  l.n = 0;
  for (let i = 0, o = 8; i < n; i++, o += REC) {
    const c = v.getUint32(o, true);
    life[c] = v.getInt32(o + 4, true); kind[c] = v.getUint8(o + 8); heat[c] = v.getUint8(o + 9); if (wear.length) wear[c] = v.getUint16(o + 10, true);
    liveAdd(w, c);
  }
}
