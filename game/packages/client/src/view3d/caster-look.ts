/**
 * The goblins who cast, as seen (sim casters.ts): each one's element glowing in the crook of his staff, brighter as he
 * casts; the ground that Fire has marked, until it burns; and the violet ring that Arcane leaves round one it has undone.
 * By their trades (sim trades.ts) Fire marks a line instead, where his wall will stand, and Cold lets go of a cloud of frost.
 * His frost and his mending are the wizards' own effects (fx/foe-casts.ts), his glass is a shaman's (enemy-magic.ts).
 * why: design/2026-12-24-casters-that-cast
 */
import * as THREE from 'three';
import { CASTER, EL, EV, MAX_BODIES, MAX_SEATS, TRADE, callsBones, castRule, castSpec, castTime, cloudOf, elementOf, paneOf, placeRadius, plies, riftHeldBy, wallDrawn, type World } from '@wizard-sim/sim';
import { CALL } from '../call-times';
import { crooks } from './fx/foe-casts';
import type { BodyFx } from './fx/infusion';
import { TickList } from './fx/tick-list';
import { HASH } from './portal';

type Ground = (x: number, y: number) => THREE.Vector3;

/** What glows in his staff, by element: strong enough to tell the four apart on pale stone. Violet as he is undone. */
const GLOW: Readonly<Record<number, readonly [number, number, number]>> = { [EL.fire]: [1, 0.3, 0.03], [EL.cold]: [0.2, 0.66, 1], [EL.life]: [0.22, 0.92, 0.2], [EL.shield]: [0.62, 1, 0.84], [EL.arcane]: [0.62, 0.18, 1] };
const MANY = 16, MARKS = 4, RINGS = 4, CLOUDS = 4, PUFFS = 16, WISPS = 4, TUFTS = 22;
/** s the violet ring takes to be gone. */
const UNDONE = 0.75;

/** Laid over what is there: added alone, light on the evening's pale stone is lost. */
const OVER: THREE.ShaderMaterialParameters = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const OUT = '\n  #include <tonemapping_fragment>\n  #include <colorspace_fragment>\n}';

const GLOW_VERT = /* glsl */ `
attribute float aWho; varying vec2 vUv; varying vec4 vCol; varying float vSeed;
uniform vec4 uAt[${MANY}]; uniform vec4 uCol[${MANY}];   // where it is and how big (u); its colour and how much it casts, 0..1
void main() {
  int k = int(aWho); vec4 at = uAt[k]; vUv = uv * 2. - 1.; vCol = uCol[k]; vSeed = aWho;
  vec4 m = viewMatrix * vec4(at.xyz, 1.); m.xy += vUv * at.w; m.z += .25; gl_Position = projectionMatrix * m;
}`;
const GLOW_FRAG = /* glsl */ `
varying vec2 vUv; varying vec4 vCol; varying float vSeed; uniform float uT;
${HASH}
void main() {
  float r = length(vUv), a = atan(vUv.y, vUv.x), much = vCol.a;
  float beat = .85 + .15 * sin(uT * (5. + 9. * much) + vSeed * 2.1);
  float wisp = vnoise(vec2(a * 2.4 + vSeed * 5., r * 5. - uT * (1.5 + 3. * much)));
  float core = 1. - smoothstep(.10, .24, r), halo = pow(max(0., 1. - r), 2.2) * (.55 + .7 * wisp) * beat;
  // cast, it throws rays
  halo += much * pow(max(0., 1. - r), 1.4) * pow(abs(sin(a * 3. + uT * 1.7)), 14.) * .8;
  gl_FragColor = vec4(vCol.rgb * halo * 1.5 + mix(vCol.rgb, vec3(1.), .5) * core * 1.1, clamp(halo * .75 + core, 0., 1.));${OUT}`;

