/**
 * Shield's force field as a volume (3d.field.look = 1; force-field.ts hands it the plain barriers and the Fire-led
 * fields, the glass pane draws the rest): each wall segment is a slab with thickness, and every pixel's ray is cut to
 * the slab and shaded through it, so the field has depth and parallax instead of being a picture on a pane.
 *
 *   - **The plain field** (kind 0): three sheets of a living cell network at different depths in the slab (they slide
 *     over each other as the camera or the wall moves), light pulsing up them from the foot, facets that catch the
 *     light, a faint amber body by the ray's length through the slab (denser edge on), and the crest, foot and end
 *     posts as tubes of light with a real distance from the ray. A blow flashes, sends a ring out and pushes the
 *     network aside as it passes.
 *   - **The Fire field** (kind 1): the slab filled with Fire's burning gas (the ramp and the build-up of fire-wave.ts
 *     and fire-spray-gas.ts), marched: a hot foot, a sheet torn into tongues that race up and lick over the crest. More
 *     runes burn hotter, a weak hold burns lower and redder, a blow flares it, a break lets it leap and burn out.
 *
 * Noise is a small tiling 3D texture built once (four fbm fields), so a march step is a few fetches.
 * Stateless: a function of the segments, the hits and the clock.
 * why: code/2026-12-10-field-volume
 */
import * as THREE from 'three';
import { DEPTH, FLOOR_GAS_RAMP } from './glsl';
import { premulMaterial } from './particles';
import { FX_U } from './stage';

/** The slab's half-thickness as drawn (u): the plain field's, the Fire field's; and the geometry's, which holds both and their glow. */
const T_SHIELD = 0.3, T_FIRE = 0.6, T_GEO = 0.95;
/** The crest's height (u), and the geometry's top: room for the tongues over the crest. */
export const VOL_CREST = 4.45;
const VOL_TOP = 6.4;
const FIRE_STEPS = 26;
const MAX_HITS = 16;

/** One segment of a field drawn as a volume this frame. */
export interface VolSeg {
  ax: number; ay: number; bx: number; by: number;
  /** The floor's height under it, its start along its chain (u) and the chain's seed. */
  g: number; u0: number; seed: number;
  /** The direction each end is cut along (sim x, y): the normal it shares with its neighbour, its own at a chain's end. */
  mAx: number; mAy: number; mBx: number; mBy: number;
  /** Whether each end is a chain's end (a post stands there). */
  endA: boolean; endB: boolean;
  /** How firmly it's held 0..1, how far it has risen (overshoots 1), 1 standing to 0 gone, its barrier's index (hits carry it). */
  hold: number; rise: number; live: number; gid: number;
  /** 0 the plain field, 1 Fire; the coat's strength 0..1; the raise's flare 1..0; seconds since it broke, or -1. */
  kind: number; k: number; intro: number; broke: number;
}

/** The attribute arrays one frame's segments are pushed into. */
export interface VolArrays { P: number[]; Seg: number[]; Dim: number[]; Mit: number[]; State: number[]; Kind: number[]; Ends: number[] }
export const volArrays = (): VolArrays => ({ P: [], Seg: [], Dim: [], Mit: [], State: [], Kind: [], Ends: [] });

const BOX_TRIS = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3];

/** Push segment s's slab: a prism round it, mitred to its neighbours, every vertex carrying the segment's own values. */
export function pushVolume(o: VolArrays, s: VolSeg): void {
  const dx = s.bx - s.ax, dy = s.by - s.ay, L = Math.hypot(dx, dy) || 1e-3, tx = dx / L, ty = dy / L, nx = -ty, ny = tx;
  const cut = (mx: number, my: number, side: number): [number, number] => { const m = (T_GEO * side) / Math.max(0.5, mx * nx + my * ny); return [mx * m, my * m]; };
  // corners: end (A, B) × side (-, +) × (bottom, top)
  const C: number[][] = [];
  for (const [ex, ey, mx, my] of [[s.ax, s.ay, s.mAx, s.mAy], [s.bx, s.by, s.mBx, s.mBy]]) for (const side of [-1, 1]) {
    const [ox, oy] = cut(mx, my, side);
    for (const y of [s.g - 0.3, s.g + VOL_TOP]) C.push([ex + ox, y, ey + oy]);
  }
  // the cuts in the segment's own frame (along, across)
  const mit = [s.mAx * tx + s.mAy * ty, s.mAx * nx + s.mAy * ny, s.mBx * tx + s.mBy * ty, s.mBx * nx + s.mBy * ny];
  for (const i of BOX_TRIS) {
    o.P.push(C[i][0], C[i][1], C[i][2]);
    o.Seg.push(s.ax, s.ay, tx, ty);
    o.Dim.push(L, s.u0 + s.seed * 10, s.g, s.seed);
    o.Mit.push(mit[0], mit[1], mit[2], mit[3]);
    o.State.push(s.hold, s.rise, s.live, s.gid);
    o.Kind.push(s.kind, s.k, s.intro, s.broke);
    o.Ends.push(s.endA ? 1 : 0, s.endB ? 1 : 0, 0, 0);
  }
}

