/**
 * The Mud ball's parts (missile-water.ts MudBall draws them): its knobs and palette, the ball mesh, mode 0's ray-marched
 * liquid, mode 2's sheets, the pieces (beads, streamers, foam, silt), the wet patch, and modes 7 and 8's splash sheets.
 * Each part is a pure function of what MudBall hands it per frame.
 */
import * as THREE from 'three';
import { GroundDecal, type HeightAt } from './decal';
import { type V3 } from './lightning';
import { knobUniforms } from './knobs3d';
import { disposeMesh, SegBatch, volFrame, volMesh } from './missile-core';
import { DEPTH, HASH, MARCH, NOISE } from './glsl';
import { premulMaterial } from './particles';
import { FX_U } from './stage';
import { WaterSheet } from './water-sheet';

// ---- the look ---------------------------------------------------------------------------------------------------------
export const K = knobUniforms('3d.missile.water', {
  uKMode: [6, { min: 0, max: 8, step: 1, help: 'the structure: 0 one ray-marched liquid surface (ball, tail and slosh melted together), 1 a ball mesh shedding streamers and beads, the slosh a fan of streaks, 2 a ball mesh with a sheet of water as its tail and a fan-shaped sheet as the slosh, 3 mode 0\'s liquid ball and tail, the slosh a thin liquid sheet under streamers and droplets flung on, 4 mode 0\'s ball and tail, the landing one travelling crest whose lip curls over and on, 5 a solid water balloon that pops: petals of sheet, streamers and blobs flung out, splattering; 6..8 mode 5\'s balloon and burst, then: 6 the Water nova\'s own splash pushed on along the flight, 7 a splash sheet drawn on the floor in a shader (fingers breaking into droplets), 8 the Water spray\'s sheet thrown out all round' }],
  uKLead: [0.6, { min: 0, max: 1, help: 'mode 6: how much taller and farther the nova\'s splash throws on along the flight (and lower behind)' }],
  uKCrown: [0, { min: 0, max: 1, step: 1, help: 'mode 6: also throw mode 5\'s crown of torn sheets after the flash (they read as ice shards)' }],
  uKAhead: [0.2, { min: 0, max: 0.4, help: 'mode 6: how far on along the flight the nova\'s centre slides as it spreads, of the outer ring\'s radius (the sim\'s: 0.3)' }],
  uKSize: [1, { min: 0.5, max: 1.6, help: 'the ball against the sim rock\'s radius' }],
  uKTail: [1, { min: 0.3, max: 2.5, help: 'the tail\'s length' }],
  uKSlosh: [1, { min: 0.4, max: 1.6, help: 'how far the slosh throws on, of the sim\'s outer ring' }],
  uKWet: [1, { min: 0, max: 2, help: 'the wet patch left on the floor' }],
  uKRings: [0, { min: 0, max: 1, step: 1, help: 'debug: draw the sim\'s three splash rings on the floor after the hit' }],
});

export const G = 9.8;

/** The sun's direction (the kit's sun: view3d.ts). */
const SUN: V3 = [-0.53, 0.71, 0.39];

const SUN_GLSL = `normalize(vec3(${SUN.join(', ')}))`;

/** Water's colours (spell-look.md ## Water: white foam, pale aqua, deep teal), the silt a muddy gold-brown. */
const WATER_GLSL = /* glsl */ `
const vec3 W_DEEP = vec3(0.004, 0.07, 0.09), W_TEAL = vec3(0.02, 0.24, 0.26), W_PALE = vec3(0.22, 0.58, 0.62);
const vec3 W_FOAM = vec3(1.25, 1.36, 1.4), W_SILT = vec3(0.55, 0.32, 0.08), W_MUD = vec3(0.16, 0.12, 0.06);
`;

/** How far the sim's outer ring reaches from the break in direction th off the flight line (centred 0.3 of it on). */
export const farR = (r3: number, th: number): number => 0.3 * r3 * Math.cos(th) + Math.sqrt(Math.max(0, r3 * r3 * (1 - 0.09 * Math.sin(th) ** 2)));

// ---- the ball (modes 1 and 2, and every charge) ----------------------------------------------------------------------

