/**
 * The extras: the elements a conjured weapon or guard carries besides its lead (docs/decisions "The look rule": the
 * look follows the carried element; the extras ride on it). The 3D bodies light the prop from inside with
 * them (inlay.ts, by way of view3d/bodies-track.ts).
 */

// element ids, as the sim's EL (rules ALL order + 1: the nine keyed elements, then Ice)
const SIGIL = 7;
const N = 11; // the sim's N_EL

/** The elements in an N-count block at `at`, skipping `skip` (the lead, Shield, Sigil): the extras, in id order. */
export function extrasOf(els: Uint8Array | undefined, at: number, ...skip: number[]): number[] {
  const out: number[] = [];
  if (!els) return out;
  for (let id = 1; id <= N; id++) if (els[at * N + id - 1] > 0 && !skip.includes(id) && id !== SIGIL) out.push(id);
  return out;
}