/** A tiling 3D noise: four fbm fields (value noise, three octaves), each stretched to fill 0..1. */
function noiseTexture(size = 64): THREE.Data3DTexture {
  const data = new Uint8Array(size * size * size * 4), f = new Float32Array(size * size * size);
  let seed = 0x2545f491;
  const rand = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
  const sm = (x: number) => x * x * (3 - 2 * x);
  for (let c = 0; c < 4; c++) {
    f.fill(0);
    let amp = 0.55;
    for (const per of [8, 16, 32]) {
      const lat = new Float32Array(per * per * per);
      for (let i = 0; i < lat.length; i++) lat[i] = rand();
      const cell = size / per, at = (x: number, y: number, z: number) => lat[((z % per) * per + (y % per)) * per + (x % per)];
      for (let z = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const gx = x / cell, gy = y / cell, gz = z / cell, ix = Math.floor(gx), iy = Math.floor(gy), iz = Math.floor(gz);
        const fx = sm(gx - ix), fy = sm(gy - iy), fz = sm(gz - iz);
        const a = at(ix, iy, iz) + (at(ix + 1, iy, iz) - at(ix, iy, iz)) * fx, b = at(ix, iy + 1, iz) + (at(ix + 1, iy + 1, iz) - at(ix, iy + 1, iz)) * fx;
        const c2 = at(ix, iy, iz + 1) + (at(ix + 1, iy, iz + 1) - at(ix, iy, iz + 1)) * fx, d = at(ix, iy + 1, iz + 1) + (at(ix + 1, iy + 1, iz + 1) - at(ix, iy + 1, iz + 1)) * fx;
        const lo = a + (b - a) * fy, hi = c2 + (d - c2) * fy;
        f[(z * size + y) * size + x] += amp * (lo + (hi - lo) * fz);
      }
      amp *= 0.5;
    }
    let mn = 1e9, mx = -1e9;
    for (let i = 0; i < f.length; i++) { if (f[i] < mn) mn = f[i]; if (f[i] > mx) mx = f[i]; }
    for (let i = 0; i < f.length; i++) data[i * 4 + c] = Math.round(((f[i] - mn) / (mx - mn)) * 255);
  }
  const t = new THREE.Data3DTexture(data, size, size, size);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

const VERT = /* glsl */ `
in vec4 aSeg, aDim, aMit, aState, aKind, aEnds;
out vec3 vWorld;
flat out vec4 vSeg, vDim, vMit, vState, vKind, vEnds;
void main() {
  vWorld = position; vSeg = aSeg; vDim = aDim; vMit = aMit; vState = aState; vKind = aKind; vEnds = aEnds;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

const COMMON = /* glsl */ `
precision highp sampler3D;
#include <packing>
uniform sampler3D uFVNoise;
uniform float uTime;
uniform vec4 uHitA[${MAX_HITS}];   // x, y (height), z, t0
uniform vec4 uHitB[${MAX_HITS}];   // amp (signed), t last touched, mode, barrier
uniform float uNHits;
uniform float uKSheets, uKBody, uKLines, uKCell, uKFlow, uKPulse, uKFireDens, uKFireSpeed, uKFireHot, uKFireTear, uKRefract, uKShimmer;
${DEPTH}
${FLOOR_GAS_RAMP}
in vec3 vWorld;
flat in vec4 vSeg, vDim, vMit, vState, vKind, vEnds;
out vec4 fxColor;

uint fvPcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
vec2 fvH22(vec2 p) {
  ivec2 q = ivec2(floor(p)) + 32768;
  uint a = fvPcg(uint(q.x) + fvPcg(uint(q.y))), b = fvPcg(a ^ 0x9e3779b9u);
  return vec2(float(a), float(b)) / 4294967296.0;
}
// four fbm fields 0..1, their largest features about 1 u of p across
// (an explicit mip: a fetch that needs screen gradients inside a loop makes the D3D compiler unroll it, minutes long)
vec4 fvN(vec3 p) { return textureLod(uFVNoise, p * 0.125, 0.0); }
// 0..1 per pixel: where in its first step each pixel's march starts
float fvJit() { uvec2 q = uvec2(gl_FragCoord.xy); return float(fvPcg(q.x + fvPcg(q.y))) / 4294967296.0; }

// a cell's point, wandering inside its cell
vec2 fvPt(vec2 cell, float tm) { vec2 h = fvH22(cell); return 0.5 + 0.36 * sin(tm * (0.5 + h.yx) + 6.2831853 * h); }
// a network of cells whose points wander: x the distance to the nearest cell wall (in cells), yz the cell's id
vec3 fvCells(vec2 p, float tm, out vec2 toPt) {
  vec2 ip = floor(p), fp = fract(p), mg = vec2(0.0), mr = vec2(0.0);
  float md = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)), r = g + fvPt(ip + g, tm) - fp;
    float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  md = 8.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = mg + vec2(float(i), float(j)), r = g + fvPt(ip + g, tm) - fp, dr = r - mr;
    if (dot(dr, dr) > 1e-5) md = min(md, dot(0.5 * (mr + r), normalize(dr)));
  }
  toPt = mr;
  return vec3(md, ip + mg);
}
// along the segment, stretched so a pattern meets the neighbour's at a mitred joint whatever the depth z
float fvAlong(float u, float z) {
  float uA = z * vMit.x / max(vMit.y, 0.3), uB = vDim.x + z * vMit.z / max(vMit.w, 0.3);
  return vDim.x * (u - uA) / max(uB - uA, 1e-3);
}

