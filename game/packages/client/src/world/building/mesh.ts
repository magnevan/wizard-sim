/**
 * A building's volumes as three.js meshes (model.ts has the shapes). Flat-shaded triangles, with texture coordinates in
 * metres (a material's texture repeats by its own size); three's x is the plan's x,
 * z its y, y is up, in the kit's units (kit-render's M per metre), so a building sits in a kit scene at the same scale.
 */
import * as THREE from 'three';
import { shell, type Building, type Face, type V3, type Volume, emblemPicture } from './model';
import { colonnade } from './columns';
import { walkSolids, withArches } from './arcade';
import { cutOpenings, inset } from './openings';
import { roofParts } from './roofs';
import { dress } from './dress';
import { lookOf, type CutWall, type Look } from './looks';
import { coursesOf, isPlinth, roofLift, trimParts } from './trim';

/** Units per metre: the same as kit-render's M (not imported, to keep this module light). */
export const M = 1 / 0.6;
const WHITE: V3 = [1, 1, 1];

/**
 * The faces as one geometry. Besides position, normal and uv, every corner carries 'edge': its distance in metres
 * from up to four of its face's outside corners (an edge the face shares with another face of the same set that turns
 * away behind it: a pier's arris, a wall's corner), and 1000 where there is none. A surface's shader rounds the light
 * over such an edge (surface.ts), so cut stone is not knife-sharp, on the same triangles. And 'lay': where its face
 * starts and how far it runs in its own texture coordinates (u start, u length, v start, v length), by which dressed
 * stone lays its joints evenly along each face. And 'foot': its height in metres above the faces' ground, and 1 (the
 * stone's foot shade reads it, since a merged mesh's positions are no longer its own: view3d/kit-batch.ts), or 2 with
 * `alt`: the faces wear their material's second stone (surface.ts SurfaceOpts.alt: a plinth in the trim mesh).
 * With `tinted`, every corner also carries 'color' (Face.tint, white where a face has none), for a material with vertexColors.
 */
