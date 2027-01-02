/**
 * What spells leave on the ground of open country: burnt grass under Fire, white grass under Cold, fresh grass full of flowers
 * under Life, torn turf where Earth has struck. Kept in a picture round the camera and drawn as a thin layer over the ground
 * (ground-picture.ts); the plants that stand there read the same picture (marks-glsl.ts). A mark stays until you are far away.
 * Quiet on purpose: matte and lit like the ground, so that enemies and their warnings stand out over it.
 * What makes the marks: view3d/spell-marks.ts. Only drawing: nothing in the sim knows of it. why: code/2026-12-30-spells-mark-the-ground
 */
import * as THREE from 'three';
import { cloudify, GROUND_U, groundGlsl, groundKey } from './kit-ground';
import { GroundPicture, wrap } from './ground-picture';
import { BLOW, MARKED_GLSL, MARKS, MARKS_GLSL, MARKS_U } from './marks-glsl';
import { workAdd } from '@wizard-sim/sim';

const { tk: TK, side: SIDE } = MARKS, TN = TK * SIDE;
/** How far (u) the layer is held off the ground's true height, as the snow's tracks are (snow-tracks.ts). */
const LIFT = 0.2, SEEN = LIFT * 0.95;
/** u inside its edge a mark comes to its full strength: the shader frays it over that width. */
const SOFT = 1.5;
/** u round the camera's middle that marks are kept for. */
export const KEPT = SIDE / 2 - 2;
export type Mark = 'burnt' | 'frost' | 'bloom' | 'torn';

const noise = new THREE.DataTexture((() => { const d = new Uint8Array(64 * 64 * 4); let h = 7; for (let i = 0; i < d.length; i++) { h = (Math.imul(h, 1103515245) + 12345) >>> 0; d[i] = h >>> 20; } return d; })(), 64, 64);
Object.assign(noise, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });

