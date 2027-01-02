/**
 * The characters' 3D models posed from the game's state, whatever then draws them: the models and their meta
 * (tools/sprites-3d/export.sh: content/assets/models/<slug>.glb and .json), each clip at its time and weight, blended
 * transitions (blendPose), walking legs under a move, held weapons kept upright or aimed (softProps), strapped guards
 * placed by the body (placeGuard), props dropped in a death (dropProps), the archer's string, and the materials' shared
 * shader parts: the seat's colours, the guards' animated shells (FX_FRAG) and the added elements glowing inside a weapon or guard (inlay.ts).
 *
 * The 3D view's bodies (view3d/bodies.ts) pose through here. A body's materials come from a `Look` its renderer passes
 * to instance().
 */
import * as THREE from 'three';
import { faceFor, faceReady, liveFace, wearFace, type Talker } from './face-look';
import { modelLoader } from '../world/gltf';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { installArms } from './wizard-arms';
import { INLAY_GLSL, inlayDefines, inlaySpec, inlayUniforms, type InlaySpec } from './inlay';
import armsUrl from '../../../../content/assets/wizard-arms.glb?url';
import type { TeamPal } from './px';
import type { Mix } from './rig-state';
import { moodLit } from '../world/mood';

export interface ModelMeta {
  slug: string; fps: number;
  /** stride: model units the ground passes under the feet in one loop (walk and run). */
  clips: Record<string, { source: string; duration: number; stride?: number }>;
  attacks: { clip: string; first: number; hit: number; last: number; cut: [number, number] | null }[];
  /** A clip's body turn: [degrees, ease in from, to, ease out from, to] in clip seconds. */
  yaw: Record<string, [number, number, number, number, number]>;
  /** A guard carrier's face marker by carrier node (the export's FACES): its face normal, squared to the body while blocking. */
  faces?: Record<string, string>;
  /** A bow clip's release, in clip seconds: the string follows the draw hand until then. */
  release: Record<string, number>;
  /** The wizard's spell moves: each one-shot's first, release and last time (clip seconds). */
  casts?: Record<string, { first: number; hit: number; last: number }>;
  /** Props kept nearer upright than the hand holds them (the wizard's staff): a carrier node, its axis marker, the share of tilt kept. */
  soft?: { node: string; axis: string; k: number; firm?: string[] }[];
  /** Each held prop's carrier node (at the grip) and its bone; `drop`: it falls from the hand when its holder dies. */
  props?: { node: string; name?: string; bone: string; drop: boolean }[];
  /** The props shown when a pose names none (the wizard: its staff; its conjured weapons and guards wait hidden). */
  show?: string[];
  /** Standing height in model units (--height included). */
  height?: number;
  /** The people made of this one body (tools/sprites-3d/looks.py), drawn as the model '<slug>~<look>': the shapes that are theirs, and how much wider and taller. */
  looks?: Record<string, { shapes: string[]; build: [number, number] }>;
}

/**
 * What to show: a move and a time into its clip, facing `face` (radians, 0 east, clockwise on screen); optionally a second
 * clip blended in with weight w2 (an attack's recovery handing over to the walk).
 */
export interface LivePose {
  /** The move goes round and round: its time going back is no cut. */
  loop?: boolean;
  /** Asleep, whatever the move is: the eyes are shut (face-look.ts). */
  asleep?: boolean;
  move: string; t: number; face: number; flash: boolean; move2?: string; t2?: number; w2?: number; seat?: TeamPal;
  /** A clip that moves only the one on its back, and where on it, s: over whatever the rest of it plays. */
  rider?: { move: string; t: number };
  /** More clips laid over the move, which keeps the share they leave. He may step about in them: the body is not held over its feet. */
  mix?: Mix;
  /** Walking while the move plays: the move drives the upper body, this clip (walk or run) at time tl the hips and legs. */
  legs?: string; tl?: number;
  /** A thrust: how far the shaft is turned to point along the facing (0..1), whatever the hand's tilt. */
  aim?: number;
  /** How firmly a soft prop is held, 0 (kept upright) to 1 (every turn of the hand); by default 1 in its `firm` moves. */
  grip?: number;
  /**
   * Blended transitions (inertialization, `blendPose`): when the move changes or its clip time jumps, the body eases from
   * the pose last shown into the new one, its gap closing with this half-life (s). Unset: no blending (the goblins).
   */
  hl?: number;
  /** Standing on the walk's first frame rather than walking: to begin or stop is then a cut to blend over, which the clip's time alone doesn't show. */
  still?: boolean;
  /**
   * The death clip as a knockdown the body gets up from (live-pose.ts knockPose): it keeps hold of its props, blends like any
   * other move, and is thrown only this share as high above standing as the clip throws it.
   */
  knock?: number;
  /** A death: when its held props let go (s into its clip); a fall other than `death` must say. */
  drop?: number;
  /** Once they have: where the body stood as they let go, from where it is now (scene x, y, z on the ground), its facing then, and how high it was (model units). A thrown body leaves them behind. */
  left?: { x: number; y: number; z: number; face: number; up: number };
  /** The clock for blending (s); by default the page's. */
  now?: number;
  /** A jab: how far (model units) the shaft slides forward through the hands, along the facing. */
  slide?: number;
  /**
   * A two-handed swing (the maul): the weapon's haft is turned to run out along the arms, from the shoulders' middle
   * through the hands', so its head leads the swing and lands ahead of the fists instead of riding the wrist. The number leans it down by that
   * much per unit of the arm line (a level arm line at 0.8 points the haft 39° down, to the ground; one overhead stays up).
   */
  haft?: number;
  /**
   * A maul's swing (live-pose.ts SMASH_ARC): the haft pointed [elevation, sideways] degrees from the facing (0 level
   * ahead, 90 up, past 90 back over the shoulders; sideways to the wielder's right), about the palm. Over `haft`.
   */
  arc?: readonly [number, number];
  /**
   * The whole body turned this many degrees toward its right (at the hips, so the blend eases it in and out): a clip
   * that strikes off its own facing, as the jab's thrust drives 49° to the left, is turned so the strike runs along it.
   */
  turn?: number;
  /** Looking this far (radians, + to its right) to a side of where it is going, whatever it does: the head goes most of it and the chest comes round after. */
  glance?: number;
  /** The hips and legs turned this far (radians, + to its right) under a chest that keeps its way. */
  sidle?: number;
  /** Bent forward at the back this far (radians), the head held up. */
  stoop?: number;
  /** The arms held out ahead over whatever the clip does with them: how much of the way the left and the right go (0..1), and how high they point (radians, 0 level, a quarter turn straight up); and how far out to the sides (0.6 where unset, a share of how far ahead). */
  reach?: readonly [left: number, right: number, up: number, wide?: number];
  /** Where the palms are, whatever the clip does with the arms: ahead of the body's middle, over the ground and to its right (model units, by the way the body faces). As far towards it as the arm goes, and `k` of the way there from where the clip has them (0..1; 1 where unset). */
  hold?: { left?: readonly [number, number, number]; right?: readonly [number, number, number]; k?: number };
  /** A cloak with bones of its own swung out behind from the shoulders this far (radians), clear of the heels. */
  cloak?: number;
  /** Sitting (0..1): the thighs swung up level ahead and the shins hanging, the feet a little apart. How low the body sits is its caller's. */
  seated?: number;
  /** Ears with bones of their own (tools/sprites-3d/ears.py): how far they hang, and how far they are swept back (radians). */
  ears?: readonly [hang: number, back: number];
  /** The guard slung behind the shoulder (0..1): a two-handed weapon (the bow, the maul) leaves it on the back. By default 1 while the bow shoots. */
  sling?: number;
  /** The props to show by name (ModelMeta.props); the rest are hidden. By default the model's `show`, else all. */
  props?: readonly string[];
  /** Blocking, 0..1: the strapped guard goes from its carried place at the side to square in front of the chest (placeGuard). */
  guardUp?: number;
  /** How far (0..1) a guard keeps to the way the body faces, and the chest behind it, whatever a blow does with the shoulders. */
  guardSquare?: number;
  /** A goblin's shield held up before him, 0..1, square to what comes (raiseShield). */
  shieldArm?: number;
  /** How much of that shield is gone since it burst, 0..1. */
  shieldGone?: number;
  /** Sim seconds for motion about the strapped guard’s own centre. */
  guardTime?: number;
  /** Heavy charge, from relaxed to full draw. */
  drawBow?: number;
  /** The elements added to the conjured weapon and to the guard (art/inlay.ts packInlay), glowing from inside them. 0: none. */
  weaponInlay?: number; guardInlay?: number;
}

const urls = import.meta.glob<string>('../../../../content/assets/models/*.glb', { eager: true, query: '?url', import: 'default' });
const metas = import.meta.glob<ModelMeta>('../../../../content/assets/models/*.json', { eager: true, import: 'default' });
const slugOfPath = (p: string) => p.split('/').pop()!.replace(/\.(glb|json)$/, '');
const META = new Map(Object.entries(metas).map(([p, m]) => [slugOfPath(p), m]));
const URLS = new Map(Object.entries(urls).map(([p, u]) => [slugOfPath(p), u]));
/** Each look's own texture, by '<slug>~<look>'. */
const LOOK_URLS = new Map(Object.entries(import.meta.glob<string>('../../../../content/assets/models/*~*.jpg', { eager: true, query: '?url', import: 'default' }))
  .map(([p, u]) => [p.split('/').pop()!.replace(/\.jpg$/, ''), u]));
/** A look's body: 'wounded~wick' is the model 'wounded'. */
const bodyOf = (slug: string): string => slug.split('~')[0];
export const liveMeta = (slug: string): ModelMeta | undefined => META.get(bodyOf(slug));
/** Every model the game can draw live. */
export const liveSlugs = (): string[] => [...META.keys()].filter((s) => URLS.has(s)).sort();

/** GLSL helpers for the materials: to sRGB, and HSV both ways. */
const TONE_GLSL = `
  vec3 toSrgb(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }
  vec3 rgb2hsv(vec3 c) {
    vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
    vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
    float d = q.x - min(q.w, q.y); float e = 1.0e-10;
    return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
  }
  vec3 hsv2rgb(vec3 c) {
    vec3 p = abs(fract(c.xxx + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
    return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
  }
  `;

// ---- models and their instances -------------------------------------------------------------------------------------------------
/** Seconds, for the animated shells (FX_GLSL); set once a draw by whoever renders (Bodies3D.update). */
export const fxTime = { value: 0 };
/** The maul's crystals are never shown, so the head and shaft read apart (the .glb still has them). */
const HIDDEN = /^maul crystal/;
/** The object's own name, or the node's it's a primitive of (GLTFLoader puts multi-material meshes under a group). */
const partName = (o: THREE.Object3D): string => o.name + '|' + (o.parent?.name ?? '');
const partIs = (o: THREE.Object3D, re: RegExp) => partName(o).split('|').some((n) => re.test(n.replace(/_/g, ' ')));

/**
 * The guards' animated shells (docs/explorations/2026-11-17-guard-refinement.md), by the Blender material's name:
 * 1 a rainbow sweeping across (the Prism), 2 a slow hot pulse (the Ember's core), 3 a dithered see-through ward with
 * rings rippling out (the Mirror's halo), 4 swirling water (Tide), 5 hot seams (Ember and sword). 0 for every other material.
 */
function fxModeOf(name: string): number {
  if (/^arm magenta/.test(name)) return 1;
  if (/^arm (flame core|ember red)/.test(name)) return 2;
  if (/^arm halo/.test(name)) return 3;
  if (/^arm water/.test(name)) return 4;
  if (name === 'sword' || name === 'ember') return 5;
  return 0;
}
/** A 4x4 Bayer threshold, for the ward's and the steam's see-through. */
export const FX_GLSL = `
  float bayer4(vec2 p) { ivec2 q = ivec2(mod(p, 4.0)); int i = q.x + q.y * 4;
    int b[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5); return (float(b[i]) + 0.5) / 16.0; }`;
/**
 * The shells, on `albedo` (sRGB) and `ratio` (the light against it, 1 as lit): they read vFx, the
 * object-space position, so a pattern sticks to the prop as it moves, and vNormal (view space).
 */
export const FX_FRAG = `
  if (fxMode == 1) {
    // the Prism: light it reflects, its hue set by each facet's angle to the camera (the view-space normal), added on
    // top; standing still it holds still, and it shifts as the guard turns
    vec3 nv = normalize(vNormal);
    float hh = fract(nv.x * 0.55 + nv.y * 0.35 + 0.1);
    albedo = mix(albedo, hsv2rgb(vec3(hh, 0.65, max(0.8, rgb2hsv(albedo).z))), 0.45);   // mixed in, not added (added, it blew out to white)
  } else if (fxMode == 2) {
    // the Ember: a shield of flame, not a glowing red disc: its rock flickers between deep red and yellow
    float fl = 0.5 + 0.5 * sin(dot(vFx, vec3(23.0, 17.0, 19.0)) + fxTime * 6.0) * sin(dot(vFx, vec3(-11.0, 29.0, 7.0)) - fxTime * 4.3);
    albedo = mix(vec3(0.82, 0.16, 0.05), vec3(1.0, 0.82, 0.25), fl);
    ratio *= 0.9 + 0.25 * fl;
  } else if (fxMode == 3) {
    // a soft shimmer: mostly see-through, slow faint swells rather than hard rings (rings read as a target)
    float band = sin(length(vFx) * 30.0 - fxTime * 3.0);
    if (bayer4(gl_FragCoord.xy * 0.5) > 0.38 + 0.12 * band) discard;
    ratio *= 1.0 + 0.15 * max(band, 0.0);
  } else if (fxMode == 4) {
    vec2 xy = vFx.xy / 0.41;
    float r = length(xy), a = atan(xy.y, xy.x) + 4.8*r - fxTime*0.9;
    float wave = sin(5.0*a + sin(3.0*a + fxTime) + 0.6*sin(17.0*r - fxTime*3.0));
    float foam = smoothstep(0.81, 0.99, r + wave*0.14);
    albedo = mix(mix(vec3(0.04,0.24,0.72), vec3(0.06,0.88,1.0), 0.45 + 0.32*wave + 0.22*r), vec3(0.93,1.0,1.0), foam);
  }
`;

