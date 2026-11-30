/**
 * Ice's ring and burst in 3D, first pass (round ice-6), from the picks on ice-1 (docs/reference/spell-concepts/ice/):
 *
 * - **The Ice ring** (Area; `ice-ring-impale-1.jpg` picture 2): spikes of ice burst up out of the paving in rows that
 *   race outward from the caster, tall and thick near them, smaller toward the edge; they stand a moment, then shatter
 *   from the inside out into glittering chips. The floor they crossed is frosted and cracked, then melts to a damp patch
 *   (the aftermath: duller and slower than the live effect, never reading as a live hazard).
 * - **The Ice burst** (Shift+LMB; `ice-shards-burst-1.jpg` picture 4): the same spikes in the aimed wedge, small at the
 *   caster's feet and growing toward the far end, so it reads as a slice of the ring.
 *
 * The spikes are lit, shadow-casting meshes in the world scene (like Earth's spines: Ice is hard glassy matter, kept
 * apart from Cold's mist): three faceted crystal shapes, one instanced draw each, the facets painted deep teal to white
 * and a bright rim at grazing angles. Chips, frost puffs and glitter are one particle batch per cast; the frost is a
 * ground decal. Sizes and timing are the sim's (the ring's radius from its burst event, the burst's fan from its move
 * event; the sim hits the whole area at once). Every frame is a function of the clock and the cast's seed, so rollback
 * and the lab's frozen moments draw the same thing.
 */
import * as THREE from 'three';
import { EL, MAX_SEATS, type SpellSpec, type World } from '@wizard-sim/sim';
import { GroundDecal, type HeightAt } from './decal';
import { knobUniforms } from './knobs3d';
import type { SpellLights } from './lights';
import { ParticleBatch } from './particles';
import { RING, RingTracker, stretchOf, type RingRec } from './ring-shape';

/** Plain Ice's ring (any Ice-led nova that doesn't heal). */
export const isIceNova = (s: SpellSpec | null | undefined): boolean =>
  !!s && s.shape === 'nova' && (s.look || s.form) === EL.ice && !s.heal;
/** Plain Ice's burst. */
export const isIceBurst = (e: { text?: string; els?: number }): boolean => e.text === 'imbue' && e.els === 1 << EL.ice;

/**
 * Timing (s) and layout (u). front: the ring's front reaches the radius in `front` × stretchOf(R) (the burst's in
 * `burstFront` × reach / 2.5); grow: a spike shoots up; hold + spread × f: it stands (f its distance out, 0..1); shatter:
 * it breaks; melt: the frost turns damp, then dries.
 */
const Q = { front: 0.3, burstFront: 0.2, grow: 0.07, hold: 0.5, spread: 0.32, shatter: 0.16, frostHold: 0.5, melt: 1.6, r0: 0.75, row: 0.42, ringRow: 0.85 };
const lifeOf = (): number => Q.hold + Q.spread + Q.shatter + Q.frostHold + Q.melt + 0.3;
/** The time a front with ease RING.ease reaching the edge in T s takes to reach f of the way out. */
const eruptAt = (f: number, T: number): number => T * (1 - Math.pow(1 - Math.min(1, Math.max(0, f)), 1 / RING.ease));
const breakAt = (f: number): number => Q.hold + Q.spread * f;
/** A spike's height (u) at f of the way out: the ring's tallest by the caster, the burst's at the far end. */
const heightAt = (f: number, burst: boolean): number => burst ? 0.5 + 1.0 * f : 1.7 - 1.4 * Math.pow(f, 0.7);

const KS = knobUniforms('3d.ice.spikes', {
  uKHeight: [1, { min: 0.3, max: 2.5, help: 'height — how tall the spikes stand: higher = taller spikes' }],
  uKDensity: [1, { min: 0.3, max: 2, help: 'density — how close the spikes stand: higher = more, closer spikes (rebuilt on the next cast)' }],
  uKChips: [1, { min: 0, max: 3, help: 'chips — the glassy chips thrown when the spikes shatter: higher = more and brighter, 0 = none' }],
  uKFrost: [1, { min: 0, max: 2, help: 'frost — the frosted, cracked floor the spikes leave: higher = whiter frost and darker cracks, 0 = none' }],
  uKPuff: [1, { min: 0, max: 3, help: 'puff — the cold breath puffed out where each spike breaks the paving: higher = thicker, 0 = none' }],
  uKRim: [1, { min: 0, max: 3, help: 'rim — the bright edge on the spikes where they turn from you: higher = glassier' }],
});

