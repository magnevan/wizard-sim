/**
 * Terrace retaining walls and parapets, dressed as the academy's buildings are: every run of plain wall sections in a
 * scene becomes one wall of the building system (world/building), so it wears the same wall stone and dressed stone
 * (surface.ts), a plinth, a string course and a cornice from the same mouldings (trim.ts PRESETS), and buttresses from
 * the same pier builder, at its turns, at its ends and spaced along it, with the courses wrapping round them. The
 * balustrade above stands on the cornice. Nothing is placed at random, so a long wall reads as built.
 *
 * A run is the plain sections of one drop (same upper and lower floor) joined end to end; it stops where three or more
 * meet. Its footprint is a strip behind its face, so the building code's walls are the run's face and its ends.
 * why: code/2026-12-15-masonry-walls-by-rule
 */
import * as THREE from 'three';
import { geometry } from './building/mesh';
import { area, wound, type Building, type Face, type Openings, type Pt, type V3, type Volume } from './building/model';
import { cutOpenings } from './building/openings';
import { picture, trimStone, wallStone } from './building/surface';
import { leafUv, PORTAL, portalFaces, PORTALS, type PortalAt } from './building/portal';
import { FRIEZE, friezeFaces, FRIEZES, type FriezeBay } from './building/frieze';
import { pierSpans, profileHeight, profileOf, trimParts, type Course, type Piers } from './building/trim';

const M = 1 / 0.6;   // u per metre
/** A plain wall section as compiled (an edge piece): from (x, y) to (x2, y2) in u, the lower floor on its left (its edge frame's +z), heights in metres. */
export type WallSeg = { x: number; y: number; x2?: number; y2?: number; h: number; low?: number };

/** Sizes, in metres. */
export const MASON = {
  depth: 0.4,       // the strip behind the face the wall is built on
  front: 0.32,      // how far the face stands out from the edge's line (deeper than a niche, MASON arches below)
  footing: 0.25,    // how far the wall runs on under its lower floor
  minDrop: 1.0,     // lower walls get no buttresses
  spacing: 4.8,     // buttresses along a straight run, about this far apart
  arches: 2.8,      // walls this tall or taller get a blind arch in every third bay
  moss: 1.0,        // how green the stone's foot (surface.ts moss)
  endClear: 0.3,    // how far (m) a run ending on a line it must not pass (a ramp head's edge) stops short of it, so its courses do too
  band: 2.0,        // walls this tall or taller (without arches) get a string course
  recess: 0.28,     // how deep a blind arch is sunk where no door stands in it (over water, rock: nowhere walked)
  leaf: 0.24,       // how deep a doorway's leaf stands in its reveal (deeper, rock laid behind the wall shows through)
  pilaster: 0.1,    // how far a pilaster stands out of a wall a ramp runs along (no buttresses there)
  climbMin: 6,      // a stretch of face this long (m) over soil gets a climber
  climbEvery: 3,    // a climber in about every third free bay of it
  portal: 0.7,      // the smallest a carved portal is scaled to (smaller, the wall's plinth would stand out through its slab)
  frieze: 0.9,      // the least height (m) between string course and cornice that a carved band is put in
  quoin: 0.55,      // the courses of the toothed end where a wall meets rock: this tall (m)
};
/**
 * What a run wears beyond its courses, by what lies in front of it (kit-render.ts reads the floors): `door`, its blind
 * arches are doorways (its foot is walked ground); `climb`, a climber grows up it from the soil at its foot; `rock`,
 * a free open end, standing against the ground it holds up or a cliff, is toothed into it (quoins), never a straight cut.
 * `portal`, a carved portal (building/portal.ts) in the bay nearest `at` (u, plan), in place of what stands there.
 * `frieze`, a carved band (building/frieze.ts) between its string course and its cornice, which it then has in place of
 * blind arches and climbers.
 * why: code/2026-12-18-walls-dressed-by-rule
 */
export type RunDress = { door?: boolean; climb?: boolean; rock?: [boolean, boolean]; portal?: { at: Pt; design: string }; frieze?: string };
/** A climber's place on a wall: its root's foot (m, on the wall's face line at the lower floor), the face's way out (unit), how wide and tall it may grow (m). */
export type ClimbSpot = { at: Pt; out: Pt; w: number; h: number };

