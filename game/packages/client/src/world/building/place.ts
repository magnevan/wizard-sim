/**
 * A whole building as one group, to stand in a kit scene (a scene's `building` objects; the map editor's main.ts):
 * its footprint's middle on the group's origin and its ground at y 0, plan +y (the side the editor's default view
 * looks at) toward local +z, which kit-render treats as a piece's front.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { contactShade } from './contact';
import { M, volumeGroup } from './mesh';
import type { Building } from './model';
import { expand, footings } from './features';
import { plainFor, type CutWall } from './looks';
import { lanternGlass, lanternGlow, lanternIron } from '../kit-lights';
import { emblems, gilt, paints, picture, plaque, glazing, leafless, lookMats, surface, trimStone, wallStone } from './surface';

export type BuildingMats = Parameters<typeof volumeGroup>[2];
/**
 * The roofs' slate: a greyer blue than the paint alone, each slate's relief and the broad tone patches turned up, so a
 * roof near the camera reads as laid slates, not a flat field of blue.
 * why: code/2026-12-18-clear-of-the-rail
 */
export const roofSlate = () => surface('slate', { color: 0xd4d2de, roughness: 0.72, mottle: 1.3, relief: 1.5, bump: 1.7 });
/** What buildings in a look are laid in (surface.ts lookMats), in the game's shading. */
const dressed = () => { const { wood, rough, turf, snow, pane } = lookMats(); return { wood: leafless(wood), rough: leafless(rough), turf: leafless(turf), snow: leafless(snow), pane }; };
/** What a building is drawn in until it has materials of its own: the kit's stone, slate and timber (surface.ts), and plain colours for the rest. `looks`: with what buildings in a look need too, whose pictures then load. */
export const buildingMats = (looks = false): BuildingMats => { const m = {
  wall: leafless(wallStone()), trim: leafless(trimStone()), roof: leafless(roofSlate()), frame: gilt(), plaque: plaque(), keystone: plaque('keystone'), doorArt: picture('door-arched', { rough: 0.7, metal: 0, glow: 0.08, plain: 0x7a5234, tint: 0xd6c8b4 }), capital: picture('capital-band', { wrap: 'band', depth: 0.06 }), frieze: picture('frieze-scroll', { wrap: 'band', rough: 0.75, metal: 0, glow: 0.05, plain: 0xdcc9a4, tint: 0xf4ead8 }), art: emblems(), gold: gilt(), door: surface('deck', { color: 0x9a6a48, roughness: 0.8 }),
  glass: glazing(), iron: lanternIron(), lit: lanternGlass(), glow: lanternGlow(),
  ...(looks ? dressed() : {}),
}; return { ...m, named: paints(m) }; };

/** The building's footprint in metres: the box round every volume's outline. */
export function footprint(doc: Building): { min: [number, number]; max: [number, number] } {
  const ps = doc.volumes.flatMap((v) => v.poly);
  if (!ps.length) return { min: [0, 0], max: [0, 0] };
  const xs = ps.map((p) => p[0] * doc.cell), ys = ps.map((p) => p[1] * doc.cell);
  return { min: [Math.min(...xs), Math.min(...ys)], max: [Math.max(...xs), Math.max(...ys)] };
}

/**
 * The building as few meshes, for the game: every volume's meshes merged by material, in the same space (the
 * surfaces' shaders read it), and their corners indexed, so it draws in a dozen calls instead of one a part. The
 * volumes in `apart` (the landings the scene walks on) keep a group each, merged within it, with userData.vol. Each
 * mesh casts and takes shadow as before; the per-part keys (userData.paint, .stone) the map editor picks by are gone,
 * so the editor draws buildingGroup unmerged. The ground's shade stays as it is. Changes `g` in place and returns it.
 * why: code/2026-12-10-building-merge
 */
