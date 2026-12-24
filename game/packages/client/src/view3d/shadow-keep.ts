/**
 * The sun's shadow map, redrawn only where something moves. What stands still (the kit scene) is drawn into a map of its
 * own and kept; each frame the patches where bodies and spells stood in the last one are put back from it, and what moves
 * is drawn on top. The kept map is drawn again when the view nears the edge of the sun's box (which stays put until
 * then), or when something still changes: a scene or mood loaded, a wall starting or ending its cut (fade.ts).
 * why: code/2026-12-19-keep-still-shadows
 */
import * as THREE from 'three';

/** Room kept between what the view sees and the edge of the sun's box, for the soft shadow's filter (u). */
const EDGE = 1;
/** The lowest and highest ground looked for at the view's corners, from the camera's target (u). */
const LOW = -6, HIGH = 6;

export type Patch = { x0: number; y0: number; x1: number; y1: number };

/** The sun's sideways and upward axes for light coming from `dir`, as three's shadow camera turns itself. */
export function sunAxes(dir: THREE.Vector3): [THREE.Vector3, THREE.Vector3] {
  const z = dir.clone().normalize(), x = new THREE.Vector3(0, 1, 0).cross(z).normalize();
  return [x, z.clone().cross(x)];
}

/** `t` moved by less than a texel, so that boxes centred on two such points have their texels in the same places. */
export function snapped(t: THREE.Vector3, [x, y]: [THREE.Vector3, THREE.Vector3], texel: number): THREE.Vector3 {
  const a = t.dot(x), b = t.dot(y);
  return t.clone().addScaledVector(x, Math.round(a / texel) * texel - a).addScaledVector(y, Math.round(b / texel) * texel - b);
}

/** Whether the ground the camera sees lies inside the box of half width `half` round `held`. */
export function boxHolds(held: THREE.Vector3, [x, y]: [THREE.Vector3, THREE.Vector3], half: number, cam: THREE.Camera, groundY: number): boolean {
  const eye = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), d = new THREE.Vector3();
  for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (const h of [LOW, HIGH]) {
    d.set(u, v, 0.5).unproject(cam).sub(eye);
    const k = (groundY + h - eye.y) / d.y;
    if (!(k > 0)) return false;   // (a corner that sees the sky)
    d.multiplyScalar(k).add(eye).sub(held);
    if (Math.abs(d.dot(x)) > half - EDGE || Math.abs(d.dot(y)) > half - EDGE) return false;
  }
  return true;
}

/** A geometry's own box, and its bones' reach, as of the version of its vertices they were worked out from. */
type Extent = { version: number; box?: THREE.Box3; reach?: Float32Array };
const extents = new WeakMap<THREE.BufferGeometry, Extent>();
function extentOf(g: THREE.BufferGeometry): Extent {
  const at = g.attributes.position as THREE.BufferAttribute & { data?: THREE.InterleavedBuffer }, version = (at.data ?? at).version;
  let e = extents.get(g);
  if (!e || e.version !== version) extents.set(g, (e = { version }));
  return e;
}
/** The box round a geometry's vertices as they are now (its own boundingBox may be older than they are). */
function boxOf(g: THREE.BufferGeometry): THREE.Box3 {
  return (extentOf(g).box ??= new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute));
}
/** How far from each bone the skin it moves reaches, in the bone's own space: a skinned vertex is a mean of points that near its bones. */
function boneReach(m: THREE.SkinnedMesh): Float32Array {
  const e = extentOf(m.geometry);
  if (e.reach) return e.reach;
  const r = new Float32Array(m.skeleton.bones.length).fill(-1);
  const g = m.geometry, pos = g.attributes.position, ix = g.attributes.skinIndex, w = g.attributes.skinWeight, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) for (let k = 0; k < 4; k++) {
    if (w.getComponent(i, k) <= 0) continue;
    const b = ix.getComponent(i, k);
    v.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix).applyMatrix4(m.skeleton.boneInverses[b]);
    r[b] = Math.max(r[b], v.length());
  }
  return (e.reach = r);
}

/** Balls (points: a box's corners) whose hull holds everything `o` casts, or null when that isn't known (instances, morphs). A depth
 * material of a mesh's own may only take away from its shape, as those of the cut walls and the vines do.. */
export function ballsOf(o: THREE.Object3D): THREE.Sphere[] | null {
  const m = o as THREE.SkinnedMesh;
  if (!m.isMesh || (o as THREE.InstancedMesh).isInstancedMesh || (o as THREE.BatchedMesh).isBatchedMesh) return null;
  if ((m.geometry as THREE.InstancedBufferGeometry).isInstancedBufferGeometry || Object.keys(m.geometry.morphAttributes).length) return null;
  if (m.isSkinnedMesh) {
    if (m.bindMode !== THREE.AttachedBindMode) return null;
    const r = boneReach(m), out: THREE.Sphere[] = [];
    m.skeleton.bones.forEach((b, i) => { if (r[i] >= 0) out.push(new THREE.Sphere(new THREE.Vector3().setFromMatrixPosition(b.matrixWorld), r[i] * b.matrixWorld.getMaxScaleOnAxis())); });
    return out;
  }
  const { min, max } = boxOf(m.geometry), out: THREE.Sphere[] = [];
  for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) out.push(new THREE.Sphere(new THREE.Vector3(x, y, z).applyMatrix4(m.matrixWorld), 0));
  return out;
}

