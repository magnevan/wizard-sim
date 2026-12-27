/**
 * Water for the kit renderer (kit-render.ts): a floor of mat 'water' drawn as stylised, moving water, all in code
 * (no painted texture: a code-only, cartoony approach), with the shader-art-coding skill (.claude/skills/shader-art-coding): its
 * integer hashes, noise and water functions are bundled in kit-water-lib.glsl. Stylised, but built on the real thing:
 * - colour by depth: the bed (turquoise, or sand on a sandy shore) seen through Beer-Lambert water, red absorbed first,
 *   the deep water's own colour scattered in (no depth buffer here: the distance to the shore stands in for depth,
 *   from a small signed distance field per body of water, made from the floor's outline), with caustic lace on the
 *   shallows' bed;
 * - waves as a sum of finite-depth sines with analytic slopes: the long ones move the surface, all of them (the short
 *   ripples dropped as they shrink under a few pixels) give per-pixel normals, so the sun's glints and the sky's
 *   Fresnel sheen ride on them; calm at the shore;
 * - a Wind Waker-like pattern of bright cell lines (exact Voronoi borders, points wandering in time), shown in patches
 *   that come and go, through domain-warped coordinates, so it swirls and never reads as a sheet sliding by;
 * - shoreline foam as Roystan's toon water does it: noise against a cutoff that falls toward the shore, so the foam
 *   is solid at the edge and breaks into patches further out, plus soft rings rolling in toward a hard shore, and
 *   whitecap flecks where the long waves' curvature peaks;
 * - on a sandy shore the water laps up past its outline, see-through, the sand under it, a broken rim at its front;
 * - a stream (a long narrow body) flows along its length, its cells stretched and its waves carried along the flow.
 * The knobs are WATER_LOOK and WATER.
 */
import * as THREE from 'three';
import { GROUND_U } from './kit-ground';
import { MOOD_U } from './mood';
import { cullOnceDrawn } from './seen-once';
import { STORM_GLSL, STORM_U } from './storm';
import LIB from './kit-water-lib.glsl?raw';

export type Ring = number[][];
/** Distance to shore stored as 0..1 = -MAX_D..+MAX_D u (inside the water is positive). */
export const MAX_D = 4;

/**
 * A body of water's shore field over its box, every `cell` u: the signed distance (u) to the nearest shore. A shore is
 * an outline segment that isn't on the map's border (the sea running off the map edge has no foam there), `open` (an arch's mouth)
 * or a `lip` (a fall's: no foam, and unlike an arch's mouth the water stops there, the fall's curtain taking over).
 */
export function shoreField(rings: Ring[], box: { x0: number; y0: number; x1: number; y1: number }, cell: number, size: [number, number], open?: (ax: number, ay: number, bx: number, by: number) => boolean, lip?: (ax: number, ay: number, bx: number, by: number) => boolean) {
  const W = Math.max(2, Math.ceil((box.x1 - box.x0) / cell) + 1), H = Math.max(2, Math.ceil((box.y1 - box.y0) / cell) + 1);
  const on = (v: number, lim: number) => Math.abs(v - lim) < 1e-3;
  const segs: number[][] = [], all: number[][] = [], opens: number[][] = [], lips: number[][] = [];
  for (const r of rings) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    all.push([a[0], a[1], b[0], b[1]]);
    const border = (on(a[0], 0) && on(b[0], 0)) || (on(a[0], size[0]) && on(b[0], size[0])) || (on(a[1], 0) && on(b[1], 0)) || (on(a[1], size[1]) && on(b[1], size[1]));
    if (lip?.(a[0], a[1], b[0], b[1])) { lips.push([a[0], a[1], b[0], b[1]]); continue; }   // a fall's lip: no shore, and the water ends at it
    if (open?.(a[0], a[1], b[0], b[1])) opens.push([a[0], a[1], b[0], b[1]]);   // open: the water runs on (an arch's mouth)
    else if (!border) segs.push([a[0], a[1], b[0], b[1]]);
  }
  const dist = (px: number, py: number, list: number[][]) => {
    let d = MAX_D;
    for (const [ax, ay, bx, by] of list) {
      const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
      d = Math.min(d, Math.hypot(px - ax - t * dx, py - ay - t * dy));
    }
    return d;
  };
  // two channels: R the signed distance to the shore, G the cut at a fall's lip (0.5 on the lip's line, more past it), as a
  // signed distance too, so the texture's filtering puts the cut on the line; past a lip R stays as inside (no shore foam)
  const data = new Uint8Array(W * H * 2);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const px = box.x0 + i * cell, py = box.y0 + j * cell;
    let inside = false;
    for (const [ax, ay, bx, by] of all) if ((ay > py) !== (by > py) && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
    const d = dist(px, py, segs);
    let cut = 0;
    if (lips.length) {
      const dl = dist(px, py, lips);
      if (inside) cut = 0.5 - 0.5 * Math.min(1, dl);
      else if (dl < d) { cut = 0.5 + 0.5 * Math.min(1, dl); inside = true; }   // nearer the lip than any shore: past the lip
    }
    // just past an open edge it is still water (no gap where the stream meets the water under an arch)
    if (!inside && opens.length && dist(px, py, opens) < d) inside = true;
    const sd = inside ? d : -Math.min(d, MAX_D);
    data[(j * W + i) * 2] = Math.round((0.5 + 0.5 * Math.max(-1, Math.min(1, sd / MAX_D))) * 255);
    data[(j * W + i) * 2 + 1] = Math.round(cut * 255);
  }
  return { data, W, H };
}

