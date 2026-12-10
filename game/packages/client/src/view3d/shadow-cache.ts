/**
 * The sun's shadow map without redrawing the scene every frame: the kit scene's still pieces are drawn into a depth
 * picture of their own once (the cache), the shadow map starts as a copy of it, and each frame only what moves
 * (bodies, spell objects, the kit's turning parts, cloth, the vines that draw back) is drawn on top, after the patches
 * of the map the movers drew on the frame before are put back from the cache.
 *
 * The copy holds while the shadow camera stands still, so the sun's box no longer rides with the view: it steps over
 * a grid (STEP u) and the still pieces are drawn again at each step, and when the scene or the map's size changes.
 * Between steps the shadows' texels stay put on the ground, so their edges don't crawl as the view moves.
 *
 * It runs through three's own shadow pass, which clears the map and draws every castShadow object under the scene:
 *  - the still pieces have castShadow off but for the render that draws them into the cache, when the movers have it
 *    off instead and the pass is pointed at the cache (through a camera that sees nothing: only its shadow pass draws);
 *  - the pass's clear of the shadow map is skipped (renderer.clear is wrapped), so the map keeps the last frame;
 *  - the scene's first child is a mesh of rectangles (the patches, in the map's own space) with castShadow on and a
 *    depth material that writes the cache's depth whatever is there. In the picture itself it is drawn off screen.
 * A mover's patch is its bounding sphere with a margin; every FULL_EVERY frames the whole map is put back, so anything
 * that strayed outside its patch leaves no shadow behind for long.
 * why: code/2026-12-10-courtyard-frame-time
 */
import * as THREE from 'three';

/** The shadow camera's steps over the ground (u), and its box's half side: the old 45 u plus the most a step leaves it off centre. */
const STEP = 6, BOX = 48;
/** The layer of the camera that sees nothing; the lights are on it too, so that render's lights match the frame's. */
const NONE = 31;
/** The most patches a frame puts back one by one (more: the whole map), and how often the whole map is put back anyway (frames). */
const MAX_RECTS = 512, FULL_EVERY = 240;
/** A patch's margin round its mover's bounding sphere (u), and how much a skinned mesh's pose may reach past its rest sphere. */
const PAD = 0.75, POSE = 1.6;

export class ShadowCache {
  /** Off: every caster drawn every frame, the sun's box riding with the view (?shadowcache=0, to compare). */
  enabled = true;
  /** How many times the still pieces were drawn, and the movers in the last frame (the Stats panel's line). */
  refreshes = 0;
  movers = 0;
  private cache: THREE.WebGLRenderTarget | null = null;
  private still: THREE.Object3D[] = [];
  private stillSet = new Set<THREE.Object3D>();
  /** The kit scene's own movers (found once), and its root: the rest of the scene is walked each frame. */
  private kitMovers: THREE.Mesh[] = [];
  private root: THREE.Object3D | null = null;
  private dirty = true;
  private at = new THREE.Vector3(NaN, 0, 0);
  private fill: THREE.Mesh;
  private depth: THREE.ShaderMaterial;
  private pos = new Float32Array(MAX_RECTS * 18);
  /** The patches the movers drew on in the last frame, as x0, y0, x1, y1 in the map's clip space. */
  private drawn: number[] = [];
  private frames = 0;
  private refreshing = false;
  private nowhere = new THREE.PerspectiveCamera();
  private tiny = new THREE.WebGLRenderTarget(1, 1);
  private wasOn = false;
  private clear0: THREE.WebGLRenderer['clear'] | null = null;
  private renderer: THREE.WebGLRenderer | null = null;

