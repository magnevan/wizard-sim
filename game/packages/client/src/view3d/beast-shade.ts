/** The soft shade on the ground under each small wild animal. Their cast shadows are lost in the grass, and without any you can't see that a leap or a flight is off the ground. One draw call. why: design/2027-01-02-wild-animals-you-cannot-hurt */
import * as THREE from 'three';
import { clearOf } from '../world/relief-map';

/** At most so many at once; how dark under one that stands, and u up at which a flyer has none. */
const MANY = 64, DARK = 0.72, NONE = 9;

export class BeastShade {
  private readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly dark = new THREE.InstancedBufferAttribute(new Float32Array(MANY), 1);
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private tilt = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3();
  constructor(parent: THREE.Object3D) {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); g.setAttribute('dark', this.dark);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'attribute float dark; varying float vD; varying vec2 vU; void main() { vD = dark; vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vD; varying vec2 vU; void main() { float a = vD * smoothstep(1.0, 0.25, length(vU)); if (a < 0.004) discard; gl_FragColor = vec4(0.0, 0.016, 0.004, a); }',
    }), MANY);
    this.mesh.frustumCulled = false; this.mesh.raycast = () => {}; this.clear(); parent.add(this.mesh);
  }
  clear(): void { this.mesh.count = 0; this.mesh.visible = false; }
  /** On the ground under one at (x, y), `up` u over it: half as `wide` and as `long`, turned by `turn`, and tilted as the ground is there. */
  add(x: number, y: number, ground: (x: number, y: number) => THREE.Vector3, up: number, wide: number, long: number, turn: number): void {
    const n = this.mesh.count, k = 1 - up / NONE; if (n >= MANY || k <= 0) return;
    const grow = 1.5 + 0.1 * up, r = Math.max(wide, long), e = ground(x + r, y).y, w = ground(x - r, y).y, s = ground(x, y + r).y, o = ground(x, y - r).y, at = ground(x, y);
    this.p.set((w - e) / (2 * r), 1, (o - s) / (2 * r)).normalize(); this.tilt.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, this.p); this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, turn).premultiply(this.tilt);
    this.p.set(at.x, at.y + clearOf(at.x, at.z) + 0.03, at.z); this.s.set(wide * grow, 1, long * grow);
    this.mesh.setMatrixAt(n, this.m.compose(this.p, this.q, this.s)); this.dark.setX(n, DARK * k); this.mesh.count = n + 1; this.mesh.visible = true;
    this.mesh.instanceMatrix.needsUpdate = this.dark.needsUpdate = true;
  }
}
