/**
 * A scene's mood: its hour and weather as one preset (the sun or moon, the sky's fill, exposure, clouds, and at night
 * what the lamps and a wizard's carried light give). A mood is set when a scene loads and holds for the visit
 * (design/2026-12-09-time-of-day-per-visit), so nothing here runs per frame except the uniforms a material already reads.
 *
 * Day's shaders carry no local light: the lamp map's sampler and its code are compiled in only while a mood with lamps
 * is set (MOOD.local), so day costs what it did. why: code/2026-12-09-night-lighting
 */
import * as THREE from 'three';
import './dark-lights';
import { WEATHER, WEATHER_DEFAULTS } from './weather';
import { optNum } from '../dev-options';

export interface Mood {
  /** The sun's (or moon's) strength and colour, and where it stands from the view's target (u; only the direction matters to the light). */
  sun: number; sunCol: number; sunAt: [number, number, number];
  /** The fill: sky colour, ground colour, strength. */
  sky: number; ground: number; hemi: number;
  /** The environment map's strength (0: taken off the scene, which frees its sampler for the lamp map). */
  env: number;
  bg: number; exposure: number;
  /** Cloud shadows' darkness and the grass sheen, as multiples of the weather's defaults. */
  clouds: number; sheen: number;
  /** The sun's shadow map: its largest size (the Shadows setting can only lower it); 0 turns the shadows off. */
  shadow: number;
  /** The baked lamps' strength (0: no lamp light, no lamp map). */
  lamps: number;
  /** The light each wizard carries: candela and reach (u); 0 for none. */
  carry: number; carryRange: number;
  /**
   * Haze below the view: from `top` m under the ground the view is on, thickening to `max` of its colour by `depth` m
   * under it, so a gorge's floor, a cliff's foot and the sea below fade (installHaze). None without it.
   */
  haze?: { col: number; top: number; depth: number; max: number };
  /** A glitter of sun on the water toward the sun (kit-water.ts), its strength; none without it. */
  glitter?: number;
  /**
   * Leaf shade: the dappled shadow of trees out of view, cast along the sun onto ground and walls alike (kit-ground.ts
   * cloudify), its darkness (0 to 1) and its patches' size (1: about 26 u across). None without it. The rest leave the
   * shade as it was without them: core, how much deeper and cooler the middle of the shade goes (0 to 1; 0 without);
   * streak, how long the leaf clusters are drawn out along the sun (1, about as long as wide, without); width, the
   * clusters' size across (1 without); cover, how much more ground lies under trees (0 to about 0.1; 0 without); pools,
   * how much brighter the sun is in the gaps between leaves (0 without; held under 1.6 times the sun); pave, how deep it
   * lies on everything but lawns, with an edge the softer the shallower (1, as on the lawn, without); canopy, only where
   * the height bake says leaves could hang (lamp-bake.ts bakeContact: by setpiece.tree-* crowns and on open ground, not
   * in courts or under walls), which needs contact (everywhere without).
   */
  dapple?: { k: number; size: number; core?: number; streak?: number; width?: number; cover?: number; pools?: number; pave?: number; canopy?: boolean; drift?: number };
  /** How much sun the cast shadows keep, 0 to 1 (the light's shadow.intensity is 1 minus it): with a strong blue sky
   * fill, a lifted shadow reads cool and luminous rather than black. None without it. */
  shadowLift?: number;
  /** How wide a far-cast shadow's soft edge is, in u (kit-ground.ts clShadow): the blur grows with how far
   * the caster stands above what it shades, so a tall range's shadow lands with a soft edge while a wizard's or a
   * cornice's stays tight. The sun's own crisp shadow without it. */
  softShadow?: number;
  /** How much more sky a shaded upward face takes (kit-ground.ts clFill, with softShadow): a shadow on dark setts stays
   * cool and luminous instead of near black. */
  shadeFill?: number;
  /** How much of the sky upright faces in shade (walls, cliffs) lose, 0 to 1 (kit-ground.ts cloudify); 0 without it. */
  uprightShade?: number;
  /** Lusher grass, 0 to 1 (kit-ground.ts grLush); the lawn as painted without it. */
  lush?: number;
  /** The water's colours (kit-water.ts WATER's shallow, deep and sky); WATER's own without it. */
  water?: { shallow: number; deep: number; sky: number };
  /** Contact shade where things meet the ground, from a height map baked at the scene's load (0 to 1); none without it. */
  contact?: number;
  /** The colour grade preset it's made for (view3d/fx/stage.ts setGrade), when ?grade= names none; off without it. */
  grade?: number;
}

