/**
 * Ice's Shard stream in 3D (round ice-2), the user's notes on ice-1 (docs/reference/spell-concepts/ice/):
 *
 * - "it's not beams of ice, its individual shards flying... a little bit like hail hitting - chaotic": every shard the sim
 *   flies (a type-2 missile with PF.arc: the stream's lanes, jittered by the sim) is drawn as one small hard glassy shard,
 *   faceted and long, pale cyan-white with deep teal in it and bright white glints, oriented along its flight, spinning a
 *   little so its facets flash, some a bit bigger; it crystallises out of the air as it's born, and where it ends it
 *   bursts into a few glittering splinters and a puff.
 * - "the path between the caster and the target would become very misty... like the one you see when you exhale in cold
 *   weather"; "I don't see the mist as something that just appears by itself, it's a result of the shards. So for example
 *   maybe each shard leaves a little trail that puffs out. If the volume of shards is high it becomes a dense mist";
 *   "picture 3 on sheet 2 is the closest, because it has little ice crystals in it": every shard leaves puffs of cold
 *   breath where it has been (recorded per sim tick from the live shards), each swelling, drifting and sinking a little
 *   and fading over a couple of seconds, so a sparse stream leaves wisps and a dense one fills the corridor, lingering
 *   after release; tiny ice crystals (diamond dust) twinkle in the mist.
 *
 * Shards are an instanced mesh posed from the sim each frame (interpolated by the frame's alpha). Puffs, crystals and
 * hit bursts are records (where, which tick, a seed) taken in afterStep and cut back on a rewind; their look is a pure
 * function of the record and the clock, so frozen frames and rollback draw the same. Knobs: 3d.ice.stream, 3d.ice.mist.
 */
import * as THREE from 'three';
import { MAX_MISSILES, PF, type World } from '@wizard-sim/sim';
import { HASH, NOISE } from './glsl';
import { ParticleBatch, premulMaterial } from './particles';
import { FX_U } from './stage';
import { knobUniforms } from './knobs3d';
import type { HeightAt } from './decal';

const MISSILE_H = 1.25;
/** Records kept at most (puffs, crystals and bursts share them); the oldest go first. */
const MAX_REC = 14000;
/** The longest a record may live (s): the mist's life knob tops out here. */
const MAX_LIFE = 6;

// the knobs' help says what changes on screen and which way (the user on ice-2: "there's like 7 of them and I don't quite
// know what they each do")
const KS = knobUniforms('3d.ice.stream', {
  uKSize: [1, { min: 0.3, max: 3, help: 'size — how big each flying shard is: higher = bigger shards' }],
  uKBlur: [1, { min: 0, max: 3, help: 'blur — how long the streak behind each shard is (its motion blur): higher = longer streaks, 0 = a bare sliver' }],
  uKTumble: [1, { min: 0, max: 3, help: 'tumble — how often a shard flashes as it turns in flight: higher = faster flicker, 0 = steady' }],
  uKFlash: [1, { min: 0, max: 3, help: 'flash — how bright that flicker is: higher = brighter white glints, 0 = none' }],
  uKBurst: [1, { min: 0, max: 3, help: 'burst — the glitter thrown off where a shard hits or ends: higher = brighter, 0 = none' }],
});
const KM = knobUniforms('3d.ice.mist', {
  uKRate: [0.55, { min: 0, max: 1, help: 'rate — how often a shard leaves a puff of mist as it flies: higher = denser mist, 0 = none' }],
  uKPuff: [1, { min: 0.3, max: 3, help: 'puff — how big each puff grows: higher = wider, softer mist' }],
  uKLife: [2.6, { min: 0.3, max: 6, step: 0.1, help: 'life — seconds a puff lasts before it fades: higher = the mist hangs on longer after the shards pass' }],
  uKOpacity: [1, { min: 0, max: 3, help: 'opacity — how thick each puff is: higher = whiter, more solid mist' }],
  uKDrift: [1, { min: 0, max: 3, help: 'drift — how far the mist wanders and sinks as it ages: higher = it spreads out and settles more' }],
  uKCrystals: [1, { min: 0, max: 3, help: 'crystals — how many tiny ice crystals twinkle in the mist: higher = more' }],
  uKSparkle: [1, { min: 0, max: 3, help: 'sparkle — how bright those crystals twinkle: higher = brighter' }],
});

/**
 * Is missile j a Shard stream shard as it leaves? (type 2 with the stream's arc flag, not a healing shard). The sim clears
 * PF.arc once a shard is up to full speed, so IceStreamFx tracks each from its first step to its end (`has`).
 */