// keep the part of the ray where f0 + fd * t >= 0
void fvClip(float f0, float fd, inout float t0, inout float t1) {
  if (abs(fd) < 1e-6) { if (f0 < 0.0) t1 = -1.0; return; }
  float tt = -f0 / fd;
  if (fd > 0.0) t0 = max(t0, tt); else t1 = min(t1, tt);
}
// the ray's nearest approach to a line along u at height yl in the slab's middle: x how near (u), y where on the ray
vec2 fvTube(vec3 lo, vec3 ld, float yl) {
  vec2 o = vec2(lo.y - yl, lo.z), d = ld.yz;
  float tc = max(0.0, -dot(o, d) / max(dot(d, d), 1e-6));
  return vec2(length(o + d * tc), tc);
}
// and to an upright line at ue along the slab, from the floor to height top
vec2 fvPost(vec3 lo, vec3 ld, float ue, float top) {
  vec2 o = vec2(lo.x - ue, lo.z), d = ld.xz;
  float tc = max(0.0, -dot(o, d) / max(dot(d, d), 1e-6)), y = lo.y + ld.y * tc;
  return vec2(length(vec2(length(o + d * tc), max(0.0, max(y - top, -y)))), tc);
}
// the crest's slow waver along the wall
float fvWob(float u) { return (fvN(vec3(u * 0.45 - uTime * 0.4, uTime * 0.17, 3.7)).r - 0.5) * 0.3 + sin(u * 2.3 - uTime * 2.1) * 0.03; }

// what the blows do where the ray meets the slab's middle (world wp, in the slab at q = along, up):
// x a flash and ring of light, yz a push on the network's coordinates, w heat for the fire
vec4 fvHits(vec3 wp, vec2 q, float gid) {
  vec4 o = vec4(0.0);
  for (int i = 0; i < ${MAX_HITS}; i++) {
    if (float(i) >= uNHits) break;
    if (abs(uHitB[i].w - gid) > 0.5 || uHitB[i].z > 1.5) continue;
    float age = uTime - uHitA[i].w, held = uTime - uHitB[i].y;
    if (age < 0.0 || age > 1.4) continue;
    vec3 dw = wp - uHitA[i].xyz;
    float d = length(dw), amp = abs(uHitB[i].x) * (1.0 + uHitB[i].z);
    vec2 dir = vec2(length(dw.xz) * sign(dot(dw.xz, vSeg.zw)), dw.y) / max(d, 1e-3);
    float front = age * 3.4;
    float flash = exp(-d * d * 7.0) * (exp(-age * 8.0) + (held < 0.08 ? 0.6 : 0.0));
    float ring = exp(-abs(d - front) / 0.07) * exp(-age * 3.0) * smoothstep(0.05, 0.3, d);
    float wave = sin((d - front) * 8.0) * exp(-abs(d - front) * 1.8) * exp(-age * 2.6);
    o.x += amp * (flash * 2.4 + ring * 1.2);
    o.yz += dir * amp * (wave * 0.16 - exp(-d * d * 2.5) * exp(-age * 7.0) * 0.25);
    o.w += amp * exp(-d * d / 1.4) * exp(-age * 2.8);
  }
  return o;
}

