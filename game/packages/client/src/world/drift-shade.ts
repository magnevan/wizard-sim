/**
 * The drift shade: the cast shadows of trees out of view (clDrift), worked out once for a scene and mood into rows below
 * the contact map (lamp-bake.ts bakeContact), because working it out on every lit pixel is dear and it never moves. The
 * two, and the noise's table below, share one picture as the laid stones' shader has no texture unit left. why: code/2026-12-19-bake-drift-shade
 */
import * as THREE from 'three';

/**
 * GLSL: the value noise (clH, clN) the clouds, leaf clusters and drift shade are made of. The hash is whole-number
 * arithmetic on q in tenths, so every graphics card draws the same pattern: sin() of a large number differs from card
 * to card. why: code/2026-12-23-one-leaf-pattern-everywhere
 */
export const NOISE_GLSL = `
float clH(vec2 q) {
  uvec2 v = uvec2(ivec2(floor(q * 10.0 + 0.5))) * uvec2(1597334677u, 3812015801u);
  uint h = (v.x ^ v.y) * 1597334677u; h = (h ^ (h >> 16)) * 2246822519u;
  return float((h ^ (h >> 13)) >> 8) / 16777216.0;
}
// (clH at the four whole-number corners at once: they share their first products. why: code/2026-12-31-cheaper-meadow-pixels)
float clN(vec2 x) {
  vec2 i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f);
  uvec2 v = uvec2(ivec2(i)) * uvec2(3088444882u, 3760419642u);   // clH's factors times ten
  uvec4 h = (uvec4(v.x, v.x + 3088444882u, v.x, v.x + 3088444882u) ^ uvec4(v.yy, v.yy + 3760419642u)) * 1597334677u;
  h = (h ^ (h >> 16)) * 2246822519u;
  vec4 c = vec4((h ^ (h >> 13)) >> 8) / 16777216.0;
  vec2 m = mix(c.xz, c.yw, f.x);
  return mix(m.x, m.y, f.y);
}
`;

/** Cells along a side of the leaf clusters' and clouds' noise table (a power of two): their noise repeats after so many. */
export const NOISE_CELLS = 256;
const M = NOISE_CELLS - 1;
/** GLSL: a texel of the table, clH at the four corners of a cell. */
export const TABLE_TEXEL = `
vec4 clCorners(ivec2 c) {
  ivec2 a = c & ${M}, b = (c + 1) & ${M};
  uvec4 h = (uvec4(a.x, b.x, a.x, b.x) * 3088444882u ^ uvec4(a.yy, b.yy) * 3760419642u) * 1597334677u;
  h = (h ^ (h >> 16)) * 2246822519u;
  return vec4((h ^ (h >> 13)) >> 8) / 16777216.0;
}
`;
/**
 * GLSL (after TABLE_TEXEL and the contact map's uniforms): clNt, which is clN over the same corners out of the
 * table that lies in the last rows of the contact map's picture, so it takes no sampler: one read in place of four hashes.
 * See-through water (CL_CLEAR) has no sampler to give, so it works the same corners out. why: code/2027-01-01-leaf-shade-reads-its-noise
 */