let MATS: { wall: THREE.Material; trim: THREE.Material; door: THREE.Material } | undefined;
const ART_MATS: Record<string, THREE.Material> = {};
/** The picture a portal's leaf and carving, or a frieze's panels, are painted in. */
const artMat = (art: string) => (ART_MATS[art] ??= Object.assign(picture(art, { rough: 0.75, metal: 0, glow: 0.06, plain: 0xdcc9a4, bump: 1.5 }), { side: THREE.DoubleSide }));
/** The walls' stone. */
export const masonStone = () => wallStone({ foot: 0.85, moss: MASON.moss, streak: 0.5, blocks: { l: 1.2, h: 0.6, joint: 0.012, shoulder: 0.04, tone: 0.75, dark: 0.45 } });
/** The building system's own wall and dressed stone, and the doorways' door leaves (one set for every wall, so the game's batching merges them). */
export const masonMats = () => (MATS ??= {
  // the buildings' own cream sandstone in their own colours, the warmth left to the light; each block its own shade with dark
  // joints, the foot darker and mossy, rain streaks under the cornice, so a wall reads weathered at the game's distance
  // (why: code/2026-12-15-masonry-walls-by-rule)
  wall: masonStone(),
  trim: trimStone({ foot: 0.75, moss: MASON.moss, streak: 0.4, blocks: { l: 0.75, h: 0.6, joint: 0.006, shoulder: 0.015, tone: 0.3, each: true, dark: 0.55 } }),
  // a doorway's leaves: the buildings' own painted arched door (building/place.ts buildingMats)
  door: Object.assign(picture('door-arched', { rough: 0.7, metal: 0, glow: 0.08, plain: 0x7a5234, tint: 0xd6c8b4 }), { side: THREE.DoubleSide }),
});

/** An open run's end on a line it must not pass (a ramp head's edge): the line's way, and the unit way back off it (both unit). */
export type WallEnd = { way: Pt; back: Pt };

/** The runs: chains of sections of one drop, each a list of points in u, and whether it closes on itself. */
export type Run = { pts: Pt[]; closed: boolean; h: number; low: number; segs: WallSeg[] };
export function wallRuns(segs: WallSeg[]): Run[] {
  const k = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
  const groups = new Map<string, WallSeg[]>();
  for (const s of segs) { const g = `${s.h}|${s.low}`; if (!groups.has(g)) groups.set(g, []); groups.get(g)!.push(s); }
  const out: Run[] = [];
  for (const list of groups.values()) {
    // each section is followed the way it runs (the lower floor on its left), so a chain keeps one side down
    const from = new Map<string, WallSeg[]>(), deg = new Map<string, number>();
    for (const s of list) {
      const a = k(s.x, s.y), b = k(s.x2!, s.y2!);
      if (!from.has(a)) from.set(a, []); from.get(a)!.push(s);
      deg.set(a, (deg.get(a) ?? 0) + 1); deg.set(b, (deg.get(b) ?? 0) + 1);
    }
    const used = new Set<WallSeg>();
    const walk = (s0: WallSeg) => {
      const pts: Pt[] = [[s0.x, s0.y]], mine: WallSeg[] = [];
      let s: WallSeg | undefined = s0;
      while (s && !used.has(s)) {
        used.add(s); mine.push(s); pts.push([s.x2!, s.y2!]);
        const e = k(s.x2!, s.y2!), next: WallSeg[] = (from.get(e) ?? []).filter((n) => !used.has(n));
        s = deg.get(e) === 2 && next.length === 1 ? next[0] : undefined;
      }
      const closed = pts.length > 3 && k(...pts[0]) === k(...pts[pts.length - 1]);
      if (closed) pts.pop();
      out.push({ pts, closed, h: list[0].h, low: list[0].low ?? 0, segs: mine });
    };
    // chains start where a run begins (no section ends there, or three or more meet), then what is left are loops
    for (const s of list) { const a = k(s.x, s.y); if (!used.has(s) && (deg.get(a) !== 2 || !list.some((o) => k(o.x2!, o.y2!) === a))) walk(s); }
    for (const s of list) if (!used.has(s)) walk(s);
  }
  return out;
}

