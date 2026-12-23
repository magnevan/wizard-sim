/**
 * The Fire coat's curtain (coat-fire.ts mode 7): a wall made of fire that has thickness, standing in Shield's footprint
 * and reaching its height. It is built big to small, with air between the big shapes, never as one filled rectangle:
 *
 *   - **the bed**: three low sheets of flame across the wall's thickness, following its line. The painted flow texture
 *     (fire-flow.png) streams up them and is eaten away by a threshold that climbs with height: a hot, near-solid foot,
 *     ragged above. Its top wanders along the wall and tapers at a chain's ends.
 *   - **flames**: upright painted flames (fire-tongues.png) in three sizes: small ones along the foot on both faces,
 *     medium ones standing out of the bed, and tall narrow licks that leave the bed and run up the face to Shield's
 *     height, slowing and burning out from the base. Each ignites from its base and is eaten by noise, so nothing pops in
 *     or scales away. The licks are what show the wall's full height; goblins show between them.
 *   - **haze**: the air over and round the wall bending what is behind it (the stage's distortion pass), to the crest.
 *
 * A blow flares the bed hot round it, with a ring of heat running out along the wall; weakening thins and reddens it; a
 * break throws the flames off both faces. More runes: a taller bed, bigger flames, licks past the crest.
 */
import * as THREE from 'three';
import type { CoatSeg } from './coat-kit';
import type { HeightAt } from './decal';
import { FIRE_TEX, SHEET_GLSL } from './fire-sheets';
import { ParticleBatch, premulMaterial } from './particles';
import { FX_U } from './stage';
import { defKnob, setKnob } from '../../art/fx-knobs';
import { urlKnobs } from './knobs3d';
import { fxTexLoad } from './tex-ready';

const tonguesUrl = Object.values(import.meta.glob<string>('../../../../../content/generated/fx/fire-tongues.png', { eager: true, query: '?url', import: 'default' }))[0];

/** The painted flame clusters (4 x 4, bases on each cell's floor), once loaded; null outside a browser. */
export const TONGUES_TEX: { tex: THREE.Texture | null } = { tex: null };
if (typeof document !== 'undefined' && tonguesUrl) {
  fxTexLoad(new THREE.TextureLoader().loadAsync(tonguesUrl).then((t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    TONGUES_TEX.tex = t;
  }, () => { /* drawn without it */ }));   // (awaited all together: tex-ready.ts)
}

const knob = (id: string, v: number, min: number, max: number, help: string) => {
  const k = defKnob(`3d.coat.fire.curtain.${id}`, v, { min, max, step: (max - min) / 100, help: `Fire curtain (Fire coat mode 7): ${help}` });
  const u = urlKnobs(); if (k.id in u) setKnob(k.id, u[k.id]);
  return { get value() { return k.v; }, set value(_v: number) { /* the knob owns it */ } };
};
const K = {
  speed: knob('speed', 1, 0.3, 2.5, 'how fast the bed streams upward'),
  bed: knob('bed', 1, 0.3, 2.5, 'how tall the bed of flame at the foot stands'),
  thick: knob('thick', 0.24, 0, 0.5, 'how far the outer sheets stand off the middle one (u)'),
  flames: knob('flames', 0, 0, 2, 'how much the upright painted flames show face-on (0: only when the wall is seen end-on, where the rows are thin)'),
  haze: knob('haze', 1, 0, 3, 'strength of the heat haze'),
};

/** Painted flames at most, and per u of wall at full strength. */
export const N_TONGUE = 300;
const TONGUES_PER_U = 16;

const N_HIT = 8;

// ---- the bed -----------------------------------------------------------------------------------------------------

