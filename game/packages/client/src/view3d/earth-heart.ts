/**
 * What hangs in the Earth source: a piece of the hill, thirteen rocks that beat like a heart. It draws apart slowly while the
 * hammer climbs, lit from inside, and everything loose round it goes light and lifts; it slams shut as the hammer lands, and the
 * weight comes back. Quiet, it hangs a little open and breathes.
 *
 * Where each rock and pebble is follows from the beat alone, in the vertex shader, so nothing is kept between frames, and it is one
 * draw (and one for the light between the rocks). The sim reads none of it. why: design/2026-12-25-five-sources-in-motion
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../world/foliage';
import { rockGeometry } from './fx/rock-mesh';
import { TAU, noisePicture } from './source-kit';

/** Rocks, and loose pebbles under them; u from its middle down to the floor; and u to one of its own measure, so that it clears the stones when it is open. */
const ROCKS = 13, PEBBLES = 58, HIGH = 2.5, SIZE = 0.84;

const rnd = rng(23), some = (a: number, b: number): number => a + rnd() * (b - a);
/** The rock browns: page values, as the screen shows them. */
const TONES = [[0.58, 0.43, 0.31], [0.66, 0.5, 0.35], [0.5, 0.39, 0.34], [0.62, 0.45, 0.29]] as const;

/** All of it as one mesh. aWay: where a rock goes, and how far when shut (a pebble: its turn round, its way out, how high it lifts, w −1); aTurn: its spins, its lag, its tone. */
function pieces(): THREE.BufferGeometry {
  const all: THREE.BufferGeometry[] = [], turn = new THREE.Matrix4(), e = new THREE.Euler();
  const add = (g: THREE.BufferGeometry, way: number[], spin: number[]): void => {
    g.deleteAttribute('color');
    const n = g.getAttribute('position').count, a = new Float32Array(n * 4), b = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { a.set(way, i * 4); b.set(spin, i * 4); }
    g.setAttribute('aWay', new THREE.BufferAttribute(a, 4)); g.setAttribute('aTurn', new THREE.BufferAttribute(b, 4)); all.push(g);
  };
  for (let i = 0; i < ROCKS; i++) {
    const y = 1 - (2 * (i + 0.5)) / ROCKS, r = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5)), size = i % 3 ? some(0.5, 0.62) : some(0.68, 0.8);
    const g = rockGeometry(i + 5, 1, [some(0.95, 1.2), some(0.85, 1.2), 1], 9); g.scale(size, size, size); g.applyMatrix4(turn.makeRotationFromEuler(e.set(some(0, 6), some(0, 6), some(0, 6))));
    add(g, [Math.cos(a) * r, y * 1.1, Math.sin(a) * r, some(0.62, 0.7)], [some(-0.5, 0.5), some(-0.4, 0.4), rnd(), i % 4]);
  }
  for (let i = 0; i < PEBBLES; i++) {
    const size = 0.035 + 0.15 * rnd() ** 2.4, g = rockGeometry(i + 40, 0, [1, 0.85, 0.95], 3); g.scale(size, size, size);
    add(g, [some(0, TAU), some(0.3, 1.45), some(0.5, 2.1) * (i < 30 ? 1 : 0.5), -1], [some(-2, 2), some(-2, 2), rnd(), i % 4]);
  }
  return mergeGeometries(all);
}

