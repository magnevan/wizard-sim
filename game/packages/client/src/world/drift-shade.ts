/**
 * The drift shade: the cast shadows of trees out of view (clDrift), worked out once for a scene and mood into rows below
 * the contact map (lamp-bake.ts bakeContact), because working it out on every lit pixel is dear and it never moves. The
 * two share one picture as the laid stones' shader has no texture unit left. why: code/2026-12-19-bake-drift-shade
 */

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
