/**
 * The camera for what is worked out over level ground (fluid.ts's air, fluid-water.ts's drops) but lies on a hillside: the picture is sheared up
 * and down by `lean` (u up for each u along x and z, then the x and z it stays level at). Nothing in the air knows of the slope.
 * `leanShaders` does the same for an effect drawn among the others: its shaders work over level ground, and what they draw is sheared.
 * why: code/2026-12-28-slopes-between-shelves, code/2026-12-29-spells-lean-with-the-hill
 */
import * as THREE from 'three';

const eye = new THREE.PerspectiveCamera(), shear = new THREE.Matrix4();
eye.matrixAutoUpdate = eye.matrixWorldAutoUpdate = false;
export function leaned(cam: THREE.Camera, { x, y, z, w }: THREE.Vector4): THREE.Camera {
  if (!x && !y) return cam;
  const c = cam as THREE.PerspectiveCamera;
  eye.near = c.near; eye.far = c.far; eye.projectionMatrix.copy(c.projectionMatrix); eye.projectionMatrixInverse.copy(c.projectionMatrixInverse);
  shear.set(1, 0, 0, 0, x, 1, y, -x * z - y * w, 0, 0, 1, 0, 0, 0, 0, 1);
  eye.matrixWorldInverse.multiplyMatrices(c.matrixWorldInverse, shear); eye.matrixWorld.copy(eye.matrixWorldInverse).invert();
  return eye;
}

/** u between two looks at the ground, and how much it may change between them before it is a ledge and no slope. */
const LOOK = 0.5, LEDGE = 0.6;
/** How steep the ground is on the whole (u up a u) from (x, z) along the unit vector (ux, uz) for `far` u, or up to the first ledge: what flies over a cliff goes straight on. */
export function rise(h: (x: number, z: number) => number, x: number, z: number, ux: number, uz: number, far: number): number {
  const from = h(x, z), n = Math.max(1, Math.round(far / LOOK)), d = far / n;
  let was = from;
  for (let i = 1; i <= n; i++) {
    const y = h(x + ux * d * i, z + uz * d * i);
    if (!(Math.abs(y - was) <= LEDGE)) break;
    was = y;
  }
  return (was - from) / far;
}

const LEANT = /* glsl */ `
uniform vec4 uLean;
mat4 leanView(mat4 v) { return v * mat4(1.0, uLean.x, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, uLean.y, 1.0, 0.0, 0.0, -dot(uLean.xy, uLean.zw), 0.0, 1.0); }
vec3 leanEye(vec3 e) { return e - vec3(0.0, dot(uLean.xy, e.xz - uLean.zw), 0.0); }
#define viewMatrix leanView(viewMatrix)
#define modelViewMatrix (viewMatrix * modelMatrix)
#define cameraPosition leanEye(cameraPosition)
`;
/** Marks a mesh that takes the ground's height point by point: a lean leaves it alone. */
export const lies = <T extends THREE.Object3D>(o: T): T => { o.userData.lies = true; return o; };
/** Makes everything under `root` lie along the hillside `lean` says (as in `leaned`), but what already `lies` on the ground. Call it once, before anything there is drawn. */
export function leanShaders(root: THREE.Object3D, lean: { value: THREE.Vector4 }): void {
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
    if (o.userData.lies || !m?.isShaderMaterial || m.userData.leans) return;
    m.userData.leans = true; m.uniforms.uLean = lean; m.vertexShader = LEANT + m.vertexShader; m.fragmentShader = LEANT + m.fragmentShader;
  });
}
/** How far (u) `lean` lifts what is drawn at (x, z). */
export const leanAt = (l: THREE.Vector4, x: number, z: number): number => l.x * (x - l.z) + l.y * (z - l.w);
/** Turns `lean` towards a slope of (gx, gz) at (x, z): at once when `dt` is Infinity, else over about a tenth of a second, so a ledge the aim sweeps over doesn't jerk it. */
export function leanTo(l: THREE.Vector4, gx: number, gz: number, x: number, z: number, dt = Infinity): void {
  const k = 1 - Math.exp(-12 * Math.max(0, dt));
  if (k === 1) l.set(gx, gz, x, z);
  else l.set(l.x + (gx - l.x) * k, l.y + (gz - l.y) * k, x, z);
}
/** The slope round (x, z), out to `r` u. */
export function slopeRound(h: (x: number, z: number) => number, x: number, z: number, r: number): [gx: number, gz: number] {
  return [(rise(h, x, z, 1, 0, r) - rise(h, x, z, -1, 0, r)) / 2, (rise(h, x, z, 0, 1, r) - rise(h, x, z, 0, -1, r)) / 2];
}
/** An effect that is thrown out round one spot, lying along the slope there: made once over its group, laid each time it is drawn. */
export class OnHill {
  readonly lean = { value: new THREE.Vector4() };
  constructor(root: THREE.Object3D) { leanShaders(root, this.lean); }
  /** Lie as the ground does round (x, z), out to `r` u; level with it at (x, z) itself. */
  lay(h: (x: number, z: number) => number, x: number, z: number, r: number): void { this.lean.value.set(...slopeRound(h, x, z, r), x, z); }
}
