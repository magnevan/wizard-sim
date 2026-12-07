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