/** The seat's colours on `albedo` (sRGB): crimson cloth to the robe, gold to the trim. */
export const SEAT_FRAG = `
  if (seatOn > 0.5) {
    vec3 h = rgb2hsv(albedo);
    if (h.z > 0.16 && h.y > 0.45) {
      if (h.x >= 320.0 / 360.0 || h.x <= 15.0 / 360.0) albedo = clamp(seatMain * (h.z / 0.62), 0.0, 1.0);
      else if (h.x >= 30.0 / 360.0 && h.x <= 58.0 / 360.0 && h.y > 0.6) albedo = clamp(seatTrim * min(1.1, h.z / 0.92), 0.0, 1.0);
    }
  }`;

/**
 * A body's shader inputs, shared by all of its materials: the hit flash (0..1), the seat's colours, the
 * elements added to the weapon and the guard (LivePose.weaponInlay, guardInlay), a status tint multiplied in, how wet it is (0..1, the 3D view's sheen; litLook) and
 * how frozen (0..1: the body itself turned to glassy ice; litLook), how far that ice has given (0..1; thaw.ts) and its
 * pieces per model unit; and, for the dead who are up again, how grey it is (x) and how the green burns in it (y; litLook).
 */
export interface BodyUniforms { flash: { value: number }; seat: Seat; weaponInlay: { value: number }; guardInlay: { value: number }; tint: { value: THREE.Color }; wet: { value: number }; frozen: { value: number }; thaw: { value: number }; thawCells: number; risen: { value: THREE.Vector2 } }
/** A body material's source: the model's own, or a plain one made for the archer's string and arrow. */
export type SourceMat = THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
/**
 * How a renderer dresses a body: a material made from the source with the body's uniforms, the source material's guard
 * shell (fxModeOf) and how added elements sit in this part (inlay.ts, undefined where none do); 'original' keeps the model's own materials.
 */
export type Look = 'original' | ((src: SourceMat, u: BodyUniforms, fxMode: number, inlay?: InlaySpec) => THREE.Material);

/** How much brighter than the lit colour a hit's flash goes (before tone mapping, so it still reads white). */
const FLASH_WHITE = 2.5;
/** How brightly a burning or charged part glows of itself (times its albedo), whatever lights it. */
const GLOW = 0.6;
/** A wet body's runnels (litLook): lanes per model unit across it, and their repeat up it. */
const WET_GLSL = '#define WET_LANES 9.0\n#define WET_RUN 1.2\n';
/** How many pieces of ice a body is tall once it cracks (litLook), a goblin or a brute. */
const THAW_PIECES = 4.4;
/** One that is dead and up again (litLook): how far its colours go to grey, and how high in it the green burns, of its height. */
const RISEN_GLSL = `#define RISEN_GREY 0.8\n#define RISEN_AT 0.54\n#define THAW_TALL ${THAW_PIECES.toFixed(1)}\n`;
/** A frozen body's facets (litLook): cells per model unit, each a flat piece of ice catching the light its own way. */
const FROST_GLSL = /* glsl */ `#define FROST_CELLS 7.0
vec3 iceHash(vec3 c) { return fract(sin(vec3(dot(c, vec3(127.1, 311.7, 74.7)), dot(c, vec3(269.5, 183.3, 246.1)), dot(c, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }
/** The ice's cracks at p (in pieces of ice; thaw.ts), with the ice given by k: x how much of a crack it is, y whether its piece of ice is gone. */
vec2 iceCracks(vec3 p, float k) {
  vec3 q = p, c = floor(q), f = q - c, who = vec3(0.0); float d1 = 9.0, d2 = 9.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z)), h = iceHash(c + g), r = g + h - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; who = h; } else if (d < d2) d2 = d;
  }
  float edge = sqrt(d2) - sqrt(d1), wide = 0.06 + 0.05 * k;
  return vec2(smoothstep(wide, wide * 0.5, edge) * smoothstep(0.03, 0.12, k), step(who.x, 0.25 * k * k));
}
`;
/**
 * The 3D view's look (view3d/bodies.ts): the model's own material, lit by the scene, with the seat's colours, the guards'
 * shells and the added elements' stain worked into its albedo, then the status tint and the hit flash on the lit result.
 */
