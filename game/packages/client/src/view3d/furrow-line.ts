/**
 * Where the ox has walked over a land before the party came, by the generator's markers (tools/wilds/furrow-land.mjs): `furrow-<n>` from the
 * farm to the bell, `furrow-spur-<n>` from it to where Turid waits, and in at the door of a house there and out at the back.
 */
type Marker = { readonly id: string; readonly x: number; readonly y: number };
export const FURROWS = ['furrow', 'furrow-spur', 'furrow-door', 'furrow-back'] as const;
/** The markers `<name>-0` on, as points. */
export function lineOf(markers: readonly Marker[], name: string): [number, number][] {
  const by = new Map(markers.filter((m) => m.id.startsWith(`${name}-`)).map((m) => [m.id, m])), out: [number, number][] = [];
  for (let m = by.get(`${name}-0`); m; m = by.get(`${name}-${out.length}`)) out.push([m.x, m.y]);
  return out;
}
/** All of it; empty on a land he never walked. */
export const furrowLines = (markers: readonly Marker[]): [number, number][][] => FURROWS.map((n) => lineOf(markers, n)).filter((l) => l.length > 1);
