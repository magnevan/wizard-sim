/**
 * Draws a compiled kit scene (tools/kit/compile.py) in three.js: floors, and every instance as its fitted Meshy model
 * where one exists (content/generated/meshy/kit/*.glb) or a plain placeholder of its exact size. Shared by the
 * greybox page (lab/kit3d.ts) and the map editor (editor/), so both draw the same pieces. Each piece's group carries
 * userData.inst (its index in compiled.instances) and each floor userData.floor, so a click can find its source.
 * Coordinates: three's x is the scene's x (u), z its y (u), y is height (u; metres * M).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RAIL_MOD, railFit } from './kit-fit';
import { fallMesh } from './kit-fall';
import { pipeMesh, type PipeMats, type PipeRun } from './kit-pipe';
import { glyphMaterial, glyphPick, glyphScene, stepGlyphs, type GlyphRun } from './kit-glyph';
import { waterMesh } from './kit-water';
import { shoreFromBake, type KitBake } from './kit-bake';
import { clearInlays, flowInlays, inlayInto, type InlaySpec } from './kit-inlay';
import { FOLIAGE_TIME, grow, groundShade, type Recipe } from './foliage';
import { cageOvergrowth, clearOvergrowth, coreGlow, overgrowthSlot, pathOvergrowth, stepOvergrowth, type OvergrowthSpec } from './overgrowth';
import { smokeMesh, type SmokeSpec } from './kit-smoke';
import { kerbRows, KERB_ROUND, KERB_W, type KerbSeg } from './kit-road';
import { LAWN_VARY, STONE_MATS, STONE_PAINT, STONE_U, WEATHERED, stoneDecl, stoneFrag } from './kit-stones';
import { buildGround, cloudify, footGrass, GROUND_U, GROUND_VER, marginGrass, setGroundArt, setSoilArt, softLawnShadow, soilMaterial as groundSoilMaterial, soilSize } from './kit-ground';
import { advanceWeather, WIND_TIME } from './weather';
import { BAKE_LAYER, CACHE_GLSL, CACHE_U } from './ground-cache';

export type Inst = { p: string; x: number; y: number; x2?: number; y2?: number; h: number; low?: number; rot: number; len?: number; v?: string; dx?: number; dy?: number; n?: number; src?: string; e?: [number, number]; o?: string; ox?: number; oy?: number;
  /** a fall's lip (fall.curtain): its line in u, the lower water on the right */
  pts?: number[][];
  /** per instance (scatters, dressing): size, a colour multiplied in, metres above h, and the parts chosen per slot */
  scale?: number; tint?: string; up?: number; parts?: Record<string, string>;
  /** a worn path's width (u) */
  w?: number;
  /** a building's wall section: its bay's width (cells), its place in the bay, the building's storeys, the bay's ground storey (door, window, plain) */
  bay?: [number, number, number, string];
  /** A building wall standing on a lower part of the same building: the height (m) that part's roof hides. */
  clear?: number;
  /** A building wall's storeys from the ground: [kind, floor m, ceiling m]. */
  st?: [string, number, number][];
  /** A dormer: the way it faces, in grid steps. */
  dir?: [number, number];
  /** A wall of an overhanging part: where it starts (m). */
  base?: number;
  /** A gate bay's wall section whose arch is open (a passage runs through the part): the arch's crown (m). */
  open?: number;
  /** a building's roof (building.roof): x u, y u, z m over the eaves; triangles */
  verts?: number[]; tris?: number[] };
export type Floor = { t: string; id?: string; h: number; mat: string; polys: number[][][][] };
/** `bake`: what tools/kit/bake.py baked into a compiled file (kit-bake.ts); none in the map editor's live compiles. */
export type KitData = { G: number; size: [number, number]; floors: Floor[]; instances: Inst[]; bake?: KitBake; skin?: string };

export const M = 1 / 0.6;                         // u per metre
export const yOf = (m: number) => m * M;

/** Lights, environment and the sun (move the sun with its target to follow the camera). */
export function setupStage(renderer: THREE.WebGLRenderer, scene: THREE.Scene): THREE.DirectionalLight {
  renderer.shadowMap.enabled = true;
  // three dropped PCFSoft and swaps it for PCF at the first shadow render, which changes every program's key: any
  // shader compiled before then (the warm-up) would compile again
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  scene.background = new THREE.Color(0x1d2027);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x5a5048, 0.9));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  return sun;
}

// greybox materials: one tone per role, so a join reads by shape, not by texture
const mat = (c: number, r = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
const MAT = {
  paving: mat(0xc9c3b8), plaza: mat(0xbdb6aa), road: mat(0x8c8780), lawn: mat(0x8fa877), roof: mat(0x6d7489),
  wall: mat(0xd8d2c6), face: mat(0xb7aea0), coping: mat(0xe6e0d4), stone: mat(0xd2cabd), dark: mat(0x2d2a2c),
  wood: mat(0x8a6a4c), leaf: mat(0x6f8f55), metal: mat(0x3b3d42, 0.5), kerb: mat(0xd9d4ca),
} as const;
export const FLOOR: Record<string, THREE.Material> = { paving: MAT.paving, plaza: MAT.plaza, road: MAT.road, lawn: MAT.lawn, roof: MAT.roof, rock: mat(0x7d7468),
  deck: mat(0x9a7a58), water: mat(0x4f7f9c, 0.25),   // deck: timber (a quay, a bridge); water: the sea, a stream
  woods: mat(0x5f6e45), dirt: mat(0x8a7356), sand: mat(0xd6c49a) };   // the forest floor, a packed earth path, a beach
// props and set pieces have their own stone, so a decal on the ground never paints them
const PROP = { stone: mat(0xd2cabd), coping: mat(0xe6e0d4) };

// ---- a decal (kit.json class "decal": a picture on a footprint, placed like a set piece): projected straight down onto
// the ground under it, floors, steps, kerbs, walls' faces and copings, so it drapes over steps; clipped to its shape.
// One decal at a time (the plaza's disc). Its uniforms are shared by every receiving material, so setting them is enough.
const DECAL = {
  dcOn: { value: 0 }, dcTex: { value: null as THREE.Texture | null }, dcC: { value: new THREE.Vector2() },
  dcH: { value: new THREE.Vector2(1, 1) }, dcRot: { value: 0 }, dcRound: { value: 1 }, dcY: { value: new THREE.Vector2(-1e9, 1e9) },
};
/** Let a material take the decal (after any shader change it already makes). */
function decalable<T extends THREE.Material>(m: T): T {
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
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
  const [w, d] = k.footprint ?? [10, 10];
  DECAL.dcC.value.set(it.x, it.y); DECAL.dcH.value.set(w / 2, d / 2); DECAL.dcRound.value = k.shape === 'round' ? 1 : 0;
  DECAL.dcRot.value = it.rot - Math.PI / 2;   // its front (S by default) is the picture's bottom
  // from its floor up to reach (m; kit.json, default 0.5): steps within it take the picture, a tall wall in its footprint doesn't
  DECAL.dcY.value.set(yOf(it.h) - 0.05, yOf(it.h + (k.reach ?? 0.5)) + 0.05);
  loadDecal(k.texture).then((t) => { if (t) { DECAL.dcTex.value = t; DECAL.dcOn.value = 1; } });
}
export const isDecal = (p: string) => KIT_PIECES[p]?.class === 'decal';

/** The kit's pieces as tools/kit/kit.json describes them (the map editor fetches it): set pieces need their size. */
export type KitPiece = { class?: string; shape?: string; footprint?: [number, number]; height?: number; note?: string; stack?: string[]; parts?: Record<string, string[]>;
  /** a plant grown in code (lab/foliage.ts), with `box` [w, d, h] m for a stone trough or pot under it, or `soil` [w, d] m of bare earth (a field) */
  grow?: Recipe & { box?: [number, number, number]; soil?: [number, number] };
  /** a made tree's shade: a soft dark patch this many m across on the ground under it (darker grass under trees) */
  shade?: number;
  /** vines grown in code round its made structure (lab/overgrowth.ts: the infirmary's well), cut back at run time by setOvergrowth */
  overgrowth?: OvergrowthSpec;
  /** smoke from its flue (lab/kit-smoke.ts: the battery's stack) */
  smoke?: SmokeSpec };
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
/** Load the fitted models once (skip it for pure greybox). */
export async function loadKitArt(): Promise<void> {
  const out: Record<string, THREE.Object3D> = {};
  const models = GIVEN ? GIVEN.models.flatMap((n) => (!ART[n] && GIVEN!.urls[`meshy/kit/${n}.glb`] ? [[`${n}.glb`, GIVEN!.urls[`meshy/kit/${n}.glb`]]] : [])) : Object.entries(artUrls);
  await Promise.all(models.map(([p, url]) => new GLTFLoader().loadAsync(url).then((g) => {
    g.scene.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.castShadow = c.receiveShadow = true; });
    const name = p.split('/').pop()!.replace('.glb', '');
    out[name] = g.scene;
    if (name.endsWith('-set')) {                           // a set: each object is a piece by its own name, all sharing one texture
      for (const c of [...g.scene.children]) out[c.name] = c;
      g.scene.traverse((c) => { const m = (c as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial) { m.color.setRGB(1, 0.93, 0.84, THREE.SRGBColorSpace); m.side = THREE.DoubleSide; } });   // the model's cream stone warmed to the kit's honey; cut slabs are open behind
    }
  })));
  ART = GIVEN ? { ...ART, ...out } : out;
  // the made ground pieces take a decal too (their materials are theirs alone)
  for (const n of ['retain-top', 'retain-course', 'tread', 'kerb', 'corner']) out[n]?.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.material = decalable((m.material as THREE.Material).clone()); });
  await loadTextures();
}

// ---- tiling textures (content/generated/textures/<name>.png, seamless): floors by their mat, and the plain stone of
// retaining walls (ashlar), kerbs and copings (kerb) and treads (tread), mapped in world space from all three axes, so a
// texture runs on across pieces with no seam. Without a texture, a part draws as before (a flat tone or its made model).
const texUrls = import.meta.glob<string>('../../../../content/generated/textures/*.png', { eager: true, query: '?url', import: 'default' });
const texTiles = import.meta.glob<Record<string, number>>('../../../../content/generated/textures/tiles.json', { eager: true, import: 'default' });
/** Textures that dress walls, steps and props, not floors. */
const NOT_FLOOR = /^(slate|honey|ashlar|smooth-stone|tread|kerb|plaza-disc|magic-flow|tiles|vine-.*|banner-.*|brass|pipe-.*|glyph-.*|foliage-.*)$/;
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
const TP_TIME = { value: 0 };   // shared by every flowing texture; spinKit advances it each frame
/**
 * Floors that vary over a long distance, so a tile's repeat doesn't show as a grid: the tile's own colour, read again
 * blurred at about a seventh of its scale and turned, lightens and darkens the ground in broad soft patches that never
 * line up with the tiles (how strongly: 0 none, 1 as far as the tile itself varies, more exaggerates it).
 */
const MACRO: Record<string, number> = { road: 2.2 };
/** A tone multiplied into a floor's texture (the road's painting came out pinker than the court's warm brown). */
const TONE: Record<string, number> = { road: 0xf4d9b0 };
/** Floors that drift in colour over the ground (kit-stones.ts LAWN_VARY): the meadow. */
const VARY = new Set(['meadow']);
/**
 * Floors shaded as natural bare ground (kit-ground.ts): sand with its waterline and cliff foot, and `earth` (the painted
 * trodden-earth tile) with relief. Not `dirt`: the courtyard's gorge path keeps its look.
 */
const NATURAL: Record<string, 'sand' | 'earth'> = { sand: 'sand', earth: 'earth' };
const JOINT = mat(0x6a584a);   // a kerb piece under its blocks (a click target only)
const TEX: Record<string, THREE.MeshStandardMaterial> = {}, RAW: Record<string, THREE.Texture> = {};
async function loadTextures() {
  const loader = new THREE.TextureLoader();
  const texs = GIVEN ? GIVEN.textures.flatMap((n) => (!TEX[n] && GIVEN!.urls[`textures/${n}.png`] ? [[`${n}.png`, GIVEN!.urls[`textures/${n}.png`]]] : [])) : Object.entries(texUrls);
  await Promise.all(texs.map(([p, url]) => loader.loadAsync(url).then((t) => {
    const name = p.split('/').pop()!.replace('.png', '');
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    TEX[name] = triplanar(t, TILE[name] ?? 4, FLOW[name], true, MACRO[name] ?? 0, STONE_MATS.indexOf(name), VARY.has(name), NATURAL[name]); RAW[name] = t;
    if (TONE[name]) TEX[name].color.setHex(TONE[name]);
  }).catch(() => undefined)));
  // one smooth stone serves treads, kerbs and copings, unless each has its own
  if (TEX['smooth-stone']) { TEX.tread ??= TEX['smooth-stone']; TEX.kerb ??= TEX['smooth-stone']; }
  // weathered paving frays out into the lawn's own texture (kit-stones.ts WEATHERED)
  // (the meadow where there is one: the infirmary's lawns)
  const lawn = RAW.meadow ? 'meadow' : 'lawn';
  STONE_U.stLawn.value = RAW[lawn] ?? RAW.weathered ?? null; STONE_U.stLawnS.value = TILE[lawn] ?? 4; STONE_U.stLawnV.value = VARY.has(lawn) ? 1 : 0;
  // (the earth: the painted trodden-earth tile, else the weathered paving's own)
  setGroundArt(RAW['foliage-tufts'], RAW.earth ?? RAW.weathered, (RAW.earth ? TILE.earth : TILE.weathered) ?? 3, RAW.meadow, TILE.meadow ?? 5, RAW['foliage-blossoms']);   // the ground's painted tufts and its earth (kit-ground.ts)
  setSoilArt(RAW.soil, TILE.soil ?? 2.5);   // the fields' turned soil
}
/**
 * GLSL, opening a cached floor's colour: from the ground cache when its tile is baked at this floor's height and nobody
 * is parting the grass here (then the rest is skipped), else the floor's own code runs (closed by cacheWrite). The aux
 * picture brings a laid stone's bevel, the lawn's sheen (live, over the baked colour) and wet sand.
 */
const cacheRead = (lawn: boolean, stone: boolean, sand: boolean) => `
  vec4 grBakeA = vec4(0.0), grBakeX = vec4(0.5, 0.5, 0.0, 0.0);
  vec2 grUv = tpW.y > 0.6 ? grBkUv(vTpPos.xz) : vec2(-1.0);
  ${lawn ? 'if (grUv.x >= 0.0) { vec3 grPu = grPushAt(vTpPos.xz); if (grPu.z > 0.002 || dot(grPu.xy, grPu.xy) > 4e-6) grUv = vec2(-1.0); }' : ''}
  vec4 grA = grUv.x >= 0.0 ? grBkColAt(grUv) : vec4(0.0);
  if (grUv.x >= 0.0 && grBkAt(grA.w, vTpPos.y)) {
    diffuseColor.rgb = grA.rgb;
    vec4 grX = grBkAuxAt(grUv);
    ${stone ? 'vec2 grN = grX.rg * 2.0 - 1.0; if (dot(grN, grN) > 1e-4) { stLaid = 1.0; stNrm = vec3(grN.x, sqrt(max(0.0, 1.0 - dot(grN, grN))), grN.y); }' : ''}
    ${lawn ? 'diffuseColor.rgb += grSheen * vec3(0.1, 0.085, 0.025) * grX.b * (0.45 + 0.55 * min(1.0, grWind) * grGust(vTpPos.xz, grTime));' : ''}
    ${sand ? 'grWetOut = grX.a;' : ''}
  } else {`;
/**
 * GLSL, closing cacheRead: what the floor's own code made, for the bake to write. Aux: RG a laid stone's bevel normal
 * (xz), or on the meadow R the stamped tufts' factor / 2 and G 0; B the sheen's strength; A wet sand, or 1 on the meadow.
 */
const cacheWrite = (lawn: boolean, stone: boolean, sand: boolean) => `
  grBakeA = diffuseColor;
  grBakeX = vec4(${stone ? 'stLaid > 0.5 ? stNrm.xz * 0.5 + 0.5 : vec2(0.5)' : lawn ? 'vec2(grTuftK * 0.5, 0.0)' : 'vec2(0.5)'}, ${lawn ? 'grSheenK' : '0.0'}, ${sand ? 'grWetOut' : lawn ? '1.0' : '0.0'});
  }`;
/**
 * A material that samples tex by world position, blended over the three axes by the surface's facing. stone: the
 * floor's place in STONE_MATS when it is laid stone by stone once a scene's stones are loaded (kit-stones.ts), else -1.
 */