/** Day is the kit's light as tuned (kit-render.ts setupStage). */
export const MOODS: Record<string, Mood> = {
  day: { sun: 2.6, sunCol: 0xfff0dc, sunAt: [-30, 40, 22], sky: 0xdfe8ff, ground: 0x5a5048, hemi: 0.9, env: 0.35, bg: 0x1d2027, exposure: 1,
    clouds: 1, sheen: 1, shadow: 4096, lamps: 0, carry: 0, carryRange: 0 },
  dusk: { sun: 1.9, sunCol: 0xffa872, sunAt: [-44, 24, 26], sky: 0x7f86c0, ground: 0x4a3a40, hemi: 0.6, env: 0.15, bg: 0x2a2230, exposure: 1,
    clouds: 0.6, sheen: 0.5, shadow: 4096, lamps: 0.45, carry: 0, carryRange: 0 },
  // the morning the postings are read: a warm sun from the west-south-west at about 37°, high enough to reach into the start court, so the faces toward the camera catch it
  // grazing and long shadows fall to the right; a cool sky fill so the shade reads blue; exposure held down so pale stone stays stone; leaf shade
  // dappling ground and walls; dark feet where things meet the ground; haze in the depths below; the water glittering
  morning: { sun: 6, sunCol: 0xffd28c, sunAt: [-44, 35, 14], sky: 0x8ab8f5, ground: 0x4a5670, hemi: 1.05, env: 0.25, bg: 0x2a2d3c, exposure: 1.02,
    clouds: 0.35, sheen: 1.3, shadow: 4096, lamps: 0, carry: 0, carryRange: 0,
    haze: { col: 0x86cccc, top: 2, depth: 22, max: 0.15 }, glitter: 4.5, dapple: { k: 0.9, size: 1, core: 1, streak: 1.2, width: 1.2, cover: 0, pools: 1.8, pave: 0.5, canopy: true, drift: 1 }, contact: 0.8,
    water: { shallow: 0x18d8b0, deep: 0x006f80, sky: 0x3cb8a8 }, lush: 0.8, shadowLift: 0.1, softShadow: 0.7, shadeFill: 0.8, uprightShade: 0.42 },
  // golden (the opening's; made toward the Astra repaints): the morning with a lower, more amber sun and a mauve-grey sky
  // fill over a warm ground bounce, so sun and shade sit apart while stone shade stays warm-neutral (why: code/2026-12-18-warm-stone-shade); exposure up so the lower sun doesn't darken the ground;
  // finer, denser leaf shade; and its own colour grade, 3 (view3d/fx/stage.ts setGrade)
  golden: { sun: 7.4, sunCol: 0xffc278, sunAt: [-44, 30, 14], sky: 0xb8aec8, ground: 0x6a5848, hemi: 1.15, env: 0.22, bg: 0x2a2d3c, exposure: 1.2,
    clouds: 0.35, sheen: 1.3, shadow: 4096, lamps: 0, carry: 0, carryRange: 0,
    haze: { col: 0x86cccc, top: 2, depth: 22, max: 0.15 }, glitter: 4.5, dapple: { k: 1, size: 0.8, core: 1, streak: 1.3, width: 1.0, cover: 0.1, pools: 2.4, pave: 0.8, canopy: true, drift: 1 }, contact: 0.8, grade: 3,
    water: { shallow: 0x18d8b0, deep: 0x006f80, sky: 0x3cb8a8 }, lush: 0.8, shadowLift: 0.06, softShadow: 0.7, shadeFill: 0.8, uprightShade: 0.42 },
  night: { sun: 0.16, sunCol: 0x8fa8ff, sunAt: [26, 40, 24], sky: 0x31447e, ground: 0x0c0d16, hemi: 0.13, env: 0, bg: 0x05060b, exposure: 1,
    clouds: 0, sheen: 0, shadow: 1024, lamps: 1, carry: 5, carryRange: 7 },
};
export type MoodName = keyof typeof MOODS;
/**
 * What changes as evening falls over the golden mood on the opening's way back (setDusk): only numbers that its materials
 * already read, so nothing is compiled or baked for it. The sun low and red, a mauve sky, and less of both, so that the
 * lamps count. `plants`: how much of the plants' own light is left. why: design/2026-12-24-the-way-back
 */
