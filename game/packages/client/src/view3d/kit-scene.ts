/**
 * The kit scene hosted in the game: a room's compiled scene (tools/kit/compile.py <scene> -> world/kit-<scene>.json; the
 * court, the practice ground), drawn by
 * world/kit-render.ts with its fitted models, tiling textures and laid stones, plus what the game asks of it: the height
 * of the ground under a point, a cursor ray dropped onto the ground, and the pieces that can stand between the camera
 * and a wizard.
 *
 * The compiled scene is imported (a chunk of its own, about 0.5 MB, 80 kB gzipped), not fetched from the map editor's
 * server, so a build carries it. It's committed for that reason: the build never runs Python (the plan's decision 1 does the
 * same for the room). The pieces' sizes come from tools/kit/kit.json the same way.
 *
 * Weight (step 6): a room loads only the art its scene uses and the rooms before it haven't (kit-assets.ts), and once
 * built its static pieces are drawn in batches (kit-batch.ts); the pieces themselves stay, hidden, for raycasts and
 * fading.
 */
import * as THREE from 'three';
import { currentOf, rayTag, type RoomDef } from '@wizard-sim/sim';
import kitJson from '../../../../../tools/kit/kit.json';
import { loadStones } from '../world/kit-stones';
import { layOnReliefSteps } from '../world/relief';
import { holdRelief, reliefAt } from '../world/relief-map';
import { loadSettled } from '../world/settled';
import { setBald } from '../world/kit-ground';
import { setPloughed } from '../world/wild-plants';
import { furrowLines } from './furrow-line';
import { onFlight, type FlightRun } from './flight-foot';
import { bankAt, loadRiverArt } from '../world/kit-river';
import { buildKitSteps, disposeKit, groundPlane, loadKitArt, setKitPieces, useKitArt, yOf, type KitData, type KitPiece } from '../world/kit-render';
import { heightGrid, heightIn } from '../world/kit-bake';
import type { Lamp } from '../world/lamp-bake';
import { LAMP_COLOR } from '../world/mood';
import { opt, optOn } from '../dev-options';
import { KIT_URLS, kitArt } from './kit-assets';
import { INFIRMARY_LAMPS, roadHalo, roadLamp } from '../world/kit-lights';
import type { BatteryWell } from '../world/battery-well';
import { batchKitSteps, type KitBatch } from './kit-batch';
import { partsOf, type Part } from './ray-index';
import { buildingsDrawn, landingsOf, useBuildings } from './kit-buildings';
import { tag, tagKit } from '../census';
import { nextTask, runSliced, type Step } from '../slices';
import { loadTiming } from '../load-timing';
import { fetchLand } from '../lands';
import { LANTERN } from './lantern';
import { isLand } from '../scenario-list';

/** Pieces a body stands on besides the floors: flights, and the plaza's disc and inlay (raised a little over the floor). Steps edges are drawn as runs (userData.walk). */
const WALKABLE_PIECE = /^(connector\.flight|setpiece\.plaza-(disc|inlay))/;
/** Pieces never faded: lying on the ground (kerbs, decals, inlays) or too low to hide anyone. */
const NEVER_FADE = /^(edge\.kerb|sweep\.kerb|joint\.|setpiece\.plaza-(disc|inlay)|fall\.|pipe\.|glyph\.)/;
/** Pieces that give light at night: their heads go to the baked lamp map (world/lamp-bake.ts). */
const LAMP = /^dress\.(lamp|lantern-post|cap-lantern|hook-lamp|lamp-post)$/;
/** What goes down to a stump with somebody behind it: a trunk that stands in the ground, and a crown over it. */
const TREE = /^(setpiece\.tree-|dress\.apple-tree$)/;
/** Height (u) under which a piece can't hide a standing wizard and isn't worth testing. */
const LOW = 1.2;

/**
 * The compiled scenes, by room id: a room made from a kit scene (tools/kit/room.py) draws the scene it was made from.
 * (The build reads these imports to ship each scene's art: vite.config.ts kitGameArt.)
 */
