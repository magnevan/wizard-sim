/**
 * Natural ground (docs/explorations/2026-11-27-grass-fields.md): what makes a lawn read as grass from the game's steep
 * camera rather than felt. Reusable for any painted ground, not only the infirmary's meadow:
 *
 *  - the tile repeats in random hex patches (Mikkelsen's hex tiling, simplified), so no grid shows over a field;
 *  - tufts at clump scale (about 0.4 m and 1 m), each lit on its sunward side with a dark crevice round it, the scale
 *    the painted tile lacks;
 *  - a ground map over the scene, built here from the compiled scene, saying per half-u cell how worn the ground is
 *    (worn paths, `ground.wear`), how long the grass is (away from paving and paths, in rings round anything standing
 *    on the lawn, and where a `grass-long` patch was set), how much contact shade it has (at the foot of props) and how
 *    far it is from hard ground;
 *  - wind sheen: long grass brightens in combed bands as the foliage's gusts cross it (the same wind field);
 *  - cloud shadows over the whole level, on every lit material (cloudify), so ground, plants and roofs darken together.
 */
import { LAND_GLSL, LAND_TILES_GLSL, LAND_U, ROAD_FAR, landDrifts, landScarps, ringLong, troddenOut, turfStrip } from './land-look';
import { SNOW_ALBEDO, SNOW_CARD, SNOW_GLSL, SNOW_LIGHT, SNOW_U } from './snow';
import * as THREE from 'three';
import { type Pt, roadJoin, roadTurns } from './road-turns';
import { SETTLED_FEET, SETTLED_LOOKS, settledLand } from './settled';
import { WOOD_LAWN_GLSL, WOOD_TILE_GLSL, WOOD_U } from './wood-ground';
import { STREET, YARD_GLSL, streetByte, streetStone, townStreet, yardMarks } from './yard-ground';
import { CARD_LIGHT_PARS, CARD_LIGHT_SHADE, inVertex, lightCards } from './card-light';
import { FOLIAGE_TIME, PALETTES } from './foliage';
import { CLOUD_TIME, WEATHER, WIND_TIME } from './weather';
import { MARKED_GLSL, MARKS_GLSL, MARKS_U } from './marks-glsl';
import { HEIGHT_PARS, HEIGHT_U, MOOD, MOOD_U, moodLit, moodLitAs } from './mood';
import { DRIFT_GLSL, DRIFT_MARGIN, NOISE_GLSL, TABLE_NOISE_GLSL, TABLE_TEXEL } from './drift-shade';
import { CACHE_GLSL, CACHE_U } from './ground-cache';
import { CLIFF_FOOT, cliffFootSpots, cliffFront, cliffStretches } from './kit-cliff';
import { turfOver } from './kit-rocks';
import { BANK } from './kit-steps';
import { ROOT_SOIL, rootField } from './root-feet';
import { STONE_STYLES } from './stone-styles';
import { reliefAt } from './relief-map';
import { joinedAt } from './slopes';
import { programKey } from './program-key';

type GFloor = { h: number; mat: string; polys: number[][][][] };
type GInst = { p: string; x: number; y: number; rot: number; scale?: number; pts?: number[][]; w?: number; ws?: number[]; /** a rut: worn into the lawn (a country road), not across a quarry's floor */ lawn?: boolean; apron?: [boolean, boolean]; /** a flight: its head x,y to x2,y2, the way down, its length and what it is paved with */ x2?: number; y2?: number; dx?: number; dy?: number; len?: number; mat?: string; src?: string };
type GPiece = { class?: string; shape?: string; footprint?: [number, number]; height?: number;
  /** worn bare round its foot whatever its size (kit.json; otherwise only pieces up to about 3 u across are); false:
   *  never (a seat or a lamp on a kept lawn: no dirt circle at its feet, walk-2026-12-18b gap 8) */
  scuff?: boolean;
  /** u: how far the crown reaches, of a tree whose crown stands above the picture and isn't drawn. */
  crown?: number;
  /** its roots go into the ground: earth and fallen leaves lie along them (root-feet.ts) */
  rooted?: boolean;
  grow?: { kind?: string; blooms?: readonly string[]; spikes?: readonly string[]; bloom?: unknown } };

/** The last ground map's fields, for the margin grass (marginGrass). */
let FIELDS: { /** u to the nearest house, on a settled land's open country */ dBuilt: Float32Array | null; /** 0 to 1: a dark town's paved street */ stone: Float32Array | null; nx: number; ny: number; x0: number; y0: number; top: Float32Array; lawn: Uint8Array; /** 1 loose earth, 2 forest floor, 3 water, 4 timber, 0 anything else */ soft: Uint8Array; R: Float32Array; G: Float32Array; B: Float32Array; dHard: Float32Array; dWear: Float32Array; hems: Hem[]; arena: Uint8Array; dArena: Float32Array | null;
  soil: Float32Array; dSoil: Float32Array; patch: Float32Array; /** how much of the ground is fallen leaves, under trees */ canopy: Float32Array; walled: Uint8Array; /** under a dug grave */ dug: Uint8Array; /** under a thing whose ground is trodden bare (`scuff`): no tuft is rooted there, or it would stand up out of a low vat */ under: Uint8Array; /** under a basin's coping */ coped: Uint8Array | null; /** under a building */ houses: Uint8Array; /** its weather's file fits it (settled.ts) */ settled: boolean } | null = null;
/** A plant's outline on the ground (signed distance, u) and its middle and reach: the margin grass hems it. */
type Hem = { x: number; y: number; r: number; sd: (x: number, y: number) => number; tall: number };
/** The ground map's cell (u). */
const CELL = 0.5;
export { CELL as GROUND_CELL };
/** Shared by every ground material: the map, where it lies, and the wind's time. */
export const GROUND_U = {
  ...LAND_U,
  /** the ground's three per-cell maps in one texture (buildGround), so its shaders spend one texture unit on them: rows
   * 0..ny the map (R worn, G long grass, B contact shade, A distance from hard ground), then the dirt map, then the flowers' spill */
  grOn: { value: 0 }, grMap: { value: null as THREE.Texture | null },
  /** how many bands grMap has: 3, or 5 on a land that has settled (settled.ts): its slope (RG, level at 0.5), fallen leaves (B), moss (A), then how damp it is (R). Those two lie in a second column, beside the first three: a wide land's five in one would be taller than some graphics cards take */
  grBn: { value: 3 },
  /** 1 where what stands on the ground takes its colour at the foot (settled.ts SETTLED_FEET) */
  grFeet: { value: 0 },
  /** 1 where relief.ts has bent the floors */
  grBent: { value: 0 },
  grO: { value: new THREE.Vector2() }, grS: { value: new THREE.Vector2(1, 1) }, grTime: FOLIAGE_TIME,
  /** the weather's wind strength and the sheen's (weather.ts) */
  grWind: WEATHER.wind, grSheen: WEATHER.sheen,
  /** The painted tufts (textures/foliage-tufts.png: a 4 x 4 sheet of grey tufts, rows short, clumps, long, sparse) and
   * the bare earth worn paths show (the weathered paving's own tile, and its size in u); kit-render sets them. */
  grTuft: { value: null as THREE.Texture | null }, grTuftOn: { value: 0 },
  /** how far the stamped tufts lean in the wind (0 while the ground cache is on: the baked ones stand still, and live ones must match them) */
  grTuftWind: { value: 1 },
  grEarth: { value: null as THREE.Texture | null }, grEarthS: { value: 3 }, grEarthOn: { value: 0 }, ...WOOD_U,
  /** the lawn's own tile and its size (u), so a margin tuft takes the colour of the ground at its root */
  grLawn: { value: null as THREE.Texture | null }, grLawnS: { value: 5 },
  /** the lawn tile's mean colour (linear), for grass creeping onto a fight ground (groundArena) without a sampler of its own */
  grLawnMean: { value: new THREE.Vector3(0.2, 0.26, 0.06) },
  /** dry basins' drains (groundBasin): x, z (u), the basin's depth from rim to drain (u), and 1 where one is set */
  grDrain: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 1, 0)) },
  /** the basin tile's flags (groundBasin): each of its 7 courses' joints across it (0 to 1, up to 8 a course, 2 past
   * the last), set by setBasinJoints */
  grBsJ: { value: new Array(56).fill(2) as number[] },
  /** a mood's lusher grass (mood.ts Mood.lush): 0 the lawn as painted, 1 greener and more saturated */
  grLush: { value: 0 },
  /** 1 in a scene whose road is a country one (a `ground.rut` marked `lawn`): brown earth with two ruts, and a drier, plainer meadow. */
  grCountry: { value: 0 },
  /** flowers: the blossom sheet (foliage-blossoms.png) and a second map per cell: how much a flowering plant spills
   * its blossoms into the grass round it (A) and their colour (RGB) */
  grBloom: { value: null as THREE.Texture | null }, grBloomOn: { value: 0 },
  /** the spill's colours: R of the spill band is how much, G which of these eight (i / 7) */
  grFlwPal: { value: Array.from({ length: 8 }, () => new THREE.Vector3(1, 1, 1)) },
  /** who's walking through the grass (setGrassPushers): world x, z, radius (u), strength (0: none) */
  grPush: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 1, 0)) },
  /** bare ground (docs/explorations/2026-11-29-dirt.md): a third map per cell, R worked soil (fields), G distance to
   * water (u / 8), B distance to the foot of a higher floor (u / 4; in water, to a sandy shore; on the lawn, 1 - how much a
   * tree overhangs it), A bare patches and scuffs (on its own for the water, kit-water.ts; the ground reads grMap's band) */
  grDirt: { value: null as THREE.Texture | null },
  /** the fields' turned soil: a painted tile and its size (u); without it the earth is darkened instead */
  grSoil: { value: null as THREE.Texture | null }, grSoilS: { value: 2.5 }, grSoilOn: { value: 0 },
};
/** Hand the ground its turned-soil tile (the fields' earth). */
export function setSoilArt(soil: THREE.Texture | undefined, tile = 2.5) {
  GROUND_U.grSoil.value = soil ?? null; GROUND_U.grSoilS.value = tile; GROUND_U.grSoilOn.value = soil ? 1 : 0;
}
/** Hand the ground its painted tufts and its earth tile (either may be missing: the ground then does without). */
/** The lawn tile's mean colour (linear), from the encoder's sidecar (a compressed lawn has no picture to draw down to 4 x 4). */
export function setLawnMean(mean: readonly number[] | undefined) {
  if (mean) GROUND_U.grLawnMean.value.set(mean[0], mean[1], mean[2]);
}
/**
 * The flags of the coursed paving picture of 7 courses (the basin's tile, groundBasin): for each course, where its
 * upright joints cross it (0 to 1 across the picture), into grBsJ. Found in the picture at build time
 * (scripts/textures-ktx2.mjs, ktx2-stats.json): 8 a course, 2 past the last.
 */
export function setBasinJoints(joints: readonly number[] | undefined) {
  const J = GROUND_U.grBsJ.value; J.fill(2);
  joints?.forEach((v, i) => { if (i < J.length) J[i] = v; });
}
export function setGroundArt(tuft: THREE.Texture | undefined, earth: THREE.Texture | undefined, earthTile: number, lawn?: THREE.Texture, lawnTile = 5, bloom?: THREE.Texture) {
  GROUND_U.grBloom.value = bloom ?? null; GROUND_U.grBloomOn.value = bloom ? 1 : 0;
  GROUND_U.grLawn.value = lawn ?? null; GROUND_U.grLawnS.value = lawnTile;
  GROUND_U.grTuft.value = tuft ?? null; GROUND_U.grTuftOn.value = tuft ? 1 : 0;
  GROUND_U.grEarth.value = earth ?? null; GROUND_U.grEarthS.value = earthTile; GROUND_U.grEarthOn.value = earth ? 1 : 0;
}
/** Who stands in the grass this frame (world x, z and radius in u; up to 8, nearest first): the grass parts round them. */
export function setGrassPushers(list: readonly { x: number; z: number; r: number }[]) {
  const P = GROUND_U.grPush.value;
  for (let i = 0; i < P.length; i++) { const b = list[i]; if (b) P[i].set(b.x, b.z, b.r, 1); else P[i].w = 0; }
  fillFootGrass(list.slice(0, P.length));
}
/** The clouds: on (1) or off, their clock, cover, darkness and size (weather.ts; at their defaults a picture at &t= is as before). */
export const CLOUD_U = { clOn: WEATHER.clouds, clT: CLOUD_TIME, clCover: WEATHER.cover, clDark: WEATHER.dark, clSize: WEATHER.size,
  /** the mood's leaf and contact shade (mood.ts MOOD_U; under names of their own, as the water declares mdSun itself) */
  clSunD: MOOD_U.mdSun, clSunL: MOOD_U.mdSunSet, clShadeK: MOOD_U.mdShade, ...HEIGHT_U, clFeet: MOOD_U.mdFeet, clDap: MOOD_U.mdDapple, clDapPave: MOOD_U.mdDapPave, clUpright: MOOD_U.mdUpright, clSoft: MOOD_U.mdSoft, clFill: MOOD_U.mdFill, clSunK: MOOD_U.mdSunK, clWind: WIND_TIME, clBent: GROUND_U.grBent };

// ---------------------------------------------------------------------------------------------------------------
// the ground map
// ---------------------------------------------------------------------------------------------------------------
/** Fill the cells inside a polygon set (outer ring plus holes), row by row, calling put(cell index). */
function scanFill(rings: number[][][], x0: number, y0: number, nx: number, ny: number, put: (k: number) => void) {
  let ya = Infinity, yb = -Infinity;
  for (const r of rings) for (const p of r) { ya = Math.min(ya, p[1]); yb = Math.max(yb, p[1]); }
  const j0 = Math.max(0, Math.floor((ya - y0) / CELL)), j1 = Math.min(ny - 1, Math.ceil((yb - y0) / CELL));
  const xs: number[] = [];
  for (let j = j0; j <= j1; j++) {
    const yc = y0 + (j + 0.5) * CELL; xs.length = 0;
    for (const r of rings) for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length];
      if ((a[1] <= yc) !== (b[1] <= yc)) xs.push(a[0] + ((yc - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - x0) / CELL - 0.5)), i1 = Math.min(nx - 1, Math.floor((xs[k + 1] - x0) / CELL - 0.5));
      for (let i = i0; i <= i1; i++) put(j * nx + i);
    }
  }
}
/** Distance (u) from each cell to the nearest cell where src is true (two-pass chamfer). */
function distField(src: Uint8Array, nx: number, ny: number): Float32Array {
  const d = new Float32Array(nx * ny), BIG = 1e6, a = CELL, b = CELL * Math.SQRT2;
  for (let k = 0; k < nx * ny; k++) d[k] = src[k] ? 0 : BIG;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i; let v = d[k];
    if (i > 0) v = Math.min(v, d[k - 1] + a);
    if (j > 0) { v = Math.min(v, d[k - nx] + a); if (i > 0) v = Math.min(v, d[k - nx - 1] + b); if (i < nx - 1) v = Math.min(v, d[k - nx + 1] + b); }
    d[k] = v;
  }
  for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
    const k = j * nx + i; let v = d[k];
    if (i < nx - 1) v = Math.min(v, d[k + 1] + a);
    if (j < ny - 1) { v = Math.min(v, d[k + nx] + a); if (i < nx - 1) v = Math.min(v, d[k + nx + 1] + b); if (i > 0) v = Math.min(v, d[k + nx - 1] + b); }
    d[k] = v;
  }
  return d;
}
const segDist = (px: number, py: number, a: readonly number[], b: readonly number[]) => {
  const ex = b[0] - a[0], ey = b[1] - a[1], L = ex * ex + ey * ey;
  const t = L > 0 ? Math.max(0, Math.min(1, ((px - a[0]) * ex + (py - a[1]) * ey) / L)) : 0;
  return Math.hypot(px - a[0] - ex * t, py - a[1] - ey * t);
};
const smooth = (e0: number, e1: number, x: number) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

/** A fallen stone at a cliff's foot (u; h the ground's height, m): kit-render.ts lays them as one mesh. */
export type Scree = { x: number; y: number; h: number; r: number; seed: number; /** the height (m) of the water it lies in */ wet?: number; /** a field's own stone, not a piece of the cliff over it */ field?: true };
let SCREE: Scree[] = [];
/** The ground map's cells a fallen stone stands on (marginGrass roots no tuft there). */
let SCREE_CELLS = new Uint8Array(0);
/** The fallen stones the last ground map laid at cliff feet (buildGround first). */
export const cliffScree = (): readonly Scree[] => SCREE;
type Bald = { x: number; y: number; w: number; h: number };
let BALD: readonly Bald[] = [];
/** Where no stone lies in the turf and no edge grass stands: middles and half sides (u), read as the next map is built. */
export function setBald(at: readonly Bald[]): void { BALD = at; }
export const bald = (x: number, y: number): boolean => BALD.some((b) => Math.abs(x - b.x) < b.w && Math.abs(y - b.y) < b.h);
type FootMaps = { nx: number; ny: number; x0: number; y0: number; top: Float32Array; lawn: Uint8Array; water: Uint8Array; dHard: Float32Array; dWear: Float32Array; patch: Float32Array; G: Float32Array; B: Float32Array };
/**
 * How far (u) each cell is from anything built: walls, parapets, steps and kerbs, piers and newels, flights, arches,
 * the buildings' volumes, and the sides of raised hard ground (a terrace or ledge of paving stands on masonry). A
 * cliff's foot keeps clear of it.
 */
function builtMask(instances: GInst[], blocks: readonly number[][][], F: FootMaps): Float32Array {
  const { nx, ny, x0, y0, top, lawn, water } = F, built = new Uint8Array(nx * ny);
  for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const q = j * nx + i;
    if (lawn[q] || water[q] || !Number.isFinite(top[q])) continue;
    if ([q - 1, q + 1, q - nx, q + nx].some((k) => top[k] < top[q] - 0.4)) built[q] = 1;
  }
  const mark = (x: number, y: number) => { const i = Math.floor((x - x0) / CELL), j = Math.floor((y - y0) / CELL); if (i >= 0 && j >= 0 && i < nx && j < ny) built[j * nx + i] = 1; };
  for (const it of instances) {
    if (!/^(edge|sweep|joint|connector|arch)\./.test(it.p)) continue;
    const e = it as GInst & { x2?: number; y2?: number };
    if (e.x2 === undefined || e.y2 === undefined) { mark(it.x, it.y); continue; }
    const n = Math.ceil(Math.hypot(e.x2 - it.x, e.y2 - it.y) / (CELL / 2)) + 1;
    for (let k = 0; k <= n; k++) mark(it.x + ((e.x2 - it.x) * k) / n, it.y + ((e.y2 - it.y) * k) / n);
  }
  for (const poly of blocks) if (poly.length >= 3) scanFill([poly], x0, y0, nx, ny, (k) => { built[k] = 1; });
  return distField(built, nx, ny);
}
/**
 * Where a cliff's rock stands on the lawn (each cliff.face whose lower floor is lawn), the foot as the Astra repaint of
 * B-05 paints it: a broken, winding band of damp earth along the rock that comes and goes, the grass reaching into its
 * gaps, dark in the rock's shade; long grass in clumps past it; and now and then a fallen boulder, most small, a few
 * big, never on paving or a worn path, by anything built, or where something stands. Measured from where the rock meets
 * the ground (each fitted straight the rock is laid along, pushed out by cliffFront), so an inset and a sea face read
 * alike. All of it by rule from the compiled scene: no scene's file says where.
 * why: code/2026-12-17-cliff-foot
 */
function cliffFoot(instances: GInst[], blocks: readonly number[][][], settled: boolean, F: FootMaps) {
  const { nx, ny, x0, y0, top, lawn, water, dHard, dWear, patch, G, B } = F, CF = CLIFF_FOOT;
  const over = turfOver(), N = nx * ny, e = new Float32Array(N).fill(1e6), reach = CF.earth[1] + CF.grass + 1;
  const faces = instances.filter((it) => it.p === 'cliff.face' && it.pts && it.pts.length > 1) as (GInst & { low?: number; inset?: number })[];
  for (const f of faces) {
    if (f.low == null) continue;
    const low = Math.fround(f.low), front = cliffFront(!!f.inset);
    for (const [a, b] of cliffStretches(f.pts!, !!f.inset)) {
      const r = front + reach;
      const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - r - x0) / CELL)), i1 = Math.min(nx - 1, Math.ceil((Math.max(a[0], b[0]) + r - x0) / CELL));
      const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - r - y0) / CELL)), j1 = Math.min(ny - 1, Math.ceil((Math.max(a[1], b[1]) + r - y0) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const q = j * nx + i;
        if (!lawn[q] || top[q] !== low) continue;
        e[q] = Math.min(e[q], segDist(x0 + (i + 0.5) * CELL, y0 + (j + 0.5) * CELL, a, b) - front);
      }
    }
  }
  if (!e.some((v) => v <= reach)) return;
  const dBuilt = builtMask(instances, blocks, F);
  for (let q = 0; q < N; q++) {
    if (e[q] > reach) continue;
    if (over && e[q] < 0.4) patch[q] = 0;   // (turf that rolls out over the rock is drawn from this same map: the ground under it is its grass)
    const x = x0 + ((q % nx) + 0.5) * CELL, y = y0 + (Math.floor(q / nx) + 0.5) * CELL;
    // (never across paving, a worn path or against anything built: the band thins out toward them)
    const keep = smooth(0.3, 1.5, dHard[q]) * smooth(0.2, 1.2, dWear[q]) * smooth(0.6, 1.8, dBuilt[q]);
    if (keep <= 0) continue;
    // in runs that come and go: wide where the rock shed most, gone where the grass reaches the rock; the edge wobbles
    const run = vnoise(x * 0.2 + 71, y * 0.2 + 13) * 0.65 + vnoise(x * 0.6 + 5, y * 0.6 + 41) * 0.35;
    const w = CF.earth[0] + (CF.earth[1] - CF.earth[0]) * smooth(0.35, 0.7, run);
    const d = e[q] + (vnoise(x * 0.8 + 3, y * 0.8 + 29) - 0.5) * 0.9 + (vnoise(x * 2.2 + 9, y * 2.2) - 0.5) * 0.35;
    const bare = over ? smooth(0.2, 0.7, e[q]) : 1;
    if (w > 0) patch[q] = Math.max(patch[q], (1 - smooth(w * 0.4, w, d)) * 0.95 * keep * bare);
    B[q] = Math.max(B[q], (1 - smooth(-0.2, Math.max(w, 0.4) + 0.8, d)) * keep * bare);   // (the rock's shade, and damp: darkest against it)
    // (the tall grass in clumps with gaps between, not a hedge along the band; in the band's gaps it grows to the rock)
    const clump = smooth(0.4, 0.6, vnoise(x * 0.45 + 17, y * 0.45 + 61)), w0 = Math.max(w, 0);
    G[q] = Math.max(G[q], smooth(w0 * 0.55, w0 * 0.95 + 0.05, d) * (1 - smooth(w0 + CF.grass * 0.5, w0 + CF.grass, d)) * keep * clump);
  }
  // the fallen stones: at each spot along a face's foot, now and then a boulder with smaller stones round it, set where
  // it lands on clear lawn
  const cellAt = (x: number, y: number) => { const i = Math.floor((x - x0) / CELL), j = Math.floor((y - y0) / CELL); return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : j * nx + i; };
  const clear = (x: number, y: number, r: number, low: number, off = 0.8) => {
    const q = cellAt(x, y);
    return q >= 0 && !bald(x, y) && lawn[q] && !water[q] && top[q] === low && dHard[q] > r + 0.6 && dWear[q] > r + off && dBuilt[q] > r + CF.clear && B[q] < 0.9 && !SCREE.some((s) => Math.hypot(s.x - x, s.y - y) < (s.r + r) * 0.9);
  };
  const lerp = (r: number[], t: number) => r[0] + (r[1] - r[0]) * t;
  for (const f of faces) {
    if (f.low == null) continue;
    const low = Math.fround(f.low), front = cliffFront(!!f.inset);
    for (const sp of cliffFootSpots(f.pts!, !!f.inset)) {
      const [px, py] = sp.p, hs = (k: number) => hash(px * 1.37 + k * 7.1, py * 2.11 - k * 3.3);
      if (hs(0) > CF.p) continue;
      const along: number[] = [sp.out[1], -sp.out[0]];
      // (most clusters' first stone middling, a few big: the size squared)
      const big = lerp(CF.big, hs(1) ** 1.4), t = (hs(2) - 0.5) * CF.every * 0.6, o = front + big * 0.3 + hs(3) * 0.7;
      const bx = px + along[0] * t + sp.out[0] * o, by = py + along[1] * t + sp.out[1] * o;
      if (!clear(bx, by, big, low)) continue;
      SCREE.push({ x: bx, y: by, h: f.low, r: big, seed: hs(4) });
      const n = Math.floor(hs(5) * (CF.smalls + 1));
      for (let k = 0; k < n; k++) {
        const r = lerp(CF.small, hs(6 + k)), a = hs(10 + k) * Math.PI * 2, dd = big + r + 0.1 + hs(14 + k) * 0.6;
        const sx = bx + Math.cos(a) * dd, sy = by + Math.sin(a) * dd;
        // (none back into the rock: a small stone lies out on the lawn side of its big one, or beside it)
        if ((sx - px) * sp.out[0] + (sy - py) * sp.out[1] < front - 0.1 || !clear(sx, sy, r, low)) continue;
        SCREE.push({ x: sx, y: sy, h: f.low, r, seed: hs(18 + k) });
      }
    }
  }
  // stones half sunk in the turf of a settled land: thicker along its roads, where they were thrown clear, a few out in the meadow
  if (settled) for (let y = y0 + 2; y < y0 + ny * CELL - 2; y += 4.5) for (let x = x0 + 2; x < x0 + nx * CELL - 2; x += 4.5) {
    const hs = (k: number) => hash(x * 1.37 + k * 7.1, y * 2.11 - k * 3.3), bx = x + (hs(1) - 0.5) * 4, by = y + (hs(2) - 0.5) * 4, q = cellAt(bx, by); if (q < 0) continue;
    const near = smooth(4.5, 1.5, dWear[q]) , low = top[q]; if (hs(0) > 0.05 + 1.1 * near * vnoise(bx * 0.07 + 5, by * 0.07)) continue;
    for (let k = 0, n = 1 + Math.floor(hs(3) * 3); k < n; k++) {
      const r = k ? 0.2 + 0.2 * hs(5 + k) : 0.42 + 0.45 * hs(4) ** 2, a = hs(9 + k) * 6.283, sx = bx + (k ? Math.cos(a) * (0.7 + 0.5 * hs(13 + k)) : 0), sy = by + (k ? Math.sin(a) * (0.7 + 0.5 * hs(13 + k)) : 0);
      if (clear(sx, sy, r, low, 0.15)) SCREE.push({ x: sx, y: sy, h: low - 0.2 * r, r, seed: hs(17 + k), field: true });
    }
  }
  // each stone sits in the ground: shade and damp earth tight round its foot, a little long grass grown up round it
  SCREE_CELLS = new Uint8Array(N);
  for (const st of SCREE) {
    const R = st.r * 1.1 + 1.2;
    const i0 = Math.max(0, Math.floor((st.x - R - x0) / CELL)), i1 = Math.min(nx - 1, Math.ceil((st.x + R - x0) / CELL));
    const j0 = Math.max(0, Math.floor((st.y - R - y0) / CELL)), j1 = Math.min(ny - 1, Math.ceil((st.y + R - y0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const q = j * nx + i;
      if (!lawn[q]) continue;
      const x = x0 + (i + 0.5) * CELL, y = y0 + (j + 0.5) * CELL, dc = Math.hypot(x - st.x, y - st.y), d = dc - st.r * 1.1 + (vnoise(x * 1.3, y * 1.3) - 0.5) * 0.4;
      if (dc < st.r * 0.95) SCREE_CELLS[q] = 1;
      B[q] = Math.max(B[q], 1 - smooth(-0.3, 0.6, d));
      patch[q] = Math.max(patch[q], (1 - smooth(-0.2, 0.35, d)) * 0.8 * (over ? smooth(0.2, 0.7, e[q]) : 1));
      G[q] = Math.max(G[q], smooth(0.1, 0.4, d) * (1 - smooth(0.6, 1.0, d)) * 0.6);
    }
  }
}
/**
 * Build the ground map for a compiled scene and hand it to every ground material. RGBA per half-u cell:
 * R worn (bare earth), G long grass, B contact shade, A distance from hard ground (u / 8).
 */
/**
 * Lanes worn onto a fight ground from each way in (into R, as the lawn's worn paths): where its edge meets walkable hard
 * ground at about its height (a road, a path, a flight's foot), a lane runs from the middle of that opening toward the
 * ground's middle, tapering and fading out a little under halfway, its line wandering a little. The ground's middle stays
 * clear: a lane stops short of it.
 */
/** A house people live in (one in a look, tools/kit/looks): its outlines on the ground (u), and the wall its door is in, end to end. */
export interface Home { polys: readonly (readonly (readonly number[])[])[]; front?: readonly [readonly number[], readonly number[]] }
const pointIn = (x: number, y: number, pl: readonly (readonly number[])[]) => {
  let is = false;
  for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const a = pl[i], b = pl[j]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) is = !is; }
  return is;
};
/** u: how far out a house's foot is worn bare, and how far its trodden doorstep reaches out and along the wall. */
const YARD = { wall: 2, out: 4.2, along: 3.4 };
/**
 * The ground round a house people live in: the lawn worn away along its walls, wide here and there and up to the wall elsewhere, and trodden
 * to bare earth before its door. why: code/2026-12-26-a-houses-foot
 */
