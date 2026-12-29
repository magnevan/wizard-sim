/**
 * What every carried missile's look (missile-<el>.ts) builds the same way: the ray-marched volume's box and its frame,
 * and the batch of pieces (flat segments facing the camera) its particles draw into. Each look keeps its own shaders and
 * its own piece layout; this holds only the shells. (Beams have theirs in beam-core.ts.)
 */
import * as THREE from 'three';
import { premulMaterial } from './particles';
import { type V3 } from './math';
import type { HeightAt } from './decal';
import { leanAt, leanShaders, slopeRound } from './lean';

/** smoothstep, in TS: 0 below e0, 1 above e1. */
export const smooth = (e0: number, e1: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
/** p + d × s. */
export const add = (p: V3, d: V3, s: number): V3 => [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s];

/**
 * The volume's frame: the ball's centre uP, its heading uDir and side uSide (unit, flat), and the box uLo..uHi round it
 * in frame units (along, up, across). Spread into a look's volume uniforms.
 */
export const volFrame = () => ({
  uP: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(1, 0, 0) }, uSide: { value: new THREE.Vector3(0, 0, 1) },
  uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() },
  uLean: { value: new THREE.Vector4() },
});

/** Leans a ball's volume: its tail lies back along the flight while it flies, and its blast lies as the ground does round where it hit. `at`: the ball's centre s seconds into its flight. */
export function leanBall(lean: THREE.Vector4, b: { head: V3; dir: V3; sp: number; fl: number; imp: number; tail: number; rg: [number, number, number] }, at: (s: number) => V3, heightAt: HeightAt): void {
  const { head, dir } = b;
  if (b.imp >= 0) { lean.set(...slopeRound(heightAt, head[0], head[2], Math.max(...b.rg, 1)), head[0], head[2]); return; }
  const back = Math.min(b.tail, b.sp * b.fl), up = back > 0.1 ? (head[1] - at(b.fl - back / b.sp)[1]) / back : 0;
  lean.set(up * dir[0], up * dir[2], head[0], head[2]);
}

