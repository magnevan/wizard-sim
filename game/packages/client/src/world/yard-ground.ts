/**
 * The ground where people live, on a settled land's open country: what stands in a village or a camp leaves its mark on it.
 * Wet earth round a draw-well, ash round a fire, straw under a training dummy or a cart, puddles standing in the wheel ruts.
 * Four bytes a cell in the ground map's free places (kit-ground.ts buildGround), and the GLSL that paints them.
 * why: design/2026-12-27-a-yard-shows-its-days
 */
type Noise = (x: number, y: number) => number;

/** What leaves a mark: how far it goes from the thing's edge (u). */
const LEAVES: { is: RegExp; mark: 'wet' | 'ash' | 'straw'; reach: number }[] = [
  { is: /draw-well|well-head|stone-trough/, mark: 'wet', reach: 2.6 },
  { is: /cauldron|goblin-kitchen|fire-ring|stump-forge/, mark: 'ash', reach: 1.5 },
  { is: /dummy|hay-rick|straw-bales|goblin-tent|cage-cart|cover-wagon|handcart/, mark: 'straw', reach: 1.1 },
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
/** Small flowers in the grass along the houses' walls, a kind to a clump, none where feet go. Writes how thick (FL) and which (FI, a place in `used`). */
export function wallFlowers(g: { nx: number; ny: number; x0: number; y0: number; cell: number; worn: Uint8Array; blocks: readonly number[][][]; FL: Float32Array; FI: Uint8Array; used: string[] }, vnoise: Noise): void {
  const kinds = ['white', 'yellow', 'lavender'].map((n) => { let i = g.used.indexOf(n); if (i < 0 && g.used.length < 8) i = g.used.push(n) - 1; return i; }).filter((i) => i >= 0);
  if (!kinds.length) return;
  for (const poly of g.blocks) for (let k = 0; poly.length >= 3 && k < poly.length; k++) {
    const [ax, ay] = poly[k], [bx, by] = poly[(k + 1) % poly.length], l = Math.hypot(bx - ax, by - ay);
    for (let t = 0; t <= l; t += g.cell / 2) for (let o = -4; o <= 4; o++) {   // (the wall's inside is no lawn: nothing shows there)
      const x = ax + ((bx - ax) * t + (by - ay) * o * 0.4) / l, y = ay + ((by - ay) * t - (bx - ax) * o * 0.4) / l;
      const i = Math.floor((x - g.x0) / g.cell), j = Math.floor((y - g.y0) / g.cell); if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) continue;
      const q = j * g.nx + i, v = Math.min(1, Math.max(0, (vnoise(x * 0.5 + 60, y * 0.5) - 0.3) * 6)) * (1 - Math.abs(o) / 12) * (1 - Math.min(1, g.worn[q] / 120));
      if (v > g.FL[q]) { g.FL[q] = v; g.FI[q] = kinds[Math.floor(vnoise(x * 0.23, y * 0.23 + 8) * 2.99) % kinds.length]; }
    }
  }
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
      float l = abs(dot(d, a)) / 0.17, w = abs(dot(d, vec2(-a.y, a.x)) + 0.02 * l * l) / 0.016, on = (1.0 - smoothstep(0.7, 1.0, l)) * (1.0 - smoothstep(0.6, 1.3, w));
      if (on > 0.0) acc = vec2(mix(acc.x, 0.75 + 0.5 * lwH(c + 67.0 + s), on), max(acc.y, on));
    }
  }
  return acc;
}
vec3 yardGround(vec3 c, vec2 p, vec4 yd, float straw, float bare, float rut, float dn, float bend) {
  float mid = ydMid(yd), line = ydRut(mid, rut, p) * bare, fray = lwN(p * 1.7 + 12.0) * 0.6 + lwN(p * 5.1 + 2.0) * 0.4;
  // a wheel's track: pressed dark, its far lip catching the light
  float run = 0.45 + 0.55 * smoothstep(0.25, 0.6, lwN(p * 0.21 + 53.0));
  c *= mix(vec3(1.0), vec3(0.5, 0.46, 0.43), line * run);
  float lip = smoothstep(0.12, 0.5, rut) * bare * smoothstep(0.17, 0.26, abs(mid - 1.0)) * (1.0 - smoothstep(0.28, 0.46, abs(mid - 1.0)));
  c *= 1.0 + 0.22 * lip * run;
  // wet earth at the foot of a well, and the puddles: there, in the ruts, and wherever a road is low and damp
  float wet = smoothstep(0.1, 0.75, yd.b + (fray - 0.5) * 0.5) * bare;
  c *= mix(vec3(1.0), vec3(0.5, 0.44, 0.4), wet);
  float broad = smoothstep(0.12, 0.5, rut) * (1.0 - smoothstep(0.12, 0.42, abs(mid - 1.0))) * bare;   // (water spreads past the track that holds it)
  float low = max(broad * (0.36 + 0.5 * dn), max(yd.b * 0.66, (0.4 * dn + 0.5 * bend) * (1.0 - smoothstep(1.6, 2.6, mid)))) + (lwN(p * 0.32 + 6.0) - 0.5) * 1.0 + (lwN(p * 1.3 + 9.0) - 0.5) * 0.12;
  float pool = smoothstep(0.8, 0.86, low) * smoothstep(0.35, 0.7, bare), rim = smoothstep(0.62, 0.8, low) * bare;
  c = mix(c, c * vec3(0.42, 0.38, 0.36), rim);
  float sky = lwN(p * vec2(0.5, 1.9) + 23.0) * 0.65 + lwN(p * vec2(1.4, 4.4)) * 0.35;
  c = mix(c, mix(vec3(0.016, 0.026, 0.04), vec3(0.06, 0.1, 0.15), smoothstep(0.32, 0.72, sky)), pool);
  c = mix(c, vec3(0.12, 0.17, 0.22), 0.5 * pool * (1.0 - smoothstep(0.86, 0.9, low)));   // (the bright line of its edge)
  // ash and cinders round a fire
  float ash = smoothstep(0.12, 0.6, yd.a + (fray - 0.5) * 0.45);
  if (ash > 0.01) {
    c = mix(c, mix(vec3(0.07, 0.065, 0.065), vec3(0.34, 0.33, 0.33), smoothstep(0.35, 0.75, lwN(p * 2.3 + 40.0) * 0.6 + lwN(p * 8.0) * 0.4)), 0.85 * ash);
    vec3 cin = grStones(p, 0.26, 0.5 * ash, 0.06, 77.0, 0.4);
    c = mix(c * cin.x, vec3(0.045, 0.04, 0.042) * (0.6 + cin.z), cin.y);
  }
  if (straw > 0.02) {
    vec2 st = ydStraw(p, 0.75 * smoothstep(0.0, 0.7, straw));
    c = mix(c, vec3(0.62, 0.45, 0.17) * st.x, 0.9 * st.y);
  }
  return c;
}
`;
