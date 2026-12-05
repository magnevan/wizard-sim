/**
 * Ice's Shard stream in 3D (docs/reference/spell-concepts/ice/):
 *
 * - Individual shards flying, chaotic like hail, not beams of ice: every shard the sim
 *   flies (a type-2 missile with PF.arc: the stream's lanes, jittered by the sim) is drawn as one small hard glassy shard,
 *   faceted and long, pale cyan-white with deep teal in it and bright white glints, oriented along its flight, spinning a
 *   little so its facets flash, some a bit bigger; it crystallises out of the air as it's born, and where it ends it
 *   bursts into a few glittering splinters and a puff.
 * - The path between caster and target turns misty, like breath in cold weather, and the shards make the mist: every
 *   shard leaves puffs of cold
 *   breath where it has been (recorded per sim tick from the live shards), each swelling, drifting and sinking a little
 *   and fading over a couple of seconds, so a sparse stream leaves wisps and a dense one fills the corridor, lingering
 *   after release; tiny ice crystals (diamond dust) twinkle in the mist.
 *
 * Shards are one particle batch posed from the sim each frame (interpolated by the frame's alpha). Puffs, crystals and
 * hit bursts are records (where, which tick, a seed) taken in afterStep and cut back on a rewind; their look is a pure
 * function of the record and the clock, so frozen frames and rollback draw the same. Knobs: 3d.ice.stream, 3d.ice.mist.
 */
import * as THREE from 'three';

// Ice's painted sprites: content/generated/fx/ice-shards.png (4 x 4 shards
// in flight, pointing right, keyed from magenta) and ice-glitter.png (4 x 4 small bursts on black), made by prep-ice.py.
const urls = import.meta.glob<string>(['../../../../../content/generated/fx/ice-shards.png', '../../../../../content/generated/fx/ice-glitter.png'], { eager: true, query: '?url', import: 'default' });
const ICE_TEX: { shards: THREE.Texture | null; glitter: THREE.Texture | null } = { shards: null, glitter: null };
async function loadTex(name: 'shards' | 'glitter'): Promise<void> {
  const url = Object.entries(urls).find(([p]) => p.endsWith(`/ice-${name}.png`))?.[1];
  if (!url) return;
  try {
    const t = await new THREE.TextureLoader().loadAsync(url);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    ICE_TEX[name] = t;
  } catch { /* drawn without it */ }
}
if (typeof document !== 'undefined') await Promise.all([loadTex('shards'), loadTex('glitter')]);
import { EL, MAX_MISSILES, MAX_SEATS, PF, specOf, type World } from '@wizard-sim/sim';
import { iceHitWait, iceZapWait } from './ice-spikes';
import { STREAM_EXTRAS, streamExtraOf, type StreamExtra, type StreamLand, type StreamShard, type StreamZap } from './stream-extra';
import type { SpellLights } from './lights';
import { HASH, NOISE } from './glsl';
import { ParticleBatch, premulMaterial } from './particles';
import { FX_U } from './stage';
import { knobUniforms } from './knobs3d';
import type { HeightAt } from './decal';

const MISSILE_H = 1.25;
/**
 * How high a landing shard flies, as a share of MISSILE_H: the sim ends each stream shard on the ground just past the aim
 * point (PF.land, tx/ty), so over its last
 * 2 u it comes down toward the floor; its end burst is then at the ground.
 */
function landDrop(m: World['missiles'], j: number, x: number, z: number): number {
  if (!(m.flags[j] & PF.land) || ((m.flags[j] & PF.arc) && m.arcL[j] >= 0)) return 1;
  const d = Math.hypot(m.tx[j] - x, m.ty[j] - z);
  return Math.max(0.12, Math.min(1, d / 2));
}

/** Records kept at most (puffs, crystals and bursts share them); the oldest go first. */
const MAX_REC = 20000;   // a puff and a crystal per shard per step: 5 Ice holds about 3000 a second for the mist's life
/** The longest a record may live (s): the mist's life knob tops out here. */
const MAX_LIFE = 6;