const BALL_VERT = /* glsl */ `
${HASH}
${NOISE}
uniform float uClock;
in vec4 aW;
out vec3 vW, vN, vO;
out vec4 vX;
void main() {
  vec3 d = normalize(position);
  // liquid: slow broad wobbles, never lumps; a teardrop drawn out behind (-x is behind: the frame's x is the flight)
  float wob = aW.y * ((vnoise3(d * 1.8 + vec3(uClock * 2.6 + aW.x)) - 0.5) * 0.55 + (vnoise3(d * 3.7 + vec3(4.0, uClock * 4.0, aW.x)) - 0.5) * 0.2);
  vec3 p = d * (1.0 + wob);
  if (p.x < 0.0) p.x *= 1.0 + aW.z * (0.6 + 0.4 * (1.0 - abs(d.y)));
  vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
  vW = w.xyz; vO = d; vX = aW;
  vN = normalize(mat3(modelMatrix * instanceMatrix) * d);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/**
 * Silty water: deep teal through its middle, pale aqua at its rim (fresnel), brown-gold silt swirling through it, a
 * white foam cap on its front, a small sun glint; see-through in the middle.
 */
const BALL_FRAG = /* glsl */ `
${HASH}
${NOISE}
${WATER_GLSL}
uniform float uClock, uSolid;
in vec3 vW, vN, vO;
in vec4 vX;
out vec4 fxColor;
void main() {
  vec3 nf = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 v = normalize(cameraPosition - vW);
  if (dot(nf, v) < 0.0) nf = -nf;
  vec3 n = normalize(mix(normalize(vN), nf, 0.45));
  float fres = pow(1.0 - clamp(abs(dot(n, v)), 0.0, 1.0), 1.6);
  vec3 S = ${SUN_GLSL};
  float lit = clamp(dot(n, S) * 0.5 + 0.5, 0.0, 1.0);
  vec3 c = mix(W_DEEP, W_TEAL, 0.35 + 0.5 * lit);
  // the silt: bands swirling round inside, carried back along the flight
  vec3 q = vec3(vO.x * 1.6 + uClock * 2.2, vO.y * 2.4 + 0.6 * sin(vO.z * 3.0 + uClock * 3.0), vO.z * 2.4) + vX.x;
  float s = fbm3(q * 1.4);
  float band = smoothstep(0.42, 0.55, s) * (1.0 - smoothstep(0.6, 0.78, s));
  c = mix(c, W_SILT * (0.7 + 0.6 * lit), band * 0.75);
  c = mix(c, W_PALE, fres * 0.5);
  // foam on the front, torn by noise
  float fn = vnoise3(vO * 5.0 + vec3(uClock * 6.0, 0.0, vX.x));
  float foam = min(vX.w, 1.0) * 0.9 * smoothstep(0.5, 0.85, vO.x + (fn - 0.5) * 0.6);
  c = mix(c, W_FOAM * (0.75 + 0.3 * lit), foam);
  float spec = pow(max(dot(reflect(-v, n), S), 0.0), 30.0);
  c += vec3(1.3, 1.4, 1.4) * spec * (1.0 - foam);
  float a = clamp(mix(0.8, 0.97, fres) + foam, 0.0, 1.0);
  if (uSolid > 0.5) {
    // a solid ball that reads on the sand: a murky teal body, a pale band inside its rim, a dark outline at the edge
    // (rebuilt, not layered on the see-through look: murky, with the silt showing as mud swirls)
    c = mix(W_DEEP, W_TEAL, 0.15 + 0.5 * lit);
    c = mix(c, mix(W_SILT, W_MUD, 0.55) * (0.5 + 0.4 * lit), band * 0.55);
    c = mix(c, W_FOAM * (0.75 + 0.3 * lit), foam * 0.6);
    c = mix(c, W_PALE * (0.7 + 0.4 * lit), smoothstep(0.35, 0.55, fres) * (1.0 - smoothstep(0.6, 0.72, fres)) * 0.3);
    // one soft highlight, from the smooth normal (the wobble's facets would scatter glints and look like glass)
    vec3 ns = normalize(vN);
    c += vec3(0.5, 0.6, 0.6) * pow(max(dot(reflect(-v, ns), S), 0.0), 6.0) * 0.35;
    c = mix(c, vec3(0.004, 0.02, 0.025), smoothstep(0.72, 0.84, fres));
    a = 1.0;
    // the skin bursting (foam over 1.5): the whole ball whitening, bright tear lines running over it (thin lines from
    // a noise's mid level, never spots: repeated dots on a surface are out)
    float fl = clamp(vX.w - 1.5, 0.0, 1.0);
    float tearL = smoothstep(0.07, 0.0, abs(vnoise3(vO * vec3(1.2, 3.5, 3.5) + vec3(vX.x)) - 0.5));
    c = mix(c, W_FOAM * (0.8 + 0.25 * lit), fl * 0.55);
    c = mix(c, W_FOAM * 1.15, fl * tearL);
  }
  fxColor = vec4(c * a, a);
}`;

export function ballMesh(cap: number, name: string): { mesh: THREE.InstancedMesh; w: Float32Array } {
  const geo = new THREE.IcosahedronGeometry(1, 5);
  const w = new Float32Array(cap * 4);
  geo.setAttribute('aW', new THREE.InstancedBufferAttribute(w, 4).setUsage(THREE.DynamicDrawUsage));
  const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uSeed: { value: 0 }, uClock: { value: 0 }, uSolid: { value: 0 } }, vertexShader: BALL_VERT, fragmentShader: BALL_FRAG }));
  const im = new THREE.InstancedMesh(geo, m, cap);
  im.frustumCulled = false; im.renderOrder = 5; im.count = 0; im.name = name;
  return { mesh: im, w };
}

// ---- mode 0: the liquid surface (ray-marched blobs) -------------------------------------------------------------------

const NB = 48;

const STEPS = 56;

const VOL_FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE}
${WATER_GLSL}
uniform vec3 uP, uDir, uSide, uLo, uHi;
${DEPTH}
${MARCH}
// each blob: (centre in the frame, radius) and (its stretch along, up, across; its foam 0..1)
uniform vec4 uB[${NB}], uS[${NB}];
uniform int uNB;
uniform float uK, uFloorL, uClock, uSalt;
in vec3 vWorld;
out vec4 fxColor;
float gFoam = 0.0;
float field(vec3 l) {
  float d = 1e3; gFoam = 0.0;
  for (int i = 0; i < ${NB}; i++) {
    if (i >= uNB) break;
    vec3 rr = max(uB[i].w * uS[i].xyz, vec3(1e-3));
    vec3 q = l - uB[i].xyz;
    float k0 = length(q / rr), k1 = length(q / (rr * rr));
    float e = k0 * (k0 - 1.0) / max(k1, 1e-4);
    float h = clamp(0.5 + 0.5 * (e - d) / uK, 0.0, 1.0);
    d = mix(e, d, h) - uK * h * (1.0 - h);
    gFoam = mix(uS[i].w, gFoam, h);
  }
  // a liquid's ripples on the surface, and nothing below the floor (what lands lies flat on it)
  d += (vnoise3(l * 5.0 + vec3(uClock * 3.0, 0.0, uSalt)) - 0.5) * 0.05;
  return max(d, uFloorL - l.y);
}
void main() {
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro);
  vec3 lo = vec3(dot(ro - uP, uDir), ro.y - uP.y, dot(ro - uP, uSide)), ld = vec3(dot(rd, uDir), rd.y, dot(rd, uSide));
  float tIn = boxEntry(lo, ld, uLo, uHi), tOut = length(vWorld - ro);
  tOut = min(tOut, sceneDist(rd));
  if (tOut <= tIn) discard;
  float t = tIn; bool hit = false;
  for (int i = 0; i < ${STEPS}; i++) {
    float d = field(lo + ld * t);
    if (d < 0.004) { hit = true; break; }
    t += max(d * 0.85, 0.006);
    if (t > tOut) break;
  }
  if (!hit) discard;
  vec3 l = lo + ld * t;
  float foam = gFoam;
  vec2 e = vec2(0.01, -0.01);
  vec3 n = normalize(e.xyy * field(l + e.xyy) + e.yyx * field(l + e.yyx) + e.yxy * field(l + e.yxy) + e.xxx * field(l + e.xxx));
  vec3 S = vec3(dot(${SUN_GLSL}, uDir), ${SUN_GLSL}.y, dot(${SUN_GLSL}, uSide));
  float fres = pow(1.0 - clamp(abs(dot(n, -ld)), 0.0, 1.0), 1.6);
  float lit = clamp(dot(n, S) * 0.5 + 0.5, 0.0, 1.0);
  vec3 c = mix(W_DEEP, W_TEAL, 0.35 + 0.5 * lit);
  // broad swirls of silt: the noise bent round so the bands curl, carried back along the flight
  vec3 sp = vec3(l.x * 0.9 + uClock * 1.2, l.y * 1.8, l.z * 1.8) + uSalt;
  sp += 0.8 * vec3(sin(sp.y * 2.0 + uClock), sin(sp.z * 2.0), sin(sp.x * 2.0 - uClock));
  float s = fbm3(sp);
  float band = smoothstep(0.38, 0.48, s) * (1.0 - smoothstep(0.62, 0.78, s));
  c = mix(c, W_SILT * (0.75 + 0.5 * lit), band * 0.9);
  c = mix(c, W_PALE, fres * 0.35);
  float fn = vnoise3(l * 3.5 + vec3(uClock * 5.0, 0.0, uSalt));
  // foam as a lacy rim, strongest at the silhouette (white water torn at the edge), never a solid cap
  float lace = smoothstep(0.45, 0.7, vnoise3(l * 9.0 + vec3(uClock * 4.0, uSalt, 0.0)));
  float f = 0.75 * smoothstep(0.35, 0.75, foam + (fn - 0.5) * 0.6) * (0.35 + 0.65 * fres) * (0.4 + 0.6 * lace);
  c = mix(c, W_FOAM * (0.75 + 0.3 * lit), f);
  c += vec3(1.1, 1.2, 1.2) * pow(max(dot(reflect(ld, n), S), 0.0), 40.0) * (1.0 - f) * 0.7;
  // thin where it lies on the floor: see-through
  float flat_ = smoothstep(0.12, 0.02, l.y - uFloorL);
  float a = clamp(mix(0.9, 0.97, fres) + f, 0.0, 1.0) * mix(1.0, 0.72, flat_);
  fxColor = vec4(c * a, a);
}`;