// the facets of the plain field at q (along, up) in one sheet: the network's cells as panes of cut glass.
// x the wall line between facets, y a facet's glint, z its tint (how much amber it holds), w its sheen
vec4 fvFacets(vec2 q, float sc, float seed, vec3 ld, vec3 Ll, float weak, out vec2 cellAt, out vec2 lean) {
  vec2 w = fvN(vec3(q * 0.3, seed)).xy - 0.5;
  vec2 drift = vec2(0.0, -uTime * 0.1 * uKFlow);
  vec2 p = (q + w * 0.7 + drift) * sc + seed * 7.3;
  vec2 toPt;
  vec3 c = fvCells(p, uTime * 0.22, toPt);
  float d = c.x / sc;                       // u from the nearest facet's edge
  vec2 h = fvH22(c.yz + seed * 31.0), h2 = fvH22(c.yz + seed * 31.0 + 57.0);
  cellAt = (c.yz + 0.5 - seed * 7.3) / sc - drift;
  // each facet leans its own way and rocks slowly, and is cut a little domed, so a highlight slides over one facet,
  // then another, instead of a whole pane flashing
  vec2 tilt = (h - 0.5) * 1.0 + 0.45 * sin(uTime * (0.9 + 1.8 * h2) + 6.2831853 * h2.yx) - toPt * 1.5;
  vec3 n = normalize(vec3(tilt, 1.0));
  float rl = max(abs(dot(reflect(ld, n), Ll)), 0.0);
  float spec = pow(rl, 40.0), sheen = pow(rl, 5.0);
  // as the hold fails facets go out one by one
  float alive = 1.0 - smoothstep(0.0, 0.12, weak * 0.8 - h2.x);
  float inside = smoothstep(0.012, 0.05, d);
  float line = 1.0 - smoothstep(0.008, 0.034, d);
  float tint = (0.16 + 0.26 * h.x + 0.2 * sheen) * alive * inside;
  lean = tilt * alive * inside;
  return vec4(line, spec * alive * inside, tint, sheen * alive * inside);
}
// the sheet of facets nearer the eye: where the ray meets it (t, or -1), and which face of the slab that is (0, 1)
vec2 fvNearSheet(vec3 lo, vec3 ld, float T) {
  if (abs(ld.z) < 1e-4) return vec2(-1.0, 0.0);
  float z = (ld.z >= 0.0 ? -1.0 : 1.0) * T * 0.85;
  return vec2((z - lo.z) / ld.z, z > 0.0 ? 1.0 : 0.0);
}
// the ray cut to the segment (its mitred ends, the floor, the top) and to what stands in front: t0, t1
vec2 fvSpan(vec3 lo, vec3 ld, float tScene) {
  float t0 = 0.0, t1 = tScene, len = vDim.x;
  fvClip(lo.x * vMit.y - lo.z * vMit.x, ld.x * vMit.y - ld.z * vMit.x, t0, t1);
  fvClip(-((lo.x - len) * vMit.w - lo.z * vMit.z), -(ld.x * vMit.w - ld.z * vMit.z), t0, t1);
  fvClip(lo.y + 0.02, ld.y, t0, t1); fvClip(${VOL_TOP.toFixed(2)} - lo.y, -ld.y, t0, t1);
  return vec2(t0, t1);
}`;

const FRAG = COMMON + /* glsl */ `
vec4 shield(vec3 lo, vec3 ld, float t0, float t1, float tScene, vec3 ro, vec3 rd) {
  float len = vDim.x, uOff = vDim.y, seed = vDim.w, hold = vState.x, rise = vState.y, gid = vState.w, intro = vKind.z;
  float Hc = ${VOL_CREST.toFixed(2)} * rise, T = ${T_SHIELD.toFixed(2)};
  vec3 gold = vec3(1.0, 0.6, 0.1), white = vec3(1.0, 0.9, 0.7), amber = vec3(0.5, 0.22, 0.0);
  vec3 col = vec3(0.0); float acc = 0.0;
  // the slab the sheets live in
  float s0 = t0, s1 = t1;
  fvClip(T - lo.z, -ld.z, s0, s1); fvClip(T + lo.z, ld.z, s0, s1);
  // the blows, where the ray meets the slab's middle
  vec4 hit = vec4(0.0);
  float tm = abs(ld.z) > 1e-4 ? -lo.z / ld.z : -1.0;
  if (tm > 0.0) { vec3 pm = lo + ld * tm; hit = fvHits(ro + rd * tm, vec2(pm.x + uOff, pm.y), gid); }
  float weak = 1.0 - smoothstep(0.0, 0.4, hold);
  float flick = mix(1.0, 0.6 + 0.4 * step(0.4, fvN(vec3(uTime * 3.0, seed * 9.0, 0.5)).g), weak);
  float flare = intro * intro;
  // the light the facets catch: high, behind the camera's left (in the slab's frame)
  vec3 Lw = normalize(vec3(-0.4, 0.8, 0.45));
  vec2 tg = vSeg.zw, nn = vec2(-tg.y, tg.x);
  vec3 Ll = vec3(dot(Lw.xz, tg), Lw.y, dot(Lw.xz, nn));
  // two sheets of facets through the slab, the nearer first: the far one a fainter echo that slides behind the near
  float dirz = ld.z >= 0.0 ? 1.0 : -1.0;
  float through = 0.0;   // how much of the slab under the crest the ray crosses
  for (int k = 0; k < 2; k++) {
    float near = k == 0 ? 1.0 : 0.0;
    float z = (near > 0.5 ? -1.0 : 1.0) * dirz * T * 0.85;
    if (abs(ld.z) < 1e-4) break;
    float t = (z - lo.z) / ld.z;
    if (t < s0 || t > s1) continue;
    vec3 p = lo + ld * t;
    float u = fvAlong(p.x, p.z) + uOff, y = p.y;
    float dC = y - (Hc + fvWob(u));
    float under = 1.0 - smoothstep(-0.06, 0.02, dC);
    if (under <= 0.0) continue;
    through += under * 0.5;
    float side = z > 0.0 ? 1.0 : 0.0;   // each face its own facets, whichever way it's seen from
    vec2 cellAt, lean;
    vec4 f = fvFacets(vec2(u, y) + hit.yz * (0.6 + 0.4 * near), (side > 0.5 ? 0.95 : 0.7) * uKCell, seed + side * 2.0 + 5.0, ld, Ll, weak, cellAt, lean);
    // light climbing the wall from its foot, a facet at a time
    float band = fvN(vec3(cellAt.x * 0.3, cellAt.y * 0.3 - uTime * 0.5 * uKPulse, seed + side)).b;
    float pulse = smoothstep(0.55, 0.8, band);
    float rim = exp(-max(0.0, -dC) / 0.7) * 0.5 + exp(-y / 0.6) * 0.4;   // more light toward the crest and the foot
    // and a sheen that sweeps the wall slantwise every few seconds, each facet flashing as it passes
    float sw = fract(cellAt.x * 0.16 + cellAt.y * 0.22 - uTime * 0.38 + seed) - 0.5;
    float sweep = exp(-sw * sw * 90.0);
    float e = (pulse * 0.55 + rim * 0.5 + sweep * 1.1 + hit.x * 1.6 + flare * 2.0) * flick * uKSheets;
    float k2 = near > 0.5 ? 1.0 : 0.5;
    // a facet: amber glass that darkens the stone, lit gold where it catches the light, a white glint at the peak
    // (clear in its middle so what's behind reads, deeper toward the crest and the foot)
    float tint = f.z * (0.45 + 0.5 * pulse + 0.9 * rim) * uKBody;
    vec3 c = amber * 0.5 * tint + gold * (f.w * 0.1 + f.z * e * 0.9) + (gold * 1.1 + white * 0.5) * f.y * (0.5 + e + sweep);
    float a = clamp(tint * 1.3 + f.y * 0.35, 0.0, 1.0);
    // the joins between facets: faint gold threads on a sound field; they light where a blow lands and as the hold
    // fails, so bright lines mean damage
    float line = f.x * uKLines * near * clamp(0.22 + hit.x * 0.9 + weak * 0.8 + flare, 0.0, 1.0);
    c = mix(c, amber * 0.45, line * 0.5) + gold * line * (0.5 + 1.4 * e);
    a = mix(a, 0.8, line * 0.5);
    c *= under * k2; a *= under * k2;
    col += (1.0 - acc) * c; acc += (1.0 - acc) * a;
  }
  // the body: amber by the ray's length through the slab, so it deepens edge on and at the ends
  float path = max(0.0, s1 - s0) * through;
  float body = (1.0 - exp(-path * 0.3 * uKBody)) * (0.75 + 0.25 * hold);
  col += (1.0 - acc) * (amber * 0.55 + gold * (0.1 + hit.x * 0.5 + flare * 0.6)) * body; acc += (1.0 - acc) * body;
  // the crest, the foot and the end posts: tubes of light
  vec3 tubes = vec3(0.0);   // x core, y halo, z ink
  vec2 tc = fvTube(lo, ld, Hc);
  float uc = lo.x + ld.x * tc.y;
  tc = fvTube(lo, ld, Hc + fvWob(uc + uOff));
  uc = lo.x + ld.x * tc.y;
  float on = smoothstep(-0.03, 0.03, uc) * (1.0 - smoothstep(len - 0.03, len + 0.03, uc)) * step(tc.y, tScene);
  float fl = 0.8 + 0.2 * fvN(vec3(uc * 1.5 + uOff, uTime * 1.5, 1.0)).g;
  tubes += vec3(exp(-tc.x / 0.04) * fl, exp(-tc.x / 0.24), exp(-tc.x / 0.1) * 0.6) * on;
  vec2 tf = fvTube(lo, ld, 0.03);
  float uf = lo.x + ld.x * tf.y;
  on = smoothstep(-0.03, 0.03, uf) * (1.0 - smoothstep(len - 0.03, len + 0.03, uf)) * step(tf.y, tScene + 0.2);
  tubes += vec3(exp(-tf.x / 0.035) * 0.8, exp(-tf.x / 0.2) * 0.7, exp(-tf.x / 0.09) * 0.8) * on;
  if (vEnds.x > 0.5) { vec2 tp = fvPost(lo, ld, 0.0, Hc); tubes += vec3(exp(-tp.x / 0.035) * 0.9, exp(-tp.x / 0.2) * 0.6, exp(-tp.x / 0.1) * 0.7) * step(tp.y, tScene); }
  if (vEnds.y > 0.5) { vec2 tp = fvPost(lo, ld, len, Hc); tubes += vec3(exp(-tp.x / 0.035) * 0.9, exp(-tp.x / 0.2) * 0.6, exp(-tp.x / 0.1) * 0.7) * step(tp.y, tScene); }
  tubes *= flick;
  float inkT = min(1.0, tubes.z);
  col = mix(col, amber * 0.5, inkT * 0.8); acc = mix(acc, 0.92, inkT * 0.8);
  col += gold * (tubes.x * 1.7 + tubes.y * 0.3) * (1.0 + flare * 1.5) + white * tubes.x * tubes.x * 0.35;
  acc = max(acc, min(1.0, tubes.x * 0.9));
  return vec4(col, clamp(acc, 0.0, 1.0));
}