const LOOK = /* glsl */ `
uniform sampler2D mkNoise;
// four soft noises at once, 0 to 1 (the ground's lwN, looked up)
vec4 mkN(vec2 x) { vec2 i = floor(x), f = x - i; return textureLod(mkNoise, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 64.0, 0.0); }
// bare earth, the land's own tile once (groundEarthT lays it six times over and mixes, which took a third of a mark's time)
vec3 mkEarth(vec2 p) { return (grLand > 0.5 ? landT(grLand < 1.5 ? 2.0 : 0.0, p, 4.5) : textureGrad(grEarth, p / grEarthS, grDx / grEarthS, grDy / grEarthS).rgb) * vec3(1.05, 0.95, 0.80); }
float mkAsh = 0.0, mkIce = 0.0;   // how burnt and how frosted this pixel came out
vec4 markLook(vec2 p) {
  // (read a little beside itself, this way and that, so that no edge runs clean)
  vec4 na = mkN(p * 1.4), nb = mkN(p * 4.7 + 13.0);
  vec2 wob = (na.xy - 0.5) * 1.1 + (nb.xy - 0.5) * 0.45;
  vec4 m = textureLod(mkTex, (p + wob) / ${SIDE.toFixed(1)}, 0.0);
  bool blown = false;
  for (int i = 0; i < ${BLOW.max}; i++) { vec2 v = p - mkBlow[i].xy; if (mkBlow[i].w > 0.0 && dot(v, v) < mkBlow[i].z * mkBlow[i].z) blown = true; }
  if (!blown && m.r + m.g + m.b + m.a < 0.01) return vec4(0.0);
  vec4 s = grBand(p, 0.0), dt = grBand(p, 1.0);
  // how much grass there is here to mark: none on a road, bare earth or paving, or in water
  float grass = grOn > 0.5 ? (1.0 - smoothstep(0.3, 0.75, max(s.r, max(dt.a, dt.r)))) * smoothstep(0.03, 0.16, s.a) : 0.0;
  float snow = grLand > 1.5 ? smoothstep(0.02, 0.14, snowF(p + vec2(0.0, 0.3)).x) : 0.0;
  // blades, short and upright as the camera sees them
  vec4 nc = mkN(p * vec2(17.0, 6.0) + 2.0 * na.z);
  float blade = nc.x * 0.55 + mkN(p * vec2(34.0, 12.0) + 5.0).x * 0.45;
  // frayed: long tongues and tufts at the edge, never a circle
  float rag = (na.w - 0.5) * 0.75 + (nb.z - 0.5) * 0.45 + (nc.y - 0.5) * 0.30;
  vec3 c = vec3(0.0); float a = 0.0;
  // a blow: the grass lies outward in long combed strokes round where it struck, till it gets up
  if (blown) for (int i = 0; i < ${BLOW.max}; i++) {
    vec4 b = mkBlow[i]; if (b.w <= 0.0) continue;
    vec2 v = p - b.xy; float d = length(v), e = d / b.z; if (e > 1.0) continue;
    float t = mkAge[i] - d / ${BLOW.runs.toFixed(1)}; if (t <= 0.0) continue;
    float an = atan(v.y, v.x), k = b.w * smoothstep(0.0, 0.07, t) * exp(-max(0.0, t - 1.2) * 0.9) * (1.0 - smoothstep(0.62, 0.98, e + rag * 0.25)) * grass * (1.0 - snow);
    // (whole turns of the noise's 64, so that the strokes meet behind)
    float comb = mkN(vec2(an * 20.372 + 40.0, d * 1.1)).x * 0.6 + mkN(vec2(an * 40.744 + 90.0, d * 1.9)).x * 0.4;
    vec3 lie = (grLand > 1.5 ? vec3(0.42, 0.31, 0.13) : grLawnMean * vec3(0.98, 1.0, 0.95)) * mix(0.6, 1.8, smoothstep(0.25, 0.75, comb));
    c = mix(c, lie, k); a = max(a, 0.64 * k);
  }
  // Life: thick young grass, and flowers in it
  float life = smoothstep(0.16, 0.42, m.b + rag * 0.7 * smoothstep(0.0, 0.25, m.b)) * grass * (1.0 - snow);
  if (life > 0.0) {
    vec3 g = grLawnMean * vec3(1.05, 1.55, 0.9) * mix(0.55, 1.45, smoothstep(0.2, 0.8, blade));
    vec4 f = grFlowers(p, 0.36, 0.30, 0.05 + 0.34 * smoothstep(0.35, 0.7, mkN(p * 0.9 + 31.0).x), vec3(0.96, 0.95, 0.88), 61.0), y = grFlowers(p, 0.47, 0.27, 0.04 + 0.26 * smoothstep(0.4, 0.75, mkN(p * 0.7 + 71.0).x), vec3(0.98, 0.80, 0.26), 83.0);
    g = mix(g, y.rgb * 0.92, y.a); g = mix(g, f.rgb * 0.92, f.a);
    float la = max(0.62 * life, max(f.a, y.a) * smoothstep(0.3, 0.8, life));
    c = mix(c, g, la); a = max(a, la);
  }
  // Fire: black stubble, brown where it stopped; on bare ground only soot; snow it melts to dark wet earth inside a rim of slush
  if (m.r > 0.01) {
    // (straw first, then brown, then black, each tuft in its own time)
    float h = m.r + rag * (0.62 - 0.3 * snow) * smoothstep(0.0, 0.3, m.r), on = smoothstep(0.58, 0.80, h), brown = smoothstep(0.30, 0.56, h), rim = smoothstep(0.05, 0.30, h);
    vec3 stub = mix(vec3(0.026, 0.024, 0.023), vec3(0.080, 0.076, 0.072), smoothstep(0.35, 0.85, blade)) * (0.8 + 0.5 * mkN(p * 0.7 + 9.0).x) * (grLand > 1.5 ? vec3(1.0) : vec3(0.62, 0.72, 0.76));   // (cool, since the green country's gold light turns a plain black brown)
    vec3 straw = mix(grLawnMean, vec3(0.30, 0.215, 0.085), 0.8) * mix(0.55, 1.3, blade);
    vec3 burnt = mix(mix(straw, vec3(0.115, 0.078, 0.040) * mix(0.55, 1.35, blade), brown), stub, on);
    float ba = mix(mix(0.62 * rim * smoothstep(0.1, 0.7, blade + 0.45 * rim), 0.84, brown), 0.93, on) * mix(0.42 * on, 1.0, grass);
    if (snow > 0.0) {
      vec3 wet = mkEarth(p) * vec3(0.72, 0.60, 0.50), slush = vec3(0.52, 0.64, 0.84) * mix(0.75, 1.1, blade);
      burnt = mix(burnt, mix(slush, wet, brown), snow); ba = mix(ba, max(brown, 0.9 * rim), snow);
    }
    c = mix(c, burnt, ba); a = max(a, ba); mkAsh = 0.95 * on * (1.0 - snow);
  }
  // Earth: turf torn open
  if (m.a > 0.01) {
    float on = smoothstep(0.34, 0.48, m.a + rag * 0.9 * smoothstep(0.0, 0.25, m.a)) * grass;
    if (on > 0.0) {
      vec3 e = mkEarth(p) * (grLand > 1.5 ? vec3(1.05) : vec3(0.28, 0.29, 0.30)) * mix(0.5, 1.15, smoothstep(0.35, 0.8, m.a * 0.35 + mkN(p * 3.1 + 17.0).x * 0.55));
      c = mix(c, e, on); a = max(a, on); mkAsh = mix(mkAsh, grLand > 1.5 ? 0.0 : 0.55, on);   // (the gold light would turn it to rust)
    }
  }
  // Cold: every blade white, and ferns of ice at the edge; snow only takes a crust
  if (m.g > 0.01) {
    float fern = abs(mkN(p * vec2(3.1, 2.3) + 21.0).x - 0.5) + abs(mkN(p * vec2(6.3, 4.9) + 5.0).x - 0.5) * 0.6;
    float h = m.g + rag * 0.8 * smoothstep(0.0, 0.25, m.g), on = max(smoothstep(0.22, 0.75, h), 0.8 * smoothstep(0.08, 0.28, h) * (1.0 - smoothstep(0.05, 0.10, fern)));
    vec3 ice = mix(vec3(0.38, 0.48, 0.60), vec3(0.54, 0.66, 0.82), smoothstep(0.2, 0.8, blade)) * (0.82 + 0.36 * smoothstep(0.25, 0.75, mkN(p * 0.55 + 40.0).x));
    float fa = on * mix(mix(0.42, 0.62 * mix(0.72, 1.0, smoothstep(0.2, 0.7, blade)), grass), 0.35, snow);
    c = mix(c, mix(ice, vec3(0.80, 0.90, 1.0), snow), fa); a = max(a, fa); mkIce = 0.85 * min(1.0, 2.0 * on); mkAsh *= 1.0 - on;
  }
  return vec4(c, a);
}
`;

