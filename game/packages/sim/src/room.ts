/**
 * A room's layout: compiled from the LDtk maps in game/content/maps by game/packages/content into
 * rooms.gen.ts, which is plain data. The sim never reads a file; `npm run content:build` writes
 * the module and `npm run content:check` fails while it is stale.
 *
 * Coordinates are world units with the origin at the room's centre, y down. They are exact: the
 * build keeps every number as the map has it.
 */
export type Pt = readonly [number, number];
export type Seg = readonly [number, number, number, number];

/**
 * A placed prop, drawn by the client from the asset registry. A blocking one also has walls in propRock. A `tag` gives
 * it a part in the game: code finds it by tag (the battery's tower, circle, stakes, well), never by its art.
 */
export interface PropDef { readonly asset: string; readonly x: number; readonly y: number; readonly blocks: boolean; readonly tag?: string }

/** A named spot (LDtk Marker) for a room's encounter script and code; `tag` groups several. */
export interface MarkerDef { readonly id: string; readonly x: number; readonly y: number; readonly tag?: string }

/** A named rectangle (LDtk Region): x, y its top-left (smallest) corner, w and h its size, in world units. */
export interface RegionDef { readonly id: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export interface RoomDef {
  readonly id: string;
  /** The play area in world units, centred on the origin. */
  readonly w: number;
  readonly h: number;
  /** The Terrain layer, one row of characters per CELL from the top: '.' floor, '#' rock, '~' low water (nobody stands there; shots fly over), 'o' a pit (the same, and dry), '=' water nobody gets to (rock in every way, and the river runs on through it). */
  readonly terrain: readonly string[];
  /** Static rock walls (never break): the map's free Rock segments, then the outline of its painted rock. */
  readonly rock: readonly Seg[];
  /** Where seat 0-3's wizard appears. */
  readonly starts: readonly Pt[];
  /** Practice dummies standing when the room starts. */
  readonly dummies: readonly Pt[];
  /** Where enemy portals can open, in order (ties go to the first). */
  readonly portals: readonly Pt[];
  /** Survive's altar spots, three (left, middle, right) for each place to hold. */
  readonly altars: readonly Pt[];
  /** Furniture and decoration. The sim never reads this; the client draws it. */
  readonly props: readonly PropDef[];
  /** The blocking props' footprints as static rock: they stop bodies and shots like rock, and aren't drawn as walls. */
  readonly propRock: readonly Seg[];
  /** Named spots and areas for the encounter script (encounter.ts) and code. Ids are unique across both. */
  readonly markers: readonly MarkerDef[];
  readonly regions: readonly RegionDef[];
  /** Which of `rock` (indices, ascending) are the banks of low water: they stop bodies, and shots fly over them. */
  readonly low?: readonly number[];
  /** Bridges laid over the ground at any angle (tools/kit/compile.py `deck`): [x, y, the way over it as a unit vector x, y, u along it from its middle to its end, u to its side]. */
  readonly spans?: readonly (readonly number[])[];
  /** The room's tiers (LDtk Height layer). A flat room has none, and its hash is what it was before tiers. */
  readonly height?: HeightDef;
}

/**
 * A room's tiers. Cliffs are plain rock walls (the last `cliffs.length` entries of `rock`), so bodies,
 * nav and shots stop at them with no rule of their own; `cliffs` says which two tiers each one parts.
 */
export interface HeightDef {
  /** Each tier's height in metres, by tier number (tier 0 is unpainted ground). */
  readonly metres: readonly number[];
  /** One row per CELL from the top, like `terrain`: a tier ('0'-'9', 'a'-'z', 'A'-'Z' for 0-61), '/' a stair or ramp joining the tiers it touches. */
  readonly rows: readonly string[];
  /** [upper, lower] tier for each cliff wall, in the order they end `rock`. */
  readonly cliffs: readonly (readonly [number, number])[];
  /** Tiers beside each other run into one another as open slopes, but where a cliff wall parts them (generated wide lands). */
  readonly slopes?: boolean;
}

/** The index in `def.rock` of the first cliff wall (rock.length if the room is flat). */
export const firstCliff = (def: RoomDef): number => def.rock.length - (def.height?.cliffs.length ?? 0);

/** The props with this tag, in map order. */
export const propsTagged = (def: RoomDef, tag: string): readonly PropDef[] => def.props.filter((p) => p.tag === tag);
/** The last few rooms' markers by name, for markerOf, oldest out first: a land has hundreds, and some are asked for many times a tick. The first of a name counts. */
const named: { list: readonly MarkerDef[]; n: number; by: Record<string, MarkerDef> }[] = [];
const NAMED = 6;
/** The marker called `id`, or undefined. */
export function markerOf(def: RoomDef, id: string): MarkerDef | undefined {
  const list = def.markers;
  for (let k = named.length - 1; k >= 0; k--) if (named[k].list === list && named[k].n === list.length) return named[k].by[id];
  const by = Object.create(null) as Record<string, MarkerDef>;
  for (const m of list) by[m.id] ??= m;
  if (named.length >= NAMED) named.shift();
  named.push({ list, n: list.length, by });
  return by[id];
}
/** The markers with this tag, in map order. */
export const markersTagged = (def: RoomDef, tag: string): readonly MarkerDef[] => def.markers.filter((m) => m.tag === tag);
/** The region called `id`, or undefined. */
export const regionOf = (def: RoomDef, id: string): RegionDef | undefined => def.regions.find((g) => g.id === id);
/** Is (x, y) inside region g? */
export const inRegion = (g: RegionDef, x: number, y: number): boolean => x >= g.x && x <= g.x + g.w && y >= g.y && y <= g.y + g.h;

/**
 * The room's hash: FNV-1a over its JSON (numbers print the same in every engine). Peers compare
 * these before a match, so different map versions refuse to start instead of desyncing.
 */
export function roomHash(def: RoomDef): number {
  const s = JSON.stringify(def);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
