/**
 * Wild plants on a settled land: drifts of thistles, cow parsley and docks in its meadows, bracken, brambles and young trees at a
 * wood's edge, small flowers and nettles along houses' walls. Painted in colour on one sheet (textures/wild-plants.png, tools/kit/plant_sheet.py) and set up as cards that lean back to
 * the camera like the edge grass (kit-ground.ts marginGrass). Only the look: nobody is stopped or hidden by them, so they stay off roads
 * and yards, and are never too thick to see through. Placed from the ground's map alone, the same on every machine and on kept lands too.
 * why: code/2026-12-27-wild-plants
 */
import * as THREE from 'three';
import { optOn } from '../dev-options';
import { lightCards } from './card-light';
import { MARKED_GLSL, MARKS_GLSL, MARKS_U } from './marks-glsl';
import { bald, GROUND_U, groundFields, inMasonry, PUSH_GLSL, softNoise } from './kit-ground';
import { landName, unmelted } from './land-look';
import { moodLit } from './mood';
import type { Stood } from './kit-rocks';
import { settledLand } from './settled';

const COLS = 8, ROWS = 4, TILE = 32;   // the sheet's cells, and u: the squares of land drawn or left out as one
/** A plant: its cells on the sheet (row * 8 + column), its height in u, and how far apart it stands in a drift (u). */
type Kind = { cells: number[]; h: number; gap: number };
const MEADOW: Kind[] = [
  { cells: [0, 1], h: 2.1, gap: 1.5 }, { cells: [2, 3], h: 2.2, gap: 1.4 }, { cells: [8, 9], h: 1.8, gap: 1.7 },
  { cells: [16], h: 0.9, gap: 0.8 }, { cells: [17], h: 0.9, gap: 0.85 }, { cells: [18], h: 1.0, gap: 0.9 }, { cells: [19], h: 0.9, gap: 0.9 },
  { cells: [24, 25], h: 1.7, gap: 1.1 }, { cells: [26], h: 2.3, gap: 2.8 }, { cells: [27], h: 1.4, gap: 1.3 }];
/** Tall grass gone to seed, in among every meadow clump. */
const SEEDING: Kind = { cells: [10, 11], h: 1.6, gap: 1.1 }, CLUMP = 6;   // (CLUMP, u: the squares that hold a clump each)
const WOOD: Kind[] = [
  { cells: [4, 4, 5, 6], h: 1.9, gap: 1.3 }, { cells: [5, 6, 7], h: 1.8, gap: 1.4 }, { cells: [12, 13], h: 2.2, gap: 1.6 }, { cells: [14, 15], h: 1.6, gap: 1.4 },
  { cells: [20, 21], h: 1.9, gap: 2.2 }, { cells: [22, 23], h: 1.8, gap: 2.4 }, { cells: [28], h: 0.8, gap: 2 }, { cells: [29, 31], h: 0.9, gap: 1.2 }];

/** Against a house's wall, a kind to a run: daisies, buttercups, harebells, nettles, now and then a foxglove. */
const WALL: Kind[] = [
  { cells: [16], h: 1.0, gap: 0.7 }, { cells: [17], h: 0.95, gap: 0.7 }, { cells: [18, 16], h: 1.0, gap: 0.75 }, { cells: [24, 25], h: 1.3, gap: 0.9 }, { cells: [16, 12, 17, 13], h: 1.25, gap: 0.9 }];