export const EVENING = { sun: 2.5, sunCol: 0xff7a3a, sunAt: [-44, 17, 14], sky: 0xb08aa8, ground: 0x7a4634, hemi: 0.95, exposure: 1.12, shadowLift: 0.1, plants: [0.52, 0.38, 0.42] } as const;
/** A scene's own mood when ?mood= names none (others: day). */
export const SCENE_MOOD: Record<string, string> = { opening: 'golden' };

/** The mood now, and the knobs the night's trade-offs turn on (the game's ?night*, ?lamps, ?carry options scale these). */
export const MOOD = {
  name: 'day' as string,
  /** A mood with lamps is set: lit materials compile the lamp map in. */
  local: false,
  /** Multipliers on the mood's own numbers, for judging: the fill and moon, the lamps, the carried light. */
  level: 1, lampK: 1, carryK: 1,
  /** The moon's shadows drawn at all. */
  shadows: true,
};

/** Uniforms every lit material may read. mdPlant: the light plants take from sun and sky, as a share of day's. */
export const MOOD_U = {
  mdLamp: { value: null as THREE.Texture | null },
  /** The lamp map's box on the ground: x0, z0, 1 / width, 1 / depth (u). */
  mdLampBox: { value: new THREE.Vector4(0, 0, 1, 1) },
  mdLampOn: { value: 0 },
  mdPlant: { value: new THREE.Color(1, 1, 1) },
  /** The way to the sun (world, unit) and the mood's glitter on the water (Mood.glitter; 0: none). */
  mdSun: { value: new THREE.Vector4(0, 1, 0, 0) },
  /** The way to the sun as the mood was set. The leaf shade is looked up along it: by a sun that moves (setDusk) its whole pattern would slide over the ground. */
  mdSunSet: { value: new THREE.Vector3(0, 1, 0) },
  /** The world's shade (kit-ground.ts cloudify): x the leaf shade's darkness, y the contact shade's, z the leaf patches' size. */
  mdShade: { value: new THREE.Vector4(0, 0, 1, 0) },
  /** The leaf shade's shape (Mood.dapple): x streak, y pools, z cover, w width. */
  mdDapple: { value: new THREE.Vector4(1, 0, 0, 1) },
  /** The leaf shade off the lawn and where it falls (Mood.dapple): x pave, y canopy (1: where the bake says the crowns' shadows fall), z drift (lawn shade from trees out of view, 0 to 1). */
  mdDapPave: { value: new THREE.Vector3(1, 0, 0) },
  /** How much sky upright faces in shade lose (Mood.uprightShade). */
  mdUpright: { value: 0 },
  /** The scene's heights seen from above (lamp-bake.ts bakeHeights) and their box: x0, z0, 1 / width, 1 / depth (u). */
  mdHeight: { value: null as THREE.Texture | null },
  mdHBox: { value: new THREE.Vector4(0, 0, 1, 1) },
  /** How far down its picture the contact map reaches (the drift shade has the rest), and half a row (lamp-bake.ts useContact). */
  mdHtK: { value: new THREE.Vector2(1, 0) },
  /** The sun's soft far-cast shadow (kit-ground.ts clShadow): x the widest edge's radius in the shadow map's uv (0: the
   * stock filter), y the map's depth per u. */
  mdSoft: { value: new THREE.Vector2(0, 0) },
  /** How much more sky shaded dark ground takes (Mood.shadeFill). */
  mdFill: { value: 0 },
  /** Where the wizards stand, for their own soft contact shade (the height bake can't see them): x, z, the ground's y,
   * and its reach in u (0: none); the view sets them each frame. */
  mdFeet: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) },
};

