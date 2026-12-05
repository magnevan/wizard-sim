/**
 * Ice's spikes from the floor in 3D: the ring, the burst, Caltrops and Impale (concepts in
 * docs/reference/spell-concepts/ice/).
 *
 * - **The Ice ring** (Area): spikes burst up out of the paving in rows that race outward from the caster, with bare floor
 *   between the rows, tallest by the caster; they stand a moment, then shatter from the inside out into glittering chips.
 * - **The Ice burst** (Shift+LMB): the same spikes in the aimed wedge, small at the caster's feet and growing toward the
 *   far end, so it reads as a slice of the ring.
 * - **Caltrops** (Place): small jagged shards pointing every way over each caltrops zone, melting from the zone's end.
 * - **Impale** (Self): a crown of tall shards splayed out round the caster, shattering like the ring's.
 *
 * Each look is a knob (3d.ice.spikes) with the earlier look one value away:
 * - `look` 1: slim shards of clear ice (a teal tint you see the floor through, bent by the stage's distortion pass; a
 *   frosted foot fading to a clear tip; thin fracture planes inside). 0: chunky opaque stakes.
 * - `marks` 1: the paving smashed where spikes stood, in big uneven pieces, some tipped; never a repeated dark dot or pit
 *   per spike. `heave`: broken chunks of paving tipped up round each spike's foot. `marks` 0: area-wide radial cracks.
 * - `rime`: frost flung off along each spike the moment it stops.
 * The floor's frost melts to a damp patch after the spikes go: duller and slower than the live effect.
 * why: code/2026-11-30-ice-spikes
 *
 * The spikes and slabs are lit, shadow-casting meshes in the world scene (like Earth's spines: Ice is hard glassy
 * matter, kept apart from Cold's mist); marks, frost, chips and rime are in the effects scene. Sizes and timing are the
 * sim's (the ring's radius from its burst event, the burst's fan from its move event; the sim hits the whole area at
 * once). Every frame is a function of the clock and the cast's seed, so rollback and the lab's frozen moments draw the
 * same thing.
 */
import * as THREE from 'three';
import { EL, MAX_SEATS, ZONE, specOf, type SpellSpec, type World } from '@wizard-sim/sim';
import { GroundDecal, type HeightAt } from './decal';
import { caltropCount } from './caltrops-extra';
import { GeyserWatch } from './geyser';
import { knobUniforms } from './knobs3d';
import type { SpellLights } from './lights';
import { ParticleBatch } from './particles';
import { RING, RingTracker, burstLead, novaOrQuake, stoneExtra, stonePops, stretchOf, type RingRec } from './ring-shape';
import { selfDraws } from './self-mix';
import { FX_U } from './stage';

/** Plain Ice's ring (any Ice-led nova that doesn't heal). */
export const isIceNova = (s: SpellSpec | null | undefined): boolean =>
  !!s && novaOrQuake(s) && (s.look || s.form) === EL.ice && !s.heal;
/** Ice's burst, whatever extras it holds: a burst keeps its leader's look (ring-shape.ts burstLead). */
export const isIceBurst = (e: { text?: string; els?: number }): boolean => e.text === 'imbue' && burstLead(e.els ?? 0) === EL.ice;
/** Ice's Place (Caltrops): its cast's ring stand-in steps aside; the field itself follows the sim's caltrops zones. */
export const isIcePatch = (s: SpellSpec | null | undefined): boolean => !!s && s.shape === 'patch' && (s.look || s.form) === EL.ice;
/** Impale: a self cast with Ice in it (self-mix.ts). */
export const isImpale = (s: SpellSpec | null | undefined): boolean => selfDraws(s, EL.ice);

/**
 * Timing (s) and layout (u). front: the ring's front reaches the radius in `front` × stretchOf(R) (the burst's in
 * `burstFront` × reach / 2.5); grow: a spike shoots up; hold + spread × f: it stands (f its distance out, 0..1); shatter:
 * it breaks; melt: the frost turns damp, then dries.
 */
const Q = { front: 0.3, burstFront: 0.2, geyserFront: 0.12, grow: 0.07, hold: 0.5, spread: 0.32, shatter: 0.16, frostHold: 0.5, melt: 1.6, r0: 0.75, row: 0.42, ringRow: 0.85 };
const lifeOf = (): number => Q.hold + Q.spread + Q.shatter + Q.frostHold + Q.melt + 0.3;
/** Caltrops (C) and Impale (I): C's field spreads out in `front` s and its spikes melt away over `melt` s at the zone's
 * end; I's crown stabs up in `front` s, stands `hold` s and shatters like the ring's. */
const C = { front: 0.3, melt: 0.7, cell: 0.34 }, I = { front: 0.08, hold: 0.4, r: 0.95 };
/** A Stone burst carrying Ice: the smallest of the rings bursting out of its line (stonePops). */
const ICE_POP_R = 1.2;
/** The time a front with ease RING.ease reaching the edge in T s takes to reach f of the way out. */
const eruptAt = (f: number, T: number): number => T * (1 - Math.pow(1 - Math.min(1, Math.max(0, f)), 1 / RING.ease));
const breakAt = (f: number): number => Q.hold + Q.spread * f;
/** Seconds after the cast that the spikes at d u out stand up through a body there: the ring of radius R, or the burst
 * reaching R. The sim hits the whole area on the cast; what a hit carries is drawn when the spikes get there. */
export const iceSpikeArrival = (d: number, R: number, burst: boolean): number => {
  const r0 = burst ? 0.55 : Q.r0, T = burst ? Q.burstFront * Math.max(0.8, R / 2.5) : Q.front * stretchOf(R);
  return eruptAt(Math.max(0, (d - r0) / Math.max(0.1, R - r0)), T) + Q.grow;
};
/** How long after caster `who`'s Ice ring or burst on event tick `tick` its spikes reach (x, y); 0 for none. */
export function iceHitWait(w: World, who: number, x: number, y: number, tick: number): number {
  for (const e of w.events) {
    if (e.who !== who || e.tick !== tick) continue;
    const ring = e.kind === 'burst' && e.look === EL.ice, burst = e.kind === 'move' && isIceBurst(e);
    if (ring || burst) return iceSpikeArrival(Math.hypot(x - e.x, y - e.y), e.amount ?? 0, burst);
  }
  return 0;
}
/** The same for a chain hop off a body an Ice ring or burst struck (its `pop` names the caster); 0 for any other zap. */
export function iceZapWait(w: World, e: { who: number; x: number; y: number; tick: number }): number {
  const pop = w.events.find((p) => p.kind === 'move' && p.text === 'pop' && p.src === e.who && p.tick === e.tick);
  return pop ? iceHitWait(w, pop.who, e.x, e.y, e.tick) : 0;
}
/** A spike's height (u) at f of the way out: the ring's tallest by the caster, the burst's at the far end. */
const heightAt = (f: number, burst: boolean): number => burst ? 0.5 + 1.0 * f : 1.7 - 0.95 * Math.pow(f, 0.8);   // the ring's edge about 0.75 u: smaller ones don't read as able to hurt

