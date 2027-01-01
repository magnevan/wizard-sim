/**
 * The opening's light through its day (sim day.ts dayHour): one look for each hour, over its golden mood, and what lies between two of
 * them. Only numbers that the materials already read, so nothing is compiled or baked as the hours go by.
 *
 * The morning's sun stands in the east and the day's in the west. It crosses behind a cloud: at VEIL it gives no light at all, and there
 * its place, and the leaf shade that was baked for it, change sides unseen. why: code/2026-12-24-the-hours-are-numbers
 */
import * as THREE from 'three';
import { HOUR } from '@wizard-sim/sim';
import { optNum } from '../dev-options';
import { GRADE, setGrade } from '../view3d/fx/stage';
import { setWaterColours } from './kit-water';
import { landName } from './land-look';
import { MOOD, MOODS, MOOD_U, plantLight, skyOf, type Mood, type MoodStage } from './mood';
import { WEATHER, WEATHER_DEFAULTS } from './weather';

/** The grade's numbers that an hour sets over the golden preset's (view3d/fx/stage.ts GRADE); the rest stay that preset's. */
type Grade = Partial<Record<'gA' | 'gWarm' | 'gCool' | 'gLift' | 'gStoneCool' | 'gStoneLift' | 'gSplit', readonly number[]>>;
export interface Look { at: number; mood: Mood; grade: Grade }

/** The hour at which the sun is behind the cloud it changes sides by. */
export const VEIL = HOUR.sunrise + 0.5;
/** The weakest sun that still gives every surface its full shaded side; under it that side fades out with the sun. */
const LEAST_SUN = 1.7;
/** An hour's grade whose warm stone takes the same shade as everything else. */
const plain = (g: Grade): Grade => ({ ...g, gStoneCool: g.gCool, gStoneLift: g.gLift });
const gold = MOODS.golden, noLeaves = { ...gold.dapple!, k: 0 };
/** The leaves' length along the morning's sun, whether they show or not: a length that changes slides the pattern over the ground. */
const DAWN_STREAK = 1.8;
const veil: Mood = { ...gold, sun: 0, sunCol: 0xffc090, sky: 0xa8b0d6, ground: 0x6c5a54, hemi: 2, exposure: 1.18, env: 0.1, dapple: noLeaves, glitter: 0.4, softShadow: 1.2, shadowLift: 0.3, clouds: 0.3, sheen: 0.6, water: { shallow: 0x40ccb8, deep: 0x106478, sky: 0x88b4b0 } };
const veilGrade = plain({ gA: [1, 0.92, 0.15, 0.9], gWarm: [1.05, 0.99, 0.95], gCool: [0.95, 0.96, 1.1], gLift: [0.06, 0.05, 0.09] });

/** The night of a camp: a thin blue moon, dark enough that the fire is what lights the camp, light enough to see who comes. */
const CAMP: Look = { at: HOUR.night, mood: { ...gold, sun: 1.5, sunCol: 0x8fa8ff, sunAt: [40, 34, -14], sky: 0x5f78b8, ground: 0x303a54, hemi: 0.95, exposure: 1.1, env: 0, lamps: 0.8, dapple: { ...noLeaves, streak: DAWN_STREAK }, glitter: 0.8, softShadow: 1.2, shadowLift: 0.3, clouds: 0, sheen: 0.2, water: { shallow: 0x2a6a80, deep: 0x0c2c44, sky: 0x4a5a8c } },
    grade: plain({ gA: [1, 0.66, 0.15, 1], gWarm: [1.06, 0.99, 0.92], gCool: [0.94, 0.98, 1.08], gLift: [0.03, 0.035, 0.06], gSplit: [0.15, 0.6, 0, 10] }) };
