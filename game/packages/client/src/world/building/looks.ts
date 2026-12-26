/**
 * Looks: how a people builds, as data (tools/kit/looks/<name>.json, one file each). A building file says what stands
 * where; its look says what it is made of: how the walls are laid, what covers the roof, what frames a window. So one
 * plain shape stands in the old wood as a log house and in the chalk hills as a stone cottage under turf.
 *
 * A look dresses only. It never moves a wall or changes how tall it stands, so the game's collision (compile.py) knows
 * nothing of it. dress.ts lays the pieces. A building with no look wears the academy's stone (mesh.ts).
 * How to add one: tools/kit/looks/README.md. why: code/2026-12-26-building-looks
 */
import { arcadeBays } from './arcade';
import type { Building, Openings, Volume } from './model';

/** Colours are written as the eye should see them in plain daylight ('#rrggbb'); a list is dealt out piece by piece. */
export type Tints = string[];
/** Rough stones laid in rows: about how long and how tall each is (m), and how far they stand out of the wall. */
export type Stones = { size: [number, number]; proud: number; tints: Tints; /** how far their rows and joints wander, 1 as a rough wall's, 2 and up rubble */ uneven?: number; /** how much of a stone's edge is worn round (m) */ worn?: number };
export type Look = {
  name: string;
  /** what the editor's list calls it */
  title: string;
  /** who builds like this, and where its pictures are */
  notes: string;
  /** a foot of rough stone under the walls, this tall (m); none when absent */
  foot?: Stones & { height: number };
  walls:
    /** whole logs, `size` across, crossing at the corners and running on past them by `cross` */
    | { kind: 'logs'; size: number; cross: number; tints: Tints; ends: Tints; behind: string }
    /** a frame of beams `size` wide, a post about every `every` metres, filled in with plaster */
    | { kind: 'frame'; size: number; every: number; braces: boolean; tints: Tints; fill: string }
    /** rough stone all the way up */
    | ({ kind: 'stones'; behind: string } & Stones)
    /** upright boards about `size` wide */
    | { kind: 'boards'; size: number; tints: Tints; behind: string };
  /** upright boards in the gables of log, stone or boarded walls, which run on up when absent (a frame has struts there) */
  gable?: { size: number; tints: Tints; /** leaves cut from boards, fanned out over the gable's beam */ carved?: boolean };
  roof: {
    /** split shingles, slabs of rough stone laid like them, a deep coat of straw, or living turf (these two on four-cornered roofs, and turf as a round mound on six corners or more; anything else gets shingles) */
    cover: 'shingles' | 'slabs' | 'thatch' | 'turf';
    /** 'low': every roof becomes a nearly level one, hipped on all sides (turf); its own shape when absent */
    shape?: 'low';
    /** the slope of its hipped and gabled roofs, in degrees; the building's own when absent */
    pitch?: number;
    /** how far the roof reaches past the walls, over the eaves and over the gables (m) */
    eave: number; verge: number;
    /** how deep the roof is at its edge (m) */
    thick: number;
    /** how far one row shows below the next (m), and how wide its pieces are */
    row: number; width: [number, number];
    /** how thick one piece is, or how deep the straw or turf lies (m) */
    deep: number;
    tints: Tints;
    /** the timber under it: the slab's underside and edges, and the boards along the gables */
    under: string;
    /** how far a ridge as long as the house sinks in its middle, as a share of its length */
    sag: number;
    /** `share` of the pieces grown over, in patches, thickest near the ridge */
    moss?: { share: number; tints: Tints };
    /** how far the lowest rows of shingles hang down at the eave (m) */
    droop?: number;
    /** snow lying on it (not on straw or a round mound of turf) and on the chimneys: how deep (m), the share of the roof it covers, how far it has slid up from the eaves at most (m), and the icicles' colour, none when absent (turf has neither) */
    snow?: { deep: number; share: number; slid: number; tints: Tints; ice?: string };
    /** loose stones roped down on it, at least and at most this many */
    weights?: { count: [number, number]; tints: Tints };
    /** heads of flowers and heather in the turf */
    flowers?: Tints;
    /** what lies along the ridge */
    ridge: 'log' | 'none';
  };
  openings: {
    /** the boards round a window or door, this wide (m) */
    casing: number; tints: Tints;
    /** 'round': small windows become round ones, set on the wall */
    window: 'square' | 'round';
    /** open or shut shutters, or a mix of the two dealt out */
    shutters: 'none' | 'open' | 'shut' | 'mixed'; shutterTints?: Tints;
    /** the share of the windows with a light behind them */
    lit: number;
    door: Tints;
  };
  chimney: Stones;
  /** what gathers at the walls' foot (foot.ts); nothing when absent */
  yard?: {
    /** the share of houses with firewood stacked along a wall, and the share of walls with boards leaning on them */
    wood: number; lean: number;
    /** the wood's bark and its cut ends (the walls' own ends on a house of logs) */
    bark: Tints; ends: Tints;
    /** how often stones lie in a clump at a corner and along a wall: 1 is at more than half of the corners, 0 none */
    stones: number;
    /** the big one at a corner, this many times its usual size */
    big?: number;
    /** moss on those stones, and the caps of the mushrooms between them */
    moss?: Tints; mushrooms?: Tints;
    /** snow on those stones, in moss's place */
    snow?: Tints;
  };
};

