/**
 * A building as data, and its shape as plain geometry (no three.js here, so it runs in tests and on the server).
 * A building is a list of volumes: each a convex footprint on the grid, pulled from `base` to `top` (metres), with a
 * roof. Volumes overlap freely; nothing is cut. Plan coordinates are (x, y) in cells, y growing to the south; shapes
 * come out in metres as [x, y, up]. why: code/2026-12-06-building-volumes
 */
import type { Course, Piers, Profile, Stone } from './trim';
import type { Feature } from './features';

export type Pt = [number, number];
export type V3 = [number, number, number];
export type RoofKind = 'flat' | 'hip' | 'gable' | 'shed';
export type Roof = {
  kind: RoofKind;
  /** degrees from flat */
  pitch: number;
  /** gable: the way the ridge runs */
  axis?: 'x' | 'y';
  /** shed: the footprint edge the low side sits on */
  edge?: number;
  /** metres the roof reaches past the wall at its low edges, and at its gable ends */
  eave: number; verge: number;
  /** metres of roof slab */
  thick: number;
  /** false: the roof takes no notice of taller volumes beside it (see leans) */
  lean?: boolean;
  /** false: a sloped roof stays at the wall top where it would otherwise be raised to sit on the cornice (trim.ts roofLift) */
  sit?: boolean;
  /** capping along the ridges and hips, this many metres wide (roofs.ts); none when absent or 0 */
  cap?: number;
  /** finials this many metres tall on the roof's peaks and gable ends; none when absent or 0 */
  finial?: number;
  /** a raking cornice this many metres deep under the roof's edge up each gable; none when absent or 0 */
  rake?: number;
  /** a round emblem this many metres across in the middle of each gable; none when absent or 0 */
  emblem?: number;
  /** the emblem is a painted cut-out twice as wide as tall, `emblem` metres wide, in place of the round boss: the name of its picture (textures/decor/emblem-*.png); true is 'emblem-book' */
  emblemArt?: boolean | string;
  /** how far up its gable the emblem's middle sits, 0 the foot to 1 the peak (about a third unless given) */
  emblemAt?: number;
  /** a carved frieze (mats.frieze, a painting repeated along each side): on a pitched roof's slab, its level sides under the roofing's lip; on a flat top, a parapet round its edge two and a half times as tall as the slab is thick (half a metre at least) */
  frieze?: boolean;
  dormers?: Dormers[];
};
/**
 * A set of gable dormers: `count` of them evenly along each eave wall named in `walls` (all eave walls when absent),
 * each `width` wide with side walls `height` tall, its front standing `back` metres in from the wall line, under its
 * own little roof at `pitch` degrees. Its front holds a glazed window under a round head with a keystone, rising into its gable, unless `window` is false.
 */
export type Dormers = { id: string; name: string; walls?: number[]; count: number; width: number; height: number; back: number; pitch: number; window?: boolean; hidden?: boolean };
/**
 * `group`: the name of the group it belongs to, if any; a group's volumes are selected and moved as one. `style`: the
/** Stairs down from a volume's top on the walls named (edges of the wound footprint), turning the corner between two of them: each step `tread` metres deep and about `rise` high (the rise is evened out over the height). */
export type Steps = { walls: number[]; tread: number; rise: number };
/**
 * A set of windows or doors (openings.ts): `count` of them evenly along each wall named in `walls` (every wall when
 * absent), each `width` by `height` metres over all with its foot `sill` metres above the volume's base, under a flat,
 * round or pointed head. `depth`: how far the pane sits back in the wall; `frame`: the frame's width; `mullions`:
 * upright bars dividing it; `transom`: a cross bar this far above the sill (none when absent or 0); `hood`: a hood
 * moulding over the head and a sill under a window; `rows` and `every`: repeated up the wall, a row per storey. `shift`: the whole row moved this many metres along
 * the wall. `place` 'bays': `count` in each bay between the wall's piers, in place of along the whole wall; `bayEvery`: then only every this-many-th bay, counted so the middle bay is one. `tracery`: under an
 * arched head each light gets its own arch, with a ring over two of them. `head` 'low' is a blunt point. `shafts`: the hood moulding in two orders, running on down both sides to the foot. `keystone`: a gilt keystone at the arch's point. `room`: a lit room set back behind the pane. `panel`: a plaque this tall under a window, a painted gilt panel sunk into an apron of dressed stone that hangs from the sill; `panelWide`: how far it reaches past the window on each side (none when absent or 0).
 */