function triplanar(tex: THREE.Texture, tile: number, flow: [number, number] = [0, 0], decal = true, macro = 0, stone = -1, vary = false, natural?: 'sand' | 'earth'): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: flow[0] || flow[1] ? 0.35 : 0.92 });
  const weath = stone >= 0 && WEATHERED.has(STONE_MATS[stone]);
  // the costly floors draw from the ground cache (ground-cache.ts) where it's baked, and bake into it
  const bake = vary || weath || !!natural || stone >= 0;
  m.userData.grBake = bake;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tpMap = { value: tex }; sh.uniforms.tpScale = { value: 1 / tile };
    sh.uniforms.tpFlow = { value: new THREE.Vector2(...flow) }; sh.uniforms.tpTime = TP_TIME;
    if (stone >= 0) { const P = STONE_PAINT[STONE_MATS[stone]]; Object.assign(sh.uniforms, STONE_U, { stPal: P.pal, stJoint: P.joint, stK: P.k, stSheet: P.sheet, stMean: P.mean }); }
    if (vary || weath || natural) Object.assign(sh.uniforms, GROUND_U);
    if (bake) Object.assign(sh.uniforms, CACHE_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTpPos;\nvarying vec3 vTpNrm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTpPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTpNrm = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTpPos;\nvarying vec3 vTpNrm;\nuniform sampler2D tpMap;\nuniform float tpScale, tpTime;\nuniform vec2 tpFlow;' + (stone >= 0 ? '\n#define GR_NO_SOIL\n' + stoneDecl(stone) : '') + (vary || (natural && !weath) ? LAWN_VARY : '') + (bake ? CACHE_GLSL : ''))
      .replace('#include <map_fragment>', `vec3 tpW = pow(abs(normalize(vTpNrm)), vec3(4.0)); tpW /= (tpW.x + tpW.y + tpW.z);
        ${vary || weath || natural ? 'grDx = dFdx(vTpPos.xz); grDy = dFdy(vTpPos.xz);' : ''}
        ${stone >= 0 ? 'stDx = dFdx(vTpPos.xz); stDy = dFdy(vTpPos.xz);' : ''}
        vec4 tpC = texture2D(tpMap, vTpPos.zy * tpScale) * tpW.x + texture2D(tpMap, vTpPos.xz * tpScale + tpFlow * tpTime) * tpW.y + texture2D(tpMap, vTpPos.xy * tpScale) * tpW.z;
        ${macro ? `vec3 tpFar = texture2D(tpMap, mat2(0.8, -0.6, 0.6, 0.8) * vTpPos.xz * tpScale * 0.137, 5.0).rgb, tpMean = texture2D(tpMap, vec2(0.5), 20.0).rgb;
        tpC.rgb *= clamp(1.0 + (dot(tpFar, vec3(0.333)) / max(dot(tpMean, vec3(0.333)), 0.02) - 1.0) * ${macro.toFixed(2)}, 0.8, 1.2);` : ''}
        ${bake ? cacheRead(vary, stone >= 0, natural === 'sand') : ''}
        ${vary ? 'tpC.rgb = tpW.y > 0.6 ? groundLawn(tpMap, 1.0 / tpScale, vTpPos.xz) : lawnVary(tpC.rgb, vTpPos.xz);' : ''}
        ${natural === 'sand' ? 'if (tpW.y > 0.6) tpC.rgb = groundSand(tpMap, 1.0 / tpScale, vTpPos.xz);' : ''}
        ${natural === 'earth' ? 'if (tpW.y > 0.6) tpC.rgb = groundEarthT(tpMap, 1.0 / tpScale, vTpPos.xz, 0.0, 0.15);' : ''}
        diffuseColor *= tpC;
        ${stone >= 0 ? stoneFrag(stone) : ''}
        ${bake ? cacheWrite(vary, stone >= 0, natural === 'sand') : ''}
`);
    if (bake) sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (grBkMode > 0.5) gl_FragColor = grBkMode < 1.5 ? grBkEnc(grBakeA.rgb, vTpPos.y) : grBakeX;');
    if (vary) softLawnShadow(sh);   // the lawn breaks shadows' edges up (kit-ground.ts)
    // wet sand at the waterline shines
    if (natural === 'sand') sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.32, grWetOut);');
    // a laid stone's bevel, lit by the scene's own light
    if (stone >= 0) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (stLaid > 0.5) normal = normalize((viewMatrix * vec4(stNrm, 0.0)).xyz);');
  };
  m.customProgramCacheKey = () => `tp${tile}m${macro}s${stone}v${vary ? 2 : 0}n${natural ?? ''}b${bake ? 1 : 0}d-${GROUND_VER}`;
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
/** A tiling texture's world-mapped material by name (paving, ashlar, smooth-stone...), once loadKitArt has run. */
export const kitMat = (name: string): THREE.Material | undefined => TEX[name];
/** The material for a floor of this mat: its texture if made, else its tone. */
const floorMat = (mat: string): THREE.Material => TEX[mat] ?? FLOOR[mat] ?? MAT.paving;

function box(g: THREE.Group, m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  if (x1 - x0 <= 1e-4 || y1 - y0 <= 1e-4 || z1 - z0 <= 1e-4) return;
  const b = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m);
  if (m === STONE_MAT) {                                   // dressed stone in level courses at one scale, whatever the box's size
    if (!STONE_MAT.map) {
      const url = urlOf('textures/honey.png', texUrls);
      if (url) { const t = new THREE.TextureLoader().load(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; STONE_MAT.map = t; STONE_MAT.color.set(STONE_TINT); STONE_MAT.needsUpdate = true; }
    }
    const uv = b.geometry.attributes.uv, dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, dims = [[dz, dy], [dz, dy], [dx, dz], [dx, dz], [dx, dy], [dx, dy]];
    for (let f = 0; f < 6; f++) for (let k = f * 4; k < f * 4 + 4; k++) uv.setXY(k, (uv.getX(k) * dims[f][0] + x0) / HONEY_U, (uv.getY(k) * dims[f][1] + (f === 2 || f === 3 ? 0 : y0)) / HONEY_U);
  }
  b.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  b.castShadow = b.receiveShadow = true;
  g.add(b);
}

/** A fitted model, placed in a piece's frame: moved, and stretched along x and y (u). */
function art(g: THREE.Group, name: string, x: number, y: number, sx = 1, sy = 1, s = 1): boolean {
  const a = ART[name]; if (!a) return false;
  const o = a.clone(); o.position.set(x, y, 0); o.scale.set(sx * s, sy * s, s); g.add(o);
  findSpinners(o);
  return true;
}