const SCENES: Record<string, () => Promise<unknown>> = {
  court: () => import('../world/kit-court.json'),
  practice: () => import('../world/kit-practice.json'),
  drum: () => import('../world/kit-practice.json'), // the practice ground with the drum on it (content's DERIVED_ROOMS)
  flame: () => import('../world/kit-flame.json'),
  ice: () => import('../world/kit-ice.json'),
  portals: () => import('../world/kit-portals.json'),
  foes: () => import('../world/kit-foes.json'),
  barrow: () => import('../world/kit-barrow.json'),
  lobby: () => import('../world/kit-lobby.json'),
  furrow: () => import('../world/kit-furrow.json'),
  stag: () => import('../world/kit-stag.json'),
  lake: () => import('../world/kit-lake.json'),
  class: () => import('../world/kit-class.json'),
  sledge: () => import('../world/kit-sledge.json'),
  pit: () => import('../world/kit-pit.json'),
  oath: () => import('../world/kit-oath.json'),
  bell: () => import('../world/kit-bell.json'),
  challenge: () => import('../world/kit-trip.json'), // the places along the first road where fights are rated (content's DERIVED_ROOMS)
  lengths: () => import('../world/kit-trip4.json'), // the fourth road's toll gate (content's DERIVED_ROOMS)
  wilds: () => import('../world/kit-wilds.json'),
  trip: () => import('../world/kit-trip.json'),
  trip2: () => import('../world/kit-trip2.json'),
  trip3: () => import('../world/kit-trip3.json'),
  trip4: () => import('../world/kit-trip4.json'),
  trip5: () => import('../world/kit-trip5.json'),
  trip6: () => import('../world/kit-trip6.json'),
  crossing: () => import('../world/kit-crossing.json'),
  infirmary: () => import('../world/kit-infirmary.json'),
  buildings: () => import('../world/kit-buildings.json'),
  opening: () => import('../world/kit-opening.json'),
  district: () => import('../world/kit-district.json'),
};

/**
 * The scene with only the pieces whose extent meets a box (?kitnear=x0,y0,x1,y1, sim u), for stills of one part of a
 * big room; the floors stay whole. Unchanged without a box.
 */
export function nearOnly(data: KitData, box: string | null): KitData {
  const b = (box ?? '').split(',').map(Number);
  if (b.length !== 4 || b.some((v) => !Number.isFinite(v))) return data;
  const ox = data.size[0] / 2, oy = data.size[1] / 2;
  const x0 = Math.min(b[0], b[2]) + ox, x1 = Math.max(b[0], b[2]) + ox, y0 = Math.min(b[1], b[3]) + oy, y1 = Math.max(b[1], b[3]) + oy;
  // (a piece is tested by its ends, padded by its length: a long piece anchored outside can still reach in)
  const instances = data.instances.filter((it) => {
    const pad = it.len ?? it.range?.length ?? 0;
    return Math.max(it.x, it.x2 ?? it.x) + pad >= x0 && Math.min(it.x, it.x2 ?? it.x) - pad <= x1 && Math.max(it.y, it.y2 ?? it.y) + pad >= y0 && Math.min(it.y, it.y2 ?? it.y) - pad <= y1;
  });
  return { ...data, instances };
}

/** A room's compiled scene: the build's own, or a dealt land's (lands.ts). */
const sceneData = (name: string): Promise<KitData> => (isLand(name) ? fetchLand(name).then((l) => l.kit as KitData) : SCENES[name]().then((m) => (m as { default: KitData }).default));
/** Is there a compiled scene for this room? */
export const hasScene = (room: string): boolean => isLand(room) || Object.prototype.hasOwnProperty.call(SCENES, room);
/** Start a scene's data on its way ahead of its load, which then finds it there. A failure is the load's to report. */
export function prefetchScene(name: string): void { if (hasScene(name)) sceneData(name).catch(() => undefined); }
/** The scene a room is drawn on, or undefined (it plays on the scene before). */
export const sceneOf = (room: string): string | undefined => (hasScene(room) ? room : undefined);

/** A piece that can hide a wizard: its box, and (when batched) how to show it on its own while fade.ts cuts it. */
/**
 * A building no taller than this (u, its box) keeps standing when a wizard is behind it: it takes the dithered hole round
 * the wizard like any piece, never its volumes' whole fade, so a low lodge or kiosk by a road can't vanish and leave its
 * gate, banner and lamp floating. Taller, it fades by its volumes (fade.ts). why: code/2026-12-16-open-road-gates
 */
