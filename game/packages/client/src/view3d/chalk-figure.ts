/**
 * The crown and its two swords on the king's hill (tools/wilds/oath-land.mjs FIGURE), as people cut them into the turf and scrape them
 * clean once a year: drawn by hand, no two points alike, its edge wandering; broken chalk in the land's own painting, trodden grey in
 * places; the turf standing over it in an uneven lip, with grass and a few loose lumps along it.
 * why: code/2026-12-30-the-chalk-crown-is-drawn-by-the-game
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GROUND_U, cloudify, tuftCards } from '../world/kit-ground';
import { LAND_TILES_GLSL } from '../world/land-look';
import { moodLit } from '../world/mood';
import { hash } from './fx/math';

type At = readonly [number, number];
type Ground = (x: number, y: number) => THREE.Vector3;
/** From the figure's middle, y down the screen, u: the sheet it lies on, a texel of its map, a cell of its mesh, how high that lies over the ground, and how far from an edge the map tells. */
export const SHEET = { w: 16.4, top: -5, foot: 6, texel: 0.08, cell: 0.4, off: 0.14, far: 1.2 } as const;
/** The crown's points, left to right, and how wide and high the blob on each is; the bottoms between them. Nobody measured them. */
const TIPS: readonly (readonly [number, number, number, number])[] = [[-9.95, -2.1, 0.66, 0.6], [-5.2, -2.75, 0.74, 0.64], [0.2, -3.15, 0.8, 0.72], [4.75, -2.5, 0.64, 0.68], [10.1, -2.4, 0.76, 0.6]];
const DIPS: readonly At[] = [[-7.35, 0.45], [-2.4, 0.15], [2.7, 0.6], [7.2, 0.3]];

/** Noise from 0 to 1 that changes over about 1 u. */
function noise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), h = (p: number, q: number): number => hash(p * 1.71 + q * 57.13);
  return (h(i, j) * (1 - s) + h(i + 1, j) * s) * (1 - t) + (h(i, j + 1) * (1 - s) + h(i + 1, j + 1) * s) * t;
}
/** u from (x, y) to a closed outline, less than 0 inside it. */
function toOutline(pts: readonly At[], x: number, y: number): number {
  let d = Infinity, inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, u = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)));
    d = Math.min(d, (wx - ex * u) ** 2 + (wy - ey * u) ** 2);
    if (ay > y !== by > y && x < (ex * (y - ay)) / ey + ax) inside = !inside;
  }
  return inside ? -Math.sqrt(d) : Math.sqrt(d);
}
/** A point's flank down to the bottom beside it, hollow. */
const flank = (a: At, b: At): At[] => [0, 0.25, 0.5, 0.75].map((u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * (1 - (1 - u) ** 1.35)]);
const back = (a: At, b: At): At[] => flank(b, a).slice(1).reverse();
const CROWN: readonly At[] = [
  ...TIPS.flatMap((t, k): At[] => { const at: At = [t[0], t[1]], l = DIPS[k - 1], r = DIPS[k]; return [...(l ? [l, ...back(l, at)] : []), ...(r ? flank(at, r) : [at])]; }),
  [9.75, 0.2], [9.2, 2.05], [4.4, 2.3], [-0.6, 2.4], [-5.4, 2.25], [-9.3, 2.2], [-9.6, 0.1],
];
const BAND: readonly At[] = [[-9.3, 2.95], [-4.6, 3.12], [0.4, 3.2], [5, 3.05], [9.2, 2.85], [8.95, 4.6], [4, 4.85], [-1, 4.95], [-5.5, 4.75], [-9, 4.8]];
/** A sword stands to either side, its point up, neither quite straight: outlines and the blob of its pommel. */
const SWORDS = [[-13.5, 0.05, 1], [13.7, -0.035, 0.93]].map(([x, lean, k]) => {
  const at = (px: number, py: number): At => [x + px - lean * (py - 1), py];
  return {
    blade: [at(0.08, -4.3 * k), at(0.52, -3.2 * k), at(0.68, 0), at(0.6, 2.2), at(-0.62, 2.15), at(-0.7, -0.4), at(-0.5, -3.3 * k)],
    guard: [at(-1.75, 1.85), at(0, 2), at(1.8, 1.8), at(1.7, 2.7), at(0, 2.85), at(-1.8, 2.8)], grip: [at(-0.42, 2.5), at(0.42, 2.5), at(0.38, 4.3), at(-0.44, 4.3)], knob: at(0.03, 4.4),
  };
});
/** u from (x, y) to the edge of the figure, less than 0 on the chalk. */
export function toEdge(x: number, y: number): number {
  // (the hand that cut it: it wanders over a few steps, and shakes over one)
  const px = x + (noise(x / 2.7 + 3, y / 2.7) - 0.5) * 0.62 + (noise(x / 0.7 + 31, y / 0.7) - 0.5) * 0.2, py = y + (noise(x / 2.7 + 71, y / 2.7 + 9) - 0.5) * 0.6 + (noise(x / 0.7, y / 0.7 + 47) - 0.5) * 0.2;
  let d: number = SHEET.far * 1.5;
  const blob = (cx: number, cy: number, rx: number, ry: number): void => { const l = Math.hypot((px - cx) / rx, (py - cy) / ry); d = Math.min(d, (l - 1) * Math.min(rx, ry)); };
  if (Math.abs(x) < 12.4) { d = Math.min(toOutline(CROWN, px, py), toOutline(BAND, px, py)); for (const [cx, cy, rx, ry] of TIPS) blob(cx, cy - 0.2, rx, ry); }
  else { const s = SWORDS[x < 0 ? 0 : 1]; d = Math.min(toOutline(s.blade, px, py), toOutline(s.guard, px, py), toOutline(s.grip, px, py)); blob(s.knob[0], s.knob[1], 0.72, 0.56); }
  return d + (noise(x / 1.3 + 11, y / 1.3 + 5) - 0.5) * 0.16;
}