/**
 * Three's fog turned into haze by height: a fragment fades by how far below the view's ground it lies (the fog's near
 * and far are those heights, set each frame by hazeAt), not by its distance from the camera, which at this steep camera
 * is about the same everywhere. Only drawn while a mood with haze puts a fog on the scene. The bodies and the effects
 * stand on the view's ground, so they keep their contrast.
 */
let hazeChunks = false;
function installHaze(max: number): void {
  const C = THREE.ShaderChunk as unknown as Record<string, string>;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vHzW;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vHzW = (inverse(viewMatrix) * mvPosition).xyz;\n#endif';
  C.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; varying vec3 vHzW;\n#endif';
  C.fog_fragment = `#ifdef USE_FOG
 float hzF = clamp((fogNear - vHzW.y) / max(fogNear - fogFar, 1e-3), 0.0, 1.0);
 gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, hzF * hzF * (3.0 - 2.0 * hzF) * ${max.toFixed(3)});
#endif`;
  hazeChunks = true;
}

/** Materials already kept out of the haze, so the sweep only touches new ones. */
const unhazed = new WeakSet<THREE.Material>();
/** Keep a material out of the haze: before it is first drawn, or its program is made twice. */
export const unhaze = (x: THREE.Material): void => {
  if (unhazed.has(x)) return;
  unhazed.add(x);
  const f = x as THREE.Material & { fog?: boolean };
  if (f.fog) { f.fog = false; x.needsUpdate = true; }
};
const clearFog = (o: THREE.Object3D) => {
  const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
  if (!mat) return;
  if (Array.isArray(mat)) for (let i = 0; i < mat.length; i++) unhaze(mat[i]); else unhaze(mat);
};
/** Frames between sweeps for new things outside the world (a spell or body that appears; it may show a little haze until then). */
const SWEEP_EVERY = 15;
let sweepIn = 0;

/**
 * Keep everything in the scene but the world out of the haze, now. Leaving the haze changes a material's program, so the
 * view runs this before a warm-up, or what it compiled would be the wrong ones. why: code/2026-12-22-ground-programs
 */
export function sweepHaze(scene: THREE.Scene, world: THREE.Object3D): void {
  sweepIn = SWEEP_EVERY;
  for (let i = 0; i < scene.children.length; i++) if (scene.children[i] !== world) scene.children[i].traverse(clearFog);
}

/**
 * Each frame: the haze's heights from the ground the view is on (u), and the sun's way for the water's glitter. Only
 * the world (`world`, the kit's root) takes the haze: everything else in the scene (wizards, enemies, spells, ground
 * warnings) is kept out of it, so what the fight needs keeps its full contrast however far below it stands.
 */
export function hazeAt(scene: THREE.Scene, world: THREE.Object3D, groundY: number, sun: THREE.Vector3, target: THREE.Vector3, upm: number): void {
  const f = scene.fog as THREE.Fog | null, m = MOODS[MOOD.name];
  if (f && m.haze) {
    f.near = groundY - m.haze.top * upm; f.far = groundY - m.haze.depth * upm;
    if (--sweepIn <= 0) sweepHaze(scene, world);
  }
  const d = MOOD_U.mdSun.value;
  d.set(sun.x - target.x, sun.y - target.y, sun.z - target.z, d.w);
  const l = Math.hypot(d.x, d.y, d.z) || 1; d.x /= l; d.y /= l; d.z /= l;
}

/** The lamp map and its lookup, for a lit material's shader (declared only while MOOD.local). */
const LOCAL_PARS = `
#define MOOD_LOCAL
uniform sampler2D mdLamp; uniform vec4 mdLampBox; uniform float mdLampOn;
// the baked lamps' light at a world point; an upright face reads the ground in front of it
vec3 lampLight(vec3 wp, vec3 nW) {
  vec2 uv = (wp.xz + nW.xz * 0.4 - mdLampBox.xy) * mdLampBox.zw;
  return textureLod(mdLamp, uv, 0.0).rgb * mdLampOn;
}
`;

