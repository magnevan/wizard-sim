/**
 * Fire moved by a fluid solver (the flamethrower, and the nova and burst): Stam's Stable Fluids (1999) in three dimensions, in a box of air that follows the
 * caster. A coarse grid holds the wind, a finer one the heat and soot it carries; the flame is a ray march through the
 * fine one. Only the look: it reads the spray the sim hands it (from-sim.ts SprayIn) and nothing reads it back.
 *
 * WebGL2 has no cheap way to draw into a whole 3D texture, so each grid is an atlas: its flat layers (x, z) side by side
 * in one 2D texture, height picking the layer. One pass is then one draw.
 */
import * as THREE from 'three';
import { leaned } from './lean';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { optNum } from '../../dev-options';
import type { SprayIn } from './from-sim';
import { DEPTH, HASH, MARCH, NOISE } from './glsl';
import { WaterDrops } from './fluid-water';
import { premulMaterial } from './particles';
import { FX_U } from './stage';

/** The box (u), and how many cells of wind and of heat fill it (x, up, z). FINE cells of heat fit along one of wind. */
const SIZE = new THREE.Vector3(16, 4, 16);
const WIND = { n: new THREE.Vector3(64, 16, 64), cols: 4, rows: 4 };
// (a phone gets 2; ?fluidfine= sets it)
const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const FINE = Math.min(4, Math.max(1, Math.round(optNum('fluidfine', COARSE ? 2 : 3))));
const HEAT = { n: WIND.n.clone().multiplyScalar(FINE), cols: 8, rows: 2 * FINE };
/** The small box's: half as wide and deep, so a quarter of the cells, for a fire that stays in one place (a beam's hit). */
const half = <T extends typeof WIND>(g: T): T => ({ ...g, n: g.n.clone().multiply(new THREE.Vector3(0.5, 1, 0.5)) });
const GRIDS = { full: { wind: WIND, heat: HEAT }, small: { wind: half(WIND), heat: half(HEAT) } };
type Size = keyof typeof GRIDS;
const CELL = SIZE.x / WIND.n.x;
/** How far ahead of the caster an aimed burst's box is centred, a share of its size. */
const AHEAD = 0.24;
/** Bodies the flame has to go round, and sparks riding the wind (a square of them). */
const BODIES = 8, SPARKS = 16, EMITS = 4;
/** Seconds after letting go until the last smoke has gone. */
const REST = 7;

const GRID = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
uniform float uCell;   // a cell of wind (u): bigger for a big nova or a long burst, so the box reaches round it
#define CELL uCell
uniform vec3 WN, HN;   // how many cells of wind and of heat fill the box
const vec2 WT = vec2(${WIND.cols}.0, ${WIND.rows}.0), HT = vec2(${HEAT.cols}.0, ${HEAT.rows}.0);
const float FINE = ${FINE}.0;
// a grid at p (in its cells, 0 .. n): the two layers round the height, each filtered by the hardware
vec4 at(sampler2D t, vec3 p, vec3 n, vec2 tiles) {
  p.xz = clamp(p.xz, vec2(0.5), n.xz - 0.5);
  float y = clamp(p.y - 0.5, 0.0, n.y - 1.0), y0 = floor(y), y1 = min(y0 + 1.0, n.y - 1.0);
  vec2 s = 1.0 / tiles, q = p.xz / n.xz * s;
  return mix(textureLod(t, vec2(mod(y0, tiles.x), floor(y0 / tiles.x)) * s + q, 0.0), textureLod(t, vec2(mod(y1, tiles.x), floor(y1 / tiles.x)) * s + q, 0.0), y - y0);
}
vec4 cellOf(sampler2D t, ivec3 c, vec3 n, vec2 tiles) {
  c = clamp(c, ivec3(0), ivec3(n) - 1);
  int k = int(tiles.x);
  return texelFetch(t, ivec2(c.y % k, c.y / k) * ivec2(n.xz) + c.xz, 0);
}
// threads drawn out along the way from the hand (or a nova's middle), running outward at \`run\` u/s: 0..1
#define STREAKS(NAME) float NAME(vec3 d, float along, float run) { float r = length(d.xz); vec2 a = d.xz / max(r, 0.05); \
  return 0.6 * vnoise3(vec3(a * 9.0 + d.y * vec2(1.8, -1.8), r * along - run * along)) + 0.4 * vnoise3(vec3(a * 23.0 + d.y * vec2(-3.5, 3.5), r * along * 1.7 - run * along * 1.7 + 9.0)); }