/** 0 on the cracks between the cells of broken ground, more inside them. */
const EDGE = /* glsl */ `
float edge(vec2 p) {
  vec2 i = floor(p), f = fract(p); float a = 8., b = 8.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), r = g + h22(i + g) - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return sqrt(b) - sqrt(a);
}
`;
/** The warning: scorched stone out to where it will burn, cracks that light up, and a ring of fire that runs out to the rim as the time is up. */
const MARK_VERT = 'varying vec2 vAt; uniform float uR; void main() { vAt = position.xz * uR * 1.25; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * uR * 1.25, position.y, position.z * uR * 1.25, 1.); }';
const MARK_FRAG = /* glsl */ `
varying vec2 vAt; uniform float uR, uK, uT, uSeed;
${HASH}${EDGE}void main() {
  float r = length(vAt), n = vnoise(vAt * 2.3 + uSeed), rag = r + (n - .5) * .35, inside = 1. - smoothstep(uR - .15, uR + .02, rag);
  float run = uR * uK, lit = inside * (1. - smoothstep(run - .1, run + .25, rag));
  float crack = (1. - smoothstep(.02, .12, edge(vAt * 1.25 + uSeed))) * lit, front = exp(-abs(rag - run) * 7.) * step(rag, uR);
  float rim = exp(-abs(rag - uR + .06) * 9.), flick = .75 + .5 * vnoise(vec2(atan(vAt.y, vAt.x) * 5., uT * 7.));
  vec3 fire = vec3(1., .22, .015), hot = vec3(1., .62, .14);
  float in1 = smoothstep(0., .12, uK);
  vec3 col = vec3(.035, .014, .010) * inside * .6 + fire * (rim * (.7 + .6 * uK) * flick + front * 1.1) + mix(fire, hot, uK) * crack * (.6 + 1.1 * uK) + fire * lit * .16 * uK;
  float a = max(inside * (.62 + .16 * uK), max(rim * .95, max(front * .9, crack)));
  gl_FragColor = vec4(col, a) * in1;${OUT}`;

/** Arcane has undone him: a ring runs out to where goblins went down, and his magic goes up in rags. */
const RING_FRAG = /* glsl */ `
varying vec2 vAt; uniform float uR, uK, uT, uSeed;
${HASH}
void main() {
  float r = length(vAt), a = atan(vAt.y, vAt.x), e = 1. - (1. - uK) * (1. - uK) * (1. - uK), run = uR * e;
  float n = vnoise(vec2(a * 3. + uSeed, r * 1.7 - uT * 2.)), d = r - run + (n - .5) * .5;
  float ring = exp(-abs(d) * 5.) + .45 * exp(-max(0., -d) * 1.5) * step(d, 0.) * (.4 + n);
  float k = ring * (1. - uK) * (1. - smoothstep(uR * 1.05, uR * 1.22, r));
  gl_FragColor = vec4(mix(vec3(.45, .12, 1.), vec3(.95, .75, 1.), clamp(ring - .6, 0., 1.)) * k * 1.3, k * .55);${OUT}`;

/** Where a wall of fire will stand, by a trade: the stone darkens along its line, and embers run along it from the middle out. Across uWay (radians), bowed as sim trades.ts has it. */
const WALL_FRAG = /* glsl */ `
varying vec2 vAt; uniform float uK, uT, uSeed, uWay;
${HASH}${EDGE}void main() {
  vec2 dir = vec2(cos(uWay), sin(uWay)), q = vAt + dir * ${TRADE.fire.bow.toFixed(1)}; float r = length(q), a = atan(dir.x * q.y - dir.y * q.x, dot(dir, q)) * ${TRADE.fire.bow.toFixed(1)};
  float n = vnoise(vAt * 2.1 + uSeed), d = abs(r - ${TRADE.fire.bow.toFixed(1)}) + (n - .5) * .35, end = ${(TRADE.fire.long / 2).toFixed(2)};
  float line = (1. - smoothstep(.25, .75, d)) * (1. - smoothstep(end - .5, end + .4, abs(a)));
  float run = end * smoothstep(0., .85, uK), lit = line * (1. - smoothstep(run - .3, run + .1, abs(a)));
  vec2 c = vAt * 1.9 + uSeed + .22 * vec2(vnoise(vAt * 6.), vnoise(vAt * 6. + 9.)); float wide = .03 + .09 * vnoise(vAt * 1.3 - uSeed), open = smoothstep(.34, .5, vnoise(vAt * 1.7 + uSeed * 2.));
  float ember = (1. - smoothstep(wide * .4, wide, edge(c))) * open * smoothstep(.2, .45, vnoise(vAt * 9.) + .25) * (.75 + .25 * sin(uT * 9. + a * 4.)), deep = 1. - smoothstep(.1, .45, edge(c));
  vec3 col = vec3(.03, .010, .006) * line * .5 + mix(vec3(1., .12, .005), vec3(1., .28, .02), uK * uK) * lit * (.10 * uK + ember * (.5 + .8 * uK));
  gl_FragColor = vec4(col, line * (.34 + .18 * uK + .3 * deep) + lit * ember * .3) * smoothstep(0., .15, uK);${OUT}`;