const material = (tex: THREE.Texture): THREE.Material => {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false }); m.userData.lies = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, GROUND_U, MARKS_U, { mkTex: { value: tex }, mkNoise: { value: noise } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vMkP;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvMkP = position.xz - vec2(0.0, ${SEEN.toFixed(3)});`);   // (each point shows the ground that the camera sees behind it)
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vMkP;\n${groundGlsl()}\n${MARKS_GLSL}\n${MARKED_GLSL}\n${LOOK}`)
      .replace('#include <map_fragment>', `grDx = dFdx(vMkP); grDy = dFdy(vMkP);
        vec4 mk = markLook(vMkP); if (mk.a < 0.01) discard;
        diffuseColor = mk;`)
      .replace('#include <opaque_fragment>', 'outgoingLight = frosty(ashen(outgoingLight, mkAsh), mkIce);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => `spell-marks-4${groundKey()}`;
  return m;
};

/** Whether the land being drawn takes marks: open country, whatever kind. */
export const takesMarks = (): boolean => GROUND_U.grCountry.value > 0.5 && GROUND_U.grOn.value > 0.5;

const AT: Record<Mark, number> = { burnt: 0, frost: 1, bloom: 2, torn: 3 };
/** How much of a mark (of the whole, a second) comes up where it is laid, and goes where another undoes it: grass dries, browns and only then chars; turf is torn at once. */
const COMES: readonly number[] = [0.36, 0.55, 0.6, 8], GOES: readonly number[] = [0.7, 0.9, 0.8, 0.8];
/** s between two steps of that. */
const EASES = 0.1;
/** What each mark takes away of the others where it lies: Fire thaws and burns flowers, Cold kills them, Life mends all. */
const UNDOES: Record<Mark, readonly number[]> = { burnt: [0, 1, 1, 0], frost: [0, 0, 0.8, 0], bloom: [1, 1, 0, 1], torn: [0, 0, 1, 0] };

