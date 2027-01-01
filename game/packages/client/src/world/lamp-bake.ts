/**
 * The lamps' light, baked once for a scene into a map over its ground (mood.ts reads it in every lit material): each
 * texel holds the light every lamp in reach throws on the surface there, with what stands between taken out, so any
 * number of lamps costs one texture read and their light stops at walls. Two passes on the GPU at load: the scene's
 * height seen from straight above, then each texel's light, marching from each lamp over the heights to see what's in
 * the way. why: code/2026-12-09-night-lighting
 *
 * What a height map can't know: anything under an overhang counts as inside it (the cards of a tree's crown are left
 * out for that reason, so only trunks block), and bodies block nothing.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { DRIFT_GLSL, DRIFT_MARGIN, NOISE_CELLS, NOISE_GLSL, noiseTable, TABLE_TEXEL } from './drift-shade';
import { MOOD_U } from './mood';

/** A lamp: its head (world, u), the reach of its light (u), how far out its own post and lantern stand (u), colour, candela. */
export interface Lamp { x: number; y: number; z: number; range: number; self: number; color: number; power: number;
  /** Dark at first and lit in play by its own code (kit-lights.ts ROAD_GLASS), so no light of it is baked for the hours. */
  late?: boolean;
  /** Where its glow is drawn, when that isn't over its middle (a lantern on a hook). */
  glow?: THREE.Vector3 }

/** Texels a u, and the most lamps one bake takes (the nearest to the scene's middle win past it). */
const DENSITY = 4, MAX_LAMPS = 64, MAX_SIDE = 2048, MAX_TREES = 256;

const heightMat = new THREE.ShaderMaterial({
  vertexShader: `
    #include <common>
    #include <batching_pars_vertex>
    uniform vec4 hBox; varying float vY;
    void main() {
      #include <batching_vertex>
      #include <begin_vertex>
      #include <project_vertex>
      vec4 wp = vec4(transformed, 1.0);
      #ifdef USE_BATCHING
        wp = batchingMatrix * wp;
      #endif
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
      #endif
      wp = modelMatrix * wp;
      vY = wp.y;
      // straight down onto the box, whatever the camera: uv is (x - x0) / w, (z - z0) / d, and the higher surface wins
      gl_Position = vec4((wp.xz - hBox.xy) / hBox.zw * 2.0 - 1.0, -(wp.y + 100.0) / 600.0, 1.0);
    }`,
  uniforms: { hBox: { value: new THREE.Vector4() } },
  fragmentShader: 'varying float vY; void main() { gl_FragColor = vec4(vY, 0.0, 0.0, 1.0); }',
  side: THREE.DoubleSide,
});