export function geometry(faces: Face[], alt = false, tinted = false): THREE.BufferGeometry {
  // (each corner's numbers go straight into arrays sized for a triangle fan to each face; one that needs more grows them)
  let cap = 3, n = 0;
  for (const f of faces) cap += Math.max(1, f.pts.length - 2) * 3;
  let pos = new Float32Array(cap * 3), nor = new Float32Array(cap * 3), uv = new Float32Array(cap * 2), edge = new Float32Array(cap * 4), lay = new Float32Array(cap * 4), foot = new Float32Array(cap * 2), col = new Float32Array(tinted ? cap * 3 : 0);
  const grown = (a: Float32Array, size: number) => { const b = new Float32Array(size); b.set(a); return b; };
  // (`ek`: the key of each of its edges, which two faces share where their ends lie within 1/500 of a unit; `c`: its middle)
  type Made = { f: Face; p: number[][]; n: [number, number, number]; ek: number[]; c: [number, number, number] };
  const made: Made[] = [], shared = new Map<number, Made[]>();
  // (a point is one with another when all three coordinates round alike: each such point has an id, and an edge's key is its two ends' ids, the lower first)
  const ids = new Map<number, { x: number; y: number; z: number; id: number }[]>();
  let nextId = 0;
  const pk = (q: number[]): number => {
    const x = Math.round(q[0] * 500), y = Math.round(q[1] * 500), z = Math.round(q[2] * 500), h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
    let bucket = ids.get(h);
    if (!bucket) ids.set(h, (bucket = []));
    for (const e of bucket) if (e.x === x && e.y === y && e.z === z) return e.id;
    bucket.push({ x, y, z, id: nextId });
    return nextId++;
  };
  for (const f of faces) {
    // a face may carry its own texture coordinates, one for each point (a picture fitted to it), and its own normals (a round bar)
    const p = f.pts.map((v, i) => { const u = f.uv?.[i] ?? [0, 0], w = f.nor?.[i] ?? [0, 0, 0], c = (tinted && f.tint ? (typeof f.tint[0] === 'number' ? f.tint : f.tint[i]) : WHITE) as V3; return [v[0] * M, v[2] * M, v[1] * M, u[0], u[1], w[0], w[2], w[1], c[0], c[1], c[2]]; });
    // Newell's normal: sound with points in a line along an edge
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) continue;
    nx /= l; ny /= l; nz /= l;
    if (nx * f.out[0] + ny * f.out[2] + nz * f.out[1] < 0) { p.reverse(); nx = -nx; ny = -ny; nz = -nz; }
    const keys = p.map(pk), ek = keys.map((x, i) => { const y = keys[(i + 1) % p.length]; return x < y ? x * 0x4000000 + y : y * 0x4000000 + x; });
    let cx = 0, cy = 0, cz = 0; for (const q of p) { cx += q[0]; cy += q[1]; cz += q[2]; }
    const m: Made = { f, p, n: [nx, ny, nz], ek, c: [cx / p.length, cy / p.length, cz / p.length] };
    made.push(m);
    for (let i = 0; i < p.length; i++) { const k = ek[i], at = shared.get(k); if (at) at.push(m); else shared.set(k, [m]); }
  }
  for (const me of made) {
    const { f, p } = me, [nx, ny, nz] = me.n;
    // its outside corners: the edges another face shares and turns away behind (never a round's own sides, nor a face with a hollow outline, whose edges' lines cross it)
    const arris: { a: number[]; d: number[] }[] = [];
    if (!f.nor && !f.concave) for (let i = 0; i < p.length && arris.length < 4; i++) {
      const a = p[i], b = p[(i + 1) % p.length], others = (shared.get(me.ek[i]) ?? []).filter((o) => o !== me);
      if (!others.length) continue;
      const outside = others.every((o) => {
        if (o.n[0] * nx + o.n[1] * ny + o.n[2] * nz > 0.97) return false;
        return ((o.c[0] - a[0]) * nx + (o.c[1] - a[1]) * ny + (o.c[2] - a[2]) * nz) < -1e-4;
      });
      const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      if (outside && l > 1e-6) arris.push({ a, d: [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l] });
    }
    const far = (q: number[], at: number) => { for (let i = 0; i < 4; i++) { const e = arris[i]; if (!e) { edge[at + i] = 1000; continue; } const x = q[0] - e.a[0], y = q[1] - e.a[1], z = q[2] - e.a[2]; edge[at + i] = Math.hypot(y * e.d[2] - z * e.d[1], z * e.d[0] - x * e.d[2], x * e.d[1] - y * e.d[0]) / M; } };
    // texture coordinates in metres on the face's own plane: across it level, and up it (a wall's v is its height, so
    // courses of stone line up from wall to wall; a flat face takes the plan's x and y)
    const flat = Math.abs(ny) > 0.97, hl = Math.hypot(nx, nz) || 1, ux = flat ? 1 : nz / hl, uz = flat ? 0 : -nx / hl;
    const vx = flat ? 0 : ny * uz, vy = flat ? 0 : nz * ux - nx * uz, vz = flat ? 1 : -ny * ux;
    const st = (q: number[]) => [(q[0] * ux + q[2] * uz) / M, (q[0] * vx + q[1] * vy + q[2] * vz) / M];
    const uvs = p.map((q) => (f.uv ? [q[3], q[4]] : st(q))), us = uvs.map((q) => q[0]), vs = uvs.map((q) => q[1]), u0 = Math.min(...us), v0 = Math.min(...vs), span = [u0, Math.max(...us) - u0, v0, Math.max(...vs) - v0];
    let tris: number[][] = [];
    if (f.concave) {
      // flattened onto its own plane and cut into triangles there
      const u = new THREE.Vector3(nx, ny, nz).cross(Math.abs(ny) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize(), w = new THREE.Vector3(nx, ny, nz).cross(u);
      tris = THREE.ShapeUtils.triangulateShape(p.map((q) => new THREE.Vector2(q[0] * u.x + q[1] * u.y + q[2] * u.z, q[0] * w.x + q[1] * w.y + q[2] * w.z)), []);
    } else for (let i = 1; i + 1 < p.length; i++) tris.push([0, i, i + 1]);
    for (const t of tris) {
      // each triangle wound to face the same way as the polygon, whichever way the cutter turned it
      const [a, b, c] = t.map((k) => p[k]), ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const facing = (uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz;
      if (n + 3 > cap) { cap *= 2; pos = grown(pos, cap * 3); nor = grown(nor, cap * 3); uv = grown(uv, cap * 2); edge = grown(edge, cap * 4); lay = grown(lay, cap * 4); foot = grown(foot, cap * 2); if (tinted) col = grown(col, cap * 3); }
      for (let j = 0; j < 3; j++, n++) {
        const k = facing < 0 ? t[j === 0 ? 0 : 3 - j] : t[j], q = p[k];
        pos[n * 3] = q[0]; pos[n * 3 + 1] = q[1]; pos[n * 3 + 2] = q[2];
        if (f.nor) { const l = Math.hypot(q[5], q[6], q[7]) || 1; nor[n * 3] = q[5] / l; nor[n * 3 + 1] = q[6] / l; nor[n * 3 + 2] = q[7] / l; } else { nor[n * 3] = nx; nor[n * 3 + 1] = ny; nor[n * 3 + 2] = nz; }
        uv[n * 2] = uvs[k][0]; uv[n * 2 + 1] = uvs[k][1]; far(q, n * 4);
        lay[n * 4] = span[0]; lay[n * 4 + 1] = span[1]; lay[n * 4 + 2] = span[2]; lay[n * 4 + 3] = span[3];
        foot[n * 2] = q[1] / M; foot[n * 2 + 1] = alt || f.alt ? 2 : 1;
        if (tinted) { col[n * 3] = q[8]; col[n * 3 + 1] = q[9]; col[n * 3 + 2] = q[10]; }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, n * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor.slice(0, n * 3), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv.slice(0, n * 2), 2));
  g.setAttribute('edge', new THREE.BufferAttribute(edge.slice(0, n * 4), 4));
  g.setAttribute('lay', new THREE.BufferAttribute(lay.slice(0, n * 4), 4));
  g.setAttribute('foot', new THREE.BufferAttribute(foot.slice(0, n * 2), 2));
  if (tinted) g.setAttribute('color', new THREE.BufferAttribute(col.slice(0, n * 3), 3));
  return g;
}

/**
 * One volume: a walls mesh (its openings cut out, openings.ts; `mats.wall`), everything dressed
 * (a low flat block's own walls, courses, piers, columns and their beam, steps, reveals and sills, a flat top) in `mats.trim` (the wall's material when absent), a roof mesh and a mesh per course, pier set, roof extra
 * and opening set (userData.stone is its key), each
 * casting and taking shadow. Its group carries userData.vol (the id).
 */
// the lit room behind a window is built only when `mats.room` (and its shelves when `mats.shelf`) is given: a pane nothing shows through needs none
/** The part of a flat polygon above height z, or below it. */
function slice(pts: V3[], z: number, above: boolean): V3[] {
  const out: V3[] = [], side = above ? 1 : -1;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], fa = (a[2] - z) * side, fb = (b[2] - z) * side;
    if (fa >= -1e-9) out.push(a);
    if ((fa > 1e-9 && fb < -1e-9) || (fa < -1e-9 && fb > 1e-9)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z]); }
  }
  return out;
}
const edges = new WeakMap<THREE.Material, THREE.Material>();
/** How much of a roof slab's side is roofing: the lip of the slates themselves. The rest of the side is the dressed stone they lie on. */
const LIP = 0.035;
/** A roof slab's side (its top edge, then the same two points dropped by the slab's thickness) cut level with its top at `d` below it: the part above, or the part below. */
function band(f: Face, d: number, upper: boolean): Face | null {
  if (f.pts.length !== 4) return upper ? null : f;
  const [p, n, n2, p2] = f.pts, t = p[2] - p2[2];
  if (t <= d + 1e-6) return upper ? f : null;
  const pm: V3 = [p[0], p[1], p[2] - d], nm: V3 = [n[0], n[1], n[2] - d];
  return { ...f, pts: upper ? [p, n, nm, pm] : [pm, nm, n2, p2] };
}
/** A roofing's lip: its colour, a little darker, without its pattern, which is drawn for the slope and reads as great upright blocks on a strip. */
function edgeOf(m: THREE.Material): THREE.Material {
  const plain = m.userData.plain as THREE.Color | undefined;
  if (!plain) return m;
  let e = edges.get(m);
  if (!e) edges.set(m, (e = new THREE.MeshStandardMaterial({ color: plain.clone().multiplyScalar(0.7), roughness: 0.85 })));
  return e;
}
/** How many times as wide as tall the frieze's picture is. */
const FRIEZE = 3;
/** A slab's level side fitted with the frieze: the picture repeated a whole number of times along it. */
function friezed(f: Face): Face {
  const [p, n, , p2] = f.pts, reps = Math.max(1, Math.round(Math.hypot(n[0] - p[0], n[1] - p[1]) / (Math.max(0.05, p[2] - p2[2]) * FRIEZE)));
  return { ...f, uv: [[0, 1], [reps, 1], [reps, 0], [0, 0]] };
}
/**
 * A parapet round a flat top: a low wall `h` tall standing on its edge, its outer face fitted with the frieze. A flat
 * slab's own sides lie buried in the cornice under it, so this is where its frieze shows.
 */