/** The hours in order; two at one hour, where it changes from the first to the second in no time. */
export const LOOKS: readonly Look[] = [
  CAMP,
  // before sunrise: blue light from the sky alone, soft, with the lamps lit
  { at: HOUR.dark, mood: { ...gold, sun: 1.7, sunCol: 0xb4bfea, sunAt: [40, 34, -14], sky: 0x9aaace, ground: 0x6a6074, hemi: 1.6, exposure: 1.2, env: 0, lamps: 0.6, dapple: { ...noLeaves, streak: DAWN_STREAK }, glitter: 0.6, softShadow: 1.2, shadowLift: 0.35, clouds: 0, sheen: 0.3, water: { shallow: 0x3a86a8, deep: 0x123a5c, sky: 0x6a86c0 } },
    grade: plain({ gA: [1, 0.78, 0.15, 1], gWarm: [1.04, 0.99, 0.95], gCool: [0.95, 0.98, 1.06], gLift: [0.05, 0.055, 0.085], gSplit: [0.15, 0.6, 0, 10] }) },
  // sunrise: a low pink-gold sun from the east, long shadows to the left, lilac shade, the lamps still faintly on
  { at: HOUR.sunrise, mood: { ...gold, sun: 6.2, sunCol: 0xffaa8c, sunAt: [46, 21, 15], sky: 0x98a8ea, ground: 0x6c5868, hemi: 1.4, exposure: 1.16, env: 0, lamps: 0.3, shadowLift: 0.12, clouds: 0.2, sheen: 0.8, dapple: { ...gold.dapple!, k: 0.8, core: 0.6, streak: DAWN_STREAK, cover: 0.05, pools: 1.6, pave: 0.6, drift: 0.8 }, water: { shallow: 0x58c0c0, deep: 0x1c5a78, sky: 0xd8a8b0 } },
    grade: plain({ gA: [1, 0.93, 0.15, 1], gWarm: [1.09, 0.97, 0.96], gCool: [0.95, 0.95, 1.14], gLift: [0.07, 0.05, 0.11] }) },
  { at: VEIL, mood: { ...veil, sunAt: [46, 21, 15], dapple: { ...noLeaves, streak: DAWN_STREAK } }, grade: veilGrade },
  { at: VEIL, mood: veil, grade: veilGrade },
  { at: HOUR.gold, mood: gold, grade: {} },
  // the storm over the harbor: flat grey-blue light
  { at: HOUR.storm, mood: { ...gold, sun: 2.6, sunCol: 0xd4dcea, sunAt: [-30, 36, 16], sky: 0x9db0cc, ground: 0x4c5464, hemi: 1.35, exposure: 1.02, dapple: noLeaves, glitter: 0.5, softShadow: 1.4, shadowLift: 0.3, clouds: 1, sheen: 0.4 },
    grade: plain({ gA: [1, 0.88, 0.15, 0.6], gWarm: [1, 1, 1], gCool: [0.95, 0.98, 1.05], gLift: [0.03, 0.04, 0.06] }) },
  { at: HOUR.clear, mood: gold, grade: {} },
  // sunset: a low red-orange sun from the west, long shadows to the right, violet shade. No lamps: the west road's go out as it comes (sim bend.ts)
  { at: HOUR.sunset, mood: { ...gold, sun: 5.4, sunCol: 0xffa468, sunAt: [-48, 20, 12], sky: 0xa49ccc, ground: 0x6e5054, hemi: 1.2, exposure: 1.12, env: 0, shadowLift: 0.08, clouds: 0.2, sheen: 0.8, dapple: { ...gold.dapple!, k: 0.8, core: 0.6, cover: 0.05, pools: 1.6, pave: 0.6, drift: 0.8 }, water: { shallow: 0x4a98a8, deep: 0x2a3c6a, sky: 0xe08a78 } },
    grade: plain({ gA: [1, 0.84, 0.15, 1], gWarm: [1.06, 0.99, 0.88], gCool: [0.96, 0.94, 1.1], gLift: [0.07, 0.045, 0.095] }) },
  // after it: the afterglow in the west, rose and slate, the lamps full
  { at: HOUR.dusk, mood: { ...gold, sun: 1.7, sunCol: 0xcfa4c0, sunAt: [-44, 28, 14], sky: 0x8290c8, ground: 0x584a60, hemi: 1.25, exposure: 1.1, env: 0, lamps: 0.7, dapple: noLeaves, glitter: 0.6, softShadow: 1.2, shadowLift: 0.3, clouds: 0, sheen: 0.3, water: { shallow: 0x4a7898, deep: 0x1c2c54, sky: 0xa87a98 } },
    grade: plain({ gA: [1, 0.82, 0.15, 1], gWarm: [1.05, 0.98, 0.95], gCool: [0.98, 0.95, 1.06], gLift: [0.06, 0.05, 0.085], gSplit: [0.15, 0.6, 0, 10] }) },
  // the night somebody walks about in: the camp's moon on the evening's side, a little brighter, since there is no fire to see by
  { at: HOUR.late, mood: { ...CAMP.mood, sun: 1.65, sunAt: [-42, 32, 14], hemi: 1.02, dapple: noLeaves }, grade: CAMP.grade },
];
/** The scenes whose hours go by, over the golden mood. */
export const SCENE_HOURS: ReadonlySet<string> = new Set(['opening', 'trip', 'trip2', 'trip3', 'trip4', 'trip5', 'trip6', 'stag']);
/** The hour in a scene of those whose world has no day of its own (sim day.ts). */
export const SCENE_HOUR: Readonly<Record<string, number>> = { stag: HOUR.night };
/** The way to the morning's sun, for the leaf shade baked for it. */
export const DAWN_SUN = LOOKS[1].mood.sunAt;
/** Is it the morning's sun that shines at `hour`? */
export const isDawn = (hour: number): boolean => hour < VEIL;

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const colA = new THREE.Color(), colB = new THREE.Color();
/** Two hex colours mixed as light. */
const mixHex = (a: number, b: number, k: number): number => (a === b ? a : colA.setHex(a).lerp(colB.setHex(b), k).getHex());

