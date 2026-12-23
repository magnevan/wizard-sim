/**
 * The battery's tower: a round stone tower under a ribbed copper dome, brass pipes climbing its wall and the academy's
 * star on its battlements. Built in code from the walls' own stone (building/),
 * so it is as sharp as what stands round it. Its picture: content/generated/meshy/kit-src/court/setpiece-battery-tower.png.
 * On its east side, the hook its lantern hung from, bent open: the goblin has the lantern (view3d/garden.ts).
 * why: code/2026-12-23-battery-tower-in-code
 *
 * Metres, x east, y south (the camera's side), z up, unless a function says u.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { M, geometry, volumeGroup } from './building/mesh';
import type { Building, Face, Pt, V3, Volume } from './building/model';

/** `dressed` is the railings' and copings' plain cut stone; `star` the pipes' enamel band. */
export type TowerMats = Record<'wall' | 'dressed' | 'gold' | 'glass' | 'brass' | 'star' | 'copper', THREE.Material>;

const TAU = Math.PI * 2, SIDES = 16;
/** m: radius to the corners (the plinth, the drum, the battlements, the dome's drum) and the heights they stand between. */
const R = { plinth: 3.55, drum: 2.55, head: 2.8, dome: 1.85 };
const Z = { plinth: 1.25, drum: 1.85, head: 7.1, deck: 7.45, wall: 8, merlon: 8.5, dome: 8.65 };
/** The dome: how high it swells over its drum (m), and how far round toward its top it is drawn before the cupola covers it (radians). */
const DOME = { rise: 1.25, to: 1.3, ribs: 16 };
/** Walls whose middles face the eight compass points carry windows; those between, pilasters. */
const FACES = [1, 3, 5, 7, 9, 11, 13, 15], BETWEEN = [0, 2, 4, 6, 8, 10, 12, 14];
/** Which way wall i of the drum faces (radians from east, toward the south). */
const facing = (i: number): number => ((i + 1) * TAU) / SIDES;
const EAST = 15;
/** The distance from the axis to the middle of a wall of a polygon of `n` sides whose corners stand `r` out. */
const flat = (r: number, n = SIDES): number => r * Math.cos(Math.PI / n);

const poly = (r: number, n = SIDES): Pt[] => Array.from({ length: n }, (_, k) => { const a = ((k + 0.5) * TAU) / n; return [Math.cos(a) * r, Math.sin(a) * r]; });

function tower(): Building {
  const lid = { kind: 'flat', pitch: 45, eave: 0, verge: 0, thick: 0.03 } as const;
  const vol = (id: string, r: number, base: number, top: number, more: Partial<Volume> = {}, n = SIDES): Volume => ({ id, name: id, poly: poly(r, n), base, top, roof: { ...lid }, courses: [], ...more });
  const course = (id: string, profile: string, from: 'base' | 'top', at: number, scale: number) => ({ id, name: id, profile, from, at, scale, wrap: true });
  return { schema: 1, name: 'battery-tower', cell: 1, notes: '', plinth: false, volumes: [
    vol('plinth', R.plinth, 0, Z.plinth, { roof: { ...lid, eave: 0.1, thick: 0.14 }, courses: [course('foot', 'plinth', 'base', 0, 0.9)] }, 24),
    vol('step-1', 3.2, Z.plinth, 1.55, {}, 24), vol('step-2', 2.92, 1.55, Z.drum, {}, 24),
    vol('drum', R.drum, Z.drum, Z.head, {
      courses: [course('foot', 'plinth', 'base', 0, 0.7), { ...course('head', 'cornice', 'top', 0, 1.1), wrap: false }, { ...course('brackets', 'modillion', 'top', 0.24, 1), wrap: false, dash: { width: 0.18, every: 0.5 } }],
      piers: [{ id: 'pilasters', name: 'pilasters', kind: 'pilaster', place: 'spaced', walls: BETWEEN, by: 'count', count: 1, spacing: 1, width: 0.42, depth: 0.13, from: 0, to: 0.62, strip: true }],
      openings: [{ id: 'windows', name: 'windows', kind: 'window', walls: FACES, count: 1, width: 0.62, height: 1.95, sill: 0.5, head: 'round', depth: 0.22, frame: 0.05, mullions: 1, transom: 0.95, hood: true }],
    } as Partial<Volume>),
    vol('head', R.head, Z.head, Z.deck, { roof: { ...lid, eave: 0.06, thick: 0.1 } }),
    vol('dome', R.dome, Z.deck, Z.dome, {
      openings: [{ id: 'lights', name: 'lights', kind: 'window', walls: FACES, count: 1, width: 0.42, height: 0.85, sill: 0.2, head: 'round', depth: 0.1, frame: 0.05, mullions: 0 }],
    } as Partial<Volume>),
  ] };
}