/** The way an ox has ploughed over this land (view3d/old-furrow.ts), by its lines, and u to each side of it: nothing wild has come up there. */
let ploughed: readonly (readonly (readonly [number, number])[])[] = [];
const PLOUGHED = 4.4;
export function setPloughed(lines: typeof ploughed): void { ploughed = lines; }
const onFurrow = (x: number, y: number): boolean => ploughed.some((l) => l.some(([ax, ay], n) => {
  const b = l[n + 1]; if (!b || Math.abs(ax - x) > 14 || Math.abs(ay - y) > 14) return false;
  const dx = b[0] - ax, dy = b[1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(ax + dx * t - x, ay + dy * t - y) < PLOUGHED;
}));

const hash = (x: number, y: number) => { const s = Math.sin(x * 157.3 + y * 289.1) * 41758.27; return s - Math.floor(s); };

/** Where they stand: x, y, z and width, height, cell (negative: turned round) for each, in u. */
export function wildPlantSpots(F = groundFields()): { roots: number[]; fans: number[] } {
  const roots: number[] = [], fans: number[] = [];
  if (!F) return { roots, fans };
  const step = 0.8, cell = 0.5;
  /** In a house or within 1.5 u of one: its walls' foot has flowers of its own (below). */
  const byHouse = (q: number) => { for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (F.houses[q + a + b * F.nx]) return true; return false; };
  for (let gy = 0; gy * step < F.ny * cell; gy++) for (let gx = 0; gx * step < F.nx * cell; gx++) {
    const x = F.x0 + (gx + 0.15 + 0.7 * hash(gx, gy)) * step, z = F.y0 + (gy + 0.15 + 0.7 * hash(gx + 91, gy)) * step;
    const i = Math.floor((x - F.x0) / cell), j = Math.floor((z - F.y0) / cell), q = j * F.nx + i;
    if (i < 3 || j < 3 || i >= F.nx - 3 || j >= F.ny - 3 || !F.lawn[q] || F.walled[q] || F.soil[q] > 0.05 || F.dHard[q] < 1.2 || F.dWear[q] < 1.4) continue;
    // level round about: none on a step's lip or hanging over it
    if ([q - 2, q + 2, q - 2 * F.nx, q + 2 * F.nx].some((k) => Math.abs(F.top[k] - F.top[q]) > 0.05)) continue;
    const shade = F.canopy[q], wood = shade > 0.06, kinds = wood ? WOOD : MEADOW;
    if (F.R[q] > (wood ? 0.7 : 0.25)) continue;   // (trodden; the floor under trees is half bare all over)
    // a drift is a patch of slow noise, and most of the meadow has none; a wood is thickest along its edge, where the light gets in
    const patch = softNoise(x / 10 + 17, z / 10) * 0.75 + softNoise(x / 4 , z / 4 + 53) * 0.25, edge = wood ? 0.3 + 0.14 * smooth(0.35, 1, shade) : 0.62;
    if (patch < edge) continue;
    // in it they stand in clumps of one kind: a clump's middle lies somewhere in its square, and it thins out from there
    const cu = Math.floor(x / CLUMP), cv = Math.floor(z / CLUMP), dx = x / CLUMP - cu - 0.25 - 0.5 * hash(cu, cv + 9), dz = z / CLUMP - cv - 0.25 - 0.5 * hash(cu + 9, cv);
    if (hash(cu + 5, cv + 3) > 0.25 + 0.45 * smooth(edge, edge + 0.15, patch)) continue;
    const kind = !wood && hash(gx + 61, gy + 2) < 0.3 ? SEEDING : kinds[Math.floor(hash(Math.floor(softNoise(x / 15 + 7, z / 15 + 31) * 9) + Math.floor(hash(cu, cv) * 3) * 11, wood ? 3 : 1) * kinds.length)];
    const near = 1 - smooth(0.12, 0.5, Math.hypot(dx, dz));
    if (hash(gx + 7, gy + 13) > 2.1 * near * (step * step) / (kind.gap * kind.gap)) continue;
    if (inMasonry(x, z, 2) || byHouse(q) || onFurrow(x, z)) continue;
    const h = kind.h * (0.45 + 0.4 * near + 0.5 * hash(gx + 3, gy + 5));
    // (a tall one just down the screen from a path would stand in the picture of it, as if it grew on it)
    if (h > 1 && [2, 3, 4].some((k) => k * cell <= h && F.dWear[q - k * F.nx] < -0.3)) continue;
    const c = kind.cells[Math.floor(hash(gx + 23, gy) * kind.cells.length)];
    roots.push(x, F.top[q] / 0.6, z);   // (the map's heights are metres)
    fans.push(h * (0.85 + 0.3 * hash(gx + 31, gy + 17)), h, hash(gx, gy + 47) < 0.5 ? c : -c - 1);
  }
  // in runs along the houses' walls, where nobody walks
  const near = F.dBuilt, fine = 0.5;
  if (near) for (let q = 0; q < near.length; q++) {
    if (near[q] <= 0 || near[q] > 1.7 || !F.lawn[q] || F.R[q] > 0.3 || F.soil[q] > 0.05) continue;
    const i = q % F.nx, j = Math.floor(q / F.nx), x = F.x0 + (i + 0.1 + 0.8 * hash(i + 5, j)) * cell, z = F.y0 + (j + 0.1 + 0.8 * hash(i, j + 5)) * cell;
    if (i < 3 || j < 3 || i >= F.nx - 3 || j >= F.ny - 3) continue;
    const run = smooth(0.36, 0.54, softNoise(x / 3.5 + 71, z / 3.5 + 7)); if (!run) continue;
    const kind = WALL[Math.floor(softNoise(x / 6 + 27, z / 6 + 81) * 2.99 * WALL.length) % WALL.length];
    if (hash(i + 17, j + 29) > 1.3 * run * (fine * fine) / (kind.gap * kind.gap) || inMasonry(x, z, 0.35)) continue;
    const h = kind.h * (0.7 + 0.5 * hash(i + 3, j + 11)), c = kind.cells[Math.floor(hash(i + 23, j) * kind.cells.length)];
    roots.push(x, F.top[q] / 0.6, z);
    fans.push(h * (0.9 + 0.3 * hash(i + 31, j + 17)), h, hash(i, j + 47) < 0.5 ? c : -c - 1);
  }
  return { roots, fans };
}
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const url = Object.values(import.meta.glob<string>('../../../../content/generated/textures/wild-plants.png', { eager: true, query: '?url', import: 'default' }))[0];
let mat: THREE.MeshLambertMaterial | null = null;
function material(): THREE.MeshLambertMaterial {
  if (mat) return mat;
  const sheet = new THREE.TextureLoader().load(url); sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 4;
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, alphaToCoverage: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, MARKS_U, { grPush: GROUND_U.grPush, grTime: GROUND_U.grTime, grWind: GROUND_U.grWind, grLawnMean: GROUND_U.grLawnMean, wpSheet: { value: sheet } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aRoot; attribute vec3 aFan; attribute vec2 aCorner; uniform float grTime, grWind;
      ${PUSH_GLSL}
      ${MARKS_GLSL}
      varying vec4 vWpM; varying vec3 vWpL; varying vec2 vWpUv; varying float vWpCell;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `
        vec3 wpR = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])), wpU = normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]));
        vec3 wpP = grPushAt((modelMatrix * vec4(aRoot, 1.0)).xz);   // someone walking through bends it aside, and a spell's blow lays it down
        vec3 wpW = blowAt(aRoot.xz); wpP = vec3(wpP.xy + wpW.xy * 1.5, max(wpP.z, wpW.z)); vWpM = marksAt(aRoot);
        float wpH = aCorner.y * aFan.y * (1.0 - 0.45 * wpP.z) * (1.0 - 0.6 * smoothstep(0.35, 0.85, vWpM.r)), wpUp = aCorner.y * aCorner.y * aFan.y;
        float wpB = wpUp * (0.02 + 0.09 * grWind * (0.5 + 0.5 * sin(grTime * 1.3 + aRoot.x * 0.31 + aRoot.z * 0.17)) + 0.02 * grWind * sin(grTime * 3.7 + aRoot.x * 1.7));
        vec3 transformed = aRoot + wpR * (aCorner.x * aFan.x + wpB) + wpU * wpH + vec3(wpP.x, 0.0, wpP.y) * wpUp * 0.6;
        vWpCell = aFan.z < 0.0 ? -aFan.z - 1.0 : aFan.z; vWpUv = vec2(aFan.z < 0.0 ? 0.5 - aCorner.x : 0.5 + aCorner.x, aCorner.y);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D wpSheet; uniform vec3 grLawnMean; varying vec3 vWpL; varying vec2 vWpUv; varying float vWpCell; varying vec4 vWpM;
      ${MARKED_GLSL}`)
      .replace('#include <map_fragment>', `{
        float c = floor(vWpCell + 0.5); vec2 cell = vec2(mod(c, ${COLS}.0), ${ROWS - 1}.0 - floor(c / ${COLS}.0));
        vec4 tx = texture2D(wpSheet, (cell + clamp(vWpUv, 0.02, 0.98)) / vec2(${COLS}.0, ${ROWS}.0));
        tx.a *= smoothstep(0.0, 0.1, vWpUv.y - 0.03 * (1.0 + sin(vWpUv.x * 41.0 + vWpCell) * sin(vWpUv.x * 17.0)));   // (a ragged foot, not the picture's straight one)
        diffuseColor.a = clamp((tx.a - 0.45) / max(fwidth(tx.a), 0.0001) + 0.5, 0.0, 1.0);
        if (diffuseColor.a < 0.02) discard;
        // its leaves toward the lawn's own green (its flowers keep their colour), and its foot into the grass it grows from
        float bloom = smoothstep(0.02, 0.2, max(tx.r, tx.b) - tx.g);
        tx.rgb = mix(tx.rgb, vec3(dot(tx.rgb, vec3(0.4, 0.4, 0.2))), 0.55 * smoothstep(0.1, 0.35, min(tx.r, tx.b) - tx.g));   // (thistles' pink is duller than Arcane's)
        vec3 leaf = mix(tx.rgb, grLawnMean * (0.35 + 2.6 * dot(tx.rgb, vec3(0.3, 0.6, 0.1))), 0.55 * (1.0 - bloom));
        diffuseColor.rgb = marked(mix(grLawnMean * 0.6, leaf, smoothstep(0.0, 0.5, vWpUv.y)), vWpM);
      }`)
      .replace('#include <opaque_fragment>', 'outgoingLight = markedLit(diffuseColor.rgb * vWpL, vWpM);\n#include <opaque_fragment>');
    lightCards(sh, `vWpL = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
      #ifdef MOOD_LOCAL
        vWpL += lampLight((cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz), inverseTransformDirection(normal, viewMatrix)) * RECIPROCAL_PI;
      #endif`, 'vec3(0.09, 0.14, 0.02)');
  };
  m.customProgramCacheKey = () => 'wild-plants-6';
  moodLit(m, true);
  return (mat = m);
}