const lightMat = new THREE.ShaderMaterial({
  uniforms: {
    uH: { value: null as THREE.Texture | null }, uBox: { value: new THREE.Vector4() }, uN: { value: 0 }, uLeast: { value: 1 },
    uPos: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4()) },
    uCol: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4()) },
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    #define MAXL ${MAX_LAMPS}
    uniform sampler2D uH; uniform vec4 uBox; uniform int uN; uniform float uLeast;
    uniform vec4 uPos[MAXL];   // xyz the lamp's head, w its reach
    uniform vec4 uCol[MAXL];   // rgb colour times candela, a how far out its own post stands
    varying vec2 vUv;
    float heightAt(vec2 xz) { return textureLod(uH, (xz - uBox.xy) / uBox.zw, 0.0).r; }
    void main() {
      vec2 xz = uBox.xy + vUv * uBox.zw;
      vec3 P = vec3(xz.x, heightAt(xz) + 0.25, xz.y);
      vec3 sum = vec3(0.0);
      for (int i = 0; i < MAXL; i++) {
        if (i >= uN) break;
        vec3 L0 = uPos[i].xyz; float reach = uPos[i].w;
        if (distance(L0.xz, P.xz) > reach) continue;
        float lit = 0.0;
        // three origins round the lantern, for a soft edge to what it's blocked by
        for (int j = 0; j < 3; j++) {
          float a = float(j) * 2.0944 + float(i);
          vec3 L = L0 + vec3(cos(a), 0.0, sin(a)) * 0.22;
          vec3 d = P - L; float len = length(d), flat_ = length(d.xz);
          float t0 = min(0.9, uCol[i].a / max(flat_, 0.001));
          float open = 1.0;
          for (int s = 0; s < 48; s++) {
            float t = mix(t0, 0.97, (float(s) + 0.5) / 48.0);
            vec3 q = L + d * t;
            open = min(open, smoothstep(-0.05, 0.3, q.y - heightAt(q.xz) + 0.12));
          }
          // inverse square, windowed to nothing at the reach; light from overhead lands fuller than light skimming in
          float w = 1.0 - pow(min(1.0, len / reach), 4.0);
          float facing = mix(0.45, 1.0, clamp((L.y - P.y) / max(len, 0.001), 0.0, 1.0));
          lit += open * w * w * facing / max(len * len, uLeast);
        }
        sum += uCol[i].rgb * lit / 3.0;
      }
      gl_FragColor = vec4(sum, 1.0);
    }`,
  depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
});

/**
 * The heights of the scene whose pieces are under `root` (in `scene`, whose other children are hidden for the pass),
 * seen from straight above over the ground box (x0, z0, width, depth: u): each texel the highest solid surface's world
 * y. `skip` are pieces left out (trees: light passes under a crown). With `only`, those pieces alone are drawn, leaves
 * and all, and alpha says where any stands (0: none). The caller disposes the target.
 */
export function bakeHeights(renderer: THREE.WebGLRenderer, scene: THREE.Scene, root: THREE.Object3D, box: [number, number, number, number], skip: THREE.Object3D[] = [], only?: THREE.Object3D[]): THREE.WebGLRenderTarget {
  const [x0, z0, w, d] = box;
  const k = Math.min(DENSITY, MAX_SIDE / Math.max(w, d));
  const W = Math.max(4, Math.round(w * k)), H = Math.max(4, Math.round(d * k));
  const heights = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: true });
  heights.texture.wrapS = heights.texture.wrapT = THREE.ClampToEdgeWrapping;
  // the shader projects straight down itself; the camera only has to hold the whole box in view
  const cam = new THREE.OrthographicCamera(-w, w, d, -d, 1, 4000);
  cam.position.set(x0 + w / 2, 2000, z0 + d / 2); cam.up.set(0, 0, 1); cam.lookAt(x0 + w / 2, 0, z0 + d / 2);
  cam.updateMatrixWorld(true);
  heightMat.uniforms.hBox.value.set(x0, z0, w, d);
  const hidden: THREE.Object3D[] = [];
  const hide = (o: THREE.Object3D) => { if (o.visible) { o.visible = false; hidden.push(o); } };
  for (const c of scene.children) if (c !== root && !(c as THREE.Light).isLight) hide(c);
  for (const o of skip) hide(o);
  if (only) {
    const keepSet = new Set(only);
    const walk = (o: THREE.Object3D) => { if (keepSet.has(o)) return; if ((o as THREE.Mesh).material) hide(o); for (const c of o.children) walk(c); };
    walk(root);
  } else root.traverse((o) => {
    const mats = (o as THREE.Mesh).material;
    if (!mats) return;
    const m = Array.isArray(mats) ? mats[0] : mats;
    // not solid: smoke, decals, the plants' cards and their shadow stand-ins (a floor that blends at its edges stays)
    if (!m.colorWrite || m.alphaToCoverage || (m.transparent && !m.depthWrite)) hide(o);
  });
  const keep = { target: renderer.getRenderTarget(), over: scene.overrideMaterial, bg: scene.background, auto: renderer.shadowMap.autoUpdate, clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
  scene.overrideMaterial = heightMat; scene.background = null; renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(heights); renderer.setClearColor(0x000000, only ? 0 : 1); renderer.clear();
  renderer.render(scene, cam);
  scene.overrideMaterial = keep.over; scene.background = keep.bg; renderer.shadowMap.autoUpdate = keep.auto;
  renderer.setRenderTarget(keep.target); renderer.setClearColor(keep.clear, keep.alpha);
  for (const o of hidden) o.visible = true;
  return heights;
}

/** A tree's crown for the leaf shade bake (scene u): its centre, radius, top, the tree's foot and the crown's underside. */
export type Crown = { x: number; z: number; r: number; top: number; foot: number; under: number };
const contactMat = new THREE.ShaderMaterial({
  uniforms: { uH: { value: null as THREE.Texture | null }, uT: { value: null as THREE.Texture | null }, uBox: { value: new THREE.Vector4() }, uTrees: { value: Array.from({ length: MAX_TREES }, () => new THREE.Vector4()) }, uTreeY: { value: Array.from({ length: MAX_TREES }, () => new THREE.Vector2()) }, uB: { value: null as THREE.Texture | null }, uL: { value: null as THREE.Texture | null }, uNT: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D uH, uB, uL; uniform vec4 uBox; uniform vec4 uTrees[${MAX_TREES}]; uniform vec2 uTreeY[${MAX_TREES}]; uniform int uNT; uniform vec3 uSun; varying vec2 vUv;
    // leaf shade on ground at height y: where the trees' crowns throw their shadow along the sun. A crown (x, z its
    // centre, z its radius, w its top; uTreeY its foot and the crown's underside) throws a capsule from its underside's
    // shadow to its top's, as wide as the crown: 1 at its middle, fading out past its edge (the pool's core and rim)
    float leafPool(vec2 p, float y) {
      vec2 k = uSun.xz / max(uSun.y, 0.15); float t = 0.0;
      for (int i = 0; i < ${MAX_TREES}; i++) {
        if (i >= uNT) break;
        // (drawn out half as long again as the crown's true shadow: a low sun's pools reach the paths, as the concept paints them)
        vec4 c = uTrees[i]; vec2 a = c.xy - k * max(uTreeY[i].y - y, 0.0), b = c.xy - 1.5 * k * max(c.w - y, 0.0), ab = b - a;
        float d = length(p - a - ab * clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0));
        t = max(t, 1.0 - smoothstep(0.3 * c.z, 1.5 * c.z, d));
      }
      return t;
    }
    float heightAt(vec2 xz) { return textureLod(uH, (xz - uBox.xy) / uBox.zw, 0.0).r; }
    // built height (walls, buildings: not the ground, its cliffs or the trees) standing a to b u over ground at height y
    float builtOver(vec2 xz, float y, float a, float b) { vec4 t = textureLod(uB, (xz - uBox.xy) / uBox.zw, 0.0); return t.a * smoothstep(a, b, t.r - y); }
    float lawnAt(vec2 xz) { return textureLod(uL, (xz - uBox.xy) / uBox.zw, 0.0).a; }
    void main() {
      vec2 p = uBox.xy + vUv * uBox.zw; float y = heightAt(p), o = 0.0;
      for (int i = 0; i < 8; i++) {
        float an = float(i) * 0.7854 + 0.4; vec2 d = vec2(cos(an), sin(an));
        o += clamp((heightAt(p + d * 0.9) - y) / 1.4, 0.0, 1.0) * 0.6 + clamp((heightAt(p + d * 2.2) - y) / 3.0, 0.0, 1.0) * 0.4;
      }
      // open: not shut in by built walls on most sides (a court), where trees out of view may shade
      // (and on a lawn, or a path within about 8 u of one; a plaza or a court's paving takes a lesser share in kit-ground.ts leafShade)
      // (the ring turned by a random angle at each texel: a fixed ring hits a thin wall only along lines parallel to it,
      // which drew pale streaks in the drift shade; turned, the misses are fine noise that the shade's blur takes out)
      float shut = 0.0, lawn = lawnAt(p), jt = fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) * 0.7854;
      for (int i = 0; i < 8; i++) {
        float an = float(i) * 0.7854 + jt; vec2 d = vec2(cos(an), sin(an));
        lawn = max(lawn, max(lawnAt(p + d * 4.0), 0.8 * lawnAt(p + d * 8.0)));
        shut += max(max(builtOver(p + d * 8.0, y, 2.0, 4.0), builtOver(p + d * 14.0, y, 2.0, 4.0)), max(builtOver(p + d * 22.0, y, 1.5, 3.5), builtOver(p + d * 32.0, y, 1.5, 3.5)));
      }
      // (only courts shut it: a free-standing piece, an arch or a pier, no longer cuts a sunlit hole in the shade round
      // itself; right under a roof the cast shadow does the work, and a cast shadow in leaf shade takes no extra sky)
      float open = (1.0 - smoothstep(0.2, 0.4, shut / 8.0)) * lawn;
      gl_FragColor = vec4(y, min(1.0, o / 8.0 * 1.8), leafPool(p, y), open);
    }`,
});