// the knobs' help says what changes on screen and which way
const KS = knobUniforms('3d.ice.stream', {
  uKSize: [1, { min: 0.3, max: 3, help: 'size — how big each flying shard is: higher = bigger shards' }],
  uKBlur: [1, { min: 0, max: 3, help: 'blur — how long the streak behind each shard is (its motion blur): higher = longer streaks, 0 = a bare sliver' }],
  uKTumble: [1, { min: 0, max: 3, help: 'tumble — how often a shard flashes as it turns in flight: higher = faster flicker, 0 = steady' }],
  uKFlash: [1, { min: 0, max: 3, help: 'flash — how bright that flicker is: higher = brighter white glints, 0 = none' }],
  uKBurst: [1, { min: 0, max: 3, help: 'burst — the glitter thrown off where a shard hits or ends: higher = brighter, 0 = none' }],
  uKContrast: [1, { min: 0.3, max: 2, help: 'contrast — how strong the shards\' dark and light parts are: higher = punchier shards on the sand' }],
});
const KM = knobUniforms('3d.ice.mist', {
  uKRate: [0.55, { min: 0, max: 1, help: 'rate — how often a shard leaves a puff of mist as it flies: higher = denser mist, 0 = none' }],
  uKPuff: [1, { min: 0.3, max: 3, help: 'puff — how big each puff grows: higher = wider, softer mist' }],
  uKLife: [2.6, { min: 0.3, max: 6, step: 0.1, help: 'life — seconds a puff lasts before it fades: higher = the mist hangs on longer after the shards pass' }],
  uKOpacity: [1, { min: 0, max: 3, help: 'opacity — how thick each puff is: higher = whiter, more solid mist' }],
  uKDrift: [3, { min: 0, max: 10, help: 'drift — how far the mist wanders and sinks as it ages: higher = it spreads out and settles more (10: about 3 u over its life)' }],
  uKCrystals: [3, { min: 0, max: 10, help: 'crystals — how many tiny ice crystals twinkle in the mist: higher = more (about 8 and up: one for every step a shard takes)' }],
  uKSparkle: [1, { min: 0, max: 3, help: 'sparkle — how bright those crystals twinkle: higher = brighter' }],
  // the twinkles drift on the way the shards went, slowing as ash drifts with fire
  uKCarry: [0.12, { min: 0, max: 0.6, step: 0.01, help: 'carry — how much of its shard\'s speed each crystal (and, a little, each puff) keeps, drifting on the way the shard flew and slowing like ash: higher = they sweep further along the stream, 0 = no carry' }],
  uKCarryTime: [0.6, { min: 0.1, max: 3, step: 0.05, help: 'carryTime — seconds that carried drift takes to die down: higher = they glide on longer' }],
});

/**
 * Is missile j a Shard stream shard as it leaves? (type 2 with the stream's arc flag, not a healing shard). The sim clears
 * PF.arc once a shard is up to full speed, so IceStreamFx tracks each from its first step to its end (`has`).
 */
const bornStreamShard = (w: World, j: number): boolean => {
  const m = w.missiles;
  return m.type[j] === 2 && (m.flags[j] & PF.arc) !== 0 && (m.flags[j] & PF.heal) === 0;
};

/** How many stream shards draw one Ice volley shard: 3 to 5 by runes (the sim's hit radius is 0.16 + 0.04 a rune). */
const volleyShards = (r: number): number => Math.min(5, Math.max(3, Math.round((r - 0.16) / 0.04) + 1));

const hash = (n: number): number => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };

/**
 * Where shard i of a volley shard's k sits (s0 the missile's seed, r its hit radius): across the line (u), back along it
 * (u, the lead shard 0 at the front), up (u) and its turn (rad). Across and back each take one band per shard,
 * jittered in it, the back bands in an order rotated per missile, so the burst is irregular and never one row; across
 * stays inside the hit radius, so nobody looks hit who isn't.
 */
function volleyOffset(s0: number, i: number, k: number, r: number): [number, number, number, number] {
  const si = s0 + i * 17.13, turn = (hash(si + 3) - 0.5) * 0.2;
  if (i === 0) return [(hash(si) - 0.5) * 0.3 * r, 0, (hash(si + 2) - 0.5) * 0.4 * r, turn];
  const m = k - 1, o = (i - 1 + Math.floor(hash(s0 + 0.31) * m)) % m;
  const lat = ((i - 1 + hash(si)) / m * 2 - 1) * 0.95 * r, back = 0.25 + 1.2 * (o + 0.2 + 0.6 * hash(si + 1)) / m;
  // up and down is free (the hit is decided on the floor plane), so the burst spreads most that way
  return [lat, back, (hash(si + 2) - 0.5) * (0.5 + 0.8 * r), turn];
}

// ---- shards ---------------------------------------------------------------------------------------------------------

/**
 * The shards, light to render and reading as ice in motion: one camera-facing sliver per shard in one particle batch, stretched back along its motion (a motion blur), a translucent
 * cold body with a bright white core line, a darker teal edge so it reads on the sand, and a glint that flickers as it
 * tumbles. The sim's shards are read into a small float texture each frame: row 0 where (x, height, z), row 1 its
 * velocity (x, z), seed and age.
 */
const SHARD_MOTION = /* glsl */ `
${KS.glsl}
uniform sampler2D uShards; uniform float uSN;
Particle emitParticle(float slot, float back) {
  if (slot >= uSN) return P0();
  vec4 a = texelFetch(uShards, ivec2(int(slot), 0), 0), b = texelFetch(uShards, ivec2(int(slot), 1), 0);
  Particle p = P0(); p.alive = true;
  p.pos = a.xyz - vec3(b.x, 0.0, b.y) * back;
  // it grows out of the air as it leaves (a tenth of a second), all of a size give or take 15 %
  float grow = clamp(b.w / 0.1, 0.1, 1.0);
  // a painted shard, its cell square: half a cell's length along the flight, as wide; stretched a little by its speed
  p.size = 0.55 * uKSize * (0.85 + 0.3 * fract(b.z * 0.6180339)) * grow;
  p.aspect = 1.0;
  p.stretch = 0.01 * uKBlur;
  p.data = vec4(b.z, b.w, 0.0, 0.0);
  return p;
}`;