/** Ferns, clover and moss in the lee of a stone somebody stood up: where the scythe and the goats don't get. */
const LEE = { cells: [4, 5, 4, 29, 31], h: [0.9, 1.7] };
function leeSpots(feet: readonly Stood[], to: { roots: number[]; fans: number[] }): void {
  for (const f of feet) for (let i = 0, n = 4 + Math.floor(4 * hash(f.x, f.y)); i < n; i++) {
    const k = hash(f.x + i, f.y + 7), t = hash(f.y, f.x) * 6.28 + i * (0.5 + 0.5 * k) + (i > 2 ? 2.4 : 0), h = LEE.h[0] + (LEE.h[1] - LEE.h[0]) * k, c = Math.cos(f.rot), s = Math.sin(f.rot), u = Math.cos(t) * (f.a + 0.35 + 0.4 * k), v = Math.sin(t) * (f.b + 0.35 + 0.4 * k);
    if (f.open && Math.abs(u) < f.a * 0.8) continue;   // (none in a doorway)
    to.roots.push(f.x + u * c - v * s, f.h / 0.6, f.y + u * s + v * c);
    to.fans.push(h * 1.05, h, k < 0.5 ? LEE.cells[i % LEE.cells.length] : -LEE.cells[i % LEE.cells.length] - 1);
  }
}

