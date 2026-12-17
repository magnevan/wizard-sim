/**
 * Terrace retaining walls and parapets, dressed as the academy's buildings are: every run of plain wall sections in a
 * scene becomes one wall of the building system (lab/building), so it wears the same wall stone and dressed stone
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
import { trimStone, wallStone } from './building/surface';
import { trimParts, type Course, type Piers } from './building/trim';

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
};

let MATS: { wall: THREE.Material; trim: THREE.Material } | undefined;
/** The building system's own wall and dressed stone (one pair for every wall, so the game's batching merges them). */
export const masonMats = () => (MATS ??= {
  // the buildings' own cream sandstone in their own colours, the warmth left to the light; each block its own shade with dark
  // joints, the foot darker and mossy, rain streaks under the cornice, so a wall reads weathered at the game's distance
  // (why: code/2026-12-15-masonry-walls-by-rule)
  wall: wallStone({ foot: 0.85, moss: MASON.moss, streak: 0.5, blocks: { l: 1.2, h: 0.6, joint: 0.012, shoulder: 0.04, tone: 0.75, dark: 0.45 } }),
  trim: trimStone({ foot: 0.75, moss: MASON.moss, streak: 0.4, blocks: { l: 0.75, h: 0.6, joint: 0.006, shoulder: 0.015, tone: 0.3, each: true, dark: 0.55 } }),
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

/** One run as a building volume: its footprint (metres) wound as the building code expects, and which of its walls are the face. */
export function runVolume(pts: Pt[], closed: boolean, drop: number, plain = false, ends: [WallEnd | null, WallEnd | null] = [null, null]): { v: Volume; doc: Building; face: boolean[]; closed: boolean } | null {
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
  const tall = drop > 3, arched = !plain && drop >= MASON.arches;
  const courses: Course[] = [course('plinth', 'plinth', MASON.footing, 'base', tall ? 1.25 : 1), course('cornice', 'cornice', 0, 'top', tall ? 0.8 : 0.6)];
  // a string course on a tall wall, unless it has the row of blind arches to break it up instead
  if (tall && !arched) courses.push(course('band', 'band', MASON.footing + drop * 0.55, 'base', 1.2));
  // the blind arches: niches sunk 0.28 m under round heads, framed by a dressed-stone surround (a hood moulding run on
  // down both jambs to the foot), standing on the plinth, in every third bay
  const ah = Math.min(3.4, drop - 1.2), openings: Openings[] = arched ? [{ id: 'blind', name: 'blind arches', kind: 'window', walls, count: 1, place: 'bays', bayEvery: 3,
    width: Math.max(1.1, Math.min(2.0, ah * 0.55)), height: ah, sill: MASON.footing + 0.6, head: 'round', depth: 0.28, frame: 0.1, mullions: 0, hood: true, shafts: true }] : [];
  const piers: Piers[] = drop < MASON.minDrop || plain ? [] : [{ id: 'b', name: 'buttresses', kind: 'buttress', place: 'both', width: tall ? 0.9 : 0.7, depth: tall ? 0.6 : 0.4,
    spacing: MASON.spacing, from: 0, to: tall ? 0.45 : 0.34, steps: 2, taper: 0.6, slope: 0.25, walls, corner: 'wrap' }];
  const v: Volume = { id: 'wall', name: 'wall', poly, base: -MASON.footing, top: drop + 0.02, roof: { kind: 'flat', pitch: 0, axis: 'x', edge: 0, eave: 0, verge: 0, thick: 0.2 }, courses, piers, openings };
  // (its plinth is its own, from the lower floor: not the buildings' default, which would sit buried in the footing)
  return { v, doc: { schema: 1, name: 'wall', cell: 1, notes: '', plinth: false, volumes: [v] }, face, closed };
}

/**
 * The faces of a run's wall itself, its face and its ends (its back in the ground; runFaces adds its top), with
 * the blind arches cut into the face: the wall stone left round them, and their own parts (openings.ts) by stone.
 */
function wallFaces(v: Volume, doc: Building, face: boolean[], closed: boolean): { wall: Face[]; trim: Face[] } {
  const p = v.poly, n = p.length, all: Face[] = [];
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, o: V3 = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0];
    all.push({ pts: [[a[0], a[1], v.base], [b[0], b[1], v.base], [b[0], b[1], v.top], [a[0], a[1], v.top]], out: o });
  }
  const back = (i: number) => { const a = p[i], b = p[(i + 1) % n]; return !closed && !face[i] && Math.hypot(b[0] - a[0], b[1] - a[1]) > MASON.depth + 1e-3; };   // the strip's back: unseen
  const cut = cutOpenings(v, doc, all.map((f, i) => (back(i) ? { ...f, pts: [] } : f)));
  // an arch's reveal and ring in dressed stone (as a building's), its sunk back (the pane's place) in the wall stone
  const parts = (mats: string[]) => cut.parts.filter((q) => mats.includes(q.mat)).flatMap((q) => q.faces);
  // (the pane's own picture coordinates dropped: the stone is laid by the face's metres, as on the wall)
  return { wall: [...cut.walls.filter((f) => f.pts.length >= 3), ...parts(['glass']).map((f) => ({ pts: f.pts, out: f.out }))], trim: parts(['wall', 'frame']) };
}