// ---- parts that turn: a made model's nodes named "spin…" with glTF extras {axis: [x, y, z] (local), rpm} (the armillary's rings) ----
const SPINNERS: { node: THREE.Object3D; rest: THREE.Quaternion; axis: THREE.Vector3; rpm: number }[] = [];
function findSpinners(o: THREE.Object3D) {
  o.traverse((n) => {
    if (!n.name.toLowerCase().startsWith('spin')) return;
    const ax = n.userData.axis as number[] | undefined, rpm = Number(n.userData.rpm ?? 1);
    const axis = new THREE.Vector3(...(Array.isArray(ax) && ax.length === 3 ? ax : [0, 1, 0])).normalize();
    if (axis.lengthSq() > 0 && Number.isFinite(rpm)) SPINNERS.push({ node: n, rest: n.quaternion.clone(), axis, rpm });
  });
}
const spinQ = new THREE.Quaternion();
/** Turn every spinning part to where it is at time t (seconds): call it each frame. */
export function spinKit(t: number) {
  TP_TIME.value = t;   // and flowing textures (water) drift
  flowInlays(t);       // and the fields in an inlay's channels
  advanceWeather(t); FOLIAGE_TIME.value = WIND_TIME.value;   // and the wind in the plants, and the clouds (weather.ts)
  stepGlyphs(t);            // and the glyph paths' pulse and brightness
  stepOvergrowth(t);        // and overgrowth being cut back (or growing again)
  for (const s of SPINNERS) s.node.quaternion.copy(s.rest).multiply(spinQ.setFromAxisAngle(s.axis, ((t * s.rpm) / 60) * Math.PI * 2));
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
function retain(g: THREE.Group, L: number, h: number, low: number) {
  box(g, TEX.ashlar ?? MAT.face, 0, L, yOf(low) - 0.4, yOf(h - COP), -0.45, 0);
  box(g, TEX.kerb ?? MAT.coping, 0, L, yOf(h - COP), yOf(h + PROUD), -0.5, COP_OUT);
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
function bayWall(g: THREE.Group, L: number, h: number, low: number, bay: Bay) {
  const face = TEX.ashlar ?? MAT.face, cop = TEX.kerb ?? MAT.coping, R = 0.25, base = yOf(low) - 0.4, wallTop = yOf(h - COP);
  const r = Math.max(0.25, (bay.total - yOf(0.6)) / 2), cx = bay.total / 2 - bay.s0, top = wallTop - yOf(0.8);   // cx: in this section's x
  const bot = Math.max(yOf(low + 1.5), top - r * 2 * 4);   // down to a base course 1.5 m over the lower floor, at most 4:1
  const archY = (x: number) => top - r + Math.sqrt(Math.max(0, r * r - (x - cx) * (x - cx)));   // the opening's top at x
  box(g, cop, 0, L, wallTop, yOf(h + PROUD), -0.5, COP_OUT);                                  // the coping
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
function wallBody(g: THREE.Group, L: number, h: number, low: number, v?: string, bay?: Bay) {
  if (bay && (v === 'blind' || v === 'blind-side')) { bayWall(g, L, h, low, bay); return; }
  const cop = TEX.kerb ?? MAT.coping;
  if (v === 'bridge') { box(g, cop, 0, L, yOf(h - COP), yOf(h + PROUD), -0.5, COP_OUT); return; }   // the arch under it draws the wall
  if (v !== 'blind') { retain(g, L, h, low); return; }
  // a blind arch (the court's sea walls; docs/reference/court-kit/court-sea-paintover.png): tall and narrow, up to four
  // times its width, high under the coping, recessed 0.25 u, with a sill, a thin gold moulding, and flat pilasters
  const face = TEX.ashlar ?? MAT.face, R = 0.25, base = yOf(low) - 0.4, wallTop = yOf(h - COP);
  const r = Math.max(0.25, (L - yOf(0.6)) / 2), cx = L / 2, top = wallTop - yOf(0.8);
  const bot = Math.max(yOf(low + 1.5), top - r * 2 * 4);   // down to a base course 1.5 m over the lower floor, at most 4 times its width tall
  box(g, cop, 0, L, wallTop, yOf(h + PROUD), -0.5, COP_OUT);                                    // the coping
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
  slab(g, body, D, 0, TEX.ashlar ?? MAT.face);
  for (const ring of rings) { slab(g, ring, 0.06, -0.06, TEX.kerb ?? MAT.coping); slab(g, ring, 0.06, D, TEX.kerb ?? MAT.coping); }
  return g;
}
/** The faces of the arches being built, in world u: water is open there (no foam) and floors grow no rock side over them. */
const ARCH_FACES: number[][] = [];
/** The wall sections with a blind arch cut in them: no rock side there either (it would fill the recess). */
const BLIND_SEGS: number[][] = [];
const onArchFace = (ax: number, ay: number, bx: number, by: number) => onSegs(ARCH_FACES, ax, ay, bx, by);
/** The lips of the falls being built: [ax, ay, bx, by, the upper water's height (m)]. The upper water is open there (it runs on over the lip) and flows toward it. */
const FALL_LIPS: number[][] = [];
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
/** Whether segment a-b lies along one of these (within a hair), as a floor's outline does along a face it bounds. */
export function onSegs(list: number[][], ax: number, ay: number, bx: number, by: number): boolean {
  for (const [px, py, qx, qy] of list) {
    const L = Math.hypot(qx - px, qy - py), ux = (qx - px) / L, uy = (qy - py) / L;
    const off = (x: number, y: number) => Math.abs((x - px) * uy - (y - py) * ux), at = (x: number, y: number) => (x - px) * ux + (y - py) * uy;
    if (off(ax, ay) < 0.06 && off(bx, by) < 0.06 && Math.min(at(ax, ay), at(bx, by)) > -0.06 && Math.max(at(ax, ay), at(bx, by)) < L + 0.06) return true;
  }
  return false;
}
function balustrade(g: THREE.Group, L: number, h: number, i0: number, i1 = i0) {
  const y0 = yOf(h), z0 = -0.36, z1 = -0.04;
  box(g, MAT.stone, i0, L - i1, y0, y0 + yOf(0.12), z0, z1);                         // the plinth
  box(g, MAT.stone, i0, L - i1, y0 + yOf(0.82), y0 + yOf(0.95), z0 - 0.03, z1 + 0.03);   // the rail
  const n = Math.max(1, Math.round((L - i0 - i1) / 0.32));
  for (let k = 0; k < n; k++) { const x = i0 + ((k + 0.5) * (L - i0 - i1)) / n; box(g, MAT.stone, x - 0.07, x + 0.07, y0 + yOf(0.12), y0 + yOf(0.82), -0.27, -0.13); }
}
/** The made balustrade between two piers' faces, in whole modules at nearly their own size (kit-fit.ts, railFit). */
function railModules(g: THREE.Group, x0: number, span: number, y: number): boolean {
  if (!ART.balustrade || span <= 0.05) return !!ART.balustrade;
  const f = railFit(span), start = x0 - (f.shown - span) / 2;
  for (let k = 0; k < f.n; k++) art(g, 'balustrade', start + k * RAIL_MOD * f.sx, y, f.sx);
  return true;
}
// the joints of the kit being built, by corner: a balustrade runs to its piers' faces (buildKit fills it)
const JOINTS = new Map<string, Inst>();
const jkey = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
const RAIL_Z = -0.2, PIER_SET = 0.3, PIER_HALF = 0.275, NEWEL_HALF = 0.275 * 1.25;
/**
 * How far along a section, from its end at corner (vx, vy) going in direction (dx, dy), its balustrade meets the face
 * of the pier there. A pier is square and turned to the bisector of its two sections, so on a bend its face is
 * oblique to each: a balustrade at depth RAIL_Z behind the front line meets it nearer on one side, further on the
 * other. On a straight run it is the pier's half-width, as before.
 */
function railInset(vx: number, vy: number, dx: number, dy: number, nx: number, ny: number): number {
  const j = JOINTS.get(jkey(vx, vy));
  if (!j || (j.p !== 'joint.pier' && j.p !== 'joint.newel')) return PIER_HALF;
  const half = j.p === 'joint.newel' ? NEWEL_HALF : PIER_HALF;
  const a: [number, number][] = [[Math.cos(j.rot), Math.sin(j.rot)], [-Math.sin(j.rot), Math.cos(j.rot)]];
  let [tx, ty] = a[0];
  if (Math.abs(a[1][0] * dx + a[1][1] * dy) > Math.abs(tx * dx + ty * dy)) [tx, ty] = a[1];   // the face this section meets
  const along = tx * dx + ty * dy, s = Math.sign(along) || 1;
  // the post stands PIER_SET inside the edge line (compile.py), so the rail lies RAIL_Z + PIER_SET from its centre
  const x = (half - s * (RAIL_Z + PIER_SET) * (tx * nx + ty * ny)) / Math.abs(along);
  return Math.max(0.05, Math.min(x, 1.2));
}
/** Steps along an edge (a short drop you can step over anywhere along it): treads of about 0.15 m, 0.5 u deep, out onto the lower side. */
function steps(g: THREE.Group, L: number, h: number, low: number) {
  const n = Math.max(2, Math.round((h - low) / 0.15)), rise = (h - low) / n;
  box(g, TEX.tread ?? MAT.face, 0, L, yOf(low) - 0.1, yOf(h), -0.06, 0);                         // the top riser, under the upper floor's edge
  for (let k = 1; k < n; k++) box(g, TEX.tread ?? (k % 2 ? MAT.stone : MAT.coping), 0, L, yOf(low) - 0.1, yOf(h - k * rise), (k - 1) * 0.5, k * 0.5);
}
/** How far an arch's opening reaches from its middle at f (0 at the springing, 1 at the crown): half its width hw, its corners rounded at r. */
const archHalf = (hw: number, r: number, f: number) => hw - r + r * Math.sqrt(Math.max(0, 1 - f * f));
const ARCH_STEPS = 7;
/** Whether a building's wall section has an open ground storey behind it (an arcade or a colonnade at the ground): drawn hollow, with depth. */
const hollowWall = (it: Inst) => !!it.bay && it.bay[0] >= 2 && it.clear == null && it.base == null && it.open == null && !!it.st?.[0]
  && (it.st[0][0] === 'arcade' || it.st[0][0] === 'colonnade') && (it.bay[3] === 'window' || it.bay[3] === 'gate');
const TUNNEL_MAT = new THREE.MeshStandardMaterial({ color: 0x55504a, roughness: 1 });
/** A grey-box opening from y0 to y1 (m): a dark recess, round-headed in steps when `arch`. */
function opening(g: THREE.Group, x0: number, x1: number, y0: number, y1: number, arch: boolean, deep = 0.08) {
  if (!arch) { box(g, MAT.dark, x0, x1, yOf(y0), yOf(y1), -deep, 0.02); return; }
  const r = Math.min((x1 - x0) / 2, yOf(y1 - y0) * 0.6), top = yOf(y1), spring = top - r, m = (x0 + x1) / 2, hw = (x1 - x0) / 2;
  box(g, MAT.dark, x0, x1, yOf(y0), spring, -deep, 0.02);
  for (let j = 0; j < ARCH_STEPS; j++) {
    const a = archHalf(hw, r, (j + 0.5) / ARCH_STEPS);
    box(g, MAT.dark, m - a, m + a, spring + r * j / ARCH_STEPS, spring + r * (j + 1) / ARCH_STEPS, -deep, 0.02);
  }
}
/**
 * A building's wall section as a grey box (no art yet: docs/explorations/2026-12-05-modular-buildings.md). The first
 * section of a bay draws the whole bay's openings, so they sit in the bay's middle whatever its width. Each storey draws
 * by its kind: a room has a window, a low storey a small one, a tall room one long arched window between buttresses, an
 * arcade an open arch. The bay's ground storey can instead be plain, a door, or a gate arch two storeys high.
 */
function buildingBay(g: THREE.Group, L: number, h: number, low: number, [w, i, , ground]: NonNullable<Inst['bay']>, clear?: number, st: NonNullable<Inst['st']> = [], open = false, hollow = false, made?: boolean[] | null) {
  const gate = ground === 'gate' && st.length ? Math.min(st[0][1] + 7, h - 1.5) : -Infinity;   // a gate arch's crown (m)
  if (!carded()) for (const [, , top] of st) if (top < h - 0.3 && top > low + 0.3 && top > gate) box(g, kitStone(MAT.coping), 0, L, yOf(top - 0.12), yOf(top + 0.12), -0.6, 0.1);   // a string course
  for (const [kind, fl, top] of st) {                       // a tall room's buttresses, at its bay's two ends
    if (kind !== 'tall' || w < 2 || top < (clear ?? low)) continue;
    const y0 = Math.max(fl, clear ?? low), ym = fl + (top - fl) * 0.55;
    for (const x of [i === 0 ? 0 : null, i === w - 1 ? L : null]) {
      if (x == null) continue;
      if (carded()) {                                      // a stepped buttress: three stone stages, each standing less proud, on a plinth
        const yt = top - 1.1, ya = y0 + (yt - y0) * 0.45, yb = y0 + (yt - y0) * 0.75;
        if (ART.buttress && MADE_BUTTRESS) {               // the made buttress (1.5 u wide, 1.19 u deep, 7.682 u tall), stretched to the wall
          const o = ART.buttress.clone(); o.position.set(x, yOf(y0), 0.45); o.scale.set(0.7, (yOf(yt) + 0.5 - yOf(y0)) / 7.682, 1); g.add(o);
          continue;
        }
        box(g, STONE_MAT, x - 0.5, x + 0.5, yOf(y0), yOf(y0 + 0.5), -0.1, 1.45);
        box(g, STONE_MAT, x - 0.42, x + 0.42, yOf(y0), yOf(ya), -0.1, 1.3);
        box(g, STONE_MAT, x - 0.38, x + 0.38, yOf(ya), yOf(yb), -0.1, 0.9);
        box(g, STONE_MAT, x - 0.34, x + 0.34, yOf(yb), yOf(yt), -0.1, 0.5);
        for (const [yy, z] of [[ya, 1.3], [yb, 0.9], [yt, 0.5]]) box(g, PLINTH_MAT, x - 0.46, x + 0.46, yOf(yy) - 0.08, yOf(yy) + 0.06, -0.1, z + 0.06);   // a weathering course on each offset
        if (ART.pinnacle && yt - y0 > 5) { const o = ART.pinnacle.clone(); o.scale.setScalar(0.85); o.position.set(x, yOf(yt) + 0.06, 0.2); g.add(o); }   // a tall buttress ends in a pinnacle
        continue;
      }
      box(g, kitStone(MAT.coping), x - 0.22, x + 0.22, yOf(y0), yOf(top - 0.9), -0.1, 0.42);
      if (ym > y0) box(g, kitStone(MAT.coping), x - 0.22, x + 0.22, yOf(y0), yOf(ym), -0.1, 0.7);
    }
  }
  for (const [kind, fl, top] of st) {                       // an arcade's piers and a colonnade's columns, standing proud of the dark behind
    if ((kind !== 'arcade' && kind !== 'colonnade') || (clear != null && fl + 0.9 < clear) || (kind === 'arcade' && carded())) continue;
    const xs = kind === 'colonnade' ? [0, L] : [i === 0 ? 0 : null, i === w - 1 ? L : null], r = kind === 'colonnade' ? 0.2 : 0.26;
    for (const x of xs) if (x != null) {
      if (kind === 'colonnade' && ART.column2 && carded()) {   // the stout made column (6.126 u tall, 1.5 u plinth) at every other cell line
        if (!(x === 0 ? i % 2 === 0 : i === w - 1)) continue;
        const y0 = Math.max(fl, low), s = (yOf(top - 0.8) - yOf(y0)) / 6.126, xz = Math.min(1.15, Math.max(0.8, s)), o = ART.column2.clone();
        if (!COLUMN_TONED) { COLUMN_TONED = true; ART.column2.traverse((c) => { const m = (c as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.color) m.color.setHex(0xf6ecf0); }); }   // the model's yellow stone toned to the walls' pink-tan
        o.position.set(x, yOf(y0), 0.55); o.scale.set(xz, s, xz); g.add(o);
      } else if (kind === 'colonnade' && ART.column) {            // the made column (3.2 m tall), stretched to the storey
        const y0 = Math.max(fl, low), s = (top - 0.8 - y0) / 3.2, o = ART.column.clone();
        o.position.set(x, yOf(y0), 0.16); o.scale.set(Math.min(1.4, Math.max(1, s)), s, Math.min(1.4, Math.max(1, s))); g.add(o);
      } else box(g, MAT.coping, x - r, x + r, yOf(Math.max(fl, low)), yOf(top - 0.8), -0.1, kind === 'colonnade' ? 0.42 : 0.3);
    }
    if (kind === 'colonnade') box(g, carded() ? STONE_MAT : kitStone(MAT.coping), 0, L, yOf(top - 0.8), yOf(top), -0.1, carded() ? 1.2 : 0.45);   // the entablature
  }
  if (i !== 0 || w < 2) return;
  const W = w * L, mid = W / 2;
  st.forEach(([kind, fl, top], k) => {
    if (clear != null && (kind === 'tall' ? top - 2.5 : fl + 0.9) < clear) return;   // behind the lower part or its roof
    if (k > 0 && fl < gate) return;                        // behind the gate arch
    if (made?.[k]) return;                                  // a made bay model stands here (wall())
    if (k === 0 && ground === 'plain') return;
    if (k === 0 && hollow) return;                         // open: the wall itself is cut (wall())
    if (k === 0 && ground === 'gate') {
      if (!open) opening(g, mid - W * 0.42, mid + W * 0.42, low, gate, true, 0.55);
      return;
    }
    if (k === 0 && ground === 'door') {
      const dw = Math.min(W / 2 - 0.5, yOf(1.1));
      opening(g, mid - dw, mid + dw, low, fl + 3.1, kind === 'tall' || kind === 'arcade', 0.1);
      box(g, MAT.coping, mid - dw - 0.2, mid + dw + 0.2, yOf(fl + 3.1), yOf(fl + 3.4), -0.1, 0.12);
      return;
    }
    if (kind === 'arcade') { opening(g, mid - W * 0.4, mid + W * 0.4, Math.max(fl, low), top - 0.7, true, 0.55); return; }
    if (kind === 'colonnade') { box(g, MAT.dark, 0.1, W - 0.1, yOf(Math.max(fl, low)), yOf(top - 0.8), -0.5, 0.02); return; }
    const half = Math.min(W * (kind === 'tall' ? 0.3 : kind === 'low' ? 0.16 : 0.22), kind === 'tall' ? 2.2 : 1.4);
    const sill = Math.max(fl + (kind === 'tall' ? 1.8 : 1.1), (clear ?? -Infinity) + 0.4), head = top - (kind === 'low' ? 0.6 : 0.9);
    opening(g, mid - half, mid + half, sill, head, kind === 'tall');
    box(g, MAT.coping, mid - half - 0.15, mid + half + 0.15, yOf(sill - 0.12), yOf(sill), -0.1, 0.12);
  });
}

const ROOF_MAT = new THREE.MeshStandardMaterial({ color: 0x6d7489, roughness: 0.9, side: THREE.DoubleSide, flatShading: true });
const GLASS_MAT = new THREE.MeshStandardMaterial({ color: 0x2c3442, roughness: 0.3, side: THREE.DoubleSide });
const GABLE_MAT = new THREE.MeshStandardMaterial({ color: 0xd8d2c6, roughness: 0.9, side: THREE.DoubleSide });
/** The made bays' stone as a flat tone, for what stands between them while it has no model of its own: pilasters, string courses, gable walls. */
const STONE_MAT = new THREE.MeshStandardMaterial({ color: 0xdcad78, roughness: 0.9, side: THREE.DoubleSide });
const kitStone = (plain: THREE.Material) => (carded() ? STONE_MAT : plain);
/** u per repeat of the slate texture (twelve courses). */
const SLATE_U = 4.5;
/** u per repeat of the gables' stone texture (eight courses). */
const HONEY_U = 4;
const BUILDING_TEX: Record<string, THREE.Material> = {};
/** A building's tiling texture by name (content/generated/textures/<name>.png: slate for roofs, honey for gable walls), or `plain` without the made bays or the texture. */
function buildingTex(name: string, plain: THREE.Material): THREE.Material {
  if (BUILDING_TEX[name]) return BUILDING_TEX[name];
  const url = carded() ? urlOf(`textures/${name}.png`, texUrls) : undefined;
  if (!url) return plain;
  const t = new THREE.TextureLoader().load(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: name === 'skylight' ? 0.35 : 0.88, side: THREE.DoubleSide });
  if (name === 'skylight') { m.emissiveMap = t; m.emissive.set(0xffffff); m.emissiveIntensity = 0.25; m.color.set(0xb8b0a8); }   // lit from the workshop below, a glow and not a lamp
  return (BUILDING_TEX[name] = m);
}
/** u a roof's edge board hangs below the slates, so the roof reads as a thick thing with an edge. */
const FASCIA = 0.28;
/** u a roof stands out past its walls, at the eaves and at the gables' rakes. */
const OVERHANG = 0.7;
const FASCIA_MAT = new THREE.MeshStandardMaterial({ color: 0x4a3222, roughness: 0.8, side: THREE.DoubleSide });
const GUTTER_MAT = new THREE.MeshStandardMaterial({ color: 0xd6a53e, roughness: 0.45, metalness: 0.35, emissive: 0x3a2806, side: THREE.DoubleSide });   // gilded eaves, as the paintings have them
const BRASS_MAT = new THREE.MeshStandardMaterial({ color: 0xd4a544, roughness: 0.4, metalness: 0.7 });
const CAP_MAT = new THREE.MeshStandardMaterial({ color: 0xcf9f3c, roughness: 0.45, metalness: 0.35, emissive: 0x33240a, side: THREE.DoubleSide });   // gilded hip and ridge rolls
let COLUMN_TONED = false;
const MADE_BUTTRESS = false;   // why: code/2026-12-05-buttress-built-from-stone
const OBS_GLASS = new THREE.MeshStandardMaterial({ color: 0xcfe2ee, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
const CREST_MAT = new THREE.MeshStandardMaterial({ color: 0xd9a63e, roughness: 0.4, metalness: 0.65, side: THREE.DoubleSide });
/** u a level ridge's brass cresting stands above its cap. */
const CREST = 0.22;
/** u a ridge or hip cap laps down each slope. */
const CAP = 0.22;
/** A building's roof from the compiler's mesh (a grey box), with a wall under every edge that stands above the eaves (a gable). */
/** The scene's building parts (their roof floors: id, eaves height m, outlines in u), for a roof to know where it runs into a taller part. Set by buildKit. */
let PARTS: { id: string; h: number; polys: number[][][][] }[] = [];
const inOutline = (ring: number[][], x: number, y: number) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if ((ring[i][1] > y) !== (ring[j][1] > y) && x < (ring[j][0] - ring[i][0]) * (y - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) inside = !inside;
  return inside;
};
function roofMesh(it: Inst, glass = false): THREE.Group | null {
  const v = it.verts, t = it.tris;
  if (!v || !t) return null;
  const g = new THREE.Group(), P = (n: number) => [v[n * 3], yOf(it.h + v[n * 3 + 2]), v[n * 3 + 1]];
  const pos: number[] = [], uv: number[] = [], once = new Map<string, [number, number]>(), third = new Map<string, number>();
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), n = new THREE.Vector3(), tu = new THREE.Vector3(), tv = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  // the roof's slopes, biggest triangles first: a sliver where a wall cuts the roof has a noisy tilt of its own, and lays its slates by its slope's
  const tilts: { n: THREE.Vector3; a: number }[] = [];
  for (let k = 0; k < t.length; k += 3) {
    va.fromArray(P(t[k])); vb.fromArray(P(t[k + 1])); vc.fromArray(P(t[k + 2]));
    const c = new THREE.Vector3().subVectors(vb, va).cross(tv.subVectors(vc, va)), a = c.length();
    if (a > 1e-9) tilts.push({ n: c.y < 0 ? c.divideScalar(-a) : c.divideScalar(a), a });
  }
  tilts.sort((p, q) => q.a - p.a);
  const slopes: THREE.Vector3[] = [];
  for (const { n: m, a } of tilts) { if (a < 0.5 || slopes.length >= 48) break; if (!slopes.some(s => s.dot(m) > 0.999)) slopes.push(m); }
  for (let k = 0; k < t.length; k += 3) {
    pos.push(...P(t[k]), ...P(t[k + 1]), ...P(t[k + 2]));
    // slates run in level courses up each slope: u along the slope's level line, v up the slope
    va.fromArray(P(t[k])); vb.fromArray(P(t[k + 1])); vc.fromArray(P(t[k + 2]));
    n.subVectors(vb, va).cross(tv.subVectors(vc, va)).normalize(); if (n.y < 0) n.negate();
    let best = 0.94; const own = n.clone();
    for (const s of slopes) { const d = s.dot(own); if (d > best) { best = d; n.copy(s); } }
    tu.crossVectors(UP, n); if (tu.lengthSq() < 1e-6) tu.set(1, 0, 0); tu.normalize(); tv.crossVectors(n, tu);
    for (const p of [va, vb, vc]) uv.push(p.dot(tu) / SLATE_U, p.dot(tv) / SLATE_U);
    for (const [a, b] of [[t[k], t[k + 1]], [t[k + 1], t[k + 2]], [t[k + 2], t[k]]]) {
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      if (once.has(key)) once.delete(key); else { once.set(key, [a, b]); third.set(key, t[k] + t[k + 1] + t[k + 2] - a - b); }
    }
  }
  const skirt: number[] = [], suv: number[] = [], eaves = yOf(it.h);
  const pediment = it.v === 'pediment' && !glass ? cardMat('pediment') : null;
  const skinGable = SKIN && it.v === 'timber' ? ART[`${SKIN}-gable`] : null;   // a cut gable end: timber truss, barge boards and finial in one
  if (((it.v === 'timber' && (ART.truss || skinGable)) || pediment) && !glass) {         // timber gable ends: the made truss (10 u wide, 5.964 u high) over each gable's stone, scaled to it
    // a gable is the roof's open edges (the rakes, in many short pieces) that stand in one upright plane along x or z, their top over the middle
    const ends = new Map<string, { ax: 0 | 2; at: number; lo: number; hi: number; top: number; mid: number }>(); let mx = 0, mz = 0;
    for (let k = 0; k < v.length / 3; k++) { mx += v[k * 3]; mz += v[k * 3 + 1]; }
    mx /= v.length / 3; mz /= v.length / 3;
    for (const [a, b] of once.values()) {
      if (v[a * 3 + 2] < 0.01 && v[b * 3 + 2] < 0.01) continue;
      const A = P(a), B = P(b), ax = Math.abs(A[0] - B[0]) < 0.01 ? 0 : Math.abs(A[2] - B[2]) < 0.01 ? 2 : null;
      if (ax == null) continue;
      const key = `${ax}:${A[ax].toFixed(1)}`, e = ends.get(key) ?? { ax, at: A[ax], lo: Infinity, hi: -Infinity, top: -Infinity, mid: 0 };
      for (const p of [A, B]) { const c = p[2 - ax]; e.lo = Math.min(e.lo, c); e.hi = Math.max(e.hi, c); if (p[1] > e.top) { e.top = p[1]; e.mid = c; } }
      ends.set(key, e);
    }
    for (const e of ends.values()) {
      const c = e.mid, wd = 2 * Math.max(e.hi - c, c - e.lo);   // (a neighbour may cut one foot short: the truss keeps the gable's whole shape)
      if (wd < 2 || Math.abs(c - (e.lo + e.hi) / 2) > 0.2 * wd) continue;
      const cx = e.ax === 0 ? e.at : c, cz = e.ax === 0 ? c : e.at, nx = e.ax === 0 ? Math.sign(cx - mx) || 1 : 0, nz = e.ax === 2 ? Math.sign(cz - mz) || 1 : 0;
      if (pediment) {                                      // a painted pediment over the gable's stone, with its cornice a little past the gable's edges
        const hh = (e.top - eaves) * 1.08, o = new THREE.Mesh(CARD_GEO, pediment); o.position.set(cx + nx * 0.5, eaves + hh / 2 - 0.1, cz + nz * 0.5); o.rotation.y = Math.atan2(nx, nz); o.scale.set(wd * 1.1, hh, 1); o.castShadow = true; g.add(o);
        continue;
      }
      if (skinGable) {                                     // its wall is about 0.82 of its width (the barge boards stand out past it) and its apex 0.87 of its height (the finial over it); a little small, so its own slates tuck under the roof's
        const s = new THREE.Group(), o = skinGable.clone(), pw = skinGable.userData.w as number, ph = skinGable.userData.h as number;
        o.position.set(-pw / 2, 0, 0); s.add(o);
        s.position.set(cx + nx * 0.7, eaves - 0.12, cz + nz * 0.7); s.rotation.y = Math.atan2(nx, nz); s.scale.set(wd / 0.86 / pw, (e.top - eaves) / 0.92 / ph, 0.5); g.add(s);   // its truss stands 1.2 u behind its barge boards: flattened by half, in front of the gable's stone
        continue;
      }
      const o = ART.truss.clone(); o.position.set(cx + nx * 0.25, eaves, cz + nz * 0.25); o.rotation.y = Math.atan2(nx, nz); o.scale.set(wd / 10, (e.top - eaves) / 5.964, 1); g.add(o);
    }
  }
  for (const [a, b] of once.values()) {
    if (glass || (v[a * 3 + 2] < 0.01 && v[b * 3 + 2] < 0.01)) continue;
    const A = P(a), B = P(b);
    skirt.push(...A, ...B, B[0], eaves, B[2], ...A, B[0], eaves, B[2], A[0], eaves, A[2]);
    const ua = (A[0] + A[2]) / HONEY_U, ub = (B[0] + B[2]) / HONEY_U, ve = eaves / HONEY_U;   // courses level, running on round a corner
    suv.push(ua, A[1] / HONEY_U, ub, B[1] / HONEY_U, ub, ve, ua, A[1] / HONEY_U, ub, ve, ua, ve);
  }
  const edge: number[] = [], gutter: number[] = [], cap: number[] = [];
  if (!glass && carded()) {                        // the overhang: each open edge's slope carried on outward, with an edge board under its outer edge
    const outs = new Map<number, number[][]>(), add = (p: number[], o: number[]) => [p[0] + o[0], p[1] + o[1], p[2] + o[2]];
    const board = (A: number[], B: number[]) => (Math.abs(A[1] - B[1]) < 0.02 ? gutter : edge).push(...A, ...B, B[0], B[1] - FASCIA, B[2], ...A, B[0], B[1] - FASCIA, B[2], A[0], A[1] - FASCIA, A[2]);   // level: the eaves' gutter; sloping: a rake's board
    const quad = (q: number[][]) => {                      // slates on it, in the slope's own courses (n is set by the caller)
      tu.crossVectors(UP, n); if (tu.lengthSq() < 1e-6) tu.set(1, 0, 0); tu.normalize(); tv.crossVectors(n, tu);
      for (const j of [0, 1, 2, 0, 2, 3]) { pos.push(...q[j]); va.fromArray(q[j]); uv.push(va.dot(tu) / SLATE_U, va.dot(tv) / SLATE_U); }
    };
    for (const [key, [a, b]] of once) {
      const A = P(a), B = P(b), C = P(third.get(key)!);
      va.fromArray(A); vb.fromArray(B); vc.fromArray(C);
      n.subVectors(vb, va).cross(tv.subVectors(vc, va)).normalize(); if (n.y < 0) n.negate();
      let ox = -(B[2] - A[2]), oz = B[0] - A[0]; const l = Math.hypot(ox, oz);
      if (l < 1e-6 || n.y < 0.05) continue;
      if (Math.abs(A[1] - B[1]) < 0.02 && C[1] < A[1] - 0.05) continue;   // a slope's top edge: it ends against a wall
      ox /= l; oz /= l; if (ox * (C[0] - A[0]) + oz * (C[2] - A[2]) > 0) { ox = -ox; oz = -oz; }
      const mx = (A[0] + B[0]) / 2 + ox * 0.9, mz = (A[2] + B[2]) / 2 + oz * 0.9, src = (it as Inst & { src?: string }).src;
      if (PARTS.some(f => f.id !== src && f.h >= it.h - 3 && f.polys.some(([outer]) => inOutline(outer, mx, mz)))) continue;   // it runs into a part as tall or taller: no overhang into its wall
      const o = [ox * OVERHANG, -(n.x * ox + n.z * oz) * OVERHANG / n.y, oz * OVERHANG], A2 = add(A, o), B2 = add(B, o);
      quad([A, B, B2, A2]); board(A2, B2);
      for (const i of [a, b]) outs.set(i, [...(outs.get(i) ?? []), [...o, n.x, n.y, n.z]]);
    }
    for (const [i, os] of outs) {                           // a corner: the square between its two edges' overhangs
      if (os.length !== 2 || Math.abs(os[0][0] * os[1][2] - os[0][2] * os[1][0]) < 0.3 * OVERHANG * OVERHANG) continue;
      const V = P(i), p1 = add(V, os[0]), p2 = add(V, os[1]), p12 = add(p1, os[1]);
      n.set(os[0][3], os[0][4], os[0][5]); quad([V, p1, p12, p2]); board(p1, p12); board(p12, p2);
    }
  }
  const crest: number[] = [], rim = new Set<number>();
  for (const [a, b] of once.values()) { rim.add(a); rim.add(b); }
  if (!glass && carded()) {                                // a cap over every ridge and hip: where two slopes meet in a crest
    const faces = new Map<string, number[]>();
    for (let k = 0; k < t.length; k += 3) for (const [a, b, c] of [[t[k], t[k + 1], t[k + 2]], [t[k + 1], t[k + 2], t[k]], [t[k + 2], t[k], t[k + 1]]]) {
      const key = a < b ? `${a}:${b}` : `${b}:${a}`; faces.set(key, [...(faces.get(key) ?? []), a, b, c]);
    }
    const nrm = (A: number[], B: number[], C: number[]) => { const q = new THREE.Vector3().subVectors(vb.fromArray(B), va.fromArray(A)).cross(vc.fromArray(C).sub(va)).normalize(); return q.y < 0 ? q.negate() : q; };
    for (const f of faces.values()) {
      if (f.length !== 6) continue;
      const A = P(f[0]), B = P(f[1]), C1 = P(f[2]), C2 = P(f[5]), n1 = nrm(A, B, C1), n2 = nrm(A, B, C2);
      if (n1.dot(n2) > 0.97) continue;                       // one slope
      const len = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), top = Math.max(A[1], B[1]) + 0.02;
      const deep = (C: number[]) => new THREE.Vector3(C[0] - A[0], C[1] - A[1], C[2] - A[2]).cross(new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2])).length() / len;
      if (len < 1.5 || n1.y < 0.15 || n2.y < 0.15 || C1[1] > top || C2[1] > top || deep(C1) < 0.3 || deep(C2) < 0.3) continue;   // a sliver where a roof is cut by a wall is no crest
      const mid = new THREE.Vector3((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2), e = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]).normalize();
      if (n1.clone().add(n2).dot(new THREE.Vector3(...C1).sub(mid)) > -0.01) continue;   // a valley
      const back = Math.min(CAP, len * 0.9);                 // a cap stops short of the roof's edge: its square end would poke out past the eaves
      const Ac = rim.has(f[0]) ? [A[0] + e.x * back, A[1] + e.y * back, A[2] + e.z * back] : A, Bc = rim.has(f[1]) ? [B[0] - e.x * back, B[1] - e.y * back, B[2] - e.z * back] : B;
      const up = n1.clone().add(n2).normalize().multiplyScalar(0.07), a0 = [Ac[0] + up.x, Ac[1] + up.y, Ac[2] + up.z], b0 = [Bc[0] + up.x, Bc[1] + up.y, Bc[2] + up.z];
      if (Math.abs(A[1] - B[1]) < 0.02) crest.push(...a0, ...b0, b0[0], b0[1] + CREST, b0[2], ...a0, b0[0], b0[1] + CREST, b0[2], a0[0], a0[1] + CREST, a0[2]);   // a level ridge: its brass cresting
      for (const [nn, C] of [[n1, C1], [n2, C2]] as const) {
        const d = new THREE.Vector3().crossVectors(nn, e); if (d.dot(new THREE.Vector3(...C).sub(mid)) < 0) d.negate();
        d.multiplyScalar(CAP).addScaledVector(nn, 0.04);
        cap.push(...a0, ...b0, Bc[0] + d.x, Bc[1] + d.y, Bc[2] + d.z, ...a0, Bc[0] + d.x, Bc[1] + d.y, Bc[2] + d.z, Ac[0] + d.x, Ac[1] + d.y, Ac[2] + d.z);
      }
    }
  }
  for (const [list, m] of [[edge, FASCIA_MAT], [gutter, GUTTER_MAT], [cap, CAP_MAT], [crest, CREST_MAT]] as const) {
    if (!list.length) continue;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(list, 3)); geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, m); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
  }
  if (glass && carded() && v.length >= 12) {               // a skylight's frame: a brass curb round the glass, glazing bars up the slope, one purlin across
    const c = [0, 1, 2, 3].map((k) => new THREE.Vector3(...P(k)).add(new THREE.Vector3(0, 0.07, 0)));
    const bar = (A: THREE.Vector3, B: THREE.Vector3, t: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(t, t, A.distanceTo(B) + t), CREST_MAT); m.position.copy(A).add(B).multiplyScalar(0.5); m.lookAt(B); m.castShadow = true; g.add(m); };
    for (let k = 0; k < 4; k++) bar(c[k], c[(k + 1) % 4], 0.26);
    const n = Math.max(2, Math.round(c[0].distanceTo(c[1]) / 2.4));
    for (let k = 1; k < n; k++) bar(c[0].clone().lerp(c[1], k / n), c[3].clone().lerp(c[2], k / n), 0.12);
    bar(c[0].clone().lerp(c[3], 0.5), c[1].clone().lerp(c[2], 0.5), 0.12);
  }
  for (const [list, m] of [[pos, glass ? buildingTex('skylight', GLASS_MAT) : buildingTex('slate', ROOF_MAT)], [skirt, buildingTex('honey', kitStone(GABLE_MAT))]] as const) {
    if (!list.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(list, 3)); geo.computeVertexNormals();
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(list === pos ? uv : suv, 2));
    const mesh = new THREE.Mesh(geo, m); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
  }
  return g;
}