/**
 * Brings the shore in to rock standing in the water (a ravine's foot and boulders, kit-ravine.ts): lines [ax, ay, bx, by]
 * and round stones [x, y, r]. Only the cells within MAX_D of each are touched, and only made nearer a shore.
 */
export function shoreAtRocks(f: { data: Uint8Array; W: number; H: number }, box: { x0: number; y0: number }, cell: number, rocks: readonly number[][]): void {
  for (const q of rocks) {
    const [ax, ay] = q, r = q.length === 3 ? q[2] : 0, bx = r ? ax : q[2], by = r ? ay : q[3], pad = MAX_D + r, dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    const i1 = Math.min(f.W - 1, Math.ceil((Math.max(ax, bx) + pad - box.x0) / cell)), j1 = Math.min(f.H - 1, Math.ceil((Math.max(ay, by) + pad - box.y0) / cell));
    for (let j = Math.max(0, Math.floor((Math.min(ay, by) - pad - box.y0) / cell)); j <= j1; j++) for (let i = Math.max(0, Math.floor((Math.min(ax, bx) - pad - box.x0) / cell)); i <= i1; i++) {
      const px = box.x0 + i * cell - ax, py = box.y0 + j * cell - ay, t = L ? Math.max(0, Math.min(1, (px * dx + py * dy) / L)) : 0;
      const d = Math.abs(Math.hypot(px - t * dx, py - t * dy) - r), v = Math.round((0.5 + 0.5 * Math.min(1, d / MAX_D)) * 255), o = (j * f.W + i) * 2;
      if (f.data[o] > v) f.data[o] = v;
    }
  }
}

/** A body of water's shore field as a texture, and its box: x0, y0, width, depth (u). */
export interface Shore { sdf: THREE.Texture; box: [number, number, number, number] }

/** Which way a body of water flows, and how fast (tiles of 8 u a second): a long narrow one (a stream) along its length, faster. */
export function flowOf(outer: Ring): [number, number] {
  let mx = 0, my = 0;
  for (const [x, y] of outer) { mx += x; my += y; }
  mx /= outer.length; my /= outer.length;
  let sxx = 0, syy = 0, sxy = 0;
  for (const [x, y] of outer) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
  const tr = sxx + syy, det = sxx * syy - sxy * sxy, l1 = tr / 2 + Math.sqrt(Math.max(0, (tr * tr) / 4 - det)), l2 = tr - l1;
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  if (l2 > 1e-9 && l1 / l2 > 9) return [Math.cos(ang) * 0.06, Math.sin(ang) * 0.06];   // elongated: a stream
  return [0.012, 0.007];                                                                // the sea: a slow drift
}

