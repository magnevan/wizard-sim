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
import { premulMaterial } from './particles';
import { FX_U } from './stage';
import { knobUniforms } from './knobs3d';
import type { HeightAt } from './decal';

const MISSILE_H = 1.25;
/** Records kept at most (puffs, crystals and bursts share them); the oldest go first. */
const MAX_REC = 14000;
/** The longest a record may live (s): the mist's life knob tops out here. */
const MAX_LIFE = 6;

const KS = knobUniforms('3d.ice.stream', {
  uKSize: [1, { min: 0.3, max: 3, help: 'shard size' }],
  uKSpin: [1, { min: 0, max: 4, help: 'how fast the shards spin round their length (their facets flash)' }],
  uKGlint: [1, { min: 0, max: 3, help: 'the white glints on the facets' }],
  uKBurst: [1, { min: 0, max: 3, help: 'the glitter where a shard ends' }],
});
const KM = knobUniforms('3d.ice.mist', {
  uKRate: [0.55, { min: 0, max: 1, help: 'share of the shards\' footsteps that leave a puff (higher: denser mist)' }],
  uKPuff: [1, { min: 0.3, max: 3, help: 'puff size' }],
  uKLife: [2.6, { min: 0.3, max: 6, step: 0.1, help: 'seconds a puff lasts' }],
  uKOpacity: [1, { min: 0, max: 3, help: 'how thick the mist is' }],
  uKDrift: [1, { min: 0, max: 3, help: 'how far puffs drift and sink' }],
  uKCrystals: [1, { min: 0, max: 3, help: 'how many ice crystals twinkle in the mist' }],
  uKSparkle: [1, { min: 0, max: 3, help: 'how bright the crystals twinkle' }],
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

const SHARD_VERT = /* glsl */ `
in float aSeed;
out vec3 vN, vW; out float vSeed;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vSeed = aSeed;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const SHARD_FRAG = /* glsl */ `
${KS.glsl}
in vec3 vN, vW; in float vSeed;
out vec4 fxColor;
void main() {
  // flat facets (the derivative normal), so each face of the crystal reads as its own plane and flashes as it spins
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), v = normalize(cameraPosition - vW), L = normalize(vec3(-0.4, 0.85, 0.35));
  if (dot(n, v) < 0.0) n = -n;
  float lit = max(dot(n, L), 0.0), fr = pow(1.0 - abs(dot(n, v)), 2.0);
  // glassy ice: a deep teal body (it shows against the sand), pale cyan on the lit facets, white at the edges and glints
  // each facet its own shade (a hash of its plane): ice refracts, so its faces don't light evenly; most deep teal
  float fh = fract(sin(dot(floor(n * 2.5 + 0.5), vec3(12.9898, 78.233, 37.719)) + vSeed) * 43758.5453);
  vec3 c = mix(vec3(0.01, 0.1, 0.17), vec3(0.5, 0.86, 1.0), clamp(fh * fh * 0.9 + lit * 0.25, 0.0, 1.0));
  c += vec3(0.7, 0.9, 1.0) * fr * 0.7;
  float spec = pow(max(dot(reflect(-L, n), v), 0.0), 48.0);
  c += vec3(1.0, 1.1, 1.2) * min(1.2, spec * 3.0) * uKGlint;   // a capped glint, so the teal shows round it
  fxColor = vec4(c, 1.0);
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
  private shards: THREE.InstancedMesh;
  private sprites: THREE.Mesh;
  private sGeo: THREE.InstancedBufferGeometry;
  private aP: THREE.InstancedBufferAttribute; private aR: THREE.InstancedBufferAttribute; private aD: THREE.InstancedBufferAttribute;
  private seeds: THREE.InstancedBufferAttribute;
  private recs: Rec[] = [];
  private dirty = true;
  private readonly clock = { value: 0 };
  // per missile slot: the tick it was born (−1: not tracked) and where it was last
  private born = new Int32Array(MAX_MISSILES).fill(-1);
  private last = new Float32Array(MAX_MISSILES * 3);

  constructor() {
    // a shard: a long, slightly flattened, faceted crystal (a stretched octahedron, its tip forward along +x)
    const geo = new THREE.OctahedronGeometry(1, 0);
    geo.scale(0.46, 0.1, 0.12);   // chunky enough to read as a piece of ice, long enough to cut the air (blind review 1 vs Codex round 1)
    const shardMat = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...KS.u }, vertexShader: SHARD_VERT, fragmentShader: SHARD_FRAG }));
    shardMat.depthWrite = true; shardMat.transparent = false; shardMat.blending = THREE.NormalBlending;
    this.seeds = new THREE.InstancedBufferAttribute(new Float32Array(MAX_MISSILES), 1);
    geo.setAttribute('aSeed', this.seeds);
    this.shards = new THREE.InstancedMesh(geo, shardMat, MAX_MISSILES);
    this.shards.frustumCulled = false; this.shards.count = 0; this.shards.renderOrder = 5;
    this.shards.name = 'ice.stream';   // ?fxoff= (view3d/fx-off.ts); the Studio's knob group 3d.ice.stream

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
    this.group.add(this.sprites, this.shards);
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
    const m = w.missiles, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), V = new THREE.Vector3();
    const qa = new THREE.Quaternion(), qs = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
    let n = 0;
    const size = KS.k.uKSize.v, spin = KS.k.uKSpin.v;
    for (let j = 0; j < MAX_MISSILES; j++) {
      if (!m.alive[j] || m.wait[j] || !this.has(w, j)) continue;
      const x = m.x[j] + m.vx[j] * alpha / 60, z = m.y[j] + m.vy[j] * alpha / 60, h = this.heightAt(x, z) + MISSILE_H;
      const sp = Math.hypot(m.vx[j], m.vy[j]) || 1, b0 = this.born[j] >= 0 ? this.born[j] : w.clock[0];
      const age = t - b0 / 60, seed = j * 131 + b0 * 7.3;
      // born out of the air: it grows to its size over its first tenth of a second
      const grow = Math.min(1, Math.max(0.05, age / 0.1));
      const big = (0.8 + 0.45 * hash(seed)) * (hash(seed + 3) < 0.12 ? 1.6 : 1) * size * grow;
      V.set(m.vx[j] / sp, 0, m.vy[j] / sp);
      qa.setFromUnitVectors(X, V);
      qs.setFromAxisAngle(X, t * spin * (5 + 6 * hash(seed + 1)) + seed);
      Q.copy(qa).multiply(qs);
      S.set(big, big, big);
      M.compose(new THREE.Vector3(x, h, z), Q, S);
      this.shards.setMatrixAt(n, M);
      (this.seeds.array as Float32Array)[n] = seed;
      n++;
    }
    this.shards.count = n;
    this.shards.instanceMatrix.needsUpdate = true; this.seeds.needsUpdate = true;
    this.group.visible = n > 0 || this.recs.length > 0;
  }

  dispose(): void { this.shards.geometry.dispose(); (this.shards.material as THREE.Material).dispose(); this.sGeo.dispose(); (this.sprites.material as THREE.Material).dispose(); }
}