/** Points in a straight line dropped, so a straight stretch is one wall (one face, buttresses spaced along it). */
export function straighten(pts: Pt[], closed: boolean): Pt[] {
  const keep = (i: number) => {
    if (!closed && (i === 0 || i === pts.length - 1)) return true;
    const a = pts[(i - 1 + pts.length) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
    return Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 1e-6;
  };
  return pts.filter((_, i) => keep(i));
}

/**
 * One run as a building volume: its footprint (metres) wound as the building code expects, and which of its walls are
 * the face. `dress` picks doorways over niches (RunDress); `front` is the face line as given (not wound), `arched`
 * whether it has the row of blind arches.
 */
export function runVolume(pts: Pt[], closed: boolean, drop: number, plain = false, ends: [WallEnd | null, WallEnd | null] = [null, null], dress: RunDress = {}): { v: Volume; doc: Building; face: boolean[]; closed: boolean; front: Pt[]; arched: boolean; portal?: PortalAt; frieze?: FriezeBay[] } | null {
  const F = straighten(pts.map((p): Pt => [p[0] / M, p[1] / M]), closed);
  if (F.length < 2) return null;
  // the upper side of each stretch (the lower floor is on its left as it runs, so the wall's strip goes to its right)
  const up = (a: Pt, b: Pt): Pt => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
  let poly: Pt[], face: boolean[];
  // a loop with its lower floor inside it (a sunken court) is built as a chain, its strip outside
  if (closed && area(F) > 0) { F.push(F[0]); closed = false; }
  const n = F.length;
  // the line moved d metres to the upper side (negative: out over the lower floor), mitred so it keeps its distance round a turn
  const shift = (d: number) => F.map((p, i) => {
    const u0 = i > 0 || closed ? up(F[(i - 1 + n) % n], p) : null, u1 = i < n - 1 || closed ? up(p, F[(i + 1) % n]) : null;
    let ux = (u0?.[0] ?? 0) + (u1?.[0] ?? 0), uy = (u0?.[1] ?? 0) + (u1?.[1] ?? 0);
    const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l;
    const c = u0 && u1 ? Math.max(0.35, ux * u0[0] + uy * u0[1]) : 1;
    // an open end given a line to end on (a ramp head's): moved along that line, so the end is cut on it
    // (pulled back MASON.endClear off the line first, so the courses' projection round the end stays off it too)
    const end = !closed && (i === 0 || i === n - 1) ? ends[i === 0 ? 0 : 1] : null, e = end?.way, eu = e ? e[0] * ux + e[1] * uy : 0;
    if (end && e && Math.abs(eu) > 0.3) {
      const q: Pt = [p[0] + end.back[0] * MASON.endClear, p[1] + end.back[1] * MASON.endClear];
      return [q[0] + (e[0] * d) / eu, q[1] + (e[1] * d) / eu] as Pt;
    }
    return [p[0] + (ux * d) / c, p[1] + (uy * d) / c] as Pt;
  });
  // the face stands a little out from the edge's line, in front of the upper floor's own side (which would hide a sunk
  // blind arch), and the strip behind it runs back under the upper floor
  const front = shift(-MASON.front);
  if (closed) {
    poly = front; face = F.map(() => true);
  } else {
    poly = [...front, ...shift(MASON.depth).reverse()];
    face = poly.map((_, i) => i < n - 1);   // edge i runs from point i to i + 1: the face's stretches are the first n - 1
  }
  const w = wound(poly);
  if (w !== poly) {   // reversed: edge i of the wound outline is edge (len - 2 - i) of the original, run backwards
    const L = poly.length, f0 = face;
    face = w.map((_, i) => f0[(((L - 2 - i) % L) + L) % L]);
    poly = w;
  }
  const walls = face.flatMap((f, i) => (f ? [i] : []));
  const course = (id: string, profile: string, at: number, from: 'base' | 'top', scale: number): Course => ({ id, name: id, profile, at, from, scale, wrap: true, walls });
  const tall = drop > 3, arched = !plain && !dress.frieze && drop >= MASON.arches;
  const courses: Course[] = [course('plinth', 'plinth', MASON.footing, 'base', tall ? 1.25 : 1), course('cornice', 'cornice', 0, 'top', tall ? 0.8 : 0.6)];
  // a string course on a wall of any height to read as built (a long plain face reads flat), unless it has the row of
  // blind arches to break it up instead
  if (drop >= MASON.band && !arched) courses.push(course('band', 'band', MASON.footing + drop * 0.55, 'base', tall ? 1.2 : 1));
  // the blind arches, in every third bay, under round heads framed by a dressed-stone surround (a hood moulding run on
  // down both jambs): over walked ground each is a doorway (a door leaf in its reveal, standing on the floor), else a
  // niche sunk MASON.recess, standing on the plinth (why: code/2026-12-18-walls-dressed-by-rule)
  const ah = Math.min(3.4, drop - 1.2), dh = Math.min(3.0, drop - 0.9), openings: Openings[] = !arched ? [] : dress.door
    ? [{ id: 'blind', name: 'doors', kind: 'door', walls, count: 1, place: 'bays', bayEvery: 3, width: Math.max(1.4, Math.min(1.9, dh * 0.62)), height: dh, sill: MASON.footing, head: 'round', depth: MASON.leaf, frame: 0.12, mullions: 0, hood: true }]
    : [{ id: 'blind', name: 'blind arches', kind: 'window', walls, count: 1, place: 'bays', bayEvery: 3,
      width: Math.max(1.1, Math.min(2.0, ah * 0.55)), height: ah, sill: MASON.footing + 0.6, head: 'round', depth: MASON.recess, frame: 0.1, mullions: 0, hood: true, shafts: true }];
  // buttresses; along a ramp (which they would stand through) flat pilasters instead, so the long face still has bays
  const piers: Piers[] = drop < MASON.minDrop ? [] : plain ? [{ id: 'p', name: 'pilasters', kind: 'pilaster', place: 'spaced', width: 0.6, depth: MASON.pilaster, spacing: MASON.spacing, from: 0, to: 0.3, walls }]
    : [{ id: 'b', name: 'buttresses', kind: 'buttress', place: 'both', width: tall ? 0.9 : 0.7, depth: tall ? 0.6 : 0.4,
      spacing: MASON.spacing, from: 0, to: tall ? 0.45 : 0.34, steps: 2, taper: 0.6, slope: 0.25, walls, corner: 'wrap' }];
  const v: Volume = { id: 'wall', name: 'wall', poly, base: -MASON.footing, top: drop + 0.02, roof: { kind: 'flat', pitch: 0, axis: 'x', edge: 0, eave: 0, verge: 0, thick: 0.2 }, courses, piers, openings };
  // (its plinth is its own, from the lower floor: not the buildings' default, which would sit buried in the footing)
  const doc: Building = { schema: 1, name: 'wall', cell: 1, notes: '', plinth: false, volumes: [v] };
  const portal = dress.portal && !plain && portalBay(v, doc, walls, drop, [dress.portal.at[0] / M, dress.portal.at[1] / M]);
  if (portal) openings.unshift(portal.opening);
  else if (dress.portal) console.warn(`[kit-masonry] no bay has room for the ${dress.portal.design} portal asked for at ${dress.portal.at}`);
  const frieze = dress.frieze ? friezeBays(v, doc, walls) : [];
  if (dress.frieze && !frieze.length) console.warn(`[kit-masonry] a wall ${drop} m tall has no room for the ${dress.frieze} frieze`);
  return { v, doc, face, closed, front, arched, ...(portal ? { portal: portal.at } : {}), ...(frieze.length ? { frieze } : {}) };
}

/** The bays of a run's face between its string course and its cornice, for a frieze: from the left as seen from its foot, their edges tucked behind the piers and the cornice. */
function friezeBays(v: Volume, doc: Building, walls: number[]): FriezeBay[] {
  const band = v.courses!.find((c) => c.id === 'band'), cornice = v.courses!.find((c) => c.id === 'cornice')!, tall = (c: Course) => profileHeight(profileOf(doc, c.profile)) * c.scale;
  if (!band) return [];
  // (up behind the cornice's foot, where it stands out past the frame)
  const z0 = v.base + band.at + tall(band), z1 = v.top - tall(cornice) * 0.78;
  if (z1 - z0 < MASON.frieze) return [];
  const out: FriezeBay[] = [];
  for (const i of walls) {
    const a = v.poly[i], b = v.poly[(i + 1) % v.poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1) continue;
    const d: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    let t = 0;
    for (const [p0, p1] of [...pierSpans(v, doc, i, len, z0, z1).sort((x, y) => x[0] - y[0]), [len, len]]) {
      // (the outline runs to the left as seen from outside, so a bay's left end is its far one)
      // (a bay too narrow for a carving stays plain)
      if (p0 - t >= FRIEZE.minW + 2 * FRIEZE.frame) out.push({ o: [a[0] + d[0] * p0, a[1] + d[1] * p0], d: [-d[0], -d[1]], n: [d[1], -d[0]], w: p0 - t, z0, z1 });
      t = Math.max(t, p1);
    }
  }
  return out.reverse();
}

/**
 * The bay of a run's face nearest `at` (m, plan) with room for a portal: its middle, the portal's scale there (whole,
 * or smaller to fit between the bay's piers and under the cornice) and the doorway it frames. Null where none fits at MASON.portal of its size.
 */
function portalBay(v: Volume, doc: Building, walls: number[], drop: number, at: Pt): { at: PortalAt; opening: Openings } | null {
  let best: { at: PortalAt; wall: number; shift: number } | null = null, near = Infinity;
  for (const i of walls) {
    const a = v.poly[i], b = v.poly[(i + 1) % v.poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1) continue;
    const d: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    let t = 0;
    for (const [p0, p1] of [...pierSpans(v, doc, i, len, 0, PORTAL.top).sort((x, y) => x[0] - y[0]), [len, len]]) {
      const mid = (t + p0) / 2, k = Math.min(1, (p0 - t - 0.2) / (2 * PORTAL.half), (drop - 0.6) / PORTAL.top), o: Pt = [a[0] + d[0] * mid, a[1] + d[1] * mid], far = Math.hypot(o[0] - at[0], o[1] - at[1]);
      t = Math.max(t, p1);
      if (k >= MASON.portal && far < near) { near = far; best = { at: { o, d, n: [d[1], -d[0]], k }, wall: i, shift: mid - len / 2 }; }
    }
  }
  if (!best) return null;
  const { k } = best.at;
  return { at: best.at, opening: { id: 'portal', name: 'portal door', kind: 'door', first: true, walls: [best.wall], count: 1, shift: best.shift, width: PORTAL.door * k, height: PORTAL.doorH * k, sill: MASON.footing, head: 'round', depth: MASON.leaf, frame: 0.06, mullions: 0 } };
}

/**
 * The faces of a run's wall itself, its face and its ends (its back in the ground; runFaces adds its top), with
 * the blind arches cut into the face: the wall stone left round them, and their own parts (openings.ts) by stone.
 */
function wallFaces(v: Volume, doc: Building, face: boolean[], closed: boolean): { wall: Face[]; trim: Face[]; door: Face[]; leaf: Face[] } {
  const p = v.poly, n = p.length, all: Face[] = [];
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, o: V3 = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0];
    all.push({ pts: [[a[0], a[1], v.base], [b[0], b[1], v.base], [b[0], b[1], v.top], [a[0], a[1], v.top]], out: o });
  }
  const back = (i: number) => { const a = p[i], b = p[(i + 1) % n]; return !closed && !face[i] && Math.hypot(b[0] - a[0], b[1] - a[1]) > MASON.depth + 1e-3; };   // the strip's back: unseen
  const cut = cutOpenings(v, doc, all.map((f, i) => (back(i) ? { ...f, pts: [] } : f)));
  // an arch's reveal and ring in dressed stone (as a building's), its sunk back (the pane's place) in the wall stone
  const isLeaf = (q: { key: string; mat: string }) => q.key === 'o:portal' && q.mat === 'doorArt';
  const parts = (mats: string[]) => cut.parts.filter((q) => mats.includes(q.mat) && !isLeaf(q)).flatMap((q) => q.faces);
  // (the pane's own picture coordinates dropped: the stone is laid by the face's metres, as on the wall)
  return { wall: [...cut.walls.filter((f) => f.pts.length >= 3), ...parts(['glass']).map((f) => ({ pts: f.pts, out: f.out }))], trim: parts(['wall', 'frame']), door: parts(['door', 'doorArt']), leaf: cut.parts.filter(isLeaf).flatMap((q) => q.faces) };
}