export type Openings = { id: string; name: string; kind: 'window' | 'door'; /** keeps its place where another set's opening would overlap it */ first?: boolean; walls?: number[]; count: number; width: number; height: number; sill: number; head: 'flat' | 'round' | 'pointed' | 'low'; depth: number; frame: number; mullions: number; transom?: number; hood?: boolean; shafts?: boolean; keystone?: boolean; rows?: number; every?: number; shift?: number; place?: 'wall' | 'bays'; bayEvery?: number; tracery?: boolean; room?: boolean; panel?: number; panelWide?: number; hidden?: boolean };
/**
 * A volume standing on columns (columns.ts): open below a beam `beam` metres deep at its top, with columns `width`
 * across about every `spacing` metres along the walls named in `walls` (every wall when absent), round or square.
 */
/** `spacing`: about this far from one stop to the next along a wall; 0 puts stops at the wall's ends only. `cluster`: how many columns stand together at each stop (one unless given), where the wall has room. `paired`: the old way to say cluster 2 with spacing 0. `pedestal`: each column stands on a square block this tall. `capitals`: each is crowned by a carved gilt capital (mats.capital). */
export type Colonnade = { walls?: number[]; spacing: number; width: number; round: boolean; beam: number; cluster?: number; paired?: boolean; pedestal?: number; capitals?: boolean };
/**
 * `group`: the name of the group it belongs to, if any; a group's volumes are selected and moved as one. `style`: the
 * name of the building's stonework style it wears in place of its own courses and piers. `steps`: stairs down from its
 * top to its base. `openings`: its windows and doors. `colonnade`: it stands on columns
 * (and then has no openings). `features`: towers, chimneys, cross gables, a raised ridge, a porch (features.ts), grown into
 * volumes of their own when drawn; such a grown volume names the one it grew from in `of`, and is never saved.
 */
export type Volume = { /** a chimney's stack or pot (features.ts), which a look lays in its chimney stone */ stack?: boolean; id: string; name: string; group?: string; poly: Pt[]; base: number; top: number; roof: Roof; courses?: Course[]; piers?: Piers[]; style?: string; steps?: Steps; openings?: Openings[]; colonnade?: Colonnade; arcade?: Arcade; passages?: Passage[]; paint?: Record<string, string>; features?: Feature[]; of?: string };
/**
 * An open arcade (arcade.ts): the volume is hollow, its walls `thick` metres thick, and the walls named in `walls`
 * (every wall when absent) open in arches down to the base, a pier between each two: about one arch every `bay`
 * metres, piers `pier` wide (the end ones at least the wall's thickness and a bit, so an arch never runs into the
 * wall it meets). Each arch springs `spring` metres above the base under a round, pointed or low head (lowered to fit
 * under the wall top when it would not). `hood`: a moulding round each head on the outside; `impost`: a block on
 * each pier where its arch springs; `keystone`: a gilt keystone at each crown. Walked through: only the piers and the
 * unopened walls stand in the way (compile.py). No windows or doors on its arcaded walls (they would stand in the arches).
 */