function homeYards(homes: readonly Home[], f: { nx: number; ny: number; x0: number; y0: number; lawn: Uint8Array; dWear: Float32Array; patch: Float32Array; R: Float32Array }): void {
  for (const h of homes) {
    const all = h.polys.flat(), far = YARD.out + 2;
    const i0 = Math.max(0, Math.floor((Math.min(...all.map((p) => p[0])) - far - f.x0) / CELL)), i1 = Math.min(f.nx - 1, Math.ceil((Math.max(...all.map((p) => p[0])) + far - f.x0) / CELL));
    const j0 = Math.max(0, Math.floor((Math.min(...all.map((p) => p[1])) - far - f.y0) / CELL)), j1 = Math.min(f.ny - 1, Math.ceil((Math.max(...all.map((p) => p[1])) + far - f.y0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const q = j * f.nx + i, x = f.x0 + (i + 0.5) * CELL, y = f.y0 + (j + 0.5) * CELL;
      if (!f.lawn[q]) continue;
      let d = Infinity;
      for (const pl of h.polys) for (let k = 0; k < pl.length; k++) d = Math.min(d, segDist(x, y, pl[k], pl[(k + 1) % pl.length]));
      // (inside it all is bare: an open shed's floor, and no grass comes up through the boards of a house cut away)
      if (h.polys.some((pl) => pointIn(x, y, pl))) d = -1;
      const reach = YARD.wall * (0.15 + 1.35 * smooth(0.38, 0.72, vnoise(x * 0.2 + 21, y * 0.2 + 9)));
      f.patch[q] = Math.max(f.patch[q], (1 - smooth(reach * 0.35, reach, d + (vnoise(x * 1.7, y * 1.7) - 0.5) * 0.5)) * 0.95);
      if (!h.front) continue;
      // (an oval before the door's wall, its edge wandering: `u` along the wall from its middle, `v` out from it)
      const [a, b] = h.front, len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / len, ty = (b[1] - a[1]) / len, mx = x - (a[0] + b[0]) / 2, my = y - (a[1] + b[1]) / 2;
      const u = (mx * tx + my * ty) / Math.min(YARD.along, len * 0.45), v = Math.hypot(mx - (mx * tx + my * ty) * tx, my - (mx * tx + my * ty) * ty) / YARD.out, e = Math.hypot(u, v) + (vnoise(x * 0.6 + 4, y * 0.6) - 0.5) * 0.5;
      f.R[q] = Math.max(f.R[q], (1 - smooth(0.5, 1, e)) * 0.95);
      f.dWear[q] = Math.min(f.dWear[q], (e - 0.8) * YARD.out);
    }
  }
}
/**
 * Each dry basin's drain (groundBasin): the cell of each connected run of basin cells farthest from its rim (dEdge,
 * the distance to the nearest cell that is not basin), with that distance; the four largest basins, written to grDrain.
 */
function basinDrains(basin: Uint8Array, dEdge: Float32Array, nx: number, ny: number, x0: number, y0: number) {
  const N = nx * ny, seen = new Uint8Array(N), found: { x: number; y: number; d: number; n: number }[] = [];
  for (let k = 0; k < N; k++) if (basin[k] && !seen[k]) {
    const st = [k]; seen[k] = 1; let best = k, n = 0;
    while (st.length) {
      const q = st.pop()!; n++;
      if (dEdge[q] > dEdge[best]) best = q;
      const i = q % nx, j = (q - i) / nx;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const r = jj * nx + ii; if (basin[r] && !seen[r]) { seen[r] = 1; st.push(r); }
      }
    }
    const i = best % nx, j = (best - i) / nx;
    found.push({ x: x0 + (i + 0.5) * CELL, y: y0 + (j + 0.5) * CELL, d: dEdge[best], n });
  }
  found.sort((a, b) => b.n - a.n);
  GROUND_U.grDrain.value.forEach((v, i) => { const f = found[i]; if (f) v.set(f.x, f.y, Math.max(1, f.d), 1); else v.set(0, 0, 1, 0); });
}
function arenaLanes(arena: Uint8Array, top: Float32Array, lawn: Uint8Array, water: Uint8Array, nx: number, ny: number, x0: number, y0: number, R: Float32Array) {
  const N = nx * ny, comp = new Int32Array(N).fill(-1), seen = new Uint8Array(N);
  const comps: { sx: number; sy: number; n: number }[] = [];
  const flood = (start: number, id: number, ok: (k: number) => boolean, mark: Int32Array | Uint8Array, cells: number[]) => {
    const st = [start]; mark[start] = mark instanceof Int32Array ? id : 1;
    while (st.length) {
      const k = st.pop()!; cells.push(k);
      const i = k % nx, j = (k - i) / nx;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const q = jj * nx + ii;
        if ((mark instanceof Int32Array ? mark[q] >= 0 : mark[q]) || !ok(q)) continue;
        mark[q] = mark instanceof Int32Array ? id : 1; st.push(q);
      }
    }
  };
  for (let k = 0; k < N; k++) if (arena[k] && comp[k] < 0) {
    const cells: number[] = []; flood(k, comps.length, (q) => !!arena[q], comp, cells);
    let sx = 0, sy = 0; for (const q of cells) { sx += q % nx; sy += Math.floor(q / nx); }
    comps.push({ sx: sx / cells.length, sy: sy / cells.length, n: cells.length });
  }
  // the openings: hard ground (not lawn, water or the arena) within a cell of the arena, within 0.35 m of its height
  const door = new Uint8Array(N), owner = new Int32Array(N).fill(-1);
  for (let k = 0; k < N; k++) {
    if (arena[k] || lawn[k] || water[k] || top[k] === -Infinity) continue;
    const i = k % nx, j = (k - i) / nx;
    for (let b = -1; b <= 1 && !door[k]; b++) for (let a = -1; a <= 1; a++) {
      const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
      const q = jj * nx + ii;
      if (arena[q] && Math.abs(top[q] - top[k]) <= 0.35) { door[k] = 1; owner[k] = comp[q]; break; }
    }
  }
  for (let k = 0; k < N; k++) if (door[k] && !seen[k]) {
    const cells: number[] = []; flood(k, 0, (q) => !!door[q], seen, cells);
    if (cells.length < 4) continue;                                        // (a corner touching: no way in)
    let ex = 0, ey = 0; for (const q of cells) { ex += q % nx; ey += Math.floor(q / nx); }
    ex /= cells.length; ey /= cells.length;
    const c = comps[owner[cells[0]]]; if (!c) continue;
    const L = Math.hypot(c.sx - ex, c.sy - ey); if (L < 4) continue;
    const ux = (c.sx - ex) / L, uy = (c.sy - ey) / L, len = Math.min(L * 0.42, 36);   // (cells; under halfway, at most 18 u)
    const w0 = Math.min(5, Math.max(2.4, Math.sqrt(cells.length) * 0.9));             // (cells: about the opening's width)
    const ph = hash(ex, ey) * 6.283;
    for (let t = 0; t <= len; t += 0.5) {
      const f = t / len, side = Math.sin(ph + f * 3.4) * 1.6 * Math.min(1, f * 2);    // a slow wander off the straight
      const cx = ex + ux * t - uy * side, cy = ey + uy * t + ux * side, w = w0 * (1 - 0.6 * f), v = 0.7 * (1 - smooth(0.55, 1, f));
      for (let b = -Math.ceil(w); b <= Math.ceil(w); b++) for (let a = -Math.ceil(w); a <= Math.ceil(w); a++) {
        const ii = Math.round(cx) + a, jj = Math.round(cy) + b; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const q = jj * nx + ii; if (!arena[q]) continue;
        const d = Math.hypot(ii - cx, jj - cy);
        R[q] = Math.max(R[q], v * (1 - smooth(w * 0.45, w, d)));
      }
    }
  }
}
export function buildGround(floors: GFloor[], instances: GInst[], piece: (p: string) => GPiece | undefined, blocks: readonly number[][][] = [], homes: readonly Home[] = []) {
  SCREE = []; SCREE_CELLS = new Uint8Array(0);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const f of floors) for (const poly of f.polys) for (const p of poly[0]) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  if (!Number.isFinite(x0)) { GROUND_U.grOn.value = 0; return; }
  x0 -= 2; y0 -= 2; x1 += 2; y1 += 2;
  const nx = Math.ceil((x1 - x0) / CELL), ny = Math.ceil((y1 - y0) / CELL), N = nx * ny;
  // which floor is on top in each cell: lawn (meadow) or hard ground (everything else)
  const top = new Float32Array(N).fill(-Infinity), lawn = new Uint8Array(N), water = new Uint8Array(N), soft = new Uint8Array(N);
  // (water wins a tie: a beach's sand runs on under the sea at the same height, and the water is what shows)
  for (const f of floors) for (const poly of f.polys) scanFill(poly, x0, y0, nx, ny, (k) => {
    if (f.h > top[k] || (f.h === top[k] && (f.mat === 'water' || !water[k]))) { top[k] = f.h; lawn[k] = f.mat === 'meadow' ? 1 : 0; water[k] = f.mat === 'water' ? 1 : 0; soft[k] = SOFT[f.mat] ?? 0; }
  });
  // the foot of anything higher: a cell within a u of a floor at least 0.4 m above it (a cliff, a terrace's wall; a
  // cliff's face can leave a cell or two with no floor between the two levels)
  const footSrc = new Uint8Array(N);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    if (top[k] === -Infinity) continue;
    look: for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
      const ii = i + a, jj = j + b;
      if (ii >= 0 && jj >= 0 && ii < nx && jj < ny && top[jj * nx + ii] > top[k] + 0.4 && !joinedAt(x0 + (i + 0.5) * CELL, y0 + (j + 0.5) * CELL, x0 + (ii + 0.5) * CELL, y0 + (jj + 0.5) * CELL, top[k], top[jj * nx + ii])) { footSrc[k] = 1; break look; }
    }
  }
  // (a quarry's ramp joins two levels: no wall stands across the wagons' way at its head and foot, only along its sides)
  for (const it of instances) if (it.p === 'connector.flight' && it.mat === 'quarry' && it.x2 != null && it.y2 != null && it.dx != null && it.dy != null && it.len != null) {
    const w = Math.hypot(it.x2 - it.x, it.y2 - it.y), ux = (it.x2 - it.x) / w, uy = (it.y2 - it.y) / w;
    for (let q = 0; q < N; q++) if (footSrc[q]) {
      const x = x0 + ((q % nx) + 0.5) * CELL - it.x, y = y0 + (Math.floor(q / nx) + 0.5) * CELL - it.y, along = x * it.dx + y * it.dy, across = x * ux + y * uy;
      if (along > -2 && along < it.len + 2 && across > 1.2 && across < w - 1.2) footSrc[q] = 0;
    }
  }
  const dWater = distField(water, nx, ny), dFoot = distField(footSrc, nx, ny);
  // in the water, B holds the distance to a sandy shore instead (the shallows over sand are clear and sandy: kit-water)
  const sandSrc = new Uint8Array(N);
  const arena = new Uint8Array(N);   // a fight ground's cells (groundArena)
  for (const f of floors) if (f.mat === 'sand' || f.mat === 'arena') for (const poly of f.polys) scanFill(poly, x0, y0, nx, ny, (k) => { if (!water[k] && top[k] === Math.fround(f.h)) { sandSrc[k] = 1; if (f.mat === 'arena') arena[k] = 1; } });
  const dSand = distField(sandSrc, nx, ny);
  // a dry basin's cells (groundBasin), how far each is from its rim, and its drain at the deepest point
  const basin = new Uint8Array(N);
  for (const f of floors) if (f.mat === 'basin') for (const poly of f.polys) scanFill(poly, x0, y0, nx, ny, (k) => { if (top[k] === Math.fround(f.h)) basin[k] = 1; });   // (top is float32: -0.9 isn't)
  // (measured from where the floor shows: the ledge at the foot of its wall covers its outer band, so BANK.foot in from
  // each piece of steps into the basin counts as rim, as kit-steps.ts stairProfile lays it; its coping, BANK.back out
  // from there, lies over the lawn, so no grass grows under it)
  let dBasin: Float32Array | null = null, coped: Uint8Array | null = null;
  if (basin.some((v) => v)) {
    const rim = basin.map((v) => 1 - v), cap = coped = new Uint8Array(N);
    for (const it of instances) {
      const e = it as GInst & { x2?: number; y2?: number; h?: number; low?: number };
      if (!/^(edge|sweep)\.steps/.test(it.p) || e.x2 === undefined || e.y2 === undefined || e.h === undefined || e.low === undefined) continue;
      const foot = BANK.foot / 0.6 + 0.2, back = BANK.back / 0.6 + 0.1, reach = Math.max(foot, back), a = [it.x, it.y], b = [e.x2, e.y2], beside: number[] = [];
      let into = false;
      const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - reach - x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((Math.max(a[0], b[0]) + reach - x0) / CELL));
      const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - reach - y0) / CELL)), j1 = Math.min(ny - 1, Math.floor((Math.max(a[1], b[1]) + reach - y0) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const q = j * nx + i;
        const d = segDist(x0 + (i + 0.5) * CELL, y0 + (j + 0.5) * CELL, a, b);
        if (basin[q] && top[q] === Math.fround(e.low)) { into = true; if (d < foot) rim[q] = 1; } else if (d < back) beside.push(q);
      }
      if (into) for (const q of beside) cap[q] = 1;
    }
    dBasin = distField(rim, nx, ny);
  }
  if (dBasin) basinDrains(basin, dBasin, nx, ny, x0, y0); else GROUND_U.grDrain.value.forEach((v) => v.set(0, 0, 1, 0));
  // (and the land right at the water says the same thing, so the filtered map doesn't blend two meanings at the shore:
  // sand there is 0 from sand, other land far from it; the sand's own shading ignores B at the waterline)
  for (let k = 0; k < N; k++) if (water[k]) dFoot[k] = dSand[k]; else if (dWater[k] <= CELL * 1.5) dFoot[k] = sandSrc[k] ? 0 : 4;
  const R = new Float32Array(N), G = new Float32Array(N), B = new Float32Array(N);
  // what stands on the lawn: buildings are hard ground; anything else gets contact shade and a ring of long grass
  const box = (it: GInst, k: GPiece) => {
    const s = it.scale ?? 1, [w, d] = k.footprint ?? [1, 1], th = Math.atan2(Math.cos(it.rot), Math.sin(it.rot));
    const c = Math.cos(th), sn = Math.sin(th), hw = (w * s) / 2, hd = (d * s) / 2;
    // signed distance from (x, y) to the footprint (round ones as an ellipse's inscribed circle-ish)
    const sd = k.shape === 'round'
      ? (x: number, y: number) => Math.hypot(x - it.x, y - it.y) - Math.min(hw, hd)
      : (x: number, y: number) => {
        const dx = x - it.x, dy = y - it.y, lx = dx * c - dy * sn, lz = dx * sn + dy * c;
        const qx = Math.abs(lx) - hw, qz = Math.abs(lz) - hd;
        return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
      };
    // an oval through the footprint's corners (approximate signed distance), for the worn ground round its foot
    const a = hw * Math.SQRT2, b = hd * Math.SQRT2;
    const ov = k.shape === 'round' ? sd : (x: number, y: number) => {
      const dx = x - it.x, dy = y - it.y, lx = dx * c - dy * sn, lz = dx * sn + dy * c;
      const k0 = Math.hypot(lx / a, lz / b), k1 = Math.hypot(lx / (a * a), lz / (b * b));
      return k1 > 1e-6 ? (k0 * (k0 - 1)) / k1 : -Math.min(a, b);
    };
    return { sd, ov, r: Math.hypot(hw, hd) };
  };
  const hard = new Uint8Array(N);
  for (let k = 0; k < N; k++) hard[k] = lawn[k] || arena[k] ? 0 : 1;   // (a fight ground's sand is soft: the lawn draws no paving fringe against it, groundArena frays the two)
  const each = (it: GInst, reach: number, fn: (k: number, x: number, y: number) => void) => {
    const i0 = Math.max(0, Math.floor((it.x - reach - x0) / CELL)), i1 = Math.min(nx - 1, Math.ceil((it.x + reach - x0) / CELL));
    const j0 = Math.max(0, Math.floor((it.y - reach - y0) / CELL)), j1 = Math.min(ny - 1, Math.ceil((it.y + reach - y0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * nx + i, x0 + (i + 0.5) * CELL, y0 + (j + 0.5) * CELL);
  };
  const standing: { it: GInst; k: GPiece; sd: (x: number, y: number) => number; ov: (x: number, y: number) => number; r: number }[] = [], patches: typeof standing = [];
  const fields: { it: GInst; k: GPiece }[] = [];
  for (const it of instances) {
    const k = piece(it.p);
    if (!k || !/^(setpiece|dress)\./.test(it.p)) continue;
    const g = k.grow?.kind;
    if (g === 'patch' && it.p === 'setpiece.grass-long') {   // a drift of long grass: painted into the ground
      const s = it.scale ?? 1, r = ((k.footprint?.[0] ?? 3) * s) / 2 * 1.35;
      each(it, r + 1, (q, x, y) => { G[q] = Math.max(G[q], 1 - smooth(r * 0.55, r, Math.hypot(x - it.x, y - it.y))); });
      continue;
    }
    if (g === 'field') { fields.push({ it, k }); continue; }   // worked fields: their soil is painted into the ground (below)
    if (g === 'patch') {   // low drifts: their flowers spill, and grass grows up round their foot so they rise out of the lawn
      const b = box(it, k); patches.push({ it, k, ...b });
      each(it, b.r + 1.5, (q, x, y) => { const d = b.sd(x, y) + 0.4; if (d > 1.2) return;
        G[q] = Math.max(G[q], (1 - smooth(0.2, 1.2, d)) * 0.9); B[q] = Math.max(B[q], (1 - smooth(-0.2, 0.9, d)) * 0.2); });
      continue;
    }
    const b = box(it, k);
    if (!g && (k.height ?? 0) >= 2.5 && k.shape !== 'round') { each(it, b.r + 1, (q, x, y) => { if (b.sd(x, y) < 0) hard[q] = 1; }); }
    standing.push({ it, k, ...b });
  }
  const dHard = distField(hard, nx, ny);
  // worn paths
  const wears = instances.filter((it) => it.p === 'ground.wear' && it.pts && it.pts.length > 1);
  const dWear = new Float32Array(N).fill(1e6);
  for (const it of wears) {
    const P = it.pts!, ws = it.ws && it.ws.length === P.length ? it.ws : null, w = ws ? Math.max(...ws) : it.w ?? 1.2;
    let xa = Infinity, ya = Infinity, xb = -Infinity, yb = -Infinity;
    for (const p of P) { xa = Math.min(xa, p[0]); ya = Math.min(ya, p[1]); xb = Math.max(xb, p[0]); yb = Math.max(yb, p[1]); }
    const reach = w + 6;
    const i0 = Math.max(0, Math.floor((xa - reach - x0) / CELL)), i1 = Math.min(nx - 1, Math.ceil((xb + reach - x0) / CELL));
    const j0 = Math.max(0, Math.floor((ya - reach - y0) / CELL)), j1 = Math.min(ny - 1, Math.ceil((yb + reach - y0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + 0.5) * CELL, y = y0 + (j + 0.5) * CELL, q = j * nx + i;
      // the nearest segment, and the width there (a path whose width varies along it: ws, one per point)
      let d = Infinity, wl = w;
      for (let s = 0; s + 1 < P.length; s++) {
        const ds = segDist(x, y, P[s], P[s + 1]);
        if (!ws) { d = Math.min(d, ds); continue; }
        const ax = P[s + 1][0] - P[s][0], ay = P[s + 1][1] - P[s][1], l2 = ax * ax + ay * ay;
        const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - P[s][0]) * ax + (y - P[s][1]) * ay) / l2)) : 0;
        const wt = ws[s] + (ws[s + 1] - ws[s]) * t;
        if (ds - wt / 2 < d - wl / 2) { d = ds; wl = wt; }
      }
      if (ws) d += (vnoise(x * 0.7 + 11, y * 0.7) - 0.5) * wl * 0.35;   // (a ragged edge)
      dWear[q] = Math.min(dWear[q], d - wl / 2);
      R[q] = Math.max(R[q], 1 - smooth(-wl * 0.15, wl * 0.4, d - wl / 2 + wl * 0.15));
      // a trampled apron where the path starts and ends (a doorway, the road): wider, ragged; `apron` can leave one out
      for (const [k, e] of [P[0], P[P.length - 1]].entries()) {
        if (it.apron && !it.apron[k]) continue;
        const de = Math.hypot(x - e[0], y - e[1]) + (vnoise(x * 0.9 + 3, y * 0.9) - 0.5) * w * 0.8;
        R[q] = Math.max(R[q], (1 - smooth(w * 0.35, w * 0.85, de)) * 0.8);
      }
    }
  }
  // worked fields: the soil painted into the ground with a ragged edge (the shader frays it), a grassy headland of
  // longer tufts round each, and narrow trodden paths along the strips of lawn between neighbouring fields (the
  // Codex target, docs/reference/dirt/d1-fields.jpg)
  const settled = settledLand(), old = settled && settled.nx === nx && settled.ny === ny && Math.abs(settled.x0 - x0) < 0.01 && Math.abs(settled.y0 - y0) < 0.01 ? settled : null;
  if (settled && !old) console.warn('[kit-settled] the land has changed since it settled: run tools/wilds/settle.mjs again');
  const soil = new Float32Array(N), patch = new Float32Array(N), canopy = new Float32Array(N);
  const dSoil = new Float32Array(N).fill(1e6), dSoil2 = new Float32Array(N).fill(1e6);
  for (const f of fields) {
    const [sw, sd] = soilSize(f.k.grow as { soil?: [number, number] }), th = Math.atan2(Math.cos(f.it.rot), Math.sin(f.it.rot));
    const c = Math.cos(th), sn = Math.sin(th), hw = sw / 2, hd = sd / 2, rr = Math.min(hw, hd) * 0.3;
    each(f.it, Math.hypot(hw, hd) + 4, (q, x, y) => {
      const dx = x - f.it.x, dy = y - f.it.y, lx = dx * c - dy * sn, lz = dx * sn + dy * c;
      const qx = Math.abs(lx) - hw + rr, qz = Math.abs(lz) - hd + rr;
      const d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - rr;   // a rounded rectangle
      if (d < dSoil[q]) { dSoil2[q] = dSoil[q]; dSoil[q] = d; } else if (d < dSoil2[q]) dSoil2[q] = d;
      soil[q] = Math.max(soil[q], 1 - smooth(-0.9, 0.6, d));   // a wide ramp: the shader's noise wanders the edge within it
    });
  }
  if (fields.length) for (let q = 0; q < N; q++) {
    if (!lawn[q]) continue;
    const d1 = dSoil[q], d2 = dSoil2[q];
    // between two fields (a strip under about 5 u wide): a path down its middle, wandering a little
    const x = x0 + ((q % nx) + 0.5) * CELL, y = y0 + (Math.floor(q / nx) + 0.5) * CELL;
    let between = 0;
    if (d1 > 0 && d2 < 5 && d1 + d2 < 5.5) {
      const off = Math.abs(d1 - d2) + (vnoise(x * 0.3, y * 0.3) - 0.5) * 0.6;
      between = (1 - smooth(0.25, 0.8, off)) * smooth(0.2, 0.7, d1);
      R[q] = Math.max(R[q], between * 0.95);
    }
    // and a trodden path all round each field, just past its headland, meeting its neighbours'
    // (docs/reference/dirt/d1-fields.jpg)
    let ring = 0;
    if (d1 > 0.4 && d1 < 3) {
      const wob = (vnoise(x * 0.35 + 5, y * 0.35) - 0.5) * 0.5;
      ring = (1 - smooth(0.3, 0.7, Math.abs(d1 - 1.45 + wob))) * (0.75 + 0.25 * vnoise(x * 0.9, y * 0.9 + 3));
      R[q] = Math.max(R[q], ring * 0.92);
    }
    // the headland: uncut tufts in a band round the soil, inside the path (none on the paths)
    if (d1 > -0.2 && d1 < 2) G[q] = Math.max(G[q], smooth(-0.1, 0.3, d1) * (1 - smooth(0.6, 1.0, d1)) * (1 - between) * (1 - ring) * 0.9);
  }
  // (paving the wood has grown over shows the lawn between its stones, so a tree's shade and litter are found there too, or its edge would show)
  const turf = lawn.slice();
  for (const f of floors) if (STONE_STYLES[f.mat]?.damp) for (const poly of f.polys) scanFill(poly, x0, y0, nx, ny, (k) => { if (top[k] === f.h) turf[k] = 1; });
  // roots: dark earth heaped along them with fallen leaves in it (the shader's litter, under a tree), shade where they go in, and grass only past that
  const rootEarth: [cell: number, bare: number][] = [];
  for (const s of standing) {
    const f = ROOT_SOIL.on && s.k.rooted ? rootField(s.it) : null;
    if (f) each(s.it, f.r, (q, x, y) => {
      if (!turf[q]) return;
      const at = f.d(x, y), d = at + (vnoise(x * 0.8 + 31, y * 0.8 + 7) - 0.5) * 1.1, sparse = vnoise(x * 0.5 + 3, y * 0.5 + 41);
      const bare = (1 - smooth(0.2, 1.3, d)) * 0.95;
      patch[q] = Math.max(patch[q], bare);
      if (bare > 0) rootEarth.push([q, bare]);
      canopy[q] = Math.max(canopy[q], 1 - smooth(1.2, 2.6, d));
      B[q] = Math.max(B[q], (1 - smooth(-0.1, 0.8, at)) * 0.95);
      G[q] = Math.max(G[q], smooth(0.9, 1.4, d) * (1 - smooth(1.7, 2.6, d)) * smooth(0.35, 0.6, sparse));
    });
  }
  const under = new Uint8Array(N);
  for (const s of standing) if (s.k.scuff && !s.k.grow) each(s.it, s.r + 0.2, (q, x, y) => { if (s.sd(x, y) < 0.1) under[q] = 1; });
  // scuffs: the ground worn bare round the foot of posts, barrels and crates standing on the lawn (not plants)
  for (const s of standing) {
    const tree = s.k.grow?.kind === 'tree' || /tree/.test(s.it.p);
    if (tree) {   // under a tree's canopy: thin, dry, half-worn ground (the shader leaves it patchy)
      const cr = s.k.crown ? s.k.crown * 0.7 : Math.max(s.r * 1.2, (s.k.height ?? 4) * 0.5);   // (about the drawn crown's reach)
      each(s.it, cr * 2 + 1, (q, x, y) => {
        if (!turf[q]) return;
        const dd = Math.hypot(x - s.it.x, y - s.it.y);
        patch[q] = Math.max(patch[q], (1 - smooth(cr * 0.3, cr, dd)) * 0.55);
        canopy[q] = Math.max(canopy[q], 1 - smooth(cr * 0.7, cr * 1.9, dd + (vnoise(x * 0.8 + 9, y * 0.8) - 0.5) * 0.8));
      });
      continue;
    }
    if (s.k.grow || s.k.scuff === false || (s.r > 1.6 && !s.k.scuff)) continue;
    each(s.it, s.r + 2, (q, x, y) => {
      if (!lawn[q]) return;
      // an irregular oval: the footprint's oval, its edge wandering slowly round it and frayed finely
      const d = s.ov(x, y) + (vnoise(x * 0.55 + 17, y * 0.55 + 3) - 0.5) * 1.1, reach = 0.6 + 0.3 * Math.min(s.r, 2.5);
      patch[q] = Math.max(patch[q], (1 - smooth(reach * 0.3, reach, d + (vnoise(x * 1.7, y * 1.7) - 0.5) * 0.5)) * 0.95);
    });
  }
  // and here and there a bare patch in the open lawn, of different sizes, soft-edged (the shader frays it); and the
  // verge: where the lawn meets paving or a wall, a strip of trodden earth where feet and carts step off, in runs with
  // the grass holding on between (docs/reference/dirt/d3-road.jpg); at a wall's foot it reads as the drip line
  // (none beside a road the wood has grown over: nobody steps off it, and the grass goes on over its edge)
  const grown = hard.slice();
  for (const f of floors) if (STONE_STYLES[f.mat]?.damp) for (const poly of f.polys) scanFill(poly, x0, y0, nx, ny, (k) => { if (top[k] === f.h) grown[k] = 0; });
  const dPaved = grown.some((v, q) => v !== hard[q]) ? distField(grown, nx, ny) : dHard;
  for (let q = 0; q < N; q++) {
    if (!lawn[q] || soil[q] > 0.05) continue;
    const x = x0 + ((q % nx) + 0.5) * CELL, y = y0 + (Math.floor(q / nx) + 0.5) * CELL;
    if (dPaved[q] < 2.4) {   // about 1.5 u wide where it runs, a thin worn line where it doesn't
      const run = 0.6 + 0.4 * smooth(0.4, 0.6, vnoise(x * 0.22 + 33, y * 0.22));
      patch[q] = Math.max(patch[q], (1 - smooth(0.5 * run, 1.6 * run, dPaved[q] + (vnoise(x * 1.9 + 5, y * 1.9) - 0.5) * 0.4)) * 0.9);
    }
    if (dHard[q] < 1.2) continue;
    // (fewer, and more of them near paths, where feet stray; out in the open, about half as many as near one;
    // why: code/2026-12-17-trodden-earth-patches)
    const v = vnoise(x * 0.2 + 51, y * 0.2 + 7) * 0.7 + vnoise(x * 0.55 + 3, y * 0.55) * 0.3 + 0.08 * (1 - smooth(1, 4, dWear[q])), far = smooth(3, 8, Math.min(dWear[q], dHard[q]));
    patch[q] = Math.max(patch[q], smooth(0.73 + 0.05 * far, 0.85 + 0.04 * far, v) * 0.85);
  }
  // (on a land that has settled, feet and rain wore the ground round the houses instead)
  if (!old) homeYards(homes, { nx, ny, x0, y0, lawn, dWear, patch, R });
  // long grass: away from hard ground and paths
  for (let q = 0; q < N; q++) {
    if (!lawn[q]) continue;
    G[q] = Math.max(G[q], smooth(2, 4.5, dHard[q]) * smooth(1.5, 4, dWear[q]));
  }
  // (a settled land has its own worn ground: the painted scuffs and bare patches go, or the ground is worn twice in two hands. A cliff's own foot stays, and the earth along roots)
  if (old) { patch.fill(0); for (const [q, bare] of rootEarth) patch[q] = Math.max(patch[q], bare); }
  cliffFoot(instances, blocks, !!old, { nx, ny, x0, y0, top, lawn, water, dHard, dWear, patch, G, B });
  // a fight ground's lawn side: grazed short toward it (no straight wall of long grass along the sand), so the arena's own
  // frayed margin meets a thin lawn
  const dArena = arena.some((v) => v) ? distField(arena, nx, ny) : null;
  if (dArena) for (let q = 0; q < N; q++) if (lawn[q]) G[q] *= smooth(1.5, 5, dArena[q] + (vnoise((x0 + (q % nx + 0.5) * CELL) * 0.3, (y0 + (Math.floor(q / nx) + 0.5) * CELL) * 0.3) - 0.5) * 2);
  // rings of long grass and contact shade round what stands on the lawn (not on paths)
  for (const s of standing) {
    if (ROOT_SOIL.on && s.k.rooted) continue;   // (above, along its roots)
    const tall = Math.min(1, (s.k.height ?? 1) / 3), ring = 0.7 + 0.8 * tall;
    each(s.it, s.r + ring + 1.5, (q, x, y) => {
      if (!lawn[q]) return;
      const d = s.sd(x, y);
      B[q] = Math.max(B[q], (1 - smooth(-0.1, 0.5 + 0.9 * tall, d)) * (0.55 + 0.45 * tall));
      const g = smooth(-0.3, 0.15, d) * (1 - smooth(ring * 0.6, ring + 0.4, d)) * smooth(0.5, 1.8, dWear[q]);
      G[q] = Math.max(G[q], g * ringLong(x, y));
    });
  }
  // flowering plants spill their blossoms into the grass round them, thinning out over a couple of metres, so a clump
  // grows out of the lawn instead of sitting on it
  const FL = new Float32Array(N), FI = new Uint8Array(N), used: string[] = [];
  const palOf = (g: GPiece['grow']): string[] => {
    if (!g) return [];
    if (g.blooms) return [...g.blooms]; if (g.spikes) return [...g.spikes];
    const bl = g.bloom as { pal?: string } | undefined;
    if (bl && typeof bl === 'object' && bl.pal) return [bl.pal];
    return [];
  };
  for (const s of [...standing, ...patches]) {
    const pals = palOf(s.k.grow).filter((n) => n in PALETTES);
    if (!pals.length) continue;
    const idx = pals.map((n) => { let i = used.indexOf(n); if (i < 0 && used.length < 8) { used.push(n); i = used.length - 1; } return Math.max(0, i); });
    const reach = 0.9 + s.r * 0.35;
    each(s.it, s.r + reach, (q, x, y) => {
      if (!lawn[q]) return;
      const d = s.sd(x, y), v = (1 - smooth(-0.3, reach * (0.55 + 0.9 * vnoise(x * 0.35 + 7, y * 0.35)), d)) ** 2 * smooth(0.42, 0.75, vnoise(x * 0.8, y * 0.8));
      if (v <= FL[q]) return;
      FL[q] = v; FI[q] = idx[Math.floor(hash(x * 3.1, y * 1.7) * idx.length) % idx.length];
    });
  }
  used.forEach((n, i) => {
    const c = parseInt(PALETTES[n as keyof typeof PALETTES][5].slice(1), 16);
    GROUND_U.grFlwPal.value[i].set((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255);
  });
  // a country road's ruts in the lawn: how deep in one each cell is (B), and the grassy ridge between them (A, 1 where there is none; on the pass how far the road's middle is, of ROAD_FAR)
  const country = instances.filter((it) => it.p === 'ground.rut' && it.lawn && it.pts), rutIn = new Float32Array(N), ridge = new Float32Array(N), dMid = new Float32Array(country.length ? N : 0).fill(1e6), dRoad = dMid.slice(), lived = !!old && !GROUND_U.grLand.value, chalky = !!old && GROUND_U.grLand.value === 1, high = GROUND_U.grLand.value === 2,  roadMid = new Uint8Array(N).fill(255);
  GROUND_U.grCountry.value = country.length ? 1 : 0; MOOD.drift = country.length ? 0.15 : 1;
  const ends = country.map((it) => [it.pts![0], it.pts![it.pts!.length - 1]]), apart = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  // (which way each end points, off the line)
  const out = country.map((it) => [it.pts!, [...it.pts!].reverse()].map((p) => { const far = p.find((q) => apart(q, p[0]) > 4) ?? p[p.length - 1], l = apart(p[0], far) || 1; return [(p[0][0] - far[0]) / l, (p[0][1] - far[1]) / l]; })), RUNS_ON = -0.8, BENDS = -0.55;
  const strip = turfStrip();
  /** Whether another line carries on from this end (k: 0 the first, 1 the last). */
  const goesOn = (n: number, k: number, m: number, j: number): boolean => apart(ends[m][j], ends[n][k]) < 6 && out[m][j][0] * out[n][k][0] + out[m][j][1] * out[n][k][1] < (apart(ends[m][j], ends[n][k]) < 0.5 ? BENDS : RUNS_ON);
  const runsOn = (n: number, k: number): boolean => ends.some((o, m) => m !== n && o.some((_, j) => goesOn(n, k, m, j)));
  const turns = roadTurns(country.map((it) => it.pts! as unknown as Pt[]), new Set(country.flatMap((_, n) => [0, 1].filter((k) => !runsOn(n, k)).map((k) => `${n}:${k}`))), (x, y) => { const i = Math.floor((x - x0) / CELL), j = Math.floor((y - y0) / CELL); return i >= 0 && j >= 0 && i < nx && j < ny && !!lawn[j * nx + i]; });
  const from = (n: number, k: number): Pt[] => (k ? [...country[n].pts!].reverse() : country[n].pts!) as unknown as Pt[];
  for (let n = 0; n < country.length; n++) for (let m = n + 1; m < country.length; m++) for (const k of [0, 1]) for (const j of [0, 1]) { const way = goesOn(n, k, m, j) && roadJoin(from(n, k), from(m, j)); if (way) turns.curves.push(way); }
  // a dark town's street is paved (yard-ground.ts townStreet): how far along the road (u) and across it each cell is, and how much stone lies there
  const paved = lived ? townStreet(instances, vnoise) : null, along = new Map<string, number>(), street = paved ? new Uint8Array(N * 3).fill(128) : null, stone = paved ? new Float32Array(N) : null;
  for (const [n, it] of country.entries()) {
    // (a road is laid in several lines: where one meets the next and goes the same way, the pair runs on; two that meet at a corner each peter out, or both were cut off square there. Ends on one point are mostly one road cut in parts, and may bend more)
    const g = it.w ?? RUT.gauge, mid = rutLines(it.pts!, 0)[0], stops = [mid[0], mid[mid.length - 1]].filter((_, k) => !runsOn(n, k));
    // (where its track gives out at a loose end, and over how far: into the turns there, or by itself. On pale chalk a short fade by itself reads as the shadow of a pole)
    const fades = [mid[0], mid[mid.length - 1]].flatMap((e, k) => { const t = turns.ends.get(`${n}:${k}`); return runsOn(n, k) || t?.kind === 'runs-on' ? [] : [{ e, over: (t ? [t.back * 0.2, Math.max(t.back, 0.5)] : chalky ? [2, 17] : [1.5, 6]) as [number, number] }]; });
    const far = (k: number, by: number): readonly number[] => { let m = k; while (mid[m + by] && apart(mid[m] as [number, number], mid[k]) < 2) m += by; return mid[m]; }, tips = [[mid[0], far(0, 1)], [mid[mid.length - 1], far(mid.length - 1, -1)]];
    let run = along.get(String(mid[0])) ?? 0;   // (one line's courses go on from the last one's)
    for (let s = 0; s + 1 < mid.length; s++) {
      const a = mid[s], b = mid[s + 1], long = apart(a, b), ruts = g / 2 + 1.2, reach = lived || high ? ROAD_FAR : ruts, town = paved?.near((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, long / 2 + reach) ?? false;
      const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - reach - x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((Math.max(a[0], b[0]) + reach - x0) / CELL));
      const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - reach - y0) / CELL)), j1 = Math.min(ny - 1, Math.floor((Math.max(a[1], b[1]) + reach - y0) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const q = j * nx + i, d = segDist(x0 + (i + 0.5) * CELL, y0 + (j + 0.5) * CELL, a, b);
        if (paved && street && stone && d < dRoad[q]) if (!town || d > STREET.far) { stone[q] = 0; street.fill(128, q * 3, q * 3 + 3); } else {
          const X = x0 + (i + 0.5) * CELL, Y = y0 + (j + 0.5) * CELL, u = ((X - a[0]) * (b[0] - a[0]) + (Y - a[1]) * (b[1] - a[1])) / (long || 1), v = ((X - a[0]) * (b[1] - a[1]) - (Y - a[1]) * (b[0] - a[0])) / (long || 1);
          // (one answer for each whole stone, or the paving would end in slices of them; none past `far`, where across means nothing)
          const run0 = run + Math.max(0, Math.min(long, u)), across = v < 0 ? -d : d, [sa, sc] = streetStone(run0, across), dx = (b[0] - a[0]) / (long || 1), dy = (b[1] - a[1]) / (long || 1);
          const cx = X + (sa - run0) * dx + (sc - across) * dy, cy = Y + (sa - run0) * dy - (sc - across) * dx;
          const k = Math.min(paved.at(cx, cy), ...stops.map((e) => smooth(0, 10, apart([cx, cy], e) + (vnoise(cx * 0.4, cy * 0.4 + 9) - 0.5) * 3))) * (1 - smooth(STREET.half + 0.5, STREET.far - 0.2, d));
          stone[q] = k * (1 - smooth(STREET.half - 0.6, STREET.half + 0.2, d)); streetByte(street, q * 3, run0, across, k);
        }
        if (lived || high) dRoad[q] = Math.min(dRoad[q], d);   // (the road itself: round at its end)
        if (d > ruts) continue;
        // (past the line's own end there is no track, or the pair would curl round it)
        const x = x0 + (i + 0.5) * CELL, y = y0 + (j + 0.5) * CELL;
        if ((lived || chalky) && tips.some(([e, f]) => apart([x, y], e) < 2 * ruts && (x - e[0]) * (e[0] - f[0]) + (y - e[1]) * (e[1] - f[1]) > 0)) continue;
        // (each peters out over its last strides, so the pair never closes into a loop round the line's end)
        const on = Math.min(1, ...fades.map((f) => smooth(...f.over, apart([x, y], f.e))));
        // (from the middle line's nearest point: its other stretches lie a rut's breadth away too. One that has petered out gives way, or a side road rubs out the ruts of the road it joins)
        const claim = d + (1 - on) * ruts;
        if (claim >= dMid[q]) continue;
        dMid[q] = claim; roadMid[q] = Math.round(Math.min(1, d / (g / 2) / 3) * 255); rutIn[q] = on * (1 - smooth(0.35, 0.85, Math.abs(d - g / 2))); ridge[q] = on * (1 - smooth(...strip, d));
      }
      run += long;
    }
    along.set(String(mid[mid.length - 1]), run);
  }
  // where one road joins another, or goes on in the next line over a gap or a corner, wheels turn: their curves lie over the tracks that go by, and no grass stands under them.
  // Near them the depth alone draws a track, narrower for it, and the way to the middle says only that one is there (1) or how
  // far off it is (above 1): two neighbours from either side of 1 would draw a track that nobody made
  const joined = new Map<number, { off: number; deep: number }>(), HALF = RUT.gauge / 2, [edge0, edge1] = old ? [0, 0.6] : [0.35, 0.85], pressed = (off: number): number => 1 - smooth(edge0, edge1, off);
  for (const line of turns.curves) {
    const reach = HALF + 1.2, ring = reach + 0.6, last = line.length - 1, xs = line.map((p) => p[0]), ys = line.map((p) => p[1]);
    const i0 = Math.max(0, Math.floor((Math.min(...xs) - ring - x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((Math.max(...xs) + ring - x0) / CELL)), j0 = Math.max(0, Math.floor((Math.min(...ys) - ring - y0) / CELL)), j1 = Math.min(ny - 1, Math.floor((Math.max(...ys) + ring - y0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const q = j * nx + i, x = x0 + (i + 0.5) * CELL, y = y0 + (j + 0.5) * CELL; let d = Infinity;
      for (let s = 0; s < last; s++) d = Math.min(d, segDist(x, y, line[s] as [number, number], line[s + 1] as [number, number]));
      if (d > ring || (stone && stone[q] > 0)) continue;   // (a paved street keeps its own tracks: its stones lie by how far the middle is)
      let best = joined.get(q);
      if (!best) { const off = Math.abs((roadMid[q] / 255) * 3 - 1) * HALF, was = 1 - smooth(0.35, 0.85, off); joined.set(q, best = { off, deep: was > 0.05 ? Math.min(1, rutIn[q] / was) : 0 }); }
      // (nothing past either end, or the pair would close round it; and the far end melts into the track it joins)
      const past = (e: number, b: number): number => ((x - line[e][0]) * (line[e][0] - line[b][0]) + (y - line[e][1]) * (line[e][1] - line[b][1])) / (apart(line[e], line[b]) || 1);
      const left = -past(last, last - 1); if (d > reach || past(0, 1) > 0 || left <= 0) continue;
      ridge[q] *= 1 - 0.9 * (1 - smooth(HALF, reach, d));
      const off = Math.abs(d - HALF), deep = 0.8 * smooth(0, 3.5, left);
      if (deep * pressed(off) > best.deep * pressed(best.off)) { best.off = off; best.deep = deep; }
    }
  }
  for (const [q, { off, deep }] of joined) { rutIn[q] = deep * pressed(off); roadMid[q] = Math.round((Math.min(3, 1 + Math.max(0, off - edge1) / HALF) / 3) * 255); }
  if (stone) for (let q = 0; q < N; q++) ridge[q] *= 1 - stone[q];   // (no grass strip between a paved street's ruts)
  const fpx = new Uint8Array(N * 4);
  for (let q = 0; q < N; q++) { fpx[q * 4] = Math.round(Math.min(1, FL[q]) * 255); fpx[q * 4 + 1] = Math.round((FI[q] / 7) * 255); fpx[q * 4 + 2] = Math.round(rutIn[q] * 255); fpx[q * 4 + 3] = Math.round((high ? Math.min(1, dRoad.length ? dRoad[q] / ROAD_FAR : 1) : 1 - ridge[q]) * 255); }
  // a fight ground (groundArena): how far each of its cells is from the lawn (the dirt map's A, where a lawn has its bare
  // patches: both are 0 along the edge, so the filtered map blends cleanly there), and lanes worn in from each way onto
  // it (R, as the lawn's worn paths) (why: code/2026-12-17-fight-grounds)
  const dLawn = arena.some((v) => v) ? distField(lawn, nx, ny) : null;
  if (dLawn) arenaLanes(arena, top, lawn, water, nx, ny, x0, y0, R);
  // a quarry's ground (groundQuarry): how far each cell is from the nearest wagon rut (u), a pair of them along each ground.rut
  const quarry = new Uint8Array(N), dRut = new Float32Array(N).fill(1e6);
  for (const f of floors) if (f.mat === 'quarry') for (const poly of f.polys) scanFill(poly, x0, y0, nx, ny, (k) => { quarry[k] = 1; });
  for (const it of instances) if (it.p === 'ground.rut' && it.pts) for (const line of rutLines(it.pts, it.w ?? RUT.gauge)) for (let s = 0; s + 1 < line.length; s++) {
    const a = line[s], b = line[s + 1], reach = RUT.reach + CELL;
    const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - reach - x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((Math.max(a[0], b[0]) + reach - x0) / CELL));
    const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - reach - y0) / CELL)), j1 = Math.min(ny - 1, Math.floor((Math.max(a[1], b[1]) + reach - y0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = j * nx + i; if (!lawn[q]) { quarry[q] = 1; dRut[q] = Math.min(dRut[q], segDist(x0 + (i + 0.5) * CELL, y0 + (j + 0.5) * CELL, a, b)); } }
  }
  const built = new Uint8Array(N); for (const poly of blocks) if (poly.length >= 3) scanFill([poly], x0, y0, nx, ny, (k) => { built[k] = 1; });
  const dBuilt = lived ? distField(built, nx, ny) : null;
  const marks = lived || chalky ? yardMarks(standing.map((s) => ({ p: s.it.p, x: s.it.x, y: s.it.y, r: s.r, sd: s.sd })), { nx, ny, x0, y0, cell: CELL }, vnoise) : null;
  // among houses a road is as wide as its wagons and grass comes back between the tracks: what was laid as one broad worn square goes, but for where feet
  // and wheels are. And the road keeps a strip of grass between its wheels, in stretches, unless feet cross it there
  if (dBuilt) for (let q = 0; q < N; q++) {
    if (dBuilt[q] >= 20 && ridge[q] <= 0.02) continue;
    const x = (q % nx) * CELL, y = Math.floor(q / nx) * CELL, n = vnoise(x * 0.16 + 21, y * 0.16 + 5) * 0.7 + vnoise(x * 0.5, y * 0.5 + 9) * 0.3;
    if (R[q] > 0 && dBuilt[q] < 20) R[q] *= 1 - (1 - smooth(12, 20, dBuilt[q])) * smooth(2, 3, dRoad.length ? dRoad[q] + (n - 0.5) * 1.6 : 9) * (0.55 + 0.45 * smooth(0.35, 0.5, n));
    if (ridge[q] > 0.02) R[q] *= 1 - 0.9 * ridge[q] * smooth(0.42, 0.6, vnoise(x * 0.13 + 7, y * 0.13 + 3)) * (1 - 0.5 * old!.worn[q] / 255);
  }
  // (a paved street's stones lie in trodden earth)
  if (stone) for (let q = 0; q < N; q++) R[q] = Math.max(R[q], 0.8 * stone[q]);
  // a land that has settled (settled.ts): worn where feet really went and rain ran, so the even rings round things give way to it
  if (old) for (let q = 0; q < N; q++) if (lawn[q] && soil[q] < 0.05) {
    R[q] = Math.max(R[q], old.worn[q] / 255); G[q] = Math.min(1, Math.max(G[q] * (1 - old.worn[q] / 255), old.long[q] / 255));
  }
  const cells = { nx, ny, x0, y0, cell: CELL, top, lawn, patch, long: G, worn: old ? R : null, dWear, noise: vnoise };
  // (small stones along the end of open ground get none: one after another, their drifts would run together into a strip)
  landScarps(cells); landDrifts(cells, standing.filter((s) => !(s.it.src?.startsWith('hem-') && (s.it.scale ?? 1) < 0.8)).map((s) => ({ sd: s.sd, r: s.r, tall: (s.k.height ?? 1) * (s.it.scale ?? 1), x: s.it.x, y: s.it.y })));
  if (country.length) troddenOut({ nx, ny, cell: CELL, worn: R, ridge }, (q, left) => { fpx[q * 4 + 3] = Math.round((1 - left) * 255); });
  const px = new Uint8Array(N * 4);
  for (let q = 0; q < N; q++) {
    px[q * 4] = Math.round(R[q] * 255); px[q * 4 + 1] = Math.round(Math.min(1, G[q]) * 255);
    px[q * 4 + 2] = Math.round(Math.min(1, B[q]) * 255); px[q * 4 + 3] = Math.round(Math.min(1, dHard[q] / 8) * 255);
  }
  // every plant standing on the lawn gets a hem of grass round its foot (marginGrass), so it grows out of the lawn
  const hems: Hem[] = [...standing, ...patches].filter((s) => s.k.grow && s.it.p !== 'setpiece.grass-long')
    .map((s) => ({ x: s.it.x, y: s.it.y, r: s.r, sd: s.sd, tall: Math.min(1, (s.k.height ?? 1) / 2) }));
  const dp = new Uint8Array(N * 4);
  for (let q = 0; q < N; q++) {
    dp[q * 4] = Math.round(soil[q] * 255); dp[q * 4 + 1] = Math.round(Math.min(1, dWater[q] / 8) * 255);
    // (on the lawn B is 1 - how much a tree overhangs it: the lawn never reads a foot distance, and "1" keeps a lawn cell
    // beside sand saying "far from a cliff" to the sand)
    dp[q * 4 + 2] = Math.round((turf[q] ? 1 - canopy[q] : Math.min(1, dFoot[q] / 4)) * 255); dp[q * 4 + 3] = Math.round(Math.min(1, quarry[q] ? dRut[q] / RUT.reach : arena[q] && dLawn ? dLawn[q] / 8 : basin[q] && dBasin ? dBasin[q] / 32 : patch[q]) * 255);
  }
  const dt = new THREE.DataTexture(dp, nx, ny, THREE.RGBAFormat, THREE.UnsignedByteType);
  dt.magFilter = dt.minFilter = THREE.LinearFilter; dt.generateMipmaps = false; dt.needsUpdate = true;
  GROUND_U.grDirt.value?.dispose(); GROUND_U.grDirt.value = dt;
  const bands = old ? 5 : 3, cols = old ? 2 : 1, all = new Uint8Array(N * 12 * cols), W4 = nx * 4;
  if (!old) { all.set(px, 0); all.set(dp, N * 4); all.set(fpx, N * 8); }
  else for (let j = 0; j < ny; j++) {
    [px, dp, fpx].forEach((b, k) => all.set(b.subarray(j * W4, (j + 1) * W4), (k * ny + j) * W4 * 2));
    for (let i = 0, q = j * nx, o = j * W4 * 2 + W4, d = (ny + j) * W4 * 2 + W4; i < nx; i++, q++, d += 4) { all[o++] = old.slopeX[q]; all[o++] = old.slopeY[q]; all[o++] = old.leaves[q]; all[o++] = old.moss[q]; all[d] = old.damp[q];
      if (marks) { const e = d + ny * W4 * 2; all[d + 1] = roadMid[q]; all[d + 2] = Math.round(marks.wet[q] * 255); all[d + 3] = Math.round(marks.ash[q] * 255); all[e] = Math.round(marks.straw[q] * 255); if (street) { all[e + 1] = street[q * 3]; all[e + 2] = street[q * 3 + 1]; all[e + 3] = street[q * 3 + 2]; } else all[e + 1] = all[e + 2] = 128; } }
  }
  GROUND_U.grBn.value = bands; GROUND_U.grFeet.value = old ? 1 : 0;
  const t = new THREE.DataTexture(all, nx * cols, ny * 3, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  GROUND_U.grMap.value?.dispose();
  GROUND_U.grMap.value = t; GROUND_U.grO.value.set(x0, y0); GROUND_U.grS.value.set(nx * CELL, ny * CELL); GROUND_U.grOn.value = 1;
  // cells along a wall or parapet (a building's, a retaining wall, a guarded edge): no lip grass leans over those
  const walled = new Uint8Array(N);
  for (const it of instances) {
    const e = it as GInst & { x2?: number; y2?: number };
    if (e.x2 === undefined || e.y2 === undefined || !/^(edge|sweep)\.(wall|parapet)/.test(it.p)) continue;
    const a = [it.x, it.y], b = [e.x2, e.y2], r = 0.75;
    const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - r - x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((Math.max(a[0], b[0]) + r - x0) / CELL));
    const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - r - y0) / CELL)), j1 = Math.min(ny - 1, Math.floor((Math.max(a[1], b[1]) + r - y0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++)
      if (segDist(x0 + (i + 0.5) * CELL, y0 + (j + 0.5) * CELL, a, b) < r) walled[j * nx + i] = 1;
  }
  // under a dug grave, whose floor is flat and lies on the ground
  const dug = new Uint8Array(N);
  for (const it of instances) {
    if (it.p !== 'dress.open-grave') continue;
    const r = it.rot ?? 0, c = Math.cos(r), n = Math.sin(r), i = Math.floor((it.x - x0) / CELL), j = Math.floor((it.y - y0) / CELL);
    for (let b = Math.max(0, j - 6); b <= Math.min(ny - 1, j + 6); b++) for (let a = Math.max(0, i - 6); a <= Math.min(nx - 1, i + 6); a++) {
      const x = x0 + (a + 0.5) * CELL - it.x, y = y0 + (b + 0.5) * CELL - it.y;
      if (Math.abs(x * c + y * n) < 2.3 && Math.abs(y * c - x * n) < 1.9) dug[b * nx + a] = 1;
    }
  }
  FIELDS = { settled: !!old, houses: built, dBuilt, stone, nx, ny, x0, y0, top, lawn, soft, R, G, B, dHard, dWear, hems, soil, dSoil, patch, canopy, walled, dug, under, coped, arena, dArena };
}
/** u: how far apart a wagon's two ruts lie, and how far from one the ground map measures (groundQuarry). */
export const RUT = { gauge: 2.5, reach: 2 };
/** u from a country road's middle to where its map ends. */
/** A wagon's two ruts along a road's middle line (u), `gauge` u apart, the line's corners rounded first. */
export function rutLines(pts: number[][], gauge: number): [number, number][][] {
  // (corners cut three times, Chaikin: a wagon can't turn on the spot)
  let P = pts;
  for (let n = 0; n < 3; n++) P = [P[0], ...P.slice(1).flatMap((b, i) => { const a = P[i], at = (t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; return [at(0.25), at(0.75)]; }), P[P.length - 1]];
  return [-1, 1].map((side) => P.map((p, i): [number, number] => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, o = (side * gauge) / 2;
    return [p[0] - ((b[1] - a[1]) / l) * o, p[1] + ((b[0] - a[0]) / l) * o];
  }));
}
/** The last ground map's per-cell fields (buildGround first), for tests. */
export function groundFields() { return FIELDS; }
/** What a foot comes down on. */
export type Underfoot = 'stone' | 'planks' | 'grass' | 'dirt' | 'leaves' | 'water' | 'snow';
/** Floors that aren't hard, by what they are to a foot (FIELDS.soft). */
const SOFT: Readonly<Record<string, number>> = { dirt: 1, earth: 1, sand: 1, arena: 1, quarry: 1, 'quarry-bench': 1, woods: 2, water: 3, deck: 4 };
/** What the ground is at scene point (x, z) by the last ground map: a path worn through a lawn or a wood is earth, a lawn
 * under trees fallen leaves, and where one stands `h` u high, over the floor (a flight of steps, a bridge), stone. */
