/**
 * One seamless world made of places: each place is its own room (a kit scene's, compiled as usual), set down at its
 * district centre on a stand-in room that holds everything between and around the places (the grey district). The
 * result is a plain RoomDef, so the core never knows it was put together: every peer composes the same world from the
 * same data, and the sim holds all of it at once (collision is never streamed; the client streams only the art).
 * why: code/2026-12-15-world-composed-at-load
 *
 * Coordinates: a world's places are given in district units (x east, y south, the armillary at 0, 0;
 * docs/campaign/01-opening/district.md). `origin` is where district (0, 0) lies in the stand-in room's own coordinates.
 */
import { CELL } from './config';
import type { MarkerDef, PropDef, Pt, RegionDef, RoomDef, Seg } from './room';
import { ROOM_DEFS } from './rooms.gen';

type GenRoom = keyof typeof ROOM_DEFS;

/**
 * A way out of a place onto the ground around it: the gate marker it opens at and how wide it is (u). The place's rock
 * is cut from the marker straight out to the nearest edge of its rectangle, and walled along both sides wherever the
 * place has no floor, so the place's own ground runs on into its neighbour's.
 */
export interface SeamDef { readonly at: string; readonly w: number }

/** A place set into a world: the room it is, where its centre sits in district units, and its ways out. */
export interface PlaceDef {
  readonly id: string;
  readonly room: GenRoom;
  readonly x: number;
  readonly y: number;
  readonly seams: readonly SeamDef[];
}

/** A world of places: its stand-in room, where the district's origin lies in it, and the places set into it. */
export interface WorldMapDef {
  readonly id: string;
  readonly base: GenRoom;
  readonly origin: Pt;
  readonly places: readonly PlaceDef[];
}

/**
 * The opening, as far as it is built: the courtyard and the infirmary at their district centres on the grey district.
 * Places join this list as they're built; their centres and sizes are the district page's.
 */
export const OPENING: WorldMapDef = {
  id: 'opening',
  base: 'district',
  origin: [-63, 67],
  places: [
    // seam 5, the main gate, and seam 8, the infirmary's north gate (docs/campaign/01-opening/seams.md)
    { id: 'court', room: 'court', x: 7, y: 1, seams: [{ at: 'gate-battery', w: 6 }] },
    { id: 'infirmary', room: 'infirmary', x: 278, y: 31, seams: [{ at: 'gate-court', w: 6 }] },
  ],
};

/** A place's rectangle in the composed room's coordinates: [x0, y0, x1, y1]. */
export function placeRect(map: WorldMapDef, p: PlaceDef): [number, number, number, number] {
  const r = ROOM_DEFS[p.room], cx = map.origin[0] + p.x, cy = map.origin[1] + p.y;
  return [cx - r.w / 2, cy - r.h / 2, cx + r.w / 2, cy + r.h / 2];
}

/** Where place p's own (0, 0) lies in the composed room. */
export const placeOffset = (map: WorldMapDef, p: PlaceDef): Pt => [map.origin[0] + p.x, map.origin[1] + p.y];

const inside = (r: readonly number[], x: number, y: number, e = 1e-6): boolean => x >= r[0] - e && x <= r[2] + e && y >= r[1] - e && y <= r[3] + e;

/** The parts of segment s outside rectangle r ([x0, y0, x1, y1]): none, one or two pieces. */
function clipOut(s: Seg, r: readonly number[]): Seg[] {
  const [x1, y1, x2, y2] = s, dx = x2 - x1, dy = y2 - y1;
  let t0 = 0, t1 = 1;
  for (const [p, q] of [[-dx, x1 - r[0]], [dx, r[2] - x1], [-dy, y1 - r[1]], [dy, r[3] - y1]]) {
    if (p === 0) { if (q < 0) return [s]; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return [s]; if (t > t0) t0 = t; } else { if (t < t0) return [s]; if (t < t1) t1 = t; }
  }
  const out: Seg[] = [];
  if (t0 > 1e-9) out.push([x1, y1, x1 + dx * t0, y1 + dy * t0]);
  if (t1 < 1 - 1e-9) out.push([x1 + dx * t1, y1 + dy * t1, x2, y2]);
  return out;
}

/**
 * A seam's mouth in the place's own coordinates: the rectangle from its marker out to the nearest edge of the place,
 * w wide, and its two long sides as walls where the place has no floor (its terrain cells are rock).
 */