export type Arcade = { walls?: number[]; bay: number; pier: number; thick: number; spring: number; head: 'round' | 'pointed' | 'low' | 'flat'; hood?: boolean; impost?: boolean; keystone?: boolean };
/**
 * A gate passage (arcade.ts): an arched way straight through the volume, entering by wall `wall` (an edge of the
 * wound footprint) at its middle moved `shift` metres along it, `width` wide and `height` tall to the crown, out
 * through whichever wall it meets on the far side. A vaulted tunnel joins the two arches; `hood` and `keystone` dress
 * both faces as an arcade's arches. The volume is solid either side of it and walked through it (compile.py).
 * A grand entrance (arcade.ts portal): `orders` rings of archivolt round the head on both faces, the innermost standing
 * proudest, each on a jamb shaft with a gilt capital at the springing; `ribs`: a transverse rib under the vault about
 * every this many metres; `lamps`: a warm lamp on each side wall between the ribs. Dressing only: none of it narrows the way.
 */
export type Passage = { id: string; name: string; wall: number; shift?: number; width: number; height: number; head: 'round' | 'pointed' | 'low' | 'flat'; hood?: boolean; impost?: boolean; keystone?: boolean; orders?: number; ribs?: number; lamps?: boolean; hidden?: boolean };
/**
 * The parts of a volume that can be painted, by key, and what each is called. `paint` on a volume names a paint
 * (surface.ts paints()) for any of them; a part with none wears what it is built with.
 */
export const PAINTABLE: [string, string][] = [['w:walls', 'Walls'], ['w:gable', 'Gables'], ['r:roof', 'Roof'], ['k:columns', 'Columns'], ['k:capitals', 'Capitals'], ['r:rake', 'Raking cornice'], ['r:cap', 'Ridge capping'], ['r:finial', 'Finials']];
/** m: a flat-headed arcade no thicker than this is a roof on timber posts: an open shed or a porch, drawn as such in a look (dress.ts posts). */
export const POSTS = 0.45;
export const onPosts = (v: Volume) => !!v.arcade && v.arcade.thick <= POSTS && v.arcade.head === 'flat';
/** The height a volume is solid from: its base, or its beam's underside when it stands on columns, or its top on posts (open below, so it hides nothing there). */
export const solidFrom = (o: Volume) => (onPosts(o) ? o.top : o.colonnade ? Math.max(o.base, o.top - o.colonnade.beam) : o.base);
export type Camera = { pos: V3; target: V3; fov: number };
/** A spot on the concept picture (0..1 across, 0..1 down) matched to the same spot on the building, in the editor view's space; the camera is lined up from four or more (align.ts). */
export type Match = { img: [number, number]; at: V3 };
/**
 * `profiles`: the building's own mouldings, by name; one named as a shared or built-in one (trim.ts) replaces it here.
 * `styles`: named sets of stonework that volumes wear by name, so one change reaches every volume wearing it.
 */
/**
 * A building that is a range piece (range.ts): stood in a scene with its own length, storeys and roof. `stretch`: the
 * stretch of the plan (x, in cells) that grows or shrinks with the length; what lies either side (end pavilions,
 * towers) keeps its size. All of the plan when absent. `storey`: metres a storey adds; `storeys`: how many the file
 * is drawn with. `main`: the volumes that take the storeys (every volume standing on the ground when absent); `roofs`:
 * the volumes that take a placement's roof (the main ones when absent).
 */
export type RangeSpec = { stretch?: [number, number]; storey: number; storeys: number; main?: string[]; roofs?: string[] };
/** `look`: the look it wears (looks.ts, tools/kit/looks/<name>.json) in place of the academy's stone; a placement may name another. `plinth: false`: the building's walls stand on the ground with no plinth course unless a volume draws its own (trim.ts coursesOf). */
export type Building = { schema: 1; name: string; cell: number; notes: string; concept?: { cam?: Camera; pairs?: Match[] }; profiles?: Record<string, Profile>; styles?: Record<string, Stone>; range?: RangeSpec; plinth?: false; look?: string; volumes: Volume[] };
/** A flat polygon and the way its outside faces; convex unless marked (a moulding's cut end). */
/** A flat face (metres); `tint`: its colour, or one for each point (linear, multiplies a material that takes them: dress.ts); `alt`: it wears its material's second stone (surface.ts SurfaceOpts.alt, mesh.ts geometry). */
export type Face = { pts: V3[]; out: V3; concave?: boolean; uv?: [number, number][]; nor?: V3[]; alt?: boolean; tint?: V3 | V3[] };
export type Shell = { walls: Face[]; roof: Face[] };

