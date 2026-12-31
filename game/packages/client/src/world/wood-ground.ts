/**
 * The old wood's ground: leaves where its trees drop them and the wind takes them, and old stones in the mud of its
 * trodden places. Whichever stands higher shows, turf or leaf, stone or mud, so moss shows between the leaves and mud
 * lies between the stones. It ends a little way out from the giants. The picture (textures/land-wood.png) is laid out as the lands' own paintings are (land-look.ts
 * LAND_TILES_GLSL): forest floor, stones, the country's earth, each with its height in alpha. It stands in for the
 * country's earth tile, which is why it carries that earth too. why: code/2026-12-28-wood-ground
 */

/** What a map has to have for this ground: the wood's giant trees. No imports here: the build reads it (view3d/kit-art-for.ts). */
export const oldWood = (instances: readonly { p: string }[]): boolean => instances.some((i) => i.p.startsWith('setpiece.tree-old'));
const MOST = 32;
/** grWood: 1 while the map drawn has the old wood; grWoodAt: where its giants stand (x, y pairs, the first grWoodN of them). */
export const WOOD_U = { grWood: { value: 0 }, grWoodN: { value: 0 }, grWoodAt: { value: new Float32Array(MOST * 2) } };

/** Sets the ground for a map: of the old wood, round its giants, or not (null). Giants close together count as one where there are more than the shader holds. */
export function setWood(instances: readonly { p: string; x: number; y: number }[] | null): void {
  const all = (instances ?? []).filter((i) => i.p.startsWith('setpiece.tree-old'));
  let kept = all;
  for (let apart = 4; kept.length > MOST; apart *= 1.5) { kept = []; for (const t of all) if (!kept.some((k) => Math.hypot(k.x - t.x, k.y - t.y) < apart)) kept.push(t); }
  WOOD_U.grWood.value = kept.length ? 1 : 0;
  WOOD_U.grWoodN.value = kept.length;
  kept.forEach((t, k) => { WOOD_U.grWoodAt.value[k * 2] = t.x; WOOD_U.grWoodAt.value[k * 2 + 1] = t.y; });
}

/** Needs LAND_TILES_GLSL, and grWood (kit-ground.ts groundKindGlsl). */
export const WOOD_TILE_GLSL = `
// layer n of the wood's picture at p, a tile of it u across; its height in alpha
vec4 woodT(float n, vec2 p, float u) { vec4 c = landAt(n, p, u, 0.8, 0.38); c.a = (c.a - 0.12) / 0.88; return c; }
#ifndef GR_CARD
uniform int grWoodN;
uniform vec2 grWoodAt[${MOST}];
// 1 in the wood, 0 out in the open country with its own trees and roads
float woodNear(vec2 p) {
  float d = 1e4;
  for (int k = 0; k < grWoodN; k++) d = min(d, distance(p, grWoodAt[k]));
  return 1.0 - smoothstep(24.0, 44.0, d + (lwN(p * 0.12 + 31.0) - 0.5) * 12.0);
}
#endif
`;

/** In groundLawn, before the contact shade: `c` so far, `canopy` (0 to 1, under a tree), `old.z` (leaves lying), `bare` earth. */
export const WOOD_LAWN_GLSL = `
float wood = grWood > 0.5 ? woodNear(p) : 0.0;
if (wood > 0.0) {
  // where the wood drops its leaves: round the trees and where they blew to
  float drift = lwN(p * 0.33 + 12.0) * 0.6 + lwN(p * 0.9 + 48.0) * 0.4, w = clamp(max(canopy * 0.85, old.z) + (drift - 0.5) * 0.9 * smoothstep(0.0, 0.25, max(canopy, old.z)), 0.0, 1.0) * wood;
  // trodden or bare ground: old stones in mud
  float st = bare * smoothstep(0.42, 0.62, lwN(p * 0.21 + 91.0) * 0.7 + lwN(p * 0.7 + 7.0) * 0.3) * smoothstep(0.02, 0.2, max(canopy, old.z)) * wood;
  vec4 F = woodT(0.0, p, 5.0), S = woodT(1.0, p, 5.5);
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
}`;