/** Where a mark goes: how far inside its edge a scene point lies (u, under 0 outside), and the box round it. */
export interface Shape { inside: (x: number, z: number) => number; x0: number; z0: number; x1: number; z1: number }
export const disc = (x: number, z: number, r: number): Shape => ({ inside: (a, b) => r - Math.sqrt((a - x) ** 2 + (b - z) ** 2), x0: x - r, z0: z - r, x1: x + r, z1: z + r });

export class SpellMarks extends GroundPicture {
  /** What was struck, and when (s on the sim's clock). */
  private blows: { key: string; x: number; z: number; r: number; k: number; t: number }[] = [];
  private cx = NaN; private cz = NaN;
  /** What the picture is on its way to, texel for texel, the squares of it that aren't there yet, and when (s) they last came nearer. */
  private readonly goal = new Uint8Array(TN * TN * 4);
  private readonly easing = new Set<number>();
  private eased = NaN;

  /** `height`: the drawn ground's height at a scene point. */
  constructor(height: (x: number, z: number) => number) { super('spell-marks', TK, SIDE, 4, LIFT, height, material); this.mesh.receiveShadow = true; cloudify(this.mesh); }

  override clear(): void { super.clear(); this.goal.fill(0); this.easing.clear(); this.eased = NaN; this.blows = []; this.cx = this.cz = NaN; MARKS_U.mkAt.value.w = 0; for (const b of MARKS_U.mkBlow.value) b.w = 0; }

  protected override blank(n: number): void {
    super.blank(n); this.easing.delete(n);
    const X = (n % SIDE) * TK, Z = Math.floor(n / SIDE) * TK;
    for (let j = 0; j < TK; j++) this.goal.fill(0, ((Z + j) * TN + X) * 4, ((Z + j) * TN + X + TK) * 4);
  }

  /** Bring the marks nearer to what was laid, by `s` seconds; Infinity: all the way. */
  ease(s: number): void {
    const up = COMES.map((v) => Math.max(1, Math.round(v * s * 255))), down = GOES.map((v) => Math.max(1, Math.round(v * s * 255)));
    workAdd('spell marks', this.easing.size * TK * TK);
    for (const n of this.easing) {
      const X = (n % SIDE) * TK, Z = Math.floor(n / SIDE) * TK;
      let left = false;
      for (let j = 0; j < TK; j++) for (let q = ((Z + j) * TN + X) * 4, e = q + TK * 4; q < e; q++) {
        const d = this.goal[q] - this.px[q];
        if (!d) continue;
        const c = q & 3, by = d > 0 ? Math.min(d, up[c]) : Math.max(d, -down[c]);
        this.px[q] += by; if (by !== d) left = true;
      }
      this.touch(n); if (!left) this.easing.delete(n);
    }
  }

  /** How strong a mark is at a scene point, 0 to 1. */
  at(x: number, z: number, m: Mark): number { return this.read(x, z, AT[m]); }

  /** Whether a scene point is near enough to what the camera looks at to be kept. */
  near(x: number, z: number): boolean { return Math.abs(x - this.cx) < KEPT && Math.abs(z - this.cz) < KEPT; }