const EPS = 1e-7;
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const cross = (a: Pt, b: Pt) => a[0] * b[1] - a[1] * b[0];
const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export function area(p: Pt[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) s += cross(p[i], p[(i + 1) % p.length]);
  return s / 2;
}
/** Whether no two of the outline's walls cross or touch, other than neighbours at their shared corner. */
export function isSimple(p: Pt[]): boolean {
  const n = p.length, side = (a: Pt, b: Pt, c: Pt) => cross(sub(b, a), sub(c, a));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (j === i + 1 || (i === 0 && j === n - 1)) continue;
    const a = p[i], b = p[(i + 1) % n], c = p[j], d = p[(j + 1) % n];
    const d1 = side(c, d, a), d2 = side(c, d, b), d3 = side(a, b, c), d4 = side(a, b, d);
    if (d1 * d2 <= EPS && d3 * d4 <= EPS && Math.max(a[0], b[0]) >= Math.min(c[0], d[0]) - EPS && Math.max(c[0], d[0]) >= Math.min(a[0], b[0]) - EPS && Math.max(a[1], b[1]) >= Math.min(c[1], d[1]) - EPS && Math.max(c[1], d[1]) >= Math.min(a[1], b[1]) - EPS) return false;
  }
  return true;
}
/** The polygon wound so its area is positive (every function below expects that). */
export const wound = (p: Pt[]): Pt[] => (area(p) < 0 ? [...p].reverse() : p);
export function isConvex(poly: Pt[]): boolean {
  const p = wound(poly), n = p.length;
  if (n < 3 || Math.abs(area(p)) < EPS) return false;
  for (let i = 0; i < n; i++) if (cross(sub(p[(i + 1) % n], p[i]), sub(p[(i + 2) % n], p[(i + 1) % n])) < -EPS) return false;
  return true;
}
/** The picture a roof's painted emblem wears, or null for the round boss. */
export const emblemPicture = (r: Roof): string | null => (typeof r.emblemArt === 'string' ? r.emblemArt : r.emblemArt ? 'emblem-book' : null);
function holds(pl: Pt[], p: Pt): boolean {
  let c = false;
  for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const a = pl[i], b = pl[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; }
  return c;
}
/**
 * Raises (or lowers) the tops of the volumes `ids` by d metres. Whatever stands on a raised top rides up whole, base
 * and top, with what stands on it in turn: a lantern on its tower, a porch on its landing. A chosen volume that stands
 * on another chosen one rides too, in place of growing. No wall gets shorter than a quarter metre.
 */
export function raiseTops(doc: Building, ids: string[], d: number): void {
  const done = new Set<Volume>();
  const lift = (v: Volume, by: number, whole: boolean) => {
    if (done.has(v)) return;
    done.add(v);
    const old = v.top;
    if (whole) v.base += by;
    v.top = whole ? v.top + by : Math.max(v.base + 0.25, v.top + by);
    for (const o of doc.volumes) if (!done.has(o) && o.poly.length >= 3 && Math.abs(o.base - old) < 0.02 && (holds(v.poly, centroid(o.poly)) || holds(o.poly, centroid(v.poly)))) lift(o, v.top - old, true);
  };
  for (const v of doc.volumes.filter((x) => ids.includes(x.id)).sort((a, b) => a.base - b.base)) lift(v, d, false);
}
export const centroid = (p: Pt[]): Pt => [p.reduce((s, v) => s + v[0], 0) / p.length, p.reduce((s, v) => s + v[1], 0) / p.length];