  constructor(private scene: THREE.Scene, private sun: THREE.DirectionalLight) {
    const g = new THREE.BufferGeometry();
    const attr = new THREE.BufferAttribute(this.pos, 3);
    attr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', attr);
    g.setDrawRange(0, 0);
    // in the picture: nothing (every corner off screen). In the shadow pass three takes customDepthMaterial instead.
    const off = new THREE.ShaderMaterial({
      vertexShader: 'void main() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
      colorWrite: false, depthWrite: false, depthTest: false,
    });
    off.shadowSide = THREE.DoubleSide;
    this.depth = new THREE.ShaderMaterial({
      uniforms: { tCache: { value: null } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D tCache; varying vec2 vUv; void main() { gl_FragDepth = texture2D(tCache, vUv).r; gl_FragColor = vec4(1.0); }',
      depthFunc: THREE.AlwaysDepth, colorWrite: false,
    });
    this.fill = new THREE.Mesh(g, off);
    this.fill.name = 'shadow-cache-fill';
    this.fill.customDepthMaterial = this.depth;
    this.fill.castShadow = true; this.fill.frustumCulled = false; this.fill.visible = false;
    this.fill.raycast = () => {};
    // first in the scene: the pass draws in the scene's order, and the patches go back before the movers are drawn
    scene.add(this.fill);
    scene.children.splice(scene.children.indexOf(this.fill), 1);
    scene.children.unshift(this.fill);
    this.nowhere.layers.set(NONE);
    // any layer past 0 on the shadow camera makes the pass test objects against it, not against the frame's camera
    sun.shadow.camera.layers.enableAll();
  }

  /**
   * The still shadow casters under `root` (the kit scene, once built): everything there that casts, but what turns
   * (a model's spin nodes, as kit-batch.ts leaves them), what has a depth material of its own (cloth, the vines that
   * draw back) and skinned meshes. Hidden pieces count: fade.ts shows one in place of its batch while it cuts it.
   */
  setStill(root: THREE.Object3D): void {
    for (const o of this.still) o.castShadow = true;
    this.still = []; this.kitMovers = []; this.root = root;
    const walk = (o: THREE.Object3D, moving: boolean) => {
      moving ||= o.name.toLowerCase().startsWith('spin');
      const m = o as THREE.Mesh;
      if (m.isMesh && m.castShadow) {
        if (!moving && !m.customDepthMaterial && !(m as THREE.SkinnedMesh).isSkinnedMesh) this.still.push(m); else this.kitMovers.push(m);
      }
      for (const c of o.children) walk(c, moving);
    };
    walk(root, false);
    this.stillSet = new Set(this.still);
    this.wasOn = false;
    this.dirty = true;
  }

  /** The still pieces changed: draw them again at the next frame. */
  invalidate(): void { this.dirty = true; }

  /** Before a frame's render: place the sun over `target` (the view's middle on the ground) and bring the cache up to date. */
  update(renderer: THREE.WebGLRenderer, target: THREE.Vector3): void {
    const sun = this.sun, cam = sun.shadow.camera;
    this.wrapClear(renderer);
    const box = this.enabled ? BOX : 45;
    if (cam.right !== box) { cam.left = cam.bottom = -box; cam.right = cam.top = box; cam.updateProjectionMatrix(); this.dirty = true; }
    if (!this.enabled) {
      if (this.wasOn) { for (const o of this.still) o.castShadow = true; this.fill.visible = false; this.wasOn = false; }
      sun.position.set(target.x - 30, target.y + 40, target.z + 22); sun.target.position.copy(target);
      return;
    }
    const x = Math.round(target.x / STEP) * STEP, y = Math.round(target.y / STEP) * STEP, z = Math.round(target.z / STEP) * STEP;
    const moved = x !== this.at.x || y !== this.at.y || z !== this.at.z;
    this.at.set(x, y, z);
    sun.position.set(x - 30, y + 40, z + 22); sun.target.position.copy(this.at);
    const n = sun.shadow.mapSize.x;
    if (!this.cache || this.cache.width !== n) {
      this.cache?.dispose();
      this.cache = new THREE.WebGLRenderTarget(n, n, { depthTexture: new THREE.DepthTexture(n, n, THREE.UnsignedIntType) });
      const d = this.cache.depthTexture!;
      d.format = THREE.DepthFormat; d.compareFunction = null; d.minFilter = d.magFilter = THREE.NearestFilter;
      this.depth.uniforms.tCache.value = d;
      this.dirty = true;
    }
    if (!this.wasOn) { for (const o of this.still) o.castShadow = false; this.wasOn = true; this.dirty = true; }
    // a map three has yet to make (the first frame, a new size) starts empty: the whole of it goes back
    let full = !sun.shadow.map || ++this.frames % FULL_EVERY === 0;
    if (moved || this.dirty) { this.refresh(renderer); full = true; }
    this.fill.visible = true;
    this.patches(full);
  }

  /** The patches to put back this frame (what the movers drew on in the last one, or the whole map), and the movers' patches now. */
  private patches(full: boolean): void {
    const now = this.moverRects();
    const back = full || this.drawn.length > MAX_RECTS * 4 ? [-1, -1, 1, 1] : this.drawn;
    const p = this.pos;
    let k = 0;
    for (let i = 0; i < back.length; i += 4) {
      const x0 = back[i], y0 = back[i + 1], x1 = back[i + 2], y1 = back[i + 3];
      p[k++] = x0; p[k++] = y0; p[k++] = 0; p[k++] = x1; p[k++] = y0; p[k++] = 0; p[k++] = x1; p[k++] = y1; p[k++] = 0;
      p[k++] = x0; p[k++] = y0; p[k++] = 0; p[k++] = x1; p[k++] = y1; p[k++] = 0; p[k++] = x0; p[k++] = y1; p[k++] = 0;
    }
    const g = this.fill.geometry;
    g.attributes.position.needsUpdate = true;
    g.setDrawRange(0, k / 3);
    this.drawn = now;
  }

  private v = new THREE.Vector3();
  private sphere = new THREE.Sphere();
  private view = new THREE.Matrix4();

  /** Each mover's patch in the map's clip space: its bounding sphere, seen from the sun, with a margin. */
  private moverRects(): number[] {
    const out: number[] = [], sun = this.sun;
    // the shadow camera as the pass will set it: at the sun, looking at its target
    sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
    const eye = this.v.setFromMatrixPosition(sun.matrixWorld).clone(), to = new THREE.Vector3().setFromMatrixPosition(sun.target.matrixWorld);
    this.view.lookAt(eye, to, THREE.Object3D.DEFAULT_UP).setPosition(eye).invert();
    let n = 0;
    const add = (m: THREE.Mesh) => {
      n++;
      const s = this.sphere;
      const inst = m as THREE.InstancedMesh, skin = m as THREE.SkinnedMesh;
      if (inst.isInstancedMesh) { if (!inst.boundingSphere) inst.computeBoundingSphere(); s.copy(inst.boundingSphere!); }
      else { if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); s.copy(m.geometry.boundingSphere!); }
      s.applyMatrix4(m.matrixWorld);
      const r = (skin.isSkinnedMesh ? s.radius * POSE : s.radius) + PAD;
      const c = this.v.copy(s.center).applyMatrix4(this.view);
      const x0 = (c.x - r) / BOX, x1 = (c.x + r) / BOX, y0 = (c.y - r) / BOX, y1 = (c.y + r) / BOX;
      if (x1 < -1 || x0 > 1 || y1 < -1 || y0 > 1 || !Number.isFinite(x0 + y0 + r)) return;
      out.push(Math.max(-1, x0), Math.max(-1, y0), Math.min(1, x1), Math.min(1, y1));
    };
    const shown = (o: THREE.Object3D) => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false; return true; };
    for (const m of this.kitMovers) if (m.castShadow && shown(m)) add(m);
    const walk = (o: THREE.Object3D) => {
      if (!o.visible || o === this.root) return;
      const m = o as THREE.Mesh;
      if (m.castShadow && (m.isMesh || (o as THREE.Line).isLine || (o as THREE.Points).isPoints) && m !== this.fill && m.geometry) add(m);
      for (const c of o.children) walk(c);
    };
    // (the kit scene hangs somewhere under the scene: its subtree is skipped where the walk meets it)
    walk(this.scene);
    this.movers = n;
    return out;
  }

  /** Keep three's shadow pass from clearing the sun's map while the cache is on (the map carries over from frame to frame). */
  private wrapClear(renderer: THREE.WebGLRenderer): void {
    if (this.renderer === renderer) return;
    this.renderer = renderer;
    const clear0 = (this.clear0 = renderer.clear);
    renderer.clear = (...a: Parameters<THREE.WebGLRenderer['clear']>) => {
      if (this.enabled && this.wasOn && !this.refreshing && this.sun.shadow.map && renderer.getRenderTarget() === this.sun.shadow.map) return;
      return clear0.apply(renderer, a);
    };
  }

  /** Draw the still pieces into the cache: three's shadow pass alone, pointed at it, with only them casting. */
  private refresh(renderer: THREE.WebGLRenderer): void {
    const sun = this.sun, held: THREE.Object3D[] = [];
    this.scene.traverse((o) => {
      if ((o as THREE.Light).isLight) { o.layers.enable(NONE); return; }
      if (o.castShadow && !this.stillSet.has(o)) { o.castShadow = false; held.push(o); }
    });
    for (const o of this.still) o.castShadow = true;
    const live = sun.shadow.map, rt = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate;
    sun.shadow.map = this.cache;
    renderer.shadowMap.autoUpdate = true;
    this.refreshing = true;
    renderer.setRenderTarget(this.tiny);
    renderer.render(this.scene, this.nowhere);
    renderer.setRenderTarget(rt);
    this.refreshing = false;
    renderer.shadowMap.autoUpdate = auto;
    sun.shadow.map = live;
    for (const o of this.still) o.castShadow = false;
    for (const o of held) o.castShadow = true;
    this.dirty = false;
    this.refreshes++;
  }

  dispose(): void {
    for (const o of this.still) o.castShadow = true;
    if (this.renderer && this.clear0) this.renderer.clear = this.clear0;
    this.cache?.dispose(); this.tiny.dispose();
    this.fill.removeFromParent(); this.fill.geometry.dispose(); (this.fill.material as THREE.Material).dispose(); this.depth.dispose();
  }
}
