/**
 * The library's layouts: ground a fight can be given whole (`rocks`, `indoors`), whoever is in it. tools/pieces plays the same enemies on each
 * of them, so what a layout does is known apart from who stands in it. Coordinates as in a made fight (challenge.ts): the wizard begins at
 * 0, 4 and enemies come from up the screen.
 * why: design/2027-01-01-layouts-measured-apart
 */
type Line = readonly [x1: number, y1: number, x2: number, y2: number];
export interface Layout {
  readonly says: string;
  readonly rocks?: readonly Line[];
  /** Its walls are a building's: spells and Blinks stop at them. */
  readonly indoors?: true;
  /** Where somebody who means to hold it stands. */
  readonly hold?: readonly [x: number, y: number];
  /** Every other enemy comes from here instead: u to add to where they stand. */
  readonly other?: readonly [dx: number, dy: number];
}

/** A line of wall along y from x0 to x1 with openings, each its middle and width. */
const row = (y: number, x0: number, x1: number, ...gaps: (readonly [number, number])[]): Line[] => {
  const out: Line[] = []; let at = x0;
  for (const [m, wide] of gaps) { out.push([at, y, m - wide / 2, y]); at = m + wide / 2; }
  out.push([at, y, x1, y]);
  return out.flatMap(cut);
};
const col = (x: number, y0: number, y1: number, ...gaps: (readonly [number, number])[]): Line[] => row(x, y0, y1, ...gaps).map(([a, b, c, d]): Line => [b, a, d, c]);
/** (a wall no shorter than 2 u, or it would count as a pillar's side; long ones in pieces) */
function cut([x1, y1, x2, y2]: Line): Line[] { const n = Math.max(1, Math.floor(Math.hypot(x2 - x1, y2 - y1) / 8)); return Array.from({ length: n }, (_, k): Line => [x1 + (x2 - x1) * k / n, y1 + (y2 - y1) * k / n, x1 + (x2 - x1) * (k + 1) / n, y1 + (y2 - y1) * (k + 1) / n]); }
const pillar = (x: number, y: number, r = 0.8): Line[] => [[x - r, y - r, x + r, y - r], [x + r, y - r, x + r, y + r], [x + r, y + r, x - r, y + r], [x - r, y + r, x - r, y - r]];
/** A room 22 u wide from y -4 to 9, its doors as said. */
const room = (north: (readonly [number, number])[], east: (readonly [number, number])[] = [], south: (readonly [number, number])[] = []): Line[] => [...row(-4, -11, 11, ...north), ...row(9, -11, 11, ...south), ...col(-11, -4, 9), ...col(11, -4, 9, ...east)];

export const LAYOUTS: Record<string, Layout> = {
  open: { says: 'Open turf', hold: [0, 4] },
  gap8: { says: 'A wall with a gap 8 u wide, open ground behind you', rocks: row(-4, -24, 24, [0, 8]), hold: [0, 1.5] },
  gap5: { says: 'The same, 5 u wide', rocks: row(-4, -24, 24, [0, 5]), hold: [0, 1.5] },
  gap3: { says: 'The same, 3 u wide', rocks: row(-4, -24, 24, [0, 3]), hold: [0, 1.5] },
  flanked: { says: 'The gap of 5 u, and a way round its end on one side', rocks: row(-4, -24, 13, [0, 5]), hold: [0, 1.5], other: [20, 0] },
  door: { says: 'A room with one door, 5 u wide, that they come in by', rocks: room([[0, 5]]), indoors: true, hold: [0, 1.5] },
  doors: { says: 'The same room with a second door in its side, and half of them come in by that', rocks: room([[0, 5]], [[2.5, 5]]), indoors: true, hold: [0, 1.5], other: [20, 12] },
  shut: { says: 'Shut in with them: one room, 22 by 19 u', rocks: [...row(-16, -11, 11), ...row(9, -11, 11), ...col(-11, -16, 9), ...col(11, -16, 9)], indoors: true, hold: [0, 7] },
  pillars: { says: 'The same with four pillars', rocks: [...row(-16, -11, 11), ...row(9, -11, 11), ...col(-11, -16, 9), ...col(11, -16, 9), ...pillar(-5, -7), ...pillar(5, -7), ...pillar(-5, 1), ...pillar(5, 1)], indoors: true, hold: [0, 7] },
  corridor: { says: 'A passage 6 u wide and 17 long. They come in at one end, and the other is open', rocks: [...col(-3, -8, 9), ...col(3, -8, 9)], indoors: true, hold: [0, 4] },
  ends: { says: 'The same passage, and half of them come in at the other end', rocks: [...col(-3, -8, 9), ...col(3, -8, 9)], indoors: true, hold: [0, 1], other: [0, 25] },
  refuge: { says: 'Open ground with a walled yard behind you, one way in', rocks: [...row(7, -8, 8, [0, 5]), ...row(16, -8, 8), ...col(-8, 7, 16), ...col(8, 7, 16)], hold: [0, 12] },
  cover: { says: 'Four short walls on open ground', rocks: [[-3, 1, 3, 1], [-11, -2, -6, -2], [6, -2, 11, -2], [-3, -6, 3, -6]], hold: [0, 3] },
};