/** Mood `a`, `k` of the way to `b`: every number, colour and direction that an hour may change. */
function between(a: Mood, b: Mood, k: number): Mood {
  if (k <= 0 || a === b) return a;
  const n = (f: (m: Mood) => number | undefined): number => mix(f(a) ?? 0, f(b) ?? 0, k), c = (f: (m: Mood) => number): number => mixHex(f(a), f(b), k);
  const da = a.dapple!, db = b.dapple!, d = (f: 'k' | 'core' | 'streak' | 'cover' | 'pools' | 'pave' | 'drift'): number => mix(da[f] ?? 0, db[f] ?? 0, k);
  return {
    ...b,
    sun: n((m) => m.sun), sunCol: c((m) => m.sunCol), sunAt: a.sunAt.map((v, i) => mix(v, b.sunAt[i], k)) as [number, number, number],
    sky: c((m) => m.sky), ground: c((m) => m.ground), hemi: n((m) => m.hemi), env: n((m) => m.env), exposure: n((m) => m.exposure),
    clouds: n((m) => m.clouds), sheen: n((m) => m.sheen), lamps: n((m) => m.lamps), glitter: n((m) => m.glitter), shadowLift: n((m) => m.shadowLift), softShadow: n((m) => m.softShadow),
    dapple: { ...db, k: d('k'), core: d('core'), streak: d('streak'), cover: d('cover'), pools: d('pools'), pave: d('pave'), drift: d('drift') },
    water: { shallow: c((m) => m.water!.shallow), deep: c((m) => m.water!.deep), sky: c((m) => m.water!.sky) },
  };
}

/** The looks either side of `hour`, and how far it is from the first to the second, eased. */
function either(hour: number): { a: Look; b: Look; k: number } {
  let i = 0;
  while (i < LOOKS.length - 1 && LOOKS[i + 1].at <= hour) i++;
  const a = LOOKS[i], b = LOOKS[Math.min(i + 1, LOOKS.length - 1)], u = b.at > a.at ? Math.max(0, Math.min(1, (hour - a.at) / (b.at - a.at))) : 0;
  return { a, b, k: u * u * (3 - 2 * u) };
}
/**
 * A land's own daylight in place of the gold (land-look.ts): chalk and snow go sand-coloured in it. Its numbers over the gold's, so every
 * other hour is reached from it as from the gold, with the same sun to stand by; no leaf shade, since there is no wood; and hardly any grade.
 */