const SHARD_LOOK = /* glsl */ `
${KS.glsl}
uniform float uClock, uHasTex; uniform sampler2D uShardTex;
vec4 look(vec2 uv, vec4 col, vec4 data) {
  if (uHasTex > 0.5) {
    // the painted shard: its cell by its seed, turning to the next cell now and then as it tumbles (the sheet's cells are
    // the same shard family at different angles), its tip at the head of the quad (+y); it covers, so it reads on sand
    float ph = uClock * (2.5 + 3.0 * fract(data.x * 0.37)) * uKTumble + data.x * 3.1;
    float cell = mod(floor(data.x * 7.0) + floor(ph), 16.0);
    vec2 st = vec2(uv.y * 0.5 + 0.5, uv.x * 0.5 + 0.5);
    if (mod(floor(ph * 0.5), 2.0) > 0.5) st.y = 1.0 - st.y;   // a half turn: the shard seen from its other face
    vec2 tuv = (vec2(mod(cell, 4.0), 3.0 - floor(cell / 4.0)) + clamp(st, 0.01, 0.99)) / 4.0;
    vec4 tx = texture(uShardTex, tuv);
    // a glint across it as it turns
    float flash = pow(0.5 + 0.5 * sin(ph * 6.2832), 24.0) * uKFlash * tx.a * 0.45;
    vec3 c = tx.rgb * uKContrast + (1.0 - uKContrast) * 0.5 * tx.rgb + vec3(1.6, 1.8, 2.0) * flash;
    return vec4(c * tx.a, tx.a);
  }
  // uv.x across the sliver, uv.y along it (+1 its head, -1 the end of its blur)
  float along = uv.y * 0.5 + 0.5;
  // a shard, not a needle: widest a little behind its middle, pointed at its head, thinning into its blur
  float wf = 0.08 + 0.92 * pow(sin(3.14159 * clamp(along * 0.78 + 0.18, 0.0, 1.0)), 0.8), x = abs(uv.x) / wf;
  float body = exp(-x * x * 3.0) * smoothstep(0.0, 0.35, along) * (1.0 - smoothstep(0.92, 1.0, along));
  float core = exp(-x * x * 60.0) * smoothstep(0.25, 0.85, along);
  float edge = exp(-pow((x - 0.55) / 0.22, 2.0)) * smoothstep(0.3, 0.9, along);
  // the glint: a flash near the head that comes and goes as it tumbles, each shard on its own beat
  float ph = uClock * (6.0 + 10.0 * fract(data.x * 0.37)) * uKTumble + data.x * 7.0;
  float flash = pow(0.5 + 0.5 * sin(ph), 14.0) * exp(-x * x * 8.0) * smoothstep(0.55, 0.95, along) * uKFlash;
  vec3 c = vec3(0.08, 0.42, 0.58) * edge + vec3(0.62, 0.92, 1.05) * body * 0.7 + vec3(1.6, 1.8, 2.0) * core + vec3(2.6, 2.8, 3.0) * flash;
  float a = clamp(body * 0.55 + edge * 0.85 + core * 0.7, 0.0, 1.0);
  return vec4(c * a + vec3(2.6, 2.8, 3.0) * flash * 0.5, a);
}`;

// ---- mist, crystals and bursts ----------------------------------------------------------------------------------------

