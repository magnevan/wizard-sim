/**
 * A building's surfaces: a painted tiling texture (content/generated/textures, the kit's Codex tiles) with the normal
 * and height maps derived from it (textures/relief, tools/kit/relief.py), on the texture coordinates mesh.ts gives
 * every face in metres. The normal map lights the joints and grain; the height map sinks them, by stepping the view
 * ray down through it (parallax), and darkens them a little. Without its paint a surface keeps its relief, so the
 * clay view shows the stonework too.
 * why: code/2026-12-07-building-surfaces
 */
import * as THREE from 'three';

const URLS = import.meta.glob<string>(['../../../../../content/generated/textures/{ashlar,limestone,dressed-stone,smooth-stone,slate,deck,plaza}.png', '../../../../../content/generated/textures/relief/*.png'], { eager: true, query: '?url', import: 'default' });
/** Each surface's tile in metres (textures/tiles.json has the kit's, in its own units), how deep its joints sink, in metres, and the plain colour it wears until its pictures have loaded. */
export const SURFACES = {
  ashlar: { tile: 2.4, depth: 0.03, plain: 0xdcc9a4 },
  limestone: { tile: 3, depth: 0.02, plain: 0xd8cdb8 },
  'dressed-stone': { tile: 2.4, depth: 0.006, plain: 0xe2d6c0 },
  'smooth-stone': { tile: 1.2, depth: 0.006, plain: 0xdccfb4 },
  slate: { tile: 2.4, depth: 0.03, plain: 0x5a6080 },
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
/** Settles when every texture asked for so far has loaded (or failed to). */
export const surfacesReady = () => Promise.all(loading).then(() => undefined);

const PARS = /* glsl */`
uniform sampler2D pHeight; uniform float pDepth;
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
  diffuseColor.rgb *= 0.86 + 0.14 * smoothstep(0.0, 0.55, pH);
}
`;

/** The kit's square paving as a ground's paint, for a plane `units` kit units across with texture coordinates 0 to 1 (a tile is 6 units of four pavers; drawn here at half that size). */
export function paving(units: number): THREE.Texture | null {
  const t = tex('plaza', 1, true); t?.repeat.set(units / 6, units / 6); return t;
}

/** Gilded metal: the roof's capping, finials and emblems, and the window frames. */
export const gilt = () => new THREE.MeshStandardMaterial({ color: 0xf2c458, roughness: 0.3, metalness: 0.75, emissive: 0x6a4810, emissiveIntensity: 0.4 });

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
/**
 * A window pane of old, uneven glass: nothing behind it is drawn. The pane glows with soft blotches of lamplight and
 * darker shapes that slide as the view moves, as if they stood `depth` metres behind it, bent by the glass's waves,
 * and the same waves catch the sun. Opaque, and two or three texture reads a pixel.
 */
export function glazing(o: { glow?: number; depth?: number } = {}): THREE.MeshStandardMaterial {
  waved ??= waves();
  const m = new THREE.MeshStandardMaterial({ color: 0x0c0a08, roughness: 0.24, metalness: 0 }), tile = 2.2;
  m.normalMap = waved.clone(); m.normalMap.repeat.set(1 / tile, 1 / tile); m.normalMap.needsUpdate = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.gTile = { value: tile }; sh.uniforms.gGlow = { value: o.glow ?? 1 }; sh.uniforms.gDepth = { value: o.depth ?? 0.7 };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\nuniform float gTile, gGlow, gDepth;')
      .replace('#include <normal_fragment_maps>', 'vec4 gw = texture2D( normalMap, vNormalMapUv );\n\tnormal = normalize( tbn * normalize( vec3( ( gw.xy * 2.0 - 1.0 ) * 0.2, 1.0 ) ) );')
      .replace('#include <emissivemap_fragment>', /* glsl */`{
  vec3 gV = normalize(vViewPosition);
  vec3 gt = vec3(dot(gV, normalize(tbn[0])), dot(gV, normalize(tbn[1])), max(dot(gV, normalize(tbn[2])), 0.3));
  // where this point of the pane looks to, in metres across the room behind: straight back along the view, bent by the glass
  vec2 gp = vNormalMapUv * gTile - gt.xy / gt.z * gDepth + (gw.xy - 0.5) * 0.16;
  float blot = texture2D(normalMap, gp / 3.4).b * 0.6 + texture2D(normalMap, gp / 1.5 + 0.37).a * 0.4;
  float shelf = 0.5 + 0.5 * sin(gp.y * 13.0 + (gw.x - 0.5) * 1.2);
  vec3 glow = mix(vec3(0.34, 0.14, 0.04), vec3(0.95, 0.56, 0.2), smoothstep(0.15, 0.85, blot)) * (0.8 + 0.2 * shelf);
  glow += vec3(1.0, 0.82, 0.52) * smoothstep(0.55, 0.95, blot) * 0.6;
  totalEmissiveRadiance = glow * gGlow;
}`);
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
    sh.uniforms.pHeight = { value: height }; sh.uniforms.pDepth = { value: depth };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${PARS}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${MARCH}`)
      .replace('#include <map_fragment>', '#ifdef USE_MAP\n\tdiffuseColor *= texture2D( map, vMapUv + pOff );\n#endif')
      .replace('#include <normal_fragment_maps>', 'vec3 mapN = texture2D( normalMap, vNormalMapUv + pOff ).xyz * 2.0 - 1.0;\n\tmapN.xy *= normalScale;\n\tnormal = normalize( tbn * mapN );');
  };
  m.customProgramCacheKey = () => 'building-surface';
  return m;
}
