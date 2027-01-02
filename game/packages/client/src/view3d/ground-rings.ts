/** Rings and discs that lie on the ground, each of them filled from its middle or bright part of the way round: what a rule of a fight shows of itself (twists.ts, post.ts). */
import * as THREE from 'three';

/** u they lie over the ground. */
const LIFT = 0.07;
const RING_VERT = /* glsl */ `
attribute vec4 aCol; attribute vec4 aLook;
varying vec2 vP; varying vec4 vCol; varying vec4 vLook;
void main() { vP = position.xz; vCol = aCol; vLook = aLook; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`;
/** aLook: how far the disc is filled from its middle (0 to 1), how strong the fill is, which share of the way round the rim is bright, and how broad the rim is. */
const RING_FRAG = /* glsl */ `
varying vec2 vP; varying vec4 vCol; varying vec4 vLook;
void main() {
  if (vLook.w < 0.0) { // (a soft pool, with no edge)
    float d = length(vP) * (1.0 + 0.06 * sin(atan(vP.y, vP.x) * 3.0 + vLook.x)), s = (1.0 - smoothstep(0.35, 1.0, d)) * vCol.a;
    if (s <= 0.0) discard;
    gl_FragColor = vec4(vCol.rgb, s);
    #include <colorspace_fragment>
    return;
  }
  float r = length(vP), e = fwidth(r) * 1.5, in1 = 1.0 - smoothstep(1.0 - e, 1.0, r); if (in1 <= 0.0) discard;
  float rim = smoothstep(1.0 - vLook.w - e, 1.0 - vLook.w, r), turn = fract(atan(vP.x, -vP.y) / 6.2831853 + 1.0), lit = step(turn, vLook.z);
  float fill = (1.0 - smoothstep(vLook.x - e, vLook.x + e, r)) * vLook.y + 0.10;
  float a = max(rim * mix(0.16, 0.95, lit), fill) * in1 * vCol.a;
  gl_FragColor = vec4(vCol.rgb, a);
  #include <colorspace_fragment>
}`;

export class GroundRings {
  readonly mesh: THREE.InstancedMesh;
  private readonly col: THREE.InstancedBufferAttribute; private readonly look: THREE.InstancedBufferAttribute;
  private readonly o = new THREE.Object3D();
  private n = 0;

  constructor(private readonly most: number) {
    const plane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4); this.look = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4);
    plane.setAttribute('aCol', this.col); plane.setAttribute('aLook', this.look);
    this.mesh = new THREE.InstancedMesh(plane, new THREE.ShaderMaterial({ vertexShader: RING_VERT, fragmentShader: RING_FRAG, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), most);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.raycast = () => {}; this.mesh.renderOrder = 3;
  }

  /** Before the first of a frame. */
  begin(): void { this.n = 0; }
  add(at: THREE.Vector3, r: number, col: THREE.Color, a: number, fill = 0, strong = 0, round = 1, rim = 0.06): void {
    if (this.n >= this.most) return;
    const o = this.o; o.position.set(at.x, at.y + LIFT, at.z); o.scale.set(r, 1, r); o.updateMatrix();
    this.mesh.setMatrixAt(this.n, o.matrix); this.col.setXYZW(this.n, col.r, col.g, col.b, a); this.look.setXYZW(this.n++, fill, strong, round, rim);
  }
  /** A soft pool out to r, strongest in its middle: light that falls on the ground, or a shade. `seed`: whose it is, so that its edge stays the same as it moves. */
  soft(at: THREE.Vector3, r: number, col: THREE.Color, a: number, seed: number): void { this.add(at, r, col, a, seed, 0, 0, -1); }
  /** After the last of a frame. */
  end(): void { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = this.col.needsUpdate = this.look.needsUpdate = true; }
}
