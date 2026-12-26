/**
 * A building's surfaces: a painted tiling texture (content/generated/textures, the kit's Codex tiles) with the normal
 * and height maps derived from it (textures/relief, tools/kit/relief.py), on the texture coordinates mesh.ts gives
 * every face in metres. The normal map lights the joints and grain; the height map sinks them, by stepping the view
 * ray down through it (parallax), and darkens them a little. Without its paint a surface keeps its relief, so the
 * clay view shows the stonework too.
 * why: code/2026-12-07-building-surfaces
 */
import * as THREE from 'three';
import { M } from './mesh';

const URLS = import.meta.glob<string>(['../../../../../content/generated/textures/{ashlar,limestone,sandstone,sandstone-plain,sandstone-trim,dressed-stone,smooth-stone,slate,deck,plaza}.png', '../../../../../content/generated/textures/looks/*.png', '../../../../../content/generated/textures/relief/*.png', '../../../../../content/generated/textures/decor/*.png'], { eager: true, query: '?url', import: 'default' });
/** Each surface's tile in metres (textures/tiles.json has the kit's, in its own units), how deep its joints sink, in metres, and the plain colour it wears until its pictures have loaded. */
export const SURFACES = {
  ashlar: { tile: 2.4, depth: 0.03, plain: 0xdcc9a4 },
  limestone: { tile: 3, depth: 0.012, plain: 0xd8cdb8 },
  sandstone: { tile: 3.6, depth: 0.01, plain: 0xdcc9a4 },
  'sandstone-plain': { tile: 2.4, depth: 0.012, plain: 0xdcc9a4 },
  'sandstone-trim': { tile: 3.6, depth: 0.004, plain: 0xe6d6b4 },
  'dressed-stone': { tile: 2.4, depth: 0.006, plain: 0xe2d6c0 },
  'smooth-stone': { tile: 1.2, depth: 0.006, plain: 0xdccfb4 },
  slate: { tile: 3.2, depth: 0.09, plain: 0x5a6080 },
  deck: { tile: 2.4, depth: 0.015, plain: 0x5b3d24 },
  // the looks' neutral wood (tools/kit/grain.py), coloured piece by piece by the mesh (dress.ts)
  'looks/grain': { tile: 1.8, depth: 0.012, plain: 0xcdcdcd, relief: 'grain' },
} as const satisfies Record<string, { tile: number; depth: number; plain: number; relief?: string }>;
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
export const plaque = (name = 'plaque-book', flat = false, bump?: number) => picture(name, { flat, bump });
/**
 * A material that wears one painted picture (textures/decor/<name>.png) on faces carrying their own texture
 * coordinates. Gilt by default. 'mirror' continues the picture past its edges, 'band' repeats it sideways; 'cut' shows
 * only its opaque part (a cut-out emblem). 'glow' is how much of its own colour it gives off, so it reads in shade.
 * 'flat' leaves its painted relief off; 'bump' is how steep it reads (3 unless given); 'depth' sinks its hollows as a
 * surface's joints are sunk (the view ray stepped through its height map), by that share of the picture's height.
 */