export function underfootAt(x: number, z: number, h = -Infinity): Underfoot {
  const F = FIELDS;
  if (!F) return 'stone';
  const i = Math.floor((x - F.x0) / CELL), j = Math.floor((z - F.y0) / CELL), q = j * F.nx + i;
  if (i < 0 || j < 0 || i >= F.nx || j >= F.ny || F.top[q] === -Infinity || h > F.top[q] / 0.6 + 0.2) return 'stone';
  if (F.soft[q] === 3) return 'water';
  if (F.soft[q] === 4) return 'planks';
  if (F.soft[q] === 1) return 'dirt';
  if (F.stone && F.stone[q] > 0.5) return 'stone';
  if (!F.lawn[q] && !F.soft[q]) return 'stone';
  return F.dWear[q] < 0 || F.soil[q] > 0.5 ? 'dirt' : F.soft[q] === 2 || F.canopy[q] > 0.7 ? 'leaves' : 'grass';
}
/** A field's hilled ridges: the ground's own turned soil (groundEarthT), shaded by the mesh's vertex colours (crest light, furrow dark). */
export function soilMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, vertexColors: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, GROUND_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTpPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTpPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vTpPos;\n${groundGlsl()}`)
      .replace('#include <map_fragment>', 'grDx = dFdx(vTpPos.xz); grDy = dFdy(vTpPos.xz);\ndiffuseColor.rgb *= grEarthOn > 0.5 ? groundEarthT(grEarth, grEarthS, vTpPos.xz, 1.0, 0.1) : vec3(0.3, 0.22, 0.16);');
  };
  m.customProgramCacheKey = () => `soil-ridge-d-${groundKey()}`;
  return m;
}
/** How much of a field's soil (kit.json grow.soil, m) is turned earth, in u: inset so a headland of grass shows between neighbours. */
export const SOIL_INSET = 0.65;
export function soilSize(grow: { soil?: [number, number] } | undefined): [number, number] {
  const [w, d] = grow?.soil ?? [10, 6.5];
  return [w * UPM - 2 * SOIL_INSET, d * UPM - 2 * SOIL_INSET];
}

// ---------------------------------------------------------------------------------------------------------------
// the shader
// ---------------------------------------------------------------------------------------------------------------
/**
 * GLSL for natural ground: the uniforms, hex tiling, tufts, the wind, and lawnVary (the meadow's broad drift, as
 * before) and groundLawn (all of it together). A material using it gets GROUND_U in its uniforms.
 */
/** GLSL: how the grass at a world point (u) is pushed by whoever walks in it: xy away from them (0 to 1), z crushed flat. */
export const PUSH_GLSL = `
uniform vec4 grPush[8];
vec3 grPushAt(vec2 p) {
  vec3 o = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    vec4 b = grPush[i];
    if (b.w <= 0.0) continue;
    vec2 v = p - b.xy; float d = length(v);
    o.xy += (d > 0.001 ? v / d : vec2(0.0)) * (1.0 - smoothstep(b.z * 0.5, b.z * 2.4, d)) * b.w;
    o.z = max(o.z, (1.0 - smoothstep(b.z * 0.4, b.z * 1.5, d)) * b.w);
  }
  float l = length(o.xy); if (l > 1.0) o.xy /= l;
  return o;
}
`;
/** GLSL: how a tuft of open country's grass is shaded, standing or painted: g the sheet's grey, v 0 at its foot to 1 at its tips. */
const TUFT_GLSL = `float tfK(float g, float v) { return mix(0.82, 1.42, g) * mix(0.62, 1.12, smoothstep(0.0, 0.75, v)); }
`;
const GROUND_GLSL = `
${PUSH_GLSL}
uniform float grLush, grBent, grOn, grTime, grWind, grSheen, grTuftWind, grTuftOn, grEarthS, grEarthOn, grBloomOn, grSoilS, grSoilOn; uniform sampler2D grMap, grTuft, grEarth, grBloom, grSoil; uniform vec2 grO, grS; uniform vec3 grFlwPal[8]; uniform vec3 grLawnMean; uniform vec4 grDrain[4]; uniform float grBsJ[56];
// for the ground cache (ground-cache.ts): the sheen's strength here, and the stamped tufts' factor, set by groundLawn
float grSheenK = 0.0, grTuftK = 1.0;
// the ground point's screen derivatives (u per pixel), set by the host shader at its top, outside any branch: Direct3D
// (ANGLE) can't skip a branch that takes derivatives inside it, so nothing below derives (textureGrad / textureLod only)
// why: code/2026-12-03-ground-cache
vec2 grDx = vec2(0.0), grDy = vec2(0.0);
// grMap's bands at p: 0 the map, 1 the dirt map (filtered and clamped to the band's edge, as when each had a texture of
// its own), and the flowers' spill (nearest)
vec4 grBand(vec2 p, float b) {
  float w = grBn > 3.5 ? 2.0 : 1.0, k = step(2.5, b);
  vec2 n = vec2(textureSize(grMap, 0)) / vec2(w, 3.0), t = clamp((p - grO) / grS * n, vec2(0.5), n - 0.5);
  return textureLod(grMap, vec2((t.x + k * n.x) / (w * n.x), (t.y + (b - 3.0 * k) * n.y) / (3.0 * n.y)), 0.0);
}
// a settled land's band (settled.ts): xy its slope along x and z, z its leaves, w its moss; nothing on any other
vec4 grSettledAt(vec2 p) { if (grOn < 0.5 || grBn < 3.5) return vec4(0.0); vec4 v = grBand(p, 3.0); return vec4((v.xy - 0.502) * 1.25, v.zw); }
vec4 grSpillAt(vec2 p) {
  ivec2 n = textureSize(grMap, 0) / ivec2(grBn > 3.5 ? 2 : 1, 3), c = clamp(ivec2(floor((p - grO) / grS * vec2(n))), ivec2(0), n - 1);
  return texelFetch(grMap, c + ivec2(0, 2 * n.y), 0);
}
float lwH(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
vec2 lwH2(vec2 q) { return fract(sin(vec2(dot(q, vec2(127.1, 311.7)), dot(q, vec2(269.5, 183.3)))) * 43758.5453); }
float lwN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(lwH(i), lwH(i + vec2(1.0, 0.0)), f.x), mix(lwH(i + vec2(0.0, 1.0)), lwH(i + vec2(1.0, 1.0)), f.x), f.y); }
// The meadow's broad change over the ground: a little less saturated, drifting between straw-warm and cool
// blue-green over about 20 u, with lusher darker patches and a soft mottle, so a large lawn never reads as one colour.
vec3 lawnVary(vec3 c, vec2 p) {
  float big = lwN(p * 0.045) * 0.6 + lwN(p * 0.11 + 7.3) * 0.4, mid = lwN(p * 0.17 + 3.1) * 0.7 + lwN(p * 0.5 + 9.0) * 0.3;
  c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 0.9);
  // (a lush mood keeps the warm end near green and the dark patches faint: the leaf shade makes the lawn's darks)
  c *= mix(vec3(0.86, 0.94, 0.7), mix(vec3(1.28, 1.08, 0.66), vec3(1.08, 1.06, 0.7), grLush), smoothstep(0.28, 0.78, big));
  c *= mix(vec3(1.0), vec3(0.8, 0.9, 0.68), smoothstep(0.48, 0.8, mid) * (1.0 - 0.6 * grLush));
  return c * (0.95 + 0.3 * lwN(p * 0.8 + 1.7));
}
// hex tiling (Mikkelsen 2022, simplified): three samples at random offsets on a triangle lattice, blended by sharpened
// weights, so a tile's repeat never shows as a grid. Gradients from the unbroken uv, so the mips don't seam.
vec3 grHex(sampler2D t, vec2 uv, vec2 gx, vec2 gy) {
  vec2 s = uv * 2.2;
  vec2 sk = vec2(s.x - 0.57735027 * s.y, 1.15470054 * s.y);
  vec2 b = floor(sk), f = fract(sk); float z = 1.0 - f.x - f.y;
  vec2 v1, v2, v3; vec3 w;
  if (z > 0.0) { w = vec3(z, f.y, f.x); v1 = b; v2 = b + vec2(0.0, 1.0); v3 = b + vec2(1.0, 0.0); }
  else { w = vec3(-z, 1.0 - f.y, 1.0 - f.x); v1 = b + vec2(1.0); v2 = b + vec2(1.0, 0.0); v3 = b + vec2(0.0, 1.0); }
  vec3 c1 = textureGrad(t, uv + lwH2(v1), gx, gy).rgb, c2 = textureGrad(t, uv + lwH2(v2), gx, gy).rgb, c3 = textureGrad(t, uv + lwH2(v3), gx, gy).rgb;
  w = pow(w, vec3(4.0)); w /= (w.x + w.y + w.z);
  return c1 * w.x + c2 * w.y + c3 * w.z;
}
// tufts: a cellular field, each cell one clump painted as the concept paints them from this camera: a fan wider than
// it is deep, light along its far (upper) side where the blades catch the sky, a dark crescent under its near side,
// dark gaps between clumps. x: light (0 gap or crescent to 1 lit top), y: the clump's own random value.
// (+z is toward the camera, the screen's down.)
vec2 grTufts(vec2 p) {
  vec2 i = floor(p), f = fract(p); float d1 = 8.0, id = 0.0; vec2 best = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), r = g + lwH2(i + g) * 0.8 + 0.1 - f;
    float d = dot(r * vec2(0.8, 1.3), r * vec2(0.8, 1.3));
    if (d < d1) { d1 = d; best = r; id = lwH(i + g + 3.1); }
  }
  vec2 pos = -best;                                  // this point from the clump's middle
  float e = length(pos * vec2(0.8, 1.3));
  float body = 1.0 - smoothstep(0.3, 0.62, e);
  float top = smoothstep(0.3, -0.35, pos.y);
  float cres = smoothstep(0.05, 0.4, pos.y) * smoothstep(0.75, 0.4, e);
  float lit = mix(0.32, 0.5 + 0.5 * top, body) - 0.35 * cres;
  return vec2(clamp(lit, 0.0, 1.0), id);
}
// the foliage's wind (foliage.ts): one heading, gusts drifting downwind; 0 calm to 1 in a gust
float grGust(vec2 p, float t) {
  vec2 W = vec2(0.93, 0.37); float al = dot(p, W), ac = dot(p, vec2(-W.y, W.x));
  float e = 0.42 + 0.3 * sin(al * 0.21 - t * 0.83 + 1.4 * sin(ac * 0.13 + t * 0.11)) + 0.26 * sin(al * 0.078 - t * 0.31 + ac * 0.05 + 1.7)
          + 0.14 * sin(al * 0.47 - t * 1.57 + ac * 0.29);
  e = clamp(e, 0.0, 1.0); return e * e;
}
// Painted tufts stamped over the ground (texture bombing): a jittered grid of cell u; in each cell, with chance dens,
// one sprite from the sheet's rows row0..row0+rows-1, size u across (and 1/0.72 deeper on the ground, as the game's
// 46-degree camera foreshortens it), flipped at random. Cells are visited far to near, so a nearer tuft is painted over
// a farther one. Returns (grey value, coverage).
vec2 grBomb(vec2 p, float cell, float row0, float rows, float size, float dens, float seed, vec3 pu) {
  vec2 i = floor(p / cell), gx = grDx, gy = grDy;
  vec2 acc = vec2(0.5, 0.0);
  if (dens <= 0.0) return acc;
  for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
    vec2 c = i + vec2(float(dx), float(dy));
    float h3 = lwH(c + seed + 9.1);
    if (h3 > dens) continue;
    vec2 h = lwH2(c + seed);
    float sc = size * (0.75 + 0.5 * lwH(c + seed + 4.4));
    vec2 d = (p - (c + 0.15 + 0.7 * h) * cell) / sc;
    float fl = h.x > 0.5 ? 1.0 : -1.0;
    // the wind: the tuft leans downwind (+x on screen) with the gust at its foot, more toward its tips, and flutters a little
    vec2 foot = (c + 0.15 + 0.7 * h) * cell;
    float tip = max(0.1 - d.y * 0.72 - 0.1, 0.0);
    d.x -= grWind * grTuftWind * (0.22 * grGust(foot, grTime) + 0.03 * sin(grTime * 3.1 + h.y * 40.0)) * tip * tip;
    // someone walking through: the blades lean away from them and lie flatter (shorter on screen) the nearer they are
    d.x -= pu.x * 0.45 * tip * tip;
    vec2 uv = vec2(0.5 + d.x * fl, 0.1 + (-d.y * 0.72) / max(0.35, 1.0 - 0.6 * pu.z + 0.25 * pu.y));   // its foot at the cell's point, the blades rising over the ground behind it
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) continue;
    float row = row0 + floor(lwH(c + seed + 2.7) * rows), col = floor(lwH(c + seed + 6.3) * 4.0);
    vec2 cuv = (vec2(col, 3.0 - row) + clamp(uv, 0.01, 0.99)) / 4.0;
    vec4 tx = textureGrad(grTuft, cuv, gx * fl / sc / 4.0, gy / sc / 4.0 * 0.72);
    acc = vec2(mix(acc.x, tx.r, tx.a), acc.y + tx.a * (1.0 - acc.y));
  }
  return acc;
}
// Open country's grass (grOpen): one rule for the tufts that stand (marginGrass) and those painted on the ground, so
// no line shows where one ends. why: code/2026-12-26-one-grass-standing-and-painted
${TUFT_GLSL}// how tall the grass stands at p, 0 cropped to 1 rank: tallAt below is the same sum (a hash without sin, so the two agree all but everywhere)
float tfH(vec2 q) { vec3 a = fract(vec3(q.xyx) * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float tfN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(tfH(i), tfH(i + vec2(1.0, 0.0)), f.x), mix(tfH(i + vec2(0.0, 1.0)), tfH(i + vec2(1.0, 1.0)), f.x), f.y); }
float tfTall(vec2 p) { return smoothstep(0.38, 0.72, tfN(p * 0.16 + 31.0) * 0.7 + tfN(p * 0.43 + 11.0) * 0.3); }
// the standing tufts as the camera sees them, laid flat: far to near, a nearer one over a farther. x the shade, y covered
vec2 grFans(vec2 p, float dens, vec3 pu) {
  const float C = 0.44; vec2 i = floor(p / C), acc = vec2(0.55, 0.0);
  if (dens <= 0.0) return acc;
  for (int dy = 0; dy <= 3; dy++) for (int dx = -2; dx <= 2; dx++) {
    vec2 c = i + vec2(float(dx), float(dy)); if (lwH(c + 9.1) > dens) continue;
    vec2 foot = (c + 0.1 + 0.8 * lwH2(c + 1.0)) * C; float tl = tfTall(foot);
    float w = mix(0.5, 0.85, tl) * (0.8 + 0.4 * lwH(c + 4.4)), h = w * (0.7 + 0.3 * lwH(c + 5.9));
    vec2 d = p - foot; float v = -d.y * 0.72 / h; if (v < 0.0 || v > 1.0) continue;   // (a card leans back with the camera, so on the ground it reaches its height over sin 46 degrees)
    d.x -= pu.x * 0.45 * v * v * h;   // (parted round a walker)
    float u = d.x / w + 0.5; if (u < 0.0 || u > 1.0) continue; if (lwH(c + 2.2) > 0.5) u = 1.0 - u;
    float row = lwH(c + 2.7) < 0.35 + 0.4 * tl ? 2.0 : floor(lwH(c + 7.7) * 2.0), col = floor(lwH(c + 6.3) * 4.0);
    vec4 tx = textureGrad(grTuft, (vec2(col, 3.0 - row) + clamp(vec2(u, 0.1 + v * 0.85), 0.01, 0.99)) / 4.0, vec2(grDx.x / w, -grDx.y * 0.6 / h) / 4.0, vec2(grDy.x / w, -grDy.y * 0.6 / h) / 4.0);
    float a = smoothstep(0.35, 0.6, tx.a);
    acc = vec2(mix(acc.x, tfK(tx.r, v) * mix(0.93, 1.07, lwH(c + 3.6)), a), max(acc.y, a));
  }
  return acc;
}
// ---- bare ground (docs/explorations/2026-11-29-dirt.md) ----
// The dirt map (grMap's band 1) at p: R worked soil, G distance to water (u / 8), B to the foot of a wall (u / 4), A bare patches.
vec4 grDirtAt(vec2 p) { return grOn > 0.5 ? grBand(p, 1.0) : vec4(0.0, 1.0, 1.0, 0.0); }
// Stones and clods lying on bare ground: a jittered grid of cell u, one in a cell with chance dens, about size u across,
// each a low dome lit by the kit's sun (from the left and the camera's side, -x +z) with its shadow falling away
// from it (+x -z, right and up the screen). This is the boot-sized scale of relief that makes earth read as ground,
// not a coloured plane. Returns (shade on the ground round it, coverage, light across the stone).
vec3 grStones(vec2 p, float cell, float dens, float size, float seed, float shade) {
  vec2 i = floor(p / cell); vec3 acc = vec3(1.0, 0.0, 0.0);
  if (dens <= 0.0) return acc;
  vec2 L = normalize(vec2(-0.8, 0.6));
  for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
    vec2 c = i + vec2(float(dx), float(dy));
    if (lwH(c + seed) > dens) continue;
    vec2 h = lwH2(c + seed + 1.7);
    vec2 ctr = (c + 0.2 + 0.6 * h) * cell;
    float r = size * (0.55 + 0.9 * lwH(c + seed + 3.3)), an = lwH(c + seed + 5.1) * 6.2832;
    mat2 R = mat2(cos(an), -sin(an), sin(an), cos(an));
    vec2 d = (R * (p - ctr)) / (r * vec2(1.0, 0.7));
    float e = length(d) * (1.0 + 0.14 * sin(atan(d.y, d.x) * 3.0 + h.x * 6.0));
    float body = 1.0 - smoothstep(0.8, 1.0, e);
    vec2 ds = (R * (p - ctr + L * r * 0.55)) / (r * vec2(1.0, 0.7));
    float sh = (1.0 - smoothstep(0.6, 1.2, length(ds))) * (1.0 - body);
    float lit = clamp(0.75 + 0.55 * dot((p - ctr) / r, L), 0.3, 1.3);
    acc.x = min(acc.x, 1.0 - shade * sh);
    if (body > acc.y) { acc.y = body; acc.z = lit; }
  }
  return acc;
}
${LAND_TILES_GLSL}
${WOOD_TILE_GLSL}// the plain open country, whose grass stands and is painted by one rule (a land of its own has its ground painted)
bool grOpen() { return grCountry > 0.5 && grLand < 0.5; }
// Bare earth at p from its tile t (tile u across; a land's own bare ground where it has one): soil 0 for packed, trodden earth, 1 for a field's turned soil;
// damp 0 to 1 darkens and enriches it. Broad swells of value over a few metres, pebbles and grit (clods on soil) at
// boot scale, the tile's fine grain under them: three scales, as the Codex targets paint it.
vec3 groundEarthT(sampler2D t, float tile, vec2 p, float soil, float damp) {
  vec3 e = grWood > 0.5 ? woodT(2.0, p, tile).rgb : grLand > 0.5 ? landT(grLand < 1.5 ? 2.0 : 0.0, p, 4.5) : grHex(t, p / tile, grDx / tile, grDy / tile);
  e = mix(vec3(dot(e, vec3(0.3, 0.59, 0.11))), e, 0.72) * vec3(1.1, 0.98, 0.78);     // packed earth: a trodden mid brown, a little darker than the grass, not orange
  float sw = lwN(p * 0.17 + 3.0) * 0.6 + lwN(p * 0.47 + 8.0) * 0.4;
  if (grBn > 3.5) sw = mix(0.5, sw, 0.3);                                             // (a settled land has its own dips)
  e *= 0.86 + 0.28 * sw;                                                              // the ground's swells and dips
  // turned soil: the painted tile browned toward a medium chocolate (it is painted redder and darker), its clods
  // calmed by a third toward its own mean
#ifdef GR_NO_SOIL
  vec3 so = e * vec3(0.5, 0.4, 0.33);   // (a shader near its texture-unit limit, the paving's: no soil tile, so no sampler)
#else
  vec3 so = grSoilOn > 0.5 ? grHex(grSoil, p / grSoilS, grDx / grSoilS, grDy / grSoilS) : e * vec3(0.5, 0.4, 0.33);
  if (grSoilOn > 0.5) so = mix(textureLod(grSoil, vec2(0.5), 12.0).rgb, so, 0.6);
#endif
  so = mix(vec3(dot(so, vec3(0.3, 0.59, 0.11))), so, 0.5) * vec3(1.0, 0.88, 0.68) * 1.88;
  e = mix(e, so, soil);
  float wet = clamp(damp + (0.4 - sw) * 0.4, 0.0, 1.0);
  e = mix(e, e * vec3(0.8, 0.73, 0.58), wet * (0.45 - 0.15 * soil));                 // damper, darker, richer in the dips
  vec3 s1 = grStones(p, 0.8, mix(0.14, 0.06, soil), 0.1, 3.0, 0.28);                        // a few small stones (fewer on turned soil)
  vec3 s2 = grStones(p, 0.22, mix(0.5, 0.3, soil), mix(0.045, 0.06, soil), 11.0, 0.28);                    // grit, or clods on soil (its tile has its own)
  e *= s1.x * mix(1.0, s2.x, 0.7);
  // pebbles: the earth's own colour, paler and a little greyer (pale grey dots read as confetti from the camera)
  vec3 peb = mix(mix(vec3(dot(e, vec3(0.3, 0.59, 0.11))), e, 0.7) * (1.18 + 0.2 * lwH(floor(p / 0.8) + 2.0)), e * 1.12, soil);
  e = mix(e, peb * s1.z, s1.y);
  e = mix(e, e * mix(1.0, s2.z * 1.12, 0.6), s2.y);
  return e;
}
// Sand at p from its tile: wind ripples on the dry sand, a dark wet band at the waterline with a drift line of weed
// above it, damp sand and banked pebbles at the foot of cliffs and walls. grWetOut: how wet (the material's gloss).
float grWetOut = 0.0;
vec3 groundSand(sampler2D t, float tile, vec2 p) {
  vec3 c = grHex(t, p / tile, grDx / tile, grDy / tile);
  vec4 dt = grDirtAt(p);
  float dW = dt.g * 8.0, dF = dt.b * 4.0;
  c *= 0.9 + 0.2 * (lwN(p * 0.18 + 2.0) * 0.6 + lwN(p * 0.5) * 0.4);
  vec2 W = vec2(0.93, 0.37); float al = dot(p, W) * 1.0 + 1.6 * lwN(p * 0.35) + 0.5 * lwN(p * 1.3);
  float wl = dW + (lwN(p * 0.55 + 4.0) - 0.5) * 1.1 + (lwN(p * 2.1) - 0.5) * 0.35;   // the waterline's wander
  // (the water's own foam covers its first half-u or so: the wet band reaches well past it)
  float wet = 1.0 - smoothstep(1.4, 3.3, wl), dry = smoothstep(3.0, 4.4, wl);
  c *= 1.0 + 0.05 * sin(al * 7.0) * dry * smoothstep(0.35, 0.75, lwN(p * 0.4 + 9.0));   // wind ripples, in drifts, not everywhere
  c = mix(c, c * vec3(0.58, 0.47, 0.35), wet);                                        // wet sand: a warm brown band
  c *= mix(1.0, 0.88 + 0.24 * lwN(p * 3.3 + 2.0), wet);                              // mottled, not a smooth gradient
  grWetOut = wet;
  // the drift line: weed, sticks and shells left by the last high water, in broken thin strands above the wet band
  float strand = smoothstep(0.42, 0.56, lwN(p * 1.1 + 61.0)) * smoothstep(0.45, 0.62, lwN(p * 6.0 + 3.0));   // short broken bits, not a line
  float drift = (1.0 - smoothstep(0.03, 0.18, abs(wl - 3.6 - 0.5 * (lwN(p * 0.4) - 0.5)))) * strand;
  c = mix(c, vec3(0.17, 0.16, 0.08), drift * 0.7);
  // at the foot of cliffs and walls: damp shaded sand, pebbles and scree banked against the rock
  float foot = (1.0 - smoothstep(0.3, 1.8, dF + (lwN(p * 0.9) - 0.5) * 0.9)) * smoothstep(0.9, 1.7, dW);   // (B at the water's edge is the water's own)
  c = mix(c, c * vec3(0.78, 0.73, 0.66), foot * 0.8);
  vec3 st = grStones(p, 0.42, 0.04 + 0.7 * foot + 0.25 * drift, 0.1 + 0.05 * foot, 5.0, 0.35);
  c *= st.x;
  c = mix(c, vec3(0.6, 0.55, 0.5) * (0.8 + 0.4 * lwH(floor(p / 0.42) + 5.0)) * st.z, st.y);
  return c;
}
// A dry basin (floor mat "basin": drawn from the paving's tile c, so its joints stay sharp), in the
// academy's stone family: the tile toned toward the roads' and walls' buff, each flag its own tone, now and then one
// cracked or sunken. The water that stood in it left its marks, broad enough to carry at the game's camera: a wide
// stain darkening and cooling toward the drain (its deepest point, grDrain), blotched and streaked inward; soft tide
// bands 0.3 to 0.6 u wide at a few depths from the rim, broken, each with a pale crust above it; a damp, mossy band
// along the rim's foot, wider on the shaded south side; over most of it the mud the water left, rippled where it is
// wet, cracked into plates where it has dried, the stone showing only in patches, so it reads as emptied, not laid; and
// the drain itself, an iron grate in a dressed stone collar. The dirt map's A is the distance from the rim / 32; tile:
// the tile's size (u), whose 7 courses each flag is found in. (why: code/2026-12-17-dry-basin)
vec3 groundBasin(vec3 c, sampler2D t, float tile, vec2 p) {
  float d = grDirtAt(p).a * 32.0;
  vec4 dr = vec4(0.0); float D = 1e4;
  for (int i = 0; i < 4; i++) if (grDrain[i].w > 0.0) { float e = length(p - grDrain[i].xy); if (e < D) { D = e; dr = grDrain[i]; } }
  float depth = max(dr.z, 1.0), f = clamp(d / depth, 0.0, 1.0);   // 0 at the rim, 1 at the drain
  vec3 cm = textureLod(t, vec2(0.5), 12.0).rgb;
  float lm = dot(cm, vec3(0.3, 0.59, 0.11));
  float joint = smoothstep(0.03, 0.12, lm - dot(c, vec3(0.3, 0.59, 0.11)));   // the tile's darker-than-mean lines
  // the flag this point is on: its course, and the joints either side of it in that course (grBsJ)
  vec2 uv = p / tile; float row = floor(uv.y * 7.0), fy = fract(uv.y * 7.0), u = fract(uv.x);
  int cr = int(mod(row, 7.0)), n = 0, k = 0;
  for (int i = 0; i < 8; i++) { float j = grBsJ[cr * 8 + i]; if (j < 1.5) { n++; if (j <= u) k = n; } }
  float first = n > 0 ? grBsJ[cr * 8] : 0.0, last = n > 0 ? grBsJ[cr * 8 + max(n - 1, 0)] : 1.0;
  float left = k > 0 ? grBsJ[cr * 8 + k - 1] : last - 1.0, right = k < n ? grBsJ[cr * 8 + k] : first + 1.0;
  // (the flag that runs over the picture's edge is one flag: its right part belongs with the next tile's left)
  vec2 sid = vec2((floor(uv.x) + (k == 0 ? -1.0 : 0.0)) * 9.0 + float(k == 0 ? n : k), row);
  float fx = (u - left) / max(right - left, 0.01);   // 0 to 1 along the flag
  float h1 = lwH(sid + 71.0), h2 = lwH(sid + 73.0), h3 = lwH(sid + 79.0);
  // toward the academy's stone: the roads' and walls' buff rather than the tile's orange cream, a shade lighter than the roads
  c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))) * cm / max(lm, 0.01), c, 0.55);   // (the tile's own orange and pink flags calmed)
  c *= mix(vec3(1.0), vec3(0.37, 0.28, 0.18) / max(cm, vec3(0.01)), 0.92);
  c *= (0.86 + 0.26 * h1) * mix(vec3(1.0), vec3(1.04, 0.99, 0.93), h3 - 0.5);   // each flag its own tone
  if (h2 < 0.06) {   // sunken: lower, darker, damp, its far (north) edge in a lip of shadow
    c *= vec3(0.78, 0.79, 0.76) * (1.0 - 0.35 * (1.0 - smoothstep(0.08, 0.22, 1.0 - fy)));
  } else if (h2 < 0.1) {   // cracked: a jagged line across it
    float y0 = mix(0.15, 0.85, lwH(sid + 83.0)), y1 = mix(0.15, 0.85, lwH(sid + 89.0));
    float cy = mix(y0, y1, fx) + (lwN(vec2(fx * 9.0, row)) - 0.5) * 0.12;
    c *= 1.0 - 0.4 * (1.0 - smoothstep(0.012, 0.035, abs(fy - cy) * tile / 7.0));
  }
  // the stain toward the drain: about the drain itself as much as the rim's shape, blotched, streaked inward
  vec2 to = p - dr.xy;
  float g = clamp(1.0 - D / (depth * 1.15), 0.0, 1.0);
  float w = mix(f, g, 0.65) + (lwN(p * 0.07 + 5.0) - 0.5) * 0.45 + (lwN(p * 0.21 + 9.0) - 0.5) * 0.2;
  float streak = lwN(vec2(atan(to.y, to.x) * 6.0, D * 0.08) + 13.0);
  float blot = 0.45 + 0.75 * smoothstep(0.3, 0.7, lwN(p * 0.11 + 19.0));   // in patches a few u across, so it reads at game camera
  float wet = 1.0 - smoothstep(1.5, 6.0, D + (lwN(p * 0.3 + 7.0) - 0.5) * 3.0);   // darkest round the drain itself
  float stain = clamp(smoothstep(-0.05, 0.75, w) * (0.55 + 0.75 * streak) * blot + wet * 0.6, 0.0, 1.0);
  c *= mix(vec3(1.0), vec3(0.46, 0.5, 0.54), stain);   // (cooler: the stone greys where water stood longest)
  // tide bands: soft, 0.3 to 0.6 u wide, broken, never a closed loop; a pale crust above each
  for (int i = 0; i < 3; i++) {
    float fi = float(i), x = d - (2.4 + fi * 3.0 + (lwN(p * 0.25 + fi * 7.0) - 0.5) * 1.2);
    float wd = 0.3 + 0.3 * lwN(p * 0.4 + fi * 5.0);
    float brk = smoothstep(0.52, 0.66, lwN(p * 0.13 + fi * 11.0 + 3.0)) * smoothstep(0.35, 0.5, lwN(p * 0.5 + fi * 3.0));
    float band = (1.0 - smoothstep(0.25 * wd, 0.5 * wd, abs(x))) * brk, crust = (1.0 - smoothstep(0.05, 0.2, abs(x + 0.5 * wd + 0.15))) * brk;
    c *= mix(vec3(1.0), vec3(0.74, 0.76, 0.76), band * (1.0 - 0.2 * fi));
    c *= 1.0 + 0.12 * crust;
  }
  // damp along the rim's foot, wider on the shaded south side (+y), with moss in it
  float sw = (lwN(p * 0.55 + 41.0) - 0.5) * 1.2 + (lwN(p * 2.3) - 0.5) * 0.35;
  float south = smoothstep(0.1, 0.6, to.y / depth);
  float damp = 1.0 - smoothstep(1.6 + 2.6 * south, 2.8 + 3.6 * south, d + sw * 0.8);
  c *= mix(vec3(1.0), vec3(0.58, 0.62, 0.56), damp * 0.95);
  // moss in the joints, in patches: in the damp, toward the drain, a little anywhere
  float mz = max(damp, smoothstep(0.6, 0.95, f)) * smoothstep(0.3, 0.6, lwN(p * 0.45 + 31.0));
  mz = max(mz, 0.3 * smoothstep(0.55, 0.75, lwN(p * 0.28 + 3.0)));
  vec3 moss = vec3(0.1, 0.13, 0.035) * (0.8 + 0.5 * lwN(p * 3.1));
  c = mix(c, moss, joint * mz * 0.9);
  c = mix(c, mix(c, moss, 0.55), mz * (0.25 + 0.3 * damp) * smoothstep(0.45, 0.7, lwN(p * 1.3 + 17.0)));   // a thin film over the stones
  // the mud the water left: over most of the floor, the paving showing only in patches, worn thin at their edges so
  // the joints and flags come through first. Dry and brown by the rim, wet and near black about the drain
  float lie = lwN(p * 0.13 + 27.0) * 0.6 + lwN(p * 0.37 + 5.0) * 0.28 + lwN(p * 1.6 + 15.0) * 0.12;   // where it lies thick
  float bare = smoothstep(0.65, 0.75, lie - 0.12 * joint) * smoothstep(1.2, 3.0, d) * smoothstep(2.0, 4.5, D);
  float ooze = clamp(0.25 * f + 0.6 * wet + 1.1 * (lwN(p * 0.17 + 51.0) - 0.42) + 0.35 * damp, 0.0, 1.0), sodden = smoothstep(0.1, 0.6, ooze);
  vec3 mud = mix(vec3(0.098, 0.07, 0.062), vec3(0.036, 0.029, 0.03), sodden);
  mud *= 0.72 + 0.32 * lwN(p * 0.9 + 3.0) + 0.24 * lwN(p * 3.7) + 0.12 * lwN(p * 11.0);
  // the ripples it settled in: contours of a slow noise, so they curl and close like a drying pool's, in patches
  vec2 rq = p * 0.12 + 0.35 * vec2(lwN(p * 0.27 + 8.0), lwN(p * 0.27 + 44.0));
  float rs = abs(fract(d * 0.22 + 7.0 * lwN(rq + 33.0) + 0.25 * lwN(p * 1.1)) - 0.5) * 2.0;
  mud *= 1.0 + (0.42 * smoothstep(0.6, 0.95, rs) - 0.36 * (1.0 - smoothstep(0.08, 0.4, rs))) * smoothstep(0.35, 0.6, lwN(p * 0.19 + 71.0));
  // where it has dried it is cracked into plates (the gap between the two nearest of points strewn a unit apart)
  float dried = (1.0 - smoothstep(0.0, 0.25, ooze)) * smoothstep(0.4, 0.55, lwN(p * 0.23 + 91.0));
  if (dried > 0.01) {
    vec2 q = p * 0.95 + 0.3 * vec2(lwN(p * 1.7), lwN(p * 1.7 + 19.0)), qi = floor(q); float n1 = 9.0, n2 = 9.0, id = 0.0;
    for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) {
      vec2 k = qi + vec2(a, b); float e = length(k + 0.15 + 0.7 * vec2(lwH(k + 5.0), lwH(k + 9.0)) - q);
      if (e < n1) { n2 = n1; n1 = e; id = lwH(k + 13.0); } else if (e < n2) n2 = e;
    }
    float gap = 1.0 - smoothstep(0.03, 0.1, n2 - n1);
    mud *= mix(1.0, (0.95 + 0.3 * id) * (1.0 - 0.6 * gap), dried);
  }
  c = mix(mix(c * vec3(0.36, 0.37, 0.42), mud, 0.3), mud, 1.0 - bare);   // (what shows is stained too, never the plaza's clean stone)
  c *= 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.9, d));     // the shade where it meets the steps
  // the drain: a dressed stone collar, an iron grate with its slots dark between the bars
  if (dr.w > 0.0 && D < 1.25) {
    float collar = smoothstep(0.6, 0.64, D) * (1.0 - smoothstep(1.0, 1.05, D));
    c = mix(c, vec3(0.16, 0.13, 0.105) * (0.75 + 0.5 * lwN(p * 2.1)) * (0.92 + 0.12 * lwN(p * 5.0)) * (1.0 - 0.3 * stain), collar);
    c *= 1.0 - 0.45 * (smoothstep(0.97, 1.01, D) * (1.0 - smoothstep(1.03, 1.08, D)) + smoothstep(0.6, 0.62, D) * (1.0 - smoothstep(0.62, 0.65, D)));
    if (D < 0.62) {
      float u = abs(fract(to.x / 0.2) - 0.5);
      float bar = max(max(1.0 - smoothstep(0.27, 0.32, u), smoothstep(0.5, 0.53, D)), 1.0 - smoothstep(0.035, 0.05, abs(to.y)));
      vec3 iron = mix(vec3(0.075, 0.07, 0.065), vec3(0.17, 0.085, 0.035), smoothstep(0.45, 0.75, lwN(p * 7.0 + 2.0)));
      iron *= 0.8 + 0.5 * (1.0 - u * 2.0) * (1.0 - smoothstep(0.5, 0.53, D)) + 0.2 * smoothstep(0.5, 0.53, D);   // the bars rounded, the frame flat
      c = mix(vec3(0.02, 0.018, 0.016), iron, bar);
    }
  }
  return c;
}
// A fight ground (floor mat "arena", the sand's tile t): what the walker reads as a cleared yard, not a beach, and what a
// fight reads cleanly on. The middle is calm: the tile's grain under two soft scales of tone (damper and drier swells
// over 12 to 25 u, a ~4 u mottle), the leaf shade drifting over it as over paving (view3d.ts), and lanes worn in from each way onto it
// (the map's R, from kit-ground.ts arenaLanes). Only within a margin band of the lawn (the dirt map's A: distance to the
// lawn / 8) does the meadow creep in, in wandering fingers and loose tufts, with field stones among them; at the foot
// of walls the sand's own damp, pebbled foot. (why: code/2026-12-17-fight-grounds)
vec3 groundArena(sampler2D t, float tile, vec2 p) {
  vec3 c = grHex(t, p / tile, grDx / tile, grDy / tile);
  // packed, not windblown: the tile's painted ripples calmed most of the way toward its own mean, a touch less saturated
  vec3 cm = textureLod(t, vec2(0.5), 12.0).rgb;
  c = mix(cm, c, 0.4);
  c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 0.88);
  // broad drift over 12 to 25 u: damp, darker, cooler stretches and sun-bleached paler ones, about 10% apart, soft-edged
  float big = smoothstep(0.25, 0.75, lwN(p * 0.045 + 11.0) * 0.6 + lwN(p * 0.08 + 23.0) * 0.4);
  float mid = lwN(p * 0.25 + 3.0) * 0.65 + lwN(p * 0.61 + 7.0) * 0.35;
  c *= mix(vec3(0.92, 0.915, 0.93), vec3(1.035, 1.025, 0.99), big);
  c *= 0.97 + 0.06 * mid;                                                       // a ~4 u mottle (low contrast: the fight reads on it)
  vec4 dt = grDirtAt(p), s = grOn > 0.5 ? grBand(p, 0.0) : vec4(0.0);
  float dL = dt.a * 8.0, dF = dt.b * 4.0;
  // lanes in from each way: packed, a little darker and smoother
  float lane = smoothstep(0.1, 0.6, s.r + (lwN(p * 0.8 + 5.0) - 0.5) * 0.25);
  c *= mix(1.0, 0.89, lane) * mix(vec3(1.0), vec3(1.0, 0.98, 0.95), lane);
  // the margin band: the lawn's edge wanders in fingers 0 to ~3 u deep, with islands of grass and loose tufts past it
  float wander = (lwN(p * 0.21 + 17.0) - 0.5) * 3.2 + (lwN(p * 0.73 + 2.0) - 0.5) * 1.3 + (lwN(p * 2.6) - 0.5) * 0.6 + (lwN(p * 6.3 + 9.0) - 0.5) * 0.3;
  float edge = 1.0 - smoothstep(0.0, 0.7, dL - 1.2 + wander);
  float isl = smoothstep(0.62, 0.74, lwN(p * 1.6 + 29.0)) * (1.0 - smoothstep(2.0, 4.5, dL));
  float grass = max(edge, isl * 0.85) * (1.0 - lane * 0.7);
  float band = 1.0 - smoothstep(3.0, 6.0, dL + (lwN(p * 0.4 + 61.0) - 0.5) * 2.0);   // where margin dressing lies
  // the lawn's own mean, as rich as the lawn draws it (it is the lawn the fingers continue), patchy in tone like it
  vec3 gc = grLawnMean * (0.78 + 0.34 * lwN(p * 0.45 + 4.0));
  gc = max(mix(vec3(dot(gc, vec3(0.3, 0.59, 0.11))), gc, 1.3), 0.0);
  if (grTuftOn > 0.5 && band > 0.01) {
    vec2 tb = grBomb(p, 0.7, 0.0, 2.0, 1.2, mix(0.55 * band, 1.0, grass), 21.0, vec3(0.0));
    gc *= mix(0.82, mix(0.7, 1.35, tb.x), tb.y);
    float tufts = tb.y * band * (1.0 - grass) * 0.55;                        // loose tufts on the sand in the band
    c = mix(c, gc * mix(0.7, 1.35, tb.x), tufts);
  }
  c = mix(c, gc, grass);
  // field stones only in the band (and the cliff foot's pebbles as the sand's own)
  float foot = 1.0 - smoothstep(0.3, 1.8, dF + (lwN(p * 0.9) - 0.5) * 0.9);
  c = mix(c, c * vec3(0.8, 0.75, 0.68), foot * 0.7);
  vec3 st = grStones(p, 0.9, 0.2 * band * (1.0 - grass * 0.5), 0.16, 33.0, 0.4);   // (none on the fighting floor)
  vec3 sf = grStones(p, 0.42, 0.5 * foot, 0.1, 5.0, 0.35);
  c *= st.x * sf.x;
  c = mix(c, vec3(0.6, 0.56, 0.5) * (0.8 + 0.4 * lwH(floor(p / 0.9) + 35.0)) * st.z, st.y * step(0.02, band));
  c = mix(c, vec3(0.6, 0.55, 0.5) * sf.z, sf.y);
  return c;
}
// A quarry's stone where the land is chalk (land-look.ts): the same light and dark, in off-white; a bench's top is the cleaner
vec3 inChalk(vec3 c, float bench) { if (abs(grLand - 1.0) > 0.5) return c; float l = dot(c, vec3(0.3, 0.59, 0.11)) / mix(0.31, 0.42, bench); return mix(vec3(0.25, 0.23, 0.215), mix(vec3(0.62, 0.59, 0.53), vec3(0.72, 0.69, 0.62), bench), clamp(l * 0.92, 0.0, 1.25)); }
// A quarry's floor (mat "quarry", the sand's tile t): pale stone dust trodden flat over rock, darker where wagons go, with
// their ruts (the dirt map's A: distance to the nearest / 2), and chips of the pale stone banked at the walls' feet
// (why: code/2026-12-24-worked-stone)
vec3 groundQuarry(sampler2D t, float tile, vec2 p) {
  vec3 cm = textureLod(t, vec2(0.5), 12.0).rgb, c = mix(cm, grHex(t, p / tile, grDx / tile, grDy / tile), 0.45);
  float l = dot(c, vec3(0.3, 0.59, 0.11)) / max(0.05, dot(cm, vec3(0.3, 0.59, 0.11)));
  float big = smoothstep(0.25, 0.75, lwN(p * 0.06 + 11.0) * 0.6 + lwN(p * 0.13 + 23.0) * 0.4), mid = lwN(p * 0.34 + 3.0) * 0.6 + lwN(p * 0.9 + 7.0) * 0.4, fine = lwN(p * 3.1 + 5.0);
  c = mix(vec3(0.36, 0.195, 0.092), vec3(0.60, 0.375, 0.19), 0.6 * big + 0.4 * mid) * l * (0.93 + 0.14 * fine);
  // where the dust has blown off, the flat rock under it, a little greyer, with a worn step round it
  float bare = smoothstep(0.60, 0.66, lwN(p * 0.21 + 41.0) * 0.7 + lwN(p * 0.8 + 13.0) * 0.3);
  c = mix(c, vec3(0.43, 0.275, 0.165) * (0.82 + 0.3 * lwN(p * 1.7 + 2.0)), bare * 0.6);
  vec4 dt = grDirtAt(p);
  float dF = dt.b * 4.0, dR = dt.a * 2.0 + 0.16 * (fine - 0.5) + 0.12 * (lwN(p * 1.1 + 9.0) - 0.5);
  // the ruts: packed and darker, their thrown-up lips pale, the ground between and beside them scuffed
  float worn = 0.55 + 0.45 * smoothstep(0.25, 0.6, lwN(p * 0.16 + 31.0));
  c *= 1.0 - 0.10 * (1.0 - smoothstep(0.5, 1.9, dR));
  float in_ = 1.0 - smoothstep(0.17, 0.40, dR), lip = smoothstep(0.32, 0.46, dR) * (1.0 - smoothstep(0.46, 0.8, dR));
  c = mix(c, vec3(0.19, 0.098, 0.05) * (0.8 + 0.4 * fine), in_ * 0.75 * worn);
  c *= 1.0 + 0.13 * lip * worn;
  // the walls' feet: shade, and chips in all sizes
  float foot = 1.0 - smoothstep(0.4, 3.2, dF + (lwN(p * 0.7) - 0.5) * 1.8);
  c *= mix(vec3(1.0), vec3(0.80, 0.76, 0.76), foot * foot);
  c *= mix(vec3(1.0), vec3(0.58, 0.52, 0.52), 1.0 - smoothstep(0.2, 1.1, dF + (fine - 0.5) * 0.3));
  vec3 s1 = grStones(p, 0.85, 0.05 + 0.55 * foot, 0.17, 33.0, 0.4), s2 = grStones(p, 0.34, 0.10 + 0.6 * foot, 0.075, 5.0, 0.35);
  c *= s1.x * mix(1.0, s2.x, 0.8);
  vec3 chip = vec3(0.62, 0.43, 0.27);
  c = mix(c, chip * (0.72 + 0.35 * lwH(floor(p / 0.85) + 35.0)) * s1.z, s1.y);
  c = mix(c, chip * (0.7 + 0.3 * lwH(floor(p / 0.34) + 3.0)) * s2.z, s2.y * 0.85);
  return inChalk(c, 0.0);
}
// A bench's top (mat "quarry-bench", its stone's tile c): cut clean and level, paler and cooler than the floor, with no dust to
// speak of; a drift of it against the walls, and faint straight traces of the saw
vec3 groundBench(vec3 c, vec2 p) {
  float big = lwN(p * 0.11 + 5.0), mid = lwN(p * 0.5 + 17.0), dF = grDirtAt(p).b * 4.0;
  // the beds the last blocks were lifted off, side by side: each its own tone, a shallow worn step between them
  float row = floor(p.y / 2.7), x = p.x / 4.3 + 0.37 * row + 0.2 * lwH(vec2(row, 3.0));
  vec2 bed = vec2(floor(x), row), q = vec2(fract(x) * 4.3, fract(p.y / 2.7) * 2.7);
  float edge = min(min(q.x, 4.3 - q.x), min(q.y, 2.7 - q.y)) + 0.05 * (mid - 0.5);
  c *= vec3(0.94, 0.84, 0.72) * (0.90 + 0.10 * big + 0.06 * mid) * (0.94 + 0.12 * lwH(bed + 7.0));
  c *= 1.0 - 0.20 * (1.0 - smoothstep(0.02, 0.13, edge));
  float saw = smoothstep(0.7, 0.95, lwN(vec2(p.x * 0.12, p.y * 5.0))) * smoothstep(0.4, 0.7, lwN(p * 0.17 + 3.0));
  c *= 1.0 - 0.07 * saw;
  float foot = 1.0 - smoothstep(0.3, 2.2, dF + (mid - 0.5) * 1.4);
  c *= mix(vec3(1.0), vec3(0.84, 0.79, 0.77), foot);
  vec3 s = grStones(p, 0.5, 0.05 + 0.4 * foot, 0.1, 9.0, 0.35);
  c *= s.x;
  return inChalk(mix(c, vec3(0.72, 0.52, 0.34) * (0.75 + 0.3 * lwH(floor(p / 0.5) + 3.0)) * s.z, s.y), 1.0);
}
// Fallen leaves: small flat ovals in dry browns, rust and olive, scattered in a jittered grid of 0.2 u with chance dens,
// each turned at random with a faint shadow on its far side. Returns (colour, coverage).
vec4 grLeaves(vec2 p, float dens) {
  vec2 i = floor(p / 0.26); vec4 acc = vec4(0.0);
  for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
    vec2 c = i + vec2(float(dx), float(dy));
    if (lwH(c + 83.0) > dens * 0.75) continue;
    vec2 h = lwH2(c + 87.0);
    vec2 ctr = (c + 0.15 + 0.7 * h) * 0.26;
    float an = lwH(c + 91.0) * 6.2832, r = 0.08 + 0.05 * lwH(c + 95.0);
    vec2 d = mat2(cos(an), -sin(an), sin(an), cos(an)) * (p - ctr) / (r * vec2(1.0, 0.55));
    float k = 1.0 - smoothstep(0.75, 1.0, length(d));
    if (k <= 0.0) continue;
    float t = lwH(c + 99.0);
    vec3 col = t < 0.3 ? vec3(0.55, 0.3, 0.12) : t < 0.55 ? vec3(0.66, 0.46, 0.18) : t < 0.8 ? vec3(0.42, 0.3, 0.16) : vec3(0.45, 0.46, 0.2);
    col *= 0.85 + 0.3 * lwH(c + 101.0) + 0.12 * d.x;   // a little lighter toward one side: a leaf's curl
    acc = vec4(mix(acc.rgb, col, k), max(acc.a, k));
  }
  return acc;
}
#ifdef GR_NO_FLOWERS
#define GR_SPILL 0.0
#else
#define GR_SPILL 1.0
#endif
// Wild flowers stamped over the grass: a jittered grid of cell u, a blossom (the painted sheet's front faces, row 0) in a
// cell with chance dens, size u across, coloured col with its golden eye kept. Returns (colour, coverage).
vec4 grFlowers(vec2 p, float cell, float size, float dens, vec3 col, float seed) {
  vec2 i = floor(p / cell), gx = grDx, gy = grDy;
  vec4 acc = vec4(0.0);
  if (dens <= 0.0) return acc;
  for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
    vec2 c = i + vec2(float(dx), float(dy));
    if (lwH(c + seed + 9.1) > dens) continue;
    vec2 h = lwH2(c + seed);
    float sc = size * (0.7 + 0.6 * lwH(c + seed + 4.4));
    vec2 d = (p - (c + 0.15 + 0.7 * h) * cell) / sc;
    vec2 uv = vec2(0.5 + d.x, 0.5 - d.y * 0.72);
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) continue;
    float k = floor(lwH(c + seed + 6.3) * 4.0);
    vec4 tx = textureGrad(grBloom, (vec2(k, 3.0) + clamp(uv, 0.02, 0.98)) / 4.0, gx / sc / 4.0, gy / sc / 4.0 * 0.72);
    float eye = clamp((tx.r - tx.b - 0.18) / 0.2, 0.0, 1.0);
    float v = dot(tx.rgb, vec3(0.3, 0.59, 0.11));
    vec3 fc = mix(col * mix(0.62, 1.12, v), vec3(0.95, 0.72, 0.18) * (0.6 + 0.5 * v), eye);
    acc.rgb = mix(acc.rgb, fc, tx.a); acc.a = acc.a + tx.a * (1.0 - acc.a);
  }
  return acc;
}
${LAND_GLSL}
${YARD_GLSL}
// all of it: the lawn's colour at p (u) from its tile t (tile u across). The tile is painted in perspective, its
// blades rising up the image, so its v runs against world z: the picture's top lies away from the camera (-z).
vec3 groundLawn(sampler2D t, float tile, vec2 p) {
  vec3 c = lawnVary(grHex(t, vec2(p.x, -p.y) / tile, vec2(grDx.x, -grDx.y) / tile, vec2(grDy.x, -grDy.y) / tile), p);
  vec4 s = grOn > 0.5 ? grBand(p, 0.0) : vec4(0.0, 0.0, 0.0, 1.0);
  float n1 = lwN(p * 0.45 + 4.0);
  float lg = smoothstep(0.15, 0.85, s.g + (n1 - 0.5) * 0.6 * s.g);
  // the concept's grass: olive and warm yellow-green, not lime
  c *= vec3(1.06, 1.0, 0.78);
  vec2 W = vec2(0.93, 0.37), q = vec2(dot(p, W), dot(p, vec2(-W.y, W.x)));
  // sweeps: long warm shoulders of grass beside cool olive hollows, about 5 u long and 3 u across, running with the
  // wind and gently warped, as a painter lays the lawn in strokes (the concept's broad gold drifts between beds)
  // Kept short, broad and well warped, at a modest range: long thin strokes in one direction read from the game's
  // camera as a striped lawn (why: code/2026-12-16-lawn-sweeps-and-open-leaf-shade)
  vec2 qw = q + vec2(0.0, 3.4 * (lwN(p * 0.07 + 31.0) - 0.5) + 2.0 * (lwN(p * 0.19 + 5.0) - 0.5));
  float sweep = lwN(vec2(qw.x / 5.0, qw.y / 2.8)) * 0.6 + lwN(vec2(qw.x / 2.4, qw.y / 1.8) + 13.0) * 0.25 + lwN(p * 0.6 + 21.0) * 0.15;
  c *= mix(vec3(0.76, 0.85, 0.74), vec3(1.12, 1.05, 0.8), smoothstep(0.25, 0.75, sweep));
  // a soft mottle at clump scale (the cells read as scales if pushed harder)
  vec2 tA = grTufts(p / 0.62);
  // whoever walks here parts the grass. (A grass card's colour (GR_CARD) leaves out the parting and the stamped tufts:
  // its root's colour would flip between a light tuft and a dark gap as the tufts bend round a walker.)
  #ifdef GR_CARD
  vec3 pu = vec3(0.0);
  #else
  vec3 pu = grPushAt(p);
  #endif
  c *= mix(0.9, 1.06, tA.x) * mix(0.95, 1.05, tA.y);
  // worn to earth along paths, in bare patches and scuffs: ragged where the grass breaks into it
  vec4 dt = grDirtAt(p);
  float edgeN = (lwN(p * 1.3) - 0.5) * 0.55 + (lwN(p * 4.1 + 7.0) - 0.5) * 0.3 + (tA.x - 0.5) * 0.2;
  if (grBn > 3.5) edgeN *= 0.55 * smoothstep(0.1, 0.5, s.r);   // (settled: the simulation drew the edge, the noise only frays it, and makes no bare spots out in the grass)
  float wn = max(s.r, dt.a * 0.92) + edgeN;
  // a country road: two ruts, and grass holding on between them, here and there worn through
  vec2 rutP = grBn > 3.5 ? p + 2.2 * (vec2(lwN(p * 0.11 + 81.0), lwN(p * 0.11 + 27.0)) - 0.5) + 0.7 * (vec2(lwN(p * 0.4 + 14.0), lwN(p * 0.4 + 62.0)) - 0.5) : p;
  vec2 rut = grCountry > 0.5 && grOn > 0.5 ? grBand(rutP, 2.0).ba : vec2(0.0, 1.0);   // (settled: the ruts wander, as wheels do)
  if (grLand > 1.5) { lwRoad = rut.y * ${ROAD_FAR.toFixed(1)}; rut.y = smoothstep(0.05, 0.7, lwRoad); }
  wn -= (1.0 - rut.y) * (1.0 - rut.x) * (grBn > 3.5 && grLand > 0.5 && grLand < 1.5 ? (0.55 + 0.75 * lwN(p * 0.19 + 61.0)) * (0.62 + 0.45 * lwN(p * 1.3 + 7.0) + 0.45 * lwN(p * 4.3 + 3.0)) : (0.45 + 0.8 * lwN(p * 0.35 + 61.0)) * (grBn > 3.5 ? 0.35 : 1.0));   // (settled: hardly any, its feet and wheels keep the middle bare too; on chalk turf holds a wide strip, frayed: land-look.ts turfStrip)
  bool chalk = grBn > 3.5 && grLand > 0.5 && grLand < 1.5;
  float bare = chalk ? chalkBare(p, wn) : smoothstep(0.36, 0.7, wn), fringe = smoothstep(0.08, 0.36, wn) * (1.0 - bare);
  // trampled, not painted: small islands of grass holding on inside worn ground (the soil is added after)
  float isl = smoothstep(0.64, 0.78, lwN(p * 2.4 + 17.0) * 0.7 + lwN(p * 6.0) * 0.3);
  if (grBn > 3.5) isl = 0.0;   // (settled: only the simulation says where the ground is worn, dry or trodden: no painted islands, molehills, dry spots or packed middles of paths)
  fringe = max(fringe, isl * bare * 0.5); bare *= 1.0 - 0.5 * isl;
  // a field's turned soil, its edge wandering and fingering into the headland
  float sn = dt.r + (lwN(p * 0.22 + 9.0) - 0.5) * 0.6 + (lwN(p * 0.55 + 21.0) - 0.5) * 0.6 + (lwN(p * 2.3 + 2.0) - 0.5) * 0.35 + (tA.x - 0.5) * 0.2;
  float soilB = smoothstep(0.42, 0.62, sn);
  fringe = max(fringe * (1.0 - soilB), smoothstep(0.15, 0.42, sn) * (1.0 - soilB));
  bare = max(bare, soilB);
  // molehills: now and then a small mound of fresh dark soil in the open lawn
  vec2 mc = floor(p / 6.5), mh2 = lwH2(mc + 71.0);
  float mole = 0.0;
  if (grBn < 3.5 && lwH(mc + 13.0) < 0.1 * (1.0 - lg) * smoothstep(0.25, 0.5, s.a)) {
    vec2 md = (p - (mc + 0.2 + 0.6 * mh2) * 6.5) / (0.32 + 0.12 * mh2.x);
    float me = length(md * vec2(1.0, 1.1)) + (lwN(p * 6.0) - 0.5) * 0.35;
    mole = 1.0 - smoothstep(0.75, 1.0, me);
    fringe = max(fringe, (1.0 - smoothstep(1.0, 1.9, me)) * (1.0 - mole));   // its spoil scattered round it
    bare = max(bare, mole);
  }
  // painted tufts: short lawn everywhere, big combed clumps in long grass, sparse ones at a path's fringe; none on bare earth
  #ifdef GR_CARD
  c *= 0.97;   // (about the stamped tufts' mean)
  #else
  if (grTuftOn > 0.5 && grOpen()) {
    float worn = smoothstep(0.1, 0.7, bare); vec2 fb = grFans(p, 0.92 * (1.0 - worn), pu);
    grTuftK = mix(mix(0.6, 0.85, worn), fb.x, fb.y);
    c *= grTuftK;
  } else if (grTuftOn > 0.5) {
    vec2 b1 = grBomb(p, 0.85, 0.0, 2.0, 1.45, 0.7 * (1.0 - lg * 0.85) * (1.0 - bare), 1.0, pu);
    vec2 b2 = grBomb(p, 1.2, 2.0, 1.0, 2.2, 0.65 * lg * (1.0 - bare), 7.0, pu);
    vec2 b3 = grBomb(p, 0.5, 3.0, 1.0, 0.7, fringe * 0.9, 13.0, pu);
    vec2 b = b1;
    b = vec2(mix(b.x, b2.x, b2.y), b.y + b2.y * (1.0 - b.y));
    b = vec2(mix(b.x, b3.x, b3.y), b.y + b3.y * (1.0 - b.y));
    // between tufts the ground is the darker underside of the lawn; a tuft takes the lawn's colour at its own value
    grTuftK = mix(0.82, mix(0.7, 1.4, b.x), b.y);
    c *= grTuftK;
  }
  #endif
  // long grass: paler and warmer toward straw, and a sheen rolling across it in the gusts
  // (straw only out in the open; at the foot of things long grass is lush and deep)
  // trodden: flattened grass round someone's feet shows its paler, flatter side
  c *= 1.0 + 0.1 * pu.z * (1.0 - bare);
  float lush = smoothstep(0.05, 0.4, s.b);
  c = mix(c, c * vec3(1.18, 1.1, 0.74), lg * 0.3 * (1.0 - lush));
  c = mix(c, c * vec3(0.72, 0.86, 0.62), lg * lush * 0.8);
  float comb = sweep;
  grSheenK = lg * smoothstep(0.35, 0.8, comb);
  c += grSheen * vec3(0.1, 0.085, 0.025) * lg * (0.45 + 0.55 * min(1.0, grWind) * grGust(p, grTime)) * smoothstep(0.35, 0.8, comb);
  // wild flowers: drifts of one kind each (daisies, buttercups, clover pink, a little lilac) wandering over the lawn,
  // a few strays anywhere, and each flowering plant's own blossoms spilling into the grass round it; fewer in long grass
  // (hidden in it) and none on bare earth
  if (grBloomOn > 0.5) {
    float dn = lwN(p * 0.075 + 41.0) * 0.65 + lwN(p * 0.23 + 3.0) * 0.35;
    float drift = smoothstep(0.58, 0.8, dn);
    float kind = lwN(p * 0.04 + 77.0);
    vec3 wc = kind < 0.3 ? vec3(0.96, 0.95, 0.9) : kind < 0.55 ? vec3(1.0, 0.8, 0.18) : kind < 0.72 ? vec3(0.92, 0.5, 0.66) : kind < 0.86 ? vec3(0.62, 0.52, 0.92) : vec3(0.98, 0.58, 0.28);
    float open = (1.0 - bare) * (1.0 - fringe * 0.7) * (1.0 - 0.6 * lg);
    #ifdef GR_NO_FLOWERS
    open = 0.0;
    #endif
    vec4 fw = grFlowers(p, 0.45, 0.3, (grCountry > 0.5 ? max(0.0, drift * 0.12 - 0.02) : drift * 0.5 + 0.022) * open, wc, 23.0);
    vec4 fs = grOn > 0.5 ? grSpillAt(p) : vec4(0.0);
    vec4 sp = grFlowers(p, 0.3, 0.3, fs.r * 0.35 * (1.0 - bare) * GR_SPILL, grFlwPal[int(fs.g * 7.0 + 0.5)], 37.0);
    // grass in front of the blossoms in longer grass, so they read as in it, not stuck on it
    float flowerCover = mix(1.0, 0.55, lg * smoothstep(0.45, 0.8, tA.x));
    c = mix(c, fw.rgb * vec3(0.96, 0.95, 0.92), fw.a * flowerCover);
    c = mix(c, sp.rgb, sp.a * flowerCover);
  }
  // dry spots: here and there the short grass thins and yellows (the target's sunburnt patches). It keeps the grass's
  // own light and dark, only warmer: pulled toward its grey, a spot reads as a see-through ghost over the lawn.
  float dryS = smoothstep(0.68, 0.84, lwN(p * 0.16 + 19.0) * 0.7 + lwN(p * 0.6 + 4.0) * 0.3) * (1.0 - lg) * (1.0 - bare);
  if (grBn < 3.5) c = mix(c, c * vec3(1.16, 1.04, 0.66), dryS * 0.55);
  // the earth: the weathered paving's own tile, so paths and paving share one ground, with relief (groundEarthT);
  // damper at the grass's edge and in shade, the soil damp in its furrows
  // under a tree (the first ground type, vocabulary swatch 6): mossier, darker grass, damp dark earth, fallen leaves
  float canopy = (1.0 - dt.b) * (1.0 - soilB);
  c = mix(c, c * vec3(0.8, 0.9, 0.72), canopy * 0.55);
  // (on unbroken lawn the earth is mixed in at nothing: skip it, it's the costliest part)
  vec3 earth = grEarthOn > 0.5 && bare > 0.004 ? groundEarthT(grEarth, grEarthS, p, max(soilB, mole), 0.12 * s.b + 0.18 * fringe + 0.1 * soilB + 0.45 * canopy)
                               : vec3(0.32, 0.27, 0.18);
  earth = mix(earth, vec3(dot(earth, vec3(0.3, 0.59, 0.11))) * vec3(1.05, 0.88, 0.7), 0.6 * s.b * (1.0 - soilB));   // damp in the shade at the foot of things: browner, less red
  earth *= 1.0 + 0.25 * mole * clamp(dot(p - (mc + 0.2 + 0.6 * mh2) * 6.5, vec2(-0.8, 0.6)) * 2.0, -1.0, 1.0);   // the mound lit on its sunny side
  c *= 1.0 - 0.09 * fringe;
  #ifndef GR_CARD
  // a worn path as the chosen picture paints it (docs/reference/dirt/d2-paths.jpg): a paler packed middle, darker lumpy sides, a dark damp lip under the grass,
  // rocks and flat stones half sunk in it, and tufts of grass poking out over its edges
  float pathy = bare * (1.0 - soilB) * (1.0 - mole) * (1.0 - 0.8 * canopy);   // (under trees: litter, not rocks)
  vec3 grassC = c;
  if (pathy > 0.01) {
    float core = smoothstep(0.7, 1.15, wn);
    if (grBn < 3.5) earth *= mix(0.84, 1.1, core);
    if (grBn < 3.5) earth *= 1.0 - 0.28 * (1.0 - smoothstep(0.42, 0.62, wn)) * pathy;               // the lip, damp under the grass
    vec3 cl = grStones(p, 0.3, (grBn > 3.5 ? 0.2 : 0.55) * (1.0 - core) * pathy, 0.075, 53.0, 0.4);      // clods and lumps at its sides
    earth *= cl.x; earth = mix(earth, earth * (0.95 + 0.25 * cl.z), cl.y);
    vec3 rk = grStones(p, 0.85, (0.55 - 0.42 * grCountry) * pathy, 0.2, 41.0, 0.6);                       // rocks and flat stones
    earth *= rk.x;
    earth = mix(earth, mix(vec3(0.6, 0.58, 0.54), vec3(0.66, 0.56, 0.44), lwH(floor(p / 0.85) + 43.0)) * (0.7 + 0.3 * lwH(floor(p / 0.85) + 41.0)) * rk.z, rk.y);
  }
  // (a country road's earth is brown and dull, its ruts packed dark and its shoulders dry)
  if (grCountry > 0.5) earth = mix(earth, vec3(dot(earth, vec3(0.3, 0.59, 0.11))) * vec3(1.12, 0.96, 0.8), 0.75) * mix(grBn > 3.5 ? 0.66 : 0.72, grBn > 3.5 ? 0.36 : 0.17, smoothstep(0.1, 0.8, rut.x) * (1.0 - 0.25 * lwN(p * 1.7 + 11.0)) * (grBn > 3.5 ? smoothstep(0.24, 0.6, lwN(p * 0.17 + 53.0) * 0.7 + lwN(p * 0.6 + 19.0) * 0.3) : 1.0));   // (settled: the ruts are shallow and come and go, so they lie in the worn earth and not over it)
  if (grCountry > 0.5) earth *= mix(vec3(1.0), vec3(0.66, 0.6, 0.5), canopy);   // (in a wood, damp and dark with old leaves)
  if (bare > 0.004) earth = landEarth(earth, p, rut.x, 1.0 - smoothstep(0.55, 1.0, wn));
  c = mix(c, earth, bare);   // (a grass card standing on bare ground stays grass: a tuft holding on)
  if (grTuftOn > 0.5 && pathy > 0.01 && grLand < 1.5) {   // (on the pass the mats' own blades make the edge)
    float edgeBand = pathy * (1.0 - (chalk ? smoothstep(0.42, 0.56, wn) : smoothstep(0.5, 0.9, wn)));   // (no tufts out on a chalk yard: they made it noisy)
    vec2 bt = grBomb(p, 0.42, 3.0, 1.0, 0.62, edgeBand * 0.85, 29.0, pu);
    c = mix(c, grassC * mix(0.78, 1.32, bt.x), bt.y);
  }
  vec4 old = grSettledAt(p);
  float fallen = grBn > 3.5 ? max(smoothstep(0.12, 0.62, old.z + (lwN(p * 0.9 + 15.0) - 0.5) * 0.7 * old.z) * 1.35, canopy * 0.05) : canopy * (0.65 + 0.35 * bare);   // (where they blew to, not an even ring)
  vec4 lv = vec4(0.0);
  if (fallen > 0.01) {
    lv = grLeaves(p, fallen);
    // (where they pile up, a second layer under the first, on dark damp earth)
    if (old.z > 0.3) { vec4 l2 = grLeaves(p + vec2(3.13, 7.07), fallen); float pile = smoothstep(0.45, 1.0, fallen); lv = vec4(mix(mix(vec3(0.17, 0.08, 0.035), l2.rgb * 0.7, l2.a), lv.rgb, lv.a), max(lv.a, max(l2.a, 0.85 * pile))); }
    if (grBn > 3.5) lv.rgb *= mix(vec3(0.78, 0.68, 0.5), vec3(0.98, 0.62, 0.36), lwN(p * 0.6 + 71.0));   // (rust-brown, to stand out from the earth but not as fire does)
    c = mix(c, lv.rgb, lv.a);
  }
  #endif
  // a country meadow lies in big calm patches, straw-coloured where it is dry and olive in the hollows
  if (grCountry > 0.5) {
    float dry = smoothstep(0.49, 0.78, lwN(p * vec2(0.1, 0.2) + 87.0) * 0.65 + lwN(p * vec2(0.22, 0.44) + 5.0) * 0.35);
    vec3 plain = vec3(dot(c, vec3(0.3, 0.59, 0.11)));
    #ifdef GR_CARD
    float straw = 0.0;   // (a tuft on trodden earth is dry grass too)
    dry = max(dry, 0.8 * bare);
    #else
    float straw = bare;
    dry *= 1.0 - canopy;   // (under trees it is moss)
    #endif
    vec3 meadow = mix(plain * vec3(0.25, 0.28, 0.11), plain * vec3(0.84, 0.63, 0.28), dry);
    if (grBn > 3.5 && grLand < 0.5) {
      // settled (settled.ts): the ground tells where water goes. Its rise and fall first, how its slope turns over a pace: above 0 a hollow, below a crown
      vec4 st = grSettledAt(p);
      float dm = grBand(p, 4.0).r, bend = grSettledAt(p + vec2(0.8, 0.0)).x - grSettledAt(p - vec2(0.8, 0.0)).x + grSettledAt(p + vec2(0.0, 0.8)).y - grSettledAt(p - vec2(0.0, 0.8)).y;
      // grass: deep green where it stays wet, at the foot of things and in hollows, straw only on the dry crowns
      float wet = clamp(0.42 + dm * 0.9 + st.w * 0.7 + lg * 0.35 + bend * 1.1 - 0.12 - dry * 0.25 + (lwN(p * 0.5 + 33.0) - 0.5) * 0.4, 0.0, 1.0);
      meadow = plain * mix(mix(vec3(0.74, 0.62, 0.2), vec3(0.4, 0.5, 0.12), smoothstep(0.0, 0.45, wet)), vec3(0.2, 0.42, 0.08), smoothstep(0.4, 1.0, wet));
      meadow = mix(meadow, plain * vec3(0.36, 0.36, 0.17), 0.6 * smoothstep(0.35, 0.75, dm));   // (sour and dull in wet land)
      c = mix(c, meadow, 0.94 * (1.0 - straw));
      #ifndef GR_CARD
      float dn = dm + (lwN(p * 0.8 + 44.0) - 0.5) * 0.35 * smoothstep(0.0, 0.3, dm), trod = smoothstep(0.7, 0.95, s.r + (lwN(p * 1.1 + 52.0) - 0.5) * 0.16);
      // earth: a trodden line is packed hard and pale, its sides dark and crumbling, and wet earth nearly black-brown
      c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vec3(1.16, 0.97, 0.76), 0.6 * bare * smoothstep(0.15, 0.6, dn)) * mix(1.0, 0.86 + 0.28 * lwN(p * 8.5 + 3.0), bare);   // (wet earth is brown, not rust; and earth has a grain)
      c *= mix(vec3(1.0), mix(vec3(0.6, 0.55, 0.48), vec3(1.2, 1.18, 1.08), trod) * mix(vec3(1.0), vec3(0.34, 0.32, 0.31), smoothstep(0.12, 0.55, dn) * (1.0 - 0.35 * trod)), bare);
      c *= 1.0 - 0.45 * smoothstep(0.2, 0.42, wn) * (1.0 - smoothstep(0.45, 0.66, wn));   // the lip where the turf breaks off
      // moss, over earth and stones too where nobody walks
      float ms = smoothstep(0.2, 0.55, st.w + (lwN(p * 1.9 + 3.0) - 0.5) * 0.45) * (1.0 - trod) * (1.0 - 0.4 * bare);
      c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11)) * 0.7 + 0.05) * mix(vec3(0.42, 0.78, 0.08), vec3(0.95, 1.25, 0.14), lwN(p * 3.7 + 8.0)), 0.85 * ms * (1.0 - 0.6 * bare));
      c *= bend > 0.0 ? mix(vec3(1.0), mix(vec3(0.55, 0.6, 0.55), vec3(0.38, 0.37, 0.37), bare), smoothstep(0.02, 0.5, bend)) : mix(vec3(1.0), vec3(1.4, 1.28, 1.08), smoothstep(0.02, 0.45, -bend));
      // what lies on it where people live, and water standing in the worst of it (yard-ground.ts)
      vec4 yd = grBand(p, 4.0); yd.g = grBand(rutP, 4.0).g;
      c = yardGround(c, p, yd, grBand(p, 5.0), bare, rut.x, dn, bend);
      c = mix(c, lv.rgb, lv.a * 0.95);
      #endif
    } else c = mix(c, meadow, 0.85 * (1.0 - straw));
  }
  #ifdef GR_CARD
  c = landGrass(c, p, 0.0, lg);
  #else
  c = landGrass(c, p, grLand > 1.5 ? max(smoothstep(mix(0.50, 0.80, 1.0 - smoothstep(3.2, 4.4, lwRoad)), 1.0, wn), 0.85 * smoothstep(0.30, 0.85, dt.a + (lwN(p * 1.3) - 0.5) * 0.5 + (lwN(p * 4.1 + 7.0) - 0.5) * 0.2)) : bare, lg);   // (the pass's straw mats lie on trodden yards too, not on what is walked every day, and draw back from a step's foot; a road's own edge is passWay's)
  if (chalk) { vec4 yd = grBand(p, 4.0); yd.g = grBand(rutP, 4.0).g; c = chalkYard(c, p, yd, bare, rut.x, wn, s.r); }
  if (grLand > 1.5) c = passWay(c, p, rut.x, clamp(wn, 0.0, 1.0));
  if (grLand > 0.5 && grBn > 3.5) {
    // (a land of its own has no mud, moss or fallen leaves to speak of: of how it settled it shows the rise and fall, and the lip where the turf breaks off)
    float bend = grSettledAt(p + vec2(0.8, 0.0)).x - grSettledAt(p - vec2(0.8, 0.0)).x + grSettledAt(p + vec2(0.0, 0.8)).y - grSettledAt(p - vec2(0.0, 0.8)).y;
    c *= bend > 0.0 ? mix(vec3(1.0), vec3(0.62, 0.65, 0.72), smoothstep(0.02, 0.5, bend)) : mix(vec3(1.0), vec3(1.16, 1.14, 1.10), smoothstep(0.02, 0.45, -bend));
    c *= 1.0 - 0.3 * smoothstep(0.2, 0.42, wn) * (1.0 - smoothstep(0.45, 0.66, wn)) * rut.y;
  }
  #endif
  // a mood's lusher grass: a deep, saturated green (less red and far less blue, so a warm sun reads yellow-green and the
  // cool leaf shade blue-green, not olive), the bare earth left alone
  float lush_ = grLand > 0.5 ? 0.0 : grLush * (1.0 - 0.8 * grCountry);
  if (lush_ > 0.0) { vec3 lc = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.0 + 1.5 * lush_) * mix(vec3(1.0), vec3(0.52, 0.96, 0.3), lush_);
    c = mix(c, max(lc, 0.0), 1.0 - bare); }
  #ifndef GR_CARD
  ${WOOD_LAWN_GLSL}
  #endif
  // contact shade at the foot of what stands on the lawn
  c *= 1.0 - 0.42 * s.b;
  grSheenK *= (1.0 - bare) * (1.0 - 0.42 * s.b);
  return c;
}
`;

/**
 * What kind of ground the map has, written into the shaders as constants instead of uniforms: Direct3D's compiler works through a
 * branch on a uniform, so with all kinds in every shader the meadow's and the laid stone's took longest of the whole load.
 * why: code/2026-12-31-ground-shaders-per-land
 */
const groundKind = (): readonly (readonly [name: string, value: number])[] => (['grLand', 'grCountry', 'grWood', 'grBn'] as const).map((k) => [k, GROUND_U[k].value]);
export const groundKindGlsl = (): string => `const float ${groundKind().map(([k, v]) => `${k} = ${v.toFixed(1)}`).join(', ')};\n`;
/** GROUND_GLSL for the map's kind of ground. Take it as a shader compiles, with groundKey in the program's key. */
export const groundGlsl = (): string => groundKindGlsl() + GROUND_GLSL;
/** What a material with groundGlsl has in its program's key. */
export const groundKey = (): string => `${GROUND_VER}k${groundKind().map(([, v]) => v).join('')}`;
const kindOf = new WeakMap<THREE.Material, string>();
/** Have the materials under root that outlive a map compiled again where they were made for another kind of ground (cloudify does it for a kit scene). */
export function followGround(root: THREE.Object3D): void {
  const now = groundKey();
  root.traverse((o) => {
    for (const m of [(o as THREE.Mesh).material ?? []].flat()) {
      if (kindOf.get(m) === now) continue;
      kindOf.set(m, now);
      if (m.customProgramCacheKey().includes(now)) m.needsUpdate = true;
    }
  });
}

/** A fingerprint of GROUND_GLSL for materials' program cache keys, so an edit recompiles them (three keeps a program by its key). */
export const GROUND_VER = (() => { let h = 0; for (let i = 0; i < GROUND_GLSL.length; i++) h = (h * 31 + GROUND_GLSL.charCodeAt(i)) | 0; return (h >>> 0).toString(36); })();

// ---------------------------------------------------------------------------------------------------------------
// soft shadows on the lawn: a meadow breaks a shadow's edge up in its blades, so the sun's shadow on an upward lawn is
// looked up over a wider disc (grShadowBlur texels) and that disc is nudged by a blade-scale noise in the world, so the
// edge comes out soft and ragged. Paving and everything else keep the sun's own crisp shadow.
// ---------------------------------------------------------------------------------------------------------------
const SOFT_SHADOW_GLSL = `
#if defined( SHADOWMAP_TYPE_PCF ) && NUM_DIR_LIGHT_SHADOWS > 0
uniform float grShadowBlur;
const int GR_FIRST[8] = int[8](0, 2, 3, 4, 6, 9, 13, 15), GR_REST[8] = int[8](1, 5, 7, 8, 10, 11, 12, 14);
float grShadow(sampler2DShadow sm, vec2 size, float inten, float bias, float rad, vec4 sc) {
  sc.xyz /= sc.w;
  #ifdef USE_REVERSED_DEPTH_BUFFER
  sc.z -= bias;
  #else
  sc.z += bias;
  #endif
  if (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0 || sc.z > 1.0) return 1.0;
  float up = smoothstep(0.6, 0.85, normalize(vTpNrm).y);
  vec2 tx = vec2(1.0) / size, r = max(rad, mix(rad, grShadowBlur, up)) * tx;
  // the ragged edge: blade-scale wobble, about half the blur
  vec2 q = vTpPos.xz;
  sc.xy += (vec2(lwN(q * 3.3), lwN(q * 3.3 + 17.0)) - 0.5) * grShadowBlur * 0.9 * up * tx;
  // one fixed angle: a turning disc draws whorls. why: code/2026-12-22-smooth-soft-shadow
  // half the disc first: where it agrees the point is plainly lit or shaded (most of a meadow). Those eight are the ones that
  // miss the least: 2 of 16 for an edge or a round shadow, 3 for a bar. Zero gradients, so that Direct3D skips the rest.
  // why: code/2026-12-31-cheaper-meadow-pixels
  float s = 0.0;
  for (int i = 0; i < 8; i++) s += textureGrad(sm, vec3(sc.xy + vogelDiskSample(GR_FIRST[i], 16, 0.0) * r, sc.z), vec2(0.0), vec2(0.0));
  if (s == 0.0 || s == 8.0) return mix(1.0, s / 8.0, inten);
  for (int i = 0; i < 8; i++) s += textureGrad(sm, vec3(sc.xy + vogelDiskSample(GR_REST[i], 16, 0.0) * r, sc.z), vec2(0.0), vec2(0.0));
  return mix(1.0, s / 16.0, inten);
}
#define GR_SHADOW grShadow
#else
#define GR_SHADOW getShadow
#endif
`;
/** Give a lawn material (one with vTpPos, vTpNrm and GROUND_GLSL) the soft, ragged sun shadow. */
export function softLawnShadow(sh: { fragmentShader: string; uniforms: Record<string, unknown> }) {
  sh.uniforms.grShadowBlur = WEATHER.shadowBlur;
  const dir = 'getShadow( directionalShadowMap[ i ]';
  if (!THREE.ShaderChunk.lights_fragment_begin.includes(dir)) return;   // (three changed: keep the stock shadow)
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${SOFT_SHADOW_GLSL}`)
    .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(dir, 'GR_SHADOW( directionalShadowMap[ i ]'));
}