/* ---------- cut stone, as faces ---------- */

/** A point `r` out and `s` to the left (seen from outside) of the way `a` faces. */
const from = (a: number, r: number, s: number, z: number): V3 => [Math.cos(a) * r + Math.sin(a) * s, Math.sin(a) * r - Math.cos(a) * s, z];
/** A block facing `a`: from r0 to r1 out, w wide, z0 to z1 up. */
function block(a: number, r0: number, r1: number, w: number, z0: number, z1: number): Face[] {
  const h = w / 2, q = (r: number, s: number, z: number) => from(a, r, s, z), o: V3 = [Math.cos(a), Math.sin(a), 0], l: V3 = [Math.sin(a), -Math.cos(a), 0];
  return [
    { pts: [q(r1, -h, z0), q(r1, h, z0), q(r1, h, z1), q(r1, -h, z1)], out: o },
    { pts: [q(r0, -h, z0), q(r0, h, z0), q(r0, h, z1), q(r0, -h, z1)], out: [-o[0], -o[1], 0] },
    { pts: [q(r0, h, z0), q(r1, h, z0), q(r1, h, z1), q(r0, h, z1)], out: l },
    { pts: [q(r0, -h, z0), q(r1, -h, z0), q(r1, -h, z1), q(r0, -h, z1)], out: [-l[0], -l[1], 0] },
    { pts: [q(r0, -h, z1), q(r1, -h, z1), q(r1, h, z1), q(r0, h, z1)], out: [0, 0, 1] },
    { pts: [q(r0, -h, z0), q(r1, -h, z0), q(r1, h, z0), q(r0, h, z0)], out: [0, 0, -1] },
  ];
}
/** A hollow ring of walls, corners r0 (inside) and r1 (outside) out, z0 to z1 up, its top closed (and its underside, if `under`). */
function ringWall(r0: number, r1: number, z0: number, z1: number, under = false): Face[] {
  const a = poly(r0), b = poly(r1), out: Face[] = [];
  for (let k = 0; k < SIDES; k++) {
    const j = (k + 1) % SIDES, m = facing(k), o: V3 = [Math.cos(m), Math.sin(m), 0], at = (p: Pt, z: number): V3 => [p[0], p[1], z];
    out.push({ pts: [at(b[k], z0), at(b[j], z0), at(b[j], z1), at(b[k], z1)], out: o }, { pts: [at(a[k], z0), at(a[j], z0), at(a[j], z1), at(a[k], z1)], out: [-o[0], -o[1], 0] },
      { pts: [at(a[k], z1), at(a[j], z1), at(b[j], z1), at(b[k], z1)], out: [0, 0, 1] });
    if (under) out.push({ pts: [at(a[k], z0), at(a[j], z0), at(b[j], z0), at(b[k], z0)], out: [0, 0, -1] });
  }
  return out;
}
/** A round window's stone surround on the wall facing `a`: a ring of cut stones round (z), r0 to r1, standing from the wall at `r` to `r + d`. */
function surround(a: number, r: number, z: number, r0: number, r1: number, d: number): Face[] {
  const n = 12, out: Face[] = [], p = (t: number, q: number, o: number): V3 => from(a, r + o, Math.cos(t) * q, z + Math.sin(t) * q), face: V3 = [Math.cos(a), Math.sin(a), 0];
  for (let k = 0; k < n; k++) {
    const t0 = (k / n) * TAU, t1 = ((k + 1) / n) * TAU, tm = (t0 + t1) / 2, way: V3 = [Math.sin(a) * Math.cos(tm), -Math.cos(a) * Math.cos(tm), Math.sin(tm)];
    out.push({ pts: [p(t0, r0, d), p(t1, r0, d), p(t1, r1, d), p(t0, r1, d)], out: face }, { pts: [p(t0, r1, -0.02), p(t1, r1, -0.02), p(t1, r1, d), p(t0, r1, d)], out: way },
      { pts: [p(t0, r0, -0.02), p(t1, r0, -0.02), p(t1, r0, d), p(t0, r0, d)], out: [-way[0], -way[1], -way[2]] });
  }
  return out;
}