// Fire's gas in the slab at p (along, up, across): x its density, y its heat (0 hottest .. 1 going out)
vec2 fvGas(vec3 p, float Hc, float T, float hot, float flareK, float burst) {
  float yn = p.y / max(Hc, 0.3);
  if (p.y < 0.0 || yn > 1.6) return vec2(0.0, 1.0);
  float tm = uTime * uKFireSpeed;
  // the sheet: fat at the foot, leaning in the draught, thinning as it climbs
  float lean = (fvN(vec3(p.x * 0.4, p.y * 0.3 - tm * 0.8, 1.5)).r - 0.5) * 0.7 * yn;
  float runes = clamp((vKind.y - 0.7) / 0.3, 0.0, 1.0);   // 0 one Fire rune .. 1 three or more: thicker, taller tongues
  float w = T * mix(1.0, 0.55, clamp(yn, 0.0, 1.0)) * (0.75 + 0.4 * runes);
  float e = abs(p.z - lean) / w;
  if (e > 1.3) return vec2(0.0, 1.0);
  // the gas rises, faster the higher it is, its pattern carried up with it and drawn out tall: tongues, not billows
  vec3 q = vec3(p.x * 1.5, p.y * 0.6 - tm * (2.4 + 1.0 * yn), p.z * 1.6);
  vec3 wv = fvN(q * 0.4 + vec3(0.0, 0.0, tm * 0.3)).rgb - 0.5;
  q.xz += wv.xz * (0.5 + 1.3 * yn);
  float big = fvN(vec3(p.x * 0.35, p.y * 0.12 - tm * 0.45, 7.0)).a;   // which stretches of the wall reach high this moment
  // (and small licks racing up through the big shapes, much faster)
  float lick = fvN(vec3(q.x * 3.4, p.y * 1.5 - tm * 7.5, q.z * 3.0 + 4.0)).r;
  float n = clamp((0.5 * fvN(q).g + 0.3 * fvN(q * 2.3 + 3.1).b + 0.2 * lick - 0.5) * 2.8 + 0.5, 0.0, 1.0);
  // whole at the foot, opening into gaps by mid height, only tongues left at the crest and over it
  // (it holds the wall's height: most of it reaches the crest, then it gives out fast, the tallest tongues a little over)
  float reach = 1.0 - yn * (0.86 - 0.16 * runes) - smoothstep(0.95, 1.45, yn) * (1.3 - 0.5 * runes) + (big - 0.5) * 0.7 * smoothstep(0.1, 0.6, yn) + flareK * 0.2;
  float d = n * 1.3 + 0.1 - (1.0 - reach) * 0.78 * uKFireTear - e * e * 0.7 - burst * 1.2 + flareK * 0.3;
  if (d <= 0.0) return vec2(0.0, 1.0);
  // yellow at the foot and in the dense hearts, orange up the sheet, red at the tips and thin edges
  // (a deep orange body so the wall has weight on pale stone; white only in a line at the foot, dark red wisps at the top)
  float heat = 0.32 + 0.4 * smoothstep(0.1, 0.95, yn) - 0.28 * (1.0 - smoothstep(0.0, 0.14, yn)) - 0.14 * clamp(d, 0.0, 1.0) + 0.3 * (1.0 - smoothstep(0.0, 0.4, d)) + 0.1 * e - hot * 0.6 - flareK * 0.3 + burst * 0.5 - 0.2 * runes * (1.0 - yn);
  return vec2(d, heat);
}