const patched = new Set<THREE.Material>();
/** `to` was copied from `from`, shader change and all: if that already takes the local light, so does the copy. */
export function moodLitAs(from: THREE.Material, to: THREE.Material): void {
  if (!patched.has(from)) return;
  patched.add(to);
  to.addEventListener('dispose', () => patched.delete(to));
}
/**
 * Let a lit material take the mood's local light (the baked lamps), after any shader change it already makes. `own`:
 * the material lights itself in its vertex stage (the foliage cards), so only the declarations go in, there, and it
 * adds lampLight() itself under #ifdef MOOD_LOCAL.
 */
export function moodLit(m: THREE.Material, own = false): void {
  if (patched.has(m)) return;
  patched.add(m);
  m.addEventListener('dispose', () => patched.delete(m));
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    Object.assign(sh.uniforms, MOOD_U);
    if (!MOOD.local) return;
    if (own) { sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${LOCAL_PARS}`); return; }
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${LOCAL_PARS}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 mdW = (inverse(viewMatrix) * vec4(-vViewPosition, 1.0)).xyz;
        reflectedLight.directDiffuse += lampLight(mdW, inverseTransformDirection(normal, viewMatrix)) * material.diffuseColor * RECIPROCAL_PI; }`);
  };
  m.customProgramCacheKey = () => `${key()}|md${MOOD.local ? 1 : 0}`;
  m.needsUpdate = true;
}

/** moodLit for every standard, Lambert or Phong material under root. */
export function moodLitAll(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mats = (o as THREE.Mesh).material;
    if (!mats) return;
    for (const m of Array.isArray(mats) ? mats : [mats]) {
      if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial || (m as THREE.MeshLambertMaterial).isMeshLambertMaterial || (m as THREE.MeshPhongMaterial).isMeshPhongMaterial) moodLit(m);
    }
  });
}

/** What applyMood moves: the stage's lights (kit-render.ts setupStage). */
export interface MoodStage { renderer: THREE.WebGLRenderer; scene: THREE.Scene; sun: THREE.DirectionalLight }

const envOf = new WeakMap<THREE.Scene, THREE.Texture | null>();
const lum = (c: THREE.Color) => c.r * 0.3 + c.g * 0.6 + c.b * 0.1;

/**
 * Set the stage to a mood (and MOOD's knobs as they stand). Going between a mood with lamps and one without
 * recompiles the lit materials, so call it at a scene's load, before the shaders are warmed.
 */