/**
 * The toothed end of a wall standing against rock: its courses (MASON.quoin tall) run on past the end by turns long
 * and short, the full wall's thickness, a little proud of its face, so the wall reads as bonded into the cliff (the
 * rock hides what runs into it) rather than cut off square beside it. `c`: the face's corner at the end (m), `d`: the
 * way on past the end, `n`: out of the face (both unit), `thick`: face to back (m), `drop`: its height (m).
 */
export function quoins(c: Pt, d: Pt, n: Pt, thick: number, drop: number): Face[] {
  const out: Face[] = [], rows = Math.max(1, Math.round(drop / MASON.quoin)), hz = drop / rows;
  const P = (a: number, b: number, z: number): V3 => [c[0] + d[0] * a - n[0] * b, c[1] + d[1] * a - n[1] * b, z];
  for (let k = 0; k < rows; k++) {
    // long and short by turns, each a little different, the top one short (it carries the cornice's end)
    const len = (k % 2 ? 0.32 : 0.62) + ((k * 37) % 5) * 0.03 - (k === rows - 1 ? 0.2 : 0), z0 = k * hz, z1 = z0 + hz - 0.015, f = -0.04, b = thick;
    if (len <= 0.05) continue;
    out.push(
      { pts: [P(0, f, z0), P(len, f, z0), P(len, f, z1), P(0, f, z1)], out: [n[0], n[1], 0] },
      { pts: [P(len, f, z0), P(len, b, z0), P(len, b, z1), P(len, f, z1)], out: [d[0], d[1], 0] },
      { pts: [P(0, f, z1), P(len, f, z1), P(len, b, z1), P(0, b, z1)], out: [0, 0, 1] },
      { pts: [P(0, f, z0), P(0, b, z0), P(len, b, z0), P(len, f, z0)], out: [0, 0, -1] },
      // (its proud sliver back along the wall's end)
      { pts: [P(0, 0, z0), P(0, f, z0), P(0, f, z1), P(0, 0, z1)], out: [-d[0], -d[1], 0] },
    );
  }
  return out;
}