/** The water's colours (sRGB): the bed of the shallows, the deep water's own colour, the cell lines, the foam, a sandy bed, the sky it reflects. */
export const WATER = { shallow: 0x4fc3c0, deep: 0x13607e, lines: 0xa8ecef, foam: 0xf4fbf8, sand: 0xd8c08c, sky: 0xcfe8ff };
/** The colours a mood may change (mood.ts Mood.water), shared by every water surface. */
export type WaterColours = { shallow: number; deep: number; sky: number };
const WATER_U = { wShallow: { value: new THREE.Color(WATER.shallow) }, wDeep: { value: new THREE.Color(WATER.deep) }, wSky: { value: new THREE.Color(WATER.sky) } };
/** The same three as uniforms, for the rivers of open country (kit-river.ts). */
export const WATER_LIVE = WATER_U;
/** Set the water's mood colours (WATER's without any). */
export function setWaterColours(c: WaterColours = WATER): void {
  WATER_U.wShallow.value.setHex(c.shallow); WATER_U.wDeep.value.setHex(c.deep); WATER_U.wSky.value.setHex(c.sky);
}

/** u per metre (kit-render.ts's M; not imported, as kit-render imports this file). */
export const U_PER_M = 1 / 0.6;

/** How the water looks: stylised but rich (the shader-art-coding skill's water guide). */
export const WATER_LOOK = {
  extinction: [1.2, 0.44, 0.38] as const,   // Beer-Lambert per metre (red goes first): the shallows' hue shift
  slope: 1.3,                                // the shore's fall, metres of depth per metre out (the shore's distance stands in for depth)
  timeScale: 0.5,                            // the waves run at half real speed: calmer, more painterly
  normal: 2.6,                               // the wave normals exaggerated, so the sun's glints read from the game's camera
  crest: 0.35,                               // whitecap flecks on the swell's crests, out from the shore
  caustic: 0.32,                             // caustic lace on a sandy bed
  web: 0.6,                                 // the caustic web's brightness on a stone or turquoise bed (added to the albedo)
  webScale: 2.2,                             // the web's noise per u of cp (world u * 0.9): loops about a third of a u
  webDeep: 0.15,                             // how much of the web still reaches the eye over the deepest water
  lines: 0.5,                               // the bright cell lines' strength in their patches
  sheen: 0.5,                                // the sky's Fresnel sheen
  swash: 0.45,                               // u: how far the water laps up a sandy shore past its outline
};

/** The long waves' heights, metres: the ones that move the surface (NOISE's wWaves). */
const LONG = [0.045, 0.03, 0.012];
/** How far (u) the waves can lift or drop the surface from where the grid has it: a tile's bounds allow for it. */
export const SWELL = (LONG[0] + LONG[1] + LONG[2]) * U_PER_M;
/** A tile's side in grid cells: a few tiles fill the view, and the sea is a few dozen scene nodes. why: code/2026-12-22-water-in-tiles */
const TILE = 32;
/** The shader drops the water this far (u) outside its outline, or sooner (the lap over sand reaches out WATER_LOOK.swash). */
const PAST_SHORE = -0.6;

// the shader's own pieces, on top of the skill's library (kit-water-lib.glsl): the wave set, and Voronoi borders with wandering points
const NOISE = /* glsl */ `
  // the wave sum (metres): vec4(height, dh/dx, dh/dz, Laplacian); fine > 0.5 adds the short ripples (normals only)
  vec4 wWaves(vec2 xm, float t, vec2 wind, float foot, float fine) {
    mat2 r1 = mat2(0.877, 0.479, -0.479, 0.877), r2 = mat2(0.825, -0.565, 0.565, 0.825), r3 = mat2(0.454, 0.891, -0.891, 0.454);
    vec4 s = waterWaveD(xm, t, wind, 7.0, ${LONG[0]}, 3.0, foot);
    s += waterWaveD(xm, t, r1 * wind, 4.3, ${LONG[1]}, 3.0, foot);
    s += waterWaveD(xm, t, r2 * wind, 2.1, ${LONG[2]}, 3.0, foot);
    if (fine > 0.5) {
      s += waterWaveD(xm, t, r3 * wind, 1.2, 0.006, 3.0, foot);
      s += waterWaveD(xm, t, r2 * r2 * wind, 0.7, 0.003, 3.0, foot);
    }
    return s;
  }
  // exact distance to the borders of Voronoi cells whose points wander on little orbits (the skill's voronoiBorder, animated)
  float wCells(vec2 p, float t) {
    vec2 ip = floor(p), fp = fract(p), mg = vec2(0.0), mr = vec2(0.0);
    float md = 8.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j)), o = 0.5 + 0.42 * sin(t + TAU * hash22(ip + g));
      vec2 r = g + o - fp; float d = dot(r, r);
      if (d < md) { md = d; mr = r; mg = g; }
    }
    md = 8.0;
    for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
      vec2 g = mg + vec2(float(i), float(j)), o = 0.5 + 0.42 * sin(t + TAU * hash22(ip + g));
      vec2 r = g + o - fp;
      if (dot2(mr - r) > 1e-5) md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
    }
    return md;
  }`;