/** Roof furniture as grey boxes: a dormer (a small gabled box with a window), a chimney, a finial. */
function roofFurniture(it: Inst, kind: string): THREE.Group {
  const g = new THREE.Group(), y = yOf(it.h);
  const put = (m: THREE.Material, cx: number, cz: number, y0: number, y1: number, sx: number, sz: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, y1 - y0, sz), m); mesh.position.set(cx, (y0 + y1) / 2, cz); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
  };
  if (kind === 'passage') {                                // a tunnel through the part: two side walls and a vault, between its two open arches
    const [dx, dz] = it.dir ?? [0, 1], len = it.len ?? 2, w = it.w ?? 2, y0 = yOf(it.low ?? 0), t = 0.3;
    for (const s of [-1, 1]) put(TUNNEL_MAT, it.x + dz * s * (w / 2 + t / 2), it.y + dx * s * (w / 2 + t / 2), y0, y + t, dx ? len : t, dx ? t : len);
    put(TUNNEL_MAT, it.x, it.y, y, y + t, dx ? len : w + 2 * t, dx ? w + 2 * t : len);
    put(TUNNEL_MAT, it.x, it.y, y0 - 0.3, y0 + 0.02, dx ? len : w, dx ? w : len);   // its floor, in shade
    return g;
  }
  if (kind === 'crown') {                                  // a lantern (a glazed drum under a cap), a bell cote (an open frame under a cap) or a spire
    if (it.v === 'spire') { put(STONE_MAT, it.x, it.y, y - yOf(1.6), y + yOf(1.0), 2.4, 2.4); put(PLINTH_MAT, it.x, it.y, y + yOf(1.0), y + yOf(1.2), 2.7, 2.7); for (let k = 0; k < 8; k++) put(ROOF_MAT, it.x, it.y, y + yOf(1.2 + k * 1.1), y + yOf(1.2 + (k + 1) * 1.1), 2.4 - k * 0.29, 2.4 - k * 0.29); put(BRASS_MAT, it.x, it.y, y + yOf(10.0), y + yOf(11.2), 0.12, 0.12); return g; }
    if (it.v === 'bellcote' && SKIN && ART[`${SKIN}-bellcote`]) { const o = ART[`${SKIN}-bellcote`].clone(); o.position.set(it.x, y - yOf(0.5), it.y); g.add(o); return g; }
    if (it.v === 'bellcote' && ART.bellcote) { const o = ART.bellcote.clone(); o.position.set(it.x, y - yOf(0.9), it.y); g.add(o); return g; }
    if (it.v === 'orrery' && ART.lantern) {                // the lantern with a brass armillary sphere on its cap
      const o = ART.lantern.clone(); o.position.set(it.x, y - yOf(1.0), it.y); g.add(o);
      const top = y + yOf(4.0) + 0.35, post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.6, 8), BRASS_MAT); post.position.set(it.x, top - 0.65, it.y); g.add(post);
      for (const [rx, rz] of [[0, 0], [Math.PI / 2, 0], [Math.PI / 2, Math.PI / 2], [1.0, 0.5]]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 6, 28), BRASS_MAT); r.position.set(it.x, top + 0.3, it.y); r.rotation.set(rx, 0, rz); r.castShadow = true; g.add(r); }
      return g;
    }
    if (it.v === 'observatory' && carded()) {              // a glazed room on a stone ring under a slate cap: brass posts, clear panes
      const R = 3.5, base = yOf(1.0), glassH = yOf(3.4), y0 = y - yOf(0.4), sink = R * 0.55;   // (the ring runs down into the roof it stands on)
      const ringGeo = new THREE.CylinderGeometry(R + 0.15, R + 0.15, base + sink, 8), ruv = ringGeo.attributes.uv;
      for (let k = 0; k < ruv.count; k++) ruv.setXY(k, ruv.getX(k) * (2 * Math.PI * R) / HONEY_U, ruv.getY(k) * (base + sink) / HONEY_U);   // the stone's courses at the walls' scale
      const ring = new THREE.Mesh(ringGeo, STONE_MAT); ring.position.set(it.x, y0 + (base - sink) / 2, it.y); ring.rotation.y = Math.PI / 8; ring.castShadow = true; g.add(ring);
      const lip = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.28, R + 0.28, 0.14, 8), PLINTH_MAT); lip.position.set(it.x, y0 + base, it.y); lip.rotation.y = Math.PI / 8; g.add(lip);
      const pane = new THREE.Mesh(new THREE.CylinderGeometry(R, R, glassH, 8, 1, true), OBS_GLASS); pane.position.set(it.x, y0 + base + glassH / 2, it.y); pane.rotation.y = Math.PI / 8; g.add(pane);
      for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * Math.PI / 4, p = new THREE.Mesh(new THREE.BoxGeometry(0.12, glassH, 0.12), BRASS_MAT); p.position.set(it.x + Math.sin(a) * R, y0 + base + glassH / 2, it.y + Math.cos(a) * R); p.rotation.y = a; p.castShadow = true; g.add(p); }
      for (const yy of [y0 + base + 0.05, y0 + base + glassH - 0.05]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.06, R + 0.06, 0.12, 8, 1, true), CREST_MAT); r.position.set(it.x, yy, it.y); r.rotation.y = Math.PI / 8; g.add(r); }
      const floor = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.05, 8), TUNNEL_MAT); floor.position.set(it.x, y0 + base + 0.03, it.y); floor.rotation.y = Math.PI / 8; g.add(floor);
      const scope = cardMat('telescope');                  // the telescope inside: two crossed painted cards, so it shows from any side
      if (scope) for (const ry of [0, Math.PI / 2]) { const s = new THREE.Mesh(CARD_GEO, scope); s.position.set(it.x, y0 + base + glassH * 0.45, it.y); s.rotation.y = ry + Math.PI / 4; s.scale.set(glassH * 0.8, glassH * 0.8, 1); g.add(s); }
      const cap = new THREE.Mesh(new THREE.ConeGeometry(R + 0.55, yOf(2.2), 8), buildingTex('slate', ROOF_MAT)); cap.position.set(it.x, y0 + base + glassH + yOf(1.1), it.y); cap.rotation.y = Math.PI / 8; cap.castShadow = true; g.add(cap);
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.9, 8), BRASS_MAT), ball = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), BRASS_MAT), ty = y0 + base + glassH + yOf(2.2);
      ball.position.set(it.x, ty + 0.1, it.y); fin.position.set(it.x, ty + 0.65, it.y); g.add(ball, fin);
      return g;
    }
    if (it.v === 'lantern' && ART.lantern) { const o = ART.lantern.clone(); o.position.set(it.x, y - yOf(1.0), it.y); g.add(o); return g; }
    const s = it.v === 'lantern' ? 2.6 : 1.4, hh = it.v === 'lantern' ? 3.0 : 2.2;
    put(GABLE_MAT, it.x, it.y, y - yOf(1.2), y + yOf(0.5), s, s);
    if (it.v === 'lantern') put(GLASS_MAT, it.x, it.y, y + yOf(0.5), y + yOf(hh), s - 0.2, s - 0.2);
    for (const [ax, az] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(GABLE_MAT, it.x + ax * (s / 2 - 0.1), it.y + az * (s / 2 - 0.1), y + yOf(0.5), y + yOf(hh), 0.2, 0.2);
    put(ROOF_MAT, it.x, it.y, y + yOf(hh), y + yOf(hh + 0.5), s + 0.3, s + 0.3); put(ROOF_MAT, it.x, it.y, y + yOf(hh + 0.5), y + yOf(hh + 1.1), s * 0.6, s * 0.6);
    put(MAT.coping, it.x, it.y, y + yOf(hh + 1.1), y + yOf(hh + 2.2), 0.12, 0.12);
    return g;
  }
  if (kind === 'dormer') {
    const big = it.v === 'big', [ox, oz] = it.dir ?? [0, 1], d = (it.len ?? 1.5) * (big ? 1.5 : 1), w = big ? 2.4 : 1.5, along = (a: number, b: number) => [Math.abs(oz) * a + Math.abs(ox) * b, Math.abs(ox) * a + Math.abs(oz) * b] as const;
    const cx = it.x - ox * d / 2, cz = it.y - oz * d / 2, [sx, sz] = along(w, d), [rx, rz] = along(w + 0.3, d + 0.2), [wx, wz] = along(w * 0.55, 0.06);
    const up = big ? 2.9 : 1.9;
    if (carded() && cardMat('dormer')) {                    // a painted stone front under its own little slate roof, stone cheeks behind it
      const W = big ? 3.4 : 2.6, Hc = W / DORMER_ASPECT, eave = Hc * 0.56, D = big ? 4.2 : 3.2, sub = new THREE.Group();
      sub.position.set(it.x - ox * 0.1, y - yOf(0.15), it.y - oz * 0.1); sub.rotation.y = Math.atan2(ox, oz);
      const front = new THREE.Mesh(CARD_GEO, cardMat('dormer')!); front.position.set(0, Hc / 2, 0); front.scale.set(W, Hc, 1); front.castShadow = true; sub.add(front);
      for (const sx of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.16, eave, D), STONE_MAT); c.position.set(sx * (W / 2 - 0.1), eave / 2, -D / 2 - 0.02); c.castShadow = true; sub.add(c); }
      const pos: number[] = [], uv: number[] = [], hw = W / 2 + 0.22, ey = eave - 0.22 * (Hc - eave) / (W / 2), z0 = 0.28, z1 = -D, sl = Math.hypot(hw, Hc - ey);
      for (const sx of [-1, 1]) {                          // each slope: ridge to eaves, a little out past the front
        const q = [[0, Hc + 0.03, z0], [sx * hw, ey, z0], [sx * hw, ey, z1], [0, Hc + 0.03, z1]], t = [[0, sl], [0, 0], [z0 - z1, 0], [z0 - z1, sl]];
        for (const j of sx > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { pos.push(...q[j]); uv.push(t[j][0] / SLATE_U, t[j][1] / SLATE_U); }
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
      const roof = new THREE.Mesh(geo, buildingTex('slate', ROOF_MAT)); roof.castShadow = roof.receiveShadow = true; sub.add(roof);
      g.add(sub); return g;
    }
    if (ART.dormer) {                                       // the made dormer (2 u square, its window to local +z), its face on the wall line
      const s = big ? 2.1 : 1.6, o = ART.dormer.clone();
      o.position.set(it.x - ox * (s - 0.1), y - yOf(0.15), it.y - oz * (s - 0.1)); o.rotation.y = Math.atan2(ox, oz); o.scale.setScalar(s); g.add(o); return g;
    }
    put(GABLE_MAT, cx, cz, y, y + yOf(up), sx, sz);
    put(ROOF_MAT, cx, cz, y + yOf(up), y + yOf(up + 0.3), rx, rz);
    if (big) { const [px, pz] = along(w * 0.6, d + 0.1); put(ROOF_MAT, cx, cz, y + yOf(up + 0.3), y + yOf(up + 0.9), px, pz); }
    put(MAT.dark, it.x + ox * 0.02, it.y + oz * 0.02, y + yOf(0.5), y + yOf(up - 0.3), wx, wz);
  } else if (kind === 'pinnacle') {                        // the made pinnacle (3.67 u tall) on a short stone block at the corner
    if (!ART.pinnacle) return g;
    put(STONE_MAT, it.x, it.y, y - 0.3, y + 0.9, 1.3, 1.3);
    const o = ART.pinnacle.clone(); o.scale.setScalar(1.7); o.position.set(it.x, y + 0.9, it.y); g.add(o);
  } else if (kind === 'chimney' && ART.chimney) {
    const cut = SKIN ? ART[`${SKIN}-chimney`] : null;      // the cut stack, whole
    if (cut) { const c = cut.clone(); c.position.set(it.x, y - yOf(1.8), it.y); c.scale.setScalar(0.75); g.add(c); return g; }
    const o = ART.chimney.clone();
    if (carded()) {                                        // a broad stone stack with a cap course, the made pots standing on it
      put(STONE_MAT, it.x, it.y, y - yOf(1.5), y + yOf(1.3), 2.6, 1.7); put(PLINTH_MAT, it.x, it.y, y + yOf(1.3), y + yOf(1.5), 2.9, 2.0);   // a broad stack carrying two flues side by side
      const o2 = ART.chimney.clone(); o2.position.set(it.x + 0.62, y + yOf(0.3), it.y); g.add(o2);
      o.position.set(it.x - 0.62, y + yOf(0.3), it.y);
    } else o.position.set(it.x, y - yOf(1.2), it.y);
    g.add(o);
  } else if (kind === 'chimney') {
    put(GABLE_MAT, it.x, it.y, y - yOf(1.2), y + yOf(2.2), 1.0, 1.0);
    put(MAT.coping, it.x, it.y, y + yOf(2.2), y + yOf(2.5), 1.25, 1.25);
  } else {
    if (carded()) {                                        // a brass finial: a ball on a short stem, a spike over it
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.5, 8), BRASS_MAT), ball = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), BRASS_MAT), spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.7, 8), BRASS_MAT);
      stem.position.set(it.x, y + 0.2, it.y); ball.position.set(it.x, y + 0.55, it.y); spike.position.set(it.x, y + 1.0, it.y);
      for (const m of [stem, ball, spike]) { m.castShadow = true; g.add(m); }
      return g;
    }
    put(MAT.coping, it.x, it.y, y - yOf(0.2), y + yOf(1.5), 0.16, 0.16);
    put(MAT.coping, it.x, it.y, y + yOf(1.5), y + yOf(1.9), 0.4, 0.4);
  }
  return g;
}

