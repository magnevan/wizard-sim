/**
 * A trial (?mapsynth=1, or 0 to begin on today's ground): the old wood's forest floor and the stones in its trodden mud
 * grown with Mapsynth, over today's painted ground, switched while you play (mapsynth-strip.ts). Without the option the
 * ground's shaders carry none of this and the picture is never fetched. why: code/2026-12-28-mapsynth-trial
 */
import * as THREE from 'three';
import png from '../../../../content/generated/textures/land-mapsynth.png?url';
import packed from '../../../../content/generated/textures/land-mapsynth.ktx2?url';
import { onOption, opt, optOn } from '../dev-options';
import { loadPainted } from './tex-ktx2';

/** Whether this page carries the trial: the option was in the address at boot. */
export const MS_TRIAL = opt('mapsynth') !== null;
/** 1 while the grown ground shows. */
export const MS_U = { grMs: { value: 0 } };

let slot: { value: THREE.Texture | null } | null = null, today: THREE.Texture | null = null, atlas: THREE.Texture | null = null, asked = false;
/** Goes up when the ground's look changes, so its baked tiles are stale (view3d.ts bakeGround). */
export let msChanges = 0;

function apply(): void {
  const want = MS_TRIAL && !!slot && !!today && opt('mapsynth') === '1';
  if (want && !atlas) { if (!asked) { asked = true; void fetchAtlas(); } }
  const on = want && atlas ? 1 : 0;
  if (slot && today) slot.value = on ? atlas : today;
  if (on !== MS_U.grMs.value) { MS_U.grMs.value = on; msChanges++; }
}
async function fetchAtlas(): Promise<void> {
  try {
    const t = optOn('ktx2') ? await loadPainted('land-mapsynth', packed).catch(() => loadPainted('land-mapsynth', png)) : await loadPainted('land-mapsynth', png);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    atlas = t; apply();
  } catch (err) { asked = false; console.warn('the Mapsynth ground did not load', err); }
}
if (MS_TRIAL) onOption('mapsynth', apply);

/** A new map: `earth` is the ground shaders' earth picture, already today's. `wood`: it has the old wood's trees; the trial leaves every other land alone. */
export function msLand(earth: { value: THREE.Texture | null }, wood: boolean): void {
  if (!MS_TRIAL) return;
  slot = earth; today = wood ? earth.value : null;
  apply();
}
/** Whether this map can show the trial at all. */
export const msHere = (): boolean => !!today;
/** Whether the grown ground is on screen now (false while its picture is still coming). */
export const msShown = (): boolean => MS_U.grMs.value > 0;

/**
 * The atlas's layer n at p (0 forest floor, 1 stones in mud, 2 today's earth, which gives up its texture unit to the
 * atlas), its height in alpha.
 */
export const MS_TILE_GLSL = MS_TRIAL ? `
uniform float grMs;
vec4 msT(float n, vec2 p, float u) {
  const vec2 K = vec2(1.0, -512.0 / 1728.0);
  vec2 uv = p / u, gx = grDx / u * K, gy = grDy / u * K, q = uv * 0.8 + 0.35 * vec2(lwN(p * 0.31), lwN(p * 0.31 + 40.0)), b = floor(q), f = smoothstep(0.38, 0.62, fract(q));
  vec4 c = vec4(0.0);
  for (int k = 0; k < 4; k++) {
    vec2 o = vec2(float(k & 1), float(k >> 1)), m = mix(1.0 - f, f, o); float w = m.x * m.y;
    if (w < 0.01) continue;
    vec2 at = uv + lwH2(b + o + n * 17.0);
    c += w * textureGrad(grEarth, vec2(at.x, 1.0 - (n * 576.0 + 32.0 + fract(at.y) * 512.0) / 1728.0), gx, gy);
  }
  c.a = (c.a - 0.12) / 0.88;
  return c;
}` : '';
/** Opens groundEarthT's choice of picture. */
export const MS_EARTH_GLSL = MS_TRIAL ? 'grMs > 0.5 ? msT(2.0, p, tile).rgb : ' : '';
/** In groundLawn, before the contact shade: whichever stands higher shows, turf or litter, stone or mud. */
export const MS_LAWN_GLSL = MS_TRIAL ? `  #ifndef GR_CARD
  if (grMs > 0.5) {
    // where the wood drops its leaves: round the trees and where they blew to
    float drift = lwN(p * 0.33 + 12.0) * 0.6 + lwN(p * 0.9 + 48.0) * 0.4, w = clamp(max(canopy * 0.85, old.z) + (drift - 0.5) * 0.9 * smoothstep(0.0, 0.25, max(canopy, old.z)), 0.0, 1.0);
    // trodden or bare ground: old stones in mud
    float st = bare * smoothstep(0.42, 0.62, lwN(p * 0.21 + 91.0) * 0.7 + lwN(p * 0.7 + 7.0) * 0.3) * smoothstep(0.02, 0.2, max(canopy, old.z));
    vec4 F = msT(0.0, p, 5.0), S = msT(1.0, p, 5.5);
    float turfH = clamp(0.25 + 0.5 * (grTuftOn > 0.5 ? grTuftK - 0.4 : 0.5) + 0.35 * (lwN(p * 2.3 + 5.0) - 0.5), 0.0, 1.0);
    vec3 mud = vec3(0.050, 0.031, 0.019) * (0.8 + 0.4 * lwN(p * 5.0));
    float a = F.a * 1.15 + (w - 0.62) * 1.5, b = 0.28 + turfH * 0.6;
    c = mix(c * (1.0 - 0.45 * smoothstep(-0.3, -0.02, a - b)), F.rgb, smoothstep(-0.07, 0.07, a - b));   // (the turf is shaded where the litter lies over it)
    // mud fills the stones to a level that rises toward the edge of the patch, and is darkest where it stands wet against them
    float lvl = 0.28 + 0.75 * (1.0 - smoothstep(0.15, 0.95, st)) + 0.25 * (lwN(p * 0.8 + 63.0) - 0.5), up = S.a - lvl, stone = smoothstep(-0.03, 0.05, up);
    vec3 bed = mix(mud, mix(c, mud, 0.35), smoothstep(0.45, 0.6, lwN(p * 1.1 + 22.0)));
    vec3 sc = mix(bed * mix(1.0, 0.55, smoothstep(-0.25, 0.0, up)), S.rgb * mix(0.72, 1.0, smoothstep(0.0, 0.2, up)), stone);
    c = mix(c, sc, smoothstep(0.08, 0.3, st) * max(stone, smoothstep(0.2, 0.5, st)));
    grSheenK *= 1.0 - max(smoothstep(0.3, 0.7, w), st);
  }
  #endif
` : '';
