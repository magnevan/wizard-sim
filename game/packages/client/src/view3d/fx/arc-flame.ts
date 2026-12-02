/**
 * The Flame arc (Lightning's held arc carrying Fire): Fire's look on Lightning's path, beat and chain (the second element
 * dominates). Concept: docs/reference/spell-concepts/arcs/arc-flame-1.jpg, pick 2 with its bottom row (4 to 6).
 *
 * Every bolt Lightning fires is drawn as a jagged bolt made of flame, on the very path Lightning's bolt would take
 * (`channel()` with the same seed and pieces). Each bolt is still: its shape is its seed's alone, only its heat changes.
 *
 * - **The strike** (`bolt()`, the newest bolt on a hop while it holds), by `mode` (default 3):
 *   - **3, painted licks:** a lean spine of burning gas with a white-yellow core carries the zigzag's straight runs; off
 *     each corner a painted flame lick (Fire's own `licks` sheet, the spray's and floor's material) flares along the first
 *     part of the next run; two or three corners throw a big lick out to the side and up. The bolt's angles read through
 *     the flame (licks laid along whole runs read as a row of curls, a ribbon).
 *   - **1, gas sheath:** the spine is a full sheath of burning gas, orange to deep red outward, its edges torn into spikes
 *     and broken soot accents; short tongues off the kinks and fat ones at two or three.
 *   - **2, tongue chain:** two procedural tongues to a run, licking forward to alternate sides (reads as loose flakes).
 *   In all: forks toward the body (more with Lightning's runes; mode 3 gives them licks too); a burst of flame on the
 *   body and a flare at the staff; warm light at both.
 * - **What it leaves** (`trail()`, every bolt fired within trailLife): the licks (or sheath) shrinking, reddening and
 *   going out in about 0.1 s; an ember-red afterimage of the path in a deep red band (never brown: a dark band read as a
 *   thin brown thread), cooling over `afterLife`; molten embers (a hot head in a deep red rim, so they show on sand) spat
 *   off the kinks, the hit and where a fork met the floor, falling (the only moving part); forks to the floor (a quarter of
 *   bolts at two runes in all, nearly every bolt at four), orange-red where they land, leaving red-hot cracks with no halo,
 *   cooling to a dim red, gone over `crackLife`; now and then a thread of smoke off a crack or the hit, leaning as it
 *   climbs so the camera above sees its length, thin at its root.
 * - **Chain hops** (body to body) are thinner and plainer: no forks or big licks, a smaller burst.
 *
 * More Lightning (n) thickens the core and adds forks; more Fire (carry) adds flame volume, licks and embers. Colours
 * are Fire's ramp (white-yellow to deep red) and near-black soot; no violet. Contrast on pale sand comes from the deep
 * red rims and soot accents, not from brightness. Everything is a pure function of the bolt's seed and age, so rollback
 * and frozen frames draw the same. All parts are camera-facing (cracks: flat) quads in one draw, blended premultiplied
 * (light added, soot darkening), drawn in layers: cracks, smoke, afterimages, flame, embers. Knobs: `3d.arc.flame.*`
 * (below). Round combo-13's record: docs/reference/spell-critiques/2026-12-02-codex-arc-flame.md.
 */
import * as THREE from 'three';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import { channel, hash, segsFor, surface, type ArcHop, type ArcLook, type V3 } from './lightning';
import { knobUniforms } from './knobs3d';
import { getKnob } from '../../art/fx-knobs';
import { HASH, NOISE } from './glsl';
import { premulMaterial } from './particles';
import { FX_U } from './stage';
import { FIRE_TEX, SHEET_GLSL } from './fire-sheets';

const K = knobUniforms('3d.arc.flame', {
  uKMode: [3, { min: 1, max: 3, step: 1, help: 'the flame\'s structure: 1 a sheath of burning gas round the path, 2 a chain of tongues, 3 painted flame licks along it' }],
  uKCore: [1, { min: 0, max: 2, help: 'the white-yellow core along the bolt' }],
  uKFlame: [1, { min: 0.3, max: 2.5, help: 'how wide the flame round the core is (the sheath, the spine and the licks)' }],
  uKSpikes: [1, { min: 0, max: 2, help: 'how far the sheath\'s edges tear into spikes' }],
  uKSoot: [1, { min: 0, max: 2, help: 'the dark soot at the flame\'s thin edges' }],
  uKTongues: [1, { min: 0, max: 2.5, help: 'mode 1: tongues of flame off the kinks as a bolt strikes (chance and length)' }],
  uKFlare: [1, { min: 0, max: 2, help: 'the big tongues or licks of flame at two or three of the kinks (size)' }],
  uKBranches: [1, { min: 0, max: 3, help: 'forks off the bolt toward the body (by Lightning runes)' }],
  uKBurst: [1, { min: 0, max: 2.5, help: 'the burst of flame on the body and the flare at the staff' }],
  uKAfter: [1, { min: 0, max: 2.5, help: 'the dim red afterimage of the path, cooling' }],
  uKAfterLife: [0.4, { min: 0.05, max: 1, step: 0.01, help: 'seconds the afterimage takes to fall to about a third' }],
  uKEmbers: [1, { min: 0, max: 3, help: 'molten embers spat off the kinks and the hit (by Fire runes)' }],
  uKCracks: [1, { min: 0, max: 3, help: 'chance of a fork to the floor, leaving ember-lit cracks (by runes)' }],
  uKCrackLife: [2, { min: 0.3, max: 6, step: 0.1, help: 'seconds the cracks take to cool and go' }],
  uKSmoke: [1, { min: 0, max: 3, help: 'thin threads of smoke rising off the cracks and the hit' }],
  uKLight: [1, { min: 0, max: 3, help: 'the warm light at the hit and the staff' }],
});