/** u each bay card is wide (tools/kit/bay_cards.py cuts them from the piece pictures); a card is one 4 m storey high, `tall` 8 m. */
const CARD_W: Record<string, number> = { window: 4, lancet: 4, gallery: 4, belfry: 4, loft: 4, door: 4, arcade: 4, gate: 8, plain: 2, tall: 4 };
const CARD_MAT: Record<string, THREE.Material | null> = {};
const CARD_GEO = new THREE.PlaneGeometry(1, 1);
/** Multiplied into every stone picture: the piece pictures are a yellower honey than the concept paintings' pink-honey. */
const STONE_TINT = 0xfff4f0;
let EAVE_SHADE: THREE.Material | null = null;
/** The soft shade a roof's overhang leaves along the top of a wall: dark at the eaves, gone 0.8 m down. Painted on, because the stage's light is the whole kit's and flat on a wall. */
function eaveShade(): THREE.Material {
  if (EAVE_SHADE) return EAVE_SHADE;
  const c = document.createElement('canvas'); c.width = 4; c.height = 64;
  const x = c.getContext('2d')!, gr = x.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 4, 64);
  return (EAVE_SHADE = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0x2a1c34, transparent: true, depthWrite: false }));
}
const PLINTH_MAT = new THREE.MeshStandardMaterial({ color: 0xb98f68, roughness: 0.95 });
/** A bay card's material (content/generated/textures/bay-<name>.png), or null without it. `plain-body` is the plain card under its top band, for wall that has more wall above it. */
function cardMat(name: string): THREE.Material | null {
  if (name in CARD_MAT) return CARD_MAT[name];
  const url = urlOf(`textures/bay-${name === 'plain-body' ? 'plain' : name}.png`, texUrls);
  if (!url) return (CARD_MAT[name] = null);
  const t = new THREE.TextureLoader().load(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (name === 'plain-body') t.repeat.set(1, 0.88);
  const m = new THREE.MeshStandardMaterial({ map: t, color: STONE_TINT, roughness: 0.9, alphaTest: name === 'arcade' || name === 'gallery' || name === 'dormer' || name === 'pediment' || name === 'telescope' || name in RECESS ? 0.5 : 0 });
  if (name in RECESS) { m.transparent = true; m.alphaTest = 0.08; }   // blended, so the lead between panes stays smooth
  const nrm = urlOf(`textures/bay-${name === 'plain-body' ? 'plain' : name}-n.png`, texUrls);   // relief from the painting's own shading
  if (nrm) { const nt = new THREE.TextureLoader().load(nrm); nt.anisotropy = 8; nt.repeat.copy(t.repeat); m.normalMap = nt; m.normalScale.set(1.6, 1.6); }
  const glow = urlOf(`textures/bay-${name}-glow.png`, texUrls);   // lamplight behind the glass
  if (glow) { const e = new THREE.TextureLoader().load(glow); e.colorSpace = THREE.SRGBColorSpace; m.emissiveMap = e; m.emissive.set(0xffffff); m.emissiveIntensity = 0.9; }
  return (CARD_MAT[name] = m);
}
/** The dormer front card's width over its height. */
const DORMER_ASPECT = 0.627;
/** u a glazed gallery's lit room stands back behind its glass: the parallax that makes the glass read as glass. */
const GALLERY_DEEP = 1.6;
/** Whether carded walls get real stone trim (string courses, a corbelled cornice, pilaster strips). */
const RELIEF = true;
/** Window cards whose panes are cut out: how far back (u) their lit glass sits behind the frame. */
const RECESS: Record<string, number> = { window: 0.45, lancet: 0.45, tall: 0.5 };
const PANE_MAT = new THREE.MeshStandardMaterial({ color: 0x7a4a1c, emissive: 0xf08c2c, emissiveIntensity: 0.42, roughness: 0.35 });
const BACKDROP: Record<string, THREE.Material | null> = {};
/** A wall seen through an opening, set back for parallax (content/generated/textures/<name>.png, 3:2, tiling sideways): unlit, as painted. Without the picture, `plain`. */
function backdrop(name: string, plain: number | null): THREE.Material | null {
  if (name in BACKDROP) return BACKDROP[name];
  const url = urlOf(`textures/${name}.png`, texUrls);
  if (!url) return (BACKDROP[name] = plain == null ? null : new THREE.MeshBasicMaterial({ color: plain }));
  const shade = name === 'arcade-back' ? 0xb4b0b8 : 0xffffff;   // a walk's back wall sits in its ceiling's shade
  const t = new THREE.TextureLoader().load(url); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return (BACKDROP[name] = new THREE.MeshBasicMaterial({ map: t, color: shade }));
}
let BACK_U = 0;
/** Lays a backdrop W wide and H high at depth z, its picture at its own 3:2: each bay carries on where the last one built left off, so a run of bays shows the wall going by, not one door per arch. */
function backWall(g: THREE.Group, m: THREE.Material, W: number, y: number, H: number, z: number) {
  const geo = new THREE.PlaneGeometry(W, H), uv = geo.attributes.uv, span = W / (H * 1.5);
  for (let q = 0; q < uv.count; q++) uv.setX(q, BACK_U + uv.getX(q) * span);
  BACK_U += span;
  const o = new THREE.Mesh(geo, m); o.position.set(W / 2, y + H / 2, z); g.add(o);
}
/** Whether the bay cards are there: buildings then wear them, and their code-drawn trim (pilasters, string courses) stays off. */
const carded = () => !!cardMat('plain');
/**
 * One storey of a building's wall section as painted cards: each bay's piece picture laid flat on the wall, or false when
 * no card can make it and it stays a grey box. A bay's first section lays the bay's opening card, centred and never
 * stretched sideways, with plain cards filling its sides; a storey of another height stretches the card up to it. An open
 * arcade's card has a real hole, over the shaded walk behind.
 */
/** The set of cut pieces this scene's buildings wear (KitData.skin: 'wk', the pieces cut from the generated workshops), or ''. */
let SKIN = '';
/** A cut panel laid on a wall: its lower left at (x, y0), stretched to wd by h. */
function skinPanel(g: THREE.Group, name: string, x: number, wd: number, y0: number, h: number, z = 0): boolean {
  const a = ART[`${SKIN}-${name}`]; if (!a) return false;
  const o = a.clone(); o.position.set(x, y0, z); o.scale.set(wd / (a.userData.w as number), h / (a.userData.h as number), 1); g.add(o);
  return true;
}
/**
 * One storey of a wall section in cut panels (SKIN): a slab of a generated building's own wall per bay, with its real
 * mouldings and reveals, stretched to the bay. An opening's panel keeps near its own width (plain panels fill a wide
 * bay's sides) and near its own height (plain wall over it in a tall storey). The same rules as madeStorey choose the opening.
 */
function skinStorey(g: THREE.Group, L: number, [w, i, , ground]: NonNullable<Inst['bay']>, kind: string, fl: number, top: number, k: number, hollow: boolean, open: boolean, clear: number | undefined, low: number): boolean {
  if (k === 0 && open) return false;
  const cut = Math.max(low, clear ?? -Infinity);
  if (fl < cut - 0.1) {                                    // starts behind a lower part: only what shows above it
    const vis = top - cut;
    if (cut > Math.max(fl, low) + 0.05) box(g, STONE_MAT, 0, L, yOf(Math.max(fl, low)), yOf(Math.min(cut, top)), -0.6, 0);
    return vis >= 0.8 && skinStorey(g, L, [w, i, 0, 'window'], vis < 2.4 ? 'blank' : 'room', cut, top, 1, false, false, undefined, cut);
  }
  const ht = top - fl, y = yOf(fl), H = yOf(ht), W = w * L, grounded = k === 0 && low < 0.3 && clear == null;
  const w0 = (n: string) => (ART[`${SKIN}-${n}`]?.userData.w as number | undefined) ?? 0;
  const tile = (name: string) => { const n = Math.max(1, Math.round(W / w0(name))); for (let j = 0; j < n; j++) skinPanel(g, name, W * j / n, W / n, y, H); };
  if (kind === 'arcade' && k === 0 && hollow) {            // an open arcade: the arches' slab over the shaded walk behind
    if (ground === 'gate') return false;
    const crown = yOf(top - 0.6);
    box(g, TUNNEL_MAT, 0, L, y - 0.3, y + 0.02, -2.4, 0); box(g, TUNNEL_MAT, 0, L, y, crown, -2.5, -2.4); box(g, TUNNEL_MAT, 0, L, crown, y + H, -2.4, -0.9);
    if (i === 0) { const back = backdrop('arcade-back', null); if (back) backWall(g, back, W, y, crown - y, -2.38); tile('arcade'); }
    return true;
  }
  if (w === 1 && L < 1.5) {                                // half a corner: a strip of the same cut stone, in rows up a tall storey, over a stone core
    box(g, STONE_MAT, 0, L, y, y + H, -0.6, -0.03);
    const rows = Math.max(1, Math.round(H / yOf(4.2)));
    for (let r = 0; r < rows; r++) if (!skinPanel(g, grounded && r === 0 ? 'quoin-g' : 'quoin', 0, L, y + H * r / rows, H / rows)) box(g, STONE_MAT, -0.25, L + 0.25, y, y + H, -0.03, 0.14);
    box(g, STONE_MAT, -0.16, L + 0.16, y + H - 0.34, y + H - 0.1, -0.03, 0.16);
    return true;
  }
  if (kind === 'gallery') { if (i === 0) backWall(g, backdrop('gallery-room', 0xd9903c)!, W, y, H, -GALLERY_DEEP); }   // what shows through the panes: the painted room, set back
  else { box(g, STONE_MAT, 0, L, y, y + H, -0.9, -0.74); box(g, STONE_MAT, 0, L, y + H - 0.1, y + H, -0.74, -0.03); box(g, STONE_MAT, 0, L, y + H - 0.34, y + H - 0.1, -0.74, 0.16); }   // a slab is open behind and on top: stone close behind it, and a course over it that stands proud and covers the cut's top edge
  if (i !== 0) return true;
  const plain = (x0: number, x1: number, y0 = y, h = H, foot = grounded) => {   // plain wall: panels side by side, and in rows up a tall stretch
    const s = x1 - x0; if (s < 0.05 || h < 0.05) return;
    const n = Math.max(1, Math.round(s / 4)), rows = Math.max(1, Math.round(h / yOf(4.2))), narrow = s / n < 3 ? '2' : '';
    for (let j = 0; j < n; j++) for (let r = 0; r < rows; r++) skinPanel(g, (foot && r === 0 ? 'plain-g' : 'plain') + narrow, x0 + s * j / n, s / n, y0 + h * r / rows, h / rows);
  };
  const fit = (name: string, many = false) => {            // an opening's panel centred in the bay (`many`: as many side by side as fill it), or false when the bay is too narrow for it
    const pw = w0(name); if (!pw || W < pw * 0.7) return false;
    const n = many ? Math.max(1, Math.round(W / pw)) : 1, mw = W <= n * pw * 1.15 ? W : pw * n, side = (W - mw) / 2, ph = ht > 5.6 ? yOf(4.2) : H;
    plain(0, side, y, ph); plain(W - side, W, y, ph); plain(0, W, y + ph, H - ph, false);
    for (let j = 0; j < n; j++) skinPanel(g, name, side + mw * j / n, mw / n, y, ph);
    return true;
  };
  const blank = () => { plain(0, W); return true; };
  if (kind === 'gallery') { tile('gallery'); return true; }
  if (w === 1 || (k === 0 && ground === 'plain') || kind === 'blank' || ht < 2.4) return blank();
  if (k === 0 && ground === 'door') return fit('door') || blank();
  if (k === 0 && ground === 'gate') return fit('gate') || fit('door2') || blank();
  if (kind === 'loft') return fit('loft') || fit('shutter') || blank();
  if (kind === 'belfry') return fit('shutter') || blank();
  return fit(grounded ? 'window' : 'window-u', true) || blank();
}

function madeStorey(g: THREE.Group, L: number, [w, i, storeys, ground]: NonNullable<Inst['bay']>, kind: string, fl: number, top: number, k: number, hollow: boolean, open: boolean, clear: number | undefined, low: number): boolean {
  if (SKIN && ART[`${SKIN}-plain`]) return skinStorey(g, L, [w, i, storeys, ground], kind, fl, top, k, hollow, open, clear, low);
  if (!carded() || (k === 0 && open)) return false;
  const cut = Math.max(low, clear ?? -Infinity);
  if (fl < cut - 0.1) {                                    // starts below the wall's foot or behind a lower part: only what shows above it
    const vis = top - cut;
    if (cut > Math.max(fl, low) + 0.05) box(g, STONE_MAT, 0, L, yOf(Math.max(fl, low)), yOf(Math.min(cut, top)), -0.6, 0);   // the wall behind the lower part's roof, where its slope leaves it bare
    return vis >= 0.8 && madeStorey(g, L, [w, i, 0, 'window'], vis < 2.8 ? 'blank' : kind === 'tall' && vis >= 6 ? 'tall' : 'room', cut, top, 1, false, false, undefined, cut);
  }
  const ht = top - fl, tall = kind === 'tall' && ht >= 6 && ht <= 15;
  const y = yOf(fl), H = yOf(ht), W = w * L;
  const card = (name: string, x: number, wd: number, y0 = y, h = H, z = 0.03) => {
    const o = new THREE.Mesh(CARD_GEO, cardMat(name)!); o.position.set(x + wd / 2, y0 + h / 2, z); o.scale.set(wd, h, 1); o.castShadow = o.receiveShadow = true; g.add(o);
  };
  const plain = (x0: number, x1: number) => {              // plain wall: cards side by side, and one over another in a tall storey
    const n = Math.max(1, Math.round((x1 - x0) / CARD_W.plain)), rows = Math.max(1, Math.round(ht / 4));
    for (let j = 0; j < n; j++) for (let r = 0; r < rows; r++) card(r === rows - 1 ? 'plain' : 'plain-body', x0 + (x1 - x0) * j / n, (x1 - x0) / n, y + H * r / rows, H / rows);
  };
  const body = (r0 = 0, r1 = 0, deep = 0) => {             // the wall behind the cards (set back by `deep` between r0 and r1 along the bay, behind a window), and the eaves' shade along a top storey
    const a = Math.max(0, Math.min(L, r0 - i * L)), b = Math.max(0, Math.min(L, r1 - i * L));
    if (deep > 0 && b - a > 0.01) { if (a > 0.01) box(g, STONE_MAT, 0, a, y, y + H, -0.6, 0); box(g, PANE_MAT, a, b, y, y + H, -0.6, -deep); if (b < L - 0.01) box(g, STONE_MAT, b, L, y, y + H, -0.6, 0); }
    else box(g, STONE_MAT, 0, L, y, y + H, -0.6, 0);
    if (storeys > 0 && RELIEF) {                           // real relief over the flat cards: what stands proud of the wall catches light and throws shade
      if (k < storeys - 1) { box(g, STONE_MAT, 0, L, y + H - 0.2, y + H + 0.06, -0.1, 0.34); box(g, STONE_MAT, 0, L, y + H - 0.36, y + H - 0.2, -0.1, 0.18); }   // a string course at each floor
      else {                                               // under the eaves: a cornice on a row of corbels
        box(g, STONE_MAT, 0, L, y + H - 0.24, y + H, -0.1, 0.55); box(g, STONE_MAT, 0, L, y + H - 0.5, y + H - 0.24, -0.1, 0.3);
        for (let x = 0.5; x < L; x += 1) box(g, STONE_MAT, x - 0.16, x + 0.16, y + H - 0.82, y + H - 0.5, -0.1, 0.46);
      }
      if (i === 0 && W >= 3.9) {                            // a stepped buttress strip where a bay starts: deepest at the ground, set off at each floor (narrow bays stay plain: strips that close read as fluting)
        const d = Math.max(0.45, 1.0 - k * 0.28);
        box(g, STONE_MAT, -0.38, 0.38, y, y + H, -0.1, d); box(g, STONE_MAT, -0.42, 0.42, y + H - 0.1, y + H + 0.06, -0.1, d + 0.05);
        if (k === 0) box(g, STONE_MAT, -0.5, 0.5, y, y + yOf(0.6), -0.1, d + 0.16);
      }   // a pilaster strip where a bay starts
    }
    if (storeys > 0 && k === storeys - 1) { const o = new THREE.Mesh(CARD_GEO, eaveShade()); o.position.set(L / 2, y + H - 0.7, 0.045); o.scale.set(L, 1.4, 1); o.renderOrder = 2; g.add(o); }
  };
  const centred = (name: string) => {
    if (!cardMat(name)) return false;
    const mw = Math.min(W, CARD_W[name]), side = (W - mw) / 2;
    body(side + mw * 0.12, side + mw * 0.88, RECESS[name] ?? 0);
    if (i !== 0) return true;
    if (side > 0.05) { plain(0, side); plain(W - side, W); }
    card(name, side, mw); return true;
  };
  const blank = () => { body(); plain(0, L); return true; };
  if (kind === 'gallery' && cardMat('gallery')) {          // a glazed gallery: the frame's card with its panes cut out, and a lit room set back behind them
    box(g, STONE_MAT, 0, L, y, y + H * 0.22, -0.6, 0); box(g, STONE_MAT, 0, L, y + H * 0.9, y + H, -0.6, 0);
    box(g, TUNNEL_MAT, 0, L, y, y + 0.05, -GALLERY_DEEP, 0); box(g, TUNNEL_MAT, 0, L, y + H - 0.05, y + H, -GALLERY_DEEP, 0);
    if (i !== 0) return true;
    const n = Math.max(1, Math.round(W / CARD_W.gallery));
    for (let j = 0; j < n; j++) card('gallery', W * j / n, W / n);
    backWall(g, backdrop('gallery-room', 0xd9903c)!, W, y, H, -GALLERY_DEEP);
    return true;
  }
  if (w === 1 || (k === 0 && ground === 'plain')) return blank();
  if (k === 0 && hollow) {
    if (kind !== 'arcade' || ground === 'gate' || !cardMat('arcade')) return false;
    const crown = yOf(top - 0.6);
    box(g, TUNNEL_MAT, 0, L, y - 0.3, y + 0.02, -2.4, 0); box(g, TUNNEL_MAT, 0, L, y, crown, -2.5, -2.4); box(g, TUNNEL_MAT, 0, L, crown, crown + 0.15, -2.4, -0.6);
    if (i === 0) {                                         // the card, and stone behind its piers and its head so they have depth
      const back = backdrop('arcade-back', null);          // the walk's back wall: a door, a lantern, a bench
      if (back) backWall(g, back, W, y, crown - y, -2.38);
      card('arcade', 0, W);
      box(g, STONE_MAT, 0, W * 0.17, y, y + H * 0.62, -0.6, 0.02); box(g, STONE_MAT, W * 0.83, W, y, y + H * 0.62, -0.6, 0.02); box(g, STONE_MAT, 0, W, y + H * 0.84, y + H, -0.6, 0.02);
    }
    return true;
  }
  if (kind === 'blank' || (!tall && (ht < 2.8 || ht > 6.5))) return blank();
  if (k === 0 && ground === 'door') {
    const doorstep = () => { if (i === 0 && low < 0.3 && clear == null) for (const [s, hgt] of [[0.9, 0.12], [0.5, 0.24]]) box(g, STONE_MAT, W / 2 - 1.4 - s * 0.4, W / 2 + 1.4 + s * 0.4, y - 0.05, y + hgt, 0, s); };   // two shallow stone steps at a ground door
    if (W >= 2 && ht <= 5) doorstep();
    if (W < 2 || ht <= 5) return W >= 2 ? centred('door') : blank();
    doorstep();
    blank();                                               // a door in a tall storey keeps its own height, with plain wall over it
    if (i === 0) { const mw = Math.min(W, CARD_W.door); card('door', (W - mw) / 2, mw, y, yOf(4), 0.05); }
    return true;
  }
  if (k === 0 && ground === 'gate') return W >= 4 ? centred('gate') : blank();
  if (tall) return W >= 4 ? centred('tall') : blank();
  if (W < 4 || kind === 'tall') return blank();
  if (kind === 'belfry' && cardMat('belfry')) return centred('belfry');
  if (kind === 'loft' && cardMat('loft')) return W >= 4 ? centred('loft') : blank();   // loft doors under a hoist beam
  // variety by rule: a low storey (a stair turret's) and the top storey of a part of three or more take the lancet pair
  return centred((kind === 'low' || (storeys >= 3 && k === storeys - 1)) && cardMat('lancet') ? 'lancet' : 'window');
}

/** A carded building's wall where no card lies: the cards' own stone, flat (the kit's wall stone is the terraces' rock). */
const wallStone = () => carded() ? STONE_MAT : kitStone(MAT.wall);
function wall(g: THREE.Group, L: number, h: number, low: number, v?: string, door = false, bay?: Inst['bay'], half = false, clear?: number, st?: Inst['st'], open?: number, hollow = false) {
  // an open gateway in the made gate arch (10 u wide, 11.974 u high, 2.1 u deep): it stands for every storey up to the first that clears the opening
  const arch = open != null && bay && st && ART.gatearch && carded() ? (st.find(s => s[2] >= open + 0.3)?.[2] ?? h) : null;
  if (arch != null && bay![1] === 0) {
    const W = bay![0] * L, o = ART.gatearch.clone();
    o.position.set(W / 2, yOf(low), -0.3); o.scale.set(W / 10, yOf(arch - low) / 11.974, 0.6); g.add(o);
  }
  const made = bay && st ? st.map(([kind, fl, top], k) => (arch != null && top <= arch + 0.01) || madeStorey(g, L, bay, kind, fl, top, k, hollow, open != null, clear, low)) : null;
  const first = made ? made.indexOf(true) : -1, full = h;
  if (first >= 0) {                                        // the grey wall stops under the first made storey; above it, a model or grey per storey
    h = st![first][1];
    st!.forEach(([, fl, top], k) => {
      if (k < first) return;
      if (!made![k]) box(g, wallStone(), 0, L, yOf(fl), yOf(top), -0.6, 0);
    });
  }
  if (h <= low + 0.05) { /* made from the ground up */ } else if ((open != null || hollow) && bay) {                   // an open arch (a gate, an arcade) or a colonnade: the wall over it, the jambs and the arch's shoulders
    const [w, i] = bay, W = w * L, flat = hollow && st![0][0] === 'colonnade', crown = open != null ? yOf(open) : yOf(st![0][2] - (flat ? 0.8 : 0.6));
    const x0 = flat ? 0 : hollow ? W * 0.1 : W * 0.08, x1 = W - x0, hw = (x1 - x0) / 2, m = W / 2, r = Math.min(hw, (crown - yOf(low)) * 0.6);
    const part = (a: number, b: number, y0: number, y1: number) => { const p = Math.max(0, a - i * L), q = Math.min(L, b - i * L); if (q > p) box(g, wallStone(), p, q, y0, y1, -0.6, 0); };
    part(0, W, crown, yOf(h)); part(0, x0, yOf(low) - 0.4, crown); part(x1, W, yOf(low) - 0.4, crown);
    if (!flat) for (let j = 0; j < ARCH_STEPS; j++) {
      const a = archHalf(hw, r, (j + 0.5) / ARCH_STEPS), ya = crown - r + r * j / ARCH_STEPS, yb = crown - r + r * (j + 1) / ARCH_STEPS;
      part(x0, m - a, ya, yb); part(m + a, x1, ya, yb);
    }
    if (hollow) {                                          // the walk behind it: its floor, its back wall in shade, its ceiling
      box(g, TUNNEL_MAT, 0, L, yOf(low) - 0.3, yOf(low) + 0.02, -2.4, 0); box(g, TUNNEL_MAT, 0, L, yOf(low), crown, -2.5, -2.4); box(g, TUNNEL_MAT, 0, L, crown, crown + 0.15, -2.4, -0.6);
    }
  } else box(g, wallStone(), 0, L, yOf(low) - 0.4, yOf(h), -0.6, 0);
  if (first === 0) box(g, wallStone(), 0, L, yOf(low) - 0.4, yOf(low), -0.6, 0);
  if (SKIN && first === 0) { /* a cut panel brings its own plinth */ }
  else if (first === 0 && low < 0.3 && clear == null && !hollow && bay && bay[3] !== 'door' && bay[3] !== 'gate') box(g, PLINTH_MAT, 0, L, yOf(low) - 0.4, yOf(low) + yOf(0.45), -0.6, 0.07);   // a plinth course under the cards               // made from the ground up: only the footing is grey
  else if (clear == null && open == null && !hollow) box(g, kitStone(MAT.coping), 0, L, yOf(low) - 0.4, yOf(low) + yOf(0.5), -0.6, 0.08);   // a plinth course
  h = full;
  if (first < 0) box(g, kitStone(MAT.coping), 0, L, yOf(h) - yOf(0.35), yOf(h), -0.6, 0.15);          // the cornice (a made bay brings its own)
  if (half) { if (first !== 0) box(g, kitStone(MAT.coping), 0, L, yOf(low) - 0.4, yOf(h), -0.6, 0.18); return; }      // half of a building's corner pier
  if (bay) { buildingBay(g, L, h, low, bay, clear, st, open != null, hollow, made); return; }
  const mid = L / 2;
  if (door) { box(g, MAT.dark, mid - 0.7, mid + 0.7, yOf(low), yOf(low + 2.7), -0.1, 0.02); box(g, MAT.coping, mid - 0.9, mid + 0.9, yOf(low + 2.7), yOf(low + 3.0), -0.1, 0.1); }
  if (v === 'window') for (const fl of [low + 1.6, low + 4.6]) {
    box(g, MAT.dark, mid - 0.4, mid + 0.4, yOf(fl), yOf(fl + 1.5), -0.08, 0.02);
    box(g, MAT.coping, mid - 0.55, mid + 0.55, yOf(fl - 0.12), yOf(fl), -0.1, 0.12);
  }
}

function piece(it: Inst): THREE.Group | null {
  const [cls, kind, shape] = it.p.split('.');
  if (isDecal(it.p)) return null;   // a decal draws as a picture on the ground (setDecal), not as a piece
  if (cls === 'ground') return null;   // painted into the ground (kit-ground.ts): worn paths
  if (cls === 'building') return kind === 'roof' || kind === 'skylight' ? roofMesh(it, kind === 'skylight') : roofFurniture(it, kind);
  if (KIT_PIECES[it.p]?.class === 'inlay') return inlay(it);
  if (cls === 'fall') return it.pts && it.low != null ? fallMesh(it.pts, yOf(it.h), yOf(it.low), TP_TIME) : null;   // water pouring into lower water (kit-fall.ts)
  if (cls === 'cliff') return it.pts && it.low != null ? cliffFace(it.pts, it.h, it.low) : null;   // a sea cliff laid from the cliff kit
  if (cls === 'pipe') return it.pts ? pipeMesh(it as Inst & PipeRun, yOf, pipeMats()) : null;   // a conduit pipe drawn along its route (kit-pipe.ts)
  if (cls === 'glyph') return it.pts ? glyphPick(it as Inst & GlyphRun, yOf) : null;   // a glyph path: its hidden copy for picking (all runs draw as one mesh, below)
  if (cls === 'edge' || cls === 'sweep') {
    const g = edgeFrame(it), L = it.len!, low = it.low!;
    const drop = it.h - low;
    // a made retaining wall: its top course with the coping, then plain courses stacked down past the lower floor
    // (every other one mirrored, so the joints don't line up), never stretched
    let madeRetain = false;
    const niche = it.v === 'niche' && ART.niche;
    // (with an ashlar texture the wall is a plain shape wearing it, so its courses never repeat at a seam; a niche stays made)
    const shaped = it.v === 'blind' || it.v === 'blind-side' || it.v === 'bridge';   // shaped by code: a blind arch in the wall, or a bridge face (the arch draws below)
    if ((kind === 'retain' || kind === 'parapet') && drop >= 0.3 && !shaped && (!TEX.ashlar || niche) && art(g, niche ? 'niche' : 'retain-top', 0, yOf(it.h), L / 2)) {
      madeRetain = true;
      if (TEX.ashlar) box(g, TEX.ashlar, 0, L, yOf(low) - 0.4, yOf(it.h) - 2.0, -0.45, 0);   // under a niche: the textured wall, as beside it
      else for (let y = yOf(it.h) - (niche ? 2.0 : 1.1), k = 0; y > yOf(low) - 0.4; y -= 0.78, k++) {
        if (k % 2) art(g, 'retain-course', L, y, -L / 2); else art(g, 'retain-course', 0, y, L / 2);
      }
    }
    if (kind === 'retain') { if (!madeRetain) wallBody(g, L, it.h, low, it.v, BAYS.get(segKey(it))); }
    else if (kind === 'parapet') {
      if (!madeRetain) wallBody(g, L, it.h, low, it.v, BAYS.get(segKey(it)));
      // pier face to pier face: on a straight run 0.275 at each end; on a bend, where the turned pier's face is
      const dx = (it.x2! - it.x) / L, dy = (it.y2! - it.y) / L, nx = -dy, ny = dx;
      const i0 = railInset(it.x, it.y, dx, dy, nx, ny), i1 = railInset(it.x2!, it.y2!, -dx, -dy, nx, ny);
      if (!railModules(g, i0, L - i0 - i1, yOf(it.h + 0.05))) balustrade(g, L, it.h, i0, i1);
    }
    else if (kind === 'kerb') {
      // laid as blocks, all a scene's kerbs at once (buildKit, kit-road.ts, mortar bed and all): the piece itself is
      // only what a click on its blocks finds, hidden inside their bed
      if (kerbMat()) box(g, JOINT, 0, L, yOf(low) - 0.1, yOf(it.h) - 0.02, -KIT_OPTS.kerbW + 0.04, 0.01);
      else if (TEX.kerb || !art(g, 'kerb', 0, yOf(it.h), L / 2)) box(g, TEX.kerb ?? MAT.kerb, 0, L, yOf(low) - 0.1, yOf(it.h), -KERB_W, 0);
    }
    else if (kind === 'wall' && it.base != null) {          // an overhanging part: its wall from where it starts, corbelled out over the shade below
      if (carded()) for (const [a, b, z] of [[1.5, 1.0, -0.38], [1.0, 0.5, -0.16], [0.5, 0, 0.06]]) box(g, STONE_MAT, 0, L, yOf(it.base - a), yOf(it.base - b), -0.6, z);   // three corbel courses, stepping out
      if (carded()) box(g, STONE_MAT, 0, L, yOf(it.base - 0.5), yOf(it.base - 0.3), -2.6, -0.6);   // and its soffit
      else {
        box(g, MAT.dark, 0, L, yOf(low), yOf(it.base - 1.5), -0.72, -0.55);
        box(g, MAT.coping, 0, L, yOf(it.base - 1.5), yOf(it.base - 0.8), -0.6, -0.3); box(g, MAT.coping, 0, L, yOf(it.base - 0.8), yOf(it.base), -0.6, 0.05);
      }
      wall(g, L, it.h, it.base, it.v, false, it.bay, shape === 'half', it.base, it.st);
    }
    else if (kind === 'wall') wall(g, L, it.h, low, it.v, shape === 'door', it.bay, shape === 'half', it.clear, it.st, it.open, hollowWall(it));
    else if (kind === 'steps') steps(g, L, it.h, low);   // edge.steps.straight / .chamfer and sweep.steps
    return g;
  }
  if (cls === 'joint') {
    const g = new THREE.Group(); g.position.set(it.x + (it.ox ?? 0), 0, it.y + (it.oy ?? 0)); g.rotation.y = -it.rot;
    const y = yOf(it.h);
    if ((kind === 'pier' || kind === 'newel') && art(g, 'pier', 0, y, 1, 1, kind === 'newel' ? 1.25 : 1)) return g;
    if (kind === 'pier') { box(g, MAT.stone, -0.275, 0.275, y, y + yOf(1.08), -0.275, 0.275); box(g, MAT.coping, -0.33, 0.33, y + yOf(1.08), y + yOf(1.2), -0.33, 0.33); }
    if (kind === 'newel') {
      box(g, MAT.stone, -0.35, 0.35, y - 0.2, y + yOf(1.25), -0.35, 0.35); box(g, MAT.coping, -0.42, 0.42, y + yOf(1.25), y + yOf(1.4), -0.42, 0.42);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 14), MAT.stone); ball.position.y = y + yOf(1.4) + 0.24; ball.castShadow = true; g.add(ball);
    }
    if (kind === 'corner' && art(g, 'corner', 0, y + yOf(PROUD))) return g;
    if (kind === 'corner') box(g, MAT.coping, -0.36, 0.36, y - yOf(COP), y + yOf(PROUD + 0.04), -0.36, 0.36);
    if (kind === 'pilaster' && !carded()) box(g, kitStone(MAT.coping), -0.3, 0.3, yOf(it.low ?? it.h - 7) - 0.4, y - yOf(0.35), -0.3, 0.3);
    return g;
  }
  if (cls === 'connector') {
    // a flight: treads from the head out, and a cheek wall each side whose coping follows the steps
    const g = new THREE.Group(), L = it.len!, n = it.n!, W = Math.hypot(it.x2! - it.x, it.y2! - it.y);
    const ax = (it.x2! - it.x) / W, ay = (it.y2! - it.y) / W, ox = it.dx!, oy = it.dy!;
    g.matrixAutoUpdate = false;   // local: x across (head start to end), z out along the flight, y up
    g.matrix.makeBasis(new THREE.Vector3(ax, 0, ay), new THREE.Vector3(0, 1, 0), new THREE.Vector3(ox, 0, oy)).setPosition(it.x, 0, it.y);
    const rise = (it.h - it.low!) / n, go = L / n;
    // the head sill: the terrace's edge stone across the flight (a row of made treads level with the terrace, if made)
    // treads: made tread modules, unless there is a tread texture: then plain steps wearing it, one texture across all
    const madeTreads = !!ART.tread && !TEX.tread, treadMat = TEX.tread ?? MAT.stone;
    if (madeTreads) { for (let m = -0.6; m < W + 0.6 - 0.01; m += (W + 1.2) / Math.ceil((W + 1.2) / 2)) { art(g, 'tread', m, yOf(it.h) + 0.01, (W + 1.2) / Math.ceil((W + 1.2) / 2) / 2); g.children[g.children.length - 1].position.z = 0.0; } }
    else box(g, TEX.tread ?? MAT.coping, -0.6, W + 0.6, yOf(it.h - rise) - 0.1, yOf(it.h + PROUD * 0.4), -0.45, 0.05);
    for (let k = 0; k < n; k++) {
      // the last tread's top is the lower floor's own height: sunk a hair so it never fights the floor it meets (pin p36)
      const top = yOf(it.h - (k + 1) * rise) - (k === n - 1 ? 0.012 : 0);
      box(g, treadMat, 0, W, yOf(it.low!) - 0.4, madeTreads ? top - 0.3 : top, k * go, (k + 1) * go);
      if (madeTreads && k < n - 1) { for (let m = 0; m + 1.99 < W; m += 2) art(g, 'tread', m, top, 1, 1); g.children.slice(-Math.round(W / 2)).forEach((o) => { o.position.z = (k + 1) * go - 0.06; }); }
      else if (!TEX.tread && k < n - 1) box(g, MAT.coping, 0, W, top - 0.05, top + 0.008, k * go - 0.05, k * go + 0.08);   // proud of the tread it lies on, not coplanar   // a nosing (a textured tread shows its own edge)
    }
    const sl = yOf(it.h - it.low!) / L, topAt = (z: number) => yOf(it.h + 0.1) - sl * z;
    // the cheek walls: made courses (retain-top, retain-course) unless there is an ashlar texture, then a plain wall
    // wearing it; the balustrade and its piers on top are made whenever they exist
    const madeRails = !!(ART.balustrade && ART.pier);
    const madeWalls = madeRails && !!(ART['retain-top'] && ART['retain-course']) && !TEX.ashlar;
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
        // a plain cheek: up to the coping line under the rails (or a solid parapet, 0.9 m, without them)
        const cap = madeRails ? 0.1 : 0.9;
        const prof = new THREE.Shape([new THREE.Vector2(0, yOf(it.low!) - 0.4), new THREE.Vector2(L + 0.1, yOf(it.low!) - 0.4), new THREE.Vector2(L + 0.1, yOf(it.low! + cap) - sl * 0.1), new THREE.Vector2(0, yOf(it.h + cap))]);
        const cheek = new THREE.Mesh(new THREE.ExtrudeGeometry(prof, { depth: 0.6, bevelEnabled: false }), TEX.ashlar ?? MAT.face); cheek.castShadow = cheek.receiveShadow = true;
        // the profile is drawn in (out, up); turn it so its x runs along the flight (local z) and its depth across (local x)
        cheek.rotation.y = -Math.PI / 2; cheek.position.set(x1, 0, 0);
        g.add(cheek);
        const len = Math.hypot(L + 0.1, yOf(it.h - it.low!)), cop = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, len), TEX.kerb ?? MAT.coping);
        cop.position.set((x0 + x1) / 2, (yOf(it.h + cap) + yOf(it.low! + cap) - sl * 0.1) / 2 + 0.02, (L + 0.1) / 2);
        cop.rotation.x = Math.atan2(yOf(it.h - it.low!), L + 0.1); cop.castShadow = true; g.add(cop);
      }
      if (!madeRails) continue;
      const nb = Math.max(1, Math.round(L / 1.75)), lb = L / nb;
      for (let i = 0; i < nb; i++) {
        const z0 = i * lb + 0.15, z1 = (i + 1) * lb - 0.15, zs = start(z0, z1);
        // Z (the model's depth axis) points out (side): its middle depth -0.2 lands on the cheek wall's line, cx, from cx + side*0.2
        artBasis(g, 'balustrade', along(z0, z1, 1.45), Z, new THREE.Vector3(cx + side * 0.2, topAt(zs) + yOf(0.05), zs));
        if (i > 0) { const pz = i * lb; art(g, 'pier', cx, topAt(pz) - 0.1, 1, 1, 0.85); g.children[g.children.length - 1].position.z = pz; }
      }
      art(g, 'pier', cx, yOf(it.low!), 1, 1, 1.25); g.children[g.children.length - 1].position.z = L - 0.4;   // the newel at the foot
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
    // vines grown round its structure (lab/overgrowth.ts), their level settable by its scene id (setOvergrowth)
    const slot = k.overgrowth && it.src ? overgrowthSlot(it.src, k.overgrowth.level ?? 1) : undefined;
    if (slot !== undefined) { const v = cageOvergrowth(k.overgrowth!, seedOf(it), slot); v.scale.setScalar(M); v.position.y = y; g.add(v); }
    if (art(g, kind, 0, y)) {
      if (slot !== undefined) coreGlow(g.children[g.children.length - 1], g, k.overgrowth!, slot, M);   // its core dark till cleared
      if (k.shade) { const sh = groundShade((k.shade / 2) * M); sh.position.y += y; g.add(sh); } return g; }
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
  if (cls === 'dress') return dressPiece(it, kind);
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
/** The rock texture for floors' sides, with the same offset so a wall's face still draws over a side in its plane. */
let sideTex: THREE.MeshStandardMaterial | null = null;
const SIDE_TEX = () => {
  if (!TEX.rock) return null;
  if (!sideTex) { sideTex = TEX.rock.clone(); sideTex.onBeforeCompile = TEX.rock.onBeforeCompile; sideTex.customProgramCacheKey = TEX.rock.customProgramCacheKey; sideTex.side = THREE.DoubleSide; sideTex.polygonOffset = true; sideTex.polygonOffsetFactor = 2; sideTex.polygonOffsetUnits = 2; }
  return sideTex;
};
function sides(rings: number[][][], top: number, bottom: number): THREE.Mesh | null {
  if (top - bottom < 0.02) return null;
  const pos: number[] = [];
  for (const ring of rings) for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length];
    if (onArchFace(ax, ay, bx, by) || onSegs(BLIND_SEGS, ax, ay, bx, by)) continue;   // an arch's face (open underneath) or a blind arch's recess
    if (ax === bx && ay === by) continue;
    pos.push(ax, top, ay, bx, top, by, bx, bottom, by, ax, top, ay, bx, bottom, by, ax, bottom, ay);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, SIDE_TEX() ?? SIDE); m.castShadow = m.receiveShadow = true;
  return m;
}