// ---- the spikes -----------------------------------------------------------------------------------------------------

const VARIANTS = 3, CAP = 1400;
const prng = (seed: number) => { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const hash = (n: number): number => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };

/** A faceted spike: a jagged polygon foot under the floor, a shoulder, a point a little off the axis; unit radius and height. */
function spikeGeometry(seed: number): THREE.BufferGeometry {
  const rnd = prng(seed), n = 5 + Math.floor(rnd() * 2);
  const ring = (y: number, r: number, j: number) => Array.from({ length: n }, (_, i) => {
    const a = (i + (rnd() - 0.5) * 0.5) / n * Math.PI * 2;
    const rr = r * (1 - j + 2 * j * rnd());
    return new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr);
  });
  const foot = ring(-0.25, 1, 0.15), shoulder = ring(0.42 + rnd() * 0.15, 0.72, 0.2), tip = new THREE.Vector3((rnd() - 0.5) * 0.25, 1, (rnd() - 0.5) * 0.25);
  const pos: number[] = [], col: number[] = [];
  // the facets: deep teal, pale aqua and near white, as the concept's spikes catch the light
  const pal = [0x0f5a70, 0x2a93b0, 0x78cde2, 0xe9fbff].map((h) => new THREE.Color(h));
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    const p = pal[Math.min(3, Math.floor(rnd() * 4.15))];
    for (let i = 0; i < 3; i++) col.push(p.r, p.g, p.b);
  };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    tri(foot[i], shoulder[i], foot[j]); tri(foot[j], shoulder[i], shoulder[j]);
    tri(shoulder[i], tip, shoulder[j]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Glassy ice: low roughness for the sun's glints, a cold glow inside so the shaded side stays teal, a bright rim. */
function iceMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0, flatShading: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, KS.u);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${KS.glsl}\nvoid main() {`)
      .replace('#include <opaque_fragment>', /* glsl */ `
  float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
  float fres = pow(1.0 - facing, 2.0);
  outgoingLight = outgoingLight * 0.85 + diffuseColor.rgb * vec3(0.08, 0.18, 0.22) + vec3(0.85, 0.97, 1.0) * fres * 0.5 * uKRim;
  #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'ice-spike';
  return m;
}

/** One spike of a cast, fixed at the cast from its seed. */
interface Spike { x: number; z: number; f: number; h: number; w: number; lean: number; dx: number; dz: number; yaw: number; v: number; tE: number; tB: number }

type Kind = 'ring' | 'burst';
interface Rec { kind: Kind; rec: RingRec; face: number; half: number; T: number; spikes: Spike[] | null; density: number }