export class LiquidVol {
  readonly mesh: THREE.Mesh;
  readonly u = {
    ...FX_U,
    ...volFrame(),
    uB: { value: Array.from({ length: NB }, () => new THREE.Vector4()) }, uS: { value: Array.from({ length: NB }, () => new THREE.Vector4()) },
    uNB: { value: 0 }, uK: { value: 0.2 }, uFloorL: { value: -1 }, uClock: { value: 0 }, uSalt: { value: 0 }, uSeed: { value: 0 },
  };
  n = 0;
  constructor() { this.mesh = volMesh(this.u, VOL_FRAG, 'missile.water.liquid', 4); }
  /** A blob at l (the frame: along, up, across), radius rad, stretched by st, its foam f. */
  blob(l: V3, rad: number, st: V3, f: number): void {
    if (this.n >= NB || rad <= 0.005) return;
    this.u.uB.value[this.n].set(l[0], l[1], l[2], rad); this.u.uS.value[this.n].set(st[0], st[1], st[2], f); this.n++;
  }
  dispose(): void { disposeMesh(this.mesh); }
}

// ---- mode 2: sheets of water ------------------------------------------------------------------------------------------

export const NR = 18, NC = 11, MAX_SHEETS = 16;

const SHEET_VERT = /* glsl */ `
in vec2 aUV; in vec4 aK;
out vec2 vUV; out vec4 vK; out vec3 vW; out float vViewZ;
void main() {
  vUV = aUV; vK = aK; vW = position;
  vec4 mv = viewMatrix * vec4(position, 1.0);
  vViewZ = mv.z;
  gl_Position = projectionMatrix * mv;
}`;

/**
 * A sheet of silty water (the Water spray's material): translucent teal, thicker in the middle, streaked along the flow,
 * silt in it, its edges and its far end torn by noise into holes and beads; foam on a slosh's leading lip.
 */
