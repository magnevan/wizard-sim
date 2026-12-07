/**
 * A building's surfaces: a painted tiling texture (content/generated/textures, the kit's Codex tiles) with the normal
 * and height maps derived from it (textures/relief, tools/kit/relief.py), on the texture coordinates mesh.ts gives
 * every face in metres. The normal map lights the joints and grain; the height map sinks them, by stepping the view
 * ray down through it (parallax), and darkens them a little. Without its paint a surface keeps its relief, so the
 * clay view shows the stonework too.
 * why: code/2026-12-07-building-surfaces
 */
import * as THREE from 'three';

const URLS = import.meta.glob<string>(['../../../../../content/generated/textures/{ashlar,limestone,sandstone,sandstone-trim,dressed-stone,smooth-stone,slate,deck,plaza}.png', '../../../../../content/generated/textures/relief/*.png', '../../../../../content/generated/textures/decor/*.png'], { eager: true, query: '?url', import: 'default' });
/** Each surface's tile in metres (textures/tiles.json has the kit's, in its own units), how deep its joints sink, in metres, and the plain colour it wears until its pictures have loaded. */
export const SURFACES = {
  ashlar: { tile: 2.4, depth: 0.03, plain: 0xdcc9a4 },
  limestone: { tile: 3, depth: 0.012, plain: 0xd8cdb8 },
  sandstone: { tile: 3.6, depth: 0.01, plain: 0xdcc9a4 },
  'sandstone-trim': { tile: 3.6, depth: 0.004, plain: 0xe6d6b4 },
  'dressed-stone': { tile: 2.4, depth: 0.006, plain: 0xe2d6c0 },
  'smooth-stone': { tile: 1.2, depth: 0.006, plain: 0xdccfb4 },
  slate: { tile: 3.2, depth: 0.03, plain: 0x5a6080 },
  deck: { tile: 2.4, depth: 0.015, plain: 0x5b3d24 },
} as const;
export type SurfaceName = keyof typeof SURFACES;

const loader = new THREE.TextureLoader(), cache: Record<string, THREE.Texture> = {}, loading: Promise<void>[] = [];
function tex(file: string, tile: number, colour: boolean): THREE.Texture | null {
  const url = Object.entries(URLS).find(([k]) => k.endsWith(`/textures/${file}.png`))?.[1];
  if (!url) return null;
  let t = cache[file];
  if (!t) {
    let done = () => {};
    loading.push(new Promise<void>((r) => { done = r; }));
    t = cache[file] = loader.load(url, () => done(), undefined, () => done());
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.repeat.set(1 / tile, 1 / tile);
  }
  return t;
}
/**
 * A painted gilt panel (textures/decor/<name>.png, a Codex painting): the picture is the gold, so it is lit softly and
 * glows a little of its own colour, and its painted highlights stay bright in shade. It fills a face that carries its
 * own texture coordinates, and mirrors past its edges, so a field of another shape gets more of the plain margin.
 */
export const plaque = (name = 'plaque-book') => picture(name);
/**
 * A material that wears one painted picture (textures/decor/<name>.png) on faces carrying their own texture
 * coordinates. Gilt by default. 'mirror' continues the picture past its edges, 'band' repeats it sideways; 'cut' shows
 * only its opaque part (a cut-out emblem). 'glow' is how much of its own colour it gives off, so it reads in shade.
 */
export function picture(name: string, o: { rough?: number; metal?: number; glow?: number; wrap?: 'mirror' | 'band'; cut?: boolean; plain?: number; tint?: number } = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: o.plain ?? 0xc9a24a, roughness: o.rough ?? 0.42, metalness: o.metal ?? 0.3, envMapIntensity: 3 });
  const t = tex('decor/' + name, 1, true);
  if (t) {
    t.wrapS = o.wrap === 'band' ? THREE.RepeatWrapping : THREE.MirroredRepeatWrapping; t.wrapT = o.wrap === 'band' ? THREE.ClampToEdgeWrapping : THREE.MirroredRepeatWrapping;
    void surfacesReady().then(() => { m.color.set(o.tint ?? 0xffffff); m.map = t; m.emissive.set(0xffffff); m.emissiveMap = t; m.emissiveIntensity = o.glow ?? 0.2; if (o.cut) { m.alphaTest = 0.5; m.side = THREE.DoubleSide; } m.needsUpdate = true; });
  }
  return m;
}
/**
 * The paints a volume's parts can be given by name (model.ts PAINTABLE): the view's own materials, and a few more.
 */
