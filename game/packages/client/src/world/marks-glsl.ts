/**
 * What the ground's marks (spell-marks.ts) tell the plants that stand on them: whether they are singed, white with frost or fresh
 * with Life where they stand, and how a blow near by bends them. Read in the plants' vertex stage. Only drawing.
 */
import * as THREE from 'three';

/** Texels to a u, and squares (u) across, of the picture of the marks. */
export const MARKS = { tk: 8, side: 96 } as const;
/** u/s a blow's front runs out over the plants; s they lie before they get up; how many blows at once. */
export const BLOW = { runs: 20, lies: 0.45, rises: 1.3, max: 4 } as const;

const none = new THREE.DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true;
const level = new THREE.DataTexture(new Float32Array([-1000]), 1, 1, THREE.RedFormat, THREE.FloatType); level.needsUpdate = true;
export const MARKS_U = {
  /** The picture: R burnt, G frost, B Life's flowers, A earth torn up; and the ground's height (u) under each square. */
  mkTex: { value: none as THREE.Texture }, mkLow: { value: level as THREE.Texture },
  /** The middle of what the picture holds (scene x, z), u out from it that may be read, and 1 where there are marks at all. */
  mkAt: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** The last blows: where (scene x, z), how far out (u), how hard (0: none); and s since each. */
  mkBlow: { value: Array.from({ length: BLOW.max }, () => new THREE.Vector4(0, 0, 1, 0)) }, mkAge: { value: new THREE.Vector4() },
};
const side = MARKS.side.toFixed(1);
export const MARKS_GLSL = /* glsl */ `
uniform sampler2D mkTex; uniform sampler2D mkLow; uniform vec4 mkAt; uniform vec4 mkBlow[${BLOW.max}]; uniform vec4 mkAge;
// R burnt, G frost, B flowers, A torn, at a scene point y u high: none of it reaches the top of a tall tree
vec4 marksAt(vec3 p) {
  if (mkAt.w < 0.5 || max(abs(p.x - mkAt.x), abs(p.z - mkAt.y)) > mkAt.z) return vec4(0.0);
  vec4 m = textureLod(mkTex, p.xz / ${side}, 0.0);
  if (m.r + m.g + m.b < 0.01) return vec4(0.0);
  // (the longer a fire burns at its foot, the further up a tree the heat gets; frost climbs a little less)
  float up = p.y - textureLod(mkLow, p.xz / ${side}, 0.0).r, top = 2.6 + 6.5 * max(m.r, 0.7 * m.g);
  m.g *= 1.0 - 0.45 * smoothstep(1.2, 3.0, up);   // (a crown white all over would be the brightest thing in the view)
  return m * (1.0 - smoothstep(0.45 * top, top, up));
}
// how a blow lays the plants at p: xy the way they lean (up to 1), z how flat
vec3 blowAt(vec2 p) {
  vec3 o = vec3(0.0);
  for (int i = 0; i < ${BLOW.max}; i++) {
    vec4 b = mkBlow[i]; if (b.w <= 0.0) continue;
    vec2 v = p - b.xy; float d = length(v); if (d > b.z) continue;
    float t = mkAge[i] - d / ${BLOW.runs.toFixed(1)}; if (t <= 0.0) continue;
    float k = b.w * (1.0 - smoothstep(0.55, 1.0, d / b.z)) * smoothstep(0.0, 0.07, t) * exp(-max(0.0, t - ${BLOW.lies.toFixed(2)}) * ${BLOW.rises.toFixed(2)}) * (1.0 + 0.22 * sin(t * 13.0 + d) * exp(-1.6 * t));
    o.xy += v / max(d, 0.05) * k; o.z = max(o.z, k);
  }
  float l = length(o.xy); if (l > 1.0) o.xy /= l;
  return o;
}
`;
/** GLSL, for the fragment stage: a plant's colour with what marksAt found where it stands. */
export const MARKED_GLSL = /* glsl */ `
// what is burnt, once it's lit: a warm grey, k 0 to 1, or the sky's blue in a shadow would turn it navy
vec3 ashen(vec3 lit, float k) { return mix(lit, dot(lit, vec3(0.3, 0.59, 0.11)) * vec3(1.12, 1.0, 0.72), k); }
// what is white with frost, once it's lit: cold in any light, or an evening sun would turn it to sand; paler in a shadow, where the sky would make it royal blue
vec3 frosty(vec3 lit, float k) { float l = dot(lit, vec3(0.3, 0.59, 0.11)); return mix(lit, l * mix(vec3(0.90, 0.99, 1.10), vec3(0.72, 0.94, 1.14), smoothstep(0.02, 0.3, l)), k); }
vec3 markedLit(vec3 lit, vec4 m) { return frosty(ashen(lit, 0.35 * smoothstep(0.3, 0.5, m.r) + 0.57 * smoothstep(0.5, 0.75, m.r)), 0.92 * smoothstep(0.1, 0.5, m.g)); }
vec3 marked(vec3 c, vec4 m) {
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(c, vec3(0.02, 0.012, 0.0) + l * vec3(1.45, 1.0, 0.42), 0.85 * smoothstep(0.05, 0.3, m.r));   // (dry, then brown, then burnt)
  c = mix(c, vec3(0.012, 0.008, 0.004) + l * vec3(0.72, 0.44, 0.22), 0.95 * smoothstep(0.3, 0.55, m.r));
  c = mix(c, vec3(0.022, 0.022, 0.020) + min(l, 0.3) * vec3(0.20, 0.18, 0.13), 0.97 * smoothstep(0.55, 0.8, m.r));
  c = mix(c, vec3(0.58, 0.64, 0.70) * (0.45 + 0.75 * smoothstep(0.0, 0.30, l)) + l * 0.5, 0.85 * smoothstep(0.1, 0.6, m.g));
  return mix(c, c * vec3(1.05, 1.18, 0.95) + l * vec3(0.04, 0.10, 0.0), 0.8 * smoothstep(0.2, 0.7, m.b));
}
`;