const SHEET_FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE}
${WATER_GLSL}
${DEPTH} uniform float uClock;
in vec2 vUV; in vec4 vK; in vec3 vW; in float vViewZ;
out vec4 fxColor;
void main() {
  float along = vUV.x, across = vUV.y, k = vK.x, age = vK.y, fan = vK.z, sd = vK.w;
  float ax = abs(across);
  // streaks along the flow (the tail's run back from the ball, the slosh's run out from the break)
  float flow = vnoise3(vec3(along * 7.0 - uClock * 4.0 * (1.0 - fan), across * 5.0, sd));
  float tear = fbm3(vec3(along * 5.0 + sd, across * 3.0, age * 2.0 + sd * 0.3));
  // torn edges and holes, more of them toward the far end and as it ages
  float edge = 1.0 - smoothstep(0.55 - 0.25 * along, 1.0, ax + (tear - 0.5) * 0.7);
  float ag = min(age, 1.0), thr = 0.64 + 0.15 * (1.0 - along) * (1.0 - ag) - 0.18 * ag;
  float holes = smoothstep(thr, thr + 0.12, tear + 0.1 * along);
  float body = edge * (1.0 - holes * 0.85);
  if (body <= 0.01) discard;
  vec3 c = mix(W_TEAL, W_DEEP, (1.0 - ax) * 0.6);
  c = mix(c, W_PALE, smoothstep(0.5, 0.8, flow) * 0.55 + ax * 0.3);
  float s = fbm3(vec3(vW.x * 1.6, vW.z * 1.6, sd) + vec3(uClock * 0.8));
  c = mix(c, W_SILT, smoothstep(0.45, 0.6, s) * (1.0 - smoothstep(0.62, 0.8, s)) * 0.6);
  // foam: a slosh's leading lip (along 0) and its torn edges
  // (fan between 0 and 1, as the mode 4 crest uses, is a sheet with a body: less foam, more teal)
  float foam = fan * (smoothstep(max(0.22 * fan, 0.05), 0.0, along) + 0.6 * smoothstep(0.7, 0.95, ax)) * smoothstep(0.35, 0.7, tear + 0.2);
  foam += (1.0 - fan) * smoothstep(0.12, 0.0, along) * 0.8;
  c = mix(c, W_FOAM, clamp(foam, 0.0, 1.0));
  // mode 5's crown (fan 0.12): the saturated deep teal-blue of its drops, not pale (pale sheets read as cloud)
  if (fan > 0.05 && fan < 0.2) c = mix(c, vec3(0.03, 0.24, 0.4), 0.55);
  float glint = smoothstep(0.82, 0.95, vnoise3(vec3(along * 18.0 - uClock * 6.0, across * 4.0, sd + 9.0)));
  c += vec3(1.2, 1.3, 1.3) * glint * 0.5;
  float a = k * body * clamp(mix(0.82, 0.55, ax) + foam, 0.0, 1.0);
  float scene = sceneZ();
  a *= clamp((scene + vViewZ) / 0.25, 0.0, 1.0);
  if (a < 0.004) discard;
  fxColor = vec4(c * a, a);
}`;

export class Sheets {
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array(MAX_SHEETS * NR * NC * 3);
  private k = new Float32Array(MAX_SHEETS * NR * NC * 4);
  n = 0;
  readonly u = { ...FX_U, uClock: { value: 0 }, uSeed: { value: 0 } };
  constructor() {
    const g = new THREE.BufferGeometry(), uv = new Float32Array(MAX_SHEETS * NR * NC * 2), idx: number[] = [];
    for (let s = 0; s < MAX_SHEETS; s++) {
      const o = s * NR * NC;
      for (let i = 0; i < NR; i++) for (let j = 0; j < NC; j++) {
        const v = o + i * NC + j;
        uv[v * 2] = i / (NR - 1); uv[v * 2 + 1] = (j / (NC - 1)) * 2 - 1;
        if (i < NR - 1 && j < NC - 1) { const a = v, b = v + 1, c = v + NC, d = v + NC + 1; idx.push(a, c, b, b, c, d); }
      }
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aUV', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aK', new THREE.BufferAttribute(this.k, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, vertexShader: SHEET_VERT, fragmentShader: SHEET_FRAG, side: THREE.DoubleSide }));
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.name = 'missile.water.sheet';
  }
  /** Fill the next sheet: pt(i, j) gives row i (along), column j (across)'s point; k its strength, age, fan 0/1, seed. */
  sheet(pt: (i: number, j: number) => V3, k: (i: number) => number, age: number, fan: number, seed: number): void {
    if (this.n >= MAX_SHEETS) return;
    const o = this.n * NR * NC;
    for (let i = 0; i < NR; i++) {
      const ki = k(i);
      for (let j = 0; j < NC; j++) {
        const v = o + i * NC + j, p = pt(i, j);
        this.pos.set(p, v * 3); this.k.set([ki, age, fan, seed % 97], v * 4);
      }
    }
    this.n++;
  }
  end(): void {
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.aK.needsUpdate = true;
    g.setDrawRange(0, this.n * (NR - 1) * (NC - 1) * 6);
    this.mesh.visible = this.n > 0;
  }
  dispose(): void { disposeMesh(this.mesh); }
}

// ---- pieces: beads, streamers, foam and silt (every mode) -------------------------------------------------------------

export const P = { bead: 0, streamer: 1, foam: 2, silt: 3, drop: 4, splat: 5 } as const;

const CAP = 1400;

const PVERT = /* glsl */ `
in vec3 aA, aB; in vec2 aC; in vec4 aW, aX;
out float vAlong, vAcross, vLen, vHalf, vViewZ;
out vec4 vW, vX;
void main() {
  vec3 d = aB - aA; float len = length(d); vec3 dir = len > 1e-5 ? d / len : vec3(1.0, 0.0, 0.0);
  float H = aW.x;
  float along = mix(-H, len + H, aC.x);
  vec3 p = aA + dir * along;
  vec3 side = cross(dir, normalize(cameraPosition - p)); float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(0.0, 1.0, 0.0);
  // a splat (kind 5) lies flat on the floor instead of facing the camera
  if (aX.x > 4.5) { vec3 fs = cross(dir, vec3(0.0, 1.0, 0.0)); float fl = length(fs); side = fl > 1e-4 ? fs / fl : vec3(1.0, 0.0, 0.0); }
  vec3 wp = p + side * aC.y * H;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vAlong = along; vAcross = aC.y * H; vLen = len; vHalf = H; vViewZ = mv.z; vW = aW; vX = aX;
  gl_Position = projectionMatrix * mv;
}`;

const PFRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE}
${WATER_GLSL}
${DEPTH}
in float vAlong, vAcross, vLen, vHalf, vViewZ;
in vec4 vW, vX;
out vec4 fxColor;
void main() {
  float kind = vX.x, age = vX.y;
  float k = vW.y, seed = vW.w, H = vHalf;
  // the distance from the segment, of the half-width; and how far along it (0 head .. 1 tail)
  float o = vAlong < 0.0 ? -vAlong : max(vAlong - vLen, 0.0);
  float s = length(vec2(vAcross, o)) / H;
  float f = clamp(vAlong / max(vLen, 1e-3), 0.0, 1.0);
  vec4 c = vec4(0.0);
  if (kind < 0.5) {
    // a bead of water: pale aqua with a bright glint, a darker teal edge
    if (s >= 1.0) discard;
    float g = smoothstep(1.0, 0.3, s), core = smoothstep(0.5, 0.0, length(vec2(vAcross / H + 0.3, o / H + 0.3)));
    vec3 col = mix(W_PALE, vec3(1.4, 1.5, 1.5), core * 0.7);
    c = vec4(col * g, g) * 0.8 * k;
  } else if (kind < 1.5) {
    // a streamer of water torn off: teal, its edges pale, thinning to its tail, torn by noise
    float n = vnoise3(vec3(vAlong * 3.0 / H, vAcross * 2.0 / H, seed));
    float w = 1.0 - f * 0.7;
    float m = smoothstep(w, w * 0.55, s + (n - 0.5) * 0.5);
    if (m <= 0.0) discard;
    vec3 col = mix(W_TEAL, W_PALE, smoothstep(0.3, 0.9, s / w) * 0.8 + 0.2 * n);
    col = mix(col, W_SILT, smoothstep(0.62, 0.75, vnoise3(vec3(vAlong * 1.5 / H, vAcross / H, seed + 5.0))) * 0.5);
    float a = m * (0.85 - 0.4 * f);
    c = vec4(col * a, a) * k;
  } else if (kind < 2.5) {
    // foam: white, broken into clumps by noise, grey-blue in its shade
    float n = fbm3(vec3(vAlong * 2.2 / H, vAcross * 2.2 / H, seed + age * 2.0));
    float m = smoothstep(1.0, 0.5, s + (0.5 - n) * 0.9);
    if (m <= 0.0) discard;
    vec3 col = mix(vec3(0.55, 0.75, 0.8), W_FOAM, smoothstep(0.35, 0.65, n));
    float a = m * 0.85;
    c = vec4(col * a, a) * k;
  } else if (kind > 4.5) {
    // a splat lying on the floor: a round body of wet water with a few short soft fingers thrown on, a glossy rim,
    // thinning as it soaks in (age 0..1)
    vec2 q = vec2(vAlong - vLen * 0.5, vAcross) / H;
    float r = length(q), ang = atan(q.y, q.x);
    float fing = pow(max(0.0, sin(ang * 3.0 + seed * 1.7)), 6.0) * 0.35 + pow(max(0.0, sin(ang * 5.0 + seed * 3.1)), 8.0) * 0.25;
    float edge = 0.55 + 0.75 * fing * smoothstep(-0.2, 1.0, cos(ang)) + 0.08 * (vnoise3(vec3(q * 2.0, seed)) - 0.5);
    float m = smoothstep(edge, edge - 0.12, r);
    if (m <= 0.0) discard;
    vec3 col = mix(vec3(0.02, 0.17, 0.25), vec3(0.08, 0.36, 0.46), smoothstep(0.3, 1.0, r / edge));
    float rim = smoothstep(0.7, 0.95, r / edge) * smoothstep(0.35, 0.65, vnoise3(vec3(q * 3.0, seed + 2.0)));
    col = mix(col, vec3(0.5, 0.72, 0.8), rim * 0.4);
    float a = m * 0.85 * (1.0 - 0.5 * age);
    c = vec4(col * a, a) * k;
  } else if (kind > 3.5) {
    // a wet drop or ribbon (mode 5, as Water's own drops and rope are lit): a solid saturated body, deep through its
    // middle and lighter at its edge, a bright highlight running along one side, a crisp edge barely torn
    float n = vnoise3(vec3(vAlong * 2.5 / H, vAcross * 2.0 / H, seed));
    // a round head; a short soft tail (no point: a hard taper reads as an ice shard)
    float w = 1.0 - 0.25 * f;
    float m = smoothstep(w, w * 0.8, s + (n - 0.5) * 0.15) * (1.0 - 0.75 * smoothstep(0.35, 1.0, f));
    if (m <= 0.0) discard;
    float ax = vAcross / H;
    // lit as the Water spray's rope: a saturated deep teal-blue body, darker through its thickness, a thin darker contact
    // edge (never a pale or white rim: those read as glass beads or ice), one sharp highlight along one side
    vec3 col = mix(vec3(0.02, 0.2, 0.36), vec3(0.05, 0.33, 0.52), smoothstep(0.2, 0.8, s / w));
    col = mix(col, vec3(0.01, 0.08, 0.14), smoothstep(0.86, 1.0, s / w));
    col = mix(col, W_SILT * 0.55, smoothstep(0.62, 0.75, vnoise3(vec3(vAlong * 1.2 / H, ax, seed + 5.0))) * 0.35);
    // the glint: a short crescent on the head's round shoulder (a band along the length read as a candy stripe)
    vec2 hq = vec2(vAlong, vAcross) / H;
    float hr = length(hq), ha = atan(hq.y, -hq.x);
    float hl = exp(-pow(hr - 0.6, 2.0) * 90.0) * exp(-pow(ha - 0.9, 2.0) * 3.0);
    col = mix(col, vec3(1.3, 1.45, 1.5), hl * 0.7);
    // the front, where it's thrown, a touch of foam
    col = mix(col, vec3(0.75, 0.88, 0.92), smoothstep(0.2, 0.0, f) * smoothstep(0.6, 0.85, n) * 0.3);
    float a = m * (0.97 - 0.15 * f);
    c = vec4(col * a, a) * k;
  } else {
    // a clod of silt: dark wet mud, a pale wet glint
    if (s >= 1.0) discard;
    float g = smoothstep(1.0, 0.8, s), gl = smoothstep(0.5, 0.0, length(vec2(vAcross / H + 0.35, o / H + 0.35)));
    vec3 col = mix(W_MUD, vec3(0.5, 0.48, 0.38), gl * 0.6);
    c = vec4(col * g, g) * k;
  }
  if (c.a < 0.003) discard;
  float scene = sceneZ();
  fxColor = c * clamp((scene + vViewZ) / 0.2, 0.0, 1.0);
}`;

