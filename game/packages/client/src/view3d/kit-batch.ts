/**
 * The kit scene drawn in few calls (the port's step 6): kit-render builds the court as some 1,600 pieces of 7,000
 * meshes, one draw call each, twice over with the shadow pass. Here the static ones are gathered, per square cell of
 * the scene (so what is out of view still isn't drawn) or copy by copy, and per material:
 *  - a model repeated with one stock material (piers, balustrades, lanterns, urns) becomes one BatchedMesh holding
 *    every copy: one call a pass, and each copy still culled on its own, in the shadow pass too;
 *  - a mesh that spans many cells (a floor, the kerbs, the film under what stands on the ground: one mesh each over the
 *    whole map) is cut into tiles, so only the ground in view is drawn (kit-tiles.ts);
 *  - everything else is merged into one mesh per material and cell, baked into world space.
 * The pieces stay where they were, hidden: what raycasts them (the ground's height, the cursor, fade.ts's tests) finds
 * them as before. A piece drawn wholly by batches is parked (hidden as a whole and frozen), so a frame's cost follows
 * what is in view and not how many pieces the map has. A piece fade.ts is cutting is shown again on its own and taken out of its batches (cut()), so the
 * hole goes through that piece and not through everything that shares its material.
 *
 * Left as they were: anything transparent (but a material marked `userData.anyOrder`, the plants' contact shade and the
 * film under standing things, whose draw order is kept), moving (a model's spinning parts), already instanced, with a depth material
 * of its own, a draw order or a per-object hook. Shaders that read the model matrix (the triplanar stone, the decal, the
 * water) see world positions either way, since a merged mesh's matrix is the identity. The foliage cards also read its
 * scale, so they are merged per scale with that scale left on the mesh. Their cards are put nearest first (nearFirst).
 * A material marked `userData.drawLate` (the cliff's rock) is drawn after the rest of the solid scene (LATE).
 */
import * as THREE from 'three';
import { PITCH } from './camera3d';
import { cornersOf, tilesOf } from './kit-tiles';
import { cullOnceDrawn } from '../world/seen-once';
import { trunkPair } from '../world/tall-trunk';
import { runAll, type Step } from '../slices';

/** A cell's side (u). */
const CELL = 16;
/** The side (u) of the squares the merged meshes are left out by when nothing sees them (KitBatch.cull). */
const SQUARE = 32;
/** The same for meshes wider than such a square (kit-tiles.ts). */
const WIDE = 128;
/** A geometry drawn at least this often with one stock material is batched copy by copy rather than merged. */
const INST_MIN = 3;

/**
 * The draw order of a material marked `userData.drawLate`: after the solid scene at 0. For a dear one that much of the
 * scene hides, so the GPU skips what is covered; the picture is the same in any order. why: code/2026-12-18-rock-after-ground
 */
const LATE = 0.1;
/** And of an old wood's trunks: before the ground, which they hide much of and which is dearer to draw. */
const TRUNKS = -0.001;
/** The trunks' depth, before the trunks themselves (tall-trunk.ts trunkPair). */
const TRUNKS_DEPTH = -0.002;

type Slot = { mesh: THREE.Mesh; start: number; count: number } | { tile: THREE.Mesh } | { bm: THREE.BatchedMesh; i: number };

/** A square of the map: its meshes under a node, what they reach, and those to be drawn once wherever they are (seen-once.ts). */
interface Square { node: THREE.Object3D; ball: THREE.Sphere; unseen: THREE.Mesh[] }

