/**
 * A scene's mood: its hour and weather as one preset (the sun or moon, the sky's fill, exposure, clouds, and at night
 * what the lamps and a wizard's carried light give). A mood is set when a scene loads and holds for the visit
 * (design/2026-12-09-time-of-day-per-visit), so nothing here runs per frame except the uniforms a material already reads.
 *
 * Day's shaders carry no local light: the lamp map's sampler and its code are compiled in only while a mood with lamps
 * is set (MOOD.local), so day costs what it did. why: code/2026-12-09-night-lighting
 */
import * as THREE from 'three';
import { WEATHER, WEATHER_DEFAULTS } from './weather';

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
}

/** Day is the kit's light as tuned (kit-render.ts setupStage). */
export const MOODS: Record<string, Mood> = {
  day: { sun: 2.6, sunCol: 0xfff0dc, sunAt: [-30, 40, 22], sky: 0xdfe8ff, ground: 0x5a5048, hemi: 0.9, env: 0.35, bg: 0x1d2027, exposure: 1,
    clouds: 1, sheen: 1, shadow: 4096, lamps: 0, carry: 0, carryRange: 0 },
  dusk: { sun: 1.9, sunCol: 0xffa872, sunAt: [-44, 24, 26], sky: 0x7f86c0, ground: 0x4a3a40, hemi: 0.6, env: 0.15, bg: 0x2a2230, exposure: 1,
    clouds: 0.6, sheen: 0.5, shadow: 4096, lamps: 0.45, carry: 0, carryRange: 0 },
  night: { sun: 0.16, sunCol: 0x8fa8ff, sunAt: [26, 40, 24], sky: 0x31447e, ground: 0x0c0d16, hemi: 0.13, env: 0, bg: 0x05060b, exposure: 1,
    clouds: 0, sheen: 0, shadow: 1024, lamps: 1, carry: 5, carryRange: 7 },
};
export type MoodName = keyof typeof MOODS;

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
};

/** The lamp map and its lookup, for a lit material's fragment shader (declared only while MOOD.local). */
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
/**
 * Let a lit material take the mood's local light (the baked lamps), after any shader change it already makes. `own`:
 * the material works out its own colour (the foliage cards), so only the declarations go in and its shader adds
 * lampLight() itself under #ifdef MOOD_LOCAL.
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
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${LOCAL_PARS}`);
    if (!own) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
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
  st.sun.castShadow = m.shadow > 0 && (m === day || MOOD.shadows);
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

/** The sun's place for a mood, from the view's target. */
export function sunAt(m: Mood, t: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  return out.set(t.x + m.sunAt[0], t.y + m.sunAt[1], t.z + m.sunAt[2]);
}
