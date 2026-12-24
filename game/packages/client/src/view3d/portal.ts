/**
 * A portal, drawn (sim enemy-magic.ts): the air torn open like heavy cloth, with the warband's camp in the dusk behind it (portal-camp.ts).
 *   - the camp really stands behind the hole. Every part of it is drawn only where the look to it passes through the hole (`lookIn`), at the
 *     hole's own depth, so the court in front hides it and the court behind never cuts into it
 *   - the rim is a strip of cloth round the hole, set out in the shader from the same outline, so every width has its own
 *     shape: teeth that fold out to whoever looks or back behind it, and a lip that rolls in, alight. Outwards it frays to
 *     rags and holes, and scraps of it tear loose and burn away
 *   - on the stones before it: earth trodden out of the camp, the fires' light, smoke
 * why: code/2026-12-24-portal-stands-in-the-camp
 */
import * as THREE from 'three';
import { HEX, RIFT, T, riftHeld, type World } from '@wizard-sim/sim';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import campUrl from '../../../../content/assets/shaman/camp.jpg?url';
import { CAMP, STEPS, campGeometry, campMaterials, farGeometry, goblinFolk, flameGeometry } from './portal-camp';

type Ground = (x: number, y: number) => THREE.Vector3;
/** The portal: u it stands high and that for each u of its half width, s it takes to close, and how open a rip is. */
const TEAR = { high: 3.7, more: 0.55, shuts: 0.42, rip: 0.07 } as const;
/**
 * A portal with nobody at it, a door left ajar: how open it hangs, and the goblins' hands that tug at it from inside. s from one
 * time to the next, to a hand's coming out, to each tug (and how long one lasts) and to its slipping back; how much a tug opens it.
 */
const AJAR = { open: 0.62, every: 5.5, out: 0.25, tugs: [0.7, 1.25, 2], tug: 0.45, gone: 2.8, gives: 0.09 } as const;
/** s a flinch lasts. */
const FLINCH = 0.4;
/** s a goblin takes to step out, and u behind the portal he starts from; and at most u behind it that he is drawn there: he runs up from the back. */
export const STEP = { s: 0.55, from: 2.2, most: 4.5 } as const;
/**
 * Those behind it, u from the threshold: the next one, who runs up from the back in so many s and then waits there; one shoving forward on the side away from the fire (as a share of the hole's half), how far and how
 * often (rad/s); one hauling a crate across, from side to side, and u/s; and one with his back to us at the nearest fire.
 */
const BEHIND = { next: { from: 10.5, to: 1.7, s: 1.15 }, shover: { at: [-0.85, 3.3], lunges: 0.75, often: 4.3 }, crate: { at: 7.9, from: -4.6, to: 0.4, pace: 1.7 }, warm: [2.5, 4.35] } as const;
/** How far from the threshold the next one is, u, so many s after the last one left. */
export const nextOne = (s: number): number => { const q = Math.min(1, s / BEHIND.next.s); return BEHIND.next.to + (BEHIND.next.from - BEHIND.next.to) * (1 - q) ** 1.4; };
const TAU = Math.PI * 2;

export const HASH = /* glsl */ `
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 h22(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
`;