export interface KitBatch {
  /** The batched meshes (add to the scene beside the hidden pieces), the merged ones under a node per square of the map. */
  group: THREE.Group;
  /** Every batched mesh, whatever square it is in. */
  meshes: THREE.Mesh[];
  /**
   * Leave out, for one render, the squares that neither the camera nor the sun's shadow box sees, so three tests a
   * square once and not each of its meshes in each pass. `sun`: null when its shadow map isn't redrawn. `uncull` puts them back: nothing is hidden between renders.
   * why: code/2026-12-19-cull-map-squares
   */
  cull(camera: THREE.Camera, sun: THREE.DirectionalLight | null): void;
  uncull(): void;
  /** Show a piece on its own (on) and take it out of its batches, or put it back. */
  cut(piece: THREE.Object3D, on: boolean): void;
  /** Free the batches' GPU data (their geometry, and the BatchedMeshes' matrix textures). */
  dispose(): void;
  /** tiled: the meshes cut into tiles; parked: the pieces drawn wholly by batches, hidden and frozen (freeze); frozen: the other pieces frozen (none turns). */
  stats: { sources: number; merged: number; instanced: number; tiled: number; left: number; parked: number; frozen: number };
}

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
/** Whether a material's shader is the stock one (so an instance matrix in the vertex stage is all it needs), or reckons with that matrix itself (marked-model.ts). */
const plain = (m: THREE.Material) => !own(m, 'onBeforeCompile') || copies(m) || !!m.userData.marks;
/** Whether a material's shader must have each copy's own space, however few there are (an old tree's trunk: tall-trunk.ts). */
const copies = (m: THREE.Material) => !!m.userData.trunk;

/** Whether a see-through material's meshes look the same drawn in any order, so they may be merged. why: code/2026-12-18-merge-plant-ground-shade */
const anyOrder = (m: THREE.Material) => !!m.userData.anyOrder;

/** Whether a material only casts (the plants' shadow lobes). */
const castsOnly = (m: THREE.Material) => !m.colorWrite;
/** A plant's part with at most this many vertices (a trunk, a twig), when merged, is merged by SQUARE. */
const SMALL = 64;

/** Gather the static meshes under `kit` (buildKit's group: its children are the pieces) into batches. */
export function batchKit(kit: THREE.Group): KitBatch { return runAll(batchKitSteps(kit)); }