/** The ground under a cloud of frost: rime that fades out towards its rim, with no line round it. uK: how much of it there is. */
const RIME_FRAG = /* glsl */ `
varying vec2 vAt; uniform float uR, uK, uT, uSeed;
${HASH}
void main() {
  float r = length(vAt) / uR, n = vnoise(vAt * 1.7 + uSeed) * .6 + vnoise(vAt * 5.3 - uSeed) * .4;
  float k = (1. - smoothstep(.55, 1.05, r + (n - .5) * .35)) * (.45 + .55 * smoothstep(.35, .7, n)) * uK;
  gl_FragColor = vec4(vec3(.34, .62, .86) * k * .5, k * .55);${OUT}`;

const PUFF_VERT = /* glsl */ `
attribute vec2 aWho; varying vec2 vUv; varying float vSeed, vMuch;
uniform vec4 uAt[${CLOUDS}]; uniform float uT;   // the middle of a cloud on the ground and how much of it there is, 0..1
void main() {
  vec4 at = uAt[int(aWho.x)]; float k = aWho.y, s = fract(k * .618 + aWho.x * .37); vUv = uv * 2. - 1.; vSeed = k + aWho.x * 17.; vMuch = at.w;
  float a = k * 2.4 + uT * (.25 + .3 * s), r = ${TRADE.cold.r.toFixed(1)} * .82 * sqrt((k + .5) / ${PUFFS}.) * (.35 + .65 * at.w);
  vec3 p = at.xyz + vec3(cos(a) * r, .45 + .75 * s + .15 * sin(uT * 1.3 + k), sin(a) * r);
  vec4 m = viewMatrix * vec4(p, 1.); m.xy += vUv * (1.15 + .5 * s); gl_Position = projectionMatrix * m;
}`;
const PUFF_FRAG = /* glsl */ `
varying vec2 vUv; varying float vSeed, vMuch; uniform float uT;
${HASH}
void main() {
  float r = length(vUv), n = vnoise(vUv * 1.6 + vec2(vSeed * 3.1, uT * .5)) * .65 + vnoise(vUv * 3.9 - vec2(uT * .7, vSeed)) * .35;
  float k = pow(max(0., 1. - r), 1.3) * smoothstep(.3, .8, n) * vMuch * .42;
  float glint = smoothstep(.88, .94, vnoise(vUv * 13. + vec2(vSeed, uT * 1.1))) * k * 1.5;
  gl_FragColor = vec4(mix(vec3(.20, .52, .84), vec3(.68, .92, 1.), n) * k + glint, k);${OUT}`;

/** Where a necromancer calls one of the dead up: light that seeps out of the earth between the bones, in patches, with no rim. uK: how far he is. */
const GRAVE_FRAG = /* glsl */ `
varying vec2 vAt; uniform float uR, uK, uT, uSeed;
${HASH}${EDGE}
void main() {
  float r = length(vAt) / uR, n = vnoise(vAt * 2.3 + uSeed + uT * .15) * .6 + vnoise(vAt * 6. - uT * .3) * .4, fall = pow(max(0., 1. - r - (n - .5) * .5), 1.6);
  float crack = (1. - smoothstep(.02, .14, edge(vAt * 2.4 + uSeed))) * fall, beat = .8 + .2 * sin(uT * 6.);
  vec3 col = vec3(.02, .03, .02) * fall + vec3(.10, .62, .34) * (fall * n * .7 + crack * 1.3) * (.35 + .65 * uK) * beat;
  gl_FragColor = vec4(col, fall * .5 + crack * .2);${OUT}`;
