/**
 * Snow lying over part of the world (the academy's courtyard, once its main gate opens onto it): every lit surface there
 * whitens on its upper side, thinly by the gate and thicker toward the west, under a paler, cooler light. Read by every lit material through
 * kit-ground.ts cloudify, from the uniforms below (view3d/snow.ts sets them); with none lying it is one branch a pixel.
 * World points in u. why: code/2026-12-23-snow-in-every-material
 */
import * as THREE from 'three';

/** Shared by every material: how much lies (0 none, 1 all of it), how far (u) from the gate it has come, and the gate's middle; the round yard it leaves alone; and x of the thin end and the thick end, z it thins out to the north from, and how far a wind has carried it out of the gate (0 to 1). */
export const SNOW_U = {
  snK: { value: new THREE.Vector4() },
  snYard: { value: new THREE.Vector3(0, 0, 1) },
  snEnds: { value: new THREE.Vector4(0, 1, 0, 0) },
  /** The timber quay: x of its outer edge, z of its south one, and its top's height; no quay far below everything. */
  snQuay: { value: new THREE.Vector3(0, 0, -1000) },
  /** The quarry over the harbor, which it doesn't reach: x where the haul road is bare, x where it lies whole again, and the same of z to the south, over the cliff's face. */
  snPit: { value: new THREE.Vector4(-1e5, -1e5 + 1, 0, 1) },
};

/** Needs clN (drift-shade.ts NOISE_GLSL). */
export const SNOW_GLSL = /* glsl */ `
uniform vec4 snK, snEnds, snPit; uniform vec3 snYard, snQuay;
// where the cold is, 0 to 1: inside the gate's line (a lodge's roof on it included), out of the yard, as far as it has come
float snowField(vec3 wp) {
  if (snK.x <= 0.0) return 0.0;
  float e = snK.z + 6.0 * smoothstep(3.0, 4.5, wp.y);
  float f = 1.0 - smoothstep(e - 0.6, e + 0.4, wp.x);
  f *= smoothstep(snYard.z, snYard.z + 1.2, distance(wp.xz, snYard.xy)) * smoothstep(snEnds.z - 9.0, snEnds.z, wp.z);
  f *= max(smoothstep(snPit.x, snPit.y, wp.x), smoothstep(snPit.z, snPit.w, wp.z));
  return f * snK.x * (1.0 - smoothstep(snK.y - 9.0, snK.y, distance(wp.xz, snK.zw)));
}
float snHere = -1.0;   // snowField at this pixel once snowCover has worked it out, so that the light needn't again
// how much of a surface facing up (its normal's y) is snow
float snowCover(vec3 wp, float up) {
  if (snK.x <= 0.0) return 0.0;
  float f = snowField(wp), out_ = 0.0;
  snHere = f;
  // blown out along the road: a thin scatter, less the further it got
  vec2 o = wp.xz - snK.zw;
  if (snEnds.w > 0.0 && o.x > -1.0 && o.x < 18.0) out_ = snEnds.w * smoothstep(-1.0, 0.0, o.x) * (1.0 - smoothstep(2.0, 18.0, o.x)) * (1.0 - smoothstep(2.0, 5.0 + 0.15 * o.x, abs(o.y)));
  if (f + out_ <= 0.0) return 0.0;
  float thick = smoothstep(snEnds.x, snEnds.y, wp.x);   // 0 at the gate, 1 at the stair
  float n = clN(wp.xz * 0.32 + 11.0) * 0.5 + clN(wp.xz * 1.1 + wp.y) * 0.3 + clN(wp.xz * vec2(2.2, 4.2) + 5.0) * 0.2;
  // the wind keeps the big open ground from lying even
  float lies = f * mix(0.56, 1.0, thick) * (1.0 - 0.3 * thick * smoothstep(0.35, 0.75, clN(wp.xz * 0.07 + 3.0)));
  // and sweeps the quay: streaks along its planks, thick by the wall and the stair, next to nothing along its edges, so its timber tells it from the ice
  // (out in the sea west of it, the waves keep it off the lighthouse's rock a little higher up: its lowest steps are bare)
  if (wp.y < snQuay.z + (wp.x < snQuay.x - 20.0 ? 1.5 + 0.9 * clN(wp.xz * 0.9) : 0.4)) {
    float in_ = min((wp.x - snQuay.x) / 26.0, (snQuay.y - wp.z) / 13.0);
    lies = f * mix(0.14, 0.72, smoothstep(0.0, 1.0, in_));
    n = clN(wp.xz * vec2(0.09, 0.75) + 7.0) * 0.5 + clN(wp.xz * vec2(0.3, 2.6)) * 0.35 + clN(wp.xz * vec2(1.4, 5.0) + 5.0) * 0.15;
  }
  lies = max(lies, out_ * 0.42);
  float edge = 1.0 - lies * 1.12, c = smoothstep(edge - 0.16, edge + 0.2, n);
  float face = smoothstep(mix(0.45, 0.25, thick), mix(0.85, 0.6, thick), up + (n - 0.5) * 0.3);
  return max(c * face, 0.16 * f * (1.0 - face));   // (a rime on what stands upright)
}
const vec3 SNOW_WHITE = vec3(0.62, 0.77, 1.0);
`;
/** A lit surface's own colour, before its light (fragment stage, `normal` and `vViewPosition` in hand). */
export const SNOW_ALBEDO = /* glsl */ `if (snK.x > 0.0) {
  vec3 snW = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
  float sn = snowCover(snW, inverseTransformDirection(normal, viewMatrix).y);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))) * vec3(0.92, 1.0, 1.12), 0.35 * snHere);   // (what isn't covered is rimed: its colour paler)
  diffuseColor.rgb = mix(diffuseColor.rgb, SNOW_WHITE, sn);
  #ifdef STANDARD
  roughnessFactor = mix(roughnessFactor, 0.95, sn); metalnessFactor *= 1.0 - sn;
  #endif
}`;
/** The light there: the sun dimmed and cooled behind the snow, the sky brighter. At a world point `clW`. */
export const SNOW_LIGHT = /* glsl */ `if (snK.x > 0.0) { float snL = snHere < 0.0 ? snowField(clW) : snHere;
  reflectedLight.directDiffuse *= mix(vec3(1.0), vec3(0.13, 0.29, 0.72), snL); reflectedLight.directSpecular *= 1.0 - 0.7 * snL;
  reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(0.85, 1.3, 2.3), snL); }`;

/** Cards lit in their vertex stage (card-light.ts): how much snow each corner holds, and the card whitened by it. */
export const SNOW_CARD = {
  pars: 'varying float vSnow;',
  vertex: '{ vec3 snV = (inverse(viewMatrix) * vec4(-vViewPosition, 1.0)).xyz; vSnow = 0.8 * snowCover(snV, 1.0); }',
  fragment: 'outgoingLight = mix(outgoingLight, vec3(0.42, 0.62, 0.98) * (0.45 + 1.1 * dot(outgoingLight, vec3(0.3, 0.6, 0.1))), vSnow);\n#include <opaque_fragment>',
};