export class Pieces extends SegBatch {
  constructor() { super({ vert: PVERT, frag: PFRAG, uniforms: { ...FX_U, uSeed: { value: 0 } }, cap: CAP, renderOrder: 6, name: 'missile.water.drops', minHalf: 0.004 }); }
  begin(): void { this.clear(); }
  /** One piece from p (its head) to q (its tail; a dot if they meet), `half` its half-width, `k` its strength. */
  seg(p: V3, q: V3, half: number, k: number, seed: number, kind: number, age: number): void {
    this.put(0, p, q, half, k, 0, seed, kind, age, 0, 0);
  }
}

// ---- the wet patch (every mode) ---------------------------------------------------------------------------------------

/**
 * Where the slosh landed: laid behind the water racing out (the outer ring's reach), heavier toward the middle and
 * streaked along the line; a live film of water with froth at its front for a moment, then dull dark damp with silt in
 * it, drying from its edge in. Its edge, broken, about the outer ring.
 */
const WET = /* glsl */ `
${WATER_GLSL}
uniform vec2 uC, uDir; uniform vec3 uR; uniform float uAge, uSalt, uK, uRings;
float farOf(float ang, float r3) { float s = sin(ang); return 0.3 * r3 * cos(ang) + sqrt(max(0.0, r3 * r3 * (1.0 - 0.09 * s * s))); }
vec4 decal(vec3 wp) {
  if (uAge < 0.0) return vec4(0.0);
  vec2 d = wp.xz - uC; float ux = dot(d, uDir), uz = dot(d, vec2(-uDir.y, uDir.x));
  float R3 = uR.z, R2 = uR.y;
  vec4 ring = vec4(0.0);
  if (uRings > 0.5) {
    float r0 = length(d), q2 = length(vec2(ux - 0.3 * R2, uz)), q3 = length(vec2(ux - 0.3 * R3, uz));
    float ln = max(max(smoothstep(0.05, 0.0, abs(r0 - uR.x)), smoothstep(0.05, 0.0, abs(q2 - R2))), smoothstep(0.05, 0.0, abs(q3 - R3)));
    ring = vec4(vec3(1.4, 0.3, 0.3) * ln, ln);
  }
  float rr = length(vec2(ux - 0.3 * R3, uz)) / max(R3, 0.01);
  if (rr > 1.3) return ring;
  float dist = length(vec2(ux, uz)), far = max(farOf(atan(uz, ux), R3), 0.01);
  float reach = 1.0 - exp(-uAge / 0.16);
  float laid = smoothstep(0.06, -0.04, dist / far - 1.04 * reach);
  float edgeN = fbm3(vec3(wp.xz * 1.3, uSalt + 3.0));
  float inside = 1.0 - smoothstep(0.84, 1.0, rr + 0.22 * (edgeN - 0.5));
  // streaks along the line the water ran, and the heavy middle (the reduced ring)
  float streak = vnoise3(vec3(ux * 0.7, uz * 4.5, uSalt));
  float core = 1.0 - smoothstep(0.1, 1.0, length(vec2(ux - 0.3 * R2, uz)) / max(R2, 0.01));
  float wet = inside * laid * clamp(0.5 + 0.45 * core + 0.45 * (streak - 0.5), 0.0, 1.0);
  // drying from the edge in
  wet *= 1.0 - smoothstep(1.4, 3.4, uAge + 1.2 * rr);
  if (wet <= 0.0) return ring;
  // live: a film of dark teal water with a glossy sheen streaked along the line; then dull damp, silt in its middle
  float live = 1.0 - smoothstep(0.4, 1.1, uAge);
  float silt = smoothstep(0.5, 0.68, fbm3(vec3(ux * 0.8, uz * 2.2, uSalt + 11.0))) * (0.3 + 0.7 * core);
  // damp: a light darkening of the floor (never a black stain or a shadow), a faint sheen along its edge
  vec3 c = mix(vec3(0.05, 0.06, 0.06), W_MUD * 0.7, silt * 0.6);
  float sheen = smoothstep(0.6, 0.85, vnoise3(vec3(ux * 0.6, uz * 3.0, uSalt + 9.0)));
  float rim = smoothstep(0.62, 0.84, rr + 0.22 * (edgeN - 0.5)) * smoothstep(0.35, 0.6, streak);
  c += vec3(0.16, 0.2, 0.21) * rim * (0.5 + 0.5 * sheen);
  c = mix(c, vec3(0.03, 0.12, 0.14) + vec3(0.25, 0.35, 0.38) * sheen, live * (1.0 - 0.6 * silt));
  float a = wet * (0.44 + 0.16 * live) * uK;
  // the water's front edge as it runs out: a thin wet rim, a little paler, streaked (no foam blobs)
  float front = exp(-pow((dist / far - reach) * 14.0, 2.0)) * live * inside * smoothstep(0.35, 0.6, streak);
  c = mix(c, vec3(0.2, 0.42, 0.45), front * 0.6);
  return vec4(c * a, a) + ring * (1.0 - a);
}`;