const across = Math.round((SHEET.w * 2) / SHEET.texel), down = Math.round((SHEET.foot - SHEET.top) / SHEET.texel);
let map: THREE.DataTexture | null = null;
/** That for every texel of the sheet; the same on every land. */
function edgeMap(): THREE.DataTexture {
  if (map) return map;
  const px = new Uint8Array(across * down * 4);
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) { const d = toEdge(-SHEET.w + (i + 0.5) * SHEET.texel, SHEET.top + (j + 0.5) * SHEET.texel); px.fill(Math.max(0, Math.min(255, Math.round(127.5 + (d / SHEET.far) * 127.5))), (j * across + i) * 4, (j * across + i) * 4 + 4); }
  map = new THREE.DataTexture(px, across, down); map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  return map;
}

const PARS = /* glsl */ `
uniform sampler2D cfEdge, grEarth; varying vec3 vCf; varying vec2 vCfUv;
vec2 grDx, grDy;
float lwH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 lwH2(vec2 p) { return vec2(lwH(p + 3.7), lwH(p + 19.3)); }
float lwN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(lwH(i), lwH(i + vec2(1, 0)), f.x), mix(lwH(i + vec2(0, 1)), lwH(i + 1.0), f.x), f.y); }
${LAND_TILES_GLSL}
float cfAt(vec2 uv) { return (texture2D(cfEdge, uv).r - 0.5) * ${(SHEET.far * 2).toFixed(2)}; }
float cfD; vec2 cfIn;
`;
/** The chalk is the road's own (land-look.ts landEarth), scraped cleaner: lighter by a little, and as grey as it where people walk over it. */
const PAINT = /* glsl */ `
  vec2 p = vCf.xz; grDx = dFdx(p); grDy = dFdy(p);
  float crumb = (lwN(p * 3.6) - 0.5) * 0.16 + (lwN(p * 9.0) - 0.5) * 0.09;
  cfD = cfAt(vCfUv) + crumb;
  vec2 e = vec2(0.16) / vec2(${(SHEET.w * 2).toFixed(1)}, ${(SHEET.foot - SHEET.top).toFixed(1)});
  cfIn = -vec2(cfAt(vCfUv + vec2(e.x, 0.0)) - cfAt(vCfUv - vec2(e.x, 0.0)), cfAt(vCfUv + vec2(0.0, e.y)) - cfAt(vCfUv - vec2(0.0, e.y))) / 0.32;
  float lip = mix(0.02, 0.30, smoothstep(0.28, 0.78, lwN(p * 1.15 + 9.0))), blades = (lwN(vec2(p.x * 13.0, p.y * 4.0)) - 0.5) * 0.16;
  float out1 = cfD - lip - blades;
  if (out1 > 0.05) discard;
  vec3 c = landT(2.0, p, 4.5); float g = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(vec3(g), c, 0.30) * 1.34;
  float worn = smoothstep(0.52, 0.74, lwN(p * 0.38 + 5.0) * 0.6 + lwN(p * 1.3 + 27.0) * 0.4);
  c *= mix(vec3(1.0), vec3(0.70, 0.69, 0.66), worn) * (0.90 + 0.16 * lwN(p * 6.0 + 3.0));
  vec4 s = stonesAt(3.0, p, 4.6); float up = s.a - mix(0.86, 0.34, smoothstep(0.35, 0.7, lwN(p * 0.7 + 61.0)) * 0.6 + 0.4 * smoothstep(-0.9, -0.1, cfD));
  c *= 1.0 - 0.25 * smoothstep(-0.14, 0.0, up); c = mix(c, s.rgb * vec3(1.24, 1.20, 1.13), smoothstep(-0.03, 0.05, up));
  vec2 q = p + 0.7 * vec2(lwN(p * 1.7), lwN(p * 1.7 + 30.0)); float crack = abs(lwN(q * 0.62 + 13.0) - 0.5);
  c *= 1.0 - 0.42 * (1.0 - smoothstep(0.004, 0.016, crack)) * smoothstep(0.58, 0.68, lwN(p * 0.55 + 83.0));
  // (the turf stands over it: earth washed in, and its shade)
  c *= mix(vec3(0.50, 0.46, 0.38), vec3(1.0), smoothstep(-0.02, 0.5, -cfD + 0.22 * (lwN(p * 2.1 + 44.0) - 0.5)));
  vec3 soil = mix(vec3(0.105, 0.080, 0.045), vec3(0.085, 0.105, 0.030), smoothstep(0.3, 1.0, cfD / max(lip, 0.02))) * (0.7 + 0.6 * lwN(p * 14.0));
  diffuseColor.rgb = mix(c, soil, smoothstep(-0.03, 0.03, cfD));
  diffuseColor.a = 1.0 - smoothstep(-0.03, 0.05, out1);
`;
/** The cut's side faces in, and the scraped chalk is a little uneven. */
const BENT = /* glsl */ `
  { float side = smoothstep(-0.26, -0.02, cfD) * (1.0 - smoothstep(0.10, 0.3, cfD)), a = lwN(vCf.xz * 2.6), b = lwN(vCf.xz * 2.6 + vec2(0.25, 0.0)), d2 = lwN(vCf.xz * 2.6 + vec2(0.0, 0.25));
    vec2 t = cfIn * side * 0.8 + vec2(a - b, a - d2) * 0.55;
    normal = normalize(normal + (viewMatrix * vec4(t.x, 0.0, t.y, 0.0)).xyz); }
`;