const KS = knobUniforms('3d.ice.spikes', {
  uKHeight: [1, { min: 0.3, max: 2.5, help: 'height — how tall the spikes stand: higher = taller spikes' }],
  uKDensity: [1, { min: 0.3, max: 2, help: 'density — how close the spikes stand: higher = more, closer spikes (rebuilt on the next cast)' }],
  uKChips: [1, { min: 0, max: 3, help: 'chips — the glassy chips thrown when the spikes shatter: higher = more and brighter, 0 = none' }],
  uKFrost: [1, { min: 0, max: 2, help: 'frost — the frost glaze on the floor round the spikes: higher = whiter, 0 = none' }],
  uKPuff: [1, { min: 0, max: 3, help: 'puff — the cold breath puffed out where each spike breaks the paving: higher = thicker, 0 = none' }],
  uKRim: [1, { min: 0, max: 3, help: 'rim — the bright edge on the spikes where they turn from you: higher = glassier' }],
  uKLook: [1, { min: 0, max: 1, step: 1, help: 'look — 1: slim shards of clear ice (the knobs below); 0: the earlier chunky blue stakes' }],
  uKSlim: [0.6, { min: 0.3, max: 1.2, step: 0.05, help: 'slim — how thick the ice shards are: lower = thinner, sharper shards (look 1)' }],
  uKClarity: [0.65, { min: 0, max: 1, help: 'clarity — how see-through the ice is: higher = more of the floor shows through, 0 = solid (look 1)' }],
  uKCracks: [1, { min: 0, max: 3, help: 'cracks — the thin fracture planes catching the light inside each shard: higher = brighter, 0 = none (look 1)' }],
  uKFrostBase: [1, { min: 0, max: 2, help: 'frostBase — the frosted white foot of each shard, fading to a clear tip: higher = more frost up the shard (look 1)' }],
  uKRefract: [1, { min: 0, max: 3, help: 'refract — how much the floor behind a shard is bent through it: higher = stronger bending, 0 = none (look 1)' }],
  uKMarks: [1, { min: 0, max: 1, help: 'marks — 1: the paving smashed into big uneven pieces where the spikes stood; 0: the earlier radial cracks over the whole area' }],
  uKHeave: [1, { min: 0, max: 2, help: 'heave — broken chunks of paving tipped up round each spike\'s foot: higher = steeper, 0 = none' }],
  uKRime: [1, { min: 0, max: 3, help: 'rime — frost flung off along each spike the moment it stops: higher = more and brighter, 0 = none' }],
});

// ---- the spikes -----------------------------------------------------------------------------------------------------

