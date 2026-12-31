/** The shaders of the world spells' weather (weather.ts). */
import { HASH, DEPTH, NOISE_TEX, RAMPS } from './glsl';

/** An element's light, by its id's place in EL (weather.ts HUE says the same to the lights). */
const HUES = /* glsl */ `
vec3 hue(int el) {
  if (el == 0) return vec3(0.10, 0.62, 0.86);   // Water
  if (el == 1) return vec3(0.95, 0.75, 0.22);  // Life
  if (el == 2) return vec3(0.55, 0.85, 1.05);  // Cold
  if (el == 3) return vec3(0.55, 0.42, 1.3);   // Lightning
  if (el == 4) return vec3(0.75, 0.25, 1.15);  // Arcane
  if (el == 5) return vec3(0.62, 0.42, 0.24);  // Earth
  if (el == 6) return vec3(1.5, 0.45, 0.06);   // Fire
  if (el == 7) return vec3(0.8, 0.95, 1.1);    // Ice
  return vec3(0.9, 0.86, 0.8);                 // Steam
}
`;

/**
 * The sheet: one triangle over the whole view that knows from the depth where in the world each pixel is, so what it paints lies on
 * hills, roofs and bodies alike. uS and uAt go by HUES' order of elements: how strong each weather is, and its middle and reach.
 */
export const SHEET_VERT = /* glsl */ `
out vec3 vFar;
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
  mat4 back = inverse(projectionMatrix * viewMatrix);
  vec4 f = back * vec4(position.xy, 1.0, 1.0);
  vFar = f.xyz / f.w;
}`;