/** The light that goes there from his lantern: tufts along a line that wavers, thinner at both ends and drifting to the grave. */
const WISP_VERT = /* glsl */ `
attribute vec2 aWho; varying vec2 vUv; varying float vK, vSeed;
uniform vec4 uFrom[${WISPS}]; uniform vec3 uTo[${WISPS}]; uniform float uT;   // where from and how much of it there is, 0..1; where to
void main() {
  int q = int(aWho.x); float k = fract((aWho.y + .5) / ${TUFTS}. + uT * .22), on = uFrom[q].w; vec3 a = uFrom[q].xyz, b = uTo[q], d = b - a, side = normalize(vec3(-d.z, 0., d.x) + 1e-4);
  float sway = sin(k * 9. - uT * 3. + aWho.x * 2.) * .5 + sin(k * 17. + uT * 2.1) * .25, bow = sin(k * 3.1416);
  vec3 p = mix(a, b, k) + side * sway * bow * .45 + vec3(0., bow * .5, 0.); vUv = uv * 2. - 1.; vSeed = aWho.y; vK = on * smoothstep(0., .12, k) * (1. - smoothstep(.86, 1., k)) * step(k, on * 1.3);
  vec4 m = viewMatrix * vec4(p, 1.); m.xy += vUv * (.16 + .16 * bow); gl_Position = projectionMatrix * m;
}`;
const WISP_FRAG = /* glsl */ `
varying vec2 vUv; varying float vK, vSeed; uniform float uT;
${HASH}
void main() {
  float r = length(vUv), n = vnoise(vUv * 2. + vec2(vSeed * 3.7, uT * 1.3)), k = pow(max(0., 1. - r), 1.5) * (.35 + .9 * n) * vK;
  gl_FragColor = vec4(mix(vec3(.10, .70, .38), vec3(.75, 1., .8), pow(max(0., 1. - r), 4.)) * k, k * .5);${OUT}`;

