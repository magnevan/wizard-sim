/** The one sack in the goblins' camp that nobody has touched, and the tag on it (land-tales.ts `chief`): who it is for, nobody says. why: design/2026-12-29-the-gang */
import { marker, type FolkLine } from './folk';
import { len } from './geom';
import type { World } from './world';

/** u from which its tag is read. */
const READS = 2.6;
export function sackLine(w: World, seats: readonly number[], quiet: boolean): FolkLine | undefined {
  const m = quiet ? marker(w, 'sack') : undefined;
  if (!m || !seats.some((s) => len(w.bodies.x[s] - m.x, w.bodies.y[s] - m.y) < READS)) return undefined;
  return { key: 'sack', who: 'A tag on the sack', text: '"Your share. Don\'t be late." Under it is a mark you don\'t know.', body: -1, at: [m.x, m.y] };
}