/* ---------- metal, as geometry in u, y up ---------- */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x * M, z * M, y * M);
/** Turned about the tower's axis: corners [r, z] from the foot up. */
const turned = (pts: [number, number][], n = 32): THREE.BufferGeometry => new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r * M, z * M)), n);
/** A ring round the axis, `r` out at height z, its bar `w` thick. */
const hoop = (r: number, z: number, w: number, n = 32): THREE.BufferGeometry => new THREE.TorusGeometry(r * M, w * M, 8, n).rotateX(Math.PI / 2).translate(0, z * M, 0);
/** Its picture coordinates cut to a square of the picture: from `at`, `size` across. */
function shifted(g: THREE.BufferGeometry, at: number, size: number): THREE.BufferGeometry {
  const a = g.getAttribute('uv');
  for (let i = 0; i < a.count; i++) a.setXY(i, at + a.getX(i) * size, at + a.getY(i) * size);
  return g;
}
/** The star of the enamel band's picture, `s` across, on the wall facing `a`, its middle r out at height z: the picture's middle, clear of its gilt edges. */
const starPlate = (a: number, r: number, z: number, s: number): THREE.BufferGeometry => shifted(new THREE.PlaneGeometry(s * M, s * M), 0.18, 0.64).rotateY(Math.PI / 2 - a).translate(Math.cos(a) * r * M, z * M, Math.sin(a) * r * M);
/** A round pane, `r` across from its middle, its picture coordinates saying which window it is (surface.ts glazing reads them, as openings.ts writes them). */
function pane(r: number, own: number): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(r * M, 20), p = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / M + 32 + 64 * own, p.getY(i) / M + r + 16 * Math.round(r * 4));
  return g;
}
const box = (a: number, r0: number, r1: number, w: number, z0: number, z1: number): THREE.BufferGeometry => new THREE.BoxGeometry(w * M, (z1 - z0) * M, (r1 - r0) * M).rotateY(Math.PI / 2 - a).translate(Math.cos(a) * ((r0 + r1) / 2) * M, ((z0 + z1) / 2) * M, Math.sin(a) * ((r0 + r1) / 2) * M);

/** Points of a pipe's way: [degrees round from east toward the south, m out, m up]. */
type Way = [number, number, number][];
const PIPE = { r: 0.23, bend: 0.3, collar: 0.1, every: 1.5 };
/** A pipe bending gently round the tower through its way, and its collars. */
function pipe(way: Way, r = PIPE.r): { tube: THREE.BufferGeometry; collars: THREE.BufferGeometry[] } {
  // its way in steps of about 5 cm round the axis, each corner then rounded by averaging along the way
  const raw: THREE.Vector3[] = [];
  way.slice(1).forEach((b, i) => {
    const a = way[i], L = Math.hypot(((b[0] - a[0]) * TAU * b[1]) / 360, b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.round(L / 0.05));
    for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n, g = ((a[0] + (b[0] - a[0]) * t) * TAU) / 360, q = a[1] + (b[1] - a[1]) * t; raw.push(V(Math.cos(g) * q, Math.sin(g) * q, a[2] + (b[2] - a[2]) * t)); }
  });
  const w = Math.round(PIPE.bend / 0.05), line = raw.map((_, i) => {
    const h = Math.min(w, i, raw.length - 1 - i), s = new THREE.Vector3();
    for (let k = -h; k <= h; k++) s.add(raw[i + k]);
    return s.multiplyScalar(1 / (2 * h + 1));
  });
  const curve = new THREE.CatmullRomCurve3(line.filter((_, i) => i % 3 === 0 || i === line.length - 1)), L = curve.getLength() / M;
  const tube = new THREE.TubeGeometry(curve, Math.round(L / 0.1), r * M, 16);
  const n = Math.max(1, Math.round(L / PIPE.every)), collars = Array.from({ length: n + 1 }, (_, k) => {
    const t = Math.min(1 - 0.1 / L, Math.max(0.1 / L, k / n)), at = curve.getPointAt(t), d = curve.getTangentAt(t);
    // a flange: a broad ring between two thin lips
    const w = PIPE.collar * M, q = r * M, ring = new THREE.LatheGeometry([[q, -w], [q * 1.32, -w], [q * 1.32, -w * 0.62], [q * 1.2, -w * 0.5], [q * 1.2, w * 0.5], [q * 1.32, w * 0.62], [q * 1.32, w], [q, w]].map(([x, y]) => new THREE.Vector2(x, y)), 18);
    return ring.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)).translate(at.x, at.y, at.z);
  });
  return { tube, collars };
}