// ---------------------------------------------------------------------------------------------------------------
// margin grass: raised painted fans where height reads: the grass side of paving and walls, the
// shoulders of worn paths, the foot of what stands on the lawn. One camera-facing card per fan, its foot on the ground,
// coloured by the ground at its root and lit with the ground's up normal, so a fan reads as the lawn standing up at an
// edge, never as a spot. Open lawn gets none: there the painted ground is enough.
// ---------------------------------------------------------------------------------------------------------------
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise over the ground, 0 to 1. */
export const softNoise = (x: number, y: number) => vnoise(x, y);
const vnoise = (x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
};
const UPM = 1 / 0.6;   // u per metre (kit-render's M)
/** u: the side of the squares the edge grass is drawn in (marginGrass): smaller ones leave out more grass, larger ones take fewer draw calls. */
const MARGIN_TILE = 24;
const marginMats: (THREE.MeshLambertMaterial | null)[] = [null, null];
/** The edge grass's material; `feet`: the foot grass's (footGrass), each card fading by its own aFade, never pressed flat. */
function marginMaterial(feet = false): THREE.MeshLambertMaterial {
  const have = marginMats[feet ? 1 : 0];
  if (have) return have;
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, alphaToCoverage: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, GROUND_U, CACHE_U, MARKS_U);
    sh.vertexShader = '#define CL_LAWN_CARD\n' + sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aRoot; attribute vec3 aFan; attribute vec2 aCorner;
      #define GR_NO_FLOWERS
      #define GR_CARD
      ${groundGlsl()}
      ${CACHE_GLSL}
      // the lawn's colour at a root, near enough to tell how dark it is (the ground cache's where it holds the meadow, as for the colour below; else a lawn's middle green)
      vec3 mgGround(vec2 p) { vec2 uv = grBkUv(p); vec4 x = uv.x >= 0.0 ? grBkAuxAt(uv) : vec4(0.0); return uv.x >= 0.0 && x.g < 0.1 && x.a > 0.9 ? grBkColAt(uv).rgb : vec3(0.09, 0.14, 0.02); }
      uniform sampler2D grLawn; uniform float grLawnS;
      varying vec3 vMgL; varying vec3 vMgG; varying vec2 vMgUv; varying vec2 vMgLie; varying float vMgSheen; varying float vMgCol; varying float vMgFade;
      // how trodden or bare the earth is at p
      float mgBare(vec2 p) { return max(grBand(p, 0.0).r, grBand(p, 1.0).a); }
      // the lawn's colour at a root: from the ground cache where it holds the meadow there (aux G 0, A 1), without the
      // stamped tufts' light and dark (a card is a tuft of its own), with the live sheen; else worked out here
      ${MARKS_GLSL}
      varying vec4 vMgM;
      vec3 mgLawn(vec2 p, float sheen) {
        // (a tuft well out of the picture is worked on too, since its whole square is: it needs no colour)
        vec4 at = projectionMatrix * viewMatrix * vec4(aRoot, 1.0); if (max(abs(at.x), abs(at.y)) > 1.4 * abs(at.w)) return vec3(0.0);
        // one on a river's bank (sprite from 16) stands on earth that isn't its own colour
        if (abs(aFan.z) > 15.5) return groundLawn(grLawn, grLawnS, p);
        // out in the country a tuft on trodden earth takes the colour of the lawn a pace in from it, not the earth's
        if (grCountry > 0.5 && grOn > 0.5) for (int k = 0; k < 2; k++) {
          float b = mgBare(p); if (b < 0.1) break;
          vec2 to = vec2(mgBare(p + vec2(0.7, 0.0)) - mgBare(p - vec2(0.7, 0.0)), mgBare(p + vec2(0.0, 0.7)) - mgBare(p - vec2(0.0, 0.7)));
          p -= to / max(length(to), 0.05) * 0.9 * smoothstep(0.1, 0.3, b);
        }
        vec2 uv = grBkUv(p); vec4 x = uv.x >= 0.0 ? grBkAuxAt(uv) : vec4(0.0);
        if (uv.x >= 0.0 && x.g < 0.1 && x.a > 0.9) return grBkColAt(uv).rgb / max(x.r * 2.0, 0.3) * 0.97 + vec3(0.1, 0.085, 0.025) * x.b * sheen;
        return groundLawn(grLawn, grLawnS, p);
      }
      ${feet ? 'attribute float aFade;' : ''}`)
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal = vec3(0.0, 1.0, 0.0);
        // on a settled land it leans as the lawn's own light does (kit-render.ts, the meadow's normal)
        if (grOpen()) { vec2 st = 3.6 * grSettledAt(aRoot.xz).xy; st /= 1.0 + 2.0 * length(st); objectNormal = normalize(vec3(-st.x, 1.0, -st.y)); }`)
      .replace('#include <begin_vertex>', `
        // aFan: width u, height u, sprite (row * 4 + column; negative: mirrored; from 32: on a hidden brim of the pass, marginGrass)
        vec3 mgR = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
        mgR = normalize(vec3(mgR.x, 0.0, mgR.z));
        float mgH = aCorner.y * aFan.y, mgB = aCorner.y * aCorner.y * (0.12 + 0.3 * grWind * grGust(aRoot.xz, grTime)) * aFan.y;
        // its height along the camera's own up (leaning back, away from the eye), so the steep camera sees the whole
        // painted tuft rather than an upright card foreshortened to a streak
        vec3 mgU = normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]));
        // someone walking through bends the tuft away from them and presses it down
        vec3 mgP = grPushAt((modelMatrix * vec4(aRoot, 1.0)).xz);
        // and a spell's blow does the same; where Fire has been only stubble stands (spell-marks.ts)
        vec3 mgW = blowAt(aRoot.xz); mgP = vec3(mgP.xy + mgW.xy * 1.5, max(mgP.z, mgW.z));
        vMgM = marksAt(aRoot); mgH *= 1.0 - 0.72 * smoothstep(0.35, 0.85, vMgM.r) + 0.15 * vMgM.b;
        // (the foot grass grows up out of the lawn as it fades in, whole and in proportion: its alpha is nearly all on or
        // off, so fading that pops, and shrinking only its height squashes it into a streak)
        float mgS = 1.0;
        ${feet ? 'vMgFade = aFade * (grLand > 1.5 && snowF(aRoot.xz).x > -0.1 ? 0.0 : 1.0); mgS = vMgFade; mgH *= mgS; mgB *= mgS;' : 'mgH *= 1.0 - 0.55 * mgP.z; vMgFade = 1.0;'}
        vec3 transformed = aRoot + mgR * (aCorner.x * aFan.x * mgS + mgB) + mgU * mgH + vec3(mgP.x, 0.0, mgP.y) * aCorner.y * aCorner.y * aFan.y * 0.6;
        vMgLie = aRoot.xz + vec2(transformed.x - aRoot.x, -aCorner.y * aFan.y / 0.72);   // the ground the eye would see behind it
        float sp = abs(aFan.z); bool mgBrim = sp > 31.5; if (mgBrim) sp -= 32.0; vMgCol = sp;
        vMgUv = vec2(aFan.z < 0.0 ? 0.5 - aCorner.x : 0.5 + aCorner.x, aCorner.y);
        vMgSheen = grSheen * (0.45 + 0.55 * min(1.0, grWind) * grGust(aRoot.xz, grTime));
        // (its colour is its root's, so it's worked out once a corner and not at every pixel) why: code/2026-12-26-one-grass-standing-and-painted
        vMgG = mgLawn(aRoot.xz, vMgSheen) * (grOpen() ? mix(0.93, 1.07, lwH(aRoot.xz)) : 1.0);
        // on chalk a root may stand on a bare spot, whose white isn't the blade's
        if (grLand > 0.5 && grLand < 1.5) vMgG = mix(vMgG, vec3(0.10, 0.15, 0.045), smoothstep(0.93, 1.0, vMgG.r / max(vMgG.g, 0.001)));
        // on the pass what grass there is stands dry over grit and snow, and only in tufts here and there
        if (grLand > 1.5) { vMgG = vec3(0.27, 0.20, 0.085); if (!mgBrim && lwN(aRoot.xz * 0.55 + 7.0) < 0.52) transformed = aRoot; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D grTuft; ${groundKindGlsl()}
      ${TUFT_GLSL}
      ${CACHE_GLSL}
      varying vec3 vMgL; varying vec3 vMgG; varying vec2 vMgUv; varying vec2 vMgLie; varying float vMgSheen; varying float vMgCol; varying float vMgFade; varying vec4 vMgM;
      ${MARKED_GLSL}`)
      .replace('#include <map_fragment>', `{
        float sp = floor(vMgCol + 0.5); bool mgOwn = sp > 15.5; if (mgOwn) sp -= 16.0;   // (from 16: on a river's bank)
        float col = mod(sp, 4.0), row = floor(sp / 4.0);
        // the sprite's own cell, its foot (painted about a tenth up the cell) at the card's foot; the long ones (row 2) are painted lower,
        // which only shows on a river's bare bank
        float mgFoot = mgOwn && row > 1.5 && row < 2.5 ? 0.03 : 0.1;
        vec2 suv = vec2(vMgUv.x, mgFoot + vMgUv.y * (0.95 - mgFoot));
        vec4 tx = texture2D(grTuft, (vec2(col, 3.0 - row) + clamp(suv, 0.01, 0.99)) / 4.0);
        diffuseColor.a = clamp((tx.a - 0.45) / max(fwidth(tx.a), 0.0001) + 0.5, 0.0, 1.0);
        if (diffuseColor.a < 0.02) discard;
        // the ground's colour at its root, lifted toward the tips as the painted blades catch the light
        if (grCountry > 0.5 && grLand < 0.5) {
          diffuseColor.rgb = vMgG * tfK(tx.r, vMgUv.y);
          // its foot is the painted lawn it stands before, so it rises out of it with no outline of its own
          vec2 lie = grBkUv(vMgLie); vec4 lx = lie.x >= 0.0 ? grBkAuxAt(lie) : vec4(1.0);
          if (!mgOwn && lx.g < 0.1 && lx.a > 0.9) diffuseColor.rgb = mix(grBkColAt(lie).rgb + vec3(0.1, 0.085, 0.025) * lx.b * vMgSheen, diffuseColor.rgb, smoothstep(0.05, 0.6, vMgUv.y));
        } else diffuseColor.rgb = vMgG * mix(0.82, 1.5, tx.r) * mix(0.95, 1.08, vMgUv.y);
        diffuseColor.rgb = mix(vMgG * 0.95, diffuseColor.rgb, vMgFade * vMgFade);   // a foot tuft growing in starts as the ground's own colour
        diffuseColor.rgb = marked(diffuseColor.rgb, vMgM);
      }`)
      .replace('#include <opaque_fragment>', 'outgoingLight = markedLit(diffuseColor.rgb * vMgL, vMgM);\n#include <opaque_fragment>');
    lightCards(sh, `vMgL = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
      #ifdef MOOD_LOCAL
        vMgL += lampLight((cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz), inverseTransformDirection(normal, viewMatrix)) * RECIPROCAL_PI;
      #endif`, 'mgGround(aRoot.xz)');
  };
  m.customProgramCacheKey = () => `${feet ? 'foot-grass-11' : 'margin-grass-14'}-bk-${groundKey()}`;
  moodLit(m, true);
  return (marginMats[feet ? 1 : 0] = m);
}
/** m: a drop this deep under a lawn's edge grows a lip of long grass (marginGrass), rooted LIP_OUT u out over it. */
const LIP_DROP = 1.5, LIP_OUT = 0.3;
let WEEDS: readonly { x: number; y: number; h: number; s: number; long: boolean }[] = [];
/** Weeds in worn paving's joints (kit-stones.ts jointWeeds; h in metres, s the fan's width in u), grown by marginGrass. */
export function setJointWeeds(list: readonly { x: number; y: number; h: number; s: number; long: boolean }[]) { WEEDS = list; }
let FEET: readonly { x: number; y: number; h: number; nx: number; ny: number; s?: number; free?: true; own?: boolean }[] = [];
/** The steps' feet (kit-steps.ts stepRuns: x, y in u, h the lower floor's height in metres, (nx, ny) the way out), grown by marginGrass where they meet a lawn. */
export function setStepFeet(list: readonly { x: number; y: number; h: number; nx: number; ny: number; s?: number; free?: true; own?: boolean }[]) { FEET = list; }
/** Raised grass fans along the margins of the last ground map (buildGround first), and the joint weeds; null where there are none. */
/** u: how far a grass card's root keeps from a masonry foot (setMasonryFeet), so its blades don't rise out of the stone. */
export const MASONRY_CLEAR = 0.2;
let MASONRY: { pts: [number, number][]; x0: number; y0: number; x1: number; y1: number }[] = [];
/** The outlines (u, in plan) of masonry standing on the ground that the ground map doesn't know (kit-drawn walls' plinths: kit-render WALL_FEET). */
export function setMasonryFeet(polys: readonly (readonly (readonly [number, number])[])[]) {
  MASONRY = polys.filter((p) => p.length >= 3).map((p) => {
    const pts = p.map((q): [number, number] => [q[0], q[1]]);
    return { pts, x0: Math.min(...pts.map((q) => q[0])), y0: Math.min(...pts.map((q) => q[1])), x1: Math.max(...pts.map((q) => q[0])), y1: Math.max(...pts.map((q) => q[1])) };
  });
}
/** Whether (x, y) (u) lies in a masonry foot or within `pad` of one. */
export function inMasonry(x: number, y: number, pad = MASONRY_CLEAR): boolean {
  for (const m of MASONRY) {
    if (x < m.x0 - pad || x > m.x1 + pad || y < m.y0 - pad || y > m.y1 + pad) continue;
    let on = false, d = Infinity;
    for (let i = 0, j = m.pts.length - 1; i < m.pts.length; j = i++) {
      const [ax, ay] = m.pts[j], [bx, by] = m.pts[i];
      if ((by > y) !== (ay > y) && x < ((ax - bx) * (y - by)) / (ay - by) + bx) on = !on;
      const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey, t = l2 ? Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2)) : 0;
      d = Math.min(d, Math.hypot(x - ax - ex * t, y - ay - ey * t));
    }
    if (on || d < pad) return true;
  }
  return false;
}
/** Drops the cards (roots x, y, z with z the plan's second axis; fans three each, the first its width u) rooted in masonry or within MASONRY_CLEAR and half their width of it, in place. */
export function keepOutOfMasonry(roots: number[], fans: number[]) {
  if (!MASONRY.length) return;
  let w = 0;
  for (let k = 0; k < roots.length / 3; k++) {
    if (inMasonry(roots[k * 3], roots[k * 3 + 2], MASONRY_CLEAR + fans[k * 3] / 2)) continue;   // (a wide clump keeps half its width off too)
    for (let c = 0; c < 3; c++) { roots[w * 3 + c] = roots[k * 3 + c]; fans[w * 3 + c] = fans[k * 3 + c]; }
    w++;
  }
  roots.length = fans.length = w * 3;
}
/** How tall open country's grass stands at (x, y) u, 0 cropped to 1 rank: the shader's tfTall, sum for sum. */
export function tallAt(x: number, y: number): number {
  const fr = (v: number) => v - Math.floor(v);
  const h = (i: number, j: number) => { const a = fr(i * 0.1031), b = fr(j * 0.1031), d = a * (b + 33.33) + b * (a + 33.33) + a * (a + 33.33); return fr((a + b + 2 * d) * (a + d)); };
  const n = (u: number, v: number) => { const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b); return (h(i, j) * (1 - s) + h(i + 1, j) * s) * (1 - t) + (h(i, j + 1) * (1 - s) + h(i + 1, j + 1) * s) * t; };
  return smooth(0.38, 0.72, n(x * 0.16 + 31, y * 0.16 + 31) * 0.7 + n(x * 0.43 + 11, y * 0.43 + 11) * 0.3);
}
/** u from each cell to a worn path, a field's soil, paving or water (not the bare patches under trees, whose foot has its own ring), no further than `max`. */
function fromBare(F: NonNullable<typeof FIELDS>, max: number): Float32Array {
  const { nx, ny } = F, d = new Float32Array(nx * ny).fill(max), S = CELL, G = CELL * Math.SQRT2;
  for (let q = 0; q < d.length; q++) if (!F.lawn[q] || F.R[q] > 0.55 || F.soil[q] > 0.5) d[q] = 0;
  for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const q = j * nx + i; d[q] = Math.min(d[q], d[q - 1] + S, d[q - nx] + S, d[q - nx - 1] + G, d[q - nx + 1] + G); }
  for (let j = ny - 2; j > 0; j--) for (let i = nx - 2; i > 0; i--) { const q = j * nx + i; d[q] = Math.min(d[q], d[q + 1] + S, d[q + nx] + S, d[q + nx + 1] + G, d[q + nx - 1] + G); }
  return d;
}
export function marginGrass(): THREE.Group | null {
  const F = FIELDS;
  if (!F || !GROUND_U.grTuftOn.value) return null;
  const roots: number[] = [], fans: number[] = [];
  const step = 0.4;   // u: candidate spacing
  const bareAt = GROUND_U.grCountry.value && !GROUND_U.grLand.value ? fromBare(F, 3) : null;   // (a land of its own has grass by its own rules: land-look.ts)
  const slopes = (q: number, k: number) => joinedAt(F.x0 + ((q % F.nx) + 0.5) * CELL, F.y0 + (Math.floor(q / F.nx) + 0.5) * CELL, F.x0 + ((k % F.nx) + 0.5) * CELL, F.y0 + (Math.floor(k / F.nx) + 0.5) * CELL, F.top[q], F.top[k]);
  // a lawn cell beside q at about q's height (so grass can step over onto flat paving, not up a terrace's face)
  const lawnBeside = (i: number, j: number, q: number) => {
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= F.nx || b >= F.ny) continue;
      const k = b * F.nx + a;
      if (F.lawn[k] && Math.abs(F.top[k] - F.top[q]) < 0.1) return true;
    }
    return false;
  };
  // a lawn cell at an open drop's lip (a floored neighbour LIP_DROP m or more below, no wall or parapet between): the way down, or null
  const lipOut = (i: number, j: number, q: number): [number, number] | null => {
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= F.nx || b >= F.ny) continue;
      const k = b * F.nx + a;
      if (Number.isFinite(F.top[k]) && !F.walled[k] && !F.walled[q] && F.top[q] - F.top[k] >= LIP_DROP && !slopes(q, k)) return [di, dj];
    }
    return null;
  };
  for (let y = F.y0; y < F.y0 + F.ny * CELL; y += step) for (let x = F.x0; x < F.x0 + F.nx * CELL; x += step) {
    const jx = x + (hash(x, y) - 0.5) * step, jy = y + (hash(y + 3.1, x) - 0.5) * step;
    const i = Math.floor((jx - F.x0) / CELL), j = Math.floor((jy - F.y0) / CELL);
    if (i < 0 || j < 0 || i >= F.nx || j >= F.ny) continue;
    const q = j * F.nx + i;
    if (F.coped?.[q] || F.under[q] || (BALD.length && bald(jx, jy))) continue;
    if (SCREE_CELLS[q]) continue;   // (no tuft rooted in a fallen stone)
    // over the edge: the first strip of flat hard ground beside the lawn, so blades cross the line from both sides
    const over = !F.lawn[q] && lawnBeside(i, j, q);
    // a cliff's lip: a thick fringe of long grass rooted at the edge and leaning out over it, so the top's line is broken
    const lip = F.lawn[q] ? lipOut(i, j, q) : null;
    // (does the step go down away from the camera? its bank is hidden then)
    const u = q - F.nx, away = !!lip && !!GROUND_U.grCountry.value && u >= 0 && Number.isFinite(F.top[u]) && !F.walled[u] && F.top[q] - F.top[u] >= LIP_DROP && !slopes(q, u), pass = away && GROUND_U.grLand.value === 2;
    // (on the pass the turf has slipped off a step to its brim, land-look.ts landScarps, but a hidden step shows by nothing else than the grass on it)
    if ((!F.lawn[q] && !over) || F.R[q] > (bareAt ? 0.45 : 0.35) || F.soil[q] > 0.5 || (F.patch[q] > 0.45 && !pass)) continue;
    if (lip) {
      // (a country's low steps run down in a bank, kit-meadow-bank.ts: only a tuft here and there breaks its brim. But where
      // the step goes down away from the camera its bank is hidden and the brim is a ruled line across what lies below: rank grass there, in uneven clumps)
      const thick = vnoise(jx * 0.45 + 9, jy * 0.45);
      if (pass && vnoise(jx * 0.8 + 3, jy * 0.8) < 0.36) continue;   // (short gaps, or it would stand as a hedge)
      if (hash(jx * 2.9, jy * 1.9) < (away ? 0.4 - 0.6 * thick : GROUND_U.grCountry.value ? 1.3 - vnoise(jx * 0.3 + 9, jy * 0.3) : 0.2)) continue;
      const w = 0.6 + 0.35 * hash(jx, jy + 9.0) + (away ? 0.5 * thick : 0), h = w * ((away ? 0.65 : 0.85) + 0.35 * hash(jx + 4.0, jy));
      const sp = 2 * 4 + Math.floor(hash(jx + 1.3, jy + 5.1) * 4) + (pass ? 32 : 0);
      const out = away ? -0.12 : LIP_OUT;   // (rooted on the brim, its foot hides the line)
      roots.push(jx + lip[0] * out, F.top[q] * UPM, jy + lip[1] * out);
      fans.push(w, h, hash(jx + 2.2, jy) > 0.5 ? sp : -sp - 0.0001);
      continue;
    }
    const wall = !!F.dBuilt && F.dBuilt[q] < 1.8 && F.R[q] < 0.4 && vnoise(jx * 0.4 + 3, jy * 0.4) > 0.22;
    const foot = wall || (F.B[q] > 0.05 && F.G[q] > 0.3);             // round what stands on the lawn (a patch's ring just outside it), and at a house's wall
    // open country: grass stands only where its blades show past something: thick at the foot of things (as everywhere,
    // below), and by bare earth, where it thins into the painted lawn within a pace or two, farther in one stretch than the next
    if (bareAt && F.lawn[q] && !foot) {
      const lush = vnoise(jx * 0.23 + 31, jy * 0.23), edge = Math.max(1 - bareAt[q] / (0.9 + 1.8 * lush), 0);
      if (hash(jx * 1.7, jy * 2.3) > 0.83 * edge * (0.45 + 0.5 * lush)) continue;
      const tall = tallAt(jx, jy);
      const w = (0.5 + 0.35 * tall) * (0.8 + 0.4 * hash(jx, jy + 9.0)) * (1 + 0.35 * edge * lush);
      const sp = (hash(jx + 5.5, jy) < 0.35 + 0.4 * tall ? 2 : Math.floor(hash(jx + 7.0, jy) * 2)) * 4 + Math.floor(hash(jx + 1.3, jy + 5.1) * 4);
      roots.push(jx, F.top[q] * UPM, jy); fans.push(w, w * (0.7 + 0.3 * hash(jx + 4.0, jy)), hash(jx + 2.2, jy) > 0.5 ? sp : -sp - 0.0001);
      continue;
    }
    // a fight ground's edge: tufts on both sides of the line, thinning out onto the sand (groundArena frays the rest)
    const sandEdge = !!F.dArena && !!F.lawn[q] && F.dArena[q] < 1.0;
    const verge = over || sandEdge || (F.dHard[q] > 0.15 && F.dHard[q] < 1.1);   // the grass side of paving and walls
    const shoulder = F.dWear[q] > -0.1 && F.dWear[q] < 0.7;           // the outer edge of a worn path
    const headland = F.dSoil[q] > 0.05 && F.dSoil[q] < 0.9;          // uncut tufts round a field's soil
    if (!verge && !shoulder && !foot && !headland) continue;
    // broken into irregular runs with gaps (thinner over the edge)
    if (vnoise(jx * 0.55, jy * 0.55) < (over ? 0.55 : foot ? 0.32 : 0.4)) continue;
    if (hash(jx * 1.7, jy * 2.3) < 0.15) continue;
    const tall = Math.max(F.G[q], foot ? 0.6 : 0);
    // about the painted tuft's own proportions (its cell is square, the tuft 0.85 of it high), so it isn't squashed
    const w = 0.5 + 0.3 * hash(jx, jy + 9.0) + 0.25 * tall;
    const h = w * (0.7 + 0.25 * hash(jx + 4.0, jy)) * (verge && !over ? 1.1 : over ? 0.75 : 1);
    // sprite: short fans and clumps on verges, combed long clumps at the foot of things, sparse ones on a path's shoulder
    const row = over ? 3 : shoulder && !verge ? 3 : (foot || headland) && tall > 0.5 && hash(jx, jy + 2.0) > 0.4 ? 2 : Math.floor(hash(jx + 7.0, jy) * 2);
    const sp = row * 4 + Math.floor(hash(jx + 1.3, jy + 5.1) * 4);
    roots.push(jx, F.top[q] * UPM, jy);
    fans.push(w, h, hash(jx + 2.2, jy) > 0.5 ? sp : -sp - 0.0001);
  }
  // the hems: grass walked round each plant's outline, rooted just outside it, so its blades rise over the plant's foot
  for (const hm of F.hems) {
    const n = Math.max(6, Math.ceil((2 * Math.PI * hm.r) / 0.26));
    for (let k = 0; k < n; k++) {
      const a = ((k + hash(hm.x + k, hm.y) * 0.6) / n) * 2 * Math.PI, dx = Math.cos(a), dy = Math.sin(a);
      // further out on the camera's side (+z), where a plant's low leaves spill forward past its outline
      const near = Math.max(0, dy);
      const off = 0.02 + 0.3 * hash(hm.x * 1.3 + k, hm.y + 4.1) + near * (0.3 + 0.2 * hm.tall);
      let t = hm.r + 0.5;
      for (let it = 0; it < 8; it++) t -= hm.sd(hm.x + dx * t, hm.y + dy * t) - off;   // walk in to `off` outside the outline
      const jx = hm.x + dx * t, jy = hm.y + dy * t;
      const i = Math.floor((jx - F.x0) / CELL), j = Math.floor((jy - F.y0) / CELL);
      if (i < 0 || j < 0 || i >= F.nx || j >= F.ny) continue;
      const q = j * F.nx + i;
      if (!F.lawn[q] || F.R[q] > 0.35 || hash(jx * 2.1, jy * 1.3) < 0.12) continue;
      const w = 0.45 + 0.3 * hash(jx + 3.3, jy) + 0.2 * hm.tall;
      const h = w * (0.8 + 0.35 * hash(jx, jy + 6.6)) * (1 + 0.3 * near);
      const row = hash(jx + 5.5, jy) < 0.45 ? 2 : Math.floor(hash(jx + 7.0, jy) * 2);
      const sp = row * 4 + Math.floor(hash(jx + 1.3, jy + 5.1) * 4);
      roots.push(jx, F.top[q] * UPM, jy);
      fans.push(w, h, hash(jx + 2.2, jy) > 0.5 ? sp : -sp - 0.0001);
    }
  }
  // the steps' feet where they meet a lawn: a hem as round a plant's foot, its blades lapping over the last riser's
  // foot (rooted a little out on the lawn, never on the stone: the lawn must stand at the steps' floor's height there)
  for (const ft of FEET) {
    const big = (ft.s ?? 1) > 1, off = big ? 0.03 + 0.14 * hash(ft.x * 1.3, ft.y + 4.1) : 0.06 + 0.22 * hash(ft.x * 1.3, ft.y + 4.1), jx = ft.x + ft.nx * off, jy = ft.y + ft.ny * off;
    const i = Math.floor((jx - F.x0) / CELL), j = Math.floor((jy - F.y0) / CELL);
    if (i < 0 || j < 0 || i >= F.nx || j >= F.ny) continue;
    const q = j * F.nx + i;
    if (!ft.own && ((!ft.free && (!F.lawn[q] || Math.abs(F.top[q] - ft.h) > 0.15)) || F.R[q] > (ft.free ? 0.85 : 0.35) || hash(jx * 2.1, jy * 1.3) < 0.15)) continue;
    if (!ft.free && !ft.own && vnoise(jx * 0.7, jy * 0.7) < (big ? 0.08 : 0.2)) continue;   // in runs with gaps, not a hedge
    const w = (0.6 + 0.35 * hash(jx + 3.3, jy)) * (ft.s ?? 1), h = w * (0.85 + 0.4 * hash(jx, jy + 6.6));
    const row = hash(jx + 5.5, jy) < 0.45 ? 2 : Math.floor(hash(jx + 7.0, jy) * 2);
    const sp = row * 4 + Math.floor(hash(jx + 1.3, jy + 5.1) * 4);
    roots.push(jx, (ft.free || ft.own ? ft.h : F.top[q]) * UPM, jy);
    const kind = ft.own ? sp + 16 : sp;
    fans.push(w, h, hash(jx + 2.2, jy) > 0.5 ? kind : -kind - 0.0001);
  }
  // weeds in worn paving's joints: short fans and sparse tufts, a long clump in a missing stone's hole
  for (const wd of WEEDS) {
    if (F.coped?.[Math.floor((wd.y - F.y0) / CELL) * F.nx + Math.floor((wd.x - F.x0) / CELL)]) continue;
    const row = wd.long ? 2 : hash(wd.x + 1.1, wd.y) < 0.5 ? 0 : 3;
    const sp = row * 4 + Math.floor(hash(wd.x + 1.3, wd.y + 5.1) * 4);
    roots.push(wd.x, wd.h * UPM, wd.y);
    fans.push(wd.s, wd.s * (0.65 + 0.3 * hash(wd.x, wd.y + 6.6)), hash(wd.x + 2.2, wd.y) > 0.5 ? sp : -sp - 0.0001);
  }
  // never rooted in masonry: a kit-drawn wall's plinth (wallPlinth) stands out over the lawn, which the ground map
  // doesn't know, so a card rooted there pokes up through the stone
  keepOutOfMasonry(roots, fans);
  return (edgeGrass = roots.length ? tuftCards(roots, fans) : null);
}
/** The map's edge grass as last grown (marginGrass). */
let edgeGrass: THREE.Group | null = null;
/** Takes the map's edge grass out of a strip from (x0, z) to (x1, z), `half` u to each side: for what is built there after the map (view3d/shield-line.ts). */
export function clearEdgeGrass(x0: number, x1: number, z: number, half: number): void {
  for (const tile of (edgeGrass?.children ?? []) as THREE.Mesh[]) {
    const root = tile.geometry.getAttribute('aRoot'), fan = tile.geometry.getAttribute('aFan');
    for (let i = 0; i < root.count; i++) if (Math.abs(root.getZ(i) - z) < half && root.getX(i) > x0 && root.getX(i) < x1) { fan.setXY(i, 0, 0); fan.needsUpdate = true; }
  }
}