export function paints(base: { wall: THREE.Material; trim?: THREE.Material; roof: THREE.Material; gold?: THREE.Material; door?: THREE.Material }): Record<string, THREE.Material> {
  return {
    'wall stone': base.wall, 'dressed stone': base.trim ?? base.wall, 'roof slate': base.roof, gold: base.gold ?? base.wall, wood: base.door ?? base.wall,
    'dark slate': surface('slate', { color: 0x9a9cc0, roughness: 0.75, mottle: 0.5 }), 'pale slate': surface('slate', { color: 0xf0f0ff, roughness: 0.7, mottle: 0.5 }),
    'warm stone': surface('sandstone', { color: 0xf6d8b0 }), 'blue stone': surface('limestone', { color: 0xa9aede }), 'pale limestone': surface('limestone', { color: 0xf2e0c6 }), 'grey stone': surface('ashlar', { color: 0xd8d8e0 }),
  };
}
/** The names paints() gives, in the order a list shows them. */
export const PAINTS = ['wall stone', 'dressed stone', 'warm stone', 'pale limestone', 'grey stone', 'blue stone', 'roof slate', 'dark slate', 'pale slate', 'gold', 'wood'];
/** Settles when every texture asked for so far has loaded (or failed to). */
export const surfacesReady = () => Promise.all(loading).then(() => undefined);

const PARS = /* glsl */`
uniform sampler2D pHeight; uniform float pDepth, pMottle;
vec2 pOff;
`;
// the view ray stepped down through the height map, in the face's own frame (found from screen derivatives, as three
// finds a normal map's), then the last step refined; pOff moves every later texture read to where the ray lands
const MARCH = /* glsl */`
pOff = vec2(0.0);
{
  vec3 pN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 s0 = dFdx(vNormalMapUv), s1 = dFdy(vNormalMapUv);
  vec3 q1p = cross(q1, pN), q0p = cross(pN, q0);
  vec3 pT = q1p * s0.x + q0p * s1.x, pB = q1p * s0.y + q0p * s1.y;
  float pd = max(dot(pT, pT), dot(pB, pB));
  float pH = textureGrad(pHeight, vNormalMapUv, s0, s1).r;
  // from far off the shift is under a pixel: the steps are skipped there, and the normal map carries the relief alone
  if (pd > 0.0 && pDepth * 3.0 > length(s0) + length(s1)) {
    float ps = inversesqrt(pd);
    vec3 pV = normalize(vViewPosition);
    vec3 vt = vec3(dot(pV, pT * ps), dot(pV, pB * ps), dot(pV, pN));
    vec2 stepUv = vt.xy / max(vt.z, 0.3) * pDepth / 6.0;
    float level = 1.0, before = pH; vec2 at = vNormalMapUv; bool moved = false;
    for (int i = 0; i < 6; i++) {
      if (pH >= level) break;
      before = pH; level -= 1.0 / 6.0; at -= stepUv; moved = true;
      pH = textureGrad(pHeight, at, s0, s1).r;
    }
    if (moved) { float under = pH - level, over = (level + 1.0 / 6.0) - before; at += stepUv * clamp(under / max(under + over, 1e-4), 0.0, 1.0); }
    pOff = at - vNormalMapUv;
  }
  diffuseColor.rgb *= 0.93 + 0.07 * smoothstep(0.0, 0.55, pH);
  // broad patches of tone, from the paint itself read blurred at two far larger scales, so a long wall is not one even colour
  #ifdef USE_MAP
    float pm = dot(texture2D(map, vMapUv * 0.137 + 0.31, 4.0).rgb, vec3(0.333)) / max(dot(texture2D(map, vMapUv * 0.091 + 0.67, 4.0).rgb, vec3(0.333)), 0.05);
    diffuseColor.rgb *= clamp(1.0 + (pm - 1.0) * pMottle, 0.8, 1.2);
  #endif
}
`;

