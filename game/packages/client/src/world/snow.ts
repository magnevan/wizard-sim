/**
 * Snow lying over part of the world (the academy's courtyard, once its main gate opens onto it): every lit surface there
 * whitens on its upper side, thinly by the gate and thicker toward the west, under a paler, cooler light. Read by every lit material through
 * kit-ground.ts cloudify, from the uniforms below (view3d/snow.ts sets them); with none lying it is one branch a pixel.
 * World points in u. why: code/2026-12-23-snow-in-every-material
 */
import * as THREE from 'three';

/** How many corners of the trodden way the shader takes. */
export const SNOW_WAY = 15;
/** Shared by every material: how much lies (0 none, 1 all of it), how far (u) from the gate it has come, and the gate's middle; the round yard it leaves alone; and x of the thin end and the thick end, z it thins out to the north from, and how far a wind has carried it out of the gate (0 to 1). */
export const SNOW_U = {
  snK: { value: new THREE.Vector4() },
  snYard: { value: new THREE.Vector3(0, 0, 1) },
  snEnds: { value: new THREE.Vector4(0, 1, 0, 0) },
  /** The timber quay: x of its outer edge, z of its south one, and its top's height; no quay far below everything. */
  snQuay: { value: new THREE.Vector3(0, 0, -1000) },
  /** The thaw: x and z of where it starts, how far (u) from there it has come (0: not begun), and how much warmer the sun is round that place. */
  snThaw: { value: new THREE.Vector4() },
  /** The quarry over the harbor, which it doesn't reach: x where the haul road is bare, x where it lies whole again, and the same of z to the south, over the cliff's face. */
  snPit: { value: new THREE.Vector4(-1e5, -1e5 + 1, 0, 1) },
  /** The way the harbor's people have fled up, trodden through it: x and z of its corners, from the quay on; and a box round it (x from, z from, x to, z to), empty where there's none. */
  snWay: { value: Array.from({ length: SNOW_WAY }, () => new THREE.Vector2()) },
  snWayBox: { value: new THREE.Vector4(0, 0, -1, -1) },
};

/** Does snow lie at scene point (x, z)? snowField's shape in the shader below, at ground height, without its soft edges. */
export function snowLies(x: number, z: number): boolean {
  const k = SNOW_U.snK.value, yard = SNOW_U.snYard.value, pit = SNOW_U.snPit.value, thaw = SNOW_U.snThaw.value;
  return k.x > 0.5 && x < k.z && z > SNOW_U.snEnds.value.z - 4 && Math.hypot(x - k.z, z - k.w) < k.y - 4 && Math.hypot(x - yard.x, z - yard.y) > yard.z + 0.6
    && (x > pit.y || z > pit.w) && (thaw.z <= 0 || Math.hypot(x - thaw.x, z - thaw.y) > thaw.z - 7);
}