const VARIANTS = 3, CAP = 1400, HEAVE_CAP = 2400, RIME_PER = 4, RIME_CAP = 2400;
const prng = (seed: number) => { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const hash = (n: number): number => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
// the facets: deep teal, pale aqua and near white, as the concept's spikes catch the light
const FACETS = [0x0f5a70, 0x2a93b0, 0x78cde2, 0xe9fbff].map((h) => new THREE.Color(h));

/** Rings of points round the axis, joined into facets; unit radius at the foot and unit height. */
export function facetGeometry(rnd: () => number, n: number, rings: [number, number, number][], tip: THREE.Vector3): THREE.BufferGeometry {
  const rs = rings.map(([y, r, j]) => Array.from({ length: n }, (_, i) => {
    const a = (i + (rnd() - 0.5) * 0.5) / n * Math.PI * 2, rr = r * (1 - j + 2 * j * rnd());
    return new THREE.Vector3(Math.cos(a) * rr + tip.x * y * 0.5, y, Math.sin(a) * rr + tip.z * y * 0.5);
  }));
  const pos: number[] = [], col: number[] = [];
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    const p = FACETS[Math.min(3, Math.floor(rnd() * 4.15))];
    for (let i = 0; i < 3; i++) col.push(p.r, p.g, p.b);
  };
  for (let k = 0; k + 1 < rs.length; k++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, A = rs[k], B = rs[k + 1];
    tri(A[i], B[i], A[j]); tri(A[j], B[i], B[j]);
  }
  const top = rs[rs.length - 1];
  for (let i = 0; i < n; i++) tri(top[i], tip, top[(i + 1) % n]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** A stake (look 0): a jagged foot under the floor, one shoulder, a point a little off the axis. */
function stakeGeometry(seed: number): THREE.BufferGeometry {
  const rnd = prng(seed), n = 5 + Math.floor(rnd() * 2);
  const tip = new THREE.Vector3((rnd() - 0.5) * 0.25, 1, (rnd() - 0.5) * 0.25);
  return facetGeometry(rnd, n, [[-0.25, 1, 0.15], [0.42 + rnd() * 0.15, 0.72, 0.2]], tip);
}

/** A shard: a wide foot, then it narrows fast to a long, sharp point, its facets uneven. */
export function shardGeometry(seed: number): THREE.BufferGeometry {
  const rnd = prng(seed), n = 4 + Math.floor(rnd() * 3);
  const tip = new THREE.Vector3((rnd() - 0.5) * 0.3, 1, (rnd() - 0.5) * 0.3);
  return facetGeometry(rnd, n, [[-0.25, 1, 0.15], [0.12 + rnd() * 0.1, 0.8, 0.2], [0.5 + rnd() * 0.12, 0.38, 0.3]], tip);
}

/**
 * A broken chunk of paving: a slab whose corners are pushed about (each corner moved once, so its faces stay joined),
 * the paving's colour on top and a darker broken stone on its sides and underneath.
 */
function chunkGeometry(seed: number): THREE.BufferGeometry {
  const rnd = prng(seed), g = new THREE.BoxGeometry(1, 1, 1), p = g.getAttribute('position') as THREE.BufferAttribute, nr = g.getAttribute('normal') as THREE.BufferAttribute;
  const jit = new Map<string, [number, number, number]>();
  const top = new THREE.Color(0xd8a46c), side = new THREE.Color(0x8f6340), col: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), key = `${Math.sign(x)}${Math.sign(y)}${Math.sign(z)}`;
    if (!jit.has(key)) jit.set(key, [(rnd() - 0.5) * 0.45, y > 0 ? (rnd() - 0.5) * 0.5 : 0, (rnd() - 0.5) * 0.45]);
    const [jx, jy, jz] = jit.get(key)!;
    p.setXYZ(i, x + jx, y + jy, z + jz);
    const c = nr.getY(i) > 0.5 ? top : side;
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * The spikes' material. look 0: stakes (low roughness for the sun's glints, a cold glow inside, a bright rim). look 1:
 * clear ice: a teal tint you see the floor through (more solid at grazing angles and in the frosted foot), the lit facet
 * shading kept for form, thin bright fracture planes inside (three per shard, at angles set by where it stands), and the
 * sun's glint on top.
 */
export function iceMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0, flatShading: true, transparent: true, depthWrite: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, KS.u);
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'attribute float aTint;\nvarying vec3 vObj; varying float vSeed; varying float vTint;\nvoid main() {')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vObj = position; vTint = aTint;
  #ifdef USE_INSTANCING
  vSeed = fract(dot(instanceMatrix[3].xz, vec2(0.7548, 0.5698)) * 13.17);
  #else
  vSeed = 0.5;
  #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${KS.glsl}\nvarying vec3 vObj; varying float vSeed; varying float vTint;\nvoid main() {`)
      .replace('#include <opaque_fragment>', /* glsl */ `
  float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
  float fres = pow(1.0 - facing, 2.0);
  if (uKLook < 0.5) {
    outgoingLight = outgoingLight * 0.85 + diffuseColor.rgb * mix(vec3(0.08, 0.18, 0.22), vec3(0.2, 0.06, 0.24), vTint) + mix(vec3(0.85, 0.97, 1.0), vec3(0.95, 0.8, 1.0), vTint) * fres * 0.5 * uKRim;
    diffuseColor.a = 1.0;
  } else {
    float y = clamp(vObj.y, 0.0, 1.0);
    float cr = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      vec3 pn = normalize(vec3(sin(vSeed * 17.0 + fi * 2.1), 0.5 + 0.9 * fract(vSeed * 7.0 + fi * 0.37), cos(vSeed * 23.0 + fi * 1.7)));
      float d = dot(vObj * vec3(1.0, 2.2, 1.0), pn) * 1.6 + vSeed * 5.0 + fi * 0.31;
      cr = max(cr, 1.0 - smoothstep(0.0, 0.03, abs(fract(d) - 0.5)));
    }
    cr *= uKCracks;
    float grain = fract(sin(dot(floor(vObj * 14.0), vec3(12.99, 78.23, 37.71))) * 4375.5);
    float frost = (1.0 - smoothstep(0.0, 0.2 * uKFrostBase, y - 0.04 + 0.1 * (grain - 0.5))) * step(0.01, uKFrostBase);
    float shade = dot(outgoingLight, vec3(0.333)), tone = 0.75 + 0.5 * dot(vColor.rgb, vec3(0.333));
    // a deep saturated teal body (pale ice washed out to white straw on the sand), white kept for edges and glints
    // vTint (0..1, per instance; geometry without aTint reads 0): Arcane's violet through the body, its rim and frost
    vec3 col = mix(vec3(0.06, 0.36, 0.52), vec3(0.34, 0.1, 0.5), vTint) * (0.55 + 0.8 * shade) * tone;
    col += mix(vec3(0.6, 0.88, 1.0), vec3(0.92, 0.66, 1.0), vTint) * (fres * 0.45 * uKRim + cr * 0.45);
    col = mix(col, mix(vec3(0.72, 0.88, 0.97), vec3(0.88, 0.76, 0.98), vTint) * (0.7 + 0.4 * shade), frost * 0.85);
    col += vec3(1.0) * pow(clamp(shade - 0.6, 0.0, 1.0), 2.0) * 1.5;
    diffuseColor.a = mix(1.0 - 0.6 * uKClarity, 1.0, clamp(max(max(fres * 0.9, frost), cr * 0.5), 0.0, 1.0));
    outgoingLight = col;
  }
  #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'ice-spike-3';
  return m;
}

/** The refraction: each shard drawn into the stage's distortion pass, bending the frame by its view-space normal. */
const REFRACT_VERT = /* glsl */ `
varying vec3 vN; varying float vViewZ;
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  vec4 mv = viewMatrix * m * vec4(position, 1.0);
  vN = normalize(mat3(viewMatrix) * mat3(m) * normal); vViewZ = mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const REFRACT_FRAG = /* glsl */ `
#include <packing>
${KS.glsl}
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar;
varying vec3 vN; varying float vViewZ;
void main() {
  float scene = -perspectiveDepthToViewZ(texture2D(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  if (-vViewZ > scene + 0.12 || uKLook < 0.5) discard;   // hidden behind something nearer
  gl_FragColor = vec4(vN.xy * 2.5 * uKRefract, 1.0, 1.0);
}`;

/** One spike of a cast, fixed at the cast from its seed. main: not a companion (only mains leave marks, slabs and rime). */
interface Spike { x: number; z: number; f: number; h: number; w: number; lean: number; dx: number; dz: number; yaw: number; v: number; tE: number; tB: number; s: number; main: boolean; dur?: number }

type Kind = 'ring' | 'burst' | 'caltrops' | 'impale';
/**
 * A cast's record. end: the age (s) its spikes are all gone and the frost starts to melt (a caltrops zone's moves with the
 * zone, read each step); a caltrops spike's tB is its offset from end. zone: the caltrops zone it follows.
 */
interface Rec { kind: Kind; rec: RingRec; face: number; half: number; T: number; spikes: Spike[] | null; density: number; ver: number; end: number; zone?: string;
  /** Arcane's violet on the shards (0..1): caltrops carrying Arcane. */
  tint?: number }
const recLife = (r: Rec): number => r.end + Q.frostHold + Q.melt + 0.3;
const ENDS: Record<'ring' | 'burst' | 'impale', number> = { ring: Q.hold + Q.spread + Q.shatter + 0.1, burst: Q.hold + Q.spread + Q.shatter + 0.1, impale: I.hold + Q.shatter + 0.15 };

/**
 * Caltrops (a field of jagged spikes, thinning at the edge): clusters of small sharp shards on
 * a jittered grid over the zone, pointing every which way (as caltrops do), shorter toward a ragged edge where the
 * clusters thin out. They come up from the middle out as the field lands and melt away when the zone ends.
 */
function layoutCaltrops(r: Rec, rnd: () => number): Spike[] {
  const out: Spike[] = [], R = r.rec.r, cell = C.cell / r.density, n = Math.ceil(R / cell);
  for (let gx = -n; gx <= n; gx++) for (let gz = -n; gz <= n; gz++) {
    const px = (gx + (rnd() - 0.5) * 0.9) * cell, pz = (gz + (rnd() - 0.5) * 0.9) * cell, d = Math.hypot(px, pz), f = d / R;
    const edge = 0.82 + 0.22 * Math.sin(Math.atan2(pz, px) * 3 + r.rec.seed) * Math.sin(Math.atan2(pz, px) * 5 + 1.7);
    if (rnd() > 0.88 * (1 - Math.max(0, Math.min(1, (f - edge * 0.6) / (edge * 0.45))))) continue;
    const k = 1 + Math.floor(rnd() * (f < 0.6 ? 3 : 2)), tE = eruptAt(f, C.front) + rnd() * 0.06;
    for (let j = 0; j < k; j++) {
      const a = rnd() * Math.PI * 2, o = j ? 0.06 + 0.08 * rnd() : 0, h = (0.38 + 0.4 * rnd()) * (1 - 0.3 * Math.min(1, f));
      out.push({ x: r.rec.x + px + Math.cos(a) * o, z: r.rec.y + pz + Math.sin(a) * o, f, h, w: 0.07 + h * 0.28, lean: 0.15 + 0.6 * rnd(), dx: Math.cos(a + 1), dz: Math.sin(a + 1), yaw: rnd() * 6.28, v: Math.floor(rnd() * VARIANTS), tE: tE + j * 0.02, tB: rnd() * 0.4, s: rnd(), main: j === 0, dur: C.melt });
    }
  }
  return out;
}

/**
 * Impale (spikes stabbing up under you): a crown of tall spikes rooted just outside the caster and splayed out past
 * them (the body hides anything inside it), two nearly upright through the middle, a short ring of smaller ones round
 * them; they stand a moment and shatter like the ring's.
 */
function layoutImpale(r: Rec, rnd: () => number): Spike[] {
  const out: Spike[] = [], at = (d: number, a: number) => ({ x: r.rec.x + Math.cos(a) * d, z: r.rec.y + Math.sin(a) * d, dx: Math.cos(a), dz: Math.sin(a) });
  const push = (d: number, a: number, h: number, lean: number, tE: number, f: number) =>
    out.push({ ...at(d, a), f, h, w: 0.1 + h * 0.2, lean, yaw: rnd() * 6.28, v: Math.floor(rnd() * VARIANTS), tE, tB: I.hold + rnd() * 0.08, s: rnd(), main: true });
  // the caster's body hides whatever stands inside it, so the crown splays out round them like a cage: the big ones
  // rooted just outside the body and leaning out past it, taller than the wizard's hat
  for (let i = 0; i < 2; i++) push(0.05 + 0.08 * rnd(), rnd() * 6.28, 1.6 + 0.4 * rnd(), 0.1 + 0.1 * rnd(), rnd() * 0.02, 0);
  const n = 9, a0 = rnd() * 6.28;
  for (let i = 0; i < n; i++) push(0.32 + 0.18 * rnd(), a0 + (i + (rnd() - 0.5) * 0.5) / n * 6.28, 1.5 + 0.7 * rnd(), 0.35 + 0.3 * rnd(), 0.01 + rnd() * 0.03, 0.4);
  for (let i = 0; i < 8; i++) push(0.7 + 0.25 * rnd(), a0 + (i + 0.5 + (rnd() - 0.5) * 0.6) / 8 * 6.28, 0.55 + 0.35 * rnd(), 0.6 + 0.25 * rnd(), I.front + rnd() * 0.03, 1);
  return out;
}

/** Lay out a cast's spikes: rows from Q.r0 out to its radius, inside its fan, each with a smaller companion now and then. */
function layout(r: Rec): Spike[] {
  const rnd = prng(r.rec.seed * 7919 + r.rec.who * 131 + 17);
  if (r.kind === 'caltrops') return layoutCaltrops(r, rnd);
  if (r.kind === 'impale') return layoutImpale(r, rnd);
  const out: Spike[] = [], R = r.rec.r, burst = r.kind === 'burst';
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
      out.push({ ...base, x: r.rec.x + dx * d, z: r.rec.y + dz * d, h, w: 0.1 + h * 0.2, lean: (burst ? 0.35 : 0.2) + 0.45 * f + (rnd() - 0.5) * 0.3, yaw: rnd() * 6.28, v: Math.floor(rnd() * VARIANTS), s: rnd(), main: true });
      if (rnd() < (burst ? 0.55 : 0.55 - 0.3 * f)) {
        // a smaller one leaning off its side: spikes come up in clusters
        const sg = rnd() < 0.5 ? -1 : 1, o = 0.14 + 0.1 * rnd(), ch = h * (0.45 + 0.25 * rnd());
        out.push({ ...base, x: r.rec.x + dx * d - dz * o * sg, z: r.rec.y + dz * d + dx * o * sg, h: ch, w: 0.08 + ch * 0.2, lean: 0.5 + 0.3 * rnd(), dx: dx * 0.6 - dz * sg * 0.8, dz: dz * 0.6 + dx * sg * 0.8, yaw: rnd() * 6.28, v: Math.floor(rnd() * VARIANTS), tE: tE + 0.02, tB: tB + 0.03, s: rnd(), main: false });
      }
    }
  }
  return out;
}

