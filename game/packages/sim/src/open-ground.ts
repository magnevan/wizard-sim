/**
 * The ground round the places of the rated fights (challenge.ts), opened: along the trip's road the way ends on turf that looks like
 * any other, and in a fight that is a wall nobody sees. Here, as the challenge room is loaded, everything on a place's own shelf is
 * walked on out to past the edge of the screen, and the trees that stood in the closed ground get trunks. What stops a body in sight
 * is then a thing that is drawn: a trunk, a rock, a bank. why: code/2026-12-30-no-unseen-walls-in-rated-fights
 */
import { PLACES } from './challenges/challenge';
import { CELL } from './config';
import { firstCliff, type RoomDef, type Seg } from './room';

type Spots = readonly (readonly [x: number, y: number])[];
/** u from a place's middle that are open, to each side and up and down the screen. */
export const OPEN = { x: 34, y: 24 } as const;
/** u from its middle to where a trunk stops feet. */
const TRUNK = { oak: 0.8, pine: 0.6, birch: 0.45 } as const;
/** The trees in the ground that opens, u from the place (client world/kit-trip.json has them; open-ground.test.ts holds this list to it). */
export const TREES: Readonly<Partial<Record<keyof typeof PLACES, Readonly<Record<keyof typeof TRUNK, Spots>>>>> = {
  glade: { oak: [[-25.9, -22.2], [-22.7, -21.9], [-11.2, -17.6], [-5.4, -15.8], [-12.2, -10.3]], pine: [[-16.6, -23.5], [4.8, -20.2], [-6.2, -11.5]], birch: [[-22.5, -17.2], [-1.6, -17.7], [-12.4, -7.5]] },
  timber: { oak: [[-31.6, -13.4], [-32.2, -10]], pine: [[-33.2, -19.3], [-22.5, -21.3], [-27.6, -13.3], [-26.2, -10]], birch: [[21.9, 21.8]] },
  verge: { oak: [[-18.5, -14.7]], pine: [[-33.8, -19.8], [-26, -19.2], [15.9, -19.5], [24.7, -20.4]], birch: [[-23.5, -19.1], [-17.9, -18.8], [20.8, -20.9]] },
};
/** Six sides, none of them along the grid: flow.ts reads those as a bridge's rails. */
const RING = [[0.966, 0.259], [0.259, 0.966], [-0.707, 0.707], [-0.966, -0.259], [-0.259, -0.966], [0.707, -0.707]] as const;

/** The room with that ground open. */
export function withOpenGround(def: RoomDef): RoomDef {
  const tiers = def.height!.rows, gw = def.terrain[0].length, gh = def.terrain.length;
  const cx = (x: number): number => Math.round((x + def.w / 2) / CELL), cy = (y: number): number => Math.round((y + def.h / 2) / CELL);
  const rows = def.terrain.map((r) => [...r]), trunks: Seg[] = [];
  /** The opened ground, in cells: left, top, right, bottom. */
  const boxes: (readonly [number, number, number, number])[] = [];
  for (const [id, trees] of Object.entries(TREES)) {
    const [px, py] = PLACES[id as keyof typeof PLACES], shelf = tiers[cy(py)][cx(px)];
    const box = [Math.max(1, cx(px - OPEN.x)), Math.max(1, cy(py - OPEN.y)), Math.min(gw - 1, cx(px + OPEN.x)), Math.min(gh - 1, cy(py + OPEN.y))] as const;
    boxes.push(box);
    for (let j = box[1]; j < box[3]; j++) for (let i = box[0]; i < box[2]; i++) if (tiers[j][i] === shelf) rows[j][i] = '.';
    for (const [kind, spots] of Object.entries(trees)) for (const [x, y] of spots) {
      const r = TRUNK[kind as keyof typeof TRUNK], at = (n: number): [number, number] => [px + x + r * RING[n % 6][0], py + y + r * RING[n % 6][1]];
      trunks.push(...RING.map((_, n): Seg => [...at(n), ...at(n + 1)]));
    }
  }
  const terrain = rows.map((r) => r.join('')), cliffs = firstCliff(def);
  // The outline runs along the edges between floor and rock: what lies clear of the opened ground stays as it was, the rest is drawn again.
  const apart = ([x1, y1, x2, y2]: Seg): boolean => !boxes.some(([a, b, c, d]) => cx(Math.max(x1, x2)) >= a && cx(Math.min(x1, x2)) <= c && cy(Math.max(y1, y2)) >= b && cy(Math.min(y1, y2)) <= d);
  const outline = def.rock.slice(0, cliffs), kept = outline.filter(apart);
  /** Edges between cells that are outline: down the grid (0) and across it (1), by line and then by cell. */
  const edges = [new Uint8Array((gw + 1) * gh), new Uint8Array((gh + 1) * gw)], spot = (down: boolean, line: number, cell: number): number => line * (down ? gh : gw) + cell;
  const free = (i: number, j: number): boolean => terrain[j]?.[i] === '.';
  const isEdge = (down: boolean, line: number, cell: number): boolean => (down ? free(line - 1, cell) !== free(line, cell) : free(cell, line - 1) !== free(cell, line));
  const add = (down: boolean, line: number, cell: number): void => { if (isEdge(down, line, cell)) edges[down ? 0 : 1][spot(down, line, cell)] = 1; };
  for (const s of outline) {
    if (apart(s)) continue;
    const [x1, y1, x2, y2] = s, down = x1 === x2, line = down ? cx(x1) : cy(y1), from = down ? cy(Math.min(y1, y2)) : cx(Math.min(x1, x2)), to = down ? cy(Math.max(y1, y2)) : cx(Math.max(x1, x2));
    for (let c = from; c < to; c++) add(down, line, c);
  }
  for (const [a, b, c, d] of boxes) {
    for (let i = a; i <= c; i++) for (let j = b; j < d; j++) add(true, i, j);
    for (let j = b; j <= d; j++) for (let i = a; i < c; i++) add(false, j, i);
  }
  const drawn: Seg[] = [], X = (i: number): number => i * CELL - def.w / 2, Y = (j: number): number => j * CELL - def.h / 2;
  const run = (down: boolean, lines: number, cells: number): void => {
    const at = edges[down ? 0 : 1];
    for (let l = 0; l <= lines; l++) for (let c = 0; c < cells; c++) {
      if (!at[spot(down, l, c)]) continue;
      const from = c;
      while (c + 1 < cells && at[spot(down, l, c + 1)]) c++;
      drawn.push(down ? [X(l), Y(from), X(l), Y(c + 1)] : [X(from), Y(l), X(c + 1), Y(l)]);
    }
  };
  run(false, gh, gw); run(true, gw, gh);
  return { ...def, terrain, rock: [...kept, ...drawn, ...def.rock.slice(cliffs)], propRock: [...def.propRock, ...trunks] };
}
