/**
 * Small drawn pieces for the Shard stream's extras (stream-arcane.ts, stream-cold.ts): one draw call of quads, each a
 * segment p to q with a half-width, rebuilt every frame from the records, so a look stays a pure function of the clock
 * and its records (rollback and frozen frames draw the same).
 *
 * A piece faces the camera as a ribbon along p to q (a dot where they meet), or lies flat on the floor (`flat`). The
 * family's fragment code writes `vec4 piece(PieceIn i)` (premultiplied linear RGBA); the kit fades it softly where it
 * meets the scene.
 */
import * as THREE from 'three';
import type { V3 } from './lightning';
import { HASH, NOISE } from './glsl';
import { premulMaterial } from './particles';
import { FX_U } from './stage';

const FLOATS = 14;

const VERT = /* glsl */ `
in vec3 aA, aB; in vec2 aC; in vec4 aW, aX;
out float vAlong, vAcross, vLen, vHalf, vViewZ;
out vec4 vW, vX; out vec3 vWp;
void main() {
  vec3 d = aB - aA; float len = length(d); vec3 dir = len > 1e-5 ? d / len : vec3(1.0, 0.0, 0.0);
  float H = aW.x, isFlat = aW.z;
  // a flat segment meets its neighbours edge to edge (no round ends, which would bead where they overlap)
  float ext = isFlat > 0.5 && len > 1e-3 ? 0.0 : H;
  float along = mix(-ext, len + ext, aC.x);
  vec3 p = aA + dir * along, side;
  if (isFlat > 0.5) side = len > 1e-5 ? normalize(vec3(-dir.z, 0.0, dir.x)) : vec3(0.0, 0.0, 1.0);
  else { side = cross(dir, normalize(cameraPosition - p)); float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(0.0, 1.0, 0.0); }
  vec3 wp = p + side * aC.y * H;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vAlong = along; vAcross = aC.y * H; vLen = len; vHalf = H; vViewZ = mv.z; vW = aW; vX = aX; vWp = wp;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = (body: string, soft: number) => /* glsl */ `
#include <packing>
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar, uT;
${HASH}
${NOISE}
in float vAlong, vAcross, vLen, vHalf, vViewZ;
in vec4 vW, vX; in vec3 vWp;
out vec4 fxColor;
/** along: u from p (−H before it); across: u from the line; s: distance from the segment over H (0 on it, 1 its edge). */
struct PieceIn { float along, across, len, hw, s, u, k, seed, kind, age, heat, ex; vec3 wp; };
${body}
void main() {
  PieceIn i;
  i.along = vAlong; i.across = vAcross; i.len = vLen; i.hw = vHalf;
  float o = vAlong < 0.0 ? -vAlong : max(vAlong - vLen, 0.0);
  i.s = length(vec2(vAcross, o)) / vHalf; i.u = vLen > 1e-4 ? clamp(vAlong / vLen, 0.0, 1.0) : 0.5;
  i.k = vW.y; i.seed = vW.w; i.kind = vX.x; i.age = vX.y; i.heat = vX.z; i.ex = vX.w; i.wp = vWp;
  vec4 c = piece(i);
  if (c.a < 0.003 && c.r + c.g + c.b < 0.003) discard;
  // a flat piece lies just over the floor: no soft fade (it would fade it out), the depth test alone
  if (vW.z > 0.5) { fxColor = c; return; }
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  fxColor = c * clamp((scene + vViewZ) / ${soft.toFixed(3)}, 0.0, 1.0);
}`;

/** One draw call of pieces (see the file's head). begin(), seg() each piece, end() every frame. */
export class StreamBits {
  readonly mesh: THREE.Mesh;
  readonly u: { uT: THREE.IUniform<number> };
  private a: Float32Array; private b: Float32Array; private w: Float32Array; private x: Float32Array;
  private buf: Float32Array;
  private n = 0;

  /** `frag`: GLSL with `vec4 piece(PieceIn i)` and any uniforms it declares (passed in `uniforms`). */
  constructor(readonly cap: number, frag: string, name: string, uniforms: Record<string, THREE.IUniform> = {}, order = 6, soft = 0.2) {
    const g = new THREE.BufferGeometry(), c = new Float32Array(cap * 8), idx = new Uint32Array(cap * 6);
    for (let i = 0; i < cap; i++) {
      c.set([0, -1, 1, -1, 1, 1, 0, 1], i * 8);
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    this.a = new Float32Array(cap * 12); this.b = new Float32Array(cap * 12);
    this.w = new Float32Array(cap * 16); this.x = new Float32Array(cap * 16);
    this.buf = new Float32Array(cap * FLOATS);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cap * 12), 3));
    g.setAttribute('aA', new THREE.BufferAttribute(this.a, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aB', new THREE.BufferAttribute(this.b, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aC', new THREE.BufferAttribute(c, 2));
    g.setAttribute('aW', new THREE.BufferAttribute(this.w, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aX', new THREE.BufferAttribute(this.x, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.u = { uT: { value: 0 } };
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...FX_U, ...uniforms, ...this.u, uSeed: { value: 0 } }, vertexShader: VERT, fragmentShader: FRAG(frag, soft), side: THREE.DoubleSide }));
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.name = name;
    this.mesh.visible = false;
  }

  begin(t: number): void { this.n = 0; this.u.uT.value = t; }

  /** One piece from p to q (a dot if they meet): `half` its half-width (u), `k` its strength, `flat` on the floor. */
  seg(p: V3, q: V3, half: number, k: number, seed: number, kind: number, age = 0, heat = 0, ex = 0, flat = false): void {
    if (this.n >= this.cap || k <= 0.003 || half <= 0) return;
    this.buf.set([p[0], p[1], p[2], q[0], q[1], q[2], half, k, flat ? 1 : 0, seed % 1000, kind, age, heat, ex], this.n * FLOATS);
    this.n++;
  }

  end(): void {
    const src = this.buf;
    for (let i = 0; i < this.n; i++) {
      const f = i * FLOATS;
      for (let v = 0; v < 4; v++) {
        const j = i * 4 + v;
        this.a.set(src.subarray(f, f + 3), j * 3); this.b.set(src.subarray(f + 3, f + 6), j * 3);
        this.w.set(src.subarray(f + 6, f + 10), j * 4); this.x.set(src.subarray(f + 10, f + 14), j * 4);
      }
    }
    const g = this.mesh.geometry;
    for (const k of ['aA', 'aB', 'aW', 'aX']) g.attributes[k].needsUpdate = true;
    g.setDrawRange(0, this.n * 6);
    this.mesh.visible = this.n > 0;
  }

  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
