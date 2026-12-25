/**
 * What lies behind a portal (portal.ts): the warband's camp in the dusk, a little place of its own that really stands there, so that
 * near and far part as the camera moves. The painted camp (camp.jpg) closes it off at the far end.
 *
 * The camp is laid out flat (x to the right, y up, -z away from whoever looks in, u, the threshold at 0) and its ground falls away
 * behind the threshold (CAMP.falls): the game looks steeply down, and over level ground it would see nothing but the first few steps.
 * It is turned towards the camera, which never turns, whichever way the portal faces: seen from the side, too, you look into the camp.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { instance, model, pose, type LivePose } from '../art/model-pose';

/** The slope behind the threshold: how steep it gets (radians), and over how many u; how far the camp goes on before the painting, u; how much of the way to the camera it is turned. */
export const CAMP = { falls: 0.7, over: 3.2, far: 27, turns: 0.85, goblin: 17 / 16 } as const;
/** Its fires: across, away, and how big. The first few light what stands near them. */
const FIRES = [[1.6, 5.9, 1], [-3.4, 12.2, 0.95], [4.6, 18, 1.1]] as const;

export const CAMP_GLSL = /* glsl */ `
const float FALLS = ${CAMP.falls.toFixed(3)}, OVER = ${CAMP.over.toFixed(2)};
/** From the camp laid out flat to where it stands: its ground bends down behind the threshold, and what stands on it stays square to it. */
uniform float uTurn;
vec3 turned(vec3 p) { float c = cos(uTurn), s = sin(uTurn); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }
vec3 bend(vec3 p) {
  float s = -p.z; if (s <= 0.) return turned(p);
  float R = OVER / FALLS, f = min(s, OVER) / R, on = max(0., s - OVER);
  return turned(vec3(p.x, -R * (1. - cos(f)) - on * sin(FALLS) + p.y * cos(f), -R * sin(f) - on * cos(FALLS) - p.y * sin(f)));
}`;