/** The same plants at a cliff's foot (x, y in u, the ground's height in m). */
function footSpots(at: readonly number[][], to: { roots: number[]; fans: number[] }): void {
  for (const [x, y, low] of at) {
    const k = hash(x, y), h = LEE.h[0] + (LEE.h[1] - LEE.h[0]) * k, c = LEE.cells[Math.floor(hash(y, x) * LEE.cells.length)];
    to.roots.push(x, low / 0.6, y); to.fans.push(h * 1.05, h, k < 0.5 ? c : -c - 1);
  }
}

/** The scene's wild plants (`feet`: what is stood up there, kit-rocks.ts PACKED; `under`: spots at its cliffs' feet, footSpots), or null where there are none: on level ground only a settled land has them. */
export function wildPlants(feet: readonly Stood[] = [], under: readonly number[][] = []): THREE.Group | null {
  if (!url || !optOn('wildplants') || !settledLand() || landName() === 'pass') return null;   // (the pass is too high and dry for these)
  const spots = wildPlantSpots(); leeSpots(feet, spots); footSpots(under, spots);
  // (none of any kind where the land is burnt)
  const grows = Array.from({ length: spots.roots.length / 3 }, (_, i) => i).filter((i) => { const x = spots.roots[i * 3], z = spots.roots[i * 3 + 2]; return hash(x, z) < unmelted(x, z) && !bald(x, z); }), of3 = (from: readonly number[]) => grows.flatMap((i) => from.slice(i * 3, i * 3 + 3));
  const roots = of3(spots.roots), fans = of3(spots.fans), n = grows.length;
  if (!n) return null;
  const tiles = new Map<string, number[]>();
  for (let i = 0; i < n; i++) {
    const k = `${Math.floor(roots[i * 3] / TILE)},${Math.floor(roots[i * 3 + 2] / TILE)}`, l = tiles.get(k);
    if (l) l.push(i); else tiles.set(k, [i]);
  }
  const pos = new THREE.Float32BufferAttribute(new Array(12).fill(0), 3), corner = new THREE.Float32BufferAttribute([-0.5, 0, 0.5, 0, 0.5, 1, -0.5, 1], 2);
  const three = (from: readonly number[], of: number[]) => new THREE.InstancedBufferAttribute(new Float32Array(of.flatMap((i) => from.slice(i * 3, i * 3 + 3))), 3);
  const all = new THREE.Group(); all.name = `wild-plants (${n})`;
  for (const of of tiles.values()) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', pos); g.setAttribute('aCorner', corner); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aRoot', three(roots, of)); g.setAttribute('aFan', three(fans, of)); g.instanceCount = of.length;   // (aRoot: a bent ground lifts them by it)
    const box = new THREE.Box3(), p = new THREE.Vector3(); for (const i of of) box.expandByPoint(p.fromArray(roots, i * 3));
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 6;
    const mesh = new THREE.Mesh(g, material());
    mesh.receiveShadow = true; mesh.raycast = () => undefined; mesh.name = `wild-plants tile (${of.length})`; all.add(mesh);
  }
  return all;
}