/** The volume's box: a unit cube stretched over uLo..uHi in the ball's frame. vWorld is the box's surface point. */
export const VOL_VERT = /* glsl */ `
uniform vec3 uP, uDir, uSide, uLo, uHi;
out vec3 vWorld;
void main() {
  vec3 l = mix(uLo, uHi, position * 0.5 + 0.5);
  vec3 wp = uP + uDir * l.x + vec3(0.0, l.y, 0.0) + uSide * l.z;
  vWorld = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

/** The volume's mesh: its back faces ray-march `frag` through the box, over everything (no depth test), hidden until drawn. */
export function volMesh(u: Record<string, THREE.IUniform> & { uLean: { value: THREE.Vector4 } }, frag: string, name: string, renderOrder = 3): THREE.Mesh {
  const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, vertexShader: VOL_VERT, fragmentShader: frag, side: THREE.BackSide }));
  m.depthTest = false;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), m);
  mesh.frustumCulled = false; mesh.renderOrder = renderOrder; mesh.visible = false;
  mesh.name = name;
  leanShaders(mesh, u.uLean);
  return mesh;
}

/** Free a mesh's geometry and its one material. */
export function disposeMesh(mesh: THREE.Mesh): void { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }

/** A lean's slope in one float (each way to 1/256, up to 2 u a u), for a look whose pieces lie flat on the floor and carry it in a spare field; FLAT_LEAN reads it. */
export const packLean = ({ x, y }: { x: number; y: number }): number => {
  const q = (v: number): number => Math.round((Math.min(2, Math.max(-2, v)) + 2) * 256);
  return q(x) * 2048 + q(y);
};
export const FLAT_LEAN = /* glsl */ `vec2 flatLean(float v) { float x = floor(v / 2048.0); return vec2(x, v - x * 2048.0) / 256.0 - 2.0; }`;

/** Floats a piece takes in a layer's list: a (3), b (3), w (4), x (4). */
const FLOATS = 14;

/** How a look's piece batch is made: its shaders and uniforms, how many pieces a layer holds, and its layers. */
export interface SegBatchOpts {
  vert: string; frag: string;
  uniforms: Record<string, THREE.IUniform>;
  /** Pieces per layer. */
  cap: number;
  /** Layers, drawn in order (a later layer over an earlier one); 1 by default. */
  layers?: number;
  renderOrder: number;
  name: string;
  /** False: drawn over everything. */
  depthTest?: boolean;
  /** Pieces this thin or thinner are dropped (u); 0 by default. */
  minHalf?: number;
}

/**
 * Pieces for a look's particles: each a quad from a to b, `half` wide, facing the camera (the look's vertex shader
 * places it). Per vertex it gets aA, aB (the ends), aC (the corner: along 0..1, across -1..1) and aW, aX (four floats
 * each, the look's own: aW.x is the half-width, aW.y the strength, aW.w the seed). A frame is clear(), put() per piece,
 * end(); a look wraps put() in its own seg() with its own fields.
 */
export class SegBatch {
  /** How the pieces put from now on lie on a hillside (level by default): a look that lays a blast out over level ground sets it, and clears it after (`onHill`). */
  readonly lean = new THREE.Vector4();
  readonly mesh: THREE.Mesh;
  private readonly cap: number;
  private readonly minHalf: number;
  private readonly a: Float32Array; private readonly b: Float32Array;
  private readonly w: Float32Array; private readonly x: Float32Array;
  private readonly lay: Float32Array[];
  private readonly cnt: number[];

  constructor(o: SegBatchOpts) {
    const layers = o.layers ?? 1;
    this.cap = o.cap; this.minHalf = o.minHalf ?? 0;
    const N = o.cap * layers;
    this.a = new Float32Array(N * 4 * 3); this.b = new Float32Array(N * 4 * 3);
    this.w = new Float32Array(N * 4 * 4); this.x = new Float32Array(N * 4 * 4);
    this.lay = Array.from({ length: layers }, () => new Float32Array(o.cap * FLOATS));
    this.cnt = new Array<number>(layers).fill(0);
    const g = new THREE.BufferGeometry(), c = new Float32Array(N * 4 * 2), idx = new Uint32Array(N * 6);
    for (let i = 0; i < N; i++) {
      c.set([0, -1, 1, -1, 1, 1, 0, 1], i * 8);
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 4 * 3), 3));
    g.setAttribute('aA', new THREE.BufferAttribute(this.a, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aB', new THREE.BufferAttribute(this.b, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aC', new THREE.BufferAttribute(c, 2));
    g.setAttribute('aW', new THREE.BufferAttribute(this.w, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aX', new THREE.BufferAttribute(this.x, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: o.uniforms, vertexShader: o.vert, fragmentShader: o.frag, side: THREE.DoubleSide }));
    if (o.depthTest === false) m.depthTest = false;
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = o.renderOrder;
    this.mesh.name = o.name;
  }

  /** The material's uniforms. */
  get uniforms(): Record<string, THREE.IUniform> { return (this.mesh.material as THREE.ShaderMaterial).uniforms; }

  /** Draws ball b's hit with `draw`, laid out over level ground, so that it lies as the ground does round where it struck. */
  onHill(b: { head: V3; rg: [number, number, number] }, heightAt: HeightAt, draw: () => void): void {
    this.lean.set(...slopeRound(heightAt, b.head[0], b.head[2], Math.max(...b.rg, 1)), b.head[0], b.head[2]);
    draw();
    this.lean.set(0, 0, 0, 0);
  }

  /** Start a frame: no pieces. */
  clear(): void { this.cnt.fill(0); }

  /**
   * One piece in `layer`, from p to q (a dot if they meet): aW = (half, k, w2, seed % 1000), aX = (kind, age, x2, x3).
   * Dropped when the layer is full, `k` is next to nothing or it's no wider than minHalf.
   */
  put(layer: number, p: V3, q: V3, half: number, k: number, w2: number, seed: number, kind: number, age: number, x2: number, x3: number): void {
    const n = this.cnt[layer];
    if (n >= this.cap || k <= 0.003 || half <= this.minHalf) return;
    this.lay[layer].set([p[0], p[1] + leanAt(this.lean, p[0], p[2]), p[2], q[0], q[1] + leanAt(this.lean, q[0], q[2]), q[2], half, k, w2, seed % 1000, kind, age, x2, x3], n * FLOATS);
    this.cnt[layer] = n + 1;
  }

  /** End the frame: the layers' pieces into the attributes, in layer order. */
  end(): void {
    let o = 0;
    for (let l = 0; l < this.lay.length; l++) {
      const src = this.lay[l];
      for (let i = 0; i < this.cnt[l]; i++, o++) {
        const f = i * FLOATS;
        for (let v = 0; v < 4; v++) {
          const j = o * 4 + v;
          this.a.set(src.subarray(f, f + 3), j * 3); this.b.set(src.subarray(f + 3, f + 6), j * 3);
          this.w.set(src.subarray(f + 6, f + 10), j * 4); this.x.set(src.subarray(f + 10, f + 14), j * 4);
        }
      }
    }
    const g = this.mesh.geometry;
    for (const k of ['aA', 'aB', 'aW', 'aX']) g.attributes[k].needsUpdate = true;
    g.setDrawRange(0, o * 6);
    this.mesh.visible = o > 0;
  }

  dispose(): void { disposeMesh(this.mesh); }
}