/** Needs clN (drift-shade.ts NOISE_GLSL). */
export const SNOW_GLSL = /* glsl */ `
uniform vec4 snK, snEnds, snThaw, snPit, snWayBox; uniform vec3 snYard, snQuay; uniform vec2 snWay[${SNOW_WAY}];
// what the thaw has left of it at a point: all of it, 1, down to nothing
float snowLeft(vec3 wp) { return snThaw.z <= 0.0 ? 1.0 : smoothstep(snThaw.z - 14.0, snThaw.z, distance(wp.xz, snThaw.xy)); }
// where the cold is, 0 to 1: inside the gate's line (a lodge's roof on it included), out of the yard, as far as it has come
float snowField(vec3 wp) {
  if (snK.x <= 0.0) return 0.0;
  float e = snK.z + 6.0 * smoothstep(3.0, 4.5, wp.y);
  float f = 1.0 - smoothstep(e - 0.6, e + 0.4, wp.x);
  f *= smoothstep(snYard.z, snYard.z + 1.2, distance(wp.xz, snYard.xy)) * smoothstep(snEnds.z - 9.0, snEnds.z, wp.z);
  f *= max(smoothstep(snPit.x, snPit.y, wp.x), smoothstep(snPit.z, snPit.w, wp.z));
  return f * snK.x * snowLeft(wp) * (1.0 - smoothstep(snK.y - 9.0, snK.y, distance(wp.xz, snK.zw)));
}
float snHere = -1.0;   // snowField at this pixel once snowCover has worked it out, so that the light needn't again
// how trodden the snow is, 0 to 1: a wide track with a ragged edge, many feet one over the other
float snowTrod(vec3 wp) {
  if (wp.x < snWayBox.x || wp.z < snWayBox.y || wp.x > snWayBox.z || wp.z > snWayBox.w) return 0.0;
  float d = 1e4;
  for (int i = 0; i < ${SNOW_WAY - 1}; i++) { vec2 a = snWay[i], e = snWay[i + 1] - a, q = wp.xz - a; d = min(d, length(q - e * clamp(dot(q, e) / max(dot(e, e), 1e-4), 0.0, 1.0))); }
  if (d > 4.0) return 0.0;
  float feet = clN(wp.xz * 1.7 + 17.0) * 0.55 + clN(wp.xz * 4.7 + 3.0) * 0.45;
  return smoothstep(0.52, 0.86, feet + 0.50 * (1.0 - smoothstep(0.3, 3.2, d + 1.8 * (clN(wp.xz * 0.45 + 5.0) - 0.5)))) * (1.0 - smoothstep(2.0, 3.6, d));
}
float snTrod = 0.0;   // snowTrod at this pixel, for its colour
// how much of a surface facing up (its normal's y) is snow
float snowCover(vec3 wp, float up) {
  if (snK.x <= 0.0) return 0.0;
  float f = snowField(wp), out_ = 0.0;
  snHere = f;
  // blown out along the road: a thin scatter, less the further it got
  vec2 o = wp.xz - snK.zw;
  if (snEnds.w > 0.0 && o.x > -1.0 && o.x < 18.0) out_ = snEnds.w * smoothstep(-1.0, 0.0, o.x) * (1.0 - smoothstep(2.0, 18.0, o.x)) * (1.0 - smoothstep(2.0, 5.0 + 0.15 * o.x, abs(o.y))) * snowLeft(wp);
  if (f + out_ <= 0.0) return 0.0;
  float thick = smoothstep(snEnds.x, snEnds.y, wp.x);   // 0 at the gate, 1 at the stair
  float n = clN(wp.xz * 0.32 + 11.0) * 0.5 + clN(wp.xz * 1.1 + wp.y) * 0.3 + clN(wp.xz * vec2(2.2, 4.2) + 5.0) * 0.2;
  // the wind keeps the big open ground from lying even
  float lies = f * mix(0.56, 1.0, thick) * (1.0 - 0.3 * thick * smoothstep(0.35, 0.75, clN(wp.xz * 0.07 + 3.0)));
  // and sweeps the quay: streaks along its planks, thick by the wall and the stair, next to nothing along its edges, so its timber tells it from the ice
  // (out in the sea west of it, the waves keep it off the lighthouse's rock a little higher up: its lowest steps are bare)
  if (wp.x < snQuay.x - 0.3 && wp.x > snQuay.x - 20.0 && wp.z < snQuay.y - 45.0 && abs(wp.y - snQuay.z) < 0.35) lies *= 0.8;   // (the shore at the haul road's foot, in the cliff's lee: it drifts there)
  else if (wp.y < snQuay.z + (wp.x < snQuay.x - 20.0 ? 1.5 + 0.9 * clN(wp.xz * 0.9) : 0.4)) {
    float in_ = min((wp.x - snQuay.x) / 26.0, (snQuay.y - wp.z) / 13.0);
    lies = f * mix(0.14, 0.72, smoothstep(0.0, 1.0, in_));
    n = clN(wp.xz * vec2(0.09, 0.75) + 7.0) * 0.5 + clN(wp.xz * vec2(0.3, 2.6)) * 0.35 + clN(wp.xz * vec2(1.4, 5.0) + 5.0) * 0.15;
  }
  if (up > 0.6 && up <= 1.001) { snTrod = snowTrod(wp) * f; lies *= 1.0 - 0.8 * snTrod; }
  lies = max(lies, out_ * 0.42);
  float edge = 1.0 - lies * 1.12, c = smoothstep(edge - 0.16, edge + 0.2, n);
  float face = smoothstep(mix(0.45, 0.25, thick), mix(0.85, 0.6, thick), up + (n - 0.5) * 0.3);
  return max(c * face, 0.16 * f * (1.0 - face));   // (a rime on what stands upright)
}
// how wet the thaw leaves the quay's planks: damp all over, x, and puddles where the most snow lay, y
vec2 snowMelt(vec3 wp, float up) {
  if (snThaw.z <= 0.0 || up < 0.7 || abs(wp.y - snQuay.z) > 0.4 || wp.x < snQuay.x - 1.0 || wp.x > snQuay.x + 34.0) return vec2(0.0);
  float gone = 1.0 - snowLeft(wp), in_ = smoothstep(0.0, 1.0, min((wp.x - snQuay.x) / 26.0, (snQuay.y - wp.z) / 13.0));
  float n = clN(wp.xz * vec2(0.16, 0.5) + 31.0) * 0.6 + clN(wp.xz * vec2(0.6, 1.5) + 3.0) * 0.4;
  return gone * vec2(mix(0.45, 1.0, in_), smoothstep(0.60, 0.72, n + 0.08 * in_));
}
vec2 snWet = vec2(0.0);   // snowMelt at this pixel, for its light
const vec3 SNOW_WHITE = vec3(0.62, 0.77, 1.0);
`;
/** A lit surface's own colour, before its light (fragment stage, `normal` and `vViewPosition` in hand). */
export const SNOW_ALBEDO = /* glsl */ `if (snK.x > 0.0) {
  vec3 snW = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
  float sn = snowCover(snW, inverseTransformDirection(normal, viewMatrix).y);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))) * vec3(0.92, 1.0, 1.12), 0.35 * snHere);   // (what isn't covered is rimed: its colour paler)
  diffuseColor.rgb = mix(diffuseColor.rgb, SNOW_WHITE, sn);
  diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.33)) * vec3(0.46, 0.33, 0.23) + vec3(0.06, 0.038, 0.022), snTrod);   // (what is trodden is mud, on grass as on stone)
  snWet = snowMelt(snW, inverseTransformDirection(normal, viewMatrix).y);
  diffuseColor.rgb *= 1.0 - 0.28 * snWet.x - 0.42 * snWet.y;
  #ifdef STANDARD
  roughnessFactor = mix(mix(roughnessFactor, 0.95, sn), 0.16, max(0.6 * snWet.x, snWet.y)); metalnessFactor *= 1.0 - sn;
  #endif
}`;
/** The light there: the sun dimmed and cooled behind the snow, the sky brighter. At a world point `clW`. */
export const SNOW_LIGHT = /* glsl */ `if (snK.x > 0.0) { float snL = snHere < 0.0 ? snowField(clW) : snHere;
  reflectedLight.directDiffuse *= mix(vec3(1.0), vec3(0.13, 0.29, 0.72), snL); reflectedLight.directSpecular *= 1.0 - 0.7 * snL;
  reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(0.85, 1.3, 2.3), snL);
  reflectedLight.directDiffuse *= 1.0 + snThaw.w * (1.0 - smoothstep(3.0, 17.0, distance(clW.xz, snThaw.xy)));
  reflectedLight.indirectSpecular += snWet.y * vec3(0.10, 0.13, 0.17) * (0.3 + 0.9 * clN(clW.xz * vec2(0.4, 1.3) + 9.0)); }`;

/** Cards lit in their vertex stage (card-light.ts): how much snow each corner holds (`up` over 1: no feet tread on it), and the card whitened by it. */
export const SNOW_CARD = {
  pars: 'varying float vSnow;',
  vertex: '{ vec3 snV = (cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz); vSnow = 0.8 * snowCover(snV, 1.01); }',
  fragment: 'outgoingLight = mix(outgoingLight, vec3(0.42, 0.62, 0.98) * (0.45 + 1.1 * dot(outgoingLight, vec3(0.3, 0.6, 0.1))), vSnow);\n#include <opaque_fragment>',
};
