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

/** A lamp: its head (world, u), the reach of its light (u), how far out its own post and lantern stand (u), colour, candela. */
export interface Lamp { x: number; y: number; z: number; range: number; self: number; color: number; power: number }

/** Texels a u, and the most lamps one bake takes (the nearest to the scene's middle win past it). */
const DENSITY = 4, MAX_LAMPS = 64, MAX_SIDE = 2048;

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
    uH: { value: null as THREE.Texture | null }, uBox: { value: new THREE.Vector4() }, uN: { value: 0 },
    uPos: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4()) },
    uCol: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4()) },
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    #define MAXL ${MAX_LAMPS}
    uniform sampler2D uH; uniform vec4 uBox; uniform int uN;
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
          lit += open * w * w * facing / max(len * len, 1.0);
        }
        sum += uCol[i].rgb * lit / 3.0;
      }
      gl_FragColor = vec4(sum, 1.0);
    }`,
  depthTest: false, depthWrite: false,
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

const contactMat = new THREE.ShaderMaterial({
  uniforms: { uH: { value: null as THREE.Texture | null }, uT: { value: null as THREE.Texture | null }, uBox: { value: new THREE.Vector4() } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D uH, uT; uniform vec4 uBox; varying vec2 vUv;
    float heightAt(vec2 xz) { return textureLod(uH, (xz - uBox.xy) / uBox.zw, 0.0).r; }
    // a tree's crown standing over ground at height y (0: none)
    float crownOver(vec2 xz, float y) { vec4 t = textureLod(uT, (xz - uBox.xy) / uBox.zw, 0.0); return t.a * smoothstep(1.5, 3.0, t.r - y); }
    void main() {
      vec2 p = uBox.xy + vUv * uBox.zw; float y = heightAt(p), o = 0.0;
      float tree = crownOver(p, y), shut = 0.0, wall = 0.0;
      for (int i = 0; i < 8; i++) {
        float an = float(i) * 0.7854 + 0.4; vec2 d = vec2(cos(an), sin(an));
        o += clamp((heightAt(p + d * 0.9) - y) / 1.4, 0.0, 1.0) * 0.6 + clamp((heightAt(p + d * 2.2) - y) / 3.0, 0.0, 1.0) * 0.4;
        tree = max(tree, max(max(crownOver(p + d * 3.0, y), 0.85 * crownOver(p + d * 7.0, y)), max(0.6 * crownOver(p + d * 11.0, y), 0.35 * crownOver(p + d * 15.0, y))));
        // built height standing over this point: close (under a wall) and out to a big court's far side
        float w3 = smoothstep(2.0, 4.0, heightAt(p + d * 3.0) - y);
        wall = max(wall, w3);
        float far = max(max(smoothstep(2.0, 4.0, heightAt(p + d * 7.0) - y), smoothstep(2.0, 4.0, heightAt(p + d * 12.0) - y)), max(smoothstep(2.0, 4.0, heightAt(p + d * 18.0) - y), max(smoothstep(1.5, 3.5, heightAt(p + d * 26.0) - y), smoothstep(1.5, 3.5, heightAt(p + d * 36.0) - y))));
        shut += max(w3, far);
      }
      // canopy: full near a crown (out to about 15 u, fading); a third on open ground away from buildings, where no tree
      // stands to cast it; none in a court (most directions shut) or under a wall
      float open = (1.0 - smoothstep(0.3, 0.6, shut / 8.0)) * (1.0 - wall);
      gl_FragColor = vec4(y, min(1.0, o / 8.0 * 1.8), max(tree * (1.0 - wall), 0.33 * open), 1.0);
    }`,
});

/**
 * The contact shade's map for the scene under `root` (bakeHeights, with `skip`): r the height seen from above, g how
 * much of a ring round each texel (0.9 u and 2.2 u out) stands above it, so the ground's contact shade costs one read a
 * fragment instead of a ring of them (kit-ground.ts contactShade); b the canopy, where leaf shade may fall (near the
 * crowns of `skip`, the trees, or on open ground; none in a court or under a wall). Returns the map; the caller disposes it.
 */
export function bakeContact(renderer: THREE.WebGLRenderer, scene: THREE.Scene, root: THREE.Object3D, box: [number, number, number, number], skip: THREE.Object3D[] = []): THREE.WebGLRenderTarget {
  const [x0, z0, w, d] = box;
  const heights = bakeHeights(renderer, scene, root, box, skip);
  const crowns = bakeHeights(renderer, scene, root, box, [], skip);   // the skipped pieces are the trees
  const out = new THREE.WebGLRenderTarget(heights.width, heights.height, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false });
  out.texture.wrapS = out.texture.wrapT = THREE.ClampToEdgeWrapping;
  const keep = renderer.getRenderTarget();
  contactMat.uniforms.uH.value = heights.texture; contactMat.uniforms.uT.value = crowns.texture; contactMat.uniforms.uBox.value.set(x0, z0, w, d);
  const quad = new FullScreenQuad(contactMat);
  renderer.setRenderTarget(out); quad.render(renderer); quad.dispose();
  renderer.setRenderTarget(keep);
  heights.dispose(); crowns.dispose();
  return out;
}

/**
 * Bake `lamps` over the ground box (x0, z0, width, depth: u) of the scene under `root` (bakeHeights, with `skip`).
 * Returns the map; the caller disposes it.
 */
export function bakeLamps(renderer: THREE.WebGLRenderer, scene: THREE.Scene, root: THREE.Object3D, box: [number, number, number, number], lamps: Lamp[], skip: THREE.Object3D[] = []): THREE.WebGLRenderTarget {
  const [x0, z0, w, d] = box;
  const heights = bakeHeights(renderer, scene, root, box, skip);
  const out = new THREE.WebGLRenderTarget(heights.width, heights.height, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false });
  out.texture.wrapS = out.texture.wrapT = THREE.ClampToEdgeWrapping;
  const keep = { target: renderer.getRenderTarget() };

  // ---- the light ----
  const cx = x0 + w / 2, cz = z0 + d / 2;
  const near = [...lamps].sort((a, b) => (a.x - cx) ** 2 + (a.z - cz) ** 2 - (b.x - cx) ** 2 - (b.z - cz) ** 2).slice(0, MAX_LAMPS);
  const u = lightMat.uniforms;
  u.uH.value = heights.texture; u.uBox.value.set(x0, z0, w, d); u.uN.value = near.length;
  near.forEach((l, i) => {
    u.uPos.value[i].set(l.x, l.y, l.z, l.range);
    const c = new THREE.Color(l.color).multiplyScalar(l.power);
    u.uCol.value[i].set(c.r, c.g, c.b, l.self);
  });
  const quad = new FullScreenQuad(lightMat);
  renderer.setRenderTarget(out); quad.render(renderer); quad.dispose();
  renderer.setRenderTarget(keep.target);
  heights.dispose();
  return out;
}