/** Lay out a cast's spikes: rows from Q.r0 out to its radius, inside its fan, each with a smaller companion now and then. */
function layout(r: Rec): Spike[] {
  const out: Spike[] = [], R = r.rec.r, burst = r.kind === 'burst', rnd = prng(r.rec.seed * 7919 + r.rec.who * 131 + 17);
  const dens = r.density, r0 = burst ? 0.55 : Q.r0;
  // the ring's rows stand apart with bare floor between them (concept 2: rings racing out, not a field, which is
  // Caltrops' look), each row packed tight along itself; the burst's wedge stays a dense mass
  for (let rr = r0; rr <= R + 1e-3; rr += (burst ? Q.row : Q.ringRow) / dens) {
    const f = (rr - r0) / Math.max(0.1, R - r0);
    const gap = (burst ? 0.36 + 0.07 * rr : 0.26 + 0.04 * rr) / dens, arc = burst ? rr * r.half * 2 * 0.92 : rr * Math.PI * 2;
    const n = Math.max(1, Math.round(arc / gap)), a0 = rnd() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const ang = burst ? r.face + ((i + 0.5) / n - 0.5) * r.half * 2 * 0.92 + (rnd() - 0.5) * (arc / n / rr) * 0.6
        : a0 + (i + (rnd() - 0.5) * 0.6) / n * Math.PI * 2;
      const d = rr + (rnd() - 0.5) * (burst ? 0.24 : 0.14), dx = Math.cos(ang), dz = Math.sin(ang);
      const h = heightAt(f, burst) * (0.75 + 0.5 * rnd());
      const tE = eruptAt(Math.max(0, (d - r0) / Math.max(0.1, R - r0)), r.T) + rnd() * 0.03, tB = breakAt(f) + rnd() * 0.08;
      const base = { f, dx, dz, tE, tB };
      out.push({ ...base, x: r.rec.x + dx * d, z: r.rec.y + dz * d, h, w: 0.1 + h * 0.2, lean: (burst ? 0.35 : 0.2) + 0.45 * f + (rnd() - 0.5) * 0.3, yaw: rnd() * 6.28, v: Math.floor(rnd() * VARIANTS) });
      if (rnd() < (burst ? 0.55 : 0.55 - 0.3 * f)) {
        // a smaller one leaning off its side: spikes come up in clusters
        const s = rnd() < 0.5 ? -1 : 1, o = 0.14 + 0.1 * rnd(), ch = h * (0.45 + 0.25 * rnd());
        out.push({ ...base, x: r.rec.x + dx * d - dz * o * s, z: r.rec.y + dz * d + dx * o * s, h: ch, w: 0.08 + ch * 0.2, lean: 0.5 + 0.3 * rnd(), dx: dx * 0.6 - dz * s * 0.8, dz: dz * 0.6 + dx * s * 0.8, yaw: rnd() * 6.28, v: Math.floor(rnd() * VARIANTS), tE: tE + 0.02, tB: tB + 0.03 });
      }
    }
  }
  return out;
}

/** A spike's height share at age a: shoots up with a small overshoot, stands, then breaks away (0 when gone). */
function riseOf(s: Spike, a: number): { up: number; gone: number } {
  if (a < s.tE) return { up: 0, gone: 0 };
  const g = Math.min(1, (a - s.tE) / Q.grow), c = 1.7, up = 1 + (c + 1) * Math.pow(g - 1, 3) + c * Math.pow(g - 1, 2);
  const gone = Math.max(0, Math.min(1, (a - s.tB) / Q.shatter));
  return { up, gone };
}

// ---- the floor: frost and cracks, then a damp patch ------------------------------------------------------------------

const FAN = /* glsl */ `
uniform float uFace, uHalf;
float fanK(float th) {
  if (uHalf > 3.1) return 1.0;
  float d = abs(atan(sin(th - uFace), cos(th - uFace)));
  return 1.0 - smoothstep(uHalf * 0.85, uHalf * 1.1, d);
}`;