/**
 * Where climbers grow up a run's face: on each straight stretch of face at least MASON.climbMin long, in about every
 * MASON.climbEvery-th bay between its buttresses (or pilasters), at least one a stretch, never in the end bays (a
 * corner's buttress) nor in a bay with an opening. Bays as the building code spaces its piers (trim.ts spans); `holes`
 * are points (m, plan) of the openings the building code placed, so a bay holding any is left bare (the code counts its
 * bays from whichever end the wound outline starts, so they are read off what it built, not recounted here).
 */
export function climbSpots(front: Pt[], closed: boolean, drop: number, holes: Pt[] = []): ClimbSpot[] {
  const out: ClimbSpot[] = [], n = closed ? front.length : front.length - 1;
  for (let i = 0; i < n; i++) {
    const a = front[i], b = front[(i + 1) % front.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < MASON.climbMin) continue;
    const d: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], o: Pt = [-d[1], d[0]];
    const bays = Math.max(1, Math.round(len / MASON.spacing)), bay = len / bays;
    // (a hole's place along this stretch, if it lies on it)
    const along = holes.flatMap(([x, y]) => { const t = (x - a[0]) * d[0] + (y - a[1]) * d[1], s = (x - a[0]) * o[0] + (y - a[1]) * o[1]; return t > -0.5 && t < len + 0.5 && Math.abs(s) < 1.5 ? [t] : []; });
    const open = (j: number) => along.some((t) => t > j * bay + 0.3 && t < (j + 1) * bay - 0.3);
    const free = Array.from({ length: bays }, (_, j) => j).filter((j) => !open(j) && (bays < 3 || (j > 0 && j < bays - 1)));
    if (!free.length) continue;
    // spread out: pickN of the free bays, evenly through them
    const pickN = Math.max(1, Math.round(free.length / MASON.climbEvery)), seen = new Set<number>();
    for (let k = 0; k < pickN; k++) seen.add(free[Math.min(free.length - 1, Math.floor(((k + 0.5) * free.length) / pickN))]);
    for (const j of seen) {
      const t = ((j + 0.5) * len) / bays + (((i * 7 + j * 13) % 5) - 2) * 0.12;
      out.push({ at: [a[0] + d[0] * t, a[1] + d[1] * t], out: o, w: Math.min(3.2, len / bays - 0.9), h: Math.min(drop - 0.3, 4.5) });
    }
  }
  return out;
}

