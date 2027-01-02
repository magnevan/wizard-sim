/** Snow for a place of its own (places.ts): what lies on walls, drifts and open ground, icicles, and the rocks that stand out of it. In the place's u: x east, y south, z up. */
import * as THREE from 'three';
import type { Rnd } from '../../world/building/dress';

const hash = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const ease = (t: number): number => t * t * (3 - 2 * t);
/** Smooth noise, 0 to 1. */
export function noise(x: number, y: number): number {
  const X = Math.floor(x), Y = Math.floor(y), u = ease(x - X), v = ease(y - Y);
  return (hash(X, Y) * (1 - u) + hash(X + 1, Y) * u) * (1 - v) + (hash(X, Y + 1) * (1 - u) + hash(X + 1, Y + 1) * u) * v;
}
/** Snow in light, and in its hollows. */
const LIT = new THREE.Color('#eef3ff'), SHADE = new THREE.Color('#8f9ccb'), ICE = new THREE.Color('#bcd8ff');

/** What the night leaves of its white. */
export const FALLEN = 0xc6c4d8;

/** Pieces of one mesh, each a grid of corners. */
export class Lumps {
  private readonly pos: number[] = []; private readonly col: number[] = []; private readonly index: number[] = [];
  private put(x: number, y: number, z: number, c: THREE.Color, k = 1): number { this.pos.push(x, z, y); this.col.push(c.r * k, c.g * k, c.b * k); return this.pos.length / 3 - 1; }
  /** `at(i, j)`: a corner's x, y, z and how bright it is; `keep`: whether the square from there is drawn. */
  grid(nx: number, ny: number, at: (i: number, j: number) => readonly [number, number, number, number], keep?: (z: number) => boolean): void {
    const from = this.pos.length / 3, c = new THREE.Color(), high: number[] = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const [x, y, z, k] = at(i, j); this.put(x, y, z, c.copy(SHADE).lerp(LIT, Math.min(1, k)), Math.min(1, k)); high.push(z); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1;
      if (keep && ![a, b, d, e].some((n) => keep(high[n]))) continue;
      this.index.push(from + a, from + d, from + b, from + b, from + d, from + e);
    }
  }
  icicle(x: number, y: number, z: number, r: number, long: number): void {
    const n = 5, tip = this.put(x, y, z - long, ICE), ring = Array.from({ length: n }, (_, k) => this.put(x + r * Math.cos((k / n) * 6.283), y + r * Math.sin((k / n) * 6.283), z, ICE));
    for (let k = 0; k < n; k++) this.index.push(tip, ring[k], ring[(k + 1) % n]);
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)).setIndex(this.index);
    g.computeVertexNormals(); return g;
  }
}

/** Snow lying on a flat top from x0, y0 to x1, y1 at height z, about `deep` u: domed, hanging a little over its edges, thin in places. */
export function snowOn(to: Lumps, x0: number, x1: number, y0: number, y1: number, z: number, deep: number, seed: number): void {
  const along = x1 - x0 > y1 - y0, long = along ? x1 - x0 : y1 - y0, wide = along ? y1 - y0 : x1 - x0, nu = Math.max(4, Math.round(long / 0.3)), nv = 8;
  to.grid(along ? nu : nv, along ? nv : nu, (i, j) => {
    const u = (along ? i : j) / nu, v = ((along ? j : i) / nv) * 2 - 1, s = u * long + seed * 7.3;
    const end = Math.min(1, Math.min(u, 1 - u) * nu * 0.3), thick = deep * (0.45 + 0.9 * noise(s * 0.55, seed) + 0.25 * (noise(s * 1.9, seed + 4) - 0.5));
    const dome = Math.sqrt(Math.max(0, 1 - v ** 4)) * Math.sqrt(end), lip = (1 - dome) * (0.1 + 0.16 * noise(s * 1.3, v > 0 ? 11 : 23)), out = 1 + 0.1 * noise(s * 1.1, v > 0 ? 31 : 41);
    const a = (along ? x0 : y0) + u * long, b = (along ? (y0 + y1) / 2 : (x0 + x1) / 2) + (v * wide * out) / 2;
    return [along ? a : b, along ? b : a, z + thick * dome - lip, 0.3 + 0.75 * dome];
  });
}

/** The wind's long low drifts on open snow, 0 to 1. */
export const drift = (x: number, y: number): number => ease(noise(x * 0.13 + y * 0.1, y * 0.42 - x * 0.06 + 2 * noise(x * 0.11, y * 0.15))) * 0.7 + 0.3 * noise(x * 0.5, y * 1.1);