const FROST = /* glsl */ `
${KS.glsl}
uniform vec2 uC; uniform float uFront, uR, uFrost, uMelt, uSeedF;
${FAN}
vec4 decal(vec3 wp) {
  vec2 d = wp.xz - uC; float rr = length(d), th = atan(d.y, d.x);
  if (rr > uR + 0.6) return vec4(0.0);
  float fan = fanK(th);
  float edge = uFront * (0.88 + 0.22 * vnoise3(vec3(cos(th) * 3.0, sin(th) * 3.0, uSeedF)));
  float m = (1.0 - smoothstep(edge - 0.45, edge, rr)) * fan * smoothstep(0.1, 0.4, rr);
  if (m <= 0.0) return vec4(0.0);
  // radial cracks: lines out from the centre, wobbling, some cut short; a few cross cracks between them
  float N = 22.0, cell = th / 6.2831853 * N + 0.35 * (vnoise3(vec3(rr * 1.4, uSeedF, 1.0)) - 0.5) * 2.0;
  float ci = floor(cell), on = step(0.3, fract(sin(ci * 91.7 + uSeedF) * 4375.5));
  float len = uR * (0.45 + 0.55 * fract(sin(ci * 37.1 + uSeedF) * 9137.3));
  float dist = abs(fract(cell) - 0.5) * rr * 6.2831853 / N;
  float crack = on * (1.0 - smoothstep(0.012, 0.035, dist)) * step(rr, min(len, edge));
  float xc = abs(vnoise3(vec3(wp.xz * 1.7, uSeedF + 4.0)) - 0.5);
  crack = max(crack, (1.0 - smoothstep(0.008, 0.022, xc)) * step(0.55, vnoise3(vec3(wp.xz * 0.6, uSeedF + 9.0))) * 0.8);
  // the frost: feathery white crystals, thickest where the spikes stood
  float feather = smoothstep(0.35, 0.8, fbm3(vec3(wp.xz * 3.5, uSeedF))) + 0.35;
  float frost = m * uFrost * uKFrost * feather;
  vec3 cf = vec3(0.78, 0.93, 1.0);
  float af = clamp(frost * 0.3, 0.0, 0.6);
  float ac = clamp(crack * m * (uFrost + 0.6 * uMelt) * uKFrost * 0.9, 0.0, 0.95);
  // melting: a damp darker patch, drying from its edge
  float damp = uMelt * (1.0 - smoothstep(edge * (0.4 + 0.5 * uMelt) - 0.4, edge * (0.4 + 0.5 * uMelt), rr)) * fan * 0.32;
  vec3 c = cf * af + vec3(0.05, 0.11, 0.14) * ac * (1.0 - af) + vec3(0.05, 0.07, 0.08) * damp;
  float a = max(max(af, ac), damp);
  // a white lip on each crack, as frost catches its edge
  c += vec3(0.5, 0.65, 0.7) * crack * m * uFrost * 0.25 * (1.0 - smoothstep(0.012, 0.05, dist));
  return vec4(c, a);
}`;

// ---- chips, breath and glitter -----------------------------------------------------------------------------------------

/** 0..119 chips thrown when the spikes break; 120..179 breath puffed where they burst up; 180..259 glitter on the frost. */
const N_PART = 260;
const PARTS = /* glsl */ `
${KS.glsl}
uniform float uAge, uR, uR0, uT, uBurst, uHold, uSpread;
uniform vec3 uC;
${FAN}
float eruptAt(float f) { return uT * (1.0 - pow(1.0 - clamp(f, 0.0, 1.0), ${(1 / RING.ease).toFixed(4)})); }
float spikeH(float f) { return uBurst > 0.5 ? 0.5 + 1.0 * f : 1.7 - 1.4 * pow(f, 0.7); }
Particle emitParticle(float k, float back) {
  Particle o = P0();
  float a = uAge - back;
  float f = pow(rnd(k, 1.0), uBurst > 0.5 ? 0.8 : 0.65), hw = uHalf > 3.1 ? 3.14159 : uHalf * 0.92;
  float ang = uHalf > 3.1 ? rnd(k, 2.0) * 6.2831853 : uFace + (rnd(k, 2.0) * 2.0 - 1.0) * hw;
  float rr = uR0 + (uR - uR0) * f;
  vec3 dir = vec3(cos(ang), 0.0, sin(ang)), at = uC + dir * rr;
  if (k < 120.0) {
    if (k > 120.0 * min(1.0, uKChips)) return o;
    // a chip: thrown out and up as its spike breaks, tumbling, falling
    float t0 = uHold + uSpread * f + 0.08 * rnd(k, 3.0), q = (a - t0) / (0.45 + 0.25 * rnd(k, 4.0));
    if (q < 0.0 || q >= 1.0) return o;
    float s = a - t0, h0 = spikeH(f) * (0.2 + 0.7 * rnd(k, 5.0)), vo = 0.8 + 2.4 * rnd(k, 6.0), vy = 1.2 + 2.8 * rnd(k, 7.0);
    vec3 side = vec3(-dir.z, 0.0, dir.x) * (rnd(k, 8.0) - 0.5) * 2.0;
    vec3 p = at + (dir + side * 0.8) * vo * s + vec3(0.0, h0 + vy * s - 7.5 * s * s, 0.0);
    if (p.y < uC.y + 0.03) return o;
    o.alive = true; o.pos = p;
    o.size = (0.05 + 0.07 * rnd(k, 9.0)) * mix(1.0, 0.6, f); o.aspect = 0.55; o.rot = a * (6.0 + 10.0 * rnd(k, 10.0)) + rnd(k, 11.0) * 6.28;
    o.col = vec4(0.0, rnd(k, 12.0), 0.0, 1.0 - q * q);
    return o;
  }
  if (k < 180.0) {
    // breath: a soft cold puff where a spike bursts out of the paving, rolling out and fading
    float t0 = eruptAt(f), q = (a - t0) / (0.7 + 0.4 * rnd(k, 3.0));
    if (q < 0.0 || q >= 1.0 || uKPuff <= 0.0) return o;
    o.alive = true;
    o.pos = at + dir * q * 0.5 + vec3(0.0, 0.15 + 0.35 * q, 0.0);
    o.size = (0.35 + 0.5 * q) * mix(1.0, 0.6, f);
    o.col = vec4(1.0, 0.0, 0.0, 0.22 * uKPuff * (1.0 - q) * smoothstep(0.0, 0.1, q));
    return o;
  }
  // glitter: diamond dust settling on the frost after the spikes break, twinkling out
  float t0 = uHold + uSpread * f + 0.1 * rnd(k, 3.0), q = (a - t0) / (1.2 + 0.8 * rnd(k, 4.0));
  if (q < 0.0 || q >= 1.0) return o;
  o.alive = true;
  o.pos = at + vec3((rnd(k, 5.0) - 0.5) * 0.5, 0.06 + 0.5 * (1.0 - q) * rnd(k, 6.0), (rnd(k, 7.0) - 0.5) * 0.5);
  o.size = 0.05; o.aspect = 1.0;
  float tw = pow(0.5 + 0.5 * sin(a * (9.0 + 9.0 * rnd(k, 8.0)) + rnd(k, 9.0) * 6.28), 6.0);
  o.col = vec4(2.0, 0.0, 0.0, tw * (1.0 - q) * uKChips);
  return o;
}`;