/** The hole's outline, in the portal's own plane: x along the ground from its middle, y up, u. */
const OUTLINE = /* glsl */ `
uniform vec2 uHalf; uniform float uT, uOpen, uHeld, uFlash, uSeed;
${HASH}
vec2 halfNow() { float k = clamp(uOpen, 0., 1.); return vec2(max(.05, uHalf.x * k), uHalf.y * mix(.62, 1., smoothstep(0., .7, k))); }
/** The torn edge at angle a (radians up from the ground at the right): 1 on a smooth arch. Straight pulls between uneven snags, no two alike. */
float torn(float a, float n, float seed) {
  float x = a * n + seed * 3.1, i = floor(x), at = .3 + .4 * h21(vec2(i, seed)), f = fract(x);
  float lo = h21(vec2(i, seed + 5.)), mid = h21(vec2(i + .5, seed + 9.)), hi = h21(vec2(i + 1., seed + 5.));
  return f < at ? mix(lo * .45, .45 + .55 * mid, f / at) : mix(.45 + .55 * mid, hi * .45, (f - at) / (1. - at));
}
/** u for each step of r, the arch's own measure. */
float unit(vec2 h) { return mix(min(h.x, h.y), 1.7, .5); }
/** (a slit's edge has no room for many snags) */
float snag(float a, vec2 h) { return 1.5708 + (a - 1.5708) * mix(.45, 1., smoothstep(.3, 2.2, h.x)); }
float norm(vec2 q) { return pow(pow(abs(q.x), 2.3) + pow(max(q.y, 0.), 2.3), 1. / 2.3); }
/** The cloth at angle a: how far out it reaches (r), and how wide it lies from there to the hole (u). Whoever holds it pulls it together at the middle of its sides. */
vec2 cloth(float a, vec2 h) {
  float b = snag(a, h), sway = (vnoise(vec2(a * 3., uT * 1.1)) - .5) * .05 * mix(.5, 1., uHeld), out1 = 1.02 + .32 * torn(b, 2.15, uSeed) + .035 * torn(b, 8., uSeed + 2.) + sway;
  vec2 dir = vec2(cos(a), sin(a) / 1.15), p = dir * h * out1 / norm(dir), pull = vec2(abs(p.x) - h.x * .98, p.y - h.y * .46);
  float low = smoothstep(.0, .5, p.y / h.y), near = exp(-dot(pull, pull) * 2.2) * uHeld;
  float wide = (.24 + .36 * torn(b + .13, 1.7, uSeed + 11.) + .10 * vnoise(vec2(a * 9., 4.))) * mix(.75, 1., low) * (1. - .4 * near) + sway;
  return vec2(out1, (wide + .17 * torn(b + .4, 7., uSeed + 7.) * low) * mix(.55, 1., smoothstep(.0, .5, uOpen)));
}`;
/** lookIn(p): how far inside the hole's edge (u) the look to p, a point behind the portal, passes through its plane; less than 0 past the edge or before the plane. Sets the fragment's depth to the plane's, what is nearer behind it still before what is farther. */
const HOLE = /* glsl */ `
uniform vec3 uCam; uniform mat4 uClip; uniform sampler2D uCamp;
${OUTLINE}
float lookIn(vec3 p) {
  if (p.z > 0.) return -1.;
  float t = uCam.z / (uCam.z - p.z); vec3 at = uCam + (p - uCam) * t;
  vec4 c = uClip * vec4(at, 1.); gl_FragDepth = c.z / c.w * .5 + .5 + 1e-5 * distance(at, p);
  if (at.y < 0.) return -1.;
  vec2 h = halfNow(), q = at.xy / h; float a = atan(q.y * 1.15, q.x + .0001); vec2 c1 = cloth(a, h);
  return (c1.x - norm(q)) * unit(h) - c1.y;
}`;