/** Cut corner i back by n cells along both its edges (a square with all four cut is an octagon). */
export function chamferAt(poly: Pt[], i: number, n: number): Pt[] {
  const m = poly.length, a = poly[(i - 1 + m) % m], v = poly[i], b = poly[(i + 1) % m];
  const la = Math.hypot(...sub(a, v)), lb = Math.hypot(...sub(b, v));
  if (la < n + EPS || lb < n + EPS) return poly;
  const out = poly.slice();
  out.splice(i, 1, lerp(v, a, n / la), lerp(v, b, n / lb));
  return out;
}
export function chamferAll(poly: Pt[], n: number): Pt[] {
  let out = poly;
  for (let i = poly.length - 1; i >= 0; i--) out = chamferAt(out, i, n);
  return out;
}

/**
 * Edge i (corner i to the next) moved sideways by `by`, its neighbours keeping their directions: its two corners slide
 * along the walls either side, so a rectangle stays a rectangle and an octagon's cut corners stay at 45 degrees. Where a
 * neighbour runs parallel to the edge the corner just moves by `by`. Null when the move would fold the outline.
 */
export function pushEdge(poly: Pt[], i: number, by: Pt): Pt[] | null {
  const n = poly.length, a = poly[i], b = poly[(i + 1) % n], prev = poly[(i - 1 + n) % n], next = poly[(i + 2) % n];
  const d = sub(b, a), a2: Pt = [a[0] + by[0], a[1] + by[1]];
  const meet = (p: Pt, q: Pt, fallback: Pt): Pt => {
    const e = sub(q, p), den = cross(d, e);
    if (Math.abs(den) < 1e-9) return fallback;
    const t = cross(sub(p, a2), e) / den;
    return [a2[0] + d[0] * t, a2[1] + d[1] * t];
  };
  const na = meet(prev, a, a2), nb = meet(b, next, [b[0] + by[0], b[1] + by[1]]);
  const out = poly.map((p): Pt => [p[0], p[1]]);
  out[i] = na; out[(i + 1) % n] = nb;
  const nd = sub(nb, na);
  // an outline that bent inward may keep bending (it is drawn as wings) as long as no two walls cross
  if (nd[0] * d[0] + nd[1] * d[1] < 1e-6 || area(out) * area(poly) <= 0 || !(isConvex(out) || (!isConvex(poly) && isSimple(out)))) return null;
  return out;
}

type Edge = { a: Pt; b: Pt; d: Pt; out: Pt };
function edgesOf(p: Pt[]): Edge[] {
  return p.map((a, i) => {
    const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d: Pt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    return { a, b, d, out: [d[1], -d[0]] };
  });
}
/** How far p is inside edge e's wall line (negative outside). */
const inside = (e: Edge, p: Pt) => -((p[0] - e.a[0]) * e.out[0] + (p[1] - e.a[1]) * e.out[1]);

/**
 * Which walls (edges of the wound footprint) stand against a taller volume: the roof leans on that volume there in
 * place of sloping up from the wall, as a bay's roof runs into the wall behind it.
 */
export function leans(v: Volume, others: Volume[]): boolean[] {
  const es = edgesOf(wound(v.poly));
  if (v.roof.lean === false) return es.map(() => false);
  const taller = others.filter((o) => o !== v && o.poly.length >= 3 && o.base <= v.top && o.top >= v.top + 0.25).map((o) => edgesOf(wound(o.poly)));
  // the wall counts when it is inside a neighbour along its length, tested a hair outside its own line
  return es.map((e) => [0.15, 0.5, 0.85].every((t) => { const p = lerp(e.a, e.b, t), q: Pt = [p[0] + e.out[0] * 0.02, p[1] + e.out[1] * 0.02]; return taller.some((w) => w.every((o) => inside(o, q) >= 0)); }));
}