/**
 * A doorstep before each doorway: a slab of dressed stone across its foot, a little wider than it, standing out of the
 * face onto the floor in front (the plinth course is broken there), so a door reads as a way in and the lawn's edge
 * stops at the step, not at the leaf. `front`: the face line (m); `holes`: points (m, plan) of the doorways' parts.
 */
export function doorsteps(front: Pt[], closed: boolean, holes: Pt[], D = 0.5): Face[] {
  const out: Face[] = [], n = closed ? front.length : front.length - 1, H = 0.12, B = 0.05 - MASON.leaf;   // (its top runs back into the reveal, to the door's frame)
  for (let i = 0; i < n; i++) {
    const a = front[i], b = front[(i + 1) % front.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1) continue;
    const d: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], o: Pt = [-d[1], d[0]];
    const ts = holes.flatMap(([x, y]) => { const t = (x - a[0]) * d[0] + (y - a[1]) * d[1], s = (x - a[0]) * o[0] + (y - a[1]) * o[1]; return t > 0 && t < len && Math.abs(s) < 1.5 ? [t] : []; }).sort((p, q) => p - q);
    // (each doorway: a cluster of its parts' points along the stretch)
    const spans: [number, number][] = [];
    for (const t of ts) { const l = spans[spans.length - 1]; if (l && t - l[1] < 1) l[1] = t; else spans.push([t, t]); }
    for (const [t0, t1] of spans) {
      const ta = Math.max(0, t0 - 0.1), tb = Math.min(len, t1 + 0.1), P = (t: number, s: number, z: number): V3 => [a[0] + d[0] * t + o[0] * s, a[1] + d[1] * t + o[1] * s, z];
      out.push(
        { pts: [P(ta, B, H), P(ta, D, H), P(tb, D, H), P(tb, B, H)], out: [0, 0, 1] },
        { pts: [P(ta, D, -0.05), P(tb, D, -0.05), P(tb, D, H), P(ta, D, H)], out: [o[0], o[1], 0] },
        { pts: [P(ta, 0, -0.05), P(ta, D, -0.05), P(ta, D, H), P(ta, 0, H)], out: [-d[0], -d[1], 0] },
        { pts: [P(tb, D, -0.05), P(tb, 0, -0.05), P(tb, 0, H), P(tb, D, H)], out: [d[0], d[1], 0] },
      );
    }
  }
  return out;
}

