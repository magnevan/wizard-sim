/**
 * A scene's mood: its hour and weather as one preset (the sun or moon, the sky's fill, exposure, clouds, and at night
 * what the lamps and a wizard's carried light give). A mood is set when a scene loads and holds for the visit
 * (design/2026-12-09-time-of-day-per-visit), except in the opening, whose light moves through a day by numbers alone
 * (hours.ts); nothing here runs per frame except the uniforms a material already reads.
 *
 * Day's shaders carry no local light: the lamp map's sampler and its code are compiled in only while a mood with lamps
 * is set (MOOD.local), so day costs what it did. why: code/2026-12-09-night-lighting
 */
import * as THREE from 'three';
import './dark-lights';
import { DRIFT_MARGIN, noiseTable } from './drift-shade';
import { WEATHER, WEATHER_DEFAULTS } from './weather';
import { optNum } from '../dev-options';
import { programKey } from './program-key';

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
  // hollow (the king's, "The oath"): golden's low sun, whiter, under a lilac sky, and without golden's grade, so that bare chalk is a pale lilac grey and gold is left to him
  hollow: { sun: 6.2, sunCol: 0xffd2ac, sunAt: [-44, 30, 14], sky: 0xb2aae6, ground: 0x6a6078, hemi: 1.3, env: 0.22, bg: 0x2a2d3c, exposure: 1.12,
    clouds: 0.35, sheen: 1.1, shadow: 4096, lamps: 0, carry: 0, carryRange: 0,
    haze: { col: 0x86cccc, top: 2, depth: 22, max: 0.15 }, glitter: 4.5, dapple: { k: 1, size: 0.8, core: 1, streak: 1.3, width: 1.0, cover: 0.1, pools: 1.7, pave: 0.8, canopy: true, drift: 1 }, contact: 0.8,
    water: { shallow: 0x18d8b0, deep: 0x006f80, sky: 0x3cb8a8 }, lush: 0.8, shadowLift: 0.08, softShadow: 0.7, shadeFill: 0.8, uprightShade: 0.42 },
  // open downs at high day: a white sun, a blue sky's fill, so turf in shade goes blue-green and only the tips of the grass are pale
  downs: { sun: 5.6, sunCol: 0xffe4b8, sunAt: [-42, 33, 15], sky: 0x86aef2, ground: 0x56645a, hemi: 1.15, env: 0.22, bg: 0x2a3340, exposure: 1.02,
    clouds: 1, sheen: 1, shadow: 4096, lamps: 0, carry: 0, carryRange: 0,
    haze: { col: 0xa8cce0, top: 2, depth: 22, max: 0.15 }, glitter: 3, contact: 0.8, shadowLift: 0.08, softShadow: 0.7, shadeFill: 0.8, uprightShade: 0.42 },
  // a high pass in clear cold: a paler, whiter sun and a strong blue sky, so snow in shade is blue and grit stays grey; no leaf shade to speak of
  mountain: { sun: 5.4, sunCol: 0xffe2bc, sunAt: [-44, 30, 14], sky: 0x8fb2f0, ground: 0x59607a, hemi: 0.95, env: 0.22, bg: 0x2a3146, exposure: 0.98,
    clouds: 0.6, sheen: 0.6, shadow: 4096, lamps: 0.2, carry: 0, carryRange: 0,
    haze: { col: 0xa8c4ea, top: 2, depth: 18, max: 0.3 }, glitter: 3, contact: 0.8, shadowLift: 0.08, softShadow: 0.7, shadeFill: 0.8, uprightShade: 0.4 },
  // the sun gone, under a clear sky: blue-green grass and violet stone, quiet enough that fire and gold light are what you see
  evening: { sun: 1.9, sunCol: 0xb9b4e6, sunAt: [-44, 30, 14], sky: 0x7fa2dc, ground: 0x4c5a68, hemi: 1.25, env: 0.1, bg: 0x1c2436, exposure: 1.1,
    clouds: 0.35, sheen: 0.6, shadow: 4096, lamps: 0.6, carry: 0, carryRange: 0,
    haze: { col: 0x5f7ea6, top: 2, depth: 22, max: 0.2 }, glitter: 1, contact: 0.8, lush: 0.6, shadowLift: 0.12, softShadow: 0.9, shadeFill: 0.8, uprightShade: 0.4 },
  night: { sun: 0.16, sunCol: 0x8fa8ff, sunAt: [26, 40, 24], sky: 0x31447e, ground: 0x0c0d16, hemi: 0.13, env: 0, bg: 0x05060b, exposure: 1,
    clouds: 0, sheen: 0, shadow: 1024, lamps: 1, carry: 5, carryRange: 7 },
  // under ground, dark but for its lamps, whose light lies on the floor plan (view3d/indoor-light.ts): a pale light from above, stronger than the lamps, so that bones stand out from the floor
  lamplit: { sun: 2, sunCol: 0xd6d4ea, sunAt: [-14, 40, 20], sky: 0x7d8fd0, ground: 0x2c2838, hemi: 0.22, env: 0, bg: 0x0d0c14, exposure: 0.97,
    clouds: 0, sheen: 0, shadow: 2048, lamps: 1, carry: 0, carryRange: 0 },
  // a mine: hardly any light but the lamps' and your own, and that little cold, so that the rock is still told from the dark and goblins from the floor
  mine: { sun: 3.3, sunCol: 0xb4bedc, sunAt: [-14, 40, 20], sky: 0x8f97ac, ground: 0x24252e, hemi: 1, env: 0, bg: 0x04050a, exposure: 1.06,
    clouds: 0, sheen: 0, shadow: 2048, lamps: 1, carry: 0, carryRange: 0 },
  // a barn at evening: the sun low behind it, in by the door and between the boards (places/barn.ts), and a warm dusk else
  barn: { sun: 11, sunCol: 0xffbe6a, sunAt: [-13, 13, -40], sky: 0xbcb0d2, ground: 0x86706a, hemi: 1.8, env: 0, bg: 0x0a080c, exposure: 1.15,
    clouds: 0, sheen: 0, shadow: 4096, lamps: 1, carry: 0, carryRange: 0 },
  // the guard post at night, snow all round it (view3d/places.ts): a cold moon outside, and the rooms lit by what burns in them
  post: { sun: 1.5, sunCol: 0xbcc4f0, sunAt: [-16, 40, 18], sky: 0x7c84bc, ground: 0x242238, hemi: 0.55, env: 0, bg: 0x05050b, exposure: 1.15,
    clouds: 0, sheen: 0, shadow: 2048, lamps: 1, carry: 0, carryRange: 0, shadowLift: 0.12 },
  // under ground by water (view3d/places/cistern.ts): as lamplit, a little lighter and bluer, so that stone and bones read between the lamps
  sunken: { sun: 1.9, sunCol: 0xbcc4f0, sunAt: [-14, 40, 20], sky: 0x8a92c8, ground: 0x2a3440, hemi: 0.95, env: 0, bg: 0x07070b, exposure: 1.12,
    clouds: 0, sheen: 0, shadow: 2048, lamps: 1, carry: 0, carryRange: 0 },
  // a hall people like to be in: a roof, an even light and no weather
  hall: { sun: 2.3, sunCol: 0xfff0dc, sunAt: [-14, 40, 20], sky: 0xb0bcf0, ground: 0x6a6274, hemi: 1.25, env: 0, bg: 0x17121f, exposure: 1.1,
    clouds: 0, sheen: 0, shadow: 2048, lamps: 0, carry: 0, carryRange: 0 },
};
/** A scene's own mood when ?mood= names none (others: day). */
// (?sunfrom, ?sunup: try the day's sun from somewhere else)
{ const from = optNum('sunfrom', NaN), up = optNum('sunup', NaN);
  if (!Number.isNaN(from) || !Number.isNaN(up)) for (const m of Object.values(MOODS)) {
    const [x, y, z] = m.sunAt, d = Math.hypot(x, y, z), a = Number.isNaN(from) ? Math.atan2(-z, -x) : (from * Math.PI) / 180, h = Number.isNaN(up) ? Math.asin(y / d) : (up * Math.PI) / 180;
    m.sunAt = [-Math.cos(a) * Math.cos(h) * d, Math.sin(h) * d, -Math.sin(a) * Math.cos(h) * d];
  } }