export function applyMood(name: string, st: MoodStage): Mood {
  const m = MOODS[name] ?? MOODS.day, day = MOODS.day;
  MOOD.name = MOODS[name] ? name : 'day';
  const k = m === day ? 1 : MOOD.level;
  st.sun.intensity = m.sun * k; st.sun.color.setHex(m.sunCol);
  const hemi = st.scene.children.find((o): o is THREE.HemisphereLight => (o as THREE.HemisphereLight).isHemisphereLight);
  if (hemi) { hemi.color.setHex(m.sky); hemi.groundColor.setHex(m.ground); hemi.intensity = m.hemi * k; }
  if (!envOf.has(st.scene)) envOf.set(st.scene, st.scene.environment);
  st.scene.environment = m.env > 0 && !(m.lamps > 0) ? envOf.get(st.scene) ?? null : null;   // the lamp map takes the environment's sampler
  st.scene.environmentIntensity = m.env;
  (st.scene.background as THREE.Color | null)?.setHex?.(m.bg);
  st.renderer.toneMappingExposure = m.exposure;
  // haze (installHaze): a fog on the scene only while the mood has one; the chunks are swapped once, at the first
  if (m.haze) { if (!hazeChunks) installHaze(m.haze.max); st.scene.fog = new THREE.Fog(m.haze.col, 0, -1); }
  else st.scene.fog = null;
  MOOD_U.mdSun.value.w = m.glitter ?? 0;
  MOOD_U.mdSunSet.value.fromArray(m.sunAt).normalize();
  MOOD_U.mdShade.value.set(m.dapple?.k ?? 0, m.contact ?? 0, m.dapple?.size ?? 1, m.dapple?.core ?? 0);
  const dp = m.dapple; MOOD_U.mdDapple.value.set(dp?.streak ?? 1, dp?.pools ?? 0, dp?.cover ?? 0, dp?.width ?? 1); MOOD_U.mdDapPave.value.set(dp?.pave ?? 1, dp?.canopy ? 1 : 0, optNum('drift', dp?.drift ?? 0)); MOOD_U.mdUpright.value = m.uprightShade ?? 0;
  st.sun.castShadow = m.shadow > 0 && (m === day || MOOD.shadows);
  st.sun.shadow.intensity = 1 - (m.shadowLift ?? 0);
  const shc = st.sun.shadow.camera; MOOD_U.mdSoft.value.set((m.softShadow ?? 0) / (shc.right - shc.left), 1 / (shc.far - shc.near)); MOOD_U.mdFill.value = m.shadeFill ?? 0;
  WEATHER.dark.value = WEATHER_DEFAULTS.dark * m.clouds;
  WEATHER.sheen.value = WEATHER_DEFAULTS.sheen * m.sheen;
  // plants paint their own light and shade, so they take the light's level and colour as one tint: sun and sky, against day's
  const lit = (q: Mood, kk: number) => new THREE.Color(q.sunCol).multiplyScalar(q.sun * kk * 0.55).add(new THREE.Color(q.sky).multiplyScalar(q.hemi * kk * 0.6));
  const a = lit(m, k), d = lum(lit(day, 1));
  MOOD_U.mdPlant.value.setRGB(a.r / d, a.g / d, a.b / d);
  if (m === day) MOOD_U.mdPlant.value.setRGB(1, 1, 1);
  MOOD_U.mdLampOn.value = m.lamps * MOOD.lampK;
  const local = m.lamps > 0;
  if (local !== MOOD.local) { MOOD.local = local; for (const mat of patched) mat.needsUpdate = true; }
  return m;
}

const duskCol = new THREE.Color(), plantDay = new THREE.Color();
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/**
 * Let evening fall over a mood just set by applyMood, `k` of the way (0: the mood as it is, 1: EVENING). `m` is what applyMood
 * gave, `plants` the plants' light it left (MOOD_U.mdPlant). Gives the mood to stand the sun by.
 */
export function setDusk(m: Mood, plants: THREE.Color, k: number, st: MoodStage): Mood {
  const E = EVENING, lv = MOOD.level;
  st.sun.intensity = mix(m.sun, E.sun, k) * lv; st.sun.color.setHex(m.sunCol).lerp(duskCol.setHex(E.sunCol), k);
  const hemi = st.scene.children.find((o): o is THREE.HemisphereLight => (o as THREE.HemisphereLight).isHemisphereLight);
  if (hemi) {
    hemi.color.setHex(m.sky).lerp(duskCol.setHex(E.sky), k); hemi.groundColor.setHex(m.ground).lerp(duskCol.setHex(E.ground), k);
    hemi.intensity = mix(m.hemi, E.hemi, k) * lv;
  }
  st.renderer.toneMappingExposure = mix(m.exposure, E.exposure, k);
  st.sun.shadow.intensity = 1 - mix(m.shadowLift ?? 0, E.shadowLift, k);
  plantDay.copy(plants); MOOD_U.mdPlant.value.setRGB(plantDay.r * mix(1, E.plants[0], k), plantDay.g * mix(1, E.plants[1], k), plantDay.b * mix(1, E.plants[2], k));
  return { ...m, sunAt: [0, 1, 2].map((i) => mix(m.sunAt[i], E.sunAt[i], k)) as [number, number, number] };
}

/** The sun's place for a mood, from the view's target. */
export function sunAt(m: Mood, t: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  return out.set(t.x + m.sunAt[0], t.y + m.sunAt[1], t.z + m.sunAt[2]);
}