export const LOW_BUILDING = 5;
/** hole: cut only by the dithered hole round a wizard, never by its volumes' fade (LOW_BUILDING). tree: goes down to its stump (TREE). */
export interface Occluder { obj: THREE.Object3D; box: THREE.Box3; cut?: (on: boolean) => void; hole?: boolean; tree?: boolean }

/** What a load tells its host: `asked` once its files are on their way, `floorsUp` with the floors as soon as they are made, early in the build. */
export interface LoadHooks { asked?: () => void; floorsUp?: (floors: THREE.Mesh[]) => void }

type Told = ReturnType<typeof loadTiming.mine>;

/** What a build step is about to do, told to the load's timing. */
const says = (told: Told) => (s: Step): void => { if (s.total) told.count(s.done ?? 0, s.total, s.unit ?? '', s.text); else told.detail(s.text ?? ''); };

export class KitScene {
  readonly root = new THREE.Group();
  data!: KitData;
  /** The scene never moves: its kit stays frozen only while no parent sets its matrix each frame (kit-batch.ts freeze). */
  constructor() { this.root.matrixAutoUpdate = false; }
  /** What a cursor or a body lands on: the floors (water too) and the flights. */
  readonly walkable: THREE.Object3D[] = [];
  /** Everything that might stand between the camera and a wizard, with its box. */
  readonly occluders: Occluder[] = [];
  /** The scene's lamps, for the night's light (View3D.setMood). */
  readonly lamps: Lamp[] = [];
  /** Pieces light passes under (trees), left out of the lamp bake's heights. */
  readonly canopies: THREE.Object3D[] = [];
  /** The battery's wells standing in it: view3d/battery.ts poses them. */
  readonly wells: BatteryWell[] = [];
  /** The batches drawing the static pieces (null with ?kitbatch=0). */
  batch: KitBatch | null = null;
  /** ms the load took, the page's time (performance.now) when it was done, and the bytes fetched by then (resource timings). */
  loadMs = 0;
  loadedAt = 0;
  loadBytes = 0;
  /** The scene built now ('' before the first load). */
  name = '';
  private heights = new Map<number, number>();
  /** The floors' baked heights (world/kit-bake.ts), or null (a compile without a bake: everything is raycast). */
  private floorGrid: ReturnType<typeof heightGrid> | null = null;
  /** The walkable pieces (flights, steps, the plaza's disc), with their boxes: raycast where the floor grid can't tell. */
  private walkPieces: { obj: THREE.Object3D; box: THREE.Box3; run?: FlightRun }[] = [];
  /** Every walkable object's box (walkable's order): hitGround raycasts only the ones its ray crosses. */
  private walkBoxes: THREE.Box3[] = [];
  private ray = new THREE.Raycaster();
  private hits: THREE.Intersection[] = [];
  /** each walkable object's meshes, a big one with its triangle index (hitGround), made the first time a ray reaches it */
  private walkParts = new Map<THREE.Object3D, Part[]>();
  private local = new THREE.Ray();
  private inv = new THREE.Matrix4();
  /** The art loads so far, in order (each loads only what the ones before didn't). */
  private art: Promise<void> = Promise.resolve();

  /**
   * Load a room's scene and build it in place of the one before. `art` false draws the kit's placeholders only (fast,
   * for checks). The art comes per scene, what it uses and no earlier scene did; ?kitall=1 loads every original at the
   * first load instead (dev server only: the build ships the scenes' art only), and ?kitbatch=0 leaves the pieces
   * unbatched, to compare. `on`: what the host does along the way.
   */
  async load(name: string, art = true, on?: LoadHooks): Promise<void> {
    // one load at a time, in the order asked: the build runs in slices (slices.ts) so the page keeps answering, and
    // its steps share module state (kit-render's scene state, the building maker, the stones). why: code/2026-12-21-sliced-scene-build
    const before = this.queue, told = loadTiming.mine();
    told.detail('waiting for the scene before it');
    let done!: () => void;
    this.queue = new Promise<void>((r) => { done = r; });
    try {
      await before;
      await this.loadNow(name, art, told, on);
    } finally { done(); }
  }