export function picture(name: string, o: { rough?: number; metal?: number; glow?: number; wrap?: 'mirror' | 'band'; cut?: boolean; plain?: number; tint?: number; flat?: boolean; bump?: number; depth?: number } = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: o.plain ?? 0xc9a24a, roughness: o.rough ?? 0.42, metalness: o.metal ?? 0.3, envMapIntensity: 3 });
  // its relief, where a height was painted for it (relief/decor-<name>-normal.png): light then models it as a carving
  const t = tex('decor/' + name, 1, true), n = o.flat ? null : tex(`relief/decor-${name}-normal`, 1, false), h = n && o.depth ? tex(`relief/decor-${name}-height`, 1, false) : null;
  if (t) {
    for (const x of [t, n, h]) if (x) { x.wrapS = o.wrap === 'band' ? THREE.RepeatWrapping : THREE.MirroredRepeatWrapping; x.wrapT = o.wrap === 'band' ? THREE.ClampToEdgeWrapping : THREE.MirroredRepeatWrapping; }
    void surfacesReady().then(() => { m.color.set(o.tint ?? 0xffffff); m.map = t; m.emissive.set(0xffffff); m.emissiveMap = t; m.emissiveIntensity = o.glow ?? 0.2; if (n) { m.normalMap = n; m.normalScale.set(o.bump ?? 3, o.bump ?? 3); } if (o.cut) { m.alphaTest = 0.5; m.side = THREE.DoubleSide; } m.needsUpdate = true; });
    if (h) {
      m.onBeforeCompile = (sh) => {
        if (!m.normalMap) return;
        sh.uniforms.pHeight = { value: h }; sh.uniforms.pDepth = { value: o.depth }; sh.uniforms.pMottle = { value: 0 }; sh.uniforms.pTile = { value: 1 }; sh.uniforms.pTone = { value: 0 }; sh.uniforms.pShoulder = { value: 0 }; sh.uniforms.pBlock = { value: new THREE.Vector4(0, 1, 0, 0) };
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${PARS}`)
          .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${MARCH}`)
          .replace('#include <map_fragment>', '#ifdef USE_MAP\n\tdiffuseColor *= texture2D( map, vMapUv + pOff );\n#endif')
          .replace('#include <emissivemap_fragment>', '#ifdef USE_EMISSIVEMAP\n\ttotalEmissiveRadiance *= texture2D( emissiveMap, vEmissiveMapUv + pOff ).rgb;\n#endif')
          .replace('#include <normal_fragment_maps>', 'vec3 mapN = texture2D( normalMap, vNormalMapUv + pOff ).xyz * 2.0 - 1.0;\n\tmapN.xy *= normalScale;\n\tnormal = normalize( tbn * mapN );');
      };
      m.customProgramCacheKey = () => 'building-picture-deep-3';
    }
  }
  return m;
}
/** The emblem paintings there are (textures/decor/emblem-*.png): cut-outs twice as wide as tall. A new one dropped in the folder joins the list. */
export const EMBLEMS = Object.keys(URLS).map((k) => /\/decor\/(emblem-[^/]+)\.png$/.exec(k)?.[1]).filter((n): n is string => !!n).sort();
/** A material for each emblem painting, by name. */
export const emblems = (flat = false, bump?: number): Record<string, THREE.Material> => Object.fromEntries(EMBLEMS.map((n) => [n, picture(n, { cut: true, flat, bump })]));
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
uniform sampler2D pHeight; uniform float pDepth, pMottle, pTile, pTone, pShoulder, pJoinDark; uniform vec4 pBlock;
vec2 pOff, pS0, pS1, pId, pShift; float pW, pJ;
#ifdef P_STONE
uniform float pRound, pLay; varying vec4 vEdge, vLay;
#endif
float pHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// the drawn stonework at a texture coordinate: 1 on a block's face, 0 in the joint round it; which block it is
float pJoint(vec2 uv, out vec2 id) {
  vec2 m = uv * pTile;
  float row = floor(m.y / pBlock.y), x = m.x / pBlock.x + row * pBlock.w;
  id = vec2(floor(x), row);
  vec2 f = vec2(fract(x) * pBlock.x, fract(m.y / pBlock.y) * pBlock.y), d = min(f, pBlock.xy - f);
  #ifdef P_STONE
  // laid face by face: the face's own run cut into equal blocks near pBlock's length, so a long band gets upright
  // joints and none falls at a face's end; a tall face (a pier) gets level joints at the courses' heights from the
  // ground, so they run straight across its strips and from pier to pier, leaving out any too near the face's own ends
  if (pLay > 0.5) {
    float nu = max(1.0, floor(vLay.y / pBlock.x + 0.5)), nv = max(1.0, floor(vLay.w / pBlock.y + 0.5)), lu = vLay.y / nu, lv = pBlock.y;
    float ty = m.y / lv, ky = floor(ty + 0.5), py = ky * lv - vLay.z; row = floor(ty);
    float sx = nv > 1.5 && nu > 1.5 && mod(row, 2.0) > 0.5 ? 0.5 : 0.0, tx = (m.x - vLay.x) / lu - sx, kx = floor(tx + 0.5);
    d.y = nv > 1.5 && py > 0.35 * lv && py < vLay.w - 0.35 * lv ? abs(ty - ky) * lv : 1e3;
    d.x = nu > 1.5 && kx + sx > 0.25 && kx + sx < nu - 0.25 ? abs(tx - kx) * lu : 1e3;
    // why: code/2026-12-21-hash-quantised-face-origin. The face's start in 1/16 m steps, wrapped small: a varying is a hair different at every pixel, and hashed raw
    // (hundreds of metres in) that hair turns each pixel row into its own block, a streak
    float qx = mod(floor(vLay.x * 16.0 + 0.37), 251.0), qz = mod(floor(vLay.z * 16.0 + 0.37), 241.0);
    id = vec2(floor(tx) + qx * 3.7, row + qz * 5.3);
  }
  #endif
  // the mortar pBlock.z to each side of the block's edge, then the block's rounded shoulder rising to its face over
  // pShoulder. A joint thinner than a pixel is drawn a pixel wide and that much fainter, so a far wall does not sparkle
  float full = pBlock.z + pShoulder, w = max(full, pW * 1.5), t = clamp((min(d.x, d.y) - pBlock.z * w / full) / (w - pBlock.z * w / full), 0.0, 1.0);
  return 1.0 - (1.0 - t * (2.0 - t)) * min(1.0, full / w);
}
float pAt(vec2 at) {
  float h = textureGrad(pHeight, at, pS0, pS1).r;
  if (pBlock.x > 0.0) { vec2 id; h = pJoint(at, id) * (0.82 + 0.18 * h); }
  return h;
}
`;
// the view ray stepped down through the height map, in the face's own frame (found from screen derivatives, as three
// finds a normal map's), then the last step refined; pOff moves every later texture read to where the ray lands. With
// drawn blocks (pBlock) the height is the joints' own, the picture's only grain on the faces; each block is then a
// different piece of the paint (pShift) and a shade of its own
const MARCH = /* glsl */`
pOff = vec2(0.0); pShift = vec2(0.0); pJ = 1.0;
{
  vec3 pN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 s0 = dFdx(vNormalMapUv), s1 = dFdy(vNormalMapUv);
  pS0 = s0; pS1 = s1; pW = (length(s0) + length(s1)) * 0.5 * pTile;
  vec3 q1p = cross(q1, pN), q0p = cross(pN, q0);
  vec3 pT = q1p * s0.x + q0p * s1.x, pB = q1p * s0.y + q0p * s1.y;
  float pd = max(dot(pT, pT), dot(pB, pB));
  float pH = pAt(vNormalMapUv);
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
      pH = pAt(at);
    }
    if (moved) { float under = pH - level, over = (level + 1.0 / 6.0) - before; at += stepUv * clamp(under / max(under + over, 1e-4), 0.0, 1.0); }
    pOff = at - vNormalMapUv;
  }
  diffuseColor.rgb *= 0.93 + 0.07 * smoothstep(0.0, 0.55, pH);
  if (pBlock.x > 0.0) {
    pJ = pJoint(vNormalMapUv + pOff, pId);
    pShift = vec2(pHash(pId), pHash(pId + 17.3));
    // each block one of five tones, the middle ones commonest, so a wall varies without reading as a checkerboard
    float pk8 = floor(pHash(pId + 5.1) * 8.0), pk = pk8 < 1.0 ? 0.1 : pk8 < 3.0 ? 0.3 : pk8 < 5.0 ? 0.5 : pk8 < 7.0 ? 0.7 : 0.9;
    diffuseColor.rgb *= mix(pJoinDark, 1.0, smoothstep(0.0, 0.6, pJ)) * (1.0 + (pk - 0.5) * pTone) * mix(vec3(1.03, 0.99, 0.93), vec3(0.95, 0.96, 1.02), pHash(pId + 9.7) * min(1.0, pTone * 6.0));
  }
  // broad patches of tone, from the paint itself read blurred at two far larger scales, so a long wall is not one even colour
  #ifdef USE_MAP
    float pm = dot(texture2D(map, vMapUv * 0.137 + 0.31, 4.0).rgb, vec3(0.333)) / max(dot(texture2D(map, vMapUv * 0.091 + 0.67, 4.0).rgb, vec3(0.333)), 0.05);
    diffuseColor.rgb *= clamp(1.0 + (pm - 1.0) * pMottle, 0.8, 1.2);
  #endif
}
`;
// the stone's foot (vFoot in metres above the building's ground): pFoot darker at the ground, easing to none 1.4 m
// up, quickest near the ground as the sky the ground hides is
const FOOT = /* glsl */`
if (pFoot > 0.0) { float pf = 1.0 - clamp(vFoot / 1.4, 0.0, 1.0); diffuseColor.rgb *= 1.0 - pFoot * pf * pf; }
// moss (pMoss): green over the lowest stone, in patches (the paint read blurred at a large scale) that climb higher in
// places, and none on a block's raised face where the light dries it (pJ, the joints keep more)
#ifdef USE_MAP
if (pMoss > 0.0) {
  float pn = dot(texture2D(map, vMapUv * 0.21 + 0.43, 4.0).rgb, vec3(0.333)) / max(dot(texture2D(map, vMapUv * 0.067 + 0.12, 4.0).rgb, vec3(0.333)), 0.05);
  // low, in patches that climb higher in places and leave gaps, gathered in the joints: a block's raised face keeps
  // less
  float reach = 1.0 + clamp((pn - 1.0) * 6.0, -0.7, 0.8), pm = (1.0 - smoothstep(0.0, reach, vFoot)) * mix(0.15, 1.0, smoothstep(0.92, 1.08, pn));
  pm *= mix(1.0, 0.6, pJ);
  // (a darker, desaturated olive over the painted stone (P_MAP), never greener than the grass beside it)
  pMossK = clamp(pMoss * pm * 1.5, 0.0, 0.85); pMossC = vec3(0.3, 0.33, 0.15) * (0.9 + 0.15 * pn);
}
#endif
// streaks (pStreak): rain run down from a face's top in some strips, each its own length, fading as they fall (a face
// over 1.2 m tall; vLay its span in metres, the texture coordinates times pTile metres)
if (pStreak > 0.0 && vLay.w > 1.2) {
  vec2 pq = vNormalMapUv * pTile;
  float below = vLay.z + vLay.w - pq.y, sx = pq.x * 1.4, pc = pHash(vec2(floor(sx), 7.0)), fx = fract(sx);
  float st = step(0.45, pc) * smoothstep(0.0, 0.3, fx) * smoothstep(1.0, 0.6, fx) * (1.0 - smoothstep(0.0, 0.8 + pc * 2.4, below));
  diffuseColor.rgb *= 1.0 - pStreak * st * mix(0.7, 1.0, pJ);
}
`;
// the paint and the normal map read where the ray landed, in the block's own piece of the picture; the drawn joints'
// own slope added to the normal
const P_MAP = '#ifdef USE_MAP\n\tdiffuseColor *= textureGrad( map, vMapUv + pOff + pShift, pS0, pS1 );\n#endif\ndiffuseColor.rgb *= mix(vec3(1.0), pMossC, pMossK);';
const P_NORMAL = /* glsl */`
vec3 mapN = textureGrad( normalMap, vNormalMapUv + pOff + pShift, pS0, pS1 ).xyz * 2.0 - 1.0;
mapN.xy *= normalScale;
if (pBlock.x > 0.0) {
  vec2 pc = vNormalMapUv + pOff, pi; float pe = max(pBlock.z + pShoulder, pW * 1.5) * 0.12 / pTile;
  vec2 pg = vec2(pJoint(pc + vec2(pe, 0.0), pi) - pJoint(pc - vec2(pe, 0.0), pi), pJoint(pc + vec2(0.0, pe), pi) - pJoint(pc - vec2(0.0, pe), pi)) / (2.0 * pe);
  mapN.xy -= clamp(pg * pDepth, -1.6, 1.6);
}
normal = normalize( tbn * mapN );
// an outside corner of the stone itself (vEdge, mesh.ts): the light turned over it as over a worn arris, a quarter round
// pRound across. From far off, where that is under a pixel, it fades
if (pRound > 0.0) {
  vec3 rN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), rx = dFdx(-vViewPosition), ry = dFdy(-vViewPosition), rA = cross(ry, rN), rB = cross(rN, rx);
  float rk = min(1.0, pRound / max(pW * 1.2, 1e-5));
  for (int i = 0; i < 4; i++) {
    float rd = vEdge[i];
    if (rd < pRound) {
      vec3 rg = rA * dFdx(rd) + rB * dFdy(rd);
      rg *= sign(dot(rx, rA));
      float rt = (1.0 - rd / pRound) * rk;
      normal = normalize(normal - normalize(rg) * tan(0.74 * rt));
    }
  }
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
vec2 gPane; vec2 gBend; float gLead; vec2 gAt; float gOwn, gTall;
`;
// the pane's own shape: broad waves, and small leaded panes that each sit at a slightly different angle. The pane's
// coordinates say which window it is, where in it this is (metres from its middle, and up from its foot) and how tall it is
const G_NORMAL = /* glsl */`
vec4 gw = texture2D( normalMap, vNormalMapUv );
{
  vec2 graw = vNormalMapUv * gTile;
  gOwn = floor(graw.x / 64.0); gTall = floor(graw.y / 16.0) * 0.5;
  gAt = vec2(graw.x - 64.0 * gOwn - 32.0, graw.y - 32.0 * gTall);
  vec2 gq = gAt / vec2(0.24, 0.32);
  gPane = floor(gq) + gOwn * 7.0;
  vec2 ge = min(fract(gq), 1.0 - fract(gq)) * vec2(0.24, 0.32);
  gLead = smoothstep(0.001, 0.005, min(ge.x, ge.y));
  gBend = (gw.xy * 2.0 - 1.0) * 0.26 + (vec2(gH(gPane), gH(gPane + 19.19)) - 0.5) * 0.04;
  normal = normalize( tbn * normalize( vec3( gBend, 1.0 ) ) );
}
`;
// what shows through thick, uneven glass: no room to read, only warm and dark masses that slide and bend as the view
// moves, and one lamp's glow where the window has one (most do, each in its own place). Over it the sky the pane mirrors
const G_ROOM = /* glsl */`
{
  vec3 gV = normalize(vViewPosition);
  vec3 gt = vec3(dot(gV, normalize(tbn[0])), dot(gV, normalize(tbn[1])), max(dot(gV, normalize(tbn[2])), 0.3));
  vec2 slide = -gt.xy / gt.z;
  // the far masses, 2 m in: two soft blotch patterns, bent hard by the pane
  vec2 far = gAt + slide * gDepth * 2.6 + gBend * 1.5 + vec2(gOwn * 3.7, gOwn * 1.3);
  vec4 gb = texture2D( normalMap, far / 5.5 );
  float mass = smoothstep(0.3, 0.75, gb.b * 0.6 + gb.a * 0.4);
  // a tall window hints at shelves across the back: broad level bands, never sharp
  float bands = 0.5 + 0.5 * sin((far.y + gb.a * 0.5) * 6.2832 / 0.9);
  mass *= mix(1.0, 0.72 + 0.28 * bands, step(3.0, gTall));
  vec3 room = mix(vec3(0.15, 0.085, 0.045), vec3(0.4, 0.25, 0.11), mass);
  // lower is darker (furniture), the upper part catches the lamp's light on the ceiling
  room *= 0.65 + 0.5 * smoothstep(0.0, max(gTall, 1.0), gAt.y);
  // the lamp: on a table in a small window, on a bookcase part-way up a tall one; to one side, clear of the mullion
  float has = step(0.22, gH(vec2(gOwn, 1.7)));
  float side = gH(vec2(gOwn, 5.1)) < 0.5 ? -1.0 : 1.0;
  vec2 lamp = vec2(side * (0.22 + 0.3 * gH(vec2(gOwn, 9.3))), gTall < 3.0 ? min(0.3 + 0.35 * gH(vec2(gOwn, 2.9)), max(gTall, 0.6) * 0.5) : gTall * (0.26 + 0.22 * gH(vec2(gOwn, 2.9))));
  vec2 lp = gAt + slide * gDepth * 1.1 + gBend * 0.55 - lamp;
  float ld = length(lp * vec2(1.0, 0.85)), size = 0.75 + 0.6 * gH(vec2(gOwn, 4.4));
  float core = exp(-ld * ld / (0.016 * size)), halo = exp(-ld / (0.45 * size));
  room = room * (0.7 + has * 1.6 * halo) + has * (vec3(1.0, 0.78, 0.46) * core * 1.3 + vec3(1.0, 0.6, 0.25) * halo * 0.3);
  // each small pane a slightly different thickness: a little darker or lighter, warmer or greener
  room *= mix(vec3(0.93, 0.94, 0.9), vec3(1.04, 1.02, 0.98), gH(gPane + 7.7));
  vec3 gUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float ry = dot(reflect(-gV, normal), gUp);
  vec3 mirror = mix(vec3(0.2, 0.14, 0.1), gSky, smoothstep(-0.1, 0.5, ry));
  float fres = 0.03 + 0.4 * pow(1.0 - max(dot(normal, gV), 0.0), 3.0);
  vec3 pane = room * gGlow * (1.0 - fres) + mirror * fres;
  totalEmissiveRadiance = mix(pane * 0.55, pane, gLead);
}
`;
/**
 * A window of thick, uneven glass that cannot be seen through: nothing behind it is drawn. Its shader paints warm and
 * dark masses that slide and bend as the view moves, a hint of shelves in a tall window, and in most windows one
 * lamp's glow, each in its own place (the pane's coordinates say which window it is: openings.ts). The pane is leaded
 * into small panes of slightly different tint that mirror the sky. Opaque, two texture reads a pixel.
 */
export function glazing(o: { glow?: number; depth?: number; sky?: number } = {}): THREE.MeshStandardMaterial {
  waved ??= waves();
  const m = new THREE.MeshStandardMaterial({ color: 0x0a0806, roughness: 0.4, metalness: 0 }), tile = 2.2;
  m.normalMap = waved.clone(); m.normalMap.repeat.set(1 / tile, 1 / tile); m.normalMap.needsUpdate = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.gTile = { value: tile }; sh.uniforms.gGlow = { value: o.glow ?? 1.2 }; sh.uniforms.gDepth = { value: o.depth ?? 0.7 };
    sh.uniforms.gSky = { value: new THREE.Color(o.sky ?? 0xa8a8c8) };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${G_PARS}`)
      .replace('#include <normal_fragment_maps>', G_NORMAL)
      .replace('#include <emissivemap_fragment>', G_ROOM);
  };
  m.customProgramCacheKey = () => 'building-glazing-5';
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
  /** another set of relief maps to wear (textures/relief/<this>-height.png and -normal.png) in place of the surface's own: a trial */
  reliefFrom?: string;
  /** how steep the normal map reads (1 unless given) */
  bump?: number;
  /**
   * Stonework drawn over the paint (a jointless one) by the shader: blocks `l` metres long in courses `h` tall, each
   * course set along by `bond` of a block from the one below (half unless given), with joints `joint` metres to each
   * side of a block's edge (0.007) sunk by the surface's depth, and a rounded `shoulder` that wide (0.02) from the joint up
   * to the block's face. An `l` of 0 leaves out the upright joints (courses only). With `each`, every face is laid on its
   * own: its run cut into equal blocks near that size (dressed stone: a band gets upright joints, a pier level ones). `dark`: the joints' shade (0.7: a third darker). `tone` is how far one block's shade strays from the
   * next (0.1). Courses are measured from the ground, so they run level round the whole building.
   */
  blocks?: { l: number; h: number; bond?: number; joint?: number; shoulder?: number; tone?: number; each?: boolean; dark?: number };
  /** how far from an outside corner of the stone itself the light is rounded over it, in metres (0: knife-sharp) */
  round?: number;
  /**
   * How much darker the stone is at the ground than 1.4 m up (0: even): the shade where a wall meets the ground,
   * the light the ground's nearness keeps off it, and the damp and dirt a wall's foot gathers. Measured from the
   * mesh's own y 0, which is a building's ground (mesh.ts), wherever the building stands.
   */
  foot?: number;
  /** How much moss greens the stone's foot, in patches up to about a metre (0: none): walls standing in the open, not a building's dressed front. */
  moss?: number;
  /** How dark the streaks run down from a face's top in some strips (0: none): walls standing in the weather. */
  streak?: number;
  /**
   * A second stone the same material draws where a face's 'foot' attribute says so (its second number 2, mesh.ts
   * geometry `alt`): its colour, relief, rounding, blocks, foot and moss in place of these. So a building's plinth
   * course is drawn in its trim mesh, in a stone of its own, with no mesh or draw call of its own.
   */
  alt?: Pick<SurfaceOpts, 'color' | 'relief' | 'round' | 'foot' | 'moss' | 'blocks'>;
};
/** The building's wall stone: jointless sandstone, laid by the shader in regular courses, a little moss at its foot
 * where it meets the ground (the contact pass, docs/decisions/code/2026-12-16-contact-at-the-foot.md). */