/** The bracket on the east wall, its hook bent open and its chain torn (u from the tower's foot, z toward the north). */
function hook(): THREE.BufferGeometry[] {
  const bar = (pts: number[][], r: number, sides = 8, shut = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, n, y]) => new THREE.Vector3(x, y, -n)), shut), pts.length * 3, r, sides, shut);
  const out = [new THREE.CylinderGeometry(0.36, 0.36, 0.5, 14).rotateZ(Math.PI / 2).translate(4.35, 9.75, 0),
    bar([[4.2, 0, 9.75], [5.3, 0, 9.78], [5.75, 0, 9.66], [6, 0, 9.35], [5.98, 0, 9], [5.75, 0.05, 8.75], [5.45, 0.12, 8.78], [5.3, 0.2, 9]], 0.13)];
  for (let k = 0; k < 4; k++) {   // each link square to the last, the lowest torn open
    const ring = Array.from({ length: 12 }, (_, j) => [Math.cos((j / 12) * TAU) * 0.17, Math.sin((j / 12) * TAU) * 0.29]), pts = k === 3 ? ring.slice(2, 11) : ring;
    out.push(bar(pts.map(([a, b]) => [5.75 + (k % 2 ? a : 0), 0.05 + (k % 2 ? 0 : a), 8.52 - 0.43 * k + b]), 0.06, 6, k < 3));
  }
  return out;
}