// ---- sea cliffs: the cliff kit's run (Meshy, fitted 26 u long, 6 m tall, base centre at its pivot) laid along an
// open edge over water (cliff.face), stretched to fill each straight stretch and scaled to the drop ----
const CLIFF = { len: 26, tall: 6, deep: 9.3, depth: 3.2, sink: 0.8, lip: 0.15 };   // the model's u/m, and how it is laid: depth u out, m under the water, m under the top
/**
 * Copies of the cliff run along each straight stretch of the line (the water on its right): as many as fit at their
 * scaled length, stretched to fill the stretch exactly, every other one mirrored. The face stands mostly in front of
 * the edge (its back a little behind, inside the level's rock side) with its depth held to CLIFF.depth u, so a tall
 * drop gets a tall face, not one pushed metres out to sea. Each stretch runs on past its ends by that depth, so an
 * outside corner closes. Its top sits just under the level's floor.
 */
function cliffFace(pts: number[][], h: number, low: number): THREE.Group | null {
  if (!ART['cliff-run']) return null;
  const g = new THREE.Group(), drop = h - low;
  const sh = (drop - CLIFF.lip + CLIFF.sink) / CLIFF.tall, sd = CLIFF.depth / CLIFF.deep, y0 = yOf(low - CLIFF.sink);
  // straight stretches (the grid cuts the line per cell)
  const runs: [number[], number[]][] = [];
  let a = pts[0];
  for (let i = 1; i < pts.length; i++) {
    const b = pts[i], c = pts[i + 1];
    const turn = c ? Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 0.05 * Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1]) : true;
    if (turn) { runs.push([a, b]); a = b; }
  }
  let n0 = 0;
  for (const [p, q] of runs) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 0.5) continue;
    const dx = (q[0] - p[0]) / L, dy = (q[1] - p[1]) / L, ext = CLIFF.depth * 0.8, full = L + ext * 2;
    const n = Math.max(1, Math.round(full / (CLIFF.len * sh))), each = full / n;
    for (let k = 0; k < n; k++, n0++) {
      const o = ART['cliff-run'].clone(), t = -ext + each * (k + 0.5), flip = n0 % 2 ? -1 : 1;
      const f = new THREE.Group(); f.matrixAutoUpdate = false;
      f.matrix.makeBasis(new THREE.Vector3(dx, 0, dy), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-dy, 0, dx))
        .setPosition(p[0] + dx * t, y0, p[1] + dy * t);
      o.position.set(0, 0, CLIFF.depth * 0.5 - 0.4); o.scale.set(flip * each / CLIFF.len, sh, sd);
      f.add(o); g.add(f);
    }
  }
  g.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.castShadow = m.receiveShadow = true; });
  return g;
}