export const wallStone = (o: SurfaceOpts = {}) => surface('sandstone-plain', { color: 0xe6e1ee, relief: 1.6, round: 0.07, foot: 0.42, moss: 0.55, blocks: { l: 1.2, h: 0.6, joint: 0.007, shoulder: 0.035, tone: 0.22 }, ...o });
/** A building's stone or slate, whose head stands over the trees: leaf shade fades out up it (kit-ground.ts CL_FOOT). Not for a wall or railing, whose foot is not its ground. */
export const leafless = <T extends THREE.Material>(m: T): T => { (m.defines ??= {}).CL_FOOT = ''; return m; };
/**
 * A plinth's stone: the wall's sandstone a shade darker and rougher than the dressed stone, in lower courses, with more
 * moss at the foot (trim.ts coursesOf). Drawn as the dressed stone's `alt` (trimStone), never a material of its own.
 * why: code/2026-12-16-plinths-by-rule
 */
export const PLINTH: NonNullable<SurfaceOpts['alt']> = { color: 0xeee4d2, relief: 1.9, round: 0.05, foot: 0.45, moss: 0.6, blocks: { l: 0.9, h: 0.42, joint: 0.01, shoulder: 0.04, tone: 0.35 } };
/** The building's dressed stone (cornices, piers, columns, surrounds): the same sandstone, paler, in long blocks with fine joints. */
export const trimStone = (o: SurfaceOpts = {}) => surface('sandstone-plain', { color: 0xfff6e0, mottle: 0.8, relief: 0.5, round: 0.1, foot: 0.42, moss: 0.4, blocks: { l: 0.75, h: 0.6, joint: 0.004, shoulder: 0.012, tone: 0.07, each: true }, alt: PLINTH, ...o });
/**
 * What the looks are built of (looks.ts, dress.ts): wood and straw, rough stone and plaster, turf, snow, and a lit window's
 * pane. Each is a plain surface coloured piece by piece by the mesh, so one of each draws a village in any number of looks.
 */