/**
 * A run's faces, in metres over its lower floor: the wall's own, and its dressing (plinth, courses, cornice, buttresses,
 * blind arches). A `plain` run (a ramp runs along it, kit-ramp.ts) keeps its courses but has no buttresses or arches.
 */
export function runFaces(r: { pts: Pt[]; closed: boolean; h: number; low: number }, plain = false, ends: [WallEnd | null, WallEnd | null] = [null, null], dress: RunDress = {}): { wall: Face[]; trim: Face[]; plinth: Face[]; door: Face[]; art: Face[]; picture?: string; climb: ClimbSpot[] } | null {
  const drop = r.h - r.low, made = runVolume(r.pts, r.closed, drop, plain, ends, dress);
  if (!made) return null;
  const w = wallFaces(made.v, made.doc, made.face, made.closed);
  // its top, a hair under the upper floor (which covers it behind the edge's line): the strip between the face and
  // that line, seen from above
  const cap: Face = { pts: made.v.poly.map(([x, y]): V3 => [x, y, made.v.top - 0.03]), out: [0, 0, 1], concave: true };
  // (the plinth in the buildings' plinth stone, the dressed stone's alt, so a wall and a building beside it stand on
  // the same course; drawn in the trim mesh)
  const parts = trimParts(made.v, made.doc), isP = (p: { key: string }) => p.key === 'c:plinth';
  // an open end against rock: toothed into it (the face's end corner, the way on past it, out of the face)
  const F = made.front, teeth: Face[] = [];
  if (!made.closed && F.length >= 2) for (const e of [0, 1] as const) {
    if (!dress.rock?.[e]) continue;
    const c = e ? F[F.length - 1] : F[0], p = e ? F[F.length - 2] : F[1], l = Math.hypot(c[0] - p[0], c[1] - p[1]) || 1, d: Pt = [(c[0] - p[0]) / l, (c[1] - p[1]) / l];
    // (out of the face: the lower floor's side of the run's way, start to end)
    const w: Pt = e ? [d[0], d[1]] : [-d[0], -d[1]];
    teeth.push(...quoins(c, d, [-w[1], w[0]], MASON.front + MASON.depth, drop));
  }
  const plan = (fs: Face[]) => fs.flatMap((f) => f.pts.map((q): Pt => [q[0], q[1]]));
  // a carved portal: its stone, and its picture's faces (the door's leaf among them)
  const door = dress.portal && made.portal ? portalFaces(made.portal, dress.portal.design) : null, art: Face[] = door ? [...door.art, ...w.leaf.map((f) => ({ ...f, uv: f.uv!.map((q) => leafUv(dress.portal!.design, q)) }))] : [];
  if (door) teeth.push(...door.stone, ...doorsteps(F, made.closed, plan(w.leaf), PORTAL.step * made.portal!.k));
  const carved = made.frieze ? friezeFaces(made.frieze, dress.frieze!) : null;
  if (carved) { teeth.push(...carved.stone); art.push(...carved.art); }
  const holes = plan([...w.trim, ...w.door, ...(door?.stone ?? [])]);
  const climb = dress.climb && !carved && drop >= MASON.band ? climbSpots(F, made.closed, drop, holes) : [];
  if (dress.door && w.door.length) teeth.push(...doorsteps(F, made.closed, plan(w.door)));
  return { wall: w.wall, trim: [...w.trim, cap, ...teeth, ...parts.filter((p) => !isP(p)).flatMap((p) => p.faces)], plinth: parts.filter(isP).flatMap((p) => p.faces.map((f) => ({ ...f, alt: true }))), door: w.door, art, ...(door ? { picture: PORTALS[dress.portal!.design].art } : carved ? { picture: FRIEZES[dress.frieze!].art } : {}), climb };
}
/**
 * Every run of plain wall in a scene, drawn: one group, its meshes by material, each run standing on its lower floor. Runs
 * with a section in `plain` get pilasters, no buttresses or arches; an open run's end where `endAt` gives a line is cut
 * on it; `dressOf` says what each run wears by what lies in front of it (RunDress). The climbers' places come back in
 * `climb` (each with its run's lower floor, m), for kit-render to grow.
 */
