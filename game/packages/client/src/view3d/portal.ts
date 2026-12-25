/**
 * A portal, drawn (sim enemy-magic.ts): the air torn open and burning, with the warband's camp in the dusk behind it (portal-camp.ts).
 *   - the camp really stands behind the hole. Every part of it is drawn only where the look to it passes through the hole (`lookIn`), at the
 *     hole's own depth, so the court in front hides it and the court behind never cuts into it
 *   - the rim is burning air on a strip round the hole, set out in the shader from the same outline: a bright line at the
 *     hole's edge, a short wall going back from it, and violet fire that streams outwards, thins to nothing and throws off sparks
 *     The one the brute tears open again by hand is no such arch: smaller, its edge in corners, and its fire out in places and stuttering
 *   - on the stones before it: earth trodden out of the camp, the fires' light, smoke
 *   - the brute's fists on its edges as he holds the wide one open, and his eyes in the dark between them (sim court-fight.ts)
 * why: code/2026-12-24-portal-stands-in-the-camp, design/2026-12-25-what-he-tears-open
 */
import * as THREE from 'three';
import { HEX, RIFT, T, riftHeld, wideFists, wideTorn, type World } from '@wizard-sim/sim';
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
/** s a goblin takes to step out, and u behind the portal that he sets out from at most: he runs up from the back. He ends so far before it, and his own body takes over once he has no more than `shows` to go to it. */
export const STEP = { s: 0.55, most: 4.5, before: 0.4, shows: 0.15 } as const;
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
uniform vec2 uHalf; uniform float uT, uOpen, uHeld, uFlash, uSeed, uTorn;
${HASH}
vec2 halfNow() { float k = clamp(uOpen, 0., 1.); return vec2(max(.05, uHalf.x * k), uHalf.y * mix(.62, 1., smoothstep(0., .7, k))); }
/** u for each step of r, the arch's own measure. */
float unit(vec2 h) { return mix(min(h.x, h.y), 1.7, .5); }
/** (a slit's edge has no room for many snags) */
float snag(float a, vec2 h) { return 1.5708 + (a - 1.5708) * mix(.45, 1., smoothstep(.3, 2.2, h.x)); }
/** Torn by hand and not hauled open: corners where the snags were, 0..1, and how whole the fire is at angle a. Stretches of it are out, and what still burns stutters. */
float shred(float x) { float i = floor(x), f = fract(x); return mix(h21(vec2(i, uSeed)), h21(vec2(i + 1., uSeed)), f); }
float burns(float a) {
  float on = smoothstep(.38, .52, vnoise(vec2(a * 2.4 + uSeed * 4., uT * .3))), stutter = .35 + .65 * step(.4, vnoise(vec2(a * 1.7 + 9., uT * 13.)));
  return mix(1., on * stutter, uTorn);
}
float norm(vec2 q) { return pow(pow(abs(q.x), 3.) + pow(max(q.y, 0.), 3.), 1. / 3.); }
/** The hole's edge at angle a, in r: no two alike, rounded, and never still. Here and there it is drawn out further, most of all to whoever holds it at the middle of its sides. */
float edge(float a, vec2 h) {
  float b = snag(a, h), big = vnoise(vec2(b * 1.9 + uSeed * 5., uSeed)), out1 = vnoise(vec2(b * 3.1 + uSeed * 9., 7. + uT * .12)), live = mix(.6, 1.2, uHeld);
  vec2 dir = vec2(cos(a), sin(a) / 1.15), q = dir / norm(dir); float held = exp(-pow((q.y - .46) * 3.4, 2.)) * uHeld;
  return .86 + .12 * big + .12 * out1 * out1 * out1 + live * (.05 * (vnoise(vec2(b * 5.3, uT * .9)) - .5) + .035 * (vnoise(vec2(b * 12., uT * 2.1)) - .5)) + .07 * held + uTorn * (.24 * (shred(b * 4.6) - .5) + .13 * (shred(b * 11. + 40.) - .5));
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
  vec2 h = halfNow(), q = at.xy / h; float a = atan(q.y * 1.15, q.x + .0001); 
  return (edge(a, h) - norm(q)) * unit(h);
}`;

/**
 * The rim is so many sheets of fire fanned out round the hole's edge, from `fan` rad towards whoever looks to as much away from him, so that it has a body from the side too.
 * How far it reaches out, how far its inner wall goes back and how thick the glowing edge is, u; `edge`: where on a sheet the hole's edge lies.
 */
const RIM = { sheets: 7, fan: 1.45, out: 1.35, back: 0.7, thick: 0.16, edge: 0.7 } as const;
const RIM_VERT = /* glsl */ `
varying float vD, vA, vL; varying vec3 vAt;
uniform vec3 uCam; uniform mat4 uClip;
${OUTLINE}
void main() {
  float a = position.x, v = position.y, big = mix(.35, 1., smoothstep(.0, .6, uOpen)), u1;
  vec2 h = halfNow(), dir = vec2(cos(a), sin(a) / 1.15); u1 = unit(h);
  float out1 = max(0., 1. - v / ${RIM.edge.toFixed(2)}), in1 = max(0., v - ${RIM.edge.toFixed(2)}) / ${(1 - RIM.edge).toFixed(2)};
  vD = out1 * out1 * ${RIM.out.toFixed(2)} - in1; vA = a;
  vL = position.z; float far1 = max(0., vD) * big, way = vL * ${RIM.fan.toFixed(2)} + (vnoise(vec2(a * 2.1 + uSeed + vL * 5., uT * .5)) - .5) * .7, thick = ${RIM.thick.toFixed(2)} * mix(.4, 1., big) * (1. - in1);
  vec2 p = dir * h * (edge(a, h) + (far1 * cos(way) - thick * (1. - cos(way)) - .10 * in1) / u1) / norm(dir);
  // it burns upwards, on the sides too
  p.y += far1 * mix(.65, .15, sin(a));
  float z = (far1 + thick) * sin(way) + .05 + (1. - smoothstep(.0, .1, abs(vL))) * ${RIM.thick.toFixed(2)} * exp(-far1 * 3.) * big - in1 * ${RIM.back.toFixed(2)} * big;
  // Arcane bites: it shudders
  z += uFlash * .22 * sin(a * 23. + uT * 60.) * (1. - in1); p.y = max(p.y, .02);
  vAt = vec3(p, z); gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, 1.);
  // what of it lies behind the hole's plane still lies before the camp, which is drawn at that plane
  if (z < .04) { float t = (uCam.z - .04 - .02 * z) / (uCam.z - z); vec4 c = uClip * vec4(uCam + (vAt - uCam) * t, 1.); gl_Position.z = c.z / c.w * gl_Position.w; }
}`;
const RIM_FRAG = /* glsl */ `
varying float vD, vA, vL; varying vec3 vAt; uniform vec3 uCam;
${OUTLINE}
void main() {
  // d: u out from the hole; along it, s. Everything streams outwards, the finer the faster
  float d = vD, s = vA * mix(2.2, 4.2, smoothstep(.8, 3., uHalf.x)) + vL * 23., live = mix(.55, 1., uHeld), warp = vnoise(vec2(s * .9, d * 1.3 - uT * .6)) - .5;
  float n = .52 * vnoise(vec2(s * 1.5 + warp * 1.6, d * 1.1 - uT * .9)) + .30 * vnoise(vec2(s * 3.7 + warp * 2.4, d * 2.1 - uT * 1.6)) + .18 * vnoise(vec2(s * 8.5 + warp * 3., d * 3.6 - uT * 2.6));
  float reach = (.62 + .75 * pow(vnoise(vec2(s * .8 + 3., uT * .33)), 1.5) + .35 * abs(cos(vA)) + .5 * uFlash) * live * smoothstep(.0, .5, uOpen) + .08;
  float dens = n * 1.55 - .20 + .42 * exp(-max(0., d) * 5.) - .62 * max(0., d) / reach, fire = burns(vA), body = smoothstep(.0, .55, dens) * smoothstep(1.32, .95, d);
  // the wall of the tear, thinning to nothing as it goes back
  float wall = d < 0. ? pow(1. + d, 1.7) : 1.; body *= mix(.12, 1., fire) * wall * mix(1., smoothstep(.0, .3, sin(vA)), smoothstep(.0, .12, d)); // (and at the ground)
  float heat = clamp(dens * 1.25, 0., 1.), mid = 1. - smoothstep(.0, .1, abs(vL)), line = mix(.22 * exp(-max(0., d) * 5.), exp(-(d > 0. ? d * 13. : -d * 5.)), mid), glow = exp(-abs(d) * 4.2);
  // threads of it, wandering over the glow
  float thread = exp(-abs(vnoise(vec2(s * 3.4 + warp * 2.2, d * .55 - uT * .5)) - .5) * 26.) * smoothstep(.12, .5, dens) * smoothstep(1., .2, abs(d));
  vec3 smoke = mix(vec3(.022, .006, .060), vec3(.070, .016, .23), heat);
  vec3 lit = vec3(.20, .045, .72) * heat * heat * .8 + vec3(.36, .10, 1.15) * glow * .55 + vec3(.85, .42, 1.5) * line * 1.25 + vec3(.55, .22, 1.2) * thread * .35;
  lit = mix(lit, vec3(.55, .16, 1.4) * (.4 + heat) + vec3(.9, .6, 1.) * line, uFlash * .6);
  // each sheet is a slice of it: thin by itself, and gone where it is looked at along its edge
  float faces = smoothstep(.04, .5, abs(dot(normalize(cross(dFdx(vAt), dFdy(vAt))), normalize(uCam - vAt))));
  float share = mix(.50, .60, mid) * faces; if (d < 0.) share = mid;
  share *= mix(smoothstep(.0, .3, d), 1., mid); body *= share; line *= mix(smoothstep(.0, .3, d), 1., mid);
  float a = body * .86;
  gl_FragColor = vec4(smoke * a + lit * max(body * .8, line * wall * mix(faces, 1., mid)) * live * mix(.3, 1., fire), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/** Sparks that the rim throws off: they drift up and out, winking as they go. `aSeed` one of 0..1 for each. */
const MOTES = 30;
const MOTE_VERT = /* glsl */ `
attribute vec3 aSeed; varying vec2 vUv; varying vec2 vIs;
${OUTLINE}
void main() {
  float n = uT / (1.1 + 1.5 * aSeed.y) + aSeed.x * 9., f = fract(n), it = h21(vec2(floor(n), aSeed.y * 17.)), a = mix(.2, 2.94, it);
  vec2 h = halfNow(), dir = vec2(cos(a), sin(a) / 1.15), p = dir * h * edge(a, h) / norm(dir), away = normalize(dir * vec2(1., 1.4));
  p += away * f * (.6 + 1.1 * aSeed.z) + vec2(.16 * sin(f * 6. + it * 9.) * f, .8 * f * f);
  vec4 m = modelViewMatrix * vec4(p, .1 + .5 * f * (aSeed.x - .2), 1.); m.xy += (uv - .5) * 2. * (.05 + .06 * aSeed.z * aSeed.z) * (1. - .55 * f) * smoothstep(.1, .5, uOpen);
  vUv = uv; vIs = vec2(smoothstep(0., .08, f) * smoothstep(1., .45, f) * (.7 + .3 * sin(uT * 19. + it * 40.)) * mix(.45, 1., uHeld), it); gl_Position = projectionMatrix * m;
}`;
const MOTE_FRAG = /* glsl */ `
varying vec2 vUv; varying vec2 vIs;
void main() {
  float r = length(vUv - .5) * 2., k = smoothstep(1., .0, r), hot = smoothstep(.55, .1, r);
  gl_FragColor = vec4((vec3(.34, .09, 1.05) * k + vec3(.9, .55, 1.3) * hot) * vIs.x, k * .55 * vIs.x);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/** The air round the tear, faintly alight. */
const HALO_FRAG = /* glsl */ `
varying vec2 vUv; varying vec3 vAt;
${OUTLINE}
void main() {
  vec2 h = halfNow(), q = vAt.xy / h; float a = atan(q.y * 1.15, q.x + .0001); float d = (norm(q) - edge(a, h)) * unit(h);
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

/** The sheets the rim is set out on, the middle one last: x the angle round the arch from the ground at the right to the ground at the left, y from its outermost wisps (0) over the hole's edge to the back of its wall (1), which only the middle one has; z its place in the fan, -1 to 1. */
function sheets(): THREE.BufferGeometry {
  const N = 130, S = RIM.sheets, of = [...Array(S).keys()].map((i) => (2 * i) / (S - 1) - 1).sort((a, b) => Math.abs(b) - Math.abs(a));
  return mergeGeometries(of.map((z) => {
    const g = new THREE.PlaneGeometry(1, 1, N, z ? 8 : 14), p = g.attributes.position, most = z ? RIM.edge : 1;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, 0.004 + (p.getX(i) + 0.5) * (Math.PI - 0.008), (p.getY(i) + 0.5) * most, z);
    return g;
  }))!;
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
let shapes: { sheets: THREE.BufferGeometry; motes: THREE.BufferGeometry; smoke: THREE.BufferGeometry; far: THREE.BufferGeometry; flames: THREE.BufferGeometry } | undefined;
const shared = (): NonNullable<typeof shapes> => (shapes ??= { sheets: sheets(), motes: cards(MOTES), smoke: smokeCards(), far: farGeometry(), flames: flameGeometry() });

/** A goblin's hand and arm out of the hole on their left, its fingers hooked round the hole's edge on their right: knuckles out, with pale claws. x runs across the edge, y up, z to whoever looks. */
function handGeometry(tint = 0x70892f, arm: [number, number, number][] = [[-0.66, -0.72, -0.3], [-0.5, -0.36, -0.05], [-0.26, -0.07, 0.1]], grips = false): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], skin = new THREE.Color(tint), deep = new THREE.Color(0x120a20), claw = new THREE.Color(0xe6d9a8);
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
  limb(arm, [0.09, 0.11, 0.13], deep, skin);
  // (first finger to little one, and the thumb under the edge)
  for (const [y, far, lift, thin] of [[0.13, 0.3, 0.1, 1], [0.045, 0.37, 0.03, 1.05], [-0.045, 0.34, -0.05, 1], [-0.125, 0.24, -0.11, 0.85]]) {
    // (closed round it, or laid out over it)
    if (grips) { limb([[-0.14, y * 0.95, 0.13], [0.03, y * 1.1, 0.27], [0.2, y * 1.1, 0.2], [0.24, y * 1.1, 0.02], [0.16, y * 1.1, -0.1]], [0.072 * thin, 0.074 * thin, 0.066 * thin, 0.056 * thin, 0.045 * thin], skin, skin); continue; }
    limb([[-0.12, y * 0.9, 0.15], [0.05, y + lift * 0.3, 0.25], [far - 0.07, y + lift * 0.9, 0.17], [far, y + lift * 1.1, 0.07]], [0.062 * thin, 0.06 * thin, 0.05 * thin, 0.04 * thin], skin, skin);
    limb([[far - 0.01, y + lift * 1.1, 0.085], [far + 0.05, y + lift * 1.2, 0.05], [far + 0.1, y + lift * 1.35, 0.03]], [0.034 * thin, 0.026 * thin, 0.006], claw, claw);
  }
  limb(grips ? [[-0.24, 0.12, 0.12], [-0.12, 0.25, 0.2], [0.05, 0.22, 0.24]] : [[-0.22, 0.1, 0.14], [-0.12, 0.26, 0.15], [-0.01, 0.33, 0.08]], [0.065, 0.055, 0.042], skin, skin);
  return mergeGeometries(parts)!;
}
/** The brute's: how big beside a goblin's hand, how high up the edge each takes hold, u, how far he slips back when he is hit, u, and how far behind the hole he stands as they take hold and once he is close, u. */
const FISTS = { big: 2.1, grips: 0.12, high: [1.55, 1.85], slips: 0.5, stands: [2.3, 1.7] } as const;
/** One of each for every portal's hands. */
const HAND = handGeometry(), FIST = handGeometry(0x6f8238, [[-0.36, -0.3, -0.8], [-0.33, -0.18, -0.3], [-0.26, -0.05, 0.06]], true), HAND_SKIN = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
const swell = (k: number): number => { const e = Math.max(0, Math.min(1, k)); return e * e * (3 - 2 * e); };
/** The hand at portal k with nobody at it, t s by the clock: which edge it is at (-1, 1), how far out it is and how hard it tugs, 0..1. */
export function tugging(k: number, t: number): { side: number; out: number; tug: number } {
  const at = t + k * 2.3, n = Math.floor(at / AJAR.every), s = at - n * AJAR.every;
  return { side: (n + k) % 2 ? 1 : -1, out: swell(s / AJAR.out) * (1 - swell((s - AJAR.gone) / AJAR.out)), tug: Math.max(0, ...AJAR.tugs.map((q) => (s > q && s < q + AJAR.tug ? Math.sin(Math.PI * (s - q) / AJAR.tug) : 0))) };
}

/** How hard portal k still flinches from Arcane that couldn't shut it yet, 1 as it bites to 0; t in ticks. */
export const flinch = (w: World, k: number, t = w.clock[0]): number => Math.max(0, 1 - Math.max(0, t - w.magic!.bit[k]) / T(FLINCH)) ** 2;

/** A goblin on his way out of a portal: how far behind it he is and where along the hole, u; from how far behind it he set out, and the tick the one before him left, which says where he had waited. */
export interface Leaver { s: number; x: number; from: number; n: number }

/** How many may be on their way out at once. */
const LEAVING = 3;
export interface Leaving { n: number; since: number; now: readonly Leaver[] }
/** What the camera sees, and what is round a portal. */
const SEEN = new THREE.Frustum(), CLIP = new THREE.Matrix4(), ROUND = new THREE.Sphere();
export class Tear {
  readonly group = new THREE.Group();
  private readonly u = { uHalf: { value: new THREE.Vector2(1, 1) }, uT: { value: 0 }, uOpen: { value: 0 }, uHeld: { value: 0 }, uFlash: { value: 0 }, uSeed: { value: 0 }, uTorn: { value: 0 }, uCamp: { value: campPicture() }, uTurn: { value: 0 }, uCam: { value: new THREE.Vector3() }, uClip: { value: new THREE.Matrix4() } };
  private readonly strand = [0, 1].map(() => ({ uK: { value: 0 }, uT: { value: 0 } }));
  private readonly look = campMaterials(HOLE, this.u);
  private readonly halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shader(FLAT_VERT, HALO_FRAG, this.u, OVER));
  private readonly spill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shader(FLAT_VERT, SPILL_FRAG, this.u, OVER));
  /** Those on their way out, then those of BEHIND in its order. */
  private readonly line = Array.from({ length: LEAVING + 4 }, () => new THREE.Mesh(new THREE.BufferGeometry(), this.look.figure()));
  readonly strands = this.strand.map((u) => new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0), shader(UV_VERT, STRAND_FRAG, u, { blending: THREE.AdditiveBlending })));
  private readonly hand = new THREE.Mesh(HAND, HAND_SKIN);
  private readonly fists = [-1, 1].map(() => new THREE.Mesh(FIST, HAND_SKIN));
  private made = -1;
  /** How far its holders' hold shows, eased by the frame. */
  private held = 0;
  constructor() {
    const s = shared(), rim = new THREE.Mesh(s.sheets, shader(RIM_VERT, RIM_FRAG, this.u, OVER)), smoke = new THREE.Mesh(s.smoke, shader(SMOKE_VERT, SMOKE_FRAG, this.u, OVER));
    const flames = new THREE.Mesh(s.flames, this.look.flame), motes = new THREE.Mesh(s.motes, shader(MOTE_VERT, MOTE_FRAG, this.u, OVER));
    this.spill.renderOrder = 0; this.halo.renderOrder = 1; flames.renderOrder = 1; rim.renderOrder = 2; motes.renderOrder = 2.2; smoke.renderOrder = 2.4; for (const h of [this.hand, ...this.fists]) h.renderOrder = 2;
    for (const r of this.strands) r.renderOrder = 2;
    this.group.add(new THREE.Mesh(campGeometry(), this.look.camp), new THREE.Mesh(s.far, this.look.far), ...this.line, flames, rim, motes, this.halo, this.spill, smoke, this.hand, ...this.fists);
    for (const m of [...this.group.children, ...this.strands]) m.frustumCulled = false;
  }
  /** Drawn for this camera, at t s by the sim's clock. `out`: who is on his way out of it, the tick the last one set off, and s since. */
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
    this.group.visible = true;
    this.group.position.copy(ground(m.x[k], m.y[k]));
    SEEN.setFromProjectionMatrix(CLIP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); ROUND.center.copy(this.group.position); ROUND.center.y += high / 2; ROUND.radius = Math.max(high / 2 + 3, half + 5);
    if (!SEEN.intersectsSphere(ROUND)) return (this.group.visible = false);
    const fists = k === 1 ? wideFists(w, t * 60 - w.clock[0]) : undefined, on = fists || riftHeld(w, k) ? 1 : 0, q = Math.min(1, s / HEX.haul), hauled = TEAR.rip + (1 - TEAR.rip) * (q * q * (3 - 2 * q)) * (1 - 0.06 * Math.sin(q * 26) * (1 - q));
    this.held = fresh ? on : this.held + (on - this.held) * (1 - Math.exp(-dt * 5));
    const shut = st === RIFT.shut ? s / TEAR.shuts : 0, bitten = st === RIFT.shut ? 0 : flinch(w, k, t * 60);
    const pull = tugging(k, t);
    this.u.uHalf.value.set(half, high); this.u.uT.value = t; this.u.uSeed.value = k * 1.37 + 0.4;
    this.u.uOpen.value = st === RIFT.rip ? TEAR.rip : st === RIFT.hauling ? hauled : st === RIFT.shut ? (1 - shut) ** 2 : (AJAR.open + (1 - AJAR.open) * this.held + AJAR.gives * pull.out * pull.tug * (1 - this.held)) * (1 - 0.4 * bitten);
    this.u.uTorn.value = k === 1 ? wideTorn(w, t * 60 - w.clock[0]) : 0;
    this.u.uHeld.value = st === RIFT.shut ? 1 : this.held; this.u.uFlash.value = st === RIFT.shut ? 1 - shut * shut : 0.75 * bitten;
    this.group.rotation.y = Math.PI / 2 - m.face[k] * TAU; this.u.uTurn.value = -Math.atan2(Math.sin(this.group.rotation.y), Math.cos(this.group.rotation.y)) * CAMP.turns;
    const grips = st === RIFT.open ? pull.out * (1 - this.held) : 0;
    this.hand.visible = grips > 0.02;
    if (this.hand.visible) { this.hand.position.set(pull.side * (half * this.u.uOpen.value * 0.98 - 0.62 - 0.4 * (1 - grips)), high * 0.36, 0.3); this.hand.scale.set(pull.side * grips, grips, grips); }
    this.grip(fists, half * this.u.uOpen.value, dt, t);
    this.group.updateMatrixWorld();
    this.group.worldToLocal(this.u.uCam.value.setFromMatrixPosition(cam.matrixWorld)); this.u.uClip.value.copy(CLIP).multiply(this.group.matrixWorld);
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
  /** How far his fists are out of the hole, eased by the frame: he loses hold for a moment when he is hit. */
  private hold = 0;
  /** The brute's fists on both edges, `half` u from the middle: they catch it, shake with the strain, haul harder and harder, and go with it as it tears. */
  private grip(f: ReturnType<typeof wideFists>, half: number, dt: number, t: number): void {
    const there = !!f && f.out < 0.9, s = f?.t ?? 0, tears = f ? f.out : 0;
    this.hold = there ? this.hold + ((f.shaken ? 0.45 : 1) - this.hold) * (1 - Math.exp(-dt * (f.shaken ? 18 : 9))) : 0;
    this.fists.forEach((m, n) => {
      const side = n ? 1 : -1, out = this.hold * swell((s + tears * 9 - 0.1 - 0.16 * n) / 0.16) * (1 - swell((tears - 0.6) / 0.3));
      m.visible = there && out > 0.02;
      if (!m.visible) return;
      const strain = 0.03 * Math.sin(t * 43 + n * 2) + 0.1 * Math.max(0, Math.sin(t * 5.2 + n * 0.7)) ** 3, k = FISTS.big * (0.7 + 0.3 * out);
      m.position.set(side * (half - FISTS.grips + strain - FISTS.slips * (1 - out)), FISTS.high[n] + 0.02 * Math.sin(t * 37 + n), 0.3 * out);
      m.rotation.z = side * -0.12; m.scale.set(side * k, k, k);
    });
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
      place.makeRotationY(face - this.u.uTurn.value * (1 - swell((s - 0.5) / 2.5))).scale(BIG.setScalar(big)).setPosition(x * cos, up, x * sin - s);
    };
    // while the brute holds it there is nobody else at it, and he is a shadow with eyes
    if (this.hold > 0) { put(all.brute, 0, FISTS.stands[0] + (FISTS.stands[1] - FISTS.stands[0]) * this.hold + 0.06 * Math.sin(t * 5.2), 0.05 * Math.sin(t * 2.3)); return; }
    const side = (n: number): number => ((((n * 0.618 + k * 0.37) % 1 + 1) % 1) * 2 - 1) * wide, frame = (g: readonly THREE.BufferGeometry[], u: number): THREE.BufferGeometry => g[((Math.floor(u * STEPS) % STEPS) + STEPS) % STEPS];
    for (const o of out.now.slice(-LEAVING)) if (o.s > STEP.shows) {
      const x = side(o.n) * 0.6 + 0.2 * wide;
      put(frame(all.run, o.s / 1.9), x + (o.x - x) * Math.min(1, 1 - (o.s - STEP.shows) / o.from), o.s, 0);
    }
    const n = out.n, s = nextOne(out.since), waits = s <= B.next.to + 0.02, x = side(n) * 0.6 + 0.2 * wide;
    put(waits ? all.shove[0] : frame(all.run, s / 1.9), x, s + (waits ? 0.1 * Math.sin(t * 3.1) : 0), 0.12 * Math.sin(t * 1.3 + n), 1, waits ? 0.05 * Math.abs(Math.sin(t * 6.2)) : 0);
    const push = Math.max(0, Math.sin(t * B.shover.often + k)) ** 2;
    put(all.shove[push > 0.4 ? 1 : 0], B.shover.at[0] * wide, B.shover.at[1] - B.shover.lunges * push, 0.45, 1.06);
    const run = B.crate.to - B.crate.from, walked = (t * B.crate.pace + k * 3) % (2 * run), back = walked > run;
    put(frame(all.haul, (walked / 1.5) % 1), back ? B.crate.to - (walked - run) : B.crate.from + walked, B.crate.at, back ? -Math.PI / 2 : Math.PI / 2, 0.96);
    put(all.warm[0], B.warm[0], B.warm[1], Math.PI - 0.55 + 0.1 * Math.sin(t * 0.9), 1.02);
  }
}
const BIG = new THREE.Vector3();