  /** The loads asked for, one after another (load). */
  private queue: Promise<void> = Promise.resolve();

  /**
   * False while a scene is being built and batched: the old one's pieces are gone and the new one's not ready, so
   * nothing is drawn of it (root hidden) and the view leaves what reads its pieces alone.
   */
  ready = true;

  /** The rise of the ground of the scene that is up: held as it was while the next one is worked out. */
  private lies = reliefAt;

  private async loadNow(name: string, art: boolean, told: Told, on?: LoadHooks): Promise<void> {
    const t0 = performance.now();
    if (!hasScene(name)) throw new Error(`no compiled scene ${name}`);
    const pieces = (kitJson as unknown as { pieces: Record<string, KitPiece> }).pieces;
    setKitPieces(pieces);
    told.detail('the scene\'s data');
    const stones = isLand(name) ? fetchLand(name).then((l) => loadStones(name, false, l.stones)) : loadStones(name);
    const land = isLand(name) ? await fetchLand(name) : null;
    const whole = await sceneData(name), data = nearOnly(whole, opt('kitnear'));
    if (art) {
      const all = optOn('kitall');
      this.art = this.art.then(() => { useKitArt(all ? null : { urls: KIT_URLS, ...kitArt(data === whole ? data : { ...data, instances: [...data.instances, ...whole.instances.filter((i) => i.p === 'dress.vein-well')] }, pieces) }); return Promise.all([loadKitArt(), (data.floors.some((f) => f.mat === 'water') && data.instances.some((i) => i.p === 'ground.rut')) || data.instances.some((i) => i.p === 'dress.sedge') ? loadRiverArt() : null]).then(() => undefined); });
    }
    const all = Promise.all([art ? this.art : Promise.resolve(), stones, useBuildings(data), loadSettled(name)]);
    all.catch(() => undefined);   // (awaited just below, where a failure is thrown)
    await nextTask();   // (in which the art is asked for)
    on?.asked?.();
    await all;
    // the old scene stays up while the new one builds; from the swap until it's batched, nothing of the kit is drawn
    // (unbatched, its first frames would compile and draw every piece on its own)
    told.enter('build', 'paths and the ground\'s map');
    if (this.lies === reliefAt) this.lies = holdRelief();   // (still held where the load before this one failed)
    setBald(land ? ((land.room as RoomDef).markers ?? []).flatMap((m) => (m.id === 'figure' ? [{ x: m.x + (land.room as RoomDef).w / 2, y: m.y + (land.room as RoomDef).h / 2, w: 15.4, h: 6.4 }] : [])) : []);   // (the crown in the chalk: chalk-figure.ts)
    setPloughed(land ? furrowLines(land.room as RoomDef) : []);
    const kit = await runSliced(buildKitSteps(data, on?.floorsUp, land ? () => currentOf(land.room as RoomDef) : undefined), says(told));
    await runSliced(layOnReliefSteps(kit, data.instances), says(told));
    told.detail('what blocks the view and what is walked on');
    tagKit(kit, data.instances);
    this.ready = false;
    this.root.visible = false;
    try {
      this.clear(); this.lies = reliefAt;
      this.name = name;
      this.data = data;
      this.root.add(tag(groundPlane(this.data), 'ground'), kit);
      this.index(kit);
      told.detail('the buildings\' surfaces');
      await buildingsDrawn(data);
      await this.batchUp(kit, told);
    } finally { this.root.visible = true; this.ready = true; }
    this.loadedAt = performance.now();
    this.loadMs = this.loadedAt - t0;
    this.loadBytes = performance.getEntriesByType('resource').reduce((a, e) => a + ((e as PerformanceResourceTiming).transferSize || (e as PerformanceResourceTiming).encodedBodySize || 0), 0);
  }

  /** The static pieces into batches (unless ?kitbatch=0). */
  private async batchUp(kit: THREE.Group, told: Told): Promise<void> {
    if (optOn('kitbatch')) {
      told.enter('batch', 'sorting the pieces');
      const b = (this.batch = await runSliced(batchKitSteps(kit), says(told)));
      this.root.add(b.group);
      for (const o of this.occluders) o.cut = (on) => b.cut(o.obj, on);
    }
  }