const SHEET_VERT = /* glsl */ `
attribute vec4 aR;   // u along the chain, y above the floor (u), grade, on
attribute vec4 aS;   // hold, seed, layer (-1, 0, 1), the crest's height (u)
attribute vec4 aT;   // how high the fire has caught (u), distance to a chain's end (u), the pane's normal (x, z)
attribute float aPick;   // 0 the middle row; 1 drawn only as the back row; 2 drawn only as the front row
varying vec4 vR; varying vec4 vS; varying vec2 vT; varying vec3 vWorld; varying float vFace; varying float vRole;
void main() {
  vR = aR; vS = aS; vT = aT.xy; vWorld = position;
  vec3 n = vec3(aT.z, 0.0, aT.w), toCam = cameraPosition - position;
  vFace = abs(dot(normalize(vec3(toCam.x, 0.0, toCam.z) + 1e-5), n));
  // the row nearest the camera is the front one, whichever face that is: fire has no front of its own
  vRole = aS.z * (dot(toCam, n) < 0.0 ? -1.0 : 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  if ((aPick > 0.5 && aPick < 1.5 && vRole > -0.5) || (aPick > 1.5 && vRole < 0.5)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const SHEET_FRAG = /* glsl */ `
uniform float uTime, uSpeed, uBed, uNH;
uniform sampler2D uFlow;
uniform vec4 uHA[${N_HIT}];   // a hit: where (three), its age (s)
uniform vec4 uHB[${N_HIT}];   // mode, sign, amp, grade
varying vec4 vR; varying vec4 vS; varying vec2 vT; varying vec3 vWorld; varying float vFace; varying float vRole;
float rh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rh(i), rh(i + vec2(1, 0)), f.x), mix(rh(i + vec2(0, 1)), rh(i + vec2(1, 1)), f.x), f.y); }
float rf(vec2 p) { return 0.55 * rn(p) + 0.3 * rn(p * 2.03 + 17.1) + 0.15 * rn(p * 4.1 + 5.3); }
void main() {
  float u = vR.x, y = vR.y, g = vR.z, on = vR.w, hold = vS.x, s = vS.y, H = vS.w;
  float back = step(vRole, -0.5), front = step(0.5, vRole), mid = 1.0 - back - front;
  float t = uTime * uSpeed;
  // a blow: the fire flares round it, and a ring of heat runs out along the wall
  float flare = 0.0;
  for (int i = 0; i < ${N_HIT}; i++) {
    if (float(i) >= uNH) break;
    if (uHB[i].x > 1.5) continue;
    float d = distance(vWorld, uHA[i].xyz), age = uHA[i].w, ring = d - age * 7.0;
    flare += uHB[i].z * (exp(-d * 0.9) * exp(-age * 3.2) + 0.7 * exp(-ring * ring * 1.6) * exp(-age * 2.6));
  }
  flare = min(flare, 1.2);
  // each row's job: the back one tall, dark and slow with big tongues; the middle one orange; the front one short,
  // bright and quick with small ones
  float scale = back * 8.5 + mid * 5.6 + front * 3.4;
  float speed = back * 2.7 + mid * 3.5 + front * 4.6;
  float frac = back * 1.14 + mid * 0.76 + front * 0.42 * uBed;
  // its reach wanders along the wall and drifts, tapers at a chain's end, grows with the runes
  float wander = 0.92 + 0.16 * rn(vec2(u * 0.6 + s * 3.0 + vRole * 2.0, uTime * 0.35));
  float reach = H * frac * (0.84 + 0.32 * g) * wander * (0.5 + 0.5 * smoothstep(0.0, 0.9, vT.y)) * (0.8 + 0.2 * hold) + flare * 0.5;
  float r = y / max(reach, 0.1);
  if (r > 1.12) discard;
  // the painted tongues streaming up; a gust leans them, more the higher they are
  float w1 = rf(vec2(u * 0.8 + s * 9.0 + vRole * 3.7, (y - t * 2.4) * 0.55)) - 0.5;
  float sway = sin(u * 0.9 - t * 1.6 + s * 6.0 + vRole) * 0.1 + w1 * 0.28;
  vec2 pA = vec2((u + sway * y * 0.3) / scale + vRole * 0.31, (y - t * speed) / scale);
  vec2 pB = vec2((u - sway * y * 0.18) / (scale * 1.6) + 0.43 + vRole * 0.17, (y - t * speed * 0.8) / (scale * 1.6));
  vec3 A = texture2D(uFlow, pA).rgb, B = texture2D(uFlow, pB).rgb;
  // green is the painting's heat (as painted, so back out of linear light): white 1, yellow 0.9, orange 0.67, red 0.3
  float hA = sqrt(A.g), hB = sqrt(B.g);
  // (the fine noise only: a slow one would leave whole stretches of the arc bare)
  float v = hA * 0.65 + hB * 0.35 + (rn(vec2(u * 1.9 + s * 5.0 + vRole * 7.0, (y - t * 3.0) * 0.9)) - 0.5) * 0.2;
  // the threshold that eats it, climbing with height: the back row opens early into separate tongues with air between
  float th = (back * -0.15 + mid * -0.3 + front * -0.4) + 1.2 * pow(clamp(r, 0.0, 1.2), back * 1.15 + mid * 1.3 + front * 1.5)
    + (1.0 - g) * 0.08 + (1.0 - hold) * 0.16 - flare * 0.25
    + (1.0 - smoothstep(0.0, 0.55, vT.y + w1 * 0.5)) * (0.35 + 0.7 * r);   // a chain's end is eaten ragged, not cut
  float body = smoothstep(th, th + 0.06, v);
  float rim = max(0.0, smoothstep(th - 0.06, th - 0.015, v) - body) * smoothstep(0.0, 0.2, th);
  // colour by how deep inside a tongue a point is, on each row's own ramp (linear light, green held low: on the pale
  // floor anything yellowish is lost): maroon to deep red at the back, red to orange in the middle, orange to
  // yellow in front, a white-yellow line at the foot; the painting's heat varies it
  float deep = clamp((v - th) * 1.5, 0.0, 1.0) * (0.7 + 0.45 * hA);
  vec3 cB = mix(vec3(0.2, 0.005, 0.002), vec3(0.95, 0.1, 0.005), deep * deep);
  cB = mix(cB, vec3(1.0, 0.16, 0.006), (1.0 - smoothstep(0.1, 0.6, r)) * 0.6 * deep);   // hot where it leaves the body
  vec3 cM = mix(vec3(0.5, 0.018, 0.003), vec3(1.0, 0.17, 0.006), deep);
  vec3 cF = mix(vec3(1.0, 0.12, 0.005), vec3(1.0, 0.44, 0.03), deep);
  vec3 c = cB * back + cM * mid + cF * front;
  vec3 red = vec3(0.2, 0.006, 0.003);
  c = mix(c, vec3(1.0, 0.5, 0.05), (1.0 - smoothstep(0.0, 0.45, y)) * (0.2 + 0.6 * front) + min(flare, 1.0) * 0.3);
  c *= mix(vec3(0.75, 0.4, 0.4), vec3(1.0), hold);
  // not yet caught above the front; seen edge-on a sheet is a line, so it fades
  float caught = smoothstep(vT.x, vT.x - 0.7, y - w1 * 0.8);
  float k = on * caught * smoothstep(0.05, 0.25, vFace);
  vec4 o = (vec4(c * 0.96, 0.96) * body + vec4(red * 0.5, 0.5) * rim) * k;
  if (o.a < 0.003) discard;
  gl_FragColor = o;
}`;

// ---- the flames --------------------------------------------------------------------------------------------------

/** The motion; `seg` is the coat's shared segment GLSL (Site, siteAt, cfGrade, cfCatch, cycleOf, CREST). */
const tongueMotion = (seg: string) => /* glsl */ `
${seg}
uniform float uCount, uFlames;
Particle emitParticle(float slot, float back) {
  if (slot >= uCount || uNS < 0.5 || abs(uCFMode - 7.0) > 0.5) return P0();
  float T = uTime - back;
  // what it is, for the slot's whole life: 0 a foot flame, 1 a body flame, 2 a lick travelling up the face
  float kr = rnd(slot, 21.0), kind = kr < 0.25 ? 0.0 : kr < 0.68 ? 1.0 : 2.0;
  float L = kind > 1.5 ? 0.55 + 0.25 * rnd(slot, 1.0) : 0.9 + 0.5 * rnd(slot, 1.0);
  vec2 cy = cycleOf(slot, T, L); float a = cy.x, key = cy.y;
  float dist = (slot + rnd(key, 3.0)) / uCount * uTotal;
  Site st = siteAt(dist);
  float g = cfGrade(st.c.x), rise = st.c.y, live = st.c.z, hold = st.c.w, broke = st.d.x, b = broke - back;
  bool flung = broke >= 0.0 && b >= 0.0;
  if (!flung && rnd(key, 7.0) > 0.45 + 0.55 * hold) return P0();   // guttering; a break throws them all
  if (kind > 0.5 && rnd(key, 14.0) > 0.82 + 0.18 * g) return P0();   // fewer big flames at one rune
  float H = CREST * min(rise, 1.1);
  float q = rnd(key, 8.0), z = 0.8 + 0.4 * rnd(key, 9.0), side = rnd(key, 5.0) < 0.5 ? -1.0 : 1.0;
  // the fire's height wanders along the wall, drifting; a chain's end tapers it and holds its flames inside
  float hv = 0.6 + 0.8 * vnoise3(vec3(dist * 0.8, T * 0.35, st.d.z * 9.0));
  float ends = st.d.w, into = 0.0, endK = 1.0;
  if (mod(ends, 2.0) > 0.5) { float e = 1.0 - smoothstep(0.0, 0.7, distance(st.foot, st.a)); into += e * 0.4; endK -= 0.45 * e; }
  if (ends > 1.5) { float e = 1.0 - smoothstep(0.0, 0.7, distance(st.foot, st.b)); into -= e * 0.4; endK -= 0.45 * e; }
  float y0, off, h, asp, climb = 0.0;
  if (kind < 0.5) { y0 = -0.05; off = side * (0.12 + 0.22 * q); h = (0.9 + 0.5 * g) * z; climb = 0.25; asp = 0.85 + 0.25 * rnd(key, 16.0); }
  else if (kind < 1.5) { y0 = H * (0.03 + 0.22 * q); off = side * (0.05 + 0.2 * rnd(key, 10.0)); h = (2.2 + 1.2 * g) * z * hv; climb = 0.7; asp = 0.7 + 0.25 * rnd(key, 16.0); }
  else {
    // a lick: it leaves the bed and runs up the face to Shield's height, slowing, stretching as it goes
    float e = 1.0 - (1.0 - a) * (1.0 - a);
    y0 = H * (0.06 + (0.55 + 0.45 * g) * (0.75 + 0.35 * hv) * e); off = side * 0.07; h = (1.9 + 1.2 * g) * z * (0.7 + 0.5 * a); asp = 0.42 + 0.14 * rnd(key, 16.0);
  }
  h *= endK * (0.7 + 0.3 * hold);
  if (y0 > mix(-0.6, H + 1.0, cfCatch(st.d.y - back))) return P0();
  float gust = (vnoise3(vec3(st.foot.xz * 0.6, T * 1.2)) - 0.5) * 0.4;
  vec3 pos = st.foot + st.dir * into + st.n * off + vec3(0.0, y0 + climb * a * L, 0.0) + st.dir * gust * a * 0.25;
  // seen end-on the rows are thin lines, so these stand in for them there; face-on they stay out of the rows' way
  vec3 toCam = cameraPosition - st.foot;
  float facing = abs(dot(normalize(toCam.xz + 1e-5), st.n.xz));
  float sideK = max(min(uFlames, 1.0), 1.0 - smoothstep(0.3, 0.6, facing));
  if (sideK < 0.02) return P0();
  float alpha = live * sideK;
  if (flung) {
    if (b > 0.4) return P0();
    float fb = b / 0.4;
    pos += st.n * side * (2.5 + 4.0 * rnd(key, 11.0)) * b * (1.0 - 0.5 * fb) + vec3(0.0, 1.5 * b, 0.0);
    a = max(a, 0.55 + 0.45 * fb); alpha = sideK;
  }
  Particle p = P0(); p.alive = alpha > 0.01;
  p.pos = pos; p.size = h * 0.5; p.aspect = asp; p.rot = (rnd(key, 17.0) - 0.5) * 0.16 + gust * 0.2 + into * 0.2;
  p.col = vec4(a, hold, alpha, rnd(key, 15.0));
  p.data = vec4(rnd(key, 12.0), rnd(key, 13.0), kind, 0.0);
  return p;
}`;

const TONGUE_LOOK = /* glsl */ `
uniform sampler2D uTongues;
uniform float uTime;
${SHEET_GLSL}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float a = col.x, hold = col.y, sd = col.w * 37.0, lick = step(1.5, data.z);
  vec2 q = vec2(uv.x * 0.5 + 0.5, uv.y);
  // the tip sways, the wobble running up the flame; the base stays put
  q.x += (vnoise3(vec3(q.y * 2.2 - uTime * 2.4, sd, uTime * 0.5)) - 0.5) * 0.24 * q.y * q.y;
  // it stretches up out of its base as it ignites
  q.y /= 0.6 + 0.4 * smoothstep(0.0, 0.3, a);
  if (q.y > 1.0) return vec4(0.0);
  vec3 tx = sheetCell(uTongues, vec2(q.x, 0.045 + q.y * 0.95), data.x, data.y, 4.0, 4.0);
  float lum = max(tx.r, max(tx.g, tx.b));
  float n = fbm3(vec3(q.x * 2.4 + sd, q.y * 2.2 - uTime * 2.2, sd * 0.3));
  // eaten by noise streaming up it; burning out from the base up, so the tip lifts off and thins
  float die = smoothstep(mix(0.55, 0.3, lick), 1.0, a);
  float th = 0.1 + (n - 0.5) * 0.4 + die * (1.25 - 0.55 * q.y) + (1.0 - hold) * 0.12;
  float m = smoothstep(th, th + 0.14, lum) * smoothstep(0.0, 0.08, a) * smoothstep(1.0, 0.8, abs(uv.x));
  // off the floor a flame has no base of its own: it comes out of the fire under it
  m *= mix(1.0, smoothstep(0.0, 0.38, q.y + (n - 0.5) * 0.25), min(data.z, 1.0));
  // a lick cools as it climbs: orange leaving the bed, red by the crest
  vec3 c = mix(vec3(0.16, 0.012, 0.006), tx, smoothstep(th + 0.02, th + 0.24, lum)) * mix(vec3(0.85, 0.42, 0.3), vec3(1.0), hold);
  c *= mix(vec3(1.0), vec3(1.0, 0.6, 0.42), lick * smoothstep(0.2, 0.9, a));
  float cover = m * 0.95 * col.z;
  return vec4(c * cover, cover);
}`;

// ---- the haze ----------------------------------------------------------------------------------------------------

const HAZE_VERT = /* glsl */ `
attribute vec4 aR;   // u along the chain, y above the floor (u), on, the crest's height (u)
attribute float aE;  // distance to a chain's end (u)
varying vec4 vR; varying float vE; varying float vViewZ;
void main() { vR = aR; vE = aE; vec4 mv = viewMatrix * vec4(position, 1.0); vViewZ = mv.z; gl_Position = projectionMatrix * mv; }`;
const HAZE_FRAG = /* glsl */ `
#include <packing>
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar, uTime, uHaze;
varying vec4 vR; varying float vE; varying float vViewZ;
float rh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rh(i), rh(i + vec2(1, 0)), f.x), mix(rh(i + vec2(0, 1)), rh(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float scene = -perspectiveDepthToViewZ(texture2D(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  if (-vViewZ > scene + 0.12) discard;
  float u = vR.x, y = vR.y, H = vR.w;
  // the whole pane of hot air, to Shield's crest and a little over, soft at its ends: this is the wall's height
  float env = vR.z * smoothstep(0.0, 0.5, y) * (1.0 - smoothstep(H + 0.2, H + 1.2, y)) * smoothstep(-0.2, 0.5, vE);
  float n1 = rn(vec2(u * 2.1, y * 1.5 - uTime * 4.2)) - 0.5, n2 = rn(vec2(u * 4.3 + 9.0, y * 3.1 - uTime * 6.5)) - 0.5;
  gl_FragColor = vec4(vec2(n1 * 1.3 + n2 * 0.7, n2 * 0.9 - n1 * 0.4) * 6.0 * env * uHaze, 0.001 + env, 1.0);
}`;

// Refills a geometry's attribute in place: a new attribute each frame would leave its GPU buffer behind every frame.
// It grows (freeing the old buffers) only when the fields outgrow it; the draw range says how much is live.
const set = (geo: THREE.BufferGeometry, name: string, a: number[], k: number) => {
  let at = geo.getAttribute(name) as THREE.BufferAttribute | undefined;
  if (!at || at.array.length < a.length) {
    if (at) geo.dispose();
    at = new THREE.BufferAttribute(new Float32Array(Math.max(a.length * 2, 1024 * k)), k);
    at.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, at);
  }
  (at.array as Float32Array).set(a);
  at.needsUpdate = true;
  if (name === 'position') geo.setDrawRange(0, a.length / 3);
};

/** What the coat hands over: its segment uniforms (shared objects), the GLSL that reads them, the crest's height. */
export interface CurtainFeed { uniforms: Record<string, THREE.IUniform>; glsl: string; crest: number }

export class FireCurtain {
  /** The bed and the flames: into the coat's own group. */
  readonly group = new THREE.Group();
  /** The heat haze: into the stage's distortion pass. */
  readonly haze = new THREE.Group();
  readonly tongues: ParticleBatch;
  private sheetGeo = new THREE.BufferGeometry();
  private hazeGeo = new THREE.BufferGeometry();
  private sheets: THREE.Mesh;
  private hazeMesh: THREE.Mesh;

  constructor(private feed: CurtainFeed) {
    const U = feed.uniforms;
    const m = premulMaterial(new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uNH: U.uNH, uHA: U.uHA, uHB: U.uHB, uFlow: { value: FIRE_TEX.flow }, uSpeed: K.speed, uBed: K.bed },
      vertexShader: SHEET_VERT, fragmentShader: SHEET_FRAG, side: THREE.DoubleSide,
    }));
    this.sheets = new THREE.Mesh(this.sheetGeo, m);
    this.sheets.name = 'coat.fire.sheets'; this.sheets.frustumCulled = false; this.sheets.renderOrder = 4;
    this.tongues = new ParticleBatch({ motion: tongueMotion(feed.glsl), look: TONGUE_LOOK, cap: N_TONGUE, order: 5, soft: 0.2, upright: true, uniforms: { ...U, uCount: { value: 0 }, uFlames: K.flames, uTongues: { value: TONGUES_TEX.tex } } });
    this.tongues.mesh.name = 'coat.fire.tongues';
    this.group.add(this.sheets, this.tongues.mesh);
    const hm = new THREE.ShaderMaterial({
      uniforms: { ...FX_U, uTime: U.uTime, uHaze: K.haze }, vertexShader: HAZE_VERT, fragmentShader: HAZE_FRAG,
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    });
    this.hazeMesh = new THREE.Mesh(this.hazeGeo, hm);
    this.hazeMesh.name = 'coat.fire.haze'; this.hazeMesh.frustumCulled = false;
    this.haze.add(this.hazeMesh); this.hazeMesh.visible = this.sheets.visible = false;
    for (const g of [this.sheetGeo, this.hazeGeo]) set(g, 'position', [], 3);   // (three's program depends on whether there are positions)
  }

  /** Rebuilt each frame from the segments wearing the coat (`on` false: nothing drawn; `fire` false: the haze alone). */
  update(list: CoatSeg[], heightAt: HeightAt, on: boolean, fire: boolean, grade: (k: number) => number, catchOf: (age: number) => number): void {
    const P: number[] = [], R: number[] = [], S: number[] = [], T: number[] = [];
    const HP: number[] = [], HR: number[] = [], HE: number[] = [], PK: number[] = [];
    if (on) {
      // a joint's normal is the mean of its two segments', so the offset sheets meet there
      const near = (ax: number, ay: number, bx: number, by: number) => Math.abs(ax - bx) + Math.abs(ay - by) < 0.05;
      const jointN = (s: CoatSeg, x: number, y: number): [number, number, boolean] => {
        const o = list.find((c) => c !== s && c.key === s.key && (near(c.ax, c.ay, x, y) || near(c.bx, c.by, x, y)));
        if (!o) return [s.nx, s.ny, true];
        const sg = o.nx * s.nx + o.ny * s.ny < 0 ? -1 : 1, nx = s.nx + o.nx * sg, ny = s.ny + o.ny * sg, l = Math.hypot(nx, ny) || 1;
        return [nx / l, ny / l, false];
      };
      const thick = K.thick.value;
      for (const s of list) {
        const g = grade(s.k), H = this.feed.crest * Math.min(s.rise, 1.1);
        const live = s.broke >= 0 ? Math.max(0, 1 - s.broke / 0.14) : s.live;
        if (live <= 0.01 || H <= 0.1) continue;
        const front = -0.6 + (H * 1.4 + 2.2) * catchOf(s.age);
        const [nax, nay, endA] = jointN(s, s.ax, s.ay), [nbx, nby, endB] = jointN(s, s.bx, s.by);
        const n = Math.max(1, Math.ceil(s.len / 0.3)), dx = s.bx - s.ax, dy = s.by - s.ay, top = H * 1.5 + 0.6;
        const at = (f: number, layer: number): [number, number, number] => {
          const nx = nax + (nbx - nax) * f, ny = nay + (nby - nay) * f;
          const x = s.ax + dx * f + nx * layer * thick, y = s.ay + dy * f + ny * layer * thick;
          return [x, heightAt(s.ax + dx * f, s.ay + dy * f), y];
        };
        const edge = (f: number) => Math.min(endA ? f * s.len : 99, endB ? (1 - f) * s.len : 99);
        const quad = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
        // back to front: each outer sheet twice, once to draw if it is the far row and once if it is the near one
        if (fire) for (const [pick, layer] of [[1, -1], [1, 1], [0, 0], [2, -1], [2, 1]]) for (let i = 0; i < n; i++) {
          for (const [c, v] of quad) {
            const f = (i + c) / n, [x, gr, z] = at(f, layer), h = v ? top : 0;
            P.push(x, gr + h, z);
            R.push(s.u0 + f * s.len + s.seed * 10, h, g, live);
            S.push(s.hold, s.seed * 7, layer, H);
            T.push(front, edge(f), s.nx, s.ny);
            PK.push(pick);
          }
        }
        // the haze: one sheet on the wall's line, from the floor to a little over the crest
        if (s.broke < 0) for (let i = 0; i < n; i++) {
          for (const [c, v] of quad) {
            const f = (i + c) / n, [x, gr, z] = at(f, 0), h = v ? H + 1.4 : 0;
            HP.push(x, gr + h, z); HR.push(s.u0 + f * s.len, h, live * catchOf(s.age) * (0.5 + 0.5 * s.hold), H); HE.push(edge(f));
          }
        }
      }
    }
    set(this.sheetGeo, 'position', P, 3); set(this.sheetGeo, 'aR', R, 4); set(this.sheetGeo, 'aS', S, 4); set(this.sheetGeo, 'aT', T, 4); set(this.sheetGeo, 'aPick', PK, 1);
    this.sheets.visible = P.length > 0;
    set(this.hazeGeo, 'position', HP, 3); set(this.hazeGeo, 'aR', HR, 4); set(this.hazeGeo, 'aE', HE, 1);
    this.hazeMesh.visible = HP.length > 0 && K.haze.value > 0;
    const standing = on && fire && list.length > 0;
    this.tongues.u.uCount.value = standing ? Math.min(N_TONGUE, Math.ceil(list.reduce((a, s) => a + s.len, 0) * TONGUES_PER_U * Math.max(K.flames.value, 0.8))) : 0;
    this.tongues.count = standing ? N_TONGUE : 0;
  }

  dispose(): void { this.sheetGeo.dispose(); this.hazeGeo.dispose(); (this.sheets.material as THREE.Material).dispose(); (this.hazeMesh.material as THREE.Material).dispose(); this.tongues.dispose(); }
}