const stone = (): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uOpen: { value: 0 }, uLift: { value: 0 }, uSince: { value: 9 }, uGlow: { value: 0 }, uN: { value: noisePicture() }, uSun: { value: new THREE.Vector3(-30, 40, 22).normalize() } },
  vertexShader: `attribute vec4 aWay, aTurn; uniform float uT, uOpen, uLift, uSince; varying vec3 vO, vN, vW, vTone;
    mat3 rx(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
    mat3 ry(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
    void main() {
      vec3 at; mat3 spin; float lag = aTurn.z;
      if (aWay.w > 0.0) {
        float o = clamp(uOpen * 1.25 - lag * 0.25, 0.0, 1.0); mat3 whole = ry(uT * 0.16);
        spin = whole * rx(o * aTurn.x) * ry(o * aTurn.y); at = whole * aWay.xyz * aWay.w * (1.0 + 0.85 * o);
      } else {
        // a pebble: up while it is light; then it drops, and hops once
        float top = aWay.z * clamp(1.3 - lag * 0.4, 0.0, 1.0), t = uSince, land = sqrt(2.0 * top / 22.0), y = aWay.z * clamp(uLift * 1.3 - lag * 0.4, 0.0, 1.0);
        if (uLift <= 0.0) { float hop = max(0.0, t - land); y = t < land ? top - 11.0 * t * t : max(0.0, 0.3 * 22.0 * land * hop - 11.0 * hop * hop); }
        float a = aWay.x + 0.25 * y; at = vec3(cos(a) * aWay.y, y - ${(HIGH / SIZE - 0.06).toFixed(2)}, sin(a) * aWay.y); spin = ry(aWay.x * 7.0) * rx(aTurn.x * y);
      }
      vO = position + aWay.xyz; vN = spin * normal; vW = at + spin * position; vTone = aTurn.w < 0.5 ? vec3(${TONES[0].join()}) : aTurn.w < 1.5 ? vec3(${TONES[1].join()}) : aTurn.w < 2.5 ? vec3(${TONES[2].join()}) : vec3(${TONES[3].join()});
      gl_Position = projectionMatrix * modelViewMatrix * vec4(vW, 1.0);
    }`,
  fragmentShader: `uniform float uGlow; uniform sampler2D uN; uniform vec3 uSun; varying vec3 vO, vN, vW, vTone;
    float n3(vec3 x) { vec3 i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f); vec2 g = texture2D(uN, (i.xy + vec2(37.0, 17.0) * i.z + f.xy + 0.5) / 64.0).rg; return mix(g.x, g.y, f.z); }
    void main() {
      vec3 N = normalize(vN); float l = dot(N, uSun), band = 0.5 * smoothstep(-0.05, 0.1, l) + 0.5 * smoothstep(0.42, 0.55, l);
      vec3 c = mix(vTone * vec3(0.42, 0.38, 0.55), vTone, band) + smoothstep(0.8, 0.9, l) * vec3(0.16, 0.13, 0.07);
      c *= 0.82 + 0.34 * (0.6 * n3(vO * 5.0) + 0.4 * n3(vO * 12.0));
      c = mix(c, vec3(0.36, 0.46, 0.17) * (0.55 + 0.6 * band), 0.75 * smoothstep(0.8, 0.95, dot(N, normalize(vec3(-0.25, 0.85, 0.3))) + 0.5 * (n3(vO * 3.7) - 0.5)));
      float rim = abs(dot(N, vec3(0.0, 0.77, 0.64))); c *= 1.0 - 0.5 * smoothstep(0.32, 0.08, rim);
      // lit from inside where the rocks have parted, and in the veins
      c *= c; float r2 = dot(vW, vW), inner = max(0.0, dot(N, -vW / sqrt(r2 + 0.001))) * exp(-r2 * 0.8), vein = smoothstep(0.06, 0.0, abs(n3(vO * 2.7) - 0.5)) * smoothstep(0.3, 0.6, n3(vO * 1.1 + 4.0));
      c += vec3(1.0, 0.36, 0.06) * (inner * (0.4 + 2.2 * uGlow) + vein * (0.2 + 1.3 * uGlow));
      gl_FragColor = vec4(c, 1.0);
    }`,
});

/** The light between the rocks: a flat glow through its middle, which the near rocks cover. */
const light = (): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uGlow: { value: 0 }, uN: { value: noisePicture() } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: `varying vec2 q; void main() { q = uv * 2.0 - 1.0; vec4 v = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); v.xy += position.xy; gl_Position = projectionMatrix * v; }`,
  fragmentShader: `uniform float uT, uGlow; uniform sampler2D uN; varying vec2 q;
    void main() { float r = length(q), n = 0.6 * texture2D(uN, q * 0.06 + uT * 0.004).r + 0.4 * texture2D(uN, q * 0.13 - uT * 0.007).r, a = exp(-r * r * (9.0 - 4.0 * uGlow)) * (0.2 + 0.8 * uGlow) * smoothstep(1.0, 0.7, r);
      gl_FragColor = vec4(mix(vec3(1.0, 0.3, 0.04), vec3(1.0, 0.74, 0.32), exp(-r * r * 22.0)) * a * (0.7 + 0.6 * n), a * 0.2); }`,
});

export class EarthHeart {
  /** Its middle is where the source hangs, `HIGH` u over the floor. */
  readonly group = new THREE.Group();
  private rocks = new THREE.Mesh(pieces(), stone());
  private glow = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.2), light());

  constructor() { this.rocks.frustumCulled = this.glow.frustumCulled = false; this.glow.renderOrder = 4; this.rocks.scale.setScalar(SIZE); this.group.add(this.rocks, this.glow); }

  /**
   * t: the clock, s; open: how far the rocks have drawn apart; lift: how light what is loose has gone (0: it has dropped); since: s since it slammed shut;
   * glow: how bright inside; shake: u that it rattles.
   */
  sync(foot: THREE.Vector3, t: number, open: number, lift: number, since: number, glow: number, shake: number): void {
    const u = this.rocks.material.uniforms, g = this.glow.material.uniforms, jolt = Math.exp(-7 * since) * Math.cos(38 * since);
    u.uT.value = g.uT.value = t % 3600; u.uOpen.value = open; u.uLift.value = lift; u.uSince.value = since; u.uGlow.value = g.uGlow.value = glow;
    this.group.position.set(foot.x + shake * Math.sin(t * 61), foot.y + HIGH + 0.09 * Math.sin(t * 1.1) + 0.2 * open - 0.17 * jolt, foot.z + shake * Math.sin(t * 53 + 1));
  }
}