export const SCENE_MOOD: Record<string, string> = { opening: 'golden', trip: 'golden', lengths: 'golden', challenge: 'golden', furrow: 'golden', stag: 'golden', lake: 'golden', sledge: 'mountain', class: 'downs', pit: 'evening', bell: 'mountain', oath: 'hollow', barrow: 'lamplit', lobby: 'hall', trip2: 'golden', trip3: 'golden', trip4: 'golden', trip5: 'golden', trip6: 'golden' };

/** The mood now, and the knobs the night's trade-offs turn on (the game's ?night*, ?lamps, ?carry options scale these). */
export const MOOD = {
  name: 'day' as string,
  /** A mood with lamps is set: lit materials compile the lamp map in. */
  local: false,
  /** The scene's light moves through a day (hours.ts): lit materials read the lamps' light packed in with the contact map (lamp-bake.ts), so lamps come and go by a number. */
  hours: false,
  /** Multipliers on the mood's own numbers, for judging: the fill and moon, the lamps, the carried light. */
  level: 1, lampK: 1, carryK: 1,
  /** The moon's shadows drawn at all. */
  shadows: true,
  /** How much of the shade of trees out of view (Mood.dapple's drift) falls here: open country has few of them. */
  drift: 1,
};

/** Most lamps in MOOD_U.mdGlow, and u from one that its light ends. */
export const GLOWS = 6;
const GLOW_REACH = 13;