/** batchKit's work in steps, yielding after each batch made (slices.ts runSliced). why: code/2026-12-21-sliced-scene-build */
export function* batchKitSteps(kit: THREE.Group): Generator<Step | void, KitBatch> {
  kit.updateMatrixWorld(true);
  const group = new THREE.Group(), meshes: THREE.Mesh[] = [];
  group.name = 'kit-batches';
  const stats = { sources: 0, merged: 0, instanced: 0, tiled: 0, left: 0, parked: 0, frozen: 0 };
  type Src = { mesh: THREE.Mesh; piece: THREE.Object3D; m: THREE.Matrix4; s: number; cat: string; order?: Uint32Array };
  const srcs: Src[] = [];
  for (const piece of kit.children) {
    if (piece.userData.noBatch) continue;   // a piece whose shaders read its own space (a building, kit-buildings.ts)
    const walk = (o: THREE.Object3D, moving: boolean) => {
      if (!o.visible) return;
      moving ||= o.name.toLowerCase().startsWith('spin');
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        if (moving || !eligible(m)) stats.left++;
        else {
          // the foliage cards scale their size by the model matrix's: keep a uniform scale on the batch
          const s = m.userData.foliage ? new THREE.Vector3().setFromMatrixColumn(m.matrixWorld, 0).length() : 1;
          srcs.push({ mesh: m, piece, m: m.matrixWorld.clone(), s, cat: piece.userData.cat ?? 'other' });
        }
      }
      for (const c of o.children) walk(c, moving);
    };
    walk(piece, false);
  }
  stats.sources = srcs.length;
  const slots = new Map<THREE.Object3D, Slot[]>();
  const slot = (p: THREE.Object3D, s: Slot) => { let l = slots.get(p); if (!l) slots.set(p, (l = [])); l.push(s); };
  const cellOf = (s: Src) => {
    const g = s.mesh.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const c = g.boundingSphere!.center.clone().applyMatrix4(s.m);
    // the plants' shadow lobes and stems: fewer, larger draws cost less than the triangles they add. why: code/2026-12-19-plant-shadows-in-fewer-draws
    const side = castsOnly(s.mesh.material as THREE.Material) || (s.cat === 'foliage' && !isCards(s.mesh) && g.attributes.position.count <= SMALL) ? SQUARE : CELL;
    return `${Math.floor(c.x / side)},${Math.floor(c.z / side)}`;
  };
  // a batch holds one category (census.ts), so the profiler can count and hide each on its own. why: code/2026-12-17-profiler-categories
  const flags = (s: Src) => `${s.mesh.castShadow ? 1 : 0}${s.mesh.receiveShadow ? 1 : 0}|${s.cat}`;
  // repeated models: by geometry, material and shadow flags (mirrored ones are merged: an instance can't turn its faces)
  const uses = new Map<string, Src[]>();
  for (const s of srcs) {
    if (anyOrder(s.mesh.material as THREE.Material) || castsOnly(s.mesh.material as THREE.Material) || !plain(s.mesh.material as THREE.Material) || s.m.determinant() <= 0 || sheared(s.m)) continue;
    const k = `${s.mesh.geometry.uuid}|${(s.mesh.material as THREE.Material).uuid}|${flags(s)}`;
    let l = uses.get(k); if (!l) uses.set(k, (l = [])); l.push(s);
  }
  const instanced = new Set<Src>();
  for (const list of uses.values()) {
    if (list.length < INST_MIN && !copies(list[0].mesh.material as THREE.Material)) continue;
    // one BatchedMesh per model: one call a pass, each copy culled on its own (in the shadow pass too)
    const g = list[0].mesh.geometry;
    const batch = (material: THREE.Material, casts: boolean, order: number): void => {
      const bm = new THREE.BatchedMesh(list.length, g.attributes.position.count, g.index ? g.index.count : 0, material);
      const gid = bm.addGeometry(g);
      bm.castShadow = casts; bm.receiveShadow = list[0].mesh.receiveShadow;
      if (list[0].cat !== 'other') bm.userData.cat = list[0].cat;
      bm.sortObjects = false; bm.renderOrder = order;
      for (const s of list) { const i = bm.addInstance(gid); bm.setMatrixAt(i, s.m); slot(s.piece, { bm, i }); instanced.add(s); }
      bm.computeBoundingSphere();
      bm.raycast = () => {};
      group.add(bm); meshes.push(bm); stats.instanced++;
    };
    const mat = list[0].mesh.material as THREE.Material, casts = list[0].mesh.castShadow;
    if (copies(mat)) { const { depth, lit } = trunkPair(mat); batch(depth, false, TRUNKS_DEPTH); batch(lit, casts, TRUNKS); } else batch(mat, casts, 0);
    yield { text: `${stats.instanced} repeated models` };
  }
  // the rest: merged by material, attributes, shadow flags, scale and cell (but one cut into tiles: below)
  const merge = new Map<string, Src[]>(), tiled: { s: Src; tiles: Uint32Array[] }[] = [];
  for (const s of srcs) {
    if (instanced.has(s)) continue;
    // (a floor too small to cut is a tile of its own, not merged: baked into world space, its shader's joints would shift a hair)
    const tiles = isCards(s.mesh) ? null : tilesOf(s.mesh.geometry, s.m) ?? (s.piece.userData.floor ? [cornersOf(s.mesh.geometry)] : null);
    if (tiles) { tiled.push({ s, tiles }); yield { text: 'cutting the ground into tiles' }; continue; }
    const g = s.mesh.geometry, sig = Object.keys(g.attributes).sort().map((n) => `${n}${g.attributes[n].itemSize}`).join(',');
    const k = `${(s.mesh.material as THREE.Material).uuid}|${sig}|${flags(s)}|${s.s.toFixed(4)}|${cellOf(s)}|${s.mesh.layers.mask}|${s.mesh.renderOrder}`;
    let l = merge.get(k); if (!l) merge.set(k, (l = [])); l.push(s);
  }
  const cards: { mesh: THREE.Mesh; near: number }[] = [];
  const squares = new Map<string, Square>(), ball = new THREE.Sphere();
  const toSquare = (mesh: THREE.Mesh) => {
    if (mesh.matrixAutoUpdate) mesh.updateMatrix();
    ball.copy(mesh.geometry.boundingSphere!).applyMatrix4(mesh.matrix);
    // (what is wider than a square, a tile of the ground, goes in squares of its own: it would hold the small meshes beside it in view)
    const side = ball.radius > SQUARE ? WIDE : SQUARE, k = `${side}: ${Math.floor(ball.center.x / side)},${Math.floor(ball.center.z / side)}`;
    let q = squares.get(k);
    if (!q) { squares.set(k, (q = { node: new THREE.Object3D(), ball: ball.clone(), unseen: [] })); q.node.name = `kit-square ${k}`; group.add(q.node); }
    else q.ball.union(ball);
    q.node.add(mesh); meshes.push(mesh);
    return q;
  };
  for (const list of merge.values()) {
    const leaves = isCards(list[0].mesh);
    const near = leaves ? nearFirst(list) : 0;
    const mesh = merged(list, slot);
    if (leaves) cards.push({ mesh, near });
    else mesh.renderOrder = orderOf(list[0].mesh);
    mesh.layers.mask = list[0].mesh.layers.mask;   // (a ramp's slab is baked into the ground cache)
    toSquare(mesh); stats.merged++;
    yield { done: stats.merged, total: merge.size, unit: 'groups', text: '' };
  }
  for (const { s, tiles } of tiled) {
    tiles.forEach((index, i) => {
      const t = tileMesh(s, index), q = toSquare(t);
      slot(s.piece, { tile: t });
      // one tile is drawn wherever it is behind the loading screen, as the points it shares with the rest (the kerbs' are
      // tens of MB) go to the graphics card then: left to first sight, that would stop the game (seen-once.ts)
      if (!i) { cullOnceDrawn(t); q.unseen.push(t); }
    });
    stats.tiled++;
    yield { done: stats.tiled, total: tiled.length, unit: 'meshes', text: 'cutting the ground into tiles' };
  }
  // the leaves go before everything else solid, the nearest batch first (nearFirst)
  cards.sort((a, b) => a.near - b.near).forEach((c, i) => { c.mesh.renderOrder = -1 + i / (cards.length + 1); });
  for (const s of srcs) s.mesh.visible = false;
  const srcSet = new Set(srcs.map((s) => s.mesh));
  // a piece the batches draw whole is parked: hidden and frozen, so no pass walks into it and no frame recomputes it
  const parked = new Set<THREE.Object3D>();
  for (const piece of slots.keys()) {
    let whole = true;
    piece.traverse((o) => { if (whole && draws(o) && !srcSet.has(o as THREE.Mesh)) whole = false; });
    if (!whole) continue;
    piece.visible = false; freeze(piece); parked.add(piece);
  }
  stats.parked = parked.size;
  // the pieces still drawn on their own (foliage with its own shadow material, the buildings, the water) never move
  // either, but for a turning part (spinKit): frozen too, so no frame recomputes their matrices. why: code/2026-12-18-freeze-drawn-pieces
  for (const piece of kit.children) {
    if (parked.has(piece) || piece.userData.frozen) continue;
    let turns = false;
    piece.traverse((o) => { if (o.name.toLowerCase().startsWith('spin')) turns = true; });
    if (!turns) { freeze(piece); stats.frozen++; }
  }
  group.traverse((o) => { if (o.matrixAutoUpdate) o.updateMatrix(); o.matrixAutoUpdate = false; });
  group.matrixAutoUpdate = false; kit.matrixAutoUpdate = false;
  // and the batches and the kit as a whole: a frame's update stops at them, and spinKit updates its turning parts itself
  group.updateMatrixWorld(true); freeze(group); freeze(kit);
  const cut = (piece: THREE.Object3D, on: boolean) => {
    for (const s of slots.get(piece) ?? []) {
      if ('bm' in s) { s.bm.setVisibleAt(s.i, !on); continue; }
      if ('tile' in s) { s.tile.visible = !on; continue; }
      const idx = s.mesh.geometry.index!, src = s.mesh.userData.index as Uint32Array;
      if (on) (idx.array as Uint32Array).fill(0, s.start, s.start + s.count);
      else (idx.array as Uint32Array).set(src.subarray(s.start, s.start + s.count), s.start);
      idx.addUpdateRange(s.start, s.count); idx.needsUpdate = true;
    }
    piece.traverse((o) => { if ((o as THREE.Mesh).isMesh && srcSet.has(o as THREE.Mesh)) o.visible = on; });
    if (parked.has(piece)) piece.visible = on;
  };
  const dispose = () => { for (const o of meshes) { if ((o as THREE.BatchedMesh).isBatchedMesh) (o as THREE.BatchedMesh).dispose(); else o.geometry.dispose(); } };
  // a square holds several categories: it counts as the one most of its meshes have
  for (const { node } of squares.values()) {
    const n: Record<string, number> = {};
    for (const m of node.children) { const c = (m.userData.cat ??= 'other'); n[c] = (n[c] ?? 0) + 1; }
    node.userData.cat = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
  }
  const all = [...squares.values()], view = new THREE.Frustum(), toClip = new THREE.Matrix4();
  const cull = (camera: THREE.Camera, sun: THREE.DirectionalLight | null) => {
    view.setFromProjectionMatrix(toClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    let cast: THREE.Frustum | null = null;
    if (sun?.castShadow) { sun.shadow.updateMatrices(sun); cast = sun.shadow.getFrustum(); }
    for (const q of all) {
      if (q.unseen.length) q.unseen = q.unseen.filter((t) => !t.frustumCulled);
      q.node.visible = q.unseen.length > 0 || view.intersectsSphere(q.ball) || !!cast?.intersectsSphere(q.ball);
    }
  };
  const uncull = () => { for (const q of all) q.node.visible = true; };
  return { group, meshes, cull, uncull, cut, dispose, stats };
}