const landDay = (m: typeof MOODS.downs): Look => ({ at: HOUR.gold, mood: { ...gold, ...m, sunAt: gold.sunAt, sun: m.sun, dapple: noLeaves, water: gold.water, grade: gold.grade }, grade: { gA: [0, 1, 0.15, 1] } });
const LAND_DAY: Record<string, Look> = { chalk: landDay(MOODS.downs), pass: landDay(MOODS.mountain) };
/** A look as the land being drawn has it. */
const here = (l: Look): Look => (l.mood === gold ? LAND_DAY[landName()] ?? l : l);
/** The mood at `hour`. */
export function moodAt(hour: number): Mood { const { a, b, k } = either(hour); return between(here(a).mood, here(b).mood, k); }

const GRADES = ['gA', 'gWarm', 'gCool', 'gLift', 'gStoneCool', 'gStoneLift', 'gSplit'] as const;
/** The grade `k` of the way from look `a` to `b`, over the golden preset. */
function gradeOf(a: Look, b: Look, k: number): void {
  setGrade(gold.grade!);
  if (a.mood === gold && !(k > 0)) return;
  for (const g of GRADES) {
    const v = GRADE[g].value as THREE.Vector3 | THREE.Vector4, base = v.toArray(), from = a.grade[g] ?? base, to = b.grade[g] ?? base;
    v.fromArray(base.map((_, i) => mix(from[i], to[i], k)));
  }
}

/**
 * Set the stage's light to `hour`, over the golden mood that applyMood has put there; with `grade`, the colour grade too. Gives the mood
 * to stand the sun by.
 */
export function setHour(hour: number, st: MoodStage, grade: boolean): Mood {
  const { a, b, k } = either(hour);
  if (grade) gradeOf(here(a), here(b), k);
  return shine(moodAt(hour), st, isDawn(hour) ? DAWN_SUN : gold.sunAt);
}
/** Under a roof on a land of the golden mood, as the rooms of a made fight are (view3d/set-piece.ts): lamplight from well above, grey stone, no weather and no leaves. */
const UNDER: Look = { at: HOUR.gold, mood: { ...gold, sun: 2.5, sunCol: 0xffe2c4, sunAt: [-14, 40, 20], sky: 0x8f9ccc, ground: 0x4a4048, hemi: 1.15, exposure: 1.1, env: 0, dapple: noLeaves, glitter: 0, softShadow: 1.4, shadowLift: 0.2, clouds: 0, sheen: 0 }, grade: { gA: [0, 1, 0.15, 1] } };
/** As setHour, under that roof. */
export function setUnder(st: MoodStage, grade: boolean): Mood { if (grade) gradeOf(UNDER, UNDER, 0); return shine(UNDER.mood, st, UNDER.mood.sunAt); }

/** Put a mood's light on the stage, with the sun setting at `sets`. */
function shine(m: Mood, st: MoodStage, sets: Mood['sunAt']): Mood {
  const lv = MOOD.level, hemi = skyOf(st.scene);
  st.sun.intensity = m.sun * lv; st.sun.color.setHex(m.sunCol);
  if (hemi) { hemi.color.setHex(m.sky); hemi.groundColor.setHex(m.ground); hemi.intensity = m.hemi * lv; }
  st.scene.environmentIntensity = m.env;
  st.renderer.toneMappingExposure = m.exposure;
  st.sun.shadow.intensity = 1 - m.shadowLift!;
  const box = st.sun.shadow.camera, dp = m.dapple!;
  MOOD_U.mdSoft.value.x = m.softShadow! / (box.right - box.left);
  MOOD_U.mdSun.value.w = m.glitter!;
  MOOD_U.mdSunSet.value.fromArray(sets).normalize();
  MOOD_U.mdSunK.value = Math.min(1, m.sun / LEAST_SUN);
  MOOD_U.mdShade.value.x = dp.k; MOOD_U.mdShade.value.w = dp.core!;
  MOOD_U.mdDapple.value.set(dp.streak!, dp.pools!, dp.cover!, dp.width!);
  MOOD_U.mdDapPave.value.x = dp.pave!; MOOD_U.mdDapPave.value.z = optNum('drift', dp.drift! * MOOD.drift);
  WEATHER.dark.value = WEATHER_DEFAULTS.dark * m.clouds; WEATHER.sheen.value = WEATHER_DEFAULTS.sheen * m.sheen;
  plantLight(m, lv, MOOD_U.mdPlant.value);
  setWaterColours(m.water);
  return m;
}