const VERT = /* glsl */ `
attribute vec4 color; varying vec3 vFlat, vN, vCol, vLocal; varying float vGlow;
uniform mat4 uAt;
${CAMP_GLSL}
void main() {
  vec3 p = (uAt * vec4(position, 1.)).xyz; vFlat = p; vN = mat3(uAt) * normal; vCol = color.rgb; vGlow = color.a;
  vLocal = bend(p); gl_Position = projectionMatrix * modelViewMatrix * vec4(vLocal, 1.);
}`;
/** `hole` is portal.ts's outline (HOLE_GLSL); it says where a look through the portal goes in, and how deep the picture lies there. */
const frag = (hole: string, body: string): string => /* glsl */ `
varying vec3 vFlat, vN, vCol, vLocal; varying float vGlow;
${hole}
void main() {
  float in1 = lookIn(vLocal);
  if (in1 < 0.) discard;
  ${body}
  // the rim's own shade on what lies right behind it, and Arcane's flash through all of it
  col *= mix(.5, 1., smoothstep(0., .45, in1));
  col = mix(col * mix(.42, 1., uHeld), vec3(.34, .05, .95), uFlash * .85);
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const LIT = /* glsl */ `
  // (the first steps still have the court's light on them)
  vec3 n = normalize(vN), col = vCol * (vec3(.17, .16, .31) * (.75 + .35 * n.y) + vec3(.30, .17, .16) * max(0., dot(n, vec3(-.25, .35, -.9))));
  ${FIRES.map(([x, s, k], i) => `{ vec3 to = vec3(${x.toFixed(2)}, .75, ${(-s).toFixed(2)}) - vFlat; float d2 = dot(to, to), b = ${k.toFixed(2)} * (.8 + .4 * vnoise(vec2(uT * 6. + ${i}7., ${i}.)));
    col += vCol * vec3(3.3, 1.5, .48) * b * (.25 + .75 * max(0., dot(n, normalize(to)))) * 5. / (4. + d2 * 1.5); }`).join('\n  ')}
  col += vCol * vGlow * vec3(3., 1.1, .3) * (.8 + .4 * vnoise(vec2(uT * 3., vFlat.x * 4.)));
  // the haze of the dusk between
  col += vCol * vec3(.62, .46, .34) * exp(min(0., vFlat.z) * 1.1);
  col = mix(vec3(.085, .062, .135), col, exp(-max(0., -vFlat.z - 5.) * .036));`;
/** Whoever climbs up from the camp has its fires behind him: dark at first, then lit as he comes to the threshold. */
const CLIMBS = /* glsl */ `
  col = mix(col, vCol * vec3(.62, .50, .46), exp(min(0., vFlat.z) * 1.3)) * mix(.34, 1., exp(min(0., vFlat.z + .4) * .8));
  col += vec3(1.1, .42, .12) * pow(max(0., 1. - abs(n.z)), 3.) * (1. - exp(min(0., vFlat.z) * .8)) * .22;`;
const FAR = /* glsl */ `
  vec2 at = vec2(vCol.x, vCol.y);
  vec3 col = texture2D(uCamp, at).rgb * vec3(.95, .85, 1.05);`;

class Build {
  readonly parts: THREE.BufferGeometry[] = [];
  private seed = 1;
  rnd(): number { const v = Math.sin((this.seed += 1) * 127.1) * 43758.5453; return v - Math.floor(v); }
  /** A shape in one colour, a little uneven from corner to corner. */
  add(g: THREE.BufferGeometry, hex: number, uneven = 0.14, glow = 0): THREE.BufferGeometry {
    const flat = g.index ? g.toNonIndexed() : g, n = flat.attributes.position.count, c = new THREE.Color(hex), out = new Float32Array(n * 4);
    for (let i = 0; i < n; i += 3) { const k = 1 + (this.rnd() - 0.5) * 2 * uneven; for (let j = i; j < i + 3; j++) out.set([c.r * k, c.g * k, c.b * k, glow], j * 4); }
    flat.setAttribute('color', new THREE.BufferAttribute(out, 4)); flat.deleteAttribute('uv'); flat.computeVertexNormals();
    this.parts.push(flat); return flat;
  }
  /** A pole from a to b. */
  pole(a: THREE.Vector3, b: THREE.Vector3, r: number, hex: number, tip = r): void {
    const run = b.clone().sub(a), g = new THREE.CylinderGeometry(tip, r, run.length(), 5, 1);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), run.clone().normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    this.add(g, hex);
  }
  done(): THREE.BufferGeometry { return mergeGeometries(this.parts)!; }
}
const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** A patched ridge tent, its open end to +z: hides sagging between crossed poles. */
function tent(b: Build, x: number, s: number, turn: number, size: number): void {
  const own = new Build(), W = 1.35, H = 2.1, D = 1.7, N = 6, M = 5, hides = [0x8a6048, 0x76503f, 0x9a7355, 0x6d4a44, 0x84594f];
  const at = (side: number, i: number, j: number): THREE.Vector3 => {   // i down from the ridge, j from front to back
    const d = i / N, z = D * (1 - 2 * j / M), sag = 0.16 * Math.sin(Math.PI * j / M) * (1 - d * 0.6), out = Math.sin(Math.PI * d) * -0.16;
    return v(side * (W * d + out * 0.8), H * (1 - d) - sag + out * 0.4 + (i === N ? 0.03 : 0), z + (i === N ? 0.12 * Math.sin(j * 7 + side) : 0));
  };
  for (const side of [-1, 1]) for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const q = [at(side, i, j), at(side, i + 1, j), at(side, i + 1, j + 1), at(side, i, j + 1)], g = new THREE.BufferGeometry();
    if (side < 0) q.reverse();
    g.setFromPoints([q[0], q[1], q[2], q[0], q[2], q[3]]);
    own.add(g, hides[Math.floor(own.rnd() * hides.length)], 0.08);
  }
  // the dark inside, and the flaps drawn back from it
  own.add(new THREE.BufferGeometry().setFromPoints([v(-W * 0.93, 0, D * 0.8), v(W * 0.93, 0, D * 0.8), v(0, H * 0.9, D * 0.8)]), 0x140c12, 0);
  own.add(new THREE.BufferGeometry().setFromPoints([v(W * 0.93, 0, -D * 0.9), v(-W * 0.93, 0, -D * 0.9), v(0, H * 0.9, -D * 0.9)]), 0x5a3d38, 0.05);
  for (const side of [-1, 1]) {
    const f = [v(0, H * 0.97, D), v(side * W, 0.02, D), v(side * W * 0.42, 0.02, D + 0.18), v(side * W * 0.2, H * 0.5, D + 0.1)], q = side > 0 ? [0, 3, 1, 3, 2, 1] : [0, 1, 3, 3, 1, 2];
    own.add(new THREE.BufferGeometry().setFromPoints(q.map((i) => f[i])), 0x8d6650, 0.06);
  }
  for (const z of [D + 0.05, -D - 0.05]) for (const side of [-1, 1]) own.pole(v(side * W * 1.08, 0, z), v(-side * 0.24, H * 1.2, z), 0.06, 0x3d2a20, 0.045);
  own.pole(v(0, H, D + 0.3), v(0, H, -D - 0.3), 0.05, 0x3d2a20);
  const g = own.done(); g.scale(size, size, size).rotateY(turn).translate(x, 0, -s); b.parts.push(g);
}
/** Sharpened stakes from one point to another, leaning anyhow. */
function stakes(b: Build, x0: number, s0: number, x1: number, s1: number): void {
  const n = Math.max(2, Math.round(Math.hypot(x1 - x0, s1 - s0) / 0.34));
  for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * i / n, z = -(s0 + (s1 - s0) * i / n), h = 1 + b.rnd() * 0.6, lx = (b.rnd() - 0.5) * 0.3, lz = (b.rnd() - 0.5) * 0.25 + 0.12;
    b.pole(v(x, -0.1, z), v(x + lx, h, z + lz), 0.12, 0x5e4130, 0.1);
    b.pole(v(x + lx, h, z + lz), v(x + lx * 1.25, h + 0.3, z + lz * 1.25), 0.1, 0xa98a62, 0.005);
  }
  b.pole(v(x0, 0.55, -s0 + 0.16), v(x1, 0.6, -s1 + 0.16), 0.05, 0x4a3326);
}
/** Someone sitting by a fire, facing it. */
function sitting(b: Build, x: number, s: number, turn: number, size: number): void {
  const own = new Build(), skin = 0x4d6124, rag = 0x4a3324;
  const ball = (r: [number, number, number], at: [number, number, number], hex: number, lean = 0): void => { own.add(new THREE.IcosahedronGeometry(1, 1).scale(...r).rotateX(lean).translate(...at), hex, 0.06); };
  ball([0.27, 0.36, 0.23], [0, 0.4, -0.04], skin, 0.3); ball([0.31, 0.17, 0.28], [0, 0.17, 0], rag);
  ball([0.24, 0.21, 0.22], [0, 0.86, 0.1], skin); ball([0.05, 0.05, 0.12], [0, 0.83, 0.33], skin); ball([0.12, 0.13, 0.1], [0, 1.05, 0], 0x2c1c1a);
  for (const side of [-1, 1]) {
    own.pole(v(side * 0.16, 0.9, 0.05), v(side * 0.56, 1.05, -0.08), 0.1, skin, 0.005);
    own.pole(v(side * 0.22, 0.2, 0.05), v(side * 0.3, 0.42, 0.42), 0.09, skin); own.pole(v(side * 0.3, 0.42, 0.42), v(side * 0.26, 0.03, 0.56), 0.07, skin);
    own.pole(v(side * 0.26, 0.62, 0), v(side * 0.3, 0.42, 0.34), 0.07, skin); own.pole(v(side * 0.3, 0.42, 0.34), v(side * 0.1, 0.5, 0.55), 0.06, skin);
  }
  const g = own.done(); g.scale(size, size, size).rotateY(turn).translate(x, 0, -s); b.parts.push(g);
}
function fireplace(b: Build, x: number, s: number, k: number): void {
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; b.pole(v(x + Math.cos(a) * 0.62 * k, 0.05, -s + Math.sin(a) * 0.62 * k), v(x - Math.cos(a) * 0.05, 0.5 * k, -s - Math.sin(a) * 0.05), 0.08 * k, 0x3a2219); }
  for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2; b.add(new THREE.IcosahedronGeometry(0.17 * k * (0.7 + b.rnd() * 0.6), 0).translate(x + Math.cos(a) * 0.95 * k, 0.05, -s + Math.sin(a) * 0.95 * k), 0x6b5d5c); }
  b.add(new THREE.CircleGeometry(0.6 * k, 10).rotateX(-Math.PI / 2).translate(x, 0.07, -s), 0xb0502a, 0.4, 1);
}
/** A long rag, torn to points at its end, hanging from its left upper corner. */
function rag(b: Build): THREE.BufferGeometry {
  const P: THREE.Vector3[] = [], at = (i: number, y: number): THREE.Vector3 => v(i * 0.17, -y * (1 + 0.05 * i), 0.12 * Math.sin(i * 1.4 + y * 2));
  for (let i = 0; i < 5; i++) { const end = 1 + b.rnd() * 0.9; P.push(at(i, 0), at(i, 0.9), at(i + 1, 0.9), at(i, 0), at(i + 1, 0.9), at(i + 1, 0), at(i, 0.9), at(i + 0.5, end), at(i + 1, 0.9)); }
  return new THREE.BufferGeometry().setFromPoints(P);
}
/** The trodden ground from the threshold to the painting. */
function ground(b: Build): void {
  const g = new THREE.PlaneGeometry(44, CAMP.far + 8, 44, 40).rotateX(-Math.PI / 2).translate(0, 0, -(CAMP.far + 8) / 2 + 6), p = g.attributes.position;
  const hump = (x: number, z: number): number => 0.5 * Math.sin(x * 0.61 + z * 0.33) + 0.5 * Math.sin(z * 0.83 - x * 0.27 + 2);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), s = -p.getZ(i); p.setY(i, (0.1 * hump(x, s) - 0.05) * Math.max(0, Math.min(1, s / 4)) + Math.max(0, Math.abs(x) - 9) * 0.12); }
  b.add(g, 0x655048, 0.1);
}

let camp: THREE.BufferGeometry | undefined;
/** Everything that stands still, one shape for all portals. */
export function campGeometry(): THREE.BufferGeometry {
  if (camp) return camp;
  const b = new Build();
  ground(b);
  for (const t of [[-4.7, 9.2, 0.5, 1.15], [6.2, 9.6, -0.6, 1.2], [-8.6, 13.5, 0.7, 1.25], [2.9, 14.6, -0.2, 1.2], [9.4, 15.5, -0.5, 1.2], [-4.6, 19.5, 0.3, 1.3], [7.6, 21.5, -0.3, 1.3], [-11, 21, 0.6, 1.3]] as [number, number, number, number][]) tent(b, ...t);
  stakes(b, -3.3, 4.2, -6.4, 5.2); stakes(b, 4.1, 4.3, 7.2, 5.6); stakes(b, 2, 11.4, 4.2, 11.9); stakes(b, -9, 16.4, -5.6, 16.9);
  for (const [x, s, k] of FIRES) fireplace(b, x, s, k);
  const [fx, fs] = FIRES[0];
  for (const a of [0.5, 2.5, 3.9]) sitting(b, fx + Math.sin(a) * 1.6, fs - Math.cos(a) * 1.6, a + Math.PI, 1.05);
  for (const a of [1.2, 2.9, 5]) sitting(b, FIRES[1][0] + Math.sin(a) * 1.6, FIRES[1][1] - Math.cos(a) * 1.6, a + Math.PI, 1.05);
  // a rag on a pole, and what the warband has carried off
  b.pole(v(-1.5, 0, -13), v(-1.4, 4.4, -13), 0.07, 0x3d2a20);
  b.add(rag(b).translate(-1.38, 4.2, -12.95), 0x7a2630, 0.12);
  for (const [x, s, k] of [[-2.7, 6.6, 0.7], [-2.1, 7.1, 0.55], [-2.55, 6.7, 0.5]]) b.add(new THREE.BoxGeometry(k, k, k).rotateY(x * 3).translate(x, k / 2 + (k === 0.5 ? 0.7 : 0), -s), 0x7d5b36);
  return (camp = b.done());
}

/** The painting at the far end, its horizon a little over the ground there: its colours are where in the picture each corner is. */
export function farGeometry(): THREE.BufferGeometry {
  const W = 58, H = W / 1.792, from = 0.58, g = new THREE.PlaneGeometry(W, H * (1 - from), 1, 1).translate(0, H * (1 - from) / 2 - 1.6, -CAMP.far), uv = g.attributes.uv, c = new Float32Array(16);
  for (let i = 0; i < 4; i++) c.set([uv.getX(i), from + uv.getY(i) * (1 - from), 0, 0], i * 4);
  g.setAttribute('color', new THREE.BufferAttribute(c, 4)); g.deleteAttribute('uv'); return g;
}
/** The tongues of every fire: cards that turn to the camera in the shader. uv.x, uv.y over the card; `aAt` where it burns (flat) and how big. */
export function flameGeometry(): THREE.BufferGeometry {
  const P: number[] = [], A: number[] = [], U: number[] = [], S: number[] = [];
  const card = (x: number, s: number, k: number, seed: number): void => { for (const [u, w] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { P.push(0, 0, 0); U.push(u, w); A.push(x, 0.05, -s, k); S.push(seed); } };
  FIRES.forEach(([x, s, k], i) => { card(x, s, k, i * 3.7 + 1); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('aAt', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(S, 1));
  return g;
}
const FLAME_VERT = /* glsl */ `
attribute vec4 aAt; attribute float aSeed; varying vec2 vUv; varying vec3 vLocal; varying float vSeed;
${CAMP_GLSL}
void main() {
  vUv = uv; vSeed = aSeed; float wide = 3.4 * aAt.w, high = 3.4 * aAt.w;
  vec3 foot = bend(aAt.xyz), up = normalize(bend(aAt.xyz + vec3(0., 1., 0.)) - foot);
  vLocal = foot + turned(vec3(1., 0., 0.)) * (uv.x - .5) * wide + up * (uv.y - .22) * high;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vLocal, 1.);
}`;
const flameFrag = (hole: string): string => /* glsl */ `
varying vec2 vUv; varying vec3 vLocal; varying float vSeed;
${hole}
void main() {
  if (lookIn(vLocal) < 0.) discard;
  vec2 p = vec2((vUv.x - .5) * 2.6, (vUv.y - .22) * 1.75);
  float lick = vnoise(vec2(p.x * 3.2 + vSeed, p.y * 2.6 - uT * 3.4)) + .5 * vnoise(vec2(p.x * 7. - vSeed, p.y * 5. - uT * 5.6));
  float w = .42 * (1. - smoothstep(-.1, 1.05, p.y)) * smoothstep(-.16, .1, p.y + .06), body = w - abs(p.x + (lick - .75) * .34 * p.y) + (lick - .75) * .22 * smoothstep(.1, .6, p.y);
  float f = smoothstep(0., .16, body), core = smoothstep(.12, .34, body), halo = exp(-dot(p - vec2(0., .2), p - vec2(0., .2)) * 5.) * .5;
  halo *= smoothstep(0., .2, min(min(vUv.x, 1. - vUv.x), min(vUv.y, 1. - vUv.y)));
  vec3 col = mix(vec3(1.5, .34, .05), vec3(2.6, 1.7, .55), core) * f + vec3(1., .33, .07) * halo * (.8 + .4 * vnoise(vec2(uT * 6., vSeed)));
  gl_FragColor = vec4(col * mix(.42, 1., uHeld) * (1. - uFlash * .8), f);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The goblins behind the threshold, each in a few moments of what they do: running, shoving to get past, hauling a crate, warming their hands (vertex colours from their own picture). */
export interface Folk { run: THREE.BufferGeometry[]; shove: THREE.BufferGeometry[]; haul: THREE.BufferGeometry[]; warm: THREE.BufferGeometry[]; brute: THREE.BufferGeometry }
/** The brute behind the wide portal: how high and how far he ducks under its edge, u, how much of his own colour shows and at most how light it is, and his eyes, as shares of his height: from the middle, and up. */
const BRUTE = { high: 3.5, stoops: 0.75, dark: 0.2, most: 0.045, eyes: [0.05, 0.81] } as const;
let folk: Folk | undefined, baking: Generator<undefined, Folk> | undefined;
export const STEPS = 6;
/** Null until they are ready: their model has to be here, and each call after that bakes one of their moments, so that no frame has to bake them all. */
export function goblinFolk(): Folk | null {
  if (folk) return folk;
  const m = model('raider-hooded'), big = model('chieftain');
  if (!m || !big) return null;
  const next = (baking ??= bakeFolk(m, big)).next();
  return next.done ? (folk = next.value) : null;
}
function* bakeFolk(raider: NonNullable<ReturnType<typeof model>>, chieftain: typeof raider): Generator<undefined, Folk> {
  const pictures = new Map<THREE.Texture | null, ReturnType<typeof picture>>(), seen = (t: THREE.Texture | null): ReturnType<typeof picture> => { if (!pictures.has(t)) pictures.set(t, picture(t)); return pictures.get(t)!; };
  let one = instance('raider-hooded', raider, 'original'), m = raider; const p = new THREE.Vector3(), c = new THREE.Color();
  const bake = (move: 'walk' | 'run', k: number, held: Partial<LivePose> = {}, crate = false): THREE.BufferGeometry => {
    pose(one, m, { move, t: m.meta.clips[move].duration * k / STEPS, face: Math.PI / 2, flash: false, ...held }); one.root.updateMatrixWorld(true);
    const parts: THREE.BufferGeometry[] = [];
    one.root.traverseVisible((o) => {
      const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
      const g = mesh.geometry, n = g.attributes.position.count, at = new Float32Array(n * 3), col = new Float32Array(n * 4), mat = mesh.material as THREE.MeshStandardMaterial, look = seen(mat.map), uv = g.attributes.uv;
      for (let i = 0; i < n; i++) {
        mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld).toArray(at, i * 3);
        c.copy(mat.color ?? c.set(1, 1, 1)); if (look && uv) c.multiply(look(uv.getX(i), uv.getY(i)));
        col.set([c.r, c.g, c.b, 0], i * 4);
      }
      const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(at, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 4));
      out.setIndex(g.index ? g.index.clone() : Array.from({ length: n }, (_, i) => i)); out.computeVertexNormals(); parts.push(out);
    });
    if (crate) {
      const box = new Build(); box.add(new THREE.BoxGeometry(0.95, 0.7, 0.7).translate(0, 1.05, 0.72), 0x8a683d, 0.1);
      for (const x of [-0.36, 0.36]) box.add(new THREE.BoxGeometry(0.1, 0.76, 0.76).translate(x, 1.05, 0.72), 0x4f3822, 0.05);
      const g = box.done(); g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i)); parts.push(g);
    }
    return mergeGeometries(parts)!;
  };
  const made: Omit<Folk, 'brute'> = { run: [], shove: [], haul: [], warm: [] };
  for (let k = 0; k < STEPS; k++) { made.run.push(bake('run', k)); yield; made.haul.push(bake('walk', k, { reach: [1, 1, 0], stoop: -0.15 }, true)); yield; }
  made.shove.push(bake('walk', 0, { reach: [1, 0.7, 0.9], stoop: 0.25 })); yield;
  made.shove.push(bake('walk', 2, { reach: [0.6, 1, 0.35], stoop: 0.5 })); yield;
  made.warm.push(bake('walk', 0, { reach: [1, 1, -0.1], stoop: 0.2 })); yield;
  // the brute who holds the wide one: a dark shape, as high as he will be
  one = instance('chieftain', chieftain, 'original'); m = chieftain;
  const body = bake('walk', 0), at = body.attributes.position, col = body.attributes.color, v = new THREE.Vector3(), high = new THREE.Box3().setFromBufferAttribute(at as THREE.BufferAttribute).max.y, size = BRUTE.high / high / CAMP.goblin;
  let front = 0;
  for (let i = 0; i < col.count; i++) {
    col.setXYZ(i, ...([col.getX(i), col.getY(i), col.getZ(i)].map((c) => Math.min(BRUTE.most, c * BRUTE.dark)) as [number, number, number])); v.fromBufferAttribute(at, i);
    if (Math.abs(v.x) < high * 0.08 && Math.abs(v.y - high * BRUTE.eyes[1]) < high * 0.03) front = Math.max(front, v.z);
  }
  // his eyes, alight, on the front of his face
  const eyes = [-1, 1].map((x) => {
    const g = new THREE.SphereGeometry(high * 0.018, 8, 6).scale(1.3, 0.8, 1).translate(x * high * BRUTE.eyes[0], high * BRUTE.eyes[1], front); g.deleteAttribute('uv');
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [0.9, 0.75, 0.4, 2]).flat(), 4)); return g;
  });
  return { ...made, brute: mergeGeometries([body, ...eyes])!.scale(size, size, size).translate(0, -BRUTE.stoops / CAMP.goblin, 0) };
}
/** A texture's colour at a point of it, read off a small copy; null for none that can be read. */
function picture(t: THREE.Texture | null): ((u: number, v: number) => THREE.Color) | null {
  if (!t?.image) return null;
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d', { willReadFrequently: true })!; g.drawImage(t.image as CanvasImageSource, 0, 0, N, N);
  const px = g.getImageData(0, 0, N, N).data, c = new THREE.Color(), wrap = (k: number): number => Math.min(N - 1, Math.floor((k - Math.floor(k)) * N));
  return (u, w) => { const i = (wrap(t.flipY ? 1 - w : w) * N + wrap(u)) * 4; return c.setRGB(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255, THREE.SRGBColorSpace); };
}

/** The camp's materials for one portal, on that portal's own uniforms and outline. */
export function campMaterials(hole: string, u: Record<string, THREE.IUniform>): { camp: THREE.ShaderMaterial; far: THREE.ShaderMaterial; flame: THREE.ShaderMaterial; figure: () => THREE.ShaderMaterial } {
  const still = { value: new THREE.Matrix4() }, solid = (body: string, at: THREE.IUniform): THREE.ShaderMaterial => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag(hole, body), uniforms: { ...u, uAt: at }, side: THREE.DoubleSide });
  return {
    camp: solid(LIT, still), far: solid(FAR, still), figure: () => solid(LIT + CLIMBS, { value: new THREE.Matrix4() }),
    // (laid over what is behind it as light, its body a little solid)
    flame: new THREE.ShaderMaterial({ vertexShader: FLAME_VERT, fragmentShader: flameFrag(hole), uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }),
  };
}
