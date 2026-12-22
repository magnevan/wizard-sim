/**
 * Camera-facing quads built on the CPU, one mesh and one draw call: for a cue with a handful of sprites, where a particle
 * batch (particles.ts) isn't worth its own shader pair. A family writes `void shade(vec2 p, float kind, float seed, out float
 * cover, out float light)` and, each frame, begin(), sprite() for each quad, end().
 */
import * as THREE from 'three';
import { premulMaterial } from './particles';

export type V3 = readonly [number, number, number];
export type RGB = readonly [number, number, number];

const VERT = /* glsl */ `
attribute vec4 aColor;
attribute vec4 aData;   // uv, shade kind, seed
varying vec4 vColor;
varying vec4 vData;
void main() { vColor = aColor; vData = aData; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;

const frag = (shade: string): string => /* glsl */ `
varying vec4 vColor;   // rgb (linear), strength
varying vec4 vData;
${shade}
void main() {
  vec3 c = vColor.rgb;
  float s = vColor.a, cover = 0.0, light = 0.0;
  shade(vData.xy, vData.z, vData.w, cover, light);
  float a = clamp(cover * s, 0.0, 1.0);
  gl_FragColor = vec4(c * a + mix(c, vec3(1.0), 0.4) * light * s, a * 0.85);
}`;

/** How a quad is drawn: half-size along its own x and y, turned `rot` on screen, its shade and a seed for it. */
export interface Sprite { at: V3; w: number; h?: number; color: RGB; a: number; kind: number; rot?: number; seed?: number }

export class QuadBatch {
  readonly mesh: THREE.Mesh;
  private readonly geo = new THREE.BufferGeometry();
  private cap = 0;
  private P: number[] = []; private C: number[] = []; private D: number[] = []; private I: number[] = [];
  /** The screen's right and up in the world, as of begin(). */
  readonly right = new THREE.Vector3(1, 0, 0);
  readonly up = new THREE.Vector3(0, 1, 0);

  constructor(shade: string, name: string, order: number) {
    this.mesh = new THREE.Mesh(this.geo, premulMaterial(new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag(shade), side: THREE.DoubleSide })));
    this.mesh.name = name; this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
    this.upload();   // (empty: which attributes there are is part of the program's key, so the warm-up must see them)
    this.mesh.visible = false;
  }

  begin(cam: THREE.Camera): void {
    this.P.length = this.C.length = this.D.length = this.I.length = 0;
    this.right.setFromMatrixColumn(cam.matrixWorld, 0);
    this.up.setFromMatrixColumn(cam.matrixWorld, 1);
  }

  /** p moved u to the screen's right and v up it. */
  off(p: V3, u: number, v: number): V3 {
    const R = this.right, U = this.up;
    return [p[0] + R.x * u + U.x * v, p[1] + R.y * u + U.y * v, p[2] + R.z * u + U.z * v];
  }

  /** p brought toward the camera (its place on screen kept) until a quad `h` tall there stands clear of the floor at `ground`. */
  clear(p: V3, h: number, ground: number): V3 {
    const R = this.right, U = this.up, by = R.z * U.x - R.x * U.z, d = (ground + h * U.y + 0.05 - p[1]) / by;
    return by < 0.1 || d <= 0 ? p : [p[0] + (R.y * U.z - R.z * U.y) * d, p[1] + by * d, p[2] + (R.x * U.y - R.y * U.x) * d];
  }

  /** The angle on screen (as `rot`) of the way from a to b, where 0 points right. */
  heading(a: V3, b: V3): number {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], R = this.right, U = this.up;
    return Math.atan2(dx * U.x + dy * U.y + dz * U.z, dx * R.x + dy * R.y + dz * R.z);
  }

  sprite(s: Sprite): void {
    const hw = s.w, hh = s.h ?? s.w;
    if (Math.abs(hw) < 1e-4 || Math.abs(hh) < 1e-4 || s.a <= 0) return;
    const base = this.P.length / 3, ca = Math.cos(s.rot ?? 0), sa = Math.sin(s.rot ?? 0);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      this.P.push(...this.off(s.at, u * hw * ca - v * hh * sa, u * hw * sa + v * hh * ca));
      this.C.push(s.color[0], s.color[1], s.color[2], s.a);
      this.D.push(u, v, s.kind, s.seed ?? 0);
    }
    this.I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** Whether anything was drawn. */
  end(): boolean {
    this.mesh.visible = this.I.length > 0;
    if (this.mesh.visible) this.upload();
    return this.mesh.visible;
  }

  private upload(): void {
    const verts = this.P.length / 3, need = Math.max(verts, this.I.length / 1.5);
    if (!this.cap || need > this.cap) {
      this.cap = 1 << Math.ceil(Math.log2(Math.max(256, need)));
      const dyn = (a: THREE.TypedArray, size: number) => new THREE.BufferAttribute(a, size).setUsage(THREE.DynamicDrawUsage);
      this.geo.dispose();
      this.geo.setAttribute('position', dyn(new Float32Array(this.cap * 3), 3));
      this.geo.setAttribute('aColor', dyn(new Float32Array(this.cap * 4), 4));
      this.geo.setAttribute('aData', dyn(new Float32Array(this.cap * 4), 4));
      this.geo.setIndex(dyn(new Uint32Array(this.cap * 2), 1));
    }
    for (const [name, data] of [['position', this.P], ['aColor', this.C], ['aData', this.D]] as const) {
      const at = this.geo.getAttribute(name) as THREE.BufferAttribute;
      at.array.set(data); at.needsUpdate = true;
    }
    this.geo.index!.array.set(this.I); this.geo.index!.needsUpdate = true;
    this.geo.setDrawRange(0, this.I.length);
  }

  dispose(): void { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