export function lookMats(): { wood: THREE.Material; rough: THREE.Material; turf: THREE.Material; snow: THREE.Material; pane: THREE.Material } {
  const wood = surface('looks/grain', { color: 0xffffff, roughness: 0.88, mottle: 0, round: 0.018, foot: 0.25 });
  const rough = surface('sandstone-plain', { color: 0xffffff, roughness: 0.95, mottle: 1, relief: 1, bump: 1.5, round: 0.03, foot: 0.3, moss: 0.35 });
  const turf = new THREE.MeshStandardMaterial({ color: 0x7f8a3c, roughness: 1 }), grass = tex('looks/turf', 3.2, true);
  if (grass) void surfacesReady().then(() => { turf.map = grass; turf.color.set(0xffffff); turf.needsUpdate = true; });
  const snow = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  for (const m of [wood, rough, turf, snow]) m.vertexColors = true;
  return { wood, rough, turf, snow, pane: new THREE.MeshBasicMaterial({ vertexColors: true }) };
}
/** A material for one surface. Its textures load in the background, and it is a plain colour until they are in (surfacesReady() settles then). */
/** The stone's numbers a face with an alt reads (vAlt 1) in place of its own: each a mix of the two uniforms. */
const ALTS = ['pDepth', 'pTone', 'pShoulder', 'pJoinDark', 'pBlock', 'pRound', 'pFoot', 'pMoss'];
const altPars = (pars: string) => pars
  // (the defines straight after the declarations: the functions after them read the numbers)
  .replace('uniform float pDepth, pMottle, pTile, pTone, pShoulder, pJoinDark; uniform vec4 pBlock;', 'uniform float pDepthU, pDepthA, pMottle, pTile, pToneU, pToneA, pShoulderU, pShoulderA, pJoinDarkU, pJoinDarkA; uniform vec4 pBlockU, pBlockA; uniform vec3 pAltTint; varying float vAlt;\n' + ALTS.map((n) => `#define ${n} mix(${n}U, ${n}A, vAlt)`).join('\n'))
  .replace('uniform float pRound, pLay;', 'uniform float pRoundU, pRoundA, pLay;');
