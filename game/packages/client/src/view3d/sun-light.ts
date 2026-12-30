/**
 * The light of "The spare sun" (view3d/sun.ts), as one kind of thing wherever it falls: a shaft of pale gold with dust drifting along it, turned to
 * the camera, and where it goes along the ground a band under it, which is where it burns. And the fire at the bottom of the pit it comes from.
 */
import * as THREE from 'three';

const NOISE = /* glsl */ `
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float no(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
float fb(vec2 p) { return 0.55 * no(p) + 0.28 * no(p * 2.1 + 7.3) + 0.17 * no(p * 4.3 + 1.7); }`;
const OUT = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';
const GOLD = 'vec3(1.0, 0.5, 0.09)', PALE = 'vec3(1.0, 0.8, 0.36)';

const SHAFT_VERT = /* glsl */ `
attribute vec2 at; uniform vec3 uA, uB; uniform vec2 uWide; uniform float uFlat; varying vec2 v; varying float vLong;
void main() {
  vec3 p = mix(uA, uB, at.x), d = uB - uA, back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  vec3 s = normalize(cross(d, uFlat > 0.5 ? vec3(0.0, 1.0, 0.0) : back));
  vLong = length(d); v = vec2(at.x * vLong, at.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(p + s * at.y * mix(uWide.x, uWide.y, at.x), 1.0);
}`;
/** uSoft: u over which each end fades; uHazy: 1 for one with no edge to its sides. */
const SHAFT_FRAG = /* glsl */ `
uniform float uT, uK, uFlat, uSeed, uHazy; uniform vec2 uSoft; varying vec2 v; varying float vLong; ${NOISE}
void main() {
  float e = abs(v.y), body = smoothstep(1.0, mix(0.6, 0.0, uHazy), e), rim = (1.0 - uHazy) * smoothstep(1.0, 0.84, e) * smoothstep(0.5, 0.84, e);
  float drift = fb(vec2(v.x * 0.45 - uT * 0.55, v.y * 1.6 + uSeed)), streak = no(vec2(v.x * 0.12 - uT * 0.2 + uSeed, v.y * 5.0));
  vec2 cell = vec2(v.x * 2.2 - uT * 0.7, v.y * 3.5 + uSeed + 0.4 * sin(v.x + uT)); float mote = smoothstep(0.16, 0.0, length(fract(cell) - 0.5 - 0.3 * (vec2(h1(floor(cell)), h1(floor(cell) + 3.0)) - 0.5))) * step(0.8, h1(floor(cell) + 9.0));
  float ends = smoothstep(0.0, uSoft.x, v.x) * smoothstep(0.0, uSoft.y, vLong - v.x);
  float a = uFlat > 0.5 ? smoothstep(1.0, 0.35, e + 0.25 * (drift - 0.5)) * (0.22 + 0.16 * drift) : body * (0.2 + 0.2 * drift + 0.16 * streak) + rim * 0.16 + mote * 0.5 * body;
  gl_FragColor = vec4(mix(${GOLD}, ${PALE}, uFlat > 0.5 ? 0.15 : 0.35 * streak + 0.6 * mote), a * ends * uK);
  ${OUT}
}`;

/** A shaft of light, or with `flat` the band of it on the ground. */
export class Shaft {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly u = { uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uWide: { value: new THREE.Vector2(1, 1) }, uSoft: { value: new THREE.Vector2(0.4, 0.4) }, uFlat: { value: 0 }, uT: { value: 0 }, uK: { value: 1 }, uSeed: { value: 0 }, uHazy: { value: 0 } };
  constructor(flat: boolean, seed: number, hazy = false) {
    this.u.uHazy.value = +hazy;
    const N = 24, g = new THREE.BufferGeometry(), at: number[] = [], index: number[] = [];
    for (let k = 0; k <= N; k++) { at.push(k / N, -1, k / N, 1); if (k) index.push(k * 2 - 2, k * 2 - 1, k * 2, k * 2, k * 2 - 1, k * 2 + 1); }
    g.setAttribute('at', new THREE.Float32BufferAttribute(at, 2)); g.setAttribute('position', new THREE.Float32BufferAttribute(new Array((N + 1) * 6).fill(0), 3)); g.setIndex(index);
    this.u.uFlat.value = flat ? 1 : 0; this.u.uSeed.value = seed;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: SHAFT_VERT, fragmentShader: SHAFT_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    this.mesh.frustumCulled = false; this.mesh.raycast = () => {}; this.mesh.visible = false; this.mesh.renderOrder = flat ? 1 : 3;
  }
  /** From a to b, `wide` u to either side at each; `k` its strength; `soft`: u each end fades over. */
  set(a: THREE.Vector3, b: THREE.Vector3, wide: readonly [number, number], k: number, t: number, soft: readonly [number, number] = [0.4, 0.4]): void {
    this.mesh.visible = k > 0.004 && a.distanceToSquared(b) > 0.01;
    this.u.uA.value.copy(a); this.u.uB.value.copy(b); this.u.uWide.value.set(...wide); this.u.uSoft.value.set(...soft); this.u.uK.value = k; this.u.uT.value = t;
  }
  hide(): void { this.mesh.visible = false; }
}

const FLAT_VERT = 'varying vec2 v; void main() { v = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
/** The ground where light is about to come down (uK 0 to 1) and where it just did (uHit 1 to 0), as × what lies there gets more: grass in a patch of sun, brightest in its middle, with no line drawn. */
export const MARK = { vertexShader: FLAT_VERT, fragmentShader: /* glsl */ `
uniform float uK, uHit, uT, uR; varying vec2 v; ${NOISE}
void main() {
  float r = length(v) / uR, n = fb(v * 1.3 + vec2(uT * 0.3, 0.0)), at = r + 0.3 * (n - 0.5);
  float in_ = smoothstep(1.08, 0.7, at) * (0.55 + 0.45 * smoothstep(1.0, 0.0, r)), whole = smoothstep(1.35 - uK, 0.9 - uK, r);
  float g = in_ * (0.35 + 0.75 * uK) * (0.4 + 0.6 * whole) * (0.85 + 0.3 * n) + uHit * in_ * 1.6;
  gl_FragColor = vec4(vec3(4.6, 1.9, 0.5) * g, 1.0);
}` };
/** Light round him, a disc turned to the camera behind him: bright close in, with slow rays. */
export const HALO = { vertexShader: 'uniform float uS; varying vec2 v; void main() { v = position.xy; vec4 p = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); p.xyz += vec3(position.xy * uS, -1.1); gl_Position = projectionMatrix * p; }', fragmentShader: /* glsl */ `
uniform float uT, uK; varying vec2 v; ${NOISE}
void main() {
  float r = length(v), a = atan(v.y, v.x), rays = no(vec2(a * 5.0 + 9.0, uT * 0.4)) * no(vec2(a * 11.0 - 4.0, 3.0 - uT * 0.3));
  float g = pow(max(0.0, 1.0 - r), 2.2) * (0.75 + 1.1 * rays);
  gl_FragColor = vec4(mix(${GOLD}, ${PALE}, 0.4 * (1.0 - r)), g * uK);
  ${OUT}
}` };
/** The fire of the old power source, seen from above: it turns and wells up, white where it is hottest. `uDim`: how much of it is out. */
export const FIRE = { vertexShader: FLAT_VERT, fragmentShader: /* glsl */ `
uniform float uT, uDim, uR; varying vec2 v; ${NOISE}
void main() {
  float r = length(v) / uR; vec2 p = v * 0.5; float t = uT * 0.35;
  vec2 q = vec2(fb(p + vec2(t, -t * 0.6)), fb(p * 1.2 + vec2(4.7 - t * 0.7, t)));
  float n = fb(p * 1.6 + 2.2 * q + vec2(-t * 0.5, t * 0.8)), lick = 1.0 - abs(2.0 * fb(p * 1.1 + 1.6 * q.yx + t) - 1.0);
  float hot = smoothstep(0.3, 0.95, n * 0.8 + 0.3 * (1.0 - r) + 0.25 * pow(lick, 6.0));
  vec3 c = mix(vec3(0.72, 0.1, 0.02), vec3(1.0, 0.36, 0.03), smoothstep(0.0, 0.4, hot)); c = mix(c, vec3(1.0, 0.72, 0.16), smoothstep(0.35, 0.72, hot)); c = mix(c, vec3(1.0, 0.95, 0.72), smoothstep(0.72, 1.0, hot));
  gl_FragColor = vec4(c * (0.85 + 0.55 * hot) * (1.0 - uDim), 1.0);
  ${OUT}
}` };
/** What the meadow round the pit is multiplied by: dead and black at its rim, straw yellow further off, uneven at its edge. */
export const SCORCH = { vertexShader: FLAT_VERT, fragmentShader: /* glsl */ `
uniform vec2 uR; uniform vec3 uStraw; varying vec2 v; ${NOISE}
void main() {
  float r = length(v) + 3.2 * (fb(v * 0.28) - 0.5) + 0.9 * (fb(v * 1.1 + 5.0) - 0.5), blade = 0.75 + 0.5 * no(v * 7.0);
  float black = 1.0 - smoothstep(uR.x - 1.4, uR.x + 1.2, r), straw = 1.0 - smoothstep(uR.y - max(3.4, (uR.y - uR.x) * 0.4), uR.y, r);
  float open = smoothstep(6.9, 7.3, length(v));
  // (it multiplies what lies there, so the grass keeps its blades and its light)
  vec3 dry = mix(vec3(1.0), uStraw * blade, straw * (0.7 + 0.5 * fb(v * 0.9)));
  gl_FragColor = vec4(mix(vec3(1.0), mix(dry, vec3(0.5, 0.34, 0.32) * (0.55 + 0.8 * no(v * 2.2)), black), open), 1.0);
}` };
/** Light that hangs over the open pit: strongest at its mouth, gone a few u up. */
export const HAZE = { vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main() { vUv = uv; vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); vV = -p.xyz; gl_Position = projectionMatrix * p; }', fragmentShader: /* glsl */ `
uniform float uT, uK; varying vec2 vUv; varying vec3 vN, vV; ${NOISE}
void main() {
  float up = 1.0 - vUv.y, face = abs(dot(normalize(vN), normalize(vV)));
  float n = fb(vec2(vUv.x * 16.0, vUv.y * 2.0 - uT * 0.35));
  gl_FragColor = vec4(${GOLD}, up * up * face * (0.12 + 0.3 * n) * uK);
  ${OUT}
}` };