function mouth(def: RoomDef, sm: SeamDef): { rect: [number, number, number, number]; walls: Seg[] } {
  const m = def.markers.find((k) => k.id === sm.at);
  if (!m) throw new Error(`${def.id} has no marker ${sm.at} for a seam`);
  const hw = def.w / 2, hh = def.h / 2, h = sm.w / 2;
  const gaps = [hw - m.x, m.x + hw, hh - m.y, m.y + hh];   // east, west, south, north
  const side = gaps.indexOf(Math.min(...gaps));
  const rect: [number, number, number, number] =
    side === 0 ? [m.x, m.y - h, hw, m.y + h] : side === 1 ? [-hw, m.y - h, m.x, m.y + h]
      : side === 2 ? [m.x - h, m.y, m.x + h, hh] : [m.x - h, -hh, m.x + h, m.y];
  const along = side < 2;
  const rock = (x: number, y: number): boolean => def.terrain[Math.floor((y + hh) / CELL)]?.[Math.floor((x + hw) / CELL)] !== '.';
  const walls: Seg[] = [];
  for (const c of along ? [rect[1], rect[3]] : [rect[0], rect[2]]) {
    const a = along ? rect[0] : rect[1], b = along ? rect[2] : rect[3];
    let run = -1;
    for (let v = a; v <= b + 1e-9; v += CELL) {
      const mid = Math.min(v + CELL / 2, b), solid = v < b && (along ? rock(mid, c) : rock(c, mid));
      if (solid && run < 0) run = v;
      if (!solid && run >= 0) { walls.push(along ? [run, c, Math.min(v, b), c] : [c, run, c, Math.min(v, b)]); run = -1; }
    }
  }
  return { rect, walls };
}

/**
 * The world as one room. The stand-in's rock, props, markers and cells inside a place's rectangle give way to the
 * place's own; a stand-in wall with both ends inside (or on the edge of) the rectangle is dropped, so a place's gates
 * open onto the stand-in's ground wherever the place leaves its edge open. A place's markers and regions are named
 * `<place>:<id>`. Each seam (SeamDef) cuts its mouth through the place's rock. The starts, dummies, portals and altars are the stand-in's. Tiers aren't carried: every cliff is plain
 * rock, which is all the sim reads of them (the 3D view takes heights from the scenes).
 */
export function composeRoom(map: WorldMapDef): RoomDef {
  const base = ROOM_DEFS[map.base] as RoomDef;
  const rects = map.places.map((p) => placeRect(map, p));
  const covered = (x: number, y: number): boolean => rects.some((r) => inside(r, x, y));
  const keepSeg = (s: Seg): boolean => !rects.some((r) => inside(r, s[0], s[1]) && inside(r, s[2], s[3]));
  const rock: Seg[] = base.rock.filter(keepSeg), propRock: Seg[] = base.propRock.filter(keepSeg);
  const props: PropDef[] = base.props.filter((p) => !covered(p.x, p.y));
  const markers: MarkerDef[] = base.markers.filter((m) => !covered(m.x, m.y));
  const regions: RegionDef[] = [...base.regions];
  const rows = base.terrain.map((s) => s.split(''));
  map.places.forEach((p, k) => {
    const def = ROOM_DEFS[p.room] as RoomDef, [ox, oy] = placeOffset(map, p);
    const seg = (s: Seg): Seg => [s[0] + ox, s[1] + oy, s[2] + ox, s[3] + oy];
    let own: Seg[] = [...def.rock];
    for (const sm of p.seams) {
      const { rect: mr, walls } = mouth(def, sm);
      own = own.flatMap((s) => clipOut(s, mr));
      own.push(...walls);
    }
    rock.push(...own.map(seg));
    propRock.push(...def.propRock.map(seg));
    props.push(...def.props.map((q) => ({ ...q, x: q.x + ox, y: q.y + oy })));
    markers.push(...def.markers.map((m) => ({ ...m, id: `${p.id}:${m.id}`, x: m.x + ox, y: m.y + oy })));
    regions.push(...def.regions.map((g) => ({ ...g, id: `${p.id}:${g.id}`, x: g.x + ox, y: g.y + oy })));
    // the place's cells over the stand-in's, where both grids have them
    const r = rects[k], c0 = Math.round((r[0] + base.w / 2) / CELL), r0 = Math.round((r[1] + base.h / 2) / CELL);
    def.terrain.forEach((line, j) => {
      const row = rows[r0 + j];
      if (!row) return;
      for (let i = 0; i < line.length; i++) if (c0 + i >= 0 && c0 + i < row.length) row[c0 + i] = line[i];
    });
  });
  return {
    id: map.id, w: base.w, h: base.h, terrain: rows.map((r) => r.join('')),
    rock, starts: base.starts, dummies: base.dummies, portals: base.portals, altars: base.altars,
    props, propRock, markers, regions,
  };
}