/** How many squares a patch is across, and how much wider than its circle. */
const CLOTH = { n: 14, wide: 1.25 } as const;
/** A pool of light or scorched ground that lies on the floor like a cloth: on a slope a flat one is half under it. */
class Patch {
  readonly mesh: THREE.Mesh;
  private readonly u = { uR: { value: 1 }, uK: { value: 0 }, uT: { value: 0 }, uSeed: { value: 0 }, uWay: { value: 0 } };
  private readonly at: THREE.BufferAttribute;
  private laid = '';
  constructor(frag: string) {
    const plane = new THREE.PlaneGeometry(2, 2, CLOTH.n, CLOTH.n).rotateX(-Math.PI / 2);
    this.at = plane.attributes.position as THREE.BufferAttribute;
    this.mesh = new THREE.Mesh(plane, new THREE.ShaderMaterial({ vertexShader: MARK_VERT, fragmentShader: frag, uniforms: this.u, ...OVER }));
    this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  show(x: number, y: number, ground: Ground, r: number, k: number, t: number, seed: number, way = 0): void {
    const at = ground(x, y).clone(), key = `${x}/${y}/${r}/${at.y}`;
    this.mesh.visible = true; this.mesh.position.set(at.x, at.y + 0.06, at.z);
    if (key !== this.laid) {
      this.laid = key;
      for (let n = 0; n < this.at.count; n++) this.at.setY(n, ground(x + this.at.getX(n) * r * CLOTH.wide, y + this.at.getZ(n) * r * CLOTH.wide).y - at.y);
      this.at.needsUpdate = true;
    }
    this.u.uR.value = r; this.u.uK.value = k; this.u.uT.value = t; this.u.uSeed.value = seed; this.u.uWay.value = way;
  }
}

/** How far shaman i is into his warning (0..1) and how much of his spell is out (0..1, eased in); null while he casts nothing. */
export function casting(w: World, i: number, alpha = 0): { el: number; warns: number; out: number } | null {
  const t = castTime(w, i, alpha), el = elementOf(w, i);
  if (t === undefined || !el) return null;
  const s = castRule(w, i);
  if (!s) return null;
  return { el, warns: Math.min(1, t / s.warns), out: Math.max(0, Math.min(1, (t - s.warns) / 0.2)) };
}

/** How a goblin who casts stands: Fire's both arms up, then flung out; Cold's staff levelled at you; Life's and Shield's held out to a friend. */
export function castPose(w: World, i: number, base: BodyFx, alpha: number): BodyFx | null {
  const c = casting(w, i, alpha);
  // he carries his glass: bent to it, both arms out, its weight in them
  if (!c && plies(w, i) && paneOf(w, i) >= 0) return { ...base, stoop: 0.3, reach: [1, 1, 0.3 + 0.05 * Math.sin((w.clock[0] + alpha) * 0.13 + i), 0.7] };
  if (!c) return null;
  const k = c.warns * (2 - c.warns), shake = 0.04 * Math.sin((w.clock[0] + alpha) * 0.9 + i);
  if (c.el === EL.fire) return { ...base, stoop: -0.12 * k + 0.5 * c.out, reach: [k, 1, 0.45 + 0.95 * k - 1.15 * c.out + shake, 0.8] };
  if (c.el === EL.cold) return { ...base, stoop: 0.18 + 0.2 * k, reach: [0.85 * k, 1, 0.45 - 0.5 * k + shake * c.out, 0.25] };
  if (c.el === EL.life) return { ...base, stoop: 0.05, reach: [k, 1, 0.45 + 0.25 * k + shake * c.out, 0.5] };
  return { ...base, stoop: 0.3 * k, reach: [k, 1, 0.2 + shake, 0.7] };
}

/** Where on his call (its lantern goes up, hangs there, and comes down) the necromancer is as he casts, s: up and held for Life; up, and down as Fire's ground burns; and for Cold down only until it is level before him. */
const CALLS = { from: 1, up: 1.75, held: 2.45, level: 2.84, done: 3.15 } as const;
/** How far he turns for that, radians. */
const LANTERN_SIDE = 0.8;
export function lanternPose(w: World, i: number, base: BodyFx, alpha: number): BodyFx | null {
  const raised = w.trades && callsBones(w, i, w.trades, TRADE.bones.calls);
  if (raised) return { ...base, move: 'call', t: CALLS.from + (CALLS.held - CALLS.from) * Math.min(1, raised.k * 2), soft: 0.07 };
  const c = casting(w, i, alpha), s = castTime(w, i, alpha) ?? 0, warns = castRule(w, i)?.warns ?? 1;
  if (!c) return null;
  const k = c.warns * c.warns * (3 - 2 * c.warns), after = s - warns, { from, up, held, level, done } = CALLS;
  const up1 = from + (held - from) * Math.min(1, k * 1.25);
  const t = c.el === EL.life ? (after < 0 ? from + (up - from) * k : up + (held - up) * (0.5 - 0.5 * Math.cos(after * 1.6)))
    : c.el === EL.fire ? (after < 0 ? up1 + (CALL.down - held) * Math.max(0, c.warns - 0.8) * 5 : Math.min(done, CALL.down + after))
    : after < 0 ? up1 + (level - held) * Math.max(0, k - 0.8) * 5 : level + 0.012 * Math.sin((w.clock[0] + alpha) * 0.9);
  // (for Cold he turns his lantern's side to whoever he freezes: the frost comes out in front of him)
  return { ...base, move: 'call', t, soft: 0.07, ...(c.el === EL.cold && { turn: LANTERN_SIDE * k }) };
}

/** How far he has levelled his staff at whoever he is about to freeze, 0..1. */
export const levelled = (w: World, i: number, alpha = 0): number => { const c = casting(w, i, alpha); return c?.el === EL.cold ? c.warns * c.warns * (3 - 2 * c.warns) : 0; };

export class CasterLook {
  readonly group = new THREE.Group();
  private readonly g = { uAt: { value: Array.from({ length: MANY }, () => new THREE.Vector4()) }, uCol: { value: Array.from({ length: MANY }, () => new THREE.Vector4()) }, uT: { value: 0 } };
  private readonly glows: THREE.Mesh;
  private readonly marks: Patch[];
  private readonly rings: Patch[];
  private readonly walls: Patch[];
  private readonly rimes: Patch[];
  private readonly p = { uAt: { value: Array.from({ length: CLOUDS }, () => new THREE.Vector4()) }, uT: { value: 0 } };
  private readonly puffs: THREE.Mesh;
  private readonly graves: Patch[];
  private readonly c = { uFrom: { value: Array.from({ length: WISPS }, () => new THREE.Vector4()) }, uTo: { value: Array.from({ length: WISPS }, () => new THREE.Vector3()) }, uT: { value: 0 } };
  private readonly wisps: THREE.Mesh;
  private readonly undone = new TickList<{ tick: number; who: number; x: number; y: number; r: number }>((r) => r, () => UNDONE);