/**
 * The contact shade's map for the scene under `root` (bakeHeights, with `skip`): r the height seen from above, g how
 * much of a ring round each texel (0.9 u and 2.2 u out) stands above it, so the ground's contact shade costs one read a
 * fragment instead of a ring of them (kit-ground.ts contactShade); b the leaf pools, where the crowns (`crownsAt`) throw
 * their shade along `sun` (toward the sun); a where trees out of view may shade: on `lawns` or a path beside one, not shut
 * in by `built` pieces (a court). Below it in the same picture, the shade those trees throw along `driftSun`, at the mood's
 * leaf size (drift-shade.ts; so bake after applyMood), and in those rows' gba the lamps' light (`lamps`: bakeLamps' picture),
 * for a scene whose hours go by (mood.ts HOURS_PARS). Returns the picture, for useContact; the caller disposes it.
 * (why: code/2026-12-17-leaf-pools-from-tree-shadows)
 */
export function bakeContact(renderer: THREE.WebGLRenderer, scene: THREE.Scene, root: THREE.Object3D, box: [number, number, number, number], skip: THREE.Object3D[] = [], crownsAt: Crown[] = [], sun = new THREE.Vector3(0, 1, 0), built: THREE.Object3D[] = [], lawns: THREE.Object3D[] = [], driftSun = sun, lamps: THREE.Texture | null = null): THREE.WebGLRenderTarget {
  const [x0, z0, w, d] = box;
  const heights = bakeHeights(renderer, scene, root, box, skip);
  // what closes a court in: built pieces only, so a lawn sunk under a cliff or a terrace still counts as open ground
  const walls = bakeHeights(renderer, scene, root, box, [], built), lawnMap = bakeHeights(renderer, scene, root, box, [], lawns);
  const out = new THREE.WebGLRenderTarget(heights.width, heights.height, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false });
  out.texture.wrapS = out.texture.wrapT = THREE.ClampToEdgeWrapping;
  const keep = renderer.getRenderTarget();
  contactMat.uniforms.uH.value = heights.texture; contactMat.uniforms.uB.value = walls.texture; contactMat.uniforms.uL.value = lawnMap.texture; contactMat.uniforms.uNT.value = Math.min(MAX_TREES, crownsAt.length); contactMat.uniforms.uSun.value.copy(sun);
  crownsAt.slice(0, MAX_TREES).forEach((c, i) => { contactMat.uniforms.uTrees.value[i].set(c.x, c.z, c.r, c.top); contactMat.uniforms.uTreeY.value[i].set(c.foot, c.under); });
  contactMat.uniforms.uBox.value.set(x0, z0, w, d);
  const quad = new FullScreenQuad(contactMat);
  renderer.setRenderTarget(out); quad.render(renderer); quad.dispose();
  // the open mask (a) blurred here, once, over about 4 u (two passes, across then down), so the ground reads it in one
  // tap. Its edge is stepped and its ring's misses speckle it; read raw, both show in the drift shade, and four taps
  // turned by a noise at each fragment (the old blur) swept them into swirls on the lawn. (why: code/2026-12-17-open-mask-blur)
  const tmp = out.clone();
  const bq = new FullScreenQuad(blurMat), bu = blurMat.uniforms;
  bu.uSrc.value = out.texture; bu.uStep.value.set(OPEN_BLUR_STEP / w, 0); renderer.setRenderTarget(tmp); bq.render(renderer);
  bu.uSrc.value = tmp.texture; bu.uStep.value.set(0, OPEN_BLUR_STEP / d); renderer.setRenderTarget(out); bq.render(renderer);
  bq.dispose(); tmp.dispose(); bu.uSrc.value = null;
  // the contact map, in half as many rows again below it the drift shade, and the noise's table in the last (drift-shade.ts)
  const both = new THREE.WebGLRenderTarget(Math.max(NOISE_CELLS, out.width), withDrift(out.height), { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false });
  both.texture.wrapS = both.texture.wrapT = THREE.ClampToEdgeWrapping;
  const pu = packMat.uniforms, pq = new FullScreenQuad(packMat);
  pu.uSrc.value = out.texture; pu.uRows.value = out.height; pu.uAll.value = both.height - NOISE_CELLS; pu.uBox.value.set(x0, z0, w, d); pu.uSun.value.copy(driftSun); pu.uSize.value = MOOD_U.mdShade.value.z; pu.uLamps.value = lamps; pu.uLit.value = lamps ? 1 : 0;
  renderer.setRenderTarget(both); pq.render(renderer);
  pq.dispose(); pu.uSrc.value = pu.uLamps.value = null;
  renderer.setRenderTarget(keep);
  heights.dispose(); walls.dispose(); lawnMap.dispose(); out.dispose();
  return both;
}