export const TABLE_NOISE_GLSL = `
float clNt(vec2 x) {
  vec2 i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f);
  #ifdef CL_CLEAR
  vec4 c = clCorners(ivec2(i));
  #else
  vec4 c = texelFetch(clHt, (ivec2(i) & ${M}) + ivec2(0, int(clHtK.w)), 0);
  #endif
  vec2 m = mix(c.xz, c.yw, f.x);
  return mix(m.x, m.y, f.y);
}
`;
/** clH at a whole-number corner, as the shader works it out. */
function corner(x: number, y: number): number {
  const v = Math.imul(Math.imul(x, 10), 1597334677) ^ Math.imul(Math.imul(y, 10), 3812015801);
  let h = Math.imul(v, 1597334677) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 2246822519) >>> 0;
  return ((h ^ (h >>> 13)) >>> 8) / 16777216;
}
let alone: THREE.DataTexture | null = null;
/** The table by itself, for a scene that has no contact map. */
export function noiseTable(): THREE.DataTexture {
  if (alone) return alone;
  const h = new Uint8Array(NOISE_CELLS * NOISE_CELLS), px = new Uint8Array(h.length * 4);
  for (let y = 0; y < NOISE_CELLS; y++) for (let x = 0; x < NOISE_CELLS; x++) h[y * NOISE_CELLS + x] = Math.round(corner(x, y) * 255);
  for (let y = 0; y < NOISE_CELLS; y++) for (let x = 0; x < NOISE_CELLS; x++) {
    const a = y * NOISE_CELLS, b = ((y + 1) & M) * NOISE_CELLS, e = (x + 1) & M;
    px.set([h[a + x], h[a + e], h[b + x], h[b + e]], (a + x) * 4);
  }
  alone = new THREE.DataTexture(px, NOISE_CELLS, NOISE_CELLS); alone.needsUpdate = true;
  return alone;
}

/** GLSL (after NOISE_GLSL): clDrift. */
export const DRIFT_GLSL = `
// trees out of view: their cast shadows, broad soft masses raked along the sun (a = the way to the sun on the ground):
// up to two in each 38 u cell, about 30% missing, each 40 to 60 u long and 10 to 16 u wide, so one crosses half the frame
// and neighbours overlap into raked bands with sunlit gaps between (about half of open lawn). Each is blurred over
// the outer 60% of its width and its edge broken only by crown-sized bites raked along the sun; the leafiness inside comes
// from leafShade's clusters and sun flecks, not from the outline (why: code/2026-12-17-raking-drift-shade)
float clDrift(vec2 q, float sz, vec2 a) {
  float C = 38.0 * sz, t = 0.0; vec2 b = vec2(-a.y, a.x), i = floor(q / C);
  vec2 qr = vec2(dot(q, a) / 3.0, dot(q, b));   // (the edge's bites drawn out along the sun too, so they rake, not curl)
  float crown = (clN(qr / (5.0 * sz) + 3.1) - 0.5) * 0.5 + (clN(qr / (10.0 * sz) + 7.7) - 0.5) * 0.3;
  // how far across the sun the widest mass can reach this point, and a cell's half-size across it: cells and masses
  // that can't reach add nothing, so they are passed over before their hashes (why: code/2026-12-18-cheaper-ground)
  float reach = 13.0 * sz * (1.0 - crown), hb = 0.5 * C * (abs(b.x) + abs(b.y));
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
   vec2 g = i + vec2(float(x), float(y));
   if (abs(dot(q - (g + 0.5) * C, b)) > reach + hb) continue;
   for (int k = 0; k < 2; k++) {
    float fk = float(k);
    if (clH(g + fk * 5.7 + 2.0) > 0.7) continue;
    vec2 ctr = (g + vec2(clH(g + fk * 7.1), clH(g + fk * 3.3 + 11.0))) * C, e = q - ctr;
    if (abs(dot(e, b)) > reach || dot(e, e) > C * C) continue;
    float L = (30.0 + 12.0 * clH(g + fk * 1.9 + 4.0)) * sz, W = (9.0 + 4.0 * clH(g + fk * 2.3 + 8.0)) * sz;   // (half-lengths 30 to 42 u, 10 to 16 u wide where it reads)
    float r = length(vec2(dot(e, a) / L, dot(e, b) / W)) + crown;
    // (tapered out by C from its middle: only the 3x3 cells round this one are visited, so a longer tip would be cut off
    // in a straight line where the next cell's masses stop being looked at)
    t = max(t, (1.0 - smoothstep(0.4, 1.0, r)) * (1.0 - smoothstep(0.7 * C, C, length(e))));
   }
  }
  return t;
}
`;

/** u the drift's rows reach past the map's box on every side: it is looked up where the sun's ray meets y = 0, off to the side of high or low ground. */
export const DRIFT_MARGIN = 64;