export class Wet {
  readonly decal: GroundDecal;
  readonly u = { uC: { value: new THREE.Vector2() }, uDir: { value: new THREE.Vector2(1, 0) }, uR: { value: new THREE.Vector3() }, uAge: { value: -1 }, uSalt: { value: 0 }, uK: { value: 1 }, uRings: { value: 0 } };
  constructor(heightAt: HeightAt) {
    this.decal = new GroundDecal({ look: WET, uniforms: this.u, order: -1, step: 0.25 }, heightAt);
    this.decal.mesh.name = 'missile.water.wet';
  }
}

// ---- mode 7: the splash sheet on the floor (a shader) -----------------------------------------------------------------

/**
 * The balloon's water landing as one sheet on the floor, drawn as a signed distance field in flight-local polar terms:
 * a film spreading out to a ragged front (the outer ring's reach, farther on along the flight), a raised rim at the
 * front, fingers of water running out past the rim (one per sector, some sectors without), each tearing into one to
 * three droplets that skid on and stop. Every shape is radial and fixed in its sector, so nothing turns; a droplet is
 * stretched along its radius only while it moves. Lit with normals from the thickness: a deep teal-blue body, lighter
 * where thin, a thin dark contact edge, the sun's glint on the rim and the drops; the film soaks away in about a second.
 */