/** Lightning's own knobs, read so the path and the strike match its bolts. */
const lk = (id: string, d: number): number => getKnob(`3d.lightning.bolts.${id}`)?.v ?? d;

/** Kinds of piece, as the shader tells them apart (aX.x). */
const M = { flame: 0, tongue: 1, ember: 2, after: 3, smoke: 4, crack: 5, lick: 6 } as const;
/** Layers, drawn in this order (premultiplied blending is order-dependent). */
const LAYERS = 5;
const L_CRACK = 0, L_SMOKE = 1, L_AFTER = 2, L_FLAME = 3, L_EMBER = 4;
const CAP = 2400;   // pieces per layer
const FLOATS = 14;  // a(3) b(3) w(4) x(4)

const VERT = /* glsl */ `
in vec3 aA, aB; in vec2 aC; in vec4 aW, aX;
out float vAlong, vAcross, vLen, vHalf, vViewZ;
out vec4 vW, vX; out vec3 vWp;
void main() {
  vec3 d = aB - aA; float len = length(d); vec3 dir = len > 1e-5 ? d / len : vec3(1.0, 0.0, 0.0);
  float H = aW.x;
  float along = mix(-H, len + H, aC.x);
  vec3 p = aA + dir * along, side;
  if (aX.x > 4.5 && aX.x < 5.5) side = normalize(vec3(-dir.z, 0.0, dir.x));   // a crack lies flat on the floor
  else { side = cross(dir, normalize(cameraPosition - p)); float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(0.0, 1.0, 0.0); }
  vec3 wp = p + side * aC.y * H;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vAlong = along; vAcross = aC.y * H; vLen = len; vHalf = H; vViewZ = mv.z; vW = aW; vX = aX; vWp = wp;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
#include <packing>
uniform sampler2D uDepth, uLicks; uniform vec2 uRes; uniform float uNear, uFar;
${K.glsl}
${HASH}
${NOISE}
${SHEET_GLSL}
in float vAlong, vAcross, vLen, vHalf, vViewZ;
in vec4 vW, vX; in vec3 vWp;
out vec4 fxColor;
// Fire's gas ramp (beam-fire.ts): 0 hottest .. 1 going out
vec3 gasRamp(float h) {
  h = clamp(h, 0.0, 1.0);
  vec3 c0 = vec3(2.1, 1.35, 0.35), c1 = vec3(1.7, 0.62, 0.05), c2 = vec3(1.1, 0.22, 0.015), c3 = vec3(0.35, 0.025, 0.004), c4 = vec3(0.025, 0.004, 0.002);
  if (h < 0.2) return mix(c0, c1, h / 0.2);
  if (h < 0.45) return mix(c1, c2, (h - 0.2) / 0.25);
  if (h < 0.7) return mix(c2, c3, (h - 0.45) / 0.25);
  return mix(c3, c4, (h - 0.7) / 0.3);
}
void main() {
  if (vX.x > 5.5) {
    // a painted lick (the licks sheet, 4 x 4 flames on black): its base at the piece's start, its tip at the end; a broken
    // soot-dark rim round it (the lick drawn a little larger, darkened) for its edge on a pale floor
    float v = vAlong / max(vLen, 1e-3), u = 0.5 + 0.5 * vAcross / vHalf;
    if (v < 0.0 || v > 1.0) discard;
    float age = vX.y, k = vW.y, seed = vW.w, pick = vX.w;
    u += 0.025 * sin(age * 31.0 + seed * 3.7 + v * 6.0) * v;   // the tip flickers, the base holds
    vec2 q = vec2(u, mix(0.06, 0.97, v));
    vec3 t = sheetCell(uLicks, q, pick, step(0.5, fract(seed * 0.37)), 4.0, 4.0);
    vec3 to = sheetCell(uLicks, vec2(0.5, 0.5) + (q - vec2(0.5, 0.5)) * vec2(0.82, 0.93), pick, step(0.5, fract(seed * 0.37)), 4.0, 4.0);
    float lum = max(t.r, max(t.g, t.b)), a = smoothstep(0.04, 0.32, lum);
    float ao = smoothstep(0.04, 0.32, max(to.r, max(to.g, to.b)));
    float rim = max(0.0, ao - a) * min(uKSoot, 1.5) * (0.45 + 0.55 * vnoise3(vec3(u * 9.0, v * 7.0, seed)));
    t *= mix(vec3(1.0), vec3(0.95, 0.42, 0.22), vX.z);   // burning out: reddening
    vec4 c = vec4(t * 1.5 * a + vec3(0.08, 0.012, 0.004) * rim, max(a, rim * 0.8)) * k;
    if (c.a < 0.003) discard;
    float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
    fxColor = c * clamp((scene + vViewZ) / 0.2, 0.0, 1.0);
    return;
  }
  if (vLen > 1e-4 && vAlong > vLen) discard;
  float o = vAlong < 0.0 ? -vAlong : max(vAlong - vLen, 0.0);
  float r = length(vec2(vAcross, o)), s = r / vHalf;
  if (s >= 1.0) discard;
  float mode = vX.x, age = vX.y, heat = vX.z, ex = vX.w;
  // a piece of a line: its end is cut square and its start only reaches back a wedge (the outer side of a kink), so the
  // pieces of a path barely overlap and their joints don't show as rings
  if (vLen > 1e-4 && mode != 4.0 && vAlong < -abs(vAcross) * 0.7) discard;
  float k = vW.y, A = vW.z + clamp(vAlong, 0.0, vLen), seed = vW.w;
  vec4 c = vec4(0.0);
  if (mode < 1.5) {
    // burning gas round the line, its edges torn into sharp spikes (along the path; round a dot), boiling in place
    bool dot_ = vLen < 1e-4;
    float side = vAcross >= 0.0 ? 1.0 : -1.0;
    float coord = dot_ ? atan(vAcross, vAlong) * 2.2 : A * 9.0;
    float n1 = vnoise3(vec3(coord, side * 3.7 + seed * 0.37, age * 14.0));
    // some stretches flare big, others run thin, so the spikes never read as a row of even teeth
    // and the flame gathers at the kinks (a piece's ends), the stretches between run lean, so the silhouette stays a bolt's
    float kink = dot_ ? 1.0 : max(1.0 - smoothstep(0.0, 0.35, vAlong), 1.0 - smoothstep(0.0, 0.35, vLen - vAlong));
    float env = dot_ ? 1.0 : (0.3 + 0.9 * vnoise3(vec3(A * 1.6, seed * 0.23 + side * 1.9, 3.0))) * mix(0.45, 1.35, kink);
    float sp = pow(clamp((n1 - 0.3) / 0.7, 0.0, 1.0), 1.4) * env;
    float fine = fbm3(vWp * 8.0 + vec3(seed * 0.13, -age * 8.0, seed * 0.07));
    float rf;
    if (mode > 0.5) {   // a tongue: narrowing to its tip
      float q = clamp(vAlong / max(vLen, 1e-3), 0.0, 1.0);
      rf = (0.6 + 0.7 * (fine - 0.5)) * (1.0 - 0.85 * q);
    } else rf = 0.3 * (0.5 + 0.8 * env) + 0.55 * sp * uKSpikes + 0.4 * (fine - 0.5);
    rf = min(max(rf, 0.02), 1.0);
    float d = 1.0 - s / rf;
    if (d > 0.0 && mode > 0.5) {
      // a tongue: the hottest yellow-orange on one lip (which side is the seed's), a deeper orange pocket inside it, the
      // other lip dimmer, going red to soot only at its torn tip
      float q = clamp(vAlong / max(vLen, 1e-3), 0.0, 1.0);
      float hot = (vAcross >= 0.0) == (fract(seed * 0.618) < 0.5) ? 1.0 : 0.0;
      float lip = smoothstep(0.04, 0.14, d) * (1.0 - smoothstep(0.3, 0.55, d));
      float tip = smoothstep(0.45, 0.95, q);
      float h = mix(mix(0.36, 0.42, fine), mix(0.3, 0.06, hot), lip) + heat + tip * 0.55;
      float a = smoothstep(0.0, 0.05, d) * k * mix(0.9, 1.0, lip);
      vec3 em = gasRamp(h) * mix(1.25, 1.8, lip * hot);
      vec3 soot = vec3(0.07, 0.01, 0.004) * (1.0 - smoothstep(0.04, 0.14, d)) * tip;
      c = vec4((em * smoothstep(0.03, 0.12, d) * (1.0 - 0.6 * tip * (1.0 - lip)) + soot) * a, a);
    } else if (d > 0.0) {
      // dense burning gas: yellow-orange inside going deep red outward, licked through with darker red where the gas
      // thins (it boils); outside it a band of soot-dark red, broken by noise into accents, that gives it its edge on a
      // pale floor (a see-through interior washed out at the game camera); the white-hot spine is the core's own
      float sootN = smoothstep(0.3, 0.6, vnoise3(vec3(A * 4.0, side * 2.3 + seed * 0.17, age * 5.0)));
      float glowIn = smoothstep(0.1, 0.36, d);
      float h = 0.05 + (1.0 - d) * 0.7 + heat + 0.22 * smoothstep(0.45, 0.75, fine) * glowIn;
      vec3 em = gasRamp(h) * glowIn;
      vec3 soot = vec3(0.09, 0.012, 0.004) * (1.0 - glowIn);
      float a = smoothstep(0.0, 0.06, d) * k * mix(mix(0.25, 0.8, sootN) * min(uKSoot, 1.5), 1.0, glowIn);
      c = vec4((em * 1.6 + soot) * a, a);
    }
    // the white-yellow core (its half-width ex, u)
    if (ex > 0.0) {
      float cc = exp(-(r / ex) * (r / ex) * 1.6) * k * uKCore;
      c.rgb += vec3(2.6, 2.0, 0.9) * cc; c.a = max(c.a, min(cc, 1.0) * 0.85);
    }
  } else if (mode < 2.5) {
    // an ember: a molten spark, yellow-white going red as it cools
    // a hot point in a deep red rim, so it shows on the pale sand as well as on dark ground
    float g = exp(-s * s * 9.0), rim = exp(-s * s * 3.5);
    vec3 col = mix(vec3(3.4, 2.1, 0.6), vec3(1.3, 0.2, 0.03), heat);
    c = vec4((col * g + vec3(0.35, 0.03, 0.005) * (rim - g)) * k, rim * k * 0.85);
  } else if (mode < 3.5) {
    // the afterimage: a red-hot thread of the path in a band of soot, cooling unevenly (the soot gives it its contrast
    // on pale ground)
    float line = exp(-s * s * 7.0), band = exp(-s * s * 2.2);
    float un = 0.55 + 0.45 * vnoise3(vec3(A * 1.7, seed * 0.31, 0.5));
    vec3 col = mix(vec3(1.6, 0.2, 0.03), vec3(0.85, 0.05, 0.012), heat);   // ember red from the first frame, never sandy
    // the band round it is a deep red, not a brown (a dark band read as a thin brown thread)
    // (no band round the glow left on the body: a dark disc there read as a blot)
    float bA = vLen < 1e-4 ? 0.0 : 0.3;
    c = vec4((col * line * un + vec3(0.3, 0.035, 0.008) * band * bA / 0.3) * k, (line * 0.8 * un + band * bA) * k);
  } else if (mode < 4.5) {
    // smoke: a thin dark thread
    float g = exp(-s * s * 2.0) * (0.55 + 0.45 * fbm3(vWp * 4.0 + vec3(0.0, -age * 1.5, seed)));
    float a = min(0.9, 1.5 * g) * k;
    c = vec4(vec3(0.04, 0.032, 0.027) * a, a);
  } else {
    // a crack in the paving: a dark line glowing orange inside, cooling; broken along its length
    float brk = smoothstep(0.22, 0.42, vnoise3(vec3(A * 3.2, seed * 0.29, 1.5)));
    float w = ex;   // the crack's own half-width as a share of the quad
    // one dark line with a thinner ember-lit thread down its middle (never two lines side by side)
    float dark = (1.0 - smoothstep(w * 0.3, w, s)) * brk;
    float hw = w * mix(0.6, 0.32, min(1.0, heat * 2.0)), hot = exp(-(s / hw) * (s / hw)) * brk;   // fresh: the glow fills the crack
    float glowK = pow(1.0 - heat, 3.0);
    vec3 col = mix(vec3(2.2, 0.5, 0.06), vec3(1.4, 0.12, 0.02), heat);   // red-hot, never a pale hairline
    float a = dark * 0.9 * k;
    // the embers left in it: a dim red glow that outlasts the bright one
    float emb = 0.45 * (1.0 - smoothstep(0.35, 1.0, heat)) * hot;
    c = vec4(vec3(0.03, 0.018, 0.012) * a + vec3(1.4, 0.12, 0.02) * emb * k + col * hot * glowK * k, a);
    fxColor = c; return;
  }
  if (c.a < 0.003 && c.r + c.g + c.b < 0.003) discard;
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  fxColor = c * clamp((scene + vViewZ) / 0.2, 0.0, 1.0);
}`;