/**
 * Draw every bake above once, tiny, on pieces of each kind a scene has (a mesh, instances, a batch), so its programs are
 * compiled before a load hands the driver a long queue: a bake that first meets its program then waits for the queue.
 * The scene's lights must be the ones the bakes will run under. why: code/2026-12-22-load-overlap
 */
export function primeBakes(renderer: THREE.WebGLRenderer, scene: THREE.Scene, lamps: boolean): void {
  const root = new THREE.Group(), geo = new THREE.PlaneGeometry(1, 1), mat = new THREE.MeshBasicMaterial();
  const inst = new THREE.InstancedMesh(geo, mat, 1), batch = new THREE.BatchedMesh(1, 4, 6, mat);
  inst.setMatrixAt(0, new THREE.Matrix4()); batch.addInstance(batch.addGeometry(geo));
  root.add(new THREE.Mesh(geo, mat), inst, batch);
  for (const o of root.children) o.frustumCulled = false;
  batch.perObjectFrustumCulled = false;
  scene.add(root);
  try {
    bakeContact(renderer, scene, root, [0, 0, 4, 4]).dispose();
    if (lamps) bakeLamps(renderer, scene, root, [0, 0, 4, 4], []).dispose();
  } finally { root.removeFromParent(); inst.dispose(); batch.dispose(); geo.dispose(); mat.dispose(); }
}

/** Give the ground and walls a baked contact map (bakeContact's, over the same box). */
export function useContact(map: THREE.WebGLRenderTarget, [x0, z0, w, d]: [number, number, number, number]): void {
  MOOD_U.mdHeight.value = map.texture; MOOD_U.mdHBox.value.set(x0, z0, 1 / w, 1 / d);
  const table = map.height - NOISE_CELLS;
  MOOD_U.mdHtK.value.set(contactRows(map.height) / map.height, 0.5 / map.height, table / map.height, table);
}
/** Back to a scene without one: the noise's table alone. */
export function noContact(): void { MOOD_U.mdHeight.value = noiseTable(); MOOD_U.mdHtK.value.set(1, 0, 1, 0); }
/** The rows of the whole picture for a contact map of h: the drift shade takes half as many again, the noise's table the rest. */
export const withDrift = (h: number): number => h + (h >> 1) + NOISE_CELLS;
/** The contact map's rows in a picture this tall (withDrift's inverse). */
export const contactRows = (tall: number): number => Math.ceil(((tall - NOISE_CELLS) * 2) / 3);

const packMat = new THREE.ShaderMaterial({
  uniforms: { uSrc: { value: null as THREE.Texture | null }, uRows: { value: 1 }, uAll: { value: 1 }, uBox: { value: new THREE.Vector4() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSize: { value: 1 }, uLamps: { value: null as THREE.Texture | null }, uLit: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D uSrc, uLamps; uniform float uRows, uAll, uSize, uLit; uniform vec4 uBox; uniform vec3 uSun; varying vec2 vUv;
    ${NOISE_GLSL}${TABLE_TEXEL}${DRIFT_GLSL}
    void main() {
      if (gl_FragCoord.y < uRows) { gl_FragColor = textureLod(uSrc, vec2(vUv.x, gl_FragCoord.y / uRows), 0.0); return; }   // (a narrow map is stretched to the table's width)
      if (gl_FragCoord.y > uAll) { gl_FragColor = gl_FragCoord.x < ${NOISE_CELLS}.0 ? clCorners(ivec2(gl_FragCoord.xy - vec2(0.0, uAll))) : vec4(0.0); return; }
      vec2 q = uBox.xy - ${DRIFT_MARGIN.toFixed(1)} + vec2(vUv.x, (gl_FragCoord.y - uRows) / (uAll - uRows)) * (uBox.zw + ${(2 * DRIFT_MARGIN).toFixed(1)});
      vec2 l = (q - uBox.xy) / uBox.zw, in_ = step(vec2(0.0), l) * step(l, vec2(1.0));
      gl_FragColor = vec4(clDrift(q, uSize, normalize(uSun.xz + vec2(1e-4, 0.0))), uLit > 0.0 ? textureLod(uLamps, l, 0.0).rgb * in_.x * in_.y : vec3(0.0));
    }`,
  depthTest: false, depthWrite: false,
});

/** u between the open mask's blur taps (9 a pass, Gaussian, sigma two steps: it reaches about 4 u either way). */
const OPEN_BLUR_STEP = 1;
const blurMat = new THREE.ShaderMaterial({
  uniforms: { uSrc: { value: null as THREE.Texture | null }, uStep: { value: new THREE.Vector2() } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D uSrc; uniform vec2 uStep; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(uSrc, vUv); float a = 0.0, ws = 0.0;
      for (int i = -4; i <= 4; i++) { float f = float(i), w = exp(-f * f / 8.0); a += texture2D(uSrc, vUv + uStep * f).a * w; ws += w; }
      gl_FragColor = vec4(c.rgb, a / ws);
    }`,
  depthTest: false, depthWrite: false,
});

/**
 * Bake `lamps` over the ground box (x0, z0, width, depth: u) of the scene under `root` (bakeHeights, with `skip`).
 * Returns the map; the caller disposes it. With `paint` it takes every lamp, each giving that much light in r, g and b in
 * place of its own colour and power.
 */
export function bakeLamps(renderer: THREE.WebGLRenderer, scene: THREE.Scene, root: THREE.Object3D, box: [number, number, number, number], lamps: Lamp[], skip: THREE.Object3D[] = [], paint?: (l: Lamp) => readonly [number, number, number]): THREE.WebGLRenderTarget {
  const [x0, z0, w, d] = box;
  const heights = bakeHeights(renderer, scene, root, box, skip);
  const out = new THREE.WebGLRenderTarget(heights.width, heights.height, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false });
  out.texture.wrapS = out.texture.wrapT = THREE.ClampToEdgeWrapping;
  const keep = { target: renderer.getRenderTarget(), auto: renderer.autoClear, clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };

  // ---- the light ----
  const cx = x0 + w / 2, cz = z0 + d / 2;
  const near = [...lamps].sort((a, b) => (a.x - cx) ** 2 + (a.z - cz) ** 2 - (b.x - cx) ** 2 - (b.z - cz) ** 2);
  const u = lightMat.uniforms, c = new THREE.Color();
  u.uH.value = heights.texture; u.uBox.value.set(x0, z0, w, d);
  // (painted, it goes into a coarser map, where a lantern's own bright top would run over into the ground at its foot)
  u.uLeast.value = paint ? 20 : 1;
  const quad = new FullScreenQuad(lightMat);
  renderer.setRenderTarget(out); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.autoClear = false;
  for (let from = 0; from === 0 || (paint && from < near.length); from += MAX_LAMPS) {
    const some = near.slice(from, from + MAX_LAMPS);
    u.uN.value = some.length;
    some.forEach((l, i) => {
      u.uPos.value[i].set(l.x, l.y, l.z, l.range);
      const [r, g, b] = paint ? paint(l) : c.set(l.color).multiplyScalar(l.power).toArray();
      u.uCol.value[i].set(r, g, b, l.self);
    });
    quad.render(renderer);
  }
  quad.dispose();
  renderer.autoClear = keep.auto; renderer.setClearColor(keep.clear, keep.alpha); renderer.setRenderTarget(keep.target);
  heights.dispose();
  return out;
}