  /**
   * Lay a mark, 0 to 1 strong, soft over `soft` u at its edge; it comes up there over the next seconds (ease). `dry`: whether a scene
   * point is ground and not water. `adds`: only this much more than what is laid there already, till it's `k` (a spray held on a spot).
   */
  lay(m: Mark, s: Shape, k: number, soft = SOFT, dry?: (x: number, z: number) => boolean, adds = 0): void {
    const c = AT[m], undo = UNDOES[m];
    const x0 = Math.max(s.x0, this.cx - KEPT), x1 = Math.min(s.x1, this.cx + KEPT), z0 = Math.max(s.z0, this.cz - KEPT), z1 = Math.min(s.z1, this.cz + KEPT);
    if (!(x0 < x1 && z0 < z1)) return;
    const i0 = Math.floor(x0 * TK), i1 = Math.ceil(x1 * TK), j0 = Math.floor(z0 * TK), j1 = Math.ceil(z1 * TK);
    workAdd('spell marks', (i1 - i0 + 1) * (j1 - j0 + 1));
    for (let Z = Math.floor(j0 / TK) - 1; Z <= Math.floor(j1 / TK + SEEN) + 1; Z++) for (let X = Math.floor(i0 / TK) - 1; X <= Math.floor(i1 / TK) + 1; X++)
      if (s.inside(X + 0.5, Z + 0.5) > -1.5 && this.near(X, Z)) { this.take(X, Z); this.easing.add(wrap(Z, SIDE) * SIDE + wrap(X, SIDE)); }   // (its corners are 0.71 from its middle, and the frayed edge runs out past the mark's own)
    for (let j = j0; j <= j1; j++) {
      const z = (j + 0.5) / TK, row = wrap(j, TN) * TN;
      for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) / TK, d = s.inside(x, z);
        if (d <= 0 || (dry && !dry(x, z))) continue;
        const q = (row + wrap(i, TN)) * 4, g = this.goal, full = k * Math.min(1, d / soft), on = adds ? Math.min(full, g[q + c] / 255 + adds) : full;
        if (on * 255 > g[q + c]) g[q + c] = on * 255;
        for (let u = 0; u < 4; u++) if (undo[u] && g[q + u] > 255 * (1 - on * undo[u])) g[q + u] = 255 * (1 - on * undo[u]);
      }
    }
  }

  /** A blow on the ground at a scene point: the plants lie down away from it, `r` u out, `k` 0 to 1 hard. `t`: s on the sim's clock. One with a key it knows is the same again (a step replayed). */
  blow(key: string, x: number, z: number, r: number, k: number, t: number): void {
    if (!this.near(x, z) || this.blows.some((b) => b.key === key)) return;
    this.blows.push({ key, x, z, r, k, t });
    if (this.blows.length > BLOW.max) this.blows.shift();
    // (the layer has to lie there for the grass to be drawn lying)
    const s = disc(x, z, r);
    for (let Z = Math.floor(s.z0); Z <= Math.floor(s.z1 + SEEN); Z++) for (let X = Math.floor(s.x0); X <= Math.floor(s.x1); X++) if (s.inside(X + 0.5, Z + 0.5) > -0.7 && this.near(X, Z)) this.take(X, Z);
  }

  /** Before a frame: where the camera looks (scene x, z), and the time (s) on the sim's clock. */
  sync(cx: number, cz: number, t: number): void {
    if (!(Math.abs(cx - this.cx) < 2 && Math.abs(cz - this.cz) < 2)) { this.cx = cx; this.cz = cz; this.drop(cx, cz, KEPT); }
    if (!(t >= this.eased - 1)) this.eased = t;   // (the first time, or the clock begun again)
    if (t - this.eased >= EASES) { if (this.easing.size) this.ease(Math.min(0.5, t - this.eased)); this.eased = t; }
    MARKS_U.mkTex.value = this.tex; MARKS_U.mkLow.value = this.low;
    MARKS_U.mkAt.value.set(this.cx, this.cz, KEPT - 1, this.squares ? 1 : 0);
    this.blows = this.blows.filter((b) => t - b.t < 6 && t >= b.t - 1);
    MARKS_U.mkBlow.value.forEach((v, i) => { const b = this.blows[i]; if (b) { v.set(b.x, b.z, b.r, b.k); MARKS_U.mkAge.value.setComponent(i, t - b.t); } else v.w = 0; });
  }
}