  /** Take the built scene down for good (load builds another). */
  dispose(): void { this.clear(); }

  /** Take the built scene down, disposing its own geometry (the fitted models' shared geometry is kept). */
  private clear(): void {
    this.batch?.dispose();
    this.batch = null;
    for (const o of [...this.root.children]) { this.root.remove(o); disposeKit(o); }
    this.walkable.length = 0; this.occluders.length = 0; this.lamps.length = 0; this.canopies.length = 0; this.wells.length = 0; this.heights.clear(); this.walkPieces.length = 0; this.walkBoxes.length = 0; this.walkParts.clear(); this.floorGrid = null;
  }

  private index(kit: THREE.Group): void {
    kit.updateMatrixWorld(true);
    this.floorGrid = this.data.bake ? heightGrid(this.data.bake.heights, yOf) : null;
    const halos: THREE.Sprite[] = [];
    for (const o of kit.children) {
      if (o.userData.floor) { this.walkable.push(o); continue; }
      // a run of steps drawn whole (world/kit-steps.ts): stood on like a flight, never in the way
      if (o.userData.walk) { this.walkable.push(o); this.walkPieces.push({ obj: o, box: new THREE.Box3().setFromObject(o) }); continue; }
      if (o.userData.noFade) continue;   // drawn flat on the ground over the whole scene (the glyph paths' one mesh), or the ground's own banks
      const inst = typeof o.userData.inst === 'number' ? this.data.instances[o.userData.inst] : undefined;
      if (inst && /^setpiece\.tree-/.test(inst.p)) this.canopies.push(o);
      if (o.userData.well) this.wells.push(o.userData.well as BatteryWell);
      if (inst && LAMP.test(inst.p) && o.visible) {
        // the light leaves from just over the piece, so its own post and cage never stand in its way
        const b = new THREE.Box3().setFromObject(o);
        const road = roadLamp(inst.src);
        if (road !== undefined && !b.isEmpty()) halos.push(roadHalo(road, (b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2));
        if (!b.isEmpty()) this.lamps.push({ x: (b.min.x + b.max.x) / 2, y: b.max.y + 0.25, z: (b.min.z + b.max.z) / 2, range: 15, self: Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2 + 0.25, color: LAMP_COLOR, power: 34, late: road !== undefined && road < INFIRMARY_LAMPS, ...(inst.p in LANTERN ? { glow: o.localToWorld(new THREE.Vector3(...LANTERN[inst.p as keyof typeof LANTERN])) } : {}) });
      }
      if (inst && WALKABLE_PIECE.test(inst.p)) {
        this.walkable.push(o);
        this.walkPieces.push({ obj: o, box: new THREE.Box3().setFromObject(o), run: inst.p === 'connector.flight' ? inst as FlightRun : undefined });
        continue;
      }
      if (inst?.p.startsWith('building.')) {
        // a building's landings (compile.py: low flat volumes on the ground, with their steps) are walked on; the
        // rest of it stands in the way like any tall piece
        const lands = landingsOf(this.data, inst.src);
        o.traverse((c) => { if (lands.has(c.userData.vol)) { this.walkable.push(c); this.walkPieces.push({ obj: c, box: new THREE.Box3().setFromObject(c) }); } });
      }
      // (a road lamp never fades: a thin post, and a faded copy of its glass would miss the well coming free)
      if (inst && (NEVER_FADE.test(inst.p) || roadLamp(inst.src) !== undefined)) continue;
      if (!o.visible) continue;
      const box = new THREE.Box3().setFromObject(o);
      if (box.isEmpty() || box.max.y - box.min.y < LOW) continue;
      this.occluders.push({ obj: o, box, hole: !!inst?.p.startsWith('building.') && box.max.y - box.min.y <= LOW_BUILDING, tree: inst ? TREE.test(inst.p) : !!o.userData.tree });
    }
    if (halos.length) kit.add(...halos);   // (after the walk above: a glow hides nobody; frozen with the pieces)
    for (const o of this.walkable) this.walkBoxes.push(new THREE.Box3().setFromObject(o));
  }

  /** The floor of a fight's own place (places.ts), which then stands here instead of the land: its height at a scene point. */
  over: ((x: number, z: number) => number) | null = null;

  /**
   * The ground's height (u) under scene point (x, z), rounded to 1/4 u: the highest floor or flight there; NaN off
   * everything. The floors come from the scene's bake; only the walkable pieces whose box covers the point are raycast
   * (cached), and a flight only on its paving, not on its side walls. Without a bake, everything walkable is raycast.
   */
  heightAt(x: number, z: number): number {
    if (this.over) return this.over(x, z);
    const at = this.levelAt(x, z), h = at + this.lies(x, z, at), bank = bankAt(x, z);   // (NaN stays NaN; a scene without a bake is never bent)
    return bank > h ? bank : h;
  }
  /** The same without the drawn ground's rise and fall: the height the sim's floors have. */
  levelAt(x: number, z: number): number {
    if (this.over) return this.over(x, z);
    const X = Math.round(x * 4) / 4, Z = Math.round(z * 4) / 4;
    const g = this.floorGrid, floor = g ? heightIn(g, X, Z) : NaN;
    let near: THREE.Object3D[] | null = null;
    if (g) {
      for (const p of this.walkPieces) if (X >= p.box.min.x && X <= p.box.max.x && Z >= p.box.min.z && Z <= p.box.max.z && (!p.run || onFlight(p.run, X, Z))) (near ??= []).push(p.obj);
      if (!near) return floor;
    }
    const k = Math.round(x * 4) * 8192 + Math.round(z * 4);
    let h = this.heights.get(k);
    if (h === undefined) {
      this.ray.set(new THREE.Vector3(X, 500, Z), new THREE.Vector3(0, -1, 0));
      const was = rayTag('height');
      try { h = (this.ray.intersectObjects(near ?? this.walkable, true)[0]?.point.y ?? NaN); h -= this.lies(X, Z, h); } finally { rayTag(was); }
      if (near && !(h >= floor)) h = floor;   // the floor over the piece there, or no piece under the ray
      if (this.heights.size > 200_000) this.heights.clear();
      this.heights.set(k, h);
    }
    return h;
  }

  /** Where a ray first meets the walkable ground, or null. */
  hitGround(ray: THREE.Ray): THREE.Vector3 | null {
    if (this.over) {
      // (as high as the floor is where it would meet one of that height, from a first guess: it is flat but for a step)
      const at = new THREE.Vector3();
      for (let k = 0, y = this.over(ray.origin.x, ray.origin.z); k < 3; k++) { if (!ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), at)) return null; y = this.over(at.x, at.z); }
      return at;
    }
    // only the pieces whose box the ray crosses, and in a big mesh only the triangles near it: a floor is one mesh over
    // the whole map, so testing all of it would cost more with every piece of ground added anywhere
    // why: code/2026-12-24-aim-ray-index
    this.ray.ray.copy(ray);
    const at = new THREE.Vector3();
    let best: THREE.Vector3 | null = null, far = Infinity;
    const met = (p: THREE.Vector3) => { const d = p.distanceTo(ray.origin); if (d < far) { far = d; best = p.clone(); } };
    for (let i = 0; i < this.walkable.length; i++) {
      if (!ray.intersectsBox(this.walkBoxes[i])) continue;
      const o = this.walkable[i];
      let parts = this.walkParts.get(o);
      if (!parts) this.walkParts.set(o, (parts = partsOf(o)));
      for (const { obj, idx } of parts) {
        if (!obj.layers.test(this.ray.layers)) continue;
        if (!idx) {
          this.hits.length = 0;
          obj.raycast(this.ray, this.hits);
          for (const h of this.hits) met(h.point);
          continue;
        }
        // in the mesh's own space, as Mesh.raycast tests it
        this.local.copy(ray).applyMatrix4(this.inv.copy(obj.matrixWorld).invert());
        if (idx.tri.nearest(this.local, Infinity, at)) met(at.applyMatrix4(obj.matrixWorld));
      }
    }
    return best;
  }
}