const SPRITE_VERT = /* glsl */ `
${KM.glsl}
${KS.glsl}
uniform float uClock;
in vec4 aP;   // x, height, z (three's), the floor's height there
in vec4 aR;   // born (s), seed, kind (0 puff, 1 crystal, 2 burst), the record's size
in vec2 aD;   // a puff: the shard's heading on the floor where it left it (x, z); a crystal: the shard's velocity there (u/s)
out vec2 vUv; out float vAge, vKind, vSeed, vLife, vViewZ, vSize;
float h(float s, float k) { return fract(sin(s * 12.9898 + k * 78.233) * 43758.5453); }
void main() {
  float age = uClock - aR.x, kind = aR.z, seed = aR.y;
  float life = kind > 1.5 ? 0.45 : uKLife * (kind > 0.5 ? 0.8 : 1.0);
  vAge = age; vKind = kind; vSeed = seed; vLife = life;
  // drawn or not: a share of the puffs by the rate knob, a share of the crystals by theirs
  bool on = age >= 0.0 && age < life;
  if (kind < 0.5 && h(seed, 3.0) > uKRate) on = false;
  if (kind > 0.5 && kind < 1.5 && h(seed, 4.0) > 0.12 * uKCrystals) on = false;   // a crystal is recorded every step: 3 shows the old 36 %, 8.3 all of them
  if (kind > 1.5 && uKBurst <= 0.0) on = false;
  if (!on) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 p = aP.xyz;
  if (kind < 1.5) {
    // a puff of breath: drifting sideways a little, sinking toward the floor, slowing as it goes
    float d = age * 0.12 * uKDrift;   // a slow drift and sink (Codex, round 1: ±0.12 u/s)
    float a = h(seed, 5.0) * 6.2832;
    p += vec3(cos(a), 0.0, sin(a)) * d * (0.35 + 0.5 * h(seed, 6.0));
    p.y = max(aP.w + 0.12, p.y - age * 0.05 * uKDrift * (0.6 + 0.8 * h(seed, 7.0)) + (kind > 0.5 ? 0.1 * sin(age * 2.0 + seed) : 0.0));
    // carried on the way the shard flew, slowing like ash: a crystal keeps the carry share of its shard's velocity, a puff a third
    // of that along its heading (at the stream's speed), both dying down over carryTime
    float glide = uKCarryTime * (1.0 - exp(-age / uKCarryTime)) * (0.7 + 0.6 * h(seed, 11.0));
    vec2 v = kind > 0.5 ? aD : aD * 25.0 / 3.0;
    p.xz += v * uKCarry * glide;
  }
  float size = kind < 0.5 ? uKPuff * aR.w * (0.075 + 0.3 * (1.0 - exp(-age / 0.3)) + 0.3 * age) * (0.7 + 0.6 * h(seed, 8.0))
             : kind < 1.5 ? 0.04 + 0.04 * h(seed, 9.0)
             : 0.18 + 0.55 * (1.0 - exp(-age * 9.0));
  vSize = size;
  vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 ax = r, ay = u;
  if (kind < 0.5 && dot(aD, aD) > 0.01) {
    // a breath puff lies along the shard's path: a streak at first, rounding out as it spreads (a trail that puffs out)
    vec3 d = normalize(vec3(aD.x, 0.0, aD.y)), side = normalize(cross(d, normalize(cameraPosition - p)));
    float st = mix(4.0, 1.1, 1.0 - exp(-age / 0.45));   // a thin wake at first (4:1), puffing out round (1.1:1), so it becomes haze, not ribbons
    ax = d * st; ay = side;
  }
  vec4 mv = viewMatrix * vec4(p + (ax * position.x + ay * position.y) * size, 1.0);
  vUv = position.xy; vViewZ = mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const SPRITE_FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE}
${KM.glsl}
${KS.glsl}
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar, uClock, uHasGlitter; uniform sampler2D uGlitterTex;
in vec2 vUv; in float vAge, vKind, vSeed, vLife, vViewZ, vSize;
out vec4 fxColor;
void main() {
  float r = length(vUv), k = vAge / vLife;
  vec4 c;
  if (vKind < 0.5) {
    // breath: a soft lumpy wisp, white with a faint cold blue, thin at first, fading as it spreads
    if (r > 1.0) discard;
    // curling wisps: a warped noise field cut into tendrils, so overlapping puffs make breath, not a flat haze
    vec2 q = vUv * 1.4 + vSeed * 3.1;
    q += (vec2(vnoise3(vec3(q * 1.3, vAge * 0.15 + 2.0)), vnoise3(vec3(q * 1.3 + 5.2, vAge * 0.15))) - 0.5) * 1.6;
    float n = fbm3(vec3(q * 1.8, vAge * 0.15 + vSeed));
    // a soft elliptic edge and soft holes inside, so overlapping wakes build a broken haze, not a white sheet
    float m = (1.0 - smoothstep(0.55, 1.0, r)) * smoothstep(0.3, 0.7, n);
    float a = m * smoothstep(0.0, 0.06, vAge) * (1.0 - smoothstep(0.25, 1.0, k)) * 0.16 * uKOpacity;
    c = vec4(vec3(0.86, 0.94, 1.0) * a, a);
  } else if (vKind < 1.5) {
    // a crystal of ice in the mist: a tiny star that twinkles now and then
    float x = abs(vUv.x), y = abs(vUv.y);
    float star = max(exp(-x * 9.0) * (1.0 - y), exp(-y * 9.0) * (1.0 - x)) * step(r, 1.0);
    float tw = pow(0.5 + 0.5 * sin(uClock * (5.0 + 6.0 * fract(vSeed * 7.3)) + vSeed * 13.0), 10.0);
    float b = (0.6 + 2.0 * tw) * uKSparkle * smoothstep(0.0, 0.3, vAge) * (1.0 - k);
    c = vec4(vec3(1.4, 1.65, 1.9) * star * b, 0.0);
  } else {
    // a shard ending: a painted burst of ice from the glitter sheet (its cell by the seed), or drawn splinters without it
    if (uHasGlitter > 0.5) {
      if (r > 1.0) discard;
      float cell = mod(floor(vSeed * 5.3), 16.0);
      vec2 tuv = (vec2(mod(cell, 4.0), 3.0 - floor(cell / 4.0)) + clamp(vUv * 0.5 + 0.5, 0.01, 0.99)) / 4.0;
      vec3 g = texture(uGlitterTex, tuv).rgb;
      c = vec4(g * 1.8 * (1.0 - k) * uKBurst, 0.0);
      if (c.r + c.g + c.b <= 0.004) discard;
      float sc = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
      fxColor = c * clamp((sc + vViewZ) / 0.35, 0.0, 1.0);
      return;
    }
    float ang = atan(vUv.y, vUv.x), sp = 0.0;
    for (int i = 0; i < 7; i++) {
      float aa = fract(vSeed * 3.7 + float(i) * 0.618) * 6.2832, rr = 0.35 + 0.6 * fract(vSeed * 5.1 + float(i) * 0.37);
      vec2 q = vec2(cos(aa), sin(aa)) * rr * min(1.0, vAge / 0.12 + 0.3);
      sp += smoothstep(0.11, 0.0, length(vUv - q));
    }
    float flash = smoothstep(0.45, 0.0, r) * (1.0 - smoothstep(0.0, 0.1, vAge));
    float b = (sp * 1.6 + flash * 2.2) * (1.0 - k) * uKBurst;
    c = vec4(vec3(1.3, 1.6, 1.85) * b, 0.0);
  }
  if (c.a <= 0.002 && c.r + c.g + c.b <= 0.004) discard;
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  fxColor = c * clamp((scene + vViewZ) / 0.35, 0.0, 1.0);
}`;