// ---- a timber quay: a deck floor's edges over water get a fascia beam and piles, drawn to size in the deck's paint ----
const inRing = (x: number, y: number, ring: number[][]) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const inFloor = (x: number, y: number, f: Floor) => f.polys.some(([o, ...hs]) => inRing(x, y, o) && !hs.some((h) => inRing(x, y, h)));
let pileMat: THREE.Material | null = null;
/** The deck's paint, darker and wetter, for piles and the fascia. */
const PILE = (): THREE.Material => {
  if (pileMat) return pileMat;
  const d = TEX.deck;
  if (!d) return (pileMat = mat(0x5a4632));
  const m = d.clone(); m.onBeforeCompile = d.onBeforeCompile; m.customProgramCacheKey = d.customProgramCacheKey; m.color.setHex(0x8f7a66); m.side = THREE.DoubleSide;
  return (pileMat = m);
};
const QUAY = { fascia: 0.35, pile: 0.17, every: 2.4, post: 0.8 };   // m
/**
 * A deck floor's quay: along every edge that has water outside it, a fascia beam under the deck and piles from the
 * deck down past the water every QUAY.every m; at each corner of such a run a pile stands QUAY.post m proud as a
 * mooring post with an iron cap. Edges against higher ground (the flight's foot) get nothing.
 */