export const SHEET_FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE_TEX}
${DEPTH}
${HUES}
in vec3 vFar;
out vec4 fxColor;
uniform float uS[9], uAge[9]; uniform vec3 uAt[9];
uniform vec4 uCast[4]; uniform int uCastEl[4];
uniform float uT, uFlash;
uniform sampler2D uLand; uniform vec4 uLandAt;   // the ground round the view: r its height over uLandAt.y, g how much water gathers there (weather.ts basins); its middle (xz) and its width (w)
vec3 col = vec3(0.0); float al = 0.0;
void over(vec3 c, float a) { a = clamp(a, 0.0, 1.0); col = c * a + col * (1.0 - a); al = a + al * (1.0 - a); }
float h2(vec2 c, float s) { return rnd(c.x * 73.0 + c.y * 911.0 + 40000.0, s); }
// how much of weather k is over p: thinning out in ragged wisps where its reach ends
float here(int k, vec2 p) { if (uS[k] <= 0.0) return 0.0; float d = distance(p, uAt[k].xy) / uAt[k].z; return d < 0.8 ? 1.0 : 1.0 - smoothstep(0.86, 1.0, d + (vnoise3(vec3(p * 0.3, uT * 0.1)) - 0.5) * 0.16); }
// rings where drops land: every cell has its own drop, at its own time and place
float rings(vec2 p, float size, float rate) {
  vec2 c = floor(p / size); float n = 0.0;
  float ph = uT * rate + h2(c, 1.0), i = floor(ph), a = fract(ph);
  vec2 at = (c + 0.25 + 0.5 * vec2(h2(c, 2.0 + mod(i, 60.0)), h2(c, 70.0 + mod(i, 60.0)))) * size;
  float d = distance(p, at), r = a * size * 0.42;
  n = smoothstep(0.075, 0.0, abs(d - r)) * (1.0 - a) * (1.0 - a);
  return n + smoothstep(0.07, 0.0, d) * smoothstep(0.12, 0.0, a) * 1.5;
}
void main() {
  vec3 ro = cameraPosition, rd = normalize(vFar - ro);
  float dist = min(sceneDist(rd), 200.0);
  vec3 p = ro + rd * dist;
  vec3 n = normalize(cross(dFdx(p), dFdy(p)));
  // what stands on the ground (bodies, posts, walls) keeps its own colours: less of a dark sky, little of a pale one, and nothing that lies
  vec2 land = texture(uLand, (p.xz - uLandAt.xz) / uLandAt.w + 0.5).rg;
  float low = 1.0 - smoothstep(0.14, 0.5, p.y - uLandAt.y - land.r), dim = mix(0.62, 1.0, low), pale = mix(0.25, 1.0, low);
  float up = smoothstep(0.55, 0.9, abs(n.y)) * low;
  float slow = vnoise3(vec3(p.xz * 0.11 + uT * vec2(0.13, 0.05), 3.0)), mid = fbm3(vec3(p.xz * 0.55, 9.0)), k;

  if ((k = uS[0] * here(0, p.xz)) > 0.0) {   // Rain: the light goes grey blue, and water gathers where the ground lies low
    over(vec3(0.022, 0.045, 0.085), k * dim * (0.46 + 0.16 * slow));
    // (the water stands at a level that rises: first the hollows, then the dips no eye had seen; round, as water lies)
    vec2 w = p.xz + (vec2(vnoise3(vec3(p.xz * 0.8, 21.0)), vnoise3(vec3(p.xz * 0.8, 27.0))) - 0.5) * 1.1;
    float bed = land.g + 1.15 * (vnoise3(vec3(w * 0.36, 9.0)) - 0.5) + 0.2 * (vnoise3(vec3(w * 0.9, 14.0)) - 0.5);
    float rise = 1.0 - exp(-max(0.0, uAge[0] - 1.0) / 8.0), deep = bed - mix(0.66, 0.34 - 0.12 * k, rise);
    float damp = smoothstep(-0.2, -0.01, deep) * up, pool = smoothstep(0.0, 0.05, deep) * up;
    over(vec3(0.012, 0.022, 0.034), damp * 0.55 * k * smoothstep(0.5, 5.0, uAge[0]));
    float sky = vnoise3(vec3(p.xz * 0.45 + uT * 0.16, uT * 0.3)), body = smoothstep(0.0, 0.3, deep);
    over(mix(vec3(0.04, 0.08, 0.125), vec3(0.22, 0.32, 0.43), smoothstep(0.35, 0.85, sky)), pool * mix(0.34, 0.66, body) * k);
    float r = rings(p.xz, 0.95, 1.5) + rings(p.xz + 13.7, 0.7, 1.9) * step(0.35, k);
    col += vec3(0.42, 0.52, 0.64) * r * up * mix(0.16, 0.7, pool) * k;
  }
  if ((k = uS[2] * here(2, p.xz)) > 0.0) {   // the Stillness: pale, and rime creeping over all that lies open
    over(vec3(0.16, 0.30, 0.50), k * pale * 0.36);
    float lie = smoothstep(0.62 - 0.22 * k * smoothstep(0.0, 3.5, uAge[2]), 0.74, mid + 0.12 * (vnoise3(vec3(p.xz * 2.7, 2.0)) - 0.5));
    vec2 g = p.xz * 5.5 + (vnoise3(vec3(p.xz * 1.3, 6.0)) - 0.5) * 5.0; float fern = max(pow(1.0 - abs(2.0 * vnoise3(vec3(g.x * 1.7, g.y * 0.45, 1.0)) - 1.0), 4.0), pow(1.0 - abs(2.0 * vnoise3(vec3(g.x * 0.45, g.y * 1.7, 5.0)) - 1.0), 4.0));
    over(mix(vec3(0.42, 0.66, 0.9), vec3(0.92, 1.02, 1.12), fern), lie * (0.42 + 0.5 * fern) * mix(0.3 * pale, 1.0, up) * k);
    float glint = step(0.985, h2(floor(p.xz * 9.0), 31.0)) * pow(0.5 + 0.5 * sin(uT * 3.0 + h2(floor(p.xz * 9.0), 32.0) * 40.0), 8.0);
    col += vec3(0.8, 1.0, 1.2) * glint * lie * up * k;
  }
  if ((k = uS[6] * here(6, p.xz)) > 0.0) {   // Drought: a hard warm light, hotter where the air boils (HEAT_FRAG bends the view there)
    float hot = smoothstep(0.35, 0.75, slow);
    over(vec3(0.80, 0.33, 0.07), k * pale * (0.17 + 0.14 * hot));
    col += vec3(0.085, 0.034, 0.0) * k * pale * (0.6 + 0.7 * hot);
  }
  if ((k = uS[3] * here(3, p.xz)) > 0.0) {   // Storm: heavy clouds driving over, their shadows with them, and the sky's flashes
    float c = fbm3(vec3(p.xz * 0.1 + uT * vec2(0.30, 0.10), uT * 0.03));
    over(vec3(0.022, 0.024, 0.06), k * dim * mix(0.56, 0.8, smoothstep(0.3, 0.72, c)));
    col += vec3(0.42, 0.40, 0.85) * uFlash * k * (0.35 + 0.65 * abs(n.y)) * 0.55;
  }
  if ((k = uS[5] * here(5, p.xz)) > 0.0) {   // Rockfall: dust hanging in the air
    float d = fbm3(vec3(p.xz * 0.22 + uT * vec2(0.16, 0.07), uT * 0.05));
    over(vec3(0.20, 0.135, 0.075), k * pale * (0.26 + 0.42 * smoothstep(0.3, 0.8, d)));
  }
  if ((k = uS[1] * here(1, p.xz)) > 0.0) {   // Bloom: gold falling in through leaves nobody sees, moss and small flowers where it lies
    float s = fbm3(vec3(p.xz * 0.42 + uT * vec2(0.05, -0.03), uT * 0.06)), shaft = smoothstep(0.47, 0.66, s);
    over(vec3(0.07, 0.16, 0.02), (0.22 + 0.3 * smoothstep(0.42, 0.68, mid + 0.1 * k) * smoothstep(0.0, 3.0, uAge[1])) * up * k);
    col += vec3(0.42, 0.235, 0.02) * shaft * k * pale * 0.62 + vec3(0.05, 0.026, 0.0) * k * pale;
    vec2 c = floor(p.xz / 0.95); vec2 o = p.xz - (c + 0.25 + 0.5 * vec2(h2(c, 11.0), h2(c, 12.0))) * 0.95;
    float grown = smoothstep(0.0, 1.0, uAge[1] * 0.5 - h2(c, 13.0) * 2.0) * step(h2(c, 14.0), 0.3 + 0.25 * k), a = atan(o.y, o.x) + h2(c, 15.0) * 6.0, l = length(o);
    float petal = 0.2 * grown * (0.72 + 0.28 * cos(a * 5.0));
    over(mix(vec3(1.0, 0.86, 0.5), vec3(1.05, 0.62, 0.5), h2(c, 16.0)), smoothstep(petal, petal * 0.75, l) * up * step(0.01, grown) * 0.95 * k);
    over(vec3(0.85, 0.42, 0.05), smoothstep(0.062, 0.042, l) * grown * up * k);
  }
  if ((k = uS[7] * here(7, p.xz)) > 0.0) {   // Hail: a cold white light, and the stones gathering on the ground
    over(vec3(0.075, 0.105, 0.16), k * dim * (0.42 + 0.2 * slow));
    for (int j = 0; j < 2; j++) {
      vec2 q = p.xz + float(j) * 5.3, c = floor(q / 0.27), o = q - (c + 0.3 + 0.4 * vec2(h2(c, 21.0), h2(c, 22.0))) * 0.27;
      float r = 0.045 + 0.035 * h2(c, 23.0), lie = step(h2(c, 24.0), min(1.0, uAge[7] * 0.14) * k * smoothstep(0.36, 0.72, mid + 0.25 * (vnoise3(vec3(p.xz * 2.2, 3.0)) - 0.5)));
      over(mix(vec3(0.30, 0.38, 0.48), vec3(0.95, 1.03, 1.1), smoothstep(r, -r, o.x * 0.6 + o.y)), smoothstep(r, r * 0.7, length(o)) * lie * up);
    }
  }
  if ((k = uS[4] * here(4, p.xz)) > 0.0) {   // Clear sky: night's own violet by day, with curtains of light that sweep over
    over(vec3(0.05, 0.022, 0.13), k * dim * 0.46);
    float a = vnoise3(vec3(p.x * 0.07 + p.z * 0.05 + uT * 0.05, p.z * 0.03, uT * 0.07)), b = pow(1.0 - abs(2.0 * a - 1.0), 7.0);
    float fine = 0.55 + 0.45 * vnoise3(vec3(p.x * 0.9 - p.z * 0.5, uT * 0.5, p.z * 0.12));
    col += mix(vec3(0.46, 0.16, 0.95), vec3(0.10, 0.62, 0.72), smoothstep(0.35, 0.65, vnoise3(vec3(p.xz * 0.05, uT * 0.05 + 8.0)))) * b * fine * k * pale * 0.62;
  }
  for (int i = 0; i < 4; i++) if (uCast[i].z > 0.0) {   // the spell being called: its element runs out over the ground from the caster
    vec4 C = uCast[i]; float d = distance(p.xz, C.xy);
    if (d > C.z + 2.5) continue;
    vec2 o = (p.xz - C.xy) / max(d, 1e-3), roll = p.xz * 0.75 - o * C.z * 0.35;
    float wave = fbm3(vec3(roll, uT * 0.7)), fine = fbm3(vec3(roll * 3.1, uT * 1.1 + 4.0)), edge = d + (wave - 0.5) * 3.4 + (fine - 0.5) * 1.1;
    float front = smoothstep(C.z - 3.0, C.z, edge) * (1.0 - smoothstep(C.z, C.z + 0.3, edge)), tongue = front * smoothstep(0.3, 0.72, fine + front * 0.3), inside = (1.0 - smoothstep(C.z - 1.0, C.z, edge)) * smoothstep(0.5, 0.8, wave);
    vec3 h = hue(uCastEl[i]); h *= h; // (deeper: added over pale ground, a light hue goes white)
    over(h * 0.10, (tongue * 0.55 + inside * 0.28) * up * C.w);
    col += h * (tongue * (0.35 + 0.65 * front) * 0.8 + inside * 0.10) * (0.3 + 0.7 * up) * C.w;
  }
  if (al <= 0.0 && col.r + col.g + col.b <= 0.001) discard;
  fxColor = vec4(col, al);
}`;

/** The heat of a drought, drawn where the stage bends the view (stage.ts HAZE): columns of air that boil up off the ground, and what is seen through them swims. xy an offset in pixels. */
export const HEAT_FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE_TEX}
${DEPTH}
in vec3 vFar; out vec4 fxColor;
uniform float uK, uT, uPx; uniform vec3 uZone;
void main() {
  vec3 rd = normalize(vFar - cameraPosition), p = cameraPosition + rd * min(sceneDist(rd), 200.0);
  float k = uK * (1.0 - smoothstep(0.8, 1.0, distance(p.xz, uZone.xy) / uZone.z));
  if (k <= 0.0) discard;
  // up the screen as the hot air goes, and turned a little so no row of it lies square to the view
  vec2 q = vec2(p.x * 0.92 + p.z * 0.39, (p.z * 0.92 - p.x * 0.39) * 0.55);
  float n1 = vnoise3(vec3(q.x * 1.5, q.y * 2.6 + uT * 2.6, uT * 0.8)) - 0.5, n2 = vnoise3(vec3(q.x * 3.1 + 7.0, q.y * 4.6 + uT * 4.4, uT * 1.3)) - 0.5;
  float boil = 0.45 + 0.9 * smoothstep(0.3, 0.75, vnoise3(vec3(p.xz * 0.11 + uT * vec2(0.13, 0.05), 3.0)));
  fxColor = vec4(vec2(n1 * 1.5 + n2 * 0.8, (n2 * 1.2 - n1) * 0.7) * 11.0 * uPx * boil * k, 0.0, 0.0);
}`;