/** Edge grass standing at `roots` (x, y, z in scene u), each fan as marginMaterial's aFan has it: width u, height u, sprite (16 on: one on a river's bank, which takes no colour from the earth it stands on). */
export function tuftCards(roots: readonly number[], fans: readonly number[]): THREE.Group {
  const n = roots.length / 3;
  // one mesh a square of the map, each left out while it is out of view (a tuft is lit at its corners, seen or not) why: code/2026-12-18-edge-grass-in-tiles
  const tiles = new Map<string, number[]>();
  for (let i = 0; i < n; i++) {
    const k = `${Math.floor(roots[i * 3] / MARGIN_TILE)},${Math.floor(roots[i * 3 + 2] / MARGIN_TILE)}`, l = tiles.get(k);
    if (l) l.push(i); else tiles.set(k, [i]);
  }
  const pos = new THREE.Float32BufferAttribute(new Array(12).fill(0), 3), corner = new THREE.Float32BufferAttribute([-0.5, 0, 0.5, 0, 0.5, 1, -0.5, 1], 2);
  const all = new THREE.Group(); all.name = `margin-grass (${n})`;
  const three = (from: readonly number[], of: number[]) => new THREE.InstancedBufferAttribute(new Float32Array(of.flatMap((i) => from.slice(i * 3, i * 3 + 3))), 3);
  for (const of of tiles.values()) {
    const quad = new THREE.InstancedBufferGeometry();
    quad.setAttribute('position', pos); quad.setAttribute('aCorner', corner); quad.setIndex([0, 1, 2, 0, 2, 3]);
    quad.setAttribute('aRoot', three(roots, of)); quad.setAttribute('aFan', three(fans, of)); quad.instanceCount = of.length;
    // round the roots, and out past the tallest or widest tuft bent over by a walker and the strongest wind (the Wind knob's 6)
    const box = new THREE.Box3(), p = new THREE.Vector3(); let reach = 0;
    for (const i of of) { box.expandByPoint(p.fromArray(roots, i * 3)); reach = Math.max(reach, fans[i * 3], fans[i * 3 + 1]); }
    quad.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); quad.boundingSphere.radius += 3 * reach + 1;
    const mesh = new THREE.Mesh(quad, marginMaterial());
    mesh.receiveShadow = true; mesh.raycast = () => undefined; mesh.name = `margin-grass tile (${of.length})`;
    all.add(mesh);
  }
  return all;
}

