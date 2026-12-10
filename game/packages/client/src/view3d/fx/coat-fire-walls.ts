/**
 * The Fire coat's element walls (coat-fire.ts modes 4 to 6): the pane given over to a fire material in Shield's shape.
 * GLSL spliced into the coat's glass layer, so uTime, vnoise, fbm, h21 are in scope. Each returns premultiplied colour.
 *
 *   - cfWires (4, heating element): a few thick coils with air between them; hot slugs race along them with cooling
 *     tails, the coils waver as if seen through rising air.
 *   - cfLava (5, lava lamp): the pane is light (orange foot to red crest); darker, cooler tongues rise fast through it and
 *     pinch off into blobs, with hot rims.
 *   - cfUpdraft (6, ember updraft): no backing; a ragged molten bed at the foot and thin streaking embers racing up, dense
 *     low and thinning out, in gusts; the particles (coat-fire.ts EMBER_MOTION) carry them on off the crest.
 *
 * The colours here are display colours: coat-fire.ts raises them to 3d.coat.fire.gamma (2.2) before they're drawn, since
 * the same numbers as linear light come out pale peach on screen (green 0.3 shows as 149/255).
 */
export const WALLS_GLSL = /* glsl */ `
// a coil's colour by heat: black-red, deep red, orange, a bloom-hot orange core only in a pulse
vec3 cfCoil(float h) {
  vec3 c = mix(vec3(0.16, 0.02, 0.01), vec3(0.85, 0.1, 0.02), smoothstep(0.1, 0.45, h));
  c = mix(c, vec3(1.15, 0.24, 0.03), smoothstep(0.55, 0.95, h));
  return mix(c, vec3(1.6, 0.48, 0.06), smoothstep(1.0, 1.5, h));
}
// one hot slug's heat along a coil at x (u), running at v u/s every period P: a sharp head, a cooling tail behind it
float cfSlug(float x, float t, float v, float P, float ph) {
  float q = fract((x - t * v) / P + ph);   // the head at q = 1, the tail behind it
  float tail = smoothstep(0.72, 0.975, q);
  return tail * tail * (1.0 - smoothstep(0.975, 1.0, q));
}
vec4 cfWires(float u, float y, float H, float dC, float dEdge, float g, float hold, float flare, float s) {
  float t = uTime;
  if (dC > 0.4) return vec4(0.0);
  float vy = clamp(y / max(H, 0.5), 0.0, 1.0);
  float cool = 1.0 - hold;
  // the air between them: a faint dark warm haze rising fast, thicker low (it darkens the stone, never glows)
  float hn = vnoise(vec2(u * 5.0 + s, y * 1.3 - t * 5.5));
  float haze = (0.05 + 0.07 * smoothstep(0.45, 0.9, hn)) * (1.0 - 0.6 * vy) * (1.0 - smoothstep(-0.1, 0.2, dC));
  // the heated air the coils hold: a dark red body, with ripples of heat racing up it (the distortion, drawn)
  float rip = smoothstep(0.55, 0.85, fbm(vec2(u * 1.1 + s, y * 2.2 - t * 6.5 + (vnoise(vec2(u * 2.0, t * 2.0)) - 0.5) * 1.5)));
  // heat shimmer: the coils seen through rising air, more so higher up and round a pulse
  float amp = 0.07 + 0.1 * vy;
  float wy = (fbm(vec2(u * 1.6 + s, y * 0.9 - t * 3.2)) - 0.5) * 2.0 * amp + sin(u * 2.4 - t * 8.0 + s) * 0.012;
  float wx = (vnoise(vec2(u * 1.3 + 4.0, y * 1.5 - t * 4.0)) - 0.5) * 0.07;
  float yy = y + wy, uu = u + wx;
  // horizontal coils from the foot to under the crest, sagging a little between the ends; the crest coil heavier
  float NB = 6.0, sp = H / NB;
  float sag = 0.06 * sin(3.14159 * fract(u / 2.6 + s));
  float bi = clamp(floor((yy + sag) / sp + 0.5), 0.0, NB - 1.0);
  float dH = abs(yy + sag - bi * sp);
  float dCr = abs(dC + 0.07 + wy * 0.5);
  float hwH = bi < 0.5 ? 0.1 : 0.07, hwC = 0.11;
  // each coil's slugs: two per period, alternate coils running opposite ways, the crest coil fastest
  float dir = mod(bi, 2.0) < 0.5 ? 1.0 : -1.0;
  float vel = (5.0 + 2.0 * h21(vec2(bi, s + 3.0))) * (0.55 + 0.45 * hold);
  float slH = max(cfSlug(uu * dir, t, vel, 3.4, h21(vec2(bi, s))), cfSlug(uu * dir, t, vel * 1.15, 3.4, h21(vec2(bi, s + 1.0)) + 0.5));
  float slC = max(cfSlug(-uu, t, 7.0 * (0.55 + 0.45 * hold), 3.0, h21(vec2(s, 7.0))), cfSlug(-uu, t, 7.5, 3.0, h21(vec2(s, 8.0)) + 0.45));
  // sparse verticals, thinner, carrying heat up them fast
  float vsp = 1.0, vc = floor(uu / vsp + 0.5), dV = abs(uu - vc * vsp);
  float slV = cfSlug(yy, t, 6.0 + 2.0 * h21(vec2(vc, s + 5.0)), 2.6, h21(vec2(vc, s + 6.0)));
  float hwV = 0.04;
  float dP = dEdge, hwP = 0.1;   // a post at each end of the chain
  // heat waves sweeping along the whole wall: a broad band where field and coils flare together
  float wq2 = fract((u + (vnoise(vec2(y * 0.8, t)) - 0.5) * 0.6 - t * 4.2 * (0.6 + 0.4 * hold)) / 4.5 + s * 0.37);
  float wave = smoothstep(0.55, 0.92, wq2) * (1.0 - smoothstep(0.92, 1.0, wq2));
  // flicker on every coil, fast
  float fk = 0.12 * (vnoise(vec2(u * 3.0 + bi * 7.0, t * 12.0)) - 0.5);
  float base = (0.52 + 0.08 * g) * (1.0 - 0.5 * cool) + fk;
  float hH = (bi < 0.5 ? 0.75 + 0.2 * vnoise(vec2(u * 2.5, t * 6.0)) : base + 1.2 * slH) + flare * 1.3 + wave * 0.45;
  float hC = base + 0.08 + 1.2 * slC + flare * 1.3 + wave * 0.45;
  float hV = base * 0.8 + 0.9 * slV + flare + wave * 0.45;
  float hP = base + 0.15 + flare;
  // as it gutters the coils break into dashes, the upper ones first
  float gate = vnoise(vec2(u * 1.8 + bi * 3.1 + s, 0.5)) + 0.25 * (1.0 - vy) - cool * 1.25 + 0.1;
  float live = smoothstep(-0.04, 0.04, gate);
  // the nearest member: its distance over its half-width (it swells in a pulse), its heat
  float wH = hwH * (1.0 + 0.6 * clamp(slH + flare, 0.0, 1.0)), wC = hwC * (1.0 + 0.5 * clamp(slC + flare, 0.0, 1.0)), wV = hwV * (1.0 + 0.8 * slV);
  float qH = dH / wH, qC = dCr / wC, qV = dV / wV, qP = dP / hwP;
  float q = qH, h = hH, lv = live;
  if (qC < q) { q = qC; h = hC; lv = 1.0; }
  float vOn = step(0.5, h21(vec2(vc, s + 12.0)));   // only some verticals: the coils aren't a ruled grid
  if (qV < q && dC < -0.1 && vOn > 0.5) { q = qV; h = hV; lv = live; }
  if (qP < q) { q = qP; h = hP; lv = 1.0; }
  if (dC > -0.02 && q == qH) q = 9.0;   // nothing but the crest coil above it
  float fw = max(fwidth(q), 1e-3);
  float m = 1.0 - smoothstep(1.0 - fw, 1.0 + fw, q);
  m *= lv;
  // across a coil: a dark rim (it reads on the pale stone) round a hot core; a pulse burns the rim away
  float rimK = smoothstep(0.45, 0.95, q) * (1.0 - smoothstep(0.55, 1.0, h));
  vec3 c = mix(cfCoil(h * (1.0 - 0.35 * smoothstep(0.2, 1.0, q))), vec3(0.3, 0.03, 0.01), rimK * 0.35);
  vec4 o = vec4(c * m * 0.95, m * 0.95);
  // the heat the coils give off into the air between them: a glow round each, wide and bright where a slug passes, so
  // the cells glow red-orange with darker middles and a pulse is a patch of light running along the wall
  float gH = exp(-max(0.0, dH - wH) / (0.22 + 0.35 * slH)) * (0.35 + 1.1 * slH) * live;
  float gC = exp(-max(0.0, dCr - wC) / (0.22 + 0.3 * slC)) * (0.35 + 1.1 * slC) * step(dC, 0.05);
  float gV = exp(-max(0.0, dV - wV) / (0.18 + 0.3 * slV)) * (0.25 + 1.0 * slV) * live * step(dC, -0.1) * vOn;
  float gF = exp(-y / 0.4);
  float gl = min(1.6, gH + gC + gV + gF + flare + wave * 0.9) * (0.5 + 0.5 * hold) * (0.8 + 0.4 * rip);
  float ga = min(0.85, 0.42 + 0.45 * gl) * (1.0 - smoothstep(-0.12, 0.05, dC)) * smoothstep(0.0, 0.08, dEdge);
  vec3 gc = mix(vec3(0.78, 0.16, 0.04), vec3(0.98, 0.36, 0.06), smoothstep(0.3, 1.0, gl));
  gc = mix(gc, vec3(1.05, 0.55, 0.12), smoothstep(1.0, 1.6, gl));
  o += vec4(gc * ga, ga) * (1.0 - o.a);
  o += vec4(vec3(0.3, 0.06, 0.02) * haze, haze) * (1.0 - o.a);
  // over the crest only a short shimmer of heat
  if (dC > 0.0) o *= 1.0 - smoothstep(0.1, 0.4, dC);
  return o;
}
// lava: a pane of light, a vertical ramp from a hot orange foot to a deep red crest, with soft cooler tongues rising fast
// through it (a smooth warped field, so they merge and split), hot rims at their edges, a fast grain churning in the light,
// and the lamp's blobs: hot metaballs rising in lanes, each with a dark skin and its hot side on top. Its top edge licks.
vec4 cfLava(float u, float y, float H, float dC, float dEdge, float g, float hold, float flare, float s) {
  float t = uTime;
  float vy = clamp(y / max(H, 0.5), 0.0, 1.0);
  float spd = 0.6 + 0.4 * hold;
  // the cool tongues: a smooth field (two octaves, warped), so they're rounded and soft, never a coastline
  vec2 p = vec2(u * 0.8, y * 0.5 - t * 3.2 * spd);
  vec2 wq = vec2(vnoise(p * 0.7 + s), vnoise(p * 0.7 + 5.0 + s));
  p += (wq - 0.5) * 1.3 + vec2(sin(t * 2.6 + y * 1.3 + s) * 0.15, 0.0);
  float F = 0.65 * vnoise(p) + 0.35 * vnoise(p * 2.1 + 3.0);
  float th = 0.5 - 0.06 * vy - 0.14 * (1.0 - hold) + 0.12 * flare;
  float dark = smoothstep(th - 0.03, th + 0.03, F);
  float deep = smoothstep(th, th + 0.18, F);
  float rim = (1.0 - dark) * (1.0 - smoothstep(0.0, 0.07, th - F));
  // the lamp's blobs: hot metaballs rising in lanes, stretching as they climb, merging where they meet
  float B = 0.0, Bh = 0.0, lane = 0.9, span = H + 1.6, c0 = floor(u / lane);
  for (int k = -1; k <= 1; k++) {
    float cid = c0 + float(k);
    for (int j = 0; j < 2; j++) {
      vec2 kk = vec2(cid, s + float(j) * 13.1);
      float v = (3.5 + 2.0 * h21(kk + 1.0)) * spd;
      float by = -0.8 + span * fract(t * v / span + h21(kk + 2.0));
      float bx = (cid + 0.5 + (h21(kk + 3.0) - 0.5) * 0.7) * lane + sin(t * 2.1 + h21(kk + 4.0) * 6.28 + by) * 0.2;
      float r = (0.2 + 0.16 * h21(kk + 5.0)) * (0.85 + 0.3 * g);
      vec2 d = vec2(u - bx, (y - by) / (1.3 + 0.5 * clamp(by / H, 0.0, 1.0)));
      B += r * r / (dot(d, d) + 0.02);
      vec2 dh = d - vec2(0.0, r * 0.35);   // the hot side of a blob is its top: it's lit from inside, rising
      Bh += r * r / (dot(dh, dh) + 0.02);
    }
  }
  float blob = smoothstep(0.8, 0.95, B), bcore = smoothstep(2.0, 3.4, Bh) * blob, bglow = 0.0;
  float bring = smoothstep(0.45, 0.7, B) * (1.0 - blob);   // a dark skin round each blob: the dark under the bright
  // the light: a vertical ramp, hottest at the foot
  vec3 c = mix(vec3(1.0, 0.4, 0.06), vec3(0.9, 0.2, 0.04), smoothstep(0.1, 0.55, vy));
  c = mix(c, vec3(0.7, 0.08, 0.03), smoothstep(0.55, 1.0, vy));
  c = mix(c, vec3(1.05, 0.58, 0.16), exp(-y / 0.22) * (0.6 + 0.4 * hold));
  // a fast flowing grain in the molten light, so it churns rather than sits
  float grain = fbm(vec2(u * 3.2 + (wq.x - 0.5) * 1.2, y * 2.6 - t * 9.0));
  c *= 0.7 + 0.55 * grain;
  // the cool tongues darken toward their middles (the depth), a bright rim where they meet the light
  vec3 tc = mix(vec3(0.7, 0.12, 0.04), vec3(0.42, 0.04, 0.02), deep);
  c = mix(c, tc, dark * 0.9);
  c = mix(c, vec3(1.1, 0.5, 0.1), rim * 0.75);
  // the blobs over it all, glowing through the tongues
  c = mix(c, vec3(0.38, 0.03, 0.015), bring * 0.85);
  vec3 bb = mix(vec3(0.85, 0.2, 0.04), vec3(1.0, 0.42, 0.07), smoothstep(0.9, 1.6, Bh));
  c = mix(c, mix(bb * (0.85 + 0.3 * grain), vec3(1.1, 0.66, 0.2), bcore), blob);
  c += vec3(0.9, 0.4, 0.08) * flare * (1.0 - dark * 0.5);
  float a = mix(0.97, 0.88, smoothstep(0.1, 0.95, vy));
  // the top edge: the light licks a little over the crest, the tongues cut it back, a blob pushes it up
  float edge = 0.1 - dark * 0.3 + (0.5 - F) * 0.35 + blob * 0.2;
  a *= 1.0 - smoothstep(edge - 0.04, edge + 0.04, dC);
  a *= smoothstep(0.0, 0.1, dEdge);
  return vec4(c * a, a);
}
// one layer of streaking embers: columns along u (sc per u), cells rising at the column's speed; each ember a thin
// vertical capsule, hot at its head, with a dark halo so it reads on the pale stone
vec4 cfStreaks(float u, float y, float H, float dC, float dEdge, float g, float gut, float flare, float s, float gust,
    float sc, float rows, float len, float hw, float dens0) {
  float t = uTime;
  float cu = u * sc, col = floor(cu);
  float spd = (3.0 + 3.0 * h21(vec2(col, s + 1.0))) * (1.0 + 0.8 * gust) * (0.7 + 0.3 * gut);
  float cy = (y - t * spd) * rows + h21(vec2(col, s + 2.0)) * 17.0, row = floor(cy);
  vec2 kk = vec2(col, row + s * 13.0);
  float vy = clamp(y / max(H, 0.5), 0.0, 1.0);
  float dens = dens0 * (0.25 + 0.75 * gut) * ((pow(1.0 - vy, 2.0) * 0.8 + 0.22) * (0.75 + 0.9 * gust) + exp(-abs(dC + 0.35) / 0.25) * 0.45) + exp(-dEdge / 0.3) * 0.5 + flare * 0.7;
  float on = step(h21(kk + 9.0), dens) * (1.0 - smoothstep(-0.25, 0.05, dC));
  if (on <= 0.0) return vec4(0.0);
  float px = 0.25 + 0.5 * h21(kk + 3.0), py = 0.3 + 0.4 * h21(kk + 4.0);
  float dx = (fract(cu) - px) / sc + sin(t * 9.0 + kk.y * 3.0) * 0.008;
  float dy = (fract(cy) - py) / rows;
  float L = len * (0.6 + 0.6 * h21(kk + 5.0)) * (1.0 + 0.5 * gust);
  float along = clamp(dy / L + 0.5, 0.0, 1.0);   // 0 tail, 1 head
  float d = length(vec2(dx, max(0.0, abs(dy) - L * 0.5)));
  float w = hw * (0.5 + 0.5 * along);
  // (fwidth jumps where fract() wraps at a cell's edge: clamped, or every column edge draws a line down the wall)
  float fw = clamp(fwidth(d), 1e-4, w * 0.5);
  float m = 1.0 - smoothstep(w - fw, w + fw, d);
  float halo = exp(-max(0.0, d - w) / (w * 1.6)) * 0.55 * (1.0 - m);
  float fk = 0.75 + 0.25 * sin(t * 31.0 + kk.x * 5.0 + kk.y);
  vec3 head = mix(vec3(1.1, 0.68, 0.2), vec3(1.0, 0.36, 0.06), smoothstep(0.4, 1.0, vy));
  vec3 tail = mix(vec3(0.95, 0.32, 0.04), vec3(0.75, 0.14, 0.02), vy);
  vec3 c = mix(tail, head, along) * fk;
  return vec4(c * m, m) + vec4(vec3(0.95, 0.25, 0.04) * halo, halo * 0.6);
}
vec4 cfUpdraft(float u, float y, float H, float dC, float dEdge, float g, float gut, float flare, float s) {
  float t = uTime;
  float vy = clamp(y / max(H, 0.5), 0.0, 1.0);
  // gusts: a band of more and faster embers sweeping along the wall every so often
  float gust = smoothstep(0.35, 0.85, vnoise(vec2(u * 0.7 - t * 3.0, t * 0.8 + s)));
  vec4 acc = vec4(0.0);
  vec4 e1 = cfStreaks(u, y, H, dC, dEdge, g, gut, flare, s, gust, 4.5, 1.1, 0.12, 0.05, 0.6 + 0.3 * g);
  vec4 e0 = cfStreaks(u + 0.37, y, H, dC, dEdge, g, gut, flare, s + 5.0, gust, 7.0, 1.6, 0.08, 0.035, 0.65 + 0.3 * g);
  vec4 e2 = cfStreaks(u + 0.71, y, H, dC, dEdge, g, gut, flare, s + 9.0, gust, 10.0, 2.2, 0.05, 0.026, 0.7 + 0.25 * g);
  acc = e1;
  acc = acc + e0 * (1.0 - acc.a);
  acc = acc + e2 * (1.0 - acc.a);
  // the bed at the foot: molten, its top ragged and torn upward fast
  float n = fbm(vec2(u * 3.5 + s, y * 2.6 - t * 3.5));
  float bedH = (0.5 + 0.25 * g) * (0.5 + 0.5 * gut) * (1.0 + 0.4 * gust);
  float bed = smoothstep(0.42, 0.5, n + 0.55 - y / bedH * 0.6);
  vec3 bc = mix(vec3(1.2, 0.32, 0.03), vec3(0.7, 0.08, 0.012), smoothstep(0.0, bedH, y));
  bc = mix(bc, vec3(0.3, 0.03, 0.01), smoothstep(0.5, 0.75, n) * smoothstep(0.1, 0.4, y) * 0.6);
  acc = acc + vec4(bc * bed, bed) * (1.0 - acc.a);
  // a faint red-brown veil low down, so the embers sit on dark and the wall's body shows; gone by mid-height
  float sm = fbm(vec2(u * 0.9 + s, y * 0.8 - t * 2.4));
  float veil = (0.55 - 0.18 * vy) * (0.7 + 0.45 * sm + 0.2 * gust) * (1.0 - smoothstep(-0.06, 0.06, dC + (sm - 0.5) * 0.25)) * smoothstep(0.0, 0.15, dEdge) * (0.5 + 0.5 * gut);
  acc = acc + vec4(mix(vec3(0.4, 0.05, 0.012), vec3(0.12, 0.02, 0.008), vy) * veil, veil) * (1.0 - acc.a);
  return acc;
}
`;