function parapet(top: Face, h: number): { carved: Face[]; plain: Face[] } {
  let pl = top.pts.map((p): [number, number] => [p[0], p[1]]);
  if (pl.reduce((s, a, i) => { const b = pl[(i + 1) % pl.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) < 0) pl = pl.reverse();
  const z = top.pts[0][2], inn = inset(pl, 0.22), carved: Face[] = [], plain: Face[] = [];
  pl.forEach((a, i) => {
    const j = (i + 1) % pl.length, b = pl[j], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, out: V3 = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0];
    carved.push(friezed({ pts: [[a[0], a[1], z + h], [b[0], b[1], z + h], [b[0], b[1], z], [a[0], a[1], z]], out }));
    plain.push({ pts: [[a[0], a[1], z + h], [b[0], b[1], z + h], [inn[j][0], inn[j][1], z + h], [inn[i][0], inn[i][1], z + h]], out: [0, 0, 1] }, { pts: [[inn[i][0], inn[i][1], z], [inn[j][0], inn[j][1], z], [inn[j][0], inn[j][1], z + h], [inn[i][0], inn[i][1], z + h]], out: [-out[0], -out[1], 0] });
  });
  return { carved, plain };
}
/** The roof's metalwork: ridge capping, finials and a gable's emblem wear `mats.gold` when it is given. */
const GILT = new Set(['r:cap', 'r:finial', 'r:emblem']);
export function volumeGroup(v: Volume, doc: Building, mats: { wall: THREE.Material; roof: THREE.Material; trim?: THREE.Material; gold?: THREE.Material; glass?: THREE.Material; frame?: THREE.Material; door?: THREE.Material; room?: THREE.Material; shelf?: THREE.Material; plaque?: THREE.Material; keystone?: THREE.Material; doorArt?: THREE.Material; iron?: THREE.Material; lit?: THREE.Material; glow?: THREE.Material; capital?: THREE.Material; frieze?: THREE.Material; emblem?: THREE.Material; wood?: THREE.Material; rough?: THREE.Material; turf?: THREE.Material; snow?: THREE.Material; pane?: THREE.Material; art?: Record<string, THREE.Material>; named?: Record<string, THREE.Material> }): THREE.Group {
  const look = lookOf(doc.look);
  if (look) { const g = named(lookGroup(v, doc, mats, look), v, doc); g.userData.cut = { kind: look.walls.kind, tint: look.walls.tints[0] } satisfies CutWall; return g; }
  const s = shell(v, doc.cell, doc.volumes, roofLift(v, doc)), g = new THREE.Group(), trim = mats.trim ?? mats.wall, col = v.colonnade ? colonnade(v, doc, s.walls) : null, cut = col ? { walls: col.walls, parts: [] } : withArches(v, doc, cutOpenings(v, doc, s.walls));
  // a flat top is the block's own lid (a landing, a tower's deck), not roofing
  const low = v.roof.kind === 'flat' && v.top - v.base <= 0.75, drawn = cut.parts.filter((p) => (p.mat !== 'room' && p.mat !== 'shelf' && p.mat !== 'glow') || mats[p.mat]);
  // the walls in two: up to the wall top, and the gables above it, so a gable (a pediment's face) can be painted on its
  // own. A gable starts at the wall top, where its cornice ends; a wall under an eave is all wall, lifted roof or not
  const zg = v.top + 0.002, zr = v.top + roofLift(v, doc) + 0.05, isGable = (f: Face) => f.pts.some((p) => p[2] > zr), flatRoof = v.roof.kind === 'flat', wallMat = col || low ? trim : mats.wall;
  const lower = flatRoof ? cut.walls : cut.walls.map((f) => (isGable(f) ? { ...f, pts: slice(f.pts, zg, false) } : f)).filter((f) => f.pts.length >= 3), gable = flatRoof ? [] : cut.walls.filter(isGable).map((f) => ({ ...f, pts: slice(f.pts, zg, true) })).filter((f) => f.pts.length >= 3);
  // a pitched roof's slopes; apart from them its slab's sides (a thin lip of roofing over dressed stone, as a cornice
  // carries the slates) and its underside (stone)
  const slope = (f: Face) => flatRoof || f.out[2] > 0.1, side = (f: Face) => !slope(f) && f.out[2] > -0.1, some = (fs: (Face | null)[]) => fs.filter((f): f is Face => !!f);
  // a pitched roof's slab wears its frieze on its level sides, under the roofing's lip; a flat top on a parapet
  const para = flatRoof && v.roof.frieze && mats.frieze && !low ? s.roof.filter((f) => f.out[2] > 0.9 && f.pts.length >= 3).map((f) => parapet(f, Math.max(0.5, v.roof.thick * 2.5))) : [];
  const carved = !flatRoof && v.roof.frieze && mats.frieze ? s.roof.filter((f) => f.pts.length === 4 && Math.abs(f.out[2]) < 0.1 && Math.abs(f.pts[0][2] - f.pts[1][2]) < 1e-3 && f.pts[0][2] - f.pts[3][2] > 0.1) : [], plain = s.roof.filter((f) => !carved.includes(f));
  // a plinth in its own darker, rougher stone: the trim's alt (surface.ts PLINTH), in the trim mesh
  const plinthKeys = new Set(coursesOf(v, doc).filter(isPlinth).map((c) => `c:${c.id}`));
  const parts: [Face[], THREE.Material, string?, string?, boolean?][] = [[lower, wallMat, undefined, 'w:walls'], [gable, wallMat, undefined, 'w:gable'], [plain.filter(slope), flatRoof ? trim : mats.roof, undefined, 'r:roof'], [some((flatRoof ? plain : s.roof).filter(side).map((f) => band(f, LIP, true))), mats.roof, undefined, 'r:roof', true], [[...some(plain.filter(side).map((f) => band(f, LIP, false))), ...plain.filter((f) => !slope(f) && !side(f))], trim],
    [[...some(carved.map((f) => band(f, LIP, false))).map(friezed), ...para.flatMap((p) => p.carved)], mats.frieze ?? trim], [para.flatMap((p) => p.plain), trim], ...trimParts(v, doc).map((p): [Face[], THREE.Material, string] => [plinthKeys.has(p.key) ? p.faces.map((f) => ({ ...f, alt: true })) : p.faces, trim, p.key]),
    ...roofParts(v, doc).map((p): [Face[], THREE.Material, string] => [p.faces, (p.mat ? mats[p.mat] : p.key === 'r:emblemArt' ? mats.art?.[emblemPicture(v.roof) ?? ''] ?? mats.emblem ?? mats.gold : GILT.has(p.key) ? mats.gold : undefined) ?? (p.roof ? mats.roof : trim), p.key]),
    ...(col ? [[col.faces, trim, 'k:columns'] as [Face[], THREE.Material, string], [col.caps, mats.capital ?? mats.gold ?? trim, 'k:capitals'] as [Face[], THREE.Material, string]] : []),
    ...drawn.map((p): [Face[], THREE.Material, string] => [p.faces, (p.mat === 'wall' ? trim : mats[p.mat] ?? (p.mat === 'plaque' || p.mat === 'keystone' || p.mat === 'iron' ? mats.frame : p.mat === 'doorArt' ? mats.door : p.mat === 'lit' ? mats.glass : undefined)) ?? mats.wall, p.key])];
  const stays = new Set(drawn.filter((p) => p.stay).map((p) => p.faces));
  for (const [faces, mat, stone, part, edge] of parts) {
    if (!faces.length) continue;
    // a part the volume names a paint for wears it, where the view has paints
    const key = part ?? stone, worn = (key && mats.named?.[v.paint?.[key] ?? '']) || mat, m = new THREE.Mesh(geometry(faces), edge ? edgeOf(worn) : worn);
    if (key) m.userData.paint = key;
    m.castShadow = m.receiveShadow = !worn.userData.noShadow;   // (a lantern's glow on the wall is light, not a thing)
    if (stone) m.userData.stone = stone;
    // a gate passage's cutaway (its walls to the springing, lanterns, archivolts) fades apart from the volume (view3d/fade.ts)
    if (stays.has(faces)) m.userData.fadeStay = true;
    g.add(m);
  }
  return named(g, v, doc);
}
/** What the game and the editor read off a volume's group. */
function named(g: THREE.Group, v: Volume, doc: Building): THREE.Group {
  g.userData.vol = v.id;
  if (v.of) g.userData.of = v.of;   // a grown volume (a cross gable, a turret) fades with the one it grew from
  // the ground its walls stand on (metres), which a faded building keeps short walls round: an arcade's or gate's only
  // where nobody walks, and none under a volume on columns (view3d/fade-stub.ts)
  if (!v.colonnade) g.userData.floor = walkSolids(v, doc) ?? [v.poly.map((p) => [p[0] * doc.cell, p[1] * doc.cell])];
  g.userData.plan = v.poly; g.userData.base = v.base; g.userData.top = v.top;   // for the game's fade: which volumes make one range (place.ts mergeBuilding)
  return g;
}
/** One volume laid in its building's look (dress.ts): a mesh for each part and material. */
function lookGroup(v: Volume, doc: Building, mats: Parameters<typeof volumeGroup>[2], look: Look): THREE.Group {
  const g = new THREE.Group(), sets = new Map<string, { mat: THREE.Material; key: string; stay?: boolean; faces: Face[] }>();
  for (const p of dress(v, doc, look)) {
    const mat = mats[p.mat] ?? mats.wall, k = `${p.mat}:${p.key}:${p.stay ?? ''}`, s = sets.get(k);
    if (s) s.faces.push(...p.faces); else sets.set(k, { mat, key: p.key, stay: p.stay, faces: [...p.faces] });
  }
  for (const { mat, key, stay, faces } of sets.values()) {
    const m = new THREE.Mesh(geometry(faces, false, mat.vertexColors), mat);
    m.userData[key.startsWith('o:') ? 'stone' : 'paint'] = key;
    if (stay) m.userData.fadeStay = true;
    m.castShadow = m.receiveShadow = !mat.userData.noShadow;
    g.add(m);
  }
  return g;
}
export function disposeGroup(g: THREE.Object3D) {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    // the ground's shade (contact.ts) owns its material and picture; every other mesh shares the view's materials
    if (m.userData.contact) { const mat = m.material as THREE.MeshBasicMaterial; mat.alphaMap?.dispose(); mat.dispose(); }
  });
}