/** The kit's square paving as a ground's paint, for a plane `units` kit units across with texture coordinates 0 to 1 (a tile is 6 units of four pavers; drawn here at half that size). */
export function paving(units: number): THREE.Texture | null {
  const t = tex('plaza', 1, true); t?.repeat.set(units / 6, units / 6); return t;
}

/** Gilded metal: the roof's capping, finials and emblems, and the window frames. */
let beaten: THREE.DataTexture | null = null;
/** A normal map of hand-beaten metal: soft shallow dimples, a tile of 0.2 m. */
function hammered(): THREE.DataTexture {
  if (beaten) return beaten;
  const n = 128, h = new Float32Array(n * n);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let d = 0; d < 90; d++) {
    const cx = rnd() * n, cy = rnd() * n, r = 5 + rnd() * 9, a = (rnd() - 0.35) * 1.2;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = Math.abs(x - cx), dy = Math.abs(y - cy), ex = Math.min(dx, n - dx), ey = Math.min(dy, n - dy);
      h[y * n + x] += a * Math.exp(-(ex * ex + ey * ey) / (r * r));
    }
  }
  const px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const gx = h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)], gy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x], l = Math.hypot(gx * 3, gy * 3, 1), i = (y * n + x) * 4;
    px[i] = 127.5 - (gx * 3 / l) * 127.5; px[i + 1] = 127.5 - (gy * 3 / l) * 127.5; px[i + 2] = 127.5 + (1 / l) * 127.5; px[i + 3] = 255;
  }
  beaten = new THREE.DataTexture(px, n, n, THREE.RGBAFormat);
  beaten.wrapS = beaten.wrapT = THREE.RepeatWrapping; beaten.repeat.set(3, 3); beaten.magFilter = THREE.LinearFilter; beaten.minFilter = THREE.LinearMipmapLinearFilter; beaten.generateMipmaps = true; beaten.needsUpdate = true;
  return beaten;
}
/** Gilding: polished gold that mirrors its surroundings, its face a little hand-beaten so a flat of it still glints. */
export const gilt = () => new THREE.MeshStandardMaterial({ color: 0xffcf62, roughness: 0.3, metalness: 0.88, envMapIntensity: 6, emissive: 0x6a4810, emissiveIntensity: 0.45, normalMap: hammered(), normalScale: new THREE.Vector2(0.16, 0.16) });