// ---------------------------------------------------------------------------------------------------------------
// foot grass: a few tufts round each walker's feet on the lawn, so the soles are a little hidden in the grass. They stand
// on a fixed grid in the world and fade in only near someone's feet, so a wizard walks into grass that stays put rather
// than dragging a clump along. Short on mown lawn, taller in long grass; none on paving or worn paths.
// ---------------------------------------------------------------------------------------------------------------
const FOOT_MAX = 900, FOOT_STEP = 0.2;
let foot: { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; root: Float32Array; fan: Float32Array; fade: Float32Array } | null = null;
/** The foot grass's mesh (add it to the scene once; setGrassPushers refills it each frame). */
export function footGrass(): THREE.Mesh {
  if (foot) return foot.mesh;
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Array(12).fill(0), 3));
  geo.setAttribute('aCorner', new THREE.Float32BufferAttribute([-0.5, 0, 0.5, 0, 0.5, 1, -0.5, 1], 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const root = new Float32Array(FOOT_MAX * 3), fan = new Float32Array(FOOT_MAX * 3), fade = new Float32Array(FOOT_MAX);
  geo.setAttribute('aRoot', new THREE.InstancedBufferAttribute(root, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aFan', new THREE.InstancedBufferAttribute(fan, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aFade', new THREE.InstancedBufferAttribute(fade, 1).setUsage(THREE.DynamicDrawUsage));
  geo.instanceCount = 0;
  const mesh = new THREE.Mesh(geo, marginMaterial(true));
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.raycast = () => undefined; mesh.name = 'foot-grass';
  foot = { mesh, geo, root, fan, fade };
  return mesh;
}
/** The foot grass's tufts now showing, by grid cell: where, what, and how far faded in (eased, so none pops). */
const footShown = new Map<number, { x: number; y: number; z: number; w: number; h: number; sp: number; f: number; to: number }>();
let footLast = 0;
function fillFootGrass(list: readonly { x: number; z: number; r: number }[]) {
  const F = FIELDS;
  if (!foot) return;
  const now = performance.now(), dt = footLast ? Math.min(0.1, (now - footLast) / 1000) : 1;
  footLast = now;
  for (const t of footShown.values()) t.to = 0;
  if (F && GROUND_U.grTuftOn.value) for (const b of list) {
    // a ring round the feet, a little further toward the camera (+z). Tufts close in stand inside the robe and are
    // hidden by it, so a walker passes over them; the outer edge fades over a wide band, far from the feet.
    const rx = b.r * 1.5, rz = b.r * 1.3, cz = b.z + b.r * 0.3;
    for (let gz = Math.floor((cz - rz) / FOOT_STEP); gz <= Math.ceil((cz + rz) / FOOT_STEP); gz++)
      for (let gx = Math.floor((b.x - rx) / FOOT_STEP); gx <= Math.ceil((b.x + rx) / FOOT_STEP); gx++) {
        const x = (gx + 0.5 + (hash(gx, gz) - 0.5) * 0.8) * FOOT_STEP, z = (gz + 0.5 + (hash(gz + 7.7, gx) - 0.5) * 0.8) * FOOT_STEP;
        const e = Math.hypot((x - b.x) / rx, (z - cz) / rz);
        if (e > 1 || hash(gx * 1.9, gz * 2.7) < 0.3) continue;
        const key = gz * 100003 + gx, to = 1 - smooth(0.3, 1, e);
        const had = footShown.get(key);
        if (had) { had.to = Math.max(had.to, to); continue; }
        const i = Math.floor((x - F.x0) / CELL), j = Math.floor((z - F.y0) / CELL);
        if (i < 0 || j < 0 || i >= F.nx || j >= F.ny) continue;
        const q = j * F.nx + i;
        if (!F.lawn[q] || F.R[q] > 0.35 || F.soil[q] > 0.5 || F.patch[q] > 0.45) continue;
        const long = Math.min(1, F.G[q]), h = (0.4 + 0.25 * long) * (0.85 + 0.4 * hash(gx + 3.1, gz));
        const row = long > 0.5 && hash(gx, gz + 1.7) > 0.4 ? 2 : Math.floor(hash(gx + 5.3, gz) * 2), sp = row * 4 + Math.floor(hash(gx + 1.1, gz + 9.2) * 4);
        footShown.set(key, { x, y: F.top[q] * UPM + reliefAt(x, z, F.top[q] * UPM), z, w: h * 1.25, h, sp: hash(gx + 2.2, gz) > 0.5 ? sp : -sp - 0.0001, f: 0, to });
      }
  }
  // ease each toward its target over about half a second; drop the ones faded out
  let n = 0;
  const k = 1 - Math.exp(-dt / 0.16);
  for (const [key, t] of footShown) {
    t.f += (t.to - t.f) * k;
    if (t.to === 0 && t.f < 0.02) { footShown.delete(key); continue; }
    if (n >= FOOT_MAX) continue;
    foot.root.set([t.x, t.y, t.z], n * 3); foot.fan.set([t.w, t.h, t.sp], n * 3); foot.fade[n] = t.f;
    n++;
  }
  foot.geo.instanceCount = n;
  for (const a of ['aRoot', 'aFan', 'aFade']) (foot.geo.getAttribute(a) as THREE.InstancedBufferAttribute).needsUpdate = true;
}

// ---------------------------------------------------------------------------------------------------------------
// clouds: soft shadows drifting over the whole level, on every lit material
// ---------------------------------------------------------------------------------------------------------------
const CLOUD_GLSL = `
uniform float clOn, clT, clCover, clDark, clSize;
// what a cloud leaves of the sun and the sky at darkness 1, as powers of 2 (0.34, 0.41, 0.36 and 0.8, 0.86, 0.76)
const vec3 CL_SUN = vec3(-1.556393, -1.286304, -1.473931), CL_SKY = vec3(-0.321928, -0.217591, -0.395929);
${HEIGHT_PARS}${NOISE_GLSL}${TABLE_TEXEL}${TABLE_NOISE_GLSL}// 0 in sun to 1 under a cloud, at a world point (u)
float cloudShade(vec3 wp) {
  vec2 p = wp.xz / (19.0 * clSize) - vec2(0.93, 0.37) * clT * 0.08 / clSize;
  float n = clNt(p) * 0.55 + clNt(p * 2.07 + 3.7) * 0.3 + clNt(p * 4.3 + 9.1) * 0.15;
  float o = (0.5 - clCover) * 0.7;   // cover 0.5: the tuned band; 0 clear, 1 overcast
  return smoothstep(0.38 + o, 0.54 + o, n) * clOn;
}
uniform vec4 clSunD, clShadeK, clDap; uniform vec3 clSunL; uniform vec4 clFeet[4]; uniform vec3 clDapPave; uniform float clFill, clUpright, clSunK;
uniform float clWind, clBent;
// the baked map (lamp-bake.ts bakeContact) holds the contact map in its first clHtK.x, the drift shade from there to clHtK.z and
// the noise's table in the rest (clHtK.y half a row, so none reads another): at a world point, and at a point on y = 0 along the sun
vec4 clHtTex(vec2 xz) { vec2 t = (xz - clHBox.xy) * clHBox.zw; return textureLod(clHt, vec2(t.x, clamp(t.y * clHtK.x, clHtK.y, clHtK.x - clHtK.y)), 0.0); }
float clDriftAt(vec2 q) {
  vec2 t = (q - clHBox.xy + ${DRIFT_MARGIN.toFixed(1)}) / (1.0 / clHBox.zw + 2.0 * ${DRIFT_MARGIN.toFixed(1)});
  return textureLod(clHt, vec2(t.x, clamp(mix(clHtK.x, clHtK.z, t.y), clHtK.x + clHtK.y, clHtK.z - clHtK.y)), 0.0).r;
}
const float PAVE_DRIFT = 0.45;   // how much of the trees-out-of-view shade a court or plaza takes, against open lawn's 1
float clSh = 0.0;   // how shaded the sun's shadow left this point (clShadow sets it), for the cool fill on shaded ground
${DRIFT_GLSL}// leaf shade: trees out of view cast their crowns along the sun, so the pattern is looked up where the sun's ray through
// the point meets y = 0, and ground and walls share one shadow; it drifts in patches and sways. x: 0 in sun to 1 under
// leaves; y: how much of a gap between leaves in a patch under trees the point lies in (a sun pool). With clDapPave.y, only
// where the height bake's canopy (lamp-bake.ts bakeContact, b) says leaves could hang: near trees and on open ground, not
// in courts. soft: a softer edge to the leaf clusters (paving gets a hint, lawns the whole pattern)
vec2 leafShade(vec3 wp, float soft, float lawn) {
  vec3 s = clSunL; float sy = max(s.y, 0.15), sz = clShadeK.z;
  vec2 q = wp.xz - s.xz / sy * wp.y, sa = normalize(s.xz + vec2(1e-4, 0.0));
  // the pool: with the height map, where the crowns' shadows fall (its b, 1 at a pool's core, fading out at its rim; a
  // face a little off the ground looks a step toward the sun); without the map, the drifting masses at half strength.
  // On lawns at clDapPave.z, the cast shadows of trees out of view (clDrift) as their own layer: solid shade inside, its
  // edge eaten into leaf shapes by the same clusters, a few sun flecks through the crowns; it crosses paths beside a
  // lawn (at the paving's strength); a plaza or a walled court takes it at PAVE_DRIFT (why: code/2026-12-17-raking-drift-shade)
  float cb, dm = 0.0;
  if (clShadeK.y > 0.0 && clDapPave.y > 0.0) {
    vec2 ht = clHtTex(wp.xz + s.xz / sy * 0.6).ba;
    cb = ht.x;
    if (clDapPave.z > 0.0) {
      // the open mask, blurred over about 4 u in the bake (lamp-bake.ts bakeContact), so a mass thins out across the
      // mask's edge instead of ending on it in a straight line
      // off the lawn (lawn 0: paving, walls) a court or plaza near open ground or under the crowns' pools keeps a share of
      // it too, as the repaints dapple them; a court shut away from both stays clean (big paving reads dirty under it)
      float op = max(smoothstep(0.15, 0.7, ht.y), (1.0 - lawn) * PAVE_DRIFT * max(smoothstep(0.0, 0.15, ht.y), smoothstep(0.0, 0.3, cb)));
      if (op > 0.0) dm = clDriftAt(q) * clDapPave.z * op;
    }
  } else cb = 0.5 * clDrift(q, sz, sa);
  if (cb <= 0.0 && dm <= 0.0) return vec2(0.0);
  vec2 a = normalize(s.xz + vec2(1e-4, 0.0)), b = vec2(-a.y, a.x);
  vec2 sway = vec2(sin(clWind * 0.9 + q.y * 0.07), cos(clWind * 0.7 + q.x * 0.05)) * 0.12;
  // leaf clusters of mixed size (about 0.5 to 2 u at size 1), drawn out a little along the sun (clDap.x) and clDap.w
  // across. The scale is the same everywhere: a scale that varies over the ground shears the pattern into rings
  vec2 l = (vec2(dot(q, a) * sy * 1.1 / clDap.x, dot(q, b)) + sway) / (0.9 * sz * clDap.w);
  float lv = clNt(l * 0.5 + 2.9) * 0.4 + clNt(l) * 0.3 + clNt(l * 2.1 + 7.1) * 0.2 + clNt(l * 4.7 + 3.3) * 0.1;
  // a tree's pool: dense at its core, breaking up to scattered clusters at its rim (clDap.z: more leaf everywhere)
  float th = mix(0.72, 0.3, cb) - clDap.z, e = mix(0.13, 0.085, cb) + 0.04 * soft;   // softer where the pool thins out
  float lfIn = smoothstep(th - e, th + e, lv), pl = cb > 0.0 ? lfIn * smoothstep(0.0, 0.2, cb) : 0.0;
  // a drift mass: the leaf clusters bite its blurred edge (wider bites on paving's soft hint); inside, sun flecks where
  // the clusters part most, about one patch in six
  // a finer leaf layer (about a third the clusters' size) breaks the mass into dapple, not a soft blot: its edge bitten
  // finer and small sun flecks scattered through it. Every edge here is wide, as the light round a leaf far above is: hard
  // patches of two greens read as two surfaces fighting (why: code/2026-12-23-one-leaf-pattern-everywhere)
  float lv2 = clNt(l * 2.6 + 5.3) * 0.6 + clNt(l * 5.3 + 1.7) * 0.4;
  float dl = smoothstep(0.22, 0.68 + 0.06 * soft, dm + 0.8 * (lv - 0.5) + 0.3 * (lv2 - 0.6)), fl = max(smoothstep(0.54, 0.8, lv), 0.7 * smoothstep(0.48, 0.78, lv2)) * smoothstep(0.45, 0.9, dm);
  dl *= (1.0 - 0.75 * fl) * mix(0.78, 1.0, smoothstep(0.32, 0.5, lv));   // (and thinner leaf between the clusters)
  return vec2(max(pl, 0.9 * dl) * clShadeK.x, max(cb * (1.0 - lfIn), 0.7 * fl));   // holes in the crowns let flecks of sun through
}
float clHtAt(vec2 xz) { return clHtTex(xz).r; }
// a wizard's own shade, which the height bake can't see (they move): soft round its feet and drawn out away from the
// sun about a wizard's height, so it stays grounded in leaf shade (where its cast shadow is lost) and reads in the sun.
// One foot (0 when unset), then all four by constant indices.
float footShade(vec3 wp, vec4 f) {
  if (f.w <= 0.0) return 0.0;
  vec2 shD = -normalize(clSunD.xz + vec2(1e-4, 0.0)), rel = wp.xz - f.xy;
  float along = clamp(dot(rel, shD), 0.0, 3.0);   // about a wizard's height out on the ground from a low sun
  float k = (1.0 - smoothstep(0.3, 1.0, length(rel - shD * along) / f.w)) * (1.0 - 0.3 * along / 3.0);
  return k * (1.0 - smoothstep(1.5, 3.0, abs(wp.y - f.z)));   // (the drawn ground can sit a little off the walked height)
}
float feetShade(vec3 wp, vec3 n) {
  if (n.y < 0.3) return 0.0;
  return max(max(footShade(wp, clFeet[0]), footShade(wp, clFeet[1])), max(footShade(wp, clFeet[2]), footShade(wp, clFeet[3])));
}
// contact shade, 0 to 1, from the heights seen from above: ground under the foot of what stands round it (baked into
// the map's g by lamp-bake.ts bakeContact, for the surface the map sees; a face well under that surface, below an
// overhang, counts as fully in), and an upright face toward its own foot
float clUnder(vec2 p, float y) { vec2 t = clHtTex(p).rg; return mix(t.y, 1.0, smoothstep(0.5, 1.6, t.x - y)); }
float contactShade(vec3 wp, vec3 n) {
  float up = clamp(n.y, 0.0, 1.0), o = 0.0, foot = 0.0;
  vec2 p = wp.xz + n.xz * 0.7;
  if (up > 0.3) {
    // (on a generated land the shade comes in with the height overhead, and is read at four places round the point: the
    // map is coarse there, and a hard step printed the outline of every eave and awning on the open ground. why: code/2026-12-27-foot-shade-on-bent-ground)
    if (clBent > 0.5) o = 0.25 * (clUnder(p + vec2(0.5, 0.2), wp.y) + clUnder(p + vec2(-0.2, 0.5), wp.y) + clUnder(p + vec2(-0.5, -0.2), wp.y) + clUnder(p + vec2(0.2, -0.5), wp.y));
    else { vec2 t = clHtTex(p).rg; o = wp.y < t.x - 0.6 ? 1.0 : t.y; }
  }
  // a wall's foot: the ground is the lower of two lookups out from the face, as the coarse height map carries a
  // wall's own height (or a ledge's) a texel out
  if (up < 0.7) { float h = wp.y - min(clHtAt(p), clHtAt(wp.xz + n.xz * 2.2)); foot = h > -0.25 ? 1.0 - smoothstep(0.0, 1.5, h) : 0.0; }
  return mix(foot, o, smoothstep(0.3, 0.7, up)) * clShadeK.y;
}
${SNOW_GLSL}`;
/** The wide disc: a spiral of 24, closer together toward the middle, so the edge fades out at its rim. In widths of
 * clSoft.x. The first 8 are the ones found by a random search to miss little of a straight edge or a thin bar crossing the disc (at most
 * 5 of the 24). why: code/2026-12-22-smooth-soft-shadow */
const CL_DISC = [0, 4, 5, 6, 7, 8, 9, 10, 1, 2, 3, ...Array.from({ length: 13 }, (_, i) => i + 11)].map((i) => {
  const a = i * 2.399963, r = 1.2 * Math.sqrt(1 - Math.sqrt(1 - (i + 0.5) / 24));
  return `vec2(${(Math.cos(a) * r).toFixed(5)}, ${(Math.sin(a) * r).toFixed(5)})`;
}).join(', ');
// a far-cast shadow's soft edge. The point itself and a third of the lookups of a wide disc come first: where they agree,
// the point is plainly lit or plainly shaded, and that's the answer (most of the screen). Near an edge it takes the rest
// of the disc for a wide shadow (clSoft.x, in the map's uv from a width in u, so the edge is as wide on every shadow
// quality) and five lookups at the sun's own radius for a tight one, and blends them by the share of the casters the
// first third met that still shade it with the surface lifted 4 u toward the sun. The court's range shadow lands with an
// edge about a stone wide while a wizard's, a cornice's or a buttress's stays tight.
const CL_SHADOW_GLSL = `
#if defined( SHADOWMAP_TYPE_PCF ) && NUM_DIR_LIGHT_SHADOWS > 0
uniform vec2 clSoft;
// the wide disc's lookups, worked out once (CL_DISC). why: code/2026-12-22-smooth-soft-shadow
const vec2 clDisc[24] = vec2[24](${CL_DISC});
// one lookup, with zero gradients: Direct3D then really skips what an early return skips, and the vertex stage can
// compile it (textureLod it can't). why: code/2026-12-22-smooth-soft-shadow
float clTap(sampler2DShadow sm, vec3 p) { return textureGrad(sm, p, vec2(0.0), vec2(0.0)); }
float clShadow(sampler2DShadow sm, vec2 size, float inten, float bias, float rad, vec4 sc) {
  sc.xyz /= sc.w;
  #ifdef USE_REVERSED_DEPTH_BUFFER
  sc.z -= bias; float lift = clSoft.y;
  #else
  sc.z += bias; float lift = -clSoft.y;
  #endif
  if (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0 || sc.z > 1.0) return 1.0;
  // Three's narrow PCF disc, with a fixed angle instead of screen-space noise.
  if (clSoft.x <= 0.0) {
    float sum = 0.0;
    for (int i = 0; i < 5; i++) sum += clTap(sm, vec3(sc.xy + vogelDiskSample(i, 5, 0.0) * rad / size, sc.z));
    return mix(1.0, sum * 0.2, inten);
  }
  // Every lookup sits at a fixed angle, so neighbours agree and nothing crawls. why: code/2026-12-22-smooth-soft-shadow
  float q = clTap(sm, sc.xyz), s = 0.0;
  for (int i = 0; i < 8; i++) s += clTap(sm, vec3(sc.xy + clDisc[i] * clSoft.x, sc.z));
  if (s == 8.0 * q && (q == 0.0 || q == 1.0)) { clSh = 1.0 - q; return mix(1.0, q, inten); }
  #ifdef CL_NARROW   // (a surface that takes no more than these nine: tall-trunk.ts)
  s = (s + q) / 9.0; clSh = 1.0 - s; return mix(1.0, s, inten);
  #endif
  float near = 9.0 - s - q, high = 1.0 - clTap(sm, vec3(sc.xy, sc.z + lift * 4.0)), tight = 0.0;   // (near is above 0: all lit returned early)
  for (int i = 0; i < 8; i++) high += 1.0 - clTap(sm, vec3(sc.xy + clDisc[i] * clSoft.x, sc.z + lift * 4.0));
  for (int i = 8; i < 24; i++) s += clTap(sm, vec3(sc.xy + clDisc[i] * clSoft.x, sc.z));
  for (int i = 0; i < 5; i++) tight += clTap(sm, vec3(sc.xy + vogelDiskSample(i, 5, 0.0) * max(rad, 1.0) / size, sc.z));
  // (the wide shadow eased at both ends: a thin caster the first lookups missed is then too faint to show where it's skipped)
  s = mix(tight * 0.2, smoothstep(0.08, 0.92, s / 24.0), min(high / near, 1.0));
  clSh = 1.0 - s;
  return mix(1.0, s, inten);
}
#define CL_SHADOW clShadow
#else
#define CL_SHADOW getShadow
#endif
`;
/** The shade cloudify puts on a lit surface's `reflectedLight`: clouds, leaf shade, contact shade, upright faces (it reads `normal`, `diffuseColor`, `vViewPosition` and clShadow's clSh). */
const CLOUD_LIGHT = `{ // (the sun's light and the lamp map's: what the point lights give, as spells do, is put back at the end)
  #ifdef CL_POINTS
  reflectedLight.directDiffuse -= clPoints;
  #endif
  // a cloud takes most of the sun and some of the sky, and leaves what remains cooler
  vec3 clW = (cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz); float clS = cloudShade(clW);
  reflectedLight.directDiffuse *= mix(vec3(1.0), exp2(clDark * CL_SUN), clS); reflectedLight.directSpecular *= 1.0 - min(1.0, 0.8 * clDark) * clS;
  reflectedLight.indirectDiffuse *= mix(vec3(1.0), exp2(clDark * CL_SKY), clS);
  ${SNOW_LIGHT}
  #ifndef CL_CLEAR
  clSh *= clSunK;   // (without a sun, no side of anything is its shaded one)
  float clLf = 0.0;   // how far into leaf shade: a cast shadow inside it takes no extra sky (below), so it is never lighter than the leaf shade round it
  #ifndef CL_NO_LEAF
  if (clShadeK.x > 0.0) {
    #if defined(CL_LAWN) || defined(CL_NO_UPRIGHT)
    float pv = 1.0; vec2 lp = leafShade(clW, 0.0, 1.0);   // (the plants' cards as the lawn they stand in, or a clump reads lit inside the shade)
    #elif defined(CL_OVERGROWN)
    // a road the wood has grown over (stone-styles.ts damp): the grass on it as the lawn beside it, or the road's outline shows as a straight line; its slabs as paving
    float pv = stLaid > 0.5 ? min(clDapPave.x, 0.7) : 1.0; vec2 lp = leafShade(clW, 0.0, 1.0);
    #else
    // paving, walls and props: a shallower hint at clDapPave.x, its edge softer as it gets shallower (pave 1: as the lawn)
    float pv = min(clDapPave.x, 0.7); vec2 lp = leafShade(clW, min(1.0, 3.0 * (1.0 - pv)), 0.0);   // (never past 0.7 of the lawn's: the road stays readable)
    #endif
    #if defined(CL_FOOT) && defined(P_STONE)
    lp *= 1.0 - smoothstep(6.0, 7.5, vFoot);   // (a building's stone, building/surface.ts leafless, by its height over its ground: a tower's head and a high roof stand over the crowns)
    #endif
    // leaf shade keeps a cool share of the sun (blue-green on grass, lavender on stone), deeper at its core by clShadeK.w;
    // the gaps between leaves in a patch are hot sun pools (clDap.y), and held
    // under 1.6 times the sun so a pool on the brightest grass doesn't burn out to white
    float pool = min(lp.y * clDap.y * pv, 0.6), lf = lp.x * pv; clLf = lf;   // (on paving at its hint's strength, like the shade)
    // a fleck is the sun's own warmth: deeper gold than the open ground around it, not a white burn
    reflectedLight.directDiffuse *= mix(vec3(1.0) + pool * vec3(1.0, 0.82, 0.5), vec3(0.16, 0.3, 0.56) * (1.0 - 0.45 * clShadeK.w), lf); reflectedLight.directSpecular *= 1.0 - lf;
    #ifdef CL_LAWN_CARD
    reflectedLight.directDiffuse *= mix(vec3(1.0), mix(vec3(1.14, 1.0, 0.64), vec3(1.0), lf), grOpen() ? 1.0 : 0.0);   // (open country's standing grass, as the lawn it stands in)
    #endif
    #ifdef CL_OVERGROWN
    if (stLaid < 0.5)
    #endif
    #if defined(CL_LAWN) || defined(CL_OVERGROWN)
    reflectedLight.directDiffuse *= mix(vec3(1.14, 1.0, 0.64), vec3(1.0), lf);   // the lawn in sun: bright golden yellow-green, not lime (its shade stays blue-green)
    #endif
    reflectedLight.indirectDiffuse *= (1.0 - (0.2 + 0.25 * clShadeK.w) * lf) * mix(vec3(1.0), vec3(0.7, 0.94, 1.15), lf); }   // its sky cool too: blue-green shade on grass, not darkened olive
  #endif
  if (clShadeK.y > 0.0) { float ct = contactShade(clW, inverseTransformDirection(normal, viewMatrix));
    reflectedLight.indirectDiffuse *= 1.0 - 0.8 * ct; reflectedLight.directDiffuse *= 1.0 - 0.45 * ct;
    float ft = feetShade(clW, inverseTransformDirection(normal, viewMatrix));   // most of the sun, some of the sky
    reflectedLight.directDiffuse *= 1.0 - 0.9 * ft; reflectedLight.indirectDiffuse *= 1.0 - 0.45 * ft; }
  #ifndef CL_NO_UPRIGHT
  if (clUpright > 0.0) {   // upright faces in shade (walls, cliffs) see half the sky and the ground's bounce: keep them darker,
    // and those the sun only grazes too, so a face turned from the sun reads as a face, not as lit as the ground
    vec3 clNw = inverseTransformDirection(normal, viewMatrix);
    float clUp = clUpright * (1.0 - smoothstep(0.3, 0.7, clNw.y)), clAway = 1.0 - smoothstep(0.15, 0.6, dot(clNw, clSunD.xyz));
    reflectedLight.indirectDiffuse *= 1.0 - clUp * mix(0.5, max(clSh, clAway), clSunK); reflectedLight.directDiffuse *= 1.0 - clUp * clAway; }
  #endif
  #if defined( SHADOWMAP_TYPE_PCF ) && NUM_DIR_LIGHT_SHADOWS > 0
  // shaded dark ground takes more of the blue sky, so a shadow on dark setts reads cool and luminous like the lawn's, not black;
  // pale ground in shade loses some sky to its caster instead, so sun and shade on the flags stay apart
  float clDk = 1.0 - smoothstep(0.05, 0.16, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)));   // dark (linear) albedo: the setts, not the flags
  reflectedLight.indirectDiffuse *= 1.0 + clSh * (1.0 - clLf) * smoothstep(0.5, 0.9, inverseTransformDirection(normal, viewMatrix).y) * mix(vec3(-0.3), clFill * vec3(0.92, 0.92, 1.0), clDk);
  #endif
  #endif
  #ifdef CL_POINTS
  reflectedLight.directDiffuse += clPoints;
  #endif
}`;
const cloudy = new WeakSet<THREE.Material>();
/** `to` was copied from `from`, shader change and all: whatever cloudify already gave that one isn't put in twice (a shader with both doesn't compile). */
export function cloudedAs(from: THREE.Material, to: THREE.Material): void {
  if (cloudy.has(from)) cloudy.add(to);
  moodLitAs(from, to);
}
/** Let every lit material under root take the clouds' shadow on its sunlight (after any shader change it already makes). */
export function cloudify(root: THREE.Object3D) {
  const feet = !!settledLand();
  followGround(root);
  root.traverse((o) => {
    const mats = (o as THREE.Mesh).material;
    if (!mats) return;
    for (const m of Array.isArray(mats) ? mats : [mats]) {
      if (cloudy.has(m)) continue;
      if (!(m as THREE.MeshStandardMaterial).isMeshStandardMaterial && !(m as THREE.MeshLambertMaterial).isMeshLambertMaterial && !(m as THREE.MeshPhongMaterial).isMeshPhongMaterial) continue;
      cloudy.add(m);
      // `clear`: a river's middle, drawn solid but water all the same; `lies`: a see-through layer on the ground (spell-marks.ts), which takes the lawn's own shade
      const lies = !!m.userData.lies, clear = !lies && (m.transparent || !!m.userData.clear);
      const prev = m.onBeforeCompile, key = programKey(m);
      m.onBeforeCompile = (sh, r) => {
        prev.call(m, sh, r);
        Object.assign(sh.uniforms, CLOUD_U, SNOW_U);
        // cards lit in their vertex stage (card-light.ts) take all of it there (leaves and edge grass: rounded or upward normals, so never upright shade)
        if (sh.vertexShader.includes(CARD_LIGHT_SHADE)) {
          sh.vertexShader = `#define CL_NO_UPRIGHT\n${sh.vertexShader}`.replace('#include <common>', `#include <common>\n${CLOUD_GLSL}\n${SNOW_CARD.pars}`)
            .replace(CARD_LIGHT_PARS, inVertex(CL_SHADOW_GLSL)).replace('getShadow( directionalShadowMap[ i ]', 'CL_SHADOW( directionalShadowMap[ i ]')
            .replace(CARD_LIGHT_SHADE, `${CLOUD_LIGHT}\n${SNOW_CARD.vertex}`);
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${SNOW_CARD.pars}`).replace('#include <opaque_fragment>', SNOW_CARD.fragment);
          return;
        }
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${CLOUD_GLSL}`)
          .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
            ${CLOUD_LIGHT}`);
        // see-through surfaces (the water) take the clouds but not the leaf or contact shade
        if (clear) sh.fragmentShader = `#define CL_CLEAR\n${sh.fragmentShader}`;
        else if (lies || sh.fragmentShader.includes('GR_SHADOW')) sh.fragmentShader = `#define CL_LAWN\n${sh.fragmentShader}`;
        if (!clear) sh.fragmentShader = sh.fragmentShader.replace(/#include <lights_(physical|lambert|phong)_fragment>/, `${SNOW_ALBEDO}\n$&`);
        // on a settled land (settled.ts), what stands on the ground takes its colour at the foot; the floors themselves (they read the cache already) don't
        if (feet && !clear && !lies && !sh.fragmentShader.includes('grBkTex')) {
          Object.assign(sh.uniforms, CACHE_U, { grFeet: GROUND_U.grFeet });
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float grFeet;\n${CACHE_GLSL}${SETTLED_LOOKS}`)
            .replace(/#include <lights_(physical|lambert|phong)_fragment>/, `${SETTLED_FEET}\n$&`);
        }
        // the sun's shadow softens with its caster's height (clShadow); a lawn has its own (softLawnShadow) and keeps it
        const dir = 'getShadow( directionalShadowMap[ i ]';
        if (!clear && sh.fragmentShader.includes('#include <lights_fragment_begin>') && THREE.ShaderChunk.lights_fragment_begin.includes(dir))
          sh.fragmentShader = sh.fragmentShader
            .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${CL_SHADOW_GLSL}`)
            .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(dir, 'CL_SHADOW( directionalShadowMap[ i ]'));
      };
      m.customProgramCacheKey = () => `${key()}|cl${clear ? 1 : lies ? 2 : 0}${feet ? 'f' : ''}`;
      m.needsUpdate = true;
      moodLit(m);   // and the mood's local light (mood.ts)
    }
  });
}