const bornStreamShard = (w: World, j: number): boolean => {
  const m = w.missiles;
  return m.type[j] === 2 && (m.flags[j] & PF.arc) !== 0 && (m.flags[j] & PF.heal) === 0;
};

const hash = (n: number): number => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };

// ---- shards ---------------------------------------------------------------------------------------------------------

/**
 * The shards (round ice-3, the user on ice-2: "Instead of having these modeled diamonds, we may want to have something
 * more realistic. it should be light to render since they're so small, but look like ice shards in motion"): one
 * camera-facing sliver per shard in one particle batch, stretched back along its motion (a motion blur), a translucent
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
  p.size = 0.1 * uKSize * (0.85 + 0.3 * fract(b.z * 0.6180339)) * grow;
  p.aspect = 0.6;
  p.stretch = 0.022 * uKBlur;
  p.data = vec4(b.z, b.w, 0.0, 0.0);
  return p;
}`;

const SHARD_LOOK = /* glsl */ `
${KS.glsl}
uniform float uClock;
vec4 look(vec2 uv, vec4 col, vec4 data) {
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
in vec2 aD;   // the shard's heading on the floor where it left this (x, z)
out vec2 vUv; out float vAge, vKind, vSeed, vLife, vViewZ, vSize;
float h(float s, float k) { return fract(sin(s * 12.9898 + k * 78.233) * 43758.5453); }
void main() {
  float age = uClock - aR.x, kind = aR.z, seed = aR.y;
  float life = kind > 1.5 ? 0.45 : uKLife * (kind > 0.5 ? 0.8 : 1.0);
  vAge = age; vKind = kind; vSeed = seed; vLife = life;
  // drawn or not: a share of the puffs by the rate knob, a share of the crystals by theirs
  bool on = age >= 0.0 && age < life;
  if (kind < 0.5 && h(seed, 3.0) > uKRate) on = false;
  if (kind > 0.5 && kind < 1.5 && h(seed, 4.0) > 0.22 * uKCrystals) on = false;
  if (kind > 1.5 && uKBurst <= 0.0) on = false;
  if (!on) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 p = aP.xyz;
  if (kind < 1.5) {
    // a puff of breath: drifting sideways a little, sinking toward the floor, slowing as it goes
    float d = age * 0.12 * uKDrift;   // a slow drift and sink (Codex, round 1: ±0.12 u/s)
    float a = h(seed, 5.0) * 6.2832;
    p += vec3(cos(a), 0.0, sin(a)) * d * (0.35 + 0.5 * h(seed, 6.0));
    p.y = max(aP.w + 0.12, p.y - age * 0.05 * uKDrift * (0.6 + 0.8 * h(seed, 7.0)) + (kind > 0.5 ? 0.1 * sin(age * 2.0 + seed) : 0.0));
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
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar, uClock;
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
    // a shard ending: splinters of glitter thrown out, a quick flash at the middle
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
  private last = new Float32Array(MAX_MISSILES * 3);

  constructor() {
    // a shard: a long, slightly flattened, faceted crystal (a stretched octahedron, its tip forward along +x)
    this.shardTex = new THREE.DataTexture(new Float32Array(MAX_MISSILES * 2 * 4), MAX_MISSILES, 2, THREE.RGBAFormat, THREE.FloatType);
    this.shardTex.minFilter = this.shardTex.magFilter = THREE.NearestFilter;
    this.shards = new ParticleBatch({ motion: SHARD_MOTION, look: SHARD_LOOK, cap: MAX_MISSILES, order: 5, soft: 0.1,
      uniforms: { ...KS.u, uShards: { value: this.shardTex }, uSN: { value: 0 }, uClock: this.clock } });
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
      glslVersion: THREE.GLSL3, uniforms: { ...FX_U, ...KM.u, ...KS.u, uSeed: { value: 0 }, uClock: this.clock }, vertexShader: SPRITE_VERT, fragmentShader: SPRITE_FRAG, side: THREE.DoubleSide,   // a puff laid along its path can face away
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
      const live = m.alive[j] && !m.wait[j] && m.type[j] === 2 && (this.born[j] >= 0 || bornStreamShard(w, j));
      if (!live) {
        if (this.born[j] >= 0) {   // it ended here: a burst of glitter and a puff where it was
          const x = this.last[j * 3], h = this.last[j * 3 + 1], z = this.last[j * 3 + 2], s = j * 131 + this.born[j] * 7.3;
          this.push({ t, seed: s, kind: 2, x, h, z, g: this.heightAt(x, z), size: 1, tick });
          this.push({ t, seed: s + 0.5, kind: 0, x, h, z, g: this.heightAt(x, z), size: 1.1, tick });
          this.born[j] = -1;
        }
        continue;
      }
      if (this.born[j] < 0) this.born[j] = tick;
      const x = m.x[j], z = m.y[j], g = this.heightAt(x, z), h = g + MISSILE_H;
      this.last[j * 3] = x; this.last[j * 3 + 1] = h; this.last[j * 3 + 2] = z;
      // a footstep of breath every tick (the rate knob draws a share of them), now and then a crystal in it
      const s = j * 131 + this.born[j] * 7.3 + (tick - this.born[j]) * 0.731;
      // a footstep every tick: at a shard's speed that's one every 0.25 to 0.5 u of its path (Codex, round 1: puffs by the
      // distance flown, so the haze traces real flights; the lanes, 2 to 10, make the density)
      if (tick > this.born[j]) {
        const sp = Math.hypot(m.vx[j], m.vy[j]) || 1;
        this.push({ t, seed: s, kind: 0, x, h, z, g, size: 1, tick, dx: m.vx[j] / sp, dz: m.vy[j] / sp });
        if (hash(s * 1.7) < 0.55) this.push({ t, seed: s + 0.25, kind: 1, x: x + (hash(s) - 0.5) * 0.5, h: h + (hash(s + 1) - 0.5) * 0.4, z: z + (hash(s + 2) - 0.5) * 0.5, g, size: 1, tick });
      }
    }
    const cut = t - MAX_LIFE;
    if (this.recs.length && this.recs[0].t < cut) this.recs = this.recs.filter((r) => r.t >= cut);
  }

  private push(r: Rec): void {
    this.recs.push(r);
    if (this.recs.length > MAX_REC) this.recs.splice(0, this.recs.length - MAX_REC);
    this.dirty = true;
  }

  rewind(tick: number): void {
    this.recs = this.recs.filter((r) => r.tick <= tick);
    for (let j = 0; j < MAX_MISSILES; j++) if (this.born[j] > tick) this.born[j] = -1;
    this.dirty = true;
  }

  /** Is missile j a stream shard being drawn here? (the stand-ins step aside for it) */
  has(w: World, j: number): boolean { return this.born[j] >= 0 && w.missiles.type[j] === 2; }

  reset(): void { this.recs = []; this.born.fill(-1); this.dirty = true; this.shards.count = 0; this.sGeo.instanceCount = 0; }

  /** Each frame at effect time t (s), alpha the share of a tick since the last step. */
  update(w: World, t: number, alpha: number): void {
    this.clock.value = t;
    if (this.dirty) {
      const P = this.aP.array as Float32Array, R = this.aR.array as Float32Array;
      const Dd = this.aD.array as Float32Array;
      this.recs.forEach((r, i) => { P.set([r.x, r.h, r.z, r.g], i * 4); R.set([r.t, r.seed, r.kind, r.size], i * 4); Dd[i * 2] = r.dx ?? 0; Dd[i * 2 + 1] = r.dz ?? 0; });
      this.aP.needsUpdate = true; this.aR.needsUpdate = true; this.aD.needsUpdate = true;
      this.sGeo.instanceCount = this.recs.length;
      this.dirty = false;
    }
    // the shards, posed from the sim
    const m = w.missiles, D = this.shardTex.image.data as Float32Array, row = MAX_MISSILES * 4;
    let n = 0;
    for (let j = 0; j < MAX_MISSILES; j++) {
      if (!m.alive[j] || m.wait[j] || !this.has(w, j)) continue;
      const x = m.x[j] + m.vx[j] * alpha / 60, z = m.y[j] + m.vy[j] * alpha / 60, h = this.heightAt(x, z) + MISSILE_H;
      const b0 = this.born[j] >= 0 ? this.born[j] : w.clock[0];
      D.set([x, h, z, 1], n * 4);
      D.set([m.vx[j], m.vy[j], j * 131 + b0 * 7.3, t - b0 / 60], row + n * 4);
      n++;
    }
    this.shardTex.needsUpdate = true;
    this.shards.u.uSN.value = n;
    this.shards.count = n;
    this.group.visible = n > 0 || this.recs.length > 0;
  }

  dispose(): void { this.shards.dispose(); this.shardTex.dispose(); this.sGeo.dispose(); (this.sprites.material as THREE.Material).dispose(); }
}