/** Uniforms every lit material may read. mdPlant: the light plants take from sun and sky, as a share of day's. */
export const MOOD_U = {
  mdLamp: { value: null as THREE.Texture | null },
  /** The lamp map's box on the ground: x0, z0, 1 / width, 1 / depth (u). */
  mdLampBox: { value: new THREE.Vector4(0, 0, 1, 1) },
  mdLampOn: { value: 0 },
  /** The height (scene y) that a place's lamps hang at, and how fast their light on a wall fades above and below it (0: not at all). */
  mdLampUp: { value: new THREE.Vector2(0, 0) },
  /** While MOOD.hours: which of the lamps along the way back burn, those lit one after another (sim homecoming.ts HOME.lamps): how many groups of them, counted from the first. */
  mdWayLit: { value: 99 },
  /** 1 while the other street lamps burn, 0 while they are out. */
  mdStreet: { value: 1 },
  /** The light of a camp's fire at night (view3d/night-camp.ts): where its flames are (scene), and its strength (0: none, and not worked out). */
  mdFire: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** While MOOD.hours: lamps that light and go out by a rule (view3d/stag.ts): where each flame is (scene), and its strength; and how many of them there are. */
  mdGlow: { value: Array.from({ length: GLOWS }, () => new THREE.Vector4(0, 0, 0, 0)) },
  mdGlows: { value: 0 },
  mdPlant: { value: new THREE.Color(1, 1, 1) },
  /** The way to the sun (world, unit) and the mood's glitter on the water (Mood.glitter; 0: none). */
  mdSun: { value: new THREE.Vector4(0, 1, 0, 0) },
  /** The way to the sun as the mood was set. The leaf shade is looked up along it: by a sun that moves (hours.ts) its whole pattern would slide over the ground. */
  mdSunSet: { value: new THREE.Vector3(0, 1, 0) },
  /** The world's shade (kit-ground.ts cloudify): x the leaf shade's darkness, y the contact shade's, z the leaf patches' size. */
  mdShade: { value: new THREE.Vector4(0, 0, 1, 0) },
  /** The leaf shade's shape (Mood.dapple): x streak, y pools, z cover, w width. */
  mdDapple: { value: new THREE.Vector4(1, 0, 0, 1) },
  /** The leaf shade off the lawn and where it falls (Mood.dapple): x pave, y canopy (1: where the bake says the crowns' shadows fall), z drift (lawn shade from trees out of view, 0 to 1). */
  mdDapPave: { value: new THREE.Vector3(1, 0, 0) },
  /** How much sky upright faces in shade lose (Mood.uprightShade). */
  mdUpright: { value: 0 },
  /** The scene's heights seen from above (lamp-bake.ts bakeContact; without a bake, the noise's table alone) and their box: x0, z0, 1 / width, 1 / depth (u). */
  mdHeight: { value: noiseTable() as THREE.Texture },
  mdHBox: { value: new THREE.Vector4(0, 0, 1, 1) },
  /** How far down its picture the contact map reaches (0 to 1), half a row, how far down the drift shade reaches, and the row where the noise's table begins (lamp-bake.ts useContact). */
  mdHtK: { value: new THREE.Vector4(1, 0, 1, 0) },
  /** The sun's soft far-cast shadow (kit-ground.ts clShadow): x the widest edge's radius in the shadow map's uv (0: the
   * stock filter), y the map's depth per u. */
  mdSoft: { value: new THREE.Vector2(0, 0) },
  /** How much more sky shaded dark ground takes (Mood.shadeFill). */
  mdFill: { value: 0 },
  /** How much of a sun there is to be shaded from: 1, and to 0 where an hour's sun goes behind its cloud (hours.ts). */
  mdSunK: { value: 1 },
  /** Where the wizards stand, for their own soft contact shade (the height bake can't see them): x, z, the ground's y,
   * and its reach in u (0: none); the view sets them each frame. */
  mdFeet: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) },
};