/** The texels of an n-wide map those balls can touch, or null when they touch none. */
export function patchOf(balls: THREE.Sphere[], cam: THREE.OrthographicCamera, n: number): Patch | null {
  const p = { x0: n, y0: n, x1: 0, y1: 0 }, c = new THREE.Vector3(), k = n / (cam.right - cam.left);
  for (const b of balls) {
    c.copy(b.center).applyMatrix4(cam.matrixWorldInverse);
    const x = (c.x - cam.left) * k, y = (c.y - cam.bottom) * k, r = b.radius * k + 2;
    p.x0 = Math.min(p.x0, x - r); p.y0 = Math.min(p.y0, y - r); p.x1 = Math.max(p.x1, x + r); p.y1 = Math.max(p.y1, y + r);
  }
  p.x0 = Math.max(0, Math.floor(p.x0)); p.y0 = Math.max(0, Math.floor(p.y0)); p.x1 = Math.min(n, Math.ceil(p.x1)); p.y1 = Math.min(n, Math.ceil(p.y1));
  return p.x1 > p.x0 && p.y1 > p.y0 ? p : null;
}

const area = (p: Patch) => (p.x1 - p.x0) * (p.y1 - p.y0);
/** The same patches with those joined that cover no more together than apart. */
export function joined(ps: Patch[]): Patch[] {
  const out: Patch[] = [];
  for (let p of ps) {
    for (let i = 0; i < out.length; i++) {
      const q = out[i], u = { x0: Math.min(p.x0, q.x0), y0: Math.min(p.y0, q.y0), x1: Math.max(p.x1, q.x1), y1: Math.max(p.y1, q.y1) };
      if (area(u) <= area(p) + area(q)) { p = u; out.splice(i, 1); i = -1; }
    }
    out.push(p);
  }
  return out;
}

type Render = (lights: THREE.Light[], scene: THREE.Object3D, camera: THREE.Camera) => void;
/** What ShadowKeep asks of the view each frame. */
export interface ShadowHost {
  scene: THREE.Scene; still: THREE.Object3D; sun: THREE.DirectionalLight;
  /** Whether shadows may be kept now (the option is on and no cost switch hides anything). */
  on(): boolean;
  /** The meshes under `still` whose shadow is changing now (walls being cut: fade.ts). */
  cut(): Iterable<THREE.Mesh>;
  /** Changes whenever a still shadow does, or the set `cut` gives. */
  version(): string;
}

export class ShadowKeep {
  private kept: THREE.WebGLRenderTarget | null = null;
  private dirty = true;
  private seen = '';
  private held: THREE.Vector3 | null = null;
  /** Where what moves was drawn in the last frame; null: anywhere. */
  private last: Patch[] | null = null;
  private turning: THREE.Mesh[] | null = null;
  private readonly moving = new THREE.Object3D();
  private readonly stay = new THREE.Object3D();
  /** Times the kept map was drawn, and times all of it was put back. */
  readonly stats = { drawn: 0, whole: 0 };

  constructor(private renderer: THREE.WebGLRenderer, private host: ShadowHost) {
    const sm = renderer.shadowMap as unknown as { render: Render }, inner = sm.render;
    sm.render = (lights, scene, camera) => this.render(inner.bind(sm), lights, scene, camera);
  }

  /** Something that stands still changed its shadow: draw the kept map again. */
  invalidate(): void { this.dirty = true; this.turning = null; }

  /** Place the sun's box for this frame: where it was, while that holds all the view sees. `at` sets the sun over a point. */
  place(t: THREE.Vector3, at: (t: THREE.Vector3, out: THREE.Vector3) => THREE.Vector3, cam: THREE.Camera): void {
    const { sun } = this.host, sc = sun.shadow.camera;
    if (!this.host.on()) this.held = null;
    else {
      const axes = sunAxes(at(new THREE.Vector3(), new THREE.Vector3()));
      if (this.dirty || !this.held || !boxHolds(this.held, axes, sc.right, cam, t.y)) {
        const h = snapped(t, axes, (sc.right - sc.left) / sun.shadow.mapSize.x);
        if (!this.held || this.held.distanceToSquared(h) > 1e-8) { this.held = h; this.dirty = true; }
      }
    }
    const c = this.held ?? t;
    at(c, sun.position); sun.target.position.copy(c);
  }

