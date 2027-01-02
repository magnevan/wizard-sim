/**
 * The lake's water (sim lake.ts): its face, the walls where it stands aside, the wave that is sent over the square, and the fish in it.
 *
 * All of it asks the same question as the sim, `air`: how far a point is inside a dry shape. The shapes are uniforms, so nothing is built
 * again as an arm swings: the face leaves out what is dry, and each shape brings a strip of wall along its whole outline that leaves out
 * whatever another shape has. How dark the water is follows from how much of it the eye looks through (`through`), so the wall
 * nearest the camera is clear over the lane that lies behind it. why: code/2026-12-29-dry-shapes-in-a-lake
 */
import * as THREE from 'three';
import { KIND, LAKE, LANDLORD, N_DRY, airAt, alive, dryNow, isLandlord, lakeX, lakeY, waveNow, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { UNFILM_GLSL } from './storm-wave';
import { filmIn, filmOut } from './storm-sea';
import { FX_U } from './fx/stage';

type Ground = (x: number, y: number) => THREE.Vector3;

/** Texels of the noise, which repeats every SPAN u. */
const TEX = 256, SPAN = 16;
/** r: soft lumps, g: finer ones, b: the bright net that the sun draws under water. */
export function waterNoise(): THREE.DataTexture {
  let seed = 7;
  const rnd = (): number => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  const lattice = (n: number): ((x: number, y: number) => number) => {
    const v = Float32Array.from({ length: n * n }, rnd), s = (t: number): number => t * t * (3 - 2 * t);
    return (x, y) => { const X = x * n, Y = y * n, i = Math.floor(X), j = Math.floor(Y), u = s(X - i), w = s(Y - j), g = (a: number, b: number): number => v[(a % n) + (b % n) * n]; return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - w) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * w; };
  };
  const [a, b, c, d] = [8, 16, 32, 64].map(lattice), N = 9, px = Float32Array.from({ length: N * N * 2 }, rnd), out = new Uint8Array(TEX * TEX * 4);
  for (let j = 0; j < TEX; j++) for (let i = 0; i < TEX; i++) {
    const x = i / TEX, y = j / TEX, X = (x + (b(x, y) - 0.5) * 0.035) * N, Y = (y + (b(y, x) - 0.5) * 0.035) * N;
    let near = 9, next = 9;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
      const ci = Math.floor(X) + p, cj = Math.floor(Y) + q, k = (((ci % N) + N) % N + (((cj % N) + N) % N) * N) * 2, r = Math.hypot(ci + px[k] - X, cj + px[k + 1] - Y);
      if (r < near) { next = near; near = r; } else if (r < next) next = r;
    }
    const o = (i + j * TEX) * 4;
    out[o] = 255 * (0.5 * a(x, y) + 0.3 * b(x, y) + 0.2 * c(x, y)); out[o + 1] = 255 * (0.55 * c(x, y) + 0.45 * d(x, y)); out[o + 2] = 255 * Math.exp(-(next - near) * 9); out[o + 3] = 255;
  }
  const t = new THREE.DataTexture(out, TEX, TEX);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/** u the walls lean out and in as they are held back; u of rounding at a lane's corners; u/s the water rushes up them; u its lip folds back over the lake. */
