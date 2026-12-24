/**
 * Magic that goblins hold, drawn (sim enemy-magic.ts): a shaman's flat pane of clear green glass, and a portal: a torn hole in the
 * air, its rim violet fire, with the warband's camp to see through it. The goblin himself is a raider like the others
 * (bodies.ts) with a crest of white feathers and a staff, a stand-in until he has a model of his own.
 *
 * His glass is nothing like Shield's gold (fx/force-field.ts) on purpose: nobody should take it for a friend's.
 *
 * All of it is read from the world, but for what a tick leaves behind (a pane's end, a blow on one, a goblin stepping out), kept by tick
 * so a rewind takes it back.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AI, ARCH, EV, HEX, KIND, MAX_RIFTS, MAX_SEATS, MAX_WALLS, RIFT, T, isEnemyGlass, riftHeld, riftHeldBy, type World } from '@wizard-sim/sim';
import type { Bodies3D } from './bodies';
import type { BodyFx } from './fx/infusion';
import { TickList } from './fx/tick-list';

type Ground = (x: number, y: number) => THREE.Vector3;

/** The pane, u: how tall and how thick, and s it takes to rise, to sink again when it is let go, and its shards to be gone. */
const PANE = { high: 2.9, thick: 0.13, rises: 0.22, sinks: 0.3, falls: 1.3 } as const;
/** The portal: u it stands high and that for each u of its half width, room round it for the fire, s it takes to close, and how open a rip is. */
const TEAR = { high: 3, more: 0.55, room: 0.9, shuts: 0.42, rip: 0.07 } as const;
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
/** The hole: x along the ground from its middle, y up, u. Its rim is torn and burns; inside, the camp at dusk, which shifts as you walk past. */
const TEAR_FRAG = /* glsl */ `
varying vec2 vAt; varying vec3 vRay;
uniform vec2 uHalf; uniform float uT, uOpen, uHeld, uFlash, uSeed;
${HASH}
float fbm(vec2 p) { return .55 * vnoise(p) + .28 * vnoise(p * 2.1 + 7.) + .17 * vnoise(p * 4.3 + 3.); }
float tent(vec2 p, float w, float h, out float lit) {
  float in1 = step(0., p.y) * (1. - smoothstep(-.015, .015, abs(p.x) / w + p.y / h - 1.));
  lit = p.x > 0. ? .55 : 1.; float mouth = step(abs(p.x + w * .1) / (w * .24) + p.y / (h * .62), 1.); lit *= 1. - .8 * mouth; return in1;
}
vec3 flame(vec2 p, float s, inout vec3 c) {
  p.y /= 1.35; float w = .32 * (1. - p.y / .95) * s, lick = (vnoise(vec2(p.x * 9. / s, p.y * 5. / s - uT * 3.5)) - .5) * .5 * s;
  float d = abs(p.x + lick * p.y) / max(w, .001), f = (1. - smoothstep(.5, 1., d)) * step(0., p.y) * (1. - smoothstep(.45 * s, .95 * s, p.y));
  c = mix(c, mix(vec3(1.9, .42, .03), vec3(2.3, 1.45, .35), (1. - smoothstep(.0, .6, d)) * (1. - p.y / s)), f); return c;
}
vec3 camp(vec2 p) {
  vec2 v = vRay.xy / max(.4, -vRay.z); vec2 lean = vec2(v.x, 0.);
  float tall = uHalf.y, sky = p.y / tall;
  vec2 far = p + lean * .9, mid = p + lean * .5, near = p + lean * .2;
  // the sky, and hills under it
  vec3 c = mix(vec3(.42, .20, .13), vec3(.075, .06, .12), smoothstep(.48, 1.05, sky + .12 * fbm(far * vec2(.5, 1.4))));
  float ridge = tall * (.60 + .10 * vnoise(vec2(far.x * .55 + 3., 1.)) + .04 * vnoise(vec2(far.x * 1.9, 4.)));
  c = mix(c, vec3(.10, .065, .085), smoothstep(.04, -.04, p.y - ridge));
  // trodden ground, lit round the fires
  float land = tall * .5, beat = .85 + .15 * vnoise(vec2(uT * 6., 1.));
  vec2 f1 = vec2(-.12 * uHalf.x, .33 * tall), f2 = vec2(.34 * uHalf.x, .12 * tall);
  float g1 = exp(-length((mid - f1) * vec2(.75, 1.5)) * 1.15), g2 = exp(-length((near - f2) * vec2(.7, 1.4)) * 1.);
  vec3 earth = vec3(.085, .052, .038) * (.6 + .9 * fbm(near * vec2(1.6, 3.4))) + vec3(.95, .33, .07) * (g1 * .75 + g2 * .8) * beat * (.55 + .6 * fbm(near * vec2(2.4, 5.)));
  c = mix(c, earth, smoothstep(.03, -.03, p.y - land));
  // tents, two rows of them, warm on the side of the fire
  for (int i = 0; i < 5; i++) {
    float k = float(i), row = step(2.5, k), lit; vec2 q = mix(far, mid, row) - vec2((row > .5 ? (k - 3.5) * 1.45 : (k - 1.) * .95 + .2) * uHalf.x, land * (row > .5 ? .74 : .94));
    float w = (row > .5 ? .95 : .62) * (.8 + .2 * uHalf.x), h = (row > .5 ? 1.5 : .95), in1 = tent(q, w, h, lit);
    float seam = 1. - .3 * smoothstep(.06, .0, abs(fract(q.x * 2.6 - q.y * .4) - .5));
    c = mix(c, (vec3(.13, .085, .06) + vec3(.52, .22, .08) * lit * (row > .5 ? 1. : .55) * beat * exp(-q.y * .6)) * seam * (.75 + .5 * fbm(q * 3.)), in1);
  }
  flame(mid - f1, .85, c);
  // stakes at one side, dark against it all
  float sx = near.x - .52 * uHalf.x, cell = floor(sx / .24), at = fract(sx / .24) - .5, top = tall * .34 + .2 * h21(vec2(cell, 2.)) - abs(at) * .55;
  c = mix(c, vec3(.07, .04, .03) + vec3(.35, .13, .03) * max(0., -at) * beat, step(0., sx) * step(abs(at), .4) * smoothstep(.02, -.02, near.y - top));
  flame(near - f2, 1.05, c);
  return c;
}
void main() {
  float k = clamp(uOpen, 0., 1.);
  vec2 half1 = vec2(max(.05, uHalf.x * k), uHalf.y * mix(.62, 1., smoothstep(0., .7, k)));
  // a torn arch: straight up off the floor, then over; the rim's jags hang where they are and its fire runs round them
  vec2 q = vec2(vAt.x / half1.x, vAt.y / half1.y);
  float a = atan(vAt.y, vAt.x + .0001), r = pow(pow(abs(q.x), 2.6) + pow(max(q.y, 0.), 2.6), 1. / 2.6);
  float jag = (abs(fract(a * 2.3 + uSeed) - .5) * 2. - .5) * .09 + (vnoise(vec2(a * 7., uSeed * 5.)) - .5) * .20 + (vnoise(vec2(a * 5., uT * 1.3)) - .5) * .05;
  float wide = min(half1.x, half1.y), d = (r - 1. + jag) * mix(wide, 1.6, .5);                  // u outside the torn edge
  float inside = smoothstep(.02, -.02, d) * smoothstep(.0, .2, k);
  // fire off the rim: licks that lean up and away
  float n = vnoise(vec2(a * 7. + uSeed, d * 2.2 - uT * 1.9)), n2 = vnoise(vec2(a * 15. - uT * .7, d * 4. - uT * 3.1)), reach = (.24 + .55 * n * n2 * 2.2) * mix(.55, 1., uHeld) * (1. + .5 * uFlash);
  float burn = d > 0. ? 1. - smoothstep(reach * .3, reach, d) : 1. - smoothstep(.0, .15 + .12 * n, -d);
  vec3 fire = mix(vec3(.13, .0, .52), vec3(.42, .05, 1.05), n);
  float core = exp(-abs(d) * 22.); fire += vec3(.75, .42, 1.15) * core * (.6 + .5 * uHeld);
  vec3 col = inside > 0. ? camp(vAt) : vec3(0.);
  // nobody holding it: the fires over there gutter behind a violet murk
  vec3 murk = mix(vec3(.035, .015, .075), vec3(.17, .07, .32), fbm(vAt * .9 + vec2(uT * .12, -uT * .2)));
  col = mix(mix(murk, col, .18), col, uHeld);
  col += vec3(.30, .05, .75) * exp(d * 5.5) * .35;                                                 // the rim's light on what is near it
  float al = max(inside, burn * mix(.75, 1., uHeld));
  col = mix(col, fire, burn * (d > 0. ? 1. : .9));
  col = mix(col, vec3(.34, .05, .95) + vec3(.6, .4, .5) * core, uFlash * (d < 0. ? .9 : .3)); al *= d > 0. ? mix(1., smoothstep(.75, .1, d), uFlash) : 1.;
  // never a hard end where its sheet stops
  al *= smoothstep(0., .25, uHalf.x + .9 - abs(vAt.x)) * smoothstep(0., .25, uHalf.y + .9 - vAt.y);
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

class Tear {
  readonly group = new THREE.Group();
  private readonly u = { uHalf: { value: new THREE.Vector2(1, 1) }, uT: { value: 0 }, uOpen: { value: 0 }, uHeld: { value: 0 }, uFlash: { value: 0 }, uSeed: { value: 0 } };
  private readonly glow = { uK: { value: 0 } };
  private readonly strand = [0, 1].map(() => ({ uK: { value: 0 }, uT: { value: 0 } }));
  private readonly hole = new THREE.Mesh(new THREE.BufferGeometry(), shader(TEAR_VERT, TEAR_FRAG, this.u));
  private readonly floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shader(UV_VERT, GLOW_FRAG, this.glow, { blending: THREE.AdditiveBlending }));
  readonly strands = this.strand.map((u) => new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0), shader(UV_VERT, STRAND_FRAG, u, { blending: THREE.AdditiveBlending })));
  private made = -1;
  /** How far its holders' hold shows, eased by the frame. */
  private held = 0;
  constructor() {
    this.hole.renderOrder = 1; this.floor.renderOrder = 0;
    for (const m of [this.hole, this.floor, ...this.strands]) m.frustumCulled = false;
    for (const s of this.strands) s.renderOrder = 2;
    this.group.add(this.hole, this.floor);
  }
  sync(w: World, k: number, t: number, dt: number, tips: ReadonlyMap<number, THREE.Vector3>, cam: THREE.Vector3, ground: Ground): boolean {
    const m = w.magic!, st = m.st[k], half = m.half[k], high = TEAR.high + TEAR.more * half, s = (m.t[k] + (t * 60 - w.clock[0])) / 60;
    for (const r of this.strands) r.visible = false;
    if (!st || (st === RIFT.shut && s > TEAR.shuts)) return (this.group.visible = false);
    if (this.made !== half) { this.made = half; this.hole.geometry.dispose(); this.hole.geometry = new THREE.PlaneGeometry(2 * (half + TEAR.room), high + TEAR.room).translate(0, (high + TEAR.room) / 2, 0); }
    const on = riftHeld(w, k) ? 1 : 0, q = Math.min(1, s / HEX.haul), hauled = TEAR.rip + (1 - TEAR.rip) * (q * q * (3 - 2 * q)) * (1 - 0.06 * Math.sin(q * 26) * (1 - q));
    this.held += (on - this.held) * (1 - Math.exp(-dt * 5));
    const shut = st === RIFT.shut ? s / TEAR.shuts : 0;
    this.u.uHalf.value.set(half, high); this.u.uT.value = t; this.u.uSeed.value = k * 1.37 + 0.4;
    this.u.uOpen.value = st === RIFT.rip ? TEAR.rip : st === RIFT.hauling ? hauled : st === RIFT.shut ? (1 - shut) ** 2 : 1;
    this.u.uHeld.value = st === RIFT.shut ? 1 : this.held; this.u.uFlash.value = st === RIFT.shut ? 1 - shut * shut : 0;
    this.group.visible = true;
    this.group.position.copy(ground(m.x[k], m.y[k]));
    this.group.rotation.y = Math.PI / 2 - m.face[k] * TAU;
    this.floor.position.set(0, 0.05, 0.7); this.floor.scale.set(half * 2 + 4, 1, 5.2);
    this.glow.uK.value = (0.22 + 0.4 * this.u.uHeld.value) * Math.min(1, this.u.uOpen.value + 0.25) + this.u.uFlash.value * 0.6;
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

/** The crest: a fan of white feathers standing over the brow, u from the crown. */
function crest(): THREE.BufferGeometry {
  const feathers: THREE.BufferGeometry[] = [];
  for (let row = 0; row < 2; row++) for (let i = 0; i < 9 - row * 2; i++) {
    const n = 9 - row * 2, a = ((i / (n - 1)) * 2 - 1) * 1.25, long = (0.95 - row * 0.25) * (1 - 0.18 * Math.abs(a));
    const g = new THREE.ConeGeometry(0.13, long, 4, 1).scale(1, 1, 0.3).translate(0, long / 2 + 0.06, 0).rotateZ(-a).translate(0, 0, row * 0.1 - 0.04);
    const c = new Float32Array(g.attributes.position.count * 3);
    for (let v = 0; v < g.attributes.position.count; v++) { const up = Math.min(1, Math.hypot(g.attributes.position.getX(v), g.attributes.position.getY(v)) / 0.9), k = 0.72 + 0.28 * up; c.set([k, k * 0.985, k * 0.94], v * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); feathers.push(g);
  }
  return mergeGeometries(feathers.map((g) => g.toNonIndexed()))!;
}
/** The staff: a crooked pole, its head bent round into a hoop. y runs up it from the grip. */
function staff(): THREE.BufferGeometry {
  const pole = [[0, -1.05, 0], [0.03, -0.5, 0.02], [-0.02, 0, 0], [0.03, 0.55, -0.02], [0, 0.95, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const hoop = Array.from({ length: 12 }, (_, i) => { const a = -Math.PI / 2 + (i / 11) * 5.4, r = 0.24 - i * 0.006; return new THREE.Vector3(Math.cos(a) * r, 1.2 + Math.sin(a) * r, i * 0.006); });
  return mergeGeometries([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pole), 14, 0.055, 6), new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hoop), 22, 0.045, 6), new THREE.IcosahedronGeometry(0.085, 0).translate(0, 1.2, 0)].map((g) => { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); return n; }))!;
}

/** How he holds himself: a little bent, the staff up in one hand, the other out to the portal he holds; and a goblin stepping out of one starts from behind it. */
export function shamanBodyFx(w: World, i: number): BodyFx | null {
  if (!w.magic || i < MAX_SEATS || w.bodies.kind[i] !== KIND.enemy || w.bodies.arch[i] !== ARCH.shaman) return null;
  const b = w.bodies, base: BodyFx = { lift: 0, lean: 0, away: [1, 0], flash: 0, props: [] };
  if (b.down[i] || b.frozen[i]) return base;
  if (b.stun[i]) return { ...base, stoop: 0.75, reach: [0.2, 0.5, -0.1] };
  const holds = riftHeldBy(w, i) >= 0, sway = 0.07 * Math.sin(w.clock[0] / 11 + i), up = b.ai[i] === AI.windup ? Math.min(1, b.aiT[i] / T(0.6)) * 0.55 : 0;
  return { ...base, stoop: 0.18, reach: holds ? [0.95, 1, 0.75 + sway] : [0.25, 1, 0.45 + sway + up] };
}

const JOINTS = ['neck', 'Head', 'LeftArm', 'RightArm', 'RightForeArm', 'RightHand'];
const AT = JOINTS.map(() => new THREE.Vector3()); // scratch, one a joint
const found = new WeakMap<THREE.Object3D, THREE.Object3D[] | null>();
/** The joints a shaman's crest and staff hang on, looked up once for each drawn body; null for a body without them. */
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
  private readonly crests: THREE.InstancedMesh;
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

  constructor(parent: THREE.Object3D) {
    this.crests = new THREE.InstancedMesh(crest(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), SHAMANS);
    this.staffs = new THREE.InstancedMesh(staff(), new THREE.MeshStandardMaterial({ color: 0x5a3b22, roughness: 0.85 }), SHAMANS);
    for (const m of [this.crests, this.staffs]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; }
    for (let k = 0; k < MAX_RIFTS; k++) { const t = new Tear(); this.tears.push(t); this.root.add(t.group, ...t.strands); }
    this.root.add(this.crests, this.staffs);
    parent.add(this.root);
  }

  hide(): void { this.root.visible = false; }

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
    const tips = this.dress(w, bodies);
    this.tears.forEach((r, k) => r.sync(w, k, t, dt, tips, cam, ground));
    let n = 0;
    const next = (): Pane => { if (!this.panes[n]) { const p = new Pane(this.box, this.bits); this.panes.push(p); this.root.add(p.group); } return this.panes[n++]; };
    for (let k = 0; k < MAX_WALLS; k++) if (isEnemyGlass(w, k)) next().whole(w, k, t, this.blowOn(k, w.walls.born[k]), ground);
    for (const e of this.ends.items) if (t >= e.tick / 60) next().ended(e, t, ground);
    for (; n < this.panes.length; n++) this.panes[n].group.visible = false;
  }

  /** The crest and the staff on every shaman, standing or fallen. Returns the staffs' heads, by body. */
  private dress(w: World, bodies: Bodies3D): Map<number, THREE.Vector3> {
    const tips = new Map<number, THREE.Vector3>(), basis = new THREE.Matrix4(), at = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    let n = 0;
    for (const d of bodies.drawn(w, ARCH.shaman)) {
      if (n >= SHAMANS) break;
      d.inst.root.updateWorldMatrix(true, true);
      const joints = jointsOf(d.inst.root);
      if (!joints) continue;
      const [neck, head, left, right, elbow, hand] = joints.map((j, q) => j.getWorldPosition(AT[q]));
      const up = head.clone().sub(neck).normalize(), side = right.clone().sub(left), ahead = up.clone().cross(side).normalize();
      side.crossVectors(ahead, up);
      // it stands up off a bowed head, leaning back, so the fan is seen from above too
      const fan = up.clone().multiplyScalar(0.35).addScaledVector(d.dead < 0 ? UP : up, 0.9).addScaledVector(ahead, -0.35), back = side.clone().cross(fan).normalize();
      fan.crossVectors(back, side).normalize();
      this.crests.setMatrixAt(n, at.makeBasis(side, fan, back).setPosition(head.clone().addScaledVector(up, 0.32)));
      const lean = hand.clone().sub(elbow).normalize().addScaledVector(UP, d.dead < 0 ? 2.4 : 0).normalize(), grip = hand.clone();
      this.staffs.setMatrixAt(n, basis.compose(grip, new THREE.Quaternion().setFromUnitVectors(UP, lean), one));
      if (d.dead < 0) tips.set(d.who, grip.addScaledVector(lean, 1.2));
      n++;
    }
    this.crests.count = this.staffs.count = n;
    this.crests.instanceMatrix.needsUpdate = this.staffs.instanceMatrix.needsUpdate = true;
    return tips;
  }
}