export function mergeBuilding(g: THREE.Group, apart: ReadonlySet<string> = new Set()): THREE.Group {
  const inner = g.children[0];
  if (!inner) return g;
  const sets = new Map<string, Map<THREE.Material, THREE.BufferGeometry[]>>();
  let index = -1;
  const vols = inner.children.filter((v) => v.userData.vol !== undefined);
  const plans: (Plan & { base: number })[] = vols.map(({ userData: u }) => ({ id: u.vol, of: u.of, poly: u.plan ?? [], base: u.base ?? 0, top: u.top ?? 0 }));
  const foot = standing(plans), floors: FadeFloor[] = [];
  for (const vol of vols) {
    const id = vol.userData.vol as string;
    index++;
    const landing = foot[index] && plans[index].top - plans[index].base <= 0.75;   // (walked on: ground, never in the way of who stands on it)
    if (foot[index] && vol.userData.floor && !apart.has(id)) {   // (a landing walked on gets no walls round it)
      const at = inner.position, polys = (vol.userData.floor as [number, number][][]).map((pl) => pl.map(([x, y]): [number, number] => [x * M + at.x, y * M + at.z]));
      floors.push({ vol: index, y: plans[index].base * M + at.y, polys, ...(vol.userData.cut ? { cut: vol.userData.cut } : {}) });
    }
    const key = apart.has(id) ? id : '', byMat = sets.get(key) ?? new Map<THREE.Material, THREE.BufferGeometry[]>();
    sets.set(key, byMat);
    vol.updateMatrix();
    for (const c of vol.children) {
      const m = c as THREE.Mesh;
      if (!m.isMesh) continue;
      m.updateMatrix();
      const at = new THREE.Matrix4().multiplyMatrices(vol.matrix, m.matrix), mat = m.material as THREE.Material, list = byMat.get(mat) ?? [];
      // each vertex carries its volume's index, so the game fades a building volume by volume (view3d/fade.ts); a
      // gate passage's parts carry -2 - that index: they fade apart, staying while a wizard is seen through the gate
      // (a footing's walls stand on as the ground its volume is cut down to: only the circle round a wizard cuts them;
      // its lid, level with a gate's road, goes with the volume)
      const geo = at.equals(new THREE.Matrix4()) ? m.geometry.clone() : m.geometry.clone().applyMatrix4(at), n = geo.getAttribute('position').count;
      geo.setAttribute('fadeVol', new THREE.BufferAttribute(new Float32Array(n).fill(landing || (isFooting(id) && m.userData.paint !== 'r:roof') ? FADE_NEVER : m.userData.fadeStay ? -2 - index : index), 1));
      list.push(geo);
      byMat.set(mat, list);
    }
    inner.remove(vol);
  }
  for (const [id, byMat] of sets) {
    const out = new THREE.Group();
    if (id) out.userData.vol = id;
    for (const [mat, geos] of byMat) {
      const joined = geos.length > 1 ? mergeGeometries(geos) : geos[0], welded = weld(joined);
      for (const x of new Set([...geos, joined])) x.dispose();
      const m = new THREE.Mesh(welded, mat);
      m.castShadow = m.receiveShadow = !mat.userData.noShadow;
      out.add(m);
    }
    inner.add(out);
  }
  g.userData.fadeLinks = rangeLinks(plans);
  g.userData.fadeFloors = floors;
  g.userData.fadeWall = plans.map((p) => (p.top - p.base) * M);   // each volume's wall height (u, from metres): the fade takes its outline levels as shares of it, not of a box a spire stretches
  return g;
}

interface Plan { id?: string; of?: string; poly: readonly (readonly [number, number])[]; base?: number; top: number }
/** The floor inside a ground-standing volume's walls (view3d/fade.ts): its index, height and outlines, in u in the building's space (x, z); `cut`: a building in a look, whose cut-off walls are laid as its own are. */
export interface FadeFloor { vol: number; y: number; cut?: CutWall; polys: [number, number][][] }

/** The volume index (fadeVol) of a part that never fades with a volume, past any the fade holds (view3d/fade.ts MAX_VOLS). */
export const FADE_NEVER = 1000;
/** A footing under a volume across terrace levels (features.ts footings), by its id. */
const isFooting = (id?: string) => !!id?.endsWith('~footing');
/** Which volumes stand on the ground, by index: no higher than the building's own ground, over no other volume's foot (a storey) but a footing's. */
const standing = (plans: readonly (Plan & { base: number })[]): boolean[] => plans.map((p, i) => p.base <= 0.05 && !isFooting(p.id)
  && !plans.some((q, j) => j !== i && !isFooting(q.id) && q.base < p.base - 0.05 && overlap(p.poly, q.poly) > 0.05));

/**
 * Which volumes go with which when the game fades one (view3d/fade.ts), by index: those whose plans overlap it (not
 * merely touch) and stand no taller, as a wing on a range, so no part of the range is left standing solid; and those
 * starting above its foot (an upper storey or a lantern on it, a turret corbelled out of its wall), so none is left
 * floating; and, whatever their plans, a volume grown from it (`of`) and the one it grew from. A taller piece standing
 * from the same ground beside it (a corner tower) stays. Plans overlap by more than a sliver on every axis that could
 * part them (each edge's normal: exact for convex plans, their hulls' overlap otherwise).
 */