vec4 fire(vec3 lo, vec3 ld, float t0, float t1, float tScene, vec3 ro, vec3 rd) {
  float len = vDim.x, uOff = vDim.y, hold = vState.x, rise = vState.y, gid = vState.w, k = vKind.y, intro = vKind.z;
  float burst = vKind.w < 0.0 ? 0.0 : vKind.w / 0.45;
  float T = ${T_FIRE.toFixed(2)};
  // (one silhouette for its whole life: a weak hold only thins and reddens it a little)
  float Hc = ${VOL_CREST.toFixed(2)} * rise * (0.9 + 0.1 * hold) * (1.0 + 0.9 * burst) * (0.92 + 0.16 * clamp((k - 0.7) / 0.3, 0.0, 1.0));
  float hot = ((k - 0.7) * 0.3 - 0.1 * (1.0 - hold)) * uKFireHot + intro * intro * 0.3 + (vKind.w >= 0.0 ? 0.35 * (1.0 - min(1.0, burst)) : 0.0);
  float s0 = t0, s1 = t1;
  fvClip(T * 1.3 - lo.z, -ld.z, s0, s1); fvClip(T * 1.3 + lo.z, ld.z, s0, s1);
  if (s1 <= s0) return vec4(0.0);
  float flareK = 0.0;
  float tm = abs(ld.z) > 1e-4 ? -lo.z / ld.z : -1.0;
  if (tm > 0.0) { vec3 pm = lo + ld * tm; flareK = min(1.0, fvHits(ro + rd * tm, vec2(pm.x + uOff, pm.y), gid).w); }
  float dt = (s1 - s0) / ${FIRE_STEPS}.0, t = s0 + dt * fvJit();
  vec3 col = vec3(0.0); float acc = 0.0;
  for (int i = 0; i < ${FIRE_STEPS}; i++) {
    vec3 p = lo + ld * t;
    // a chain's ends burn down to nothing rather than being cut
    float endK = min(vEnds.x > 0.5 ? smoothstep(0.0, 0.45, p.x) : 1.0, vEnds.y > 0.5 ? smoothstep(0.0, 0.45, len - p.x) : 1.0);
    vec2 g = fvGas(vec3(fvAlong(p.x, p.z) + uOff, p.y, p.z), Hc, T, hot, flareK, burst);
    g.x *= endK * uKFireDens;
    if (g.x > 0.0) {
      float a = (1.0 - exp(-g.x * 20.0 * dt)) * smoothstep(0.02, 0.2, g.x) * (1.0 - smoothstep(0.72, 0.97, g.y));
      col += (1.0 - acc) * a * gasRamp(min(g.y, 0.74));
      acc += (1.0 - acc) * a;
      if (acc > 0.98) break;
    }
    t += dt;
  }
  // the foot: a line of white heat the sheet stands on
  vec2 tf = fvTube(lo, ld, 0.05);
  float uf = lo.x + ld.x * tf.y;
  float on = smoothstep(0.0, vEnds.x > 0.5 ? 0.3 : 0.01, uf) * (1.0 - smoothstep(len - (vEnds.y > 0.5 ? 0.3 : 0.01), len, uf)) * step(tf.y, tScene + 0.2) * (0.6 + 0.4 * hold) * (1.0 - min(1.0, burst));
  float fl = 0.75 + 0.25 * fvN(vec3(uf * 2.0 + uOff, uTime * 3.0, 2.0)).g;
  col += vec3(2.2, 1.0, 0.12) * exp(-tf.x / 0.04) * on * fl + vec3(1.2, 0.3, 0.03) * exp(-tf.x / 0.2) * on * 0.5;
  acc = max(acc, min(1.0, exp(-tf.x / 0.06) * on));
  return vec4(col, clamp(acc, 0.0, 1.0));
}

