/**
 * A volume's silhouette features: towers and turrets with spires, chimney stacks, cross gables, a raised stretch of
 * ridge and an entrance porch. Each is a few numbers on the volume (`features`), laid out from its footprint and roof
 * every time the building is drawn, so it follows the volume when its walls move. Each grows into plain volumes of its
 * own (expand), which every other part of the building code then draws as it draws any volume: courses, piers,
 * windows, finials and capping included. Their ids are `<volume>~<feature>~<n>` and they carry `of`, the volume they
 * grew from. why: code/2026-12-15-building-silhouette-features
 */
import { defaultRoof, edgeKinds, ridge, wound, type Building, type Openings, type Pt, type Roof, type Volume } from './model';
import { roofLines } from './roofs';
import { coursesOf, isPlinth, pierSpans, roofLift, stoneOf, type Course } from './trim';
import { doorOnWings, wings } from './wings';

type Common = { id: string; name: string; hidden?: boolean };
/**
 * A tower (or a turret) at each named corner (`at` 'corner', `corners`, every corner when absent) or against the middle
 * of each named wall (`at` 'wall', `walls`; `along` 0..1 moves it along the wall). `shape`: square, octagonal or round
 * (twelve sides), `width` across its flats. `out`: how far its centre stands out from the corner, or its face from the
 * wall. `from`: metres above the volume's base it starts (from 2.4 m up it is corbelled out on stepped rings, a turret; lower, it stands on the ground). `rise`:
 * metres its walls stand above the volume's wall top. `spire`: the pitch of its spire in degrees (0: a flat top).
 * `stage`: a square tower carries an octagonal belfry this tall, which takes the spire. `windows`: a narrow window on
 * its outward faces, a row per storey.
 */
export type Tower = Common & { kind: 'tower'; at: 'corner' | 'wall'; corners?: number[]; walls?: number[]; along?: number; shape: 'square' | 'octagon' | 'round'; width: number; out: number; from: number; rise: number; spire: number; stage?: number; windows?: boolean };
/**
 * Chimney stacks, `width` along the roof line by `depth`, standing `rise` metres above the roof where they come out.
 * `place` 'ridge': `count` along each ridge; 'gables': one at the peak of each gable wall, just inside it; 'slope':
 * `count` along each eave wall named in `walls`, `back` metres in from it.
 */
export type Chimneys = Common & { kind: 'chimneys'; place: 'ridge' | 'gables' | 'slope'; count: number; width: number; depth: number; rise: number; back?: number; walls?: number[] };
/**
 * Cross gables: `count` evenly along each eave wall named in `walls` (every eave wall when absent), each `width`
 * wide, its own ridge running into the main roof. `out` 0: a gable rising from the wall top behind the cornice;
 * above 0: a pavilion standing that far proud of the wall from the ground up, its gable over it, wearing the volume's
 * stonework and a window per storey. `pitch`: of its roof (the volume's when absent); kept under the main ridge.
 */
export type CrossGable = Common & { kind: 'crossGable'; walls?: number[]; count: number; width: number; out: number; pitch?: number };
/** A stretch of the volume `width` metres long, its middle `at` (0..1) along the ridge, raised `by` metres with its own roof: a stepped roofline. */
export type Raise = Common & { kind: 'raise'; at: number; width: number; by: number };
/**
 * An entrance porch on wall `wall`, its middle `at` (0..1) along it: a landing `landing` tall with steps down its
 * front, a gabled porch on columns over it `width` wide, reaching `depth` out and `height` tall to its beam's top,
 * roofed at `pitch`, and a door in the wall behind.
 */
export type Porch = Common & { kind: 'porch'; wall: number; at: number; width: number; depth: number; height: number; landing: number; pitch: number };
export type Feature = Tower | Chimneys | CrossGable | Raise | Porch;
export type FeatureKind = Feature['kind'];