export function rangeLinks(plans: readonly Plan[]): number[][] {
  const links = plans.map(() => [] as number[]);
  const on = (a: number, b: number) => (plans[a].base ?? 0) > (plans[b].base ?? 0) + 0.05;   // a starts above b's foot: on it or in it
  for (let i = 0; i < plans.length; i++) for (let j = i + 1; j < plans.length; j++) {
    const grown = (a: number, b: number) => plans[a].of !== undefined && plans[a].of === plans[b].id;
    if (grown(i, j) || grown(j, i)) { links[i].push(j); links[j].push(i); continue; }
    if (overlap(plans[i].poly, plans[j].poly) <= 0.05) continue;
    if (plans[j].top <= plans[i].top || on(j, i)) links[i].push(j);
    if (plans[i].top <= plans[j].top || on(i, j)) links[j].push(i);
  }
  return links;
}

/** How deep two plans overlap: the least overlap of their shadows on any edge's normal (0 or less: apart or touching). */
function overlap(a: readonly (readonly [number, number])[], b: readonly (readonly [number, number])[]): number {
  if (a.length < 3 || b.length < 3) return 0;
  let least = Infinity;
  for (const poly of [a, b]) for (let k = 0; k < poly.length; k++) {
    const [x0, y0] = poly[k], [x1, y1] = poly[(k + 1) % poly.length], len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 1e-9) continue;
    const nx = (y0 - y1) / len, ny = (x1 - x0) / len;
    const span = (p: readonly (readonly [number, number])[]) => { const d = p.map(([x, y]) => x * nx + y * ny); return [Math.min(...d), Math.max(...d)]; };
    const [a0, a1] = span(a), [b0, b1] = span(b);
    least = Math.min(least, Math.min(a1, b1) - Math.max(a0, b0));
  }
  return least;
}
/**
 * A geometry of loose triangles indexed: corners whose every attribute is the same, bit for bit, become one vertex
 * (a building's flat faces share corners only within a face). Several times quicker than three's mergeVertices, which
 * keys each corner by a string.
 */
function weld(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const attrs = Object.entries(geo.attributes).map(([name, a]) => ({ name, src: a.array as Float32Array, size: a.itemSize }));
  const n = geo.getAttribute('position').count, stride = attrs.reduce((s, a) => s + a.size, 0);
  const all = new Float32Array(n * stride), bits = new Uint32Array(all.buffer);
  for (let i = 0, o = 0; i < n; i++) for (const a of attrs) for (let k = 0; k < a.size; k++) all[o++] = a.src[i * a.size + k];
  let cap = 1;
  while (cap < n * 2) cap *= 2;
  const table = new Int32Array(cap).fill(-1), first = new Int32Array(n), index = new Uint32Array(n);
  let count = 0;
  for (let i = 0; i < n; i++) {
    let h = 2166136261;
    for (let k = i * stride; k < (i + 1) * stride; k++) h = Math.imul(h ^ bits[k], 16777619);
    let at = (h >>> 0) & (cap - 1), j = table[at];
    for (; j >= 0; at = (at + 1) & (cap - 1), j = table[at]) {
      const a = first[j] * stride, b = i * stride;
      let k = 0;
      while (k < stride && bits[a + k] === bits[b + k]) k++;
      if (k === stride) break;
    }
    if (j < 0) { table[at] = j = count; first[count++] = i; }
    index[i] = j;
  }
  const out = new THREE.BufferGeometry();
  for (const a of attrs) {
    const arr = new Float32Array(count * a.size);
    for (let j = 0; j < count; j++) for (let k = 0; k < a.size; k++) arr[j * a.size + k] = a.src[first[j] * a.size + k];
    out.setAttribute(a.name, new THREE.BufferAttribute(arr, a.size));
  }
  out.setIndex(new THREE.BufferAttribute(count < 65536 ? new Uint16Array(index) : index, 1));
  return out;
}

/**
 * The building as one group. `drops`: metres of footing under each volume (by id) that stands over lower ground than
 * the building's own terrace (the scene's compiled instance carries them; features.ts footings).
 */
export function buildingGroup(doc: Building, mats: BuildingMats, drops?: Record<string, number>): THREE.Group {
  // placed by the volumes as drawn in the file (compile.py centres them the same way); the features grow round them
  const g = new THREE.Group(), inner = new THREE.Group(), f = footprint(doc), grown = expand(plainFor(doc)), feet = footings(grown, drops), full = feet.length ? { ...grown, volumes: [...grown.volumes, ...feet] } : grown;
  for (const v of full.volumes) if (v.poly.length >= 3) inner.add(volumeGroup(v, full, mats));
  const shade = contactShade(full);
  if (shade) inner.add(shade);
  inner.position.set((-(f.min[0] + f.max[0]) / 2) * M, 0, (-(f.min[1] + f.max[1]) / 2) * M);
  g.add(inner);
  return g;
}