/**
 * The fog, drawn over all the other effects, since what it hides it hides whole: clear air round each who looks on at this screen (uMe: where they
 * stand, and how far they see), and a wall that closes within a step or two of that. Its banks stand as a bowl, low at the rim, so the near ones don't lean over the clear ground.
 */
export const FOG_FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE_TEX}
${DEPTH}
in vec3 vFar; out vec4 fxColor;
uniform vec4 uMe[4]; uniform float uK, uT, uFlash; uniform vec3 uZone;
const vec3 DARK = vec3(0.235, 0.262, 0.305), PALE = vec3(0.53, 0.54, 0.545);
// how far p is from the nearest of them, by the sight of the first
float off(vec2 p) { float d = 1e9; for (int i = 0; i < 4; i++) d = min(d, distance(p, uMe[i].xz) / uMe[i].w); return d * uMe[0].w; }
float wall(float d) { return smoothstep(uMe[0].w * 0.74, uMe[0].w * 1.02, d); }
void main() {
  vec3 ro = cameraPosition, rd = normalize(vFar - ro); float dist = min(sceneDist(rd), 200.0); vec3 p = ro + rd * dist;
  float zone = 1.0 - smoothstep(0.86, 1.0, distance(p.xz, uZone.xy) / uZone.z), base = uMe[0].y, high = 3.2;
  if (uK * zone <= 0.0) discard;
  float t0 = max(0.0, (base + high - ro.y) / min(rd.y, -0.05)), dt = max(0.0, min(dist, t0 + 9.0) - t0) / 8.0, jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  float cover = 0.0; vec3 c = vec3(0.0);
  for (int s = 0; s < 8; s++) {
    vec3 q = ro + rd * (t0 + dt * (float(s) + jit)); vec2 g = mat2(0.8, 0.6, -0.6, 0.8) * q.xz;
    float d = off(q.xz), f = fbm3(vec3(g * 0.34 + uT * vec2(0.16, 0.05), q.y * 0.5 - uT * 0.1));
    float top = clamp((d - uMe[0].w * 0.76) * 0.9 + (f - 0.5) * 2.4, 0.0, high), thick = wall(d + (f - 0.5) * 1.2) * (0.5 + 2.6 * max(0.0, f - 0.25)) + 0.035 * f;
    float a = (1.0 - exp(-thick * dt * 2.2 * (1.0 - smoothstep(top * 0.6, top + 0.15, q.y - base)))) * (1.0 - cover);
    // (lit from the upper left: a bank is dark on the side where the mist thickens towards the light)
    float lit = f - fbm3(vec3((g + vec2(-0.75, -0.55)) * 0.34 + uT * vec2(0.16, 0.05), q.y * 0.5 + 0.3 - uT * 0.1));
    c += mix(DARK, PALE, clamp(0.5 + lit * 2.4 + 0.8 * (f - 0.5) + 0.08 * (q.y - base), 0.0, 1.0)) * a; cover += a;
  }
  // past what can be seen nothing shows through, thin though the bank may be there
  vec2 g = mat2(0.8, 0.6, -0.6, 0.8) * p.xz; float whole = wall(off(p.xz)) * 0.97, rest = max(0.0, whole - cover);
  float b = fbm3(vec3(g * 0.3 + uT * vec2(0.16, 0.05), -uT * 0.1));
  c += mix(DARK, PALE, smoothstep(0.36, 0.7, b)) * rest; cover += rest;
  c += vec3(0.30, 0.29, 0.5) * uFlash * cover;
  fxColor = vec4(c, cover) * uK * zone;
}`;

/** What falls, drifts or rises through the air: quads in a box that goes with the view, each wrapping round inside it. A pure function of the time. */
export const FALL_VERT = /* glsl */ `
${HASH}
in float aSlot;
uniform vec3 uBox, uMid, uVel, uZone; uniform vec2 uSize; uniform float uT, uSwirl, uSpread;
uniform int uKind;
out vec2 vUv; out float vA; flat out vec3 vR; out float vViewZ; flat out float vSpin;
void main() {
  float k = aSlot, sp = 1.0 + (rnd(k, 1.0) - 0.5) * uSpread;
  float y = rnd(k, 2.0) * uBox.y + uVel.y * sp * uT, cyc = floor(y / uBox.y); y -= cyc * uBox.y;
  vec2 xz = vec2(rnd(k, 3.0 + cyc), rnd(k, 5003.0 + cyc)) * uBox.xz + uVel.xz * sp * uT;
  float a1 = uT * (0.5 + rnd(k, 6.0)) + rnd(k, 7.0) * 6.28;
  xz += uSwirl * vec2(sin(a1), cos(a1 * 0.83));
  xz = mod(xz - uMid.xz + uBox.xz * 0.5, uBox.xz) - uBox.xz * 0.5;
  vec3 at = vec3(uMid.x + xz.x, uMid.y + y, uMid.z + xz.y);
  vA = smoothstep(0.0, 0.12, y / uBox.y) * (1.0 - smoothstep(0.86, 1.0, y / uBox.y)) * (1.0 - smoothstep(0.42, 0.5, abs(xz.x) / uBox.x)) * (1.0 - smoothstep(0.42, 0.5, abs(xz.y) / uBox.z)) * (1.0 - smoothstep(uZone.z * 0.86, uZone.z, distance(at.xz, uZone.xy) + rnd(k, 9.0) * 3.0));
  vR = vec3(rnd(k, 10.0), rnd(k, 11.0), rnd(k, 12.0));
  vUv = position.xy;
  float s = 0.7 + 0.6 * vR.x;
  vec3 toCam = normalize(cameraPosition - at), across, along;
  if (uKind <= 1) { along = normalize(uVel + vec3(0.0, 0.0, 1e-4)); across = normalize(cross(along, toCam)); vSpin = 0.0; }
  else { across = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); along = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vSpin = a1 * 2.0 + vR.y * 6.28; float c = cos(vSpin), d = sin(vSpin); vec3 q = across * c + along * d; along = along * c - across * d; across = q; }
  vec3 wp = at + (across * position.x * uSize.x + along * position.y * uSize.y) * s;
  vec4 mv = viewMatrix * vec4(wp, 1.0); vViewZ = mv.z;
  gl_Position = projectionMatrix * mv;
  if (vA <= 0.003) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const FALL_FRAG = /* glsl */ `
#include <packing>
${DEPTH}
in vec2 vUv; in float vA; flat in vec3 vR; in float vViewZ; flat in float vSpin;
uniform int uKind; uniform float uK, uT;
out vec4 fxColor;
void main() {
  vec2 q = vUv; float l = length(q), a = 0.0; vec3 c = vec3(0.0); float add = 0.0;
  if (uKind == 0) { a = (1.0 - q.x * q.x) * smoothstep(-1.0, 0.7, -q.y) * smoothstep(1.0, 0.8, abs(q.y)) * 0.42; c = vec3(0.62, 0.74, 0.88); }              // a drop, drawn out by its fall
  else if (uKind == 1) { float b = length(vec2(q.x, (q.y - 0.55) * 4.0)); a = max(smoothstep(1.0, 0.75, b), (1.0 - q.x * q.x) * smoothstep(-1.0, 0.5, q.y) * 0.22); c = mix(vec3(0.62, 0.74, 0.86), vec3(1.05, 1.1, 1.15), smoothstep(0.6, -0.4, q.x)); }  // a hailstone and its tail
  else if (uKind == 2) {   // a crystal, hanging
    float t = abs(fract(atan(q.y, q.x) / 1.0472) - 0.5) * 1.0472, x = l * cos(t), z = l * sin(t);
    float arm = smoothstep(0.09, 0.045, z) * step(x, 0.95), twig = smoothstep(0.07, 0.03, abs(z - (x - 0.42) * 0.8)) * step(0.42, x) * step(x, 0.72) + smoothstep(0.07, 0.03, abs(z - (x - 0.2) * 0.8)) * step(0.2, x) * step(x, 0.42);
    a = clamp(arm + twig, 0.0, 1.0) * 0.9; c = vec3(0.86, 0.97, 1.1); add = a * 0.5 * pow(0.5 + 0.5 * sin(uT * 2.0 + vR.z * 40.0), 6.0);
  } else if (uKind == 3) { float g = exp(-l * l * 5.0); a = g * 0.15; c = vec3(1.4, 0.55, 0.12); add = g * (0.4 + 1.2 * pow(0.5 + 0.5 * sin(uT * (3.0 + 4.0 * vR.y) + vR.z * 30.0), 3.0)); }   // an ember
  else if (uKind == 4) { vec2 b = abs(q) + vec2(0.35 * abs(q.y), 0.0); a = smoothstep(0.9, 0.75, max(b.x, b.y)); c = mix(vec3(0.11, 0.08, 0.055), vec3(0.34, 0.26, 0.18), vR.y) * (0.75 + 0.4 * sin(vSpin)); }       // a chip of stone
  else if (uKind == 5) {   // a petal, or pollen
    if (vR.z < 0.45) { float g = exp(-l * l * 6.0); a = g * 0.2; c = vec3(1.3, 0.9, 0.25); add = g * 0.9; }
    else { float w = 0.62 * sqrt(max(0.0, 1.0 - q.y * q.y)) * (0.75 + 0.25 * q.y) * (0.35 + 0.65 * abs(cos(uT * 1.7 + vR.y * 20.0))); a = smoothstep(w, w * 0.8, abs(q.x)) * smoothstep(1.0, 0.9, abs(q.y)); c = mix(vec3(1.08, 0.85, 0.5), vec3(1.05, 0.62, 0.52), vR.y) * (0.8 + 0.25 * q.y); }
  } else if (uKind == 6) { float s = max(0.0, 1.0 - l), ray = max(exp(-abs(q.x) * 22.0) * s, exp(-abs(q.y) * 22.0) * s) + exp(-l * l * 30.0); add = ray * pow(0.5 + 0.5 * sin(uT * (1.0 + vR.y) + vR.z * 40.0), 2.0) * 1.3; c = mix(vec3(0.75, 0.55, 1.5), vec3(0.6, 1.1, 1.3), vR.y); a = add * 0.05; }   // a star's glint
  else { float w = 0.5 * (1.0 - q.y * q.y); a = smoothstep(w, w * 0.75, abs(q.x)); c = mix(vec3(0.05, 0.07, 0.03), vec3(0.16, 0.12, 0.05), vR.y) * (0.8 + 0.5 * sin(vSpin)); }                                          // a leaf torn off
  float k = vA * uK * clamp((sceneZ() + vViewZ) / 0.15, 0.0, 1.0);
  if ((a + add) * k < 0.004) discard;
  fxColor = vec4(c * (a + add), a) * k;
}`;

/** Marks on the ground: a box per mark, painted where the depth says the ground is. aM: x, y, z, radius; aN: kind (0 a rock's shade, 1 a bolt gathering, 2 scorched), how far along (0..1), the element, a seed. */
export const MARK_VERT = /* glsl */ `
in vec4 aM, aN; flat out vec4 vM, vN; out vec3 vW;
void main() { vM = aM; vN = aN; vec3 wp = aM.xyz + position * vec3(aM.w * 1.1, 1.6, aM.w * 1.1); vW = wp; gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); }`;
export const MARK_FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE_TEX}
${DEPTH}
${HUES}
flat in vec4 vM, vN; in vec3 vW; out vec4 fxColor; uniform float uT;
void main() {
  vec3 rd = normalize(vW - cameraPosition), p = cameraPosition + rd * sceneDist(rd); vec2 q = (p.xz - vM.xz) / vM.w; float l = length(q), t = vN.y;
  if (l > 1.08 || abs(p.y - vM.y) > 1.5) discard;
  if (vN.x < 0.5) {   // its shade draws in and darkens as the rock comes down
    float r = mix(1.05, 0.62, t), a = (1.0 - smoothstep(r * mix(0.15, 0.7, t), r, l + (vnoise3(vec3(q * 2.5, vN.w)) - 0.5) * 0.18)) * mix(0.1, 0.62, t * t);
    vec3 c = vN.z > -0.5 ? hue(int(vN.z)) * 0.55 * t * t * smoothstep(0.25, 0.9, l) * (1.0 - smoothstep(0.75, 1.05, l)) : vec3(0.0);
    fxColor = vec4(vec3(0.02, 0.014, 0.01) * a + c, a); return;
  }
  if (vN.x < 1.5) {   // the charge gathers: small arcs that run in over the ground, thicker and faster to the last
    float an = atan(q.y, q.x), w = vnoise3(vec3(cos(an) * 2.2 + vN.w, sin(an) * 2.2, l * 2.6 + floor(uT * 22.0) * 3.7)), vein = pow(1.0 - abs(2.0 * w - 1.0), 14.0);
    float in_ = 1.0 - smoothstep(0.85, 1.05, l), a = (vein * smoothstep(1.0, 0.2, l) * 1.7 + exp(-l * l * 5.0) * 0.55) * in_ * (0.25 + 0.75 * t);
    fxColor = vec4(vec3(0.5, 0.42, 1.35) * a, 0.0); return;
  }
  float ray = vnoise3(vec3(normalize(q + 1e-4) * 3.0 + vN.w, 1.0)), r = 0.35 + 0.6 * ray, a = (1.0 - smoothstep(r * 0.6, r, l)) * (1.0 - smoothstep(0.55, 1.0, t)) * 0.6, hot = exp(-t * 26.0) * (1.0 - smoothstep(0.0, r, l));
  fxColor = vec4(vec3(0.03, 0.022, 0.03) * a + vec3(0.6, 0.55, 1.6) * hot, a);
}`;

/** Ribbons of an element that wind up from the ground into the hands of whoever calls it. aW: the feet (xyz) and how far they hang off the ground; aX: which ribbon, its element, how far along the call is (0..1; from 1 to 2 they fly apart), the seat. */
export const WIND_VERT = /* glsl */ `
in vec4 aW, aX; uniform float uT; out vec2 vR; out float vA, vViewZ; flat out vec4 vX;
vec3 way(float a) {
  float an = a * 5.6 + aX.x * 2.4 + aX.w * 1.3 + uT * 1.7, r = mix(1.75, 0.42, pow(clamp(a, 0.0, 1.0), 0.65)) + 0.12 * sin(a * 9.0 + aX.x * 5.0), off = max(0.0, aX.z - 1.0);
  r *= 1.0 + 2.2 * off;
  return aW.xyz + vec3(cos(an) * r, 0.06 + a * (2.25 + aW.w) + off * (0.6 + 3.0 * a), sin(an) * r);
}
void main() {
  float u = position.y + 0.5, ph = fract(uT * 0.75 + aX.x * 0.618), a = ph * 1.55 - (1.0 - u) * 0.55;
  vec3 p = way(a), along = normalize(way(a + 0.02) - p), side = normalize(cross(along, normalize(cameraPosition - p)));
  float wide = (0.14 + 0.32 * min(aX.z, 1.0)) * sin(3.14159 * pow(u, 1.6)) * mix(1.15, 0.6, a);
  p += side * position.x * wide;
  vA = smoothstep(0.0, 0.1, a) * (1.0 - smoothstep(0.86, 1.0, a)) * smoothstep(0.0, 0.2, aX.z) * (1.0 - smoothstep(1.3, 2.0, aX.z)); vR = vec2(position.x, a); vX = aX;
  vec4 mv = viewMatrix * vec4(p, 1.0); vViewZ = mv.z; gl_Position = projectionMatrix * mv;
}`;
export const WIND_FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE_TEX}
${DEPTH}
${HUES}
in vec2 vR; in float vA, vViewZ; flat in vec4 vX; uniform float uT; out vec4 fxColor;
void main() {
  int el = int(vX.y); float q = vR.x;
  float n = vnoise3(vec3(vR.y * 7.0 - uT * 1.4, q * 1.4 + vX.x * 3.0, uT * 0.9)), f = vnoise3(vec3(vR.y * 17.0 - uT * 2.6, q * 3.0, vX.x * 5.0)), body = 1.0 - q * q;
  float d = smoothstep(0.30, 0.75, body * (0.45 + 0.75 * n) - 0.16 * f) * vA, core = smoothstep(0.55, 1.05, body * (0.5 + 0.6 * n));
  if (d < 0.01) discard;
  vec3 h = hue(el), c; float a;
  if (el == 6) { c = mix(vec3(0.72, 0.075, 0.006), vec3(1.5, 0.55, 0.07), core * core); a = 0.92; }
  else if (el == 3 || el == 4 || el == 1) { c = h * mix(0.55, 1.25, core); a = 0.35; }
  else { c = mix(h * 0.42, h * 0.8 + 0.28, core); a = 0.85; }
  fxColor = vec4(c, a) * d * clamp((sceneZ() + vViewZ) / 0.2, 0.0, 1.0);
}`;

/** Puffs: what trails off a rock that carries an element, and what bursts where it lands. aP: x, y, z, half size; aQ: element, age 0..1, seed, how much. */
export const PUFF_VERT = /* glsl */ `
in vec4 aP, aQ; out vec2 vUv; flat out vec4 vQ; out float vViewZ; out vec3 vW;
void main() { vUv = position.xy; vQ = aQ; vec4 mv = viewMatrix * vec4(aP.xyz, 1.0); mv.xy += position.xy * aP.w; vViewZ = mv.z; vW = aP.xyz; gl_Position = projectionMatrix * mv; }`;
export const PUFF_FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE_TEX}
${DEPTH}
${RAMPS}
${HUES}
in vec2 vUv; flat in vec4 vQ; in float vViewZ; in vec3 vW; out vec4 fxColor; uniform float uT;
void main() {
  float l = length(vUv); if (l > 1.0) discard;
  float n = fbm3(vec3(vUv * 1.7, vQ.z * 7.0 + uT * 1.6)), body = 1.0 - l * l, d = smoothstep(vQ.y * 0.75, vQ.y * 0.75 + 0.35, body * (0.35 + n)) * vQ.w;
  if (d < 0.01) discard;
  int el = int(vQ.x); vec3 c; float a = d;
  if (el == 6) { float h = clamp(1.05 - body * n * 1.9 + vQ.y * 0.55, 0.0, 1.0); c = fireRamp(h); a = d * mix(0.25, 0.75, h); }
  else if (el == 3) { float v = pow(1.0 - abs(2.0 * vnoise3(vec3(vUv * 3.0, vQ.z * 9.0 + floor(uT * 24.0))) - 1.0), 12.0); c = vec3(0.6, 0.5, 1.6) * (v * 2.5 + 0.12); a = 0.0; }
  else { vec3 h = hue(el); float lit = smoothstep(-0.8, 0.9, vUv.y * 0.8 - vUv.x * 0.5 + (n - 0.5) * 2.0); c = h * mix(0.35, 1.05, lit); a = d * 0.72; }
  fxColor = vec4(c * d, a) * clamp((sceneZ() + vViewZ) / 0.4, 0.0, 1.0);
}`;