const SPLASH = /* glsl */ `
${WATER_GLSL}
uniform vec2 uC, uDir; uniform float uR3, uAge, uSalt, uK;
float farOf(float ang, float r3) { float s = sin(ang); return 0.3 * r3 * cos(ang) + sqrt(max(0.0, r3 * r3 * (1.0 - 0.09 * s * s))); }
float frontAt(float ang, float t) {
  float rag = 0.84 + 0.3 * vnoise3(vec3(cos(ang) * 2.2 + 5.0, sin(ang) * 2.2 + 5.0, uSalt));
  return farOf(ang, uR3) * 0.7 * rag * (1.0 - exp(-t / 0.08));
}
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
// x: the distance to the water's edge (u, negative inside); y: its thickness (0 a thin film .. 1 the rim, a finger, a drop)
vec2 field(vec2 q, float t) {
  float rr = length(q), ang = atan(q.y, q.x + 1e-5);
  float fr = frontAt(ang, t);
  float dSheet = rr - fr;
  float rimW = 0.05 + 0.025 * uR3;
  float dP = abs(rr - fr + rimW) - rimW;
  float NF = floor(9.0 + 2.5 * uR3), sec = 6.2831853 / NF, id0 = floor((ang + 3.14159265) / sec);
  for (int k = -1; k <= 1; k++) {
    float id = mod(id0 + float(k), NF);
    if (rnd(id, uSalt) < 0.4) continue;
    float a0 = (id + 0.05 + 0.9 * rnd(id, uSalt + 1.0)) * sec - 3.14159265;
    vec2 u = vec2(cos(a0), sin(a0)), n = vec2(-u.y, u.x);
    float al = dot(q, u), ac = dot(q, n);
    float far = farOf(a0, uR3), f0 = frontAt(a0, t), grow = 1.0 - exp(-t / 0.12);
    // lengths spread wide (a few long, most short), longer on along the flight
    float L = far * (0.03 + 0.32 * pow(rnd(id, uSalt + 2.0), 1.8)) * (0.7 + 0.6 * max(u.x, 0.0)) * grow;
    float w = far * (0.025 + 0.035 * rnd(id, uSalt + 3.0)) + 0.025;
    float s = clamp((al - f0 * 0.8) / max(f0 * 0.2 + L, 1e-3), 0.0, 1.0);
    float dF = length(vec2(al - clamp(al, f0 * 0.8, f0 + L), ac)) - w * (1.5 - 1.1 * s);
    dP = smin(dP, dF, 0.06);
    // droplets torn off its tip: thrown on, slowing to a stop (stretched along their radius only while they move)
    float nd = 1.0 + floor(2.99 * rnd(id, uSalt + 4.0));
    for (int j = 0; j < 3; j++) {
      if (float(j) >= nd) break;
      float hj = rnd(id * 3.0 + float(j), uSalt + 5.0), tj = 0.15 + 0.06 * float(j) + 0.05 * hj;
      float go = 1.0 - exp(-t / tj), vel = exp(-t / tj);
      float dr = f0 + L + far * (0.06 + 0.1 * float(j) + 0.1 * hj) * go;
      float rad = w * (1.3 - 0.3 * float(j)) * (0.6 + 0.7 * hj);
      float st = 1.0 + 2.2 * vel;
      vec2 dq = vec2((al - dr) / st, ac - w * 2.0 * (hj - 0.5) * float(j));
      dP = min(dP, length(dq) - rad);
    }
  }
  float film = mix(0.55, 0.15, smoothstep(0.06, 0.45, t)) * (1.0 - smoothstep(-0.02, 0.01, dSheet));
  float thick = max(film, clamp(-dP / (0.06 + 0.02 * uR3), 0.0, 1.0));
  return vec2(min(dSheet, dP), thick);
}
vec4 decal(vec3 wp) {
  float t = uAge - 0.03;
  if (t <= 0.0) return vec4(0.0);
  vec2 d = wp.xz - uC, side = vec2(-uDir.y, uDir.x);
  vec2 q = vec2(dot(d, uDir), dot(d, side));
  if (length(q) > uR3 * 1.9 + 0.5) return vec4(0.0);
  vec2 f = field(q, t);
  float m = 1.0 - smoothstep(-0.012, 0.012, f.x);
  if (m <= 0.0) return vec4(0.0);
  // normals from the thickness (a raised rim, fingers and drops)
  float e = 0.035;
  float hx = field(q + vec2(e, 0.0), t).y, hz = field(q + vec2(0.0, e), t).y;
  vec2 gl = vec2(hx - f.y, hz - f.y) / e * 0.09;
  vec2 gw = gl.x * uDir + gl.y * side;
  vec3 N = normalize(vec3(-gw.x, 1.0, -gw.y)), L = ${SUN_GLSL}, V = normalize(cameraPosition - wp);
  // lit as the balloon's water: a saturated deep teal-blue, lighter where thin, a thin dark contact edge
  // (one body colour, denser where thick; a darker rim read as a drawn outline)
  vec3 c = mix(vec3(0.08, 0.38, 0.54), vec3(0.04, 0.3, 0.48), smoothstep(0.1, 0.8, f.y));
  c = mix(c, W_SILT * 0.5, smoothstep(0.6, 0.78, vnoise3(vec3(q.x * 1.2, q.y * 3.0, uSalt + 7.0))) * 0.3 * (1.0 - f.y));
  c *= 0.75 + 0.35 * max(dot(N, L), 0.0);
  c = mix(c, vec3(0.02, 0.12, 0.2), smoothstep(-0.025, -0.006, f.x) * 0.5);
  float spec = pow(max(dot(reflect(-L, N), V), 0.0), 36.0) * smoothstep(0.15, 0.6, f.y);
  // foam at the rim only while it runs out
  float foam = smoothstep(0.62, 0.8, vnoise3(vec3(q * 5.0, uSalt + 3.0))) * smoothstep(0.5, 0.9, f.y) * (1.0 - smoothstep(0.08, 0.3, t));
  c = mix(c, vec3(0.85, 0.94, 0.97), foam * 0.6);
  float soak = 1.0 - smoothstep(0.5, 1.4, t + 0.25 * (1.0 - f.y));
  float a = m * mix(0.55, 0.95, f.y) * soak * uK;
  return vec4(c * a + vec3(1.3, 1.4, 1.45) * spec * 0.8 * soak * m, a);
}`;