const R4 = (x: number) => Math.round(x * 1e4) / 1e4;
/** The numbers each kind needs (building_features.py NEEDS): a feature missing one, or holding something else there, isn't grown. */
const NEEDS: Record<FeatureKind, string[]> = { tower: ['width', 'out', 'from', 'rise', 'spire'], chimneys: ['count', 'width', 'depth', 'rise'], crossGable: ['count', 'width', 'out'], raise: ['at', 'width', 'by'], porch: ['wall', 'at', 'width', 'depth', 'height', 'landing', 'pitch'] };
const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
/** Whether a feature read from a file can be grown: a known kind with an id, every number it needs, numbers in the optional ones it has, and lists of numbers for its walls and corners. */
export function valid(f: Feature): boolean {
  const r = f as unknown as Record<string, unknown>, need = NEEDS[f.kind];
  if (!need || typeof f.id !== 'string' || !need.every((k) => num(r[k]))) return false;
  if (['along', 'stage', 'back', 'pitch'].some((k) => r[k] != null && !num(r[k]))) return false;
  return ['walls', 'corners'].every((k) => r[k] == null || (Array.isArray(r[k]) && (r[k] as unknown[]).every(num)));
}
/** A tower starting lower than this stands on the ground: drawn from the volume's base and walled in the game (building_features.py GROUND_TOWER). why: code/2026-12-15-building-silhouette-features */
export const GROUND_TOWER = 2.4;
/** How many cross gables fit on a wall `len` long: `count`, fewer where each would come out narrower than 0.8 m (0: none fit). */
export const crossCount = (count: number, len: number) => Math.max(0, Math.min(Math.max(1, Math.round(count)), Math.floor((len - 0.3) / 1.1 + 1e-9)));
type Ed = { a: Pt; b: Pt; d: Pt; n: Pt; len: number };
/** The footprint's walls in metres, in its wound order: each one's ends, direction, outward normal and length. */
function wallsOf(v: Volume, cell: number): Ed[] {
  const p = wound(v.poly).map((q): Pt => [q[0] * cell, q[1] * cell]);
  return p.map((a, i) => {
    const b = p[(i + 1) % p.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    return { a, b, d, n: [d[1], -d[0]], len };
  });
}
/** A rectangle in metres: `c` its middle, `d` its along direction (n = its outward normal side), half-lengths. Counter-clockwise. */
function rect(c: Pt, d: Pt, along: number, across: number): Pt[] {
  const n: Pt = [d[1], -d[0]], k = (sa: number, sn: number): Pt => [c[0] + d[0] * along * sa + n[0] * across * sn, c[1] + d[1] * along * sa + n[1] * across * sn];
  return ccw([k(-1, -1), k(1, -1), k(1, 1), k(-1, 1)]);
}
/** A regular polygon of `sides` round `c`, `w` across its flats, one flat facing along `n`. */
function ngon(c: Pt, n: Pt, sides: number, w: number): Pt[] {
  const r = w / 2 / Math.cos(Math.PI / sides), t0 = Math.atan2(n[1], n[0]) + Math.PI / sides;
  return ccw(Array.from({ length: sides }, (_, k): Pt => { const t = t0 + (2 * Math.PI * k) / sides; return [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]; }));
}
const ccw = (p: Pt[]): Pt[] => (p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) < 0 ? [...p].reverse() : p);
const within = (pl: Pt[], p: Pt) => { let c = false; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const a = pl[i], b = pl[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
/** The part of a convex polygon on the side of the line where f <= 0. */
function clip(poly: Pt[], f: (p: Pt) => number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
    if (fa <= 1e-9) out.push(a);
    if ((fa < -1e-9 && fb > 1e-9) || (fa > 1e-9 && fb < -1e-9)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}

/** The volume's stonework for a part grown from it: courses hung from the wall top, and those from the base only where the part stands on the same ground; corner pilasters only on a square part. */
function stoneFor(v: Volume, doc: Building, ground: boolean, square: boolean): { courses?: Course[]; piers?: Volume['piers'] } {
  const s = stoneOf(v, doc), courses = (s.courses ?? []).filter((c) => !c.hidden && (c.from === 'top' || ground)).map(({ walls: _w, ...c }) => c);
  const piers = square ? (s.piers ?? []).filter((p) => !p.hidden && p.kind === 'pilaster' && p.place === 'corners').map(({ walls: _w, ...p }) => p) : [];
  return { ...(courses.length ? { courses } : {}), ...(piers.length ? { piers } : {}) };
}
/** The volume's roof dressing (capping, finials, raking cornice) on a new roof of `kind`. */
const roofFor = (v: Volume, kind: Roof['kind'], more: Partial<Roof> = {}): Roof => {
  const r = v.roof, out: Roof = { ...defaultRoof(), kind, pitch: r.pitch, eave: r.eave, verge: r.verge, thick: r.thick, ...more };
  for (const k of ['cap', 'finial', 'rake'] as const) if (r[k] && out[k] === undefined) out[k] = r[k];
  return out;
};
/** The volume's first window set, sized for a narrower wall: a row per storey of `count` along each wall named. */
function windowsFor(v: Volume, walls: number[], room: number, rows: number, every: number, sill: number): Openings[] {
  const o = v.openings?.find((x) => x.kind === 'window' && !x.hidden);
  if (!o || !walls.length || room < 0.45) return [];
  const width = Math.min(o.width, room), scale = width / o.width;
  const { panel: _p, panelWide: _pw, place: _pl, shift: _s, ...rest } = o;
  return [{ ...rest, id: 'o1', name: 'windows', walls, count: 1, width, height: Math.max(0.6, o.height * Math.max(0.7, scale)), sill, mullions: width < 0.9 ? 0 : o.mullions, rows, every, tracery: width < 0.9 ? false : o.tracery }];
}
/** The walls of a part's footprint that show out of its parent (some of their length, a little outside, not within the parent); a window that lands within it is left out where it is cut (openings.ts). */
function outward(poly: Pt[], parent: Pt[]): number[] {
  return poly.map((a, i) => { const b = poly[(i + 1) % poly.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [0.15, 0.5, 0.85].every((t) => within(parent, [a[0] + (b[0] - a[0]) * t + ((b[1] - a[1]) / l) * 0.1, a[1] + (b[1] - a[1]) * t - ((b[0] - a[0]) / l) * 0.1])) ? -1 : i; }).filter((i) => i >= 0);
}

/** A new feature of `kind` for `v`, its numbers a fair start for a hall a dozen metres long. */
export function newFeature(v: Volume, kind: FeatureKind, cell = 1.2): Feature {
  let k = 1; while ((v.features ?? []).some((f) => f.id === `f${k}`)) k++;
  const id = `f${k}`, ws = wallsOf(v, cell);
  if (kind === 'tower') return { id, name: 'tower', kind, at: 'wall', walls: [frontWall(ws)], shape: 'square', width: 3.2, out: 1, from: 0, rise: 4.5, spire: 68, stage: 2.6, windows: true };
  if (kind === 'chimneys') return { id, name: 'chimneys', kind, place: 'ridge', count: 2, width: 1.2, depth: 0.7, rise: 1.4 };
  if (kind === 'crossGable') return { id, name: 'cross gable', kind, walls: [frontWall(ws)], count: 1, width: 4, out: 0.6 };
  if (kind === 'raise') return { id, name: 'raised ridge', kind, at: 0.5, width: 4, by: 1.8 };
  return { id, name: 'porch', kind: 'porch', wall: frontWall(ws), at: 0.5, width: 3, depth: 2.4, height: 3.6, landing: 0.45, pitch: 35 };
}
/** A turret preset: corbelled octagons at every corner under a steep spire. */
export const newTurret = (v: Volume, cell = 1.2): Tower => ({ ...(newFeature(v, 'tower', cell) as Tower), name: 'turrets', at: 'corner', walls: undefined, shape: 'octagon', width: 1.8, out: 0.5, from: 4, rise: 2.4, spire: 72, stage: 0, windows: true });
/** The wall facing most toward plan +y, a building's front by the kit's custom. */
const frontWall = (ws: Ed[]) => ws.reduce((bi, e, i) => (e.n[1] > ws[bi].n[1] + 1e-6 ? i : bi), 0);

/** The volumes one feature grows into, in metres until the end. Exported for tests; expand is the way in. */
export function grow(v: Volume, f: Feature, doc: Building): { vols: Volume[]; door?: Openings } {
  const cell = doc.cell, ws = wallsOf(v, cell), parent = ws.map((e) => e.a), out: Volume[] = [];
  const add = (poly: Pt[], base: number, top: number, roof: Roof, more: Partial<Volume> = {}) => {
    out.push({ id: `${v.id}~${f.id}~${out.length}`, name: `${v.name}: ${f.name}`, of: v.id, poly: poly.map((p): Pt => [R4(p[0] / cell), R4(p[1] / cell)]), base: R4(base), top: R4(top), roof, ...(v.paint ? { paint: v.paint } : {}), ...more });
  };
  if (f.kind === 'tower') {
    const sides = f.shape === 'square' ? 4 : f.shape === 'octagon' ? 8 : 12, w = Math.max(0.6, f.width), ground = f.from < GROUND_TOWER;
    const spots: { c: Pt; n: Pt }[] = [];
    if (f.at === 'corner') ws.forEach((e, i) => {
      if (f.corners && !f.corners.includes(i)) return;
      const p = ws[(i - 1 + ws.length) % ws.length], bx = p.n[0] + e.n[0], by = p.n[1] + e.n[1], bl = Math.hypot(bx, by) || 1;
      spots.push({ c: [e.a[0] + (bx / bl) * f.out, e.a[1] + (by / bl) * f.out], n: e.n });
    });
    else ws.forEach((e, i) => {
      if (f.walls && !f.walls.includes(i)) return;
      const t = e.len * Math.min(1, Math.max(0, f.along ?? 0.5)), off = f.out - w / 2;
      spots.push({ c: [e.a[0] + e.d[0] * t + e.n[0] * off, e.a[1] + e.d[1] * t + e.n[1] * off], n: e.n });
    });
    const base = ground ? v.base : v.base + f.from, top = Math.max(base + 1, v.top + f.rise), stage = sides === 4 ? Math.max(0, f.stage ?? 0) : 0, spire = f.spire > 1;
    const fin = Math.max(v.roof.finial ?? 0, 0.8) * 1.3;
    for (const { c, n } of spots) {
      const poly = sides === 4 ? rect(c, [-n[1], n[0]], w / 2, w / 2) : ngon(c, n, sides, w), h = top - base;
      const storeys = Math.max(1, Math.floor((h - 0.8) / 3.2)), wins = f.windows === false ? [] : windowsFor(v, outward(poly, parent).filter((_, k) => sides === 4 || k % 2 === 0), Math.min(sides === 4 ? w * 0.45 : w * Math.tan(Math.PI / sides) - 0.2, 1.1), storeys, 3.2, Math.max(0.9, h - storeys * 3.2 + 0.6));
      const roof = stage || !spire ? roofFor(v, 'flat', { eave: 0.12, thick: Math.max(0.25, v.roof.thick), frieze: v.roof.frieze }) : roofFor(v, 'hip', { pitch: f.spire, eave: 0.18, finial: fin });
      add(poly, base, top, roof, { ...stoneFor(v, doc, ground, sides === 4), ...(wins.length ? { openings: wins } : {}) });
      // a corbel under a turret: three rings stepping in toward the wall below it
      if (!ground) for (let k = 1; k <= 3; k++) add(sides === 4 ? rect(c, [-n[1], n[0]], (w / 2) * (1 - 0.14 * k), (w / 2) * (1 - 0.14 * k)) : ngon(c, n, sides, w * (1 - 0.14 * k)), base - 0.28 * k, base - 0.28 * (k - 1), roofFor(v, 'flat', { eave: 0, thick: 0 }));
      if (stage) {
        const sw = w * 0.78, sp = ngon(c, n, 8, sw);
        add(sp, top, top + stage, spire ? roofFor(v, 'hip', { pitch: f.spire, eave: 0.16, finial: fin }) : roofFor(v, 'flat', { eave: 0.1 }), { ...stoneFor(v, doc, false, false), openings: [{ id: 'o1', name: 'louvres', kind: 'window', walls: [0, 2, 4, 6], count: 1, width: Math.min(0.7, sw * 0.28), height: Math.min(1.8, stage - 0.7), sill: 0.35, head: 'round', depth: 0.3, frame: 0.05, mullions: 0, hood: true }] });
      }
    }
  } else if (f.kind === 'chimneys') {
    const lift = roofLift(v, doc), at = roofHeight(v, doc, lift), w = Math.max(0.3, f.width), d = Math.max(0.3, f.depth), kinds = edgeKinds(v.poly, v.roof);
    const stack = (c: Pt, dir: Pt) => {
      const poly = rect(c, dir, w / 2, d / 2), zs = poly.map(at), lo = Math.min(...zs), hi = Math.max(...zs, at(c)), top = hi + Math.max(0.3, f.rise);
      add(poly, Math.max(v.base, lo - 0.5), top, roofFor(v, 'flat', { eave: 0.06, thick: 0.14 }), { stack: true, courses: [{ id: 'c1', name: 'cap', profile: 'band', at: 0, from: 'top', scale: 1.1, wrap: true }, { id: 'c2', name: 'necking', profile: 'band', at: 0.42, from: 'top', scale: 0.8, wrap: true }] });
      // the pots: one, or two along a wide stack
      const pots = w >= 0.9 ? [-w / 4, w / 4] : [0];
      for (const s of pots) add(rect([c[0] + dir[0] * s, c[1] + dir[1] * s], dir, 0.13, 0.13), top, top + 0.45, roofFor(v, 'flat', { eave: 0, thick: 0 }), { stack: true });
    };
    if (v.roof.kind === 'flat') return { vols: [] };
    if (f.place === 'ridge') for (const l of roofLines(v, doc).filter((x) => x.kind === 'ridge')) {
      const len = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]), dir: Pt = [(l.b[0] - l.a[0]) / len, (l.b[1] - l.a[1]) / len], n = Math.max(1, Math.round(f.count));
      for (let k = 0; k < n; k++) { const t = (len * (k + 0.5)) / n; stack([l.a[0] + dir[0] * t, l.a[1] + dir[1] * t], dir); }
    }
    else if (f.place === 'gables') ws.forEach((e, i) => {
      if (kinds[i] !== 'gable' || (f.walls && !f.walls.includes(i)) || !kinds.includes('eave')) return;
      const m: Pt = [(e.a[0] + e.b[0]) / 2 - e.n[0] * (d / 2 + 0.15), (e.a[1] + e.b[1]) / 2 - e.n[1] * (d / 2 + 0.15)];
      stack(m, e.d);
    });
    else ws.forEach((e, i) => {
      if (kinds[i] !== 'eave' || (f.walls && !f.walls.includes(i))) return;
      const n = Math.max(1, Math.round(f.count)), back = Math.max(0.2, f.back ?? 1) + d / 2;
      for (let k = 0; k < n; k++) { const t = (e.len * (k + 0.5)) / n; stack([e.a[0] + e.d[0] * t - e.n[0] * back, e.a[1] + e.d[1] * t - e.n[1] * back], e.d); }
    });
  } else if (f.kind === 'crossGable') {
    if (v.roof.kind === 'flat') return { vols: [] };
    const kinds = edgeKinds(v.poly, v.roof), cx = parent.reduce((s, p) => s + p[0], 0) / parent.length, cy = parent.reduce((s, p) => s + p[1], 0) / parent.length;
    const lift = roofLift(v, doc), z0 = v.top + lift, peak = ridge(v, cell, doc.volumes, lift), ground = f.out > 0.05;
    ws.forEach((e, i) => {
      if (kinds[i] !== 'eave' || (f.walls && !f.walls.includes(i))) return;
      // its back reaches the volume's middle, under the main roof; its ridge stays a little under the main one
      const reach = Math.max(0.5, (cx - e.a[0]) * -e.n[0] + (cy - e.a[1]) * -e.n[1]), n = crossCount(f.count, e.len), w = Math.min(Math.max(0.8, f.width), e.len / n - 0.3);
      if (n < 1) return;
      const pitch = Math.min(f.pitch ?? v.roof.pitch, (Math.atan(Math.max(0.05, (peak - 0.3 - z0) / (w / 2 + v.roof.verge))) * 180) / Math.PI);
      for (let k = 0; k < n; k++) {
        const t = (e.len * (k + 0.5)) / n, o = ground ? f.out : 0, mid: Pt = [e.a[0] + e.d[0] * t + (e.n[0] * (o - reach)) / 2, e.a[1] + e.d[1] * t + (e.n[1] * (o - reach)) / 2];
        const poly = rect(mid, e.d, w / 2, (o + reach) / 2), axis: 'x' | 'y' = Math.abs(e.n[0]) > Math.abs(e.n[1]) ? 'x' : 'y';
        const front = poly.findIndex((p, j) => { const q = poly[(j + 1) % poly.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return ((q[1] - p[1]) / l) * e.n[0] - ((q[0] - p[0]) / l) * e.n[1] > 0.9; });
        const storeys = Math.max(1, Math.round((v.top - v.base) / 3.2)), wins = ground ? windowsFor(v, [front], Math.min(w * 0.5, 1.4), storeys, (v.top - v.base) / storeys, v.openings?.find((x) => x.kind === 'window')?.sill ?? 1) : [];
        const r = roofFor(v, 'gable', { axis, pitch, emblem: v.roof.emblem, emblemArt: v.roof.emblemArt, emblemAt: v.roof.emblemAt, frieze: v.roof.frieze });
        add(poly, ground ? v.base : v.top, v.top, r, { ...(ground ? stoneFor(v, doc, true, true) : {}), ...(wins.length ? { openings: wins } : {}) });
      }
    });
  } else if (f.kind === 'raise') {
    if (v.roof.kind === 'flat') return { vols: [] };
    const xs = parent.map((p) => p[0]), ys = parent.map((p) => p[1]);
    const ax = v.roof.kind === 'gable' ? (v.roof.axis === 'y' ? 1 : 0) : Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys) ? 0 : 1;
    const lo = Math.min(...parent.map((p) => p[ax])), hi = Math.max(...parent.map((p) => p[ax])), c = lo + (hi - lo) * Math.min(1, Math.max(0, f.at));
    // kept a hair inside the volume's ends, so its walls never lie in the same plane as the volume's gables
    const a = Math.max(lo + 0.03, c - f.width / 2), b = Math.min(hi - 0.03, c + f.width / 2);
    if (b - a < 0.5) return { vols: [] };
    const poly = clip(clip(parent, (p) => a - p[ax]), (p) => p[ax] - b), by = Math.max(0.3, f.by);
    const { dormers: _d, ...r } = v.roof;
    const wins = by >= 1.6 ? windowsFor(v, outward(poly, []).filter((k) => { const p = poly[k], q = poly[(k + 1) % poly.length]; return Math.abs(p[ax] - q[ax]) > 0.1; }), 1.2, 1, 3, 0.35) : [];
    if (poly.length >= 3) add(ccw(poly), v.top, v.top + by, { ...r }, { ...stoneFor(v, doc, false, false), ...(wins.length ? { openings: wins.map((o) => ({ ...o, height: Math.min(o.height, by - 0.6), count: Math.max(1, Math.round((b - a) / 2.6)) })) } : {}) });
  } else if (f.kind === 'porch') {
    const e = ws[((Math.round(f.wall) % ws.length) + ws.length) % ws.length];
    if (!e) return { vols: [] };
    const t = e.len * Math.min(1, Math.max(0, f.at)), w = Math.max(1.2, f.width), dp = Math.max(0.8, f.depth), land = Math.max(0.15, Math.min(0.75, f.landing));
    const P = (s: number, o: number): Pt => [e.a[0] + e.d[0] * s + e.n[0] * o, e.a[1] + e.d[1] * s + e.n[1] * o];
    // the landing: a little wider and deeper than the porch, steps down its front
    const lp = rect(P(t, (dp + 0.5) / 2 - 0.05), e.d, w / 2 + 0.35, (dp + 0.5) / 2 + 0.05), lfront = frontOf(lp, e.n);
    add(lp, v.base, v.base + land, roofFor(v, 'flat', { eave: 0, thick: 0.1 }), { steps: { walls: [lfront], tread: 0.34, rise: 0.15 } });
    const pp = rect(P(t, dp / 2 + 0.02), e.d, w / 2, dp / 2), pfront = frontOf(pp, e.n), sidesOf = [0, 1, 2, 3].filter((k) => k !== (pfront + 2) % 4);
    const axis: 'x' | 'y' = Math.abs(e.n[0]) > Math.abs(e.n[1]) ? 'x' : 'y';
    add(pp, v.base + land, v.base + land + Math.max(2, f.height), roofFor(v, 'gable', { axis, pitch: f.pitch, eave: 0.25, verge: 0.25, rake: v.roof.rake || 0.22, emblem: v.roof.emblem ? Math.min(v.roof.emblem, w * 0.3) : undefined, emblemArt: v.roof.emblemArt }),
      { colonnade: { walls: sidesOf, spacing: porchSpacing(w), width: 0.38, round: true, beam: 0.55, pedestal: 0.35, capitals: true }, ...stoneFor(v, doc, false, false) });
    // the door: in the clear stretch of wall under the porch nearest its middle, between any pilasters there
    const wi = ws.indexOf(e), dh = Math.min(Math.max(2, f.height - 0.7), 3.2), z0 = v.base + land;
    const piers = pierSpans(v, doc, wi, e.len, z0, z0 + dh).sort((x, y) => x[0] - y[0]), free: [number, number][] = [];
    let s0 = t - w / 2 + 0.2;
    for (const [p0, p1] of [...piers, [Infinity, Infinity] as [number, number]]) { const s1 = Math.min(t + w / 2 - 0.2, p0 - 0.08); if (s1 > s0) free.push([s0, s1]); s0 = Math.max(s0, p1 + 0.08); }
    const room = free.filter(([a, b]) => b - a >= 0.9).sort((x, y) => Math.abs(Math.min(Math.max(t, x[0]), x[1]) - t) - Math.abs(Math.min(Math.max(t, y[0]), y[1]) - t))[0];
    if (!room) return { vols: out };
    const dw = Math.min(1.6, porchSpacing(w) - 0.5, room[1] - room[0]), tc = Math.min(Math.max(t, room[0] + dw / 2), room[1] - dw / 2);
    const door: Openings = { id: `${f.id}~door`, name: 'porch door', kind: 'door', walls: [wi], count: 1, width: R4(dw), height: R4(dh), sill: R4(land), head: 'round', depth: 0.3, frame: 0.08, mullions: 0, hood: true, keystone: true, shift: R4(tc - e.len / 2) };
    return { vols: out, door };
  }
  return { vols: out };
}
/** A porch's column spacing: an odd number of bays across its front (one, or three on a wide porch), so the door stands in the middle bay, never behind a column. */
const porchSpacing = (w: number) => (w < 4.6 ? w : w / 3);
/** The wall of a rectangle (rect) facing along n. */
const frontOf = (poly: Pt[], n: Pt) => poly.findIndex((p, j) => { const q = poly[(j + 1) % poly.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return ((q[1] - p[1]) / l) * n[0] - ((q[0] - p[0]) / l) * n[1] > 0.9; });
/** The main roof's height over a plan point in metres, flat roofs at their top. */
function roofHeight(v: Volume, doc: Building, lift: number): (p: Pt) => number {
  // the volume's own roof alone, so a stack set into a slope next to a taller wing still measures from its own slates
  const lines = wallsOf(v, doc.cell), kinds = edgeKinds(v.poly, v.roof), eaves = lines.filter((_, i) => kinds[i] === 'eave'), tan = Math.tan((Math.max(1, Math.min(80, v.roof.pitch)) * Math.PI) / 180);
  return (p) => (eaves.length && v.roof.kind !== 'flat' ? v.top + lift + tan * Math.min(...eaves.map((e) => -((p[0] - e.a[0]) * e.n[0] + (p[1] - e.a[1]) * e.n[1]))) : v.top);
}

/** Features that read the volume's roof, which a volume drawn as wings (wings.ts) doesn't have: grown on each wing instead (ridge and gable chimneys) or not at all. */
const ROOFED = (f: Feature) => f.kind === 'crossGable' || f.kind === 'raise' || (f.kind === 'chimneys' && f.place === 'slope');
/**
 * The building with every volume's features grown into volumes of their own, each set after the volume it grew from,
 * and every volume whose footprint bends inward at right angles drawn as its wings (wings.ts) in its place; a porch's
 * door joins its volume's openings. The building itself is not changed. Features are laid out against the building as
 * it is (the volumes' own roofs), not against one another. On a volume drawn as wings, towers and porches still follow
 * its outline, ridge and gable chimneys stand on each wing, and cross gables, raised ridges and chimneys on a slope
 * are left out.
 */
export function expand(doc: Building): Building {
  const split = new Map(doc.volumes.map((v) => [v, v.poly.length >= 4 ? wings(v) : null]));
  if (![...split.values()].some(Boolean) && !doc.volumes.some((v) => v.features?.some((f) => !f.hidden && valid(f)))) return doc;
  // the building with its wings in place, which the features are laid out against
  const base: Building = { ...doc, volumes: doc.volumes.flatMap((v) => split.get(v) ?? [v]) }, volumes: Volume[] = [];
  for (const v of doc.volumes) {
    const fs = (v.features ?? []).filter((f) => !f.hidden && valid(f)), parts = split.get(v);
    if (v.poly.length < 3) { volumes.push(v); continue; }
    if (!parts) {
      const grown = fs.map((f) => grow(v, f, base)), doors = grown.flatMap((g) => (g.door ? [g.door] : []));
      volumes.push(doors.length ? { ...v, openings: [...(v.openings ?? []), ...doors] } : v, ...grown.flatMap((g) => g.vols));
      continue;
    }
    const own = fs.filter((f) => !ROOFED(f) && f.kind !== 'chimneys'), each = fs.filter((f) => f.kind === 'chimneys' && !ROOFED(f));
    const grown = own.map((f) => grow(v, f, base)), wingsOut = parts.map((p) => ({ ...p }));
    for (const g of grown) if (g.door) { const at = doorOnWings(g.door, v, wingsOut, doc.cell); if (at) at.part.openings = [...(at.part.openings ?? []), at.door]; }
    volumes.push(...wingsOut, ...grown.flatMap((g) => g.vols), ...wingsOut.flatMap((p) => each.flatMap((f) => grow(p, f, base).vols)));
  }
  return { ...doc, volumes };
}
/** The volume a drawn volume stands for in the editor: itself, or the one it grew from. */
export const ownerOf = (v: Volume) => v.of ?? v.id;

/**
 * Footings for a building standing across terrace levels: under each volume named in `drops` (by id, grown parts
 * included; a wing takes its volume's), a block of the same outline from the lower ground under it up to its base, `drops[id]` metres deep,
 * wearing the volume's plinth at its own foot. The building stands on its main terrace (compile.py buildings); these
 * carry it down to the lower ground beside, as a basement storey shows on a falling site.
 * why: code/2026-12-15-buildings-across-terraces
 */
export function footings(full: Building, drops: Record<string, number> | undefined): Volume[] {
  if (!drops) return [];
  const out: Volume[] = [];
  for (const v of full.volumes) {
    const d = drops[v.id] ?? (v.id.includes('~wing~') && v.of ? drops[v.of] : undefined);
    if (!d || d < 0.01 || v.poly.length < 3) continue;
    const plinth = coursesOf(v, full).filter((c) => !c.hidden && isPlinth(c)).map(({ walls: _w, ...c }) => c);
    out.push({ id: `${v.id}~footing`, name: `${v.name}: footing`, of: ownerOf(v), poly: v.poly, base: R4(v.base - d), top: v.base, roof: { ...defaultRoof(), kind: 'flat', eave: 0, thick: 0 }, ...(plinth.length ? { courses: plinth } : {}), ...(v.paint ? { paint: v.paint } : {}) });
  }
  return out;
}