/** The contact map under the names CLOUD_GLSL and HEIGHT_PARS give it. */
export const HEIGHT_U = { clHt: MOOD_U.mdHeight, clHBox: MOOD_U.mdHBox, clHtK: MOOD_U.mdHtK };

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
uniform sampler2D mdLamp; uniform vec4 mdLampBox; uniform float mdLampOn; uniform vec2 mdLampUp;
// the baked lamps' light at a world point; an upright face reads the ground in front of it
vec3 lampLight(vec3 wp, vec3 nW) {
  vec2 uv = (wp.xz + nW.xz * 0.4 - mdLampBox.xy) * mdLampBox.zw;
  vec3 l = textureLod(mdLamp, uv, 0.0).rgb * mdLampOn;
  // the map has no heights: a strong light is a lamp close by, so on a wall it fades above and below where lamps hang
  float up = wp.y - mdLampUp.x;
  return l / (1.0 + mdLampUp.y * length(nW.xz) * max(l.r, max(l.g, l.b)) * up * up);
}
`;

/**
 * The same lookup in a scene whose hours go by: the light is packed in the contact map's drift rows (lamp-bake.ts bakeContact), so it
 * takes no sampler, and a scene's lamps are all of one colour. Its declarations are kit-ground.ts CLOUD_GLSL's too, whichever comes first.
 */
export const HEIGHT_PARS = `
#ifndef CL_HEIGHT
#define CL_HEIGHT
uniform sampler2D clHt; uniform vec4 clHtK; uniform vec4 clHBox;
#endif
`;
export const LAMP_COLOR = 0xffb060;
const lampCol = new THREE.Color(LAMP_COLOR);
/** u from a campfire that its light ends. */
const FIRE_REACH = 25;
const HOURS_PARS = `
#define MOOD_LOCAL
${HEIGHT_PARS}uniform float mdLampOn, mdWayLit, mdStreet; uniform vec4 mdFire; uniform vec4 mdGlow[${GLOWS}]; uniform float mdGlows;
// the campfire's light: strongest on what faces it, and gone ${FIRE_REACH} u away. (A foliage card has no normal: it takes an even share.)
vec3 fireLight(vec3 wp, vec3 nW) {
  vec3 d = mdFire.xyz - wp;
  float r = length(d), f = max(0.0, 1.0 - r / ${FIRE_REACH.toFixed(1)});
  return vec3(1.0, 0.38, 0.09) * (mdFire.w * f * f * (dot(nW, nW) > 0.0 ? 0.3 + 0.7 * max(0.0, dot(nW, d) / max(r, 1e-3)) : 0.6));
}
// the light of the lamps that a rule lights and puts out
vec3 glowLight(vec3 wp, vec3 nW) {
  float k = 0.0;
  for (int i = 0; i < ${GLOWS}; i++) {
    if (float(i) >= mdGlows) break;
    vec3 d = mdGlow[i].xyz - wp; float r = length(d), f = max(0.0, 1.0 - r / ${GLOW_REACH.toFixed(1)});
    k += mdGlow[i].w * f * f * (dot(nW, nW) > 0.0 ? 0.25 + 0.75 * max(0.0, dot(nW, d) / max(r, 1e-3)) : 0.6);
  }
  return k * vec3(${lampCol.r.toFixed(4)}, ${lampCol.g.toFixed(4)}, ${lampCol.b.toFixed(4)});
}
// the lamps' light at a world point, by day not even looked up; an upright face reads the ground in front of it.
// y: the lamps', z: those of the way back, w: that times their group's place in its order
vec3 lampLight(vec3 wp, vec3 nW) {
  vec3 fire = mdFire.w > 0.0 ? fireLight(wp, nW) : vec3(0.0);
  if (mdGlows > 0.0) fire += glowLight(wp, nW);
  if (mdLampOn <= 0.0) return fire;
  vec2 t = (wp.xz + nW.xz * 0.4 - clHBox.xy + ${DRIFT_MARGIN.toFixed(1)}) / (1.0 / clHBox.zw + ${(2 * DRIFT_MARGIN).toFixed(1)});
  vec3 l = textureLod(clHt, vec2(t.x, clamp(mix(clHtK.x, clHtK.z, t.y), clHtK.x + clHtK.y, clHtK.z - clHtK.y)), 0.0).gba;
  float k = l.x * mdStreet + l.y * smoothstep(-0.5, 0.5, mdWayLit - l.z / max(l.y, 1e-4) - 0.5);
  k *= mix(0.4, 1.5, min(k, 1.0));   // (a pool under each lamp rather than a warm wash between them)
  return fire + k * vec3(${lampCol.r.toFixed(4)}, ${lampCol.g.toFixed(4)}, ${lampCol.b.toFixed(4)}) * mdLampOn;
}
`;

const patched = new WeakSet<THREE.Material>();
/** The most lamplight a body takes, where floors and walls take all of it. */
const BODY_MOST = 2.5;
/** u towards the camera that what faces up on a body looks its light up: right under it the body itself keeps the light out. */
const BODY_TOP = 0.55;
/** The shader changes made here: a shared material that was let go of keeps its own, and isn't changed twice when it is used again. */
const litBy = new WeakSet<THREE.Material['onBeforeCompile']>();
/** The same materials, to go through: held weakly, since the shader change of a building's material keeps the whole scene it stood in. */
let patchedRefs: WeakRef<THREE.Material>[] = [];
const patch = (m: THREE.Material): void => { patched.add(m); patchedRefs.push(new WeakRef(m)); m.addEventListener('dispose', () => patched.delete(m)); };
/** Every one of them is compiled anew. */
function recompile(): void {
  patchedRefs = patchedRefs.filter((r) => { const m = r.deref(), here = !!m && patched.has(m); if (here) m.needsUpdate = true; return here; });
}
/** Whether this scene's hours go by (MOOD.hours): set before its shaders are warmed, as it changes the lit materials' programs. */
export function setHours(on: boolean): void {
  if (on === MOOD.hours) return;
  MOOD.hours = on;
  recompile();
}
/** `to` was copied from `from`, shader change and all: if that already takes the local light, so does the copy. */
export function moodLitAs(from: THREE.Material, to: THREE.Material): void {
  if (!patched.has(from)) return;
  if (!patched.has(to)) patch(to);
}
/**
 * Let a lit material take the mood's local light (the baked lamps), after any shader change it already makes. `own`:
 * the material lights itself in its vertex stage (the foliage cards), so only the declarations go in, there, and it
 * adds lampLight() itself under #ifdef MOOD_LOCAL. `body`: somebody's, who may carry a light, and isn't bleached by it: the
 * stronger the lamps, the less of them it takes, and never more than BODY_MOST.
 */
export function moodLit(m: THREE.Material, own = false, body = false): void {
  if (patched.has(m)) return;
  patch(m);
  if (litBy.has(m.onBeforeCompile)) { m.needsUpdate = true; return; }
  const prev = m.onBeforeCompile, key = programKey(m);
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    Object.assign(sh.uniforms, MOOD_U);
    if (!MOOD.local && !MOOD.hours) return;
    if (!MOOD.local) Object.assign(sh.uniforms, HEIGHT_U);
    const pars = MOOD.local ? LOCAL_PARS : HOURS_PARS;
    if ((own ? sh.vertexShader : sh.fragmentShader).includes(pars)) return;   // (changed here before, and by another over that)
    if (own) { sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${pars}`); return; }
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${pars}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 mdW = (cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz);
        vec3 mdN = inverseTransformDirection(normal, viewMatrix);${body && MOOD.local ? ` mdW.z += ${BODY_TOP} * max(mdN.y, 0.0);` : ''}
        vec3 mdL = lampLight(mdW, mdN);${body && MOOD.local ? ` mdL /= 1.0 + max(mdL.r, max(mdL.g, mdL.b)) / ${BODY_MOST.toFixed(1)};` : ''}
        reflectedLight.directDiffuse += mdL * material.diffuseColor * RECIPROCAL_PI; }`);
  };
  litBy.add(m.onBeforeCompile);
  m.customProgramCacheKey = () => `${key()}|md${MOOD.local ? (body ? 3 : 1) : MOOD.hours ? 2 : 0}`;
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

/** The light (sun and sky, what reaches the eye of each) from which spells begin to light the dark more than by day, and under which they do so in full. */
const NIGHT = { from: 0.6, full: 0.46 };
/** How dark a mood is for spells to light it: 0 by day and at dusk, 1 at night and among lamps under ground. */
export function nightK(m: Mood): number {
  const light = lum(new THREE.Color(m.sunCol)) * m.sun * 0.35 + lum(new THREE.Color(m.sky)) * m.hemi, u = Math.max(0, Math.min(1, (NIGHT.from - light) / (NIGHT.from - NIGHT.full)));
  return u * u * (3 - 2 * u);
}

/** What a mood's sun and sky are multiplied by (?nightlevel); the day's never are. */
export const levelOf = (m: Mood): number => (m === MOODS.day ? 1 : MOOD.level);

/** What applyMood moves: the stage's lights (kit-render.ts setupStage). */
export interface MoodStage { renderer: THREE.WebGLRenderer; scene: THREE.Scene; sun: THREE.DirectionalLight }

const envOf = new WeakMap<THREE.Scene, THREE.Texture | null>();
/** The stage's sky light. */
export const skyOf = (scene: THREE.Scene): THREE.HemisphereLight | undefined => scene.children.find((o): o is THREE.HemisphereLight => (o as THREE.HemisphereLight).isHemisphereLight);
const lum = (c: THREE.Color) => c.r * 0.3 + c.g * 0.6 + c.b * 0.1;

const lit = (q: Mood, k: number) => new THREE.Color(q.sunCol).multiplyScalar(q.sun * k * 0.55).add(new THREE.Color(q.sky).multiplyScalar(q.hemi * k * 0.6));
/** Plants paint their own light and shade, so they take the light's level (`k` of the mood's) and colour as one tint: sun and sky, against day's. */
export function plantLight(m: Mood, k: number, out: THREE.Color): THREE.Color {
  if (m === MOODS.day) return out.setRGB(1, 1, 1);
  const a = lit(m, k), d = lum(lit(MOODS.day, 1));
  return out.setRGB(a.r / d, a.g / d, a.b / d);
}

/**
 * Set the stage to a mood (and MOOD's knobs as they stand). Going between a mood with lamps and one without
 * recompiles the lit materials, so call it at a scene's load, before the shaders are warmed.
 */
export function applyMood(name: string, st: MoodStage): Mood {
  const m = MOODS[name] ?? MOODS.day, day = MOODS.day;
  MOOD.name = MOODS[name] ? name : 'day';
  const k = levelOf(m);
  st.sun.intensity = m.sun * k; st.sun.color.setHex(m.sunCol);
  const hemi = skyOf(st.scene);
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
  const dp = m.dapple; MOOD_U.mdDapple.value.set(dp?.streak ?? 1, dp?.pools ?? 0, dp?.cover ?? 0, dp?.width ?? 1); MOOD_U.mdDapPave.value.set(dp?.pave ?? 1, dp?.canopy ? 1 : 0, optNum('drift', (dp?.drift ?? 0) * MOOD.drift)); MOOD_U.mdUpright.value = m.uprightShade ?? 0;
  st.sun.castShadow = m.shadow > 0 && (m === day || MOOD.shadows);
  st.sun.shadow.intensity = 1 - (m.shadowLift ?? 0);
  const shc = st.sun.shadow.camera; MOOD_U.mdSoft.value.set((m.softShadow ?? 0) / (shc.right - shc.left), 1 / (shc.far - shc.near)); MOOD_U.mdFill.value = m.shadeFill ?? 0; MOOD_U.mdSunK.value = 1;
  WEATHER.dark.value = WEATHER_DEFAULTS.dark * m.clouds;
  WEATHER.sheen.value = WEATHER_DEFAULTS.sheen * m.sheen;
  plantLight(m, k, MOOD_U.mdPlant.value);
  MOOD_U.mdLampOn.value = m.lamps * MOOD.lampK;
  const local = m.lamps > 0;
  if (local !== MOOD.local) { MOOD.local = local; recompile(); }
  return m;
}

/** The sun's place for a mood, from the view's target. */
export function sunAt(m: Mood, t: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  return out.set(t.x + m.sunAt[0], t.y + m.sunAt[1], t.z + m.sunAt[2]);
}