interface Rec { t: number; seed: number; kind: number; x: number; h: number; z: number; g: number; size: number; tick: number; dx?: number; dz?: number }

/** The Shard stream: shards, the breath mist they leave, crystals in it, glitter where they end. */
export class IceStreamFx {
  readonly group = new THREE.Group();
  heightAt: HeightAt = () => 0;
  private shards: ParticleBatch;
  private shardTex: THREE.DataTexture;
  private sprites: THREE.Mesh;
  private sGeo: THREE.InstancedBufferGeometry;
  private aP: THREE.InstancedBufferAttribute; private aR: THREE.InstancedBufferAttribute; private aD: THREE.InstancedBufferAttribute;
  private recs: Rec[] = [];
  private dirty = true;
  private readonly clock = { value: 0 };
  // per missile slot: the tick it was born (−1: not tracked) and where it was last
  private born = new Int32Array(MAX_MISSILES).fill(-1);
  /** Other missiles drawn as stream shards, with the same trail and end burst (the Ice volley's, spells3d.ts). */
  alsoDraws: (w: World, j: number) => boolean = () => false;
  private last = new Float32Array(MAX_MISSILES * 3);
  // a volley shard's last direction, hit radius and how many stream shards draw it (0: not a volley shard)
  private lastD = new Float32Array(MAX_MISSILES * 2);
  private lastR = new Float32Array(MAX_MISSILES);
  private cluster = new Uint8Array(MAX_MISSILES);
  // the extra element each live shard carries (stream-extra.ts), its runes, heading and speed, kept for where it ends
  private extraEl = new Uint8Array(MAX_MISSILES);
  private extraN = new Uint8Array(MAX_MISSILES);
  private lastV = new Float32Array(MAX_MISSILES * 3);
  private extras = new Map<number, StreamExtra>();
  private lands = new Map<number, StreamLand[]>();
  private zaps: StreamZap[] = [];

  /** Hand the shards carrying `el` (Arcane, Lightning, Cold or Water) to its look: their landings, hops and flight. */
  carry(el: number, look: StreamExtra): void {
    this.extras.set(el, look);
    this.lands.set(el, []);
    this.group.add(look.group);
  }

  /** Whether the chain's hops (zaps with the stream's Ice look) are drawn here, so the stand-ins step aside. */
  drawsChain(): boolean { return this.extras.has(EL.lightning); }