/**
 * A run's faces, in metres over its lower floor: the wall's own, and its dressing (plinth, courses, cornice, buttresses,
 * blind arches). A `plain` run (a ramp runs along it, kit-ramp.ts) keeps its courses but has no buttresses or arches.
 */
export function runFaces(r: { pts: Pt[]; closed: boolean; h: number; low: number }, plain = false, ends: [WallEnd | null, WallEnd | null] = [null, null]): { wall: Face[]; trim: Face[]; plinth: Face[] } | null {
  const made = runVolume(r.pts, r.closed, r.h - r.low, plain, ends);
  if (!made) return null;
  const w = wallFaces(made.v, made.doc, made.face, made.closed);
  // its top, a hair under the upper floor (which covers it behind the edge's line): the strip between the face and
  // that line, seen from above
  const cap: Face = { pts: made.v.poly.map(([x, y]): V3 => [x, y, made.v.top - 0.03]), out: [0, 0, 1], concave: true };
  // (the plinth in the buildings' plinth stone, the dressed stone's alt, so a wall and a building beside it stand on
  // the same course; drawn in the trim mesh)
  const parts = trimParts(made.v, made.doc), isP = (p: { key: string }) => p.key === 'c:plinth';
  return { wall: w.wall, trim: [...w.trim, cap, ...parts.filter((p) => !isP(p)).flatMap((p) => p.faces)], plinth: parts.filter(isP).flatMap((p) => p.faces.map((f) => ({ ...f, alt: true }))) };
}
/** Every run of plain wall in a scene, drawn: one group, its meshes by material, each run standing on its lower floor. Runs with a section in `plain` get no buttresses or arches; an open run's end where `endAt` gives a line is cut on it. */
export function masonryRuns(segs: WallSeg[], yOf: (m: number) => number, plain?: Set<WallSeg>, endAt: (x: number, y: number) => WallEnd | null = () => null): THREE.Group {
  const g = new THREE.Group(), mats = masonMats();
  for (const r of wallRuns(segs)) {
    const made = runFaces(r, !!plain && r.segs.some((s) => plain.has(s)), r.closed ? [null, null] : [endAt(...r.pts[0]), endAt(...r.pts[r.pts.length - 1])]);
    if (!made) continue;
    for (const [faces, mat] of [[made.wall, mats.wall], [[...made.trim, ...made.plinth], mats.trim]] as [Face[], THREE.Material][]) {
      if (!faces.length) continue;
      const m = new THREE.Mesh(geometry(faces), mat);
      // (the surfaces' foot shade is measured from the mesh's own y 0: the lower floor)
      m.position.y = yOf(r.low); m.castShadow = m.receiveShadow = true; m.name = 'masonry';
      g.add(m);
    }
  }
  return g;
}