export class SplashSheet {
  readonly decal: GroundDecal;
  readonly u = { uC: { value: new THREE.Vector2() }, uDir: { value: new THREE.Vector2(1, 0) }, uR3: { value: 1 }, uAge: { value: -1 }, uSalt: { value: 0 }, uK: { value: 1 } };
  constructor(heightAt: HeightAt) {
    this.decal = new GroundDecal({ look: SPLASH, uniforms: this.u, order: 0, step: 0.15 }, heightAt);
    this.decal.mesh.name = 'missile.water.splash';
  }
}

// ---- mode 8: the Water spray's sheet thrown out all round ---------------------------------------------------------------

/**
 * The head the Water spray's sheet (water-sheet.ts) is drawn on, made radial: its columns, instead of a fan from the
 * hands, are strands leaving the break all the way round (the middle column on along the flight, the edges back toward
 * the thrower), each flying straight to the sim's outer ring's reach in its direction, arcing from the ball's height down
 * to the floor. Released at once (a burst, not a held spray), so the sheet's own release falls, scatters and ends it.
 */
const RADIAL_HEAD = /* glsl */ `
uniform float uKSpeed, uKStraight, uKDrop, uHalf, uR3, uH0, uFloor, uLift;
uniform vec2 uO, uDir2;
vec4 aimAt(float ago) { return vec4(uDir2, 0.0, 1.0); }
float fanW(vec4 A, float s) { return 0.6; }
float axisH(float s) { return uH0 * (1.0 - s) + uLift * 4.0 * s * (1.0 - s); }
float farR(float ang) { float s = sin(ang); return 0.3 * uR3 * cos(ang) + sqrt(max(0.0, uR3 * uR3 * (1.0 - 0.09 * s * s))); }
vec3 jetAt(vec4 A, float s, float a, float l, float h) {
  float c = cos(a), sn = sin(a);
  vec2 u = vec2(A.x * c - A.y * sn, A.x * sn + A.y * c);
  vec2 p = uO + u * s * farR(a) * 0.95;
  return vec3(p.x, uFloor + h, p.y);
}`;

export class RadialSheet {
  readonly sheet: WaterSheet;
  readonly u = {
    uTime: { value: 0 }, uEnd: { value: 0.12 }, uKSpeed: { value: 2.4 }, uKStraight: { value: 1 }, uKDrop: { value: 0.6 }, uHalf: { value: Math.PI },
    uR3: { value: 1 }, uH0: { value: 0.6 }, uFloor: { value: 0 }, uLift: { value: 0.4 }, uO: { value: new THREE.Vector2() }, uDir2: { value: new THREE.Vector2(1, 0) },
  };
  constructor(seed: number) {
    this.sheet = new WaterSheet(RADIAL_HEAD, this.u, seed);
    this.sheet.mesh.name = 'missile.water.spraysheet';
    this.sheet.mesh.visible = false;
  }
}