  /** Whether the next render draws what stands still into the shadow map. */
  get due(): boolean {
    const map = this.host.sun.shadow.map;
    return !this.host.on() || this.dirty || !map || !this.kept || this.kept.width !== map.width || map.width !== this.host.sun.shadow.mapSize.x || this.seen !== this.host.version();
  }

  private render(cast: Render, lights: THREE.Light[], scene: THREE.Object3D, camera: THREE.Camera): void {
    const r = this.renderer, sm = r.shadowMap, { sun, still } = this.host, sh = sun.shadow;
    if (!sm.enabled || (!sm.autoUpdate && !sm.needsUpdate) || !lights.length) return cast(lights, scene, camera);
    // the first map of a size is three's to make: that frame draws everything, as do those with nothing kept
    if (!this.host.on() || scene !== this.host.scene || lights.length !== 1 || lights[0] !== sun || !sh.map || sh.map.width !== sh.mapSize.x) { this.dirty = true; return cast(lights, scene, camera); }
    const live = sh.map as THREE.WebGLRenderTarget, n = live.width;
    const changing = [...this.turners(), ...this.host.cut()];
    if (this.due) {
      if (this.kept?.width !== n) {
        this.drop();
        this.kept = new THREE.WebGLRenderTarget(n, n, { format: THREE.RedFormat, depthTexture: live.depthTexture!.clone() });   // (only its depth is read)
      }
      const was = changing.filter((m) => m.castShadow);
      for (const m of was) m.castShadow = false;
      this.stay.children = [still]; sh.map = this.kept;
      try { cast(lights, this.stay, camera); } finally { sh.map = live; for (const m of was) m.castShadow = true; }
      this.dirty = false; this.seen = this.host.version(); this.last = null; this.stats.drawn++;
    }
    this.moving.children = [...scene.children.filter((c) => c !== still), ...changing.filter(shown)];
    const drawn = new Set<THREE.Object3D>(), draw = r.renderBufferDirect, clear = r.clear;
    r.renderBufferDirect = (...a) => { drawn.add(a[4]); draw.apply(r, a); };
    r.clear = () => this.putBack(live);   // three clears the map once it is bound: the kept shadows go there instead
    try { cast(lights, this.moving, camera); } finally { r.renderBufferDirect = draw; r.clear = clear; }
    this.last = this.patches(drawn, sh.camera as THREE.OrthographicCamera, n);
  }

  private patches(drawn: Set<THREE.Object3D>, cam: THREE.OrthographicCamera, n: number): Patch[] | null {
    const out: Patch[] = [];
    for (const o of drawn) {
      if ((o as THREE.InstancedMesh).count === 0) continue;
      const balls = ballsOf(o);
      if (!balls) return null;
      const p = patchOf(balls, cam, n);
      if (p) out.push(p);
    }
    const all = joined(out);
    return all.reduce((a, p) => a + area(p), 0) > n * n ? null : all;
  }

  /** Copy the kept depth over what moved in the last frame. `live` is bound. */
  private putBack(live: THREE.WebGLRenderTarget): void {
    const r = this.renderer, g = r.getContext() as WebGL2RenderingContext, n = live.width;
    const fb = (t: THREE.WebGLRenderTarget) => (r.properties.get(t) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer;
    r.state.bindFramebuffer(g.READ_FRAMEBUFFER, fb(this.kept!)); r.state.bindFramebuffer(g.DRAW_FRAMEBUFFER, fb(live));
    if (!this.last) this.stats.whole++;
    for (const p of this.last ?? [{ x0: 0, y0: 0, x1: n, y1: n }]) g.blitFramebuffer(p.x0, p.y0, p.x1, p.y1, p.x0, p.y0, p.x1, p.y1, g.DEPTH_BUFFER_BIT, g.NEAREST);
    r.state.bindFramebuffer(g.READ_FRAMEBUFFER, null);
  }

  /** The kit's meshes that turn or grow, found once a scene (kit-render.ts spinKit, overgrowth.ts). */
  private turners(): THREE.Mesh[] {
    if (this.turning) return this.turning;
    const out: THREE.Mesh[] = [];
    const walk = (o: THREE.Object3D, moves: boolean) => {
      moves ||= o.name.toLowerCase().startsWith('spin') || !!o.userData.shadowMoves;
      if (moves && (o as THREE.Mesh).isMesh && o.castShadow) out.push(o as THREE.Mesh);
      for (const c of o.children) walk(c, moves);
    };
    walk(this.host.still, false);
    return (this.turning = out);
  }

  private drop(): void { this.kept?.depthTexture?.dispose(); this.kept?.dispose(); this.kept = null; }
  dispose(): void { this.drop(); }
}

/** Whether a mesh and all it hangs under are visible. */
function shown(o: THREE.Object3D): boolean { for (let x: THREE.Object3D | null = o; x; x = x.parent) if (!x.visible) return false; return true; }