export function masonryRuns(segs: WallSeg[], yOf: (m: number) => number, plain?: Set<WallSeg>, endAt: (x: number, y: number) => WallEnd | null = () => null,
  dressOf: (r: Run) => RunDress = () => ({})): { group: THREE.Group; climb: (ClimbSpot & { low: number })[] } {
  const g = new THREE.Group(), mats = masonMats(), climb: (ClimbSpot & { low: number })[] = [];
  for (const r of wallRuns(segs)) {
    const dress = dressOf(r), made = runFaces(r, !!plain && r.segs.some((s) => plain.has(s)), r.closed ? [null, null] : [endAt(...r.pts[0]), endAt(...r.pts[r.pts.length - 1])], dress);
    if (!made) continue;
    climb.push(...made.climb.map((c) => ({ ...c, low: r.low })));
    for (const [faces, mat] of [[made.wall, mats.wall], [[...made.trim, ...made.plinth], mats.trim], [made.door, mats.door], ...(made.art.length ? [[made.art, artMat(made.picture!)]] : [])] as [Face[], THREE.Material][]) {
      if (!faces.length) continue;
      const m = new THREE.Mesh(geometry(faces), mat);
      // (the surfaces' foot shade is measured from the mesh's own y 0: the lower floor)
      m.position.y = yOf(r.low); m.castShadow = m.receiveShadow = true; m.name = 'masonry';
      g.add(m);
    }
  }
  return { group: g, climb };
}