/** The tower, its foot at y 0 on the axis, in u. */
export function batteryTower(mats: TowerMats): THREE.Group {
  const g = new THREE.Group(), doc = tower(), stone = { wall: mats.wall, trim: mats.dressed, roof: mats.dressed, frame: mats.gold, glass: mats.glass, gold: mats.gold };
  for (const v of doc.volumes) g.add(volumeGroup(v, doc, v.id === 'dome' ? { ...stone, wall: mats.dressed } : stone));
  const cut: Face[] = [], gold: THREE.BufferGeometry[] = [], star: THREE.BufferGeometry[] = [], copper: THREE.BufferGeometry[] = [], panes: THREE.BufferGeometry[] = [], brass: THREE.BufferGeometry[] = [];
  // a star on a gilt-edged plate, on the face `r` out
  const badge = (a: number, r: number, z: number, s: number) => { gold.push(box(a, r - 0.02, r + 0.025, s + 0.1, z - s / 2 - 0.05, z + s / 2 + 0.05)); star.push(starPlate(a, r + 0.032, z, s)); };

  // the plinth's pedestals: a cap edged in gilt, the star on each
  for (const i of FACES) {
    const a = facing(i), r = R.plinth;
    cut.push(...block(a, r - 0.45, r + 0.16, 0.92, 0, 1.36), ...block(a, r - 0.5, r + 0.24, 1.06, 1.42, 1.54));
    gold.push(box(a, r - 0.47, r + 0.2, 0.98, 1.36, 1.42));
    badge(a, r + 0.16, 0.84, 0.66);
  }
  // the battlements: a low wall round the deck, a merlon over each window wearing the star
  cut.push(...ringWall(R.head - 0.3, R.head, Z.deck, Z.wall), ...ringWall(R.head - 0.35, R.head + 0.05, Z.wall, Z.wall + 0.09, true));
  for (const i of FACES) {
    const a = facing(i), r = flat(R.head);
    cut.push(...block(a, r - 0.36, r + 0.07, 0.86, Z.deck, Z.merlon), ...block(a, r - 0.42, r + 0.14, 0.98, Z.merlon + 0.05, Z.merlon + 0.17));
    gold.push(box(a, r - 0.39, r + 0.1, 0.92, Z.merlon, Z.merlon + 0.05));
    badge(a, r + 0.07, (Z.deck + Z.merlon) / 2 + 0.03, 0.66);
  }
  // the round windows over the tall ones
  for (const i of FACES) {
    if (i === EAST) continue;   // the lantern's hook is there
    const a = facing(i), r = flat(R.drum), z = 5.75;
    cut.push(...surround(a, r, z, 0.27, 0.42, 0.09));
    panes.push(pane(0.28, i).rotateY(Math.PI / 2 - a).translate(Math.cos(a) * (r + 0.02) * M, z * M, Math.sin(a) * (r + 0.02) * M));
    gold.push(box(a, r + 0.02, r + 0.06, 0.045, z - 0.28, z + 0.28), box(a, r + 0.02, r + 0.06, 0.56, z - 0.022, z + 0.022));
  }
  // the dome: copper sheets between gilt ribs, a gilt cornice under it, a small cupola and a spire over it
  const swell = (t: number, d = 0): [number, number] => [(R.dome + d) * Math.cos(t), Z.dome + 0.08 + (DOME.rise + d) * Math.sin(t)], steps = Array.from({ length: 13 }, (_, k) => (k / 12) * DOME.to);
  copper.push(turned(steps.map((t) => swell(t)), 48));
  for (const t of [0.42, 0.84]) { const [r, z] = swell(t); gold.push(hoop(r, z, 0.022, 48)); }
  for (let k = 0; k < DOME.ribs; k++) {
    const a = ((k + 0.5) / DOME.ribs) * TAU, pts = steps.map((t) => { const [r, z] = swell(t, 0.01); return V(Math.cos(a) * r, Math.sin(a) * r, z); });
    gold.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.055 * M, 6));
    gold.push(box(a, flat(R.dome) - 0.02, flat(R.dome) + 0.1, 0.13, Z.deck, Z.dome));   // the rib's own pilaster down the drum
  }
  gold.push(turned([[R.dome - 0.1, Z.dome - 0.06], [R.dome + 0.1, Z.dome - 0.06], [R.dome + 0.16, Z.dome + 0.02], [R.dome + 0.16, Z.dome + 0.08], [R.dome - 0.1, Z.dome + 0.12]], 48));
  const top = swell(DOME.to)[1];
  gold.push(turned([[0.62, top - 0.08], [0.66, top], [0.5, top + 0.08], [0.42, top + 0.1], [0.42, top + 0.42], [0.54, top + 0.46], [0.54, top + 0.52], [0.4, top + 0.55]], 24));
  copper.push(turned([[0.44, top + 0.54], [0.38, top + 0.7], [0.22, top + 0.84], [0.08, top + 0.9]], 24));
  gold.push(turned([[0.12, top + 0.86], [0.16, top + 0.94], [0.06, top + 1.02], [0.05, top + 1.4], [0.13, top + 1.46], [0.05, top + 1.54], [0.09, top + 1.62], [0, 12]], 12), hoop(0.6, top + 1.2, 0.045));
  for (const a of [0, TAU / 4, TAU / 2, (TAU * 3) / 4]) gold.push(box(a, 0.03, 0.6, 0.05, top + 1.18, top + 1.22));
  // the pipes: one from the battlements down and round the front to the plinth, one looping on the west side
  for (const way of [
    [[22.5, 2.4, 6.45], [22.5, 2.95, 6.45], [22.5, 2.95, 4.85], [112.5, 2.95, 4.85], [112.5, 2.95, 1.5]],
    [[157.5, 2.4, 6.45], [157.5, 2.95, 6.45], [157.5, 2.95, 4.85], [202.5, 2.95, 4.85], [202.5, 2.95, 1.5]],
  ] as Way[]) { const p = pipe(way); brass.push(p.tube); gold.push(...p.collars); }
  brass.push(...hook());

  g.add(new THREE.Mesh(geometry(cut), mats.dressed));
  for (const [parts, mat] of [[gold, mats.gold], [star, mats.star], [copper, mats.copper], [panes, mats.glass], [brass, mats.brass]] as const) {
    g.add(new THREE.Mesh(mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!, mat));
  }
  for (const o of g.children) if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
  return g;
}