export const litLook: Look = (src, u, fxMode, inlay) => {
  const m = src.clone();
  if (inlay) m.defines = { ...m.defines, ...inlayDefines(inlay) };
  // the Mirror's ward is see-through: blended here instead of FX_FRAG's dither
  const seeThrough = fxMode === 3;
  if (seeThrough) { m.transparent = true; m.depthWrite = false; }
  const fx = FX_FRAG
    .replace('if (bayer4(gl_FragCoord.xy * 0.5) > 0.38 + 0.12 * band) discard;', 'fxAlpha = 0.38 + 0.12 * band;');
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      fxMode: { value: fxMode }, fxTime, ...(inlay ? inlayUniforms(inlay, inlay.guard ? u.guardInlay : u.weaponInlay) : {}),
      flash: u.flash, seatOn: src.userData.fixedPalette ? { value: 0 } : u.seat.on, seatMain: u.seat.main, seatTrim: u.seat.trim, tint: u.tint, wet: u.wet, frozen: u.frozen, thaw: u.thaw, thawCells: { value: u.thawCells }, risen: u.risen,
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFx; varying float vSkin;\n#ifdef INLAY\nvarying vec3 vFxN, vFxEye;\n#endif')
      .replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\nvFx = transformed;\n#ifdef USE_SKINNING\nvSkin = 1.0;\n#else\nvSkin = 0.0;\n#endif\n#ifdef INLAY\nvFxN = normal; vFxEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - transformed;\n#endif');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float flash; uniform float seatOn; uniform vec3 seatMain; uniform vec3 seatTrim; uniform vec3 tint; uniform float wet; uniform float frozen; uniform float thaw; uniform float thawCells; uniform vec2 risen;\nuniform int fxMode; uniform float fxTime; varying vec3 vFx; varying float vSkin;\n#ifdef INLAY\nvarying vec3 vFxN, vFxEye;\n#endif\n' + WET_GLSL + RISEN_GLSL + FROST_GLSL + TONE_GLSL + FX_GLSL + INLAY_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 albedo = toSrgb(diffuseColor.rgb);
        float ratio = 1.0, fxAlpha = 1.0;
        ${SEAT_FRAG}
        ${fx}
        #ifdef INLAY
        inlay(vFx, normalize(vFxN), normalize(vFxEye), albedo, fxTime);
        albedo = mix(albedo, inlStain.rgb, inlStain.a);
        #endif
        // dead and up again: the life gone out of its colours
        albedo = mix(albedo, dot(albedo, vec3(0.3, 0.55, 0.15)) * vec3(0.78, 0.86, 0.8), risen.x * RISEN_GREY);
        // wet: soaked cloth and skin go darker and bluer
        albedo = mix(albedo, albedo * vec3(0.5, 0.6, 0.78), wet);
        // the ice about to break: cracks run through it and pieces of it are gone
        vec2 crack = vec2(0.0);
        if (frozen > 0.0 && thaw > 0.0) crack = iceCracks(vFx * thawCells, thaw);   // (an if, so that whole bodies skip its loop on every graphics driver)
        float ice = frozen * (1.0 - crack.y);
        // frozen: the body in solid ice, a clear cyan (bluer than it is to look: the golden sun warms it), apart from both the snow and the blue wizard
        albedo = mix(albedo, vec3(dot(albedo, vec3(0.3, 0.5, 0.2))) * vec3(0.35, 0.65, 0.95) + vec3(0.06, 0.30, 0.60), ice * 0.95);
        diffuseColor.rgb = pow(albedo, vec3(2.2)) * tint;
        diffuseColor.a *= fxAlpha;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.45, wet * 0.7);
        roughnessFactor = mix(roughnessFactor, 0.12, ice);`)
      .replace('#include <opaque_fragment>', `
        // a shell's light against the scene's; the Ember's flame glows of itself
        float glow = fxMode == 2 ? ${GLOW.toFixed(2)} : 0.0;
        outgoingLight = outgoingLight * ratio + diffuseColor.rgb * glow;
        if (fxMode == 5) {
          float seam = smoothstep(0.14, 0.46, albedo.r - albedo.b) * smoothstep(0.52, 0.78, albedo.r);
          outgoingLight += seam * vec3(2.6, 0.43, 0.025) * (0.72 + 0.4*sin(5.0*fxTime + 9.0*vFx.y));
        }
        #ifdef INLAY
        #if INLAY == 1
        outgoingLight *= inlCode == 0 ? 1.0 : 0.55;   // the glass goes deep, so that what swims in it shows
        #endif
        outgoingLight += inlLight * (1.0 - 0.85 * ice);
        #endif
        if (risen.y > 0.0 && vSkin > 0.5) {
          // what holds it up: the cord's green burning in its chest, not in what it carries (up from the ground in bodies: thawCells is their pieces of ice)
          vec3 q = vFx * thawCells / THAW_TALL - vec3(0.0, RISEN_AT, 0.0); float beat = 0.82 + 0.18 * sin(fxTime * 2.6);
          outgoingLight += risen.y * beat * (vec3(0.04, 0.62, 0.33) * exp(-dot(q, q) * 130.0) + vec3(0.36, 1.0, 0.62) * 1.3 * exp(-dot(q, q) * 420.0));
        }
        if (wet > 0.0) {
          // a glossy sheen at the silhouette, and runnels of water catching the light as they slide down (model space)
          float fr = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 4.0);
          float lu = (vFx.x - vFx.z) * WET_LANES, lane = floor(lu), lh = fract(sin(lane * 12.9898) * 43758.5453);
          float run = fract(vFx.y * WET_RUN + fxTime * (0.35 + 0.4 * lh) + lh * 7.0);
          float streak = smoothstep(0.42, 0.0, abs(fract(lu) - 0.5)) * smoothstep(0.0, 0.08, run) * smoothstep(0.35, 0.1, run) * step(0.45, lh);
          outgoingLight += wet * (vec3(0.25, 0.4, 0.6) * fr * 0.35 + vec3(0.8, 0.95, 1.1) * streak * 0.6);
        }
        if (ice > 0.0) {
          // ice is still: facets in model space, a cool depth inside, a glint where a facet faces the eye, and white frost on its edges and whatever faces up
          vec3 vv = normalize(vViewPosition), cell = floor(vFx * FROST_CELLS);
          float h1 = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453), h2 = fract(h1 * 7.13 + 0.31), h3 = fract(h1 * 3.71 + 0.57);
          vec3 tilt = normalize(normalize(normal) + (vec3(h1, h2, h3) - 0.5) * 1.6);
          float fr = pow(1.0 - clamp(dot(normalize(normal), vv), 0.0, 1.0), 2.5);
          float glint = pow(max(0.0, dot(tilt, vv)), 18.0) * step(0.55, h2);
          outgoingLight = mix(outgoingLight, outgoingLight * vec3(0.5, 0.85, 1.0) + vec3(0.02, 0.19, 0.55) * (0.5 + 0.7 * h1), ice * 0.7)
            + ice * (vec3(0.9, 1.15, 1.35) * glint * 0.6);
          float top = dot(normalize(normal), normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
          outgoingLight = mix(outgoingLight, vec3(0.78, 0.98, 1.25), ice * 0.75 * max(smoothstep(0.35, 0.75, fr), smoothstep(0.84, 1.0, top + 0.35 * (h3 - 0.5))));
          outgoingLight = mix(outgoingLight, outgoingLight * vec3(0.16, 0.38, 0.62), crack.x * 0.9);
        }
        #include <opaque_fragment>
        // the hit flash as a rim of light round the silhouette and a light wash inside, not a solid white body (on a big
        // model a whole-body flash reads as a white cloud that hides the spells)
        float rimK = smoothstep(0.35, 0.85, 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(${FLASH_WHITE.toFixed(1)}), flash * (0.08 + 0.62 * rimK));`);
  };
  moodLit(m, false, true);   // the night's baked lamps (world/mood.ts)
  return m;
};

export interface Model { scene: THREE.Object3D; clips: Map<string, THREE.AnimationClip>; meta: ModelMeta }
/** The tracks a walking body's legs drive: the hips (the body's sway and travel) and both legs (Meshy's bone names). */
const RIDER = /^Rider/;
const LOWER = /^(Hips|(Left|Right)(UpLeg|Leg|Foot|ToeBase))\./;
export interface Seat { on: { value: number }; main: { value: THREE.Vector3 }; trim: { value: THREE.Vector3 } }
interface Soft { node: THREE.Object3D; axis: THREE.Object3D; k: number; rest: THREE.Quaternion; restPos: THREE.Vector3; firm: string[] }
/** A held prop that falls when its holder dies: its carrier, the carrier's own local matrix, and its shape (carrier space). */
interface Drop { node: THREE.Object3D; rest: THREE.Matrix4; /** Where the clips last had it: the mixer writes only what has changed since, so a pose starts from there. */ at: THREE.Vector3; turned: THREE.Quaternion; box: THREE.Box3; slide: boolean;
  /** Where a guard shed in a fall lies (the body's frame), until it is lifted back (liftGuard). */ lay?: THREE.Matrix4 }
/**
 * A prop by name: its carrier, and in the carrier's frame its far end along its main axis (a soft prop's: the weapon's
 * tip, where its particles run to) and the middle of its shape (a guard's).
 */
interface Carrier { name: string; node: THREE.Object3D; held: boolean; left: boolean; tip: THREE.Vector3 | null; mid: THREE.Vector3; axes: THREE.Vector3[]; face?: THREE.Object3D }
/** A shape's three half-extents along its box's axes, longest first: a guard's face is the first two, its normal the last. */
function halfAxes(box: THREE.Box3): THREE.Vector3[] {
  const s = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  return [new THREE.Vector3(s.x, 0, 0), new THREE.Vector3(0, s.y, 0), new THREE.Vector3(0, 0, s.z)].sort((a, b) => b.length() - a.length());
}
/** A posable copy of a model. */
export interface Inst {
  /** The status tint multiplied into every material (BodyUniforms.tint), white for none. */
  tint: { value: THREE.Color };
  /** How wet the body is, 0..1 (BodyUniforms.wet). */
  wet: { value: number };
  /** How frozen the body is, 0..1 (BodyUniforms.frozen). */
  frozen: { value: number };
  /** How far the ice on it has given, 0..1 (BodyUniforms.thaw). */
  thaw: { value: number };
  /** How grey and how green it is, dead and up again (BodyUniforms.risen). */
  risen: { value: THREE.Vector2 };
  seat: Seat; soft: Soft[]; drops: Drop[]; carriers: Carrier[]; bowOf: THREE.Object3D | null; hands: [THREE.Object3D, THREE.Object3D] | null;
  /** Their face and head, for talking and blinking (face-look.ts); none for the wizard, whose hat hides it. */
  talker?: Talker;
  root: THREE.Group; shift: THREE.Group; turn: THREE.Group; body: THREE.Object3D; mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>; hips: THREE.Object3D | null; rest: THREE.Vector3; flash: { value: number };
  /** The upper arms (left, right), for the body's frame from its shoulders (placeGuard). */
  arms: [THREE.Object3D, THREE.Object3D] | null;
  /** The guard arm's bones (shoulder to hand) and the standing pose they are held toward while a guard is carried (pinGuardArm). */
  pin: { bones: THREE.Object3D[]; stand: THREE.Quaternion[] };
  /** A goblin's own shield, strapped to his forearm: how it lies there, and whether raiseShield has it off that now. */
  shield: { c: Carrier; at: THREE.Vector3; q: THREE.Quaternion; size: THREE.Vector3; up: boolean } | null;
  core?: THREE.Mesh;
  socket?: THREE.Object3D;
  bow: { tips: THREE.Object3D[]; nock: THREE.Object3D; grip: THREE.Object3D; hand: THREE.Object3D; fore: THREE.Object3D; parts: THREE.Mesh[] } | null;
  /** What blendPose eases: the skeleton's bones, then (from `nBones`) the soft props' carriers. Same order in every copy of a model. */
  blendNodes: THREE.Object3D[]; nBones: number;
  /**
   * The bones as the clips last left them, before any pinning or blending: put back before each pose, because three's
   * mixer only writes a value that changed, so a paused or standing clip would otherwise keep the last pose's offsets.
   */
  rawQ: Float32Array; rawP: Float32Array;
  /** The elements added to the weapon and the guard (LivePose), shared by the parts that bear them. */
  weaponInlay: { value: number }; guardInlay: { value: number };
  /** Those parts. */
  bearers: { mesh: THREE.Mesh; spec: InlaySpec }[];
}
/**
 * The hurt from the infirmary fight at the battery with the guard's sword and his slash: Meshy gives every person the
 * same bones, so his clip's turns fit them. why: code/2026-12-22-sergeant-at-the-gate
 */
const LENT: Record<string, { from: string; clip: string; prop: string }> = Object.fromEntries(['wounded', 'wounded2'].map((s) => [s, { from: 'guard', clip: 'attack0', prop: 'shortsword' }]));
/** The name of the sword they are lent. */
export const SWORD = 'shortsword';

/** Gives `m` what LENT says: the lender's clip without his own proportions, its place among the attacks, and his weapon in the same hand. */
function lend(m: Model, by: Model, clip: string, prop: string): void {
  const src = by.clips.get(clip), attack = by.meta.attacks.find((a) => a.clip === clip), held = by.meta.props?.find((p) => p.name === prop);
  const thing = held && node(by.scene, held.node), hand = held && node(m.scene, held.bone);
  if (!src || !attack || !held || !thing || !hand) return;
  addClip(m.clips, new THREE.AnimationClip(clip, src.duration, src.tracks.filter((t) => t.name.endsWith('.quaternion') && !LOWER.test(t.name))));
  hand.add(thing.clone());
  m.meta = { ...m.meta, clips: { ...m.meta.clips, [clip]: by.meta.clips[clip] }, attacks: [attack], props: [...(m.meta.props ?? []), held] };
  META.set(m.meta.slug, m.meta); // live-pose.ts picks the moves from it
}
/** Adds a clip and its halves, so a move can play over walking legs (LivePose.legs): '<clip>:upper' is everything above the hips, '<clip>:lower' the hips and legs; and '<clip>:alone' the body without the one who rides on it. */
function addClip(clips: Map<string, THREE.AnimationClip>, a: THREE.AnimationClip): void {
  clips.set(a.name, a);
  if (a.tracks.some((t) => RIDER.test(t.name))) clips.set(a.name + ':alone', new THREE.AnimationClip(a.name + ':alone', a.duration, a.tracks.filter((t) => !RIDER.test(t.name))));
  clips.set(a.name + ':upper', new THREE.AnimationClip(a.name + ':upper', a.duration, a.tracks.filter((t) => !LOWER.test(t.name))));
  clips.set(a.name + ':lower', new THREE.AnimationClip(a.name + ':lower', a.duration, a.tracks.filter((t) => LOWER.test(t.name))));
}
const models = new Map<string, Model | 'loading' | 'failed'>();
const loader = modelLoader();
const loads = new Map<string, Promise<void>>();

/** A model if it has loaded; otherwise null, and its load is started (or it failed or has no files). */
export function model(slug: string): Model | null {
  const m = models.get(slug);
  if (m && m !== 'loading' && m !== 'failed') return m;
  if (!m && slug.includes('~')) return lookOf(slug);
  if (!m) {
    const url = URLS.get(slug), meta = META.get(slug);
    if (!url || !meta) { models.set(slug, 'failed'); return null; }
    models.set(slug, 'loading');
    loads.set(slug, Promise.all([loader.loadAsync(url), slug === 'wizard' ? loader.loadAsync(armsUrl).catch(e => {
      console.warn('Using embedded wizard props', e);
      return null;
    }) : null, LENT[slug] ? modelReady(LENT[slug].from) : null]).then(([g, arms, lender]) => {
      if (arms) installArms(g.scene, arms.scene);
      const clips = new Map<string, THREE.AnimationClip>();
      for (const a of g.animations) addClip(clips, a);
      const m: Model = { scene: g.scene, clips, meta };
      if (lender) lend(m, lender, LENT[slug].clip, LENT[slug].prop);
      models.set(slug, m); faceReady(slug);
      for (const look of Object.keys(meta.looks ?? {})) model(`${slug}~${look}`);   // before anybody wearing one is in view
    }).catch((e) => { console.warn('live3d: could not load', slug, e); models.set(slug, 'failed'); }));
  }
  return null;
}

/** One of a body's people, once the body has loaded: its scene with their texture, shapes and build; the shapes' geometry and the clips are shared. */
function lookOf(slug: string): Model | null {
  const name = bodyOf(slug), body = model(name), look = META.get(name)?.looks?.[slug.slice(name.length + 1)], url = LOOK_URLS.get(slug);
  if (!look || !url) return body;   // (nobody of that name: the body as it is)
  if (!body) return null;
  models.set(slug, 'loading');
  loads.set(slug, new THREE.TextureLoader().loadAsync(url).then((map) => {
    map.flipY = false; map.colorSpace = THREE.SRGBColorSpace;   // as the glTF loader has a model's own
    const scene = SkeletonUtils.clone(body.scene);
    scene.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
      mat.map = map; mesh.material = mat;
      for (const s of look.shapes) mesh.morphTargetInfluences![mesh.morphTargetDictionary![s]] = 1;
    });
    scene.scale.set(look.build[0], look.build[1], look.build[0]);
    models.set(slug, { ...body, scene }); faceReady(slug);
  }).catch((e) => { console.warn('live3d: could not load', slug, e); models.set(slug, body); }));
  return null;
}

/** model(), waited for: resolves once the model has loaded, or with null if it can't. */
export async function modelReady(slug: string): Promise<Model | null> {
  if (slug.includes('~')) await modelReady(bodyOf(slug));
  model(slug);
  await loads.get(slug);
  return model(slug);
}

/** Let a model that failed to load be asked for again. */
export function forgetFailed(slug: string): void { if (models.get(slug) === 'failed') { models.delete(slug); loads.delete(slug); } }

/** A node by its Blender name: the glTF loader turns spaces into underscores and drops a few characters. */
const node = (o: THREE.Object3D, name: string) => o.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
const hexVec = (h: string) => new THREE.Vector3(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

/** How many copies there have been: each blinks in its own time. */
let people = 0;
/** A posable copy of a model, dressed by `look` (the 3D view's litLook, or the model's own). `face`: whose face's shader it wears, by default its own. */
export function instance(slug: string, m: Model, look: Look, faceOf = slug): Inst {
  const flash = { value: 0 }, tint = { value: new THREE.Color(1, 1, 1) };
  const original = look === 'original';
  const seat: Seat = { on: { value: 0 }, main: { value: new THREE.Vector3() }, trim: { value: new THREE.Vector3() } };
  const body = SkeletonUtils.clone(m.scene);
  const weaponInlay = { value: 0 }, guardInlay = { value: 0 };
  const wet = { value: 0 }, frozen = { value: 0 }, thaw = { value: 0 }, risen = { value: new THREE.Vector2() };
  const u: BodyUniforms = { flash, seat, weaponInlay, guardInlay, tint, wet, frozen, thaw, thawCells: THAW_PIECES / (m.meta.height ?? 1.98), risen };
  const bearers: Inst['bearers'] = [];
  const PER_GUARD = new Set(['uHit', 'uOpen', 'uSize', 'uCoat', 'uCrest', 'uCut']);
  const dress = (src: SourceMat, fx = 0, inlay?: InlaySpec): THREE.Material => (look === 'original' ? src.clone() : look(src, u, fx, inlay));
  const face = original ? undefined : faceFor(faceOf), who = people++;
  body.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const src = mesh.material as THREE.MeshStandardMaterial;
    const spec = inlaySpec(partName(o).split('|').map((n) => n.replace(/_/g, ' ')));
    if (spec && mesh.name !== 'prism_side') bearers.push({ mesh, spec });   // (Prism's sides share its faces' geometry: once is enough)
    // the guards' own effect materials (guard-glass.ts, guard-water.ts) keep their look, and their copy keeps the shared clock
    // why: code/2026-12-15-guard-effect-materials
    if (src.userData?.guardGlass) {
      // clone() copies every uniform; only the per-guard ones stay copies, the rest (clock, F2 Tune's glass and coat knobs) stay shared
      const shared = (src as unknown as THREE.ShaderMaterial).uniforms, own = (src as unknown as THREE.ShaderMaterial).clone();
      for (const k of Object.keys(shared)) if (!PER_GUARD.has(k)) own.uniforms[k] = shared[k];
      if (own.uniforms.inlCode) own.uniforms.inlCode = guardInlay;
      mesh.material = own;
    } else { mesh.material = dress(src, fxModeOf(src.name ?? ''), spec); if (face && (mesh as THREE.SkinnedMesh).isSkinnedMesh) wearFace(mesh.material, face); }
    mesh.frustumCulled = false;
    if (!original && partIs(o, HIDDEN)) mesh.visible = false;
  });
  const turn = new THREE.Group(); turn.add(body);
  const shift = new THREE.Group(); shift.add(turn);
  const root = new THREE.Group(); root.add(shift);   // (its scale is the renderer's)
  root.updateMatrixWorld(true);
  const hips = body.getObjectByName('Hips') ?? null;
  const rest = hips ? root.worldToLocal(hips.getWorldPosition(new THREE.Vector3())) : new THREE.Vector3();
  const mixer = new THREE.AnimationMixer(body);
  const actions = new Map([...m.clips].map(([k, c]) => [k, mixer.clipAction(c)]));
  let bow: Inst['bow'] = null;
  const tipA = node(body, 'bow tip+'), tipB = node(body, 'bow tip-'), nock = node(body, 'bow nock'), grip = node(body, 'bow grip point');
  const hand = node(body, 'RightHand'), fore = node(body, 'RightForeArm');
  if (tipA && tipB && nock && grip && hand && fore) {
    const strMat = dress(new THREE.MeshLambertMaterial({ color: slug === 'wizard' ? new THREE.Color(0.75, 0.95, 1) : new THREE.Color(0.85, 0.78, 0.55) }));   // the wizard's bow is ice
    const woodMat = dress(new THREE.MeshLambertMaterial({ color: new THREE.Color(0.45, 0.24, 0.1) }));
    const ironMat = dress(new THREE.MeshLambertMaterial({ color: new THREE.Color(0.32, 0.32, 0.34) }));
    const rod = (r: number, mat: THREE.Material) => { const g = new THREE.CylinderGeometry(r, r, 1, 5); g.translate(0, 0.5, 0); const x = new THREE.Mesh(g, mat); x.frustumCulled = false; return x; };
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.17, 4), ironMat);
    bow = { tips: [tipA, tipB], nock, grip, hand, fore, parts: [rod(0.014, strMat), rod(0.014, strMat), rod(0.02, woodMat), head] };
  }
  const soft: Soft[] = [];
  for (const sp of m.meta.soft ?? []) {
    const n = node(body, sp.node), ax = node(body, sp.axis);
    if (n && ax) soft.push({ node: n, axis: ax, k: sp.k, rest: n.quaternion.clone(), restPos: n.position.clone(), firm: sp.firm ?? [] });
  }
  const drops: Drop[] = [], carriers: Carrier[] = [];
  body.updateMatrixWorld(true);
  for (const pr of m.meta.props ?? []) {
    const n = node(body, pr.node);
    if (!n) continue;
    // Keep the kite near the slab's shoulder height. Include the scale in the rest transform used by pose and drops.
    if (pr.name === 'spike') { n.scale.multiplyScalar(0.82); n.updateMatrixWorld(true); }
    // its shape in the carrier's frame, for laying it down on the ground
    const inv = n.matrixWorld.clone().invert(), box = new THREE.Box3();
    n.traverse((o) => {
      const g = (o as THREE.Mesh).geometry;
      if (!(o as THREE.Mesh).isMesh || !g) return;
      if (!g.boundingBox) g.computeBoundingBox();
      box.union(g.boundingBox!.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)));
    });
    if (box.isEmpty()) continue;
    if (pr.drop || !/Hand$/.test(pr.bone)) drops.push({ node: n, rest: n.matrix.clone(), at: n.position.clone(), turned: n.quaternion.clone(), box, slide: !/Hand$/.test(pr.bone) });   // a guard lets go in the death as a weapon does
    // the far end along a soft prop's axis (its marker is a child of the carrier, along the axis)
    const sp = m.meta.soft?.find((x) => x.node === pr.node), ax = sp ? node(body, sp.axis) : undefined;
    let tip: THREE.Vector3 | null = null;
    if (ax) {
      const d = ax.position.clone().normalize();
      let far = 0;
      for (let c = 0; c < 8; c++) far = Math.max(far, v1.set(c & 1 ? box.max.x : box.min.x, c & 2 ? box.max.y : box.min.y, c & 4 ? box.max.z : box.min.z).dot(d));
      tip = d.multiplyScalar(far);
    }
    carriers.push({ name: pr.name ?? pr.node.replace(/ carrier$/, ''), node: n, held: /Hand$/.test(pr.bone), left: /^Left/.test(pr.bone), tip, mid: box.getCenter(new THREE.Vector3()), axes: halfAxes(box), face: m.meta.faces?.[pr.node] ? node(body, m.meta.faces[pr.node]) : undefined });
  }
  // a bow's string is drawn only while its carrier shows (the wizard's ice bow waits hidden)
  let bowOf: THREE.Object3D | null = null;
  for (let o = tipA?.parent ?? null; o && !bowOf; o = o.parent) if (carriers.some((c) => c.node === o)) bowOf = o;
  const lh = body.getObjectByName('LeftHand'), rh = body.getObjectByName('RightHand');
  const hands: Inst['hands'] = lh && rh ? [lh, rh] : null;
  const la = body.getObjectByName('LeftArm'), ra = body.getObjectByName('RightArm');
  const arms: Inst['arms'] = la && ra ? [la, ra] : null;
  // the guard arm's standing pose: the walk's first frame (what a body standing still holds), read once
  const pin: Inst['pin'] = { bones: ['LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand'].map((n) => body.getObjectByName(n)).filter((o): o is THREE.Object3D => !!o), stand: [] };
  const walkAction = actions.get('walk');
  if (walkAction && m.meta.props?.some((pr) => /^Left/.test(pr.bone) && !/Hand$/.test(pr.bone))) {
    walkAction.reset().play(); walkAction.time = 0; mixer.update(0);
    pin.stand = pin.bones.map((b) => b.quaternion.clone());
    walkAction.stop();
  }
  const strapped = carriers.find((c) => c.name === 'shield' && !c.held), shield: Inst['shield'] = strapped ? { c: strapped, at: strapped.node.position.clone(), q: strapped.node.quaternion.clone(), size: strapped.node.scale.clone(), up: false } : null;
  const bones: THREE.Object3D[] = [];
  body.traverse((o) => { if ((o as THREE.Bone).isBone) bones.push(o); });
  const rawQ = new Float32Array(bones.length * 4), rawP = new Float32Array(bones.length * 3);
  bones.forEach((o, j) => { o.quaternion.toArray(rawQ, j * 4); o.position.toArray(rawP, j * 3); });
  const core = slug === 'wizard' ? node(body, 'focus_orb') as THREE.Mesh | undefined : undefined;
  const socket = node(body, 'lash_socket');
  const talker = original || slug === 'wizard' ? undefined : { who, root, head: body.getObjectByName('Head'), face };
  return { talker, core, socket, tint, wet, frozen, thaw, risen, seat, soft, drops, carriers, bowOf, hands, arms, pin, shield, root, shift, turn, body, mixer, actions, hips, rest, flash, bow, weaponInlay, guardInlay, bearers, blendNodes: [...bones, ...soft.map((s) => s.node)], nBones: bones.length, rawQ, rawP };
}

// ---- blended transitions (inertialization) ---------------------------------------------------------------------------------------
/**
 * Each body's blending memory (by slug and seat, as `tips`): the pose last shown (local rotations, and the hips' position),
 * and the offset still being closed between it and the pose its clips ask for, with that offset's rate of change.
 * When a transition starts (the move changes, or its clip jumps), the offset becomes "what was shown minus what's asked
 * for"; every draw it decays toward zero as a critically damped spring (Holden, "Spring-It-On"), so a jab into a jab,
 * a cast or the standing pose eases from wherever the body was, and an interrupted ease simply starts from the screen.
 * Why: docs/explorations/2026-11-20-weapon-motion-flow.md.
 */
interface Blend { now: number; /** How far up the guard is and how square to the facing (LivePose.guardUp, guardSquare), eased. */ up: number; square: number; still: boolean | undefined; move: string; legs: string | undefined; w2: number; t: number; hl: number; shown: Float32Array; off: Float32Array; vel: Float32Array; hip: Float32Array; hipV: Float32Array; hipShown: Float32Array }
const blends = new Map<string, Blend>();
const bq = new THREE.Quaternion(), bq2 = new THREE.Quaternion();
/** Clip time moving faster than this many times real time counts as a jump (a cut), not playback. */
const JUMP_RATE = 6;
/** The gap at a transition (shown x inverse target) as a scaled angle-axis vector, into `out` at `j`. */
function logQ(q: THREE.Quaternion, out: Float32Array, j: number): void {
  if (q.w < 0) { q.x = -q.x; q.y = -q.y; q.z = -q.z; q.w = -q.w; }
  const s = Math.hypot(q.x, q.y, q.z), a = 2 * Math.atan2(s, q.w), k = s > 1e-8 ? a / s : 2;
  out[j] = q.x * k; out[j + 1] = q.y * k; out[j + 2] = q.z * k;
}
function expQ(x: number, y: number, z: number, out: THREE.Quaternion): THREE.Quaternion {
  const a = Math.hypot(x, y, z), h = a / 2, k = a > 1e-8 ? Math.sin(h) / a : 0.5;
  return out.set(x * k, y * k, z * k, Math.cos(h));
}
/**
 * Applies the body's blend to its nodes [lo, hi) after the clips posed them (pass 0: the bones, before the hips are placed;
 * pass 1: the soft props, after softProps aims them). Pass 0 also advances the springs and notices a transition.
 */
/** A death (or a wizard out of health): the props drop and nothing blends. A knockdown plays the same clip but gets up again. */
const dying = (p: LivePose): boolean => p.drop !== undefined || (p.move === 'death' && p.knock === undefined);
/** A second clip whose weight changes faster than this (a second) isn't eased: the quickest ease, a wizard's cast in 0.1 s, reaches 15. */
const W2_JUMP = 18;
/** s a guard takes up to its raised place and down from it, and from before the leaning shoulders to square before the feet. */
const GUARD_EASE = 0.1;
function blendPose(inst: Inst, key: string | undefined, p: LivePose, pass: 0 | 1, looping: boolean): void {
  const N = inst.blendNodes.length, lo = pass ? inst.nBones : 0, hi = pass ? N : inst.nBones;
  if (!key || p.hl === undefined || dying(p)) { if (key && pass === 0) blends.delete(key); return; }
  let b = blends.get(key);
  const now = p.now ?? liveNow();
  if (pass === 0) {
    if (!b || b.shown.length !== N * 4 || now < b.now || now - b.now > 1) {   // first sight, a new model, or the clock jumped: no blend
      b = { now, up: p.guardUp ?? 0, square: p.guardSquare ?? 0, still: p.still, legs: p.legs, w2: p.w2 ?? 0, move: p.move, t: p.t, hl: p.hl, shown: new Float32Array(N * 4), off: new Float32Array(N * 3), vel: new Float32Array(N * 3), hip: new Float32Array(3), hipV: new Float32Array(3), hipShown: new Float32Array(3) };
      blends.set(key, b);
      b.shown[0] = NaN;   // nothing shown yet
    }
    const dt = now - b.now, toward = (x: number, to: number): number => x + Math.max(-dt / GUARD_EASE, Math.min(dt / GUARD_EASE, to - x));
    b.up = toward(b.up, p.guardUp ?? 0); b.square = toward(b.square, p.guardSquare ?? 0);
    // (the same move, but its legs taken over by a walk or let go of it, or the second clip in at once: as much a jump as another move; a clip played backward is none: a sword's second cut is its first one turned round)
    const cut = p.move !== b.move || p.legs !== b.legs || Math.abs((p.w2 ?? 0) - b.w2) > Math.max(0.2, W2_JUMP * dt) || (p.still !== undefined && b.still !== undefined && p.still !== b.still) || (!looping && Math.abs(p.t - b.t) > JUMP_RATE * dt + 0.02);
    if (cut && b.shown[0] === b.shown[0]) {
      // the new gap: what was shown, against what the clips ask for now; the gap's motion carries on (vel kept)
      for (let j = 0; j < N; j++) {
        const n = inst.blendNodes[j];
        bq.set(b.shown[j * 4], b.shown[j * 4 + 1], b.shown[j * 4 + 2], b.shown[j * 4 + 3]);
        if (j < inst.nBones) logQ(bq.multiply(bq2.copy(n.quaternion).invert()), b.off, j * 3);
        else b.off[j * 3] = NaN;   // a soft prop's gap is taken in pass 1, once softProps has aimed it
      }
      if (inst.hips) for (let a = 0; a < 3; a++) b.hip[a] = b.hipShown[a] - inst.hips.position.getComponent(a);
      b.hl = p.hl;
    }
    b.move = p.move; b.still = p.still; b.legs = p.legs; b.w2 = p.w2 ?? 0; b.t = p.t; b.now = now;
    // the springs: x' = v, critically damped to 0 with half-life hl
    const y = (2 * Math.LN2) / Math.max(1e-3, b.hl), e = Math.exp(-y * dt);
    const step = (x: Float32Array, v: Float32Array, j: number) => {
      if (x[j] !== x[j]) return;
      const j1 = v[j] + x[j] * y;
      x[j] = e * (x[j] + j1 * dt); v[j] = e * (v[j] - j1 * y * dt);
    };
    for (let j = 0; j < N * 3; j++) step(b.off, b.vel, j);
    for (let a = 0; a < 3; a++) step(b.hip, b.hipV, a);
    if (inst.hips) { inst.hips.position.x += b.hip[0]; inst.hips.position.y += b.hip[1]; inst.hips.position.z += b.hip[2]; inst.hips.position.toArray(b.hipShown); }
  }
  if (!b) return;
  for (let j = lo; j < hi; j++) {
    const n = inst.blendNodes[j];
    if (pass === 1 && b.off[j * 3] !== b.off[j * 3]) {   // a soft prop's gap at a transition (pass 0 marked it)
      if (b.shown[0] === b.shown[0]) { bq.set(b.shown[j * 4], b.shown[j * 4 + 1], b.shown[j * 4 + 2], b.shown[j * 4 + 3]); logQ(bq.multiply(bq2.copy(n.quaternion).invert()), b.off, j * 3); }
      else b.off[j * 3] = b.off[j * 3 + 1] = b.off[j * 3 + 2] = 0;
    }
    n.quaternion.premultiply(expQ(b.off[j * 3], b.off[j * 3 + 1], b.off[j * 3 + 2], bq));
    n.quaternion.toArray(b.shown, j * 4);
  }
}

const ease = (t: number) => t * t * (3 - 2 * t);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
function rodBetween(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3): void {
  const d = v3.subVectors(b, a), len = d.length();
  mesh.position.copy(a);
  mesh.quaternion.setFromUnitVectors(up, d.divideScalar(len || 1));
  mesh.scale.set(1, len, 1);
  mesh.updateMatrixWorld(true);
}

const GLANCE = [['Spine02', 0.3], ['neck', 0.3], ['Head', 0.4]] as const;
/** Turns `bone` by `q`, a turn in the world's frame. */
function turnBone(bone: THREE.Object3D, q: THREE.Quaternion): void {
  const up = bone.parent!.getWorldQuaternion(bq);
  bone.quaternion.premultiply(up.clone().invert().multiply(q).multiply(up));
}
/** Leans the back forward, bone by bone, and the head back up by most of it (LivePose.stoop). */
function stoop(inst: Inst, by: number): void {
  inst.body.updateWorldMatrix(true, true);
  const side = new THREE.Vector3(1, 0, 0).transformDirection(inst.body.matrixWorld);   // (Meshy's bodies face +z)
  for (const [name, share] of STOOP) {
    const bone = inst.root.getObjectByName(name);
    if (!bone?.parent) continue;
    bone.parent.updateWorldMatrix(true, false);
    turnBone(bone, bq2.setFromAxisAngle(side, by * share));
  }
}
/** Holds the arms out ahead (LivePose.reach): each upper arm most of the way, the forearm all of it. */
function reach(inst: Inst, left: number, right: number, up: number, wide = 0.6): void {
  inst.body.updateWorldMatrix(true, true);
  const at = (o: THREE.Object3D): THREE.Vector3 => o.getWorldPosition(new THREE.Vector3());
  for (const [side, k, out] of [['Left', left, wide], ['Right', right, -wide]] as const) {
    if (!k) continue;
    const joints = ['Arm', 'ForeArm', 'Hand'].map((n) => inst.root.getObjectByName(side + n));
    if (!joints[0] || !joints[1] || !joints[2]) continue;
    for (const n of [0, 1]) {
      const e = up * (n ? 1 : 0.6), to = new THREE.Vector3(n ? out * 0.5 : out, Math.sin(e), Math.cos(e)).transformDirection(inst.body.matrixWorld);
      joints[n]!.updateWorldMatrix(true, true);
      const q = new THREE.Quaternion().setFromUnitVectors(at(joints[n + 1]!).sub(at(joints[n]!)).normalize(), to);
      turnBone(joints[n]!, new THREE.Quaternion().slerp(q, k));
    }
  }
}
/** u from a wrist to the middle of its palm. */
const PALM = 0.09;
/** Puts the palms where LivePose.hold has them: the elbow bends down, and out from the other shoulder. */
function hold(inst: Inst, by: NonNullable<LivePose['hold']>): void {
  inst.body.updateWorldMatrix(true, true);
  const at = (o: THREE.Object3D): THREE.Vector3 => o.getWorldPosition(new THREE.Vector3()), size = inst.body.getWorldScale(new THREE.Vector3()).y;
  const shoulders = ['Left', 'Right'].map((s) => inst.root.getObjectByName(s + 'Arm'));
  if (!shoulders[0] || !shoulders[1]) return;
  const out = at(shoulders[0]).sub(at(shoulders[1])).setY(0).normalize();
  for (const [side, to, way] of [['Left', by.left, 1], ['Right', by.right, -1]] as const) {
    const joints = ['Arm', 'ForeArm', 'Hand'].map((n) => inst.root.getObjectByName(side + n));
    if (!to || !joints[0] || !joints[1] || !joints[2]) continue;
    const [arm, fore, hand] = joints as THREE.Object3D[], s = at(arm), a = s.distanceTo(at(fore)), b = at(fore).distanceTo(at(hand)) + PALM * size;
    const goal = new THREE.Vector3(-to[2], to[1], to[0]).applyMatrix4(inst.body.matrixWorld);
    if (by.k !== undefined && by.k < 1) goal.lerp(at(hand).addScaledVector(at(hand).sub(at(fore)).normalize(), PALM * size), 1 - by.k);
    const line = goal.clone().sub(s), d = Math.min(line.length(), (a + b) * 0.995);
    line.normalize();
    const bend = new THREE.Vector3(0, -1, 0).addScaledVector(out, way * 0.6); bend.addScaledVector(line, -bend.dot(line)).normalize();
    const along = (a * a - b * b + d * d) / (2 * d || 1), off = Math.sqrt(Math.max(0, a * a - along * along)), elbow = s.clone().addScaledVector(line, along).addScaledVector(bend, off);
    turnBone(arm, new THREE.Quaternion().setFromUnitVectors(at(fore).sub(s).normalize(), elbow.clone().sub(s).normalize()));
    fore.updateWorldMatrix(true, true);
    const e = at(fore);
    turnBone(fore, new THREE.Quaternion().setFromUnitVectors(at(hand).sub(e).normalize(), s.clone().addScaledVector(line, d).sub(e).normalize()));
  }
}
/** A goblin's shield held up: where its middle and the hand behind it are (as LivePose.hold), and how far its face tips up toward the game's high camera (radians). */
const SHIELD_UP = { hand: [0.42, 1.0, -0.12], mid: [0.62, 0.98, -0.1], tip: 0.35 } as const;
/** Keeps the spear beside a raised shield under its rim, by w: a walk swings the point up through it. The hand turns down until the spear is level. */
function lowerSpear(inst: Inst, w: number): void {
  const c = inst.carriers.find((k) => k.held && !k.left && k.node.visible), hand = c?.node.parent;
  if (!c || !hand?.parent) return;
  c.node.updateWorldMatrix(true, false);
  const ahead = new THREE.Vector3(0, 0, 1).transformDirection(inst.body.matrixWorld), to = c.axes[0].clone().transformDirection(c.node.matrixWorld);
  if (to.dot(ahead) < 0) to.negate();
  if (to.y <= 0) return;
  turnBone(hand, new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(to, to.clone().setY(0).normalize()), w));
  hand.updateMatrixWorld(true);
}
/** Turns a strapped shield's face to the front and sets it before the chest, by w: strapped to a forearm it would show its edge. */
function raiseShield(inst: Inst, sh: NonNullable<Inst['shield']>, w: number): void {
  const n = sh.c.node;
  if (!sh.up && w <= 0) return;
  n.position.copy(sh.at); n.quaternion.copy(sh.q); sh.up = w > 0;
  n.updateWorldMatrix(true, false);
  if (w <= 0) return;
  const mid = n.localToWorld(sh.c.mid.clone()), thin = sh.c.axes.reduce((a, b) => (b.lengthSq() < a.lengthSq() ? b : a));
  const face = thin.clone().transformDirection(n.matrixWorld), own = n.parent!.getWorldPosition(new THREE.Vector3());
  if (face.dot(mid.clone().sub(own)) < 0) face.negate();
  const to = new THREE.Vector3(0, Math.sin(SHIELD_UP.tip), Math.cos(SHIELD_UP.tip)).transformDirection(inst.body.matrixWorld);
  const [ahead, up, right] = SHIELD_UP.mid, goal = new THREE.Vector3(-right, up, ahead).applyMatrix4(inst.body.matrixWorld);
  const turn = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(face, to), w), at = n.getWorldPosition(new THREE.Vector3()).sub(mid).applyQuaternion(turn).add(mid.lerp(goal, w));
  turnBone(n, turn);
  n.position.copy(n.parent!.worldToLocal(at));
  n.updateMatrixWorld(true);
}
/** Swings the cloak's two sides out behind (LivePose.cloak). */
function cloak(inst: Inst, by: number): void {
  inst.body.updateWorldMatrix(true, true);
  const side = new THREE.Vector3(1, 0, 0).transformDirection(inst.body.matrixWorld);
  for (const n of ['LeftCloak1', 'RightCloak1']) { const bone = inst.root.getObjectByName(n); if (bone?.parent) turnBone(bone, new THREE.Quaternion().setFromAxisAngle(side, by)); }
}
/** Sits it down (LivePose.seated): each thigh forward, each shin back down. */
function seat(inst: Inst, k: number): void {
  inst.body.updateWorldMatrix(true, true);
  const at = (o: THREE.Object3D): THREE.Vector3 => o.getWorldPosition(new THREE.Vector3());
  for (const [side, out] of [['Left', 0.22], ['Right', -0.22]] as const) {
    const joints = ['UpLeg', 'Leg', 'Foot'].map((n) => inst.root.getObjectByName(side + n));
    if (!joints[0] || !joints[1] || !joints[2]) continue;
    for (const n of [0, 1]) {
      const to = new THREE.Vector3(n ? 0 : out, n ? -1 : -0.12, n ? 0.25 : 1).normalize().transformDirection(inst.body.matrixWorld);
      joints[n]!.updateWorldMatrix(true, true);
      const q = new THREE.Quaternion().setFromUnitVectors(at(joints[n + 1]!).sub(at(joints[n]!)).normalize(), to);
      turnBone(joints[n]!, new THREE.Quaternion().slerp(q, k));
    }
  }
}
/** Turns the ears down and back (LivePose.ears). */
function ears(inst: Inst, hang: number, back: number): void {
  inst.body.updateWorldMatrix(true, true);
  const ahead = new THREE.Vector3(0, 0, 1).transformDirection(inst.body.matrixWorld), above = new THREE.Vector3(0, 1, 0).transformDirection(inst.body.matrixWorld);
  for (const [name, side] of [['LeftEar', 1], ['RightEar', -1]] as const) {   // (the left one points along +x)
    const bone = inst.root.getObjectByName(name);
    if (!bone?.parent) return;
    turnBone(bone, new THREE.Quaternion().setFromAxisAngle(ahead, -side * hang).premultiply(bq2.setFromAxisAngle(above, side * back)));
  }
}
const STOOP = [['Spine02', 0.4], ['Spine01', 0.35], ['Spine', 0.25], ['Head', -0.85]] as const;
/** Turns the hips about the vertical, and the spine on them back as far. */
function sidle(inst: Inst, by: number): void {
  const spine = inst.hips?.children.find((o) => /^Spine/.test(o.name));
  if (!inst.hips?.parent || !spine) return;
  inst.root.updateMatrixWorld(true);
  turnBone(inst.hips, bq2.setFromAxisAngle(v1.set(0, 1, 0), -by).clone());
  inst.hips.updateMatrixWorld(true);
  turnBone(spine, bq2.setFromAxisAngle(v1.set(0, 1, 0), by).clone());
}

/** Turns the chest, neck and head about the vertical, each its share of `by`. */
function glance(inst: Inst, by: number): void {
  for (const [name, share] of GLANCE) {
    const bone = inst.root.getObjectByName(name);
    if (!bone?.parent) continue;
    bone.parent.updateWorldMatrix(true, false);
    v1.set(0, 1, 0).applyQuaternion(bone.parent.getWorldQuaternion(bq).invert());
    bone.quaternion.premultiply(bq2.setFromAxisAngle(v1, -by * share));
  }
}

/** Poses an instance: the clip at its time, the clip's body turn, the hips held over the feet as the bake does. */
export function pose(inst: Inst, m: Model, p: LivePose, key?: string): void {
  const clipName = m.clips.has(p.move) ? p.move : 'walk';
  const second = p.move2 && p.w2 && m.clips.has(p.move2) && p.move2 !== clipName ? p.move2 : null;
  // the legs may be the move's own clip at another time (standing on the walk's first frame, stepping round on its legs)
  const legs = p.legs && (p.legs !== clipName || p.tl !== p.t) && m.clips.has(p.legs) ? p.legs : null;
  const alone = p.rider && m.clips.has(p.rider.move) && m.clips.has(clipName + ':alone') ? ':alone' : '';
  const mix = p.mix?.filter(([c, k]) => k > 0 && c !== clipName && m.clips.has(c)) ?? [];
  const w1 = 1 - (second ? p.w2! : 0) - mix.reduce((n, [, k]) => n + k, 0);
  for (let j = 0; j < inst.nBones; j++) { inst.blendNodes[j].quaternion.fromArray(inst.rawQ, j * 4); inst.blendNodes[j].position.fromArray(inst.rawP, j * 3); }
  for (const d of inst.drops) d.rest.decompose(d.node.position, d.node.quaternion, d.node.scale);
  const show = p.props ?? m.meta.show;
  for (const c of inst.carriers) { c.node.visible = !show || show.includes(c.name); if (p.props?.includes(c.name) && c.node.scale.x < 0.01) c.node.scale.setScalar(1); }
  if (inst.shield && p.shieldGone !== undefined) { const n = inst.shield.c.node; n.scale.copy(inst.shield.size).multiplyScalar(Math.max(0.01, 1 - p.shieldGone)); if (p.shieldGone >= 1) n.visible = false; }
  if (inst.core) {
    const pulse = Math.sin(fxTime.value * 5);
    const flare = p.move === 'bolt' ? Math.exp(-Math.abs(p.t - m.meta.casts!.bolt.hit) * 10) : 0;
    inst.core.scale.setScalar(1 + 0.06 * pulse + 0.42 * flare);
    (inst.core.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.4 + 0.5 * pulse + 6 * flare;
  }
  if (inst.bowOf && inst.bow && inst.bow.tips[0].parent !== inst.bowOf) {
    const bend = (p.drawBow ?? 0) * 0.55;
    inst.bow.tips[0].parent!.rotation.z = bend;
    inst.bow.tips[1].parent!.rotation.z = -bend;
  }
  inst.weaponInlay.value = p.weaponInlay ?? 0;
  inst.guardInlay.value = p.guardInlay ?? 0;
  // a held prop lets go early in the death and falls beside the body (dropProps): where it was when it let go
  // (in a knockdown only a strapped guard does: he keeps hold of the rest, and it is lifted back as he gets up)
  const shed = p.knock !== undefined && inst.drops.some((d) => d.slide && d.node.visible);
  const fall = (dying(p) || shed) && inst.drops.length && !(p.t < p.drop!) ? Math.min(p.drop ?? DROP_AT, p.t) : -1;
  if (fall >= 0) {
    play(inst, [[clipName, 1, fall]]);
    place(inst, m, p);
    if (inst.soft.length) softProps(inst, p.face, 0);
    placeGuard(inst, 0);
    inst.root.updateMatrixWorld(true);
    const toRoot = inst.root.matrixWorld.clone().invert();
    for (const d of inst.drops) DROP_FROM.set(d, toRoot.clone().multiply(d.node.matrixWorld));
  }
  // each playing clip at its own time and weight: walking under a move, the move drives the upper body and the legs
  // clip the hips and legs
  play(inst, [
    ...(legs ? [[clipName + ':upper', w1, p.t], [legs + ':lower', w1, p.tl ?? 0]] as const : [[clipName + alone, w1, p.t]] as const),
    ...(second ? [[second + alone, p.w2!, p.t2 ?? 0]] as const : []),
    ...mix.map(([c, k, t]) => [c + alone, k, t] as const),
    ...(alone ? [[p.rider!.move, 1, p.rider!.t]] as const : []),
  ]);
  for (let j = 0; j < inst.nBones; j++) { inst.blendNodes[j].quaternion.toArray(inst.rawQ, j * 4); inst.blendNodes[j].position.toArray(inst.rawP, j * 3); }
  const sling = p.sling ?? (p.move === 'shoot' ? 1 : 0);
  pinGuardArm(inst, dying(p) || p.move === 'death' || p.move === 'block' || p.move === 'brace' || sling ? 0 : 1 - (p.guardUp ?? 0));
  if (p.turn && inst.hips?.parent) {   // the body turned about the vertical, in the hips' parent's frame
    inst.hips.parent.updateWorldMatrix(true, false);
    v1.set(0, 1, 0).applyQuaternion(inst.hips.parent.getWorldQuaternion(bq).invert());
    bq2.setFromAxisAngle(v1, (-p.turn * Math.PI) / 180);
    inst.hips.quaternion.premultiply(bq2); inst.hips.position.applyQuaternion(bq2);
  }
  if (p.sidle) sidle(inst, p.sidle);
  if (p.glance) glance(inst, p.glance);
  if (p.stoop) stoop(inst, p.stoop);
  if (p.reach) reach(inst, ...p.reach);
  if (p.hold) hold(inst, p.hold);
  if (p.shieldArm && inst.shield) {
    const was = inst.pin.bones.map((b) => b.quaternion.clone());
    hold(inst, { left: SHIELD_UP.hand });
    inst.pin.bones.forEach((b, j) => b.quaternion.copy(was[j].slerp(b.quaternion, p.shieldArm!)));
    if (!clipName.startsWith('attack')) lowerSpear(inst, p.shieldArm);
  }
  if (p.cloak) cloak(inst, p.cloak);
  if (p.seated) seat(inst, p.seated);
  if (p.ears) ears(inst, ...p.ears);
  const square0 = (key ? blends.get(key)?.square : undefined) ?? p.guardSquare ?? 0;   // (eased: raised or lowered halfway a blow, its weight changes with no cut to blend)
  if (square0) squareUp(inst, square0);
  const looping = !!p.loop || !!m.meta.clips[clipName]?.stride;   // walk and run wrap round: their time going back is no cut
  blendPose(inst, key, p, 0, looping);
  place(inst, m, p);
  if (inst.soft.length) softProps(inst, p.face, p.grip ?? (inst.soft[0].firm.includes(clipName) ? 1 : 0), p.aim, p.slide, p.haft, p.arc);
  blendPose(inst, key, p, 1, looping);
  const eased = key ? blends.get(key) : undefined, raised = eased?.up ?? p.guardUp ?? 0, square = eased?.square ?? p.guardSquare ?? 0;
  placeGuard(inst, raised, sling, p.guardTime, square);
  if ((raised || square) && !sling) gripGuard(inst, Math.max(raised, Math.min(1, square * 1.6)));
  if (inst.shield) raiseShield(inst, inst.shield, p.shieldArm ?? 0);
  if (fall >= 0) dropProps(inst, p.t - fall, shed, p);
  else if (p.move !== 'rise') for (const d of inst.drops) d.lay = undefined;
  if (p.move === 'rise') liftGuard(inst, ease(Math.min(1, Math.max(0, (p.t - GUARD_LIFT[0]) / (GUARD_LIFT[1] - GUARD_LIFT[0])))));
  if (p.knock !== undefined || p.move === 'rise') floorProps(inst);
  if (inst.talker) liveFace(inst.talker, p.move, p.t, inst.frozen.value > 0, p.asleep);
}

/** Plays exactly these clips, each at its weight and time (update(0) applies them). */
function play(inst: Inst, on: readonly (readonly [string, number, number])[]): void {
  for (const [k, a] of inst.actions) {
    const c = on.find((x) => x[0] === k);
    if (!c || !c[1]) { if (a.isRunning()) a.stop(); continue; }
    if (!a.isRunning()) { a.reset(); a.play(); }
    a.setEffectiveWeight(c[1]);
    a.time = Math.min(Math.max(0, c[2]), a.getClip().duration - 1e-4);
  }
  for (const d of inst.drops) { d.node.position.copy(d.at); d.node.quaternion.copy(d.turned); }
  inst.mixer.update(0);
  for (const d of inst.drops) { d.at.copy(d.node.position); d.turned.copy(d.node.quaternion); }
}

/** The body's turn, its facing, the hips held over the feet, its flash and seat colours (after the clips are applied). */
function place(inst: Inst, m: Model, p: LivePose): void {
  const clipName = m.clips.has(p.move) ? p.move : 'walk';
  const y = p.turn === undefined ? m.meta.yaw[clipName] : undefined;   // a pose's own turn (at the hips) replaces the clip's
  let k = 0;
  if (y) {
    const [, a, b, c, d] = y, t = p.t;
    k = t <= a || t >= d ? 0 : t < b ? ease((t - a) / (b - a)) : t > c ? ease((d - t) / (d - c)) : 1;
  }
  inst.turn.rotation.y = y ? (y[0] * k * Math.PI) / 180 : 0;
  inst.root.rotation.y = Math.PI / 2 - p.face;
  inst.shift.position.set(0, 0, 0);
  inst.root.updateMatrixWorld(true);
  if (inst.hips && !p.mix) {   // sprites stay put (the game moves them): cancel the hips' travel over the ground, keep their rise and fall
    const h = inst.root.worldToLocal(inst.hips.getWorldPosition(v1));
    const over = p.knock === undefined ? 0 : Math.max(0, h.y - inst.rest.y) * (1 - p.knock);
    inst.shift.position.set(-(h.x - inst.rest.x), -over, -(h.z - inst.rest.z));
    inst.root.updateMatrixWorld(true);
  }
  inst.flash.value = p.flash ? 1 : 0;
  inst.seat.on.value = p.seat ? 1 : 0;
  if (p.seat) { inst.seat.main.value.copy(hexVec(p.seat.main)); inst.seat.trim.value.copy(hexVec(p.seat.trim)); }
}

/** When a dying body's held props let go (s into the death clip), and how fast they fall (model units/s², 2 units ≈ 1 m). */
const DROP_AT = 0.25, GRAVITY = 16, GUARD_CLEAR = 0.5;
const DROP_FROM = new Map<Drop, THREE.Matrix4>();
const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), m3 = new THREE.Matrix4(), dp = new THREE.Vector3(), dq = new THREE.Quaternion(), ds = new THREE.Vector3();
/**
 * Each dropped prop, `dt` s after it let go: from where the hand held it (the body's frame, so it stays put while the
 * game moves the body), it falls under gravity and tips over to lie flat on the ground, its long side level, the
 * lowest point of its shape on the ground. Worked out from the clip time alone, so any frame can be drawn.
 */
function dropProps(inst: Inst, dt: number, guardsOnly: boolean, { left, face }: LivePose): void {
  inst.root.updateMatrixWorld(true);
  const stood = m3.copy(inst.root.matrixWorld);
  if (left) {
    stood.multiply(m2.makeRotationY(face - left.face));
    stood.elements[12] += left.x; stood.elements[13] += left.y; stood.elements[14] += left.z;
  }
  for (const d of inst.drops) {
    const from = DROP_FROM.get(d);
    if (!from || (guardsOnly && !d.slide)) continue;
    from.decompose(dp, dq, ds);
    if (left) dp.y += left.up;
    // the long side, in the body's frame: laid level (kept as it is if it already points straight up or down)
    const size = d.box.getSize(v1), long = size.x >= size.y && size.x >= size.z ? v2.set(1, 0, 0) : size.y >= size.z ? v2.set(0, 1, 0) : v2.set(0, 0, 1);
    const a = long.applyQuaternion(dq).normalize(), flat = v3.set(a.x, 0, a.z);
    const land = flat.lengthSq() > 1e-4 ? qa.setFromUnitVectors(a, flat.normalize()).multiply(dq) : qa.copy(dq);
    if (d.slide) {   // a guard lands flat on its face or its back, not on edge
      const thin = size.x <= size.y && size.x <= size.z ? v2.set(1, 0, 0) : size.y <= size.z ? v2.set(0, 1, 0) : v2.set(0, 0, 1);
      const n = thin.applyQuaternion(land).normalize();
      land.premultiply(qb.setFromUnitVectors(n, v3.set(0, n.y < 0 ? -1 : 1, 0)));
    }
    // resting height: the lowest corner of its shape, laid down, on the ground
    let lowest = Infinity, right = Infinity;
    for (let c = 0; c < 8; c++) {
      v1.set(c & 1 ? d.box.max.x : d.box.min.x, c & 2 ? d.box.max.y : d.box.min.y, c & 4 ? d.box.max.z : d.box.min.z).multiply(ds).applyQuaternion(land);
      lowest = Math.min(lowest, v1.y); right = Math.min(right, v1.x);
    }
    const y0 = dp.y, y1 = -lowest, T = Math.max(0.15, Math.sqrt(Math.max(0, 2 * (y0 - y1)) / GRAVITY));
    const u = Math.min(1, dt / T);
    dp.y = y0 + (y1 - y0) * u * u;
    // a guard, carried at his left (+x), slides out that way as it falls, until its near edge is clear of the lying body
    if (d.slide) dp.x += Math.max(0, GUARD_CLEAR - right - dp.x) * ease(u);
    dq.slerp(land, ease(Math.min(1, dt / (T * 0.9))));
    // body frame -> the carrier's parent's frame
    m1.compose(dp, dq, ds);
    if (d.slide) (d.lay ??= new THREE.Matrix4()).copy(m1);
    m1.premultiply(stood);
    m2.copy(d.node.parent!.matrixWorld).invert().multiply(m1);
    m2.decompose(d.node.position, d.node.quaternion, d.node.scale);
    d.node.updateMatrixWorld(true);
  }
}

/** The stretch of the get-up (clip s) over which a guard shed in the fall comes back up to its carried place. */
const GUARD_LIFT = [0.35, 1.0] as const;
/** A guard shed in a knockdown, on its way back: from where it lay (k 0) to where placeGuard carries it (1). */
function liftGuard(inst: Inst, k: number): void {
  for (const d of inst.drops) {
    if (!d.lay || !d.node.visible) continue;
    if (k >= 1) { d.lay = undefined; continue; }
    d.node.updateWorldMatrix(true, false);
    m2.copy(inst.root.matrixWorld).invert().multiply(d.node.matrixWorld).decompose(v1, qa, v2);
    d.lay.decompose(dp, dq, ds);
    m1.compose(dp.lerp(v1, k), dq.slerp(qa, k), ds).premultiply(inst.root.matrixWorld);
    m2.copy(d.node.parent!.matrixWorld).invert().multiply(m1).decompose(d.node.position, d.node.quaternion, d.node.scale);
    d.node.updateMatrixWorld(true);
  }
}
/** The lowest corner of a prop's box as it stands, in the body's frame. */
function lowestOf(inst: Inst, d: Drop): number {
  d.node.updateWorldMatrix(true, false);
  m1.copy(inst.root.matrixWorld).invert().multiply(d.node.matrixWorld);
  let low = Infinity;
  for (let c = 0; c < 8; c++) low = Math.min(low, v1.set(c & 1 ? d.box.max.x : d.box.min.x, c & 2 ? d.box.max.y : d.box.min.y, c & 4 ? d.box.max.z : d.box.min.z).applyMatrix4(m1).y);
  return low;
}
/**
 * A prop held through a knockdown stays out of the ground: where the hand's hold would sink it, it is tipped about the
 * grip toward lying level, only as far as it needs, and lifted by whatever is left.
 */
function floorProps(inst: Inst): void {
  inst.root.updateMatrixWorld(true);
  for (const d of inst.drops) {
    if (!d.node.visible || d.slide || lowestOf(inst, d) >= 0) continue;
    const size = d.box.getSize(v1), long = size.x >= size.y && size.x >= size.z ? v2.set(1, 0, 0) : size.y >= size.z ? v2.set(0, 1, 0) : v2.set(0, 0, 1);
    d.node.getWorldQuaternion(qa); d.node.parent!.getWorldQuaternion(qp).invert();
    const a = long.applyQuaternion(qa).normalize(), flat = v3.set(a.x, 0, a.z);
    if (flat.lengthSq() > 1e-4) {
      const level = qb.setFromUnitVectors(a, flat.normalize());
      let lo = 0, hi = 1;
      for (let k = 0; k < 6; k++) {
        const mid = (lo + hi) / 2;
        d.node.quaternion.copy(qp).multiply(qi.identity().slerp(level, mid)).multiply(qa);
        if (lowestOf(inst, d) >= 0) hi = mid; else lo = mid;
      }
      d.node.quaternion.copy(qp).multiply(qi.identity().slerp(level, hi)).multiply(qa);
    }
    const low = lowestOf(inst, d);
    if (low < 0) {
      v1.setFromMatrixPosition(d.node.matrixWorld).applyMatrix4(m2.copy(inst.root.matrixWorld).invert());
      v1.y -= low;
      d.node.position.copy(d.node.parent!.worldToLocal(v1.applyMatrix4(inst.root.matrixWorld)));
    }
    d.node.updateMatrixWorld(true);
  }
}

/** Soft props that aren't held out as a weapon is: they stay upright under the hand. */
const UPRIGHT: ReadonlySet<string> = new Set(['staff', 'spade', 'hand-lantern']);
/**
 * How a conjured weapon is held: its axis
 * leans `lean` forward and `side` outward (to the wielder's right) per unit of height instead of standing upright, and the
 * grip is moved `hold` ahead and `holdSide` of that outward, in model units, so a blade clears the beard and hat brim.
 */
const WEAPON_HOLD = { lean: 0.6, side: 0.25, hold: 0.14, holdSide: 0.5 };
/** A thrust's shaft is aimed along the facing, this much up (of its length). */
const AIM_UP = 0.12;
/** A two-hander's haft is leaned down (LivePose.haft) fully once the arm line is level, none from this sine above level (30°). */
const HAFT_LEVEL = 0.5;
/** A two-hander's haft never points steeper than this sine below level (40°). */
const HAFT_LOW = 0.65;
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qp = new THREE.Quaternion(), qi = new THREE.Quaternion(), aimDir = new THREE.Vector3(), hS = new THREE.Vector3(), hT = new THREE.Vector3();
/**
 * render.py soft_props: each soft prop's main axis is turned from where the hand holds it back toward upright (leaning
 * a little toward the facing), keeping k of the hand's tilt, all of it as `grip` reaches 1 (a staff's blow); it turns
 * about the carrier's own origin, the palm.
 */
function softProps(inst: Inst, face: number, grip: number, aim?: number, slide = 0, haft?: number, arc?: readonly [number, number]): void {
  for (const s of inst.soft) {
    if (!s.node.visible) continue;
    s.node.quaternion.copy(s.rest);
    s.node.position.copy(s.restPos);
    s.node.updateMatrixWorld(true);
    const p = s.node.getWorldPosition(v1), a = s.axis.getWorldPosition(v2).sub(p).normalize();
    // a conjured weapon is held out from the body (WEAPON_HOLD): the staff stays upright at the side
    const car = inst.carriers.find((c) => c.node === s.node), held = !!car && car.held && !UPRIGHT.has(car.name);
    const cs = Math.cos(face), sn = Math.sin(face), H = held ? WEAPON_HOLD : null, hs = car?.left ? -1 : 1;   // a weapon in the left hand is held out to the left
    // a thrust aims the shaft along the facing, whatever the hand's own tilt; `aim` 0..1 goes from the usual hold to
    // there, so a jab's shaft can be lifted back to the carry slowly (0 is exactly the hold without an aim)
    const want = v3.set(cs * (H ? H.lean : 0.12) - sn * (H ? H.side * hs : 0), 1, sn * (H ? H.lean : 0.12) + cs * (H ? H.side * hs : 0)).normalize();
    let w = aim ?? 0;
    if (w > 0) want.lerp(aimDir.set(cs, AIM_UP, sn).normalize(), w).normalize();   // (not v2: `a` is v2)
    // a two-handed swing: the haft out along the arms (LivePose.haft)
    if (arc && held) {   // a maul's swing on its own keys (LivePose.arc): along the facing, turned right by `sideways`
      const el = (arc[0] * Math.PI) / 180, sd = (arc[1] * Math.PI) / 180, ce = Math.cos(el), fx = Math.cos(sd), rx = Math.sin(sd);
      want.set(ce * (cs * fx - sn * rx), Math.sin(el), ce * (sn * fx + cs * rx)); w = 1;
    } else if (haft !== undefined && held && inst.arms && inst.hands) {
      inst.arms[0].getWorldPosition(hS); hS.add(inst.arms[1].getWorldPosition(hT)).multiplyScalar(0.5);
      inst.hands[0].getWorldPosition(hT); hT.add(inst.hands[1].getWorldPosition(aimDir)).multiplyScalar(0.5).sub(hS);
      // leaned down only as the arms come down past HAFT_LEVEL (sin of the angle above level): raised, it follows them
      if (hT.lengthSq() > 1e-8) {
        hT.normalize(); const k = Math.min(1, Math.max(0, (HAFT_LEVEL - hT.y) / HAFT_LEVEL)); hT.y -= haft * k * k * (3 - 2 * k); hT.normalize();
        // never steeper than HAFT_LOW below level: hands hanging low (a recovery) rest the head on the ground ahead, not through the feet
        if (hT.y < -HAFT_LOW) {
          const flat = Math.hypot(hT.x, hT.z), r = Math.sqrt(1 - HAFT_LOW * HAFT_LOW);
          if (flat > 1e-3) hT.set((hT.x / flat) * r, -HAFT_LOW, (hT.z / flat) * r); else hT.set(cs * r, -HAFT_LOW, sn * r);
        }
        want.copy(hT); w = 1;
      }
    }
    const turn = qa.setFromUnitVectors(a, want);
    qi.identity().slerp(turn, w + (1 - w) * (1 - s.k) * (1 - grip));
    // world rotation -> the carrier's local one
    s.node.getWorldQuaternion(qb);
    s.node.parent!.getWorldQuaternion(qp);
    s.node.quaternion.copy(qp.invert().multiply(qi).multiply(qb));
    s.node.updateMatrixWorld(true);
    if (H || slide) {   // and the grip itself a little ahead and out, fading as a blow takes the weapon over; a jab slides the shaft forward
      const k = H ? (1 - grip) * H.hold : 0, hsd = H ? H.holdSide : 0;
      s.node.getWorldPosition(v1).add(v2.set(cs * k - sn * k * hsd * hs + cs * slide, 0, sn * k + cs * k * hsd * hs + sn * slide));
      s.node.position.copy(s.node.parent!.worldToLocal(v1));
      s.node.updateMatrixWorld(true);
    }
  }
}

/** How much of the guard arm's own swing a carried guard takes out: the arm is turned this far toward its standing pose. */
const PIN = 0.85;
/**
 * A carried guard is placed by the body (placeGuard), so the arm that carries it must not swing free of it in a run or a
 * cast. With a guard shown, the arm's bones are turned
 * from the clip toward the walk's first frame (the standing pose) by k of PIN; the other arm and the legs keep the clip,
 * so a cast is one-handed and a run still pumps one arm. Blocking, death and the guard's own clips leave the arm alone (k 0).
 */
function pinGuardArm(inst: Inst, k: number): void {
  if (k <= 0 || !inst.pin.stand.length || !inst.carriers.some((c) => !c.held && c.left && c.node.visible)) return;
  inst.pin.bones.forEach((b, j) => b.quaternion.slerp(inst.pin.stand[j], PIN * k));
}

const mA = new THREE.Matrix4(), mAT = new THREE.Matrix4(), mB = new THREE.Matrix4(), qw = new THREE.Quaternion();
const gUp = new THREE.Vector3(), gN = new THREE.Vector3(), gS = new THREE.Vector3(), gMid = new THREE.Vector3(), gO = new THREE.Vector3(), gF = new THREE.Vector3();
const WORLD_UP = new THREE.Vector3(0, 1, 0);
/**
 * Where a guard sits, in torso lengths (hips to shoulders: this wizard is short-legged and big-headed, so hip heights put
 * it at his ear), from his shoulders, so a clip that twists his torso turns the guard with it.
 * (The numbers are GUARD_PLACE's.) Carried: carryUp above the hips, carryOut out past the left shoulder and carryAhead forward, its face turned
 * carryAngle from the front out to the side and its top offset by carryTilt. Raised: blockUp above the hips,
 * blockAhead in front of the shoulders (blockOut sideways, toward his left) plus blockSize of its own half height (a tower stands further out), square on.
 * Square to the facing (LivePose.guardSquare: a blow from behind it, a walk behind a tower): strikeIn u closer, so the arm that holds it reaches, and strikeOut u further to his left, out of the weapon's way; a carried one swingOut u, clear of his hat.
 */
const GUARD_PLACE = {
  carryUp: 0.31, carryOut: 1.2, carryAhead: 1, carryAngle: 0.68, carryTilt: -0.13,
  blockUp: 1.19, blockAhead: 1.52, blockOut: 1.64, blockSize: 0.89, blockYaw: 0.13,
  strikeIn: 0.3, strikeOut: 0.12, swingOut: 0.3,
};
/** A slung guard's middle: SLUNG_UP up from the hips and SLUNG_BACK back from the shoulders' middle, in torso lengths, plus its half thickness and SLUNG_WIDE of its half height (a wide guard clears the robe). */
const SLUNG_UP = 0.75, SLUNG_BACK = 0.72, SLUNG_WIDE = 0.06;
const qS = new THREE.Quaternion(), pS = new THREE.Vector3();
const gY = new THREE.Vector3(), qC = new THREE.Quaternion(), qB = new THREE.Quaternion(), gL = new THREE.Vector3(), gH = new THREE.Vector3(), pC = new THREE.Vector3(), pB = new THREE.Vector3();
/** The rotation that takes the guard's current (up, face) frame (mAT, mA's transpose) to (up, face), into `out`. */
function turnTo(out: THREE.Quaternion, up: THREE.Vector3, face: THREE.Vector3): THREE.Quaternion {
  gS.crossVectors(up, face);
  mB.makeBasis(up, face, gS);
  return out.setFromRotationMatrix(mB.multiply(mAT));
}
/**
 * Places each shown strapped guard (a soft prop off the forearm, with a face marker) by the body, not by the forearm's
 * every swing: carried at the side, or (by w, the block's ease) raised square in front of the chest. Its up is its soft
 * axis; its face is its face marker (the export's, from wizprops.py PROP_FACE). gripGuard then lays the hand on it.
 */
function placeGuard(inst: Inst, w: number, sling = 0, time = 0, square = 0): void {
  const G = GUARD_PLACE;
  if (!inst.hips) return;
  for (const c of inst.carriers) {
    if (c.held || !c.node.visible) continue;
    const s = inst.soft.find((x) => x.node === c.node);
    if (!s || !c.face) continue;
    c.node.updateMatrixWorld(true);
    c.node.getWorldPosition(gO);
    gUp.copy(s.axis.getWorldPosition(v1)).sub(gO).normalize();
    c.node.localToWorld(gMid.copy(c.mid));
    // Both marker children share the GLB's Y-up carrier space with the prop.
    gN.copy(c.face.getWorldPosition(v1)).sub(gO);
    gN.addScaledVector(gUp, -gN.dot(gUp));
    if (gN.lengthSq() < 1e-8) continue;
    gN.normalize();
    gS.crossVectors(gUp, gN);
    mA.makeBasis(gUp, gN, gS);
    mAT.copy(mA).transpose();
    // the body's frame, from the shoulders: left (the guard's side), forward, and the torso's length
    if (!inst.arms) continue;
    const lA = inst.arms[0].getWorldPosition(v3), rA = inst.arms[1].getWorldPosition(gL);
    const sy = (lA.y + rA.y) / 2, hips = inst.hips.getWorldPosition(gH), torso = Math.max(1e-4, sy - hips.y);
    const sx = (lA.x + rA.x) / 2, sz = (lA.z + rA.z) / 2;
    const rx = rA.x, rz = rA.z;
    gL.sub(lA).negate(); gL.y = 0; gL.normalize();   // right shoulder to left, flat: his left
    gF.crossVectors(gL, WORLD_UP);                  // left x up = forward (left +X, up +Y: forward +Z)
    if (square) { gF.lerp(inst.root.getWorldDirection(gY), square).setY(0).normalize(); gL.crossVectors(WORLD_UP, gF); }
    // (square, the shoulder that carries it is where it would be if the chest faced ahead)
    const feet = inst.root.getWorldPosition(gY), across = Math.hypot(lA.x - rx, lA.z - rz) / 2;
    const fx = feet.x, fz = feet.z, lx = lA.x + (fx + gL.x * across - lA.x) * square, lz = lA.z + (fz + gL.z * across - lA.z) * square;
    const half = c.node.localToWorld(v2.copy(c.mid).add(c.axes[0])).distanceTo(gMid);   // its own half height
    // Carried beside the arm, the face tipped slightly up for the high camera.
    const upC = v1.copy(WORLD_UP).addScaledVector(gL, G.carryTilt).normalize();
    const faceC = v2.copy(gF).multiplyScalar(Math.cos(G.carryAngle)).addScaledVector(gL, Math.sin(G.carryAngle));
    faceC.addScaledVector(upC, -faceC.dot(upC)).normalize();
    turnTo(qC, upC, faceC);
    pC.set(lx, hips.y + G.carryUp * torso, lz).addScaledVector(gL, G.carryOut * torso + G.swingOut * square).addScaledVector(gF, G.carryAhead * torso);
    const floor = inst.root.getWorldPosition(v3).y;
    if (c.name === 'bulwark' || c.name === 'spike') pC.y = floor + half + 0.18;
    // a two-handed weapon (or a bow drawn) takes the guard arm: the guard rides in the middle of the back, its face
    // turned out behind (sling 0..1), where the body hides it from most of the camera's angles
    if (sling > 0) {
      // Half a turn from the raised guard, facing behind.
      turnTo(qS, WORLD_UP, v2.copy(gF).applyAxisAngle(WORLD_UP, G.blockYaw + Math.PI));
      // out from the spine by its own half thickness too, so a thick or wide one doesn't sink into the robe
      const thick = c.node.localToWorld(v1.copy(c.mid).add(c.axes[2])).distanceTo(gMid);
      pS.set(sx, hips.y + SLUNG_UP * torso, sz).addScaledVector(gF, -(SLUNG_BACK * torso + thick + SLUNG_WIDE * half));
      if (Number.isFinite(qS.w)) { qC.slerp(qS, sling); pC.lerp(pS, sling); }
    }
    // raised: square in front
    turnTo(qB, WORLD_UP, gY.copy(gF).applyAxisAngle(WORLD_UP, G.blockYaw));
    pB.set(sx + (fx - sx) * square, hips.y + G.blockUp * torso, sz + (fz - sz) * square).addScaledVector(gF, G.blockAhead * torso + G.blockSize * half - G.strikeIn * square).addScaledVector(gL, G.blockOut * torso + G.strikeOut * square);
    if (c.name === 'bulwark') pB.y = floor + half;
    if (c.name === 'spike') pB.y = floor + half + 0.1;
    if (!Number.isFinite(qC.w) || !Number.isFinite(qB.w)) continue;
    qw.copy(qC).slerp(qB, w);
    const roll = c.name === 'leaf' ? 0.11 * Math.sin(time * 2.8) + 0.035 * Math.sin(time * 6.4)
      : c.name === 'spark' ? 0.04 * Math.sin(time * 2.2) : 0;
    if (roll) qw.premultiply(qa.setFromAxisAngle(gN.applyQuaternion(qw), roll));
    pC.lerp(pB, w);
    if (c.name === 'spark') pC.y += 0.055 * Math.sin(time * 3);
    // the carrier's new origin: the middle at its spot, the rest turned round it
    const pos = v1.copy(gO).sub(gMid).applyQuaternion(qw).add(pC);
    c.node.getWorldQuaternion(qa).premultiply(qw);
    c.node.parent!.getWorldQuaternion(qp).invert();
    c.node.quaternion.copy(qp.multiply(qa));
    c.node.position.copy(c.node.parent!.worldToLocal(pos));
    c.node.updateMatrixWorld(true);
  }
}

/** How far (radians) a blow from behind a raised guard may turn the shoulders from GUARD_LEAD (the guard's shoulder that much ahead of the other): back as it winds up, and round with the strike. */
const GUARD_TWIST = { back: 0.45, strike: 0.9 }, GUARD_LEAD = 0.25;
/** How far (radians) he bows toward it at most, past half of which each further bit counts for less: any lower and his hat is in it. */
const GUARD_BOW = 0.45;
/**
 * Keeps the chest behind a guard and the eyes ahead, by w: a blow's clip turns them as far as they go, his back to the enemy.
 * why: code/2027-01-02-blows-beside-a-shield
 */
function squareUp(inst: Inst, w: number): void {
  const spine = inst.root.getObjectByName('Spine'), head = inst.root.getObjectByName('Head');
  if (!inst.arms || !inst.hips || !spine || !head) return;
  inst.root.updateMatrixWorld(true);
  const l = inst.arms[0].getWorldPosition(v3), r = inst.arms[1].getWorldPosition(gL), ahead = inst.root.getWorldDirection(gF);
  // how far the shoulders are turned to his right, from square to the facing
  const way = Math.atan2(ahead.x, ahead.z), at = Math.atan2(-(l.z - r.z), l.x - r.x), off = Math.atan2(Math.sin(way - at), Math.cos(way - at));
  const most = off > GUARD_LEAD ? GUARD_TWIST.back : GUARD_TWIST.strike, by = (GUARD_LEAD + most * Math.tanh((off - GUARD_LEAD) / most) - off) * w;
  // how far he bows, hips to shoulders
  const hips = inst.hips.getWorldPosition(gH), mid = gMid.copy(l).add(r).multiplyScalar(0.5).sub(hips), bow = Math.atan2(mid.dot(ahead), mid.y), half = GUARD_BOW / 2;
  const less = bow > half ? (bow - half - half * Math.tanh((bow - half) / half)) * w : 0;
  turnBone(spine, bq2.setFromAxisAngle(WORLD_UP, -by).clone());
  if (less) { inst.root.updateMatrixWorld(true); turnBone(spine, bq2.setFromAxisAngle(gS.crossVectors(WORLD_UP, ahead).normalize(), -less).clone()); }
  inst.root.updateMatrixWorld(true);
  turnBone(head, bq2.setFromAxisAngle(WORLD_UP, (off + by) * 0.8 * w).clone());
}

/** How high a raised guard is held, in torso lengths over the hips. */
const GRIP_UP = 0.8;
/** How far (u) it comes to a hand that doesn't reach it. */
const GRIP_PULL = 0.5;
/** The room (u) kept for the weapon hand behind it. */
const GRIP_ROOM = 0.2;
/** Puts the left palm on the back of the raised guard, by w (after placeGuard). */
function gripGuard(inst: Inst, w: number): void {
  const c = inst.carriers.find((x) => !x.held && x.left && x.node.visible && x.face), [, arm, fore, hand] = inst.pin.bones;
  if (!c || !hand || !inst.arms || !inst.hands || !inst.hips) return;
  inst.root.updateMatrixWorld(true);
  const placed = c.node.matrixWorld.clone();   // (it hangs on the forearm that is about to turn)
  const at = (o: THREE.Object3D): THREE.Vector3 => o.getWorldPosition(new THREE.Vector3()), size = inst.body.getWorldScale(new THREE.Vector3()).y;
  const s = at(arm), a = s.distanceTo(at(fore)), b = at(fore).distanceTo(at(hand)) + PALM * size;
  const mid = c.node.localToWorld(c.mid.clone()), back = c.node.localToWorld(c.mid.clone().add(c.axes[2])).sub(mid), ahead = inst.root.getWorldDirection(new THREE.Vector3());
  if (back.dot(ahead) > 0) back.negate();
  const hips = at(inst.hips), goal = mid.clone().add(back).setY(hips.y + GRIP_UP * (s.y - hips.y));
  const line = goal.clone().sub(s), short = Math.min(GRIP_PULL, line.length() - (a + b) * 0.98);
  if (short > 0) {   // out of reach (he leans back as he winds up): he pulls it to him
    // but not onto the weapon hand, when that is behind the guard
    const side = c.node.localToWorld(c.mid.clone().add(c.axes[1])).sub(mid), from = at(inst.hands[1]).sub(mid), half = side.length();
    const over = THREE.MathUtils.clamp((half + GRIP_ROOM - Math.abs(from.dot(side)) / half) / GRIP_ROOM, 0, 1), room = Math.max(0, from.dot(back) / back.length() - back.length() - GRIP_ROOM);
    const pull = line.clone().setY(0).normalize().multiplyScalar(-Math.min(short, short + (room - short) * over) * w);
    line.add(pull); placed.premultiply(new THREE.Matrix4().makeTranslation(pull));
  }
  const d = Math.min(line.length(), (a + b) * 0.995);
  line.normalize();
  const bend = new THREE.Vector3(0, -1, 0).addScaledVector(s.clone().sub(at(inst.arms[1])).setY(0).normalize(), 0.8); bend.addScaledVector(line, -bend.dot(line)).normalize();
  const along = (a * a - b * b + d * d) / (2 * d || 1), off = Math.sqrt(Math.max(0, a * a - along * along)), elbow = s.clone().addScaledVector(line, along).addScaledVector(bend, off);
  const to = (bone: THREE.Object3D, from: THREE.Vector3, dir: THREE.Vector3): void => { turnBone(bone, new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(from.normalize(), dir.normalize()), w)); bone.updateWorldMatrix(true, true); };
  to(arm, at(fore).sub(s), elbow.clone().sub(s));
  const e = at(fore);
  to(fore, at(hand).sub(e), s.clone().addScaledVector(line, d).sub(e));
  c.node.parent!.matrixWorld.clone().invert().multiply(placed).decompose(c.node.position, c.node.quaternion, c.node.scale);
  c.node.updateMatrixWorld(true);
}

/**
 * The archer's string: tip to the draw hand to tip, with an arrow nocked, while drawing and before the release. Its
 * parts are added to `stage`, placed in its frame (any placement, scaled the same on every axis).
 */
export function stringOf(inst: Inst, m: Model, p: LivePose, stage: THREE.Group): void {
  const bw = inst.bow!;
  for (const x of bw.parts) stage.remove(x);
  if (inst.bowOf && !inst.bowOf.visible) return;
  stage.updateWorldMatrix(true, false);
  const at = (o: THREE.Object3D) => stage.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
  const a = at(bw.tips[0]), b = at(bw.tips[1]);
  const n0 = at(bw.nock), g = at(bw.grip);
  const w0 = at(bw.fore), w1 = at(bw.hand);
  const L = a.distanceTo(b), u = v1.subVectors(a, b).normalize().clone(), f = v2.subVectors(g, n0).normalize().clone();
  const rh = w1.clone().add(w1.clone().sub(w0).normalize().multiplyScalar(0.09 * L / 1.12));   // the palm
  const rel = rh.clone().sub(g), along = rel.dot(f), vert = rel.dot(u), lat = rel.clone().sub(f.clone().multiplyScalar(along)).sub(u.clone().multiplyScalar(vert)).length();
  const release = m.meta.release[p.move];
  const hooked = (p.move.startsWith('attack') || p.move === 'shoot') && along < -0.05 * L && lat < 0.3 * L && Math.abs(vert) < 0.3 * L && (release === undefined || p.t <= release);
  const mid = hooked ? rh : p.drawBow ? a.clone().lerp(b, 0.5) : n0;
  rodBetween(bw.parts[0], a, mid); rodBetween(bw.parts[1], mid, b);
  stage.add(bw.parts[0], bw.parts[1]);
  if (hooked) {
    const tipEnd = g.clone().add(g.clone().sub(rh).normalize().multiplyScalar(0.3 * L / 1.12));
    rodBetween(bw.parts[2], rh, tipEnd);
    const head = bw.parts[3]; head.position.copy(tipEnd); head.quaternion.setFromUnitVectors(up, tipEnd.clone().sub(rh).normalize()); head.updateMatrixWorld(true);
    stage.add(bw.parts[2], head);
  }
}

/**
 * Where a caster's spells start: between its palms, leaning toward the hand further forward (the one doing the
 * casting), so a spell leaves the hands whatever they hold, not the staff's tip. World space, in v1.
 */
export function castPoint(inst: Inst, m: Model): THREE.Vector3 {
  const reach = 0.09 * (m.meta.height ?? 1.98) / 1.98;   // the palm, just past the wrist (props.py GRIP)
  const palm = (h: THREE.Object3D, out: THREE.Vector3) => {
    const w = h.getWorldPosition(out), e = h.parent!.getWorldPosition(v3);
    return w.add(e.subVectors(w, e).normalize().multiplyScalar(reach));
  };
  const l = palm(inst.hands![0], v1), r = palm(inst.hands![1], v2);
  const zl = inst.root.worldToLocal(l.clone()).z, zr = inst.root.worldToLocal(r.clone()).z;   // the body faces local +Z
  return l.lerp(r, Math.min(1, Math.max(0, 0.5 + (zr - zl) / 0.5)));
}

/**
 * The VFX Lab's two hooks (lab/vfx-lab): a clock for the pose blends and the shader's time instead of real time (so a
 * frame is a function of the sim's time), and a prefix for the per-body keys, so several views of several worlds don't
 * share one body's blend. The game sets neither.
 */
let liveClock: (() => number) | null = null, liveScope = '';
export const liveNow = (): number => (liveClock ? liveClock() : performance.now() / 1000);
export function setLiveClock(clock: (() => number) | null): void { liveClock = clock; }
export function setLiveScope(scope: string): void { liveScope = scope; }
/** A body's key for its blend memory, with the current scope (setLiveScope) in front. */
export const scopedKey = (key: string): string => liveScope + key;

/** A model, once loaded (shared by everything that poses it); null if it can't be. */
export function liveModel(slug: string): Promise<Model | null> {
  return new Promise((res) => {
    const tick = () => {
      const m = models.get(slug);
      if (m === 'failed') res(null);
      else if (m && m !== 'loading') res(m);
      else { model(slug); setTimeout(tick, 40); }
    };
    tick();
  });
}
