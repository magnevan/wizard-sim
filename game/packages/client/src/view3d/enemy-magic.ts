/**
 * Magic that goblins hold, drawn (sim enemy-magic.ts): a shaman's flat pane of clear green glass, and a portal: the air torn
 * open like cloth, with the warband's camp, a painted picture, to see through it. The goblin himself is drawn with the others
 * (bodies.ts); here he gets his staff.
 *
 * His glass is nothing like Shield's gold (fx/force-field.ts) on purpose: nobody should take it for a friend's.
 *
 * All of it is read from the world, but for what a tick leaves behind (a pane's end, a blow on one, a goblin stepping out), kept by tick
 * so a rewind takes it back.
 */
import * as THREE from 'three';
import { AI, ARCH, EV, HEX, KIND, MAX_RIFTS, MAX_SEATS, MAX_WALLS, RIFT, T, isEnemyGlass, riftHeld, riftHeldBy, type World } from '@wizard-sim/sim';
import campUrl from '../../../../content/assets/shaman/camp.jpg?url';
import staffUrl from '../../../../content/assets/shaman/staff.glb?url';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { liveMeta, model } from '../art/model-pose';
import { modelLoader } from '../world/gltf';
import type { Bodies3D } from './bodies';
import { SHAMAN } from './bodies-track';
import type { BodyFx } from './fx/infusion';
import { TickList } from './fx/tick-list';

type Ground = (x: number, y: number) => THREE.Vector3;

/** The pane, u: how tall and how thick, and s it takes to rise, to sink again when it is let go, and its shards to be gone. */
const PANE = { high: 2.9, thick: 0.13, rises: 0.22, sinks: 0.3, falls: 1.3 } as const;
/** The portal: u it stands high and that for each u of its half width, room beside it for the cloth, and over it for each u it stands high, s it takes to close, and how open a rip is. */
const TEAR = { high: 3, more: 0.55, room: 1.3, over: 0.5, shuts: 0.42, rip: 0.07 } as const;
/**
 * A portal with nobody at it, a door left ajar: how open it hangs, and the goblins' hands that tug at it from inside. s from one
 * time to the next, to a hand's coming out, to each tug (and how long one lasts) and to its slipping back; how much a tug opens it.
 */
const AJAR = { open: 0.62, every: 5.5, out: 0.25, tugs: [0.7, 1.25, 2], tug: 0.45, gone: 2.8, gives: 0.09 } as const;
/** s a flinch lasts. */
const FLINCH = 0.4;
/** s a goblin takes to step out, and u behind the portal it starts from. */
const STEP = { s: 0.4, from: 1.1 } as const;
const SHAMANS = 8, UP = new THREE.Vector3(0, 1, 0);
const TAU = Math.PI * 2;

const HASH = /* glsl */ `
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 h22(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
`;