/** Which footprint edges the roof slopes up from ('eave'); the rest stand as gable walls up to the roof. `lean`: walls it leans on a neighbour at (leans), which never slope. */
export function edgeKinds(poly: Pt[], roof: Roof, lean?: boolean[]): ('eave' | 'gable')[] {
  const es = edgesOf(wound(poly));
  if (lean?.some(Boolean)) return edgeKinds(poly, roof).map((k, i) => (lean[i] ? 'gable' : k));
  if (roof.kind === 'hip') return es.map(() => 'eave');
  if (roof.kind === 'shed') { const k = (((roof.edge ?? 0) % es.length) + es.length) % es.length; return es.map((_, i) => (i === k ? 'eave' : 'gable')); }
  if (roof.kind === 'gable') {
    const ax = roof.axis === 'y' ? 1 : 0;
    const kinds = es.map((e) => (Math.abs(e.out[ax]) > 0.72 ? 'gable' as const : 'eave' as const));   // a 45-degree edge slopes
    return kinds.includes('eave') ? kinds : es.map(() => 'gable');
  }
  return es.map(() => 'gable');
}

/** The polygon with each edge pushed out by its own distance. */
export function offset(es: { a: Pt; d: Pt; out: Pt }[], o: number[]): Pt[] {
  const n = es.length;
  return es.map((e, i) => {
    const p = es[(i - 1 + n) % n], po = o[(i - 1 + n) % n];
    const a1: Pt = [p.a[0] + p.out[0] * po, p.a[1] + p.out[1] * po], a2: Pt = [e.a[0] + e.out[0] * o[i], e.a[1] + e.out[1] * o[i]];
    const den = cross(p.d, e.d);
    if (Math.abs(den) < 1e-9) return a2;
    const t = cross(sub(a2, a1), e.d) / den;
    return [a1[0] + p.d[0] * t, a1[1] + p.d[1] * t];
  });
}
/** The part of a convex polygon where f <= 0 (f linear). */
function clip(poly: Pt[], f: (p: Pt) => number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
    if (fa <= EPS) out.push(a);
    if ((fa < -EPS && fb > EPS) || (fa > EPS && fb < -EPS)) out.push(lerp(a, b, fa / (fa - fb)));
  }
  return out;
}

/**
 * One volume's walls and roof, in metres. The roof is the lowest of the planes rising from each eave edge at the
 * pitch: over a rectangle that is a hip roof, with two edges left as gables an A roof, over an octagon a faceted
 * spire. Each plane keeps the part of the roof outline where it is the lowest one. `others`: the building's volumes,
 * for the walls where this roof leans on a taller one. `lift`: metres a sloped roof is raised above the wall top, to
 * sit on a cornice (trim.ts roofLift).
 */