ivec3 here(vec3 n, vec2 tiles) { ivec2 p = ivec2(gl_FragCoord.xy), m = ivec2(n.xz), t = p / m; return ivec3(p.x % m.x, t.x + t.y * int(tiles.x), p.y % m.y); }
`;

/** What several passes know of the spray and the bodies round it. */
const SCENE = /* glsl */ `
STREAKS(streaks)
#define WET (uKind > 2.5 && uKind < 3.5)
uniform vec3 uOrg, uNoz, uDir;      // the box's low corner; where the flame leaves the hand; its way (level)
uniform float uTime, uDt, uOn, uReach, uHalf, uFloor, uSpeed, uHot, uTwist;
uniform vec4 uBody[${BODIES}];      // x, z, radius, height (0: none)
uniform float uBurn[${BODIES}];     // how hard each of them burns (0: not)
uniform float uKind;                // 0 fire, 1 frost, 2 steam, 3 water, 4 life
uniform vec4 uEmA[${EMITS}], uEmB[${EMITS}]; // small fires of their own, each along a line: from (xyz, radius) to (xyz, how hot; 0: none)
uniform vec4 uEmRun[${EMITS}];      // how far a torn one's fire has flown (w: 1, it is torn along its flight)
uniform vec3 uEmV[${EMITS}];        // and how fast each throws its fire (u/s)
uniform float uGround;              // 1: something burns or steams on the floor (tGround, one texel a cell of wind)
uniform sampler2D tGround;
uniform vec4 uBl;                   // a nova or burst: its centre x, z; how far out its front is (u); how strongly it's fed (0: none going)
uniform float uLine;                // a burst along a line: how far to either side of it (u; 0: a nova or a fan)
uniform vec4 uBlA;                  // which way it faces (rad), how far to either side (rad; a nova's is pi), its front's speed (u/s), its height (u)
// how deep a point is inside a body: 1 in it, 0 clear; out: the way out of it
float inBody(vec3 w, out vec3 away) {
  float k = 0.0; away = vec3(0.0);
  for (int i = 0; i < ${BODIES}; i++) {
    vec4 b = uBody[i];
    if (b.w <= 0.0) continue;
    vec2 d = w.xz - b.xy; float r = length(d), in1 = (1.0 - smoothstep(b.z * 0.8, b.z * 1.15, r)) * (1.0 - smoothstep(b.w - 0.25, b.w + 0.1, w.y - uFloor));
    if (in1 > k) { k = in1; away = vec3(d.x, 0.0, d.y) / max(r, 1e-3); }
  }
  return k;
}
// where w sits round the jet's middle line (rad), and the way round it
float round1(vec3 w, out vec3 way) {
  vec3 d = w - uNoz, side = vec3(-uDir.z, 0.0, uDir.x); float a = dot(d, side), b = d.y;
  float l = max(length(vec2(a, b)), 1e-3);
  way = (-b / l) * side + vec3(0.0, a / l, 0.0);
  return atan(b, a);
}
// air close to a body: 1 at its skin, 0 a body's width off
float nearBody(vec3 w, out vec3 away) {
  float k = 0.0; away = vec3(0.0);
  for (int i = 0; i < ${BODIES}; i++) {
    vec4 b = uBody[i];
    if (b.w <= 0.0) continue;
    vec2 d = w.xz - b.xy; float r = length(d), k1 = (1.0 - smoothstep(b.z, b.z * 1.4 + 0.45, r)) * (1.0 - smoothstep(b.w - 0.1, b.w + 0.5, w.y - uFloor));
    if (k1 > k) { k = k1; away = vec3(d.x, 0.0, d.y) / max(r, 1e-3); }
  }
  return k;
}
// how far w is sheltered from the hand by a body in between (0 open, 1 right behind it); the shelter closes further out
float lee(vec3 w) {
  float k = 0.0; vec2 p = w.xz - uNoz.xz;
  for (int i = 0; i < ${BODIES}; i++) {
    vec4 b = uBody[i];
    if (b.w <= 0.0) continue;
    vec2 q = b.xy - uNoz.xz; float far = length(q); vec2 dir = q / max(far, 1e-3);
    float past = dot(p, dir) - far, side = abs(dot(p, vec2(-dir.y, dir.x)));
    // (a body against the hand shelters nothing, or it would put the flame out)
    k = max(k, smoothstep(b.z * 0.7, b.z * 1.3, far) * smoothstep(-b.z * 0.6, 0.0, past) * (1.0 - smoothstep(b.z * 0.8, b.z * 1.3, side)) * (1.0 - smoothstep(b.w - 0.1, b.w + 0.5, w.y - uFloor)) * (1.0 - smoothstep(1.5, 5.0, past)));
  }
  return k;
}
// the front of a nova or burst at w: 1 in it, 0 clear; out: the way outward
float blast(vec3 w, out vec3 away) {
  vec2 d = w.xz - uBl.xy; float r = length(d); away = vec3(d.x, 0.0, d.y) / max(r, 1e-3);
  if (uBl.w <= 0.0) return 0.0;
  if (uLine > 0.0) {   // out of a crack in the floor: up, and a little to both sides, in gouts side by side
    vec2 f = vec2(cos(uBlA.x), sin(uBlA.x)); float s = dot(d, vec2(-f.y, f.x)), gout = vnoise3(vec3(w.xz * 1.8, uTime * 4.0));
    // (its two ends are ragged and lean in, or the fire would stand there like a cut wall)
    float in0 = dot(d, f) - 1.1 * vnoise3(vec3(s * 2.5, w.y * 2.0, uTime * 3.0)) - 0.5 * (w.y - uFloor), b = uBl.z - 0.9 * vnoise3(vec3(s * 2.5, w.y * 2.0, uTime * 3.0 + 7.0)) - dot(d, f);
    away = normalize(vec3(-f.y * s, 0.55, f.x * s) + vec3(f.x, 0.0, f.y) * 0.12);
    return smoothstep(-0.15, 0.2, b) * (1.0 - smoothstep(0.7, 1.6, b)) * smoothstep(-0.4, 0.3, in0) * (1.0 - smoothstep(0.35, 1.0, abs(s) / (uLine * (0.5 + 0.8 * gout) * (0.35 + 0.65 * smoothstep(0.0, 1.4, dot(d, f))))))
      * (1.0 - smoothstep(0.5, 1.0, (w.y - uFloor) / (uBlA.w * (0.35 + 0.9 * gout))));
  }
  float a = abs(atan(sin(atan(d.y, d.x) - uBlA.x), cos(atan(d.y, d.x) - uBlA.x))), edge = uBlA.y > 3.0 ? 1.0 : 1.0 - smoothstep(0.75, 1.1, a / uBlA.y);
  // it runs ahead here and hangs back there, and stands higher here and there, so it's never a drawn circle
  float n = vnoise3(vec3(away.xz * (2.0 + uBl.z * 0.7), uTime * 2.0)), b = uBl.z * (0.84 + 0.3 * n) + 0.1 - r, wide = 0.9 + uBl.z * 0.08;
  float tall = uBlA.w * (0.55 + 0.75 * vnoise3(vec3(away.xz * (1.5 + uBl.z * 0.9) + 20.0, uTime * 3.0)));
  return smoothstep(-0.15, 0.2, b) * (1.0 - smoothstep(wide * 0.5, wide, b)) * edge * (1.0 - smoothstep(tall * 0.6, tall, w.y - uFloor));
}
// the small fires at w (a fireball, a campfire): how hot, and which way they're thrown
float small(vec3 w, out vec3 way) {
  float k = 0.0; way = vec3(0.0);
  for (int i = 0; i < ${EMITS}; i++) {
    if (uEmB[i].w <= 0.0) continue;
    vec3 a = uEmA[i].xyz, ab = uEmB[i].xyz - a; float r = uEmA[i].w;
    // (thinner and cooler toward where it was: a flying ball leaves a tail, not a pipe)
    float at1 = clamp(dot(w - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0), d = length(w - a - ab * at1) / (r * mix(0.6, 1.0, at1));
    if (d > 1.2) continue;
    vec3 run = uEmRun[i].w > 0.5 ? uEmRun[i].xyz : vec3(0.0, uTime * 4.0 * r / 1.1, 0.0);
    float grain = uEmRun[i].w > 0.5 ? 4.4 : 1.1 / r;   // (a torn one's swells and shrinks from frame to frame: its grain must not, or the pattern jumps)
    float n = mix(uEmRun[i].w > 0.5 ? 0.1 : 0.55, 1.0, smoothstep(0.3, 0.65, vnoise3((w - run) * grain))), k1 = uEmB[i].w * mix(0.55, 1.0, at1) * (1.0 - smoothstep(0.6, 1.15, d)) * n;
    if (k1 > k) { k = k1; way = uEmV[i]; }
  }
  return k;
}
// what comes off the floor (a Fire patch, a frost fog, a steam cloud) and off burning bodies at w: how much
float seeps(vec3 w) {
  float hh = w.y - uFloor, k = 0.0;
  if (uGround > 0.0 && hh < 1.0) {
    float on = smoothstep(0.25, 0.7, textureLod(tGround, (w.xz - uOrg.xz) / (CELL * WN.xz), 0.0).r);
    if (on > 0.0) {
      // tongues that come and go, not a slab
      float lick = uKind < 0.5 ? smoothstep(0.5, 0.72, 0.65 * vnoise3(vec3(w.xz * 2.4, uTime * 1.6)) + 0.35 * vnoise3(vec3(w.xz * 5.2 + 9.0, uTime * 2.6))) : smoothstep(0.35, 0.72, vnoise3(vec3(w.xz * 1.9, uTime * 0.5))), tall = uKind < 0.5 ? 0.1 + 0.5 * lick : uKind < 1.5 ? 0.3 + 0.2 * lick : 0.5 + 0.4 * lick;
      k = on * (1.0 - smoothstep(tall * 0.5, tall, hh)) * (uKind < 0.5 ? mix(0.3, 0.9, lick) : mix(0.4, 0.8, lick));
    }
  }
  for (int i = 0; i < ${BODIES}; i++) {
    if (uBurn[i] <= 0.0 || uBody[i].w <= 0.0) continue;
    vec4 b = uBody[i]; float r = length(w.xz - b.xy) / b.z;
    if (r > 1.7 || hh > b.w) continue;
    float lick = smoothstep(0.35, 0.7, vnoise3(vec3(w.xz * 2.6 + float(i) * 9.0, w.y * 1.5 - uTime * 3.0)));
    k = max(k, (0.45 + 0.55 * uBurn[i]) * smoothstep(0.75, 1.0, r) * (1.0 - smoothstep(1.2, 1.6, r)) * (1.0 - smoothstep(0.5, 1.0, hh / b.w)) * mix(0.3, 0.95, lick));
  }
  return k;
}
// the jet at w: x how far out it is (u), y 0 in the middle to 1 at the spell's edge; from a high mouth it falls as it goes (uFall)
uniform float uFall;
vec2 jet(vec3 w) {
  vec3 d = w - uNoz; float s = dot(d, uDir);
  vec2 side = vec2(d.x * -uDir.z + d.z * uDir.x, d.y + s * (0.05 + uFall));
  float wide = 0.13 + max(s, 0.0) * tan(uHalf), tall = 0.13 + max(s, 0.0) * min(tan(uHalf), 0.34) * 0.55;
  return vec2(s, length(side / vec2(wide, tall)));
}
`;

const PASS: Record<string, string> = {
  // which way the wind turns at each cell
  curl: /* glsl */ `
uniform sampler2D tWind;
#define V(a, b, c) cellOf(tWind, p + ivec3(a, b, c), WN, WT).xyz
void main() {
  ivec3 p = here(WN, WT);
  vec3 dx = V(1, 0, 0) - V(-1, 0, 0), dy = V(0, 1, 0) - V(0, -1, 0), dz = V(0, 0, 1) - V(0, 0, -1);
  vec3 c = vec3(dy.z - dz.y, dz.x - dx.z, dx.y - dy.x) * 0.5;
  o = vec4(c, length(c));
}`,
  // the wind carried along by itself (Stam: look back to where this air was), then pushed
  wind: /* glsl */ `
uniform sampler2D tWind, tCurl, tHeat;
uniform vec3 uShift;
uniform float uSwirl, uLift, uRough, uLiftS, uCast;
void main() {
  ivec3 c = here(WN, WT), sh = ivec3(round(uShift)); vec3 p = vec3(c) + 0.5, w = uOrg + p * CELL;
  vec3 v0 = at(tWind, p + uShift, WN, WT).xyz, v = at(tWind, p + uShift - v0 * uDt / CELL, WN, WT).xyz;
  vec4 h = at(tHeat, (p + uShift) * FINE, HN, HT);
  // heat rises, more once it has slowed
  v.y += (h.x * uLift + h.y * uLiftS) * uDt;
  // swirls the grid would smear away are spun up again (vorticity confinement)
  #define W(a, b, d) cellOf(tCurl, c + sh + ivec3(a, b, d), WN, WT).w
  vec3 g = vec3(W(1, 0, 0) - W(-1, 0, 0), W(0, 1, 0) - W(0, -1, 0), W(0, 0, 1) - W(0, 0, -1));
  v += cross(g / (length(g) + 1e-3), cellOf(tCurl, c + sh, WN, WT).xyz) * uSwirl * uDt * smoothstep(0.0, 0.15, h.x + h.y);
  // the jet: strong at the hand, then only a nudge, so the flame flies on by itself and lags behind a turning caster
  vec2 j = jet(w);
  float in1 = (1.0 - smoothstep(0.75, 1.15, j.y)) * step(-0.1, j.x) * uOn;
  float far = j.x / uReach;
  vec3 out1 = normalize(w - uNoz + uDir * 0.05);
  if (in1 > 0.0) {
  // gusts: the push is uneven across the jet and beats as it burns
  float gust = vnoise3(vec3(w.xz * 1.6 - uDir.xz * uTime * 9.0, w.y * 1.6 + uTime * 2.5));
  vec3 kick = vec3(vnoise3(w * 1.3 + vec3(0.0, uTime * 4.0, 3.0)), vnoise3(w * 1.3 + vec3(9.0, uTime * 4.0, 0.0)), vnoise3(w * 1.3 + vec3(5.0, uTime * 4.0, 7.0))) - 0.5;
  vec3 want = out1 * uSpeed * (0.72 + 0.56 * gust) * (1.0 - 0.7 * clamp(far, 0.0, 1.0)) + kick * uSpeed * uRough * smoothstep(0.03, 0.4, far);
  if (WET) want = out1 * uSpeed * (0.9 + 0.2 * gust) * (1.0 - 0.2 * clamp(far, 0.0, 1.0)) + kick * uSpeed * 0.12 * far;
  // from three runes up the jet spins as it flies, tightest by five
  vec3 way; round1(w, way);
  want += way * uSpeed * uTwist * smoothstep(0.0, 0.5, j.y) * (1.0 - smoothstep(0.5, 1.0, far));
  float pull = (45.0 * exp(-max(j.x, 0.0) / 0.9) + (WET ? 22.0 : 5.0)) * in1 * (1.0 - smoothstep(0.85, 1.1, far)) * (1.0 - 0.95 * lee(w));
  v = mix(want, v, exp(-pull * uDt));
  }
  // a nova or burst: everything in its front is thrown outward, unevenly; from four runes on it turns as it goes
  vec3 bo; float bl = blast(w, bo);
  if (bl > 0.0) {
    vec3 kick = vec3(vnoise3(w * 1.2 + vec3(0.0, uTime * 4.0, 3.0)), vnoise3(w * 1.2 + vec3(9.0, uTime * 4.0, 0.0)), vnoise3(w * 1.2 + vec3(5.0, uTime * 4.0, 7.0))) - 0.5;
    vec3 want = bo * uBlA.z * (0.8 + 0.4 * vnoise3(w * 1.5)) + kick * uBlA.z * uRough * 0.6 + vec3(-bo.z, 0.0, bo.x) * uBlA.z * uTwist;
    v = mix(want, v, exp(-24.0 * bl * (1.0 - 0.95 * lee(w)) * uDt));
  }
  vec3 sv; float sm = small(w, sv);
  if (sm > 0.0) v = mix(v, sv, 1.0 - exp(-uDt * 30.0 * sm));
  // the air stops it where the spell stops
  float past = uCast > 0.0 ? max(j.x, length(w.xz - uNoz.xz)) / uReach : 0.0;
  v.xz *= exp(-uDt * (0.7 + 7.0 * smoothstep(0.9, 1.2, past)));
  v.y *= exp(-uDt * 1.2);
  // what strikes a body goes round it and up its front: none of it is lost, it only turns
  vec3 off; float skin = nearBody(w, off), into = -dot(v, off);
  if (into > 0.0) {
    vec3 along = v + off * into; float a = length(along.xz);
    along = a > 0.3 ? vec3(along.x, 0.0, along.z) / a : vec3(-off.z, 0.0, off.x) * (vnoise3(w * 2.0 + uTime) > 0.5 ? 1.0 : -1.0);
    v += (off * into * 1.15 + along * into * 0.75 + vec3(0.0, into * 0.55, 0.0)) * (1.0 - pow(1.0 - skin, uDt * 60.0));
  }
  vec3 away; float b = inBody(w, away);
  v = mix(v, away * 2.0, b);
  if (c.y == 0) v.y = max(v.y, 0.0);
  o = vec4(clamp(v, -40.0, 40.0), 0.0);
}`,
  // how much each cell gives out more air than it takes in; burning gas swells
  div: /* glsl */ `
uniform sampler2D tWind, tHeat;
uniform float uSwell; uniform vec3 uShift;
#define V(a, b, d) cellOf(tWind, c + ivec3(a, b, d), WN, WT)
void main() {
  ivec3 c = here(WN, WT);
  float lo = c.y == 0 ? 0.0 : V(0, -1, 0).y;
  float d = 0.5 * (V(1, 0, 0).x - V(-1, 0, 0).x + V(0, 1, 0).y - lo + V(0, 0, 1).z - V(0, 0, -1).z);
  float h = at(tHeat, (vec3(c) + 0.5 + uShift) * FINE, HN, HT).x;
  o = vec4(d - uSwell * smoothstep(0.35, 0.8, h) * (1.0 - smoothstep(0.85, 1.0, h)), 0.0, 0.0, 1.0);
}`,
  // the pressure that evens it out, a little nearer each round
  press: /* glsl */ `
uniform sampler2D tPress, tDiv;
#define P(a, b, d) cellOf(tPress, c + ivec3(a, b, d), WN, WT).x
void main() {
  ivec3 c = here(WN, WT), m = ivec3(WN) - 1;
  float s = P(1, 0, 0) + P(-1, 0, 0) + P(0, 1, 0) + P(0, -1, 0) + P(0, 0, 1) + P(0, 0, -1);
  bool open = c.x == 0 || c.z == 0 || c.x == m.x || c.z == m.z || c.y == m.y;
  o = vec4(open ? 0.0 : (s - cellOf(tDiv, c, WN, WT).x) / 6.0, 0.0, 0.0, 1.0);
}`,
  still: /* glsl */ `
uniform sampler2D tWind, tPress;
#define P(a, b, d) cellOf(tPress, c + ivec3(a, b, d), WN, WT).x
void main() {
  ivec3 c = here(WN, WT);
  vec3 v = cellOf(tWind, c, WN, WT).xyz - 0.5 * vec3(P(1, 0, 0) - P(-1, 0, 0), P(0, 1, 0) - P(0, -1, 0), P(0, 0, 1) - P(0, 0, -1));
  if (c.y == 0) v.y = max(v.y, 0.0);
  o = vec4(v, 0.0);
}`,
  // heat (x) and soot (y) carried by the wind; uBack -1 looks back a step, +1 undoes it (to find what carrying smeared)
  carry: /* glsl */ `
uniform sampler2D tWind, tHeat;
uniform vec3 uShift; uniform float uBack;
void main() {
  vec3 p = vec3(here(HN, HT)) + 0.5;
  if (uBack > 0.0) { vec4 a = texelFetch(tHeat, ivec2(gl_FragCoord.xy), 0); if (a.x + a.y < 0.004) { o = vec4(0.0); return; } }
  vec3 v = at(tWind, p / FINE, WN, WT).xyz;
  o = at(tHeat, p + (uBack < 0.0 ? uShift * FINE : vec3(0.0)) + uBack * v * uDt / CELL * FINE, HN, HT);
}`,
  // the smearing taken off again (MacCormack), then burning
  burn: /* glsl */ `
uniform sampler2D tWind, tHeat, tFwd, tBwd;
uniform vec3 uShift; uniform float uLife, uFeed, uSmoke;
void main() {
  ivec3 c = here(HN, HT); vec3 p = vec3(c) + 0.5, w = uOrg + p * CELL / FINE;
  vec3 v = at(tWind, p / FINE, WN, WT).xyz, q = p + uShift * FINE - v * uDt / CELL * FINE;
  ivec3 s = ivec3(round(uShift * FINE)), i = ivec3(floor(q - 0.5));
  // most of the box is empty air: nothing came here, nothing is lit here, so nothing is worked out (this is most of the cost saved)
  vec2 j = jet(w);
  float src = (1.0 - smoothstep(0.7, 1.05, j.y)) * smoothstep(-0.12, 0.0, j.x) * (1.0 - smoothstep(uFeed * 0.4, uFeed, j.x)) * uOn;
  vec4 fwd = cellOf(tFwd, c, HN, HT);
  vec3 bo; float bl = blast(w, bo) * uBl.w * (1.0 - lee(w));
  vec3 sv; float sp = max(seeps(w), small(w, sv));
  if (src <= 0.0 && bl <= 0.0 && sp <= 0.0 && fwd.x + fwd.y < 0.004) { o = vec4(0.0); return; }
  vec4 h = fwd + 0.5 * (cellOf(tHeat, c + s, HN, HT) - cellOf(tBwd, c, HN, HT));
  // never more or less than there was where it came from
  vec4 lo = vec4(9.0), hi = vec4(-9.0);
  for (int k = 0; k < 8; k++) { vec4 a = cellOf(tHeat, i + ivec3(k & 1, (k >> 1) & 1, k >> 2), HN, HT); lo = min(lo, a); hi = max(hi, a); }
  h = clamp(h, lo, hi);
  if (any(lessThan(q, vec3(0.0))) || any(greaterThan(q, HN))) h = vec4(0.0);
  // it burns down at its own pace here and there, so the flame tears into tongues instead of shrinking evenly
  float n = vnoise3(w * 2.3 + vec3(0.0, -uTime * 2.2, 0.0)), was = h.x;
  h.x = max(0.0, h.x - uDt / uLife * (0.35 + 0.5 * n + 1.3 * (1.0 - h.z) * (1.0 - h.z)) * (0.7 + 1.1 * (1.0 - h.x)));
  h.y = h.y * exp(-uDt * (0.35 + 1.6 * smoothstep(0.45, 0.95, p.y / HN.y))) + max(0.0, was - h.x) * uSmoke * (uKind > 0.5 ? 1.0 : 1.0 - smoothstep(0.1, 0.5, h.x));
  h.y = max(0.0, h.y - uDt * (0.05 + 0.12 * n));
  // fresh fire at the hand
  // (solid at the hand, then in gusts flying out with the jet, so it leaves in tongues and not as a hose)
  vec3 g = vec3(w.xz * 1.7 - uDir.xz * uTime * uSpeed * 1.5, w.y * 1.7 + uTime * 3.0);
  float puff = mix(1.0, smoothstep(0.36, 0.62, 0.65 * vnoise3(g) + 0.35 * vnoise3(g * 2.3 + 5.0)), smoothstep(0.25, 1.2, j.x));
  float in2 = src * min(puff, 1.0) * (1.0 - lee(w));
  h.x = max(h.x, in2);
  if (sp > h.x) { h.x = sp; h.z = mix(h.z, 0.35 + 0.6 * vnoise3(vec3(w.xz * 3.0, uTime * 2.0)), 0.5); }
  // the grain of it (z): rich and lean threads thrown out side by side, which the wind then draws out and rolls up
  vec3 gr = vec3(dot(w - uNoz, vec3(-uDir.z, 0.0, uDir.x)) / (0.25 + max(j.x, 0.0) * 0.45) * 10.0, (w.y - uNoz.y) * 9.0, j.x * 1.8 - uTime * uSpeed * 1.5);
  float grain = smoothstep(0.25, 0.75, 0.6 * vnoise3(gr) + 0.4 * vnoise3(gr * 2.1 + 9.0));
  // spinning, it's fed in two arms, rich and lean, so the twist can be seen
  vec3 way; float arm = 0.5 + 0.5 * cos(2.0 * round1(w, way) + j.x * 2.4 - uTime * 16.0);
  grain = mix(grain, 0.25 * grain + 0.85 * smoothstep(0.2, 0.8, arm), min(uTwist * 2.0, 0.8));
  h.z = mix(h.z, grain, clamp(in2 * 1.5, 0.0, 1.0));
  // a nova's or burst's front burns as it runs, in tongues side by side
  if (bl > 0.0) {
    vec3 tq = vec3(bo.xz * (3.0 + uBl.z * 1.6), w.y * 1.6 + length(w.xz - uBl.xy) * 0.7 - uBl.z);
    float tongue = smoothstep(0.25, 0.7, 0.6 * vnoise3(tq) + 0.4 * vnoise3(tq * 2.2 + 7.0));
    h.x = max(h.x, bl * mix(0.55, 1.0, tongue)); h.z = mix(h.z, max(tongue, smoothstep(0.6, 1.0, uHot) * 0.6), clamp(bl * 1.5, 0.0, 1.0));
  }
  // life has a bright cord down its middle, winding a little
  if (uKind > 3.5 && uOn > 0.0 && j.x > -0.1 && j.x < uReach * 0.8) {
    vec3 side = vec3(-uDir.z, 0.0, uDir.x), d = w - uNoz; d.y += j.x * uFall; float ph = j.x * 2.2 - uTime * 11.0, sw = 0.16 * smoothstep(0.2, 1.5, j.x) * (0.7 + 0.6 * uHot);
    vec2 q2 = vec2(dot(d, side), d.y); float c1 = length(q2 - sw * vec2(cos(ph), sin(ph))), c2 = length(q2 + sw * vec2(cos(ph), sin(ph)));
    float cord = (1.0 - smoothstep(0.1, 0.22, min(c1, c2))) * (1.0 - lee(w));
    h.x = max(h.x, cord); h.z = max(h.z, cord);
  }
  // four and five: a lance of the hottest fire down the middle
  float lance = step(uKind, 0.5) * smoothstep(0.55, 0.85, uHot) * uOn * smoothstep(-0.1, 0.05, j.x) * (1.0 - smoothstep(0.3, 0.5, j.x / uReach)) * (1.0 - smoothstep(0.14, 0.3, length(cross(w - uNoz, normalize(uDir - vec3(0.0, uFall, 0.0)))))) * (1.0 - lee(w));
  h.x = max(h.x, lance); h.z = max(h.z, lance);
  // where it strikes a body it piles up and burns brighter
  vec3 off; float skin = nearBody(w, off), hit = skin * smoothstep(1.0, 6.0, -dot(v, off) + length(v) * 0.5) * smoothstep(0.1, 0.4, h.x) * (1.0 - lee(w));
  h.x = min(1.0, h.x + hit * uDt * 5.0); h.z = min(1.0, h.z + hit * uDt * 6.0);
  vec3 away; float b = inBody(w, away);
  h *= 1.0 - 0.9 * b;
  vec3 e = min(p, HN - p) / HN; h *= smoothstep(0.0, 0.03, min(e.x, e.z)) * smoothstep(0.0, 0.06, 1.0 - p.y / HN.y);
  o = h;
}`,
  // sparks: where each is (xyz) and how much of it is left (w)
  spark: /* glsl */ `
uniform sampler2D tSpark, tWind; uniform float uTick; uniform vec3 uMoved;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy); vec4 s = texelFetch(tSpark, c, 0);
  s.xyz -= uMoved;   // (kept from the box's low corner: half floats are too coarse for the map's own coordinates)
  float k = float(c.x + c.y * ${SPARKS});
  if (s.w <= 0.0 && uBl.w > 0.0) {
    float a = uBlA.x + (rnd(k, uTick + 1.0) * 2.0 - 1.0) * uBlA.y;
    o = rnd(k, uTick) < 0.05 + 0.15 * uHot ? vec4(uBl.x + cos(a) * uBl.z, uFloor + 0.2 + rnd(k, uTick + 2.0) * uBlA.w, uBl.y + sin(a) * uBl.z, 1.0) - vec4(uOrg, 0.0) : vec4(0.0);
    return;
  }
  if (s.w <= 0.0) {
    float go = step(rnd(k, uTick), (uKind > 0.5 && uKind < 1.5 || uKind > 3.5 ? 0.03 : 0.004) + 0.05 * uHot * uHot) * uOn;
    vec3 r = vec3(rnd(k, uTick + 1.0), rnd(k, uTick + 2.0), rnd(k, uTick + 3.0)) - 0.5;
    o = go > 0.0 ? vec4(uNoz + (uDir - vec3(0.0, uFall, 0.0)) * (0.5 + 0.25 * uReach * rnd(k, uTick + 4.0)) + r * 0.35 - uOrg, 1.0) : vec4(0.0);
    return;
  }
  vec3 v = at(tWind, s.xyz / CELL, WN, WT).xyz, w = s.xyz + uOrg;
  vec3 j = vec3(vnoise3(w * 2.0 + k), vnoise3(w * 2.0 + k + 40.0), vnoise3(w * 2.0 + k + 80.0)) - 0.5;
  s.xyz += (v + j * 2.6 + vec3(0.0, 0.5, 0.0)) * uDt;
  if (s.y < uFloor - uOrg.y + 0.04) { s.y = uFloor - uOrg.y + 0.04; s.w -= uDt * 0.8; }
  s.w -= uDt * (0.55 + 0.9 * rnd(k, 5.0));
  o = s;
}`,
};

/** The flame drawn: a march through the heat, front to back, few colours, dark soot behind it. */
const FLAME = /* glsl */ `
#include <packing>
uniform vec3 uHiC, uLoC; uniform float uCut, uInk, uDetail, uThick, uHot, uStep, uReach, uTint, uJet, uKind, uFall, uPlain; uniform vec3 uNoz, uDir;
in vec3 vWorld; out vec4 fxColor;
${HASH}
${NOISE}
${DEPTH}
${MARCH}
uniform vec3 uOrg; uniform float uTime, uSpeed; uniform sampler2D tHeat, tWind;
STREAKS(streaks)
// hot to going out; uHot 0 (one rune: a low red fire) .. 0.5 (three) .. 1 (five: white and gold)
vec3 flameCol(float h, float far) {
  float a = clamp(uHot * 2.0, 0.0, 1.0), b = clamp(uHot * 2.0 - 1.0, 0.0, 1.0);
  if (uTint > 1.5) b = smoothstep(0.55, 0.72, uHot);   // (half blue is violet, so four runes are all the way there)
  // the hottest fire's colours: gold, white (paler all through, orange only at its rim) or blue (gold and orange further out, where it cools; far: 0 at the hand, 1 at its reach)
  vec3 t0 = vec3(3.6, 2.9, 1.5), t1 = vec3(3.0, 1.3, 0.1), t2 = vec3(2.5, 0.5, 0.02), t3 = vec3(1.7, 0.12, 0.03), t4 = vec3(0.5, 0.02, 0.02);
  if (uTint > 0.5 && uTint < 1.5) { t0 = vec3(3.8, 3.7, 3.4); t1 = vec3(3.4, 2.5, 1.1); t2 = vec3(2.9, 1.15, 0.1); t3 = vec3(2.1, 0.28, 0.02); }
  if (uTint > 1.5) {
    // (kept dim, since a bright blue goes to lavender in the tone map; and it changes tongue by tongue, since blue mixed with orange is violet)
    float cool = smoothstep(0.5, 0.54, far);
    t0 = mix(vec3(1.0, 2.2, 3.4), t0, cool); t1 = mix(vec3(0.04, 0.5, 2.0), t1, cool); t2 = mix(vec3(0.015, 0.16, 1.15), t2, cool); t3 = mix(vec3(0.01, 0.06, 0.5), t3, cool); t4 = mix(vec3(0.005, 0.02, 0.16), t4, cool);
  }
  vec3 c0 = mix(mix(vec3(2.6, 1.3, 0.2), vec3(3.2, 2.2, 0.8), a), t0, b), c1 = mix(mix(vec3(1.9, 0.5, 0.025), vec3(2.3, 0.88, 0.05), a), t1, b);
  vec3 c2 = mix(mix(vec3(1.35, 0.17, 0.012), vec3(1.95, 0.34, 0.014), a), t2, b), c3 = mix(mix(vec3(0.75, 0.04, 0.01), vec3(1.25, 0.085, 0.012), a), t3, b);
  vec3 c4 = mix(vec3(0.3, 0.014, 0.01), t4, b);
  h = clamp(1.0 - h, 0.0, 1.0);
  if (h < 0.18) return mix(c0, c1, h / 0.18);
  if (h < 0.42) return mix(c1, c2, (h - 0.18) / 0.24);
  if (h < 0.68) return mix(c2, c3, (h - 0.42) / 0.26);
  return mix(c3, c4, (h - 0.68) / 0.32);
}
vec3 heat(vec3 w) { return at(tHeat, (w - uOrg) / CELL * FINE, HN, HT).xyz; }
void main() {
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro), lo = uLoC, hi = uHiC, inv = 1.0 / rd;
  float t0 = boxEntry(ro, rd, lo, hi);
  vec3 tx = max((lo - ro) * inv, (hi - ro) * inv);
  float t1 = min(min(tx.x, min(tx.y, tx.z)), sceneDist(rd));
  if (t1 <= t0) discard;
  float ST = uStep;
  float t = t0 + ST * 2.0 * marchJitter();
  vec4 acc = vec4(0.0); bool empty = false;
  for (int i = 0; i < 96; i++) {
    if (t > t1 || acc.a > 0.94) break;
    vec3 w = ro + rd * t;
    vec3 d = heat(w);
    if (d.x + d.y < 0.02) { t += 0.28; empty = true; continue; }
    // (long strides through empty air; at the flame's edge back up a little, so its skin isn't skipped)
    if (empty) { empty = false; t -= 0.14; continue; }
    // finer than the grid holds: noise carried a little way by the wind, then faded for a fresh one, so it draws out into
    // licks along the flow and never slides over the flame
    // (only where something burns: smoke is soft enough without it, and there is a lot of smoke)
    float fine = 0.0;
    if (d.x > 0.03) {
    vec3 v = at(tWind, (w - uOrg) / CELL, WN, WT).xyz, q = w * vec3(3.6, 3.0, 3.6);
    float f0 = fract(uTime * 3.0), f1 = fract(f0 + 0.5), pick = abs(f0 * 2.0 - 1.0), r0 = floor(uTime * 3.0) * 7.3, r1 = floor(uTime * 3.0 + 0.5) * 7.3 + 50.0;
    vec3 q0 = q - v * (f0 - 0.5) * 0.7 + r0, q1 = q - v * (f1 - 0.5) * 0.7 + r1;
    fine = mix(vnoise3(q0) * 0.6 + vnoise3(q0 * 2.3) * 0.4, vnoise3(q1) * 0.6 + vnoise3(q1 * 2.3) * 0.4, pick) - 0.5;
    }
    // lean threads are cooler and thinner than rich ones: the flame opens up between them
    float h0 = d.x * (0.62 + 0.5 * d.z) + fine * uDetail * smoothstep(0.02, 0.25, d.x) * (1.0 - smoothstep(0.9, 1.0, d.x));
    float body = smoothstep(uCut, uCut + 0.12, h0), soot = smoothstep(0.03, 0.5, d.y + fine * 0.25 * smoothstep(0.0, 0.1, d.y)) * (1.0 - body);
    if (uKind > 3.5) {
      // life: strands of green and gold light drawn out by the air, seen through
      float m = d.x + d.y * 0.4, lines = streaks(w - uNoz, 0.35, uTime * mix(4.0, uSpeed * 0.7, uJet)), strand = smoothstep(0.42, 0.98, d.z * 0.4 + lines * 0.72 + fine * 0.35), glow = smoothstep(0.04, 0.5, m);
      vec3 lc = mix(vec3(0.5, 0.2, 0.015), vec3(1.6, 0.68, 0.05), smoothstep(0.0, 0.55, strand)); lc = mix(lc, vec3(3.2, 2.2, 0.75), smoothstep(0.6, 1.0, strand) * smoothstep(0.4, 0.85, m));
      lc = mix(lc, vec3(3.4, 3.3, 1.7), smoothstep(0.9, 1.0, d.x) * smoothstep(0.88, 1.0, d.z) * uJet);
      lc = mix(lc, vec3(0.35, 0.7, 0.08), 0.6 * (1.0 - smoothstep(0.1, 0.5, m)));
      float al = 1.0 - exp(-ST * glow * (mix(0.25, 0.6, uJet) + mix(3.6, 5.0, uJet) * strand));
      acc += vec4(lc * al, al) * (1.0 - acc.a);
      t += ST * 1.3;
      continue;
    }
    if (uKind > 0.5) {
      // frost and steam: one mist, thick where it is fresh, in a few steps of light; no glow of its own
      float m = d.x * (0.7 + 0.4 * d.z) + d.y * 0.8, dens = smoothstep(0.1, 0.75, m * (0.55 + 0.75 * d.z) + (uKind < 1.5 ? fine * 0.8 + (streaks(w - uNoz, 0.6, uTime * uSpeed * 0.6) - 0.5) * 0.7 * uJet : fine * 0.9) * smoothstep(0.04, 0.3, m));
      vec3 up = heat(w + vec3(-0.12, 0.22, 0.08)); float mu = up.x * (0.7 + 0.4 * up.z) + up.y * 0.8;
      float li = clamp((m - mu) * 2.6 + 0.1 + fine * 0.8 + (d.z - 0.5) * 0.45 + d.x * 0.3, 0.0, 1.0);
      if (uKind < 1.5) li = clamp(li + 0.05 + fine * 0.8 + (streaks(w - uNoz, 0.6, uTime * mix(5.0, uSpeed * 0.6, uJet)) - 0.5) * 0.9, 0.0, 1.0);
      li -= uPlain * 0.22;   // (bluer, to show on pale stone)
      vec3 mc = uKind < 1.5 ? mix(mix(vec3(0.06, 0.16, 0.42), vec3(0.26, 0.5, 0.86), smoothstep(0.0, 0.45, li)), vec3(1.0, 1.14, 1.28), smoothstep(0.42, 0.88, li))
        : mix(mix(vec3(0.13, 0.115, 0.14), vec3(0.36, 0.33, 0.33), smoothstep(0.0, 0.45, li)), vec3(0.95, 0.9, 0.82), smoothstep(0.4, 0.95, li));
      // steam is warm where it leaves the hand
      if (uKind > 1.5) mc += vec3(0.5, 0.2, 0.05) * smoothstep(0.75, 1.0, d.x) * 0.5;
      float am = 1.0 - exp(-ST * 1.3 * dens * uThick * (0.7 + 0.8 * d.x));
      acc += vec4(mc * am, am) * (1.0 - acc.a);
      t += ST * 1.3;
      continue;
    }
    // which way the heat falls off: a roll's top is brighter than its underside, so it has a shape
    vec3 u3 = heat(w + vec3(-0.1, 0.2, 0.06));
    float lit = clamp((d.x * (0.62 + 0.5 * d.z) - u3.x * (0.62 + 0.5 * u3.z)) * 2.6 + 0.35, 0.0, 1.0);
    float h = clamp((h0 - uCut) / (1.0 - uCut), 0.0, 1.0);
    // (white only in the freshest fire; the rest runs from yellow to a deep red)
    float k = pow(h, 1.4) * 0.95 - 0.1 + (lit - 0.5) * 0.75 + (d.z - 0.62) * 0.6 + fine * 1.1;
    k -= 0.14 * smoothstep(0.5, 1.0, uHot);
    float root = dot(w - uNoz, uDir), mid = length(cross(w - uNoz, normalize(uDir - vec3(0.0, uFall, 0.0))));
    vec3 c = flameCol(clamp(min(k, 0.76 + 0.26 * smoothstep(0.86, 0.98, d.x)), 0.0, 1.0), max(root, 0.0) / uReach + fine * 0.9 + (d.z - 0.5) * 0.2);
    // from four runes on its middle burns blue-white, like a forced torch
    c = mix(c, mix(vec3(0.4, 1.7, 4.2), vec3(3.4, 3.8, 4.6), 1.0 - smoothstep(0.05, 0.22, mid)) * (0.6 + 0.6 * lit),
      uJet * smoothstep(0.55, 0.85, uHot) * smoothstep(0.72, 0.92, d.x) * (1.0 - smoothstep(0.25, 0.55, (root + fine * 1.5) / uReach)) * (1.0 - smoothstep(0.25, 0.6, mid + fine * 0.3)));
    float a = 1.0 - exp(-(body > 0.0 ? ST : ST * 1.8) * (body * uInk * (0.35 + 0.9 * h) + soot * uThick));
    // smoke: dark underneath, a little sky on its tops, and lit from inside where there's still heat in it
    float top = clamp((d.y - u3.y) * 3.0 + 0.4, 0.0, 1.0);
    vec3 sm = mix(vec3(0.02, 0.016, 0.016), vec3(0.2, 0.17, 0.165), top) + vec3(0.9, 0.16, 0.02) * smoothstep(0.03, 0.2, d.x) * 0.6;
    c = mix(sm, c, body);
    acc += vec4(c * a, a) * (1.0 - acc.a);
    t += body > 0.0 ? ST : ST * 1.8;
  }
  if (acc.a < 0.004) discard;
  fxColor = acc;
}`;

const SPARK_VERT = /* glsl */ `
uniform sampler2D tSpark; uniform vec4 uLean; uniform vec3 uOrg; uniform float uPx, uKind; in float aId; out float vLife, vTurn; out vec2 vDir;
void main() {
  ivec2 c = ivec2(int(aId) % ${SPARKS}, int(aId) / ${SPARKS}); vec4 s = texelFetch(tSpark, c, 0);
  vLife = s.w;
  vec3 w = s.xyz + uOrg; w.y += dot(uLean.xy, w.xz - uLean.zw);
  vec4 mv = viewMatrix * vec4(w, 1.0);
  gl_Position = s.w > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
  vTurn = aId; gl_PointSize = max(1.5, uPx * (uKind > 0.5 && uKind < 1.5 ? 0.16 + 0.16 * fract(aId * 0.37) : uKind > 3.5 ? 0.11 : 0.06) * (0.5 + 0.5 * s.w) / -mv.z);
}`;
const SPARK_FRAG = /* glsl */ `
uniform float uKind, uTime; in float vLife, vTurn; out vec4 fxColor;
void main() {
  float m = 1.0 - smoothstep(0.25, 1.0, length(gl_PointCoord * 2.0 - 1.0));
  vec3 c = mix(vec3(0.9, 0.12, 0.01), vec3(3.2, 1.7, 0.3), smoothstep(0.15, 0.8, vLife));
  if (uKind > 0.5) c = uKind < 1.5 ? vec3(1.3, 1.9, 2.4) : uKind > 3.5 ? vec3(2.8, 2.2, 0.8) : vec3(1.1);
  // frost throws snowflakes: six arms, turning, catching the light now and then
  if (uKind > 0.5 && uKind < 1.5) {
    vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q), a = atan(q.y, q.x) + vTurn + uTime * (fract(vTurn * 0.61) - 0.5) * 5.0, s = abs(sin(a * 3.0)) * r;
    m = max((1.0 - smoothstep(0.1, 0.24, s)) * (1.0 - smoothstep(0.75, 1.0, r)), 1.0 - smoothstep(0.15, 0.4, r));
    c = mix(vec3(0.85, 1.05, 1.3), vec3(2.6, 2.8, 3.0), pow(0.5 + 0.5 * sin(uTime * 9.0 + vTurn * 2.4), 6.0));
  }
  fxColor = vec4(c, 1.0) * m * smoothstep(0.0, 0.2, vLife);
}`;

/** Dials: how the air behaves and how the flame is drawn. */
export const LOOK = { swirl: 24, lift: 12, swell: 1.2, life: 0.85, speed: 2, rounds: COARSE ? 8 : 16, feed: 0.55, rough: 1.3, cut: 0.16, ink: 10, detail: 0.7, smoke: 0.9, twist: 0.55, crest: 1.3, blastLife: 0.65, blastSmoke: 0.75, tint: 1, thick: 2.2, res: COARSE ? 0.42 : 0.5, wet: COARSE ? 0.5 : 0.6, step: COARSE ? 0.12 : 0.1 };

/** A nova or burst going off: where, how far it reaches, which way and how far to either side (rad; a nova's is pi), its runes. */
/** `line`: it bursts out of a crack r long, running the way it faces for `time` s, and this far to either side of it (u). */
export interface Blast { x: number; z: number; r: number; face: number; half: number; n: number; line?: { wide: number; time: number } }
/** Seconds its front takes to reach a nova of one rune's radius (4.2 u); a bigger one takes longer, so fronts all run at one speed. */
const RUN = 0.34, RUN_R = 4.2;
/** How long (s) a nova or burst of radius r runs out for. */
const runOf = (r: number, line?: Blast['line']): number => line ? line.time : RUN * Math.min(3, Math.max(0.7, r / RUN_R));
/** How far out (u) the front of a nova or burst of radius r is, q of its run in: what rides it keeps to this. */
const frontAt = (r: number, q: number): number => 0.35 + (r - 0.35) * (1 - (1 - q) ** 1.3);
/** The same, at `age` s. */
export const blastFront = (r: number, age: number): number => frontAt(r, Math.min(1, Math.max(0, age / runOf(r))));

/** A floor's fire this far (u) from its box has jumped, not walked: a hasted run trails by about 2. */
const JUMP = 4;
/** What the air carries. Frost sinks and creeps, steam swells and rises, water falls; life is light, and only drifts. */
export type Kind = 'fire' | 'frost' | 'steam' | 'water' | 'life';
const KINDS: readonly Kind[] = ['fire', 'frost', 'steam', 'water', 'life'];
/** A body in the way; burn: how hard it burns, 0..1. */
export interface Body { x: number; z: number; r: number; h: number; burn?: number }
/** A small fire along a line a-b, its radius, how hot (0..1) and how fast it throws its fire (u/s); torn: its flames are torn along that flight, as a beam's are. */
export interface Emit { a: readonly [number, number, number]; b: readonly [number, number, number]; r: number; hot: number; v: readonly [number, number, number]; torn?: boolean }
/** What burns without being cast: what seeps from the floor at (x, z), 0..1, and the small fires; the middle of the box
 * while nothing is being cast, and how big its cells of wind are (a small fire wants small ones); how long its flames last, beside the spray's (0.75 unless given). */
export interface Ground { at: ((x: number, z: number) => number) | null; x: number; z: number; emits?: readonly Emit[]; cell?: number; life?: number;
  /** How hot its fire burns (0 a low red one .. 1 white), and how much smoke it makes (0.25 unless given). */
  hot?: number; smoke?: number;
  /** How much it rises and swells, beside a spray's (1 unless given). */
  rise?: number;
  /** It fits the small box, and which of a cast's such boxes it burns in: a hit that jumps leaves the old one to burn out (0, 1), and a swing's fire has its own (2). */
  spot?: 0 | 1 | 2; }

/** What a jet needs of a spray. */
export type JetIn = Pick<SprayIn, 'seat' | 'n' | 'half' | 'range' | 'reach' | 'x' | 'z' | 'ang'>;

type RT = THREE.WebGLRenderTarget;
const target = (g: { n: THREE.Vector3; cols: number; rows: number }, filter: THREE.MagnificationTextureFilter = THREE.LinearFilter): RT =>
  new THREE.WebGLRenderTarget(g.n.x * g.cols, g.n.z * g.rows, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: filter, magFilter: filter, depthBuffer: false, generateMipmaps: false });

/**
 * What the passes write on the way, one set for every box: they run one box after another, and only the wind, the push
 * and the heat of a box last from step to step. (The heat is by far the biggest: some 14 MB a grid.)
 */
interface Work { wind: RT; press: RT; curl: RT; div: RT; heat: RT; fwd: RT; bwd: RT }
const work: Record<Size, { users: number; made: Work | null }> = { full: { users: 0, made: null }, small: { users: 0, made: null } };
const workOf = (size: Size): Work => {
  const { wind, heat } = GRIDS[size], near = THREE.NearestFilter;
  return (work[size].made ??= { wind: target(wind), press: target(wind, near), curl: target(wind, near), div: target(wind, near), heat: target(heat), fwd: target(heat), bwd: target(heat) });
};

export class FluidFlame {
  readonly group = new THREE.Group();
  private quad = new FullScreenQuad();
  private readonly grid: typeof GRIDS.full;
  private own: { wind: RT; press: RT; heat: RT };
  private spark = [0, 1].map(() => new THREE.WebGLRenderTarget(SPARKS, SPARKS, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }));
  private S = {
    WN: { value: WIND.n }, HN: { value: HEAT.n },
    uLean: { value: new THREE.Vector4() }, uOrg: { value: new THREE.Vector3() }, uNoz: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(1, 0, 0) }, uFall: { value: 0 },
    uTime: { value: 0 }, uDt: { value: 1 / 60 }, uOn: { value: 0 }, uReach: { value: 7 }, uWall: { value: 99 }, uHalf: { value: 0.3 }, uFloor: { value: 0 }, uSpeed: { value: 14 },
    uBody: { value: Array.from({ length: BODIES }, () => new THREE.Vector4()) }, uSeed: { value: 7 },
    uLine: { value: 0 }, uShift: { value: new THREE.Vector3() }, uSwirl: { value: 0 }, uLift: { value: 0 }, uSwell: { value: 0 }, uLife: { value: 1 }, uMoved: { value: new THREE.Vector3() }, uBack: { value: -1 }, uTick: { value: 0 }, uFeed: { value: 2 }, uSmoke: { value: 0.5 }, uRough: { value: 0.5 }, uHot: { value: 0.5 }, uTwist: { value: 0 }, uCell: { value: CELL }, uBl: { value: new THREE.Vector4() }, uBlA: { value: new THREE.Vector4() }, uJet: { value: 1 }, uKind: { value: 0 }, uLiftS: { value: 4.5 }, uBurn: { value: new Float32Array(BODIES) }, uGround: { value: 0 }, uCast: { value: 0 },
    uEmA: { value: Array.from({ length: EMITS }, () => new THREE.Vector4()) }, uEmB: { value: Array.from({ length: EMITS }, () => new THREE.Vector4()) }, uEmRun: { value: Array.from({ length: EMITS }, () => new THREE.Vector4()) }, uEmV: { value: Array.from({ length: EMITS }, () => new THREE.Vector3()) }, tGround: { value: null as THREE.Texture | null },
    tWind: { value: null as THREE.Texture | null }, tCurl: { value: null as THREE.Texture | null }, tHeat: { value: null as THREE.Texture | null },
    tDiv: { value: null as THREE.Texture | null }, tPress: { value: null as THREE.Texture | null }, tFwd: { value: null as THREE.Texture | null }, tBwd: { value: null as THREE.Texture | null }, tSpark: { value: null as THREE.Texture | null },
  };
  private mats: Record<string, THREE.RawShaderMaterial> = {};
  private draw = { uBoxC: { value: new THREE.Vector3() }, uBoxH: { value: SIZE.clone().multiplyScalar(0.5) }, uLoC: { value: new THREE.Vector3() }, uHiC: { value: new THREE.Vector3() }, uCut: { value: 0 }, uInk: { value: 0 }, uDetail: { value: 0 }, uThick: { value: 1 }, uStep: { value: 0.08 }, uTint: { value: 0 }, uPlain: { value: 0 }, uPx: { value: 1000 } };
  private placed = false;
  private fresh = true;
  private readonly lo = new THREE.Vector3();
  private readonly hi = new THREE.Vector3();
  private readonly box = new THREE.Vector3();
  /** Where it was last sprayed from (x, z). */
  private readonly from = new THREE.Vector2();
  private tick = 0;
  /** Steps since the spray stopped: once the last soot has gone nothing is worked out or drawn. */
  private idle = 1e9;
  private readonly mesh: THREE.Mesh;
  private readonly small = new THREE.Scene();
  /** Water is drops that the air steers, and not the air's own density. */
  private readonly water: WaterDrops;
  private readonly pic = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });

  constructor(readonly size: Size = 'full') {
    work[size].users++;
    const { wind, heat } = this.grid = GRIDS[size];
    this.own = { wind: target(wind), press: target(wind, THREE.NearestFilter), heat: target(heat) };
    this.S.WN.value = wind.n; this.S.HN.value = heat.n;
    for (const [k, body] of Object.entries(PASS)) this.mats[k] = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: this.S, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `${GRID}\nout vec4 o;\n${HASH}${NOISE}${SCENE}${body}`,
    });
    const flame = premulMaterial(new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: { ...FX_U, ...this.S, ...this.draw }, side: THREE.BackSide,
      vertexShader: 'uniform vec3 uBoxC, uBoxH; out vec3 vWorld; void main() { vWorld = uBoxC + position * uBoxH; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0); }',
      fragmentShader: GRID + FLAME,
    }));
    flame.depthTest = false;   // (the box's far side can lie under the floor; the march stops at the scene itself)
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), flame);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
    const g = new THREE.BufferGeometry(), n = SPARKS * SPARKS;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aId', new THREE.BufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1));
    const pts = new THREE.Points(g, premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...this.S, ...this.draw }, vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG })));
    pts.frustumCulled = false; pts.renderOrder = 5;
    // the march is by far the dearest thing to draw, and flame is soft: it goes into a smaller picture first (LOOK.res), which
    // is then laid over the scene. It is made when the effects are drawn, since only then is the scene's depth known.
    this.small.add(this.mesh);
    const lay = premulMaterial(new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: { tPic: { value: this.pic.texture } }, vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D tPic; in vec2 vUv; out vec4 fxColor; void main() { fxColor = texture(tPic, vUv); if (fxColor.a < 0.004) discard; }',
    }));
    lay.depthTest = false;
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lay);
    sheet.frustumCulled = false; sheet.renderOrder = 3;
    sheet.onBeforeRender = (r, _s, cam) => {
      if (FX_U.uGraded.value) return;   // the grade's mask: the same picture again
      const keep = r.getRenderTarget(), auto = r.autoClear, col = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(), W = keep?.width ?? r.domElement.width, H = keep?.height ?? r.domElement.height;
      this.pic.setSize(Math.max(1, Math.round(W * LOOK.res)), Math.max(1, Math.round(H * LOOK.res)));
      const res = FX_U.uRes.value, was = res.clone(); res.set(this.pic.width, this.pic.height);
      r.setRenderTarget(this.pic); r.setClearColor(0, 0); r.autoClear = false; r.clear(true, false, false); r.render(this.small, leaned(cam, this.S.uLean.value));
      res.copy(was); r.setRenderTarget(keep); r.setClearColor(col, a); r.autoClear = auto;
    };
    this.water = new WaterDrops(this.S, `${GRID}${HASH}${NOISE}${SCENE}`, COARSE ? 52 : 72, () => LOOK.wet);
    this.water.mesh.renderOrder = 3;
    this.group.add(sheet, pts, this.water.mesh);
    this.group.visible = false;
  }

  private readonly mask = new THREE.DataTexture(new Uint8Array(WIND.n.x * WIND.n.z), WIND.n.x, WIND.n.z, THREE.RedFormat);
  private blast: Blast | null = null;
  private blastAge = 0;
  private sinceCast = 9;
  /** How long the flames of a floor's fire last while nothing has been cast since; 0: something has. */
  private low = 0;
  private lowSmoke = 0.25;
  private lowRise = 1;
  /** Set a nova or burst off; step() then runs it. */
  start(r: THREE.WebGLRenderer, b: Blast): void {
    const S = this.S, nova = b.half > 3, cell = Math.max(CELL, nova ? ((b.r * 1.15 + 0.8) * 2) / WIND.n.x : (b.r * 1.05 + 0.6) / ((0.5 + AHEAD) * WIND.n.x));
    // (a box that a bigger nova has just burned in stays as coarse as it is, or that fire would vanish)
    if (this.idle >= this.rest || cell > S.uCell.value || (cell < S.uCell.value && this.sinceCast > 1.5)) { this.clear(r); S.uCell.value = cell; }
    this.blast = b; this.blastAge = 0; this.idle = 0; S.uHot.value = (b.n - 1) / 4;
  }

  /** A pass that makes this box's own grid anew: written beside the old one, which then becomes the spare. */
  private renew(r: THREE.WebGLRenderer, name: string, grid: 'wind' | 'press' | 'heat'): void {
    const w = workOf(this.size), was = this.own[grid];
    this.pass(r, name, w[grid]); this.own[grid] = w[grid]; w[grid] = was;
  }

  private pass(r: THREE.WebGLRenderer, name: string, to: RT): void { this.quad.material = this.mats[name]; r.setRenderTarget(to); this.quad.render(r); }

  /** Empty air. */
  clear(r: THREE.WebGLRenderer): void {
    const keep = r.getRenderTarget(), col = r.getClearColor(new THREE.Color()), a = r.getClearAlpha();
    r.setClearColor(0, 0);
    for (const t of [this.own.wind, this.own.press, this.own.heat, ...this.spark]) { r.setRenderTarget(t); r.clear(true, false, false); }
    this.water.clear(r);
    r.setClearColor(col, a); r.setRenderTarget(keep);
    this.placed = false; this.fresh = true; this.idle = 1e9; this.blast = null;
  }

  /**
   * One step of dt seconds: `spray` as the sim has it (null: not casting), `hand` where the flame leaves the caster, and
   * the bodies it has to go round.
   */
  step(r: THREE.WebGLRenderer, dt: number, spray: JetIn | null, hand: [number, number, number] | null, bodies: readonly Body[], floor = 0, kind: Kind = 'fire', ground: Ground | null = null): void {
    const S = this.S;
    let b = this.blast;
    const run = b ? runOf(b.r, b.line) : 1;
    if (b && (this.blastAge += dt) > run) b = this.blast = null;
    if (KINDS[S.uKind.value] !== kind) { const keepB = b, age = this.blastAge; this.clear(r); this.blast = keepB; this.blastAge = age; S.uKind.value = KINDS.indexOf(kind); }
    const alight = kind === 'fire' && bodies.some((x) => x.burn), seeping = !!ground && (!!ground.at || alight || !!ground.emits?.length), fine = ground?.cell ?? CELL;
    if (seeping && !spray && !b && (this.idle >= this.rest || (this.idle >= 1 && S.uCell.value !== fine) || fine > S.uCell.value + 1e-6)) { this.clear(r); S.uCell.value = fine; }
    this.idle = spray || b || seeping ? 0 : this.idle + dt;
    this.group.visible = this.idle < this.rest;
    if (!this.group.visible) { this.placed = false; return; }
    // a spray wants fine air again, once a big nova's fire has gone
    if (spray && !b && S.uCell.value !== CELL && this.sinceCast > 1.5) { this.clear(r); this.idle = 0; S.uCell.value = CELL; }
    this.tick++; this.sinceCast = spray || b ? 0 : this.sinceCast + dt;
    S.uTime.value += dt; S.uDt.value = dt; S.uTick.value = (this.tick % 9973) * 7; S.uFloor.value = floor;
    S.uOn.value = spray ? 1 : 0; S.uBl.value.w = 0; if (spray) S.uLine.value = 0;
    const cell = S.uCell.value, was = S.uOrg.value.clone(), size = this.grid.wind.n.clone().multiplyScalar(cell);
    // its front runs out by itself, also while its caster already sprays
    if (b) {
      const q = this.blastAge / run;
      S.uBl.value.set(b.x, b.z, b.line ? b.r * q : frontAt(b.r, q), 1 - THREE.MathUtils.smoothstep(q, b.line ? 0.9 : 0.65, 1));
      S.uLine.value = b.line?.wide ?? 0;
      S.uBlA.value.set(b.face, b.half, b.line ? 3.5 : ((b.r - 0.35) * 1.3 * (1 - q) ** 0.3) / run, LOOK.crest * (0.8 + 0.12 * b.n));
    }
    if (spray) {
      S.uJet.value = 1;
      S.uDir.value.set(Math.cos(spray.ang), 0, Math.sin(spray.ang));
      S.uNoz.value.set(spray.x + S.uDir.value.x * 0.6, floor + 1.2, spray.z + S.uDir.value.z * 0.6);
      S.uHot.value += ((spray.n - 1) / 4 - S.uHot.value) * (this.placed ? 1 - Math.exp(-dt * 8) : 1);
      if (hand) S.uNoz.value.set(...hand);
      S.uReach.value = Math.max(1.2, Math.min(spray.reach || spray.range, spray.range)); S.uHalf.value = spray.half;
      // (a lotus or a turret blows from over their heads: down, to come among them before its end)
      S.uFall.value = (Math.max(0, S.uNoz.value.y - floor - 1.5) * 1.6) / S.uReach.value;
      // (cut short by a wall, as from-sim.ts tells it: how far ahead of the hand it stands)
      const walled = spray.reach > 0.5 && spray.reach < spray.range - 0.25;
      S.uWall.value = walled ? Math.max(0.1, spray.reach - (S.uNoz.value.x - spray.x) * S.uDir.value.x - (S.uNoz.value.z - spray.z) * S.uDir.value.z) : 99;
      S.uSpeed.value = LOOK.speed * spray.range;
      // the box: most of it ahead of the caster, moved by whole cells of wind so nothing blurs
      const ahead = b ? 0 : 0.24, want = new THREE.Vector3(spray.x + S.uDir.value.x * size.x * ahead - size.x / 2, floor, spray.z + S.uDir.value.z * size.z * ahead - size.z / 2);
      const org = new THREE.Vector3(Math.round(want.x / cell) * cell, floor, Math.round(want.z / cell) * cell);
      if (!this.placed) { this.clear(r); this.idle = 0; this.blast = b; S.uOrg.value.copy(org); this.box.copy(want); this.placed = true; }
      // (cast again from somewhere else, or blinked: the box is there at once, and the old fire keeps its place while it is still inside)
      if (Math.hypot(spray.x - this.from.x, spray.z - this.from.y) > 2) this.box.copy(want);
      this.from.set(spray.x, spray.z);
      // (it swings after a turn, so the fire already out there has time to burn down before the box leaves it)
      this.box.lerp(want, 1 - Math.exp(-dt * 5)); org.set(Math.round(this.box.x / cell) * cell, floor, Math.round(this.box.z / cell) * cell);
      S.uShift.value.copy(org).sub(S.uOrg.value).divideScalar(cell).round();
      S.uOrg.value.copy(org);
    } else if (b) {
      const nova = b.half > 3, dir = S.uDir.value.set(Math.cos(b.face), 0, Math.sin(b.face)), fwd = nova ? 0 : AHEAD;
      S.uJet.value = 0; S.uNoz.value.set(b.x, floor + 0.6, b.z); S.uReach.value = b.r; S.uSpeed.value = 0;
      const org = new THREE.Vector3(b.x + dir.x * size.x * fwd - size.x / 2, 0, b.z + dir.z * size.z * fwd - size.z / 2).divideScalar(cell).round().multiplyScalar(cell).setY(floor);
      if (!this.placed) { S.uOrg.value.copy(org); this.placed = true; }
      S.uShift.value.copy(org).sub(S.uOrg.value).divideScalar(cell).round(); S.uOrg.value.copy(org);
      this.box.copy(org);
    } else if (seeping && ground) {
      // A pooled box may still carry the last spray's speed and rune count.
      S.uSpeed.value = 0; S.uHot.value = ground.hot ?? 0; S.uJet.value = 0;
      const want = new THREE.Vector3(ground.x - size.x / 2, floor, ground.z - size.z / 2);
      if (!this.placed) { this.box.copy(want); S.uOrg.value.copy(want).divideScalar(cell).round().multiplyScalar(cell).setY(floor); this.placed = true; }
      // (the wearer of an aura blinked: the box is there at once, as a spray's is)
      if (Math.hypot(want.x - this.box.x, want.z - this.box.z) > JUMP) this.box.copy(want);
      this.box.lerp(want, 1 - Math.exp(-dt * 5));
      const org = this.box.clone().divideScalar(cell).round().multiplyScalar(cell).setY(floor);
      S.uShift.value.copy(org).sub(S.uOrg.value).divideScalar(cell).round(); S.uOrg.value.copy(org);
    } else S.uShift.value.set(0, 0, 0);
    // (as it really moved, for what isn't kept in cells: up and down it follows the floor, by less than a cell at a time)
    S.uMoved.value.copy(S.uOrg.value).sub(was);
    // what lies on the floor under the box, a texel a cell of wind
    const spots: THREE.Box3[] = [];
    S.uGround.value = ground?.at ? 1 : 0;
    if (ground?.at) {
      const px = this.mask.image.data as Uint8Array, n = WIND.n.x, all = new THREE.Box3(), p = new THREE.Vector3();
      for (let j = 0, k = 0; j < WIND.n.z; j++) for (let i = 0; i < n; i++, k++) {
        const x = S.uOrg.value.x + (i + 0.5) * cell, z = S.uOrg.value.z + (j + 0.5) * cell, v = ground.at(x, z);
        px[k] = Math.round(255 * Math.min(1, v)); if (v > 0) all.expandByPoint(p.set(x, 0, z));
      }
      this.mask.magFilter = this.mask.minFilter = THREE.LinearFilter; this.mask.needsUpdate = true; S.tGround.value = this.mask;
      if (!all.isEmpty()) spots.push(all.expandByScalar(1.2));
    }
    bodies.forEach((x, i) => { if (i < BODIES) S.uBurn.value[i] = kind === 'fire' && ground ? x.burn ?? 0 : 0; if (S.uBurn.value[i]) spots.push(new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x.x, 0, x.z), new THREE.Vector3(3, 1, 3))); });
    S.uCast.value = spray || this.sinceCast < 1.5 ? 1 : 0;
    for (let i = 0; i < EMITS; i++) { const e = ground?.emits?.[i]; const run = S.uEmRun.value[i]; if (!e) { S.uEmB.value[i].w = 0; run.set(0, 0, 0, 0); continue; } const fly = e.torn ? dt * 0.8 : 0; run.set(run.x + e.v[0] * fly, run.y + e.v[1] * fly, run.z + e.v[2] * fly, e.torn ? 1 : 0); S.uEmA.value[i].set(...e.a, e.r); S.uEmB.value[i].set(...e.b, e.hot); S.uEmV.value[i].set(...e.v); spots.push(new THREE.Box3().setFromPoints([new THREE.Vector3(...e.a), new THREE.Vector3(...e.b)]).expandByScalar(e.r + 1 + (e.torn ? Math.hypot(...e.v) * 0.12 : 0))); }
    S.uBody.value.forEach((v, i) => { const b = bodies[i]; if (b) v.set(b.x, b.z, b.r, b.h); else v.set(0, 0, 0, 0); });
    S.uSwirl.value = LOOK.swirl; S.uLift.value = LOOK.lift; S.uSwell.value = LOOK.swell; S.uLife.value = LOOK.life; S.uFeed.value = LOOK.feed * S.uReach.value; 
    // what the runes change besides size and colour: one is a lazy lick of fire (its smoke kept thin: a small flame is soon lost in it); five a fast, clean, spinning jet
    const hot = S.uHot.value, more = Math.max(0, hot - 0.5) * 2, less = Math.max(0, 0.5 - hot) * 2;
    S.uRough.value = LOOK.rough * (1 + 0.5 * less - 0.45 * more); S.uSmoke.value = LOOK.smoke * (1 - 0.32 * less - 0.65 * more); S.uLife.value = LOOK.life * (1 + 0.5 * less); S.uTwist.value = LOOK.twist * more;
    S.uSpeed.value *= 1 - 0.3 * less + 0.2 * more; S.uLift.value *= 1 + 0.2 * less - 0.4 * more;
    // a nova or burst burns out behind its front, so it stays a ring
    if (!S.uJet.value) { S.uLife.value *= LOOK.blastLife; S.uSmoke.value *= LOOK.blastSmoke; S.uTwist.value *= 1.3; }
    S.uLiftS.value = 4.5;
    // a floor or a body burns low and steadily: shorter flames, and hardly any smoke or it would hide them
    // (also as it goes out, or its last flames would puff up like a blast's)
    if (spray || b) this.low = 0; else if (seeping) { this.low = ground?.life ?? 0.75; this.lowSmoke = ground?.smoke ?? 0.25; }
    if (kind === 'fire' && this.low && this.sinceCast > 1) { S.uSmoke.value = LOOK.smoke * this.lowSmoke; S.uLife.value = LOOK.life * this.low; if (ground?.rise !== undefined) this.lowRise = ground.rise; else if (seeping) this.lowRise = 1; S.uLift.value *= this.lowRise; S.uSwell.value *= this.lowRise; }
    // frost falls and creeps outward; steam swells, rises and hangs
    if (kind === 'frost') { S.uLift.value = -9; S.uLiftS.value = -5; S.uSwell.value = 0; S.uLife.value = 0.7; S.uSmoke.value = 0.9; }
    if (kind === 'steam') { S.uLift.value = 7; S.uLiftS.value = 3; S.uSwell.value = LOOK.swell * 1.2; S.uLife.value = 0.55; S.uSmoke.value = 0.6; }
    // (water's drops weigh on the air no more than this: fluid-water.ts moves them)
    if (kind === 'water') { S.uLift.value = S.uLiftS.value = S.uSwell.value = S.uTwist.value = 0; S.uSpeed.value *= 1.6; S.uRough.value *= 0.5; }
    if (kind === 'life') { S.uLift.value = 3; S.uLiftS.value = 1.5; S.uSwell.value = 0; S.uLife.value = S.uJet.value ? 1.0 : 0.45; S.uSmoke.value = 0.4; S.uTwist.value = LOOK.twist; if (spray) S.uHalf.value = Math.max(0.2, spray.half * 1.5); }
    S.uSmoke.value *= this.haze;
    const keep = r.getRenderTarget(), auto = r.autoClear;
    r.autoClear = false;
    const o = this.own, W = workOf(this.size);
    S.tWind.value = o.wind.texture; S.tHeat.value = o.heat.texture;
    this.pass(r, 'curl', W.curl); S.tCurl.value = W.curl.texture;
    this.renew(r, 'wind', 'wind'); S.tWind.value = o.wind.texture;
    this.pass(r, 'div', W.div); S.tDiv.value = W.div.texture;
    for (let k = 0; k < LOOK.rounds; k++) { S.tPress.value = o.press.texture; this.renew(r, 'press', 'press'); }
    S.tPress.value = o.press.texture;
    this.renew(r, 'still', 'wind'); S.tWind.value = o.wind.texture;
    if (kind === 'water') this.water.move(r, 1 + 4 * hot);
    else {
      S.uBack.value = -1; this.pass(r, 'carry', W.fwd);
      S.tHeat.value = W.fwd.texture; S.uBack.value = 1; this.pass(r, 'carry', W.bwd);
      S.tHeat.value = o.heat.texture; S.tFwd.value = W.fwd.texture; S.tBwd.value = W.bwd.texture;
      this.renew(r, 'burn', 'heat'); S.tHeat.value = o.heat.texture;
      S.tSpark.value = this.spark[0].texture; this.pass(r, 'spark', this.spark[1]); this.spark.reverse(); S.tSpark.value = this.spark[0].texture;
    }
    for (const m of this.group.children) m.visible = (m === this.water.mesh) === (kind === 'water');
    r.setRenderTarget(keep); r.autoClear = auto;
    const D = this.draw;
    // what is drawn: the box round where the spray has lately been, so the empty rest of the grid costs no pixels
    const lo = S.uOrg.value.clone(), hi = lo.clone().add(size);
    if (b) spots.push(new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(b.x, 0, b.z), new THREE.Vector3(1, 0, 1).multiplyScalar(b.r * 2.3 + 2.4)));
    if (spray) {
      const n = S.uNoz.value, e = n.clone().addScaledVector(S.uDir.value, S.uReach.value * 1.15), wide = 1.2 + S.uReach.value * 0.3;
      spots.push(new THREE.Box3().setFromPoints([n, e]).expandByScalar(wide));
    }
    if (spots.length) {
      const { min: near, max: far } = spots.reduce((a, x) => a.union(x), new THREE.Box3());
      if (this.fresh) { this.lo.copy(near); this.hi.copy(far); this.fresh = false; }
      const k = 1 - Math.exp(-dt * 0.8);   // it grows at once and shrinks slowly, behind the smoke
      this.lo.set(Math.min(near.x, this.lo.x + (near.x - this.lo.x) * k), 0, Math.min(near.z, this.lo.z + (near.z - this.lo.z) * k));
      this.hi.set(Math.max(far.x, this.hi.x + (far.x - this.hi.x) * k), 0, Math.max(far.z, this.hi.z + (far.z - this.hi.z) * k));
    }
    lo.x = Math.max(lo.x, this.lo.x); lo.z = Math.max(lo.z, this.lo.z); hi.x = Math.min(hi.x, this.hi.x); hi.z = Math.min(hi.z, this.hi.z);
    D.uLoC.value.copy(lo); D.uHiC.value.copy(hi); D.uBoxC.value.copy(lo).add(hi).multiplyScalar(0.5); D.uBoxH.value.copy(hi).sub(lo).multiplyScalar(0.5);
    D.uCut.value = LOOK.cut; D.uInk.value = LOOK.ink; D.uDetail.value = LOOK.detail; D.uThick.value = LOOK.thick * (kind === 'steam' ? 0.75 : kind === 'frost' ? 1.1 : 1) * (kind === 'fire' ? 1 : (S.uJet.value ? 1 : S.uLine.value ? 1.2 : 0.6) * (0.45 + 0.55 * this.haze)) * (this.plain && kind !== 'fire' ? 2.6 : 1); D.uPlain.value = this.plain && kind === 'frost' ? 1 : 0; D.uStep.value = LOOK.step; D.uTint.value = LOOK.tint; D.uPx.value = r.domElement.height * 2;
  }

  /** The hillside it lies on: u up for each u along x and z, and where it is level (lean.ts). */
  get lean(): THREE.Vector4 { return this.S.uLean.value; }

  /** How much of its smoke it makes, and how thick its mist lies (1: all of it). */
  haze = 1;

  /** A turret's or a goblin's: its mist is thicker, and its frost bluer, so one rune of it can be seen coming from afar. */
  plain = false;

  /** Its place in the order the effects are drawn in. */
  set layer(k: number) { this.group.children[0].renderOrder = this.water.mesh.renderOrder = k; }

  /** Seconds after letting go until the air is empty: water has fallen long before smoke has gone. */
  private get rest(): number { return this.S.uKind.value === 3 ? 1.5 : this.size === 'small' ? 3 : REST; }

  /** Whether anything still burns, falls or hangs in the air. */
  get busy(): boolean { return this.idle < this.rest || !!this.blast; }

  /** Let go of everything in the air: the next cast starts in an empty box. */
  forget(): void { this.idle = 1e9; this.blast = null; this.placed = false; this.fresh = true; this.group.visible = false; this.sinceCast = 9; this.S.uCell.value = CELL; }

  /** Every shader it draws and works with, on meshes nobody sees, for a loading screen to compile (Spells3D). */
  get shaders(): THREE.Group {
    const g = new THREE.Group(), flat = this.quadShape;
    g.visible = false;
    for (const m of [...Object.values(this.mats), ...this.water.shaders]) g.add(new THREE.Mesh(flat, m));
    for (const o of [...this.group.children, this.mesh] as THREE.Mesh[]) if (o !== this.water.mesh) g.add(new THREE.Mesh(o.geometry, o.material));
    return g;
  }
  private readonly quadShape = new THREE.PlaneGeometry(2, 2);

  dispose(): void {
    for (const t of [this.own.wind, this.own.press, this.own.heat, ...this.spark, this.pic]) t.dispose();
    const w = work[this.size];
    if (!--w.users && w.made) { for (const t of Object.values(w.made)) t.dispose(); w.made = null; }
    for (const m of Object.values(this.mats)) m.dispose();
    for (const o of [...this.group.children, this.mesh] as THREE.Mesh[]) if (o !== this.water.mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    this.mask.dispose(); this.quad.dispose(); this.quadShape.dispose(); this.water.dispose();
  }
}