const ALT_FOOT = 'uniform float pFootU, pFootA, pMossU, pMossA, pStreak;';
export function surface(name: SurfaceName, o: SurfaceOpts = {}): THREE.MeshStandardMaterial {
  const s: { tile: number; depth: number; plain: number; relief?: string } = SURFACES[name], m = new THREE.MeshStandardMaterial({ color: o.paint === false ? o.color ?? 0xffffff : s.plain, roughness: o.roughness ?? 0.9 });
  const paint = o.paint !== false ? tex(name, s.tile, true) : null, from = o.reliefFrom && tex(`relief/${o.reliefFrom}-normal`, s.tile, false) ? o.reliefFrom : s.relief ?? name, normal = tex(`relief/${from}-normal`, s.tile, false);
  const height = tex(`relief/${from}-height`, s.tile, false), alt = o.alt;
  // its colour without its pattern: what the thin lip of a roofing wears (mesh.ts)
  m.userData.plain = o.paint === false ? new THREE.Color(o.color ?? 0xffffff) : new THREE.Color(s.plain).multiply(new THREE.Color(o.color ?? 0xffffff));
  if (!normal || !height) return m;
  // an unloaded picture draws black: the plain colour stands in until all of them are in
  void surfacesReady().then(() => { m.map = paint; m.normalMap = normal; if (o.bump != null) m.normalScale.set(o.bump, o.bump); m.color.set(o.color ?? 0xffffff); m.needsUpdate = true; });
  m.onBeforeCompile = (sh) => {
    if (!m.normalMap) return;
    sh.uniforms.pHeight = { value: height }; sh.uniforms.pMottle = { value: o.mottle ?? 1.5 }; sh.uniforms.pTile = { value: s.tile }; sh.uniforms.pLay = { value: o.blocks?.each ? 1 : 0 }; sh.uniforms.pStreak = { value: o.streak ?? 0 };
    // the stone's own numbers, and with an alt the alt's under the same names ending A (the stone's ending U)
    const set = (q: SurfaceOpts, end: string) => {
      const b = q.blocks;
      Object.assign(sh.uniforms, {
        ['pDepth' + end]: { value: ((q.relief ?? 1) * s.depth) / s.tile }, ['pTone' + end]: { value: b?.tone ?? 0.1 }, ['pBlock' + end]: { value: new THREE.Vector4(b ? b.l || 1e4 : 0, b?.h ?? 1, b?.joint ?? 0.007, b?.bond ?? 0.5) },
        ['pShoulder' + end]: { value: b?.shoulder ?? 0.02 }, ['pJoinDark' + end]: { value: b?.dark ?? 0.7 }, ['pRound' + end]: { value: q.round ?? 0 }, ['pFoot' + end]: { value: q.foot ?? 0 }, ['pMoss' + end]: { value: q.moss ?? 0 },
      });
    };
    set(o, alt ? 'U' : '');
    if (alt) {
      set(alt, 'A');
      // its colour against the stone's own
      const c0 = new THREE.Color(o.color ?? 0xffffff), c1 = new THREE.Color(alt.color ?? o.color ?? 0xffffff);
      sh.uniforms.pAltTint = { value: new THREE.Vector3(c1.r / Math.max(c0.r, 1e-3), c1.g / Math.max(c0.g, 1e-3), c1.b / Math.max(c0.b, 1e-3)) };
    }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 edge, lay;\nattribute vec2 foot;\nvarying vec4 vEdge, vLay;\nvarying float vFoot, vAlt;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvEdge = edge; vLay = lay; vFoot = foot.y > 0.5 ? foot.x : position.y * ${(1 / M).toFixed(4)}; vAlt = foot.y > 1.5 ? 1.0 : 0.0;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n#define P_STONE\n${alt ? altPars(PARS) : PARS}\n${alt ? ALT_FOOT : 'uniform float pFoot, pMoss, pStreak;'}\nvarying float vFoot;\nfloat pMossK = 0.0; vec3 pMossC = vec3(0.0);`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${MARCH}\n${FOOT}`)
      .replace('#include <map_fragment>', alt ? `${P_MAP}\ndiffuseColor.rgb *= mix(vec3(1.0), pAltTint, vAlt);` : P_MAP)
      .replace('#include <normal_fragment_maps>', P_NORMAL);
  };
  m.customProgramCacheKey = () => (alt ? 'building-surface-19-alt' : 'building-surface-19');
  return m;
}