export function shell(v: Volume, cell: number, others: Volume[] = [], lift = 0): Shell {
  const poly = wound(v.poly).map((p): Pt => [p[0] * cell, p[1] * cell]);
  const lean = leans(v, others), es = edgesOf(poly), kinds = edgeKinds(v.poly, v.roof, lean), r = v.roof;
  const eaves = es.filter((_, i) => kinds[i] === 'eave');
  const tan = Math.tan((Math.max(1, Math.min(80, r.pitch)) * Math.PI) / 180);
  const zAt = (p: Pt) => (eaves.length ? v.top + lift + tan * Math.min(...eaves.map((e) => inside(e, p))) : v.top);
  /** The roof's height along a → b, with a point wherever two planes cross. */
  const profile = (a: Pt, b: Pt): V3[] => {
    const ss = [0, 1];
    for (let i = 0; i < eaves.length; i++) for (let j = i + 1; j < eaves.length; j++) {
      const fa = inside(eaves[i], a) - inside(eaves[j], a), fb = inside(eaves[i], b) - inside(eaves[j], b);
      if (fa * fb < -EPS) ss.push(fa / (fa - fb));
    }
    ss.sort((x, y) => x - y);
    return ss.filter((s, i) => i === 0 || s - ss[i - 1] > 1e-6).map((s) => { const p = lerp(a, b, s); return [p[0], p[1], zAt(p)]; });
  };

  // under a sloped roof the walls stop a hair short of it, so their top edge never shows through the roof's surface
  const tuck = eaves.length ? 0.02 : 0;
  const walls: Face[] = es.map((e, i) => {
    // under a raised roof an eave wall runs up to the slab's underside
    const wt = Math.max(v.top, v.top + lift - r.thick);
    const up: V3[] = kinds[i] === 'gable' && eaves.length ? profile(e.b, e.a) : [[e.b[0], e.b[1], wt], [e.a[0], e.a[1], wt]];
    return { pts: [[e.a[0], e.a[1], v.base], [e.b[0], e.b[1], v.base], ...up.map((p): V3 => [p[0], p[1], p[2] - tuck])], out: [e.out[0], e.out[1], 0] };
  });

  // against a neighbour the roof runs a little way into it and has no overhang
  const rim = offset(es, kinds.map((k, i) => (lean[i] ? 0.03 : eaves.length ? (k === 'eave' ? r.eave : r.verge) : r.eave)));
  const tops: Pt[][] = [];
  if (!eaves.length) tops.push(rim);
  else for (const e of eaves) {
    let f = rim;
    for (const o of eaves) if (o !== e && f.length >= 3) f = clip(f, (p) => inside(e, p) - inside(o, p));
    if (f.length >= 3 && Math.abs(area(f)) > 1e-6) tops.push(f);
  }
  const roof: Face[] = tops.map((f) => ({ pts: f.map((p): V3 => [p[0], p[1], zAt(p)]), out: [0, 0, 1] }));
  if (r.thick > 0) {
    for (const f of tops) roof.push({ pts: f.map((p): V3 => [p[0], p[1], zAt(p) - r.thick]), out: [0, 0, -1] });
    edgesOf(rim).forEach((e) => {
      const pr = profile(e.a, e.b);
      for (let i = 0; i + 1 < pr.length; i++) {
        const p = pr[i], n = pr[i + 1];
        roof.push({ pts: [p, n, [n[0], n[1], n[2] - r.thick], [p[0], p[1], p[2] - r.thick]], out: [e.out[0], e.out[1], 0] });
      }
    });
  }
  return { walls, roof };
}

/** The height of a volume's roof surface over a plan point (metres), as shell builds it; past the eaves it keeps falling. */
export function roofAt(v: Volume, cell: number, others: Volume[] = [], lift = 0): (p: Pt) => number {
  const es = edgesOf(wound(v.poly).map((p): Pt => [p[0] * cell, p[1] * cell])), kinds = edgeKinds(v.poly, v.roof, leans(v, others));
  const eaves = es.filter((_, i) => kinds[i] === 'eave'), tan = Math.tan((Math.max(1, Math.min(80, v.roof.pitch)) * Math.PI) / 180);
  return (p) => (eaves.length ? v.top + lift + tan * Math.min(...eaves.map((e) => inside(e, p))) : v.top);
}

/** The highest point of a volume's roof, in metres. */
export function ridge(v: Volume, cell: number, others: Volume[] = [], lift = 0): number {
  return Math.max(v.top, ...shell(v, cell, others, lift).roof.flatMap((f) => f.pts.map((p) => p[2])));
}

export const defaultRoof = (): Roof => ({ kind: 'flat', pitch: 45, axis: 'x', edge: 0, eave: 0.3, verge: 0.2, thick: 0.2 });
export function newVolume(doc: Building, poly: Pt[], name?: string): Volume {
  let n = doc.volumes.length + 1;
  while (doc.volumes.some((v) => v.id === `v${n}`)) n++;
  return { id: `v${n}`, name: name ?? `volume ${n}`, poly, base: 0, top: 6, roof: defaultRoof() };
}
export const blank = (name: string): Building => ({ schema: 1, name, cell: 1.2, notes: '', volumes: [] });

/** The file's text: one volume per line, so a diff shows which volume changed. */
export function dumpBuilding(d: Building): string {
  const { volumes, ...head } = d;
  const top = JSON.stringify(head, null, 1).replace(/\n}$/, '');
  return `${top},\n "volumes": [\n${volumes.map((v) => `  ${JSON.stringify(v)}`).join(',\n')}\n ]\n}\n`;
}