/** Whether three draws this node or lights with it: what keeps a piece from being parked unless a batch draws it instead. */
const draws = (o: THREE.Object3D) => {
  const d = o as unknown as Record<string, unknown>;
  return !!(d.isMesh || d.isLine || d.isPoints || d.isSprite || d.isLight || d.isCamera);
};

const liveUpdate = THREE.Object3D.prototype.updateMatrixWorld;
function frozenUpdate(this: THREE.Object3D, force?: boolean): void {
  if (force || this.matrixWorldNeedsUpdate) liveUpdate.call(this, force);
}
/**
 * Freeze a subtree that never moves: three's every-frame matrix update stops at `o` instead of walking into it, unless
 * a parent has really moved (three then forces the update down, and it runs as usual). For that the parents up to the
 * scene must not set their own matrix each frame (matrixAutoUpdate false), or every frame counts as a move. The
 * subtree's world matrices must be current when it is frozen. scripts/frame-cost.mjs counts what is left (`updated`).
 * why: code/2026-12-16-frame-cost-by-map-size
 */
export function freeze(o: THREE.Object3D): void {
  o.matrixAutoUpdate = false;
  o.userData.frozen = true;
  o.updateMatrixWorld = frozenUpdate;
}

const cx = new THREE.Vector3(), cy = new THREE.Vector3(), cz = new THREE.Vector3();
/**
 * Whether a matrix shears (a flight's balustrades follow its slope that way): a batch's instance turns normals by an
 * approximation that is exact only without shear, so those are merged instead, with their true normal matrix.
 */