/** The skill's library and the water's wave set, for other shaders that must sit on the water (kit-fall.ts's wash). */
export const WATER_GLSL = `${LIB}
${NOISE}`;

/**
 * A water grid's triangles in tiles of TILE x TILE cells, each a geometry of its own over the grid's shared points, so
 * the view draws only the tiles it sees. Triangles wholly past the shore, which the shader would drop, are left out.
 * `far(k)`: the distance (u) to the shore at the grid's point k, as the vertex shader reads it.
 */
export function waterTiles(grid: THREE.PlaneGeometry, far: (k: number) => number): THREE.BufferGeometry[] {
  const { widthSegments: nx, heightSegments: ny } = grid.parameters, pos = grid.attributes.position, all = grid.index!;
  const wet = Uint8Array.from({ length: pos.count }, (_, k) => (far(k) > PAST_SHORE ? 1 : 0));
  const out: THREE.BufferGeometry[] = [], box = new THREE.Box3(), v = new THREE.Vector3();
  for (let j0 = 0; j0 < ny; j0 += TILE) for (let i0 = 0; i0 < nx; i0 += TILE) {
    const index: number[] = [];
    box.makeEmpty();
    for (let j = j0; j < Math.min(ny, j0 + TILE); j++) for (let i = i0; i < Math.min(nx, i0 + TILE); i++) for (let t = 0; t < 6; t += 3) {
      const at = (j * nx + i) * 6 + t, tri = [all.getX(at), all.getX(at + 1), all.getX(at + 2)];
      if (!tri.some((k) => wet[k])) continue;
      for (const k of tri) { index.push(k); box.expandByPoint(v.fromBufferAttribute(pos, k)); }
    }
    if (!index.length) continue;
    const g = new THREE.BufferGeometry();
    for (const n of Object.keys(grid.attributes)) g.setAttribute(n, grid.attributes[n]);
    g.setIndex(index);
    // set here, as three would measure the whole grid's points and leave out the waves. The box is what the view is tested
    // against (WaterTile); three sorts see-through things by their sphere's centre, so every tile has the whole grid's
    g.boundingBox = box.clone(); g.boundingBox.min.y -= SWELL; g.boundingBox.max.y += SWELL;
    const b = g.boundingBox, far0 = v.set(Math.max(-b.min.x, b.max.x), Math.max(-b.min.y, b.max.y), Math.max(-b.min.z, b.max.z)).length();
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), far0);
    out.push(g);
  }
  return out;
}

const tileBox = new THREE.Box3();
/** A tile of water: culled by its own box, as its sphere is the whole body's (waterTiles). */
class WaterTile extends THREE.Mesh {
  override intersectsFrustum(frustum: THREE.Frustum): boolean {
    return frustum.intersectsBox(tileBox.copy(this.geometry.boundingBox!).applyMatrix4(this.matrixWorld));
  }
}

/** A shore field read at a point (0..1 over its box) as the GPU does, linear filtered: the distance to the shore, u. */
export function shoreAt(f: { data: Uint8Array; W: number; H: number }, u: number, v: number): number {
  const x = u * f.W - 0.5, y = v * f.H - 0.5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
  const px = (p: number, q: number) => f.data[(Math.max(0, Math.min(f.H - 1, q)) * f.W + Math.max(0, Math.min(f.W - 1, p))) * 2] / 255;
  const s = (px(i, j) * (1 - a) + px(i + 1, j) * a) * (1 - b) + (px(i, j + 1) * (1 - a) + px(i + 1, j + 1) * a) * b;
  return (s - 0.5) * 2 * MAX_D;
}