const PANE_VERT = /* glsl */ `
varying vec3 vAt; varying vec3 vN; varying vec3 vWorld;
uniform vec3 uSize;
void main() { vAt = position * uSize; vN = normal; vec4 p = modelMatrix * vec4(position * uSize, 1.); vWorld = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
const PANE_FRAG = /* glsl */ `
varying vec3 vAt; varying vec3 vN; varying vec3 vWorld;
uniform vec3 uSize; uniform float uT, uHp, uSeed, uLive; uniform vec4 uHit;   // the last blow: along, up, s since, how hard
${HASH}
float cellEdge(vec2 p) {
  vec2 i = floor(p), f = fract(p); float a = 8., b = 8.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), r = g + h22(i + g) - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return sqrt(b) - sqrt(a);
}
void main() {
  vec3 deep = vec3(.07, .42, .27), pale = vec3(.42, .90, .66), white = vec3(.93, 1., .96);
  vec2 q = vAt.xy, h = uSize.xy * .5; float up = vAt.y;
  // its cut edges, solid and green as thick glass is seen from the side
  if (abs(vN.z) < .5) { gl_FragColor = vec4(mix(deep, pale, .35 + .5 * smoothstep(-h.y, h.y, up)), .92 * uLive); }
  else {
    float d = min(h.x - abs(q.x), h.y - abs(q.y));
    float rim = 1. - smoothstep(0., .07, d), lip = exp(-d * 5.5);
    // broad slanting shines that slide as you walk past
    float s = q.x * .8 + q.y * .55 + uSeed + dot(cameraPosition.xz - vWorld.xz, vec2(.05, .03));
    float shine = smoothstep(.42, .5, fract(s * .33)) * (1. - smoothstep(.62, .66, fract(s * .33))) + .6 * smoothstep(.72, .74, fract(s * .33)) * (1. - smoothstep(.78, .8, fract(s * .33)));
    vec3 col = mix(deep, pale, .45 + .3 * lip); float a = .24 + .26 * lip;
    col = mix(col, white, shine * .65); a += shine * .2;
    col = mix(col, white, rim * .55); a = mix(a, .9, rim);
    float hurt = 1. - uHp, r = distance(q, uHit.xy);
    if (hurt > .02) {
      float reach = .35 + 3.4 * hurt, e = min(cellEdge(q * 1.7 + uSeed), cellEdge(q * 3.3 + uSeed) * 1.5);
      float crack = (1. - smoothstep(.0, .055, e)) * (1. - smoothstep(reach * .6, reach, r + vnoise(q * 3.) * .5));
      col = mix(col, white, crack); a = max(a, crack * .95);
    }
    float hit = exp(-uHit.z * 7.) * uHit.w, ring = exp(-abs(r - uHit.z * 5.) * 9.) * exp(-uHit.z * 5.) * uHit.w;
    col = mix(col, white, clamp(hit * exp(-r * 1.6) + ring, 0., 1.)); a = min(1., a + hit * exp(-r * 1.6) * .8 + ring * .5);
    gl_FragColor = vec4(col, a * uLive);
  }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The pane in pieces: every corner of a shard carries its middle, so it can be thrown and turned whole. */
const SHARD_VERT = /* glsl */ `
attribute vec3 aMid; attribute vec4 aSeed;
uniform vec3 uSize; uniform float uAge; uniform vec2 uFrom;
varying float vA, vShade; varying vec2 vUv;
mat3 turn(vec3 k, float a) { float c = cos(a), s = sin(a); return mat3(c) + (1. - c) * outerProduct(k, k) + s * mat3(0., k.z, -k.y, -k.z, 0., k.x, k.y, -k.x, 0.); }
void main() {
  vec3 mid = aMid * uSize, off = position * uSize; vec2 away = mid.xy - uFrom; float r = length(away), t = max(0., uAge - r * .025);
  vec3 v = vec3(away / max(r, .2) * (1.4 + 2.2 * aSeed.x) + vec2(0., 1.6 * aSeed.y), (aSeed.z - .6) * 5.);
  float foot = -uSize.y * .5 + .06;
  vec3 p = mid + v * t - vec3(0., 5.5 * t * t, 0.);
  float land = step(p.y, foot); p.y = max(p.y, foot);
  mat3 m = turn(normalize(aSeed.xyz - .5 + vec3(.01)), t * (4. + 9. * aSeed.w));
  vec3 n = m * vec3(0., 0., 1.);
  p += m * off * (1. - .35 * smoothstep(.6, 1.3, uAge));
  vShade = abs(n.y) * .6 + aSeed.y * .4; vA = 1. - smoothstep(.75, ${PANE.falls.toFixed(2)}, uAge + aSeed.x * .25); vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`;
const SHARD_FRAG = /* glsl */ `
varying float vA, vShade; varying vec2 vUv;
void main() {
  float e = min(min(vUv.x, vUv.y), 1. - vUv.x - vUv.y), rim = 1. - smoothstep(.0, .07, e);
  vec3 col = mix(vec3(.30, .66, .50), vec3(.93, 1., .96), clamp(vShade * .8 + rim, 0., 1.));
  gl_FragColor = vec4(col, vA * (.42 + .5 * rim + .25 * vShade));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** A pane of 1 x 1 (scaled in the shader) broken along an uneven grid, each cell in two. */
function shardGeometry(): THREE.BufferGeometry {
  const nx = 6, ny = 6, rnd = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
  const at = (i: number, j: number): [number, number] => [(i + (i && i < nx ? (rnd(i * 7 + j * 31) - 0.5) * 0.85 : 0)) / nx - 0.5, (j + (j && j < ny ? (rnd(i * 13 + j * 17 + 5) - 0.5) * 0.85 : 0)) / ny - 0.5];
  const P: number[] = [], M: number[] = [], S: number[] = [], U: number[] = [];
  let n = 0;
  const tri = (...c: [number, number][]) => {
    const mx = (c[0][0] + c[1][0] + c[2][0]) / 3, my = (c[0][1] + c[1][1] + c[2][1]) / 3, s = [rnd(++n), rnd(n + 0.3), rnd(n + 0.6), rnd(n + 0.9)];
    c.forEach(([x, y], k) => { P.push(x - mx, y - my, 0); M.push(mx, my, 0); S.push(...s); U.push(k === 0 ? 1 : 0, k === 1 ? 1 : 0); });
  };
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
    if ((i + j) % 2) { tri(a, b, c); tri(a, c, d); } else { tri(a, b, d); tri(b, c, d); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aMid', new THREE.Float32BufferAttribute(M, 3));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(S, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  return g;
}

const TEAR_VERT = /* glsl */ `
varying vec2 vAt; varying vec3 vRay;
void main() { vAt = position.xy; vRay = position - (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
// why: code/2026-12-24-portal-torn-cloth
/** The hole: x along the ground from its middle, y up, u. Its rim is torn cloth; inside, the camp at dusk, which shifts as you walk past. */
const TEAR_FRAG = /* glsl */ `
varying vec2 vAt; varying vec3 vRay;
uniform vec2 uHalf; uniform float uT, uOpen, uHeld, uFlash, uSeed; uniform sampler2D uCamp;
${HASH}
float fbm(vec2 p) { return .55 * vnoise(p) + .28 * vnoise(p * 2.1 + 7.) + .17 * vnoise(p * 4.3 + 3.); }
/** The goblins' camp at dusk (camp.jpg), drawn wider than the hole: opening it uncovers more, and what is far off shifts less as you walk past. */
const float CAMP_HIGH = 6.;
const vec2 NEAR_FIRE = vec2(.518, .42), FAR_FIRE = vec2(.455, .625);
vec3 camp(vec2 p) {
  vec2 v = vRay.xy / max(.4, -vRay.z), at = vec2(.518 + p.x / (CAMP_HIGH * 1.792), .10 + p.y / CAMP_HIGH);
  at.x += clamp(v.x, -1.5, 1.5) * mix(.03, .12, smoothstep(.3, .8, at.y));
  // the flames lick and what they light breathes with them; the rest is a still picture
  vec2 a = (at - NEAR_FIRE) * vec2(1.792, 1.), b = (at - FAR_FIRE) * vec2(1.792, 1.);
  float lick = max(1. - smoothstep(.03, .09, length(a * vec2(1.3, .8))), 1. - smoothstep(.03, .08, length(b * vec2(1.3, .8))));
  at.x += (vnoise(vec2(at.x * 40., at.y * 26. - uT * 4.5)) - .5) * .014 * lick;
  float beat = .55 * vnoise(vec2(uT * 5., 1.)) + .45 * vnoise(vec2(uT * 11., 7.)) - .5, lit = exp(-dot(a, a) * 14.) + exp(-dot(b, b) * 22.);
  return texture2D(uCamp, clamp(at, .002, .998)).rgb * (1. + .5 * beat * min(1., lit));
}
/** The torn edge at angle a (radians up from the ground at the right): 1 on a smooth arch. Straight pulls between uneven snags, no two alike. */
float torn(float a, float n, float seed) {
  float x = a * n + seed * 3.1, i = floor(x), at = .3 + .4 * h21(vec2(i, seed)), f = fract(x);
  float lo = h21(vec2(i, seed + 5.)), mid = h21(vec2(i + .5, seed + 9.)), hi = h21(vec2(i + 1., seed + 5.));
  return f < at ? mix(lo * .45, .45 + .55 * mid, f / at) : mix(.45 + .55 * mid, hi * .45, (f - at) / (1. - at));
}
/** Creases: long, uneven, drawn from where the cloth is pulled; along runs down them. 0 in the hollow to 1 on the crest. */
float crease(float across, float along) {
  float n = vnoise(vec2(across + .5 * vnoise(vec2(along * 1.3, across * .3)), along * .55 + uSeed)), m = vnoise(vec2(across * 2.7 + 9., along * .8));
  return clamp((1. - abs(2. * n - 1.)) * .75 + .4 * m - .1, 0., 1.);
}
void main() {
  float k = clamp(uOpen, 0., 1.);
  vec2 half1 = vec2(max(.05, uHalf.x * k), uHalf.y * mix(.62, 1., smoothstep(0., .7, k)));
  // a torn arch: up off the floor, then over. The cloth lies between its outer edge (d = 0) and the hole's (d = -wide)
  vec2 q = vec2(vAt.x / half1.x, vAt.y / half1.y);
  float a = atan(q.y * 1.15, q.x + .0001), r = pow(pow(abs(q.x), 2.3) + pow(max(q.y, 0.), 2.3), 1. / 2.3), u1 = mix(min(half1.x, half1.y), 1.7, .5);
  // (a slit's edge has no room for many snags)
  float b = 1.5708 + (a - 1.5708) * mix(.45, 1., smoothstep(.3, 2.2, half1.x));
  float stir = mix(.5, 1., uHeld), sway = (vnoise(vec2(a * 3., uT * 1.1)) - .5) * .05 * stir, low = smoothstep(.0, .5, q.y);
  // whoever holds it pulls at the middle of its sides: it is drawn in there, and the creases gather
  vec2 pull = vec2(abs(vAt.x) - half1.x * .98, vAt.y - half1.y * .46); float near = exp(-dot(pull, pull) * 2.2) * uHeld;
  float out1 = 1.02 + .32 * torn(b, 2.15, uSeed) + .035 * torn(b, 8., uSeed + 2.) + sway, d = (r - out1) * u1;
  // its foot is torn too, just clear of the floor
  float foot = .03 + .17 * torn(vAt.x * .16 + 2., 9., uSeed + 4.) + .04 * vnoise(vec2(vAt.x * 9., uSeed)); d = max(d, foot - vAt.y);
  float wide = (.24 + .48 * torn(b + .13, 1.7, uSeed + 11.) + .10 * vnoise(vec2(a * 9., 4.)) + .035 * vnoise(vec2(a * 31., uSeed))) * mix(.75, 1., low) * (1. - .45 * near) + sway;
  // tatters off the inner edge
  wide += .17 * torn(b + .4, 7., uSeed + 7.) * low;
  float up = smoothstep(.1, .9, vAt.y); wide = mix(.10 + .12 * torn(vAt.x * .2, 9., uSeed + 6.), wide, up);
  float hole = -d - wide, cloth = smoothstep(.015, -.015, d) * smoothstep(.015, -.015, hole), inside = smoothstep(.015, -.015, d) * smoothstep(.0, .2, k);
  // creases run from the snags at the edge into the hole, and round a holder's fist out of it
  float f = mix(mix(crease(vAt.x * 2.2, vAt.y * 2.), crease(a * 6.5 + d * .9, d * 2.), up), crease(atan(pull.y, -pull.x + .2) * 3.2, length(pull)), clamp(near * 1.6, 0., .9));
  vec3 silk = mix(vec3(.018, .008, .055), vec3(.15, .07, .31), f) + vec3(.26, .17, .40) * pow(f, 4.);
  silk *= mix(.65, 1.15, clamp(.5 + .5 * q.y, 0., 1.));
  float edge = exp(-abs(d) * 30.), lip = exp(-abs(hole) * 34.), live = .75 + .25 * vnoise(vec2(a * 6., uT * 2.));
  vec3 light = vec3(.62, .22, 1.5), col = inside > 0. ? camp(vAt) : vec3(0.);
  // nobody holding it: the camp is still there, dim and far
  vec3 murk = mix(vec3(.035, .015, .075), vec3(.17, .07, .32), fbm(vAt * .9 + vec2(uT * .12, -uT * .2)));
  col = mix(mix(murk, col * .8, .72), col, uHeld);
  col *= mix(.45, 1., smoothstep(0., .5, hole));                                                  // the cloth's own shade on what lies behind it
  col = mix(col, silk, cloth);
  col += light * (edge * 1.3 + lip * .5) * live * mix(.45, 1., uHeld);
  float halo = d > 0. ? exp(-d * 9.) * .55 * live * mix(.5, 1., uHeld) * smoothstep(0., .14, vAt.y) : 0.; col = mix(col, light * .8, step(0., d) * (1. - edge));
  float al = max(inside, max(halo, edge));
  col = mix(col, vec3(.34, .05, .95) + vec3(.6, .4, .5) * lip, uFlash * (d < 0. ? .9 : .3));
  // never a hard end where its sheet stops
  al *= smoothstep(0., .25, uHalf.x + ${TEAR.room.toFixed(2)} - abs(vAt.x)) * smoothstep(0., .25, uHalf.y * ${(1 + TEAR.over).toFixed(2)} - vAt.y);
  al *= smoothstep(-.02, .05, vAt.y);
  if (al < .004) discard;
  gl_FragColor = vec4(col, al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/** What the rim throws on the floor, and the strand from a holder's staff to it. */
const GLOW_FRAG = /* glsl */ `
varying vec2 vUv; uniform float uK;
void main() { float r = length((vUv - .5) * 2.); gl_FragColor = vec4(vec3(.42, .13, .95), uK * pow(max(0., 1. - r), 1.8)); 
  #include <colorspace_fragment>
}`;
const STRAND_FRAG = /* glsl */ `
varying vec2 vUv; uniform float uK, uT;
${HASH}
void main() {
  float y = (vUv.y - .5) * 2., w = .55 * (vnoise(vec2(vUv.x * 4. - uT * 3., 1.)) - .5) * sin(vUv.x * 3.1416), w2 = .8 * (vnoise(vec2(vUv.x * 5. - uT * 4.1, 9.)) - .5) * sin(vUv.x * 3.1416);
  float a = exp(-abs(y - w) * 9.) + .6 * exp(-abs(y - w2) * 13.);
  gl_FragColor = vec4(mix(vec3(.48, .12, 1.1), vec3(1.2, .85, 1.4), clamp(a - .55, 0., 1.)), clamp(a, 0., 1.) * uK);
  #include <colorspace_fragment>
}`;
const UV_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';

const shader = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, more: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...more });

interface Blow { tick: number; owner: number; x: number; y: number; hard: number }
interface End { tick: number; x1: number; y1: number; x2: number; y2: number; broke: boolean; fromX: number; fromY: number }

class Pane {
  readonly group = new THREE.Group();
  private readonly size = new THREE.Vector3(HEX.wide, PANE.high, PANE.thick);
  private readonly u = { uSize: { value: this.size }, uT: { value: 0 }, uHp: { value: 1 }, uSeed: { value: 0 }, uLive: { value: 1 }, uHit: { value: new THREE.Vector4(0, 0, 9, 0) } };
  private readonly s = { uSize: { value: this.size }, uAge: { value: 0 }, uFrom: { value: new THREE.Vector2() } };
  private readonly glass: THREE.Mesh;
  private readonly shards: THREE.Mesh;
  constructor(box: THREE.BufferGeometry, bits: THREE.BufferGeometry) {
    this.glass = new THREE.Mesh(box, shader(PANE_VERT, PANE_FRAG, this.u, { side: THREE.FrontSide }));
    this.shards = new THREE.Mesh(bits, shader(SHARD_VERT, SHARD_FRAG, this.s));
    for (const m of [this.glass, this.shards]) { m.frustumCulled = false; m.renderOrder = 3; this.group.add(m); }
  }
  /** Stands between two sim points, `up` of its height out of the ground. */
  private stand(x1: number, y1: number, x2: number, y2: number, up: number, ground: Ground): void {
    const a = ground(x1, y1).clone(), b = ground(x2, y2).clone();
    this.group.visible = true;
    this.size.set(Math.max(0.1, Math.hypot(b.x - a.x, b.z - a.z)), PANE.high * Math.max(0.01, up), PANE.thick);
    this.group.position.set((a.x + b.x) / 2, Math.min(a.y, b.y) + this.size.y / 2, (a.z + b.z) / 2);
    this.group.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
  }
  whole(w: World, k: number, t: number, hit: Blow | undefined, ground: Ground): void {
    const wl = w.walls, age = t - wl.born[k] / 60, q = Math.min(1, age / PANE.rises);
    this.stand(wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k], q * (2 - q), ground);
    this.glass.visible = true; this.shards.visible = false;
    this.u.uT.value = t; this.u.uHp.value = wl.hp[k] / wl.maxHp[k]; this.u.uSeed.value = (wl.owner[k] * 1.7) % 5; this.u.uLive.value = 1;
    if (hit) this.u.uHit.value.set(along(wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k], hit.x, hit.y), 1.35 - this.size.y / 2, t - hit.tick / 60, hit.hard); else this.u.uHit.value.set(0, 0, 9, 0);
  }
  ended(e: End, t: number, ground: Ground): void {
    const age = t - e.tick / 60;
    if (e.broke) {
      this.stand(e.x1, e.y1, e.x2, e.y2, 1, ground);
      this.glass.visible = false; this.shards.visible = true;
      this.s.uAge.value = age; this.s.uFrom.value.set(along(e.x1, e.y1, e.x2, e.y2, e.fromX, e.fromY), 1.35 - this.size.y / 2);
      return;
    }
    this.stand(e.x1, e.y1, e.x2, e.y2, 1 - age / PANE.sinks, ground);
    this.glass.visible = true; this.shards.visible = false;
    this.u.uLive.value = 1 - age / PANE.sinks; this.u.uHit.value.set(0, 0, 9, 0);
  }
}
/** Where along the pane from (x1, y1) to (x2, y2) a sim point is, u from its middle. */
const along = (x1: number, y1: number, x2: number, y2: number, x: number, y: number): number => {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
  return Math.max(-L / 2, Math.min(L / 2, ((x - (x1 + x2) / 2) * dx + (y - (y1 + y2) / 2) * dy) / L));
};

let campTexture: THREE.Texture | undefined;
/** The camp's picture, one for all portals; dark until it is here. */
function campPicture(): THREE.Texture {
  if (campTexture) return campTexture;
  const t = campTexture = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace;
  const get = (): void => { new THREE.ImageLoader().load(campUrl, (img) => { t.image = img; t.needsUpdate = true; }, undefined, () => { console.warn('no camp behind the portals yet'); setTimeout(get, 5000); }); };
  get(); return t;
}

/** A goblin's hand and arm out of the hole on their left, its fingers hooked over the torn edge on to the cloth on their right: knuckles out, with pale claws. x runs across the edge, y up, z to whoever looks. */
function handGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], skin = new THREE.Color(0x70892f), deep = new THREE.Color(0x120a20), claw = new THREE.Color(0xe6d9a8);
  const add = (g: THREE.BufferGeometry, tint: (i: number) => THREE.Color): void => {
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, (_, i) => tint(i).toArray()).flat(), 3)); g.deleteAttribute('uv'); parts.push(g);
  };
  /** A limb through `at`, `r` thick at each of them, rounded off at its end. */
  const limb = (at: [number, number, number][], r: number[], from: THREE.Color, to: THREE.Color): void => {
    const curve = new THREE.CatmullRomCurve3(at.map((p) => new THREE.Vector3(...p))), N = 12, M = 8, g = new THREE.TubeGeometry(curve, N, 1, M), p = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
    const thick = (k: number): number => { const f = k * (r.length - 1), i = Math.min(r.length - 2, Math.floor(f)); return r[i] + (r[i + 1] - r[i]) * (f - i); };
    for (let i = 0; i < p.count; i++) { const k = Math.floor(i / (M + 1)) / N; curve.getPointAt(k, c); v.fromBufferAttribute(p, i).sub(c).multiplyScalar(thick(k)).add(c); p.setXYZ(i, v.x, v.y, v.z); }
    add(g, (i) => from.clone().lerp(to, Math.floor(i / (M + 1)) / N));
    const end = at[at.length - 1]; add(new THREE.SphereGeometry(r[r.length - 1], M, 6).translate(...end), () => to);
  };
  const back = new THREE.SphereGeometry(1, 14, 10); back.scale(0.21, 0.2, 0.1).rotateZ(0.25).translate(-0.17, -0.02, 0.13); add(back, () => skin);
  limb([[-0.66, -0.72, -0.3], [-0.5, -0.36, -0.05], [-0.26, -0.07, 0.1]], [0.09, 0.11, 0.13], deep, skin);
  // (first finger to little one, and the thumb under the edge)
  for (const [y, far, lift, thin] of [[0.13, 0.3, 0.1, 1], [0.045, 0.37, 0.03, 1.05], [-0.045, 0.34, -0.05, 1], [-0.125, 0.24, -0.11, 0.85]]) {
    limb([[-0.12, y * 0.9, 0.15], [0.05, y + lift * 0.3, 0.25], [far - 0.07, y + lift * 0.9, 0.17], [far, y + lift * 1.1, 0.07]], [0.062 * thin, 0.06 * thin, 0.05 * thin, 0.04 * thin], skin, skin);
    limb([[far - 0.01, y + lift * 1.1, 0.085], [far + 0.05, y + lift * 1.2, 0.05], [far + 0.1, y + lift * 1.35, 0.03]], [0.034 * thin, 0.026 * thin, 0.006], claw, claw);
  }
  limb([[-0.22, 0.1, 0.14], [-0.12, 0.26, 0.15], [-0.01, 0.33, 0.08]], [0.065, 0.055, 0.042], skin, skin);
  return mergeGeometries(parts)!;
}
/** One of each for every portal's hand. */
const HAND = handGeometry(), HAND_SKIN = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
const swell = (k: number): number => { const e = Math.max(0, Math.min(1, k)); return e * e * (3 - 2 * e); };
/** The hand at portal k with nobody at it, t s by the clock: which edge it is at (-1, 1), how far out it is and how hard it tugs, 0..1. */
export function tugging(k: number, t: number): { side: number; out: number; tug: number } {
  const at = t + k * 2.3, n = Math.floor(at / AJAR.every), s = at - n * AJAR.every;
  return { side: (n + k) % 2 ? 1 : -1, out: swell(s / AJAR.out) * (1 - swell((s - AJAR.gone) / AJAR.out)), tug: Math.max(0, ...AJAR.tugs.map((q) => (s > q && s < q + AJAR.tug ? Math.sin(Math.PI * (s - q) / AJAR.tug) : 0))) };
}

class Tear {
  readonly group = new THREE.Group();
  private readonly u = { uHalf: { value: new THREE.Vector2(1, 1) }, uT: { value: 0 }, uOpen: { value: 0 }, uHeld: { value: 0 }, uFlash: { value: 0 }, uSeed: { value: 0 }, uCamp: { value: campPicture() } };
  private readonly glow = { uK: { value: 0 } };
  private readonly strand = [0, 1].map(() => ({ uK: { value: 0 }, uT: { value: 0 } }));
  private readonly hole = new THREE.Mesh(new THREE.BufferGeometry(), shader(TEAR_VERT, TEAR_FRAG, this.u));
  private readonly floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shader(UV_VERT, GLOW_FRAG, this.glow, { blending: THREE.AdditiveBlending }));
  readonly strands = this.strand.map((u) => new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0), shader(UV_VERT, STRAND_FRAG, u, { blending: THREE.AdditiveBlending })));
  private readonly hand = new THREE.Mesh(HAND, HAND_SKIN);
  private made = -1;
  /** How far its holders' hold shows, eased by the frame. */
  private held = 0;
  constructor() {
    this.hole.renderOrder = 1; this.floor.renderOrder = 0;
    for (const m of [this.hole, this.floor, ...this.strands]) m.frustumCulled = false;
    for (const s of this.strands) s.renderOrder = 2;
    this.hand.renderOrder = 2;
    this.group.add(this.hole, this.floor, this.hand);
  }
  sync(w: World, k: number, t: number, dt: number, tips: ReadonlyMap<number, THREE.Vector3>, cam: THREE.Vector3, ground: Ground): boolean {
    const m = w.magic!, st = m.st[k], half = m.half[k], high = TEAR.high + TEAR.more * half, s = (m.t[k] + (t * 60 - w.clock[0])) / 60;
    for (const r of this.strands) r.visible = false;
    if (!st || (st === RIFT.shut && s > TEAR.shuts)) return (this.group.visible = false);
    const fresh = this.made < 0 || !this.group.visible;
    if (this.made !== half) { this.made = half; this.hole.geometry.dispose(); this.hole.geometry = new THREE.PlaneGeometry(2 * (half + TEAR.room), high * (1 + TEAR.over)).translate(0, (high * (1 + TEAR.over)) / 2, 0); }
    const on = riftHeld(w, k) ? 1 : 0, q = Math.min(1, s / HEX.haul), hauled = TEAR.rip + (1 - TEAR.rip) * (q * q * (3 - 2 * q)) * (1 - 0.06 * Math.sin(q * 26) * (1 - q));
    this.held = fresh ? on : this.held + (on - this.held) * (1 - Math.exp(-dt * 5));
    const shut = st === RIFT.shut ? s / TEAR.shuts : 0, bitten = st === RIFT.shut ? 0 : flinch(w, k, t * 60);
    const pull = tugging(k, t);
    this.u.uHalf.value.set(half, high); this.u.uT.value = t; this.u.uSeed.value = k * 1.37 + 0.4;
    this.u.uOpen.value = st === RIFT.rip ? TEAR.rip : st === RIFT.hauling ? hauled : st === RIFT.shut ? (1 - shut) ** 2 : (AJAR.open + (1 - AJAR.open) * this.held + AJAR.gives * pull.out * pull.tug * (1 - this.held)) * (1 - 0.4 * bitten);
    this.u.uHeld.value = st === RIFT.shut ? 1 : this.held; this.u.uFlash.value = st === RIFT.shut ? 1 - shut * shut : 0.75 * bitten;
    this.group.visible = true;
    this.group.position.copy(ground(m.x[k], m.y[k]));
    this.group.rotation.y = Math.PI / 2 - m.face[k] * TAU;
    this.floor.position.set(0, 0.05, 0.7); this.floor.scale.set(half * 2 + 4, 1, 5.2);
    this.glow.uK.value = (0.22 + 0.4 * this.u.uHeld.value) * Math.min(1, this.u.uOpen.value + 0.25) + this.u.uFlash.value * 0.6;
    const grips = st === RIFT.open ? pull.out * (1 - this.held) : 0;
    this.hand.visible = grips > 0.02;
    if (this.hand.visible) { this.hand.position.set(pull.side * (half * this.u.uOpen.value * 0.98 - 0.62 - 0.4 * (1 - grips)), high * 0.36, 0.04); this.hand.scale.set(pull.side * grips, grips, grips); }
    this.group.updateMatrixWorld();
    if (st !== RIFT.shut && on) for (let side = 0; side < 2; side++) {
      const tip = tips.get(m.by[k * 2 + side]);
      if (!tip) continue;
      const to = new THREE.Vector3((side ? -1 : 1) * half * this.u.uOpen.value * 0.96, high * 0.5, 0);
      // side 1 is to the right of whoever comes out of it, so to the left of whoever looks at it
      const end = this.group.localToWorld(to), run = end.clone().sub(tip), mesh = this.strands[side], x = run.clone().normalize(), z = cam.clone().sub(tip).cross(x).cross(x).negate().normalize();
      mesh.visible = true; mesh.position.copy(tip);
      mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z)); mesh.scale.set(run.length(), 0.7, 1);
      this.strand[side].uK.value = 0.9; this.strand[side].uT.value = t + side;
    }
    return true;
  }
}

/** The staff (tools/sprites-3d/shaman_staff.py): y runs up it from the grip to the crook. Fetched once and tried again until it comes. */
let staffModel: Promise<THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>> | null = null;
function loadStaff(use: (m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>) => void): void {
  const get = (): NonNullable<typeof staffModel> => modelLoader().loadAsync(staffUrl).then(({ scene }) => scene.getObjectByName('staff') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>)
    .catch((e) => { console.warn('the shamans have no staffs yet', e); return new Promise((r) => setTimeout(r, 5000)).then(get); });
  void (staffModel ??= get()).then(use);
}
/** s his clip for holding a portal open runs before it starts over. */
const HAUL_S = liveMeta(SHAMAN.model)?.clips.haul?.duration ?? 1;
/** u from the grip to the middle of the crook. */
const CROOK = 1.18;

/** How hard portal k still flinches from Arcane that couldn't shut it yet, 1 as it bites to 0; t in ticks. */
export const flinch = (w: World, k: number, t = w.clock[0]): number => Math.max(0, 1 - Math.max(0, t - w.magic!.bit[k]) / T(FLINCH)) ** 2;

/** How he holds himself: a little bent, the staff up in one hand, the other out to the portal he holds; and a goblin stepping out of one starts from behind it. */
export function shamanBodyFx(w: World, i: number): BodyFx | null {
  if (!w.magic || i < MAX_SEATS || w.bodies.kind[i] !== KIND.enemy || w.bodies.arch[i] !== ARCH.shaman) return null;
  const b = w.bodies, base: BodyFx = { lift: 0, lean: 0, away: [1, 0], flash: 0, props: [] };
  if (b.down[i] || b.frozen[i]) return base;
  if (b.stun[i]) return { ...base, stoop: 0.75, reach: [0.2, 0.5, -0.1] };
  const rift = riftHeldBy(w, i), holds = rift >= 0, sway = 0.07 * Math.sin(w.clock[0] / 11 + i), up = b.ai[i] === AI.windup ? Math.min(1, b.aiT[i] / T(0.6)) * 0.55 : 0;
  // holding a portal he hauls: braced and leaning back (his model's own clip), with an arm out to it
  const hurt = holds ? flinch(w, rift) : 0;
  if (hurt > 0.05) return { ...base, move: 'haul', t: (w.clock[0] / 60 + i * 0.9) % HAUL_S, reach: [0.95, 0.6, 0.75], stoop: 0.85 * hurt, flash: 0.7 * hurt };
  if (holds) return { ...base, move: 'haul', t: (w.clock[0] / 60 + i * 0.9) % HAUL_S, reach: [0.95, 0.6, 0.75 + sway] };
  return { ...base, stoop: 0.18, reach: [0.25, 1, 0.45 + sway + up] };
}

const JOINTS = ['RightForeArm', 'RightHand'];
const AT = JOINTS.map(() => new THREE.Vector3()); // scratch, one a joint
const found = new WeakMap<THREE.Object3D, THREE.Object3D[] | null>();
/** The joints a shaman's staff hangs on, looked up once for each drawn body; null for a body without them. */
function jointsOf(root: THREE.Object3D): THREE.Object3D[] | null {
  let its = found.get(root);
  if (its === undefined) {
    const all = JOINTS.map((n) => root.getObjectByName(n));
    found.set(root, its = all.every((j) => j) ? all as THREE.Object3D[] : null);
  }
  return its;
}

export class EnemyMagicView {
  private readonly root = new THREE.Group();
  private readonly panes: Pane[] = [];
  private readonly tears: Tear[] = [];
  private readonly staffs: THREE.InstancedMesh;
  private readonly box = new THREE.BoxGeometry(1, 1, 1);
  private readonly bits = shardGeometry();
  private readonly blows = new TickList<Blow>((r) => r, () => 20);
  private readonly ends = new TickList<End>((r) => r, (r) => (r.broke ? PANE.falls : PANE.sinks));
  private readonly outs = new TickList<{ tick: number; who: number; dx: number; dy: number }>((r) => r, () => STEP.s);
  /** Every pane as the last step left it, to know where one that went had stood. */
  private stood = new Map<number, { born: number; x1: number; y1: number; x2: number; y2: number }>();
  private spare: typeof this.stood = new Map();
  private last = 0;

  constructor(private parent: THREE.Object3D) {
    model(SHAMAN.model); // on its way before the first of them comes
    this.staffs = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial(), SHAMANS);
    this.staffs.castShadow = this.staffs.receiveShadow = true; this.staffs.frustumCulled = false; this.staffs.count = 0;
    loadStaff((m) => { this.staffs.geometry = m.geometry; this.staffs.material = m.material; this.root.add(this.staffs); });
    for (let k = 0; k < MAX_RIFTS; k++) { const t = new Tear(); this.tears.push(t); this.root.add(t.group, ...t.strands); }
    parent.add(this.root);
  }

  hide(): void { this.root.removeFromParent(); }

  /** After each step, a replayed one too. */
  afterStep(w: World): void {
    if (!w.magic) return;
    const tick = w.clock[0], wl = w.walls;
    this.blows.rewind(tick - 1); this.ends.rewind(tick - 1); this.outs.rewind(tick - 1); // (a tick stepped again replaces what was kept of it)
    for (const e of w.events) {
      if (e.ev === EV.riftOut) { const a = w.bodies.face[e.who] * TAU; this.outs.push({ tick, who: e.who, dx: -Math.cos(a), dy: -Math.sin(a) }); }
      const was = e.ev === EV.wallHit ? this.stood.get(e.who) : undefined;
      if (was) this.blows.push({ tick, owner: e.who * 1e7 + was.born, x: e.x ?? 0, y: e.y ?? 0, hard: Math.min(1, 0.35 + (e.amount ?? 0) * 0.06) });
    }
    const now = this.spare;
    now.clear();
    for (let k = 0; k < MAX_WALLS; k++) if (isEnemyGlass(w, k)) now.set(k, { born: wl.born[k], x1: wl.x1[k], y1: wl.y1[k], x2: wl.x2[k], y2: wl.y2[k] });
    for (const [k, p] of this.stood) {
      if (now.get(k)?.born === p.born) continue;
      const mx = (p.x1 + p.x2) / 2, my = (p.y1 + p.y2) / 2, gone = w.events.find((e) => e.kind === 'burst' && (e.ev === EV.wallBreak || e.ev === EV.dismiss) && Math.hypot((e.x ?? 0) - mx, (e.y ?? 0) - my) < 1e-3);
      if (!gone) continue;
      const hit = this.blowOn(k, p.born);
      this.ends.push({ tick, x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2, broke: gone.ev === EV.wallBreak, fromX: hit?.x ?? mx, fromY: hit?.y ?? my });
    }
    this.spare = this.stood; this.stood = now;
    this.blows.prune(tick); this.ends.prune(tick); this.outs.prune(tick);
  }

  rewind(w: World): void {
    const tick = w.clock[0], wl = w.walls;
    this.blows.rewind(tick); this.ends.rewind(tick); this.outs.rewind(tick);
    this.stood = new Map();
    if (w.magic) for (let k = 0; k < MAX_WALLS; k++) if (isEnemyGlass(w, k)) this.stood.set(k, { born: wl.born[k], x1: wl.x1[k], y1: wl.y1[k], x2: wl.x2[k], y2: wl.y2[k] });
  }

  private blowOn(k: number, born: number): Blow | undefined {
    const key = k * 1e7 + born, its = this.blows.items;
    for (let i = its.length - 1; i >= 0; i--) if (its[i].owner === key) return its[i];
    return undefined;
  }

  /** A goblin that has just come through is drawn from behind the portal on. */
  bodyFx(w: World, i: number, alpha: number): BodyFx | null {
    if (!w.magic) return null;
    const out = this.outs.items.find((o) => o.who === i);
    if (!out) return shamanBodyFx(w, i);
    const q = Math.max(0, 1 - (w.clock[0] + alpha - out.tick) / 60 / STEP.s) * STEP.from;
    return { lift: 0, off: [out.dx * q, out.dy * q], lean: 0, away: [1, 0], flash: 0 };
  }

  /** After the bodies are posed. `t` is the sim's clock (s). */
  sync(w: World, t: number, bodies: Bodies3D, cam: THREE.Vector3, ground: Ground): void {
    const dt = Math.min(0.1, Math.max(0, t - this.last));
    this.last = t; this.root.visible = true;
    // out of the scene while there is none of it in the world: a hidden part is still walked every frame
    if (!this.any(w, bodies)) { this.root.removeFromParent(); return; }
    if (!this.root.parent) this.parent.add(this.root);
    const tips = this.dress(w, bodies);
    this.tears.forEach((r, k) => r.sync(w, k, t, dt, tips, cam, ground));
    let n = 0;
    const next = (): Pane => { if (!this.panes[n]) { const p = new Pane(this.box, this.bits); this.panes.push(p); this.root.add(p.group); } return this.panes[n++]; };
    for (let k = 0; k < MAX_WALLS; k++) if (isEnemyGlass(w, k)) next().whole(w, k, t, this.blowOn(k, w.walls.born[k]), ground);
    for (const e of this.ends.items) if (t >= e.tick / 60) next().ended(e, t, ground);
    for (; n < this.panes.length; n++) this.panes[n].group.visible = false;
  }

  private any(w: World, bodies: Bodies3D): boolean {
    if (this.ends.items.length || w.magic!.st.some((st) => st !== RIFT.none)) return true;
    for (const _ of bodies.drawn(w, ARCH.shaman)) return true;
    for (let k = 0; k < MAX_WALLS; k++) if (isEnemyGlass(w, k)) return true;
    return false;
  }

  /** The staff in every shaman's hand, standing or fallen. Returns their crooks, by body. */
  private dress(w: World, bodies: Bodies3D): Map<number, THREE.Vector3> {
    const tips = new Map<number, THREE.Vector3>(), at = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    let n = 0;
    for (const d of bodies.drawn(w, ARCH.shaman)) {
      if (n >= SHAMANS) break;
      d.inst.root.updateWorldMatrix(true, true);
      const joints = jointsOf(d.inst.root);
      if (!joints) continue;
      const [elbow, hand] = joints.map((j, q) => j.getWorldPosition(AT[q]));
      const along = hand.clone().sub(elbow).normalize(), lean = along.clone().addScaledVector(UP, d.dead < 0 ? 2.4 : 0).normalize(), grip = hand.clone().addScaledVector(along, 0.1);
      this.staffs.setMatrixAt(n++, at.compose(grip, new THREE.Quaternion().setFromUnitVectors(UP, lean), one));
      if (d.dead < 0) tips.set(d.who, grip.addScaledVector(lean, CROOK));
    }
    this.staffs.count = n; this.staffs.instanceMatrix.needsUpdate = true;
    return tips;
  }
}