const WOB = 0.45, ROUND = 1.6, RUSH = 6, FOLD = 4.6;
/** u that a wall let go of slopes back over the lake, from its foot to where the lake is still whole. */
const SLUMP = 6;
const LIB = /* glsl */ `
// lA: where it starts and the way it goes; lB: 1 a box, 2 a disc; half as wide as it is open; how long; u torn open so far
// lC: s since it slammed shut (under 0: it hasn't); u/s its walls draw apart (under 0: together); rad/s it is swung round; how far its walls have been let go and slump (0 to 1)
uniform vec4 lA[${N_DRY}], lB[${N_DRY}], lC[${N_DRY}], lHigh[${LAKE.high.length}]; uniform vec2 lMid; uniform float lTop, lFloor, lTime; uniform sampler2D lNoise;
vec3 nz(vec2 p) { return texture2D(lNoise, p / ${SPAN.toFixed(1)}).rgb; }
float within(vec2 v) { return v.x >= 0.0 || v.y >= 0.0 ? min(v.x, v.y) : -length(v); }
float tipOf(vec4 b, float along) { return b.w < b.z ? clamp((b.w - along) / ${LAKE.tears.tip.toFixed(1)}, 0.0, 1.0) : 1.0; }
// (water that is let go doesn't come in like a ruler: here it is ahead, there behind)
float ragged(float slumps, float s) { return slumps < 0.01 ? 1.0 : 1.0 - 0.55 * slumps * texture2D(lNoise, vec2(s / 21.0, 0.37)).r; }
float outline(int k, vec2 p) {
  vec4 a = lA[k], b = lB[k]; float slumps = lC[k].w;
  vec2 d = p - a.xy; if (b.x > 1.5) return b.y * ragged(slumps, atan(d.y, d.x) * 8.0) - length(d);
  float along = dot(d, a.zw), L = min(b.z, b.w), h = b.y * tipOf(b, along) * ragged(slumps, along), R = min(${ROUND.toFixed(1)}, h);
  vec2 q = abs(vec2(along - L * 0.5, d.y * a.z - d.x * a.w)) - vec2(L * 0.5, h) + R;
  return R - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0);
}
float inShape(int k, vec2 p) { return lB[k].y < 0.05 ? -1000.0 : outline(k, p); }
// where along it (u) a point of the outline is
float alongOf(vec4 a, vec4 b, vec2 p) { return b.x > 1.5 ? atan(p.y - a.y, p.x - a.x) * 8.0 : dot(p - a.xy, a.zw); }
// u that the slope of water let go reaches back over the lake there: here more, there less, so that it has no ruler's edge
float reach(vec4 a, vec4 b, vec4 c, vec2 p) { return c.w < 0.01 ? 0.0 : ${SLUMP.toFixed(1)} * c.w * (0.65 + 0.7 * texture2D(lNoise, vec2(alongOf(a, b, p) / 17.0, 0.83)).r); }
// How high water that was let go stands (1: as the lake) at x of the way from its front to where the lake is whole: as when a dam breaks,
// a rolling front and a long hollow slope; once both fronts have met (c.x, s ago), it fills from there.
float slope(float x, vec4 c) { float full = c.x >= 0.0 ? 1.0 - exp(-c.x * 5.0) : 0.0; return full + (1.0 - full) * (0.15 * smoothstep(0.0, 0.05, x) + 0.85 * pow(clamp(x, 0.0, 1.0), 1.7)); }
// the height of the water at p, where shapes other than me slump
float level(int me, vec2 p) {
  float y = 1.0;
  for (int k = 0; k < ${N_DRY}; k++) { float far = reach(lA[k], lB[k], lC[k], p) * smoothstep(0.02, 0.35, lC[k].w) - 0.35; if (k == me || far < 0.05) continue; float s = -outline(k, p); if (s < far) y = min(y, slope(max(s, 0.0) / far, lC[k])); }
  return lFloor + (lTop - lFloor) * y;
}
// u that p is out on the shore: under 0, in the lake (sim lake.ts)
float shore(vec2 p) { vec2 q = (p - lMid) / vec2(${LAKE.a.toFixed(1)}, ${LAKE.b.toFixed(1)}); q *= q; return (sqrt(sqrt(dot(q, q))) - 1.0) * ${(LAKE.b * 0.9).toFixed(1)}; }
float onHigh(vec2 p) { float d = -1000.0; for (int n = 0; n < ${LAKE.high.length}; n++) d = max(d, within(min(p - lHigh[n].xy, lHigh[n].zw - p))); return d; }
float dryBut(int me, vec2 p) { float d = -1000.0; for (int k = 0; k < ${N_DRY}; k++) if (k != me) d = max(d, inShape(k, p)); return d; }
float air(vec2 p) { return dryBut(-1, p); }
// how far the wall leans into the dry here
float wob(vec2 p) { return ${WOB.toFixed(2)} * (texture2D(lNoise, p / 23.0 + lTime * vec2(0.031, 0.023)).r - 0.15) + 0.22 * (texture2D(lNoise, p / 9.0 - lTime * vec2(0.09, 0.06)).r - 0.5); }
// foam as it is up close: torn patches full of holes
float froth(vec2 q, float much) { float lump = nz(q * vec2(0.9, 0.55)).g * 0.6 + nz(q * 2.3 + 7.0).g * 0.4, holes = nz(q * 1.7 + 3.0).b; return smoothstep(1.0 - much, 1.18 - much, lump + 0.12 * holes); }
const vec3 DEEP = vec3(0.010, 0.250, 0.205), MID = vec3(0.030, 0.425, 0.330), PALE = vec3(0.360, 0.770, 0.560), FOAM = vec3(0.930, 0.980, 0.955);
`;
/** How many of those near the water are seen clear through it. */
const SEEN = 14;
/** Water that is looked through: what a pixel of it shows of the picture behind it (fx/stage.ts `through`). For fragment shaders, after LIB. */
const SEES = /* glsl */ `
// how much of each colour is left after a u of water, and the light that water throws back by itself, near and deep
const vec3 DIMS = vec3(0.42, 0.062, 0.098);
uniform vec4 lWho[${SEEN}];
// How much of the water at P stands before somebody on dry ground (lWho: their middle, and u round it), who is to be seen: 0 to 1
float window(vec3 P, vec3 V) { float k = 0.0; for (int n = 0; n < ${SEEN}; n++) { vec3 to = lWho[n].xyz - P; float r = lWho[n].w, along = dot(to, V); if (r > 0.0 && along > 0.0) k = max(k, 1.0 - smoothstep(r, r * 1.9, length(to - V * along))); } return k; }
uniform sampler2D uScene, uDepth; uniform vec2 uRes; uniform mat4 lSee, lSeen;
vec2 onPicture(vec3 p) { vec4 q = lSee * vec4(p, 1.0); return q.xy / q.w * 0.5 + 0.5; }
vec3 stands(vec2 uv) { vec4 q = lSeen * vec4(vec3(uv, texture2D(uDepth, uv).r) * 2.0 - 1.0, 1.0); return q.xyz / q.w; }
// the sun's light bent together on the ground under moving water: thin bright lines that wander
float caustic(vec2 p) {
  vec2 a = p * 0.55 + lTime * vec2(0.11, 0.07), b = p.yx * 0.47 + lTime * vec2(-0.08, 0.10) + 5.0; a += (nz(b * 0.7).rg - 0.5) * 1.6;
  float x = nz(a).r - nz(b).r, y = nz(a * 1.7 + 3.0).r - nz(b * 1.6 + 9.0).r;
  return 0.75 * pow(1.0 - min(1.0, abs(x) * 5.0), 3.0) + 0.45 * pow(1.0 - min(1.0, abs(y) * 5.0), 3.0);
}
// What the eye sees from P on the water (scene) along V, bent at a surface that looks along N: the ground and whoever stands on it, dimmer and
// greener with each u of water that their light comes through, down to them and up to the eye. wet: u of it on the way to the eye; ends: whether it comes out over dry ground.
vec3 looks(vec3 P, vec3 V, vec3 N, out float wet, out float ends) {
  vec3 R = refract(V, N, 0.752); if (dot(R, R) < 0.1) R = V; R.y = min(R.y, -0.10); R = normalize(R);
  float all = (P.y - lFloor) / -R.y, t = all; vec2 uv; vec3 S;
  for (int n = 0; n < 3; n++) { uv = onPicture(P + R * t); S = stands(uv); t = clamp(dot(S - P, R), 0.05, all); }
  uv = onPicture(P + R * t); S = stands(uv);
  // (whoever stands before the water or out of it isn't seen through it:
  // then it is the ground that is seen, from beside them if they hide the place)
  if (dot(S - P, V) < 0.0 || S.y > lTop + 0.05 || distance(S, P + R * t) > 1.2 + 0.2 * t) {
    t = all; S = P + R * t; uv = onPicture(S);
    for (int n = 0; n < 4; n++) if (stands(uv).y > lTop - 1.0) uv = mix(uv, gl_FragCoord.xy / uRes, 0.34);
  }
  // (the drawn walls lean out over the dry: there the water goes on to them)
  float lean = max(0.0, air(P.xz) + 0.35);
  float st = t / 10.0, dry = 0.0, over = 0.0; wet = 0.0; ends = 0.0;
  for (int n = 0; n < 10; n++) {
    float d = st * (float(n) + 0.5), w = 1.0 - smoothstep(-0.25, 0.25, air(P.xz + R.xz * d) - lean * exp(-0.35 * d));
    if (over < 0.5) { if (dry > 0.5 && w > 0.5) { over = 1.0; uv = onPicture(P + R * d); } else { wet += w * st; dry = max(dry, 1.0 - w); } }
  }
  ends = dry;
  vec3 c = texture2D(uScene, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
  float under = (1.0 - smoothstep(-0.3, 0.1, air(S.xz) - lean * exp(-0.35 * t))) * (1.0 - over), down = max(0.0, lTop - S.y) * under;
  c *= mix(vec3(1.0), (0.62 + 2.1 * caustic(S.xz + S.y * 0.5) * exp(-0.10 * down) * smoothstep(0.1, 1.0, down)) * exp(-DIMS * 0.85 * down), under);
  return c * exp(-DIMS * wet);
}
// its own light: bright and green in the shallows, dark where it is deep
vec3 glows(float wet, float broad, float ends) { return painted(mix(vec3(0.10, 0.60, 0.44), vec3(0.015, 0.300, 0.250), smoothstep(1.0, 8.0, wet + 3.0 * (broad - 0.5)))) * (1.0 - exp(-0.155 * wet)) * mix(1.0, 0.55, ends); }
// the sky in it, and the sun's glints
vec3 mirrors(vec3 V, vec3 N, float broad) {
  float f = 0.02 + 0.98 * pow(1.0 - clamp(dot(-V, N), 0.0, 1.0), 5.0); vec3 M = reflect(V, N), sun = normalize(vec3(-0.55, 0.62, -0.56));
  vec3 sky = painted(mix(vec3(0.98, 0.86, 0.66), vec3(0.45, 0.72, 0.86), smoothstep(0.05, 0.85, M.y + 0.35 * (broad - 0.5))));
  return sky * f * 1.6 + painted(vec3(1.0, 0.93, 0.74)) * (1.1 * pow(max(0.0, dot(M, sun)), 900.0) + 0.05 * pow(max(0.0, dot(M, sun)), 40.0));
}
`;
/** A shape's outline: aAt.x along one of its parts (0 to 1), aAt.y which part (0 and 1 its sides, 2 and 3 its ends, 4 to 7 its corners), into p, the way in n, and u along it s. */
const EDGE = /* glsl */ `
attribute vec3 aAt; uniform int lMe;
float edge(vec4 a, vec4 b, vec4 c, float x, float part, out vec2 p, out vec2 n) {
  vec2 u = a.zw, v = vec2(-u.y, u.x);
  if (b.x > 1.5) { float t = x * 6.2831853 + 1.5707963; n = -vec2(cos(t), sin(t)); p = a.xy - n * b.y * ragged(c.w, atan(-n.y, -n.x) * 8.0); return t * max(b.y, 8.0); }
  float L = min(b.z, b.w), h = max(b.y, c.x >= 0.0 ? 0.06 : 0.0), R = min(${ROUND.toFixed(1)}, min(h, L * 0.5)), far = 0.0, up = 0.0, s; vec2 m;
  if (part < 1.5) { s = part * 2.0 - 1.0; far = mix(R, L - R, x); up = s * h; m = vec2(0.0, -s); s = far + part * 37.0; }
  else if (part < 3.5) { float e = part - 2.0; far = L * e; up = (h - R) * (x * 2.0 - 1.0); m = vec2(1.0 - 2.0 * e, 0.0); s = up; }
  else { float q = part - 4.0, e = q > 1.5 ? 1.0 : 0.0, w = mod(q, 2.0) * 2.0 - 1.0, t = x * 1.5707963; m = -vec2((e * 2.0 - 1.0) * cos(t), w * sin(t)); far = mix(R, L - R, e) - m.x * R; up = w * (h - R) - m.y * R; s = far + up + t * 6.0; }
  up *= tipOf(b, far) * ragged(c.w, far); p = a.xy + u * far + v * up; n = u * m.x + v * m.y; return s;
}
// how wild the water is at a point of the edge: where a lane is being torn open, where it widens, where it is swung into the lake
float wild(vec4 a, vec4 b, vec4 c, vec2 p, vec2 n) {
  float along = dot(p - a.xy, a.zw), k = b.w < b.z + 12.0 && b.x < 1.5 ? exp(-max(0.0, b.w - along) / 7.0) : 0.0;
  k += clamp(c.y * 0.05, 0.0, 0.45);
  k += clamp(-dot(vec2(-(p - a.xy).y, (p - a.xy).x) * c.z, n) * 0.12, 0.0, 0.8);
  return k;
}
`;
const FACE_VERT = /* glsl */ `
varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`;
const FACE_FRAG = /* glsl */ `
varying vec3 vP;
${UNFILM_GLSL}${LIB}${SEES}
void main() {
  vec2 p = vP.xz; float a = air(p) - wob(p);
  if (a > 0.0 || shore(p) > 0.8 || level(-1, p) < lTop - 0.04) discard;
  vec3 V = normalize(vP - cameraPosition);
  // small waves over long ones; they tilt what is mirrored in it and bend what lies under it
  vec2 e = vec2(0.22, 0.0), q1 = p * 0.42 + lTime * vec2(0.17, 0.11), q2 = p.yx * 0.95 + lTime * vec2(-0.21, 0.16) + 3.1; float broad = nz(p * 0.21 + lTime * 0.06).r;
  vec2 tilt = vec2(nz(q1 - e.xy).r - nz(q1 + e.xy).r, nz(q1 - e.yx).r - nz(q1 + e.yx).r) * 0.55 + vec2(nz(q2 - e.yx).g - nz(q2 + e.yx).g, nz(q2 - e.xy).g - nz(q2 + e.xy).g) * 0.20;
  // where a lane has shut, rings run out from it and its foam drifts apart
  float after = 0.0;
  for (int k = 0; k < ${N_DRY}; k++) if (lC[k].x >= 0.0) {
    float ago = lC[k].x, s = -outline(k, p), d = s - 4.5 * ago; vec2 g = vec2(outline(k, p - e.xy) - outline(k, p + e.xy), outline(k, p - e.yx) - outline(k, p + e.yx)) / 0.44;
    tilt += g * 0.42 * exp(-0.75 * ago) * cos(d * 1.7) * exp(-d * d / 14.0);
    after = max(after, exp(-0.6 * ago) * (1.0 - smoothstep(0.4 + 2.0 * sqrt(ago), 1.6 + 3.4 * sqrt(ago), s)));
  }
  vec3 N = normalize(vec3(tilt.x, 1.0, tilt.y)); float wet, ends;
  vec3 col = looks(vP, V, N, wet, ends);
  col += glows(wet, broad, ends) + mirrors(V, N, broad);
  // what the edges throw back drifts away from them as torn foam
  float back = (1.0 - smoothstep(1.0, 8.5, -a)), lace = froth(p * 0.8 + lTime * vec2(0.1, -0.07), 0.52 * back * back);
  float h = onHigh(p) + 1.0, lump = nz(p * 1.5 + lTime * vec2(0.10, -0.07)).g, ashore = (1.0 - smoothstep(0.1, 0.7 + 0.9 * lump, -h)) * froth(p * 0.9 + lTime * 0.05, 0.44);
  float foam = clamp(max(max(lace * 0.75 * back, ashore * 0.55), after > 0.02 ? froth(p * 0.75 + lTime * vec2(0.12, 0.05), 0.68 * after) * 0.8 : 0.0), 0.0, 1.0);
  // in front of a dry lane there is less of it, and hardly any before somebody who stands there
  float who = window(vP, V); foam *= mix(1.0, 0.6, ends) * (1.0 - 0.9 * who);
  col = mix(col, texture2D(uScene, gl_FragCoord.xy / uRes + tilt * 0.006).rgb * exp(-DIMS * 0.9) + painted(MID) * 0.05, 0.85 * who);
  gl_FragColor = vec4(mix(col, painted(FOAM), foam * 0.92), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The wall (aAt.z 0 to 1, floor to brim) and its lip (1 to 2: up over the brim, back, and down on the lake). */
const WALL_VERT = /* glsl */ `
varying vec3 vP; varying vec2 vN; varying float vS, vH, vQ, vWild, vIn, vLoose;
${LIB}${EDGE}
void main() {
  vec4 a = lA[lMe], b = lB[lMe], c = lC[lMe]; vec2 p, n; float s = edge(a, b, c, aAt.x, aAt.y, p, n), h = aAt.z, deep = lTop - lFloor;
  float w = wild(a, b, c, p, n), loose = smoothstep(0.02, 0.35, c.w), far = reach(a, b, c, p);
  vec2 P0 = p; float y;
  p += n * wob(p);
  // surges run along it and up it, one behind the other
  float surge = texture2D(lNoise, vec2(s / 26.0 + lTime * 0.03, lTime * 0.14)).r, burst = smoothstep(0.50, 0.85, texture2D(lNoise, vec2(s / 11.0 - lTime * 0.05, lTime * 0.24)).g);
  // (a disc's strip begins and ends at its south, where its two ends must be alike)
  float seam = b.x > 1.5 ? smoothstep(0.0, 0.02, min(aAt.x, 1.0 - aAt.x)) : 1.0; surge = mix(0.45, surge, seam); burst *= seam;
  float crest = 0.5 + 1.3 * surge * surge + 0.9 * burst + 2.1 * w; crest *= (1.0 - 0.9 * loose) * (1.0 - 0.85 * smoothstep(-6.0, 0.0, shore(p)));
  if (h <= 1.0) {
    y = lFloor + deep * h;
    // it leans in below and bellies as it climbs; as the walls fall together their brims come first
    p += n * (0.5 * (1.0 - h) * (1.0 - h) + 0.30 * seam * sin(h * 7.0 - lTime * 4.5 + s * 0.35) * h * (1.0 - h) * 2.0);
    vQ = deep * h;
    // let go: its foot runs in and the rest sinks after it, and where two fronts meet a ridge is thrown up
    float x = 1.12 * pow(h, 1.5), off = far * x, met = c.x >= 0.0 ? smoothstep(0.02, 0.24, c.x) * exp(-pow(max(0.0, c.x - 0.24) / 0.42, 2.0)) : 0.0, at = alongOf(a, b, P0), heap = texture2D(lNoise, vec2(at / 15.0, 0.61)).g;
    float ys = lFloor + deep * slope(x, c) + 0.25 * sin(off * 2.6 + lTime * 9.0 + heap * 9.0) * x * max(0.0, 1.0 - x) * 4.0 * (1.0 - met) + met * (0.8 + 4.4 * heap * heap) * exp(-off * off / 0.9);
    p = mix(p, P0 + n * (wob(P0) * (1.0 - step(0.0, c.x)) + (0.9 * heap - 0.45 * smoothstep(0.5, 2.0, b.y) + 0.35 * (1.0 - smoothstep(0.0, 0.8, b.y))) * (1.0 - x)) - n * off, loose); y = mix(y, ys, loose); vQ = mix(vQ, off + 1.2 * deep * slope(x, c), loose);
  } else {
    float k = h - 1.0, fold = ${FOLD.toFixed(1)} * (0.55 + 0.35 * crest / 2.0);
    p += n * 0.35 * sin(k * 3.14159) * step(k, 0.35) - n * (fold * pow(k, 1.35) + far);
    y = lTop + 0.03 * min(1.0, k * 12.0) + crest * 6.75 * k * (1.0 - k) * (1.0 - k);
    vQ = deep + k * (fold + crest);
  }
  vIn = max(0.0, dot(p - P0, n)); vS = s; vH = h; vN = n; vWild = w; vLoose = loose; vP = vec3(p.x, y, p.y);
  // (one that isn't there)
  bool gone = (b.y < 0.05 && (c.x < 0.0 || c.w < 0.03 || h > 1.0)) || (b.x > 1.5 && aAt.y > 0.5);
  gl_Position = gone ? vec4(0.0, 0.0, -2.0, 1.0) : projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;
const WALL_FRAG = /* glsl */ `
uniform int lMe; varying vec3 vP; varying vec2 vN; varying float vS, vH, vQ, vWild, vIn, vLoose;
${UNFILM_GLSL}${LIB}${SEES}
void main() {
  vec3 V = normalize(vP - cameraPosition); bool lip = vH > 1.0;
  if (!lip && vLoose < 0.5 && dot(vN, V.xz) > 0.22) discard;                       // (from behind, it is the face that is seen)
  if (shore(vP.xz) > 0.4) discard;
  vec2 back = vP.xz - vN * 0.45;
  // (where two shapes meet, each wall goes on until the other's, which leans in as far as this one does)
  if (dryBut(lMe, vP.xz) > vIn + (lip ? 0.25 : 0.12 + 0.9 * vLoose) || onHigh(back) > -0.9 || vP.y > level(lMe, vP.xz) + (lip ? 2.5 : 0.25 + 6.0 * step(0.0, lC[lMe].x))) discard;
  // (what is thrown up is torn, the higher the more)
  float thrown = vP.y - lTop - 0.15;
  if (vLoose > 0.3 && !lip && thrown > 0.0 && texture2D(lNoise, vec2(vS * 0.16, thrown * 0.05 - lTime * 0.22)).g * 0.6 + texture2D(lNoise, vec2(vS * 0.45, thrown * 0.16 - lTime * 0.5)).g * 0.4 < 0.30 + 0.34 * smoothstep(0.0, 2.6, thrown)) discard;
  float deep = lTop - lFloor, k = max(0.0, vH - 1.0), t = lTime * ${RUSH.toFixed(1)} * (1.0 - 2.3 * step(0.5, vLoose));
  // everything on it runs the way the water goes: up the wall, over the brim and back over the lake
  vec2 q = vec2(vS, vQ - t), q2 = vec2(vS * 1.0 + 4.0, vQ - t * 1.45);
  float s1 = nz(vec2(q.x * 1.7, q.y * 0.20)).g, s2 = nz(vec2(q2.x * 3.1, q2.y * 0.30)).g, broad = nz(vec2(q.x * 0.6, q.y * 0.11) + 5.0).r;
  float e = 0.25, lit = (s1 - nz(vec2((q.x + e) * 1.7, q.y * 0.20)).g) * 1.6 + (s2 - nz(vec2((q2.x + e * 0.5) * 3.1, q2.y * 0.30)).g) * 0.9;
  float up = clamp(vQ / deep, 0.0, 1.0);
  vec3 col = mix(DEEP * 0.80, MID * 1.15, smoothstep(0.0, 1.0, up * 0.8 + (broad - 0.5) * 1.1));
  col = mix(col, PALE, clamp(smoothstep(0.50, 0.80, s1) * (0.18 + 0.45 * up) + smoothstep(0.55, 0.85, s2) * 0.30 * up, 0.0, 0.85));
  col *= 1.0 + clamp(lit, -0.45, 0.6);
  // white water: threads that are torn upward, thicker the higher they are, a solid brim, and lace where it falls back
  float much = lip ? mix(0.44, 0.34, k) + 0.34 * exp(-pow((k - 0.30) / 0.13, 2.0)) : 0.10 + 0.40 * up * up * up;
  much += 0.10 * clamp(vWild, 0.0, 1.0);
  // let go, it is white where it rolls over the ground and where it is thrown up, and clear on the slope behind
  vec4 c = lC[lMe]; float high = (vP.y - lFloor) / deep, churn = c.x >= 0.0 ? 0.80 * exp(-0.9 * c.x) : 0.66;
  much = mix(much, churn * (1.0 - 0.75 * smoothstep(0.10, 0.75, vH)) + 0.35 * smoothstep(1.02, 1.35, high), vLoose);
  float fine = nz(vec2(q2.x * 6.5, q2.y * 0.75) + 9.0).g, grain = nz(vec2(q.x * 5.0, q.y * 2.4)).g, bub = nz(vec2(q.x * 2.8, q.y * 1.6) + 2.0).b;
  float threads = smoothstep(1.02 - much, 1.16 - much, s1 * 0.50 + s2 * 0.36 + fine * 0.26) * (1.0 - 0.55 * bub * smoothstep(0.75, 0.35, much)), lump = froth(vec2(q.x * 1.2, q.y * 0.6), much) * (0.45 + 0.75 * nz(vec2(q.x * 4.0, q.y * 1.5)).g);
  float flung = lip ? clamp(vWild, 0.0, 1.0) : 0.0; threads *= (1.0 - 0.8 * vLoose) * (1.0 - 0.75 * flung); lump = max(lump, max(vLoose, flung) * froth(vec2(q.x * 0.9, q.y * 0.8), much));
  float foam = clamp(max(threads, lump * (lip ? 1.0 : 0.65 + 0.35 * vLoose)), 0.0, 1.0);
  foam = max(foam, (1.0 - smoothstep(0.0, 0.55 + 0.6 * s2, vQ)) * 0.75);          // (where it leaves the floor)
  // (its own grain, and the green of the water in its hollows)
  float body = clamp(0.62 + 0.75 * (grain - 0.35) + 0.45 * (fine - 0.45) + 0.18 * lit, 0.0, 1.0);
  vec3 white = painted(mix(mix(PALE, FOAM, 0.35), FOAM, body));
  if (lip) {
    // thin water with the sun behind it is bright green where it folds
    col = mix(PALE, MID, 0.6 * k) * (0.85 + 0.5 * s1) * (1.0 + clamp(lit, -0.4, 0.5));
    vec2 bent = clamp(gl_FragCoord.xy / uRes + vec2(lit, s2 - 0.5) * 0.030, vec2(0.001), vec2(0.999));
    vec3 clear = texture2D(uScene, bent).rgb * exp(-DIMS * 1.6) + painted(col) * 0.42;
    float alpha = max(foam, (1.0 - k) * 0.90) * (1.0 - smoothstep(0.50, 1.0, k + 0.45 * (s1 - 0.5))) * (1.0 - 0.92 * vLoose);
    // (where it is thrown up it is torn, not a sheet)
    alpha *= 1.0 - clamp(vWild, 0.0, 1.0) * smoothstep(0.70, 0.50, nz(vec2(q.x * 0.9, q.y * 0.45)).g * 0.6 + nz(vec2(q.x * 2.4, q.y * 1.3) + 3.0).g * 0.4 + 0.12 * (1.0 - k));
    // (and the sides of a lane that is torn open fray out before its tip, where they would end in a cut)
    vec4 a = lA[lMe], b = lB[lMe]; float ends = b.w < b.z + 12.0 && b.x < 1.5 && abs(dot(vN, a.zw)) < 0.5 ? min(b.z, b.w) - alongOf(a, b, vP.xz) : 99.0;
    alpha *= smoothstep(0.0, 1.0, (ends - 1.0) / 4.0 + 1.2 * nz(vec2(q.x * 1.3, q.y * 0.35)).g - 0.7);
    alpha *= 1.0 - 0.93 * window(vP, V);
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(mix(clear, white, foam), alpha);
  } else {
    // the wall is a window into the lake: what stands in there is bent by every rope of water that runs up it
    vec3 N = normalize(vec3(vN.x, 0.12, vN.y) + vec3(-vN.y, 0.0, vN.x) * clamp(lit, -0.6, 0.6) * 0.7);
    if (vLoose > 0.02) { vec3 M = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(M, V) > 0.0) M = -M; N = normalize(mix(N, normalize(M + vec3(s1 - 0.5, 0.0, s2 - 0.5) * 0.7), vLoose)); }
    float wet, ends;
    vec3 inside = looks(vP - vec3(vN.x, 0.0, vN.y) * 0.05, V, N, wet, ends) + glows(wet, broad, ends) * mix(0.45 + 1.0 * up, 1.0, vLoose) + mirrors(V, N, broad) * 0.12;
    float ropes = clamp(smoothstep(0.50, 0.80, s1) * (0.18 + 0.45 * up) + smoothstep(0.55, 0.85, s2) * 0.30 * up, 0.0, 0.85);
    gl_FragColor = vec4(mix(mix(inside, painted(col), (0.22 + 0.55 * ropes) * (1.0 - vLoose * (0.8 + 0.2 * smoothstep(0.35, 0.85, vH)))), white, foam), 1.0);
  }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Drops thrown off the brim, back over the lake: how many for each shape. aAt: which part of the outline, and two dice. */
const DROPS = 1400;
const DROP_VERT = /* glsl */ `
uniform float lPx; varying float vSee, vMist;
${LIB}${EDGE}
float dice(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec4 a = lA[lMe], b = lB[lMe], c = lC[lMe]; float id = aAt.z * 977.0, life = 1.0 + 0.7 * aAt.x, turn = lTime / life + aAt.z * 7.0, age = fract(turn) * life, go = floor(turn), d1 = dice(vec2(id, go)), d2 = dice(vec2(go, id + 3.0)), d3 = dice(vec2(id + 9.0, go + 5.0));
  vec2 p, n; float x = d1, part = b.x > 1.5 ? 0.0 : d2 > 0.5 ? 1.0 : 0.0;
  bool shut = b.y < 0.05;
  // while a lane is torn open most of them fly where the tear is
  float L = min(b.z, b.w); if (b.x < 1.5 && b.w < b.z + 12.0 && d3 < 0.8) x = clamp(1.0 - d1 * d1 * 16.0 / max(L, 1.0), 0.0, 1.0);
  edge(a, b, c, x, part, p, n);
  float w = wild(a, b, c, p, n) + (shut ? 1.6 : 0.0), vy = (3.0 + 4.5 * d3) * (1.0 + 0.9 * w), out2 = (1.2 + 3.6 * d2) * (1.0 + 0.6 * w);
  p += -n * out2 * age + vec2(-n.y, n.x) * (d1 - 0.5) * 3.0 * age;
  // (off the front that runs in over the ground, before it meets the other)
  bool front = c.w > 0.25 && !shut; if (front) { p += n * (out2 * 2.2 * age - 0.6); vy *= 0.75; }
  float y = (front ? lFloor + 0.5 : lTop + 0.4) + vy * age - 6.5 * age * age, floorAt = front ? lFloor : lTop;
  vMist = step(0.90, fract(aAt.z * 41.7)) * (shut ? 1.0 : 0.0);
  bool gone = (shut && (c.x < 0.0 || c.x > 1.2 || age > c.x + 0.05)) || y < floorAt - 0.1 || (!front && dryBut(lMe, p) > -0.3) || onHigh(p) > -0.8 || shore(p) > -0.5 || (w < 0.3 && d3 > 0.6 && !front);
  vSee = 1.0 - smoothstep(life * 0.7, life, age);
  vec4 at = viewMatrix * vec4(p.x, y, p.y, 1.0);
  gl_Position = gone ? vec4(0.0, 0.0, -2.0, 1.0) : projectionMatrix * at;
  gl_PointSize = (0.035 + 0.085 * d2 * d2 + 0.07 * w * d1 * d1 + vMist * (1.2 + 2.0 * age)) * lPx * projectionMatrix[1][1] / max(1.0, -at.z);
}`;
const DROP_FRAG = /* glsl */ `
varying float vSee, vMist; ${UNFILM_GLSL}
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard;
  gl_FragColor = vec4(painted(mix(vec3(0.93, 0.98, 0.955), vec3(0.50, 0.82, 0.66), smoothstep(-0.2, 0.9, q.y))), vSee * mix((1.0 - smoothstep(0.5, 1.0, r)) * 0.95, (1.0 - r) * (1.0 - r) * 0.07, vMist));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The wave, across (0 to 1) and along its section (0 the thin water far behind it, CREST its brim, 1 its foot in front): a long back, a brim thrown forward, a hollow face. */
const WAVE_HIGH = 4.6, CREST = 0.5;
const WAVE_VERT = /* glsl */ `
attribute vec3 aAt; uniform vec4 lWave; uniform vec3 lGo; uniform float lParts[${LANDLORD.wave.parts}]; varying vec3 vP, vW; varying float vQ;   // lWave: where it starts and the way it goes; lGo: u it has come, how far it has piled up, half as wide
${LIB}
void main() {
  float x = aAt.x, v = aAt.y, off = (x * 2.0 - 1.0) * lGo.z, part = x * ${LANDLORD.wave.parts.toFixed(1)} - 0.5, last = ${(LANDLORD.wave.parts - 1).toFixed(1)};
  float stands = mix(lParts[int(clamp(floor(part), 0.0, last))], lParts[int(clamp(floor(part) + 1.0, 0.0, last))], smoothstep(0.3, 0.7, fract(part)));
  float side = 1.0 - pow(abs(x * 2.0 - 1.0), 2.6), l = texture2D(lNoise, vec2(x * 0.8, lTime * 0.35)).r, spikes = smoothstep(0.45, 0.8, texture2D(lNoise, vec2(x * 2.3 + 0.3, lTime * 0.8)).g);
  float high = ${WAVE_HIGH.toFixed(1)} * lGo.y * stands * (0.30 + 0.70 * side) * (0.80 + 0.40 * l), f, y;
  if (v < ${CREST.toFixed(2)}) { float k = v / ${CREST.toFixed(2)}; f = -8.5 * (1.0 - k) * (0.35 + 0.65 * lGo.y); y = pow(k, 3.2); vQ = (k - 1.0) * 8.0 + 4.0; }
  else { float k = (v - ${CREST.toFixed(2)}) / ${(1 - CREST).toFixed(2)}, a = (k - 0.18) / 0.15, b = (k - 0.66) / 0.22; f = (1.35 * exp(-a * a) - 0.75 * exp(-b * b) + 0.8 * k * k * k * k) * (0.3 + 0.7 * lGo.y); y = 1.0 - pow(k, 1.4) + 0.22 * spikes * exp(-k * k * 60.0); vQ = 4.0 + k * 5.0; }
  float lag = (1.0 - side) * 2.2;
  vec2 u = lWave.zw, n = vec2(-u.y, u.x), p = lWave.xy + u * (lGo.x + f - lag) + n * off * (1.0 + 0.08 * (1.0 - y));
  vP = vec3(p.x, lFloor + 0.05 + y * high, p.y); vW = vec3(off, v, high);
  gl_Position = lGo.y < 0.01 ? vec4(0.0, 0.0, -2.0, 1.0) : projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;
const WAVE_FRAG = /* glsl */ `
varying vec3 vP, vW; varying float vQ; uniform vec3 lGo;
${UNFILM_GLSL}${LIB}${SEES}
void main() {
  float v = vW.y, tall = smoothstep(0.1, 1.2, vW.z), k = (v - ${CREST.toFixed(2)}) / ${(1 - CREST).toFixed(2)}, front = step(0.0, k), b = clamp(v / ${CREST.toFixed(2)}, 0.0, 1.0);
  // in front the water is drawn up the face to the brim; behind it runs after
  vec2 q = vec2(vW.x + 20.0, (front > 0.5 ? 9.0 - vQ : vQ) - lTime * 6.0);
  float s1 = nz(vec2(q.x * 1.7, q.y * 0.22)).g, s2 = nz(vec2(q.x * 3.1 + 4.0, q.y * 0.34)).g, fine = nz(vec2(q.x * 6.5, q.y * 0.8) + 9.0).g, grain = nz(vec2(q.x * 5.0, q.y * 2.4)).g;
  float up = front > 0.5 ? 1.0 - k : b;
  vec3 V = normalize(vP - cameraPosition), col = mix(DEEP * 0.9, MID * 1.25, clamp(up * 0.9 + (s1 - 0.5) * 0.8, 0.0, 1.0));
  col = mix(col, PALE, clamp(smoothstep(0.5, 0.8, s1) * (0.2 + 0.5 * up) + 0.35 * smoothstep(0.55, 0.95, up), 0.0, 0.9));
  float brim = exp(-pow((k - 0.10) / 0.16, 2.0)), foot = smoothstep(0.80, 0.97, k), much = 0.22 + 0.62 * brim + 0.70 * foot + (front < 0.5 ? 0.16 * b + 0.10 : 0.0);
  float foam = clamp(max(smoothstep(1.02 - much, 1.18 - much, s1 * 0.50 + s2 * 0.36 + fine * 0.26), froth(vec2(q.x, q.y * 0.6), much * 0.9)), 0.0, 1.0);
  float ends = 1.0 - smoothstep(0.78, 1.0, abs(vW.x) / lGo.z + 0.25 * (s1 - 0.5));
  float alpha = max(foam * 0.96, front > 0.5 ? 0.90 : mix(0.0, 0.88, smoothstep(0.25, 0.85, b))) * smoothstep(0.0, 0.25, b + 0.3 * (s1 - 0.5)) * tall * ends;
  if (alpha < 0.02) discard;
  float body = clamp(0.62 + 0.75 * (grain - 0.35) + 0.45 * (fine - 0.45), 0.0, 1.0);
  // (it stands on dry ground: what is behind it is seen through a u or two of it, bent by its ropes)
  vec2 bent = clamp(gl_FragCoord.xy / uRes + vec2(s1 - 0.5, s2 - 0.5) * 0.05, vec2(0.001), vec2(0.999));
  vec3 inside = texture2D(uScene, bent).rgb * exp(-DIMS * (1.0 + 2.5 * (1.0 - up))) + glows(3.0, s1, 0.0);
  gl_FragColor = vec4(mix(mix(inside, painted(col), 0.62), painted(mix(mix(PALE, FOAM, 0.35), FOAM, body)), foam), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Points of an outline: along a lane's side, across its end, round a corner, round a disc; and up its wall and over its lip. */
const ALONG = 200, ENDS = 8, CORNER = 6, ROUND_N = 240, UP = 16, OVER = 12;
/** A strip along parts of an outline, over heights from `h0` in `n` rows of 1 altogether. */
function strip(runs: readonly (readonly [part: number, n: number])[], h0: number, rows: number): THREE.BufferGeometry {
  const at: number[] = [], ix: number[] = [];
  for (const [part, n] of runs) {
    const from = at.length / 3;
    // (closer together near the arm, where a lane is looked at)
    for (let i = 0; i <= n; i++) for (let h = 0; h <= rows; h++) at.push(i / n, part, h0 + Math.max(h / rows, h0 ? 1e-4 : 0));
    for (let i = 0; i < n; i++) for (let h = 0; h < rows; h++) { const a = from + i * (rows + 1) + h, b = a + rows + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  return bare(at, ix);
}
function bare(at: number[], ix?: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(at.length), 3)); if (ix) g.setIndex(ix);
  return g;
}

/** s that rings and foam stay where a lane has shut. */
const RINGS = 5;

/** u/s that a square's edge goes at the most. */
const FILLS = 14;

/** Fish: how many, u long, the least and the most u under the face, u/s, and u of water they want round them. */
const FISH = { n: 46, long: 0.95, deep: [0.6, 2.6], speed: 0.9, room: 1.1 };

export class LakeWater {
  /** What swims in it, drawn with the world; and the water, in two scenes that go on it one after the other (fx/stage.ts `through`): the walls, then what is before them. */
  readonly group = tag(new THREE.Group(), 'ground');
  readonly through = [0, 1].map(() => { const s = new THREE.Scene(); s.name = 'lake-water'; return s; });
  private readonly u = {
    lA: { value: Array.from({ length: N_DRY }, () => new THREE.Vector4()) }, lB: { value: Array.from({ length: N_DRY }, () => new THREE.Vector4()) }, lC: { value: Array.from({ length: N_DRY }, () => new THREE.Vector4(-1, 0, 0, 0)) }, lPx: { value: 720 }, lHigh: { value: LAKE.high.map(() => new THREE.Vector4()) },
    lMid: { value: new THREE.Vector2() }, lTop: { value: 0 }, lFloor: { value: 0 }, lTime: { value: 0 }, lNoise: { value: waterNoise() }, wExposure: { value: 1 }, wUnfilmA: { value: filmOut }, wUnfilmB: { value: filmIn },
    uScene: FX_U.uScene, uDepth: FX_U.uDepth, uRes: FX_U.uRes, lSee: { value: new THREE.Matrix4() }, lSeen: { value: new THREE.Matrix4() },
    lWave: { value: new THREE.Vector4() }, lGo: { value: new THREE.Vector3() }, lParts: { value: Array.from({ length: LANDLORD.wave.parts }, () => 0) }, lWho: { value: Array.from({ length: SEEN }, () => new THREE.Vector4()) },
  };
  private readonly face: THREE.Mesh;
  private readonly walls: THREE.Mesh[];
  private readonly lips: THREE.Mesh[];
  private readonly drops: THREE.Points[];
  /** The strips that walls and lips are drawn with: a lane's, either side first, and a disc's. */
  private readonly strips: { box: THREE.BufferGeometry[]; ring: THREE.BufferGeometry[] };
  /** Each shape as it was drawn last: half as wide, u/s its walls go, where it points, how far they slump, and when it slammed shut (s, -9 never). */
  private readonly was = Array.from({ length: N_DRY }, () => ({ half: 0, rate: 0, a: 0, spin: 0, slumps: 0, shut: -9, t: 0 }));
  private readonly wave: THREE.Mesh;
  private readonly fish: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly up = new THREE.Vector3(0, 1, 0);

  constructor() {
    const mat = (vertexShader: string, fragmentShader: string, more: Record<string, THREE.IUniform> = {}, side: THREE.Side = THREE.DoubleSide): THREE.ShaderMaterial => new THREE.ShaderMaterial({ uniforms: { ...this.u, ...more }, vertexShader, fragmentShader, transparent: true, depthWrite: false, side });
    this.group.name = 'lake-water';
    this.face = new THREE.Mesh(new THREE.PlaneGeometry(LAKE.a * 2 + 8, LAKE.b * 2 + 8).rotateX(-Math.PI / 2), mat(FACE_VERT, FACE_FRAG));
    const lane = (far: 0 | 1): readonly (readonly [number, number])[] => [[far, ALONG], [1 - far, ALONG], [2, ENDS], [3, ENDS], [4, CORNER], [5, CORNER], [6, CORNER], [7, CORNER]], disc = [[0, ROUND_N]] as const;
    const box = [strip(lane(0), 0, UP), strip(lane(1), 0, UP), strip(lane(0), 1, OVER), strip(lane(1), 1, OVER)], ring = [strip(disc, 0, UP), strip(disc, 1, OVER)], dice = bare(Array.from({ length: DROPS }, (_, n) => [(n * 0.618) % 1, 0, (n * 0.3819 + 0.11) % 1]).flat());
    const per = <T>(make: (k: number) => T): T[] => Array.from({ length: N_DRY }, (_, k) => make(k));
    const wall = per((k) => mat(WALL_VERT, WALL_FRAG, { lMe: { value: k } }));
    const [walls, lips] = [0, 1].map((n) => per((k) => { return new THREE.Mesh(box[n * 2], wall[k]); }));
    this.strips = { box, ring };
    this.walls = walls; this.lips = lips;
    this.drops = per((k) => new THREE.Points(dice, mat(DROP_VERT, DROP_FRAG, { lMe: { value: k } })));
    const at: number[] = [], ix: number[] = [], A = 56, R = 36;
    for (let i = 0; i <= A; i++) for (let r = 0; r <= R; r++) at.push(i / A, r / R, 0);
    for (let i = 0; i < A; i++) for (let r = 0; r < R; r++) { const a = i * (R + 1) + r, b = a + R + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    this.wave = new THREE.Mesh(bare(at, ix), mat(WAVE_VERT, WAVE_FRAG));
    // a small fish seen from above and aside: a slim leaf with a tail
    const leaf = new THREE.Shape(); leaf.moveTo(0.5, 0); leaf.quadraticCurveTo(0.12, 0.17, -0.3, 0.02); leaf.lineTo(-0.5, 0.14); leaf.lineTo(-0.44, 0); leaf.lineTo(-0.5, -0.14); leaf.lineTo(-0.3, -0.02); leaf.quadraticCurveTo(0.12, -0.17, 0.5, 0);
    this.fish = new THREE.InstancedMesh(new THREE.ShapeGeometry(leaf, 5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xc9d3c0, side: THREE.DoubleSide }), FISH.n);
    this.face.renderOrder = 2; this.wave.renderOrder = 5;
    for (const o of this.walls) o.renderOrder = 1;
    for (const o of this.lips) o.renderOrder = 4;
    for (const o of this.drops) o.renderOrder = 6;
    for (const o of [this.face, ...this.walls, ...this.lips, ...this.drops, this.wave, this.fish]) {
      o.frustumCulled = o === this.face; o.raycast = () => {};
      if (o === this.fish) { this.group.add(o); continue; }
      o.onBeforeRender = (_r, _s, eye) => { this.u.lSee.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse); this.u.lSeen.value.copy(this.u.lSee.value).invert(); };
      this.through[this.walls.includes(o as THREE.Mesh) ? 0 : 1].add(o);
    }
  }

  /** Shape k's edge as it is to be drawn: how wide, how fast its walls go, how fast it is swung, and the slap when a lane has shut. */
  private edge(w: World, k: number, t: number, ox: number, oz: number): void {
    const d = dryNow(w, k), was = this.was[k], dt = t - was.t, A = this.u.lA.value[k], B = this.u.lB.value[k], C = this.u.lC.value[k], a = Math.atan2(d.uy, d.ux);
    const jumps = dt < 0 || dt > 0.25;
    was.t = t;
    // (a square that goes under all at once is seen to fill, and one that is there again to run dry)
    const half = d.kind === 2 && !jumps ? was.half + Math.max(-FILLS * dt, Math.min(FILLS * dt, d.half - was.half)) : d.half;
    if (dt > 1e-5) {
      const e = jumps ? 1 : 1 - Math.exp(-dt * 14), turn = ((a - was.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      was.rate += ((jumps ? 0 : (half - was.half) / dt) - was.rate) * e; was.spin += ((jumps || was.half < 0.05 ? 0 : turn / dt) - was.spin) * e;
      // (let go at once; held up again, the wall climbs back)
      const falls = jumps ? 0 : half < 0.05 && was.half >= 0.05 ? 1 : Math.min(1, Math.max(0, -was.rate / 1.2));
      was.slumps += (falls - was.slumps) * (jumps ? 1 : 1 - Math.exp(-dt * (falls > was.slumps ? 7 : t - was.shut < 0.5 ? 0 : 2.4)));
    }
    if (!jumps && was.half >= 0.05 && half < 0.05) was.shut = t; else if (half >= 0.05 || t < was.shut) was.shut = -9;
    const shut = t - was.shut < RINGS ? t - was.shut : -1;
    // (what has slammed shut stays where it was until its spray has fallen)
    if (half >= 0.05 || shut < 0) { A.set(d.x + ox, d.y + oz, d.ux, d.uy); B.set(d.kind, half, d.long, d.run); } else B.y = half;
    C.set(shut, was.rate, was.spin, was.slumps);
    was.half = half; was.a = a;
    // (nothing of it writes depth: a lane's far side is drawn before its near one)
    this.walls[k].geometry = d.kind === 2 ? this.strips.ring[0] : this.strips.box[A.z > 0 ? 0 : 1]; this.lips[k].geometry = d.kind === 2 ? this.strips.ring[1] : this.strips.box[A.z > 0 ? 2 : 3];
    const there = half >= 0.05; this.walls[k].visible = there || (shut >= 0 && was.slumps > 0.03); this.lips[k].visible = there; this.drops[k].visible = there || (shut >= 0 && shut < 1.8);
  }

  /** `floor`: the scene's height of the lake's floor. */
  sync(w: World, alpha: number, ground: Ground, floor: number, exposure: number, px: number): void {
    const u = this.u, t = (w.clock[0] + alpha) / 60, o = ground(0, 0), ox = o.x, oz = o.z, lx = lakeX(w, 0), ly = lakeY(w, 0), mx = ox + lx, mz = oz + ly;
    u.lMid.value.set(mx, mz); u.lFloor.value = floor; u.lTop.value = floor + LAKE.deep; u.lTime.value = t; u.wExposure.value = exposure; u.lPx.value = px / 2;
    LAKE.high.forEach(([x1, y1, x2, y2], n) => u.lHigh.value[n].set(x1 + mx, y1 + mz, x2 + mx, y2 + mz));
    for (let k = 0; k < N_DRY; k++) this.edge(w, k, t, ox, oz);
    // (the wizards first, then whoever is after them)
    let n = 0; const b = w.bodies;
    for (let i = 0; i < b.kind.length && n < SEEN; i++) if (b.kind[i] !== KIND.none && alive(w, i) && !isLandlord(w, i) && Math.abs(b.x[i] - lx) < LAKE.a + 4 && Math.abs(b.y[i] - ly) < LAKE.b + 4 && airAt(w, b.x[i], b.y[i]) > 0) u.lWho.value[n++].set(b.x[i] + ox, ground(b.x[i], b.y[i]).y + 1.5, b.y[i] + oz, 1.5 + b.r[i] * 0.7);
    for (; n < SEEN; n++) u.lWho.value[n].w = 0;
    this.face.position.set(mx, floor + LAKE.deep, mz);
    const wave = waveNow(w);
    this.wave.visible = !!wave;
    if (wave) {
      u.lWave.value.set(wave.x + ox, wave.y + oz, wave.ux, wave.uy); u.lGo.value.set(wave.gone + (wave.gone ? (LANDLORD.wave.speed * alpha) / 60 : 0), wave.piled * wave.piled * (3 - 2 * wave.piled), LANDLORD.wave.half + 0.6);
      for (let p = 0; p < LANDLORD.wave.parts; p++) { const v = u.lParts.value; v[p] += ((wave.parts & (1 << p) ? 1 : 0) - v[p]) * 0.3; }
    } else u.lParts.value.fill(1);
    for (let n = 0; n < FISH.n; n++) {
      // each goes round a slow loop of its own, and isn't seen where there is no water
      const a = n * 2.399, r = 0.2 + 0.75 * Math.sqrt((n + 0.5) / FISH.n), way = n % 2 ? 1 : -1, c = t * FISH.speed * (0.7 + 0.5 * ((n * 0.37) % 1)) * way, L = 2 + (n % 5), cx = lx + Math.cos(a) * LAKE.a * r * 0.92, cy = ly + Math.sin(a) * LAKE.b * r * 0.92;
      const x = cx + Math.cos(c / L + a) * L * 1.7, y = cy + Math.sin(c / L + a) * L, dx = -Math.sin(c / L + a) * 1.7 * way, dy = Math.cos(c / L + a) * way, room = -airAt(w, x, y), k = Math.max(0, Math.min(1, (room - 0.3) / FISH.room));
      this.p.set(x + ox, floor + LAKE.deep - FISH.deep[0] - (FISH.deep[1] - FISH.deep[0]) * ((n * 0.71) % 1), y + oz); this.q.setFromAxisAngle(this.up, -Math.atan2(dy, dx) + 0.22 * Math.sin(t * 9 + n)); this.s.setScalar(FISH.long * k * (0.75 + 0.5 * ((n * 0.61) % 1)));
      this.fish.setMatrixAt(n, this.m.compose(this.p, this.q, this.s));
    }
    this.fish.instanceMatrix.needsUpdate = true;
  }
}