function sheared(m: THREE.Matrix4): boolean {
  m.extractBasis(cx, cy, cz);
  const lx = cx.length(), ly = cy.length(), lz = cz.length(), eps = 1e-4;
  return Math.abs(cx.dot(cy)) > eps * lx * ly || Math.abs(cy.dot(cz)) > eps * ly * lz || Math.abs(cz.dot(cx)) > eps * lz * lx;
}

function eligible(m: THREE.Mesh): boolean {
  const mat = m.material;
  if (Array.isArray(mat) || (m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return false;
  // instanced geometry on a plain mesh (kit-ground.ts's margin grass): merging would keep one copy of its stand-in quad
  if ((m.geometry as THREE.InstancedBufferGeometry).isInstancedBufferGeometry) return false;
  if (m.customDepthMaterial || m.customDistanceMaterial) return false;
  if ((mat.transparent || m.renderOrder !== 0) && !anyOrder(mat)) return false;
  if (own(m, 'onBeforeRender') || own(m, 'onAfterRender')) return false;
  const g = m.geometry;
  // (groups don't matter with one material: three draws the whole geometry once)
  if (!g.attributes.position || Object.keys(g.morphAttributes).length) return false;
  if (g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return false;
  return true;
}

/** The way the game camera looks (it never turns: camera3d.ts), in the scene's y and z; it has no x. */
const LOOK_Y = -Math.sin(PITCH), LOOK_Z = -Math.cos(PITCH);
/** Whether a mesh is a plant's leaf cards (world/foliage.ts): quads, four vertices at the card's centre and six indices each. */
const isCards = (m: THREE.Mesh): boolean => !!m.geometry.attributes.aCorner && !!m.geometry.index && m.geometry.index.count > 0 && m.geometry.index.count % 6 === 0;

/** How far down the view each card of a mesh sits (its centre, placed by `m`), in index order. */
function cardDepths(g: THREE.BufferGeometry, m: THREE.Matrix4): Float32Array {
  const pos = g.attributes.position, ix = g.index!, out = new Float32Array(ix.count / 6), v = new THREE.Vector3();
  for (let i = 0; i < out.length; i++) { v.fromBufferAttribute(pos, ix.getX(i * 6)).applyMatrix4(m); out[i] = v.y * LOOK_Y + v.z * LOOK_Z; }
  return out;
}

/**
 * Put a batch's plants, and the cards within each, nearest to the camera first, and return the nearest one's depth. A
 * bush is many leaves deep and each leaf's colour is dear, so the GPU must meet the front ones first and skip what they
 * hide; the picture is the same in any order. Each plant keeps a stretch of its own in the index, for cut().
 * why: code/2026-12-18-leaves-near-first
 */
function nearFirst(list: { mesh: THREE.Mesh; m: THREE.Matrix4; order?: Uint32Array }[]): number {
  const near = new Map<object, number>();
  for (const s of list) {
    const d = cardDepths(s.mesh.geometry, s.m);
    s.order = Uint32Array.from(d.keys()).sort((a, b) => d[a] - d[b]);
    near.set(s, d[s.order[0]]);
  }
  list.sort((a, b) => near.get(a)! - near.get(b)!);
  return near.get(list[0])!;
}

/** The draw order of a batch or tile of `m`: its own where that matters (anyOrder), else 0, or LATE. */
const orderOf = (m: THREE.Mesh): number => {
  const mat = m.material as THREE.Material;
  return anyOrder(mat) ? m.renderOrder : mat.userData.drawLate ? LATE : 0;
};

/** A tile of a source: the triangles `index` lists, over the source's own points and where it stands, so it draws them as the source did. */
function tileMesh(src: { mesh: THREE.Mesh; m: THREE.Matrix4; cat: string }, index: Uint32Array): THREE.Mesh {
  const from = src.mesh, g = new THREE.BufferGeometry(), pos = from.geometry.attributes.position, v = new THREE.Vector3();
  for (const [n, a] of Object.entries(from.geometry.attributes)) g.setAttribute(n, a);
  g.setIndex(new THREE.BufferAttribute(index, 1));
  // (three would measure every point of the source, not the tile's own)
  const box = (g.boundingBox = new THREE.Box3()), ball = (g.boundingSphere = new THREE.Sphere());
  for (const i of index) box.expandByPoint(v.fromBufferAttribute(pos, i));
  box.getCenter(ball.center);
  for (const i of index) ball.radius = Math.max(ball.radius, ball.center.distanceToSquared(v.fromBufferAttribute(pos, i)));
  ball.radius = Math.sqrt(ball.radius);
  const t = new THREE.Mesh(g, from.material);
  t.matrix.copy(src.m); t.matrixAutoUpdate = false;
  t.name = from.name; t.renderOrder = orderOf(from); t.layers.mask = from.layers.mask;
  t.castShadow = from.castShadow; t.receiveShadow = from.receiveShadow;
  if (src.cat !== 'other') t.userData.cat = src.cat;
  t.raycast = () => {};
  return t;
}

/** One mesh of `list` (one material), each source baked into world space (less a foliage scale, kept on the mesh). */
function merged(list: { mesh: THREE.Mesh; piece: THREE.Object3D; m: THREE.Matrix4; s: number; cat: string; order?: Uint32Array }[], slot: (p: THREE.Object3D, s: Slot) => void): THREE.Mesh {
  const first = list[0].mesh, names = Object.keys(first.geometry.attributes);
  let nv = 0, ni = 0;
  for (const { mesh } of list) { nv += mesh.geometry.attributes.position.count; ni += mesh.geometry.index ? mesh.geometry.index.count : mesh.geometry.attributes.position.count; }
  const out: Record<string, Float32Array> = {};
  for (const n of names) out[n] = new Float32Array(nv * first.geometry.attributes[n].itemSize);
  const index = new Uint32Array(ni);
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), first.material);
  const B = new THREE.Matrix4(), N = new THREE.Matrix3(), v = new THREE.Vector3(), unscale = new THREE.Matrix4();
  let vo = 0, io = 0;
  for (const src of list) {
    const g = src.mesh.geometry, count = g.attributes.position.count;
    B.copy(src.m);
    if (src.s !== 1) B.premultiply(unscale.makeScale(1 / src.s, 1 / src.s, 1 / src.s));   // the mesh's scale s puts it back
    N.getNormalMatrix(B);
    const flip = B.determinant() < 0;
    for (const n of names) {
      const a = g.attributes[n] as THREE.BufferAttribute, o = out[n], k = a.itemSize;
      for (let i = 0; i < count; i++) {
        const at = (vo + i) * k;
        if (n === 'position') { v.fromBufferAttribute(a, i).applyMatrix4(B); o[at] = v.x; o[at + 1] = v.y; o[at + 2] = v.z; }
        else if (n === 'normal') { v.fromBufferAttribute(a, i).applyMatrix3(N).normalize(); o[at] = v.x; o[at + 1] = v.y; o[at + 2] = v.z; }
        else if (n === 'tangent') { v.fromBufferAttribute(a, i).transformDirection(B); o[at] = v.x; o[at + 1] = v.y; o[at + 2] = v.z; o[at + 3] = a.getW(i) * (flip ? -1 : 1); }
        else for (let c = 0; c < k; c++) o[at + c] = a.getComponent(i, c);
      }
    }
    const start = io;
    if (g.index) {
      const ix = g.index;
      for (let k = 0; k < ix.count; k += 3) {
        const t = src.order ? src.order[Math.floor(k / 6)] * 6 + (k % 6) : k;   // a plant's cards, nearest first
        const a = ix.getX(t) + vo, b = ix.getX(t + 1) + vo, c = ix.getX(t + 2) + vo;
        index[io++] = a; index[io++] = flip ? c : b; index[io++] = flip ? b : c;
      }
    } else {
      for (let t = 0; t < count; t += 3) { index[io++] = vo + t; index[io++] = vo + (flip ? t + 2 : t + 1); index[io++] = vo + (flip ? t + 1 : t + 2); }
    }
    slot(src.piece, { mesh, start, count: io - start });
    vo += count;
  }
  const geo = mesh.geometry;
  for (const n of names) geo.setAttribute(n, new THREE.BufferAttribute(out[n], first.geometry.attributes[n].itemSize));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  mesh.userData.index = index.slice();
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  const s = list[0].s;
  if (s !== 1) { mesh.scale.setScalar(s); geo.boundingSphere!.radius += 0.8; mesh.userData.foliage = true; }
  mesh.castShadow = first.castShadow; mesh.receiveShadow = first.receiveShadow;
  if (list[0].cat !== 'other') mesh.userData.cat = list[0].cat;
  mesh.raycast = () => {};
  return mesh;
}