/** A body of water: a grid over its box (for the swell), in tiles (waterTiles), cut to its outline in the shader. `toward`: the way it must flow (water above a fall runs to the lip), whatever its shape. */
export function waterMesh(rings: Ring[], y: number, size: [number, number], time: { value: number }, tile = 8, open?: (ax: number, ay: number, bx: number, by: number) => boolean, toward?: [number, number], lip?: (ax: number, ay: number, bx: number, by: number) => boolean, baked?: { data: Uint8Array; W: number; H: number }, rocks?: readonly number[][]): THREE.Group {
  const xs = rings.flat().map((p) => p[0]), ys = rings.flat().map((p) => p[1]);
  const box = { x0: Math.min(...xs) - 0.5, y0: Math.min(...ys) - 0.5, x1: Math.max(...xs) + 0.5, y1: Math.max(...ys) + 0.5 };
  const bw = box.x1 - box.x0, bh = box.y1 - box.y0;
  // the scene's bake (kit-bake.ts) when its grid is this one's, else computed here (the map editor's live compiles)
  const W = Math.max(2, Math.ceil(bw / 0.5) + 1), H = Math.max(2, Math.ceil(bh / 0.5) + 1);
  const f = baked && baked.W === W && baked.H === H ? baked : shoreField(rings, box, 0.5, size, open, lip);
  if (rocks) shoreAtRocks(f, box, 0.5, rocks);
  const sdf = new THREE.DataTexture(f.data, f.W, f.H, THREE.RGFormat, THREE.UnsignedByteType);
  sdf.magFilter = sdf.minFilter = THREE.LinearFilter; sdf.needsUpdate = true;
  const geo = new THREE.PlaneGeometry(bw, bh, Math.min(256, Math.ceil(bw)), Math.min(256, Math.ceil(bh))).rotateX(-Math.PI / 2);
  // transparent only where it laps up a sandy shore (alpha 1 elsewhere); the polygon offset lets that lap win over the sand it lies on
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  mat.name = 'water';
  mat.userData.shore = { sdf, box: [box.x0, box.y0, (f.W - 1) * 0.5, (f.H - 1) * 0.5] } satisfies Shore;   // for the stormy sea (view3d/storm-sea.ts)
  const tl = toward ? Math.hypot(toward[0], toward[1]) : 0;
  const [fx, fy] = toward && tl > 0 ? [(toward[0] / tl) * 0.06, (toward[1] / tl) * 0.06] : flowOf(rings[0]), speed = Math.hypot(fx, fy) * tile, stream = Math.hypot(fx, fy) > 0.03;
  const col = (c: number) => new THREE.Color(c);
  const L = WATER_LOOK, fl = (v: number) => v.toFixed(3);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      wSdf: { value: sdf }, wBox: { value: new THREE.Vector4(box.x0, box.y0, (f.W - 1) * 0.5, (f.H - 1) * 0.5) }, wTime: time,
      wDir: { value: new THREE.Vector2(fx, fy).normalize() }, wSpeed: { value: speed }, wStream: { value: stream ? 1 : 0 },
      ...WATER_U, ...STORM_U, wLine: { value: col(WATER.lines) }, wFoamC: { value: col(WATER.foam) },
      wSand: { value: col(WATER.sand) }, wExt: { value: new THREE.Vector3(...L.extinction) },
      // the ground's dirt map (kit-ground.ts): its B is the distance to a sandy shore
      grOn: GROUND_U.grOn, grDirt: GROUND_U.grDirt, grO: GROUND_U.grO, grS: GROUND_U.grS,
      mdSun: MOOD_U.mdSun,
    });
    const decl = `
uniform sampler2D wSdf, grDirt;
uniform vec4 wBox;
uniform float wTime, wSpeed, wStream, grOn;
uniform vec2 wDir, grO, grS;
uniform vec3 wShallow, wDeep, wLine, wFoamC, wSand, wSky, wExt;
uniform vec4 mdSun;
varying vec3 vWPos;
varying float vSd;
${LIB}
${NOISE}
${STORM_GLSL}
// the waves' frame: metres, drifting with a stream's flow; the wind along the flow, or off the sea
vec2 wXm(vec2 xz, float t) { return xz * ${fl(1 / U_PER_M)} - (wStream > 0.5 ? wDir * wSpeed * ${fl(1 / U_PER_M)} * t : vec2(0.0)); }
vec2 wWind() { return wStream > 0.5 ? wDir : vec2(0.82, 0.57); }`;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${decl}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 wp0 = (modelMatrix * vec4(transformed, 1.0)).xyz;
        float sd0 = (texture2D(wSdf, (wp0.xz - wBox.xy) / wBox.zw).r - 0.5) * 2.0;
        float wt0 = wTime * ${fl(L.timeScale)};
        // the long waves move the surface (metres to u), calm at the shore
        transformed.y += wWaves(wXm(wp0.xz, wt0), wt0, wWind(), 0.0001, 0.0).x * ${fl(U_PER_M)} * smoothstep(0.0, 0.4, sd0);
        vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vSd = sd0;`)
      // in the harbor's own sea its triangles (up to 3 u a side) shrink to nothing: a discard alone would still pay for the whole shader
      .replace('#include <project_vertex>', `#include <project_vertex>\n        if (harborSea(vWPos.xz, 3.0)) gl_Position = vec4(0.0);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${decl}`)
      .replace('#include <map_fragment>', `
        if (harborSea(vWPos.xz, 0.0)) discard;   // (view3d/storm-sea.ts draws it)
        float t = wTime, d = vSd * ${MAX_D.toFixed(1)}, wt = t * ${fl(L.timeScale)};   // d: u to the shore (negative: past it)
        // everything that takes screen derivatives comes first, before any discard
        vec2 xm = wXm(vWPos.xz, wt);
        float footM = max(length(fwidth(xm)), 0.0001);                    // a pixel's width in metres
        // the pattern's space: world u at about a 4 u cell; a stream's is turned to its flow and stretched along it
        vec2 p = vWPos.xz * 0.25;
        if (wStream > 0.5) p = vec2(dot(p, wDir) * 0.55, dot(p, vec2(-wDir.y, wDir.x)));
        p -= (wStream > 0.5 ? vec2(1.0, 0.0) : wDir) * wSpeed * 0.25 * t;
        // domain warp: bend the coordinates with drifting smooth noise, so the cells swirl instead of sliding
        vec2 w = vec2(fbm(p * 0.6 + vec2(0.0, t * 0.07), 3), fbm(p * 0.6 + vec2(5.2, -t * 0.06), 3));
        vec2 q = p + 0.7 * w;
        float qFoot = length(fwidth(q * 0.75));
        vec2 cp = vWPos.xz * 0.9 + vec2(t * 0.05, -t * 0.04);
        float cFoot = length(fwidth(cp));
        // the caustic web's space (below): bent by the cells' warp and a fine wobble, so its lines are never straight
        vec2 cq = (cp + 0.9 * w) * ${fl(L.webScale)};
        cq += 0.12 * vec2(sin(cq.y * 1.7 + t * 0.7), sin(cq.x * 1.5 - t * 0.6));
        float cqFoot = length(fwidth(cq));
        // over a sandy shore: clear shallows, a thinner lace of foam, and the water lapping up the sand
        float sandy = grOn > 0.5 ? 1.0 - smoothstep(0.5, 2.5, texture2D(grDirt, (vWPos.xz - grO) / grS).b * 4.0) : 0.0;
        float lapN = valueNoise(vWPos.xz * 0.35 + vec2(t * 0.05, 0.0)) * 0.7 + valueNoise(vWPos.xz * 1.3 - vec2(0.0, t * 0.08)) * 0.3;
        float front = -${fl(L.swash)} * (0.3 + 0.7 * (0.5 + 0.5 * sin(t * 0.8 + 9.0 * lapN)));   // u: the lapping edge, out past the outline
        if (d < mix(-0.24, front, sandy)) discard;
        if (texture2D(wSdf, (vWPos.xz - wBox.xy) / wBox.zw).g > 0.5) discard;   // past a fall's lip: the curtain takes over   // outside (a little grace: the field is coarse, and walls cover the overlap)

        // the surface: the wave set's slopes, the short ripples dropped as they get under a few pixels; calm at the shore
        float calm = smoothstep(0.0, 1.6, d);
        vec4 wv = wWaves(xm, wt, wWind(), footM, 1.0);
        vec3 wN = normalize(vec3(-wv.y * ${fl(L.normal)} * calm, 1.0, -wv.z * ${fl(L.normal)} * calm));
        float crestN = -wWaves(xm, wt, wWind(), footM, 0.0).w / 0.21;      // the long waves' Laplacian against its peak: crests near 1

        // colour by depth: the bed seen through Beer-Lambert water, the water's own colour scattered in as the light goes
        // a stream runs between steep banks (a gorge, a cut channel): it deepens three times as fast off its edge
        float depthM = 0.12 + max(d, 0.0) * ${fl(1 / U_PER_M)} * ${fl(L.slope)} * mix(1.0, 3.0, wStream * (1.0 - sandy));
        vec3 bed = mix(wShallow, wSand, sandy);
        float shallowBed = 1.0 - smoothstep(0.4, 3.0, d);
        bed += causticLace(cp, t * 0.8, cFoot) * ${fl(L.caustic)} * shallowBed * sandy;   // a sandy bed keeps the old lace
        vec3 T = beerTransmittance(wExt, 2.0 * depthM);                   // down to the bed and back up
        vec3 c = bed * T + wDeep * (1.0 - T);
        // caustics: the sun focused by the waves into a bright web of Voronoi borders on the bed (bent by the same warp as
        // the cells, so it wobbles), seen through the water above it: full over the shallows, a faint net over the deep;
        // lit like the rest of the albedo, so shade (walls, trees, bridges) puts it out. Unresolved far off: its mean.
        // thin bright curving lines, never darker than the bed: the zero lines of two drifting noise fields (ridged noise), so
        // the web is made of rounded, uneven loops, not straight-edged cells; each line glows where it runs hot and fades
        // where it runs cold, so the web is broken; in patches that drift
        vec2 cr = mat2(0.8, -0.6, 0.6, 0.8) * cq * 1.37;
        float r1 = 1.0 - abs(gradientNoise(cq + vec2(t * 0.21, -t * 0.13)));
        float r2 = 1.0 - abs(gradientNoise(cr - vec2(t * 0.17, t * 0.19)));
        float lw = 0.06 + 1.2 * cqFoot;                                   // a line's half width in noise units, a pixel or so at least
        float hot = valueNoise(cq * 0.35 + vec2(t * 0.11, -t * 0.07));
        float web = (smoothstep(1.0 - lw, 1.0, r1) + 0.8 * smoothstep(1.0 - lw * 0.8, 1.0, r2)) * (0.25 + 0.75 * smoothstep(0.3, 0.7, hot));
        float cpatch = 0.4 + 0.6 * smoothstep(0.25, 0.7, valueNoise(cp * 0.3 + vec2(t * 0.04, -t * 0.03)));
        web = mix(web, 0.1, smoothstep(0.25, 0.6, cqFoot)) * cpatch;
        // strongest in the shallows along the edges, fading with the distance out (depth): a faint net over the deep
        float reach = mix(${fl(L.webDeep)}, 1.0, 1.0 - smoothstep(0.3, 2.2, d * mix(1.0, 2.5, wStream * (1.0 - sandy))));
        c += vec3(1.0, 0.98, 0.84) * web * ${fl(L.web)} * (1.0 + 0.1 * mdSun.w) * reach * (1.0 - sandy);
        c *= 1.0 + 0.1 * fbm(p * 0.35 + t * 0.03, 3);                     // a broad, slow variation, so no two places match

        // the bright cell lines, in patches that come and go (sparse highlights, not a net over everything)
        float l1 = 1.0 - smoothstep(0.01, 0.03 + 0.7 * qFoot, wCells(q * 0.75, t * 0.5));
        float wPatch = smoothstep(0.0, 0.45, fbm(p * 0.45 + vec2(t * 0.04, -t * 0.03), 3));
        c = mix(c, wLine, l1 * ${fl(L.lines)} * (0.12 + 0.88 * wPatch) * (1.0 - 0.5 * sandy * shallowBed) * (1.0 - 0.6 * wStream));   // (a stream's run fast and broken: fainter, or seen from above they marble it)

        // shore foam: noise against a cutoff that falls toward the shore (solid at the edge, patches further out)
        float n = valueNoise(q * 3.2 + vec2(t * 0.35, -t * 0.25)) * 0.65 + valueNoise(q * 7.0 - t * 0.5) * 0.35;
        float nl = mix(n, n * 0.45 + valueNoise(q * 13.0 + vec2(t * 0.8, t * 0.5)) * 0.55, sandy);
        // a hard shore (wall, pier, rock): a thin band that breaks into patches from the edge, never a solid strip, with a
        // little darker water in contact with the stone (why: code/2026-12-18-hard-shore-foam)
        float cut = clamp(d / mix(0.7, 0.8, sandy), 0.0, 1.0) * mix(0.5, 0.85, sandy) + mix(0.42, 0.6, sandy);
        float foam = smoothstep(cut - 0.04, cut + 0.04, nl) * mix(0.8, 0.85, sandy) * step(0.0, d);
        c *= 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.2, d)) * (1.0 - sandy);
        // rings rolling in toward a hard shore, broken up by the same noise
        float ring = smoothstep(0.82, 0.92, 0.5 + 0.5 * sin(d * 3.4 + t * 1.7 + w.y * 1.5)) * (1.0 - smoothstep(0.4, 2.2, d)) * smoothstep(0.45, 0.62, n);
        foam = max(foam, ring * mix(0.6, 0.2, sandy));
        // whitecap flecks on the swell's crests, away from the shore
        float fleck = smoothstep(0.55, 0.7, valueNoise(q * 11.0 + vec2(t * 0.6, -t * 0.4)));   // broken into small flecks
        foam = max(foam, smoothstep(0.7, 0.95, crestN + 0.4 * (n - 0.5)) * fleck * ${fl(L.crest)} * smoothstep(1.2, 3.0, d));
        // the lapping edge over sand: a thin broken rim of foam at its front
        float rim = (1.0 - smoothstep(0.0, 0.14, d - front)) * step(0.35, nl) * sandy;
        foam = max(foam, rim * 0.9);
        c = mix(c, wFoamC, foam);
        diffuseColor.rgb = c;
        // the lap is see-through, the sand under it showing; the water is opaque from the outline in
        float lap = smoothstep(front, 0.0, d);
        diffuseColor.a = mix(1.0, max(0.35 + 0.65 * lap, rim * 0.9), sandy * (1.0 - step(0.0, d)));
        // the sky's Fresnel sheen off the wave slopes (foam doesn't reflect)
        vec3 wV = normalize(cameraPosition - vWPos);
        vec3 wSheen = wSky * clamp(fresnelDielectric(dot(wN, wV), 1.0, 1.333) * 2.0, 0.0, 1.0) * ${fl(L.sheen)} * (1.0 - foam);
        // a mood's low sun glittering on the water (mood.ts glitter): wave facets tipped toward the sun flash in small
        // broken sparks, more of them on the sun's side of the view, so a path of glitter runs off toward it
        if (mdSun.w > 0.0) {
          vec2 sH = normalize(mdSun.xz + vec2(1e-4));
          float tip = smoothstep(0.08, 0.4, dot(wN.xz, sH));
          float band = 0.3 + 0.7 * smoothstep(0.35, 0.7, valueNoise(vec2(dot(vWPos.xz, sH) * 0.07, dot(vWPos.xz, vec2(-sH.y, sH.x)) * 0.3) + t * 0.04));
          float spark = band * smoothstep(0.6, 0.76, valueNoise(vWPos.xz * 4.5 + vec2(t * 0.9, -t * 0.7)) * 0.55 + valueNoise(vWPos.xz * 11.0 - t * 1.4) * 0.45);
          float side = smoothstep(-24.0, 30.0, dot(vWPos.xz - cameraPosition.xz, sH));
          wSheen += vec3(1.0, 0.86, 0.64) * mdSun.w * tip * (0.12 + 1.6 * spark) * (0.25 + 0.75 * side) * (1.0 - foam) * calm;
        }
        float wRough = mix(0.16, 0.42, clamp(footM * 6.0, 0.0, 1.0)) + 0.4 * foam;   // unresolved ripples roughen it`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n        roughnessFactor = wRough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n        normal = normalize(mat3(viewMatrix) * wN);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n        totalEmissiveRadiance += wSheen * diffuseColor.a;');
  };
  mat.customProgramCacheKey = () => 'water-toon-9';
  const pos = geo.attributes.position, sw = (f.W - 1) * 0.5, sh = (f.H - 1) * 0.5;
  const tiles = waterTiles(geo, (k) => shoreAt(f, (pos.getX(k) + bw / 2) / sw, (pos.getZ(k) + bh / 2) / sh));
  const body = new THREE.Group();
  body.position.set(box.x0 + bw / 2, y, box.y0 + bh / 2);
  for (const g of tiles) { const m = new WaterTile(g, mat); m.receiveShadow = true; cullOnceDrawn(m); body.add(m); }
  return body;
}