/** How a building in a look shows its walls where they are cut off low (view3d/fade-stub.ts): what they are laid of, and their colour. */
export type CutWall = { kind: Look['walls']['kind']; tint: string };

const FILES = import.meta.glob<Look>('../../../../../../tools/kit/looks/*.json', { eager: true, import: 'default' });
const LOOKS: Record<string, Look> = Object.fromEntries(Object.values(FILES).map((l) => [l.name, l]));
/** The look of that name, or null: the academy's own stone. */
export const lookOf = (name?: string): Look | null => (name ? LOOKS[name] ?? null : null);
export const lookNames = (): string[] => Object.keys(LOOKS).sort();

/** The building with its look's name set (a placement's `look` over the file's own). */
export const inLook = (doc: Building, look?: string): Building => (look && look !== doc.look ? { ...doc, look } : doc);

/** A hipped roof this steep (degrees) is a tower's point: it stays as steep under a look, and its eave short, or it would hide the top floor. */
const POINTED = 55;

/**
 * The building made ready for its look, before its features are grown: the academy's cut stonework taken off (courses,
 * piers, gilt, tracery, painted panels), its openings square-headed, and its roofs in the look's own pitch and reach.
 * Footprints and wall heights stay. A building with no look comes back as it is.
 */
export function plainFor(doc: Building): Building {
  const look = lookOf(doc.look);
  if (!look) return doc;
  const r = look.roof;
  const hole = (o: Openings): Openings => ({ ...o, head: 'flat', depth: o.kind === 'window' ? 0.07 : Math.max(0.12, Math.min(o.depth, 0.2)), frame: 0.06, mullions: o.kind === 'door' ? 0 : 1, transom: o.kind === 'door' ? 0 : o.height / 2, hood: false, shafts: false, keystone: false, tracery: false, room: false, panel: 0, place: 'wall' });
  const plain = (v: Volume): Volume => {
    const { courses: _c, piers: _p, style: _s, paint: _t, ...rest } = v, sloped = v.roof.kind !== 'flat', point = v.roof.kind === 'hip' && v.roof.pitch >= POINTED && r.shape !== 'low';
    return {
      ...rest,
      roof: { ...v.roof, ...(sloped && r.shape === 'low' ? { kind: 'hip' as const } : {}), ...(sloped ? { pitch: v.roof.kind === 'shed' ? v.roof.pitch : point ? Math.max(r.pitch ?? 0, v.roof.pitch) : r.pitch ?? v.roof.pitch, eave: point ? Math.min(r.eave, 0.32) : r.eave, verge: r.verge, thick: r.thick } : {}), cap: 0, finial: 0, rake: 0, emblem: 0, frieze: false },
      ...(v.openings ? { openings: v.openings.map(hole) } : {}),
      // (only the walls that were open stay open: under its own arch a wide bay can be too low to walk through, and compile.py keeps that one shut)
      ...(v.arcade ? { arcade: { ...v.arcade, walls: [...new Set(arcadeBays(v, doc).map((b) => b.wall))], head: 'flat' as const, hood: false, impost: false, keystone: false } } : {}),
      ...(v.colonnade ? { colonnade: { ...v.colonnade, round: false, capitals: false, pedestal: 0 } } : {}),
      ...(v.passages ? { passages: v.passages.map((p) => ({ ...p, head: 'flat' as const, hood: false, impost: false, keystone: false, orders: 0, ribs: 0, lamps: false })) } : {}),
    };
  };
  return { ...doc, plinth: false, styles: undefined, volumes: doc.volumes.map(plain) };
}