/** The whole figure with its middle at m, on the drawn ground. */
export function chalkFigure(m: { x: number; y: number }, ground: Ground): THREE.Group {
  const all = new THREE.Group(), S = SHEET, nx = Math.ceil((S.w * 2) / S.cell), ny = Math.ceil((S.foot - S.top) / S.cell), pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const g = ground(m.x - S.w + (i / nx) * S.w * 2, m.y + S.top + (j / ny) * (S.foot - S.top)); pos.push(g.x, g.y + S.off, g.z); uv.push(i / nx, j / ny);
    if (i < nx && j < ny) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); mat.userData.lies = true;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.cfEdge = { value: edgeMap() }; sh.uniforms.grEarth = GROUND_U.grEarth;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCf; varying vec2 vCfUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCf = position; vCfUv = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${PARS.replace('uniform float grLand;', '')}`).replace('#include <map_fragment>', `{ ${PAINT} }`).replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n${BENT}`);
  };
  mat.customProgramCacheKey = () => 'chalk-figure'; moodLit(mat);
  const sheet = new THREE.Mesh(geo, mat); sheet.receiveShadow = true; sheet.name = 'chalk-figure'; all.add(sheet);
  // grass leaning in over the edge in runs with gaps, and lumps that came loose
  const roots: number[] = [], fans: number[] = [], lumps: THREE.BufferGeometry[] = [];
  for (let y = S.top; y < S.foot; y += 0.27) for (let x = -S.w; x < S.w; x += 0.27) {
    const a = hash(x * 3.1 + y * 17.7), b = hash(x * 7.3 - y * 5.9), jx = x + (a - 0.5) * 0.27, jy = y + (b - 0.5) * 0.27, d = toEdge(jx, jy);
    if (d > 0.04 && d < 0.32 && noise(jx * 0.7 + 90, jy * 0.7) > 0.52 && a < 0.75) {
      const g = ground(m.x + jx, m.y + jy), w = 0.42 + 0.34 * b, sp = (a < 0.35 ? 0 : a < 0.6 ? 4 : 12) + Math.floor(hash(b * 91) * 4); roots.push(g.x, g.y, g.z); fans.push(w, w * (0.65 + 0.35 * a), b > 0.5 ? sp : -sp - 0.0001);
    } else if (d < 0.25 && d > -0.7 && hash(a * 57 + b) < 0.022) {
      const g = ground(m.x + jx, m.y + jy), r = 0.07 + 0.15 * b * b, s = new THREE.IcosahedronGeometry(r, 1), v = s.getAttribute('position');
      for (let i = 0; i < v.count; i++) { const k = 0.78 + 0.4 * hash(Math.round(v.getX(i) / r * 9) * 1.3 + Math.round(v.getY(i) / r * 9) * 2.7 + Math.round(v.getZ(i) / r * 9) * 5.1 + a * 40); v.setXYZ(i, v.getX(i) * k * 1.25, v.getY(i) * k * 0.75, v.getZ(i) * k); }
      s.computeVertexNormals(); lumps.push(s.rotateY(a * 6.28).translate(g.x, g.y + S.off + r * 0.35, g.z));
    }
  }
  if (lumps.length) { const stone = new THREE.MeshStandardMaterial({ color: '#d2ccbd', roughness: 1, flatShading: true }); moodLit(stone); const q = new THREE.Mesh(mergeGeometries(lumps)!, stone); q.castShadow = q.receiveShadow = true; all.add(q); }
  if (roots.length) all.add(tuftCards(roots, fans));
  cloudify(all);
  all.traverse((o) => { o.raycast = () => {}; });
  return all;
}
