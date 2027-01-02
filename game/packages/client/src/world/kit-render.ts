/**
 * Draws a compiled kit scene (tools/kit/compile.py) in three.js: floors, and every instance as its fitted Meshy model
 * where one exists (content/generated/meshy/kit/*.glb) or a plain placeholder of its exact size. Shared by the
 * greybox page (lab/kit3d.ts) and the map editor (editor/), so both draw the same pieces. Each piece's group carries
 * userData.inst (its index in compiled.instances) and each floor userData.floor, so a click can find its source.
 * Coordinates: three's x is the scene's x (u), z its y (u), y is height (u; metres * M).
 */
import { hasSlopes, setSlopes, type SlopesDoc } from './slopes';
import { tallTrunk } from './tall-trunk';
import { marksTake, PLANT_MODELS } from './marked-model';
import { optOn } from '../dev-options';
import { loadPainted } from './tex-ktx2';
import TEX_STATS from '../../../../content/generated/textures/ktx2-stats.json';
import { CLIFF, CLIFF_FOOT, CLIFF_MAP, cliffCopies, cliffDepthMap, cliffFront, cliffOut, cliffScale, cliffStops, cliffViews, rockAlong, type RockView } from './kit-cliff';
import { BEDS, packing, PACKED, type Stood, cliffMat, cragGeometry, cragWall, loadRocks, looseMat, setCountry, rockGeometry, rockMat, turfOver, WALL, WOOD_CLIFF } from './kit-rocks';
import { screeGeometry } from './kit-scree';
import { KERB, kerbs } from './kit-kerb';
import { turfStones } from './turf-stones';
import * as THREE from 'three';
import { modelLoader } from './gltf';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { inset, joinRuns, post as railPost, postPoints, railRun, simplify, spans, type RailPt, type RailSeg } from './kit-rail';
import { type FallLine, fallMesh, fallStones, setFalls } from './kit-fall';
import { trampleMesh, type TrampleRun } from './kit-trample';
import { pipeMesh, type PipeMats, type PipeRun } from './kit-pipe';
import { fenceMesh, type FenceArt, type FenceRun } from './kit-fence';
import { MASON, masonMats, masonStone, masonryRuns, type ClimbSpot, type Run, type RunDress, type WallEnd, type WallSeg } from './kit-masonry';
import { byFacing, COURSE, flightUpper, PAVE_TINT, roundSteps, type RoundSteps, STEP, stepPlan, stepRuns } from './kit-steps';
import { rampAt, rampHugs, rampOpen, type Hug } from './kit-ramp';
import { geometry } from './building/mesh';
import { gilt, glazing, leafless, trimStone as bTrimStone, wallStone as bWallStone } from './building/surface';
import type { Face, Pt, V3 } from './building/model';
import { glyphMaterial, glyphPick, glyphScene, stepGlyphs, type GlyphRun } from './kit-glyph';
import { waterMesh } from './kit-water';
import { archWall, bridgeWall, isBridge, wetSpans } from './kit-bridge';
import { still } from './relief-map';
import type { Current } from '@wizard-sim/sim';
import { easeShores, riverBanks, riverGravel, plantsOf, riverDress, riverMesh, riverSystem, setCurrent, shoresOf, waterPlants } from './kit-river';
import { ravine, ravineTiles, type Bank as RavineBank } from './kit-ravine';
import { shoreFromBake, type KitBake } from './kit-bake';
import { clearInlays, flowInlays, inlayInto, type InlaySpec } from './kit-inlay';
import { FOLIAGE_TIME, grow, groundShade, type Recipe } from './foliage';
import { oldWood, setWood } from './wood-ground';
import { woodTree } from './wood-trees';
import { wildPlants } from './wild-plants';
import { cliffIvy, endRubble, footPlants, openTurf, rimStones } from './cliff-dress';
import { buildingTufts, clearFeet, contactFilm, feetOf, groundPlan, type Foot } from './kit-contact';
import { rootOutlines } from './root-feet';
import { CUT_CHALK, CUT_DECL, CUT_PAINT, cutFace, type CutWork } from './kit-cut';
import { cliffLips, LIP, LIP_OVER, lipPlan } from './kit-lip';
import { hangLevels, hangPlan, rasterMax, rootPlan, rootZs } from './vine-hang';
import type { FootTuft } from './kit-steps';
import { boards, footings, logs } from './kit-planks';
import { bankMeshes, bankRuns, bankTufts, CHALK, chalkSteps, CROPS, outcrops, rampTufts, scarpBlocks, scarpMeshes, type BankRamp } from './kit-meadow-bank';
import { sourceOvergrowth, clearOvergrowth, overgrowthSlot, pathOvergrowth, stepOvergrowth, type OvergrowthSpec } from './overgrowth';
import { smokeMesh, type SmokeSpec } from './kit-smoke';
import { rockSteps } from './kit-rock-steps';
import { kerbRows, KERB_ROUND, KERB_W, type KerbSeg } from './kit-road';
import { STONE_MATS, STONE_PAINT, STONE_U, WORN, stoneDecl, stoneFrag, stoneKey } from './kit-stones';
import { STONE_STYLES } from './stone-styles';
import { ironLantern, sharedLightGeometry, roadLamp } from './kit-lights';
import { batteryTower, type TowerMats } from './battery-tower';
import { BatteryWell, sharedWellGeometry } from './battery-well';
import { waterWalls } from './kit-water-wall';
import { BANK_MAX, bankFringe, bankSide, bankStones } from './kit-bank';
import { millWheel, type WheelSpec } from './kit-wheel';
import { cofferBlocks, gateBlocks, stoneBlocks } from './old-gate';
import { bareScarps, inLandRock, landName, landOf, setLand, setLandRock } from './land-look';
import { type Home, bald, GROUND_CELL, buildGround, cliffScree, cloudedAs, type Scree, cloudify, groundFields, softNoise, footGrass, GROUND_U, GROUND_VER, groundGlsl, groundKey, marginGrass, setBasinJoints, setGroundArt, setLawnMean, setMasonryFeet, setStepFeet, setSoilArt, softLawnShadow, soilMaterial as groundSoilMaterial, soilSize } from './kit-ground';
import { advanceWeather, WIND_TIME } from './weather';
import { BAKED_ONLY, CACHE_GLSL, CACHE_U, splitBaked } from './ground-cache';
import { tag } from '../census';
import { runAll, type Step } from '../slices';
import { loadTiming } from '../load-timing';
import { programKey } from './program-key';
export { setupStage } from './stage-lights';

export type Inst = { p: string; /** a ramp of the open ground, with grassy banks for sides and nothing built on them (a track in the wilds) */ bare?: true; /** degrees tipped toward its front (dress pieces) */ roll?: number; /** a building placed as a range piece: its length, storeys and roof (world/building/range.ts) */ range?: { length?: number; storeys?: number; roof?: 'flat' | 'hip' | 'gable' | 'shed' }; /** a building's look (tools/kit/looks), over its file's own */ look?: string; style?: string; mat?: string; inset?: number; x: number; y: number; x2?: number; y2?: number; h: number; low?: number; rot: number; len?: number; v?: string; dx?: number; dy?: number; n?: number; src?: string; e?: [number, number]; o?: string; ox?: number; oy?: number;
  /** a fall's lip (fall.curtain): its line in u, the lower water on the right */
  pts?: number[][];
  /** a cliff.face over a ravine's water: its rock leans out (kit-ravine.ts) */ ravine?: number;
  /** a cliff.face over a narrow gully: dark toward its foot (GULLY) */ gully?: number;
  /** a cliff.face over a quarry's ground: cut by people (kit-cut.ts) */ cut?: CutWork;
  /** per instance (scatters, dressing): size, a colour multiplied in, metres above h, and the parts chosen per slot */
  scale?: number; tint?: string; up?: number; parts?: Record<string, string>;
  /** drawn by the game itself, which moves it (harbor-rock.ts) or changes it (story-things.ts) */ live?: boolean;
  /** a worn path's width (u); or its width at each point (ws), and whether each end opens into a trampled apron */
  w?: number; ws?: number[]; apron?: [boolean, boolean] };
export type Floor = { t: string; id?: string; h: number; mat: string; polys: number[][][][] };
/** `bake`: what tools/kit/bake.py baked into a compiled file (kit-bake.ts); none in the map editor's live compiles. */
export type KitData = { G: number; /** its shelves' true height (slopes.ts) */ slopes?: SlopesDoc; /** the kind of land (land-look.ts) */ land?: string; /** where its ground is highest (u) */ landTop?: [number, number]; /** what burns there, so that no snow lies and no flowers grow round it (u) */ landMelt?: [number, number]; size: [number, number]; floors: Floor[]; instances: Inst[]; portals?: { design: string; x: number; y: number }[]; friezes?: { design: string; x: number; y: number }[]; bake?: KitBake };

export const M = 1 / 0.6;                         // u per metre
export const yOf = (m: number) => m * M;

// greybox materials: one tone per role, so a join reads by shape, not by texture
const mat = (c: number, r = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
const MAT = {
  paving: mat(0xc9c3b8), plaza: mat(0xbdb6aa), road: mat(0x8c8780), lawn: mat(0x8fa877), roof: mat(0x6d7489),
  wall: mat(0xd8d2c6), face: mat(0xb7aea0), coping: mat(0xe6e0d4), stone: mat(0xd2cabd), dark: mat(0x2d2a2c),
  wood: mat(0x8a6a4c), leaf: mat(0x6f8f55), metal: mat(0x3b3d42, 0.5), kerb: mat(0xd9d4ca),
} as const;
export const FLOOR: Record<string, THREE.Material> = { paving: MAT.paving, plaza: MAT.plaza, road: MAT.road, lawn: MAT.lawn, roof: MAT.roof, rock: mat(0x7d7468),
  deck: mat(0x9a7a58), water: mat(0x4f7f9c, 0.25),   // deck: timber (a quay, a bridge); water: the sea, a stream
  woods: mat(0x5f6e45), dirt: mat(0x8a7356), earth: mat(0x7d6450), sand: mat(0xd6c49a) };   // the forest floor, a packed earth path, a trodden yard, a beach
// props and set pieces have their own stone, so a decal on the ground never paints them
const PROP = { stone: mat(0xd2cabd), coping: mat(0xe6e0d4) };
// wrought iron and its gilt (a banner's pole and finial), as the made lamps' (lamp-post-iron, lantern-gold)
const IRON = new THREE.MeshStandardMaterial({ color: 0x2f2a27, roughness: 0.45, metalness: 0.6 });
const GILT = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.35, metalness: 0.85 });

// ---- a decal (kit.json class "decal": a picture on a footprint, placed like a set piece): projected straight down onto
// the ground under it, floors, steps, kerbs, walls' faces and copings, so it drapes over steps; clipped to its shape.
// One decal at a time (the plaza's disc). Its uniforms are shared by every receiving material, so setting them is enough.
const DECAL = {
  dcOn: { value: 0 }, dcTex: { value: null as THREE.Texture | null }, dcC: { value: new THREE.Vector2() },
  dcH: { value: new THREE.Vector2(1, 1) }, dcRot: { value: 0 }, dcRound: { value: 1 }, dcY: { value: new THREE.Vector2(-1e9, 1e9) },
};
/** Let a material take the decal (after any shader change it already makes). */
function decalable<T extends THREE.Material>(m: T): T {
  const prev = m.onBeforeCompile, key = programKey(m);
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    Object.assign(sh.uniforms, DECAL);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDcPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDcPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDcPos;\nuniform float dcOn, dcRot, dcRound;\nuniform vec2 dcC, dcH, dcY;\nuniform sampler2D dcTex;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (dcOn > 0.5 && vDcPos.y >= dcY.x && vDcPos.y <= dcY.y) {   // only within its height band: never up a tall wall in its footprint
          vec2 dd = vDcPos.xz - dcC; float cr = cos(dcRot), sr = sin(dcRot);
          vec2 q = vec2(cr * dd.x + sr * dd.y, -sr * dd.x + cr * dd.y) / dcH;      // -1..1 across the footprint
          if (dcRound > 0.5 ? dot(q, q) <= 1.0 : max(abs(q.x), abs(q.y)) <= 1.0) {
            vec4 dc = texture2D(dcTex, vec2(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5));       // the picture's top is north
            diffuseColor.rgb = mix(diffuseColor.rgb, dc.rgb, dc.a);
          }
        }`);
  };
  m.customProgramCacheKey = () => `${key()}|dc`;
  return m;
}
for (const m of [MAT.face, MAT.coping, MAT.stone, MAT.kerb, ...Object.values(FLOOR)]) decalable(m);
const decalUrls = import.meta.glob<string>('../../../../content/generated/textures/**/*.png', { eager: true, query: '?url', import: 'default' });
const decalTex: Record<string, Promise<THREE.Texture | null>> = {};
/** A decal's picture: kit.json's texture path (under content/generated/), or until it is made, textures/src/tex-<name>.png. */
function loadDecal(path: string): Promise<THREE.Texture | null> {
  return (decalTex[path] ??= (async () => {
    const alt = path.replace(/^textures\/([^/]+)$/, 'textures/src/tex-$1');
    const url = urlOf(path, decalUrls) ?? urlOf(alt, decalUrls);
    if (!url) return null;
    const t = await new THREE.TextureLoader().loadAsync(url).catch(() => null);
    if (t) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; }
    return t;
  })());
}
/** Put the scene's decal (or none) on the ground: every receiving material shows it at once. */
function setDecal(it: Inst | undefined) {
  const k = it && KIT_PIECES[it.p] as KitPiece & { texture?: string; reach?: number };
  if (!it || !k?.texture) { DECAL.dcOn.value = 0; return; }
  const [w, d] = (k.footprint ?? [10, 10]).map((v) => v * (it.scale ?? 1));
  DECAL.dcC.value.set(it.x, it.y); DECAL.dcH.value.set(w / 2, d / 2); DECAL.dcRound.value = k.shape === 'round' ? 1 : 0;
  DECAL.dcRot.value = it.rot - Math.PI / 2;   // its front (S by default) is the picture's bottom
  // from its floor up to reach (m; kit.json, default 0.5): steps within it take the picture, a tall wall in its footprint doesn't
  DECAL.dcY.value.set(yOf(it.h) - 0.05, yOf(it.h + (k.reach ?? 0.5)) + 0.05);
  loadDecal(k.texture).then((t) => { if (t) { DECAL.dcTex.value = t; DECAL.dcOn.value = 1; } });
}
export const isDecal = (p: string) => KIT_PIECES[p]?.class === 'decal';

/** The kit's pieces as tools/kit/kit.json describes them (the map editor fetches it): set pieces need their size. */
export type KitPiece = { class?: string; shape?: string; footprint?: [number, number]; height?: number; note?: string; stack?: string[]; parts?: Record<string, string[]>;
  /** a plant grown in code (world/foliage.ts), with `box` [w, d, h] m for a stone trough or pot under it, or `soil` [w, d] m of bare earth (a field) */
  grow?: Recipe & { box?: [number, number, number]; soil?: [number, number] };
  /** a made tree's shade: a soft dark patch this many m across on the ground under it (darker grass under trees) */
  shade?: number;
  /** u: how far the crown reaches, of a tree whose crown stands above the picture and isn't drawn: its shade falls all the same. */
  crown?: number;
  /** vines grown in code round its made structure (world/overgrowth.ts: the infirmary's well), cut back at run time by setOvergrowth */
  overgrowth?: OvergrowthSpec;
  /** smoke from its flue (world/kit-smoke.ts: the battery's stack) */
  smoke?: SmokeSpec;
  /** its roots go down into the ground: earth, leaves and moss lie along them (world/root-feet.json), and paving breaks up round them */
  rooted?: boolean;
  /** false: no grime is laid round its foot (standsOnFloor): it stands in the sea, or its foot is broken rock that an outline round it would miss */
  grime?: boolean;
  /** it stands clear of the ground on wheels or legs, or its top is wide over a thin post (a signpost, a lantern on its arm): its cast shadow is all the shade under it (view3d.ts setMood leaves it out of the contact shade, which would lay its whole outline there with a hard edge) */
  raised?: boolean;
  /** An animal that walks about where it is set, by its model (view3d/animals.ts draws it, not the kit). */
  animal?: string;
  /** That animal is smoke from dusk to sunrise. */
  cursed?: boolean;
  /** a mill's water wheel, made in code (world/kit-wheel.ts) */
  wheel?: WheelSpec };
const KIT_PIECES: Record<string, KitPiece> = {};
export function setKitPieces(p: Record<string, KitPiece>) { Object.assign(KIT_PIECES, p); }
export const kitPiece = (p: string): KitPiece | undefined => KIT_PIECES[p];

// ---- made models: a fitted model (tools/kit/fit.py) replaces its placeholder wherever one exists ----
const artUrls = import.meta.glob<string>('../../../../content/generated/meshy/kit/*.glb', { eager: true, query: '?url', import: 'default' });
let ART: Record<string, THREE.Object3D> = {};
/**
 * Art handed in by a page that chooses what to load (the 3D game, view3d/kit-assets.ts): `urls` by path under
 * content/generated/ ('meshy/kit/pier.glb', 'textures/ashlar.png'), and the models and tiling textures loadKitArt loads
 * (by name), so a scene loads only what it uses; a later call adds to what earlier ones loaded. Unset (the editor, the
 * labs): every original, as before.
 */
let GIVEN: { urls: Record<string, string>; models: string[]; textures: string[] } | null = null;
/** Hand in what loadKitArt should load (see GIVEN), before calling it; null goes back to every original. */
export function useKitArt(given: typeof GIVEN) { GIVEN = given; }
/** A URL by its path under content/generated/: from what was given, or (nothing given) the original from `globbed`. */
const urlOf = (path: string, globbed: Record<string, string>) => (GIVEN ? GIVEN.urls[path] : globbed[`../../../../content/generated/${path}`]);
/**
 * A made model's material repainted in the walls' dressed stone (the academy's warm building stone): its picture
 * redrawn with each pixel's light and shade kept, its hue taken out and the trim's put in; gilt (yellow: green over
 * 0.68 of red, blue under 0.45) and painted colour (enamel, a banner's cloth: strongly saturated) left as they were;
 * the repainted stone also made matt (no metal) in its metal/rough picture, if it has one.
 */
function inTrimStone(src: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const m = src.clone(), img = src.map?.image as CanvasImageSource & { width: number; height: number } | undefined;
  if (!img?.width || typeof document === 'undefined') return m;
  const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  if (!cx) return m;
  cx.drawImage(img, 0, 0);
  const px = cx.getImageData(0, 0, cv.width, cv.height), d = px.data;
  // its metal/rough picture (same UVs) at the colour picture's size: the stone made matt where it is repainted, since
  // a made model's stone marked metal shows the sky's blue whatever its colour (the round banner column read grey-blue)
  const mrImg = src.metalnessMap?.image as CanvasImageSource & { width: number; height: number } | undefined;
  let mr: ImageData | null = null;
  if (mrImg?.width) {
    const mv = document.createElement('canvas'); mv.width = cv.width; mv.height = cv.height;
    const mx = mv.getContext('2d', { willReadFrequently: true });
    if (mx) { mx.drawImage(mrImg, 0, 0, cv.width, cv.height); mr = mx.getImageData(0, 0, cv.width, cv.height); }
  }
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2], lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (b < r * 0.45 && g > r * 0.68) continue;   // gilt
    const hi = Math.max(r, g, b);
    if (hi > 70 && (hi - Math.min(r, g, b)) / hi > 0.5) continue;   // painted colour (a banner's blue, enamel)
    if (mr) { mr.data[i + 1] = 215; mr.data[i + 2] = 0; }   // stone: rough, no metal
    // its own light and shade kept (a touch deeper in the crevices, so balusters read round), and the walls' warm
    // building stone's hue put in, so it reads as that stone, not grey (decisions/code/2026-12-16-steps-as-runs.md)
    const L = (22 + lum * 0.95) * (0.85 + 0.15 * Math.min(1, lum / 120));
    d[i] = Math.min(255, L * 1.1); d[i + 1] = Math.min(255, L * 0.86); d[i + 2] = Math.min(255, L * 0.6);
  }
  cx.putImageData(px, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = src.map!.colorSpace; t.flipY = src.map!.flipY; t.wrapS = src.map!.wrapS; t.wrapT = src.map!.wrapT; t.anisotropy = 8;
  m.map = t;
  if (mr) {
    const mv = document.createElement('canvas'); mv.width = cv.width; mv.height = cv.height;
    mv.getContext('2d')!.putImageData(mr, 0, 0);
    const mt = new THREE.CanvasTexture(mv), o = src.metalnessMap!;
    mt.colorSpace = o.colorSpace; mt.flipY = o.flipY; mt.wrapS = o.wrapS; mt.wrapT = o.wrapT;
    m.metalnessMap = mt; if (src.roughnessMap === o) m.roughnessMap = mt;
  }
  return m;
}
/**
 * Made models standing on a thin ground slab of their own, by how high (u over the model's lowest point) the slab
 * reaches: as model_base.py SKIP, where the laid paving's edge leaves it out. The great hall's runs on under its
 * archway, a flat untextured floor over the road's paving, which showed where the passage opens.
 */
const GROUND_SLAB: Record<string, number> = { 'great-hall': 0.15 };
/** Takes out of a model every triangle lying wholly within `skip` u of its lowest point: its ground slab. */
export function dropGroundSlab(root: THREE.Object3D, skip: number) {
  root.updateMatrixWorld(true);
  const y0 = new THREE.Box3().setFromObject(root).min.y, v = new THREE.Vector3();
  root.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    const geo = m.geometry, pos = geo.getAttribute('position'), idx = geo.getIndex();
    const tri = idx ? Array.from(idx.array) : Array.from({ length: pos.count }, (_, i) => i);
    const up = (i: number) => v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).y > y0 + skip;
    const keep: number[] = [];
    for (let t = 0; t + 2 < tri.length; t += 3) if (up(tri[t]) || up(tri[t + 1]) || up(tri[t + 2])) keep.push(tri[t], tri[t + 1], tri[t + 2]);
    if (keep.length === tri.length) return;
    const g2 = geo.clone(); g2.setIndex(keep); m.geometry = g2;
  });
}
/**
 * The made models repainted in the walls' dressed stone (inTrimStone) wherever they stand, in every room: the
 * balustrade and its piers on the walls' cornice (kit-masonry.ts; their pink sandstone), and the court's free-standing
 * piers, the round banner column and the square gate pier, and the battery's defence towers' pedestals (their pink and
 * brown checker stone; the gilt and blue enamel stay). why: code/2026-12-16-steps-as-runs, code/2026-12-16-old-models-retint
 */
const TRIM_STONE = ['pier-round', 'gate-pier', 'defence-tower'];
/** The cliff relief (the painted cliff tile on sides, the run's ledges) is on; ?relief=0 turns it off, for before/after stills. */
const RELIEF_ON = typeof location === 'undefined' || new URLSearchParams(location.search).get('relief') !== '0';
/**
 * The cliff run's ledges, by the facet's world facing: a top (up past `top`) is lit warmer; an undercut (facing down)
 * is cooler and darker (moss patches here read as smears at game camera, lead 2026-12-17, so the run keeps its own). Same mesh, its own program: no mesh, node or draw call. why: code/2026-12-17-cliff-side-relief
 */
export const CLIFF_LEDGE = { top: [0.35, 0.7], warm: [1.2, 1.07, 0.84], under: [0.8, 0.82, 0.96] };
function cliffLedges(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const L = CLIFF_LEDGE, v = (a: number[]) => `vec3(${a.map((x) => x.toFixed(3)).join(', ')})`;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vClNrm;')
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvClNrm = inverseTransformDirection(transformedNormal, viewMatrix);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vClNrm;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  {
    vec3 clN = normalize(vClNrm);
    float clTop = smoothstep(${L.top[0].toFixed(2)}, ${L.top[1].toFixed(2)}, clN.y), clUnder = smoothstep(0.2, 0.6, -clN.y);
    diffuseColor.rgb *= mix(vec3(1.0), ${v(L.warm)}, clTop) * mix(vec3(1.0), ${v(L.under)}, clUnder);
  }`);
  };
  m.customProgramCacheKey = () => `cliff-ledges${JSON.stringify(CLIFF_LEDGE)}`;
  m.userData.drawLate = true;   // lawns and roads hide much of it (kit-batch.ts)
  return m;
}
/**
 * A narrow gully (a cliff.face with `gully`): seen from above only its far face shows, and lit down to the frame's cut
 * it reads as a low wall. So its rock goes dark with depth: where (share of the drop, from its top) the shade starts
 * and is full, and what the rock is multiplied by there. why: code/2026-12-23-gully-goes-dark
 */
export const GULLY = { from: 0, to: 0.3, tone: [0.035, 0.035, 0.07] };
/** GULLY's shade on a material, for a drop from y1 to y0 (three's y). */
function gullyShade(m: THREE.MeshStandardMaterial, y1: number, y0: number): THREE.MeshStandardMaterial {
  const prev = m.onBeforeCompile, key = programKey(m), at = (t: number) => (y1 + (y0 - y1) * t).toFixed(3);
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vGullyY;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec4 gu = vec4(position, 1.0);
  #ifdef USE_BATCHING
  gu = batchingMatrix * gu;
  #endif
  #ifdef USE_INSTANCING
  gu = instanceMatrix * gu;
  #endif
  vGullyY = (modelMatrix * gu).y; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGullyY;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  diffuseColor.rgb *= mix(vec3(${GULLY.tone.join(', ')}), vec3(1.0), smoothstep(${at(GULLY.to)}, ${at(GULLY.from)}, vGullyY));`);
  };
  m.customProgramCacheKey = () => key() + `gully${JSON.stringify(GULLY)}${at(0)},${at(1)}`;
  return m;
}
const gullyMats = new Map<string, THREE.MeshStandardMaterial>();
/** A material's own copy for a gully between these heights (made once each). */
function inGully(m: THREE.MeshStandardMaterial, y1: number, y0: number): THREE.MeshStandardMaterial {
  const k = `${m.uuid},${y1},${y0}`, had = gullyMats.get(k);
  if (had) return had;
  const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey;
  cloudedAs(m, c);   // (in a second room the original already has the clouds)
  gullyMats.set(k, gullyShade(c, y1, y0));
  return c;
}
/** Load the fitted models once (skip it for pure greybox). */
export async function loadKitArt(): Promise<void> {
  // (side by side, not the textures after the models; the greys last: one with no file of its own is made from its original)
  came = coming = 0;
  await Promise.all([loadModels(), loadTextures().then(loadGreys)]);
  onSheet();
  await Promise.all([loadRocks('pass', RAW.rocks), loadRocks('chalk', RAW['rocks-chalk']), loadRocks('river', RAW['rocks-river']), loadRocks('wood', RAW['rocks-wood'])]).catch((err) => console.warn('no painted rocks', err));   // (the steps are drawn bare without them)
}
/** The finds' one material, one for what stands in the yards and one for each story that brings its own (tools/kit/fit_taken.py): the small things of the wilds have their colours together on a sheet, so all on it share one. why: code/2026-12-27-finds-on-one-sheet */
const sheetMats: Record<string, THREE.MeshStandardMaterial> = {};
/** The pages of the necromancer's book shine: on the taken's sheet they alone are a pale green with blue in it. */
function pagesShine(m: THREE.MeshStandardMaterial): void {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float page = smoothstep(0.005, 0.04, diffuseColor.b - diffuseColor.r) * smoothstep(0.03, 0.09, diffuseColor.g - diffuseColor.r);
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.22, 0.85, 0.55), page); totalEmissiveRadiance += vec3(0.04, 1.0, 0.5) * page * diffuseColor.g;`);
  };
  m.customProgramCacheKey = () => 'taken-pages';
}
function onSheet() {
  for (const name of ['finds', 'yards', 'taken', 'war', 'class', 'lake']) {
    if (!RAW[name]) continue;
    let mat = sheetMats[name];
    if (!mat) { mat = sheetMats[name] = new THREE.MeshStandardMaterial({ name, map: RAW[name], roughness: 0.9, metalness: 0 }); if (name === 'taken') pagesShine(mat); }   // (once: the light's own changes are laid over it)
    for (const a of Object.values(ART)) a.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).name === name) m.material = mat; });
  }
}
/**
 * A low cliff face is the same rock run scaled down, so its 30,000 triangles stand far closer together than anybody sees:
 * under `under` of the model's own size, or no longer than `short` u from end to end, it is laid from a copy with `share` of them. why: code/2026-12-23-light-rock-for-low-faces
 */
const LOW_RUN = { under: 1, short: 16, share: 0.35, error: 0.02 };
async function lightRun(run: THREE.Object3D): Promise<THREE.Object3D> {
  const { MeshoptSimplifier: S } = await import('meshoptimizer/simplifier');
  await S.ready;
  const light = run.clone();
  light.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh || !m.geometry.index) return;
    const g = m.geometry, p = g.attributes.position, uv = g.attributes.uv, nm = g.attributes.normal, at = new Float32Array(p.count * 3), skin = new Float32Array(p.count * 5), idx = Uint32Array.from(g.index!.array);
    for (let i = 0; i < p.count; i++) { at.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3); skin.set([uv.getX(i), uv.getY(i), nm.getX(i), nm.getY(i), nm.getZ(i)], i * 5); }
    // (the paint's seams are kept, and where it lies on the rock counts as much as the shape: without that it smears)
    const [few] = S.simplifyWithAttributes(idx, at, 3, skin, 5, [1, 1, 0.3, 0.3, 0.3], null, Math.floor((idx.length * LOW_RUN.share) / 3) * 3, LOW_RUN.error);
    // only the corners it still uses
    const to = new Map<number, number>(), index = few.map((v) => { let n = to.get(v); if (n === undefined) to.set(v, (n = to.size)); return n; }), out = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes)) {
      const b = new Float32Array(to.size * a.itemSize);
      for (const [v, n] of to) for (let k = 0; k < a.itemSize; k++) b[n * a.itemSize + k] = a.getComponent(v, k);
      out.setAttribute(name, new THREE.BufferAttribute(b, a.itemSize));
    }
    m.geometry = out.setIndex(new THREE.BufferAttribute(index, 1));
  });
  return light;
}
/** The art files in so far, and asked for, in this load: for the loading screen. */
let came = 0, coming = 0;
const cameIn = (what: string) => loadTiming.count(++came, coming, 'models and textures', `got ${what}`);
async function loadModels(): Promise<void> {
  const out: Record<string, THREE.Object3D> = {};
  const models = GIVEN ? GIVEN.models.flatMap((n) => (!ART[n] && GIVEN!.urls[`meshy/kit/${n}.glb`] ? [[`${n}.glb`, GIVEN!.urls[`meshy/kit/${n}.glb`]]] : [])) : Object.entries(artUrls);
  coming += models.length;
  await Promise.all(models.map(([p, url]) => modelLoader().loadAsync(url).then((g) => {
    g.scene.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.castShadow = c.receiveShadow = true; });
    out[p.split('/').pop()!.replace('.glb', '')] = g.scene;
    cameIn(p.split('/').pop()!);
  })));
  for (const [n, skip] of Object.entries(GROUND_SLAB)) if (out[n]) dropGroundSlab(out[n], skip);
  ART = GIVEN ? { ...ART, ...out } : out;
  // the made ground pieces take a decal too (their materials are theirs alone)
  for (const n of ['retain-top', 'retain-course', 'tread', 'kerb', 'corner']) out[n]?.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.material = decalable((m.material as THREE.Material).clone()); });
  // made models in the academy's dressed stone, wherever they stand (TRIM_STONE)
  for (const n of TRIM_STONE) out[n]?.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.material = inTrimStone(m.material as THREE.MeshStandardMaterial); });
  for (const n of ['tree-old', 'tree-old-split', 'tree-tall']) out[n]?.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.material = tallTrunk(marksTake((m.material as THREE.Material).clone(), true)); });
  for (const [n, stands] of Object.entries(PLANT_MODELS)) out[n]?.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.material = marksTake((m.material as THREE.Material).clone(), stands); });
  // the cliff run's ledges: warm lit tops, cool undercuts (CLIFF_LEDGE)
  if (RELIEF_ON) out['cliff-run']?.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.material = inLandRock(cliffLedges((m.material as THREE.MeshStandardMaterial).clone())); });
  for (const n of ['stone-sitter', 'chalk-boulder', 'chalk-boulder-low']) out[n]?.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.material = inLandRock((m.material as THREE.MeshStandardMaterial).clone(), false, false, true); });
  // (without it every face is laid from the full rock: slower to draw, but the room still loads)
  if (out['cliff-run']) await lightRun(out['cliff-run']).then((run) => { ART['cliff-run-light'] = run; }, (err) => console.warn('no lighter cliff rock', err));
}

// ---- tiling textures (content/generated/textures/<name>.png, seamless): floors by their mat, and the plain stone of
// retaining walls (ashlar), kerbs and copings (kerb) and treads (tread), mapped in world space from all three axes, so a
// texture runs on across pieces with no seam. Without a texture, a part draws as before (a flat tone or its made model).
const texUrls = import.meta.glob<string>('../../../../content/generated/textures/*.png', { eager: true, query: '?url', import: 'default' });
/** The compressed twins of some of those (scripts/textures-ktx2.mjs, content/generated/textures/ktx2.json); the PNG is the fallback. */
const ktx2Urls = import.meta.glob<string>('../../../../content/generated/textures/*.ktx2', { eager: true, query: '?url', import: 'default' });
const texTiles = import.meta.glob<Record<string, number>>('../../../../content/generated/textures/tiles.json', { eager: true, import: 'default' });
/** Textures that dress walls, steps and props, not floors. */
const NOT_FLOOR = /^(cliff-rock|ashlar|smooth-stone|tread|kerb|plaza-disc|magic-flow|tiles|vine-.*|banner-.*|brass|pipe-.*|glyph-.*|foliage-.*|bank-earth|deck-weathered|land-.*|finds|yards|taken|war|rocks|rocks-.*|river-gravel|gravel-.*|bridge-side|country-paving|bank-chalk|wild-plants)$/;
/**
 * The floor materials a level can have, for the editor: the flat tones, and every texture (in the textures folder or
 * in tiles.json) that isn't for walls, steps or props, so a new texture shows up as a floor on its own.
 */
export function floorMats(): string[] {
  const named = [...Object.keys(texUrls).map((p) => p.split('/').pop()!.replace('.png', '')), ...Object.keys(Object.values(texTiles)[0] ?? {})];
  return [...new Set([...Object.keys(FLOOR), ...named.filter((n) => !NOT_FLOOR.test(n))])].sort();
}
/** u per tile, by texture: tiles.json beside the textures overrides these. */
// (as tools/kit/textures.py makes them, TILE_U: paving 4, plaza 6, road 3, lawn 4)
const TILE: Record<string, number> = { paving: 4, plaza: 6, road: 9, lawn: 4, rock: 6, deck: 3, ashlar: 3, 'smooth-stone': 2, tread: 2, kerb: 2,
  water: 8, woods: 4, dirt: 3, sand: 4, ...(Object.values(texTiles)[0] ?? {}) };
/** Textures that drift on floors (tiles a second): water flows slowly. */
const FLOW: Record<string, [number, number]> = { water: [0.012, 0.007] };
/** Switches for trying things out (kit3d's URL): `kerb` draws kerbs as blocks (kit-road.ts), kerbW u wide, their corners kerbRound round. */
export const KIT_OPTS = { kerb: true, kerbW: KERB_W, kerbRound: KERB_ROUND };
export const TP_TIME = { value: 0 };   // shared by every flowing texture; spinKit advances it each frame
/**
 * Floors that vary over a long distance, so a tile's repeat doesn't show as a grid: the tile's own colour, read again
 * blurred at about a seventh of its scale and turned, lightens and darkens the ground in broad soft patches that never
 * line up with the tiles (how strongly: 0 none, 1 as far as the tile itself varies, more exaggerates it).
 */
const MACRO: Record<string, number> = { road: 2.2 };
/** A tone multiplied into a floor's texture (the road's painting came out pinker than the court's warm brown). */
const TONE: Record<string, number> = { road: 0xf4d9b0 };
/** Floors that drift in colour over the ground (kit-ground.ts lawnVary): the meadow. */
const VARY = new Set(['meadow']);
/**
 * Floors shaded as natural bare ground (kit-ground.ts): sand with its waterline and cliff foot, and `earth` (the painted
 * trodden-earth tile) with relief. Not `dirt`: the courtyard's gorge path keeps its look. `arena` (a fight ground) is
 * drawn from the sand's tile by its own recipe (kit-ground.ts groundArena), set up once the sand is loaded; `basin` (a dry
 * basin's floor) from the paving's tile with its stains, moss and mud (groundBasin).
 */
const NATURAL: Record<string, Nature> = { sand: 'sand', earth: 'earth' };
const JOINT = mat(0x6a584a);   // a kerb piece under its blocks (a click target only)
const TEX: Record<string, THREE.MeshStandardMaterial> = {}, RAW: Record<string, THREE.Texture> = {};
/** One of the kit's painted sheets, once it is in. The kit keeps it. */
export const kitSheet = (name: string): THREE.Texture | null => RAW[name] ?? null;
async function loadTextures() {
  const texs = GIVEN ? GIVEN.textures.flatMap((n) => (!TEX[n] && GIVEN!.urls[`textures/${n}.png`] ? [[`${n}.png`, GIVEN!.urls[`textures/${n}.png`]]] : [])) : Object.entries(texUrls).filter(([p]) => !p.endsWith('/wild-plants.png'));   // (wild-plants.ts loads its own)
  coming += texs.length;
  await Promise.all(texs.map(([p, url]) => {
    const name = p.split('/').pop()!.replace('.png', ''), packed = !optOn('ktx2') ? undefined : GIVEN ? GIVEN.urls[`textures/${name}.ktx2`] : ktx2Urls[`../../../../content/generated/textures/${name}.ktx2`];
    // (a .ktx2 that won't load, say no transcoder, falls back to the PNG)
    return (packed ? loadPainted(name, packed).catch(() => loadPainted(name, url)) : loadPainted(name, url)).then((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      TEX[name] = triplanar(t, TILE[name] ?? 4, FLOW[name], true, MACRO[name] ?? 0, STONE_MATS.indexOf(name), VARY.has(name), NATURAL[name]); RAW[name] = t;
      if (TONE[name]) TEX[name].color.setHex(TONE[name]);
    }).catch(() => undefined).then(() => cameIn(name));
  }));
  // a style of old paving (stone-styles.ts) draws its gaps with a tile the kit has, under its own stones
  for (const [m, S] of Object.entries(STONE_STYLES)) if (!TEX[m] && RAW[S.ground]) TEX[m] = triplanar(RAW[S.ground], TILE[S.ground] ?? 3, undefined, true, 0, STONE_MATS.indexOf(m));
  // a fight ground: the sand's tile, its own recipe (kit-ground.ts groundArena; why: code/2026-12-17-fight-grounds)
  if (RAW.sand && !TEX.arena) TEX.arena = triplanar(RAW.sand, TILE.sand ?? 4, undefined, true, 0, -1, false, 'arena');
  // the lighthouse's rock: the rock's tile, dark where the waves run over it, pale where they don't reach (stand-ins for its real look)
  if (RAW.rock) for (const [m, c] of [['skerry', 0x8496a8], ['skerry-dry', 0xd9e6e0]] as const) if (!TEX[m]) { TEX[m] = triplanar(RAW.rock, TILE.rock ?? 6, undefined, true); TEX[m].color.setHex(c); }
  // a quarry's ground (kit-ground.ts groundQuarry): its floor from the sand's tile, its benches' tops from the cut stone's
  if (RAW.sand && !TEX.quarry) TEX.quarry = triplanar(RAW.sand, TILE.sand ?? 4, undefined, true, 0, -1, false, 'quarry');
  if (RAW[CUT_STONE.tile] && !TEX['quarry-bench']) TEX['quarry-bench'] = triplanar(RAW[CUT_STONE.tile], CUT_STONE.u, undefined, true, 0, -1, false, 'bench');
  // a dry basin: the paving's tile, stained toward its drain (kit-ground.ts groundBasin; why: code/2026-12-17-dry-basin)
  if (RAW.paving && !TEX.basin) TEX.basin = triplanar(RAW.paving, TILE.paving ?? 4, undefined, true, 0, -1, false, 'basin');
  if (TEX.basin) setBasinJoints(TEX_STATS.paving.joints);
  // one smooth stone serves treads, kerbs and copings, unless each has its own
  if (TEX['smooth-stone']) { TEX.tread ??= TEX['smooth-stone']; TEX.kerb ??= TEX['smooth-stone']; }
  // weathered paving frays out into the lawn's own texture (kit-stones.ts WEATHERED)
  // (the meadow where there is one: the infirmary's lawns)
  const lawn = RAW.meadow ? 'meadow' : 'lawn';
  STONE_U.stLawn.value = RAW[lawn] ?? RAW.weathered ?? null; STONE_U.stLawnS.value = TILE[lawn] ?? 4; STONE_U.stLawnV.value = VARY.has(lawn) ? 1 : 0;
  STONE_U.stSand.value = RAW.sand ?? STONE_U.stLawn.value; STONE_U.stSandS.value = TILE.sand ?? 4;
  // (the earth: the painted trodden-earth tile, else the weathered paving's own)
  setGroundArt(RAW['foliage-tufts'], RAW.earth ?? RAW.weathered, (RAW.earth ? TILE.earth : TILE.weathered) ?? 3, RAW.meadow, TILE.meadow ?? 5, RAW['foliage-blossoms']);   // the ground's painted tufts and its earth (kit-ground.ts)
  if (RAW.meadow) setLawnMean(TEX_STATS.meadow.mean);   // (the sidecar: a compressed tile has no picture to average)
  setSoilArt(RAW.soil, TILE.soil ?? 2.5);   // the fields' turned soil
}
/**
 * GLSL, opening a cached floor's colour: from the ground cache when its tile is baked at this floor's height and nobody
 * is parting the grass here (never on the pass, whose ground shows no parting; then the rest is skipped), else the floor's own code runs (closed by cacheWrite). The aux
 * picture brings a laid stone's bevel, the lawn's sheen (live, over the baked colour) and wet sand (to sand only: beside a
 * meadow, a tile's edge blends in the meadow's 1).
 */
const cacheRead = (lawn: boolean, stone: boolean, natural: boolean) => `
  vec4 grBakeA = vec4(0.0), grBakeX = vec4(0.5, 0.5, 0.0, 0.0);
  vec2 grUv = tpW.y > 0.6 ? grBkUv(vTpPos.xz) : vec2(-1.0);
  ${lawn ? 'landNoColour = grBkMode > 1.5; if (grUv.x >= 0.0 && grLand < 1.5) { vec3 grPu = grPushAt(vTpPos.xz); if (grPu.z > 0.002 || dot(grPu.xy, grPu.xy) > 4e-6) grUv = vec2(-1.0); }' : ''}
  vec4 grA = grUv.x >= 0.0 ? grBkColAt(grUv) : vec4(0.0);
  if (grUv.x >= 0.0 && grBkAt(grA.w, vTpPos.y)) {
    diffuseColor.rgb = grA.rgb;
    vec4 grX = grBkAuxAt(grUv);
    ${stone ? 'vec2 grN = grX.rg * 2.0 - 1.0; if (dot(grN, grN) < 1e-4) grN = vec2(0.0); if (grX.b > 0.5) { stLaid = 1.0; stNrm = vec3(grN.x, sqrt(max(0.0, 1.0 - dot(grN, grN))), grN.y); }' : ''}
    ${lawn ? 'diffuseColor.rgb += grSheen * vec3(0.1, 0.085, 0.025) * grX.b * (0.45 + 0.55 * min(1.0, grWind) * grGust(vTpPos.xz, grTime));' : ''}
    ${natural ? 'if (tpNature == 1) grWetOut = grX.a;' : ''}
  } else {`;
/**
 * GLSL, closing cacheRead: what the floor's own code made, for the bake to write. Aux: RG a laid stone's bevel normal
 * (xz), or on the meadow R the stamped tufts' factor / 2 and G 0; B the sheen's strength, or 1 on a laid stone (a flat one on a
 * ramp is lit facing up, not along the slope); A wet sand, or 1 on the meadow.
 */
const cacheWrite = (lawn: boolean, stone: boolean, natural: boolean) => `
  grBakeA = diffuseColor;
  grBakeX = vec4(${stone ? 'stLaid > 0.5 ? stNrm.xz * 0.5 + 0.5 : vec2(0.5)' : lawn ? 'vec2(grTuftK * 0.5, 0.0)' : 'vec2(0.5)'}, ${lawn ? 'grSheenK' : stone ? 'stLaid' : '0.0'}, ${natural ? 'grWetOut' : lawn ? '1.0' : '0.0'});
  }`;
/** The dark brink of turf that hangs over a cliff (kit-lip.ts LIP_OVER: aSoil below 0; on a side that means a gully's dusk). */
const LIP_BRINK = `
tpC.rgb *= mix(vec3(1.0), vec3(0.42, 0.56, 0.42), smoothstep(0.0, 1.0, -vTpSoil));`;
/**
 * A cliff lip's band of earth (kit-lip.ts: aSoil 1 at its top under the turf to 2 at its foot): warm brown, darkest
 * under the turf and lighter down the face, broken into clods, with a few pale stones and dark roots near the top; all
 * from the lawn tile read at other scales against its own mean, no geometry. Read along the face (its own horizontal
 * and the height), so a face at any bearing gets the same grain, never a line stretched across it; on the turf's roll,
 * read from above.
 */
const LIP_EARTH = `
if (vTpSoil > 0.0) {
  vec3 tpNn = normalize(vTpNrm);
  vec2 tpTn = length(tpNn.xz) > 1e-3 ? normalize(vec2(-tpNn.z, tpNn.x)) : vec2(1.0, 0.0);
  vec2 tpQ = abs(tpNn.y) > 0.7 ? vTpPos.xz : vec2(dot(vTpPos.xz, tpTn), vTpPos.y);
  float tpMu = max(0.05, dot(texture2D(tpMap, vec2(0.5), 20.0).rgb, vec3(0.333)));
  float tpN1 = dot(texture2D(tpMap, tpQ * tpScale * 2.7).rgb, vec3(0.333)) / tpMu;
  float tpN2 = dot(texture2D(tpMap, tpQ * tpScale * 6.1 + 0.37).rgb, vec3(0.333)) / tpMu;
  float tpN3 = dot(texture2D(tpMap, tpQ * tpScale * 13.0 + 0.71).rgb, vec3(0.333)) / tpMu;
  float tpN4 = dot(texture2D(tpMap, vec2(tpQ.x, tpQ.y * 0.3) * tpScale * 9.0).rgb, vec3(0.333)) / tpMu;
  float tpN5 = dot(texture2D(tpMap, tpQ * tpScale * 0.9 + 0.13).rgb, vec3(0.333)) / tpMu;
  float tpDep = smoothstep(0.0, 1.0, clamp(vTpSoil - 1.0, 0.0, 1.0));
  vec3 tpE = mix(vec3(0.25, 0.15, 0.08), vec3(0.55, 0.37, 0.22), tpDep) * (0.75 + 0.3 * tpN1);
  tpE *= mix(0.8, 1.2, smoothstep(1.02, 1.15, tpN2));
  tpE = mix(tpE, vec3(0.66, 0.6, 0.5) * (0.85 + 0.2 * tpN1), smoothstep(1.28, 1.36, tpN3) * 0.9);
  tpE = mix(tpE, vec3(0.16, 0.1, 0.06), (1.0 - smoothstep(0.0, 0.04, abs(tpN4 - 1.0))) * (1.0 - tpDep) * 0.75 * smoothstep(1.05, 1.15, tpN5));
  float tpK = smoothstep(0.0, 1.0, vTpSoil);
  // (4 to 7: a river's bank, kit-river.ts: grass that ends in a ragged edge, dark earth, then wet silt with stones in it)
  if (vTpSoil > 3.5) {
    float tpS = vTpSoil - 4.0, tpR = 1.4 * (tpN5 - 1.0) + 1.1 * (tpN1 - 1.0);
    tpE = mix(vec3(0.2, 0.125, 0.065), vec3(0.3, 0.215, 0.125), smoothstep(0.7, 1.7, tpS + tpR)) * (0.7 + 0.35 * tpN2);
    tpE = mix(tpE, mix(vec3(0.15, 0.11, 0.06), vec3(0.36, 0.31, 0.22), smoothstep(0.98, 1.14, tpN2)) * (0.75 + 0.25 * tpN3), smoothstep(1.6, 2.5, tpS + tpR));
    /*land*/
    tpK = smoothstep(0.3, 0.55, tpS + tpR);
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, tpE, tpK);
}`;

/** A river's bank in the earth of its land (land-look.ts): chalk, or the pass's grey grit. */
const BANK_LAND = 'if (grLand > 0.5) tpE = (grLand > 1.5 ? vec3(0.225, 0.195, 0.165) : vec3(0.47, 0.455, 0.40)) * (0.35 + 3.4 * dot(tpE, vec3(0.3, 0.59, 0.11)));';

/** The natural floors: each one's place + 1 is the uniform tpNature, so they all share a program. */
const NATURES = ['sand', 'earth', 'arena', 'quarry', 'bench', 'basin'] as const;
type Nature = typeof NATURES[number];
/** GLSL: a natural floor's own ground (kit-ground.ts), picked by tpNature. */
const NATURE_GLSL = `if (tpW.y > 0.6) {
          if (tpNature == 1) tpC.rgb = groundSand(tpMap, 1.0 / tpScale, vTpPos.xz);
          else if (tpNature == 2) tpC.rgb = groundEarthT(tpMap, 1.0 / tpScale, vTpPos.xz, 0.0, 0.15);
          else if (tpNature == 3) tpC.rgb = groundArena(tpMap, 1.0 / tpScale, vTpPos.xz);
          else if (tpNature == 4) tpC.rgb = groundQuarry(tpMap, 1.0 / tpScale, vTpPos.xz);
          else if (tpNature == 5) tpC.rgb = groundBench(tpC.rgb, vTpPos.xz);
          else tpC.rgb = groundBasin(tpC.rgb, tpMap, 1.0 / tpScale, vTpPos.xz);
        }`;

/**
 * A material that samples tex by world position, blended over the three axes by the surface's facing. stone: the
 * floor's place in STONE_MATS when it is laid stone by stone once a scene's stones are loaded (kit-stones.ts), else -1.
 * bakedOnly: the short material that draws a costly floor only where the ground cache holds it (ground-cache.ts splitBaked).
 */
function triplanar(tex: THREE.Texture, tile: number, flow: [number, number] = [0, 0], decal = true, macro = 0, stone = -1, vary = false, natural?: Nature, earthTop = false, bakedOnly = false): THREE.MeshStandardMaterial {
  const soil = vary || earthTop;   // (aSoil: a lip's or a side's band of earth, LIP_EARTH)
  const weath = stone >= 0 && WORN.has(STONE_MATS[stone]);   // (a fraying plain paving too: kit-stones.ts FRAYING)
  // the costly floors draw from the ground cache (ground-cache.ts) where it's baked, and bake into it
  const bake = vary || weath || !!natural || stone >= 0;
  // (made before the floor's own, so it draws first: splitBaked)
  const short = bake && !bakedOnly ? triplanar(tex, tile, flow, decal, macro, stone, vary, natural, earthTop, true) : null;
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: flow[0] || flow[1] ? 0.35 : 0.92 });
  if (short) { BAKED_ONLY.set(m, short); m.depthFunc = THREE.LessDepth; }   // (at the short one's own depth: dropped before it is shaded)
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tpMap = { value: tex }; sh.uniforms.tpScale = { value: 1 / tile };
    sh.uniforms.tpFlow = { value: new THREE.Vector2(...flow) }; sh.uniforms.tpTime = TP_TIME;
    if (natural) sh.uniforms.tpNature = { value: NATURES.indexOf(natural) + 1 };
    if (stone >= 0) { const P = STONE_PAINT[STONE_MATS[stone]]; Object.assign(sh.uniforms, STONE_U, { stPal: P.pal, stJoint: P.joint, stK: P.k, stSheet: P.sheet, stMean: P.mean, stLk: P.lk, stLk2: P.lk2, stLk3: P.lk3, stMat: P.mat, stLJ: P.light }); }
    if (vary || weath || natural) Object.assign(sh.uniforms, GROUND_U);
    if (bake) Object.assign(sh.uniforms, CACHE_U);
    // (a lawn's floor may carry its cliff lip, kit-lip.ts, and a floor's side its earth top, sides(): aSoil 1 on its
    // band of earth; 0 elsewhere, and where unset)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vTpPos;\nvarying vec3 vTpNrm;${soil ? '\nattribute float aSoil;\nvarying float vTpSoil;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvTpPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTpNrm = normalize(mat3(modelMatrix) * objectNormal);${soil ? '\nvTpSoil = aSoil;' : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTpPos;\nvarying vec3 vTpNrm;\nuniform sampler2D tpMap;\nuniform float tpScale, tpTime;\nuniform vec2 tpFlow;' + (soil ? '\nvarying float vTpSoil;' : '') + (natural ? '\nuniform int tpNature;' : '') + (stone >= 0 ? '\n#define GR_NO_SOIL\n' + stoneDecl(stone) : '') + (vary || (natural && !weath) ? groundGlsl() : '') + (bake ? CACHE_GLSL : ''))
      .replace('#include <map_fragment>', `vec3 tpW = pow(abs(normalize(vTpNrm)), vec3(4.0)); tpW /= (tpW.x + tpW.y + tpW.z);
        ${vary || weath || natural ? 'grDx = dFdx(vTpPos.xz); grDy = dFdy(vTpPos.xz);' : ''}
        ${stone >= 0 ? 'stDx = dFdx(vTpPos.xz); stDy = dFdy(vTpPos.xz);' : ''}
        ${bakedOnly ? `${cacheRead(vary, stone >= 0, !!natural)} discard; }` : `
        vec4 tpC = texture2D(tpMap, vTpPos.zy * tpScale) * tpW.x + texture2D(tpMap, vTpPos.xz * tpScale + tpFlow * tpTime) * tpW.y + texture2D(tpMap, vTpPos.xy * tpScale) * tpW.z;
        ${macro ? `vec3 tpFar = texture2D(tpMap, mat2(0.8, -0.6, 0.6, 0.8) * vTpPos.xz * tpScale * 0.137, 5.0).rgb, tpMean = texture2D(tpMap, vec2(0.5), 20.0).rgb;
        tpC.rgb *= clamp(1.0 + (dot(tpFar, vec3(0.333)) / max(dot(tpMean, vec3(0.333)), 0.02) - 1.0) * ${macro.toFixed(2)}, 0.8, 1.2);` : ''}
        ${bake ? cacheRead(vary, stone >= 0, !!natural) : ''}
        ${vary ? 'tpC.rgb = tpW.y > 0.6 ? groundLawn(tpMap, 1.0 / tpScale, vTpPos.xz) : lawnVary(tpC.rgb, vTpPos.xz);' : ''}
        ${natural ? NATURE_GLSL : ''}
        diffuseColor *= tpC;
        ${vary ? LIP_BRINK + LIP_EARTH.replace('/*land*/', BANK_LAND) : soil ? LIP_EARTH : ''}
        ${stone >= 0 ? stoneFrag(stone) : ''}
        ${bake ? cacheWrite(vary, stone >= 0, !!natural) : ''}`}
`);
    if (bake && !bakedOnly) sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (grBkMode > 0.5) gl_FragColor = grBkMode < 1.5 ? grBkEnc(grBakeA.rgb, vTpPos.y) : grBakeX;');
    if (stone >= 0 && STONE_STYLES[STONE_MATS[stone]]?.damp) sh.fragmentShader = `#define CL_OVERGROWN\n${sh.fragmentShader}`;
    if (vary) softLawnShadow(sh);   // the lawn breaks shadows' edges up (kit-ground.ts)
    // wet sand at the waterline shines
    if (natural) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.32, grWetOut);');
    // a quarry's dust is lit as level on its ramps too, so the wagons' way shows no line where it starts to climb
    if (natural) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (tpNature == 4 && vTpNrm.y > 0.9) normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);');
    // so is open country's meadow: on a track's slope the low sun made its slab a pale oblong with hard edges
    // (on a settled land it leans as its own rise and fall does, never so far that the low sun misses it: that read as a pit)
    // (4.4: relief.ts tilts a bent floor's corners half as far as it slopes, so nothing here takes it for a side; the light then takes it a little over twice as steep as it is; a river's bank, vTpSoil from 4, slopes by itself)
    if (vary) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (grCountry > 0.5 && vTpNrm.y > 0.9) { vec2 st = 3.6 * grSettledAt(vTpPos.xz).xy; st /= 1.0 + 2.0 * length(st); if (vTpSoil < 3.5) st -= 4.4 * grBent * vTpNrm.xz / vTpNrm.y; normal = normalize((viewMatrix * vec4(-st.x, 1.0, -st.y, 0.0)).xyz); }');
    // a laid stone's bevel, lit by the scene's own light
    if (stone >= 0) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (stLaid > 0.5) normal = normalize((viewMatrix * vec4(stNrm, 0.0)).xyz);');
  };
  // the key leaves out `tile` (a uniform), so floors of any size share a program; why: code/2026-12-20-floor-program-key
  // (a natural floor's nature is a uniform too; why: code/2026-12-26-natural-floors-share)
  const stones = stone >= 0 ? stoneKey(stone, bakedOnly) : '-', nature = natural ? 'any' : '';
  m.customProgramCacheKey = () => `tpm${bakedOnly ? 0 : macro}s${stones}v${vary ? 4 : 0}e${earthTop ? 1 : 0}o${stone >= 0 && STONE_STYLES[STONE_MATS[stone]]?.damp ? 1 : 0}n${nature}b${bakedOnly ? 2 : bake ? 1 : 0}d-${vary || weath || natural ? groundKey() : GROUND_VER}`;
  return decal ? decalable(m) : m;
}
/** An inlay's rim stone: the smooth stone, kept clear of the decal, so the rim reads as its own kerb round the picture. */
let RIM_MAT: THREE.Material | undefined;
/** An inlay (kit.json class "inlay", kit-inlay.ts): a slab set into its floor with flowing channels, the decal on its top. */
function inlay(it: Inst): THREE.Group {
  const g = new THREE.Group();
  g.position.set(it.x, yOf(it.h), it.y); g.rotation.y = Math.atan2(Math.cos(it.rot), Math.sin(it.rot));   // as a set piece: local +z its front
  const k = KIT_PIECES[it.p] as KitPiece & InlaySpec;
  const stone = RAW['smooth-stone'];
  const rim = stone ? (RIM_MAT ??= triplanar(stone, TILE['smooth-stone'] ?? 2, undefined, false)) : PROP.coping;
  const field = RAW[k.channels?.texture ?? 'magic-flow'];
  return inlayInto(g, k, { top: floorMat('plaza'), side: TEX['smooth-stone'] ?? MAT.kerb, rim }, field);
}
let KERB_BLOCK: THREE.MeshStandardMaterial | undefined;
/** What kerb blocks wear: the smooth stone mapped by world position on top and sides alike (so nothing drags down a side), each block's own tone in its vertices, Undefined without the texture, or with ?kerb=0. */
function kerbMat(): THREE.MeshStandardMaterial | undefined {
  const stone = RAW['smooth-stone'];
  if (!stone || !KIT_OPTS.kerb) return undefined;
  if (!KERB_BLOCK) { KERB_BLOCK = triplanar(stone, TILE['smooth-stone'] ?? 2, undefined, true); KERB_BLOCK.vertexColors = true; }
  return KERB_BLOCK;
}
let PIPE_MATS: PipeMats | undefined;
/** The saddles' sandstone: the smooth stone, world-mapped, warmed toward the reference's sandstone (its own material, so the kerbs keep theirs). */
function saddleStone(): THREE.Material {
  const stone = RAW['smooth-stone'];
  if (!stone) return PROP.stone;
  const m = triplanar(stone, TILE['smooth-stone'] ?? 2, undefined, false); m.color.setHex(0xf2d2a2);
  return m;
}
/** The pipes' materials (kit-pipe.ts): the Codex-painted brass, collar and band pictures on the pipe's own UVs, the saddles in the smooth stone. */
function pipeMats(): PipeMats {
  if (PIPE_MATS && (PIPE_MATS.brass as THREE.MeshStandardMaterial).map === (RAW.brass ?? null) || PIPE_MATS && !RAW.brass) return PIPE_MATS;   // made again once the textures are in
  const metal = (name: string, c: number, rough: number, metalness: number) => {
    const t = RAW[name];   // (loaded repeating, in sRGB)
    return new THREE.MeshStandardMaterial({ map: t ?? null, color: t ? 0xffffff : c, roughness: rough, metalness });
  };
  return (PIPE_MATS = {
    brass: metal('brass', 0xc8902c, 0.38, 0.55), collar: metal('pipe-collar', 0xd09a34, 0.35, 0.55), band: metal('pipe-band', 0x2a3a8c, 0.3, 0.15),
    inside: new THREE.MeshStandardMaterial({ color: 0x2a1c0c, roughness: 0.8, side: THREE.DoubleSide }), stone: saddleStone(),
  });
}
let TOWER_MATS: TowerMats | undefined, TOWER_PIPES: PipeMats | undefined;
/** The battery tower's materials (battery-tower.ts): the walls' stone, the pipes' star, and metals and glass of its own. */
function towerMats(): TowerMats {
  const p = pipeMats();
  if (TOWER_MATS && TOWER_PIPES === p) return TOWER_MATS;   // made again when the pipes' are
  TOWER_PIPES = p;
  // (the gilt's own beaten metal, in brass and in old copper)
  const metal = (color: number, emissive: number, roughness: number) => { const m = gilt(); m.color.setHex(color); m.emissive.setHex(emissive); m.roughness = roughness; return m; };
  const star = p.band.clone() as THREE.MeshStandardMaterial; star.color.setHex(0xe8dc8c); star.emissive.setHex(0x0e1220);   // (its blue down to the roofs' navy)
  const copper = metal(0x94483a, 0x30120e, 0.44); copper.defines!.CL_NO_LEAF = '';   // (the dome stands clear of the trees: kit-ground.ts CLOUD_LIGHT)
  return (TOWER_MATS = { wall: leafless(masonStone()), dressed: leafless(dressedTrim()), gold: gilt(), glass: glazing({ glow: 0.1, sky: 0x8a94d8 }), brass: metal(0xe08f34, 0x4a2608, 0.34), star, copper });
}
/**
 * The walls' stone: the painted limestone, world-mapped like every floor and wall of the kit, a buff grey a shade warmer
 * than the picture, so a wall reads apart from the warm paths it holds up. With vertex colours (weathering, each stone's
 * tone) or without (shapes that carry none). Undefined until the textures are in.
 */
const WALL_TINT = 0xf0d6b8, DRESSED_TINT = 0xf6e2c8, WALL_TILE = 7;   // (u per repeat: courses of about half a metre)
const STONE_MATS_: Record<string, THREE.MeshStandardMaterial> = {};
function worldStone(key: string, tex: THREE.Texture | null | undefined, tile: number, tint: number, vc: boolean): THREE.MeshStandardMaterial | undefined {
  if (!tex) return undefined;
  const k = `${key}${vc ? '+vc' : ''}`;
  if (!STONE_MATS_[k]) { const m = triplanar(tex, tile, undefined, true); m.color.setHex(tint); m.vertexColors = vc; STONE_MATS_[k] = m; }
  return STONE_MATS_[k];
}
const wallStone = (vc: boolean) => worldStone('wall', RAW.limestone, WALL_TILE, WALL_TINT, vc);
const dressedStone = (vc: boolean) => worldStone('dressed', RAW['dressed-stone'], TILE['dressed-stone'] ?? 4, DRESSED_TINT, vc);
/** Every wall face and coping drawn by code (retaining walls, blind arches, bridges, flight cheeks) in the walls' stone. */
const wallFace = (): THREE.Material => wallStone(false) ?? TEX.ashlar ?? MAT.face;
const copeFace = (): THREE.Material => dressedStone(false) ?? TEX.kerb ?? MAT.coping;
/** Whether an edge piece is a plain section of retaining wall, drawn with its whole run as masonry (kit-masonry.ts) rather than by itself. */
/** The ends of the masonry sections of the kit being built (buildKit fills it): a vine hangs on their face. */
const MASON_ENDS = new Set<string>();
/** Whether an edge piece is a section of steps (edge.steps.* and sweep.steps), drawn with its whole run (kit-steps.ts) rather than by itself. */
function isStepRun(it: Inst): boolean {
  const [cls, kind] = it.p.split('.');
  return (cls === 'edge' || cls === 'sweep') && kind === 'steps' && it.x2 != null && it.low != null;
}
function isMasonry(it: Inst): boolean {
  const [cls, kind] = it.p.split('.');
  if (cls !== 'edge' || (kind !== 'retain' && kind !== 'parapet') || it.x2 == null || it.low == null || it.h - it.low < 0.3) return false;
  return (!it.v || it.v === 'plain') && !BRIDGE_TAILS.has(it);
}
/** A wall section's variant as drawn: a bridge's tail (bridgeTails) is drawn as the bridge is. */
const vOf = (it: Inst) => (BRIDGE_TAILS.has(it) ? 'bridge' : it.v);
const BRIDGE_TAILS = new Set<Inst>();
/** Fills BRIDGE_TAILS for a scene's instances (buildKit and sceneFindings both read it through isMasonry and vOf). */
function noteBridgeTails(insts: Inst[]) { BRIDGE_TAILS.clear(); for (const t of bridgeTails(insts)) BRIDGE_TAILS.add(t); }
export const TAIL_MAX = 2.5;   // u: the longest plain stretch from a bridge's face to its run's open end that is drawn as part of the bridge
/**
 * The plain wall sections that carry a bridge's face on to its run's open end (a chamfer onto the abutment, at most
 * TAIL_MAX long): drawn as the bridge (its coping alone, flush with the bridge's), never as a retaining wall standing
 * proud of the bridge's face, whose top would hang out past the bridge over the bank. why: code/2026-12-17-ramp-heads-and-coping-ends
 */
export function bridgeTails(insts: Inst[]): Set<Inst> {
  const walls = insts.filter((i) => i.x2 != null && i.p.startsWith('edge.') && /^edge\.(retain|parapet)\./.test(i.p));
  const at = new Map<string, Inst[]>();
  for (const w of walls) for (const k of [jkey(w.x, w.y), jkey(w.x2!, w.y2!)]) at.set(k, [...(at.get(k) ?? []), w]);
  const out = new Set<Inst>();
  for (const b of walls) {
    if (b.v !== 'bridge') continue;
    for (const k0 of [jkey(b.x, b.y), jkey(b.x2!, b.y2!)]) {
      let k = k0, prev = b, len = 0;
      const chain: Inst[] = [];
      for (;;) {
        const next = (at.get(k) ?? []).filter((w) => w !== prev);
        if (!next.length) { chain.forEach((w) => out.add(w)); break; }
        const w = next[0];
        if (next.length > 1 || (w.v && w.v !== 'plain') || (len += w.len ?? Math.hypot(w.x2! - w.x, w.y2! - w.y)) > TAIL_MAX) break;
        chain.push(w); prev = w;
        k = jkey(w.x, w.y) === k ? jkey(w.x2!, w.y2!) : jkey(w.x, w.y);
      }
    }
  }
  return out;
}
/**
 * The walls' and fences' materials (kit-fence.ts): the field stones in the cliffs' painted rock, greyed, at a field
 * stone's scale; the garden wall in the walls' limestone; dressed stone for plinths, copings and piers; the timber's
 * picture (the deck's, greyed) for its own UVs.
 */
const fenceArt = (): FenceArt => ({
  stone: worldStone('field', greyed('rock'), 2.4, 0xffffff, true), wall: wallStone(true), dressed: dressedStone(true), wood: greyed('deck'),
});
const GREYED: Record<string, THREE.Texture> = {};
/**
 * The kit tiles with most of their colour taken out (saturation, brightness), so a tint can make them any hue: the
 * field stones' grain (greyed rock) and old fence wood (the deck's timber). kit-fence.ts tints them. Each is baked
 * as its own `<name>-grey.ktx2` (scripts/textures-ktx2.mjs, the same two numbers in ktx2.json); without it (`?ktx2=0`,
 * or one that won't load) the PNG is redrawn on a canvas with the filter.
 */
const GREY: Record<string, [number, number]> = { rock: [0.12, 1.25], deck: [0.3, 1.18] };
async function loadGreys() {
  await Promise.all(Object.entries(GREY).map(async ([name, [sat, bright]]) => {
    if (GREYED[name]) return;
    const key = `${name}-grey`, packed = !optOn('ktx2') ? undefined : GIVEN ? GIVEN.urls[`textures/${key}.ktx2`] : ktx2Urls[`../../../../content/generated/textures/${key}.ktx2`];
    let t = packed ? await loadPainted(key, packed).catch(() => null) : null;
    if (!t) {
      const png = GIVEN ? GIVEN.urls[`textures/${name}.png`] : texUrls[`../../../../content/generated/textures/${name}.png`];
      const src = png ? await new THREE.TextureLoader().loadAsync(png).catch(() => null) : null;
      const img = src?.image as CanvasImageSource & { width: number; height: number } | undefined;
      const cx = img?.width && typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d') : null;
      if (!cx || !img) return;
      cx.filter = `saturate(${sat}) brightness(${bright})`; cx.drawImage(img, 0, 0);
      t = new THREE.CanvasTexture(cx.canvas);
    }
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    GREYED[name] = t;
  }));
}
const greyed = (name: string): THREE.Texture | null => GREYED[name] ?? RAW[name] ?? null;
/** A tiling texture's world-mapped material by name (paving, ashlar, smooth-stone...), once loadKitArt has run. */
export const kitMat = (name: string): THREE.Material | undefined => TEX[name];
/** The material for a floor of this mat: its texture if made, else its tone. */
const floorMat = (mat: string): THREE.Material => TEX[mat] ?? FLOOR[mat] ?? MAT.paving;
/**
 * A floor's flat shape (lying in its own x, y; the mesh turned to lie flat at height y) with its lips (kit-lip.ts: world
 * units) added to it in the floor's own frame, so the lawn's own shader draws it; every point marked aSoil (0 on the
 * floor itself). Without a lip, the shape as it was.
 */
function withLip(shape: THREE.BufferGeometry, lips: THREE.BufferGeometry[], y: number): THREE.BufferGeometry {
  if (!lips.length) return shape;
  const sp = shape.getAttribute('position'), sn = shape.getAttribute('normal'), su = shape.getAttribute('uv'), m = sp.count;
  const all = m + lips.reduce((t, l) => t + l.getAttribute('position').count, 0);
  const pos = new Float32Array(all * 3), nor = new Float32Array(all * 3), uv = new Float32Array(all * 2), soil = new Float32Array(all);
  pos.set(sp.array as Float32Array); nor.set(sn.array as Float32Array); uv.set(su.array as Float32Array);
  const idx = shape.index ? Array.from(shape.index.array) : Array.from({ length: m }, (_, i) => i);
  let k = m;
  for (const lip of lips) {
    const lp = lip.getAttribute('position'), ln = lip.getAttribute('normal'), ls = lip.getAttribute('aSoil'), n = lp.count;
    // (the floor mesh is turned -90 degrees about x: a world point (x, y, z) is (x, -z, y - floor) in its frame)
    for (let i = 0; i < n; i++) {
      pos.set([lp.getX(i), -lp.getZ(i), lp.getY(i) - y], (k + i) * 3);
      nor.set([ln.getX(i), -ln.getZ(i), ln.getY(i)], (k + i) * 3);
      uv.set([lp.getX(i), -lp.getZ(i)], (k + i) * 2);
      soil[k + i] = ls.getX(i);
    }
    for (const j of lip.index!.array) idx.push(j + k);
    k += n; lip.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aSoil', new THREE.BufferAttribute(soil, 1));
  g.setIndex(idx);
  shape.dispose();
  return g;
}

function box(g: THREE.Group, m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  if (x1 - x0 <= 1e-4 || y1 - y0 <= 1e-4 || z1 - z0 <= 1e-4) return;
  const b = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m);
  b.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  b.castShadow = b.receiveShadow = true;
  g.add(b);
}

/** A copy of a fitted kit model by name (meshy/kit/<name>.glb, once loadKitArt has run), or null. */
export const kitModel = (name: string): THREE.Object3D | null => ART[name]?.clone() ?? null;
/** Whether a fitted kit model by name has loaded (kitModel would give one). */
export const hasKitModel = (name: string): boolean => !!ART[name];

/** A fitted model, placed in a piece's frame: moved, and stretched along x and y (u). */
function art(g: THREE.Group, name: string, x: number, y: number, sx = 1, sy = 1, s = 1): boolean {
  const a = ART[name]; if (!a) return false;
  const o = a.clone(); o.position.set(x, y, 0); o.scale.set(sx * s, sy * s, s); g.add(o);
  findSpinners(o);
  return true;
}

// ---- parts that turn: a made model's nodes named "spin…" with glTF extras {axis: [x, y, z] (local), rpm} (the armillary's rings) ----
const SPINNERS: { node: THREE.Object3D; rest: THREE.Quaternion; axis: THREE.Vector3; rpm: number; /** s it has turned, and how fast now (1: evenly). */ turned: number; pace: number }[] = [];
let spunAt = 0, spinning: 'even' | 'loose' | 'still' = 'even';
/**
 * How the armillary turns (view3d/court-ring.ts): `loose`, its outermost ring gone from it, the next one stopped where that hangs from
 * it and the others by fits; `still` for a breath as it is home; then evenly again, slowly at first.
 */
export function looseSpin(how: typeof spinning): void {
  if (how === spinning) return;
  spinning = how;
  for (const s of SPINNERS) {
    const outer = s.node.name === 'spin-0';
    if (outer) s.node.visible = how !== 'loose';
    if (outer || s.node.name === 'spin-1') s.turned = 0;   // (as they lie where the hung ring meets them)
    if (how !== 'even') s.pace = 0;
  }
}
/** Find the turning parts in a placed model, for spinKit. */
export function findSpinners(o: THREE.Object3D) {
  o.traverse((n) => {
    if (!n.name.toLowerCase().startsWith('spin')) return;
    const ax = n.userData.axis as number[] | undefined, rpm = Number(n.userData.rpm ?? 1);
    const axis = new THREE.Vector3(...(Array.isArray(ax) && ax.length === 3 ? ax : [0, 1, 0])).normalize();
    if (axis.lengthSq() > 0 && Number.isFinite(rpm)) {
      SPINNERS.push({ node: n, rest: n.quaternion.clone(), axis, rpm, turned: spinning === 'even' ? spunAt : 0, pace: spinning === 'even' ? 1 : 0 });
      if (n.name === 'spin-0') n.visible = spinning !== 'loose';   // (a scene built while it hangs)
    }
  });
}
const spinQ = new THREE.Quaternion();
/** Turn every spinning part to where it is at time t (seconds): call it each frame. */
export function spinKit(t: number) {
  TP_TIME.value = t;   // and flowing textures (water) drift
  flowInlays(t);       // and the fields in an inlay's channels
  advanceWeather(optOn('still') ? 30 : t); FOLIAGE_TIME.value = WIND_TIME.value;   // and the wind in the plants, and the clouds (weather.ts)
  stepGlyphs(t);            // and the glyph paths' pulse and brightness
  stepOvergrowth(t);        // and overgrowth being cut back (or growing again)
  const dt = t - spunAt; spunAt = t;
  for (const s of SPINNERS) {
    const held = spinning === 'still' || (spinning === 'loose' && (s.node.name === 'spin-0' || s.node.name === 'spin-1'));
    if (spinning === 'loose' && !held) s.pace = 0.15 + 2.6 * Math.max(0, Math.sin(t * 1.9 + s.rpm * 2.3)) ** 4;
    else if (!held && s.pace !== 1) s.pace = Math.min(1, s.pace + Math.min(0.1, Math.max(0, dt)) * 0.5);
    if (!held) s.turned += dt * s.pace;
    s.node.quaternion.copy(s.rest).multiply(spinQ.setFromAxisAngle(s.axis, ((s.turned * s.rpm) / 60) * Math.PI * 2));
    // the kit is frozen once batched (view3d/kit-batch.ts freeze): a frame's update no longer reaches the part
    s.node.updateMatrix(); s.node.updateMatrixWorld(true);
  }
}

/** A fitted model placed by a basis (x along, y up, z out): a non-orthogonal x shears it down a slope, balusters upright. */
function artBasis(g: THREE.Group, name: string, X: THREE.Vector3, Z: THREE.Vector3, P: THREE.Vector3): boolean {
  const a = ART[name]; if (!a) return false;
  const o = a.clone(); o.matrixAutoUpdate = false; o.matrix.makeBasis(X, new THREE.Vector3(0, 1, 0), Z).setPosition(P); g.add(o); return true;
}

// ---- pieces: each built in its own frame (x along the edge from its start, z out toward the lower side, y up) ----
function edgeFrame(it: Inst): THREE.Group {
  const g = new THREE.Group();
  const dx = (it.x2! - it.x) / it.len!, dy = (it.y2! - it.y) / it.len!;
  g.matrixAutoUpdate = false;
  g.matrix.makeBasis(new THREE.Vector3(dx, 0, dy), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-dy, 0, dx)).setPosition(it.x, 0, it.y);
  return g;
}
const COP = 0.15, COP_OUT = 0.12, PROUD = 0.05;   // coping: m tall, u overhang, m it stands above the floor it caps
/** How far in (u) a wall's coping reaches: under a railing only to the railing's middle, or its edge shows past the railing as a pale line along the floor. */
const copeIn = (railed: boolean) => (railed ? yOf(RAIL_IN) : 0.5);
function retain(g: THREE.Group, L: number, h: number, low: number, railed = false) {
  box(g, wallFace(), 0, L, yOf(low) - 0.4, yOf(h - COP), -0.45, 0);
  box(g, copeFace(), 0, L, yOf(h - COP), yOf(h + PROUD), -copeIn(railed), COP_OUT);
}
// ---- arches, shaped by code to size (no models), dressed in the painted stone like the walls ----
const GOLD = new THREE.MeshStandardMaterial({ color: 0xd8aa48, roughness: 0.35, metalness: 0.75 });
/** A round-headed opening's outline (x from cx - r to cx + r, from y0 up, its crown at top), as a path. */
function archPath(p: THREE.Path, cx: number, r: number, y0: number, top: number, close = true) {
  p.moveTo(cx - r, y0); p.lineTo(cx - r, top - r); p.absarc(cx, top - r, r, Math.PI, 0, true); p.lineTo(cx + r, y0);
  if (close) p.lineTo(cx - r, y0);
  return p;
}
/** A shape extruded `depth` along +z, at z0, into g. */
function slab(g: THREE.Group, s: THREE.Shape, depth: number, z0: number, m: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 24 }), m);
  mesh.position.z = z0; mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
}
// ---- a bay: one blind arch over three wall sections (its centre v 'blind' with bay: 3, the sides v 'blind-side'), laid
// out along the whole bay ("bay coordinates", u from the bay's start), so it follows the wall round a curve ----
type Bay = { s0: number; total: number; first: boolean; last: boolean };
const BAYS = new Map<string, Bay>();
const segKey = (it: { x: number; y: number; x2?: number; y2?: number }) => `${Math.round(it.x * 100)},${Math.round(it.y * 100)},${Math.round((it.x2 ?? 0) * 100)},${Math.round((it.y2 ?? 0) * 100)}`;
/** Each bay's three sections: a centre and the sides sharing its endpoints; each section's start along the bay. */
function findBays(insts: Inst[]) {
  BAYS.clear();
  const near = (a: number, b: number) => Math.abs(a - b) < 0.01;
  const sides = insts.filter((i) => i.v === 'blind-side' && i.x2 != null);
  for (const c of insts) {
    if (c.v !== 'blind' || !(c as Inst & { bay?: number }).bay || c.x2 == null) continue;
    const a = sides.find((s) => near(s.x2!, c.x) && near(s.y2!, c.y)) ?? sides.find((s) => near(s.x, c.x) && near(s.y, c.y));
    const b = sides.find((s) => s !== a && near(s.x, c.x2!) && near(s.y, c.y2!)) ?? sides.find((s) => s !== a && near(s.x2!, c.x2!) && near(s.y2!, c.y2!));
    const len = (s: Inst) => Math.hypot(s.x2! - s.x, s.y2! - s.y), La = a ? len(a) : 0, Lc = len(c), Lb = b ? len(b) : 0, total = La + Lc + Lb;
    if (a) BAYS.set(segKey(a), { s0: 0, total, first: true, last: false });
    BAYS.set(segKey(c), { s0: La, total, first: !a, last: !b });
    if (b) BAYS.set(segKey(b), { s0: La + Lc, total, first: false, last: true });
  }
}
/**
 * One section's share of its bay's blind arch: the face with the arch's part in this section cut away (built as plain
 * polygons, never a hole across the outline), the recess's back, its share of the sill and of the gold moulding (short
 * pieces along the arch, each drawn by the section it falls in), and a half-pilaster at the bay's two ends.
 */
function bayWall(g: THREE.Group, L: number, h: number, low: number, bay: Bay, railed = false) {
  const face = wallFace(), cop = copeFace(), R = 0.25, base = yOf(low) - 0.4, wallTop = yOf(h - COP);
  const r = Math.max(0.25, (bay.total - yOf(0.6)) / 2), cx = bay.total / 2 - bay.s0, top = wallTop - yOf(0.8);   // cx: in this section's x
  const bot = Math.max(yOf(low + 1.5), top - r * 2 * 4);   // down to a base course 1.5 m over the lower floor, at most 4:1
  const archY = (x: number) => top - r + Math.sqrt(Math.max(0, r * r - (x - cx) * (x - cx)));   // the opening's top at x
  box(g, cop, 0, L, wallTop, yOf(h + PROUD), -copeIn(railed), COP_OUT);                                  // the coping
  const poly = (pts: number[][]) => slab(g, new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), R, -R, face);
  const xa = Math.max(0, cx - r), xb = Math.min(L, cx + r);
  if (cx - r > 0) poly([[0, base], [Math.min(L, cx - r), base], [Math.min(L, cx - r), wallTop], [0, wallTop]]);   // stone left of the arch
  if (cx + r < L) poly([[Math.max(0, cx + r), base], [L, base], [L, wallTop], [Math.max(0, cx + r), wallTop]]);   // and right of it
  if (xb > xa) {
    poly([[xa, base], [xb, base], [xb, bot], [xa, bot]]);                                     // under the sill
    const n = Math.max(2, Math.ceil((xb - xa) / 0.12)), arc: number[][] = [];
    for (let k = 0; k <= n; k++) { const x = xa + ((xb - xa) * k) / n; arc.push([x, archY(x)]); }
    poly([...arc, [xb, wallTop], [xa, wallTop]]);                                               // above the arch's head
    box(g, face, xa, xb, base, wallTop, -0.45, -R);                                             // the recess's back
    box(g, cop, Math.max(0, cx - r - 0.1), Math.min(L, cx + r + 0.1), bot - 0.14, bot, -R, 0.1);   // the sill
  }
  // the gold moulding: short pieces along jambs and head, at r + 0.035 out, each in the section that holds its middle
  const rr = r + 0.035, path: number[][] = [];
  for (let y = bot; y < top - r; y += 0.15) path.push([cx - rr, y]);
  for (let k = 0; k <= 32; k++) { const a = Math.PI - (Math.PI * k) / 32; path.push([cx + rr * Math.cos(a), top - r + rr * Math.sin(a)]); }
  for (let y = top - r; y >= bot; y -= 0.15) path.push([cx + rr, y]);
  for (let k = 0; k + 1 < path.length; k++) {
    const [x0, y0] = path[k], [x1, y1] = path[k + 1], mx = (x0 + x1) / 2;
    if (mx < 0 || mx >= L) continue;
    const len = Math.hypot(x1 - x0, y1 - y0), piece = new THREE.Mesh(new THREE.BoxGeometry(len + 0.02, 0.07, 0.04), GOLD);
    piece.position.set(mx, (y0 + y1) / 2, 0.02); piece.rotation.z = Math.atan2(y1 - y0, x1 - x0); g.add(piece);
  }
  if (bay.first) box(g, face, 0, 0.32, base, wallTop, 0, 0.07);                              // half-pilasters at the bay's ends
  if (bay.last) box(g, face, L - 0.32, L, base, wallTop, 0, 0.07);
}

/** A wall section's body by its variant: a blind arch recessed in it, a bridge face's coping alone, or the plain wall. */
function wallBody(g: THREE.Group, L: number, h: number, low: number, v?: string, bay?: Bay, railed = false) {
  if (bay && (v === 'blind' || v === 'blind-side')) { bayWall(g, L, h, low, bay, railed); return; }
  const cop = copeFace();
  if (v === 'bridge') { box(g, cop, 0, L, yOf(h - COP), yOf(h + PROUD), -copeIn(railed), COP_OUT); return; }   // the arch under it draws the wall
  if (v !== 'blind') { retain(g, L, h, low, railed); return; }
  // a blind arch (the court's sea walls; docs/reference/court-kit/court-sea-paintover.png): tall and narrow, up to four
  // times its width, high under the coping, recessed 0.25 u, with a sill, a thin gold moulding, and flat pilasters
  const face = wallFace(), R = 0.25, base = yOf(low) - 0.4, wallTop = yOf(h - COP);
  const r = Math.max(0.25, (L - yOf(0.6)) / 2), cx = L / 2, top = wallTop - yOf(0.8);
  const bot = Math.max(yOf(low + 1.5), top - r * 2 * 4);   // down to a base course 1.5 m over the lower floor, at most 4 times its width tall
  box(g, cop, 0, L, wallTop, yOf(h + PROUD), -copeIn(railed), COP_OUT);                                    // the coping
  const front = new THREE.Shape([new THREE.Vector2(0, base), new THREE.Vector2(L, base), new THREE.Vector2(L, wallTop), new THREE.Vector2(0, wallTop)]);
  front.holes.push(archPath(new THREE.Path(), cx, r, bot, top));
  slab(g, front, R, -R, face);                                                                     // the face, the arch cut through it
  box(g, face, 0, L, base, wallTop, -0.45, -R);                                                    // the wall behind: the recess's back
  box(g, cop, cx - r - 0.1, cx + r + 0.1, bot - 0.14, bot, -R, 0.1);                              // the sill
  const ring = archPath(new THREE.Shape(), cx, r + 0.07, bot, top + 0.07, false) as THREE.Shape;
  ring.lineTo(cx + r, bot); ring.lineTo(cx + r, top - r); ring.absarc(cx, top - r, r, 0, Math.PI, false); ring.lineTo(cx - r, bot); ring.lineTo(cx - r - 0.07, bot);
  slab(g, ring, 0.04, 0, GOLD);                                                                    // the gold moulding round it
  box(g, face, 0, 0.32, base, wallTop, 0, 0.07); box(g, face, L - 0.32, L, base, wallTop, 0, 0.07);   // half-pilasters at its ends
}
/**
 * A level crossing water on arches (arch.through): one face from (x, y) to (x2, y2), the other `depth` along (nx, ny);
 * n segmental arches springing 0.3 m over the water at `low`, crowned 0.4 m under the deck at h. One outline with the
 * arches as holes, extruded through the depth: both faces, the piers and the barrel soffits at once, in ashlar; a
 * voussoir ring on each face. The water runs on under it (kit-water, open at the arch's mouths).
 */
function archThrough(it: Inst & { nx?: number; ny?: number; depth?: number; mat?: string }): THREE.Group {
  const span = Math.hypot(it.x2! - it.x, it.y2! - it.y), D = it.depth ?? 4, nx = it.nx ?? 0, ny = it.ny ?? 1;
  let ox = it.x, oy = it.y, dx = (it.x2! - it.x) / span, dy = (it.y2! - it.y) / span;
  if (Math.abs(-dy - nx) + Math.abs(dx - ny) > 0.5) { ox = it.x2!; oy = it.y2!; dx = -dx; dy = -dy; }   // keep the frame right-handed (z = x × y)
  const g = new THREE.Group(); g.matrixAutoUpdate = false;
  g.matrix.makeBasis(new THREE.Vector3(dx, 0, dy), new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, 0, ny)).setPosition(ox, 0, oy);
  const n = Math.max(1, it.n ?? 1), pier = 0.8, edge = 0.3, ow = (span - 2 * edge - (n - 1) * pier) / n;
  const under = yOf(it.low!) - 0.4, deck = yOf(it.h) - 0.02, spring = yOf(it.low! + 0.3), crown = yOf(it.h - 0.4);
  const body = new THREE.Shape([new THREE.Vector2(0, under), new THREE.Vector2(span, under), new THREE.Vector2(span, deck), new THREE.Vector2(0, deck)]);
  const rings: THREE.Shape[] = [];
  for (let k = 0; k < n; k++) {
    const x0 = edge + k * (ow + pier), a = ow / 2, cx = x0 + a;
    let rise = Math.max(0.2, crown - spring), ys = spring;
    if (rise > a) { ys = crown - a; rise = a; }                        // no taller than a half circle: straight jambs below it
    const R = (a * a + rise * rise) / (2 * rise), cy = ys + rise - R, th = Math.atan2(ys - cy, a);
    // (the hole stays inside the outline, its foot just under the water: a hole crossing its outline breaks the triangulation)
    const foot = under + 0.12, hole = new THREE.Path(); hole.moveTo(x0, foot); hole.lineTo(x0, ys); hole.absarc(cx, cy, R, Math.PI - th, th, true); hole.lineTo(x0 + ow, foot); hole.lineTo(x0, foot);
    body.holes.push(hole);
    // the voussoirs: a band round the arch, 0.35 u deep
    const W = 0.35, ring = new THREE.Shape(), Ro = R + W, tho = Math.asin(Math.max(-1, Math.min(1, (ys - cy) / Ro)));
    ring.moveTo(cx - Math.cos(tho) * Ro, ys); ring.absarc(cx, cy, Ro, Math.PI - tho, tho, true); ring.lineTo(cx + a, ys); ring.absarc(cx, cy, R, th, Math.PI - th, false); ring.lineTo(cx - Math.cos(tho) * Ro, ys);
    rings.push(ring);
  }
  slab(g, body, D, 0, wallFace());
  for (const ring of rings) { slab(g, ring, 0.06, -0.06, copeFace()); slab(g, ring, 0.06, D, copeFace()); }
  return g;
}
/** The faces of the arches being built, in world u: water is open there (no foam) and floors grow no rock side over them. */
const ARCH_FACES: number[][] = [];
/** The wall sections with a blind arch cut in them: no rock side there either (it would fill the recess). */
const BLIND_SEGS: number[][] = [];
/** The cliff faces cut by people (cliff.face `cut`): the floor on top draws no side along them, since the natural rock over the cut lies back under it (cliffFace). */
const CUT_SEGS: number[][] = [];
const onArchFace = (ax: number, ay: number, bx: number, by: number) => onSegs(ARCH_FACES, ax, ay, bx, by);
/** The lips of the falls being built: [ax, ay, bx, by, the upper water's height (m)]. The upper water is open there (it runs on over the lip) and flows toward it. */
const FALL_LIPS: number[][] = [];
/** Does the scene being built have kit-river.ts's water? */
let RIVERS = false;
/** The faces of a scene's arches, in world u: [ax, ay, bx, by], two per arch. */
export function archFacesOf(instances: Inst[]): number[][] {
  const out: number[][] = [];
  for (const it of instances) if (it.p.startsWith('arch.')) {
    const a = it as Inst & { nx?: number; ny?: number; depth?: number }, ex = (a.nx ?? 0) * (a.depth ?? 0), ey = (a.ny ?? 0) * (a.depth ?? 0);
    out.push([a.x, a.y, a.x2!, a.y2!], [a.x + ex, a.y + ey, a.x2! + ex, a.y2! + ey]);
  }
  return out;
}
/** The lips of a scene's falls: [ax, ay, bx, by, the upper water's height (m)] per section. */
export function fallLipsOf(instances: Inst[]): number[][] {
  const out: number[][] = [];
  for (const it of instances) if (it.p.startsWith('fall.') && it.pts) for (let i = 0; i + 1 < it.pts.length; i++) out.push([...it.pts[i], ...it.pts[i + 1], it.h]);
  return out;
}
/** A scene's falls for the ear (kit-fall.ts fallNear). */
export const fallLinesOf = (instances: Inst[]): FallLine[] => instances.flatMap((it) => (it.p.startsWith('fall.') && it.pts && it.low != null ? [{ pts: it.pts, drop: yOf(it.h) - yOf(it.low) }] : []));
/** Whether segment a-b lies along one of these (within a hair), as a floor's outline does along a face it bounds. */
export function onSegs(list: number[][], ax: number, ay: number, bx: number, by: number): boolean {
  for (const [px, py, qx, qy] of list) {
    const L = Math.hypot(qx - px, qy - py), ux = (qx - px) / L, uy = (qy - py) / L;
    const off = (x: number, y: number) => Math.abs((x - px) * uy - (y - py) * ux), at = (x: number, y: number) => (x - px) * ux + (y - py) * uy;
    if (off(ax, ay) < 0.06 && off(bx, by) < 0.06 && Math.min(at(ax, ay), at(bx, by)) > -0.06 && Math.max(at(ax, ay), at(bx, by)) < L + 0.06) return true;
  }
  return false;
}
/** Railing faces (kit-rail.ts) as a mesh in the railings' dressed stone, casting and taking shadow. */
function railMesh(faces: Face[]): THREE.Mesh {
  const m = new THREE.Mesh(geometry(faces), plainStone('dressed', RAIL_TINT));
  m.name = 'rail'; m.castShadow = m.receiveShadow = true;
  return m;
}
/** The railings' stone: the dressed trim stone, warmed to the sandstone the made balustrades wore. */
const RAIL_TINT = 0xf2d6b4;
/** Wall joints whose post a ramp's railing runs from or to (rampRail): drawn by their joint piece, which no wall run's own post repeats. */
const RAIL_POSTS = new Set<string>();
/** How far (m) a wall's railing stands in from the wall's edge line (its middle). */
const RAIL_IN = 0.15;
/** A balustrade's posts (flights, ramps): at most this far apart (m). */
const RAIL_EVERY = 2.4;
/**
 * Every parapet's railing, joined into whole runs along the walls (kit-rail.ts joinRuns), as a solid parapet under a
 * moulded coping, in pieces of a few metres so each is culled on its own. why: code/2026-12-19-railings-as-lines
 */
function wallRails(insts: Inst[]): THREE.Mesh[] {
  const segs: (RailSeg & { it: Inst })[] = [];
  for (const it of insts) {
    if (!/^(edge|sweep)\.parapet/.test(it.p) || it.x2 == null || it.low == null || UNDER_RAMP.has(it)) continue;
    const L = Math.hypot(it.x2 - it.x, it.y2! - it.y); if (L < 1e-4) continue;
    const dx = (it.x2 - it.x) / L, dy = (it.y2! - it.y) / L;
    segs.push({ a: [it.x, it.y], b: [it.x2, it.y2!], z: it.h + 0.05, out: [-dy, dx], it });
  }
  const out: THREE.Mesh[] = [];
  for (const r of joinRuns(segs)) {
    const keys = r.pts.map(([x, y]) => jkey(x, y));
    // (a post a ramp's rail borrows, or a pier a ramp buries: that joint's own, at this run's height, never a terrace above or below)
    const lent = (i: number) => (RAIL_POSTS.has(keys[i]) || PIERS_UNDER.has(keys[i])) && Math.abs((JOINTS.get(keys[i])?.h ?? r.z - 0.05) - (r.z - 0.05)) < 0.05;
    const raw = r.pts.map(([x, y]): RailPt => [x / M, y / M, r.z]);
    const s = simplify(raw, r.closed, lent), pts = inset(s.pts, RAIL_IN, r.closed);
    const borrowed = new Set(s.from.map((i, k) => (lent(i) ? k : -1)).filter((k) => k >= 0));
    const posts = [...new Set([...postPoints(pts, r.closed), ...borrowed])];
    const end = (k: number) => !r.closed && (k === 0 || k === pts.length - 1);
    for (const faces of railRun(pts, 'parapet', { closed: r.closed, posts, borrowed, postScale: (k) => (end(k) ? 1.2 : 1), piece: 6 })) if (faces.length) out.push(railMesh(faces));
  }
  return out;
}
// the joints of the kit being built, by corner: a balustrade runs to its piers' faces (buildKit fills it)
const JOINTS = new Map<string, Inst>();
// the ramps' sides against a wall (kit-ramp.ts), and what of those walls a ramp covers: rails and piers under it, and
// the walls it runs down along (no buttresses there)
const RAMP_HUGS = new Map<Inst, [Hug | null, Hug | null]>();
/** Each straight flight's paving family, for its tint (kit-steps.ts flightUpper), found as a scene is built. */
const FLIGHT_UPPER = new Map<Inst, string | undefined>();
const UNDER_RAMP = new Set<Inst>(), PIERS_UNDER = new Set<string>(), ALONG_RAMP = new Set<WallSeg>();
/**
 * Where a ramp's balustrade on a wall it rides meets that wall's own (by ramp, then side): the wall's pier it runs from
 * at the head and to at the foot (u along the ramp; null: the ramp's own pier), and the rail's line across the ramp (u,
 * the wall's rail line). The short wall cut across the head's corner is left out (RAMP_CORNERS), its piers with it.
 */
export const RAMP_RAILS = new Map<Inst, ({ from: number | null; to: number | null; c: number } | null)[]>();
const RAMP_CORNERS = new Set<Inst>(), RAMP_CORNERS_ENDS = new Set<string>();
/** A ramp head's corner a wall ends at, and the way of the ramp there (unit, u): the wall's end is cut along the head's line, square to it. `q`: the other end of the short wall cut across that corner. */
const HEAD_ENDS = new Map<string, WallEnd & { q: [number, number] }>();
/** A wall pier's turn where a ramp's rail now runs on straight from it (the corner cut across beside it left out). */
const PIER_TURN = new Map<string, number>();
const jkey = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
const RAIL_Z = -0.2, PIER_SET = 0.3;
function wall(g: THREE.Group, L: number, h: number, low: number, v?: string, door = false) {
  box(g, MAT.wall, 0, L, yOf(low) - 0.4, yOf(h), -0.6, 0);
  box(g, MAT.coping, 0, L, yOf(low) - 0.4, yOf(low) + yOf(0.5), -0.6, 0.08);              // a plinth course
  box(g, MAT.coping, 0, L, yOf(h) - yOf(0.35), yOf(h), -0.6, 0.15);                         // the cornice
  const mid = L / 2;
  if (door) { box(g, MAT.dark, mid - 0.7, mid + 0.7, yOf(low), yOf(low + 2.7), -0.1, 0.02); box(g, MAT.coping, mid - 0.9, mid + 0.9, yOf(low + 2.7), yOf(low + 3.0), -0.1, 0.1); }
  if (v === 'window') for (const fl of [low + 1.6, low + 4.6]) {
    box(g, MAT.dark, mid - 0.4, mid + 0.4, yOf(fl), yOf(fl + 1.5), -0.08, 0.02);
    box(g, MAT.coping, mid - 0.55, mid + 0.55, yOf(fl - 0.12), yOf(fl), -0.1, 0.12);
  }
}

/** Makers for classes of piece drawn by code outside this module (the map editor's buildings), by the class in an instance's `p`. */
const MAKERS: Record<string, (it: Inst) => THREE.Group | null> = {};
export function setPieceMaker(cls: string, make: (it: Inst) => THREE.Group | null) { MAKERS[cls] = make; }
/** One piece by itself, where it stands, for whoever draws a `live` one. */
export function pieceAlone(it: Inst): THREE.Group | null {
  const g = piece(it);
  if (g && it.scale && it.scale !== 1) g.scale.multiplyScalar(it.scale);
  return g;
}
/** Each shaded set piece's ground shade radius (u), from shadeRadii; 0: none. */
const SHADE_R = new Map<Inst, number>();
/** A shade cut below this share of its own radius is dropped. */
const SHADE_MIN = 0.35;
/**
 * Fills SHADE_R: each shaded set piece's own `shade`, cut to half the way to the nearest other one at about its height
 * so two never overlap (the discs are see-through and stack: a wood's overlapping discs went near-opaque navy).
 * why: code/2026-12-18-camera-side-ground
 */
function shadeRadii(instances: readonly Inst[]) {
  SHADE_R.clear();
  const own = instances.flatMap((it) => { const sh = KIT_PIECES[it.p]?.shade; return sh ? [{ it, r: (sh / 2) * M * (it.scale ?? 1) }] : []; });
  // neighbours by a coarse grid, so a map of hundreds of trees isn't n squared
  const C = 16, grid = new Map<string, typeof own>();
  for (const o of own) { const k = `${Math.floor(o.it.x / C)},${Math.floor(o.it.y / C)}`; (grid.get(k) ?? grid.set(k, []).get(k)!).push(o); }
  const maxR = Math.max(0, ...own.map((o) => o.r));
  for (const o of own) {
    let r = o.r;
    const gx = Math.floor(o.it.x / C), gy = Math.floor(o.it.y / C), reach = Math.ceil((o.r + maxR) / C);
    for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) for (const q of grid.get(`${gx + i},${gy + j}`) ?? []) {
      if (q === o || Math.abs(q.it.h - o.it.h) > 2) continue;
      const d = Math.hypot(q.it.x - o.it.x, q.it.y - o.it.y);
      if (d < o.r + q.r) r = Math.min(r, d / 2);
    }
    SHADE_R.set(o.it, r < SHADE_MIN * o.r ? 0 : r);
  }
}
function piece(it: Inst): THREE.Group | null {
  const [cls, kind, shape] = it.p.split('.');
  if (MAKERS[cls]) {
    // stood like a set piece: on its floor, local +z its front
    const g = MAKERS[cls](it);
    if (g) { g.position.set(it.x, yOf(it.h + (it.up ?? 0)), it.y); g.rotation.y = Math.atan2(Math.cos(it.rot), Math.sin(it.rot)); }
    return g;
  }
  if (KIT_PIECES[it.p]?.animal) return null;
  if (isDecal(it.p)) return null;   // a decal draws as a picture on the ground (setDecal), not as a piece
  if (it.p === 'ground.trample') return new THREE.Group().add(trampleMesh(it as Inst & TrampleRun, yOf));   // crushed flowers and prints (kit-trample.ts)
  if (cls === 'steps') return null;   // drawn with the steps runs (kit-steps.ts roundSteps)
  if (cls === 'ground') return null;   // painted into the ground (kit-ground.ts): worn paths
  if (KIT_PIECES[it.p]?.class === 'inlay') return inlay(it);
  if (cls === 'fall') return it.pts && it.low != null ? still(fallMesh(it.pts, yOf(it.h), yOf(it.low), TP_TIME, RIVERS)) : null;   // water pouring into lower water (kit-fall.ts)
  if (cls === 'cliff' && it.ravine) return null;   // drawn with the whole ravine (buildKit, kit-ravine.ts)
  if (cls === 'cliff' && it.cut && it.pts && it.low != null) return workedFace(it as Inst & { pts: number[][]; low: number; cut: CutWork });
  if (cls === 'cliff') return it.pts && it.low != null ? cliffFace(it.pts, it.h, it.low, !!it.inset, DRY_CLIFFS.has(it) ? CLIFF_FOOT.sink : CLIFF.sink, CLIFF_STOPS.get(it), !!it.gully) : null;   // a sea cliff laid from the cliff kit
  if (cls === 'pipe') return it.pts ? pipeMesh(it as Inst & PipeRun, yOf, pipeMats()) : null;   // a conduit pipe drawn along its route (kit-pipe.ts)
  if (cls === 'fence') return (it as Inst & FenceRun).spans ? fenceMesh(it as Inst & FenceRun, fenceArt()) : null;   // a wall or fence run, fitted from parts made in code (kit-fence.ts)
  if (cls === 'glyph') return it.pts ? glyphPick(it as Inst & GlyphRun, yOf) : null;   // a glyph path: its hidden copy for picking (all runs draw as one mesh, below)
  if (kind === 'steps' && (cls === 'edge' || cls === 'sweep')) return null;   // drawn with its whole run (buildKit, kit-steps.ts)
  if (cls === 'edge' || cls === 'sweep') {
    const g = edgeFrame(it), L = it.len!, low = it.low!;
    const drop = it.h - low;
    // a made retaining wall: its top course with the coping, then plain courses stacked down past the lower floor
    // (every other one mirrored, so the joints don't line up), never stretched
    let madeRetain = false;
    const niche = it.v === 'niche' && ART.niche;
    // (with an ashlar texture the wall is a plain shape wearing it, so its courses never repeat at a seam; a niche stays made)
    const shaped = it.v === 'blind' || it.v === 'blind-side' || vOf(it) === 'bridge';   // shaped by code: a blind arch in the wall, or a bridge face (the arch draws below)
    // a plain section: drawn with its whole run as masonry (buildKit, kit-masonry.ts)
    if (isMasonry(it)) madeRetain = true;
    else if ((kind === 'retain' || kind === 'parapet') && drop >= 0.3 && !shaped && (!TEX.ashlar || niche) && art(g, niche ? 'niche' : 'retain-top', 0, yOf(it.h), L / 2)) {
      madeRetain = true;
      if (TEX.ashlar || wallStone(false)) box(g, wallFace(), 0, L, yOf(low) - 0.4, yOf(it.h) - 2.0, -0.45, 0);   // under a niche: the textured wall, as beside it
      else for (let y = yOf(it.h) - (niche ? 2.0 : 1.1), k = 0; y > yOf(low) - 0.4; y -= 0.78, k++) {
        if (k % 2) art(g, 'retain-course', L, y, -L / 2); else art(g, 'retain-course', 0, y, L / 2);
      }
    }
    if (kind === 'retain') { if (!madeRetain) wallBody(g, L, it.h, low, vOf(it), BAYS.get(segKey(it))); }
    else if (kind === 'parapet') {
      // (its railing is drawn with its whole run along the wall: wallRails)
      if (!madeRetain) wallBody(g, L, it.h, low, vOf(it), BAYS.get(segKey(it)), true);
    }
    else if (kind === 'kerb') {
      // laid as blocks, all a scene's kerbs at once (buildKit, kit-road.ts, mortar bed and all): the piece itself is
      // only what a click on its blocks finds, hidden inside their bed
      if (kerbMat()) box(g, JOINT, 0, L, yOf(low) - 0.1, yOf(it.h) - 0.02, -KIT_OPTS.kerbW + 0.04, 0.01);
      else if (TEX.kerb || !art(g, 'kerb', 0, yOf(it.h), L / 2)) box(g, TEX.kerb ?? MAT.kerb, 0, L, yOf(low) - 0.1, yOf(it.h), -KERB_W, 0);
    }
    else if (kind === 'wall') wall(g, L, it.h, low, it.v, shape === 'door');
    return g;
  }
  if (cls === 'joint') {
    if (PIERS_UNDER.has(jkey(it.x, it.y))) return null;   // buried by a ramp riding on its wall
    // (a pier a ramp's rail now runs on straight from: turned square to the wall, set back on its line as the wall's others)
    const turn = PIER_TURN.get(jkey(it.x, it.y)), set: [number, number] = turn == null ? [it.ox ?? 0, it.oy ?? 0] : [Math.sin(turn - Math.PI / 2) * PIER_SET, -Math.cos(turn - Math.PI / 2) * PIER_SET];
    const g = new THREE.Group(); g.position.set(it.x + set[0], 0, it.y + set[1]); g.rotation.y = -(turn ?? it.rot);
    const y = yOf(it.h);
    // a wall's posts stand where its railing's run puts them (wallRails); a joint draws its own only where a ramp's railing runs from it
    if (kind === 'pier' || kind === 'newel') {
      if (!RAIL_POSTS.has(jkey(it.x, it.y))) return null;
      const f: Face[] = []; railPost(0, 0, it.h + 0.05, 0, 1, true, f); g.add(railMesh(f));
      return g;
    }
    if (kind === 'pilaster') box(g, MAT.coping, -0.3, 0.3, yOf(it.low ?? it.h - 7) - 0.4, y - yOf(0.35), -0.3, 0.3);
    return g;
  }
  if (cls === 'connector') {
    // a flight: treads from the head out, and a cheek wall each side whose coping follows the steps
    const g = new THREE.Group(), L = it.len!, n = it.n!, W = Math.hypot(it.x2! - it.x, it.y2! - it.y);
    const ax = (it.x2! - it.x) / W, ay = (it.y2! - it.y) / W, ox = it.dx!, oy = it.dy!;
    g.matrixAutoUpdate = false;   // local: x across (head start to end), z out along the flight, y up
    g.matrix.makeBasis(new THREE.Vector3(ax, 0, ay), new THREE.Vector3(0, 1, 0), new THREE.Vector3(ox, 0, oy)).setPosition(it.x, 0, it.y);
    const rise = (it.h - it.low!) / n, go = L / n;
    if (it.style === 'ramp') {
      // a ramp (a sloped road): one slab from the head down to the foot, paved as the ground at its foot (it.mat): a laid
      // style's stones are found by position over the ground (kit-stones.ts), so the foot's own stones carry up the slope;
      // a low kerb of worn stone each side
      const drop = yOf(it.h - it.low!), len = Math.hypot(L, drop), tilt = Math.atan2(drop, L);
      // against a wall a side's paving runs on to it (kit-ramp.ts), and that side has no kerb
      const hug = RAMP_HUGS.get(it) ?? [null, null], e0 = hug[0] ? hug[0].d - 0.06 : 0, e1 = hug[1] ? hug[1].d - 0.06 : 0;   // (short of the fill's face, so the two never fight)
      const slab = new THREE.Mesh(new THREE.BoxGeometry(W + e0 + e1, 0.6, len), floorMat(it.mat ?? 'road'));
      // (a side that rampSides covers is buried, and left out, and so are both ends of a ramp in open ground: seen edge on such a face wins over what lies on it, as a line of dots)
      const buried = hug.map((h) => !!h && h.kind !== 'bank');
      if (buried[0] || buried[1] || it.bare) { const g0 = slab.geometry, idx = [...g0.index!.array]; g0.setIndex([...(buried[1] ? [] : idx.slice(0, 6)), ...(buried[0] ? [] : idx.slice(6, 12)), ...idx.slice(12, it.bare ? 24 : 36)]); g0.clearGroups(); }
      const at = rampSlab(L, drop, 0.6);
      slab.position.set((W + e1 - e0) / 2, (yOf(it.h) + yOf(it.low!)) / 2 + at.y - 0.005, at.z); slab.rotation.x = tilt;
      slab.receiveShadow = true; slab.userData.slab = true; g.add(slab); splitBaked(slab);   // (slab: relief.ts bends it as a floor, its kerbs too)
      for (const x of [hug[0] ? NaN : -0.25, hug[1] ? NaN : W + 0.25]) {
        if (Number.isNaN(x)) continue;
        const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.75, len), TEX.tread ?? TEX.kerb ?? MAT.kerb);
        kerb.position.set(x, (yOf(it.h) + yOf(it.low!)) / 2 - 0.02, L / 2); kerb.rotation.x = tilt;
        kerb.castShadow = kerb.receiveShadow = true; kerb.userData.slab = true; g.add(kerb);
      }
      rampSides(g, it, W, L);
      return g;
    }
    if (it.style === 'rock') {
      const cut = rockSteps(W, L, yOf(it.h), yOf(it.low!));
      for (const [geo, mat] of [[cut.wet, floorMat('skerry')], [cut.dry, floorMat('skerry-dry')]] as const) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m); }
      return g;
    }
    // the head sill: the terrace's edge stone across the flight (a row of made treads level with the terrace, if made)
    // treads: made tread modules, unless there is a tread texture: then plain steps wearing it, one texture across all
    const madeTreads = !!ART.tread && !TEX.tread, treadMat = TEX.tread ?? MAT.stone;
    if (madeTreads) { for (let m = -0.6; m < W + 0.6 - 0.01; m += (W + 1.2) / Math.ceil((W + 1.2) / 2)) { art(g, 'tread', m, yOf(it.h) + 0.01, (W + 1.2) / Math.ceil((W + 1.2) / 2) / 2); g.children[g.children.length - 1].position.z = 0.0; } }
    else box(g, TEX.tread ?? MAT.coping, -0.6, W + 0.6, yOf(it.h - rise) - 0.1, yOf(it.h + PROUD * 0.4), -0.45, 0.05);
    for (let k = 0; k < n; k++) {
      // the last tread's top is the lower floor's own height: sunk a hair so it never fights the floor it meets (pin p36)
      const top = yOf(it.h - (k + 1) * rise) - (k === n - 1 ? 0.012 : 0);
      box(g, treadMat, 0, W, yOf(it.low!) - 0.4, madeTreads ? top - 0.3 : top, k * go, (k + 1) * go);
      if (g.children.length) g.children[g.children.length - 1].userData.course = k;
      if (madeTreads && k < n - 1) { for (let m = 0; m + 1.99 < W; m += 2) art(g, 'tread', m, top, 1, 1); g.children.slice(-Math.round(W / 2)).forEach((o) => { o.position.z = (k + 1) * go - 0.06; }); }
      else if (!TEX.tread && k < n - 1) box(g, MAT.coping, 0, W, top - 0.05, top + 0.008, k * go - 0.05, k * go + 0.08);   // proud of the tread it lies on, not coplanar   // a nosing (a textured tread shows its own edge)
    }
    // (laid again in the steps runs' dressed stone, tinted as they are: inBuildingStone)
    // (the sill, treads and nosings: every mesh so far; casting no shadow on themselves, as the runs: kit-steps.ts stepRuns)
    if (!madeTreads) for (const o of g.children) if ((o as THREE.Mesh).isMesh) { o.userData.tread = FLIGHT_UPPER.get(it) ?? ''; o.castShadow = false; }
    const sl = yOf(it.h - it.low!) / L, topAt = (z: number) => yOf(it.h + 0.1) - sl * z;
    // the cheek walls: made courses (retain-top, retain-course) unless there is an ashlar texture, then a plain wall
    // wearing it; a balustrade on top (kit-rail.ts)
    const madeWalls = !!(ART['retain-top'] && ART['retain-course']) && !TEX.ashlar;
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? -0.6 : W, x1 = x0 + 0.6, cx = x0 + 0.3, Z = new THREE.Vector3(side, 0, 0);
      // left (side -1) runs from the head down; right runs from the foot up, so neither side is mirrored inside out
      const along = (z0: number, z1: number, len: number) => (side < 0 ? new THREE.Vector3(0, -sl, 1) : new THREE.Vector3(0, sl, -1)).multiplyScalar((z1 - z0) / len);
      const start = (z0: number, z1: number) => (side < 0 ? z0 : z1);
      if (madeWalls) {
        const nm = Math.max(1, Math.ceil(L / 2)), lm = L / nm;
        for (let i = 0; i < nm; i++) {
          const z0 = i * lm, z1 = z0 + lm, zs = start(z0, z1), wx = side < 0 ? x0 + 0.06 : x0 + 0.54;
          artBasis(g, 'retain-top', along(z0, z1, 2), Z, new THREE.Vector3(wx, topAt(zs), zs));
          for (let y = topAt(zs) - 1.1; y > yOf(it.low!) - 1.6 - sl * lm; y -= 0.78) artBasis(g, 'retain-course', along(z0, z1, 2), Z, new THREE.Vector3(wx, y, zs));
        }
      } else {
        // a plain cheek: up to the coping line under the balustrade
        const cap = 0.1;
        cheekWall(g, it, side, W, L, cap);
        const len = Math.hypot(L + 0.1, yOf(it.h - it.low!)), cop = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, len), copeFace());
        cop.position.set((x0 + x1) / 2, (yOf(it.h + cap) + yOf(it.low! + cap) - sl * 0.1) / 2 + 0.02, (L + 0.1) / 2);
        cop.rotation.x = Math.atan2(yOf(it.h - it.low!), L + 0.1); cop.castShadow = true; g.add(cop);
      }
      // the balustrade down the cheek's coping, a post at each joint about RAIL_EVERY apart, a newel on the ground at the foot
      // (in the flight's own frame: x across, z down it, y up; as plan metres (x, z) and height (y))
      const at = (z: number): RailPt => [cx / M, z / M, (topAt(z) + yOf(0.02)) / M];
      const run = spans(at(0), at(L - 0.4), RAIL_EVERY), last = run.length - 1, f: Face[] = [];
      for (const faces of railRun(run, 'balustrade', { posts: run.map((_, i) => i).slice(1), borrowed: new Set([last]) })) f.push(...faces);   // (its head: an end face against the terrace's own post)
      railPost(cx / M, (L - 0.4) / M, it.low!, 0, 1.2, true, f);
      g.add(railMesh(f));
    }
    return g;
  }
  if (cls === 'setpiece') {
    // a unique made piece on its footprint (a tower, the armillary): its model if made, else a stone stand-in of its
    // footprint and height (kit.json, given by setKitPieces) on a slightly wider plinth
    // (built from its floor up, at the group's origin, so an instance's scale grows it from where it stands)
    const g = new THREE.Group(), y = 0;
    g.position.set(it.x, yOf(it.h + (it.up ?? 0)), it.y); g.rotation.y = Math.atan2(Math.cos(it.rot), Math.sin(it.rot));   // local +z is the front
    const k = KIT_PIECES[it.p] ?? { shape: 'box', footprint: [2, 2], height: 4 };
    if (it.p === 'setpiece.grass-long' && GROUND_U.grOn.value) return g;   // long grass is painted into the ground (kit-ground.ts), not grown as cards
    if (k.grow) return growInto(g, k.grow, seedOf(it), y);
    const wood = woodTree(it.p, (it as { tint?: string }).tint);
    if (wood) { shadeUnder(g, k, it, y); return growInto(g, wood, seedOf(it), y); }
    if (k.wheel) { const w = millWheel(k.wheel, M, WHEEL_WOOD()); g.add(w); findSpinners(w); return g; }
    // vines grown round its structure (world/overgrowth.ts), their level settable by its scene id (setOvergrowth)
    const slot = k.overgrowth && it.src ? overgrowthSlot(it.src, k.overgrowth.level ?? 1) : undefined;
    if (slot !== undefined) { const v = sourceOvergrowth(k.overgrowth!, seedOf(it), slot); v.scale.setScalar(M); v.position.y = y; g.add(v); }
    if (kind === 'battery-well') {   // built in code, whole; the battery's state moves it (view3d/battery.ts)
      const well = new BatteryWell();
      g.add(well.group); g.userData.well = well;
      return g;
    }
    if (kind === 'battery-tower') { g.add(...batteryTower(towerMats()).children); return g; }   // built in code, in the walls' stone
    if (art(g, kind, 0, y)) { shadeUnder(g, k, it, y); return g; }
    const [w, d] = k.footprint ?? [2, 2], H = yOf(k.height ?? 4), P = yOf(0.35);
    const solid = (sx: number, sz: number, y0: number, y1: number, m: THREE.Material) => {
      if (k.shape === 'round') {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, y1 - y0, 40), m);
        c.scale.set(sx, 1, sz); c.position.y = (y0 + y1) / 2; c.castShadow = c.receiveShadow = true; g.add(c);
      } else box(g, m, -sx / 2, sx / 2, y0, y1, -sz / 2, sz / 2);
    };
    solid(w * 1.12, d * 1.12, y - 0.1, y + P, PROP.coping);              // the plinth
    solid(w, d, y + P, y + H, PROP.stone);                                // the body
    solid(w * 1.06, d * 1.06, y + H - yOf(0.3), y + H, PROP.coping);      // a cornice, so its top reads
    box(g, MAT.dark, -Math.min(w, 1.4) / 2, Math.min(w, 1.4) / 2, y + P, y + P + Math.min(H * 0.4, yOf(2.6)), d / 2 - 0.05, d / 2 + 0.02);   // a door: its front
    return g;
  }
  if (cls === 'dress') return kind === 'reeds' || kind === 'sedge' ? new THREE.Group() : dressPiece(it, kind);   // (those are drawn with the river's plants: plantsOf)
  if (cls === 'vine') return vinePiece(it);
  if (cls === 'arch') return archThrough(it);
  if (cls === 'vignette') {
    const g = new THREE.Group(), y = yOf(it.h);
    g.position.set(it.x, 0, it.y); g.rotation.y = Math.atan2(Math.cos(it.rot), Math.sin(it.rot));   // local +z is the front
    if (kind === 'bench-planter') {
      box(g, MAT.wood, -1.0, 1.0, y + yOf(0.4), y + yOf(0.47), -0.3, 0.3); box(g, MAT.wood, -1.0, 1.0, y + yOf(0.47), y + yOf(0.9), -0.35, -0.27);
      for (const sx of [-0.85, 0.85]) box(g, MAT.metal, sx - 0.05, sx + 0.05, y, y + yOf(0.4), -0.25, 0.25);
      for (const sx of [-1.55, 1.55]) {
        box(g, PROP.stone, sx - 0.4, sx + 0.4, y, y + yOf(0.6), -0.4, 0.4);
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), MAT.leaf); b.position.set(sx, y + yOf(0.6) + 0.35, 0); b.castShadow = true; g.add(b);
      }
    }
    if (kind === 'lamp') {
      box(g, MAT.metal, -0.08, 0.08, y, y + yOf(3.0), -0.08, 0.08); box(g, MAT.metal, -0.2, 0.2, y, y + yOf(0.3), -0.2, 0.2);
      box(g, new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc870, emissiveIntensity: 0.6 }), -0.18, 0.18, y + yOf(3.0), y + yOf(3.45), -0.18, 0.18);
    }
    return g;
  }
  return null;
}

// a floor's sides, down to the ground, in rock: where an edge has no piece (an 'open' edge: a cliff, a bank) this is
// what shows; elsewhere the edge's piece stands in front of it (the offset keeps a wall face drawn over a side in its plane)
const SIDE = decalable(new THREE.MeshStandardMaterial({ color: 0x7d7468, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }));
/**
 * A side's rock: the rock tile world-mapped, toned to the cliff kit's own rock (cliff-run's colour over the tile's,
 * linear means), so a side that shows past the rock run reads as more of it; with the earth top a lawn's side carries
 * (aSoil, LIP_EARTH). The same offset as SIDE, so a wall's face still draws over a side in its plane.
 * why: code/2026-12-17-cliff-backing
 */
const SIDE_TONE: [number, number, number] = [0.92, 0.87, 1.3];
/**
 * The cliff rock tile (content/generated/textures/cliff-rock.png): painted by Astra from crops of the rock run, so a side
 * that shows between the run's columns reads as the same painted sandstone; its height in the alpha (the painting's
 * own value, softened). How big a tile is (u; the painted faces as broad as the run's), how strongly its height bends
 * the shading, and how much a side is lifted (a side stands in the run's shade, so it read darker and browner than the
 * run's lit faces). With it a side takes no SIDE_TONE (it is painted in the run's own hue). ?relief=0 draws the old rock tile instead.
 * why: code/2026-12-17-cliff-side-relief
 */
export const CLIFF_ROCK = { tile: 12, bump: 3, lift: 1.14 };
/** Bends a side's normal by the cliff tile's height (in tpC's alpha), from its screen-space slope: no extra sample. */
function cliffBump(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const prev = m.onBeforeCompile, key = programKey(m);
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nfloat crH = 0.0;')
      .replace('diffuseColor *= tpC;', 'crH = tpC.a; tpC.a = 1.0;\ndiffuseColor *= tpC;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    // the height's slope across the screen, laid onto the surface (Mikkelsen's bump step with unnormalised screen
    // derivatives, so the bump is per world u and holds at any zoom); fades under the earth top
    vec2 crD = vec2(dFdx(crH), dFdy(crH)) * ${CLIFF_ROCK.bump.toFixed(2)} * (1.0 - smoothstep(0.0, 1.0, vTpSoil));
    vec3 crSx = dFdx(-vViewPosition), crSy = dFdy(-vViewPosition), crR1 = cross(crSy, normal), crR2 = cross(normal, crSx);
    float crDet = dot(crSx, crR1) * faceDirection;
    normal = normalize(abs(crDet) * normal - sign(crDet) * (crD.x * crR1 + crD.y * crR2));
  }`);
  };
  m.customProgramCacheKey = () => key() + `crb${CLIFF_ROCK.bump}`;
  return m;
}
/**
 * The shade a floor's side takes close to the rock run in front of it, so the line where the two meet is a soft crease,
 * not a ruled cut. The rock map is blurred, so it climbs past the side a little before the rock itself does: how far
 * out of the side (the model's u, before its depth is squeezed) it stands where the shade starts and where it is full,
 * and the colour the side is multiplied by there.
 * why: code/2026-12-21-cliff-contact-shade
 */
export const ROCK_CONTACT = { from: -0.3, to: 1.4, tone: [0.55, 0.46, 0.54] };
let rockMap: THREE.DataTexture | null = null;
const ROCK_MAP = { value: null as THREE.Texture | null };
/** The rock run's depth map (kit-cliff.ts cliffDepthMap), made once from its model. */
function makeRockMap(): void {
  const art = ART['cliff-run'];
  if (rockMap || !art) return;
  const tri: number[] = [], v = new THREE.Vector3(), { W, H, none } = CLIFF_MAP;
  art.updateMatrixWorld(true);
  const inv = art.matrixWorld.clone().invert();
  art.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry, p = g.getAttribute('position'), n = g.index?.count ?? p.count, to = inv.clone().multiply(m.matrixWorld);
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, g.index ? g.index.getX(i) : i).applyMatrix4(to); tri.push(v.x, v.y, v.z); }
  });
  const D = cliffDepthMap(tri), px = new Uint8Array(W * H * 4);
  D.forEach((z, i) => { px[i * 4] = Math.round((Math.min(1, (z - none) / (-2 * none))) * 255); px[i * 4 + 3] = 255; });
  rockMap = new THREE.DataTexture(px, W, H);
  rockMap.minFilter = rockMap.magFilter = THREE.LinearFilter; rockMap.needsUpdate = true;
  ROCK_MAP.value = rockMap;
}
/** A side's material with ROCK_CONTACT's shade: reads each point's place on up to two copies of the run (aRockA, aRockB). */
function rockContact(m: THREE.MeshStandardMaterial): void {
  const prev = m.onBeforeCompile, key = programKey(m), { x, y, none } = CLIFF_MAP, f = (n: number) => n.toFixed(3);
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.uniforms.rcMap = ROCK_MAP;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aRockA, aRockB;\nvarying vec3 vRockA, vRockB;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRockA = aRockA; vRockB = aRockB;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRockA, vRockB;
uniform sampler2D rcMap;
float rcNear(vec3 p) {
  vec2 uv = vec2((p.x - ${f(x[0])}) / ${f(x[1] - x[0])}, (p.y - ${f(y[0])}) / ${f(y[1] - y[0])});
  if (uv.x < 0.0 || uv.x > 1.0 || p.z < ${f(none + 0.5)}) return 0.0;   // (past the run's end, or behind its back)
  float z = ${f(none)} * (1.0 - 2.0 * texture2D(rcMap, uv).r);
  return smoothstep(p.z + ${f(ROCK_CONTACT.from)}, p.z + ${f(ROCK_CONTACT.to)}, z);
}`).replace('#include <color_fragment>', `#include <color_fragment>
  diffuseColor.rgb *= mix(vec3(1.0), vec3(${ROCK_CONTACT.tone.map(f).join(', ')}), max(rcNear(vRockA), rcNear(vRockB)))
    * mix(vec3(1.0), vec3(${GULLY.tone.map(f).join(', ')}), smoothstep(0.0, 1.0, -vTpSoil));`);
  };
  m.customProgramCacheKey = () => key() + `rc${JSON.stringify(ROCK_CONTACT)}${JSON.stringify(GULLY)}`;
}
let sideTex: THREE.MeshStandardMaterial | null = null;
let crackMat: THREE.MeshStandardMaterial | null = null;
/** The same behind the green country's crags: dark and mossy, as it shows in the cracks between them. */
function crackSide(): THREE.MeshStandardMaterial | null {
  if (!crackMat && (crackMat = brokenRock({ ...KERB_ROCK, lift: 0.34 }))) { crackMat.side = THREE.DoubleSide; crackMat.polygonOffset = true; crackMat.polygonOffsetFactor = 2; crackMat.polygonOffsetUnits = 2; }
  return crackMat;
}
const SIDE_TEX = () => {
  const cliff = RELIEF_ON && RAW['cliff-rock'];
  if (!cliff && !RAW.rock) return null;
  if (turfOver()) return crackSide();
  if (!sideTex) {
    sideTex = cliff ? cliffBump(triplanar(cliff, TILE['cliff-rock'] ?? CLIFF_ROCK.tile, undefined, true, 0, -1, false, undefined, true))
      : triplanar(RAW.rock!, TILE.rock ?? 6, undefined, true, 0, -1, false, undefined, true);
    if (cliff) sideTex.color.setScalar(CLIFF_ROCK.lift); else sideTex.color.setRGB(...SIDE_TONE);
    rockContact(sideTex); inLandRock(sideTex, false, true);
    sideTex.side = THREE.DoubleSide; sideTex.polygonOffset = true; sideTex.polygonOffsetFactor = 2; sideTex.polygonOffsetUnits = 2;
  }
  return sideTex;
};
/** Every building volume's plan outline in a compiled scene (u): a cliff's foot keeps clear of them (kit-ground.ts). */
function buildingBlocks(data: KitData): number[][][] {
  const b = (data as KitData & { buildings?: { volumes?: { poly?: number[][] }[] }[] }).buildings ?? [];
  return b.flatMap((x) => (x.volumes ?? []).map((v) => v.poly ?? [])).filter((p) => p.length >= 3);
}
/** The houses in a look that stand on this scene's ground (kit-ground.ts homeYards). A four-cornered house's door is in its third wall, as every village shape is drawn; an open shed has none. */
function homesOf(data: KitData, look?: string): Home[] {
  const looks = new Set(data.instances.filter((it) => it.p.startsWith('building.') && it.look && (!look || it.look === look)).map((it) => it.src));
  const b = (data as KitData & { buildings?: { src?: string; arcades?: { vol?: string }[]; volumes?: { id?: string; poly?: number[][]; base?: number }[] }[] }).buildings ?? [];
  return b.filter((x) => looks.has(x.src)).flatMap((x): Home[] => {
    const on = (x.volumes ?? []).filter((v) => (v.base ?? 0) <= 0.05 && (v.poly?.length ?? 0) >= 3), polys = on.map((v) => v.poly!), p = polys[0];
    return p ? [{ polys, ...(p.length === 4 && !x.arcades?.some((a) => a.vol === on[0].id) ? { front: [p[2], p[3]] as const } : {}) }] : [];
  });
}
/** The cliff faces standing on the lawn (buildKit, from the ground map), which sink their rock deeper. */
const DRY_CLIFFS = new Set<Inst>();
/** Which ends of a cliff face stop short of its corner, for the faces with any (kit-cliff.ts cliffStops). */
const CLIFF_STOPS = new Map<Inst, [boolean, boolean]>();
/** A face's foot is on the lawn at its low floor's height (most of the points just out past its rock), not water. */
function cliffOnLawn(pts: number[][], low: number, inset: boolean): boolean {
  const F = groundFields();
  if (!F || pts.length < 2) return false;
  const out = cliffFront(inset) + 0.75, at = Math.fround(low);
  let lawn = 0, n = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], l = Math.hypot(bx - ax, by - ay) || 1;
    const x = (ax + bx) / 2 - ((by - ay) / l) * out, y = (ay + by) / 2 + ((bx - ax) / l) * out;
    const ci = Math.floor((x - F.x0) / 0.5), cj = Math.floor((y - F.y0) / 0.5);
    if (ci < 0 || cj < 0 || ci >= F.nx || cj >= F.ny) continue;
    const q = cj * F.nx + ci; n++;
    if (F.lawn[q] && F.top[q] === at) lawn++;
  }
  return n > 0 && lawn / n > 0.5;
}
let screeMat: THREE.MeshStandardMaterial | null = null;
/** The fallen stones' rock: the cliff tile at this many u a repeat (a stone shows a stone's worth of it, not a flat wash of a 12 u tile), lifted as the sides. */
/** u: the fallen stones are drawn in tiles this size, each its own mesh (culled out of view). */
const SCREE_TILE = 48;
function tiled(stones: readonly Scree[]): Iterable<Scree[]> {
  const tiles = new Map<string, Scree[]>();
  for (const st of stones) { const k = `${Math.floor(st.x / SCREE_TILE)},${Math.floor(st.y / SCREE_TILE)}`; (tiles.get(k) ?? tiles.set(k, []).get(k)!).push(st); }
  return tiles.values();
}
export const SCREE_ROCK = { tile: 4, lift: 1.12, warm: [1.08, 1.03, 0.94], moss: [0.26, 0.4, 0.12], mossK: 0.9, /** multiplied in at the foot of a ravine (aSoil -1) */ deep: [1, 1, 1], /** how far its colour goes to grey, 0 to 1 */ grey: 0 };
/**
 * The fallen stones' material (kit-scree.ts): the cliff's painted tile and its bump (as a side), at a stone's scale,
 * lit about as the rock run's ledges (a little warmer on top, CLIFF_LEDGE's cool undercuts) so a stone reads as a piece
 * fallen from it, and mossy on top (SCREE_ROCK.moss, in patches by the tile's own value).
 * Front faces only, cast into the shadow map like any stone.
 * why: code/2026-12-17-cliff-foot
 */
const SCREE_MAT = () => (screeMat ??= brokenRock(SCREE_ROCK));
let ravineMat: THREE.MeshStandardMaterial | null = null;
/** A ravine's leaning rock (kit-ravine.ts): the same broken rock at a cliff's scale, mossy only in patches of its ledges. */
export const RAVINE_ROCK = { ...SCREE_ROCK, tile: 15, lift: 1.3, warm: [1.32, 1.2, 1.0], mossK: 0.22, deep: [0.66, 0.74, 0.96] };
/** Its boulders, wet and bare: greyer than the banks, hardly any moss. */
const RIVER_ROCK = { ...SCREE_ROCK, tile: 5, lift: 1.1, warm: [1.0, 1.02, 1.04], mossK: 0.2, grey: 0.35 };
/** Rock standing out of a lawn (outcrop): weathered grey, moss in its tops. */
const LAWN_ROCK = { ...SCREE_ROCK, tile: 6, lift: 1.25, warm: [1.12, 1.08, 1.0], mossK: 0.55, grey: 0.6 };
/** The kerb round a dark town's houses: the dark stone of its street, moss in it. */
const KERB_ROCK = { ...LAWN_ROCK, tile: 5, lift: 0.66, warm: [1, 1, 1], grey: 0.85, moss: [0.1, 0.15, 0.06], mossK: 0.6 };
/** A rockslide's stones (rockslide): the cliff's own rock, freshly broken, so hardly any moss. */
const SLIDE_ROCK = { ...SCREE_ROCK, tile: 9, lift: 1.25, mossK: 0.12 };
let riverMat: THREE.MeshStandardMaterial | null = null, lawnRockMat: THREE.MeshStandardMaterial | null = null, townKerbMat: THREE.MeshStandardMaterial | null = null, flintMat: THREE.MeshStandardMaterial | null = null, slideMat: THREE.MeshStandardMaterial | null = null;
/** A land's bared rock along its low steps, and the blocks broken from it: no moss, and no undercut's cool shade. */
const SCARP_ROCK = { ...SCREE_ROCK, tile: 5, lift: 1.2, mossK: 0, warm: [1, 1, 1] };
let scarpMat: THREE.MeshStandardMaterial | null = null;
const SCARP_MAT = () => { if (!scarpMat && (scarpMat = brokenRock(SCARP_ROCK, true))) scarpMat.side = THREE.DoubleSide; return scarpMat; };
const RAVINE_MAT = () => (ravineMat ??= brokenRock(RAVINE_ROCK)), RIVER_MAT = () => (riverMat ??= brokenRock(RIVER_ROCK));
/** The cliff's painted rock on loose or broken stone, drawn as K says, or in the land's own stone (land-look.ts). `rim`: turf bites into its upper edge. */
function brokenRock(K: typeof SCREE_ROCK, rim = false): THREE.MeshStandardMaterial | null {
  const cliff = RAW['cliff-rock'] ?? RAW.rock;
  if (!cliff) return null;
  const m = triplanar(cliff, K.tile, undefined, true, 0, -1, false, undefined, true);
  if (RAW['cliff-rock']) cliffBump(m);
  m.color.setScalar(K.lift);
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey, L = CLIFF_LEDGE, v = (a: number[]) => `vec3(${a.map((x) => x.toFixed(3)).join(', ')})`;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { vec3 clN = normalize(vTpNrm);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.35, 0.5, 0.15))) * vec3(1.04, 1.0, 0.92), ${K.grey.toFixed(2)});
  diffuseColor.rgb *= mix(vec3(1.0), ${v(K.warm)}, smoothstep(${L.top[0].toFixed(2)}, ${L.top[1].toFixed(2)}, clN.y)) * mix(vec3(1.0), ${v(L.under)}, smoothstep(0.2, 0.6, -clN.y)) * mix(vec3(1.0), ${v(K.deep)}, smoothstep(0.0, 1.0, -vTpSoil));
  float scMn = 0.5 + 0.25 * sin(vTpPos.x * 2.7 + 1.7 * sin(vTpPos.z * 3.1)) + 0.25 * sin(vTpPos.z * 2.3 + 1.3 * sin(vTpPos.x * 1.9));
  float scMoss = smoothstep(0.0, 0.45, clN.y) * smoothstep(0.3, 0.55, scMn);
  diffuseColor.rgb = mix(diffuseColor.rgb, ${v(K.moss)} * (0.7 + 0.6 * tpC.g), scMoss * ${K.mossK.toFixed(2)}); }`);
  };
  m.customProgramCacheKey = () => key.call(m) + `scree${JSON.stringify(CLIFF_LEDGE)}${JSON.stringify(K)}`;
  return inLandRock(m, rim);
}
/** A lawn's side's earth top (m): how deep it hangs, least and most, broken point by point along the edge. */
export const SIDE_EARTH: [number, number] = [0.25, 0.6];
/** aRockA/B where no rock stands: off the depth map, so no shade. */
const NO_ROCK = 1e3;
/** A hash of two numbers, 0..1. */
const hash2 = (x: number, y: number) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
/** How deep (u) a lawn's side's earth hangs at (x, y), held inside the side's height. */
const earthAt = (x: number, y: number, tall: number) => Math.min(tall * 0.7, (SIDE_EARTH[0] + (SIDE_EARTH[1] - SIDE_EARTH[0]) * hash2(x * 1.37, y * 2.11)) * M);
/**
 * A floor's sides (rings in u, top and bottom in three's y). A lawn's (`earth`) carry a band of earth under the top,
 * its foot broken at each corner and mid-edge, fading into the rock below (aSoil from 1.5 to 0), so where the rock run
 * doesn't cover a lawn's edge the lawn still stands on earth over rock, not on a flat slab. `rock`: the copies of the
 * rock run along this floor's cliffs, which shade the side where they come close (rockContact). `bank`: a low bank
 * (kit-bank.ts), earth all the way down.
 */
type Bank = { foot: (ax: number, ay: number, bx: number, by: number) => number | null; pinned: (x: number, y: number) => boolean; /** the bank itself is drawn elsewhere (kit-river.ts) */ own?: boolean };
export function sides(rings: number[][][], top: number, bottom: number, earth = false, rock: readonly RockView[] = [], bank: Bank | null = null): THREE.Mesh | null {
  if (top - bottom < 0.02) return null;
  // a low bank's edges (kit-bank.ts) are drawn as its earth, below
  const bankFoot = (ax: number, ay: number, bx: number, by: number) => (onArchFace(ax, ay, bx, by) ? null : bank!.foot(ax, ay, bx, by));
  const pos: number[] = [], soil: number[] = [], rockA: number[] = [], rockB: number[] = [], tall = top - bottom;
  let along: RockView[] = [];   // the rock along the edge being laid
  // a span of side from (a) to (b), each with its top and foot height (three's y), its top aSoil s and its foot's 0
  const quad = (ax: number, ay: number, at: number, ab: number, bx: number, by: number, bt: number, bb: number, s: number, foot = 0) => {
    pos.push(ax, at, ay, bx, bt, by, bx, bb, by, ax, at, ay, bx, bb, by, ax, ab, ay);
    soil.push(s, s, foot, s, foot, foot);
    for (const [arr, v] of [[rockA, along[0]], [rockB, along[1]]] as [number[], RockView | undefined][]) {
      if (!v) { for (let k = 0; k < 18; k++) arr.push(NO_ROCK); continue; }
      const a0 = v.at(ax, ay, at), b0 = v.at(bx, by, bt), b1 = v.at(bx, by, bb), a1 = v.at(ax, ay, ab);
      arr.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1);
    }
  };
  for (const ring of rings) for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length];
    if (onArchFace(ax, ay, bx, by) || onSegs(BLIND_SEGS, ax, ay, bx, by) || onSegs(CUT_SEGS, ax, ay, bx, by)) continue;   // an arch's face (open underneath) or a blind arch's recess
    if (ax === bx && ay === by) continue;
    if (bank && bankFoot(ax, ay, bx, by) != null) continue;   // (its own earth, below)
    along = rockAlong(rock, ax, ay, bx, by);
    const gully = along.find((v) => v.gully)?.gully, dusk = gully ? gully[0] + (gully[1] - gully[0]) * GULLY.to : 0;   // (a gully's side is dark by GULLY.to of its drop: aSoil -1, rockContact)
    if (!earth && gully && dusk < top) { quad(ax, ay, top, dusk, bx, by, top, dusk, 0, -1); quad(ax, ay, dusk, bottom, bx, by, dusk, bottom, -1, -1); continue; }
    if (!earth) { quad(ax, ay, top, bottom, bx, by, top, bottom, 0); continue; }
    // the earth band, in two spans with a broken foot mid-edge, then the rock under it
    const mx = (ax + bx) / 2, my = (ay + by) / 2, ea = top - earthAt(ax, ay, tall), em = top - earthAt(mx, my, tall) * (0.6 + 0.6 * hash2(mx, my)), eb = top - earthAt(bx, by, tall);
    quad(ax, ay, top, ea, mx, my, top, em, 1.5);
    quad(mx, my, top, em, bx, by, top, eb, 1.5);
    if (gully) {
      const dark = Math.min(dusk, Math.min(ea, em, eb) - 0.1);
      quad(ax, ay, ea, dark, mx, my, em, dark, 0, -1); quad(mx, my, em, dark, bx, by, eb, dark, 0, -1);
      quad(ax, ay, dark, bottom, bx, by, dark, bottom, -1, -1);
      continue;
    }
    quad(ax, ay, ea, bottom, mx, my, em, bottom, 0);
    quad(mx, my, em, bottom, bx, by, eb, bottom, 0);
  }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aSoil', new THREE.Float32BufferAttribute(soil, 1)); g.computeVertexNormals();
  g.setAttribute('aRockA', new THREE.Float32BufferAttribute(rockA, 3)); g.setAttribute('aRockB', new THREE.Float32BufferAttribute(rockB, 3));
  const b = bank && !bank.own ? bankSide(rings, top, bottom, bankFoot, bank.pinned) : null;
  if (b?.index.length) {
    // (smooth over its lumps, so it is worked out as an indexed surface first)
    const e = new THREE.BufferGeometry(), none = new Float32Array(b.pos.length).fill(NO_ROCK);
    e.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); e.setAttribute('aSoil', new THREE.Float32BufferAttribute(b.soil, 1)); e.setIndex(b.index); e.computeVertexNormals();
    for (const k of ['aRockA', 'aRockB']) e.setAttribute(k, new THREE.BufferAttribute(none, 3));
    g = pos.length ? mergeGeometries([g, e.toNonIndexed()])! : e;
  }
  // a side casts no shadow: its double-sided faces would shade themselves in fine stripes (shadow acne), and the floor's
  // top and the rock in front of it already cast the drop's shadow
  const m = new THREE.Mesh(g, SIDE_TEX() ?? SIDE); m.castShadow = false; m.receiveShadow = true;
  return m;
}

// ---- worked faces: a cliff.face at whose foot is a quarry (kit-cut.ts) ----
/** The quarry's stone: its tile (textures/), u a repeat, its tone, darker and redder than the floor so the levels read (the tops are paler than either: CUT_PAINT, kit-ground.ts groundBench). */
export const CUT_STONE = { tile: 'dressed-stone', u: 6, tone: [0.60, 0.40, 0.262], /** where the land is chalk */ chalk: [0.66, 0.68, 0.70] };
const cutMats: (THREE.MeshStandardMaterial | undefined)[] = [];
function CUT_MAT(): THREE.MeshStandardMaterial {
  const chalk = landName() === 'chalk', made = cutMats[+chalk];
  if (made) return made;
  const tile = RAW[CUT_STONE.tile];
  if (!tile) return mat(0xc99a6c);
  const m = cutMats[+chalk] = triplanar(tile, CUT_STONE.u, undefined, true), prev = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.color.setRGB(...((chalk ? CUT_STONE.chalk : CUT_STONE.tone) as [number, number, number]));
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCut; attribute vec2 aCutAt;\nvarying vec4 vCut; varying vec2 vCutAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = aCut; vCutAt = aCutAt;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${CUT_DECL}`).replace('#include <color_fragment>', `#include <color_fragment>\n${chalk ? CUT_CHALK : CUT_PAINT}`);
  };
  m.customProgramCacheKey = () => `${key.call(m)}cut${chalk ? '-chalk' : ''}`;
  return m;
}
/** The scene's floors, for the steps that stand on a worked face's foot (buildKit). */
let CUT_FEET: Floor[] = [];
/** u: how far out from its line the natural rock over a cut stands (behind the front of every block), how far (m) its model is sunk, how far under the cut's top it ends (endAt) and how far back the top course reaches under it. */
const CUT_OVER = { front: -0.15, sink: 1.1, under: 0.5, back: 2.2 };
/** Ends a natural face level at `y` (three's): what of it lies lower, its wet foot too, is drawn up to there, so none of it shows through the joints of the cut or of another cut round a corner. */
function endAt(rock: THREE.Group, y: number): void {
  rock.updateMatrixWorld(true);
  const v = new THREE.Vector3(), inv = new THREE.Matrix4();
  rock.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const from = m.geometry.getAttribute('position'), to = new THREE.Float32BufferAttribute(from.count * 3, 3);
    inv.copy(m.matrixWorld).invert();
    for (let i = 0; i < from.count; i++) {
      v.fromBufferAttribute(from, i).applyMatrix4(m.matrixWorld);
      v.y = Math.max(v.y, y);
      v.applyMatrix4(inv); to.setXYZ(i, v.x, v.y, v.z);
    }
    m.geometry = m.geometry.clone().setAttribute('position', to);
  });
}
function workedFace(it: { pts: number[][]; h: number; low: number; cut: CutWork }): THREE.Group {
  const g = new THREE.Group(), feet = CUT_FEET.filter((f) => f.h === it.low), over = it.h > it.cut.top;
  const m = new THREE.Mesh(cutFace(it.pts, it.low, it.cut, yOf, (x, y) => feet.some((f) => inFloor(x, y, f)), over ? CUT_OVER.back : undefined), CUT_MAT());
  m.castShadow = m.receiveShadow = true; g.add(m);
  if (over) {
    const rock = cliffFace(it.pts, it.h, it.cut.top, true, CUT_OVER.sink, undefined, false, CUT_OVER.front - CLIFF.depth / 2);
    if (rock) { endAt(rock, yOf(it.cut.top) - CUT_OVER.under); g.add(rock); }
  }
  return g;
}

// ---- sea cliffs: the cliff kit's run (Meshy, fitted 26 u long, 6 m tall, base centre at its pivot) laid along an
// open edge over water (cliff.face), stretched to fill each fitted straight and scaled to the drop (kit-cliff.ts) ----
/**
 * Copies of the cliff run along the line's fitted straights (the water on its right; kit-cliff.ts cliffCopies). The
 * face stands mostly in front of its straight (an inset one's mostly behind it) with its depth held to CLIFF.depth u,
 * so a tall drop gets a tall face, not one pushed metres out to sea. Its top sits just under the level's floor.
 * On the generated lands it is a wall of crags instead (kit-rocks.ts cragWall).
 */
function cliffFace(pts: number[][], h: number, low: number, inset = false, sink = CLIFF.sink, stop?: [boolean, boolean], gully = false, out = cliffOut(inset)): THREE.Group | null {
  const own = cliffMat(), wall = own && cragWall(pts, yOf(h), yOf(low), inset, out + CLIFF.depth / 2, stop, hasSlopes() ? { ...(landName() === 'chalk' ? CHALK.cliff : landRock() ? WALL : WOOD_CLIFF), open: inset } : landName() === 'chalk' ? CHALK.cliff : landRock() ? undefined : WOOD_CLIFF);
  if (own && wall) {
    const m = new THREE.Mesh(wall, gully ? inGully(own, yOf(h), yOf(low)) : own), one = new THREE.Group();
    m.receiveShadow = true; m.castShadow = !gully;
    const ivy = turfOver() && !gully ? cliffIvy(wall, pts, yOf(h), yOf(low), inset, (x, y) => openTurf(x, y, h)) : null; if (ivy) one.add(ivy);
    return one.add(m);
  }
  if (!ART['cliff-run']) return null;
  const g = new THREE.Group();
  const sh = cliffScale(h, low, sink), sd = CLIFF.depth / CLIFF.deep, y0 = yOf(low - sink), long = pts.reduce((l, p, i) => l + (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
  const run = ((sh < LOW_RUN.under || long <= LOW_RUN.short) && ART['cliff-run-light']) || ART['cliff-run'];
  for (const { p, d: [dx, dy], t, span, flip } of cliffCopies(pts, h, low, inset, sink, stop)) {
    const o = run.clone(), f = new THREE.Group(); f.matrixAutoUpdate = false;
    f.matrix.makeBasis(new THREE.Vector3(dx, 0, dy), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-dy, 0, dx))
      .setPosition(p[0] + dx * t, y0, p[1] + dy * t);
    o.position.set(0, 0, out); o.scale.set((flip ? -1 : 1) * span / CLIFF.len, sh, sd);
    f.add(o); g.add(f);
  }
  g.traverse((m) => {
    if (!(m as THREE.Mesh).isMesh) return;
    m.receiveShadow = true; m.castShadow = !gully;   // (below the lawns, nothing it could shade is lit)
    if (gully) (m as THREE.Mesh).material = inGully((m as THREE.Mesh).material as THREE.MeshStandardMaterial, yOf(h), yOf(low));
  });
  return g;
}

// ---- a timber quay: a deck floor's edges over water get a fascia beam and piles, drawn to size in the deck's paint ----
/** u: how deep the rows are that a long ring's edges are kept by (ringRows). */
const RING_ROW = 2;
const RING_ROWS = new WeakMap<number[][], { y0: number; rows: number[][] }>();
/** A ring's edges (by their second corner) in rows by the heights that they cross, so that a point is held against the few beside it: a river's bank has thousands, and is asked at every blade. */
function ringRows(ring: number[][]): { y0: number; rows: number[][] } {
  let at = RING_ROWS.get(ring);
  if (!at) {
    let y0 = Infinity, y1 = -Infinity; for (const [, y] of ring) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const rows = Array.from({ length: Math.floor((y1 - y0) / RING_ROW) + 1 }, (): number[] => []);
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = Math.min(ring[i][1], ring[j][1]), b = Math.max(ring[i][1], ring[j][1]);
      for (let r = Math.floor((a - y0) / RING_ROW); r <= Math.floor((b - y0) / RING_ROW); r++) rows[r].push(i);
    }
    RING_ROWS.set(ring, at = { y0, rows });
  }
  return at;
}
export const inRing = (x: number, y: number, ring: number[][]): boolean => {
  const { y0, rows } = ringRows(ring), row = rows[Math.floor((y - y0) / RING_ROW)];
  let inside = false;
  if (row) for (const i of row) {
    const [xi, yi] = ring[i], [xj, yj] = ring[i ? i - 1 : ring.length - 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const inFloor = (x: number, y: number, f: Floor) => f.polys.some(([o, ...hs]) => inRing(x, y, o) && !hs.some((h) => inRing(x, y, h)));
let wheelMat: THREE.Material | null = null;
/** A mill wheel's timber: the deck's planks by the timber's own texture coordinates (TEX.deck is laid by world position, and would swim over a turning wheel), wet and dark. */
const WHEEL_WOOD = (): THREE.Material => (wheelMat ??= new THREE.MeshStandardMaterial({ map: RAW.deck ?? null, color: RAW.deck ? 0xb8d4e0 : 0x6a5038, vertexColors: true, roughness: 0.85 }));
let pileMat: THREE.Material | null = null;
/** The deck's paint, darker and warmer, for piles and the fascia: they stand in shade, which the golden light turns violet. */
const PILE = (): THREE.Material => {
  if (pileMat) return pileMat;
  const d = TEX.deck;
  if (!d) return (pileMat = mat(0x5a4632));
  const m = d.clone(); m.onBeforeCompile = d.onBeforeCompile; m.customProgramCacheKey = d.customProgramCacheKey; m.color.setHex(0xa07c5a); m.side = THREE.DoubleSide;
  return (pileMat = m);
};
let boardMat: THREE.MeshStandardMaterial | null = null;
/** A country bridge's timber: its own painted boards, coloured board by board (kit-planks.ts). */
const BOARDS = (): THREE.MeshStandardMaterial => (boardMat ??= new THREE.MeshStandardMaterial({ map: RAW['deck-weathered'] ?? greyed('deck'), vertexColors: true, roughness: 0.9 }));
let beamMat: THREE.MeshStandardMaterial | null = null;
/** Its beams and piles: the same oak, wet and in shade. */
const BEAMS = (): THREE.MeshStandardMaterial => (beamMat ??= new THREE.MeshStandardMaterial({ map: greyed('deck'), color: 0x4e4034, roughness: 0.9, side: THREE.DoubleSide }));
const QUAY = { fascia: 0.35, pile: 0.17, every: 2.4, post: 0.8 };   // m
/**
 * A deck floor's quay: along every edge that has water outside it, a fascia beam under the deck and piles from the
 * deck down past the water every QUAY.every m; at each corner of such a run a pile stands QUAY.post m proud as a
 * mooring post with an iron cap (a country bridge has a rail's posts there instead). Edges against higher ground (the flight's foot) get nothing.
 */
function quay(f: Floor, waters: Floor[], bottom: number, country: boolean): THREE.Group | null {
  if (!waters.length) return null;
  const wood = country ? BEAMS() : PILE();
  const g = new THREE.Group(), top = yOf(f.h), r = yOf(QUAY.pile), step = yOf(QUAY.every);
  const beam: number[] = [], posts: [number, number][] = [], corners = new Map<string, [number, number]>();
  // straight runs as one edge (the grid cuts them per cell), so piles space evenly and only true corners get posts
  const straight = (ring: number[][]) => ring.filter((p, i) => {
    const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length];
    const ux = p[0] - a[0], uy = p[1] - a[1], vx = b[0] - p[0], vy = b[1] - p[1];
    return Math.abs(ux * vy - uy * vx) > 0.05 * Math.hypot(ux, uy) * Math.hypot(vx, vy);
  });
  for (const [ring] of f.polys) for (let i = 0, outer = straight(ring); i < outer.length; i++) {
    const [ax, ay] = outer[i], [bx, by] = outer[(i + 1) % outer.length], L = Math.hypot(bx - ax, by - ay);
    if (L < 1e-4) continue;
    const mx = (ax + bx) / 2, my = (ay + by) / 2, nx = (by - ay) / L, ny = -(bx - ax) / L, e = 0.3;
    const out = [1, -1].find((q) => !inFloor(mx + nx * e * q, my + ny * e * q, f) && waters.some((w) => inFloor(mx + nx * e * q, my + ny * e * q, w)));   // (water may run on under the deck too)
    if (!out) continue;
    const ox = nx * out * r * 0.2, oy = ny * out * r * 0.2, lo = top - yOf(QUAY.fascia);
    beam.push(ax - ox, top - 0.01, ay - oy, bx - ox, top - 0.01, by - oy, bx + ox, top, by + oy, ax - ox, top - 0.01, ay - oy, bx + ox, top, by + oy, ax + ox, top, ay + oy);   // (its top, in under the planks: no slit between them)
    beam.push(ax + ox, top, ay + oy, bx + ox, top, by + oy, bx + ox, lo, by + oy, ax + ox, top, ay + oy, bx + ox, lo, by + oy, ax + ox, lo, ay + oy);
    const n = Math.max(1, Math.round(L / step));
    for (let k = 1; k < n; k++) posts.push([ax + ((bx - ax) * k) / n + nx * out * r * 0.5, ay + ((by - ay) * k) / n + ny * out * r * 0.5])   // half out past the edge, so a side seen from the south still shows them;
    for (const [cx, cy] of [[ax, ay], [bx, by]]) corners.set(`${cx.toFixed(3)},${cy.toFixed(3)}`, [cx - nx * out * r, cy - ny * out * r]);
  }
  if (!beam.length) return null;
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(beam, 3)); bg.computeVertexNormals();
  if (country) bg.setAttribute('uv', new THREE.Float32BufferAttribute(beam.flatMap((_, i) => (i % 3 ? [] : [(beam[i] + beam[i + 2]) / 5, 0.3 + 0.05 * (beam[i + 1] - top)])), 2));
  const bm = new THREE.Mesh(bg, wood); bm.castShadow = bm.receiveShadow = true; g.add(bm);
  const pile = (x: number, y: number, y1: number) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, y1 - bottom, 10), wood);
    c.position.set(x, (y1 + bottom) / 2, y); c.castShadow = c.receiveShadow = true; g.add(c);
  };
  for (const [x, y] of posts) pile(x, y, top - 0.01);
  // (a corner cut across is two: one post for both)
  const lone = [...corners.values()].filter(([x, y], i, all) => !all.slice(0, i).some(([a, b]) => Math.hypot(a - x, b - y) < 1.7));
  if (!country) for (const [x, y] of lone) {
    const y1 = top + yOf(QUAY.post); pile(x, y, y1);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.15, r * 1.15, yOf(0.08), 10), MAT.metal); cap.position.set(x, y1 + yOf(0.04), y); g.add(cap);
  }
  return g;
}

// ---- dressing (kit.json class "dress": small pieces placed by a style's rules): urns, lanterns, planters, lamps ----
/** An element's colour, for a banner's stand-in until its cloth and emblem texture are made. */
const EMBLEM: Record<string, number> = { fire: 0xd8553a, cold: 0xdcecf4, water: 0x3f7fc8, life: 0x5aa851, shield: 0xd8b24a, arcane: 0x8a5ac8, earth: 0x8a6a44 };
const bannerUrls = import.meta.glob<string>('../../../../content/generated/textures/banner-*.png', { eager: true, query: '?url', import: 'default' });
const bannerTex: Record<string, THREE.Texture> = {};
const BANNER_ASPECT = 2.32;   // the cut banners' height over width (256 x ~594 px)
function bannerMap(emblem: string): THREE.Texture | null {
  const url = urlOf(`textures/banner-${emblem}.png`, bannerUrls);
  if (!url) return null;
  if (!bannerTex[emblem]) { const t = new THREE.TextureLoader().load(url); t.colorSpace = THREE.SRGBColorSpace; bannerTex[emblem] = t; }
  return bannerTex[emblem];
}
/** A stand-in of a footprint and height (u, world y), round or box, from y0. */
function standIn(g: THREE.Group, shape: string | undefined, w: number, d: number, y0: number, h: number, m: THREE.Material) {
  if (shape === 'round') { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, h, 24), m); c.scale.set(w, 1, d); c.position.y = y0 + h / 2; c.castShadow = c.receiveShadow = true; g.add(c); }
  else box(g, m, -w / 2, w / 2, y0, y0 + h, -d / 2, d / 2);
}
/** A stacked part's stand-in by slot: its share of the piece's width and height, and its shape. */
const SLOT: Record<string, [number, number, string]> = { pot: [0.8, 0.35, 'box'], plant: [0.55, 0.65, 'round'], post: [0.15, 0.82, 'round'], lantern: [0.45, 0.18, 'box'] };
/** The top of what a group holds, in its own space (where the next stacked part goes). */
function topOf(g: THREE.Group): number {
  if (!g.children.length) return 0;
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert(), b = new THREE.Box3();
  for (const c of g.children) b.union(new THREE.Box3().setFromObject(c).applyMatrix4(inv));
  return b.max.y;
}
/** A model tipped `deg` degrees toward its front, about its long side, and set back down on the floor. */
function tip(o: THREE.Object3D, deg: number): void {
  o.rotation.x = THREE.MathUtils.degToRad(deg);
  o.position.y -= new THREE.Box3().setFromObject(o, true).min.y;   // (the group isn't placed in the world yet: its own frame)
}
/** The land's own painted rock (kit-rocks.ts: the pass, the chalk hills), or null on any other. */
const landRock = rockMat;
/** Rock standing out of a lawn, w by d u and H tall about its middle: one big stone and a few against it, shaped by where it stands. */
function outcrop(it: Inst, w: number, d: number, H: number, heap = false): THREE.Mesh | null {
  lawnRockMat ??= brokenRock(LAWN_ROCK);
  const own = landRock(), mat = looseMat() ?? lawnRockMat, turn = Math.atan2(Math.cos(it.rot), Math.sin(it.rot));
  if (!mat) return null;
  if (own && !heap && Math.abs(Math.sin(turn)) > 0.7) [w, d] = [d, w];   // (such a land's rock lies one way, however the piece was turned)
  const h = (k: number) => hash2(it.x + k * 3.7, it.y - k * 1.9), low = H < 0.6, n = low ? 2 : 3 + Math.floor(h(1) * 2), stones: Scree[] = [];
  for (let i = 0; i < n; i++) {
    // the big one a little off the middle, the rest along the long way on either side of it
    const side = i ? (i % 2 ? 1 : -1) * (0.3 + 0.12 * h(20 + i)) : (h(2) - 0.5) * 0.14, r = (i ? 0.24 + 0.16 * h(30 + i) : 0.52) * d;
    stones.push({ x: side * w, y: (h(10 + i) - 0.5) * d * (i ? 0.6 : 0.1), h: 0, r, seed: Math.floor(h(40 + i) * 997) });
  }
  // (of painted rock, beds that barely break the turf, or a small crag; on the green country round stones)
  const made = own && !heap ? (low ? rockGeometry(stones.slice(0, 2), 'ledge', yOf) : cragGeometry(hash2(it.x * 1.7, it.y), w, d, H))?.rotateY(-turn) : rockGeometry(stones, 'broken', yOf), g = made || screeGeometry(stones, yOf), top = stones[0].r;
  if (made && (heap || !own)) { g.computeBoundingBox(); const k = H / g.boundingBox!.max.y; g.scale(1, Math.min(1.3, Math.max(0.6, k)), 1); }
  if (!made) { g.scale(1.15, (H / top) * (low ? 1.1 : 1), 1); g.computeVertexNormals(); }
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, made ? mat : lawnRockMat!);
  m.name = 'outcrop'; m.castShadow = m.receiveShadow = true;
  return m;
}
/** Great slabs breaking out of a mountain's ground within w by d u, H tall: all of them tilted one way (their right ends up), the small ones split off beside them. */
function crag(it: Inst, w: number, d: number, H: number): THREE.Mesh | null {
  lawnRockMat ??= brokenRock(LAWN_ROCK);
  if (!lawnRockMat) return null;
  // (they lean one way over the whole mountain, whichever way the piece was turned as it was set down)
  const turn = Math.atan2(Math.cos(it.rot), Math.sin(it.rot));
  if (Math.abs(Math.sin(turn)) > 0.7) [w, d] = [d, w];
  const own = landRock(), made = own && cragGeometry(hash2(it.x * 1.7, it.y), w, d, H);
  if (own && made) { const m = new THREE.Mesh(made.rotateY(-turn), own); m.name = 'crag'; m.castShadow = m.receiveShadow = true; return m; }
  let k = 0;
  const h = () => hash2(it.x + ++k * 3.7, it.y - k * 1.9), parts: THREE.BufferGeometry[] = [], n = 3 + Math.floor(h() * 2);
  const slab = (x: number, z: number, long: number, wide: number, thick: number, tilt: number) => {
    const pts: THREE.Vector3[] = [];
    // (a block with its corners broken off, each its own way)
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) for (const cut of [0, 1]) {
      const c = 0.12 + 0.3 * h();
      pts.push(new THREE.Vector3(sx * (long / 2) * (cut ? 1 - c : 1), sy * (thick / 2) * (0.85 + 0.3 * h()), sz * (wide / 2) * (cut ? 1 : 1 - c)));
    }
    const g = new ConvexGeometry(pts); g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((h() - 0.5) * 0.2 + 0.15, (h() - 0.5) * 0.35 + 0.3, tilt)));
    g.computeBoundingBox(); g.translate(x, -g.boundingBox!.min.y - (g.boundingBox!.max.y - g.boundingBox!.min.y) * 0.3, z); parts.push(g);
  };
  for (let i = 0; i < n; i++) { const s = i ? 0.45 + 0.35 * h() : 1; slab(((i + 0.5) / n - 0.5) * w * 0.62 + (h() - 0.5) * 0.4, (i ? h() - 0.35 : -0.1) * d * 0.5, H * 1.9 * s, d * 0.55 * s, H * 0.62 * s, 0.5 + (h() - 0.5) * 0.16); }
  for (let i = 0; i < 9; i++) { const s = 0.16 + 0.3 * h() ** 2; slab((h() - 0.6) * w * 1.25, (h() * 0.8 - 0.1) * d, H * 1.2 * s, H * 0.8 * s, H * 0.45 * s, 0.3 + (h() - 0.5) * 0.4); }
  const all = mergeGeometries(parts)!; all.rotateY(-turn);
  const m = new THREE.Mesh(all, lawnRockMat);
  m.name = 'crag'; m.castShadow = m.receiveShadow = true;
  return m;
}
/** A block with its corners broken off, each its own way: half as long as x, y and z say, its middle on the origin. */
function brokenBlock(h: () => number, x: number, y: number, z: number, cut = 0.12): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [], c = () => Math.min(x, y, z) * cut * (0.4 + 1.2 * h());
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const d of [-1, 1]) pts.push(new THREE.Vector3(a * (x - c()), b * y, d * (z - c())), new THREE.Vector3(a * x, b * (y - c()), d * (z - c())), new THREE.Vector3(a * (x - c()), b * (y - c()), d * z));
  const g = new ConvexGeometry(pts); g.deleteAttribute('uv');
  return g;
}
/** Parts of the mountain's own rock as one mesh, or null until its texture is here. */
function mountainRock(name: string, parts: THREE.BufferGeometry[]): THREE.Mesh | null {
  lawnRockMat ??= brokenRock(LAWN_ROCK);
  if (!lawnRockMat) return null;
  const m = new THREE.Mesh(mergeGeometries(parts)!, lawnRockMat);
  m.name = name; m.castShadow = m.receiveShadow = true;
  return m;
}
/** The kerb stones round a dark town's houses (kit-kerb.ts), on land that has settled: one mesh a tile. */
function townKerbs(data: KitData, placed: readonly [Inst, THREE.Object3D][], yOf: (m: number) => number): THREE.Mesh[] {
  const F = groundFields();
  if (!F?.dBuilt) return [];
  const cell = (x: number, y: number): number => Math.floor((y - F.y0) / GROUND_CELL) * F.nx + Math.floor((x - F.x0) / GROUND_CELL);
  const free = (x: number, y: number): boolean => { const q = cell(x, y); return !!F.lawn[q] && !(F.stone && F.stone[q] > 0.1); };
  const tiles = new Map<string, THREE.BufferGeometry[]>();
  const doors = placed.flatMap(([it, g]) => (it.look === 'dark-town' ? groundPlan(g)?.doors ?? [] : []));
  for (const home of homesOf(data, 'dark-town')) for (const k of kerbs(home.polys, doors, free)) {
    let n = 0;
    const tall = KERB.up + 0.12, g = brokenBlock(() => hash2(k.seed * 91.7 + n++ * 1.618, k.x * 0.13 + k.y * 0.07), k.long, tall / 2, k.wide, 0.3);
    g.rotateX((hash2(k.seed, 3) - 0.5) * 0.16).rotateY(-k.turn).translate(k.x, yOf(F.top[cell(k.x, k.y)]) + k.up - tall / 2, k.y);
    const at = `${Math.floor(k.x / SCREE_TILE)},${Math.floor(k.y / SCREE_TILE)}`; (tiles.get(at) ?? tiles.set(at, []).get(at)!).push(g);
  }
  townKerbMat ??= brokenRock(KERB_ROCK);
  if (!townKerbMat) return [];
  return [...tiles.values()].map((parts) => { const m = new THREE.Mesh(mergeGeometries(parts)!, townKerbMat!); m.name = 'town-kerb'; m.castShadow = m.receiveShadow = true; m.raycast = () => undefined; return m; });
}
/** A small stone, half as long as x, y and z say. */
const pebble = (h: () => number, x: number, y: number, z: number): THREE.BufferGeometry => {
  const g = new ConvexGeometry(Array.from({ length: 26 }, (_, i) => { const u = 1 - (2 * (i + 0.5)) / 26, a = i * 2.4 + h() * 0.9, r = Math.sqrt(1 - u * u), s = 0.9 + 0.16 * h(); return new THREE.Vector3(x * r * Math.cos(a) * s, y * u * s, z * r * Math.sin(a) * s); }));
  g.deleteAttribute('uv'); return g;
};
/** The stones and flints along a settled chalk land's turf (turf-stones.ts): one mesh a tile and a rock. */
function chalkStones(yOf: (m: number) => number): THREE.Mesh[] {
  const F = groundFields();
  if (!F?.settled || landName() !== 'chalk') return [];
  const tiles = [new Map<string, THREE.BufferGeometry[]>(), new Map<string, THREE.BufferGeometry[]>()];
  const free = (q: number): boolean => !!F.lawn[q] && !F.walled[q] && !F.houses[q] && F.B[q] < 0.15;
  for (const st of turfStones({ nx: F.nx, ny: F.ny, cell: GROUND_CELL, turf: (q) => free(q) && F.R[q] < 0.3 && F.patch[q] < 0.3, worn: (q) => F.R[q] > 0.6, free })) {
    const x = F.x0 + st.x, y = F.y0 + st.y, { r } = st; if (bald(x, y)) continue;
    let k = 0; const h = (): number => hash2(st.seed + ++k * 3.7, st.seed * 0.51 - k * 1.9);
    const g = pebble(h, r, r * 0.6, r * 0.75).rotateX((h() - 0.5) * 0.5).rotateZ((h() - 0.5) * 0.5).rotateY(h() * 6.28).translate(x, yOf(F.top[st.q]) + r * 0.3, y);
    const into = tiles[st.flint ? 1 : 0], tile = `${Math.floor(x / SCREE_TILE)},${Math.floor(y / SCREE_TILE)}`; (into.get(tile) ?? into.set(tile, []).get(tile)!).push(g);
  }
  lawnRockMat ??= brokenRock(LAWN_ROCK); flintMat ??= new THREE.MeshStandardMaterial({ color: 0x23262d, roughness: 0.55 });
  return [lawnRockMat, flintMat].flatMap((mat, n) => (mat ? [...tiles[n].values()].map((parts) => { const m = new THREE.Mesh(mergeGeometries(parts)!, mat); m.name = 'turf-stones'; m.castShadow = m.receiveShadow = true; m.raycast = () => undefined; return m; }) : []));
}
/** The rock the old gate is of, for its doors (view3d/old-gate.ts), or null until its texture is here. */
export const gateRock = (): THREE.Material | null => (lawnRockMat ??= brokenRock(LAWN_ROCK));
const passDark = new THREE.MeshBasicMaterial({ color: 0x05060c, transparent: true, opacity: 0.5, depthWrite: false });
/** The mountain round its gate, w by d u and H tall: slabs on end in rows, each row behind taller, leaning as every slab of the land does. `side`: where it falls away (-1 west, 1 east, 0 it stands level). */
function passCliff(it: Inst, w: number, d: number, H: number, side: number): THREE.Mesh | null {
  let k = 0;
  const h = () => hash2(it.x + ++k * 3.7, it.y - k * 1.9), parts: THREE.BufferGeometry[] = [];
  const rows = 4, m4 = new THREE.Matrix4(), e = new THREE.Euler();
  for (let r = 0; r < rows; r++) for (let x = -w / 2 + 1; x < w / 2; x += 2.6 + h() * 1.5) {
    const out = side ? (side * x) / w + 0.5 : 0, z = d / 2 - 1.2 - (r / (rows - 1)) * (d - 2.4) + (h() - 0.5) * 1.2;   // (out: 0 at the gate, 1 where it runs down into the ground)
    const top = H * (side ? 0.42 + 0.2 * r : 0.8 + 0.08 * r) * (1 - 0.8 * out ** 1.5) * (0.78 + 0.4 * h()), g = brokenBlock(h, 1.7 + h() * 1.3, top * 0.62, 1.1 + h() * 0.7, 0.3);
    g.applyMatrix4(m4.makeRotationFromEuler(e.set((h() - 0.5) * 0.16 - 0.12, (h() - 0.5) * 0.5 + 0.25, -0.42 + (h() - 0.5) * 0.14)));
    g.computeBoundingBox(); g.translate(x, top - g.boundingBox!.max.y, z); parts.push(g);
  }
  // (what has come down lies at its foot)
  if (side) for (let i = 0; i < 16; i++) { const s = 0.25 + 0.85 * h() ** 2, g = brokenBlock(h, s * 1.3, s * 0.7, s, 0.4); g.rotateY(h() * 6).translate((h() - 0.5) * w, s * 0.25, d / 2 + h() * 1.6 - 0.4); parts.push(g); }
  // (over the gate: great flat stones on its lintel, and the rock that closes the passage behind it)
  if (!side) for (const [x, y, z, hx, hy, hz] of [[-5.2, 9.7, 12.2, 3.3, 0.62, 2.5], [0.4, 9.85, 12.4, 2.7, 0.8, 2.7], [5.4, 9.65, 12.1, 3.0, 0.55, 2.4], [-3, 8.4, 7.8, 4.2, 1.3, 3.4], [3.6, 8.7, 7.4, 3.8, 1.6, 3.2], [0, 10.6, 6.4, 3.4, 2, 2.2]]) { const g = brokenBlock(h, hx, hy, hz, 0.6); g.rotateZ((h() - 0.5) * 0.1).rotateY((h() - 0.5) * 0.12).translate(x, y, z); parts.push(g); }
  const m = mountainRock('pass-cliff', parts);
  // (the passage under it goes dark within a few steps: veils across it, each hiding a little more; u, from pass-gate.building.json)
  if (m && !side) for (const z of [9.8, 8.6, 7.4, 6.6]) { const v = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 6.2), passDark); v.position.set(0, 4.2, z); v.renderOrder = 3; m.add(v); }
  return m;
}
/**
 * A heap of fallen rock over a road, w by d u and H tall: great stones over its whole ground, no gap a body could try,
 * smaller ones piled on them up to a ridge that falls from one end (+x) to the other, and rubble at its foot.
 */
function rockslide(it: Inst, w: number, d: number, H: number): THREE.Mesh | null {
  const mat = (slideMat ??= brokenRock(SLIDE_ROCK));
  if (!mat) return null;
  let k = 0;
  const h = () => hash2(it.x + ++k * 3.7, it.y - k * 1.9), stones: Scree[] = [];
  /** The heap's top (u) at (x, y) from its middle. */
  const top = (x: number, y: number) => H * (0.72 + 0.56 * (x / w)) * (1 - 0.8 * ((2 * y) / d) ** 2);
  const lay = (nx: number, ny: number, r0: number, r1: number, lift: boolean) => {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const r = r0 + (r1 - r0) * h() ** 2, at = (n: number, q: number, len: number) => ((q + 0.5 + (h() - 0.5) * 0.7) / n - 0.5) * (len - r * 2.2);
      const x = at(nx, i, w), y = at(ny, j, d), up = lift ? Math.max(0, top(x, y) - r * 1.4) : 0;
      stones.push({ x, y, h: up * 0.6, r, seed: Math.floor(h() * 997) });   // (h in metres, 0.6 to the u)
    }
  };
  lay(6, 3, 1.4, 2.9, false); lay(7, 3, 0.8, 2.6, true); lay(9, 2, 0.4, 1.1, true); lay(16, 5, 0.25, 0.7, false);
  const m = new THREE.Mesh(screeGeometry(stones, yOf), mat);
  m.name = 'rockslide'; m.castShadow = m.receiveShadow = true;
  return m;
}
/**
 * A dress piece: its made model (<name>.glb) if there is one; else, for a piece of parts, each slot's part (<part>.glb)
 * stacked on the one before; a banner wears its emblem's texture on its cloth; anything not made yet, a stand-in.
 */
function dressPiece(it: Inst, kind: string): THREE.Group {
  const g = new THREE.Group(), k = KIT_PIECES[it.p] ?? {};
  g.position.set(it.x, yOf(it.h + (it.up ?? 0)), it.y); g.rotation.y = Math.atan2(Math.cos(it.rot), Math.sin(it.rot));
  const [w, d] = k.footprint ?? [0.8, 0.8], H = yOf(k.height ?? 1);
  if (kind.startsWith('chalk-boulder') && landRock()) {
    const o = cragGeometry(hash2(it.x * 1.7, it.y), w, d, H);
    if (o) { const m = new THREE.Mesh(o.rotateY(-g.rotation.y), landRock()!); m.name = 'crag'; m.castShadow = m.receiveShadow = true; g.add(m); return g; }
  }
  if (kind === 'stream-boulders' && looseMat()) { const o = outcrop(it, w, d, H, true); if (o) { g.add(o); return g; } }   // (loose blocks of the land's own painted rock)
  if (art(g, kind, 0, 0)) { if (it.roll) tip(g.children[0], it.roll); return g; }
  if (kind.startsWith('pass-cliff-')) { const o = passCliff(it, w, d, H, kind.endsWith('w') ? -1 : kind.endsWith('e') ? 1 : 0); if (o) g.add(o); return g; }
  if (kind === 'old-gate' || kind === 'light-stone' || kind === 'stone-coffer') { let n = 0; const h = () => hash2(it.x + ++n * 3.7, it.y - n * 1.9), o = mountainRock(kind, (kind === 'old-gate' ? gateBlocks : kind === 'light-stone' ? stoneBlocks : cofferBlocks)(h, brokenBlock)); if (o) g.add(o); return g; }
  if (kind === 'crag') { const o = crag(it, w, d, H); if (o) g.add(o); return g; }
  if (kind === 'outcrop' || kind === 'lawn-stone') { const o = outcrop(it, w, d, H); if (o) g.add(o); return g; }
  if (kind === 'rockslide') { const o = rockslide(it, w, d, H); if (o) g.add(o); return g; }
  const parts = it.parts ?? {}, stack = k.stack ?? Object.keys(parts);
  if (kind === 'banner') {
    const map = bannerMap(String(parts.emblem ?? ''));
    if (art(g, String(parts.cloth ?? 'banner-cloth'), 0, 0)) {
      if (map) g.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) { const mm = (m.material as THREE.MeshStandardMaterial).clone(); mm.map = map; mm.needsUpdate = true; m.material = mm; } });
      return g;
    }
    // hang 'wall': no pole, hung flat on a wall `out` u in front of its origin from a short iron rod, its top at `top`
    // metres and its width scaled by `scale` (the gate lodges' banners; the origin sits inside the wall, so its footprint
    // stays on the ground the building stands on); else on its own pole: wrought iron on a short base, with a gilt
    // finial, as the made lamps (why: code/2026-12-16-old-models-retint)
    const wall = parts.hang === 'wall', bw = w * (Number(parts.scale) || 1), out = Number(parts.out) || 0;   // out: u from its origin to the wall's face
    if (!wall) {
      box(g, IRON, -0.05, 0.05, 0, H, -0.05, 0.05);
      box(g, IRON, -0.11, 0.11, 0, 0.12, -0.11, 0.11);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), GILT);
      tip.position.set(0, H + 0.07, 0); tip.castShadow = true; g.add(tip);
    }
    if (map) {
      // the painted banner (Codex, textures/banner-<emblem>.png, cut by tools/kit/banners.py) as a cut-out hung
      // from a crossbar in front of the pole, at the painting's own aspect (its rod and fringe are painted)
      const tall = bw * BANNER_ASPECT, top = wall && parts.top ? yOf(Number(parts.top)) : H * 0.97;
      if (wall) box(g, IRON, -bw * 0.55, bw * 0.55, top - 0.03, top + 0.03, out + 0.02, out + 0.08);
      else {
        box(g, IRON, -w * 0.55, w * 0.55, top - 0.04, top + 0.04, -0.04, 0.04);
        for (const sx of [-1, 1]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 6), GILT); k.position.set(sx * w * 0.57, top, 0); g.add(k); }
      }
      const cloth = new THREE.MeshStandardMaterial({ map, roughness: 0.9, side: THREE.DoubleSide, alphaTest: 0.5 });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(bw, tall), cloth);
      pl.position.set(0, top - tall / 2, wall ? out + 0.06 : 0.09); pl.castShadow = true; pl.receiveShadow = true;
      pl.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5 });
      g.add(pl);
      return g;
    }
    box(g, mat(EMBLEM[String(parts.emblem)] ?? 0xb0a090), -w / 2, w / 2, H * 0.35, H * 0.95, 0.05, 0.1);
    return g;
  }
  if (stack.length) {
    let sink = 0;   // a pot's next part starts this far under its rim
    for (const slot of stack) {
      const part = String(parts[slot] ?? ''), y0 = topOf(g) - sink, before = g.children.length;
      sink = 0;
      if (slot === 'lantern' && kind === 'lamp') { ironLantern(g, y0, roadLamp(it.src)); continue; }   // a street lamp's lantern: iron, lit (kit-lights.ts)
      if (!art(g, part, 0, y0)) {
        if (PLANT_PARTS[part]) { growInto(g, PLANT_PARTS[part], seedOf(it), y0); continue; }   // a plant grown in code (foliage)
        // a stand-in in the slot's proportions (share of the width, share of the height, shape) until the part is made
        const [sw, sh, shape] = SLOT[slot] ?? [1, 1 / stack.length, 'box'];
        standIn(g, shape, w * sw, d * sw, y0, H * sh, slot === 'post' ? MAT.dark : PROP.stone);
      }
      if (slot === 'pot') {
        // a pot is open: soil fills it just under the rim (0.8 of its measured width; square for a square pot), and
        // the plant grows from 0.15 m under the rim, so a short plant never shows the pot's dark inside
        const b = new THREE.Box3();
        g.updateMatrixWorld(true);
        const inv = g.matrixWorld.clone().invert();
        for (const c of g.children.slice(before)) b.union(new THREE.Box3().setFromObject(c).applyMatrix4(inv));
        const sx = (b.max.x - b.min.x) * 0.8, sz = (b.max.z - b.min.z) * 0.8, rim = b.max.y, cxp = (b.min.x + b.max.x) / 2, czp = (b.min.z + b.max.z) / 2;
        const soilY = rim - yOf(0.06), soil = TEX.dirt ?? FLOOR.dirt;
        if (part.includes('square')) box(g, soil, cxp - sx / 2, cxp + sx / 2, soilY - 0.05, soilY, czp - sz / 2, czp + sz / 2);
        else { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 28), soil); c.scale.set(sx, 1, sz); c.position.set(cxp, soilY - 0.025, czp); c.receiveShadow = true; g.add(c); }
        sink = yOf(0.15);
      }
    }
    return g;
  }
  standIn(g, k.shape, w, d, 0, H, PROP.stone);
  return g;
}
// ---- plants grown in code (world/foliage.ts): set pieces with a "grow" recipe, a planter's plant, and vines on walls ----
const seedOf = (it: Inst) => Math.round(it.x * 131 + it.y * 977 + it.h * 53 + (it.x2 ?? 0) * 17);
/** A planter's plant part, grown until (unless) a model is made for it. */
const PLANT_PARTS: Record<string, Recipe & { box?: [number, number, number] }> = {
  'plant-topiary': { kind: 'cone', h: 1.2, r: 0.3 }, 'plant-cypress': { kind: 'cone', h: 1.7, r: 0.26 },
  'plant-flowers': { kind: 'bed', w: 0.7, d: 0.7, h: 0.45, back: 0, spikes: [], blooms: ['pink', 'blue', 'lilac'] },
  'plant-blossom': { kind: 'bush', r: 0.42, pal: ['green', 'gold'], bloom: { pal: 'pink', amount: 0.8 } },
  // a clipped lemon tree on a bare stem, its round head dotted with fruit, in a stone planter box (the court's tubs), and a pot of lavender
  'plant-citrus': { kind: 'tree', h: 2.0, r: 0.55, pal: ['deep', 'green'], bloom: { pal: 'yellow', amount: 0.9, size: 0.055, drifts: 6 }, box: [0.75, 0.75, 0.6] },
  'plant-lavender': { kind: 'bed', w: 0.7, d: 0.7, h: 0.5, back: 0, blooms: [], pal: ['hosta'], spikes: ['lavender'] },
  // a larger lemon tree in a wider tub, its head broad enough to shade a bench (an open square's corners)
  'plant-lemon-tree': { kind: 'tree', h: 3.4, r: 1.3, pal: ['deep', 'green'], bloom: { pal: 'yellow', amount: 0.6, size: 0.06, drifts: 8 }, box: [1.1, 1.1, 0.65] },
};
/**
 * A field's bare earth (w by d m) lying flat on the ground at y0, its outline ragged: the lawn creeps in and the
 * worked earth spills out in an uneven line, round corners, never a ruler edge or a raised slab
 * (t-fields). Seeded, so a field keeps its shape.
 */
function soilPatch(w: number, d: number, seed: number, y0: number): THREE.Mesh {
  const r = seeded(seed, w, d, 7), W = yOf(w) / 2, D = yOf(d) / 2, edge = yOf(0.35), round = Math.min(W, D) * 0.35, pts: THREE.Vector2[] = [];
  const perim = 4 * (W + D), n = Math.max(24, Math.round(perim / yOf(0.4)));
  let wob = 0;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * perim; let x: number, z: number, nx: number, nz: number;
    if (t < 2 * W) { x = -W + t; z = -D; nx = 0; nz = -1; } else if (t < 2 * W + 2 * D) { x = W; z = -D + (t - 2 * W); nx = 1; nz = 0; }
    else if (t < 4 * W + 2 * D) { x = W - (t - 2 * W - 2 * D); z = D; nx = 0; nz = 1; } else { x = -W; z = D - (t - 4 * W - 2 * D); nx = -1; nz = 0; }
    // round the corners: pull points near a corner in along the diagonal
    const cx = Math.max(0, Math.abs(x) - (W - round)), cz = Math.max(0, Math.abs(z) - (D - round)), cd = Math.hypot(cx, cz);
    if (cx > 0 && cz > 0 && cd > round) { x -= Math.sign(x) * cx * (1 - round / cd); z -= Math.sign(z) * cz * (1 - round / cd); }
    wob = wob * 0.6 + (r() - 0.5) * edge * 1.4;   // a wandering edge, not white noise
    pts.push(new THREE.Vector2(x + nx * wob, -(z + nz * wob)));
  }
  const geo = new THREE.ShapeGeometry(new THREE.Shape(pts)); geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, soilMat ??= soilMaterial(false));
  m.position.y = y0 + yOf(0.01); m.receiveShadow = true;
  return m;
}
/** Turned earth: darker and browner than a path's packed dirt, so a field's ground reads as worked (rv-4). */
function soilMaterial(ridged: boolean): THREE.MeshStandardMaterial {
  const base = (TEX.dirt ?? FLOOR.dirt) as THREE.MeshStandardMaterial;
  const m = base.clone();
  if (ridged) m.vertexColors = true; else { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -1; }
  if (TEX.dirt) { m.onBeforeCompile = TEX.dirt.onBeforeCompile; m.customProgramCacheKey = TEX.dirt.customProgramCacheKey; }
  m.color.copy(base.color).multiply(new THREE.Color(0.4, 0.36, 0.35));
  return m;
}
/**
 * A field's ridges: one hilled row of earth under each crop row (the rows of `field` in foliage.ts, at the same gap),
 * furrows between, so the ground reads as worked. Each ridge runs nearly the soil's width with uneven ends, wobbles a
 * little, and is shaded light on its crest and dark at its foot so it reads from the steep game camera.
 */
function soilRidges(recipe: Recipe & { soil?: [number, number] }, seed: number, y0: number): THREE.Mesh | null {
  if (recipe.kind !== 'field' || !recipe.soil) return null;
  const crop = recipe.crop ?? 'wheat', gap = recipe.row ?? (crop === 'greens' ? 0.8 : 1.0), r = seeded(seed, 31);
  // (sw, sd: the turned earth the ground map paints, in m)
  const [sw, sd] = soilSize(recipe).map((u) => u / M), H = 0.14, half = gap * 0.36, across = 8, pos: number[] = [], col: number[] = [], idx: number[] = [];
  // in step with the crop rows, and on past them over the whole soil: bare turned rows at the field's ends
  const z0 = -recipe.d / 2 + gap / 2 - Math.floor((sd - recipe.d) / 2 / gap) * gap;
  for (let z = z0; z <= sd / 2 - gap / 2; z += gap) {
    // each row's ends wander (hand-dug, not ruled), the outermost rows shorter, so the field's outline frays
    const outer = Math.max(0, 1 - Math.min(z - z0, sd / 2 - gap / 2 - z) / (gap * 1.5)) * 0.7;
    const xa = -sw / 2 + 0.1 + r() * 0.8 + outer * r(), xb = sw / 2 - 0.1 - r() * 0.8 - outer * r(), n = Math.max(4, Math.round((xb - xa) / 0.3)), base = pos.length / 3;
    let wob = 0, lump = 0;
    for (let i = 0; i <= n; i++) {
      const x = xa + ((xb - xa) * i) / n, end = Math.min(1, (x - xa) / 0.45, (xb - x) / 0.45);
      wob = wob * 0.7 + (r() - 0.5) * 0.05; lump = lump * 0.6 + (r() - 0.5) * 0.35;
      const h = H * (0.85 + lump * 0.5) * (end * end * (3 - 2 * end));
      for (let j = 0; j <= across; j++) {
        const t = (j / across) * 2 - 1, p = (Math.cos(t * Math.PI) + 1) / 2;   // 0 at the furrow, 1 on the crest
        const clod = (r() - 0.5) * 0.045 * end;   // turned earth is lumpy: clods, not a smooth bead
        pos.push(yOf(x + (r() - 0.5) * 0.08), yOf(Math.max(0, h * p + clod) + 0.012), yOf(z + wob + t * half * (0.9 + 0.1 * end)));
        const c = (0.78 + 0.32 * Math.pow(p, 1.6) * (0.6 + 0.4 * end)) * (0.92 + r() * 0.16);   // the crest catches the light, the furrow a thin dark line
        col.push(c, c * 0.97, c * 0.93);
      }
      if (i) for (let j = 0; j < across; j++) {
        const a = base + (i - 1) * (across + 1) + j, b = a + across + 1;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, ridgeMat ??= groundSoilMaterial());
  m.position.y = y0; m.receiveShadow = true; m.castShadow = true;
  return m;
}
let soilMat: THREE.MeshStandardMaterial | undefined, ridgeMat: THREE.MeshStandardMaterial | undefined;
/** The darker grass under a piece that has a `shade` (kit.json), at height y (u). */
function shadeUnder(g: THREE.Group, k: KitPiece, it: Inst, y: number) {
  const r = k.shade ? SHADE_R.get(it) ?? (k.shade / 2) * M : 0;
  if (r > 0) { const sh = groundShade(r / (it.scale ?? 1), !!woodTree(it.p)); sh.position.y += y; g.add(sh); }
}
/** Grow a recipe into g at height y0 (u): a stone trough of its `box` first, if it has one, then the plant on its soil. */
function growInto(g: THREE.Group, recipe: Recipe & { box?: [number, number, number]; soil?: [number, number] }, seed: number, y0: number): THREE.Group {
  let y = y0;
  // a field's soil is painted into the lawn by the ground map (kit-ground.ts), its ragged edge and headland with it;
  // the flat slab (soilPatch) is only for a field standing on something other than a lawn
  if (recipe.soil) { if (!GROUND_U.grOn.value) g.add(soilPatch(recipe.soil[0], recipe.soil[1], seed, y0)); const rid = soilRidges(recipe, seed, y0); if (rid) g.add(rid); }
  if (recipe.box) {
    const [bw, bd, bh] = recipe.box.map(yOf), stone = TEX['smooth-stone'] ?? PROP.stone, lip = yOf(0.04);
    box(g, stone, -bw / 2, bw / 2, y0, y0 + bh, -bd / 2, bd / 2);
    box(g, stone, -bw / 2 - lip, bw / 2 + lip, y0 + bh - yOf(0.09), y0 + bh + yOf(0.02), -bd / 2 - lip, bd / 2 + lip);
    box(g, TEX.dirt ?? MAT.wood, -bw / 2 + lip * 2, bw / 2 - lip * 2, y0 + bh, y0 + bh + yOf(0.03), -bd / 2 + lip * 2, bd / 2 - lip * 2);
    y = y0 + bh + yOf(0.03);
  }
  const f = grow(recipe, seed); f.scale.setScalar(M); f.position.y = y; g.add(f);
  return g;
}
// ---- vines (kit.json class "vine", placed by dress rules on wall faces): painted cards, never stretched with the wall ----
type VinePiece = KitPiece & { texture?: string; sheet?: string; size_m?: number | number[]; cells?: [number, number]; spacing_m?: number };
const vineUrls = import.meta.glob<string>('../../../../content/generated/textures/vine-*.png', { eager: true, query: '?url', import: 'default' });
const vineTex: Record<string, THREE.Texture | null> = {};
function vineTexture(path?: string): THREE.Texture | null {
  if (!path) return null;
  if (!(path in vineTex)) {
    const url = urlOf(path, vineUrls);
    vineTex[path] = url ? new THREE.TextureLoader().load(url) : null;
    if (vineTex[path]) { vineTex[path]!.colorSpace = THREE.SRGBColorSpace; vineTex[path]!.wrapS = THREE.RepeatWrapping; vineTex[path]!.anisotropy = 4; }
  }
  return vineTex[path];
}
const vineMats = new Map<string, THREE.Material>();
/** A vine's material: its painting with its alpha (cut, not blended, so it sorts and shadows like a solid), or a green stand-in. */
function vineMat(tex: THREE.Texture | null, tint?: string, strip = false): THREE.Material {
  const key = `${tex?.uuid ?? 'none'}|${tint ?? ''}|${strip}`;
  let m = vineMats.get(key);
  if (!m) {
    m = tex ? new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95 })
      : new THREE.MeshStandardMaterial({ color: 0x4f7f3a, side: THREE.DoubleSide, roughness: 0.95, transparent: true, opacity: 0.75 });
    if (tint && /^#[0-9a-f]{6}$/i.test(tint)) (m as THREE.MeshStandardMaterial).color.multiply(new THREE.Color(tint));
    if (strip) {
      // a strip fades out over its last 0.6 m at a clump's ends (aEdge: metres to each faded end), the edge's line
      // broken up by the painting itself (sampled elsewhere) and by its own light and dark, so strands end at different places and
      // no straight cut shows where a run of vine starts or stops
      m.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aEdge;\nvarying vec2 vEdge;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = aEdge;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vEdge;')
          .replace('#include <alphatest_fragment>', `{
            float rag = 0.0;
            #ifdef USE_MAP
              // the painting itself, sampled elsewhere, as the edge's noise: its leaves and gaps make the line organic
              vec4 nz = texture2D(map, vMapUv * vec2(0.37, 0.61) + vec2(0.41, 0.17));
              rag = (nz.a * 0.6 + dot(nz.rgb, vec3(0.333)) * 0.4 - 0.45) * 0.7;   // metres
            #endif
            diffuseColor.a *= clamp((min(vEdge.x, vEdge.y) + rag) / 0.6 + (dot(diffuseColor.rgb, vec3(0.333)) - 0.35) * 0.6, 0.0, 1.0);
          }
          #include <alphatest_fragment>`);
      };
      m.customProgramCacheKey = () => 'vine-strip';
    }
    vineMats.set(key, m);
  }
  return m;
}
/** A small seeded random stream, so a vine is the same every time it is drawn. */
function seeded(...ns: number[]) {
  let a = ns.reduce((h, n) => Math.imul(h ^ Math.round(n * 1000), 2654435761) >>> 0, 0x9e3779b9);
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/**
 * A vine on a wall section (x, y to x2, y2; its front, the lower side, to the right): a strip hangs from the coping
 * `len` m down, the painting at its real size (1 m across per metre of wall, repeating; its top at the coping, cut, not
 * stretched), shifted by `offset`, mirrored by `flip`, its foot leaning out a little; a grown vine is cluster stamps
 * from a sheet along its `paths` ([s, z] m along the wall and down from the coping), two abreast for the first third.
 */
function vinePiece(it: Inst & { len?: number; span?: [number, number]; flip?: boolean; offset?: number; paths?: number[][][]; fade_l?: boolean; fade_r?: boolean; rail?: number }, track = true): THREE.Group {
  const k = (KIT_PIECES[it.p] ?? {}) as VinePiece;
  const L = Math.hypot(it.x2! - it.x, it.y2! - it.y), dx = (it.x2! - it.x) / L, dy = (it.y2! - it.y) / L;
  const g = new THREE.Group(); g.matrixAutoUpdate = false;   // x along the wall, z out of its face, y up (as edgeFrame)
  // (on a masonry wall, on its face, which stands out from the edge's line: kit-masonry.ts)
  const out = MASON_ENDS.has(jkey(it.x, it.y)) && MASON_ENDS.has(jkey(it.x2!, it.y2!)) ? MASON.front * M : 0;
  g.matrix.makeBasis(new THREE.Vector3(dx, 0, dy), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-dy, 0, dx)).setPosition(it.x - dy * out, 0, it.y + dx * out);
  const top = yOf(it.h - 0.15), pos: number[] = [], uv: number[] = [], idx: number[] = [];
  if (track) VINES.push({ g, it, k, L, mason: out > 0 });   // (hung clear of what it hangs over, from a root on the top: hangVines)
  if (k.grow?.kind === 'cascade') {
    // grown in code: a cascade as wide as the section, hanging as far as the strip would, or as its longest path
    const wallDrop = Math.max(0.3, it.h - (it.low ?? it.h - 3) - 0.3);
    const drop = Math.min(wallDrop, it.paths ? Math.max(0.6, ...it.paths.flat().map((p) => p[1])) : it.len ?? 1.5);
    const [sa, sb] = it.span ?? [0, L];   // (only over its bay, between piers: hangVines)
    // over a balustrade (compile's `rail`) it hangs from under the rail's foot with no crown, never up through the
    // balusters (why: code/2026-12-18-clear-of-the-rail)
    const f = grow({ ...k.grow, w: ((sb - sa) / M) * 0.96, drop, ...(it.rail ? { crown: 0 } : {}) } as Recipe, seedOf(it)); f.scale.setScalar(M); f.position.set((sa + sb) / 2, top, 0); g.add(f);
    return g;
  }
  const quad = (pts: number[][], uvs: number[][]) => { const b = pos.length / 3; for (const p of pts) pos.push(...p); for (const t of uvs) uv.push(...t); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  if (it.paths) {
    const sheet = vineTexture(k.sheet), [cx, cy] = k.cells ?? [4, 3], size = yOf(Array.isArray(k.size_m) ? k.size_m[0] : k.size_m ?? 0.3) * (it.scale ?? 1);
    const step = yOf(k.spacing_m ?? 0.18), rnd = seeded(it.x, it.y, it.x2!, it.y2!);
    for (const path of it.paths) {
      // resample the path every step: the stamps go along it evenly however it was drawn
      const P = path.map(([s, z]) => [yOf(s), top - yOf(z)]), lens = P.slice(1).map((p, i) => Math.hypot(p[0] - P[i][0], p[1] - P[i][1])), total = lens.reduce((a, b) => a + b, 0);
      for (let t = 0; t <= total + 1e-6; t += step) {
        let r = t, i = 0; while (i < lens.length - 1 && r > lens[i]) { r -= lens[i]; i++; }
        const f = lens[i] ? Math.min(1, r / lens[i]) : 0, px = P[i][0] + ((P[i + 1]?.[0] ?? P[i][0]) - P[i][0]) * f, py = P[i][1] + ((P[i + 1]?.[1] ?? P[i][1]) - P[i][1]) * f;
        for (const side of t < total / 3 ? [-0.3, 0.3] : [0]) {   // thicker near the top: two abreast
          const cell = Math.floor(rnd() * cx * cy), u0 = (cell % cx) / cx, v0 = 1 - (Math.floor(cell / cx) + 1) / cy;
          const a = (rnd() - 0.5) * (Math.PI / 3), s = size * (0.85 + rnd() * 0.3) / 2, fl = rnd() < 0.5, ca = Math.cos(a) * s, sa = Math.sin(a) * s;
          const ox = px + side * size, z = 0.035 + rnd() * 0.03, corner = (u: number, v: number) => [ox + u * ca - v * sa, py + u * sa + v * ca, z];
          const U0 = fl ? u0 + 1 / cx : u0, U1 = fl ? u0 : u0 + 1 / cx;
          quad([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], [[U0, v0], [U1, v0], [U1, v0 + 1 / cy], [U0, v0 + 1 / cy]]);
        }
      }
    }
    if (pos.length) g.add(new THREE.Mesh(vineGeo(pos, uv, idx), vineMat(sheet, it.tint)));
    return g;
  }
  // a strip: across the section, from the coping down len m (at most the painting's height), at its real size
  const tex = vineTexture(k.texture), [tw, th] = Array.isArray(k.size_m) ? k.size_m : [1, 3];
  const hang = Math.min(it.len ?? 1.5, th, Math.max(0.2, it.h - (it.low ?? it.h - 3) - 0.2)), H = yOf(hang), Wm = L / yOf(1);
  const off = (it.offset ?? 0) * tw, u0 = off / tw, u1 = (off + Wm) / tw, v1 = 1 - hang / th;
  const [U0, U1] = it.flip ? [-u0, -u1] : [u0, u1], lean = 0.1;
  quad([[0, top - H, 0.03 + lean], [L, top - H, 0.03 + lean], [L, top, 0.03], [0, top, 0.03]], [[U0, v1], [U1, v1], [U1, 1], [U0, 1]]);
  // metres to each faded end of its clump (fade_l: its start is the clump's first, fade_r: its end the last); far otherwise
  const far = 99, el = it.fade_l ? 0 : far, er = it.fade_r ? 0 : far, wl = it.fade_l ? Wm : far, wr = it.fade_r ? Wm : far;
  const edge = [el, wr, wl, er, wl, er, el, wr];   // per corner, in quad's order: (left, right) metres
  g.add(new THREE.Mesh(vineGeo(pos, uv, idx, edge), vineMat(tex, it.tint, true)));
  return g;
}
/** The vines built so far (vinePiece), for hangVines to hang clear and root once every wall and cliff stands. */
const VINES: { g: THREE.Group; it: Inst; k: VinePiece; L: number; mason: boolean }[] = [];
/** m: a vine never stands further off its wall's line than this to clear what's there; past it, it is left out. */
const VINE_REACH = 1.4;
/** m: the furthest back from the edge a vine's root clump may reach (rootPlan). */
const ROOT_W = 0.8;
/** m: a root clump's width (along the edge, and front to back where there's room) and height, a low mound on the top.
 *  why: code/2026-12-16-rails-and-vines */
const ROOT_SIZE = [0.7, 0.25] as const;
/** The root clumps grown this build, by plant and variant (hangVines). */
const CLUMPS = new Map<string, { g: THREE.Group; box: THREE.Box3 }>();
/** Vines left out of the last build, and why: over a pier with no bay beside it, or too far out to clear the top. */
export type VineNotes = { pier: number; clear: number; ms: number };
let VINE_NOTES: VineNotes = { pier: 0, clear: 0, ms: 0 };
export const vineNotes = (): VineNotes => VINE_NOTES;
/** A model's triangles for probing: positions, indices, and a grid of triangle ids over its own box (shapeOf). */
type Shape = { p: Float32Array; i: Uint32Array; lo: number[]; cs: number[]; nb: number[]; start: Uint32Array; ids: Uint32Array; mark: Uint32Array };
const SHAPES = new WeakMap<THREE.BufferGeometry, Map<number, Shape>>();
let SHAPE_CALL = 0;
/**
 * A geometry's triangles, ready to probe; a fine one (rock, carved stone: hundreds or thousands of small triangles)
 * welded on a grid `cell` (its own units) wide first, the triangles left flat dropped: the same shape at the grain a
 * vine's clearance needs, at a fraction of the triangles. Binned on a grid over its box, so a probe near one corner of
 * a big rock reads only the triangles there. Kept per geometry: a model used many times is welded and binned once.
 */
function shapeOf(geo: THREE.BufferGeometry, cell: number, fine: boolean): Shape {
  const key = fine ? Math.round(Math.log2(cell) * 4) : -999;
  let byCell = SHAPES.get(geo);
  const hit = byCell?.get(key);
  if (hit) return hit;
  const pos = geo.attributes.position as THREE.BufferAttribute, idx = geo.index, count = idx ? idx.count : pos.count;
  let p: Float32Array, tri: Uint32Array;
  if (count / 3 < 200 || !fine) {
    p = new Float32Array(pos.count * 3);
    for (let k = 0; k < pos.count; k++) { p[k * 3] = pos.getX(k); p[k * 3 + 1] = pos.getY(k); p[k * 3 + 2] = pos.getZ(k); }
    tri = idx ? Uint32Array.from(idx.array as ArrayLike<number>) : Uint32Array.from({ length: count }, (_, k) => k);
  } else {
    const at = new Map<number, number>(), sum: number[] = [], n: number[] = [], out: number[] = [], vid = new Int32Array(pos.count);
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k), c = ((Math.round(x / cell) + 65536) * 131072 + Math.round(y / cell) + 65536) * 131072 + Math.round(z / cell) + 65536;
      let r = at.get(c);
      if (r == null) { r = n.length; at.set(c, r); n.push(0); sum.push(0, 0, 0); }
      sum[r * 3] += x; sum[r * 3 + 1] += y; sum[r * 3 + 2] += z; n[r]++; vid[k] = r;
    }
    p = new Float32Array(n.length * 3);
    for (let r = 0; r < n.length; r++) { p[r * 3] = sum[r * 3] / n[r]; p[r * 3 + 1] = sum[r * 3 + 1] / n[r]; p[r * 3 + 2] = sum[r * 3 + 2] / n[r]; }
    const seen = new Set<number>();
    for (let t = 0; t + 2 < count; t += 3) {
      const a = vid[idx ? idx.getX(t) : t], b = vid[idx ? idx.getX(t + 1) : t + 1], c = vid[idx ? idx.getX(t + 2) : t + 2];
      if (a === b || b === c || a === c) continue;
      const lo = Math.min(a, b, c), hi = Math.max(a, b, c), k = (lo * 2097152 + (a + b + c - lo - hi)) * 2097152 + hi;
      if (seen.has(k)) continue;
      seen.add(k); out.push(a, b, c);
    }
    tri = Uint32Array.from(out);
  }
  // the grid: about 8 triangles a bin, at most 24 bins an axis
  const nt = tri.length / 3, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k < p.length; k++) { lo[k % 3] = Math.min(lo[k % 3], p[k]); hi[k % 3] = Math.max(hi[k % 3], p[k]); }
  const per = Math.max(1, Math.min(24, Math.round(Math.cbrt(nt / 8)))), nb = [per, per, per], cs = [0, 1, 2].map((a) => Math.max(1e-6, (hi[a] - lo[a]) / per));
  const range = (t: number, a: number) => {
    const v0 = p[tri[t * 3] * 3 + a], v1 = p[tri[t * 3 + 1] * 3 + a], v2 = p[tri[t * 3 + 2] * 3 + a];
    const b0 = Math.floor((Math.min(v0, v1, v2) - lo[a]) / cs[a]), b1 = Math.floor((Math.max(v0, v1, v2) - lo[a]) / cs[a]);
    return [Math.max(0, Math.min(per - 1, b0)), Math.max(0, Math.min(per - 1, b1))];
  };
  const counts = new Uint32Array(per * per * per + 1);
  const each = (t: number, f: (b: number) => void) => {
    const [x0, x1] = range(t, 0), [y0, y1] = range(t, 1), [z0, z1] = range(t, 2);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) f((x * per + y) * per + z);
  };
  for (let t = 0; t < nt; t++) each(t, (b) => counts[b + 1]++);
  for (let b = 1; b < counts.length; b++) counts[b] += counts[b - 1];
  const start = counts.slice(), fill = counts.slice(), ids = new Uint32Array(start[start.length - 1]);
  for (let t = 0; t < nt; t++) each(t, (b) => { ids[fill[b]++] = t; });
  const sh: Shape = { p, i: tri, lo, cs, nb, start, ids, mark: new Uint32Array(nt) };
  if (!byCell) SHAPES.set(geo, (byCell = new Map()));
  byCell.set(key, sh);
  return sh;
}
/** The ids of a shape's triangles whose bins meet a box (in the shape's own space), each once, into `out`. */
function shapeTris(sh: Shape, b: THREE.Box3, call: number, out: number[]) {
  const per = sh.nb[0], at = (v: number, a: number) => Math.max(0, Math.min(per - 1, Math.floor((v - sh.lo[a]) / sh.cs[a])));
  const mn = [b.min.x, b.min.y, b.min.z], mx = [b.max.x, b.max.y, b.max.z];
  for (let a = 0; a < 3; a++) if (mx[a] < sh.lo[a] || mn[a] > sh.lo[a] + sh.cs[a] * per) return;
  for (let x = at(mn[0], 0); x <= at(mx[0], 0); x++) for (let y = at(mn[1], 1); y <= at(mx[1], 1); y++) for (let z = at(mn[2], 2); z <= at(mx[2], 2); z++) {
    const k = (x * per + y) * per + z;
    for (let q = sh.start[k]; q < sh.start[k + 1]; q++) { const t = sh.ids[q]; if (sh.mark[t] !== call) { sh.mark[t] = call; out.push(t); } }
  }
}
/** u: a fine model's shape is read at about this grain (shapeOf). */
const PROBE_CELL = 0.15 * M;
/**
 * The triangles of `solids` near any of `boxes` (world space), binned on a grid in plan so each vine reads only its
 * own wall's: for each model near a vine, only its triangles inside that vine's box, read once and shared.
 */
function nearTriangles(solids: THREE.Object3D[], boxes: THREE.Box3[]) {
  const C = 3, key = (i: number, j: number) => i * 100003 + j, want = new Map<number, number[]>();
  boxes.forEach((b, bi) => { for (let i = Math.floor(b.min.x / C); i <= Math.floor(b.max.x / C); i++) for (let j = Math.floor(b.min.z / C); j <= Math.floor(b.max.z / C); j++) {
    const k = key(i, j), l = want.get(k);
    if (l) l.push(bi); else want.set(k, [bi]);
  } });
  const lists = boxes.map(() => [] as number[]), last = new Int32Array(boxes.length).fill(-1);
  let tris = new Float32Array(9 * 4096), n = 0;
  const w = new Float32Array(9), mb = new THREE.Box3(), lb = new THREE.Box3(), inv = new THREE.Matrix4(), sc = new THREE.Vector3();
  solids.forEach((s, si) => s.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || (m.material as THREE.Material).transparent || !m.visible) return;
    const geo = m.geometry;
    if (!geo.attributes.position) return;
    if (!geo.boundingBox) geo.computeBoundingBox();
    mb.copy(geo.boundingBox!).applyMatrix4(m.matrixWorld);
    const near = new Set<THREE.Box3>();
    for (let i = Math.floor(mb.min.x / C); i <= Math.floor(mb.max.x / C); i++) for (let j = Math.floor(mb.min.z / C); j <= Math.floor(mb.max.z / C); j++) for (const bi of want.get(key(i, j)) ?? []) if (boxes[bi].intersectsBox(mb)) near.add(boxes[bi]);
    if (!near.size) return;
    // (the masonry's own mouldings are read as built; a model's, welded: shapeOf)
    const M4 = m.matrixWorld, sh = shapeOf(geo, PROBE_CELL / Math.max(...sc.setFromMatrixScale(M4).toArray(), 1e-6), si !== 0), ids: number[] = [], call = ++SHAPE_CALL;
    inv.copy(M4).invert();
    for (const b of near) shapeTris(sh, lb.copy(b).intersect(mb).applyMatrix4(inv), call, ids);
    const e = M4.elements, lp = sh.p;
    for (const t of ids) {
      for (let c = 0; c < 3; c++) {
        const k = sh.i[t * 3 + c] * 3, x = lp[k], y = lp[k + 1], z = lp[k + 2];
        w[c * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; w[c * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; w[c * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      }
      const y0 = Math.min(w[1], w[4], w[7]), y1 = Math.max(w[1], w[4], w[7]);
      const x0 = Math.min(w[0], w[3], w[6]), x1 = Math.max(w[0], w[3], w[6]), z0 = Math.min(w[2], w[5], w[8]), z1 = Math.max(w[2], w[5], w[8]);
      let id = -1;
      for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) {
        for (const bi of want.get(key(i, j)) ?? []) {
          const b = boxes[bi];
          if (b.max.y < y0 || b.min.y > y1 || b.max.x < x0 || b.min.x > x1 || b.max.z < z0 || b.min.z > z1) continue;
          if (id < 0) {
            if ((n + 1) * 9 > tris.length) { const t2 = new Float32Array(tris.length * 2); t2.set(tris); tris = t2; }
            tris.set(w, n * 9); id = n++;
          }
          if (last[bi] !== id) { last[bi] = id; lists[bi].push(id); }
        }
      }
    }
  }));
  /** The triangles near the i-th box, in the frame `inv` takes world points to: n of them, 9 numbers each. */
  return (bi: number, inv: THREE.Matrix4): { t: Float32Array; n: number } => {
    const ids = lists[bi], t = new Float32Array(ids.length * 9), e = inv.elements;
    ids.forEach((id, q) => {
      for (let c = 0; c < 3; c++) {
        const o = id * 9 + c * 3, x = tris[o], y = tris[o + 1], z = tris[o + 2], d = q * 9 + c * 3;
        t[d] = e[0] * x + e[4] * y + e[8] * z + e[12]; t[d + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; t[d + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      }
    });
    return { t, n: ids.length };
  };
}
/** A group's children dropped, their geometry freed (the vine's own materials are shared: vineMat, foliage). */
function clearGroup(g: THREE.Group) {
  g.traverse((o) => { if (o !== g && (o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
  g.clear();
}
/**
 * Every vine hung clear of what it hangs over, and grown from a root (vine-hang.ts decides; this gathers the shapes).
 * Its wall is read once from the scene's triangles near it, in the vine's own frame: how far out it stands along the
 * section and down the drop (a cornice and its coping, a cliff's lip and rock, a pier), and the top behind the edge.
 * The vine hangs over its bay, out past the top's band, shortened above a lower ledge, from one small clump of the same
 * plant (flowering if the vine flowers) on the coping in front of the balustrade, or on the lip. A vine over a pier
 * with no bay beside it, or one that would hang further out than VINE_REACH, is left out (counted: vineNotes).
 * why: code/2026-12-16-rails-and-vines
 */
function hangVines(root: THREE.Object3D, solids: THREE.Object3D[]): VineNotes {
  const t0 = performance.now(), notes: VineNotes = { pier: 0, clear: 0, ms: 0 };
  if (!VINES.length) return notes;
  root.updateMatrixWorld(true);
  const far = yOf(VINE_REACH + 0.2);
  const frames = VINES.map(({ g, it, L }) => {
    const drop = Math.max(0.3, it.h - (it.low ?? it.h - 3)), hang = Math.min(drop, 2.4), W = g.matrixWorld;
    const a = new THREE.Vector3(0, yOf(it.h - hang), -yOf(ROOT_W + 0.4)).applyMatrix4(W), b = new THREE.Vector3(L, yOf(it.h + 2.5), far).applyMatrix4(W);
    return { drop, hang, W, inv: W.clone().invert(), box: new THREE.Box3().setFromPoints([a, b]).expandByScalar(0.2) };
  });
  const near = nearTriangles(solids, frames.map((f) => f.box));
  VINES.forEach((v, n) => {
    const { g, it, k, L, mason } = v, { drop, hang, inv } = frames[n];
    const { t, n: nt } = near(n, inv);
    const paths = (it as { paths?: number[][][] }).paths, was = Math.min(hang, paths ? Math.max(0.6, ...paths.flat().map((q) => q[1])) : (it as { len?: number }).len ?? 1.5);
    // how far out the wall stands (z) at each u along the section and depth below the top
    const NX = 12, cell = L / NX, us = Array.from({ length: NX }, (_, i) => (i + 0.5) * cell);
    const lv = hangLevels(was, drop), depths = [...new Set([...lv.band, ...lv.pier, ...lv.ledge])], ys = depths.map((b) => yOf(it.h + 0.05 - b));
    const z = rasterMax(t, nt, 0, 1, 2, us, ys, far, 0), at = new Map(depths.map((b, j) => [b, j]));
    const plan = hangPlan(us, cell, (i, b) => z[i * ys.length + at.get(b)!], { M, was, drop, mason, reach: VINE_REACH });
    if (!plan.ok) { notes[plan.why]++; clearGroup(g); return; }
    const { D, rest, span: [ua, ub] } = plan;
    if (rest < was - 0.05 || plan.narrow) {
      // grown again to that length and over that bay (the strands' and strips' own drop), in place of the first
      const cascade = k.grow?.kind === 'cascade';
      const again = vinePiece({ ...it, len: rest, span: cascade && plan.narrow ? [ua, ub] : undefined, paths: cascade ? undefined : paths?.map((p) => p.filter((q) => q[1] <= rest)).filter((p) => p.length > 1) } as Inst, false);
      clearGroup(g); if (again.children.length) g.add(...again.children);
    }
    // over a balustrade: out to the face, no lift onto the top and no root clump there (vinePiece)
    if ((it as { rail?: number }).rail) { for (const ch of g.children) ch.position.z += D; return; }
    // its root's room: the top seen from above across the clump's width, back from the edge
    const uc = (ua + ub) / 2, half = Math.min(yOf(ROOT_SIZE[0]), (ub - ua) * 0.8) / 2;
    const cu = [0, 1, 2, 3, 4].map((a) => uc - half + (2 * half * a) / 4), zs = rootZs(D, M, ROOT_W);
    const top = rasterMax(t, nt, 0, 2, 1, cu, zs, yOf(it.h + 2.5));
    const { y: rootY, back } = rootPlan(zs.map((_, j) => Math.max(...cu.map((_, i) => top[i * zs.length + j]))), zs, D, M, yOf(it.h));
    // moved out to the edge's front and up onto the top's height there: it spills over the edge, not out of the air
    // in front of it
    const lift = Math.max(0, rootY - yOf(it.h - 0.15));
    for (const ch of g.children) { ch.position.z += D; ch.position.y += lift; }
    // its root: one clump of the same plant on the top, just behind where the vine leaves the edge (the art target's
    // flowering clumps on the coping), never into anything standing on the top (balusters, piers); scaled evenly, as
    // the game's batching keeps foliage (kit-batch.ts)
    const recipe = k.grow as { pal?: unknown; bloom?: { amount?: number } } | undefined;
    const bloom = recipe?.bloom ? { ...recipe.bloom, amount: Math.max(0.85, recipe.bloom.amount ?? 0) } : undefined;
    // (a few clumps of each plant grown, each vine taking one of them: they are small and alike at the game's distance)
    const ck = JSON.stringify([recipe?.pal, bloom, seedOf(it) % 5]);
    let proto = CLUMPS.get(ck);
    if (!proto) {
      const c = grow({ kind: 'bush', r: 0.25, h: 0.2, leaf: 0.12, pal: (recipe?.pal ?? ['green', 'gold']) as never, bloom: bloom as never, sprigs: 0.3 }, seedOf(it) + 7);
      c.updateMatrixWorld(true);
      CLUMPS.set(ck, (proto = { g: c, box: new THREE.Box3().setFromObject(c) }));
    }
    const clump = proto.g.clone(), cb = proto.box, cs = cb.getSize(new THREE.Vector3()), ctr = cb.getCenter(new THREE.Vector3());
    const w = Math.min(ROOT_SIZE[0], ((ub - ua) / M) * 0.8), depth = Math.min(ROOT_SIZE[0], (D - back) / M + 0.1);
    const s = Math.min(w / cs.x, ROOT_SIZE[1] / cs.y, depth / cs.z);
    clump.scale.setScalar(s * M);
    clump.position.set(uc - ctr.x * s * M, rootY - yOf(0.03) - cb.min.y * s * M, (D + yOf(0.1) + back) / 2 - ctr.z * s * M);
    clump.name = 'vine-root';
    g.add(clump);
  });
  notes.ms = Math.round(performance.now() - t0);
  return notes;
}
function vineGeo(pos: number[], uv: number[], idx: number[], edge?: number[]) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (edge) geo.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

/** An instance's tint ('#rrggbb', multiplying its colours): materials cloned once per tint, shared by every instance with it. */
const tinted = new Map<string, THREE.Material>();
function tintGroup(g: THREE.Object3D, tint: string) {
  if (!/^#[0-9a-f]{6}$/i.test(tint) || tint.toLowerCase() === '#ffffff') return;
  const c = new THREE.Color(tint);
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    // a plant grown in code keeps its own material: a clone drops the cards' shader hooks, and the crown vanishes
    // (a tinted planter's plant). why: code/2026-12-18-arcade-dressing
    if (!m.isMesh || m.userData.foliage || m.userData.foliageProxy) return;
    const tintOne = (src: THREE.Material) => {
      const key = `${src.uuid}|${tint}`;
      let t = tinted.get(key);
      if (!t) { t = src.clone(); const tc = (t as THREE.MeshStandardMaterial).color; if (tc) tc.multiply(c); if (src.userData.trunk || src.userData.marks) { t.onBeforeCompile = src.onBeforeCompile; t.customProgramCacheKey = src.customProgramCacheKey; cloudedAs(src, t); } tinted.set(key, t); }   // (a clone drops the hooks a trunk thins out by)
      return t;
    };
    m.material = Array.isArray(m.material) ? m.material.map(tintOne) : tintOne(m.material);
  });
}

/** Which ramps run against a wall, and what of the walls they cover (kit-ramp.ts). */
const OPEN_SIDE = 0.6;
function findRampHugs(insts: Inst[]) {
  RAMP_HUGS.clear(); UNDER_RAMP.clear(); PIERS_UNDER.clear(); RAIL_POSTS.clear(); ALONG_RAMP.clear(); RAMP_RAILS.clear(); RAMP_CORNERS.clear(); RAMP_CORNERS_ENDS.clear(); HEAD_ENDS.clear(); PIER_TURN.clear();
  const parapets = insts.filter((i) => i.p.startsWith('edge.parapet') && i.x2 != null && i.low != null), joints = insts.filter((i) => i.p === 'joint.pier' || i.p === 'joint.newel');
  const cuts: NonNullable<ReturnType<typeof headCut>>[] = [], edges = insts.filter((i) => i.p.startsWith('edge.') && i.x2 != null && i.low != null), cliffs = insts.filter((i) => i.p === 'cliff.face');
  for (const r of insts) {
    if (r.p !== 'connector.flight' || r.style !== 'ramp') continue;
    const hugs = rampHugs(r, edges), open = rampOpen(r, edges, cliffs as { pts?: number[][] }[]);
    // an open side: a wall of its own under its edge, down to the ramp's foot (as a wall falling away beyond)
    // (OPEN_SIDE u outside the paving's edge. The sim walls that edge for whoever is on the ramp, and OPEN_SIDE out for whoever is beside it: tools/kit/room.py CHEEK, which must be the same)
    open.forEach((o, side) => { if (!hugs[side]) hugs[side] = o ? { d: OPEN_SIDE, kind: 'drop', floor: r.low!, secs: [] } : { d: OPEN_SIDE, kind: 'bank', floor: r.h, secs: [] }; });
    // against a masonry wall the fill meets the wall's face, which stands MASON.front out from the edge's line
    const fu = MASON.front * M;
    for (const h of hugs) if (h?.secs.length) h.d = h.kind === 'drop' ? h.d + fu : Math.max(0.02, h.d - fu);
    if (!hugs[0] && !hugs[1]) continue;
    RAMP_HUGS.set(r, hugs);
    const along = (x: number, y: number) => (x - r.x) * (r.dx ?? 0) + (y - r.y) * (r.dy ?? 0);
    for (const h of hugs) for (const sct of h?.secs ?? []) {
      const s = sct as Inst;
      ALONG_RAMP.add(s as WallSeg);
      if (h!.kind !== 'drop') continue;
      // the wall's own rail and piers, wherever the ramp rides above the wall's top
      const ta = along(s.x, s.y), tb = along(s.x2!, s.y2!);
      if (rampAt(r, Math.min(ta, tb)) > s.h + 0.05) UNDER_RAMP.add(s);
      for (const [x, y, t] of [[s.x, s.y, ta], [s.x2!, s.y2!, tb]]) if (rampAt(r, t) > s.h + 0.05) PIERS_UNDER.add(jkey(x, y));
    }
    RAMP_RAILS.set(r, hugs.map((h, side) => (h?.kind === 'drop' ? rampRail(r, side, h, parapets, joints) : null)));
    // a wall cut across the head's corner on either side ends on the ramp's head line, never past it onto the paving
    const Wd = Math.hypot(r.x2! - r.x, r.y2! - r.y), ux = (r.x2! - r.x) / Wd, uy = (r.y2! - r.y) / Wd;
    for (const side of [0, 1]) {
      const cut = headCut(r, side, parapets), sg = side ? 1 : -1;
      if (!cut || RAMP_CORNERS.has(cut.p)) continue;
      cuts.push(cut);
      HEAD_ENDS.set(jkey(...cut.at), { way: [r.dx ?? 0, r.dy ?? 0], back: [ux * sg, uy * sg], q: cut.q });
    }
  }
  // a rail along a wall's end cut across a ramp's head, where another ramp covers the rest of that wall's rail (the turn
  // between two ramps, one over the other): it guards nothing and joins nothing, so it goes, its two posts with it
  const meets = (s: Inst, p: Inst, q: [number, number]) => s !== p && Math.abs(s.h - p.h) < 0.05 && (jkey(s.x, s.y) === jkey(...q) || jkey(s.x2!, s.y2!) === jkey(...q)), covered = [...UNDER_RAMP];
  for (const { p, at, q } of cuts) if (!UNDER_RAMP.has(p) && covered.some((s) => meets(s, p, q)) && !parapets.some((s) => !UNDER_RAMP.has(s) && meets(s, p, q))) { UNDER_RAMP.add(p); PIERS_UNDER.add(jkey(...at)); PIERS_UNDER.add(jkey(...q)); }
}
/** A problem the kit found as it built a scene (the map editor shows them with the compiler's own; tests fail on them). */
export type KitFinding = { code: string; severity: 'warning'; msg: string; at: [number, number]; refs: string[] };
let FINDINGS: KitFinding[] = [];
/** What the last buildKit found: rail ends left standing beside another rail, vines with nothing to grow from. */
export const kitFindings = (): readonly KitFinding[] => FINDINGS;
/** u: a rail end this near another rail, not on a pier the two share, is flagged (railFindings). */
const RAIL_NEAR = 1;
/**
 * Every rail end that stops within RAIL_NEAR of another rail without a pier the two share: a parapet run's newel, or a
 * ramp's rail ending on its own pier (findRampHugs first). The ramp rule (rampRail) solves a ramp meeting the wall it
 * rides; this catches what it doesn't, in any room.
 */
function railFindings(insts: Inst[], G: number): KitFinding[] {
  type Seg = { a: [number, number]; b: [number, number]; id: string };
  const segs: Seg[] = [], ends: { p: [number, number]; id: string; own?: Seg }[] = [];
  for (const it of insts) if (it.p.startsWith('edge.parapet') && it.x2 != null && !UNDER_RAMP.has(it)) segs.push({ a: [it.x, it.y], b: [it.x2, it.y2!], id: String(it.src ?? '') });
  for (const it of insts) if (it.p === 'joint.newel' && !PIERS_UNDER.has(jkey(it.x, it.y))) ends.push({ p: [it.x, it.y], id: String(it.src ?? '') });
  for (const [r, rails] of RAMP_RAILS) {
    const hugs = RAMP_HUGS.get(r)!, W = Math.hypot(r.x2! - r.x, r.y2! - r.y), ax = (r.x2! - r.x) / W, ay = (r.y2! - r.y) / W, ox = r.dx ?? 0, oy = r.dy ?? 0;
    rails.forEach((rl, side) => {
      const h = hugs[side];
      if (!h || h.kind !== 'drop') return;
      const tEnd = Math.min(r.len ?? 0, r.h === r.low ? r.len ?? 0 : ((r.h - h.floor) / (r.h - r.low!)) * (r.len ?? 0));
      const c = rl?.c ?? (side ? W + h.d - 0.5 : -h.d + 0.5), ta = rl?.from ?? 0, tb = rl?.to ?? tEnd;
      const P = (t: number): [number, number] => [r.x + ax * c + ox * t, r.y + ay * c + oy * t];
      const seg = { a: P(ta), b: P(tb), id: String(r.src ?? 'ramp') };
      segs.push(seg);
      if (rl?.from == null) ends.push({ p: seg.a, id: seg.id, own: seg });
      if (rl?.to == null) ends.push({ p: seg.b, id: seg.id, own: seg });
    });
  }
  const dist = (p: [number, number], s: Seg) => {
    const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - s.a[0]) * dx + (p[1] - s.a[1]) * dy) / l2));
    return Math.hypot(p[0] - s.a[0] - dx * t, p[1] - s.a[1] - dy * t);
  };
  const out: KitFinding[] = [];
  for (const e of ends) {
    // (a rail that ends at this end, or runs on from it, shares its pier)
    const other = segs.find((s) => s !== e.own && Math.min(Math.hypot(s.a[0] - e.p[0], s.a[1] - e.p[1]), Math.hypot(s.b[0] - e.p[0], s.b[1] - e.p[1])) > 0.35 && dist(e.p, s) < RAIL_NEAR);
    if (other) out.push({ code: 'rail-end', severity: 'warning', msg: `a rail ends at (${(e.p[0] / G).toFixed(1)},${(e.p[1] / G).toFixed(1)}), ${dist(e.p, other).toFixed(1)} u from another rail, without a pier they share`, at: [e.p[0] / G, e.p[1] / G], refs: [e.id, other.id].filter(Boolean) });
  }
  return out;
}
/** u: a piece of wall rail shorter than this that meets no other is a leftover, not a railing (stubFindings). */
const RAIL_STUB = 2;
/** Every short piece of a wall's rail that stands by itself, the rest of its wall's rail gone (under a ramp, or never there). One that ends at a cliff closes the gap up to the rock, so it stays. */
function stubFindings(insts: Inst[], G: number): KitFinding[] {
  const segs = insts.filter((it) => /^(edge|sweep)\.parapet/.test(it.p) && it.x2 != null && it.low != null && !UNDER_RAMP.has(it)), uses = new Map<string, number>();
  const rock = insts.filter((i) => i.p === 'cliff.face') as { pts?: number[][] }[];
  const atRock = (x: number, y: number) => rock.some(({ pts }) => pts?.some((q, i) => { if (!i) return false; const [ax, ay] = pts[i - 1], dx = q[0] - ax, dy = q[1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(ax + dx * t - x, ay + dy * t - y) < 0.1; }));
  for (const s of segs) for (const k of [jkey(s.x, s.y), jkey(s.x2!, s.y2!)]) uses.set(k, (uses.get(k) ?? 0) + 1);
  return segs.filter((s) => Math.hypot(s.x2! - s.x, s.y2! - s.y) < RAIL_STUB && uses.get(jkey(s.x, s.y)) === 1 && uses.get(jkey(s.x2!, s.y2!)) === 1 && !atRock(s.x, s.y) && !atRock(s.x2!, s.y2!)).map((s) => {
    const at: [number, number] = [(s.x + s.x2!) / 2 / G, (s.y + s.y2!) / 2 / G];
    return { code: 'rail-stub', severity: 'warning' as const, msg: `a short piece of rail stands by itself at (${at[0].toFixed(1)},${at[1].toFixed(1)})`, at, refs: [String(s.src ?? '')].filter(Boolean) };
  });
}
/** A scene's kit findings (kitFindings), without building it: the ramps' rails worked out as buildKit does. */
export function sceneFindings(data: KitData): KitFinding[] {
  noteBridgeTails(data.instances);   // (isMasonry reads them)
  findRampHugs(data.instances);
  return [...railFindings(data.instances, data.G), ...stubFindings(data.instances, data.G), ...copingFindings(data.instances, data.G)];
}
/**
 * Every retaining wall's open end on a ramp's paving (its head's corner included) that the head rule (HEAD_ENDS) does
 * not cut on the head's line: its coping and courses would stand out over the paving (findRampHugs first).
 */
function copingFindings(insts: Inst[], G: number): KitFinding[] {
  const walls = insts.filter((it) => isMasonry(it) && !RAMP_CORNERS.has(it)), uses = new Map<string, number>();
  for (const w of walls) for (const k of [jkey(w.x, w.y), jkey(w.x2!, w.y2!)]) uses.set(k, (uses.get(k) ?? 0) + 1);
  const out: KitFinding[] = [];
  for (const r of insts) {
    if (r.p !== 'connector.flight' || r.style !== 'ramp') continue;
    const W = Math.hypot(r.x2! - r.x, r.y2! - r.y), ax = (r.x2! - r.x) / W, ay = (r.y2! - r.y) / W, L = r.len ?? 0;
    for (const w of walls) for (const [x, y] of [[w.x, w.y], [w.x2!, w.y2!]]) {
      const k = jkey(x, y), s = (x - r.x) * ax + (y - r.y) * ay, t = (x - r.x) * (r.dx ?? 0) + (y - r.y) * (r.dy ?? 0);
      if (uses.get(k) !== 1 || HEAD_ENDS.has(k) || s < -0.05 || s > W + 0.05 || t < -0.05 || t > L) continue;
      out.push({ code: 'coping-end', severity: 'warning', msg: `a wall ends at (${(x / G).toFixed(1)},${(y / G).toFixed(1)}) on a ramp's paving: its coping stands out over the ramp`, at: [x / G, y / G], refs: [String(w.src ?? ''), String(r.src ?? '')].filter(Boolean) });
    }
  }
  return out;
}
/** u: how near a wall's pier must stand to a ramp's end for the ramp's rail to run to it rather than end on a pier of its own. */
const RAIL_MEET = 1.25;
/** A parapet cut across a ramp head's corner on one side (the traced floor's chamfer): from the corner back to a wall's line along the ramp. */
function headCut(r: Inst, side: number, parapets: Inst[]): { p: Inst; at: [number, number]; q: [number, number] } | null {
  const W = Math.hypot(r.x2! - r.x, r.y2! - r.y), ax = (r.x2! - r.x) / W, ay = (r.y2! - r.y) / W, sg = side ? 1 : -1;
  const corner: [number, number] = [r.x + ax * (side ? W : 0), r.y + ay * (side ? W : 0)];
  return parapets.map((p) => {
    const ends: [number, number][] = [[p.x, p.y], [p.x2!, p.y2!]], k = ends.findIndex((e) => Math.hypot(e[0] - corner[0], e[1] - corner[1]) < 0.05);
    return k < 0 || Math.abs(p.h - r.h) > 0.05 ? null : { p, at: ends[k], q: ends[1 - k] };
  }).find((x) => x && (x.q[0] - corner[0]) * ax * sg + (x.q[1] - corner[1]) * ay * sg > 0.3) ?? null;
}
/**
 * A ramp's balustrade on a wall it rides (side 0 its head's start side, 1 its end side): it stands on the wall's own
 * rail line, and at each end runs on to the wall's nearest pier there instead of standing a pier of its own beside it.
 * At the head, a short wall cut across the ramp's corner (the traced floor's chamfer, from the ramp's corner back to
 * the wall's line) is left out with its piers, so the wall's rail runs straight on into the ramp's.
 */
function rampRail(r: Inst, side: number, h: Hug, parapets: Inst[], joints: Inst[]): { from: number | null; to: number | null; c: number } | null {
  const W = Math.hypot(r.x2! - r.x, r.y2! - r.y), ax = (r.x2! - r.x) / W, ay = (r.y2! - r.y) / W, ox = r.dx ?? 0, oy = r.dy ?? 0, L = r.len ?? 0;
  const across = (x: number, y: number) => (x - r.x) * ax + (y - r.y) * ay, along = (x: number, y: number) => (x - r.x) * ox + (y - r.y) * oy;
  const secs = h.secs as Inst[], sg = side ? 1 : -1, edge = side ? W : 0;
  // the head's corner on this side, and a parapet cut from it back to a wall's line along the ramp (the traced floor's
  // chamfer): beside a wall the ramp rides, that wall's line; on an open side, the line of the wall it comes from
  const cut = headCut(r, side, parapets);
  // the wall's line (u across), and the way its sections run (for its piers' turn)
  let cWall: number, turn: number;
  if (secs.length) { cWall = secs.reduce((t, s) => t + across(s.x, s.y) + across(s.x2!, s.y2!), 0) / (2 * secs.length); turn = secs[0].rot + Math.PI / 2; }
  else {
    if (!cut) return null;
    const on = parapets.find((p) => p !== cut.p && Math.abs(p.rot - cut.p.rot) > 0.1 && [[p.x, p.y], [p.x2!, p.y2!]].some((e) => Math.hypot(e[0] - cut.q[0], e[1] - cut.q[1]) < 0.05));
    if (!on) return null;
    cWall = across(...cut.q); turn = on.rot + Math.PI / 2;
    // the open side's own wall stands on that line, its face out as a wall's (MASON.front)
    h.d = Math.abs(cWall - edge) + MASON.front * M;
  }
  const onWall = (x: number, y: number) => Math.abs(across(x, y) - cWall) < 0.1;
  if (cut && onWall(...cut.q)) {
    RAMP_CORNERS.add(cut.p); UNDER_RAMP.add(cut.p);
    PIERS_UNDER.add(jkey(...cut.at)); RAMP_CORNERS_ENDS.add(jkey(...cut.at));
    PIER_TURN.set(jkey(...cut.q), turn);
  }
  // (where its paving meets the strip's floor: rampSides)
  const tEnd = r.h === r.low ? L : Math.min(L, ((r.h - h.floor) / (r.h - r.low!)) * L);
  // the wall's own piers, standing, on its line beside the ramp, nearest each end: one at the ramp's height there (a
  // section of the lower wall under the ramp ends at it too, and an upper wall's pier, well above it, is another wall's)
  const standing = joints.filter((j) => {
    if (!onWall(j.x, j.y) || RAMP_CORNERS_ENDS.has(jkey(j.x, j.y))) return false;
    const a = along(j.x, j.y), at = rampAt(r, a);
    return a > -RAIL_MEET && a < tEnd + RAIL_MEET && j.h >= at - 0.1 && j.h <= at + 0.6;
  });
  for (const j of standing) PIERS_UNDER.delete(jkey(j.x, j.y));
  const near = (t: number, not: number | null = null) => standing.map((j) => along(j.x, j.y)).filter((a) => Math.abs(a - t) < RAIL_MEET && a !== not).sort((a, b) => Math.abs(a - t) - Math.abs(b - t))[0] ?? null;
  // (the rail's middle on the wall's rail line: RAIL_Z behind the wall's line, toward the ramp)
  const from = near(0), near2 = near(tEnd, from), to = near2 != null && near2 - (from ?? 0) > 1 ? near2 : null;
  // (its posts at those piers are the joints' own: RAIL_POSTS)
  for (const j of standing) { const a = along(j.x, j.y); if (a === from || a === to) RAIL_POSTS.add(jkey(j.x, j.y)); }
  // (a ramp too short for two piers apart: its foot keeps its own pier, never a rail from a pier to itself)
  return { from, to, c: cWall + sg * RAIL_Z };
}
/**
 * A ramp's slab (a box `thick` u through, tilted to the slope): where its middle stands (u, from the head along the ramp,
 * and up from the slope's mid height) so its top runs exactly from the head's floor edge to the foot's. A tilted box's
 * top ends sit thick/2 * sin(tilt) further down the ramp than its middle line's, so centred at L / 2 it left a gap at the
 * head through which the head floor's side showed as a dark seam.
 * why: code/2026-12-17-ramp-heads-and-coping-ends
 */
export function rampSlab(L: number, drop: number, thick: number): { z: number; y: number } {
  const tilt = Math.atan2(drop, L), h = thick / 2;
  return { z: L / 2 - h * Math.sin(tilt), y: -h / Math.cos(tilt) + h * Math.sin(tilt) * Math.tan(tilt) };
}
/** A wall's plinth course standing out from its face (kit-drawn walls: a ramp's open side, a flight's cheek): m out, m tall, m its top falls outward, m bevelled off its outer edge, m it keeps under a sloped wall top. */
export const WALL_PLINTH = { out: 0.22, h: 0.42, weather: 0.05, bevel: 0.05, under: 0.12 };
/** Feet of kit-drawn walls (wallPlinth) for the contact film (kit-contact.ts), gathered as the pieces are built. */
const WALL_FEET: Foot[] = [];
/** The kit-drawn walls' feet gathered so far (the next buildKit starts them afresh). */
export const wallFeet = (): readonly Foot[] => WALL_FEET;
/**
 * The plinth course at the foot of a kit-drawn wall, drawn into the wall's own mesh (kit-masonry masonMats().wall: long
 * blocks, dark joints, its foot darker and mossy, no grain), out from the wall's face at `c` (u across, `sg` the way out)
 * along t0..t1 (u), from z0 up to WALL_PLINTH.h over the floor (m), its top weathered outward with a bevel on its outer
 * edge; under a sloped wall top (`topAt`, m at t) it ends where that top comes down to it, so no face passes through it. Its outline goes to WALL_FEET, so the
 * contact film rings it (no lawn lap: tufts along a long straight foot read as slivers). P: a point (across u, along u,
 * up m) in plan metres; a, o: the unit ways across and along, in plan.
 * why: code/2026-12-17-kit-wall-plinths
 */
export function wallPlinth(P: (c: number, t: number, z: number) => V3, c: number, sg: number, t0: number, t1: number, z0: number, floor: number, a: Pt, o: Pt, topAt?: (t: number) => number, hgt = WALL_PLINTH.h, chamfer = 0): Face[] {
  const pa = c, pb = c + (sg * WALL_PLINTH.out) / 0.6, pi = pb - (sg * WALL_PLINTH.bevel) / 0.6;
  // a level course, ending where a sloped wall top (topAt, linear in t) comes down to within WALL_PLINTH.under of it:
  // the wall's slope runs on to the ground past its end, never down through it
  const clear = (t: number) => (topAt ? topAt(t) - WALL_PLINTH.under - floor - hgt : 1);
  const c0 = clear(t0), c1 = clear(t1);
  const foot = (ta: number, tb: number, to: number) => WALL_FEET.push({ pts: [P(pa, ta, 0), P(to, ta, 0), P(to, tb, 0), P(pa, tb, 0)].map((q): Pt => [q[0], q[1]]), h: floor, lap: false });
  // (past its end the wall stands on the floor itself, its own foot ringed all the same)
  const T0 = t0, T1 = t1, wallFoot = pa + (sg * 0.03) / 0.6;
  if (c0 < 0 && c1 < 0) { foot(T0, T1, wallFoot); return []; }
  if (c0 < 0) { t0 += ((t1 - t0) * c0) / (c0 - c1); foot(T0, t0, wallFoot); }
  else if (c1 < 0) { t1 = t0 + ((t1 - t0) * c0) / (c0 - c1); foot(t1, T1, wallFoot); }
  const ph = floor + hgt, pw = ph - WALL_PLINTH.weather, pv = pw - WALL_PLINTH.bevel;
  const out: V3 = [sg * a[0], sg * a[1], 0], down: V3 = [o[0], o[1], 0], up: V3 = [-o[0], -o[1], 0];
  foot(t0, t1, pb);
  const end = (t: number, way: V3, dz = 0): Face => ({ pts: [P(pa, t, z0), P(pb, t, z0), P(pb, t, pv - dz), P(pi, t, pw - dz), P(pa, t, ph - dz)], out: way });
  // (`chamfer` m: its t1 end's top cut down at 45 degrees, a dressed end stone rather than a sawn-off course)
  const ch = Math.min(chamfer, WALL_PLINTH.h / 2, (t1 - t0) * 0.6 / 2), te = t1 - ch / 0.6;
  const faces: Face[] = [
    { pts: [P(pa, t0, ph), P(pi, t0, pw), P(pi, te, pw), P(pa, te, ph)], out: [0, 0, 1] },
    { pts: [P(pi, t0, pw), P(pb, t0, pv), P(pb, te, pv), P(pi, te, pw)], out: [out[0], out[1], 1] },
    { pts: [P(pb, t0, z0), P(pb, t1, z0), P(pb, t1, pv - ch), P(pb, te, pv), P(pb, t0, pv)], out },
    end(t0, up), end(t1, down, ch),
  ];
  if (ch > 0) faces.push(
    { pts: [P(pa, te, ph), P(pi, te, pw), P(pi, t1, pw - ch), P(pa, t1, ph - ch)], out: [o[0], o[1], 1] },
    { pts: [P(pi, te, pw), P(pb, te, pv), P(pb, t1, pv - ch), P(pi, t1, pw - ch)], out: [o[0] + out[0], o[1] + out[1], 1] },
  );
  return faces;
}
/** A ramp's foot on its open side: u the end pier runs along, m its top stands over the coping's, u it stands proud of the coping's inner side, m its plinth-course base stands out round the plinth; m the coping past it is wide (in from the wall's face), m thick, m it stands proud of the wall; the foot pier at the toe: u along, m its shaft's least height, m its base course's height, m the base steps out, m its shaft stands proud of the wall, m its cap, m the cap overhangs. */
export const RAMP_FOOT = { block: 0.6, rise: 0.08, proud: 0.05, pierBase: 0.05, copeW: 0.34, copeH: 0.13, lip: 0.03, footBlock: 0.7, footH: 0.38, footBase: 0.12, footStep: 0.07, footProud: 0.08, cap: 0.06, capOver: 0.04 };
/**
 * A ramp's open side at its foot, as a builder would end it: the sloped coping stops where its underside comes down to
 * WALL_PLINTH.under over the plinth's top, into an end pier standing on the ground (its base the plinth course wrapped
 * round it, its shaft in the dressed stone, its top a little over the coping's). The level plinth runs from the head
 * and ends into the pier; past it the side wall stands on the ground with no plinth, its face the walls' masonry down to
 * the lawn, under the same slender coping riding the slope on into a low foot pier on the lawn at the toe (a stepped
 * base course of the walls' stone, a dressed shaft and cap). So nothing level runs on beside the
 * falling paving and nothing sloped runs through the plinth. With no own end at the foot (`ownEnd` false: the rail
 * meets a wall's pier there) or a slope that never comes down to the plinth, the coping runs the full length and the
 * plinth ends under it. P, top, sg, a, o as wallPlinth's; cOut the wall's outer face, cin..cpo the coping's span
 * across, th its thickness (m), tStart..tEnd its run (u). Returns the masonry faces, the coping's past the pier and the piers' shafts and caps (laid
 * face by face: plainStone 'dressed'), where the upper coping ends, and the pier (its middle t, its top m) if any.
 * why: code/2026-12-17-ramp-foot-one-piece
 */
export function rampFoot(P: (c: number, t: number, z: number) => V3, top: (t: number) => number, sg: number, cOut: number, cin: number, cpo: number, th: number,
  tStart: number, tEnd: number, z0: number, floor: number, a: Pt, o: Pt, ownEnd: boolean): { wall: Face[]; cope: Face[]; piers: Face[]; copeEnd: number; block: { t: number; top: number } | null } {
  const ph = floor + WALL_PLINTH.h, seat = ph + WALL_PLINTH.under;
  const o3: V3 = [sg * a[0], sg * a[1], 0], down: V3 = [o[0], o[1], 0], up3: V3 = [-o[0], -o[1], 0];
  // where the coping's underside comes down to the seat (top falls along t)
  let tStar = tEnd;
  if (top(tEnd) - 0.02 < seat) {
    let lo = tStart, hi = tEnd;
    for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (top(mid) - 0.02 >= seat) lo = mid; else hi = mid; }
    tStar = lo;
  }
  const wall: Face[] = [], cope: Face[] = [], piers: Face[] = [];
  const blocked = ownEnd && tStar < tEnd - 1e-6 && tStar - RAMP_FOOT.block > tStart;
  if (!blocked) {
    // (the old rule: the coping rides on to the end, the plinth ending under it)
    wall.push(...wallPlinth(P, cOut, sg, 0, tEnd, z0, floor, a, o, (t) => top(t) - 0.02));
    return { wall, cope, piers, copeEnd: tEnd, block: null };
  }
  // the end pier: from the ground up to over the coping's end, its base wrapped by the plinth course (which ends into
  // it), its shaft in the dressed stone; the plinth never runs on level past it while the paving falls
  const b1 = tStar, b0 = tStar - RAMP_FOOT.block, bt = top(b0) + th + RAMP_FOOT.rise;
  const across = (m: number) => cOut + (sg * m) / 0.6, ki = cin - sg * RAMP_FOOT.proud;
  // (each face its own texture coordinates in metres from the box's corner: dressed stone laid face by face reads its
  // stones from them, and the plan's own coordinates, hundreds of metres, broke its per-stone shade into a fine hatching)
  const box = (out: Face[], c0: number, c1: number, t0: number, t1: number, za: number, zb: number) => {
    const ac = (c: number) => Math.abs(c - c0) * 0.6, al = (t: number) => (t - t0) * 0.6;
    out.push(
      { pts: [P(c0, t0, zb), P(c1, t0, zb), P(c1, t1, zb), P(c0, t1, zb)], out: [0, 0, 1], uv: [[al(t0), ac(c0)], [al(t0), ac(c1)], [al(t1), ac(c1)], [al(t1), ac(c0)]] },
      { pts: [P(c1, t0, za), P(c1, t1, za), P(c1, t1, zb), P(c1, t0, zb)], out: o3, uv: [[al(t0), za], [al(t1), za], [al(t1), zb], [al(t0), zb]] },
      { pts: [P(c0, t0, za), P(c0, t1, za), P(c0, t1, zb), P(c0, t0, zb)], out: [-o3[0], -o3[1], 0], uv: [[al(t0), za], [al(t1), za], [al(t1), zb], [al(t0), zb]] },
      { pts: [P(c0, t0, za), P(c1, t0, za), P(c1, t0, zb), P(c0, t0, zb)], out: up3, uv: [[ac(c0), za], [ac(c1), za], [ac(c1), zb], [ac(c0), zb]] },
      { pts: [P(c0, t1, za), P(c1, t1, za), P(c1, t1, zb), P(c0, t1, zb)], out: down, uv: [[ac(c0), za], [ac(c1), za], [ac(c1), zb], [ac(c0), zb]] });
  };
  wall.push(...wallPlinth(P, cOut, sg, 0, b0 + 0.1, z0, floor, a, o));
  const pb = RAMP_FOOT.pierBase;
  box(wall, ki, across(WALL_PLINTH.out + pb), b0 - pb / 0.6, b1 + pb / 0.6, z0, ph);
  box(piers, ki, across(WALL_PLINTH.out - 0.02), b0, b1, ph - 0.01, bt);
  const ring = (c0: number, c1: number, t0: number, t1: number) => WALL_FEET.push({ pts: [P(c0, t0, 0), P(c1, t0, 0), P(c1, t1, 0), P(c0, t1, 0)].map((q): Pt => [q[0], q[1]]), h: floor, lap: false });
  ring(cOut, across(WALL_PLINTH.out + pb), b0 - pb / 0.6, b1 + pb / 0.6);
  // past it: the same slender coping rides the slope on down the side wall (its face the walls' masonry all the way to
  // the lawn, no second stone under it) into a low foot pier standing on the lawn at the toe: a stepped base course of
  // the walls' stone, a dressed shaft and cap
  const F = RAMP_FOOT, f1 = tEnd, f0 = tEnd - F.footBlock;
  if (f0 > b1 + 0.3) {
    const q = (c: number, t: number, dz: number) => P(c, t, top(t) + dz);
    const slopeT = (top(tStart) - top(tEnd)) / Math.max(1e-6, (tEnd - tStart) * 0.6), slopeK = Math.hypot(1, slopeT);
    const cv = (t: number, dz: number): [number, number] => [(t * 0.6 - (top(t) + dz) * slopeT) / slopeK, dz / slopeK];   // (joints square to the slope)
    // (slender: F.copeW m wide over the wall's outer edge, F.lip proud of its face; the ramp's paving runs on to it)
    const ca = b1 - 0.1, cb = f0 + 0.1, ci = across(-F.copeW), co = across(F.lip);
    const ct = (c: number, t: number): [number, number] => [cv(t, F.copeH)[0], c * 0.6 * sg];   // (its top laid along the slope: stones across it)
    cope.push({ pts: [q(ci, ca, F.copeH), q(co, ca, F.copeH), q(co, cb, F.copeH), q(ci, cb, F.copeH)], out: [0, 0, 1], uv: [ct(ci, ca), ct(co, ca), ct(co, cb), ct(ci, cb)] },
      { pts: [q(co, ca, -0.02), q(co, cb, -0.02), q(co, cb, F.copeH), q(co, ca, F.copeH)], out: o3, uv: [cv(ca, -0.02), cv(cb, -0.02), cv(cb, F.copeH), cv(ca, F.copeH)] },
      { pts: [q(ci, ca, -0.02), q(ci, cb, -0.02), q(ci, cb, F.copeH), q(ci, ca, F.copeH)], out: [-o3[0], -o3[1], 0], uv: [cv(ca, -0.02), cv(cb, -0.02), cv(cb, F.copeH), cv(ca, F.copeH)] });
    const st = F.footStep / 0.6, sTop = floor + F.footBase, shTop = Math.max(top(f0) + F.copeH + F.rise, floor + F.footH), fo = across(F.footProud), fi = ci - sg * RAMP_FOOT.proud;
    box(wall, fi - sg * st, fo + sg * st, f0 - st, f1 + st, z0, sTop);
    box(piers, fi, fo, f0, f1, sTop - 0.01, shTop);
    box(piers, fi - sg * F.capOver / 0.6, fo + sg * F.capOver / 0.6, f0 - F.capOver / 0.6, f1 + F.capOver / 0.6, shTop - 0.005, shTop + F.cap);
    ring(fi - sg * st, fo + sg * st, f0 - st, f1 + st);
  }
  ring(cOut, across(0.03), b1, tEnd);   // (the side wall's own foot past the pier)
  return { wall, cope, piers, copeEnd: b0 + 0.1, block: { t: (b0 + b1) / 2, top: bt } };   // (the coping's end inside the pier: no shared face)
}
/**
 * A flight's plain cheek wall (side -1 its head's start side, 1 its end side): a wall in the walls' own stone (kit-masonry
 * masonMats: coursed blocks, its foot darker and mossy), from under the lower floor up to its sloped top `cap` m over the
 * treads' line, on a plinth course along its outer face (wallPlinth), one mesh drawn in the scene's frame as a ramp's
 * sides are (mats: the walls' stone).
 * why: code/2026-12-17-kit-wall-plinths
 */
export function cheekWall(g: THREE.Group, it: Inst, side: number, W: number, L: number, cap: number, mats: { wall: THREE.Material } = masonMats()) {
  const m = 0.6, ax = (it.x2! - it.x) / W, ay = (it.y2! - it.y) / W, ox = it.dx!, oy = it.dy!, floor = it.low!;
  const P = (c: number, t: number, z: number): V3 => [(it.x + ax * c + ox * t) * m, (it.y + ay * c + oy * t) * m, z];
  const x0 = side < 0 ? -0.6 : W, x1 = x0 + 0.6, cOut = side < 0 ? x0 : x1, cIn = side < 0 ? x1 : x0, sg = side, Lc = L + 0.1;
  const top = (t: number) => it.h + cap - ((it.h - floor) * t) / L, z0 = floor - 0.25;
  const o3: V3 = [sg * ax, sg * ay, 0], down: V3 = [ox, oy, 0], up3: V3 = [-ox, -oy, 0];
  const wall: Face[] = [
    { pts: [P(cOut, 0, z0), P(cOut, Lc, z0), P(cOut, Lc, top(Lc)), P(cOut, 0, top(0))], out: o3 },
    { pts: [P(cIn, 0, z0), P(cIn, Lc, z0), P(cIn, Lc, top(Lc)), P(cIn, 0, top(0))], out: [-o3[0], -o3[1], 0] },
    { pts: [P(x0, 0, top(0)), P(x1, 0, top(0)), P(x1, Lc, top(Lc)), P(x0, Lc, top(Lc))], out: [0, 0, 1] },
    { pts: [P(x0, 0, z0), P(x1, 0, z0), P(x1, 0, top(0)), P(x0, 0, top(0))], out: up3 },
    { pts: [P(x0, Lc, z0), P(x1, Lc, z0), P(x1, Lc, top(Lc)), P(x0, Lc, top(Lc))], out: down },
  ];
  wall.push(...wallPlinth(P, cOut, sg, 0, Lc, z0, floor, [ax, ay], [ox, oy], top));
  const back = new THREE.Matrix4().copy(g.matrix).invert().multiply(new THREE.Matrix4().makeTranslation(0, yOf(floor), 0));
  for (const [faces, mat] of [[wall, mats.wall]] as [Face[], THREE.Material][]) {
    const mesh = new THREE.Mesh(geometry(faces.map((f) => ({ ...f, pts: f.pts.map((p): V3 => [p[0], p[1], p[2] - floor]) }))), mat);
    mesh.matrixAutoUpdate = false; mesh.matrix.copy(back); mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'cheek';
    g.add(mesh);
  }
}
/** A ramp's open side wall's dressing (sideDress): pilasters about every RAMP_SIDE.spacing m, MASON.pilaster proud, `width` m wide, where the wall stands at least `min` m over its plinth; a string course `band` m tall, `bandOut` proud, at `bandAt` of the head's height, ending where the top comes within `under` m of it. */
export const RAMP_SIDE = { spacing: 4.8, width: 0.6, min: 1.0, band: 0.18, bandOut: 0.07, bandAt: 0.55, under: 0.15 };
/** The climbers found on ramps' open side walls as a scene's ramps are drawn (buildKit grows them). */
const SIDE_CLIMBERS: { c: ClimbSpot; low: number }[] = [];
/** Whether a point (u) is lawn on a floor (m): runDresser's `soil`, set by buildKit for the ramps' climbers. */
let RUN_SOIL: ((x: number, y: number, low: number) => boolean) | null = null;
/** Whether a point (u) is paving on a floor (m): runDresser's `paved`, set by buildKit for the ramps' toe kerbs. */
let RUN_PAVED: ((x: number, y: number, low: number) => boolean) | null = null;
/** How far (u) past a ramp's toe a kerb runs on to meet paving (toeKerb); further, the toe stands on the lawn by itself. */
export const TOE_REACH = 2.5;
/** How far out (u) from the toe's outer face a kerb return follows the paving's edge, and its width (u) behind that edge. */
export const KERB_RETURN = { reach: 2, step: 0.25, width: 0.5 };
/**
 * Where a ramp's toe already stands on the paving's edge but the edge curves away outward, a lawn wedge is left between
 * the toe's outer face and the edge: the kerb returns, following the edge's own curve a few steps out (KERB_RETURN),
 * the toe base course's height, so the paving ends in stone and not in a sliver of grass. Traced by `paved`: for each
 * step outward from the toe's outer face the first paving past the toe's end line; it stops where the edge leaves the
 * toe's reach or the paving comes up square to the toe (no wedge). Faces as toeKerb's.
 * why: code/2026-12-21-ramp-kerb-return
 */
export function kerbReturn(P: (c: number, t: number, z: number) => V3, sg: number, tEnd: number, floor: number, z0: number, a: Pt, o: Pt, paved: (c: number, t: number) => boolean, co: number): Face[] {
  const K = KERB_RETURN, zt = floor + RAMP_FOOT.footBase, pts: { c: number; t: number }[] = [];
  for (let c = co, n = 0; n <= K.reach / K.step; n++, c = co + (sg * n * K.step) / 0.6) {
    let te = -1;
    for (let t = tEnd - 0.5; t <= tEnd + TOE_REACH; t += 0.1) if (paved(c, t)) { te = t; break; }
    if (te < 0) break;
    pts.push({ c, t: te });
  }
  // (the paving on the toe's own end line all along: nothing to return to)
  if (pts.length < 2 || pts.every((q) => q.t <= tEnd + 0.15)) return [];
  const faces: Face[] = [], o3: V3 = [sg * a[0], sg * a[1], 0], w = K.width;
  const wedge = pts.map((q) => ({ c: q.c, t: q.t + 0.02, b: Math.min(q.t - w, tEnd - 0.05) }));
  let u0 = 0;
  for (let k = 0; k + 1 < wedge.length; k++) {
    const p = wedge[k], q = wedge[k + 1], dc = (q.c - p.c) * 0.6, dt = (q.t - p.t) * 0.6, d = Math.hypot(dc, dt) || 1;
    // (the edge's normal on the paving side: along +t, turned with the edge's slant)
    let nc = -dt / d, nt = dc / d; if (nt < 0) { nc = -nc; nt = -nt; }
    const n: V3 = [nc * a[0] + nt * o[0], nc * a[1] + nt * o[1], 0], u1 = u0 + d;
    faces.push(
      { pts: [P(p.c, p.b, zt), P(q.c, q.b, zt), P(q.c, q.t, zt), P(p.c, p.t, zt)], out: [0, 0, 1], uv: [[u0, 0], [u1, 0], [u1, (q.t - q.b) * 0.6], [u0, (p.t - p.b) * 0.6]] },
      { pts: [P(p.c, p.b, z0), P(q.c, q.b, z0), P(q.c, q.b, zt), P(p.c, p.b, zt)], out: [-o[0], -o[1], 0], uv: [[u0, z0], [u1, z0], [u1, zt], [u0, zt]] },
      { pts: [P(p.c, p.t, z0), P(q.c, q.t, z0), P(q.c, q.t, zt), P(p.c, p.t, zt)], out: n, uv: [[u0, z0], [u1, z0], [u1, zt], [u0, zt]] });
    u0 = u1;
  }
  const e = wedge[wedge.length - 1];
  faces.push({ pts: [P(e.c, e.b, z0), P(e.c, e.t, z0), P(e.c, e.t, zt), P(e.c, e.b, zt)], out: o3, uv: [[0, z0], [w, z0], [w, zt], [0, zt]] });
  return faces;
}
/**
 * The kerb at a ramp's toe on its open side: where the paving the ramp comes down to lies within TOE_REACH u past the
 * foot pier along the side wall's line, the toe's base course runs on level (RAMP_FOOT.footBase over the floor, the
 * coping's width across) to it, a kerb between lawn and paving, so the toe never stops square on a strip of lawn
 * short of the paving. `paved(c, t)` says whether the ground there is paving on the floor. Faces in plan metres
 * (P), dressed stone laid face by face.
 * why: code/2026-12-18-walls-dressed-by-rule
 */
export function toeKerb(P: (c: number, t: number, z: number) => V3, sg: number, cOut: number, tEnd: number, floor: number, z0: number, a: Pt, o: Pt, paved: (c: number, t: number) => boolean): Face[] {
  const F = RAMP_FOOT, across = (m: number) => cOut + (sg * m) / 0.6, ci = across(-F.copeW) - sg * F.proud, co = across(F.footProud), cm = (ci + co) / 2;
  if (paved(cm, tEnd + 0.1)) return kerbReturn(P, sg, tEnd, floor, z0, a, o, paved, co);   // (the toe already stands on the paving's edge: its curve is followed)
  let tp = -1;
  for (let t = tEnd + 0.25; t <= tEnd + TOE_REACH; t += 0.25) if (paved(cm, t) || paved(ci, t)) { tp = t + 0.35; break; }
  if (tp < 0) return [];
  const t0 = tEnd - 0.05, zt = floor + F.footBase, o3: V3 = [sg * a[0], sg * a[1], 0];
  const ac = (c: number) => Math.abs(c - ci) * 0.6, al = (t: number) => (t - t0) * 0.6;
  return [
    { pts: [P(ci, t0, zt), P(co, t0, zt), P(co, tp, zt), P(ci, tp, zt)], out: [0, 0, 1], uv: [[al(t0), ac(ci)], [al(t0), ac(co)], [al(tp), ac(co)], [al(tp), ac(ci)]] },
    { pts: [P(co, t0, z0), P(co, tp, z0), P(co, tp, zt), P(co, t0, zt)], out: o3, uv: [[al(t0), z0], [al(tp), z0], [al(tp), zt], [al(t0), zt]] },
    { pts: [P(ci, t0, z0), P(ci, tp, z0), P(ci, tp, zt), P(ci, t0, zt)], out: [-o3[0], -o3[1], 0], uv: [[al(t0), z0], [al(tp), z0], [al(tp), zt], [al(t0), zt]] },
    { pts: [P(ci, tp, z0), P(co, tp, z0), P(co, tp, zt), P(ci, tp, zt)], out: [o[0], o[1], 0], uv: [[ac(ci), z0], [ac(co), z0], [ac(co), zt], [ac(ci), zt]] },
  ];
}
/**
 * A ramp's open side wall dressed as the masonry walls are (kit-masonry.ts runVolume), so its long face reads as built,
 * not flat: flat pilasters in dressed stone standing on its plinth course up under the coping, a level string course
 * between them ending where the falling top comes down to it, and a climber's place in its middle bay where the wall
 * is tall. P, top, sg, a, o as wallPlinth's; cOut its face (u across), t0..t1 (u) the run of face to dress (short of
 * the foot's pier), floor (m) its foot.
 * why: code/2026-12-18-walls-dressed-by-rule
 */
export function sideDress(P: (c: number, t: number, z: number) => V3, top: (t: number) => number, sg: number, cOut: number, t0: number, t1: number, floor: number, a: Pt, o: Pt): { wall: Face[]; piers: Face[]; climb: ClimbSpot[] } {
  const S = RAMP_SIDE, wall: Face[] = [], piers: Face[] = [], climb: ClimbSpot[] = [], seat = floor + WALL_PLINTH.h - 0.02;
  const o3: V3 = [sg * a[0], sg * a[1], 0], up3: V3 = [-o[0], -o[1], 0], dn3: V3 = [o[0], o[1], 0];
  const across = (m: number) => cOut + (sg * m) / 0.6, len = (t1 - t0) * 0.6;
  if (len < S.spacing) return { wall, piers, climb };
  // the pilasters' places: evenly along it, about S.spacing apart, the last short of where the wall gets low
  const n = Math.max(1, Math.round(len / S.spacing)), at: number[] = [];
  for (let k = 1; k < n; k++) { const t = t0 + ((t1 - t0) * k) / n; if (top(t) - 0.02 - seat >= S.min) at.push(t); }
  const hw = S.width / 2 / 0.6, f = across(MASON.pilaster), uvs = (za: number, zb: number, wa: number, wb: number): [number, number][] => [[wa, za], [wb, za], [wb, zb], [wa, zb]];
  for (const t of at) {
    const ta = t - hw, tb = t + hw, za = top(ta) - 0.02, zb = top(tb) - 0.02;
    piers.push(
      { pts: [P(f, ta, seat), P(f, tb, seat), P(f, tb, zb), P(f, ta, za)], out: o3, uv: uvs(seat, Math.max(za, zb), 0, S.width).map((q, i) => (i === 2 ? [q[0], zb] : i === 3 ? [q[0], za] : q)) as [number, number][] },
      { pts: [P(cOut, ta, seat), P(f, ta, seat), P(f, ta, za), P(cOut, ta, za)], out: up3, uv: uvs(seat, za, 0, MASON.pilaster) },
      { pts: [P(f, tb, seat), P(cOut, tb, seat), P(cOut, tb, zb), P(f, tb, zb)], out: dn3, uv: uvs(seat, zb, 0, MASON.pilaster) },
      // (its top, under the coping, which stands less proud: seen from above)
      { pts: [P(cOut, ta, za), P(f, ta, za), P(f, tb, zb), P(cOut, tb, zb)], out: [0, 0, 1] },
    );
  }
  // the string course: level at S.bandAt of the head's height, out to where the falling top comes down to it
  const zb0 = floor + (top(t0) - floor) * S.bandAt, zb1 = zb0 + S.band;
  let te = t1;
  if (top(t1) - S.under < zb1) { let lo = t0, hi = t1; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (top(m) - S.under >= zb1) lo = m; else hi = m; } te = lo; }
  if (te - t0 > 1 && zb0 > seat + 0.5) {
    const bo = across(S.bandOut);
    wall.push(
      { pts: [P(bo, t0, zb0), P(bo, te, zb0), P(bo, te, zb1), P(bo, t0, zb1)], out: o3 },
      { pts: [P(cOut, t0, zb1), P(bo, t0, zb1), P(bo, te, zb1), P(cOut, te, zb1)], out: [0, 0, 1] },
      { pts: [P(cOut, t0, zb0), P(cOut, te, zb0), P(bo, te, zb0), P(bo, t0, zb0)], out: [0, 0, -1] },
      { pts: [P(bo, te, zb0), P(cOut, te, zb0), P(cOut, te, zb1), P(bo, te, zb1)], out: dn3 },
      { pts: [P(cOut, t0, zb0), P(bo, t0, zb0), P(bo, t0, zb1), P(cOut, t0, zb1)], out: up3 },
    );
  }
  // a climber in the bay nearest the middle of the wall's tall part
  const bays = [t0, ...at, t1], tall = bays.slice(1).map((tb, k) => ({ ta: bays[k], tb })).filter((b) => top((b.ta + b.tb) / 2) - floor > 2.2);
  if (tall.length) {
    const b = tall[Math.floor((tall.length - 1) / 2)], tm = (b.ta + b.tb) / 2, p = P(cOut, tm, 0);
    climb.push({ at: [p[0], p[1]], out: [sg * a[0], sg * a[1]], w: Math.min(3, (b.tb - b.ta) * 0.6 - 0.9), h: Math.min(4.5, top(tm) - floor - 0.4) });
  }
  return { wall, piers, climb };
}
/** How far a bare ramp's banks lean out for each metre they are high. */
const BANK_LEAN = 0.8;
/**
 * A ramp's sides against a wall: the strip between filled, from the ramp's paving down to the strip's floor, in the
 * walls' stone (kit-masonry.ts). Where the wall falls away beyond, the fill's face stands flush on the wall below, with
 * a sloped coping and the balustrade following the slope.
 */
function rampSides(g: THREE.Group, it: Inst, W: number, L: number) {
  const hugs = RAMP_HUGS.get(it);
  if (!hugs) return;
  const mats = masonMats(), m = 0.6;   // metres per u
  const ax = (it.x2! - it.x) / W, ay = (it.y2! - it.y) / W, ox = it.dx!, oy = it.dy!;
  // a point at (across u, down u) from the head's start, in plan metres; the paving's height (m) there
  const P = (c: number, t: number, z: number): V3 => [(it.x + ax * c + ox * t) * m, (it.y + ay * c + oy * t) * m, z];
  const top = (t: number) => rampAt(it, t);
  hugs.forEach((h, side) => {
    if (!h) return;
    // (an open side's wall stands under the paving's edge, 0.6 u thick)
    const t_ = Math.max(h.d, 0.6), c0 = side ? W + h.d - t_ : -h.d, c1 = side ? W + h.d : -h.d + t_, cOut = side ? c1 : c0, sg = side ? 1 : -1;
    const z0 = h.floor - 0.25, N = 12, wall: Face[] = [], cope: Face[] = [], piers: Face[] = [];
    // where the paving is above the strip's floor
    const tEnd = h.kind === 'bank' ? L : Math.min(L, it.h === it.low ? L : ((it.h - h.floor) / (it.h - it.low!)) * L);
    if (tEnd <= 0.05) return;
    // on a wall it rides: back over the head's corner to the wall's pier the rail runs from (rampRail)
    const rail = RAMP_RAILS.get(it)?.[side] ?? null, tStart = Math.min(0, rail?.from ?? 0);
    const ts = Array.from({ length: N + 1 }, (_, k) => tStart + ((tEnd - tStart) * k) / N);
    const o3: V3 = [sg * ax, sg * ay, 0], down: V3 = [ox, oy, 0], up3: V3 = [-ox, -oy, 0];
    // the outer face (or, against a rising wall, nothing: it lies on the wall's face) and the head's end
    // (a bare ramp's side is a bank: of earth as the steps' beside it, laid over this face (lowBanks), or, between rock ones and off the country lands, of grass leaning out to its foot)
    const lean = (t: number): number => cOut + (it.bare && (bareScarps() || !GROUND_U.grCountry.value) ? sg * (BANK_LEAN * Math.max(0, top(t) - h.floor)) / m : 0);
    if (h.kind === 'drop') for (let k = 0; k < N; k++) wall.push({ pts: [P(lean(ts[k]), ts[k], z0), P(lean(ts[k + 1]), ts[k + 1], z0), P(cOut, ts[k + 1], top(ts[k + 1])), P(cOut, ts[k], top(ts[k]))], out: o3 });
    // (its brim laps over the slab, whose edge would show as a crack)
    if (h.kind === 'drop' && it.bare) for (let k = 0; k < N; k++) wall.push({ pts: [P(cOut - sg * 0.35, ts[k], top(ts[k]) + 0.002), P(cOut - sg * 0.35, ts[k + 1], top(ts[k + 1]) + 0.002), P(cOut, ts[k + 1], top(ts[k + 1])), P(cOut, ts[k], top(ts[k]))], out: [0, 0, 1] });
    if (h.kind !== 'bank') wall.push({ pts: [P(c0, tStart, z0), P(c1, tStart, z0), P(c1, tStart, top(0)), P(c0, tStart, top(0))], out: up3 });
    // against a rising wall: the strip's top, flush under the paving, so no gap shows down into it where the wall's end
    // stops short of the ramp's head (masonry runs cut on the head's line: HEAD_ENDS)
    if (h.kind === 'rise') for (let k = 0; k < N; k++) wall.push({ pts: [P(c0, ts[k], top(ts[k]) - 0.004), P(c0, ts[k + 1], top(ts[k + 1]) - 0.004), P(c1, ts[k + 1], top(ts[k + 1]) - 0.004), P(c1, ts[k], top(ts[k]) - 0.004)], out: [0, 0, 1] });
    // and on under that wall's end where it stops short of the head's corner, or the landing's side shows red in the gap
    const he = h.kind === 'rise' ? HEAD_ENDS.get(jkey(it.x + ax * (side ? W : 0), it.y + ay * (side ? W : 0))) : undefined;
    if (he) {
      const cq = (he.q[0] - it.x) * ax + (he.q[1] - it.y) * ay, tq = (he.q[0] - it.x) * ox + (he.q[1] - it.y) * oy, z = top(0) - 0.004;   // (level with the landing along its cut corner, down to the paving beside it)
      wall.push({ pts: [P(cOut, 0, z), P(cq, tq, z), P(cq, 0, z)], out: [0, 0, 1] }, { pts: [P(cOut, 0, z), P(cOut, tq, top(tq) - 0.004), P(cq, tq, z)], out: [0, 0, 1] });
      // the landing's side along that cut, where the paving beside it has sloped down a little: a hair in front of it (its stones lie 3 cm proud of its height)
      const cr = side ? W : 0, dc = Math.abs(cq - cr), D = Math.hypot(dc, tq), nc = (-sg * tq) / D, nt = dc / D, e = 0.01, zt = top(0) + 0.028;
      wall.push({ pts: [P(cr + nc * e, nt * e, zt), P(cq + nc * e, tq + nt * e, zt), P(cq + nc * e, tq + nt * e, z - 0.6), P(cr + nc * e, nt * e, z - 0.6)], out: [ax * nc + ox * nt, ay * nc + oy * nt, 0] });
    }
    if (h.kind !== 'bank' && tEnd < L - 0.05) wall.push({ pts: [P(c0, tEnd, z0), P(c1, tEnd, z0), P(c1, tEnd, h.floor), P(c0, tEnd, h.floor)], out: down });
    // an open side's own wall stands on a plinth course at its foot, as a building does (wallPlinth)
    if (!it.bare && (h.kind === 'drop' || h.kind === 'bank')) {
      // the coping: a sloped slab of dressed stone along the outer edge, a little proud of the face
      // (from the paving's edge out, never over the paving itself, which the sim lets wizards walk to its edge)
      // (under a rail on a wall's rail line: from just inside that line)
      const cin0 = cOut - sg * Math.min(1.1, h.d), cin = !rail ? cin0 : side ? Math.min(cin0, rail.c - 0.3) : Math.max(cin0, rail.c + 0.3);
      const cpo = cOut + sg * 0.1, th = 0.16;
      const q = (c: number, t: number, dz: number) => P(c, t, top(t) + dz);
      // an open side's own wall stands on a plinth course, the coping ending on a dressed block on it at the foot (rampFoot)
      const foot = h.kind === 'drop' && !h.secs.length ? rampFoot(P, top, sg, cOut, cin, cpo, th, tStart, tEnd, z0, h.floor, [ax, ay], [ox, oy], rail?.to == null) : null;
      if (foot) { wall.push(...foot.wall); cope.push(...foot.cope); piers.push(...foot.piers); }
      // its long face dressed as a masonry wall's: pilasters, a string course, a climber over soil (sideDress)
      if (h.kind === 'drop' && !h.secs.length) {
        const sd = sideDress(P, top, sg, cOut, tStart, foot?.block ? foot.block.t - RAMP_FOOT.block : tEnd, h.floor, [ax, ay], [ox, oy]);
        wall.push(...sd.wall); piers.push(...sd.piers);
        for (const c of sd.climb) if (RUN_SOIL?.(c.at[0] * M + c.out[0] * 1.2, c.at[1] * M + c.out[1] * 1.2, h.floor)) SIDE_CLIMBERS.push({ c, low: h.floor });
      }
      // past the toe, where lawn lies between it and the paving it comes down to: a kerb runs on level to the paving
      if (foot?.block && RUN_PAVED) piers.push(...toeKerb(P, sg, cOut, tEnd, h.floor, z0, [ax, ay], [ox, oy], (c, t) => { const q = P(c, t, 0); return RUN_PAVED!(q[0] * M, q[1] * M, h.floor); }));
      const t0 = tStart, t1 = foot?.copeEnd ?? tEnd;
      // (its sides' stone laid along the slope, its joints square to it, not plumb)
      const cT = (it.h - it.low!) / (L * 0.6), ck = Math.hypot(1, cT), cv = (t: number, dz: number): [number, number] => [(t * 0.6 - (top(t) + dz) * cT) / ck, dz / ck];
      // (its own plain stone: it rides the slope, so a foot's grime measured from the strip's floor would blacken it)
      const ct = (c: number, t: number): [number, number] => [cv(t, th)[0], c * 0.6 * sg];   // (its top laid along the slope too: stones across it, no joint down its length)
      cope.push({ pts: [q(cin, t0, th), q(cpo, t0, th), q(cpo, t1, th), q(cin, t1, th)], out: [0, 0, 1], uv: [ct(cin, t0), ct(cpo, t0), ct(cpo, t1), ct(cin, t1)] },
        { pts: [q(cpo, t0, -0.02), q(cpo, t1, -0.02), q(cpo, t1, th), q(cpo, t0, th)], out: o3, uv: [cv(t0, -0.02), cv(t1, -0.02), cv(t1, th), cv(t0, th)] },
        { pts: [q(cin, t0, -0.02), q(cin, t1, -0.02), q(cin, t1, th), q(cin, t0, th)], out: [-o3[0], -o3[1], 0], uv: [cv(t0, -0.02), cv(t1, -0.02), cv(t1, th), cv(t0, th)] },
        { pts: [q(cin, t0, -0.02), q(cpo, t0, -0.02), q(cpo, t0, th), q(cin, t0, th)], out: up3 },
        { pts: [q(cin, t1, -0.02), q(cpo, t1, -0.02), q(cpo, t1, th), q(cin, t1, th)], out: down });
      // the balustrade on it, following the slope, with piers between (as on a flight's cheeks)
      if (h.kind === 'drop') {
        // the balustrade on it down the slope, a post at each joint about RAIL_EVERY apart: on a wall it rides, on the
        // wall's rail line, from the wall's post at the head (or its own) to the wall's at the foot (or its own), those
        // drawn by their joints (rampRail, RAIL_POSTS)
        const cx = rail ? rail.c : (cin + cpo) / 2;
        const ra = rail?.from ?? 0, rb = rail?.to ?? foot?.block?.t ?? tEnd, ownA = rail?.from == null, ownB = rail?.to == null;
        const run = spans(P(cx, ra, top(ra) + th), P(cx, rb, top(rb) + th), RAIL_EVERY), last = run.length - 1;
        if (ownB && foot?.block) run[last][2] = foot.block.top - 0.02;   // (its own end post on the foot's end block, as the block's top)
        const lent = new Set([...(ownA ? [] : [0]), ...(ownB ? [] : [last])]);
        for (const faces of railRun(run, 'balustrade', { posts: run.map((_, i) => i), borrowed: lent })) piers.push(...faces);
      }
    }
    // drawn in the scene's own frame (the ramp's group may be mirrored), its foot at the strip's floor
    const back = new THREE.Matrix4().copy(g.matrix).invert().multiply(new THREE.Matrix4().makeTranslation(0, yOf(h.floor), 0));
    for (const [faces, mat] of [[wall, it.bare ? floorMat(it.mat === 'quarry' ? 'quarry' : 'meadow') : mats.wall], [cope, plainStone('dressed')], [piers, plainStone('dressed')]] as [Face[], THREE.Material][]) {
      if (!faces.length) continue;
      const lift = faces.map((f) => ({ ...f, pts: f.pts.map((p): V3 => [p[0], p[1], p[2] - h.floor]) }));
      const mesh = new THREE.Mesh(geometry(lift), mat);
      // (a bank is lit nearly as the open ground it runs out into, or its grass comes out another colour)
      if (it.bare && faces === wall) { const n = mesh.geometry.getAttribute('normal'); for (let q = 0; q < n.count; q++) { const v = new THREE.Vector3(n.getX(q) * 0.25, 1, n.getZ(q) * 0.25).normalize(); n.setXYZ(q, v.x, v.y, v.z); } mesh.userData.slab = true; }
      mesh.matrixAutoUpdate = false; mesh.matrix.copy(back); mesh.castShadow = !(it.bare && faces === wall); mesh.receiveShadow = true;
      g.add(mesh);
    }
  });
}

let bankEarth: THREE.MeshStandardMaterial | null = null;
/** The bare earth of those banks: a picture of its own, laid along the face by its uv. (The boards' kind of material, so no shader of its own.) */
const BANK_EARTH = (): THREE.MeshStandardMaterial => (bankEarth ??= new THREE.MeshStandardMaterial({ map: RAW['bank-earth'] ?? null, vertexColors: true, roughness: 0.95 }));
let bankDark: THREE.MeshStandardMaterial | null = null;
/** The same where long grass hangs over it: damp and in shade, or its red shows between the blades as a painted board. */
const BANK_DARK = (): THREE.MeshStandardMaterial => (bankDark ??= new THREE.MeshStandardMaterial({ map: RAW['bank-earth'] ?? null, color: 0x5c6a5c, vertexColors: true, roughness: 0.95 }));
let bankChalk: THREE.MeshStandardMaterial | null = null;
/** The same on the chalk hills. */
const BANK_CHALK = (): THREE.MeshStandardMaterial => (bankChalk ??= new THREE.MeshStandardMaterial({ map: RAW['bank-chalk'] ?? null, color: 0xc0c6cc, vertexColors: true, roughness: 0.95 }));
/** The grassy banks along a country scene's low steps (kit-meadow-bank.ts). */
function lowBanks(data: KitData): { meshes: THREE.Mesh[]; tufts: FootTuft[] } {
  const F = groundFields();
  if (!F) return { meshes: [], tufts: [] };
  const at = (x: number, y: number): number | null => {
    const i = Math.floor((x - F.x0) / 0.5), j = Math.floor((y - F.y0) / 0.5);
    if (i < 0 || j < 0 || i >= F.nx || j >= F.ny) return null;
    const q = j * F.nx + i;
    return F.lawn[q] && Number.isFinite(F.top[q]) ? F.top[q] : null;
  };
  const ramps = data.instances.filter((i) => i.p === 'connector.flight' && i.bare) as unknown as (BankRamp & { h: number; low: number })[];
  const own = landRock();   // (earth under turf, with painted rock breaking out of it, kit-rocks.ts)
  const flanks = ramps.map((r) => ({ ...r, open: (RAMP_HUGS.get(r as unknown as Inst) ?? [null, null]).map((h) => (h?.kind === 'drop' ? h.d : null)) }));
  const rock = bareScarps() && !own ? SCARP_MAT() : null, runs = bankRuns(data.floors, ramps, at, !rock, rock ? [] : flanks);
  /** Whether the ground's map is green there: what hangs over it is painted by it. */
  const turfy = (x: number, y: number) => { const q = Math.floor((y - F.y0) / 0.5) * F.nx + Math.floor((x - F.x0) / 0.5); return !(F.patch[q] > 0.45); };
  const meshes: THREE.Mesh[] = [];
  const stone = (g: THREE.BufferGeometry | null, mat: THREE.Material) => { if (!g) return; const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.name = 'scarp-blocks'; m.userData.noFade = true; meshes.push(m); };
  if (!rock) {
    const turf = floorMat('meadow'), feet: Scree[] = [];   // (the stones at the steps' feet)
    meshes.push(...bankMeshes(runs, turf, softNoise, own && landName() === 'chalk' ? BANK_CHALK() : own ? BANK_EARTH() : BANK_DARK(), (x, y, h) => { const g = at(x, y); return g !== null && Math.abs(g - h) < 0.05; }, own ? false : turfy, looseMat() ? feet : undefined));   // (the pass's short straw turf doesn't hang, and chalk's went pale and jagged wherever the ground over it is bare)
    for (const list of tiled(feet)) stone(rockGeometry(list, 'pebble', yOf), looseMat()!);
    for (const m of meshes) if (m.material === turf) { m.userData.turf = true; splitBaked(m); }   // (lit as the floors: relief.ts)
    if (own && landName() === 'chalk') {
      const { walls, broken } = chalkSteps(runs, softNoise, yOf);
      for (const w of walls) stone(cragWall(w.pts, w.h, w.low, true, w.face, [true, true], CHALK.lay), own);
      stone(rockGeometry(broken, 'broken', yOf), own);
    } else if (own) for (const { ledge, broken } of outcrops(runs, BEDS)) { stone(rockGeometry(ledge, 'ledge', yOf), own); stone(rockGeometry(broken, 'broken', yOf), own); }
    else if (cliffMat()) {
      // (not down a ramp's sides; and of the blocks only those that fell on open turf, so none on a road or along the brim)
      const { walls, broken } = chalkSteps(bankRuns(data.floors, ramps, at), (x, y) => softNoise(x, y) - CROPS.rarer, yOf);
      for (const w of walls) stone(cragWall(w.pts, w.h, w.low, true, w.face, [true, true], CROPS.lay), cliffMat()!);
      stone(rockGeometry(broken.filter((s) => openTurf(s.x, s.y, s.h)).map((s) => ({ ...s, r: s.r * CROPS.block })), 'broken', yOf), looseMat()!);
    }
    return { meshes, tufts: bankTufts(runs, softNoise) };
  }
  meshes.push(...scarpMeshes(runs, rock, softNoise));
  for (const stones of scarpBlocks(runs)) stone(screeGeometry(stones, yOf), rock);
  return { meshes, tufts: rampTufts(ramps, softNoise) };
}

/**
 * What each masonry run wears by what lies in front of it (kit-masonry RunDress), read from the ground's fields and the
 * floors: doorways where its foot is walked ground (its lower floor there, and no water), climbers where that ground is
 * lawn, quoins at a free end (one no other edge section or joint meets, not cut on a ramp's head: HEAD_ENDS, not on a
 * run a ramp runs along, and with high ground just past it), where the wall stops against the ground it holds up (the upper floor's rock or earth side) or a cliff. `soil` says whether a
 * point (u) is lawn on the given floor (m), for each climber's own root.
 * why: code/2026-12-18-walls-dressed-by-rule
 */
function runDresser(data: KitData): { of: (r: Run) => RunDress; soil: (x: number, y: number, low: number) => boolean; paved: (x: number, y: number, low: number) => boolean } {
  const F = groundFields(), water = data.floors.filter((f) => f.mat === 'water');
  const cell = (x: number, y: number) => { if (!F) return -1; const ci = Math.floor((x - F.x0) / 0.5), cj = Math.floor((y - F.y0) / 0.5); return ci < 0 || cj < 0 || ci >= F.nx || cj >= F.ny ? -1 : cj * F.nx + ci; };
  const on = (x: number, y: number, low: number) => { const q = cell(x, y); return q >= 0 && F!.top[q] === Math.fround(low); };
  const soil = (x: number, y: number, low: number) => { const q = cell(x, y); return on(x, y, low) && !!F!.lawn[q]; };
  const wet = (x: number, y: number, low: number) => water.some((f) => Math.abs(f.h - low) < 1e-3 && inFloor(x, y, f));
  const paved = (x: number, y: number, low: number) => { const q = cell(x, y); return on(x, y, low) && !F!.lawn[q] && !wet(x, y, low); };
  // how many edge sections (any kind: walls, steps, kerbs) meet at each corner
  const meet = new Map<string, number>();
  for (const it of data.instances) if (it.p.startsWith('edge.') && it.x2 != null) for (const k of [jkey(it.x, it.y), jkey(it.x2, it.y2!)]) meet.set(k, (meet.get(k) ?? 0) + 1);
  // (and the ground just past it stands up to the run's top: the wall stops against what it holds up, not open air)
  const free = (r: Run, e: 0 | 1) => {
    const n = r.pts.length, c = r.pts[e ? n - 1 : 0], p = r.pts[e ? n - 2 : 1], l = Math.hypot(c[0] - p[0], c[1] - p[1]) || 1, k = jkey(c[0], c[1]);
    if (meet.get(k) !== 1 || HEAD_ENDS.has(k) || JOINTS.has(k)) return false;
    const q = cell(c[0] + ((c[0] - p[0]) / l) * 1.2, c[1] + ((c[1] - p[1]) / l) * 1.2);
    return q >= 0 && F!.top[q] > r.low + (r.h - r.low) * 0.6;
  };
  const of = (r: Run): RunDress => {
    // the ground a little out in front of each stretch's middle (its lower floor is on its left as it runs)
    let walked = 0, lawn = 0, n = 0;
    const k = r.closed ? r.pts.length : r.pts.length - 1;
    for (let i = 0; i < k; i++) {
      const a = r.pts[i], b = r.pts[(i + 1) % r.pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const x = (a[0] + b[0]) / 2 - ((b[1] - a[1]) / l) * 1.5, y = (a[1] + b[1]) / 2 + ((b[0] - a[0]) / l) * 1.5;
      n += l; if (on(x, y, r.low) && !wet(x, y, r.low)) walked += l; if (soil(x, y, r.low)) lawn += l;
    }
    // (not on a run a ramp runs along: its ends are the ramp's)
    const rock: [boolean, boolean] = r.closed || r.segs.some((s) => ALONG_RAMP.has(s)) ? [false, false] : [free(r, 0), free(r, 1)];
    // a carved portal, or a frieze, the scene asks for on one of this run's sections (compile.py wall_portals, wall_friezes)
    const mine = (q: { x: number; y: number }) => r.segs.some((s) => Math.hypot((s.x + s.x2!) / 2 - q.x, (s.y + s.y2!) / 2 - q.y) < 0.05), p = data.portals?.find(mine), fr = data.friezes?.find(mine);
    return { door: n > 0 && walked / n > 0.5, climb: n > 0 && lawn > 0, rock, ...(p ? { portal: { at: [p.x, p.y] as [number, number], design: p.design } } : {}), ...(fr ? { frieze: fr.design } : {}) };
  };
  return { of, soil, paved };
}
/** How far out of a wall's face (m) a climber's root stands: clear of the plinth course at the foot (WALL_PLINTH.out, a masonry run's plinth). */
const CLIMB_FOOT = 0.24;
/** A climber grown up a wall from its root at the foot: spot c (m, on the face line, its way out), on lower floor `low` (m). */
function climberAt(c: ClimbSpot, low: number): THREE.Group {
  const g = new THREE.Group(), seed = Math.round(c.at[0] * 71 + c.at[1] * 113);
  const pals: Recipe = { kind: 'climb', w: c.w, h: c.h, foot: CLIMB_FOOT, pal: ['gold', 'green'], ...(seed % 3 === 0 ? { bloom: { pal: ['lilac', 'pink'], amount: 0.55 } } : {}) };
  growInto(g, pals, seed, 0);
  // (its frame: x along the wall, y up, +z out of the face; stood on the face, a hair out of it)
  g.position.set((c.at[0] + c.out[0] * 0.04) * M, yOf(low), (c.at[1] + c.out[1] * 0.04) * M);
  g.rotation.y = Math.atan2(c.out[0], c.out[1]);
  return g;
}

let BUILD_NO = 0;
/** Which build this is (counts up at each buildKit): a piece maker's per-build cache resets when it changes. */
export const buildNumber = (): number => BUILD_NO;

/** The floors and pieces of a compiled scene, as one group. */
export function buildKit(data: KitData): THREE.Group { return runAll(buildKitSteps(data)); }

/**
 * buildKit's work in steps, yielding between them (after each piece, and between the floors, walls, steps and the rest),
 * so the game can build a scene in slices (slices.ts runSliced). The steps share this file's scene state (JOINTS,
 * WALL_FEET...), so only one build runs at a time. `floorsUp` gets the dry floors once they stand.
 * why: code/2026-12-21-sliced-scene-build
 */
export function* buildKitSteps(data: KitData, floorsUp?: (floors: THREE.Mesh[]) => void, current?: () => Current): Generator<Step | void, THREE.Group> {
  BUILD_NO++;
  const root = new THREE.Group();
  // open country's lakes and rivers: their shores rounded before anything is built from them (kit-river.ts)
  const lawnMat = (m: string) => VARY.has(m), country = data.instances.some((it) => it.p === 'ground.rut' && (it as { lawn?: boolean }).lawn && !!it.pts), rivered = optOn('rivers') && country && data.floors.some((f) => f.mat === 'water');
  setCountry(country);
  if (rivered) {
    const edges = new Set(data.instances.flatMap((it) => (it.x2 != null ? [`${jkey(it.x, it.y)};${jkey(it.x2, it.y2!)}`, `${jkey(it.x2, it.y2!)};${jkey(it.x, it.y)}`] : [])));
    data = { ...data, instances: [...data.instances, ...waterWalls(data.floors, (a, b) => edges.has(`${jkey(a[0], a[1])};${jkey(b[0], b[1])}`))] };
  }
  if (rivered) { const held = new Set(data.instances.flatMap((it) => [...(it.pts ?? []), ...(it.x2 != null ? [[it.x, it.y], [it.x2, it.y2!]] : [])]).map(([x, y]) => jkey(x, y))); data = { ...data, floors: easeShores(data.floors, data.size, (x, y) => held.has(jkey(x, y)), lawnMat) }; }
  noteBridgeTails(data.instances); WALL_FEET.length = 0; SIDE_CLIMBERS.length = 0; RUN_SOIL = null; RUN_PAVED = null;
  MASON_ENDS.clear(); for (const it of data.instances) if (isMasonry(it)) { MASON_ENDS.add(jkey(it.x, it.y)); MASON_ENDS.add(jkey(it.x2!, it.y2!)); }
  JOINTS.clear(); SPINNERS.length = 0; VINES.length = 0; CLUMPS.clear(); clearFeet(); clearInlays(); clearOvergrowth(); ARCH_FACES.length = 0; BLIND_SEGS.length = 0; CUT_SEGS.length = 0; CUT_FEET = data.floors; FALL_LIPS.length = 0;
  for (const it of data.instances) if (it.cut && it.pts) for (let i = 0; i + 1 < it.pts.length; i++) CUT_SEGS.push([...it.pts[i], ...it.pts[i + 1]]);
  for (const it of data.instances) if ((it.v === 'blind' || it.v === 'blind-side') && it.x2 != null) BLIND_SEGS.push([it.x, it.y, it.x2, it.y2!]);
  findBays(data.instances); shadeRadii(data.instances);
  ARCH_FACES.push(...archFacesOf(data.instances));   // an arch's two faces, before the floors and water are built
  FALL_LIPS.push(...fallLipsOf(data.instances)); RIVERS = rivered;
  setFalls(fallLinesOf(data.instances));
  setDecal(data.instances.find((i) => isDecal(i.p)));
  setLand(landOf(data.land), data.landTop, data.landMelt);
  const wood = !landName() && !!RAW['land-wood'] && oldWood(data.instances), painted = RAW[`land-${landName()}`];
  setWood(wood ? data.instances : null);
  if (painted) GROUND_U.grEarth.value = painted; else { setLand(undefined, undefined, data.landMelt); if (RAW.earth ?? RAW.weathered) GROUND_U.grEarth.value = wood ? RAW['land-wood'] : RAW.earth ?? RAW.weathered; }   // (no painting, no land)
  setLandRock(RAW[`land-rock-${landName()}`], RAW['bank-earth']);
  setSlopes(data.slopes, data.G, data.size);
  buildGround(data.floors, data.instances, kitPiece, buildingBlocks(data), homesOf(data));   // the lawn's ground map: worn paths, long grass, contact shade (kit-ground.ts)
  yield { text: 'cliffs' };
  // the cliff faces whose foot is on the lawn, not in the water: their rock sinks deeper (CLIFF_FOOT.sink)
  DRY_CLIFFS.clear();
  CLIFF_STOPS.clear(); cliffStops(data.instances.filter((it) => it.p === 'cliff.face' && it.pts && it.low != null) as (Inst & { pts: number[][]; low: number })[]).forEach((stop, it) => CLIFF_STOPS.set(it, stop));
  for (const it of data.instances) if (it.p === 'cliff.face' && it.pts && it.low != null && cliffOnLawn(it.pts, it.low, !!it.inset)) DRY_CLIFFS.add(it);
  // the fallen stones at the cliffs' feet on the lawn (kit-ground.ts cliffFoot), all in one mesh, in the sides' painted rock
  // (in tiles of SCREE_TILE u, so the camera culls those out of view: one mesh over the whole map would draw them all)
  // and the boulders along a low bank's waterline (kit-bank.ts)
  const river = rivered ? (() => {
    const t0 = performance.now(), runs = riverSystem(data.floors, data.size, lawnMat, current?.());
    const waters = data.floors.flatMap((f, n) => (f.mat === 'water' ? f.polys.map((poly) => { const lips = FALL_LIPS.filter((l) => l[4] === f.h), shores = shoresOf(data.floors, f, poly, data.size, lawnMat, (ax, ay, bx, by) => onSegs(lips, ax, ay, bx, by)); return { n, poly, shores, dress: riverDress(runs, shores, f.h) }; }) : []));
    console.info(`[kit-river] ${waters.length} waters in ${Math.round(performance.now() - t0)} ms`);
    return { runs, waters };
  })() : null;
  setCurrent(river?.runs ?? null);
  const fallen = cliffScree(), scree = fallen.filter((s) => !looseMat() || !s.field), lying = [...(river ? [...river.waters.flatMap((q) => q.dress.stones), ...data.instances.flatMap((it) => (it.p === 'fall.curtain' && it.pts && it.low != null ? fallStones(it.pts, it.h, it.low) : []))] : bankStones(data.floors, lawnMat))];
  const stood: Stood[] = country ? data.instances.flatMap((it) => { if (!PACKED.what.test(it.p)) return []; const [w, d] = kitPiece(it.p)?.footprint ?? [2, 2], k = it.scale ?? 1; return [{ x: it.x, y: it.y, h: it.h, a: (w * k) / 2, b: (d * k) / 2, rot: it.rot - Math.PI / 2, open: it.p === 'dress.stone-doorway' }]; }) : [];   // (rot faces the way it looks; its width lies across that)
  if (looseMat()) lying.push(...packing(stood), ...fallen.filter((s) => s.field));
  const tops = lipPlan(data);
  if (turfOver()) for (const c of tops.runs) scree.push(...rimStones(c.pts, c.h, !!c.inset, (x, y) => !!tops.ok(x, y, c.h) && openTurf(x, y, c.h)));
  const faces = data.instances.flatMap((it) => (it.p === 'cliff.face' && it.pts ? [it.pts] : []));
  const ended = hasSlopes() ? data.instances.flatMap((it) => (it.p === 'cliff.face' && it.pts && it.low != null && it.inset ? [endRubble(it.pts, CLIFF_STOPS.get(it) ?? [false, false], (x, y) => [it.low!, it.h].find((h) => openTurf(x, y, h)) ?? null, faces)] : [])) : [];
  const chunk = (s: Scree) => s.r > 0.42 && !!cliffMat(), chunks = ended.flatMap((e) => e.stones.filter(chunk));   // (broken off the face itself, of its own rock)
  scree.push(...ended.flatMap((e) => e.stones.filter((s) => !chunk(s))));
  if (looseMat()) for (const f of data.floors) if (f.mat === 'deck') for (const [outline] of f.polys) scree.push(...footings(outline, f.h, (x, y) => openTurf(x, y, f.h)));
  // (unpainted stones are all one mesh a tile, a cliff's scree and a shore's together)
  const small = (s: Scree) => s.r < 0.32, bare = !looseMat() && !landRock();
  for (const [stones, painted, kind] of bare ? [[[...scree, ...lying], null, 'broken'] as const] : [[scree, landRock() ?? looseMat(), 'broken'], [lying.filter((s) => !small(s)), looseMat(), 'broken'], [lying.filter(small), looseMat(), 'pebble']] as const) {
    if (!stones.length || !SCREE_MAT()) continue;
    for (const list of tiled(stones)) {
      const blocks = painted && rockGeometry(list, kind, yOf), m = painted && blocks ? new THREE.Mesh(blocks, painted) : new THREE.Mesh(screeGeometry(list, yOf), SCREE_MAT()!);
      m.name = 'cliff-scree'; m.castShadow = m.receiveShadow = true; m.raycast = () => undefined; root.add(tag(m, 'ground'));
    }
  }
  for (const list of tiled(chunks)) {
    const g = rockGeometry(list, 'crag', yOf); if (!g) continue;
    const m = new THREE.Mesh(g, cliffMat()!); m.name = 'cliff-scree'; m.castShadow = m.receiveShadow = true; m.raycast = () => undefined; root.add(tag(m, 'ground'));
  }
  // a ravine's banks, all of them at once (each leaves the river room against the others), in tiles like the scree
  const banks = data.instances.filter((it) => it.p === 'cliff.face' && it.ravine && it.pts && it.low != null) as (Inst & RavineBank)[];
  if (banks.length) yield { text: 'cliffs' };
  const gorge = banks.length && RAVINE_MAT() ? ravine(banks, data.instances.filter((it) => isMasonry(it) || /^(edge|sweep)\./.test(it.p) && it.x2 != null).map((it) => [it.x, it.y, it.x2!, it.y2!])) : null;
  if (gorge) {
    const rock = (g: THREE.BufferGeometry, m: THREE.Material, name: string) => { const o = new THREE.Mesh(g, m); o.name = name; o.castShadow = o.receiveShadow = true; o.raycast = () => undefined; root.add(tag(o, 'ground')); };
    for (const g of ravineTiles(gorge.rock, SCREE_TILE, [yOf(Math.max(...banks.map((b) => b.h))), yOf(Math.min(...banks.map((b) => b.low)))], gorge.shade)) rock(g, RAVINE_MAT()!, 'ravine-rock');
    for (const g of ravineTiles([screeGeometry(gorge.boulders, yOf).getAttribute('position').array as Float32Array], SCREE_TILE)) rock(g, RIVER_MAT()!, 'ravine-boulders');
    yield { text: 'cliffs' };
  }
  for (const it of data.instances) if (it.p.startsWith('joint.')) JOINTS.set(jkey(it.x, it.y), it);
  const lowest = Math.min(0, ...data.floors.map((f) => f.h)), bottom = yOf(lowest - 0.4);
  // a lawn's lip over a cliff: the turf rolled over onto a band of earth, with tufts hanging over it (kit-lip.ts), drawn
  // as part of its lawn's floor mesh (no mesh of its own)
  const tLip = performance.now(), lip = cliffLips(tops.runs, tops.ok, tops.clear, turfOver() ? LIP_OVER : LIP);
  yield { text: 'floors' };
  const waters = data.floors.filter((f) => f.mat === 'water');
  for (const f of data.floors) if (f.mat === 'deck') {
    const country = !!GROUND_U.grCountry.value, q = quay(f, waters.filter((w) => w.h < f.h), bottom, country); if (q) root.add(tag(q, 'walls'));
    if (country) for (const [outline] of f.polys) for (const g of [boards(outline, yOf(f.h)), logs(outline, yOf(f.h))]) if (g) { const m = new THREE.Mesh(g, BOARDS()); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.noFade = true; root.add(tag(m, 'ground')); }
  }
  const shapeOf = ([outer, ...holes]: number[][][]) => {
    const s = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x, -y)));
    for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, -y))));
    return s;
  };
  // a gully's own floor, as dark as its rock is at the foot
  const drops = data.instances.filter((it) => it.gully && it.low != null);
  const gullyFloor = (f: Floor) => { const d = f.mat === 'rock' && drops.find((it) => it.low === f.h && it.h > f.h); return d ? inGully(floorMat(f.mat) as THREE.MeshStandardMaterial, yOf(d.h), yOf(d.low!)) : null; };
  const floorMesh = (f: Floor, shapes: THREE.Shape[], lips: THREE.BufferGeometry[] = []) => {
    const m = new THREE.Mesh(withLip(new THREE.ShapeGeometry(shapes), lips, yOf(f.h)), gullyFloor(f) ?? (isBridge(f) ? TEX['country-paving'] : undefined) ?? (f.mat === 'deck' && GROUND_U.grCountry.value ? BEAMS() : floorMat(f.mat)));
    m.rotation.x = -Math.PI / 2; m.position.y = yOf(f.h); m.receiveShadow = true;
    m.userData.floor = f;
    splitBaked(m);
    root.add(m);
    return m;
  };
  // a dry floor's top is one mesh however many pieces it has (every scene node costs every frame); its sides stay one
  // per piece, each a fade occluder with its own tight box (one map-wide box would put every side in every fade ray)
  makeRockMap();
  const views = data.instances.flatMap((it) => (!cliffMat() && it.p === 'cliff.face' && !it.ravine && !it.cut && it.pts && it.low != null ? cliffViews(it.pts, it.h, it.low, !!it.inset, DRY_CLIFFS.has(it) ? CLIFF_FOOT.sink : CLIFF.sink, M, CLIFF_STOPS.get(it)).map((v) => (it.gully ? { ...v, gully: [yOf(it.h), yOf(it.low!)] as [number, number] } : v)) : []));
  // low banks (kit-bank.ts): a lawn's edge with no piece on it, over water less than BANK_MAX lower
  const edged = data.instances.flatMap((it) => (/^(edge|sweep)\./.test(it.p) && it.x2 != null ? [[it.x, it.y, it.x2, it.y2!]] : [])), ends = new Set(edged.flatMap(([a, b, c, d]) => [jkey(a, b), jkey(c, d)]));
  const bankOf = (f: Floor): Bank | null => {
    const under = waters.filter((l) => f.h - l.h > 0.35 && f.h - l.h < BANK_MAX);
    if (!under.length || !VARY.has(f.mat)) return null;
    return {
      own: rivered,
      pinned: (x, y) => ends.has(jkey(x, y)),
      foot: (ax, ay, bx, by) => {
        if (onSegs(edged, ax, ay, bx, by)) return null;
        const l = Math.hypot(bx - ax, by - ay) || 1, mx = (ax + bx) / 2, my = (ay + by) / 2, nx = (-(by - ay) / l) * 0.2, ny = ((bx - ax) / l) * 0.2;
        const low = under.find((u) => inFloor(mx + nx, my + ny, u) || inFloor(mx - nx, my - ny, u));
        return low ? yOf(low.h) : null;
      },
    };
  };
  for (const f of data.floors) if (f.mat !== 'water' && f.mat !== 'hidden' && f.polys.length) {
    const rock = views.filter((v) => Math.abs(v.h - f.h) < 1e-3), bank = bankOf(f);
    if (!(f.mat === 'deck' && waters.length)) for (const p of f.polys) { const sd = sides(p, yOf(f.h), bottom, VARY.has(f.mat), rock, bank); if (sd) root.add(tag(sd, 'ground')); }
    if (isBridge(f) && RAW['bridge-side']) for (const [outer] of f.polys) {
      const g = archWall(wetSpans(outer, (x, y) => { const l = waters.find((w) => w.h < f.h && inFloor(x, y, w)); return l ? yOf(l.h) : null; }), yOf(f.h));
      if (g) { root.add(tag(bridgeWall(g, RAW['bridge-side']), 'ground')); }
    }
    floorMesh(f, f.polys.map(shapeOf), f.polys.flatMap((_, pi) => lip.geos.get(`${data.floors.indexOf(f)}:${pi}`) ?? []));
  }
  if (floorsUp) {
    // (with the clouds' shadow the rest gets at the end, so their shaders are the ones drawn)
    const floors = root.children.filter((o): o is THREE.Mesh => !!o.userData.floor);
    for (const f of floors) cloudify(f);
    floorsUp(floors);
  }
  yield { text: 'water and walls' };
  data.floors.forEach((f, fi) => f.mat === 'water' && f.polys.forEach(([outer, ...holes], pi) => {
    const sd = sides([outer, ...holes], yOf(f.h), bottom); if (sd) root.add(still(tag(sd, 'water')));
    const m = floorMesh(f, [shapeOf([outer, ...holes])]);
    // water: stylised and moving, all in code (kit-water.ts); the flat floor stays, hidden, for picking and painting
    if (f.mat === 'water') {
      // water with a fall's lip on its outline runs on over it (no foam along the lip) and flows toward it
      const lips = FALL_LIPS.filter((l) => l[4] === f.h), flow = [0, 0];
      for (let i = 0; i < outer.length; i++) {
        const [ax, ay] = outer[i], [bx, by] = outer[(i + 1) % outer.length];
        for (const l of lips) if (onSegs([l], ax, ay, bx, by)) { flow[0] -= l[3] - l[1]; flow[1] += l[2] - l[0]; }
      }
      // (an arch's mouth: the water runs on under it; a lip: no foam, and the water stops there for the fall's curtain)
      const lip = (ax: number, ay: number, bx: number, by: number) => onSegs(lips, ax, ay, bx, by);
      m.visible = false;
      if (river) {
        const q = river.waters.find((o) => o.n === fi && o.poly === f.polys[pi])!;
        root.add(still(tag(riverMesh(river.runs, fi, q.poly, q.shores, yOf(f.h), TP_TIME), 'water')));
        for (const b of riverBanks(river.runs, q.shores, f.h, floorMat('meadow'))) { splitBaked(b); root.add(tag(b, 'ground')); }
        if (looseMat()) for (const g of riverGravel(river.runs, q.shores, f.h, RAW[landRock() ? `gravel-${landName()}` : 'river-gravel'])) root.add(tag(g, 'ground'));
        for (const m of waterPlants(q.dress.plants)) root.add(tag(m, 'foliage'));
        return;
      }
      const baked = data.bake?.shore[`${fi}:${pi}`];
      root.add(still(tag(waterMesh([outer, ...holes], yOf(f.h), data.size, TP_TIME, 8, onArchFace, flow[0] || flow[1] ? [flow[0], flow[1]] : undefined, lip, baked && shoreFromBake(baked), gorge ? [...gorge.feet, ...gorge.stones] : undefined), 'water')));
    }
  }));
  for (const m of waterPlants(plantsOf(data.instances))) root.add(tag(m, 'foliage'));
  console.info(`[kit-lip] ${lip.stations} stations on ${tops.runs.length} cliff tops, ${lip.tris} triangles in ${lip.geos.size} lawns' floors, ${lip.tufts.length} tufts, in ${Math.round(performance.now() - tLip)} ms`);
  FINDINGS = sceneFindings(data);   // (finds the ramps' hugs and rails first: findRampHugs)
  // the retaining walls' plain runs, each one wall of the building system (kit-masonry.ts)
  const dress = runDresser(data);
  RUN_SOIL = dress.soil; RUN_PAVED = dress.paved;
  const mason = masonryRuns(data.instances.filter((it) => isMasonry(it) && !RAMP_CORNERS.has(it)) as WallSeg[], yOf, ALONG_RAMP, (x, y) => HEAD_ENDS.get(jkey(x, y)) ?? null, dress.of);
  const masonry = mason.group;
  root.add(tag(masonry, 'walls'));
  yield { text: 'steps' };
  // climbers up the long walls over soil, each from a root at the wall's foot (foliage.ts climb)
  const climbers = new THREE.Group(); climbers.name = 'climbers';
  for (const c of mason.climb) if (dress.soil(c.at[0] * M + c.out[0] * 1.2, c.at[1] * M + c.out[1] * 1.2, c.low)) climbers.add(climberAt(c, c.low));
  // (the ramps' open side walls' climbers are found as the ramps are drawn: SIDE_CLIMBERS, grown once the pieces are)
  const solids: THREE.Object3D[] = [masonry], standing: [Inst, THREE.Object3D][] = [], buildings: [Inst, THREE.Object3D][] = [];   // what a vine hangs over and must clear (hangVines)
  // the steps edges' runs, each swept as one flight round its bends (kit-steps.ts)
  const plan = stepPlan(data.instances.filter(isStepRun) as WallSeg[], data.floors);
  // (steps down into a dry basin are dark and wet up to its waterline: basinSteps)
  const basinLows = new Set(data.floors.filter((f) => f.mat === 'basin').map((f) => f.h));
  const wetFrom = (low: number) => (basinLows.has(low) ? { low: yOf(low), rise: yOf(STEP.rise) - yOf(0) } : undefined);
  const steps = stepRuns(plan, yOf, (upper, riser, r) => plainStone(riser ? 'riser' : 'tread', upper ? PAVE_TINT[upper] : undefined, wetFrom(r.low)));
  for (const it of data.instances) if (it.p === 'steps.round') steps.add(...roundSteps(it as Inst & RoundSteps, yOf, (riser) => plainStone(riser ? 'riser' : 'tread', undefined, wetFrom((it as Inst & RoundSteps).low))));
  setStepFeet(steps.userData.feet);   // grass lapping their foot where it meets a lawn (marginGrass, below)
  yield { text: 'kerbs and paths' };
  if (steps.children.length) root.add(...steps.children);
  // the straight flights take the runs' tint by the same rule
  FLIGHT_UPPER.clear();
  for (const it of data.instances) if (it.p.startsWith('connector.flight') && it.style !== 'ramp') FLIGHT_UPPER.set(it, flightUpper(it, plan, data.floors));
  // the kerbs' stones, laid along each whole kerb so they run on across its pieces and are cut to its turns
  if (kerbMat()) {
    const kerbs = data.instances.filter((it) => /^(edge|sweep)\.kerb/.test(it.p) && it.x2 != null && it.low != null) as KerbSeg[];
    const m = new THREE.Mesh(kerbRows(kerbs, yOf, KIT_OPTS.kerbW, KIT_OPTS.kerbRound), kerbMat()!);
    m.castShadow = m.receiveShadow = true; m.raycast = () => undefined;
    root.add(tag(m, 'ground'));
  }
  // the water running on under each arch (open at its mouths: no foam across the stream there)
  for (const it of data.instances) if (it.p.startsWith('arch.') && (it as Inst & { mat?: string }).mat === 'water') {
    const a = it as Inst & { nx?: number; ny?: number; depth?: number }, ex = (a.nx ?? 0) * (a.depth ?? 0), ey = (a.ny ?? 0) * (a.depth ?? 0);
    root.add(still(tag(waterMesh([[[a.x, a.y], [a.x2!, a.y2!], [a.x2! + ex, a.y2! + ey], [a.x + ex, a.y + ey]]], yOf(a.low!) - 0.02, data.size, TP_TIME, 8, onArchFace), 'water')));   // a hair under the stream, so it wins where they overlap
  }
  // the glyph paths, every run in one mesh (kit-glyph.ts), in the Codex-painted runes and medallion
  const glyphs = glyphScene(data.instances.filter((it) => it.p.startsWith('glyph.') && it.pts) as (Inst & GlyphRun)[], yOf, glyphMaterial(RAW['glyph-runes'], RAW['glyph-medallion']));
  if (glyphs) root.add(tag(glyphs, 'glyphs'));
  // the walls' railings, each run whole (after the ramps' rails are found: RAIL_POSTS, UNDER_RAMP)
  for (const m of wallRails(data.instances)) { root.add(tag(m, 'walls')); solids.push(m); }
  yield { text: 'the set pieces' };
  for (let i = 0; i < data.instances.length; i++) {
    const it = data.instances[i];
    yield { done: i, total: data.instances.length, unit: 'pieces', text: it.p };   // (a piece can be a whole grown bed or a building: the build's longest stretch, so a slice may end after any)
    if (it.live) continue;   // (the game draws it: view3d/harbor-rock.ts)
    const g = piece(it);
    if (!g) continue;
    if (it.scale && it.scale !== 1) g.scale.multiplyScalar(it.scale);
    if (it.tint && !it.p.startsWith('vine.') && !woodTree(it.p)) tintGroup(g, it.tint);   // (a vine takes its tint in its own material, a tree of the woods in its crown's colours)
    g.userData.inst = i;
    if (/^(edge|sweep|cliff|joint|connector)\./.test(it.p)) solids.push(g);
    if (standsOnFloor(it)) standing.push([it, g]);
    if (it.p.startsWith('building.')) buildings.push([it, g]);
    root.add(g);
  }
  // bushes in a ravine's cracks, and here and there a small tree leaning out over the water
  for (const [i, r] of (gorge?.roots ?? []).entries()) {
    const k = hash2(r.x, r.y), g = piece({ p: r.big ? 'setpiece.tree-oak' : k < 0.8 ? 'setpiece.bush-gold' : 'setpiece.bush-white', x: r.x, y: r.y, h: r.h, rot: k * 6.28 });
    if (!g) continue;
    g.scale.multiplyScalar(r.big ? 0.3 + 0.15 * k : 0.5 + 0.5 * hash2(r.y, i));
    if (r.big) g.userData.tree = true;   // (goes down to its stump like the scene's own: view3d/kit-scene.ts)
    if (r.big) g.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(r.out[1], 0, -r.out[0]), 0.38));
    root.add(tag(g, 'foliage'));
  }
  for (const { c, low } of SIDE_CLIMBERS) climbers.add(climberAt(c, low));
  if (climbers.children.length) root.add(tag(climbers, 'foliage'));
  // where things stand on the floor: a soft film round their foot, and the lawn lapping it (kit-contact.ts)
  yield { text: 'where things stand on the floor' };
  const tFeet = performance.now();
  const feet = [...standing.flatMap(([it, g]) => feetOf(g, it.h, `${it.p}|${it.scale ?? 1}`)), ...data.instances.flatMap((it) => (KIT_PIECES[it.p]?.rooted ? rootOutlines(it).map((pts) => ({ pts: pts.map(([x, y]): [number, number] => [x / M, y / M]), h: it.h, lap: false, reach: 0.4 })) : [])), ...WALL_FEET];
  const film = contactFilm(feet);
  if (film.mesh) root.add(tag(film.mesh, 'ground'));
  // and the lawn lapping the buildings' walls (their shade is their own: building/contact.ts)
  // (none where the earth at a house's foot is worn bare)
  const map = groundFields(), worn = (x: number, y: number) => { const q = map ? Math.floor((y - map.y0) / 0.5) * map.nx + Math.floor((x - map.x0) / 0.5) : -1; return !!map && (map.patch[q] > 0.6 || map.R[q] > 0.6); };
  const walls = buildings.flatMap(([it, g]) => { const t = buildingTufts(g, it.h); return it.look ? t.filter((f) => !worn(f.x, f.y)) : t; });
  for (const m of townKerbs(data, buildings, yOf)) root.add(tag(m, 'ground'));
  for (const m of chalkStones(yOf)) root.add(tag(m, 'ground'));
  const low = GROUND_U.grCountry.value ? lowBanks(data) : { meshes: [], tufts: [] };
  setStepFeet([...steps.userData.feet, ...film.tufts, ...walls, ...lip.tufts, ...(river ? river.waters.flatMap((q) => q.dress.tufts) : bankFringe(data.floors, lawnMat)), ...low.tufts]);
  console.info(`[kit-contact] ${feet.length} feet on ${standing.length} standing things, ${buildings.length} buildings' walls, in ${Math.round(performance.now() - tFeet)} ms`);
  // what set pieces bring beyond their own group: vines along the glyph paths near an overgrown one, smoke from a flue
  for (const it of data.instances) {
    const k = KIT_PIECES[it.p];
    if (!it.p.startsWith('setpiece.') || !k) continue;
    if (k.overgrowth?.paths) for (const vine of glyphVines(it, k.overgrowth, data.instances)) root.add(tag(vine, 'foliage'));
    if (k.smoke) {
      const th = Math.atan2(Math.cos(it.rot), Math.sin(it.rot)), [lx, lz] = (k.smoke.at ?? [0, 0]).map((v) => v * M);
      const s = smokeMesh(k.smoke, M, seedOf(it));
      s.position.set(it.x + lx * Math.cos(th) + lz * Math.sin(th), yOf(it.h + (it.up ?? 0) + k.smoke.z), it.y - lx * Math.sin(th) + lz * Math.cos(th));
      root.add(tag(s, 'buildings'));
    }
  }
  VINE_NOTES = hangVines(root, solids);   // vines hung clear of their walls, from a root on the top
  yield { text: 'lawn edges' };
  for (const f of FINDINGS) console.warn(`[kit] ${f.code}: ${f.msg}`);
  console.info(`[kit-vines] ${VINE_NOTES.pier} left out over piers, ${VINE_NOTES.clear} too far out, hung in ${VINE_NOTES.ms} ms`);
  setMasonryFeet(WALL_FEET.map((f) => f.pts.map(([x, y]): [number, number] => [x * M, y * M])));   // (no grass card rooted in a plinth)
  for (const m of low.meshes) root.add(tag(m, 'ground'));
  const margin = marginGrass(); if (margin) root.add(margin);   // raised grass at the lawn's edges (kit-ground.ts)
  const wild = wildPlants(stood, turfOver() ? [...DRY_CLIFFS].flatMap((it) => footPlants(it.pts!, !!it.inset).filter(([x, y]) => openTurf(x, y, it.low!)).map(([x, y]) => [x, y, it.low!])).concat(ended.flatMap((e) => e.plants)) : []); if (wild) root.add(wild);
  yield { text: 'grass and building stone' };
  if (GROUND_U.grOn.value) root.add(footGrass());   // and round walkers' feet (filled each frame by setGrassPushers)
  inBuildingStone(root);   // blind arches, bridges and cheeks: re-laid in the walls' stone
  yield { text: 'cloud shadows' };
  cloudify(root);   // cloud shadows drifting over everything lit
  return root;
}

/**
 * A thing that stands on the floor with a foot of its own (kit-contact.ts): a set piece, a dress piece or a vignette
 * that isn't a plant in the ground (a tree, grown or a model; a grown plant's own shade and long grass ring it,
 * kit-ground.ts; a plant grown in a box,
 * a bed or a topiary's tub, stands on the box's foot), a picture laid on the floor, or set up off it (`up`: on a
 * pier's cap, a wall), or a piece that wants none (`grime` false in kit.json).
 */
export function standsOnFloor(it: Inst): boolean {
  if (KIT_PIECES[it.p]?.rooted) return false;   // (its roots have their own: rootOutlines)
  if (!/^(setpiece|dress|vignette)\./.test(it.p) || /\.tree-/.test(it.p) || ((it as { up?: number }).up ?? 0) > 0.1) return false;
  const k = KIT_PIECES[it.p] as (KitPiece & { grow?: { box?: unknown } }) | undefined;
  return (!k?.grow || !!k.grow.box) && k?.grime !== false && k?.class !== 'decal' && k?.class !== 'inlay';
}

let PLAIN: Record<string, THREE.Material> | undefined;
/** How much darker a riser's stone is than its tread's (the steps runs: kit-steps.ts stepRuns; the flights: inBuildingStone). */
const RISER_SHADE = 0.72;
/** How high the water stood on a dry basin's steps, in their rises from its floor: between two treads, so the line falls on a riser. */
const WATERLINE = 4.5;
/**
 * A dry basin's steps (kit-ground.ts groundBasin): m, their stone, with the basin's mud lying on the bottom two treads
 * and all of it dark and wet up to the waterline. low: the basin floor's height, rise: a step's (scene
 * units). Measured from the world position, so it holds once the game merges the steps into world space.
 * why: code/2026-12-17-dry-basin
 */
function basinSteps(m: THREE.Material, riser: boolean, low: number, rise: number): THREE.Material {
  const prev = m.onBeforeCompile.bind(m), key = programKey(m);
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    Object.assign(sh.uniforms, { bsLow: { value: low }, bsRise: { value: rise } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBsW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBsW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBsW;\nuniform float bsLow, bsRise;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float hh = vBsW.y - bsLow;
          float pn = fract(sin(dot(floor(vBsW.xz * 1.7), vec2(12.9898, 78.233))) * 43758.5453) * 0.5 + 0.5 * (0.5 + 0.5 * sin(vBsW.x * 2.3 + vBsW.z * 1.7));
          // under the waterline (WATERLINE rises up, wavering a little) the stone is dark, wet and green toward the
          // line; the mud lies on the bottom treads
          float hr = hh / bsRise + 0.12 * sin(vBsW.x * 1.3 + 2.0 * sin(vBsW.z * 0.9)), line = ${WATERLINE.toFixed(2)};
          float under = 1.0 - smoothstep(line - 0.06, line + 0.06, hr);
          float weed = under * smoothstep(line - 1.9, line - 0.2, hr);
          diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.1, 0.11, 0.135), vec3(0.055, 0.085, 0.055), weed), under);
          float silt = (1.0 - smoothstep(1.2, 2.6, hr)) * smoothstep(0.05, 0.45, pn) * ${riser ? '0.5' : '0.9'};
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.058, 0.052) * (0.9 + 0.2 * pn), silt); }`);
  };
  m.customProgramCacheKey = () => `${key()}|basin${riser ? 'r' : 't'}`;
  return m;
}
/** The 'dressed' stone's face: plain, without the painted relief (its normal map's tooling marks, shifted per stone, read as hatching or wood grain at a slant), each stone its own shade and the joints' rounded shoulders its only relief. */
const DRESSED = { relief: 0, bump: 0, mottle: 0.5 };
/** The dressed stone of copings, piers and railings (plainStone 'dressed'), a material of its own. */
const dressedTrim = (color?: number) => {
  const m = bTrimStone({ foot: 0, ...DRESSED, ...(color != null ? { color } : {}), blocks: { l: 0.75, h: 0.6, joint: 0.006, shoulder: 0.025, tone: 0.4, dark: 0.55, each: true } });
  m.shadowSide = THREE.BackSide;   // (closed boxes: they cast from their back faces, so a face the sun grazes is not striped by its own shadow)
  return m;
};
/**
 * The walls' stones (kit-masonry.ts masonMats) for shapes that aren't a run: blocks, joints and tone, without the foot,
 * moss and streaks a run measures from its own ground (these shapes' origin is the scene's). (A mirrored shape needs
 * nothing more: three turns its winding, and so does view3d/kit-batch.ts when it merges one.)
 */
function plainStone(kind: 'wall' | 'trim' | 'dressed' | 'tread' | 'riser', tint?: number, basin?: { low: number; rise: number }): THREE.Material {
  PLAIN ??= {};
  const k = (tint == null ? kind : `${kind}:${tint}`) + (basin ? `:basin${basin.low}:${basin.rise}` : '');
  if (!PLAIN[k]) {
    // (treads: laid by their own coordinates, kit-steps.ts: stones along each tread, a tread and its riser a course apiece)
    // ('dressed': the trim stone laid face by face, as the building system lays its dressed stone (surface.ts `each`): a
    // coping's run cut into equal stones with joints square to it and no joint along it, a pier's faces in level courses)
    const m = kind === 'wall' ? bWallStone({ foot: 0, blocks: { l: 1.2, h: 0.6, joint: 0.012, shoulder: 0.04, tone: 0.75, dark: 0.45 } })
      : kind === 'dressed' ? dressedTrim(tint)
      : bTrimStone({ foot: 0, ...(tint != null || kind === 'riser' ? { color: kind === 'riser' ? new THREE.Color(tint ?? 0xfff6e0 /* trimStone's own colour */).multiplyScalar(RISER_SHADE).getHex() : tint } : {}), blocks: { l: kind === 'tread' || kind === 'riser' ? STEP.block : 0.75, h: 0.6, joint: 0.006, shoulder: 0.015, tone: 0.3, dark: 0.55, each: false } });
    PLAIN[k] = basin ? basinSteps(m, kind === 'riser', basin.low, basin.rise) : m;
  }
  return PLAIN[k];
}
/**
 * Every shape drawn in the kit's wall or coping stone (blind arches, bridges, arch passages, flight cheeks), and the
 * flights' treads (in the steps runs' tinted tread stone), re-laid as
 * the building system lays a face: each triangle a face of its own plane, its stone mapped in metres on that plane (so
 * blocks keep their size on every face, a slanted one too, where world-mapped stone streaked) and worn by the walls'
 * own surfaces, so those shapes and the runs are one stone. why: code/2026-12-15-masonry-walls-by-rule
 */
function inBuildingStone(root: THREE.Object3D) {
  const wf = wallFace(), cf = copeFace();
  const walls = !!(wf as THREE.MeshStandardMaterial).map;   // (greybox: no wall stone to match; the treads are laid all the same)
  root.updateMatrixWorld(true);
  const found: THREE.Mesh[] = [];
  root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && ((walls && (m.material === wf || m.material === cf)) || o.userData.tread != null)) found.push(m); });
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (const m of found) {
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, pos = g.attributes.position, nor = g.attributes.normal, faces: Face[] = [];
    const course = m.userData.course as number | undefined;
    if (course != null) g.computeBoundingBox();
    const bb = g.boundingBox ?? new THREE.Box3();
    for (let i = 0; i + 2 < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
      if (b.clone().sub(a).cross(c.clone().sub(a)).lengthSq() < 1e-12) continue;
      // which way it faces: by its own normals where it has them (its winding may run either way on a two-sided part)
      if (nor) n.fromBufferAttribute(nor, i).add(new THREE.Vector3().fromBufferAttribute(nor, i + 1)).add(new THREE.Vector3().fromBufferAttribute(nor, i + 2));
      else n.subVectors(b, a).cross(c.clone().sub(a));
      if (n.lengthSq() < 1e-12) continue;
      n.normalize();
      // (local x, z, y in u to the building's [x, plan y, up] in metres)
      const pts = [a, b, c].map((v): V3 => [v.x / M, v.z / M, v.y / M]);
      // a face not lying flat: courses at heights from the ground, as on a building's wall, rather than up its own slope,
      // so the strips of a curved face (an arch's soffit) share their courses instead of each starting its own
      const hl = Math.hypot(n.x, n.z);
      let uv = Math.abs(n.y) < 0.9 && hl > 1e-6 ? pts.map((q): [number, number] => [(q[0] * n.z - q[1] * n.x) / hl, q[2]]) : undefined;
      // a flight's tread: its top and its riser one course of its own, laid along the tread, as on the steps runs
      if (course != null) {
        const flat = Math.abs(n.y) >= 0.9, deep = Math.max(1e-3, (bb.max.z - bb.min.z) / M), mid = (bb.min.z + bb.max.z) / 2 / M;
        uv = pts.map((q): [number, number] => flat ? [q[0], (course + 0.5 + (q[1] - mid) / deep) * COURSE] : [(q[0] * n.z - q[1] * n.x) / hl, (course + 1) * COURSE + (q[2] - bb.max.y / M)]);
      }
      // a curved surface's facets (their corners' normals differ) keep its smooth normals, so no arris is lit between them
      let nors: V3[] | undefined;
      if (nor) {
        const ns = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(nor, i + k).normalize());
        if (ns[0].dot(ns[1]) < 0.999 || ns[0].dot(ns[2]) < 0.999) nors = ns.map((v): V3 => [v.x, v.z, v.y]);
      }
      faces.push({ pts, out: [n.x, n.z, n.y], uv, nor: nors });
    }
    if (g !== m.geometry) g.dispose();
    if (!faces.length) continue;
    m.geometry.dispose();
    m.geometry = geometry(faces);
    const tread = m.userData.tread as string | undefined;
    m.material = tread != null ? plainStone('tread', PAVE_TINT[tread]) : plainStone(m.material === wf ? 'wall' : 'trim');
    if (tread == null) continue;
    // a flight's risers in the runs' darker riser stone (as kit-steps.ts stepRuns): split off into a mesh of their own
    const [up, rest] = byFacing(m.geometry);
    if (!rest.attributes.position.count) continue;
    m.geometry.dispose(); m.geometry = up;
    const r = new THREE.Mesh(rest, plainStone('riser', PAVE_TINT[tread]));
    r.castShadow = m.castShadow; r.receiveShadow = m.receiveShadow; r.userData = { ...m.userData };
    m.add(r);
  }
}

/**
 * Vines lying across the glyph paths that start (or end) within `reach` u of an overgrown set piece, `paths` u along
 * each from that end (world/overgrowth.ts), each path's vines in a group of its own (its scene id), so a line's vines are
 * cut as it relights.
 */
function glyphVines(sp: Inst, o: OvergrowthSpec, insts: Inst[]): THREE.Group[] {
  const out: THREE.Group[] = [], reach = o.reach ?? 7;
  for (const it of insts) {
    if (!it.p.startsWith('glyph.') || !it.pts || it.pts.length < 2 || !it.src) continue;
    const near = (p: number[]) => Math.hypot(p[0] - sp.x, p[1] - sp.y);
    const pts = near(it.pts[0]) <= reach ? it.pts : near(it.pts[it.pts.length - 1]) <= reach ? [...it.pts].reverse() : null;
    if (!pts) continue;
    const slot = overgrowthSlot(it.src, o.level ?? 1);
    if (slot === undefined) continue;
    const [x0, y0, z0] = pts[0];
    const g = pathOvergrowth(pts.map(([x, y, z]) => [(x - x0) / M, z - z0, (y - y0) / M] as [number, number, number]), ((it as Inst & GlyphRun).w ?? 0.9) / M, o.paths! / M,
      seedOf(it) + 7, slot, o.density ?? 1);
    g.scale.setScalar(M); g.position.set(x0, yOf(z0), y0);
    g.userData.noFade = true;
    out.push(g);
  }
  return out;
}

/** u that a hole is left to be dug by who draws it: the floor `t-pit`, whose mat is `hidden`, so that nothing is drawn on it. why: code/2026-12-30-a-pit-is-a-hole-somebody-digs */
const HOLE = 4;
/** The dark ground beyond the scene, a little below everything. */
export function groundPlane(data: KitData): THREE.Mesh {
  const g = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), mat(0x2a2d33));
  g.rotation.x = -Math.PI / 2;
  g.position.set(data.size[0] / 2, yOf(Math.min(0, ...data.floors.map((f) => f.h - (f.id?.startsWith('t-pit') ? HOLE : 0))) - 0.4), data.size[1] / 2);
  g.receiveShadow = true;
  return g;
}

/** Dispose a group's own geometries, and the picture of the shade round a building (materials otherwise, and the fitted models' geometry that clones share, are kept). */
export function disposeKit(g: THREE.Object3D) {
  const shared = new Set<THREE.BufferGeometry>();
  for (const a of Object.values(ART)) a.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) shared.add(m.geometry); });
  for (const geo of [...sharedLightGeometry(), ...sharedWellGeometry()]) shared.add(geo);
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry && !shared.has(m.geometry)) m.geometry.dispose();
    if (o.userData.contact) { const mat = m.material as THREE.MeshBasicMaterial; mat.alphaMap?.dispose(); mat.dispose(); }   // (building/contact.ts: drawn for this scene alone)
    (o.userData.free as (() => void) | undefined)?.();
  });
}