  constructor() {
    // the live shards: row 0 where, row 1 velocity, seed and age (SHARD_MOTION)
    this.shardTex = new THREE.DataTexture(new Float32Array(MAX_MISSILES * 2 * 4), MAX_MISSILES, 2, THREE.RGBAFormat, THREE.FloatType);
    this.shardTex.minFilter = this.shardTex.magFilter = THREE.NearestFilter;
    this.shards = new ParticleBatch({ motion: SHARD_MOTION, look: SHARD_LOOK, cap: MAX_MISSILES, order: 5, soft: 0.1,
      uniforms: { ...KS.u, uShards: { value: this.shardTex }, uSN: { value: 0 }, uClock: this.clock, uShardTex: { value: ICE_TEX.shards }, uHasTex: { value: ICE_TEX.shards ? 1 : 0 } } });
    this.shards.count = 0;
    this.shards.mesh.name = 'ice.stream';   // ?fxoff= (view3d/fx-off.ts); the Studio's knob group 3d.ice.stream

    this.sGeo = new THREE.InstancedBufferGeometry();
    this.sGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    this.sGeo.setIndex([0, 1, 2, 0, 2, 3]);
    this.aP = new THREE.InstancedBufferAttribute(new Float32Array(MAX_REC * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aR = new THREE.InstancedBufferAttribute(new Float32Array(MAX_REC * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aD = new THREE.InstancedBufferAttribute(new Float32Array(MAX_REC * 2), 2).setUsage(THREE.DynamicDrawUsage);
    this.sGeo.setAttribute('aP', this.aP); this.sGeo.setAttribute('aR', this.aR); this.sGeo.setAttribute('aD', this.aD);
    this.sGeo.instanceCount = 0;
    const spriteMat = premulMaterial(new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: { ...FX_U, ...KM.u, ...KS.u, uSeed: { value: 0 }, uClock: this.clock, uGlitterTex: { value: ICE_TEX.glitter }, uHasGlitter: { value: ICE_TEX.glitter ? 1 : 0 } }, vertexShader: SPRITE_VERT, fragmentShader: SPRITE_FRAG, side: THREE.DoubleSide,   // a puff laid along its path can face away
    }));
    this.sprites = new THREE.Mesh(this.sGeo, spriteMat);
    this.sprites.frustumCulled = false; this.sprites.renderOrder = 4;
    this.sprites.name = 'ice.mist';   // the Studio's knob group 3d.ice.mist
    this.group.add(this.sprites, this.shards.mesh);
  }

  /** After each sim step: the live shards' puffs, births and ends become records. */
  afterStep(w: World): void {
    const m = w.missiles, tick = w.clock[0], t = tick / 60;
    for (let j = 0; j < MAX_MISSILES; j++) {
      const live = m.alive[j] && !m.wait[j] && (m.type[j] === 2 ? this.born[j] >= 0 || bornStreamShard(w, j) : this.alsoDraws(w, j));
      if (!live) {
        if (this.born[j] >= 0) {   // it ended here: a burst of glitter and a puff where it was
          const x = this.last[j * 3], h = this.last[j * 3 + 1], z = this.last[j * 3 + 2], s = j * 131 + this.born[j] * 7.3;
          this.push({ t, seed: s, kind: 2, x, h, z, g: this.heightAt(x, z), size: 1, tick });
          this.push({ t, seed: s + 0.5, kind: 0, x, h, z, g: this.heightAt(x, z), size: 1.1, tick });
          // a volley's burst of shards ends as a burst of their splinters: a smaller one for each other shard in it
          const k = this.cluster[j];
          for (let i = 1; i < k; i++) {
            const [lat, back] = volleyOffset(s, i, k, this.lastR[j]), ux = this.lastD[j * 2], uz = this.lastD[j * 2 + 1];
            const bx = x - ux * back - uz * lat, bz = z - uz * back + ux * lat;
            this.push({ t, seed: s + i * 17.13, kind: 2, x: bx, h, z: bz, g: this.heightAt(bx, bz), size: 0.75, tick });
          }
          this.cluster[j] = 0;
          const el = this.extraEl[j], list = el ? this.lands.get(el) : undefined;
          if (list) {
            const hit = m.lastHit[j], o = m.owner[j];
            list.push({ tick, t, seed: s, x, h, z, g: this.heightAt(x, z), dx: this.lastV[j * 3], dz: this.lastV[j * 3 + 1], speed: this.lastV[j * 3 + 2], hit: hit >= 0 && hit !== o ? hit : -1, n: this.extraN[j], scale: m.scale[j] });
          }
          this.extraEl[j] = 0;
          this.born[j] = -1;
        }
        continue;
      }
      if (this.born[j] < 0) this.born[j] = tick;
      const x = m.x[j], z = m.y[j], g = this.heightAt(x, z), h = g + MISSILE_H * landDrop(m, j, x, z);
      this.last[j * 3] = x; this.last[j * 3 + 1] = h; this.last[j * 3 + 2] = z;
      {
        const sp = Math.hypot(m.vx[j], m.vy[j]) || 1, [el, n] = this.extras.size ? streamExtraOf(w, j) : [0, 0];
        this.lastV[j * 3] = m.vx[j] / sp; this.lastV[j * 3 + 1] = m.vy[j] / sp; this.lastV[j * 3 + 2] = sp;
        this.extraEl[j] = this.extras.has(el) ? el : 0; this.extraN[j] = n;
      }
      if (m.type[j] !== 2) {
        const sp = Math.hypot(m.vx[j], m.vy[j]) || 1;
        this.lastD[j * 2] = m.vx[j] / sp; this.lastD[j * 2 + 1] = m.vy[j] / sp; this.lastR[j] = m.r[j];
        this.cluster[j] = volleyShards(m.r[j]);
      } else this.cluster[j] = 0;
      // a footstep of breath every tick (the rate knob draws a share of them), now and then a crystal in it
      const s = j * 131 + this.born[j] * 7.3 + (tick - this.born[j]) * 0.731;
      // a footstep every tick: at a shard's speed that's one every 0.25 to 0.5 u of its path: puffs by the
      // distance flown, so the haze traces real flights; the lanes, 2 to 10, make the density
      if (tick > this.born[j]) {
        const sp = Math.hypot(m.vx[j], m.vy[j]) || 1;
        this.push({ t, seed: s, kind: 0, x, h, z, g, size: 1, tick, dx: m.vx[j] / sp, dz: m.vy[j] / sp });
        this.push({ t, seed: s + 0.25, kind: 1, x: x + (hash(s) - 0.5) * 0.5, h: h + (hash(s + 1) - 0.5) * 0.4, z: z + (hash(s + 2) - 0.5) * 0.5, g, size: 1, tick, dx: m.vx[j], dz: m.vy[j] });
        if (m.type[j] !== 2) {   // a volley's few fast shards (alsoDraws): a second footstep half a tick back, so three of them still leave a trail
          const xb = x - m.vx[j] / 120, zb = z - m.vy[j] / 120;
          this.push({ t, seed: s + 0.5, kind: 0, x: xb, h, z: zb, g, size: 1, tick, dx: m.vx[j] / sp, dz: m.vy[j] / sp });
          this.push({ t, seed: s + 0.9, kind: 1, x: x + (hash(s + 6) - 0.5) * 0.7, h: h + (hash(s + 7) - 0.5) * 0.5, z: z + (hash(s + 8) - 0.5) * 0.7, g, size: 1, tick, dx: m.vx[j], dz: m.vy[j] });
          this.push({ t, seed: s + 0.75, kind: 1, x: xb + (hash(s + 3) - 0.5) * 0.5, h: h + (hash(s + 4) - 0.5) * 0.4, z: zb + (hash(s + 5) - 0.5) * 0.5, g, size: 1, tick, dx: m.vx[j], dz: m.vy[j] });
        }
      }
    }
    // the chain's hops: a struck body's zap carries the stream's Ice look (effects.ts zap, p.look); an event bears the tick before the step ended (step.ts bumps the clock last)
    if (this.extras.has(EL.lightning)) {
      for (const e of w.events) {
        if (e.kind !== 'zap' || e.look !== EL.ice || e.tick !== tick - 1 || e.x2 === undefined || e.y2 === undefined) continue;
        if (this.zaps.some((z) => z.tick === tick && z.from === e.who && z.x2 === e.x2 && z.z2 === e.y2)) continue;
        this.zaps.push({ tick, t: t + iceZapWait(w, e), seed: tick * 0.37 + e.who * 3.1, x: e.x, z: e.y, x2: e.x2, z2: e.y2, from: e.who });
      }
    }
    // an Ice ring or burst carrying an extra: each body it struck gets the extra's landing, as a shard's that stood still
    // there (effects.ts carryOnHit); the extra is the caster's first in the stream's order (streamExtraOf)
    for (const e of w.events) {
      if (e.kind !== 'move' || e.text !== 'pop' || e.look !== EL.ice || e.tick !== tick - 1 || e.src === undefined) continue;
      const counts = e.who >= 0 && e.who < MAX_SEATS && w.seats.active[e.who] ? specOf(w, e.who).counts : null;
      const el = counts ? STREAM_EXTRAS.find((x) => counts[x - 1] > 0) : undefined, list = el ? this.lands.get(el) : undefined;
      if (!el || !counts || !list || list.some((r) => r.tick === tick && r.hit === e.src)) continue;
      const g = this.heightAt(e.x, e.y), wait = iceHitWait(w, e.who, e.x, e.y, tick - 1);
      list.push({ tick, t: t + wait, seed: tick * 0.53 + e.src * 7.7, x: e.x, h: g + MISSILE_H, z: e.y, g, dx: e.x2 ?? 1, dz: e.y2 ?? 0, speed: 0, hit: e.src, n: counts[el - 1], scale: 1 });
    }
    for (const [el, list] of this.lands) {
      const keep = t - (this.extras.get(el)?.after ?? 0);
      if (list.length && list[0].t < keep) this.lands.set(el, list.filter((r) => r.t >= keep));
    }
    const zKeep = t - (this.extras.get(EL.lightning)?.after ?? 0);
    if (this.zaps.length && this.zaps[0].t < zKeep) this.zaps = this.zaps.filter((z) => z.t >= zKeep);
    const cut = t - MAX_LIFE;
    if (this.recs.length && this.recs[0].t < cut) this.recs = this.recs.filter((r) => r.t >= cut);
    if (this.recs.length > MAX_REC) this.recs = this.recs.slice(this.recs.length - MAX_REC);
  }

  private push(r: Rec): void {
    this.recs.push(r);   // trimmed to MAX_REC once a step (afterStep), not per push
    this.dirty = true;
  }

  rewind(tick: number): void {
    this.recs = this.recs.filter((r) => r.tick <= tick);
    for (const [el, list] of this.lands) this.lands.set(el, list.filter((r) => r.tick <= tick));
    this.zaps = this.zaps.filter((z) => z.tick <= tick);
    for (let j = 0; j < MAX_MISSILES; j++) if (this.born[j] > tick) { this.born[j] = -1; this.extraEl[j] = 0; }
    this.dirty = true;
  }

  /** Is missile j a stream shard being drawn here? (the stand-ins step aside for it) */
  has(w: World, j: number): boolean { return this.born[j] >= 0 && (w.missiles.type[j] === 2 || this.alsoDraws(w, j)); }

  reset(): void {
    this.recs = []; this.born.fill(-1); this.cluster.fill(0); this.extraEl.fill(0); this.dirty = true; this.shards.count = 0; this.sGeo.instanceCount = 0;
    for (const el of this.lands.keys()) this.lands.set(el, []);
    this.zaps = [];
    for (const x of this.extras.values()) x.reset();
  }

  /** Each frame at effect time t (s), alpha the share of a tick since the last step. */
  update(w: World, t: number, alpha: number, lights: SpellLights | null = null): void {
    this.clock.value = t;
    if (this.dirty) {
      const P = this.aP.array as Float32Array, R = this.aR.array as Float32Array;
      const Dd = this.aD.array as Float32Array;
      // plain writes (no arrays made per record: up to 20000 of them each step)
      for (let i = 0; i < this.recs.length; i++) {
        const r = this.recs[i], o = i * 4;
        P[o] = r.x; P[o + 1] = r.h; P[o + 2] = r.z; P[o + 3] = r.g;
        R[o] = r.t; R[o + 1] = r.seed; R[o + 2] = r.kind; R[o + 3] = r.size;
        Dd[i * 2] = r.dx ?? 0; Dd[i * 2 + 1] = r.dz ?? 0;
      }
      this.aP.needsUpdate = true; this.aR.needsUpdate = true; this.aD.needsUpdate = true;
      this.sGeo.instanceCount = this.recs.length;
      this.dirty = false;
    }
    // the shards, posed from the sim
    const m = w.missiles, D = this.shardTex.image.data as Float32Array, row = MAX_MISSILES * 4;
    const flying = new Map<number, StreamShard[]>();
    let n = 0;
    for (let j = 0; j < MAX_MISSILES; j++) {
      if (n >= MAX_MISSILES) break;
      if (!m.alive[j] || m.wait[j] || !this.has(w, j)) continue;
      const x = m.x[j] + m.vx[j] * alpha / 60, z = m.y[j] + m.vy[j] * alpha / 60, h = this.heightAt(x, z) + MISSILE_H * landDrop(m, j, x, z);
      const b0 = this.born[j] >= 0 ? this.born[j] : w.clock[0], s0 = j * 131 + b0 * 7.3;
      if (m.type[j] === 2) {
        const el = this.extraEl[j];
        if (el) (flying.get(el) ?? flying.set(el, []).get(el)!).push({ slot: j, x, h, z, vx: m.vx[j], vz: m.vy[j], age: t - b0 / 60, seed: s0, n: this.extraN[j] });
        D.set([x, h, z, 1], n * 4);
        D.set([m.vx[j], m.vy[j], s0, t - b0 / 60], row + n * 4);
        n++;
        continue;
      }
      // a volley's shard (alsoDraws) is a small burst of stream shards flying together, 3 to 5 by runes: offset across
      // and back along the line and a little up or down, each turned a few degrees, all inside the missile's hit radius
      // (so nobody looks hit who isn't); they leave at full size, as they may hit within the stream's 0.1 s grow
      const sp = Math.hypot(m.vx[j], m.vy[j]) || 1, ux = m.vx[j] / sp, uz = m.vy[j] / sp, rr = m.r[j];
      const k = volleyShards(rr);
      for (let i = 0; i < k && n < MAX_MISSILES; i++) {
        const si = s0 + i * 17.13, [lat, back, up, turn] = volleyOffset(s0, i, k, rr), c = Math.cos(turn), s = Math.sin(turn);
        const px = x - ux * back - uz * lat, pz = z - uz * back + ux * lat;
        D.set([px, h + up, pz, 1], n * 4);
        D.set([m.vx[j] * c - m.vy[j] * s, m.vx[j] * s + m.vy[j] * c, si, t - b0 / 60 + 0.1], row + n * 4);
        n++;
      }
    }
    this.shardTex.needsUpdate = true;
    this.shards.u.uSN.value = n;
    this.shards.count = n;
    let extraLive = false;
    for (const [el, look] of this.extras) {
      const all = this.lands.get(el) ?? [], lands = all.some((L) => L.t > t) ? all.filter((L) => L.t <= t) : all, zaps = el !== EL.lightning ? [] : this.zaps.some((z) => z.t > t) ? this.zaps.filter((z) => z.t <= t) : this.zaps, fl = flying.get(el) ?? [];
      look.update(t, lands, zaps, fl, lights);
      extraLive ||= all.length > 0 || zaps.length > 0 || fl.length > 0;
    }
    this.group.visible = n > 0 || this.recs.length > 0 || extraLive;
  }

  dispose(): void { this.shards.dispose(); this.shardTex.dispose(); this.sGeo.dispose(); (this.sprites.material as THREE.Material).dispose(); for (const x of this.extras.values()) x.dispose(); }
}