/** Snow over a stretch of ground: `high(x, y)` is how high it lies, under 0 where there is none; `dim`: how much light is left there. */
export function blanket(to: Lumps, x0: number, x1: number, y0: number, y1: number, each: number, high: (x: number, y: number) => number, dim: (x: number, y: number) => number, all = false): void {
  const nx = Math.ceil((x1 - x0) / each), ny = Math.ceil((y1 - y0) / each);
  to.grid(nx, ny, (i, j) => { const x = x0 + ((x1 - x0) * i) / nx, y = y0 + ((y1 - y0) * j) / ny, z = high(x, y); return [x, y, z, dim(x, y)]; }, all ? (z) => z > -0.4 : (z) => z > 0);
}

/** Snow blown thin over a floor, its edges fading out: `much(x, y)` is how white it is at a spot, 0 to 1, and `dim` how much light is left there. */
export function blown(x0: number, x1: number, y0: number, y1: number, each: number, much: (x: number, y: number) => number, dim: (x: number, y: number) => number): THREE.Mesh {
  const nx = Math.ceil((x1 - x0) / each), ny = Math.ceil((y1 - y0) / each), pos: number[] = [], col: number[] = [], nor: number[] = [], index: number[] = [], c = new THREE.Color();
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = x0 + ((x1 - x0) * i) / nx, y = y0 + ((y1 - y0) * j) / ny, k = Math.max(0, Math.min(1, much(x, y))); c.copy(SHADE).lerp(LIT, Math.min(k, dim(x, y))).multiplyScalar(dim(x, y)); pos.push(x, 0.012 + 0.05 * k, y); nor.push(0, 1, 0); col.push(c.r, c.g, c.b, ease(k)); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, d = a + nx + 1; if (col[a * 4 + 3] + col[a * 4 + 7] + col[d * 4 + 3] + col[d * 4 + 7] > 0) index.push(a, d, a + 1, a + 1, d, d + 1); }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 4)).setIndex(index);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: FALLEN, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.95 })); m.receiveShadow = true; m.renderOrder = -2; return m;
}

/** The pass's painted crags (kit-rocks.ts), standing out of the snow with snow on what lies flat: each some `r` u round and `high` u over the ground. */
export function crags(rnd: Rnd, sheet: THREE.Texture | null, shapes: readonly { pos: number[]; nor: number[]; uv: number[]; idx: number[] }[], land: (x: number, y: number) => number, dim: (x: number, y: number) => number, at: readonly { x: number; y: number; r: number; high: number }[]): THREE.Mesh {
  const pos: number[] = [], col: number[] = [], nor: number[] = [], uv: number[] = [], index: number[] = [], n = new THREE.Vector3(), c = new THREE.Color();
  for (const s of at) {
    const r = shapes[Math.floor(rnd() * shapes.length)], top = Math.max(...r.pos.filter((_, k) => k % 3 === 1)), wide = s.r * (1.9 + 0.5 * rnd()), tall = (s.high + 0.6) / top, turn = (rnd() - 0.5) * 1.1 + (rnd() < 0.5 ? Math.PI : 0), ct = Math.cos(turn), st = Math.sin(turn), foot = land(s.x, s.y) - 0.6, tone = 0.8 + 0.3 * rnd(), from = pos.length / 3;
    for (let k = 0; k < r.pos.length; k += 3) {
      const a = r.pos[k] * wide, b = r.pos[k + 2] * wide * 1.3, x = s.x + a * ct + b * st, y = s.y - a * st + b * ct;
      n.set(r.nor[k] / wide, r.nor[k + 1] / tall, r.nor[k + 2] / (wide * 1.3)).normalize(); n.set(n.x * ct + n.z * st, n.y, -n.x * st + n.z * ct);
      pos.push(x, foot + r.pos[k + 1] * tall, y); nor.push(n.x, n.y, n.z); uv.push(r.uv[(k / 3) * 2], r.uv[(k / 3) * 2 + 1]);
      c.setRGB(tone, tone, tone).multiplyScalar(dim(x, y)); col.push(c.r, c.g, c.b);
    }
    for (const k of r.idx) index.push(from + k);
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3)).setIndex(index);
  const mat = new THREE.MeshStandardMaterial({ name: 'snowy-crag', color: 0x837ca6, map: sheet, vertexColors: true, roughness: 0.95 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCrag; varying vec3 vCragAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrag = normal; vCragAt = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCrag; varying vec3 vCragAt;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float lies = normalize(vCrag).y + 0.16 * sin(vCragAt.x * 2.3 + vCragAt.z * 1.7) * sin(vCragAt.z * 3.1 - vCragAt.y * 2.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${new THREE.Color(FALLEN).multiply(LIT).toArray().map((q) => q.toFixed(3)).join(', ')}) * vColor.rgb * 1.25, smoothstep(0.34, 0.5, lies)); }`);
  };
  mat.customProgramCacheKey = () => 'snowy-crag';
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
}