// one tiling picture for the glazing: red and green the slope of a wavy pane, blue and alpha two soft blotch patterns
function waves(): THREE.DataTexture {
  const N = 128, px = new Uint8Array(N * N * 4), TAU = Math.PI * 2;
  // whole-number frequencies, so every pattern wraps round the picture's edges
  const sum = (x: number, y: number, fs: number[][]) => fs.reduce((a, [fx, fy, ph, amp]) => a + amp * Math.sin(TAU * (fx * x + fy * y) + ph), 0);
  const PANE = [[3, 1, 0.4, 1], [-2, 3, 1.9, 0.9], [4, -3, 4.1, 0.6], [1, 5, 2.7, 0.5], [6, 2, 5.3, 0.35], [-5, -4, 0.9, 0.3]];
  const A = [[1, 0, 0.7, 1], [0, 1, 2.3, 1], [1, 1, 4.4, 0.7], [-1, 2, 1.2, 0.5], [2, 1, 3.6, 0.4]], B = [[2, -1, 5.1, 1], [1, 2, 0.3, 0.9], [-2, -2, 2.9, 0.6], [3, 1, 1.7, 0.5]];
  const span = (fs: number[][]) => fs.reduce((a, f) => a + f[3], 0), e = 1 / N;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i / N, y = j / N, o = (j * N + i) * 4;
    const dx = (sum(x + e, y, PANE) - sum(x - e, y, PANE)) / (2 * e), dy = (sum(x, y + e, PANE) - sum(x, y - e, PANE)) / (2 * e);
    px[o] = 127.5 + Math.max(-1, Math.min(1, -dx / 40)) * 127.5; px[o + 1] = 127.5 + Math.max(-1, Math.min(1, -dy / 40)) * 127.5;
    px[o + 2] = 255 * (0.5 + 0.5 * sum(x, y, A) / span(A)); px[o + 3] = 255 * (0.5 + 0.5 * sum(x, y, B) / span(B));
  }
  const t = new THREE.DataTexture(px, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
let waved: THREE.DataTexture | null = null;
const G_PARS = /* glsl */`
uniform float gTile, gGlow, gDepth; uniform vec3 gSky;
float gH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 gPane; vec2 gBend; float gLead;
`;
// the pane's own shape: broad waves, and small leaded panes that each sit at a slightly different angle
const G_NORMAL = /* glsl */`
vec4 gw = texture2D( normalMap, vNormalMapUv );
{
  vec2 gq = vNormalMapUv * gTile / vec2(0.24, 0.32);
  gPane = floor(gq);
  vec2 ge = min(fract(gq), 1.0 - fract(gq)) * vec2(0.24, 0.32);
  gLead = smoothstep(0.002, 0.007, min(ge.x, ge.y));
  gBend = (gw.xy * 2.0 - 1.0) * 0.2 + (vec2(gH(gPane), gH(gPane + 19.19)) - 0.5) * 0.22;
  normal = normalize( tbn * normalize( vec3( gBend, 1.0 ) ) );
}
`;
// what shows through: a room of bookshelves and lamps, looked at along the view and bent by the pane, and over it the
// sky the pane mirrors (more at a glancing view, and differently in each small pane)
const G_ROOM = /* glsl */`
{
  vec3 gV = normalize(vViewPosition);
  vec3 gt = vec3(dot(gV, normalize(tbn[0])), dot(gV, normalize(tbn[1])), max(dot(gV, normalize(tbn[2])), 0.3));
  vec2 gp = vNormalMapUv * gTile - gt.xy / gt.z * gDepth + gBend * gDepth * 0.4;
  // shelves 0.4 m apart, a board under each row of books
  float sy = gp.y / 0.4, row = floor(sy), fy = fract(sy);
  float bx = gp.x / 0.065 + gH(vec2(row, 3.0)) * 7.0, bid = floor(bx), fb = fract(bx), hb = gH(vec2(bid, row));
  vec3 book = mix(vec3(0.2, 0.08, 0.035), vec3(0.3, 0.17, 0.07), hb);
  float top = 0.58 + 0.34 * gH(vec2(bid + 5.0, row));
  float isBook = smoothstep(0.1, 0.17, fy) * (1.0 - smoothstep(top - 0.05, top + 0.03, fy)) * smoothstep(0.0, 0.2, fb) * smoothstep(0.0, 0.2, 1.0 - fb);
  vec3 room = mix(vec3(0.1, 0.045, 0.02), book, isBook * 0.7);
  room = mix(vec3(0.14, 0.07, 0.03), room, smoothstep(0.06, 0.12, fy));
  // lamps: a bright core and a wide halo that lights the shelves round it
  vec2 lc = vec2(1.15, 1.7), lid = floor(gp / lc + vec2(0.0, 0.1)), lp = (fract(gp / lc + vec2(0.0, 0.1)) - vec2(0.3 + 0.4 * gH(lid), 0.45 + 0.3 * gH(lid + 3.1))) * lc;
  float ld = length(lp), core = exp(-ld * ld / 0.006), halo = exp(-ld / 0.38);
  room = room * (0.25 + 2.6 * halo) + vec3(1.0, 0.8, 0.45) * core * 3.2 + vec3(1.0, 0.55, 0.2) * halo * 0.5;
  // the glass's own haze, and each pane's slight tint
  room = mix(room, vec3(0.5, 0.24, 0.08) * (0.15 + halo), 0.35) * mix(vec3(0.86, 0.88, 0.8), vec3(1.05, 1.0, 0.92), gH(gPane + 7.7));
  vec3 gUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float ry = dot(reflect(-gV, normal), gUp);
  vec3 mirror = mix(vec3(0.2, 0.14, 0.1), gSky, smoothstep(-0.1, 0.5, ry));
  float fres = 0.05 + 0.7 * pow(1.0 - max(dot(normal, gV), 0.0), 3.0);
  totalEmissiveRadiance = mix(vec3(0.07, 0.05, 0.03), room * gGlow * (1.0 - fres) + mirror * fres, gLead);
}
`;
/**
 * A window of old, uneven glass: nothing behind it is drawn. Its shader paints a room of bookshelves and lamps
 * `depth` metres behind the pane and looks at it through the glass's waves, so its straight lines come out bent and
 * slide as the view moves. The pane is leaded into small panes that each sit at a slightly different angle, mirror
 * the sky differently and catch the sun in turn. Opaque, one texture read a pixel.
 */
export function glazing(o: { glow?: number; depth?: number; sky?: number } = {}): THREE.MeshStandardMaterial {
  waved ??= waves();
  const m = new THREE.MeshStandardMaterial({ color: 0x0a0806, roughness: 0.1, metalness: 0 }), tile = 2.2;
  m.normalMap = waved.clone(); m.normalMap.repeat.set(1 / tile, 1 / tile); m.normalMap.needsUpdate = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.gTile = { value: tile }; sh.uniforms.gGlow = { value: o.glow ?? 1.2 }; sh.uniforms.gDepth = { value: o.depth ?? 0.7 };
    sh.uniforms.gSky = { value: new THREE.Color(o.sky ?? 0xa8a8c8) };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${G_PARS}`)
      .replace('#include <normal_fragment_maps>', G_NORMAL)
      .replace('#include <emissivemap_fragment>', G_ROOM);
  };
  m.customProgramCacheKey = () => 'building-glazing';
  return m;
}

export type SurfaceOpts = {
  /** multiplies the paint (or is the whole colour without it) */
  color?: number;
  /** false: no paint, only the relief (the clay view) */
  paint?: boolean;
  /** how deep the joints sink, as a share of the surface's own depth; 0 for a normal map alone */
  relief?: number;
  roughness?: number;
  /** how strongly broad patches of tone show; 0 for an even surface */
  mottle?: number;
};
/** A material for one surface. Its textures load in the background, and it is a plain colour until they are in (surfacesReady() settles then). */
export function surface(name: SurfaceName, o: SurfaceOpts = {}): THREE.MeshStandardMaterial {
  const s = SURFACES[name], m = new THREE.MeshStandardMaterial({ color: o.paint === false ? o.color ?? 0xffffff : s.plain, roughness: o.roughness ?? 0.9 });
  const paint = o.paint !== false ? tex(name, s.tile, true) : null, normal = tex(`relief/${name}-normal`, s.tile, false);
  const height = tex(`relief/${name}-height`, s.tile, false), depth = ((o.relief ?? 1) * s.depth) / s.tile;
  if (!normal || !height) return m;
  // an unloaded picture draws black: the plain colour stands in until all of them are in
  void surfacesReady().then(() => { m.map = paint; m.normalMap = normal; m.color.set(o.color ?? 0xffffff); m.needsUpdate = true; });
  m.onBeforeCompile = (sh) => {
    if (!m.normalMap) return;
    sh.uniforms.pHeight = { value: height }; sh.uniforms.pDepth = { value: depth }; sh.uniforms.pMottle = { value: o.mottle ?? 1.5 };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${PARS}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${MARCH}`)
      .replace('#include <map_fragment>', '#ifdef USE_MAP\n\tdiffuseColor *= texture2D( map, vMapUv + pOff );\n#endif')
      .replace('#include <normal_fragment_maps>', 'vec3 mapN = texture2D( normalMap, vNormalMapUv + pOff ).xyz * 2.0 - 1.0;\n\tmapN.xy *= normalScale;\n\tnormal = normalize( tbn * mapN );');
  };
  m.customProgramCacheKey = () => 'building-surface';
  return m;
}