function quay(f: Floor, waters: Floor[], bottom: number): THREE.Group | null {
  if (!waters.length) return null;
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
    const out = waters.find((w) => inFloor(mx + nx * e, my + ny * e, w)) ? 1 : waters.find((w) => inFloor(mx - nx * e, my - ny * e, w)) ? -1 : 0;
    if (!out || inFloor(mx + nx * e * out, my + ny * e * out, f)) continue;
    const ox = nx * out * r * 0.2, oy = ny * out * r * 0.2, lo = top - yOf(QUAY.fascia);
    beam.push(ax + ox, top, ay + oy, bx + ox, top, by + oy, bx + ox, lo, by + oy, ax + ox, top, ay + oy, bx + ox, lo, by + oy, ax + ox, lo, ay + oy);
    const n = Math.max(1, Math.round(L / step));
    for (let k = 1; k < n; k++) posts.push([ax + ((bx - ax) * k) / n + nx * out * r * 0.5, ay + ((by - ay) * k) / n + ny * out * r * 0.5])   // half out past the edge, so a side seen from the south still shows them;
    for (const [cx, cy] of [[ax, ay], [bx, by]]) corners.set(`${cx.toFixed(3)},${cy.toFixed(3)}`, [cx - nx * out * r, cy - ny * out * r]);
  }
  if (!beam.length) return null;
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(beam, 3)); bg.computeVertexNormals();
  const bm = new THREE.Mesh(bg, PILE()); bm.castShadow = bm.receiveShadow = true; g.add(bm);
  const pile = (x: number, y: number, y1: number) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, y1 - bottom, 10), PILE());
    c.position.set(x, (y1 + bottom) / 2, y); c.castShadow = c.receiveShadow = true; g.add(c);
  };
  for (const [x, y] of posts) pile(x, y, top - 0.01);
  for (const [x, y] of corners.values()) {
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
/**
 * A dress piece: its made model (<name>.glb) if there is one; else, for a piece of parts, each slot's part (<part>.glb)
 * stacked on the one before; a banner wears its emblem's texture on its cloth; anything not made yet, a stand-in.
 */
function dressPiece(it: Inst, kind: string): THREE.Group {
  const g = new THREE.Group(), k = KIT_PIECES[it.p] ?? {};
  g.position.set(it.x, yOf(it.h + (it.up ?? 0)), it.y); g.rotation.y = Math.atan2(Math.cos(it.rot), Math.sin(it.rot));
  const [w, d] = k.footprint ?? [0.8, 0.8], H = yOf(k.height ?? 1);
  if (art(g, kind, 0, 0)) return g;
  const parts = it.parts ?? {}, stack = k.stack ?? Object.keys(parts);
  if (kind === 'banner') {
    const map = bannerMap(String(parts.emblem ?? ''));
    if (art(g, String(parts.cloth ?? 'banner-cloth'), 0, 0)) {
      if (map) g.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) { const mm = (m.material as THREE.MeshStandardMaterial).clone(); mm.map = map; mm.needsUpdate = true; m.material = mm; } });
      return g;
    }
    box(g, MAT.dark, -0.05, 0.05, 0, H, -0.05, 0.05);                                         // its pole
    if (map) {
      // the painted banner (Codex, textures/banner-<emblem>.png, cut by tools/kit/banners.py) as a cut-out hung
      // from a crossbar in front of the pole, at the painting's own aspect (its rod and fringe are painted)
      const tall = w * BANNER_ASPECT, top = H * 0.97;
      box(g, MAT.dark, -w * 0.55, w * 0.55, top - 0.04, top + 0.04, -0.04, 0.04);
      const cloth = new THREE.MeshStandardMaterial({ map, roughness: 0.9, side: THREE.DoubleSide, alphaTest: 0.5 });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, tall), cloth);
      pl.position.set(0, top - tall / 2, 0.09); pl.castShadow = true; pl.receiveShadow = true;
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
// ---- plants grown in code (lab/foliage.ts): set pieces with a "grow" recipe, a planter's plant, and vines on walls ----
const seedOf = (it: Inst) => Math.round(it.x * 131 + it.y * 977 + it.h * 53 + (it.x2 ?? 0) * 17);
/** A planter's plant part, grown until (unless) a model is made for it. */
const PLANT_PARTS: Record<string, Recipe> = {
  'plant-topiary': { kind: 'cone', h: 1.2, r: 0.3 }, 'plant-cypress': { kind: 'cone', h: 1.7, r: 0.26 },
  'plant-flowers': { kind: 'bed', w: 0.7, d: 0.7, h: 0.45, back: 0, blooms: ['pink', 'white', 'lilac'] },
  'plant-blossom': { kind: 'bush', r: 0.42, pal: ['green', 'gold'], bloom: { pal: 'pink', amount: 0.8 } },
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
function vinePiece(it: Inst & { len?: number; flip?: boolean; offset?: number; paths?: number[][][]; fade_l?: boolean; fade_r?: boolean }): THREE.Group {
  const k = (KIT_PIECES[it.p] ?? {}) as VinePiece;
  const L = Math.hypot(it.x2! - it.x, it.y2! - it.y), dx = (it.x2! - it.x) / L, dy = (it.y2! - it.y) / L;
  const g = new THREE.Group(); g.matrixAutoUpdate = false;   // x along the wall, z out of its face, y up (as edgeFrame)
  g.matrix.makeBasis(new THREE.Vector3(dx, 0, dy), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-dy, 0, dx)).setPosition(it.x, 0, it.y);
  const top = yOf(it.h - 0.15), pos: number[] = [], uv: number[] = [], idx: number[] = [];
  if (k.grow?.kind === 'cascade') {
    // grown in code: a cascade as wide as the section, hanging as far as the strip would, or as its longest path
    const wallDrop = Math.max(0.3, it.h - (it.low ?? it.h - 3) - 0.3);
    const drop = Math.min(wallDrop, it.paths ? Math.max(0.6, ...it.paths.flat().map((p) => p[1])) : it.len ?? 1.5);
    const f = grow({ ...k.grow, w: (L / M) * 0.96, drop }, seedOf(it)); f.scale.setScalar(M); f.position.set(L / 2, top, 0); g.add(f);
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
    if (!m.isMesh) return;
    const tintOne = (src: THREE.Material) => {
      const key = `${src.uuid}|${tint}`;
      let t = tinted.get(key);
      if (!t) { t = src.clone(); const tc = (t as THREE.MeshStandardMaterial).color; if (tc) tc.multiply(c); tinted.set(key, t); }
      return t;
    };
    m.material = Array.isArray(m.material) ? m.material.map(tintOne) : tintOne(m.material);
  });
}

/** The floors and pieces of a compiled scene, as one group. */
export function buildKit(data: KitData): THREE.Group {
  PARTS = (data.floors as unknown as { id: string; h: number; mat: string; polys: number[][][][] }[]).filter(f => f.mat === 'roof');
  SKIN = data.skin ?? '';
  const root = new THREE.Group();
  JOINTS.clear(); SPINNERS.length = 0; clearInlays(); clearOvergrowth(); ARCH_FACES.length = 0; BLIND_SEGS.length = 0; FALL_LIPS.length = 0;
  for (const it of data.instances) if ((it.v === 'blind' || it.v === 'blind-side' || it.open != null || it.base != null || hollowWall(it)) && it.x2 != null) BLIND_SEGS.push([it.x, it.y, it.x2, it.y2!]);   // (an open gate arch too)
  findBays(data.instances);
  ARCH_FACES.push(...archFacesOf(data.instances));   // an arch's two faces, before the floors and water are built
  FALL_LIPS.push(...fallLipsOf(data.instances));
  setDecal(data.instances.find((i) => isDecal(i.p)));
  buildGround(data.floors, data.instances, kitPiece);   // the lawn's ground map: worn paths, long grass, contact shade (kit-ground.ts)
  for (const it of data.instances) if (it.p.startsWith('joint.')) JOINTS.set(jkey(it.x, it.y), it);
  const bottom = yOf(Math.min(0, ...data.floors.map((f) => f.h)) - 0.4);
  const waters = data.floors.filter((f) => f.mat === 'water');
  for (const f of data.floors) if (f.mat === 'deck') { const q = quay(f, waters.filter((w) => w.h < f.h), bottom); if (q) root.add(q); }
  data.floors.forEach((f, fi) => f.polys.forEach(([outer, ...holes], pi) => {
    const sd = (f.mat === 'deck' && waters.length) || (f.mat === 'roof' && carded()) ? null : sides([outer, ...holes], yOf(f.h), bottom); if (sd) root.add(sd);
    const s = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x, -y)));
    for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, -y))));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), floorMat(f.mat));
    m.rotation.x = -Math.PI / 2; m.position.y = yOf(f.h); m.receiveShadow = true;
    m.userData.floor = f;
    if (f.mat === 'roof' && carded()) {                    // paving under a building too: it shows through an arcade and under an overhanging part
      const p = new THREE.Mesh(m.geometry, floorMat('cobble')); p.rotation.x = -Math.PI / 2; p.position.y = 0.01; p.receiveShadow = true; root.add(p);
    }
    if ((m.material as THREE.Material).userData.grBake) m.layers.enable(BAKE_LAYER);   // drawn into the ground cache too
    root.add(m);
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
      const baked = data.bake?.shore[`${fi}:${pi}`];
      m.visible = false; root.add(waterMesh([outer, ...holes], yOf(f.h), data.size, TP_TIME, 8, onArchFace, flow[0] || flow[1] ? [flow[0], flow[1]] : undefined, lip, baked && shoreFromBake(baked)));
    }
  }));
  // the kerbs' stones, laid along each whole kerb so they run on across its pieces and are cut to its turns
  if (kerbMat()) {
    const kerbs = data.instances.filter((it) => /^(edge|sweep)\.kerb/.test(it.p) && it.x2 != null && it.low != null) as KerbSeg[];
    const m = new THREE.Mesh(kerbRows(kerbs, yOf, KIT_OPTS.kerbW, KIT_OPTS.kerbRound), kerbMat()!);
    m.castShadow = m.receiveShadow = true; m.raycast = () => undefined;
    root.add(m);
  }
  // the water running on under each arch (open at its mouths: no foam across the stream there)
  for (const it of data.instances) if (it.p.startsWith('arch.') && (it as Inst & { mat?: string }).mat === 'water') {
    const a = it as Inst & { nx?: number; ny?: number; depth?: number }, ex = (a.nx ?? 0) * (a.depth ?? 0), ey = (a.ny ?? 0) * (a.depth ?? 0);
    root.add(waterMesh([[[a.x, a.y], [a.x2!, a.y2!], [a.x2! + ex, a.y2! + ey], [a.x + ex, a.y + ey]]], yOf(a.low!) - 0.02, data.size, TP_TIME, 8, onArchFace));   // a hair under the stream, so it wins where they overlap
  }
  // the glyph paths, every run in one mesh (kit-glyph.ts), in the Codex-painted runes and medallion
  const glyphs = glyphScene(data.instances.filter((it) => it.p.startsWith('glyph.') && it.pts) as (Inst & GlyphRun)[], yOf, glyphMaterial(RAW['glyph-runes'], RAW['glyph-medallion']));
  if (glyphs) root.add(glyphs);
  data.instances.forEach((it, i) => {
    const g = piece(it);
    if (!g) return;
    if (it.scale && it.scale !== 1) g.scale.multiplyScalar(it.scale);
    if (it.tint && !it.p.startsWith('vine.')) tintGroup(g, it.tint);   // (a vine takes its tint in its own material)
    g.userData.inst = i;
    root.add(g);
  });
  // what set pieces bring beyond their own group: vines along the glyph paths near an overgrown one, smoke from a flue
  for (const it of data.instances) {
    const k = KIT_PIECES[it.p];
    if (!it.p.startsWith('setpiece.') || !k) continue;
    if (k.overgrowth?.paths) root.add(...glyphVines(it, k.overgrowth, data.instances));
    if (k.smoke) {
      const th = Math.atan2(Math.cos(it.rot), Math.sin(it.rot)), [lx, lz] = (k.smoke.at ?? [0, 0]).map((v) => v * M);
      const s = smokeMesh(k.smoke, M, seedOf(it));
      s.position.set(it.x + lx * Math.cos(th) + lz * Math.sin(th), yOf(it.h + (it.up ?? 0) + k.smoke.z), it.y - lx * Math.sin(th) + lz * Math.cos(th));
      root.add(s);
    }
  }
  const margin = marginGrass(); if (margin) root.add(margin);   // raised grass at the lawn's edges (kit-ground.ts)
  if (GROUND_U.grOn.value) root.add(footGrass());   // and round walkers' feet (filled each frame by setGrassPushers)
  cloudify(root);   // cloud shadows drifting over everything lit
  return root;
}

/**
 * Vines lying across the glyph paths that start (or end) within `reach` u of an overgrown set piece, `paths` u along
 * each from that end (lab/overgrowth.ts), each path's vines in a group of its own (its scene id), so a line's vines are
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

/** The dark ground beyond the scene, a little below everything. */
export function groundPlane(data: KitData): THREE.Mesh {
  const g = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), mat(0x2a2d33));
  g.rotation.x = -Math.PI / 2;
  g.position.set(data.size[0] / 2, yOf(Math.min(0, ...data.floors.map((f) => f.h)) - 0.4), data.size[1] / 2);
  g.receiveShadow = true;
  return g;
}

/** Dispose a group's own geometries (materials, and the fitted models' geometry that clones share, are kept). */
export function disposeKit(g: THREE.Object3D) {
  const shared = new Set<THREE.BufferGeometry>();
  for (const a of Object.values(ART)) a.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) shared.add(m.geometry); });
  g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry && !shared.has(m.geometry)) m.geometry.dispose(); });
}