/** The frame's pieces, gathered per layer and written into one draw in layer order. */
class FlameBatch {
  readonly mesh: THREE.Mesh;
  private a = new Float32Array(CAP * LAYERS * 4 * 3); private b = new Float32Array(CAP * LAYERS * 4 * 3);
  private w = new Float32Array(CAP * LAYERS * 4 * 4); private x = new Float32Array(CAP * LAYERS * 4 * 4);
  private lay = Array.from({ length: LAYERS }, () => new Float32Array(CAP * FLOATS));
  private cnt = new Array<number>(LAYERS).fill(0);
  constructor() {
    const N = CAP * LAYERS, g = new THREE.BufferGeometry(), c = new Float32Array(N * 4 * 2), idx = new Uint32Array(N * 6);
    for (let i = 0; i < N; i++) {
      c.set([0, -1, 1, -1, 1, 1, 0, 1], i * 8);
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 4 * 3), 3));
    g.setAttribute('aA', new THREE.BufferAttribute(this.a, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aB', new THREE.BufferAttribute(this.b, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aC', new THREE.BufferAttribute(c, 2));
    g.setAttribute('aW', new THREE.BufferAttribute(this.w, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aX', new THREE.BufferAttribute(this.x, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...FX_U, ...K.u, uSeed: { value: 0 }, uLicks: { value: FIRE_TEX.licks } }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.name = 'arc.flame';   // ?fxoff= (view3d/fx-off.ts)
  }
  begin(): void { this.cnt.fill(0); }
  /** One piece: a line p to q (a dot if they meet), `half` u its quad's half-width, `k` its strength. */
  seg(layer: number, p: V3, q: V3, half: number, k: number, along: number, seed: number, mode: number, age: number, heat: number, ex: number): void {
    const n = this.cnt[layer];
    if (n >= CAP || k <= 0.003 || half <= 0) return;
    this.lay[layer].set([p[0], p[1], p[2], q[0], q[1], q[2], half, k, along, seed % 1000, mode, age, heat, ex], n * FLOATS);
    this.cnt[layer] = n + 1;
  }
  end(): void {
    let o = 0;
    for (let l = 0; l < LAYERS; l++) {
      const src = this.lay[l];
      for (let i = 0; i < this.cnt[l]; i++, o++) {
        const f = i * FLOATS;
        for (let v = 0; v < 4; v++) {
          const j = o * 4 + v;
          this.a.set(src.subarray(f, f + 3), j * 3); this.b.set(src.subarray(f + 3, f + 6), j * 3);
          this.w.set(src.subarray(f + 6, f + 10), j * 4); this.x.set(src.subarray(f + 10, f + 14), j * 4);
        }
      }
    }
    const g = this.mesh.geometry;
    for (const k of ['aA', 'aB', 'aW', 'aX']) g.attributes[k].needsUpdate = true;
    g.setDrawRange(0, o * 6);
    this.mesh.visible = o > 0;
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

const dist = (p: V3, q: V3): number => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
const lerp3 = (p: V3, q: V3, s: number): V3 => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, p[2] + (q[2] - p[2]) * s];
const norm = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** A hop's shape, as Lightning would draw its bolt, and what grows off it: all from its seed. */
interface Shape { pts: V3[]; len: number; hit: V3; f: number; n: number; c: number; forks: { p: V3; q: V3; seed: number }[]; floor: { p: V3; q: V3; seed: number }[] }

export class FlameArc implements ArcLook {
  readonly group = new THREE.Group();
  private B = new FlameBatch();
  private lights: SpellLights | null = null;
  constructor(readonly heightAt: HeightAt) { this.group.add(this.B.mesh); }

  /** Long enough for the cracks to cool and the smoke to go. */
  get trailLife(): number { return Math.max(1.3, K.k.uKCrackLife.v + 0.1, 2.1); }

  begin(_t: number, lights: SpellLights | null): void { this.lights = lights; this.B.begin(); }
  end(): void { this.B.end(); }
  reset(): void { this.B.begin(); this.B.end(); }
  dispose(): void { this.B.dispose(); }

  private shape(h: ArcHop): Shape {
    const jag = lk('jag', 1.4), len = dist(h.a, h.b);
    // Lightning's own path: the bolt from the staff, or a chain link's plainer one
    const pts = h.fromStaff ? channel(h.a, h.b, h.seed, segsFor(len), 0.08 * jag) : channel(h.a, h.b, h.seed, 4, 0.05 * jag);
    const f = h.fromStaff ? 1 : 0.6 * Math.pow(0.7, Math.max(0, h.link - 1));
    const n = Math.min(Math.max(1, h.n), 4), c = Math.min(Math.max(1, h.carry), 4);
    const at = (s: number): V3 => {
      const x = s * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(x));
      return lerp3(pts[i], pts[i + 1], x - i);
    };
    const dx = h.b[0] - h.a[0], dz = h.b[2] - h.a[2], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
    const forks: Shape['forks'] = [], floor: Shape['floor'] = [];
    if (h.fromStaff) {
      // forks gathered toward the body, more with Lightning's runes
      const m = Math.round(((n >= 2 ? n - 1 : 0) + (hash(h.seed + 71) < 0.5 ? 1 : 0)) * K.k.uKBranches.v);
      for (let j = 0; j < m; j++) {
        const sd = h.seed + j * 9.1 + 500, p = at(0.4 + 0.5 * hash(h.seed + j * 4.7));
        const turn = (hash(sd) < 0.5 ? -1 : 1) * (0.4 + 0.6 * hash(sd + 1)), fl = Math.min(1.3, len * (0.12 + 0.15 * hash(sd + 2)));
        const co = Math.cos(turn), sn = Math.sin(turn);
        forks.push({ p, q: [p[0] + (ux * co - uz * sn) * fl, p[1] - fl * (0.15 + 0.3 * hash(sd + 3)), p[2] + (ux * sn + uz * co) * fl], seed: sd });
      }
      // forks to the floor, from about three runes in all (the cracks they leave)
      const T = n + c, pf = Math.min(1, 0.25 * (T - 1) * K.k.uKCracks.v), m2 = (hash(h.seed + 81) < pf ? 1 : 0) + (T >= 4 && hash(h.seed + 82) < pf * 0.5 ? 1 : 0);
      for (let j = 0; j < m2; j++) {
        const sd = h.seed + j * 13.3 + 900, p = at(0.45 + 0.45 * hash(sd));
        const sideOff = (hash(sd + 1) < 0.5 ? -1 : 1) * (0.35 + 0.7 * hash(sd + 2)), fwd = 0.6 * (hash(sd + 3) - 0.3);
        const qx = p[0] - uz * sideOff + ux * fwd, qz = p[2] + ux * sideOff + uz * fwd;
        floor.push({ p, q: [qx, this.heightAt(qx, qz) + 0.03, qz], seed: sd });
      }
    }
    return { pts, len, hit: surface(h.b, h.a), f, n, c, forks, floor };
  }

  /** A line of flame along pts: the sheath (half-width R) round a core (half-width core, 0 for none). */
  private flameLine(pts: V3[], R: number, core: number, k: number, seed: number, age: number, heat: number, layer = L_FLAME, mode: number = M.flame): void {
    let along = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      this.B.seg(layer, pts[i], pts[i + 1], R, k, along, seed, mode, age, heat, core);
      along += dist(pts[i], pts[i + 1]);
    }
  }

  /** A tongue of flame from p, `len` u toward dir, in two kinked pieces. */
  private tongue(p: V3, dir: V3, len: number, R: number, seed: number, age: number, heat: number): void {
    if (len < 0.02) return;
    const m: V3 = [p[0] + dir[0] * len * 0.5 + (hash(seed) - 0.5) * len * 0.3, p[1] + dir[1] * len * 0.5 + (hash(seed + 1) - 0.5) * len * 0.2, p[2] + dir[2] * len * 0.5 + (hash(seed + 2) - 0.5) * len * 0.3];
    const q: V3 = [p[0] + dir[0] * len, p[1] + dir[1] * len, p[2] + dir[2] * len];
    this.B.seg(L_FLAME, p, m, R, 1, 0, seed, M.tongue, age, heat, 0);
    this.B.seg(L_FLAME, m, q, R * 0.7, 1, 0, seed + 3, M.tongue, age, heat + 0.1, 0);
  }

  /**
   * Structure 2: the bolt's flame as a chain of tongues, two to a stretch, each licking forward along the bolt and out to
   * alternate sides, overlapping into one jagged line of flame round the lean spine.
   */
  private tongueChain(pts: V3[], R: number, seed: number, age: number, hold: number, c: number, f: number): void {
    const grow = Math.min(1, 0.6 + age / 0.03) * (1 - 0.4 * smooth(0.07, hold, age));
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], sl = dist(a, b);
      if (sl < 0.05) continue;
      const d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), px = -d[2], pz = d[0];
      for (let j = 0; j < 2; j++) {
        const sd = seed * 1.7 + i * 7.3 + j * 3.1, s0 = j === 0 ? 0.05 + 0.15 * hash(sd) : 0.45 + 0.2 * hash(sd);
        const side = ((i + j) % 2 === 0 ? 1 : -1) * (0.35 + 0.45 * hash(sd + 1));
        const dir = norm([d[0] + px * side, d[1] + 0.35, d[2] + pz * side]);
        const L = sl * (0.55 + 0.35 * hash(sd + 2)) * (1 + 0.12 * (c - 1)) * grow;
        this.tongue(lerp3(a, b, s0), dir, L, R * (0.75 + 0.3 * hash(sd + 3)) * Math.sqrt(f), sd, age, 0.06);
      }
    }
  }

  /**
   * Structure 3: Fire's own painted flame licks (the `licks` sheet) laid along the bolt, one to a stretch, its base at a
   * kink and its tip toward the next, and a bigger one standing out from two or three of the kinks.
   */
  private lickChain(pts: V3[], R: number, seed: number, age: number, grow: number, c: number, f: number, staff: boolean, k = 1, heat = 0): void {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], sl = dist(a, b);
      if (sl < 0.05) continue;
      // a lick flares off each corner along the first part of the stretch after it; the rest of the stretch is the spine's
      // straight run, so the eye follows sharp changes of direction through the flame rather than a row of curls
      const sd = seed * 1.9 + i * 6.7, L = Math.min(sl * (0.62 + 0.2 * hash(sd)), 1.1) * grow;
      const d = norm([b[0] - a[0], b[1] - a[1] + 0.25 * sl, b[2] - a[2]]);
      const tip: V3 = [a[0] + d[0] * L, a[1] + d[1] * L, a[2] + d[2] * L];
      this.B.seg(L_FLAME, a, tip, Math.max(R * 0.8, L * 0.5) * (0.8 + 0.4 * hash(sd + 2)) * Math.sqrt(f), k, 0, sd, M.lick, age, heat, hash(sd + 1));
    }
    if (!staff) return;
    const nk = pts.length - 2, want = Math.min(nk, 2 + (hash(seed + 91) < 0.4 + 0.15 * c ? 1 : 0));
    for (let i = 1; i <= nk; i++) {
      const sd = seed * 2.1 + i * 5.3;
      if (hash(sd) >= want / nk) continue;
      const mid = lerp3(pts[i - 1], pts[i + 1], 0.5);
      let o: V3 = [pts[i][0] - mid[0], 0, pts[i][2] - mid[2]];
      if (Math.hypot(...o) < 0.03) o = [hash(sd + 1) - 0.5, 0, hash(sd + 2) - 0.5];
      o = norm(o); const dir = norm([o[0], 0.6, o[2]]);
      const L = (0.95 + 0.5 * hash(sd + 3)) * (1 + 0.15 * (c - 1)) * K.k.uKFlare.v * grow;
      const tip: V3 = [pts[i][0] + dir[0] * L, pts[i][1] + dir[1] * L, pts[i][2] + dir[2] * L];
      this.B.seg(L_FLAME, pts[i], tip, L * 0.58, k, 0, sd + 7, M.lick, age, heat, hash(sd + 4));
    }
  }

  /** The strike: the newest bolt on a hop while it holds at full strength. */
  bolt(h: ArcHop): void {
    const hold = lk('hold', 0.14);
    if (h.age >= hold) return;   // its burning-out and afterimage are trail()'s
    const S = this.shape(h), { pts, f, n, c } = S, age = h.age, q = age / Math.max(hold, 1e-3);
    // struck in wide and white-hot, settling over the hold
    const flare = 1 + 0.35 * (1 - Math.min(1, age / 0.04));
    const R = (0.36 + 0.06 * n + 0.1 * c) * K.k.uKFlame.v * f * flare;
    const core = (0.034 + 0.01 * (n - 1)) * (h.fromStaff ? 1 : 0.8) * flare;
    const mode = Math.round(K.k.uKMode.v);
    // 1: a sheath of burning gas round the path; 2 and 3: a lean spine, the flame being the tongues or licks along it
    this.flameLine(pts, mode === 1 ? R : R * 0.8, mode === 1 ? core : core * 1.25, 1, h.seed, age, 0.05 + 0.15 * q);
    if (mode === 2) this.tongueChain(pts, R, h.seed, age, hold, c, f);
    if (mode === 3) this.lickChain(pts, R, h.seed, age, Math.min(1, 0.6 + age / 0.03) * (1 - 0.25 * smooth(0.07, hold, age)), c, f, h.fromStaff);
    // tongues off the kinks, flaring and burning out within the hold
    const grow = Math.min(1, age / 0.03) * (1 - smooth(0.06, hold, age));
    const pT = mode === 1 ? Math.min(1, (0.4 + 0.12 * c) * K.k.uKTongues.v * (h.fromStaff ? 1 : 0.5)) : 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const sd = h.seed * 1.3 + i * 3.1;
      if (hash(sd) >= pT) continue;
      // outward from the bend, and up a little (flame climbs)
      const mid = lerp3(pts[i - 1], pts[i + 1], 0.5);
      let o: V3 = [pts[i][0] - mid[0], pts[i][1] - mid[1], pts[i][2] - mid[2]];
      if (Math.hypot(...o) < 0.03) o = [hash(sd + 1) - 0.5, 0, hash(sd + 2) - 0.5];
      o = norm(o); const dir = norm([o[0], o[1] + 0.6, o[2]]);
      const L = (0.18 + 0.28 * hash(sd + 3)) * (1 + 0.2 * (c - 1)) * f * K.k.uKTongues.v * grow;
      this.tongue(pts[i], dir, L, R * 0.85, sd, age, 0.1);
    }
    // two or three of the kinks flare into a fat tongue of flame, the lean stretches between them: the chunky flame that
    // gives the bolt its material at the game camera
    if (h.fromStaff && mode !== 3) {
      const nk = pts.length - 2, want = Math.min(nk, 2 + (hash(h.seed + 91) < 0.4 + 0.15 * c ? 1 : 0));
      for (let i = 1; i <= nk; i++) {
        const sd = h.seed * 2.1 + i * 5.3;
        if (hash(sd) >= want / nk) continue;
        const mid = lerp3(pts[i - 1], pts[i + 1], 0.5);
        let o: V3 = [pts[i][0] - mid[0], 0, pts[i][2] - mid[2]];
        if (Math.hypot(...o) < 0.03) o = [hash(sd + 1) - 0.5, 0, hash(sd + 2) - 0.5];
        o = norm(o); const dir = norm([o[0], 0.5, o[2]]);   // out to the side more than up, so the camera above sees its length
        const L = (0.45 + 0.35 * hash(sd + 3)) * (1 + 0.15 * (c - 1)) * K.k.uKFlare.v * Math.min(1, 0.6 + age / 0.03) * (1 - 0.5 * smooth(0.07, hold, age));
        this.tongue(pts[i], dir, L, R * 1.5 * K.k.uKFlare.v, sd + 7, age, 0.04);
      }
    }
    for (const fk of S.forks) {
      const fp = channel(fk.p, fk.q, fk.seed, 3, 0.18 * lk('jag', 1.4));
      this.flameLine(fp, R * 0.55, core * 0.55, 1 - 0.4 * q, fk.seed, age, 0.2);
      if (mode === 3) this.lickChain(fp, R * 0.6, fk.seed, age, Math.min(1, 0.6 + age / 0.03) * 0.8, c, f, false, 1 - 0.4 * q, 0.1);
    }
    // forks to the floor: orange-red, not pale, so where they land reads as heat on the paving
    for (const fl of S.floor) this.flameLine(channel(fl.p, fl.q, fl.seed, 3, 0.2 * lk('jag', 1.4)), R * 0.45, 0, 1, fl.seed, age, 0.45);
    // the burst of flame on the body, and a flare at the staff
    const bR = (0.3 + 0.08 * c) * K.k.uKBurst.v * (h.fromStaff ? 1 : 0.65) * (0.7 + 0.5 * Math.min(1, age / 0.05));
    this.B.seg(L_FLAME, S.hit, S.hit, bR, 1, 0, h.seed + 17, M.flame, age, 0.05 + 0.2 * q, 0.1 * K.k.uKBurst.v * (1 - 0.5 * q));
    for (let j = 0; j < (h.fromStaff ? 3 + Math.min(c, 3) : 2); j++) {
      const sd = h.seed + j * 5.9 + 40, th = hash(sd) * Math.PI * 2;
      this.tongue(S.hit, norm([Math.cos(th) * 0.6, 0.8 + hash(sd + 1), Math.sin(th) * 0.6]), bR * (0.9 + 0.9 * hash(sd + 2)) * grow, bR * 0.5, sd, age, 0.1);
    }
    if (h.fromStaff) this.B.seg(L_FLAME, h.a, h.a, 0.16 * K.k.uKBurst.v, 1, 0, h.seed + 23, M.flame, age, 0.1, 0.06 * K.k.uKBurst.v);
    const Lk = K.k.uKLight.v;
    this.lights?.add(S.hit[0], S.hit[1] + 0.3, S.hit[2], 0xff8a30, (7 + 2.5 * c) * f * Lk, 6);
    if (h.fromStaff) this.lights?.add(h.a[0], h.a[1], h.a[2], 0xffa050, 3.5 * Lk, 4);
  }

  /** What a bolt leaves: its sheath burning out, the afterimage, embers, cracks and smoke. */
  trail(h: ArcHop): void {
    const hold = lk('hold', 0.14), age = h.age;
    const S = this.shape(h), { pts, f, n, c } = S;
    // the sheath burning out in a blink after the hold
    const mode = Math.round(K.k.uKMode.v), BURN = mode === 3 ? 0.09 : 0.1;
    if (mode === 3 && age >= hold && age < hold + BURN) {
      // the licks shrink, redden and go out
      const q = (age - hold) / BURN, R = (0.36 + 0.06 * n + 0.1 * c) * K.k.uKFlame.v * f;
      this.lickChain(pts, R, h.seed, age, 0.75 * (1 - 0.45 * q), c, f, h.fromStaff, 1 - q * q, 0.5 + 0.5 * q);
    } else if (age >= hold && age < hold + BURN) {
      const q = (age - hold) / BURN, R = (0.36 + 0.06 * n + 0.1 * c) * K.k.uKFlame.v * f * (1 - 0.55 * q) * (mode === 1 ? 1 : 0.6);
      this.flameLine(pts, R, 0, 1 - q, h.seed, age, 0.25 + 0.45 * q);
    }
    // the afterimage: the path's dim red ghost, cooling
    if (age >= hold) {
      const ai = K.k.uKAfter.v * Math.exp(-(age - hold) / K.k.uKAfterLife.v) * Math.min(1, (age - hold) / 0.02 + 0.7);
      if (ai > 0.01) {
        const heat = Math.min(1, (age - hold) / 0.5);
        this.flameLine(pts, 0.2 * Math.sqrt(f) * (1 + 0.1 * (n - 1)), 0, ai, h.seed, age, heat, L_AFTER, M.after);
        this.B.seg(L_AFTER, S.hit, S.hit, 0.3 * Math.sqrt(f), ai * 0.8, 0, h.seed + 17, M.after, age, heat, 0);
        if (h.fromStaff && ai > 0.05) this.lights?.add(S.hit[0], S.hit[1] + 0.3, S.hit[2], 0xff5a20, 3 * ai * K.k.uKLight.v, 4);
      }
    }
    this.embers(h, S);
    // cracks where forks met the floor, and smoke off them
    const life = K.k.uKCrackLife.v;
    for (const fl of S.floor) {
      if (age < life) this.cracks(fl.q, fl.p, fl.seed, age / life, n + c);
      this.smoke(fl.q, fl.seed, age, 0.7);
    }
    // off the hit too (a thread rising off a kink in mid-air read, from above, as a dark blot where it started)
    if (h.fromStaff) this.smoke([S.hit[0], S.hit[1] + 0.2, S.hit[2]], h.seed + 61, age, 0.4);
  }

  /** Molten embers spat off the kinks and the hit as the bolt strikes, arcing down and dying on the floor. */
  private embers(h: ArcHop, S: Shape): void {
    const m = Math.round((3 + 3 * S.c) * K.k.uKEmbers.v * (h.fromStaff ? 1 : 0.5));
    const G = 7;
    for (let j = 0; j < m; j++) {
      const sd = h.seed * 0.77 + j * 19.3, life = 0.45 + 0.5 * hash(sd);
      if (h.age >= life) continue;
      // off the kinks mostly, some off the hit, and where a fork met the floor (sparks thrown up off the paving)
      const fl = S.floor.length && hash(sd + 6) < 0.35 ? S.floor[Math.floor(hash(sd + 7) * S.floor.length)].q : null;
      const from: V3 = fl ? [fl[0], fl[1] + 0.05, fl[2]] : hash(sd + 1) < 0.2 ? S.hit : S.pts[1 + Math.floor(hash(sd + 2) * (S.pts.length - 2))];
      const th = hash(sd + 3) * Math.PI * 2, sp = 0.6 + 1.6 * hash(sd + 4), vy = 0.6 + 2.2 * hash(sd + 5);
      const fy = this.heightAt(from[0], from[2]) + 0.03;
      const tHit = (vy + Math.sqrt(vy * vy + 2 * G * Math.max(0, from[1] - fy))) / G;
      const pos = (t: number): V3 => {
        const tt = Math.min(t, tHit);
        return [from[0] + Math.cos(th) * sp * tt, Math.max(fy, from[1] + vy * tt - 0.5 * G * tt * tt), from[2] + Math.sin(th) * sp * tt];
      };
      const a = h.age, k = 1 - a / life, heat = a / life;
      if (a < tHit) this.B.seg(L_EMBER, pos(Math.max(0, a - 0.1)), pos(a), j < 2 ? 0.26 : 0.12, k, 0, sd, M.ember, a, heat, 0);
      else if (a < tHit + 0.18) this.B.seg(L_EMBER, pos(a), pos(a), 0.065, k * (1 - (a - tHit) / 0.18), 0, sd, M.ember, a, Math.min(1, heat + 0.3), 0);
    }
  }

  /** Cracks in the paving round where a fork met it: a few broken, kinked lines leading off unevenly, glowing and cooling. */
  private cracks(at: V3, from: V3, seed: number, q: number, runes: number): void {
    const base = Math.atan2(at[2] - from[2], at[0] - from[0]);
    const m = 2 + (runes >= 4 ? 1 : 0) + (hash(seed + 5) < 0.5 ? 1 : 0);
    const k = (1 - smooth(0.55, 1, q)) * Math.min(1, q * 40 + 0.2);
    const heat = Math.min(1, q * 1.3);
    const g = (x: number, z: number): V3 => [x, this.heightAt(x, z) + 0.025, z];
    for (let j = 0; j < m; j++) {
      const sd = seed + j * 7.7 + 3;
      const ang = base + (j / m) * Math.PI * 2 + (hash(sd) - 0.5) * 1.4;   // roots leading off every way, unevenly (never a star)
      const len = (0.45 + 0.6 * hash(sd + 1)) * (0.85 + 0.08 * runes);
      const start = 0.04 + 0.12 * hash(sd + 2);
      let px = at[0] + Math.cos(ang) * start, pz = at[2] + Math.sin(ang) * start, a2 = ang, along = 0;
      const steps = 4 + Math.floor(hash(sd + 3) * 2), w = 0.065 + 0.025 * hash(sd + 4);
      let prev = g(px, pz);
      for (let s = 0; s < steps; s++) {
        a2 += (hash(sd + 10 + s) - 0.5) * 1.1;
        const sl = len / steps, nx = px + Math.cos(a2) * sl, nz = pz + Math.sin(a2) * sl, next = g(nx, nz);
        const taper = 1 - 0.55 * (s / steps);
        this.B.seg(L_CRACK, prev, next, w * 2.5 * taper, k, along, sd, M.crack, q, heat, 0.4);
        // a hairline branch off the second joint, sometimes
        if (s === 1 && hash(sd + 30) < 0.55) {
          const ba = a2 + (hash(sd + 31) < 0.5 ? -1 : 1) * (0.6 + 0.5 * hash(sd + 32)), bl = len * (0.3 + 0.3 * hash(sd + 33));
          const m1 = g(nx + Math.cos(ba) * bl * 0.5, nz + Math.sin(ba) * bl * 0.5), m2 = g(nx + Math.cos(ba + 0.3) * bl, nz + Math.sin(ba + 0.3) * bl);
          this.B.seg(L_CRACK, next, m1, w * 1.8, k, 0, sd + 40, M.crack, q, heat, 0.4);
          this.B.seg(L_CRACK, m1, m2, w * 1.3, k, bl * 0.5, sd + 41, M.crack, q, heat, 0.4);
        }
        along += sl; prev = next; px = nx; pz = nz;
      }
    }
  }

  /** Now and then a thin thread of smoke rising off a burnt spot, swaying, gone within a couple of seconds. */
  private smoke(at: V3, seed: number, age: number, chance = 0.35): void {
    const t0 = 0.15, life = 1.8;
    if (age < t0 || age > t0 + life || hash(seed * 0.91) >= chance * K.k.uKSmoke.v) return;
    const a = age - t0, top = Math.min(1.6, 0.25 + a * 0.9), k = Math.min(1, a / 0.3) * (1 - a / life);
    const ph = hash(seed + 2) * 6.28, N = 7;
    let prev: V3 = at;
    for (let i = 1; i <= N; i++) {
      const y = (i / N) * top, sw = 0.05 + 0.12 * (y / 1.6);
      // leaning as it climbs (a draught), so from the camera above it shows its length, not a dot
      const lean = 0.9 * (y / 1.6), lx = Math.cos(ph * 1.7), lz = Math.sin(ph * 1.7);
      const p: V3 = [at[0] + Math.sin(y * 3.2 + ph + a * 1.4) * sw + lx * lean, at[1] + y, at[2] + Math.cos(y * 2.3 + ph) * sw * 0.6 + lz * lean];
      // thin at its root (no dark blot where it starts), densest a little way up, thinning toward the top
      this.B.seg(L_SMOKE, prev, p, 0.22 + 0.28 * (y / 1.6), k * Math.min(1, (i - 0.5) / 2) * (1 - 0.55 * (i / N)), y, seed, M.smoke, a, 0, 0);
      prev = p;
    }
  }
}

function smooth(e0: number, e1: number, x: number): number { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }
