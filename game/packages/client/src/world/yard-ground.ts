/**
 * The ground where people live, on a settled land's open country: what stands in a village or a camp leaves its mark on it.
 * Wet earth round a draw-well, ash round a fire, straw under a training dummy or a cart, puddles standing in the wheel ruts.
 * And the paving of a dark town's street (STREET). Seven bytes a cell in the ground map's free places (kit-ground.ts buildGround), and the GLSL that paints them.
 * why: design/2026-12-27-a-yard-shows-its-days
 */
type Noise = (x: number, y: number) => number;

/** What leaves a mark: how far it goes from the thing's edge (u). */
const LEAVES: { is: RegExp; mark: 'wet' | 'ash' | 'straw'; reach: number }[] = [
  { is: /draw-well|well-head|stone-trough/, mark: 'wet', reach: 2.6 },
  { is: /cauldron|goblin-kitchen|fire-ring|stump-forge/, mark: 'ash', reach: 1.5 },
  { is: /dummy|hay-rick|straw-bales|goblin-tent|cart\b|cover-wagon/, mark: 'straw', reach: 1.1 },
];
export interface YardMarks { wet: Float32Array; ash: Float32Array; straw: Float32Array }
/** The marks of what stands there, 0 to 1 a cell, their edges wandering. */
export function yardMarks(things: readonly { p: string; x: number; y: number; r: number; sd: (x: number, y: number) => number }[], g: { nx: number; ny: number; x0: number; y0: number; cell: number }, vnoise: Noise): YardMarks {
  const N = g.nx * g.ny, out: YardMarks = { wet: new Float32Array(N), ash: new Float32Array(N), straw: new Float32Array(N) };
  for (const t of things) for (const l of LEAVES) {
    if (!l.is.test(t.p)) continue;
    const far = t.r + l.reach + 1, to = out[l.mark];
    const i0 = Math.max(0, Math.floor((t.x - far - g.x0) / g.cell)), i1 = Math.min(g.nx - 1, Math.floor((t.x + far - g.x0) / g.cell));
    const j0 = Math.max(0, Math.floor((t.y - far - g.y0) / g.cell)), j1 = Math.min(g.ny - 1, Math.floor((t.y + far - g.y0) / g.cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = g.x0 + (i + 0.5) * g.cell, y = g.y0 + (j + 0.5) * g.cell, d = t.sd(x, y) + (vnoise(x * 0.6 + 3, y * 0.6) - 0.5) * 1.2;
      to[j * g.nx + i] = Math.max(to[j * g.nx + i], Math.min(1, Math.max(0, 1 - d / l.reach)));
    }
  }
  return out;
}
/** A dark town's street, laid in courses along the road: u from its middle to its edge, how far from a town's house it goes on, after how many u along the road its stones come round again (a whole number of stones), how wide a course is and how long a stone. */
export const STREET = { half: 3.1, from: 31, round: 24, far: 4.5, course: 0.9, stone: 1.5 };
/** The middle of the stone that lies `along` a street and `across` it (the shader shifts its joints a little from here). */
export function streetStone(along: number, across: number): [along: number, across: number] {
  const row = Math.floor(across / STREET.course), half = (((row % 2) + 2) % 2) / 2;
  return [(Math.floor(along / STREET.stone + half) - half + 0.5) * STREET.stone, (row + 0.5) * STREET.course];
}
/** The paving round a dark town's houses: `at` how much of it lies at (x, y), 0 to 1; `near` whether any can within r u of there. */
export interface Paving { at: (x: number, y: number) => number; near: (x: number, y: number, r: number) => boolean }
/** Where a land's streets are paved; null on a land with no dark town. */
export function townStreet(things: readonly { p: string; x: number; y: number }[], vnoise: Noise): Paving | null {
  const at = things.filter((t) => t.p.startsWith('building.') && (t as { look?: string }).look === 'dark-town');
  if (!at.length) return null;
  const far = (x: number, y: number): number => { let d = Infinity; for (const t of at) d = Math.min(d, Math.hypot(t.x - x, t.y - y)); return d; };
  return { near: (x, y, r) => far(x, y) - r < STREET.from + 4, at: (x, y) => Math.max(0, Math.min(1, (STREET.from - far(x, y) + (vnoise(x * 0.3, y * 0.3 + 40) - 0.5) * 8) / 15)) };
}
/** Three bytes that blend truly from cell to cell: how far along the road (a turn of a circle each STREET.round u), as long as it is paved, and how far across. */
export function streetByte(to: Uint8Array, o: number, along: number, across: number, paved: number): void {
  const a = (along / STREET.round) * Math.PI * 2;
  to[o] = Math.round(128 + 127 * paved * Math.cos(a)); to[o + 1] = Math.round(128 + 127 * paved * Math.sin(a)); to[o + 2] = Math.round(128 + 127 * Math.max(-1, Math.min(1, across / STREET.far)));
}
/**
 * GLSL. ydMid: how far p is from the middle of the nearest country road, 1 on its wheel ruts (0 its middle; 3 none near).
 * yardGround: the earth and grass c at p with the marks on it. bare: how much of it is earth; rut: how deep in one the
 * coarse map says; dn: how damp; bend: above 0 a hollow.
 */
export const YARD_GLSL = /* glsl */ `
float ydMid(vec4 yd) { return yd.g * 3.0; }
float ydRut(float mid, float rut, vec2 p) { return smoothstep(0.12, 0.5, rut) * (1.0 - smoothstep(0.1, 0.24, abs(mid - 1.0) + 0.05 * (lwN(p * 2.6 + 5.0) - 0.5))); }
// strokes lying every way: straw. x its light, y covered
vec2 ydStraw(vec2 p, float dens) {
  vec2 acc = vec2(0.0);
  for (int k = 0; k < 3; k++) {
    float C = 0.24; vec2 o = p + float(k) * vec2(0.17, 0.11), i = floor(o / C);
    for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
      vec2 c = i + vec2(float(dx), float(dy)); float s = float(k) * 13.0; if (lwH(c + 61.0 + s) > dens) continue;
      float an = lwH(c + 63.0 + s) * 3.1416; vec2 d = o - (c + 0.15 + 0.7 * lwH2(c + 65.0 + s)) * C, a = vec2(cos(an), sin(an));
      float l = abs(dot(d, a)) / 0.14, w = abs(dot(d, vec2(-a.y, a.x)) + 0.02 * l * l) / 0.016, on = (1.0 - smoothstep(0.7, 1.0, l)) * (1.0 - smoothstep(0.6, 1.3, w));
      if (on > 0.0) acc = vec2(mix(acc.x, 0.75 + 0.5 * lwH(c + 67.0 + s), on), max(acc.y, on));
    }
  }
  return acc;
}
// a street's stones at p, w its bytes (streetByte): rgb their colour, a how much of p they cover
vec4 ydSetts(vec2 p, vec4 w, float mid) {
  vec2 v = (w.gb * 255.0 - 128.0) / 127.0; float k = length(v);
  if (k < 0.07) return vec4(0.0);
  float t = (w.a * 255.0 - 128.0) / 127.0 * ${STREET.far.toFixed(1)} + (lwN(p * 0.9 + 3.0) - 0.5) * 0.22 + (lwN(p * 0.23 + 7.0) - 0.5) * 0.5, s = atan(v.y, v.x) * ${(STREET.round / Math.PI / 2).toFixed(4)} + (lwN(p * 1.1 + 13.0) - 0.5) * 0.2;
  const float H = ${STREET.course.toFixed(2)}, LONG = ${STREET.stone.toFixed(2)}, N = ${(STREET.round / STREET.stone).toFixed(1)};
  float row = floor(t / H), y = t - row * H, x = s / LONG + 0.5 * mod(row, 2.0), i = floor(x);
  #define YD_JOINT(n) ((n) + 0.6 * (lwH(vec2(mod(n, N), row) + 5.3) - 0.5))
  if (x < YD_JOINT(i)) i -= 1.0; else if (x > YD_JOINT(i + 1.0)) i += 1.0;
  vec2 id = vec2(mod(i, N), row) + 0.5, h = lwH2(id + 31.0);
  float tip = y + (x - i - 0.5) * 0.3 * (h.x - 0.5);   // (none lies quite straight)
  vec2 d = vec2(LONG * min(x - YD_JOINT(i), YD_JOINT(i + 1.0) - x), min(min(y, H - y), min(tip, H - tip))) - 0.03 - 0.05 * h.x * h.x;
  float e = 0.13 - length(max(0.13 - d, 0.0)) + 0.05 * (lwN(p * 6.0 + 9.0) - 0.5);   // (u in from its rounded edge)
  // gone: many along the street's edges, whole patches in the middle, and all where the wheels run
  float gone = 0.05 + 0.6 * smoothstep(2.4, ${STREET.half.toFixed(1)}, abs(t)) + 0.55 * smoothstep(0.62, 0.76, lwN(p * 0.33 + 61.0)) + 1.0 - min(1.0, sqrt(k * 1.1));
  if (lwH(id + 71.0) < gone || abs(t) > ${(STREET.half + 0.3).toFixed(1)}) return vec4(0.0);
  float wheel = smoothstep(0.17, 0.3, abs(mid - 1.0) + 0.1 * (lwN(p * 2.3 + 81.0) - 0.5)), on = smoothstep(0.0, 0.05, e);
  float an = lwH(id + 17.0) * 3.0; vec2 q = mat2(cos(an), -sin(an), sin(an), cos(an)) * p;
  float cut = step(0.5, lwN(q * vec2(1.6, 4.5) + id * 3.0)) * 0.5 + 0.5 * lwN(q * vec2(3.0, 9.0) + id);   // (broad flat strokes)
  vec3 c = mix(vec3(0.05, 0.05, 0.055), vec3(0.112, 0.108, 0.108), h.y * h.y) * (0.7 + 0.6 * cut);
  c *= mix(1.6, 1.0, smoothstep(0.03, 0.1, e)) * mix(0.35, 1.0, smoothstep(0.0, 0.045, e));   // (a worn light edge over a dark joint)
  float crack = abs(lwN(p * 2.6 + id * 7.0) - 0.5); if (lwH(id + 93.0) < 0.22) c *= mix(0.4, 1.0, smoothstep(0.0, 0.03, crack));
  float mud = smoothstep(0.62, 0.8, lwN(p * 0.8 + 21.0) * 0.6 + lwN(p * 3.1 + 4.0) * 0.4 + 0.1 * (1.0 - wheel));
  return vec4(mix(vec3(0.022, 0.016, 0.012), c, on), wheel * mix(0.75 * smoothstep(0.25, 0.7, k), 1.0 - 0.6 * mud, on));   // (dark earth in the joints)
}
// how much of p is bare chalk: the turf ends in blades, combed one way, over a short stretch
float chalkBare(vec2 p, float wn) {
  if (wn < 0.2 || wn > 0.9) return step(0.5, wn);
  vec2 w = vec2(dot(p, vec2(0.8, 0.6)), dot(p, vec2(-0.6, 0.8))) + 0.5 * vec2(lwN(p * 0.7 + 5.0), lwN(p * 0.7 + 35.0));
  float blade = (lwN(w * vec2(9.0, 2.2) + 3.0) - 0.5) * 0.24 + (lwN(w * vec2(17.0, 4.0) + 23.0) - 0.5) * 0.12;
  return smoothstep(0.47, 0.58, wn + blade);
}
// a chalk village's trodden ground: cream and grey where feet have worn it, brushed one way; a wheel's track; damp at the well. feet: how worn it is
vec3 chalkYard(vec3 c, vec2 p, vec4 yd, float bare, float rut, float wn, float feet) {
  vec3 turf = c * (1.0 - 0.28 * smoothstep(0.24, 0.5, wn));   // (its lip, in its own shade)
  if (bare < 0.01) return turf;
  float mid = ydMid(yd), line = ydRut(mid, rut, p), fray = lwN(p * 1.7 + 12.0) * 0.6 + lwN(p * 5.1 + 2.0) * 0.4;
  vec2 w = vec2(dot(p, vec2(0.93, 0.37)), dot(p, vec2(-0.37, 0.93))) + 0.8 * vec2(lwN(p * 0.3 + 9.0), lwN(p * 0.3 + 49.0));
  float sweep = lwN(w * vec2(0.16, 0.55) + 21.0) * 0.55 + lwN(w * vec2(0.5, 1.9) + 5.0) * 0.45;
  float trod = smoothstep(0.55, 0.95, feet + (sweep - 0.5) * 0.3);
  vec3 e = c * mix(vec3(0.83, 0.84, 0.76), vec3(0.63, 0.62, 0.52), trod);
  e = mix(e, e * vec3(1.42, 1.38, 1.30), smoothstep(0.53, 0.61, sweep) * 0.85);   // (dry sweeps of paler dust, with an edge as a brush leaves)
  e *= mix(1.0, 0.85, smoothstep(0.45, 0.37, sweep));
  // the track: two pressed lines, dust thrown up beside them, the strip between packed
  e *= 1.0 - 0.10 * (1.0 - smoothstep(0.75, 1.1, mid));
  e *= mix(vec3(1.0), vec3(0.50, 0.48, 0.46), line * smoothstep(0.1, 0.95, rut) * (1.0 - smoothstep(0.03, 0.18, abs(mid - 1.0) + 0.06 * (lwN(p * 1.3 + 71.0) - 0.5))) * (0.35 + 0.65 * smoothstep(0.25, 0.6, lwN(p * 0.31 + 53.0) * 0.7 + lwN(p * 1.1 + 13.0) * 0.3)));
  e *= 1.0 + 0.20 * smoothstep(0.12, 0.5, rut) * smoothstep(0.17, 0.26, abs(mid - 1.0)) * (1.0 - smoothstep(0.28, 0.46, abs(mid - 1.0)));
  e *= mix(vec3(1.0), vec3(0.42, 0.42, 0.44), smoothstep(0.1, 0.7, yd.b + (fray - 0.5) * 0.45));
  e = mix(e, vec3(0.10, 0.095, 0.095) * (0.6 + 0.8 * fray), 0.8 * smoothstep(0.12, 0.6, yd.a + (fray - 0.5) * 0.45));
  return mix(turf, mix(c, e, smoothstep(0.1, 0.5, feet + yd.b + yd.a)), bare);   // (chalk that only the turf has slipped off stays white)
}
vec3 yardGround(vec3 c, vec2 p, vec4 yd, vec4 five, float bare, float rut, float dn, float bend) {
  float mid = ydMid(yd), line = ydRut(mid, rut, p) * bare, fray = lwN(p * 1.7 + 12.0) * 0.6 + lwN(p * 5.1 + 2.0) * 0.4, straw = five.r;
  float town = smoothstep(0.1, 0.8, length(five.gb * 2.0 - 1.0)); vec4 sett = ydSetts(p, five, mid);
  c *= 1.0 - (0.3 + 0.25 * (1.0 - smoothstep(0.2, 0.4, abs(mid - 1.0)))) * town * bare * (1.0 - smoothstep(2.0, 2.6, mid));   // (a town's street is dark, damp earth)
  // a wheel's track: pressed dark, its far lip catching the light
  float run = 0.45 + 0.55 * smoothstep(0.25, 0.6, lwN(p * 0.21 + 53.0));
  c *= mix(vec3(1.0), vec3(0.5, 0.46, 0.43), line * run);
  float lip = smoothstep(0.12, 0.5, rut) * bare * smoothstep(0.17, 0.26, abs(mid - 1.0)) * (1.0 - smoothstep(0.28, 0.46, abs(mid - 1.0)));
  c *= 1.0 + 0.22 * lip * run;
  // wet earth at the foot of a well, and the puddles: there, in the ruts, and wherever a road is low and damp
  float wet = smoothstep(0.1, 0.75, yd.b + (fray - 0.5) * 0.5) * bare;
  c *= mix(vec3(1.0), vec3(0.5, 0.44, 0.4), wet);
  float broad = smoothstep(0.12, 0.5, rut) * (1.0 - smoothstep(0.12, 0.42, abs(mid - 1.0))) * bare * smoothstep(0.26, 0.46, lwN(p * 0.4 + 31.0)) * smoothstep(0.36, 0.5, lwN(p * 0.8 + 47.0));   // (water spreads past the track that holds it, in short pools)
  float low = max(broad * (0.36 + 0.5 * dn), max(yd.b * 0.66, (0.4 * dn + 0.5 * bend) * (1.0 - smoothstep(1.6, 2.6, mid)))) + (lwN(p * 0.32 + 6.0) - 0.5) * 1.0 + (lwN(p * 1.3 + 9.0) - 0.5) * 0.12;
  low -= 0.045 * town;   // (among real stones a small puddle looks like one more)
  float pool = smoothstep(0.8, 0.86 + 0.05 * town, low) * smoothstep(0.35, 0.7, bare), rim = smoothstep(0.62, 0.8, low) * bare;
  c = mix(c, c * vec3(0.42, 0.38, 0.36), rim);
  float sky = lwN(p * vec2(0.5, 1.9) + 23.0) * 0.65 + lwN(p * vec2(1.4, 4.4)) * 0.35;
  c = mix(c, mix(vec3(0.022, 0.028, 0.034), vec3(0.085, 0.115, 0.14), smoothstep(0.32, 0.72, sky)) * mix(vec3(1.0), vec3(0.5, 0.52, 0.52), town), pool);
  c = mix(c, vec3(0.11, 0.14, 0.165), 0.3 * pool * (1.0 - smoothstep(0.86, 0.9, low)));   // (the bright line of its edge)
  c = mix(c, sett.rgb, sett.a * (1.0 - pool));
  // ash and cinders round a fire
  float ash = smoothstep(0.12, 0.6, yd.a + (fray - 0.5) * 0.45);
  if (ash > 0.01) {
    c = mix(c, mix(vec3(0.07, 0.065, 0.065), vec3(0.34, 0.33, 0.33), smoothstep(0.35, 0.75, lwN(p * 2.3 + 40.0) * 0.6 + lwN(p * 8.0) * 0.4)), 0.85 * ash);
    vec3 cin = grStones(p, 0.26, 0.5 * ash, 0.06, 77.0, 0.4);
    c = mix(c * cin.x, vec3(0.045, 0.04, 0.042) * (0.6 + cin.z), cin.y);
  }
  if (straw > 0.02) {
    vec2 st = ydStraw(p, smoothstep(0.0, 0.8, straw + (fray - 0.5) * 0.4));
    c = mix(c, vec3(0.3, 0.21, 0.085) * (0.7 + 0.6 * fray), 0.75 * smoothstep(0.3, 0.75, straw + (fray - 0.5) * 0.5));   // (a trodden bed of it close in)
    c = mix(c, vec3(0.5, 0.36, 0.14) * st.x, 0.85 * st.y);
  }
  return c;
}
`;
