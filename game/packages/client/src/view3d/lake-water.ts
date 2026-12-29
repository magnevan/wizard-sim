/**
 * The lake's water (sim lake.ts): its face, the walls where it stands aside, the wave that is sent over the square, and the fish in it.
 *
 * All of it asks the same question as the sim, `air`: how far a point is inside a dry shape. The shapes are uniforms, so nothing is built
 * again as an arm swings: the face leaves out what is dry, and each shape brings a strip of wall along its whole outline that leaves out
 * whatever another shape has. How dark the water is follows from how much of it the eye looks through (`through`), so the wall
 * nearest the camera is clear over the lane that lies behind it. why: code/2026-12-29-dry-shapes-in-a-lake
 */
import * as THREE from 'three';
import { LAKE, LANDLORD, N_DRY, airAt, dryNow, waveNow, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { UNFILM_GLSL } from './storm-wave';
import { filmIn, filmOut } from './storm-sea';

type Ground = (x: number, y: number) => THREE.Vector3;

/** Texels of the noise, which repeats every SPAN u. */
const TEX = 256, SPAN = 16;
/** r: soft lumps, g: finer ones, b: the bright net that the sun draws under water. */
function noise(): THREE.DataTexture {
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
const WOB = 0.45, ROUND = 1.6, RUSH = 9, FOLD = 4.6;
const LIB = /* glsl */ `
// lA: where it starts and the way it goes; lB: 1 a box, 2 a disc; half as wide as it is open; how long; u torn open so far
// lC: s since it slammed shut (under 0: it hasn't); u/s its walls draw apart (under 0: together); rad/s it is swung round; free
uniform vec4 lA[${N_DRY}], lB[${N_DRY}], lC[${N_DRY}], lHigh[${LAKE.high.length}]; uniform vec2 lMid; uniform float lTop, lFloor, lTime; uniform sampler2D lNoise;
vec3 nz(vec2 p) { return texture2D(lNoise, p / ${SPAN.toFixed(1)}).rgb; }
float within(vec2 v) { return v.x >= 0.0 || v.y >= 0.0 ? min(v.x, v.y) : -length(v); }
float tipOf(vec4 b, float along) { return b.w < b.z ? clamp((b.w - along) / ${LAKE.tears.tip.toFixed(1)}, 0.0, 1.0) : 1.0; }
float inShape(int k, vec2 p) {
  vec4 a = lA[k], b = lB[k]; if (b.y < 0.05) return -1000.0;
  vec2 d = p - a.xy; if (b.x > 1.5) return b.y - length(d);
  float along = dot(d, a.zw), L = min(b.z, b.w), h = b.y * tipOf(b, along), R = min(${ROUND.toFixed(1)}, h);
  vec2 q = abs(vec2(along - L * 0.5, d.y * a.z - d.x * a.w)) - vec2(L * 0.5, h) + R;
  return R - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0);
}
float onHigh(vec2 p) { float d = -1000.0; for (int n = 0; n < ${LAKE.high.length}; n++) d = max(d, within(min(p - lHigh[n].xy, lHigh[n].zw - p))); return d; }
float dryBut(int me, vec2 p) { float d = -1000.0; for (int k = 0; k < ${N_DRY}; k++) if (k != me) d = max(d, inShape(k, p)); return d; }
float air(vec2 p) { return dryBut(-1, p); }
// how far the wall leans into the dry here
float wob(vec2 p) { return ${WOB.toFixed(2)} * (texture2D(lNoise, p / 23.0 + lTime * vec2(0.031, 0.023)).r - 0.15) + 0.22 * (texture2D(lNoise, p / 9.0 - lTime * vec2(0.09, 0.06)).r - 0.5); }
// u of water that the eye looks through from P (scene) along V (unit, downward) to the floor, and whether it ends on dry ground there
vec2 through(vec3 P, vec3 V) {
  float all = max(0.0, (P.y - lFloor) / max(0.15, -V.y)), wet = 0.0, st = all / 9.0;
  for (int n = 0; n < 9; n++) { vec2 q = P.xz + V.xz * st * (float(n) + 0.5); wet += 1.0 - smoothstep(-0.1, 0.35, air(q)); }
  return vec2(wet * st, smoothstep(0.0, 1.2, air(P.xz + V.xz * all)));
}
// foam as it is up close: torn patches full of holes
float froth(vec2 q, float much) { float lump = nz(q * vec2(0.9, 0.55)).g * 0.6 + nz(q * 2.3 + 7.0).g * 0.4, holes = nz(q * 1.7 + 3.0).b; return smoothstep(1.0 - much, 1.18 - much, lump + 0.12 * holes); }
const vec3 DEEP = vec3(0.012, 0.270, 0.165), MID = vec3(0.040, 0.430, 0.275), PALE = vec3(0.360, 0.770, 0.560), FOAM = vec3(0.930, 0.980, 0.955);
`;
/** A shape's outline: aAt.x along one of its parts (0 to 1), aAt.y which part (0 and 1 its sides, 2 and 3 its ends, 4 to 7 its corners), into p, the way in n, and u along it s. */
const EDGE = /* glsl */ `
attribute vec3 aAt; uniform int lMe;
float edge(vec4 a, vec4 b, vec4 c, float x, float part, out vec2 p, out vec2 n) {
  vec2 u = a.zw, v = vec2(-u.y, u.x);
  if (b.x > 1.5) { float t = x * 6.2831853; n = -vec2(cos(t), sin(t)); p = a.xy - n * b.y; return t * max(b.y, 8.0); }
  float L = min(b.z, b.w), h = max(b.y, c.x >= 0.0 ? 0.06 : 0.0), R = min(${ROUND.toFixed(1)}, min(h, L * 0.5)), far = 0.0, up = 0.0, s; vec2 m;
  if (part < 1.5) { s = part * 2.0 - 1.0; far = mix(R, L - R, x); up = s * h; m = vec2(0.0, -s); s = far + part * 37.0; }
  else if (part < 3.5) { float e = part - 2.0; far = L * e; up = (h - R) * (x * 2.0 - 1.0); m = vec2(1.0 - 2.0 * e, 0.0); s = up; }
  else { float q = part - 4.0, e = q > 1.5 ? 1.0 : 0.0, w = mod(q, 2.0) * 2.0 - 1.0, t = x * 1.5707963; m = -vec2((e * 2.0 - 1.0) * cos(t), w * sin(t)); far = mix(R, L - R, e) - m.x * R; up = w * (h - R) - m.y * R; s = far + up; }
  up *= tipOf(b, far); p = a.xy + u * far + v * up; n = u * m.x + v * m.y; return s;
}
// how wild the water is at a point of the edge: where a lane is being torn open, where its walls fall in, where it is swung into the lake
float wild(vec4 a, vec4 b, vec4 c, vec2 p, vec2 n) {
  float along = dot(p - a.xy, a.zw), k = b.w < b.z + 12.0 && b.x < 1.5 ? exp(-max(0.0, b.w - along) / 7.0) : 0.0;
  k += clamp(abs(c.y) * 0.05, 0.0, 0.9);
  k += clamp(-dot(vec2(-(p - a.xy).y, (p - a.xy).x) * c.z, n) * 0.12, 0.0, 0.8);
  return k;
}
`;
const FACE_VERT = /* glsl */ `
varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`;
const FACE_FRAG = /* glsl */ `
varying vec3 vP;
${LIB}${UNFILM_GLSL}
void main() {
  vec2 p = vP.xz; float a = air(p) - wob(p);
  if (a > 0.0) discard;
  vec3 V = normalize(vP - cameraPosition);
  vec2 th = through(vP, V); float thick = 1.0 - exp(-0.75 * th.x);
  vec3 n1 = nz(p * 0.62 + lTime * vec2(0.20, 0.13)), n2 = nz(p.yx * 0.50 + lTime * vec2(-0.17, 0.21) + 3.1), n3 = nz(p * 0.21 + lTime * 0.06);
  // the net of light, where two of them meet; and long soft patches of darker water
  float net = min(n1.b, n2.b) * 1.7 + 0.25 * n1.b * n2.b;
  vec3 col = mix(DEEP, MID, smoothstep(0.30, 0.68, n3.r));
  col = mix(col, PALE, clamp(net * (0.14 + 0.36 * n3.g), 0.0, 0.6));
  // what the edges throw back drifts away from them as torn foam
  float back = (1.0 - smoothstep(1.0, 8.5, -a)), lace = froth(p * 0.8 + lTime * vec2(0.1, -0.07), 0.62 * back * back);
  float h = onHigh(p) + 1.4, lump = nz(p * 1.5 + lTime * vec2(0.10, -0.07)).g, ashore = (1.0 - smoothstep(0.05, 0.35 + 0.4 * lump, -h)) * step(-1.6, h);
  float foam = clamp(max(lace * 0.75 * back, ashore * 0.55), 0.0, 1.0);
  float alpha = max(mix(0.25, 0.975, thick), net * 0.35);
  // in front of a dry lane it is clear enough to see who stands there
  alpha *= mix(1.0, 0.50, th.y); foam *= mix(1.0, 0.6, th.y);
  col = mix(col, FOAM, foam); alpha = max(alpha, foam * 0.92);
  gl_FragColor = vec4(painted(col), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The wall (aAt.z 0 to 1, floor to brim) and its lip (1 to 2: up over the brim, back, and down on the lake). */
const WALL_VERT = /* glsl */ `
varying vec3 vP; varying vec2 vN; varying float vS, vH, vQ, vWild;
${LIB}${EDGE}
void main() {
  vec4 a = lA[lMe], b = lB[lMe], c = lC[lMe]; vec2 p, n; float s = edge(a, b, c, aAt.x, aAt.y, p, n), h = aAt.z, deep = lTop - lFloor;
  float w = wild(a, b, c, p, n), jet = c.x >= 0.0 && b.y < 0.05 ? smoothstep(0.0, 0.14, c.x) * (1.0 - smoothstep(0.2, 1.05, c.x)) : 0.0;
  vec2 P0 = p; float y;
  p += n * wob(p);
  // surges run along it and up it, one behind the other
  float surge = texture2D(lNoise, vec2(s / 26.0 + lTime * 0.05, lTime * 0.23)).r, burst = smoothstep(0.50, 0.85, texture2D(lNoise, vec2(s / 11.0 - lTime * 0.09, lTime * 0.41)).g);
  float crest = 0.5 + 1.3 * surge * surge + 0.9 * burst + 2.6 * w + 4.6 * jet * (0.5 + surge);
  if (h <= 1.0) {
    y = lFloor + deep * h;
    // it leans in below and bellies as it climbs; as the walls fall together their brims come first
    p += n * (0.5 * (1.0 - h) * (1.0 - h) + 0.30 * sin(h * 7.0 - lTime * 7.0 + s * 0.35) * h * (1.0 - h) * 2.0 + clamp(-c.y, 0.0, 14.0) * 0.12 * h * h);
    vQ = deep * h;
  } else {
    float k = h - 1.0, fold = ${FOLD.toFixed(1)} * (0.55 + 0.35 * crest / 2.0);
    p += n * (clamp(-c.y, 0.0, 14.0) * 0.12 + 0.35 * sin(k * 3.14159) * step(k, 0.35)) - n * fold * pow(k, 1.35);
    y = lTop + 0.03 + crest * 6.75 * k * (1.0 - k) * (1.0 - k);
    vQ = deep + k * (fold + crest);
  }
  vS = s; vH = h; vN = n; vWild = w + jet * 1.5; vP = vec3(p.x, y, p.y);
  // (one that isn't there, and the wall of one that has just slammed shut)
  bool gone = (b.y < 0.05 && jet <= 0.0) || (b.x > 1.5 && aAt.y > 0.5);
  gl_Position = gone ? vec4(0.0, 0.0, -2.0, 1.0) : projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;
const WALL_FRAG = /* glsl */ `
uniform int lMe; varying vec3 vP; varying vec2 vN; varying float vS, vH, vQ, vWild;
${LIB}${UNFILM_GLSL}
void main() {
  vec3 V = normalize(vP - cameraPosition); bool lip = vH > 1.0; float shut = lB[lMe].y < 0.05 ? 1.0 : 0.0;
  if (!lip && (dot(vN, V.xz) > 0.0 || shut > 0.5)) discard;                       // (from behind, it is the face that is seen)
  vec2 back = vP.xz - vN * 0.45;
  if (dryBut(lMe, lip ? vP.xz : back) > (lip ? 0.25 : 0.40) || onHigh(back) > -0.9) discard;
  float deep = lTop - lFloor, k = max(0.0, vH - 1.0), t = lTime * ${RUSH.toFixed(1)};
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
  much += 0.22 * clamp(vWild, 0.0, 1.0);
  float threads = smoothstep(1.02 - much, 1.20 - much, s1 * 0.62 + s2 * 0.50), lump = froth(vec2(q.x * 1.2, q.y * 0.6), much) * (0.45 + 0.75 * nz(vec2(q.x * 4.0, q.y * 1.5)).g);
  float foam = clamp(max(threads, lump * (lip ? 1.0 : 0.65)), 0.0, 1.0);
  foam = max(foam, (1.0 - smoothstep(0.0, 0.55 + 0.6 * s2, vQ)) * 0.75);          // (where it leaves the floor)
  vec2 th = lip ? vec2(0.0) : through(vP - vec3(vN.x, 0.0, vN.y) * 0.2, V);
  // thin water with the sun behind it is bright green where it folds
  if (lip) col = mix(mix(MID, PALE, 0.55 * (1.0 - k)) * (0.85 + 0.5 * s1), DEEP, 0.35 * k) * (1.0 + clamp(lit, -0.4, 0.5));
  float alpha = lip ? max(foam, (1.0 - k) * 0.86) * (1.0 - smoothstep(0.50, 1.0, k + 0.45 * (s1 - 0.5))) : max(mix(0.84, 0.985, 1.0 - exp(-0.8 * th.x)), foam);
  col = mix(col, FOAM * (0.90 + 0.35 * lit), foam);
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(painted(col), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Drops thrown off the brim, back over the lake: how many for each shape. aAt: which part of the outline, and two dice. */
const DROPS = 420;
const DROP_VERT = /* glsl */ `
uniform float lPx; varying float vSee;
${LIB}${EDGE}
float dice(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec4 a = lA[lMe], b = lB[lMe], c = lC[lMe]; float id = aAt.z * 977.0, life = 0.75 + 0.55 * aAt.x, turn = lTime / life + aAt.z * 7.0, age = fract(turn) * life, go = floor(turn), d1 = dice(vec2(id, go)), d2 = dice(vec2(go, id + 3.0)), d3 = dice(vec2(id + 9.0, go + 5.0));
  vec2 p, n; float x = d1, part = b.x > 1.5 ? 0.0 : d2 > 0.5 ? 1.0 : 0.0;
  bool shut = b.y < 0.05;
  // while a lane is torn open most of them fly where the tear is
  float L = min(b.z, b.w); if (b.x < 1.5 && b.w < b.z + 12.0 && d3 < 0.8) x = clamp(1.0 - d1 * d1 * 16.0 / max(L, 1.0), 0.0, 1.0);
  edge(a, b, c, x, part, p, n);
  float w = wild(a, b, c, p, n) + (shut ? 1.6 : 0.0), vy = (3.0 + 4.5 * d3) * (1.0 + 0.9 * w), out2 = (1.2 + 3.6 * d2) * (1.0 + 0.6 * w);
  p += -n * out2 * age + vec2(-n.y, n.x) * (d1 - 0.5) * 3.0 * age;
  float y = lTop + 0.4 + vy * age - 11.0 * age * age;
  bool gone = (shut && (c.x < 0.0 || c.x > 0.7 || age > c.x + 0.05)) || y < lTop - 0.1 || dryBut(lMe, p) > -0.3 || onHigh(p) > -0.8 || (w < 0.3 && d3 > 0.6);
  vSee = 1.0 - smoothstep(life * 0.7, life, age);
  vec4 at = viewMatrix * vec4(p.x, y, p.y, 1.0);
  gl_Position = gone ? vec4(0.0, 0.0, -2.0, 1.0) : projectionMatrix * at;
  gl_PointSize = (0.10 + 0.20 * d2 * d2 + 0.12 * w * d1) * lPx * projectionMatrix[1][1] / max(1.0, -at.z);
}`;
const DROP_FRAG = /* glsl */ `
varying float vSee; ${UNFILM_GLSL}
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard;
  gl_FragColor = vec4(painted(mix(vec3(0.93, 0.98, 0.955), vec3(0.50, 0.82, 0.66), smoothstep(-0.2, 0.9, q.y))), vSee * (1.0 - smoothstep(0.5, 1.0, r)) * 0.95);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The wave, across (0 to 1) and round its section (0 behind it on the ground, up its back, over the lip and down to its foot). */
const WAVE_HIGH = 3.1;
const WAVE_VERT = /* glsl */ `
attribute vec3 aAt; uniform vec4 lWave; uniform vec3 lGo; uniform float lParts[${LANDLORD.wave.parts}]; varying vec3 vP; varying vec3 vW;   // lWave: where it starts and the way it goes; lGo: u it has come, how far it has piled up, half as wide
${LIB}
void main() {
  float x = aAt.x, v = aAt.y, off = (x * 2.0 - 1.0) * lGo.z, part = x * ${LANDLORD.wave.parts.toFixed(1)} - 0.5;
  float stands = mix(lParts[int(clamp(floor(part), 0.0, ${(LANDLORD.wave.parts - 1).toFixed(1)}))], lParts[int(clamp(floor(part) + 1.0, 0.0, ${(LANDLORD.wave.parts - 1).toFixed(1)}))], smoothstep(0.3, 0.7, fract(part)));
  float side = 1.0 - pow(abs(x * 2.0 - 1.0), 3.0), l = texture2D(lNoise, vec2(x * 0.5, lTime * 0.25)).r, high = ${WAVE_HIGH.toFixed(1)} * lGo.y * stands * (0.35 + 0.65 * side) * (0.85 + 0.35 * l);
  // the section: a long back, the crest thrown forward, a hollow face
  float back = smoothstep(0.0, 0.6, v), face = smoothstep(0.6, 1.0, v);
  float f = mix(-3.4, 0.75, back) - face * 0.55 - sin(face * 3.14159) * 0.85 + face * 0.35, y = v < 0.6 ? pow(back, 1.6) : 1.0 - pow(face, 1.3);
  y += 0.10 * sin(back * 3.14159);
  float lag = (1.0 - side) * 1.6;
  vec2 u = lWave.zw, n = vec2(-u.y, u.x), p = lWave.xy + u * (lGo.x + f * (0.5 + 0.5 * high / ${WAVE_HIGH.toFixed(1)}) - lag) + n * off;
  vP = vec3(p.x, lFloor + 0.05 + y * high, p.y); vW = vec3(off, v, high);
  gl_Position = lGo.y < 0.01 ? vec4(0.0, 0.0, -2.0, 1.0) : projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;
const WAVE_FRAG = /* glsl */ `
varying vec3 vP; varying vec3 vW; uniform vec3 lGo;
${LIB}${UNFILM_GLSL}
void main() {
  float v = vW.y, tall = smoothstep(0.1, 1.2, vW.z), s = v < 0.6 ? v / 0.6 : 1.0 - (v - 0.6) / 0.4;
  vec2 q = vec2(vW.x, v * 6.0 - lTime * 2.6);
  float streak = nz(vec2(q.x * 1.6, q.y * 0.35)).g, lump = nz(q * vec2(1.4, 0.6)).g, net = nz(q * vec2(0.8, 0.45)).b;
  vec3 col = mix(DEEP * 1.1, mix(MID, PALE, 0.35), s * 0.8 + 0.3 * (streak - 0.5));
  col = mix(col, PALE, smoothstep(0.50, 0.75, streak) * 0.5);
  float crest = smoothstep(0.26 + 0.25 * lump, 0.04, abs(v - 0.62)), foot = smoothstep(0.80 + 0.12 * lump, 0.99, v), trail = (1.0 - smoothstep(0.05, 0.42, v)) * smoothstep(0.35, 0.62, lump);
  float foam = clamp(max(max(crest, foot), max(trail * 0.9, net * 0.35)), 0.0, 1.0);
  float ends = 1.0 - smoothstep(0.80, 1.0, abs(vW.x) / lGo.z + 0.12 * (lump - 0.5));
  float alpha = mix(0.35, 0.96, max(foam, s * tall)) * smoothstep(0.0, 0.10, v) * tall * ends;
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(painted(mix(col, FOAM, foam)), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Points of an outline: along a lane's side, across its end, round a corner, round a disc; and up its wall and over its lip. */
const ALONG = 200, ENDS = 8, CORNER = 6, ROUND_N = 240, UP = 10, OVER = 12;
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

/** u/s that a square's edge goes at the most. */
const FILLS = 30;

/** Fish: how many, u long, u under the face, u/s, and u of water they want round them. */
const FISH = { n: 46, long: 0.95, deep: 0.35, speed: 0.9, room: 1.1 };

export class LakeWater {
  readonly group = tag(new THREE.Group(), 'ground');
  private readonly u = {
    lA: { value: Array.from({ length: N_DRY }, () => new THREE.Vector4()) }, lB: { value: Array.from({ length: N_DRY }, () => new THREE.Vector4()) }, lC: { value: Array.from({ length: N_DRY }, () => new THREE.Vector4(-1, 0, 0, 0)) }, lPx: { value: 720 }, lHigh: { value: LAKE.high.map(() => new THREE.Vector4()) },
    lMid: { value: new THREE.Vector2() }, lTop: { value: 0 }, lFloor: { value: 0 }, lTime: { value: 0 }, lNoise: { value: noise() }, wExposure: { value: 1 }, wUnfilmA: { value: filmOut }, wUnfilmB: { value: filmIn },
    lWave: { value: new THREE.Vector4() }, lGo: { value: new THREE.Vector3() }, lParts: { value: Array.from({ length: LANDLORD.wave.parts }, () => 0) },
  };
  private readonly face: THREE.Mesh;
  private readonly walls: THREE.Mesh[];
  private readonly lips: THREE.Mesh[];
  private readonly drops: THREE.Points[];
  /** Each shape as it was drawn last: half as wide, u/s its walls go, where it points, and when it slammed shut (s, -9 never). */
  private readonly was = Array.from({ length: N_DRY }, () => ({ half: 0, rate: 0, a: 0, spin: 0, shut: -9, t: 0 }));
  private readonly wave: THREE.Mesh;
  private readonly fish: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly up = new THREE.Vector3(0, 1, 0);

  constructor() {
    const mat = (vertexShader: string, fragmentShader: string, more: Record<string, THREE.IUniform> = {}, side: THREE.Side = THREE.DoubleSide): THREE.ShaderMaterial => new THREE.ShaderMaterial({ uniforms: { ...this.u, ...more }, vertexShader, fragmentShader, transparent: true, depthWrite: false, side });
    this.group.name = 'lake-water';
    this.face = new THREE.Mesh(new THREE.PlaneGeometry(LAKE.a * 2 + 8, LAKE.b * 2 + 8).rotateX(-Math.PI / 2), mat(FACE_VERT, FACE_FRAG));
    const lane = [[0, ALONG], [1, ALONG], [2, ENDS], [3, ENDS], [4, CORNER], [5, CORNER], [6, CORNER], [7, CORNER]] as const, disc = [[0, ROUND_N]] as const;
    const box = [strip(lane, 0, UP), strip(lane, 1, OVER)], ring = [strip(disc, 0, UP), strip(disc, 1, OVER)], dice = bare(Array.from({ length: DROPS }, (_, n) => [(n * 0.618) % 1, 0, (n * 0.3819 + 0.11) % 1]).flat());
    const per = <T>(make: (k: number) => T): T[] => Array.from({ length: N_DRY }, (_, k) => make(k));
    const wall = per((k) => mat(WALL_VERT, WALL_FRAG, { lMe: { value: k } }));
    const [walls, lips] = [0, 1].map((n) => per((k) => { const o = new THREE.Mesh(box[n], wall[k]); o.userData = { box: box[n], disc: ring[n] }; return o; }));
    this.walls = walls; this.lips = lips;
    this.drops = per((k) => new THREE.Points(dice, mat(DROP_VERT, DROP_FRAG, { lMe: { value: k } })));
    const at: number[] = [], ix: number[] = [], A = 40, R = 26;
    for (let i = 0; i <= A; i++) for (let r = 0; r <= R; r++) at.push(i / A, r / R, 0);
    for (let i = 0; i < A; i++) for (let r = 0; r < R; r++) { const a = i * (R + 1) + r, b = a + R + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    this.wave = new THREE.Mesh(bare(at, ix), mat(WAVE_VERT, WAVE_FRAG));
    // a small fish seen from above and aside: a slim leaf with a tail
    const leaf = new THREE.Shape(); leaf.moveTo(0.5, 0); leaf.quadraticCurveTo(0.12, 0.17, -0.3, 0.02); leaf.lineTo(-0.5, 0.14); leaf.lineTo(-0.44, 0); leaf.lineTo(-0.5, -0.14); leaf.lineTo(-0.3, -0.02); leaf.quadraticCurveTo(0.12, -0.17, 0.5, 0);
    this.fish = new THREE.InstancedMesh(new THREE.ShapeGeometry(leaf, 5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xa9d9b8, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide }), FISH.n);
    this.face.renderOrder = 2; this.fish.renderOrder = 3; this.wave.renderOrder = 5;
    for (const o of this.walls) o.renderOrder = 1;
    for (const o of this.lips) o.renderOrder = 4;
    for (const o of this.drops) o.renderOrder = 6;
    for (const o of [this.face, ...this.walls, ...this.lips, ...this.drops, this.wave, this.fish]) { o.frustumCulled = o === this.face; o.raycast = () => {}; this.group.add(o); }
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
    }
    if (!jumps && was.half >= 0.05 && half < 0.05) was.shut = t; else if (half >= 0.05 || t < was.shut) was.shut = -9;
    const shut = t - was.shut < 1.1 ? t - was.shut : -1;
    // (what has slammed shut stays where it was until its spray has fallen)
    if (half >= 0.05 || shut < 0) { A.set(d.x + ox, d.y + oz, d.ux, d.uy); B.set(d.kind, half, d.long, d.run); } else B.y = half;
    C.set(shut, was.rate, was.spin, 0);
    was.half = half; was.a = a;
    for (const o of [this.walls[k], this.lips[k], this.drops[k]]) { o.visible = half >= 0.05 || shut >= 0; if (o instanceof THREE.Mesh) o.geometry = d.kind === 2 ? o.userData.disc : o.userData.box; }
  }

  /** `floor`: the scene's height of the lake's floor. */
  sync(w: World, alpha: number, ground: Ground, floor: number, exposure: number, px: number): void {
    const u = this.u, t = (w.clock[0] + alpha) / 60, o = ground(0, 0), ox = o.x, oz = o.z;
    u.lMid.value.set(ox, oz); u.lFloor.value = floor; u.lTop.value = floor + LAKE.deep; u.lTime.value = t; u.wExposure.value = exposure; u.lPx.value = px / 2;
    LAKE.high.forEach(([x1, y1, x2, y2], n) => u.lHigh.value[n].set(x1 + ox, y1 + oz, x2 + ox, y2 + oz));
    for (let k = 0; k < N_DRY; k++) this.edge(w, k, t, ox, oz);
    this.face.position.set(ox, floor + LAKE.deep, oz);
    const wave = waveNow(w);
    this.wave.visible = !!wave;
    if (wave) {
      u.lWave.value.set(wave.x + ox, wave.y + oz, wave.ux, wave.uy); u.lGo.value.set(wave.gone + (wave.gone ? (LANDLORD.wave.speed * alpha) / 60 : 0), wave.piled * wave.piled * (3 - 2 * wave.piled), LANDLORD.wave.half + 0.6);
      for (let p = 0; p < LANDLORD.wave.parts; p++) { const v = u.lParts.value; v[p] += ((wave.parts & (1 << p) ? 1 : 0) - v[p]) * 0.3; }
    } else u.lParts.value.fill(1);
    for (let n = 0; n < FISH.n; n++) {
      // each goes round a slow loop of its own, and isn't seen where there is no water
      const a = n * 2.399, r = 0.2 + 0.75 * Math.sqrt((n + 0.5) / FISH.n), way = n % 2 ? 1 : -1, c = t * FISH.speed * (0.7 + 0.5 * ((n * 0.37) % 1)) * way, L = 2 + (n % 5), cx = Math.cos(a) * LAKE.a * r * 0.92, cy = Math.sin(a) * LAKE.b * r * 0.92;
      const x = cx + Math.cos(c / L + a) * L * 1.7, y = cy + Math.sin(c / L + a) * L, dx = -Math.sin(c / L + a) * 1.7 * way, dy = Math.cos(c / L + a) * way, room = -airAt(w, x, y), k = Math.max(0, Math.min(1, (room - 0.3) / FISH.room));
      this.p.set(x + ox, floor + LAKE.deep - FISH.deep, y + oz); this.q.setFromAxisAngle(this.up, -Math.atan2(dy, dx) + 0.22 * Math.sin(t * 9 + n)); this.s.setScalar(FISH.long * k * (0.75 + 0.5 * ((n * 0.61) % 1)));
      this.fish.setMatrixAt(n, this.m.compose(this.p, this.q, this.s));
    }
    this.fish.instanceMatrix.needsUpdate = true;
  }
}