const CLOTH_VERT = /* glsl */ `
varying float vV, vF, vA; varying vec3 vN, vAt;
uniform vec3 uCam; uniform mat4 uClip;
${OUTLINE}
float crease(float across, float along) {
  float n = vnoise(vec2(across + .5 * vnoise(vec2(along * 1.3, across * .3)), along * .55 + uSeed)), m = vnoise(vec2(across * 2.7 + 9., along * .8));
  return clamp((1. - abs(2. * n - 1.)) * .75 + .4 * m - .1, 0., 1.);
}
const float LIP = .62;
/** The cloth at angle a, v from its torn edge (0) over the lip (LIP) to where it hangs inside (1): where, and how high on its creases. */
vec4 lay(float a, float v) {
  vec2 h = halfNow(), c = cloth(a, h), dir = vec2(cos(a), sin(a) / 1.15); float u1 = unit(h), one = 1. / norm(dir), big = mix(.4, 1., smoothstep(.0, .6, uOpen));
  float s = min(v / LIP, 1.), w = max(0., v - LIP) / (1. - LIP), b = snag(a, h);
  // each tooth has its own mind: folded out to whoever looks, or back behind the hole
  float mind = vnoise(vec2(b * 1.9 + uSeed * 3., 2.)) * 2. - .7, flap = mind * pow(1. - s, 1.6);
  float d = -c.y * s - .34 * w + .30 * torn(b, 6.5, uSeed + 31.) * pow(1. - s, 2.) * big, z = big * (flap + .34 * sin(3.1416 * min(1., s * .9 + .1)) + .12 * s) * (1. - w) - w * (.42 + .2 * torn(b, 3.1, uSeed + 21.)) * big;
  float f = crease(a * 6.5 + s * .5, d * 1.7), g = crease(a * 15., d * 2.3 + 4.);
  vec2 p = dir * h * (c.x + d / u1) * one;
  // hauled at the middle of its sides: drawn out to the holder, its creases tight
  vec2 pull = vec2(abs(p.x) - h.x * .98, p.y - h.y * .46); float near = exp(-dot(pull, pull) * 1.8) * uHeld * (1. - w);
  z += near * .35 + (f - .45) * .30 * big * (1. - .4 * w) + (g - .45) * .13 * big;
  vec2 out2 = normalize(p / (h * h) + vec2(0., .0001)); p += out2 * ((f - .5) * .16 + flap * .10) * big;
  // Arcane bites: it shudders
  z += uFlash * .22 * sin(a * 23. + uT * 60.) * (1. - w); p.y = max(p.y, .02 + .03 * f);
  return vec4(p, z, f * .7 + g * .3);
}
void main() {
  float a = position.x, v = position.y; vec4 at = lay(a, v), da = lay(a + .012, v), dv = lay(a, v + .02);
  vAt = at.xyz; vV = v; vF = at.w; vA = a; vN = cross(dv.xyz - at.xyz, da.xyz - at.xyz);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(at.xyz, 1.);
  // what of it hangs behind the hole's plane still lies before the camp, which is drawn at that plane
  if (at.z < .04) { float t = (uCam.z - .04 - .02 * at.z) / (uCam.z - at.z); vec4 c = uClip * vec4(uCam + (at.xyz - uCam) * t, 1.); gl_Position.z = c.z / c.w * gl_Position.w; }
}`;
const CLOTH_FRAG = /* glsl */ `
varying float vV, vF, vA; varying vec3 vN, vAt;
uniform vec3 uCam;
${OUTLINE}
void main() {
  // torn air: whole along the hole, and outwards it frays to rags, then to threads and holes that slowly eat further in
  float grain = vnoise(vec2(vA * 26. + uSeed * 7., vV * 5. - uT * .10)) * .6 + vnoise(vec2(vA * 71., vV * 11. + uSeed)) * .4, whole = vV / .56 + (vnoise(vec2(vA * 7., uSeed + 5.)) - .5) * .5;
  float left = whole + .12 - grain; if (left < 0. || vV > .99 - .35 * vnoise(vec2(vA * 11., 8.))) discard;
  vec3 n = normalize(vN), look = normalize(uCam - vAt); if (dot(n, look) < 0.) n = -n;
  float inside = smoothstep(.55, .75, vV), beat = .8 + .4 * vnoise(vec2(uT * 6., 3.)), live = .75 + .25 * vnoise(vec2(vA * 6., uT * 2.));
  // fine creases between the ones it is laid in, running from the torn edge to the hole
  float across = vA * 15. + 1.2 * vnoise(vec2(vA * 9., vV * 4.)), fine = 1. - abs(2. * vnoise(vec2(across, vV * 1.6 + uSeed)) - 1.), thin = 1. - abs(2. * vnoise(vec2(across * 2.9 + 5., vV * 2.6)) - 1.);
  float f = clamp(vF * .62 + (fine - .5) * .55 + (thin - .5) * .22 + .08, 0., 1.);
  vec3 silk = mix(vec3(.010, .004, .018), vec3(.098, .042, .150), f) + vec3(.19, .12, .24) * pow(f, 5.);
  float day = max(0., dot(n, normalize(vec3(-.45, .75, .5)))), rim = pow(1. - max(0., dot(n, look)), 3.);
  vec3 col = silk * (.5 + .95 * day) + vec3(.10, .05, .15) * rim * .4;
  // the camp's fires on whatever of it turns inwards
  float warm = (max(0., dot(n, normalize(vec3(-vAt.x, 1. - vAt.y, -2.2)))) + .3) * inside;
  col = mix(col, col * .5, inside) + (silk + .02) * vec3(6., 2.1, .6) * warm * beat * mix(.35, 1., uHeld) * smoothstep(.05, .5, uOpen);
  // the tear itself burns, along the hole; the rags only glimmer here and there where they are going
  float lip = exp(-abs(vV - .66) * 34.), edge = exp(-left * 26.) * (1. - smoothstep(.30, .55, vV));
  col += vec3(.62, .22, 1.5) * (lip * 1.25 + lip * lip * .8) * live * mix(.4, 1., uHeld);
  col += vec3(.95, .34, .75) * edge * smoothstep(.62, .85, vnoise(vec2(vA * 9., uT * 1.3))) * .8;
  col = mix(col, vec3(.34, .05, .95) + vec3(.6, .4, .5) * edge, uFlash * .6);
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/** Scraps that tear loose from the rim: they turn over and over as they drift off, and burn away to sparks. `aSeed` one of 0..1 for each; x, y over the scrap. */
const SCRAPS = 26;
const SCRAP_VERT = /* glsl */ `
attribute vec3 aSeed; varying vec2 vUv; varying vec3 vIs;
${OUTLINE}
mat3 turn(vec3 k, float a) { float c = cos(a), s = sin(a); return mat3(c) + (1. - c) * outerProduct(k, k) + s * mat3(0., k.z, -k.y, -k.z, 0., k.x, k.y, -k.x, 0.); }
void main() {
  float n = uT / (1.5 + 1.6 * aSeed.y) + aSeed.x * 9., f = fract(n), it = h21(vec2(floor(n), aSeed.y * 17.)), a = mix(.25, 2.9, it);
  vec2 h = halfNow(), dir = vec2(cos(a), sin(a) / 1.15), p = dir * h * (cloth(a, h).x - .10) / norm(dir), away = normalize(dir * vec2(1., 1.4));
  float drift = f * f * .5 + f * .5; p += away * drift * (.5 + .7 * aSeed.z) + vec2(.18 * sin(f * 5. + it * 9.), .55 * drift);
  float size = (.09 + .09 * aSeed.z) * (1. - .75 * smoothstep(.35, 1., f)) * smoothstep(0., .06, f) * smoothstep(.1, .5, uOpen);
  vec3 q = turn(normalize(vec3(it - .5, aSeed.xy - .4)), f * (5. + 6. * aSeed.y) + it * 6.) * vec3((uv - .5) * vec2(1., 1.6) * size * 2., 0.);
  vUv = uv; vIs = vec3(f, it, 0.); gl_Position = projectionMatrix * modelViewMatrix * vec4(vec3(p, .12 + .5 * drift * (aSeed.x + .2)) + q, 1.);
}`;
const SCRAP_FRAG = /* glsl */ `
varying vec2 vUv; varying vec3 vIs;
${HASH}
void main() {
  vec2 p = (vUv - .5) * 2.; float left = 1. - length(p) + (vnoise(p * 2.6 + vIs.y * 40.) - .5) * .9 - .9 * smoothstep(.25, 1., vIs.x);
  if (left < 0.) discard;
  float hot = exp(-left * 13.) * smoothstep(.3, .6, vIs.x);
  vec3 col = mix(vec3(.045, .018, .075), vec3(.10, .045, .15), vnoise(p * 3. + 7.)) + mix(vec3(.9, .3, 1.5), vec3(2.6, 1.05, .35), smoothstep(.35, .8, vIs.x)) * hot * 1.3;
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/** The air round the tear, faintly alight. */
const HALO_FRAG = /* glsl */ `
varying vec2 vUv; varying vec3 vAt;
${OUTLINE}
void main() {
  vec2 h = halfNow(), q = vAt.xy / h; float a = atan(q.y * 1.15, q.x + .0001); float d = (norm(q) - cloth(a, h).x) * unit(h);
  float k = exp(-max(0., d) * 9.) * .03 * (.75 + .25 * vnoise(vec2(a * 6., uT * 2.))) * mix(.5, 1., uHeld) + uFlash * exp(-max(0., d) * 1.6) * .5;
  k *= smoothstep(0., 1.9, min(min(vUv.x, 1. - vUv.x) * (uHalf.x * 2. + 5.), (1. - vUv.y) * (uHalf.y + 3.))) * smoothstep(0., .3, vAt.y) * step(-.6, d);
  gl_FragColor = vec4(vec3(.42, .13, 1.) * k, 0.);
  #include <colorspace_fragment>
}`;
/** On the stones before it: earth trodden out of the camp, the fires' light through the hole, and the rim's violet at its feet. x along the hole, z out from it, u. */
const SPILL_FRAG = /* glsl */ `
varying vec3 vAt;
${OUTLINE}
void main() {
  float half1 = halfNow().x, z = vAt.z, x = vAt.x, open = smoothstep(.08, .5, uOpen);
  float n = vnoise(vec2(x * 1.3, z * 1.3 + uSeed)) * .6 + vnoise(vec2(x * 3.7, z * 3.7)) * .4;
  float tongue = 2.1 * open - z - pow(abs(x) / max(.3, half1), 4.) * 1.1 + (n - .5) * 2.2, near = smoothstep(1., .2, z) * smoothstep(half1 * 1.08, half1 * .8, abs(x)) * open, earth = max(near, smoothstep(.0, .5, tongue) * smoothstep(.30, .42, n + tongue * .4));
  earth *= smoothstep(-.3, .05, z);
  float beat = .8 + .4 * vnoise(vec2(uT * 6., 3.)), spread = half1 * .8 + max(0., z) * .55;
  float fire = (1. - smoothstep(spread * .45, spread * 1.15 + .3, abs(x))) * exp(-max(0., z) * .42) * smoothstep(-.3, .3, z) * smoothstep(5.8, 3.5, z) * open * beat * mix(.4, 1., uHeld);
  float feet = exp(-length(vec2(abs(x) - half1 * 1.05, z)) * 1.5) + exp(-length(vec2(max(0., abs(x) - half1), z)) * 1.1) * .5;
  // no light may reach the card's own edge
  float ends = smoothstep(-.5, .4, z) * smoothstep(half1 + 3., half1 + .5, abs(x));
  vec3 soil = mix(vec3(.050, .032, .028), vec3(.088, .058, .046), vnoise(vec2(x * 7., z * 7.)));
  vec3 col = soil * earth * (1. + fire * 1.6) + vec3(.95, .36, .09) * fire * .95 * (1. - earth * .8) + ends * vec3(.42, .13, .95) * (feet * .30 * mix(.5, 1., uHeld) + uFlash * exp(-length(vec2(x / max(.5, half1), z * .6)) * 1.2));
  gl_FragColor = vec4(col, max(earth * .94, fire * .3));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const FLAT_VERT = 'varying vec2 vUv; varying vec3 vAt; void main() { vUv = uv; vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
/** Smoke rolling out over the threshold and up past the top, and sparks in it: cards that turn to the camera. `aSeed` one of 0..1 for each, z whether it is a spark. */
const SMOKE = 11, SPARKS = 16;
const SMOKE_VERT = /* glsl */ `
attribute vec3 aSeed; varying vec2 vUv; varying vec3 vIs; varying float vUp;
${OUTLINE}
void main() {
  vec2 h = halfNow(); float open = smoothstep(.12, .6, uOpen), spark = aSeed.z, life = mix(4.2 + 2. * aSeed.y, 1.5 + aSeed.y, spark), n = uT / life + aSeed.x * 7., f = fract(n), it = h21(vec2(floor(n), aSeed.y));
  float x = (it * 2. - 1.) * h.x * .7, up = step(.55, fract(aSeed.y * 7.3));
  // some roll out low over the stones, some climb out under the top of the arch
  vec3 p = mix(vec3(x, .7 + .7 * f, .3 + 2.6 * f), vec3(x * .7, h.y * .72 + 2.6 * f, .5 + .9 * f), up);
  p = mix(p, vec3(x + .5 * sin(f * 7. + it * 9.), .3 + h.y * .8 * f * (.6 + it), .1 + 1.9 * f), spark); p.x += .5 * sin(uT * .5 + it * 9.) * f;
  float size = mix(.7 + 1.7 * f, .055 * (1. - .5 * f), spark);
  vec4 m = modelViewMatrix * vec4(p, 1.); m.xy += (uv - .5) * size * 2.; gl_Position = projectionMatrix * m;
  vUp = up; vUv = uv; vIs = vec3(sin(3.1416 * pow(f, .6)) * open * mix(.35, 1., uHeld), spark, it);
}`;
const SMOKE_FRAG = /* glsl */ `
varying vec2 vUv; varying vec3 vIs; varying float vUp; uniform float uT;
${HASH}
void main() {
  vec2 p = (vUv - .5) * 2.; float r = length(p);
  if (vIs.y > .5) { gl_FragColor = vec4(vec3(2.4, .95, .25) * smoothstep(1., .2, r) * vIs.x, 0.); }
  else {
    float n = vnoise(p * 1.7 + vIs.z * 30. + uT * .15) * .6 + vnoise(p * 4. - vIs.z * 17. + vec2(0., -uT * .3)) * .4, a = smoothstep(1., .25, r + (n - .5) * .9) * vIs.x * mix(.17, .07, step(.5, vUp));
    gl_FragColor = vec4(mix(vec3(.19, .15, .165), vec3(.50, .27, .17), smoothstep(.4, -.7, p.y) * .8) * a, a);
  }
  #include <tonemapping_fragment>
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
/** Light and a little body in one: the colour is added, the alpha takes away what is behind it. */
const OVER: THREE.ShaderMaterialParameters = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

let campTexture: THREE.Texture | undefined;
/** The camp's picture, one for all portals; dark until it is here. */
function campPicture(): THREE.Texture {
  if (campTexture) return campTexture;
  const t = campTexture = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace;
  const get = (): void => { new THREE.ImageLoader().load(campUrl, (img) => { t.image = img; t.needsUpdate = true; }, undefined, () => { console.warn('no camp behind the portals yet'); setTimeout(get, 5000); }); };
  get(); return t;
}

/** The strip the cloth is set out on: x the angle round the arch from the ground at the right to the ground at the left, y from its torn edge to where it hangs inside. */
function strip(): THREE.BufferGeometry {
  const N = 200, M = 16, g = new THREE.PlaneGeometry(1, 1, N, M), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXY(i, 0.004 + (p.getX(i) + 0.5) * (Math.PI - 0.008), p.getY(i) + 0.5);
  return g;
}
/** So many cards, each with seeds of its own. */
function cards(many: number): THREE.BufferGeometry {
  const U: number[] = [], S: number[] = [], rnd = (n: number): number => { const v = Math.sin(n * 53.3) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < many; i++) for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { U.push(u, v); S.push(rnd(i + 1), rnd(i + 60.5), rnd(i + 120.2)); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(U.length / 2 * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(S, 3));
  return g;
}
function smokeCards(): THREE.BufferGeometry {
  const U: number[] = [], S: number[] = [], rnd = (n: number): number => { const v = Math.sin(n * 91.7) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < SMOKE + SPARKS; i++) for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { U.push(u, v); S.push(rnd(i + 1), rnd(i + 40.5), i < SMOKE ? 0 : 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(U.length / 2 * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(S, 3));
  return g;
}
let shapes: { strip: THREE.BufferGeometry; scraps: THREE.BufferGeometry; smoke: THREE.BufferGeometry; far: THREE.BufferGeometry; flames: THREE.BufferGeometry } | undefined;
const shared = (): NonNullable<typeof shapes> => (shapes ??= { strip: strip(), scraps: cards(SCRAPS), smoke: smokeCards(), far: farGeometry(), flames: flameGeometry() });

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

/** How hard portal k still flinches from Arcane that couldn't shut it yet, 1 as it bites to 0; t in ticks. */
export const flinch = (w: World, k: number, t = w.clock[0]): number => Math.max(0, 1 - Math.max(0, t - w.magic!.bit[k]) / T(FLINCH)) ** 2;

/** A goblin on his way out of a portal: s since he set off, from how far behind it (u), and where along the hole he comes out, u. */
export interface Leaver { age: number; from: number; x: number }

/** How many may be on their way out at once. */
const LEAVING = 3;
export interface Leaving { gone: number; since: number; now: readonly Leaver[] }
export class Tear {
  readonly group = new THREE.Group();
  private readonly u = { uHalf: { value: new THREE.Vector2(1, 1) }, uT: { value: 0 }, uOpen: { value: 0 }, uHeld: { value: 0 }, uFlash: { value: 0 }, uSeed: { value: 0 }, uCamp: { value: campPicture() }, uTurn: { value: 0 }, uCam: { value: new THREE.Vector3() }, uClip: { value: new THREE.Matrix4() } };
  private readonly strand = [0, 1].map(() => ({ uK: { value: 0 }, uT: { value: 0 } }));
  private readonly look = campMaterials(HOLE, this.u);
  private readonly halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shader(FLAT_VERT, HALO_FRAG, this.u, OVER));
  private readonly spill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shader(FLAT_VERT, SPILL_FRAG, this.u, OVER));
  /** Those on their way out, then those of BEHIND in its order. */
  private readonly line = Array.from({ length: LEAVING + 4 }, () => new THREE.Mesh(new THREE.BufferGeometry(), this.look.figure()));
  readonly strands = this.strand.map((u) => new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0), shader(UV_VERT, STRAND_FRAG, u, { blending: THREE.AdditiveBlending })));
  private readonly hand = new THREE.Mesh(HAND, HAND_SKIN);
  private made = -1;
  /** How far its holders' hold shows, eased by the frame. */
  private held = 0;
  constructor() {
    const s = shared(), cloth = new THREE.Mesh(s.strip, shader(CLOTH_VERT, CLOTH_FRAG, this.u, { transparent: false, depthWrite: true })), smoke = new THREE.Mesh(s.smoke, shader(SMOKE_VERT, SMOKE_FRAG, this.u, OVER));
    const flames = new THREE.Mesh(s.flames, this.look.flame), scraps = new THREE.Mesh(s.scraps, shader(SCRAP_VERT, SCRAP_FRAG, this.u, { transparent: false, depthWrite: true }));
    this.spill.renderOrder = 0; this.halo.renderOrder = 1; flames.renderOrder = 1; smoke.renderOrder = 4; this.hand.renderOrder = 2;
    for (const r of this.strands) r.renderOrder = 2;
    this.group.add(new THREE.Mesh(campGeometry(), this.look.camp), new THREE.Mesh(s.far, this.look.far), ...this.line, flames, cloth, scraps, this.halo, this.spill, smoke, this.hand);
    for (const m of [...this.group.children, ...this.strands]) m.frustumCulled = false;
  }
  /** Drawn for this camera, at t s by the sim's clock. `out`: who is on his way out of it, how many went before them, and s since the last one set off. */
  sync(w: World, k: number, t: number, dt: number, tips: ReadonlyMap<number, THREE.Vector3>, cam: THREE.PerspectiveCamera, ground: Ground, out: Leaving): boolean {
    const m = w.magic!, st = m.st[k], half = m.half[k], high = TEAR.high + TEAR.more * half, s = (m.t[k] + (t * 60 - w.clock[0])) / 60;
    for (const r of this.strands) r.visible = false;
    if (!st || (st === RIFT.shut && s > TEAR.shuts)) return (this.group.visible = false);
    const fresh = this.made < 0 || !this.group.visible;
    if (this.made !== half) {
      this.made = half;
      this.halo.geometry.dispose(); this.halo.geometry = new THREE.PlaneGeometry(2 * half + 5, high + 3).translate(0, (high + 3) / 2, -0.03);
      this.spill.geometry.dispose(); this.spill.geometry = new THREE.PlaneGeometry(2 * half + 7, 6.5).rotateX(-Math.PI / 2).translate(0, 0.045, 2.75);
    }
    const on = riftHeld(w, k) ? 1 : 0, q = Math.min(1, s / HEX.haul), hauled = TEAR.rip + (1 - TEAR.rip) * (q * q * (3 - 2 * q)) * (1 - 0.06 * Math.sin(q * 26) * (1 - q));
    this.held = fresh ? on : this.held + (on - this.held) * (1 - Math.exp(-dt * 5));
    const shut = st === RIFT.shut ? s / TEAR.shuts : 0, bitten = st === RIFT.shut ? 0 : flinch(w, k, t * 60);
    const pull = tugging(k, t);
    this.u.uHalf.value.set(half, high); this.u.uT.value = t; this.u.uSeed.value = k * 1.37 + 0.4;
    this.u.uOpen.value = st === RIFT.rip ? TEAR.rip : st === RIFT.hauling ? hauled : st === RIFT.shut ? (1 - shut) ** 2 : (AJAR.open + (1 - AJAR.open) * this.held + AJAR.gives * pull.out * pull.tug * (1 - this.held)) * (1 - 0.4 * bitten);
    this.u.uHeld.value = st === RIFT.shut ? 1 : this.held; this.u.uFlash.value = st === RIFT.shut ? 1 - shut * shut : 0.75 * bitten;
    this.group.visible = true;
    this.group.position.copy(ground(m.x[k], m.y[k]));
    this.group.rotation.y = Math.PI / 2 - m.face[k] * TAU; this.u.uTurn.value = -Math.atan2(Math.sin(this.group.rotation.y), Math.cos(this.group.rotation.y)) * CAMP.turns;
    const grips = st === RIFT.open ? pull.out * (1 - this.held) : 0;
    this.hand.visible = grips > 0.02;
    if (this.hand.visible) { this.hand.position.set(pull.side * (half * this.u.uOpen.value * 0.98 - 0.62 - 0.4 * (1 - grips)), high * 0.36, 0.3); this.hand.scale.set(pull.side * grips, grips, grips); }
    this.group.updateMatrixWorld();
    this.group.worldToLocal(this.u.uCam.value.setFromMatrixPosition(cam.matrixWorld)); this.u.uClip.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(this.group.matrixWorld);
    this.queue(t, k, half * this.u.uOpen.value, out);
    if (st !== RIFT.shut && on) for (let side = 0; side < 2; side++) {
      const tip = tips.get(m.by[k * 2 + side]);
      if (!tip) continue;
      const to = new THREE.Vector3((side ? -1 : 1) * half * this.u.uOpen.value * 0.96, high * 0.5, 0.3);
      // side 1 is to the right of whoever comes out of it, so to the left of whoever looks at it
      const end = this.group.localToWorld(to), run = end.clone().sub(tip), mesh = this.strands[side], x = run.clone().normalize(), z = cam.position.clone().sub(tip).cross(x).cross(x).negate().normalize();
      mesh.visible = true; mesh.position.copy(tip);
      mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z)); mesh.scale.set(run.length(), 0.7, 1);
      this.strand[side].uK.value = 0.9; this.strand[side].uT.value = t + side;
    }
    return true;
  }
  /** The goblins behind it: as one steps out the next runs up from the back, and round him they shove, haul and warm their hands. */
  private queue(t: number, k: number, half: number, out: Leaving): void {
    const all = goblinFolk(), cos = Math.cos(this.u.uTurn.value), sin = Math.sin(this.u.uTurn.value), wide = Math.min(2.1, half * 0.62), B = BEHIND;
    for (const m of this.line) m.visible = false;
    if (!all) return;
    let at = 0;
    const put = (g: THREE.BufferGeometry, x: number, s: number, face: number, size = 1, up = 0): void => {
      const m = this.line[at++];
      m.visible = true; m.geometry = g;
      const place = (m.material as THREE.ShaderMaterial).uniforms.uAt.value as THREE.Matrix4, big = CAMP.goblin * size;
      place.makeRotationY(face - (s < 1.5 ? this.u.uTurn.value : 0)).scale(BIG.setScalar(big)).setPosition(x * cos, up, x * sin - s);
    };
    const side = (n: number): number => (((n * 0.618 + k * 0.37) % 1) * 2 - 1) * wide, frame = (g: readonly THREE.BufferGeometry[], u: number): THREE.BufferGeometry => g[((Math.floor(u * STEPS) % STEPS) + STEPS) % STEPS];
    out.now.slice(-LEAVING).forEach((o, i, now) => {
      const n = out.gone + out.now.length - now.length + i, q = o.age / STEP.s, s = o.from * (1 - q) - 0.4 * q, x = side(n) * 0.6 + 0.2 * wide;
      put(frame(all.run, s / 1.9 + n), x + (o.x - x) * Math.min(1, q), s, 0);
    });
    const n = out.gone + out.now.length, s = nextOne(out.since), waits = s <= B.next.to + 0.02, x = side(n) * 0.6 + 0.2 * wide;
    put(waits ? all.shove[0] : frame(all.run, s / 1.9), x, s + (waits ? 0.1 * Math.sin(t * 3.1) : 0), 0.12 * Math.sin(t * 1.3 + n), 1, waits ? 0.05 * Math.abs(Math.sin(t * 6.2)) : 0);
    const push = Math.max(0, Math.sin(t * B.shover.often + k)) ** 2;
    put(all.shove[push > 0.4 ? 1 : 0], B.shover.at[0] * wide, B.shover.at[1] - B.shover.lunges * push, 0.45, 1.06);
    const run = B.crate.to - B.crate.from, walked = (t * B.crate.pace + k * 3) % (2 * run), back = walked > run;
    put(frame(all.haul, (walked / 1.5) % 1), back ? B.crate.to - (walked - run) : B.crate.from + walked, B.crate.at, back ? -Math.PI / 2 : Math.PI / 2, 0.96);
    put(all.warm[0], B.warm[0], B.warm[1], Math.PI - 0.55 + 0.1 * Math.sin(t * 0.9), 1.02);
  }
}
const BIG = new THREE.Vector3();