void main() {
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro);
  vec2 a = vSeg.xy, tg = vSeg.zw, nn = vec2(-tg.y, tg.x);
  float len = vDim.x, g = vDim.z, live = vState.z;
  // the ray in the segment's own frame: along it, up from the floor, across it
  vec3 lo = vec3(dot(ro.xz - a, tg), ro.y - g, dot(ro.xz - a, nn)), ld = vec3(dot(rd.xz, tg), rd.y, dot(rd.xz, nn));
  float tScene = sceneDist(rd);
  vec2 span = fvSpan(lo, ld, tScene);
  float t0 = span.x, t1 = span.y;
  if (t1 <= t0 || live <= 0.0) discard;
  vec4 o = vKind.x < 0.5 ? shield(lo, ld, t0, t1, tScene, ro, rd) : fire(lo, ld, t0, t1, tScene, ro, rd);
  o *= live;
  if (o.a < 0.003 && dot(o.rgb, vec3(1.0)) < 0.003) discard;
  fxColor = o;
}`;

/**
 * The volume's refraction, drawn into the stage's distortion pass (a screen offset in pixels): each facet of the plain
 * field bends what's behind it its own way, a blow's ring and an ally's spell through it bend it as they pass, and the
 * air over the Fire field shimmers.
 */
const BEND_FRAG = COMMON + /* glsl */ `
// an ally's spell through the field at wp: what's behind is drawn in round a shot as it passes and springs back, and
// held in a steady lens round a beam (in the slab's frame: along, up)
vec2 fvPass(vec3 wp, float gid) {
  vec2 o = vec2(0.0);
  for (int i = 0; i < ${MAX_HITS}; i++) {
    if (float(i) >= uNHits) break;
    if (abs(uHitB[i].w - gid) > 0.5 || uHitB[i].z < 1.5) continue;
    float age = uTime - uHitA[i].w, held = uTime - uHitB[i].y;
    if (age < 0.0) continue;
    vec3 dw = wp - uHitA[i].xyz;
    float d = length(dw), a = abs(uHitB[i].x), env, R;
    if (uHitB[i].z < 2.5) {
      if (age > 1.2) continue;
      R = 1.25; env = age < 0.07 ? age / 0.07 : cos((age - 0.07) * 24.0) * exp(-(age - 0.07) * 7.0);
    } else {
      R = 1.9; env = (held < 0.08 ? 1.0 : exp(-(held - 0.08) * 6.0)) * (1.0 + 0.15 * sin(uTime * 11.0 + d * 7.0));
    }
    vec2 dir = vec2(dot(dw.xz, vSeg.zw), dw.y) / max(d, 1e-3);
    o -= dir * a * env * sin(min(d / R, 1.0) * 3.14159265);
  }
  return o;
}
void main() {
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro);
  vec2 a = vSeg.xy, tg = vSeg.zw, nn = vec2(-tg.y, tg.x);
  float g = vDim.z, live = vState.z, rise = vState.y, seed = vDim.w;
  vec3 lo = vec3(dot(ro.xz - a, tg), ro.y - g, dot(ro.xz - a, nn)), ld = vec3(dot(rd.xz, tg), rd.y, dot(rd.xz, nn));
  vec2 span = fvSpan(lo, ld, sceneDist(rd));
  if (span.y <= span.x || live <= 0.0) discard;
  float Hc = ${VOL_CREST.toFixed(2)} * rise;
  vec2 off = vec2(0.0);   // pixels, in the slab's frame: along, up
  if (vKind.x < 0.5) {
    vec2 ns = fvNearSheet(lo, ld, ${T_SHIELD.toFixed(2)});
    if (ns.x < span.x || ns.x > span.y) discard;
    vec3 p = lo + ld * ns.x;
    float u = fvAlong(p.x, p.z) + vDim.y;
    float under = 1.0 - smoothstep(-0.06, 0.02, p.y - (Hc + fvWob(u)));
    if (under <= 0.0) discard;
    vec3 wp = ro + rd * ns.x;
    vec4 hit = fvHits(wp, vec2(u, p.y), vState.w);
    float weak = 1.0 - smoothstep(0.0, 0.4, vState.x);
    vec2 cellAt, lean;
    fvFacets(vec2(u, p.y) + hit.yz, (ns.y > 0.5 ? 0.95 : 0.7) * uKCell, seed + ns.y * 2.0 + 5.0, ld, vec3(0.0, 1.0, 0.0), weak, cellAt, lean);
    off = (lean * 4.0 * uKRefract + hit.yz * 60.0 + fvPass(wp, vState.w) * 13.0) * under;
  } else {
    float tm = abs(ld.z) > 1e-4 ? -lo.z / ld.z : -1.0;
    if (tm < span.x || tm > span.y) discard;
    vec3 p = lo + ld * tm;
    float yn = p.y / max(Hc, 0.3), u = p.x + vDim.y;
    vec2 n = fvN(vec3(u * 1.4, p.y * 0.9 - uTime * 3.2, 0.5)).rg - 0.5;
    off = n * 9.0 * uKShimmer * smoothstep(0.0, 0.35, yn) * (1.0 - smoothstep(1.0, 1.4, yn)) * (0.5 + 0.5 * vState.x);
  }
  if (dot(off, off) < 1e-4) discard;
  vec2 px = (viewMatrix * vec4(tg.x * off.x, off.y, tg.y * off.x, 0.0)).xy;
  fxColor = vec4(px * live, 1.0, 1.0);
}`;

export class FieldVolume {
  readonly mesh: THREE.Mesh;
  /** Its refraction: the host adds it to the stage's distortion scene. */
  readonly bend: THREE.Mesh;
  /** Where the camera was when the volume was last drawn (the effects' space): the host sorts the slabs by it. */
  readonly eye = new THREE.Vector3(0, 30, 30);
  private readonly noise = noiseTexture();

  /** `geometry` holds what pushVolume wrote; `shared` the force field's clock and hits; `knobs` the look's knob uniforms. */
  constructor(geometry: THREE.BufferGeometry, shared: Record<string, THREE.IUniform>, knobs: Record<string, THREE.IUniform>) {
    const m = premulMaterial(new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.BackSide, vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { ...shared, ...knobs, ...FX_U, uFVNoise: { value: this.noise } },
    }));
    m.depthTest = false;   // each ray stops at the world's depth itself
    this.mesh = new THREE.Mesh(geometry, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.name = 'field.volume';   // ?fxoff= (view3d/fx-off.ts)
    this.mesh.onBeforeRender = (_r, _s, camera) => { this.eye.copy(camera.position); };
    const b = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.BackSide, vertexShader: VERT, fragmentShader: BEND_FRAG,
      uniforms: { ...shared, ...knobs, ...FX_U, uFVNoise: { value: this.noise } },
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    });
    this.bend = new THREE.Mesh(geometry, b);
    this.bend.frustumCulled = false;
    this.bend.name = 'field.volume.refract';
  }

  dispose(): void { this.noise.dispose(); (this.mesh.material as THREE.Material).dispose(); (this.bend.material as THREE.Material).dispose(); }
}