  constructor() {
    const quad = new THREE.PlaneGeometry(1, 1), uv = quad.attributes.uv, index = quad.index!, U: number[] = [], W: number[] = [];
    for (let k = 0; k < MANY; k++) for (let j = 0; j < index.count; j++) { const v = index.getX(j); U.push(uv.getX(v), uv.getY(v)); W.push(k); }
    const cards = new THREE.BufferGeometry();
    cards.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(W.length * 3), 3)); cards.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); cards.setAttribute('aWho', new THREE.Float32BufferAttribute(W, 1));
    this.glows = new THREE.Mesh(cards, new THREE.ShaderMaterial({ vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, uniforms: this.g, ...OVER }));
    this.glows.frustumCulled = false; this.glows.renderOrder = 5;
    this.marks = Array.from({ length: MARKS }, () => new Patch(MARK_FRAG)); this.rings = Array.from({ length: RINGS }, () => new Patch(RING_FRAG));
    this.walls = Array.from({ length: MARKS }, () => new Patch(WALL_FRAG)); this.rimes = Array.from({ length: CLOUDS }, () => new Patch(RIME_FRAG));
    /** `many` groups of `each` cards, every corner with its group and its place in it. */
    const tufts = (many: number, each: number, vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.Mesh => {
      const g = new THREE.BufferGeometry(), V: number[] = [], K: number[] = [];
      for (let c = 0; c < many; c++) for (let k = 0; k < each; k++) for (let j = 0; j < index.count; j++) { const v = index.getX(j); V.push(uv.getX(v), uv.getY(v)); K.push(c, k); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(K.length / 2 * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(V, 2)); g.setAttribute('aWho', new THREE.Float32BufferAttribute(K, 2));
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, ...OVER }));
      m.frustumCulled = false; m.visible = false; m.renderOrder = 4;
      return m;
    };
    this.puffs = tufts(CLOUDS, PUFFS, PUFF_VERT, PUFF_FRAG, this.p);
    this.wisps = tufts(WISPS, TUFTS, WISP_VERT, WISP_FRAG, this.c); this.graves = Array.from({ length: WISPS }, () => new Patch(GRAVE_FRAG));
    this.group.add(this.glows, this.puffs, this.wisps, ...[...this.marks, ...this.rings, ...this.walls, ...this.rimes, ...this.graves].map((p) => p.mesh));
  }

  afterStep(w: World): void {
    const tick = w.clock[0];
    this.undone.rewind(tick - 1);
    for (const e of w.events) if (e.ev === EV.castUndone) this.undone.push({ tick, who: e.who, x: e.x ?? 0, y: e.y ?? 0, r: e.amount ?? CASTER.undone.near });
    this.undone.prune(tick);
  }
  rewind(tick: number): void { this.undone.rewind(tick); }
  /** Is there still something of theirs to draw with none of them about? */
  get busy(): boolean { return this.undone.length > 0; }

  /** `tips`: the crooks of the staffs, by body. */
  sync(w: World, t: number, tips: ReadonlyMap<number, THREE.Vector3>, ground: Ground): void {
    const alpha = Math.max(0, t * 60 - w.clock[0]), b = w.bodies, m = w.magic!;
    crooks.clear();
    let n = 0, k = 0, lines = 0, clouds = 0, calls = 0;
    this.g.uT.value = t;
    for (const [i, tip] of tips) {
      const call = w.trades && callsBones(w, i, w.trades, TRADE.bones.calls);
      if (call && calls < WISPS) {
        const at = ground(call.x, call.y), on = Math.min(1, call.k * 3);
        this.c.uFrom.value[calls].set(tip.x, tip.y, tip.z, on); this.c.uTo.value[calls].set(at.x, at.y + 0.1, at.z); this.graves[calls++].show(call.x, call.y, ground, 1.5, call.k, t, i * 1.7);
      }
      const el = elementOf(w, i);
      if (!el || n >= MANY) continue;
      const foot = ground(b.x[i], b.y[i]);
      crooks.set(i, [b.x[i] + tip.x - foot.x, tip.y, b.y[i] + tip.z - foot.z]);
      const c = casting(w, i, alpha), much = c ? Math.max(c.warns * 0.8, c.out) : 0, dim = m.undone[i] > 0 && b.stun[i] > 0, holds = riftHeldBy(w, i) >= 0, rgb = GLOW[el];
      this.g.uAt.value[n].set(tip.x, tip.y, tip.z, dim ? 0.22 : (holds ? 0.5 : 0.62) + 0.55 * much);
      this.g.uCol.value[n++].set(rgb[0], rgb[1], rgb[2], much);
    }
    this.glows.visible = n > 0;
    for (; n < MANY; n++) this.g.uAt.value[n].set(0, -999, 0, 0);
    for (let i = MAX_SEATS; i < MAX_BODIES && k < MARKS; i++) {
      const c = m.el[i] === EL.fire ? casting(w, i, alpha) : null;
      if (!c || c.warns >= 1) continue;
      if (wallDrawn(w, i)) { if (lines < MARKS) this.walls[lines++].show(m.cx[i], m.cy[i], ground, TRADE.fire.long / 2 + 0.6, c.warns, t, i * 1.7, w.trades!.way[i] * Math.PI * 2); continue; }
      this.marks[k++].show(m.cx[i], m.cy[i], ground, placeRadius(w, i, castSpec(EL.fire)), c.warns, t, i * 1.7);
    }
    for (; k < MARKS; k++) this.marks[k].mesh.visible = false;
    for (; lines < MARKS; lines++) this.walls[lines].mesh.visible = false;
    for (let i = MAX_SEATS; i < MAX_BODIES && clouds < CLOUDS; i++) {
      const c = cloudOf(w, i);
      if (!c) continue;
      const much = Math.min(1, c.left / 0.8, (TRADE.cold.lasts - c.left + alpha / 60) / 0.6), at = ground(c.x, c.y);
      this.p.uAt.value[clouds].set(at.x, at.y, at.z, much);
      this.rimes[clouds++].show(c.x, c.y, ground, TRADE.cold.r, much, t, i * 1.7);
    }
    this.wisps.visible = calls > 0; this.c.uT.value = t;
    for (; calls < WISPS; calls++) { this.c.uFrom.value[calls].set(0, -999, 0, 0); this.c.uTo.value[calls].set(0, -999, 1); this.graves[calls].mesh.visible = false; }
    this.puffs.visible = clouds > 0; this.p.uT.value = t;
    for (; clouds < CLOUDS; clouds++) { this.p.uAt.value[clouds].set(0, -999, 0, 0); this.rimes[clouds].mesh.visible = false; }
    k = 0;
    for (const u of this.undone.items) { const s = t - u.tick / 60; if (s >= 0 && s < UNDONE && k < RINGS) this.rings[k++].show(u.x, u.y, ground, u.r, s / UNDONE, t, u.who); }
    for (; k < RINGS; k++) this.rings[k].mesh.visible = false;
  }
}