const PART_LOOK = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  if (col.x < 0.5) {
    // a glassy chip: a sharp diamond, teal edged, white across its face as it turns
    float d = abs(uv.x) + abs(uv.y);
    if (d > 1.0) return vec4(0.0);
    float face = 1.0 - d, flash = 0.6 + 0.8 * col.y;
    vec3 c = mix(vec3(0.12, 0.45, 0.55), vec3(1.2, 1.4, 1.5) * flash, smoothstep(0.0, 0.6, face + 0.25 * uv.y));
    return vec4(c, 1.0) * col.w;
  }
  if (col.x < 1.5) {
    // breath: a soft round puff, white-blue
    float m = exp(-dot(uv, uv) * 2.5) * col.w;
    return vec4(vec3(0.85, 0.95, 1.0) * m, m);
  }
  // glitter: a four-pointed twinkle, adding light
  float s = exp(-abs(uv.x) * 14.0) * exp(-abs(uv.y) * 2.0) + exp(-abs(uv.y) * 14.0) * exp(-abs(uv.x) * 2.0) + exp(-dot(uv, uv) * 8.0);
  return vec4(vec3(1.4, 1.7, 1.9) * s * col.w, 0.0);
}`;

class Slot {
  readonly group = new THREE.Group();
  readonly frost: GroundDecal;
  readonly parts: ParticleBatch;
  readonly F = { uFace: { value: 0 }, uHalf: { value: Math.PI } };
  readonly D = { uC: { value: new THREE.Vector2() }, uFront: { value: 0 }, uR: { value: 1 }, uFrost: { value: 0 }, uMelt: { value: 0 }, uSeedF: { value: 0 }, ...this.F, ...KS.u };
  readonly P = { uAge: { value: 0 }, uR: { value: 1 }, uR0: { value: Q.r0 }, uT: { value: 0.3 }, uBurst: { value: 0 }, uHold: { value: Q.hold }, uSpread: { value: Q.spread }, uC: { value: new THREE.Vector3() }, ...this.F, ...KS.u };
  private covered = '';

  constructor(seed: number, heightAt: HeightAt) {
    this.frost = new GroundDecal({ look: FROST, uniforms: this.D, order: -1, step: 0.25 }, heightAt);
    this.parts = new ParticleBatch({ motion: PARTS, look: PART_LOOK, cap: N_PART, uniforms: this.P, order: 5, soft: 0.15 });
    this.parts.u.uSeed.value = seed; this.parts.count = N_PART;
    this.frost.mesh.name = 'ice.frost'; this.parts.mesh.name = 'ice.chips';
    this.group.add(this.frost.mesh, this.parts.mesh);
  }

  cover(key: string, x: number, z: number, r: number): void {
    if (this.covered === key) return;
    this.covered = key; const p = r + 0.8;
    this.frost.cover({ x0: x - p, z0: z - p, x1: x + p, z1: z + p });
  }

  hide(): void { this.group.visible = false; }
  dispose(): void { this.frost.dispose(); this.parts.dispose(); }
}

export class IceSpikesFx {
  /** The frost and the chips: in the effects scene. */
  readonly group = new THREE.Group();
  /** The spikes: in the world scene (lit, casting shadows). */
  readonly meshes = new THREE.Group();
  private readonly rings = new RingTracker(isIceNova, lifeOf);
  private bursts: Rec[] = [];
  /** Layouts kept per ring (by tick and caster), so they're built once. */
  private ringRecs = new Map<string, Rec>();
  private slots: Slot[] = [];
  private spikes: THREE.InstancedMesh[] = [];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private q2 = new THREE.Quaternion();
  private p = new THREE.Vector3(); private s = new THREE.Vector3(); private ax = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0);
  heightAt: HeightAt = () => 0;

  constructor() {
    const mat = iceMaterial();
    for (let v = 0; v < VARIANTS; v++) {
      const im = new THREE.InstancedMesh(spikeGeometry(907 + v * 311), mat, CAP);
      im.castShadow = true; im.frustumCulled = false; im.count = 0; im.name = 'ice.spikes';
      this.spikes.push(im); this.meshes.add(im);
    }
  }

  private slot(i: number): Slot {
    while (this.slots.length <= i) { const s = new Slot(613 + this.slots.length * 29, this.heightAt); this.slots.push(s); this.group.add(s.group); }
    return this.slots[i];
  }

  afterStep(w: World): void {
    this.rings.afterStep(w);
    const tick = w.clock[0];
    for (const e of w.events) {
      if (e.kind !== 'move' || !isIceBurst(e) || e.who < 0 || e.who >= MAX_SEATS) continue;
      if (this.bursts.some((b) => b.rec.tick === tick && b.rec.who === e.who)) continue;
      const face = Math.atan2((e.y2 ?? e.y) - e.y, (e.x2 ?? e.x) - e.x), r = e.amount ?? 2.5;
      this.bursts.push({ kind: 'burst', rec: { tick, who: e.who, x: e.x, y: e.y, r, seed: tick % 9973, path: [] }, face, half: (e.half ?? 0.17) * Math.PI * 2, T: Q.burstFront * Math.max(0.8, r / 2.5), spikes: null, density: 1 });
    }
    this.bursts = this.bursts.filter((b) => (tick - b.rec.tick) / 60 < lifeOf() + 0.1);
  }

  rewind(tick: number): void { this.rings.rewind(tick); this.bursts = this.bursts.filter((b) => b.rec.tick <= tick); }

  /** Draw at time t (s, the sim clock). */
  update(_w: World, t: number, lights: SpellLights | null): void {
    const live: Rec[] = [];
    const keep = new Set<string>();
    for (const rec of this.rings.live(t)) {
      const key = `${rec.tick}:${rec.who}`;
      keep.add(key);
      let r = this.ringRecs.get(key);
      if (!r || r.rec !== rec) { r = { kind: 'ring', rec, face: 0, half: Math.PI, T: Q.front * stretchOf(rec.r), spikes: null, density: 1 }; this.ringRecs.set(key, r); }
      live.push(r);
    }
    for (const k of [...this.ringRecs.keys()]) if (!keep.has(k)) this.ringRecs.delete(k);
    for (const b of this.bursts) { const a = t - b.rec.tick / 60; if (a >= 0 && a <= lifeOf()) live.push(b); }
    const counts = new Array(VARIANTS).fill(0);
    live.forEach((r, i) => this.draw(this.slot(i), r, t - r.rec.tick / 60, counts, lights));
    for (let i = live.length; i < this.slots.length; i++) this.slots[i].hide();
    this.spikes.forEach((im, v) => { im.count = counts[v]; im.instanceMatrix.needsUpdate = true; });
  }

  private draw(s: Slot, r: Rec, a: number, counts: number[], lights: SpellLights | null): void {
    const dens = KS.k.uKDensity.v;
    if (!r.spikes || r.density !== dens) { r.density = dens; r.spikes = layout(r); }
    const R = r.rec.r, burst = r.kind === 'burst', cx = r.rec.x, cz = r.rec.y, g = this.heightAt(cx, cz), hk = KS.k.uKHeight.v;
    // the spikes
    for (const sp of r.spikes) {
      const { up, gone } = riseOf(sp, a);
      if (up <= 0 || gone >= 1 || counts[sp.v] >= CAP) continue;
      const h = sp.h * hk * up * (1 - 0.35 * gone), w = sp.w * Math.min(1, up * 1.4) * (1 - gone);
      if (w <= 0.005) continue;
      this.ax.set(sp.dz, 0, -sp.dx).normalize();
      this.q.setFromAxisAngle(this.up, sp.yaw); this.q2.setFromAxisAngle(this.ax, sp.lean); this.q.premultiply(this.q2);
      this.p.set(sp.x, this.heightAt(sp.x, sp.z) - 0.1 * sp.h - 0.3 * sp.h * gone, sp.z);
      this.s.set(w, h, w);
      this.m.compose(this.p, this.q, this.s);
      this.spikes[sp.v].setMatrixAt(counts[sp.v]++, this.m);
    }
    s.group.visible = true;
    s.F.uFace.value = r.face; s.F.uHalf.value = burst ? r.half : Math.PI;
    // the floor: frost spreading behind the front, cracked; melting to a damp patch after the spikes go
    const r0 = burst ? 0.55 : Q.r0, frontF = Math.min(1, a <= 0 ? 0 : 1 - Math.pow(1 - Math.min(1, a / r.T), RING.ease));
    const melt = Math.max(0, Math.min(1, (a - Q.hold - Q.spread - Q.frostHold) / Q.melt));
    s.cover(`${r.rec.tick}:${r.rec.who}:${r.kind}`, cx, cz, R);
    s.D.uC.value.set(cx, cz); s.D.uR.value = R; s.D.uFront.value = r0 + (R + 0.3 - r0) * frontF;
    s.D.uFrost.value = Math.min(1, a / 0.1) * (1 - Math.min(1, melt * 1.6)); s.D.uMelt.value = melt * (1 - melt);
    s.D.uSeedF.value = hash(r.rec.seed + r.rec.who) * 50;
    s.frost.mesh.visible = a < lifeOf();
    // chips, breath, glitter
    s.P.uAge.value = Math.max(0, a); s.P.uR.value = R; s.P.uR0.value = r0; s.P.uT.value = r.T; s.P.uBurst.value = burst ? 1 : 0;
    s.P.uHold.value = Q.hold; s.P.uSpread.value = Q.spread; s.P.uC.value.set(cx, g, cz);
    s.parts.mesh.visible = a < Q.hold + Q.spread + 2.2;
    // a cold flash as they burst up, another as they break
    if (lights) {
      const k = Math.max(0, 1 - a / 0.35) + 0.6 * Math.max(0, 1 - Math.abs(a - Q.hold - Q.spread * 0.5) / 0.2);
      if (k > 0.05) lights.add(cx + (burst ? Math.cos(r.face) * R * 0.5 : 0), g + 0.8, cz + (burst ? Math.sin(r.face) * R * 0.5 : 0), 0xaee8ff, 1.2 * k, R + 1.5);
    }
  }

  reset(): void { this.rings.reset(); this.bursts = []; this.ringRecs.clear(); for (const s of this.slots) s.hide(); for (const im of this.spikes) im.count = 0; }
  dispose(): void { for (const s of this.slots) s.dispose(); for (const im of this.spikes) im.geometry.dispose(); (this.spikes[0].material as THREE.Material).dispose(); }
}
