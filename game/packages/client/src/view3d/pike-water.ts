/**
 * What the lake's pike does to the water and the road (sim pike.ts): while it lies ready, water spits out of the wall it lies behind and its
 * shadow grows on the road along the way it will come; and a burst of white water where it leaves one wall and where it goes into the other.
 */
import * as THREE from 'three';
import { LAKE, PIKE, PIKE_DOES, lakeY, pikeNow, type World } from '@wizard-sim/sim';
import { filmIn, filmOut } from './storm-sea';
import { UNFILM_GLSL } from './storm-wave';

type Ground = (x: number, y: number) => THREE.Vector3;
/** Drops of each of the two bursts and of the spitting; s that a burst is seen; u over the floor that it breaks through. */
const EACH = 1100, BURST = 1.3, HIGH = 2.4;
/** The shares of the leap at which it comes out of one wall and goes into the other. */
const OUT = (PIKE.off - LAKE.road.half) / (2 * PIKE.off), IN = 1 - OUT;

const SPRAY_VERT = /* glsl */ `
attribute vec3 aAt; attribute float aKind; uniform vec4 pAt[3]; uniform vec2 pGo[3]; uniform float pTime, pPx, pFloor; varying float vSee, vMist;   // pAt: the hole in the wall and how strong; pGo: the way the water flies (z), s since it broke (under 0: not)
void main() {
  int k = int(aKind + 0.5); vec4 at = pAt[k]; float strong = at.w, age = pGo[k].y, life = 0.6 + 0.7 * aAt.y; bool spits = k == 2;
  if (spits) { life = 0.35 + 0.35 * aAt.y; age = fract(pTime / life + aAt.z * 7.0) * life; }
  float a = aAt.x * 6.2832, r = sqrt(aAt.y), fast = 0.35 + 0.65 * fract(aAt.z * 13.7);
  vec3 v = spits ? vec3(cos(a) * 1.3 * r, 1.2 + sin(a) * 1.4 * r, pGo[k].x * (2.0 + 4.0 * fast) * strong) : vec3(cos(a) * 5.0 * r, 2.4 + 5.2 * fast + sin(a) * 2.6 * r, pGo[k].x * (1.0 + 5.5 * fract(aAt.z * 5.3))) * (0.55 + 0.45 * fast);
  vec3 p = at.xyz + vec3(cos(a) * r, sin(a) * r, 0.0) * (spits ? 0.55 * strong : 0.8) + v * age - vec3(0.0, 7.0 * age * age, 0.0);
  vMist = spits ? 0.0 : step(0.95, fract(aAt.z * 41.7));
  bool gone = age < 0.0 || age > life || strong < 0.02 || p.y < pFloor || (spits && fract(aAt.z * 29.3) > strong);
  vSee = 1.0 - smoothstep(life * 0.6, life, age);
  vec4 q = viewMatrix * vec4(p, 1.0);
  gl_Position = gone ? vec4(0.0, 0.0, -2.0, 1.0) : projectionMatrix * q;
  gl_PointSize = (0.03 + 0.15 * pow(fract(aAt.z * 91.3), 5.0) + 0.05 * aAt.x * (1.0 - age) + vMist * (0.9 + 2.6 * age)) * pPx * projectionMatrix[1][1] / max(1.0, -q.z);
}`;
const SPRAY_FRAG = /* glsl */ `
varying float vSee, vMist; ${UNFILM_GLSL}
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard;
  gl_FragColor = vec4(painted(mix(vec3(0.95, 0.99, 0.97), vec3(0.55, 0.84, 0.72), smoothstep(-0.2, 0.9, q.y))), vSee * mix((1.0 - smoothstep(0.5, 1.0, r)) * 0.95, (1.0 - r) * (1.0 - r) * 0.09, vMist));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/** The shadow on the road: a fish's, whose nose has come `uK` of the way over. uv.y runs from the wall it lies behind. */
const MARK_FRAG = /* glsl */ `
varying vec2 vAt; uniform float uK, uFade, pTime;
void main() {
  float nose = uK * 1.04, y = vAt.y, back = nose - y;
  float wide = 0.80 * smoothstep(0.0, 0.34, back) * (0.9 + 0.1 * sin(y * 16.0 - pTime * 9.0)), x = abs(vAt.x);
  float body = 1.0 - smoothstep(wide - 0.22, wide + 0.02, x), ends = smoothstep(0.0, 0.05, y) * (1.0 - smoothstep(0.95, 1.0, y));
  float a = back < 0.0 ? 0.0 : body * ends * 0.62 * uFade;
  if (a < 0.01) discard;
  gl_FragColor = vec4(0.015, 0.05, 0.055, a);
}`;

export class PikeWater {
  readonly mark: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  readonly spray: THREE.Points;
  private readonly u = {
    pAt: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, pGo: { value: [0, 1, 2].map(() => new THREE.Vector2(1, -1)) }, pTime: { value: 0 }, pPx: { value: 720 }, pFloor: { value: 0 },
    wExposure: { value: 1 }, wUnfilmA: { value: filmOut }, wUnfilmB: { value: filmIn },
  };
  /** The leap seen last: where, from which side, the time it began, and the share of it after which it was stopped. */
  private leap = { x: 0, side: 1, at: -99, to: 1 };

  constructor() {
    const dice = (q: number): number => { const v = Math.sin(q * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
    const g = new THREE.BufferGeometry(), at: number[] = [], kind: number[] = [];
    for (let n = 0; n < EACH * 3; n++) { at.push(dice(n), dice(n + 0.37), dice(n + 0.71)); kind.push(n % 3); }
    g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1)); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(at.length), 3));
    this.spray = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: SPRAY_VERT, fragmentShader: SPRAY_FRAG, transparent: true, depthWrite: false }));
    this.mark = new THREE.Mesh(new THREE.PlaneGeometry(PIKE.wide * 2 + 0.6, LAKE.road.half * 2, 1, 1), new THREE.ShaderMaterial({
      uniforms: { uK: { value: 0 }, uFade: { value: 0 }, pTime: this.u.pTime }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vAt; void main() { vAt = vec2(uv.x * 2.0 - 1.0, uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: MARK_FRAG,
    }));
    this.spray.frustumCulled = false; this.spray.renderOrder = 7; this.mark.renderOrder = 3; this.spray.visible = this.mark.visible = false;
    for (const o of [this.spray, this.mark]) o.raycast = () => {};
  }

  sync(w: World, alpha: number, ground: Ground, floor: number, exposure: number, px: number): void {
    const now = pikeNow(w), t = (w.clock[0] + alpha) / 60, u = this.u, l = this.leap;
    if (now?.does === PIKE_DOES.leaps) Object.assign(l, { x: now.x, side: now.side, at: w.clock[0] / 60 - now.t, to: 1 });
    else if (now?.does === PIKE_DOES.thrashes && l.to === 1 && t - l.at < PIKE.leaps * IN) l.to = (t - l.at) / PIKE.leaps;
    const coils = now?.does === PIKE_DOES.coils, k = coils ? Math.min(1, (now.t + alpha / 60) / PIKE.coils) : 0, since = t - l.at;
    const leaping = since >= 0 && since < PIKE.leaps + BURST, mid = ground(0, lakeY(w, 0)), x0 = ground(0, 0).x;
    this.spray.visible = coils || leaping;
    this.mark.visible = coils || (since >= 0 && since < PIKE.leaps && l.to === 1);
    if (!this.spray.visible) return;
    u.pTime.value = t; u.pPx.value = px / 2; u.pFloor.value = floor; u.wExposure.value = exposure;
    const wall = LAKE.road.half + 0.15;
    u.pAt.value[0].set(x0 + l.x, floor + HIGH, mid.z + l.side * wall, leaping ? 1 : 0); u.pGo.value[0].set(-l.side, since - OUT * PIKE.leaps);
    u.pAt.value[1].set(x0 + l.x, floor + HIGH, mid.z - l.side * wall, leaping && l.to === 1 ? 1 : 0); u.pGo.value[1].set(l.side, since - IN * PIKE.leaps);
    if (coils) { u.pAt.value[2].set(x0 + now.x, floor + HIGH - 0.4, mid.z + now.side * wall, 0.25 + 0.75 * k); u.pGo.value[2].x = -now.side; } else u.pAt.value[2].w = 0;
    if (this.mark.visible) {
      const side = coils ? now.side : l.side, x = coils ? now.x : l.x, m = this.mark;
      m.position.set(x0 + x, Math.max(floor, ...[-3, 0, 3].map((d) => ground(x, lakeY(w, d)).y)) + 0.08, mid.z); m.rotation.set(-Math.PI / 2, 0, side > 0 ? 0 : Math.PI);
      m.material.uniforms.uK.value = coils ? Math.min(1, k * 1.5) : 1; m.material.uniforms.uFade.value = coils ? Math.min(1, k * 5) : 1 - since / PIKE.leaps;
    }
  }
}