/** A spike's height share at age a: shoots up with a small overshoot, stands, then breaks away (0 when gone). */
function riseOf(s: Spike, a: number, tB: number): { up: number; gone: number } {
  if (a < s.tE) return { up: 0, gone: 0 };
  const g = Math.min(1, (a - s.tE) / Q.grow), c = 1.7, up = 1 + (c + 1) * Math.pow(g - 1, 3) + c * Math.pow(g - 1, 2);
  const gone = Math.max(0, Math.min(1, (a - tB) / (s.dur ?? Q.shatter)));
  return { up, gone };
}
/** When a spike stops (its overshoot peaks): the rime flies off then. */
const stopOf = (s: Spike): number => s.tE + Q.grow * 0.75;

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
uniform vec2 uC; uniform float uFront, uR, uFrost, uMelt, uSeedF, uRow, uR0F, uBroken;
${FAN}
// broken pieces: the distance to the nearest break between cells (F2 - F1), the cell, and where p sits from its middle
float pieces(vec2 p, float s, out vec2 id, out vec2 rel) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0; id = i; rel = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), c = i + g;
    vec2 o = vec2(fxH3(vec3(c, s)), fxH3(vec3(c, s + 7.0))) * 0.85 + 0.075;
    vec2 r = g + o - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = c; rel = -r; } else if (d < d2) d2 = d;
  }
  return sqrt(d2) - sqrt(d1);
}
vec4 decal(vec3 wp) {
  vec2 d = wp.xz - uC; float rr = length(d), th = atan(d.y, d.x);
  if (rr > uR + 0.6) return vec4(0.0);
  float fan = fanK(th);
  float edge = uFront * (0.88 + 0.22 * vnoise3(vec3(cos(th) * 3.0, sin(th) * 3.0, uSeedF)));
  float m = (1.0 - smoothstep(edge - 0.45, edge, rr)) * fan * smoothstep(0.1, 0.4, rr);
  if (m <= 0.0) return vec4(0.0);
  // radial cracks: lines out from the centre, wobbling, some cut short; a few cross cracks between them (marks 0)
  float N = 22.0, cell = th / 6.2831853 * N + 0.35 * (vnoise3(vec3(rr * 1.4, uSeedF, 1.0)) - 0.5) * 2.0;
  float ci = floor(cell), on = step(0.3, fract(sin(ci * 91.7 + uSeedF) * 4375.5));
  float len = uR * (0.45 + 0.55 * fract(sin(ci * 37.1 + uSeedF) * 9137.3));
  float dist = abs(fract(cell) - 0.5) * rr * 6.2831853 / N;
  float crack = on * (1.0 - smoothstep(0.012, 0.035, dist)) * step(rr, min(len, edge));
  float xc = abs(vnoise3(vec3(wp.xz * 1.7, uSeedF + 4.0)) - 0.5);
  crack = max(crack, (1.0 - smoothstep(0.008, 0.022, xc)) * step(0.55, vnoise3(vec3(wp.xz * 0.6, uSeedF + 9.0))) * 0.8);
  crack *= 1.0 - uKMarks;
  // the frost: feathery white crystals; a lighter glaze over smashed paving (marks 1)
  float feather = smoothstep(0.35, 0.8, fbm3(vec3(wp.xz * 3.5, uSeedF))) + 0.35;
  float frost = m * uFrost * uKFrost * feather * mix(1.0, 0.5, uKMarks);
  vec3 cf = vec3(0.78, 0.93, 1.0);
  float af = clamp(frost * 0.3, 0.0, 0.6);
  float ac = clamp(crack * m * (uFrost + 0.6 * uMelt) * 0.9, 0.0, 0.95);
  // melting: a damp darker patch, drying from its edge
  float damp = uMelt * (1.0 - smoothstep(edge * (0.4 + 0.5 * uMelt) - 0.4, edge * (0.4 + 0.5 * uMelt), rr)) * fan * 0.32;
  vec3 c = cf * af + vec3(0.05, 0.11, 0.14) * ac * (1.0 - af) + vec3(0.05, 0.07, 0.08) * damp;
  float a = max(max(af, ac), damp);
  c += vec3(0.5, 0.65, 0.7) * crack * m * uFrost * 0.25 * (1.0 - smoothstep(0.012, 0.05, dist));
  // smashed paving (marks 1): the floor broken into big uneven pieces, no dots and nothing repeating. Only where spikes
  // stood: the whole wedge of a burst, the rows of a ring. Each piece split from its neighbours by a dark break, about
  // half of them tipped, one edge catching the light and the other in shadow.
  float band = uHalf > 3.1 && uRow > 0.0 ? 1.0 - smoothstep(0.22, 0.42, abs(fract((rr - uR0F) / uRow + 0.5) - 0.5) * uRow) : 1.0;
  float sm = m * band * uKMarks * uBroken;
  if (sm > 0.0) {
    vec2 q = wp.xz * 2.1 + 0.35 * vec2(vnoise3(vec3(wp.xz * 1.3, uSeedF + 11.0)), vnoise3(vec3(wp.xz * 1.3, uSeedF + 17.0)));
    vec2 id, rel;
    float e = pieces(q, uSeedF, id, rel);
    float brk = 1.0 - smoothstep(0.025, 0.08, e);
    // smaller splits inside some pieces
    vec2 id2, rel2;
    float e2 = pieces(q * 2.3 + 5.0, uSeedF + 3.0, id2, rel2);
    brk = max(brk, (1.0 - smoothstep(0.02, 0.06, e2)) * 0.55 * step(0.55, fxH3(vec3(id, uSeedF + 21.0))));
    float ha = fxH3(vec3(id, uSeedF + 1.0)) * 6.2831853, tipped = step(0.45, fxH3(vec3(id, uSeedF + 2.0)));
    float side = dot(rel, vec2(cos(ha), sin(ha))) * 2.4;
    float shade = clamp(-side, 0.0, 1.0) * 0.42 * tipped, lit = clamp(side, 0.0, 1.0) * 0.22 * tipped;
    vec3 dk = vec3(0.07, 0.045, 0.028);
    float ab = brk * 0.8 * sm, as = shade * sm;
    c = c * (1.0 - ab) + dk * ab;
    c = c * (1.0 - as) + dk * as;
    a = max(a, max(ab, as));
    c += vec3(0.34, 0.28, 0.2) * lit * sm;
  }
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
float spikeH(float f) { return uBurst > 0.5 ? 0.5 + 1.0 * f : 1.7 - 0.95 * pow(f, 0.8); }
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

/**
 * Rime: RIME_PER puffs per spike, flung off along
 * its axis from somewhere up its length the moment it stops, with the momentum it had, slowing in the air and fading.
 * uSp: row 0 the spike's foot (x, ground, z) and height, row 1 its axis and the time it stops.
 */
const RIME = /* glsl */ `
${KS.glsl}
uniform sampler2D uSp; uniform float uN, uAge;
Particle emitParticle(float k, float back) {
  Particle o = P0();
  float i = mod(k, uN), j = floor(k / uN);
  if (uKRime <= 0.0 || j >= ${RIME_PER}.0 || j >= ${RIME_PER}.0 * min(1.0, uKRime) + 0.5) return o;
  vec4 A = texelFetch(uSp, ivec2(int(i), 0), 0), B = texelFetch(uSp, ivec2(int(i), 1), 0);
  float t = uAge - back - B.w - 0.015 * rnd(k, 1.0), life = 0.4 + 0.35 * rnd(k, 2.0), q = t / life;
  if (q < 0.0 || q >= 1.0) return o;
  float s = 0.4 + 0.6 * rnd(k, 3.0);
  vec3 ax = B.xyz, side = normalize(cross(ax, vec3(rnd(k, 4.0) - 0.5, 0.2, rnd(k, 5.0) - 0.5)) + 1e-4);
  vec3 p0 = A.xyz + ax * A.w * uKHeight * s;
  vec3 v = ax * (2.2 + 3.2 * rnd(k, 6.0)) * (0.5 + 0.5 * s) + side * (0.5 + 0.9 * rnd(k, 7.0));
  float dr = 5.5;
  o.alive = true;
  o.pos = p0 + v * (1.0 - exp(-dr * t)) / dr + vec3(0.0, -0.5 * t * t, 0.0);
  o.size = (0.05 + 0.13 * q) * (0.6 + 0.6 * rnd(k, 8.0)) * (0.6 + 0.3 * min(A.w, 1.6));
  o.stretch = 0.025;
  o.col = vec4(rnd(k, 9.0), 0.0, 0.0, (1.0 - q) * (1.0 - q) * min(1.0, uKRime));
  return o;
}`;
const RIME_LOOK = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  // powdery white frost with now and then a bright crystal in it
  float r2 = dot(uv, uv), m = exp(-r2 * 3.0) * col.w, core = exp(-r2 * 16.0) * col.w * step(0.65, col.x);
  return vec4(vec3(0.88, 0.96, 1.0) * m * 0.95 + vec3(1.5, 1.7, 1.9) * core, m * 0.85);
}`;

class Slot {
  readonly group = new THREE.Group();
  readonly frost: GroundDecal;
  readonly parts: ParticleBatch;
  readonly rime: ParticleBatch;
  readonly F = { uFace: { value: 0 }, uHalf: { value: Math.PI } };
  readonly D = { uC: { value: new THREE.Vector2() }, uFront: { value: 0 }, uR: { value: 1 }, uFrost: { value: 0 }, uMelt: { value: 0 }, uSeedF: { value: 0 }, uRow: { value: Q.ringRow }, uR0F: { value: Q.r0 }, uBroken: { value: 1 }, ...this.F, ...KS.u };
  readonly P = { uAge: { value: 0 }, uR: { value: 1 }, uR0: { value: Q.r0 }, uT: { value: 0.3 }, uBurst: { value: 0 }, uHold: { value: Q.hold }, uSpread: { value: Q.spread }, uC: { value: new THREE.Vector3() }, ...this.F, ...KS.u };
  readonly RU = { uAge: this.P.uAge, uN: { value: 1 }, uSp: { value: null as THREE.DataTexture | null }, ...KS.u };
  private covered = '';
  private bound = '';

  constructor(seed: number, private heightAt: HeightAt) {
    this.frost = new GroundDecal({ look: FROST, uniforms: this.D, order: -1, step: 0.25 }, heightAt);
    this.parts = new ParticleBatch({ motion: PARTS, look: PART_LOOK, cap: N_PART, uniforms: this.P, order: 5, soft: 0.15 });
    this.parts.u.uSeed.value = seed; this.parts.count = N_PART;
    this.rime = new ParticleBatch({ motion: RIME, look: RIME_LOOK, cap: RIME_CAP, uniforms: this.RU, order: 6, soft: 0.1 });
    this.rime.u.uSeed.value = seed + 7; this.rime.count = 0;
    this.frost.mesh.name = 'ice.frost'; this.parts.mesh.name = 'ice.chips'; this.rime.mesh.name = 'ice.rime';
    this.group.add(this.frost.mesh, this.parts.mesh, this.rime.mesh);
  }

  cover(key: string, x: number, z: number, r: number): void {
    if (this.covered === key) return;
    this.covered = key; const p = r + 0.8;
    this.frost.cover({ x0: x - p, z0: z - p, x1: x + p, z1: z + p });
  }

  /** Point the rime at a cast's spikes (once per cast and layout). */
  bind(r: Rec): void {
    const key = `${r.rec.tick}:${r.rec.who}:${r.kind}:${r.ver}`;
    if (this.bound === key || !r.spikes) return;
    this.bound = key;
    const mains = r.spikes.filter((s) => s.main).slice(0, CAP);
    // the rime's spikes: where (foot, height) and which way (axis) each one stands, and when it stops
    const n = Math.max(1, mains.length), data = new Float32Array(n * 2 * 4);
    mains.forEach((s, i) => {
      const sl = Math.sin(s.lean), o = i * 4, o2 = (n + i) * 4;
      data[o] = s.x; data[o + 1] = this.heightAt(s.x, s.z); data[o + 2] = s.z; data[o + 3] = s.h;
      data[o2] = s.dx * sl; data[o2 + 1] = Math.cos(s.lean); data[o2 + 2] = s.dz * sl; data[o2 + 3] = stopOf(s);
    });
    this.RU.uSp.value?.dispose();
    const tex = new THREE.DataTexture(data, n, 2, THREE.RGBAFormat, THREE.FloatType);
    tex.needsUpdate = true;
    this.RU.uSp.value = tex; this.RU.uN.value = n;
    this.rime.count = Math.min(RIME_CAP, n * RIME_PER);
  }

  hide(): void { this.group.visible = false; }
  dispose(): void { this.frost.dispose(); this.parts.dispose(); this.rime.dispose(); this.RU.uSp.value?.dispose(); }
}

export class IceSpikesFx {
  /** The frost, marks, chips and rime: in the effects scene. */
  readonly group = new THREE.Group();
  /** The spikes and heaved slabs: in the world scene (lit, casting shadows). */
  readonly meshes = new THREE.Group();
  /** The shards' refraction: the host adds it to the stage's distortion scene (FxStage.distort). */
  readonly haze = new THREE.Group();
  private readonly rings = new RingTracker(isIceNova, lifeOf);
  private bursts: Rec[] = [];
  private readonly geysers = new GeyserWatch();
  /** Layouts kept per ring (by tick and caster), so they're built once. */
  private ringRecs = new Map<string, Rec>();
  /** Caltrops fields, by their zone. */
  private fields = new Map<string, Rec>();
  private slots: Slot[] = [];
  private stakes: THREE.InstancedMesh[] = [];
  private shards: THREE.InstancedMesh[] = [];
  private bent: THREE.InstancedMesh[] = [];
  private slabs: THREE.InstancedMesh[] = [];
  /** The shards' per-instance tint (their refraction twins share the geometry and ignore it). */
  private tints: THREE.InstancedBufferAttribute[] = [];
  private ver = 0;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private q2 = new THREE.Quaternion();
  private p = new THREE.Vector3(); private s = new THREE.Vector3(); private ax = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0);
  heightAt: HeightAt = () => 0;

  constructor() {
    const mat = iceMaterial();
    const bend = new THREE.ShaderMaterial({ uniforms: { ...FX_U, ...KS.u }, vertexShader: REFRACT_VERT, fragmentShader: REFRACT_FRAG, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    for (let v = 0; v < VARIANTS; v++) {
      const st = new THREE.InstancedMesh(stakeGeometry(907 + v * 311), mat, CAP);
      const sg = shardGeometry(1291 + v * 577), sh = new THREE.InstancedMesh(sg, mat, CAP), bn = new THREE.InstancedMesh(sg, bend, CAP);
      const tint = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1);
      sg.setAttribute('aTint', tint); this.tints.push(tint);
      for (const im of [st, sh]) { im.castShadow = true; im.frustumCulled = false; im.count = 0; im.name = 'ice.spikes'; this.meshes.add(im); }
      bn.frustumCulled = false; bn.count = 0; bn.name = 'ice.refract'; this.haze.add(bn);
      this.stakes.push(st); this.shards.push(sh); this.bent.push(bn);
    }
    // the smashed paving: broken chunks, lit by the scene
    const slabMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    for (let v = 0; v < VARIANTS; v++) {
      const im = new THREE.InstancedMesh(chunkGeometry(4021 + v * 733), slabMat, HEAVE_CAP);
      im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.count = 0; im.name = 'ice.heave';
      this.slabs.push(im); this.meshes.add(im);
    }
  }

  private slot(i: number): Slot {
    while (this.slots.length <= i) { const s = new Slot(613 + this.slots.length * 29, this.heightAt); this.slots.push(s); this.group.add(s.group); }
    return this.slots[i];
  }

  afterStep(w: World): void {
    this.rings.afterStep(w);
    const tick = w.clock[0], has = (who: number, kind: Kind) => this.bursts.some((b) => b.rec.tick === tick && b.rec.who === who && b.kind === kind);
    // an Ice geyser going off: the ring's spikes bursting up out of the ground where it was placed, quicker than a cast
    // ring's, as the whole patch erupts at once (geyser.ts)
    for (const g of this.geysers.afterStep(w)) {
      if (g.extra !== EL.ice || this.bursts.some((b) => b.rec.tick === tick && b.rec.x === g.x && b.rec.y === g.y)) continue;
      this.bursts.push({ kind: 'ring', rec: { tick, who: g.owner, x: g.x, y: g.y, r: g.r, seed: (tick * 41 + Math.round(g.x * 13)) % 9973, path: [] }, face: 0, half: Math.PI, T: Q.geyserFront, spikes: null, density: 1, ver: 0, end: ENDS.ring });
    }
    for (const e of w.events) {
      if (e.who < 0 || e.who >= MAX_SEATS) continue;
      // a Stone burst carrying Ice: small rings of Ice's spikes bursting up out of the line as Earth's spines reach them,
      // quick as a geyser's (a ring smaller than ICE_POP_R would be one tight clump)
      if (e.kind === 'move' && stoneExtra(e) === EL.ice && !this.bursts.some((b) => b.rec.cast === tick && b.rec.who === e.who)) {
        for (const p of stonePops(e)) this.bursts.push({ kind: 'ring', rec: { tick: tick + p.wait, cast: tick, who: e.who, x: p.x, y: p.y, r: Math.max(p.r, ICE_POP_R), seed: (tick * 41 + Math.round(p.x * 13 + p.y * 7)) % 9973, path: [] }, face: 0, half: Math.PI, T: Q.geyserFront, spikes: null, density: 1, ver: 0, end: ENDS.ring });
      }
      if (e.kind === 'move' && isIceBurst(e) && !has(e.who, 'burst')) {
        const face = Math.atan2((e.y2 ?? e.y) - e.y, (e.x2 ?? e.x) - e.x), r = e.amount ?? 2.5;
        this.bursts.push({ kind: 'burst', rec: { tick, who: e.who, x: e.x, y: e.y, r, seed: tick % 9973, path: [] }, face, half: (e.half ?? 0.17) * Math.PI * 2, T: Q.burstFront * Math.max(0.8, r / 2.5), spikes: null, density: 1, ver: 0, end: ENDS.burst });
      }
      if (e.kind === 'cast' && w.seats.active[e.who] && isImpale(specOf(w, e.who)) && !has(e.who, 'impale')) {
        const x = w.bodies.x[e.who], y = w.bodies.y[e.who];
        this.bursts.push({ kind: 'impale', rec: { tick, who: e.who, x, y, r: I.r, seed: (tick * 7 + e.who) % 9973, path: [] }, face: 0, half: Math.PI, T: I.front, spikes: null, density: 1, ver: 0, end: ENDS.impale });
      }
    }
    this.bursts = this.bursts.filter((b) => (tick - b.rec.tick) / 60 < recLife(b) + 0.1);
    // Caltrops: every caltrops zone (Ice's Place, and the Ice bow's guards), followed from the step it appears; its spikes
    // melt from the zone's end, which moves if the zone ends early
    const z = w.zones, seen = new Set<string>();
    for (let k = 0; k < z.type.length; k++) {
      if (z.type[k] !== ZONE.caltrops || z.life[k] <= 0) continue;
      const key = `${k}:${z.x[k].toFixed(2)}:${z.y[k].toFixed(2)}`;
      seen.add(key);
      const r = this.fields.get(key);
      const nA = caltropCount(w, k, EL.arcane), tint = nA ? Math.min(0.8, 0.5 + 0.1 * nA) : 0;
      if (r) { r.end = (tick - r.rec.tick + z.life[k]) / 60 - C.melt; r.tint = tint; continue; }
      this.fields.set(key, { tint,  kind: 'caltrops', rec: { tick, who: z.owner[k], x: z.x[k], y: z.y[k], r: z.r[k], seed: (tick * 13 + k * 7) % 9973, path: [] }, face: 0, half: Math.PI, T: C.front, spikes: null, density: 1, ver: 0, end: z.life[k] / 60 - C.melt, zone: key });
    }
    for (const [key, r] of this.fields) {
      const a = (tick - r.rec.tick) / 60;
      if (!seen.has(key)) r.end = Math.min(r.end, a - C.melt * 0.5);
      if (a > recLife(r) + 0.1) this.fields.delete(key);
    }
  }

  rewind(tick: number): void {
    this.rings.rewind(tick); this.bursts = this.bursts.filter((b) => (b.rec.cast ?? b.rec.tick) <= tick);
    for (const [key, r] of this.fields) if (r.rec.tick > tick) this.fields.delete(key);
  }

  /** Draw at time t (s, the sim clock). */
  update(_w: World, t: number, lights: SpellLights | null): void {
    const live: Rec[] = [];
    const keep = new Set<string>();
    for (const rec of this.rings.live(t)) {
      const key = `${rec.tick}:${rec.who}`;
      keep.add(key);
      let r = this.ringRecs.get(key);
      if (!r || r.rec !== rec) { r = { kind: 'ring', rec, face: 0, half: Math.PI, T: Q.front * stretchOf(rec.r), spikes: null, density: 1, ver: 0, end: ENDS.ring }; this.ringRecs.set(key, r); }
      live.push(r);
    }
    for (const k of [...this.ringRecs.keys()]) if (!keep.has(k)) this.ringRecs.delete(k);
    for (const b of [...this.bursts, ...this.fields.values()]) { const a = t - b.rec.tick / 60; if (a >= 0 && a <= recLife(b)) live.push(b); }
    const ice = KS.k.uKLook.v > 0.5, set = ice ? this.shards : this.stakes;
    const counts = new Array(VARIANTS).fill(0), slabs = { n: new Array(VARIANTS).fill(0) as number[] };
    live.forEach((r, i) => this.draw(this.slot(i), r, t - r.rec.tick / 60, set, ice, counts, slabs, lights));
    for (let i = live.length; i < this.slots.length; i++) this.slots[i].hide();
    for (let v = 0; v < VARIANTS; v++) {
      for (const im of [this.stakes[v], this.shards[v], this.bent[v]]) im.count = 0;
      set[v].count = counts[v]; set[v].instanceMatrix.needsUpdate = true;
      if (ice) { this.bent[v].count = KS.k.uKRefract.v > 0 ? counts[v] : 0; this.bent[v].instanceMatrix.needsUpdate = true; this.tints[v].needsUpdate = true; }
    }
    this.slabs.forEach((im, v) => { im.count = slabs.n[v]; im.instanceMatrix.needsUpdate = true; });
    // the distortion pass runs whenever anything in it shows: only while shards stand
    this.haze.visible = ice && KS.k.uKRefract.v > 0 && counts.some((c) => c > 0);
  }

  private draw(s: Slot, r: Rec, a: number, set: THREE.InstancedMesh[], ice: boolean, counts: number[], slabs: { n: number[] }, lights: SpellLights | null): void {
    const dens = KS.k.uKDensity.v;
    if (!r.spikes || r.density !== dens) { r.density = dens; r.spikes = layout(r); r.ver = ++this.ver; }
    const R = r.rec.r, burst = r.kind === 'burst', cal = r.kind === 'caltrops', imp = r.kind === 'impale';
    const cx = r.rec.x, cz = r.rec.y, g = this.heightAt(cx, cz), hk = KS.k.uKHeight.v;
    const slim = ice ? KS.k.uKSlim.v : 1, heave = cal ? 0 : KS.k.uKHeave.v * KS.k.uKMarks.v;
    const melt = Math.max(0, Math.min(1, (a - r.end - Q.frostHold) / Q.melt));
    // the spikes
    for (const sp of r.spikes) {
      const tB = cal ? r.end + sp.tB : sp.tB;
      const { up, gone } = riseOf(sp, a, tB);
      if (up > 0 && gone < 1 && counts[sp.v] < CAP) {
        const h = sp.h * hk * up * (1 - 0.35 * gone), w = sp.w * slim * Math.min(1, up * 1.4) * (1 - gone);
        if (w > 0.005) {
          this.ax.set(sp.dz, 0, -sp.dx).normalize();
          this.q.setFromAxisAngle(this.up, sp.yaw); this.q2.setFromAxisAngle(this.ax, sp.lean); this.q.premultiply(this.q2);
          this.p.set(sp.x, this.heightAt(sp.x, sp.z) - 0.1 * sp.h - 0.3 * sp.h * gone, sp.z);
          this.s.set(w, h, w);
          this.m.compose(this.p, this.q, this.s);
          set[sp.v].setMatrixAt(counts[sp.v], this.m);
          if (ice) { this.bent[sp.v].setMatrixAt(counts[sp.v], this.m); this.tints[sp.v].setX(counts[sp.v], r.tint ?? 0); }
          counts[sp.v]++;
        }
      }
      // the paving smashed round a main spike's foot: broken slabs tipped up away from it as it bursts through, staying
      // tipped (half as much) after it breaks, so the ground stays smashed; sinking away as the floor dries
      if (!sp.main || heave <= 0 || a < sp.tE || melt >= 1) continue;
      const pop = Math.min(1, (a - sp.tE) / 0.06), settle = Math.max(0, Math.min(1, (a - tB) / 0.25));
      const tilt = heave * (0.45 + 0.3 * sp.s) * pop * (1 - 0.5 * settle), n = sp.h > 0.9 ? 4 : sp.h > 0.5 ? 3 : 2, gy = this.heightAt(sp.x, sp.z) - 0.03;
      const sz = 0.55 + 0.5 * Math.min(1, sp.h);
      for (let k = 0; k < n; k++) {
        const ang = sp.yaw + (k + 0.4 * hash(sp.s * 50 + k)) * Math.PI * 2 / n, cs = Math.cos(ang), sn = Math.sin(ang);
        const lx = (0.16 + 0.12 * hash(sp.s * 70 + k)) * sz, lz = (0.13 + 0.1 * hash(sp.s * 90 + k)) * sz, ly = 0.07 * sz;
        const off = sp.w * slim * 0.7 + lx * 0.42;
        const cv = Math.floor(hash(sp.s * 110 + k) * VARIANTS);
        // tip about the slab's own tangent so its inner edge (toward the spike) rises
        this.ax.set(-sn, 0, cs);
        this.q.setFromAxisAngle(this.up, -ang); this.q2.setFromAxisAngle(this.ax, -tilt); this.q.premultiply(this.q2);
        this.p.set(sp.x + cs * off, gy + ly * 0.25 + Math.sin(tilt) * lx * 0.35 - 0.15 * melt, sp.z + sn * off);
        this.s.set(lx, ly, lz);
        this.m.compose(this.p, this.q, this.s);
        if (slabs.n[cv] < HEAVE_CAP) this.slabs[cv].setMatrixAt(slabs.n[cv]++, this.m);
      }
    }
    s.group.visible = true;
    s.bind(r);
    s.F.uFace.value = r.face; s.F.uHalf.value = burst ? r.half : Math.PI;
    // the floor: frost spreading behind the front, cracked; melting to a damp patch after the spikes go
    const r0 = burst ? 0.55 : imp || cal ? 0.15 : Q.r0, frontF = Math.min(1, a <= 0 ? 0 : 1 - Math.pow(1 - Math.min(1, a / r.T), RING.ease));
    s.cover(`${r.rec.tick}:${r.rec.who}:${r.kind}`, cx, cz, R);
    s.D.uC.value.set(cx, cz); s.D.uR.value = R; s.D.uFront.value = r0 + (R + 0.3 - r0) * frontF;
    s.D.uFrost.value = Math.min(1, a / 0.1) * (1 - Math.min(1, melt * 1.6)) * (cal ? 0.45 : 1); s.D.uMelt.value = melt * (1 - melt);
    s.D.uSeedF.value = hash(r.rec.seed + r.rec.who) * 50;
    s.frost.mesh.visible = a < recLife(r);
    // the smashed paving: under the rows the spikes stood in (the ring), all over (the burst, Impale), none under
    // caltrops (they lie on the floor); fading as the floor dries
    s.D.uRow.value = r.kind === 'ring' ? Q.ringRow / dens : -1; s.D.uR0F.value = r0; s.D.uBroken.value = cal ? 0 : 1 - melt;
    // chips, breath, glitter, rime (caltrops melt: no chips or glitter)
    const hold = cal ? 1e4 : imp ? I.hold : Q.hold, spread = imp ? 0.05 : Q.spread;
    s.P.uAge.value = Math.max(0, a); s.P.uR.value = R; s.P.uR0.value = r0; s.P.uT.value = r.T; s.P.uBurst.value = burst ? 1 : 0;
    s.P.uHold.value = hold; s.P.uSpread.value = spread; s.P.uC.value.set(cx, g, cz);
    s.parts.mesh.visible = a < (cal ? C.front + 1.5 : hold + spread + 2.2);
    s.rime.mesh.visible = KS.k.uKRime.v > 0 && a < r.T + 1;
    // a cold flash as they burst up, another as they break
    if (lights) {
      const k = Math.max(0, 1 - a / 0.35) * (cal ? 0.5 : 1) + (cal ? 0 : 0.6 * Math.max(0, 1 - Math.abs(a - hold - spread * 0.5) / 0.2));
      if (k > 0.05) lights.add(cx + (burst ? Math.cos(r.face) * R * 0.5 : 0), g + 0.8, cz + (burst ? Math.sin(r.face) * R * 0.5 : 0), (r.tint ?? 0) > 0 ? 0xc8a8ff : 0xaee8ff, 1.2 * k, R + 1.5);
    }
  }

  reset(): void {
    this.rings.reset(); this.bursts = []; this.ringRecs.clear(); this.fields.clear();
    for (const s of this.slots) s.hide();
    for (const im of [...this.stakes, ...this.shards, ...this.bent, ...this.slabs]) im.count = 0;
  }
  dispose(): void {
    for (const s of this.slots) s.dispose();
    for (const im of [...this.stakes, ...this.shards]) im.geometry.dispose();
    (this.stakes[0].material as THREE.Material).dispose(); (this.bent[0].material as THREE.Material).dispose();
    for (const im of this.slabs) im.geometry.dispose();
    (this.slabs[0].material as THREE.Material).dispose();
  }
}
