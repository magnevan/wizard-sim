/**
 * The Ice volley (Earth's missile with Ice in it): the sim fires three fast shards one after another, fanned a little
 * (effects.ts `p.freeze`: 32 u/s, 4 ticks apart, no splash). Each is drawn as a long javelin of clear ice, clearly bigger
 * than the Shard stream's shards, rigid and very fast, with a thin trail; where it ends it bursts into clear chunks and
 * glitter carried on the way it flew, and nothing sticks. Ice's card: docs/systems/spell-look.md ## Ice (clear ice, deep
 * teal in its body to white at its edges, a bright cold rim). Spec and rounds:
 * docs/reference/spell-critiques/2026-12-03-ice-volley.md.
 *
 * By `mode` (the structure, knob `3d.missile.ice.mode`):
 * 0. a faceted javelin mesh in the clear-ice shading (ice-spikes.ts iceMaterial's look, self-lit: the effects scene has
 *    no lights) leaving a thin breath of mist that hangs where it passed and puffs out;
 * 1. all painted: the Shard stream's painted shard (ice-shards.png) drawn javelin-long, with a bright motion streak behind
 *    it and glints shed along its line (no mesh, no mist);
 * 2. a broad flat arrowhead mesh (the concept's panel 3) trailing one continuous vapour ribbon, fixed in the world,
 *    thin at the head and widening and tearing behind.
 * 3. (the default) the Shard stream's own shards: ice-stream.ts draws each volley shard as one of its shards, with the
 *    same breath trail, diamond dust and end burst (`IceStreamFx.alsoDraws`); this look draws only the charge.
 * Modes 0 to 2: the burst on the end (the kept shatter's look, ice-bodies.ts, made small and thrown on: lit clear chunks,
 * glassy chips, a little glitter, a two-frame glint; no cloud), a smaller one
 * past each body a charged shard goes through, and the charge: three small javelins growing at the staff.
 *
 * Everything is a pure function of (td, the records): rollback and frozen frames draw the same.
 */
import * as THREE from 'three';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import type { ChargeRec, MissileLook, MissileRec } from './missile-look';
import { hash, type V3 } from './lightning';
import { knobUniforms } from './knobs3d';
import { facetGeometry, iceMaterial } from './ice-spikes';
import { HASH, NOISE } from './glsl';
import { premulMaterial } from './particles';
import { FX_U } from './stage';

// the Shard stream's painted shards and glitter (content/generated/fx, made by prep-ice.py)
const urls = import.meta.glob<string>(['../../../../../content/generated/fx/ice-shards.png'], { eager: true, query: '?url', import: 'default' });
const TEX: { shards: THREE.Texture | null } = { shards: null };
if (typeof document !== 'undefined') {
  const url = Object.values(urls)[0];
  if (url) {
    try { const t = await new THREE.TextureLoader().loadAsync(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; TEX.shards = t; } catch { /* drawn without it */ }
  }
}

const K = knobUniforms('3d.missile.ice', {
  uKMode: [3, { min: 0, max: 3, step: 1, help: 'the structure: 3 the Shard stream\'s own shards, breath trail and end bursts (ice-stream.ts draws them); 0 a faceted javelin mesh leaving a breath of mist, 1 the painted shard javelin-long with a motion streak and glints, 2 a flat arrowhead mesh trailing a continuous vapour ribbon' }],
  uKSize: [1.25, { min: 0.5, max: 1.8, help: 'the javelin\'s length and thickness' }],
  uKTrail: [1, { min: 0, max: 2.5, help: 'the trail\'s length and strength' }],
  uKBurst: [1, { min: 0, max: 2, help: 'the burst where a shard ends: chunks and glitter' }],
  uKLight: [1, { min: 0, max: 3, help: 'the cold light of a burst' }],
});

const G = 9.8;
/** The sun's direction (the kit's sun, as missile-frost.ts). */
const SUN: V3 = [-0.53, 0.71, 0.39];
const MAX_JAV = 24, MAX_CHUNKS = 260;
const prng = (seed: number) => { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

/** A javelin at n runes: its length and its radius (u). */
const javLen = (n: number): number => (1.8 + 0.32 * (n - 2)) * K.k.uKSize.v;
const javRad = (n: number): number => (0.14 + 0.025 * (n - 2)) * K.k.uKSize.v;

// ---- clear ice, self-lit (iceMaterial's look 1: a teal body, a bright fresnel rim, fracture planes, the sun's glint) ----

const ICE_VERT = /* glsl */ `
in float aSeed;
out vec3 vW, vO, vC; out float vS;
void main() {
  vO = position; vC = color; vS = aSeed;
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const ICE_FRAG = /* glsl */ `
uniform float uClarity, uRim;
in vec3 vW, vO, vC; in float vS;
out vec4 fxColor;
void main() {
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 v = normalize(cameraPosition - vW);
  if (dot(n, v) < 0.0) n = -n;
  float facing = abs(dot(n, v)), fres = pow(1.0 - facing, 2.0);
  vec3 L = normalize(vec3(${SUN.join(', ')}));
  float shade = 0.3 + 0.7 * max(dot(n, L), 0.0);
  float spec = pow(max(dot(n, normalize(L + v)), 0.0), 50.0);
  float tone = 0.75 + 0.5 * dot(vC, vec3(0.333));
  float cr = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec3 pn = normalize(vec3(sin(vS * 17.0 + fi * 2.1), 0.5 + 0.9 * fract(vS * 7.0 + fi * 0.37), cos(vS * 23.0 + fi * 1.7)));
    float d = dot(vO * vec3(1.0, 2.2, 1.0), pn) * 1.6 + vS * 5.0 + fi * 0.31;
    cr = max(cr, 1.0 - smoothstep(0.0, 0.03, abs(fract(d) - 0.5)));
  }
  vec3 col = vec3(0.06, 0.36, 0.52) * (0.55 + 0.8 * shade) * tone;
  col *= 1.0 - 0.5 * smoothstep(0.55, 0.15, facing);   // a darker teal toward its edges, so it holds on the pale floor
  col += vec3(0.6, 0.88, 1.0) * (pow(fres, 3.0) * 1.2 * uRim + cr * 0.45);
  col += vec3(1.0) * pow(clamp(shade - 0.6, 0.0, 1.0), 2.0) * 1.5 + vec3(1.3, 1.4, 1.5) * spec * 1.4;
  float a = mix(1.0 - 0.6 * uClarity, 1.0, clamp(max(fres * 0.9, cr * 0.5), 0.0, 1.0));
  fxColor = vec4(col * a, a);
}`;

function iceMesh(geo: THREE.BufferGeometry, cap: number, name: string, clarity: number): THREE.InstancedMesh {
  const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexColors: true, uniforms: { uClarity: { value: clarity }, uRim: { value: 1 } }, vertexShader: ICE_VERT, fragmentShader: ICE_FRAG, side: THREE.DoubleSide }));
  m.depthWrite = true;
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage));
  const im = new THREE.InstancedMesh(geo, m, cap);
  im.frustumCulled = false; im.renderOrder = 5; im.count = 0; im.name = name;
  return im;
}

/** A javelin: a short back, the widest a third of the way, a long taper to a sharp point; y runs back (0) to tip (1). */
function javelinGeometry(seed: number): THREE.BufferGeometry {
  const rnd = prng(seed);
  const g = facetGeometry(rnd, 6, [[0, 0.2, 0.1], [0.08, 0.7, 0.15], [0.3, 1, 0.12], [0.62, 0.62, 0.15], [0.86, 0.25, 0.2]], new THREE.Vector3((rnd() - 0.5) * 0.06, 1, (rnd() - 0.5) * 0.06));
  return g;
}

/** An arrowhead (mode 2): four sides, laid flat by its scale; broad shoulders well back, a long point. */
function arrowGeometry(seed: number): THREE.BufferGeometry {
  const rnd = prng(seed);
  return facetGeometry(rnd, 4, [[0, 0.25, 0.05], [0.12, 0.55, 0.05], [0.3, 1, 0.05], [0.55, 0.62, 0.08]], new THREE.Vector3(0, 1, 0));
}

/** A chunk of clear ice: the shatter's gem-like lump (ice-bodies.ts blockGeometry), wider than tall. */
function chunkGeometry(seed: number): THREE.BufferGeometry {
  const rnd = prng(seed);
  const g = facetGeometry(rnd, 5 + Math.floor(rnd() * 2), [[-0.45, 0.7, 0.25], [0.05, 1.0, 0.25], [0.45, 0.65, 0.3]], new THREE.Vector3((rnd() - 0.5) * 0.4, 0.75, (rnd() - 0.5) * 0.4));
  g.translate(0, -0.1, 0);
  return g;
}

// ---- the pieces: mist, glints, streaks, the painted shard, flashes, the vapour ribbon (one draw) -----------------------

const PK = { mist: 0, glint: 1, streak: 2, sprite: 3, flash: 4, vapour: 5, chip: 6 } as const;
const CAP = 1600;
const FLOATS = 14;

const PVERT = /* glsl */ `
in vec3 aA, aB; in vec2 aC; in vec4 aW, aX;
out float vAlong, vAcross, vLen, vHalf, vViewZ;
out vec4 vW, vX;
void main() {
  vec3 d = aB - aA; float len = length(d); vec3 dir = len > 1e-5 ? d / len : vec3(1.0, 0.0, 0.0);
  float H = aW.x, kind = aX.x;
  // round-capped pieces (mist, glints, flashes) reach H past their ends; streaks, sprites and ribbons end at them
  float ext = (kind < 1.5 || (kind > 3.5 && kind < 4.5) || kind > 5.5) ? H : 0.0;
  float along = mix(-ext, len + ext, aC.x);
  vec3 p = aA + dir * along;
  vec3 side = cross(dir, normalize(cameraPosition - p)); float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(0.0, 1.0, 0.0);
  vec4 mv = viewMatrix * vec4(p + side * aC.y * H, 1.0);
  vAlong = along; vAcross = aC.y * H; vLen = len; vHalf = H; vViewZ = mv.z; vW = aW; vX = aX;
  gl_Position = projectionMatrix * mv;
}`;

const PFRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE}
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar, uClock, uHasTex;
uniform sampler2D uShardTex;
in float vAlong, vAcross, vLen, vHalf, vViewZ;
in vec4 vW, vX;
out vec4 fxColor;
void main() {
  float kind = vX.x, age = vX.y, aux = vX.z, s0 = vX.w;
  float H = vHalf, k = vW.y, sp = max(vW.z, 0.1), seed = vW.w;
  vec4 c = vec4(0.0);
  if (kind < 0.5) {
    // breath: a soft torn wisp along the line, white with a pale steel-blue body so it reads on sand
    float o = vAlong < 0.0 ? -vAlong : max(vAlong - vLen, 0.0);
    float r = length(vec2(vAcross, o)) / H;
    if (r >= 1.0) discard;
    float nz = fbm3(vec3((s0 + vAlong) * 1.7, vAcross / H * 1.2 + seed * 0.13, seed * 0.37 + age * 0.6));
    float m = (1.0 - smoothstep(0.3, 1.0, r)) * smoothstep(0.3 + 0.2 * age, 0.72, nz);
    float a = m * smoothstep(0.0, 0.05, age) * (1.0 - smoothstep(0.3, 1.0, age)) * 0.55 * k;
    vec3 col = mix(vec3(0.5, 0.68, 0.84), vec3(0.95, 0.99, 1.06), smoothstep(0.45, 0.8, nz));
    c = vec4(col * a, a);
  } else if (kind < 1.5) {
    // a glint: a small four-point star that twinkles (light only)
    float x = abs(vAcross) / H, y = abs(vAlong) / H;
    if (x > 1.0 || y > 1.0) discard;
    float star = max(exp(-x * 9.0) * (1.0 - y), exp(-y * 9.0) * (1.0 - x));
    float tw = pow(0.5 + 0.5 * sin(uClock * (5.0 + 6.0 * fract(seed * 7.3)) + seed * 13.0), 8.0);
    float b = (0.8 + 2.2 * tw) * k * (1.0 - smoothstep(0.6, 1.0, age));
    c = vec4(vec3(1.4, 1.65, 1.9) * star * b, star * 0.2 * k);
  } else if (kind < 2.5) {
    // a motion streak (mode 1): aA at the shard, aB its end; a bright core, a teal edge, tapering and fading back
    if (vAlong < 0.0 || vAlong > vLen) discard;
    float u = vAlong / max(vLen, 1e-3), w = mix(1.0, 0.12, u), x = abs(vAcross) / (H * w);
    if (x > 1.0) discard;
    float f = pow(1.0 - u, 1.4) * smoothstep(0.0, 0.04, u);
    float core = exp(-x * x * 25.0) * f, body = exp(-x * x * 3.5) * f, edge = exp(-pow((x - 0.6) / 0.2, 2.0)) * f;
    vec3 col = vec3(0.08, 0.42, 0.58) * edge + vec3(0.62, 0.9, 1.05) * body * 0.6 + vec3(1.6, 1.8, 2.0) * core;
    float a = clamp(body * 0.35 + edge * 0.6 + core * 0.4, 0.0, 1.0) * k;
    c = vec4(col * a, a);
  } else if (kind < 3.5) {
    // the painted shard (mode 1): aA its back, aB its tip; its cell by its seed, a glint across it now and then
    if (vAlong < 0.0 || vAlong > vLen) discard;
    vec2 st = vec2(vAlong / vLen, vAcross / H * 0.5 + 0.5);
    float ph = uClock * 4.0 + seed * 3.1;
    if (uHasTex > 0.5) {
      float cell = mod(floor(seed * 7.0), 16.0);
      vec2 tuv = (vec2(mod(cell, 4.0), 3.0 - floor(cell / 4.0)) + clamp(st, 0.01, 0.99)) / 4.0;
      vec4 tx = texture(uShardTex, tuv);
      // the painted cell's forked back thins away, so the shard ends in a clean point both ways
      tx *= smoothstep(aux, aux + 0.12, st.x) * smoothstep(0.05, 0.45, st.x);
      float flash = pow(0.5 + 0.5 * sin(ph * 6.2832), 20.0) * tx.a * 0.22 * smoothstep(0.35, 0.8, st.x);
      vec3 col = tx.rgb * 1.15 + vec3(1.6, 1.8, 2.0) * flash;
      c = vec4(col * tx.a, tx.a) * k;
    } else {
      float wf = 0.08 + 0.92 * pow(sin(3.14159 * clamp(st.x * 0.8 + 0.12, 0.0, 1.0)), 0.8), x = abs(st.y * 2.0 - 1.0) / wf;
      float body = exp(-x * x * 3.0), core = exp(-x * x * 50.0);
      vec3 col = vec3(0.1, 0.45, 0.6) * body + vec3(1.6, 1.8, 2.0) * core;
      float a = clamp(body * 0.8 + core, 0.0, 1.0) * k;
      c = vec4(col * a, a);
    }
  } else if (kind < 4.5) {
    // a flash where a shard bursts: a white core and a few thin rays (light only), gone in about a tenth of a second
    float r = length(vec2(vAlong, vAcross)) / H;
    if (r > 1.0) discard;
    float ang = atan(vAcross, vAlong), rays = pow(abs(sin(ang * 3.0 + seed)), 30.0) * (1.0 - r);
    float b = (exp(-r * r * 10.0) * 2.0 + rays * 1.4) * (1.0 - age) * (1.0 - age) * k;
    c = vec4(vec3(1.3, 1.6, 1.85) * b, b * 0.15);
  } else if (kind > 5.5) {
    // a glassy chip (the shatter's, ice-bodies.ts): a diamond, deep teal at its edge to white in its lit middle
    float d = abs(vAlong - vLen * 0.5) / (vLen * 0.5 + H) + abs(vAcross) / H;
    if (d > 1.0) discard;
    vec3 col = mix(vec3(0.04, 0.27, 0.38), vec3(0.45, 0.82, 0.95) * (0.7 + 0.6 * aux), smoothstep(0.2, 0.75, 1.0 - d + 0.3 * vAcross / H)) + vec3(0.9, 1.0, 1.05) * smoothstep(0.78, 0.95, d) * 0.6;   // deep teal glass, a white cut edge
    c = vec4(col, 1.0) * k;
  } else {
    // the vapour ribbon (mode 2): aA at the head, aB its back end; s0 the head's distance along its path, aux the time since
    // it ended; thin at the head, widening, tearing and fading as it ages, its noise fixed in the world
    if (vAlong < 0.0 || vAlong > vLen) discard;
    float life = 0.38;
    float ag = vAlong / sp + aux, q = clamp(ag / life, 0.0, 1.0);
    float w = H * (0.2 + 0.6 * sqrt(q)) * (0.8 + 0.4 * vnoise3(vec3((s0 - vAlong) * 0.8, 2.0, seed)));
    float x = abs(vAcross) / w;
    if (x > 1.0) discard;
    float nz = fbm3(vec3((s0 - vAlong) * 1.5, vAcross * 3.0 / H, seed * 0.29));
    float m = (1.0 - smoothstep(0.1, 1.0, x)) * smoothstep(0.35 + 0.45 * q, 0.8, nz + 0.2 * (1.0 - q)) * (1.0 - smoothstep(0.4, 1.0, q)) * smoothstep(0.0, 0.2, vAlong) * smoothstep(vLen, vLen * 0.6, vAlong);
    float a = m * 0.7 * k;
    vec3 col = mix(vec3(0.5, 0.7, 0.86), vec3(0.98, 1.0, 1.06), smoothstep(0.5, 0.85, nz) * (1.0 - 0.6 * q));
    c = vec4(col * a, a);
  }
  if (c.a < 0.003 && c.r + c.g + c.b < 0.004) discard;
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  fxColor = c * clamp((scene + vViewZ) / 0.3, 0.0, 1.0);
}`;

class Pieces {
  readonly mesh: THREE.Mesh;
  private a = new Float32Array(CAP * 4 * 3); private b = new Float32Array(CAP * 4 * 3);
  private w = new Float32Array(CAP * 4 * 4); private x = new Float32Array(CAP * 4 * 4);
  private buf = new Float32Array(CAP * FLOATS);
  private n = 0;
  constructor() {
    const g = new THREE.BufferGeometry(), c = new Float32Array(CAP * 4 * 2), idx = new Uint32Array(CAP * 6);
    for (let i = 0; i < CAP; i++) {
      c.set([0, -1, 1, -1, 1, 1, 0, 1], i * 8);
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CAP * 4 * 3), 3));
    g.setAttribute('aA', new THREE.BufferAttribute(this.a, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aB', new THREE.BufferAttribute(this.b, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aC', new THREE.BufferAttribute(c, 2));
    g.setAttribute('aW', new THREE.BufferAttribute(this.w, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aX', new THREE.BufferAttribute(this.x, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...FX_U, uClock: { value: 0 }, uHasTex: { value: 0 }, uShardTex: { value: null } }, vertexShader: PVERT, fragmentShader: PFRAG, side: THREE.DoubleSide }));
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.name = 'missile.ice.pieces';
  }
  begin(td: number): void {
    this.n = 0;
    const u = (this.mesh.material as THREE.ShaderMaterial).uniforms;
    u.uClock.value = td; u.uShardTex.value = TEX.shards; u.uHasTex.value = TEX.shards ? 1 : 0;
  }
  /** One piece from p to q (a dot if they meet), `half` its half-width, `k` its strength; sp, s0 and aux as the kind reads them. */
  seg(p: V3, q: V3, half: number, k: number, seed: number, kind: number, age: number, sp = 0, aux = 0, s0 = 0): void {
    if (this.n >= CAP || k <= 0.003 || half <= 0) return;
    this.buf.set([p[0], p[1], p[2], q[0], q[1], q[2], half, k, sp, seed % 1000, kind, age, aux, s0], this.n * FLOATS);
    this.n++;
  }
  end(): void {
    for (let i = 0; i < this.n; i++) {
      const f = i * FLOATS;
      for (let v = 0; v < 4; v++) {
        const j = i * 4 + v;
        this.a.set(this.buf.subarray(f, f + 3), j * 3); this.b.set(this.buf.subarray(f + 3, f + 6), j * 3);
        this.w.set(this.buf.subarray(f + 6, f + 10), j * 4); this.x.set(this.buf.subarray(f + 10, f + 14), j * 4);
      }
    }
    const g = this.mesh.geometry;
    for (const k of ['aA', 'aB', 'aW', 'aX']) g.attributes[k].needsUpdate = true;
    g.setDrawRange(0, this.n * 6);
    this.mesh.visible = this.n > 0;
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

const add = (p: V3, d: V3, s: number): V3 => [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s];
const h2 = (a: number, b: number): number => hash(a * 0.7311 + b * 13.17);

/** One shard's frame and timing at a moment. */
interface Shard {
  r: MissileRec; n: number; sp: number; dir: V3; side: V3;
  /** s since it left; s it flew (to the end, or now); s since it ended (-1 in flight). */
  tau: number; fl: number; imp: number;
  /** Where its centre is (or ended), its tip, the floor under it; its length and radius. */
  head: V3; tip: V3; floor: number; L: number; R: number;
}

export class IceVolley implements MissileLook {
  readonly group = new THREE.Group();
  readonly after = 2.2;
  /** Mode 3: the Shard stream (IceStreamFx.alsoDraws) draws the volley's shards, trail and hits; this look only its charge. */
  get byStream(): boolean { return Math.round(K.k.uKMode.v) === 3; }
  private P = new Pieces();
  private jav: THREE.InstancedMesh;
  private arrow: THREE.InstancedMesh;
  /** The burst's chunks: lit meshes in the world scene in the Ice spikes' clear ice, as the kept shatter's (ice-bodies.ts). */
  readonly meshes = new THREE.Group();
  private lit: THREE.InstancedMesh[] = [];
  private nl = [0, 0];
  private nj = 0; private na = 0;
  private m = new THREE.Matrix4(); private mb = new THREE.Matrix4(); private q = new THREE.Quaternion();
  private v = new THREE.Vector3(); private s = new THREE.Vector3(); private ax = new THREE.Vector3();
  private bx = new THREE.Vector3(); private by = new THREE.Vector3(); private bz = new THREE.Vector3();

  constructor(private heightAt: HeightAt) {
    this.jav = iceMesh(javelinGeometry(4711), MAX_JAV, 'missile.ice.javelin', 0.45);
    this.arrow = iceMesh(arrowGeometry(1234), MAX_JAV, 'missile.ice.arrow', 0.4);
    const mat = iceMaterial();
    for (let v = 0; v < 2; v++) {
      const im = new THREE.InstancedMesh(chunkGeometry(99 + v * 41), mat, MAX_CHUNKS);
      im.frustumCulled = false; im.castShadow = true; im.count = 0; im.name = 'missile.ice.chunks';
      this.lit.push(im); this.meshes.add(im);
    }
    this.group.add(this.P.mesh, this.jav, this.arrow);
  }

  private at(r: MissileRec, s: number): V3 {
    const x = r.x0 + r.vx * s, z = r.z0 + r.vz * s;
    return [x, this.heightAt(x, z) + r.y, z];
  }

  update(td: number, rocks: readonly MissileRec[], charges: readonly ChargeRec[], lights: SpellLights | null): void {
    const mode = Math.round(K.k.uKMode.v);
    this.P.begin(td); this.nj = 0; this.na = 0; this.nl[0] = 0; this.nl[1] = 0;
    for (const r of mode === 3 ? [] : rocks) {
      const tau = td - r.t0;
      if (tau < 0) continue;
      const tEnd = r.end - r.t0, fl = Math.min(tau, tEnd), imp = r.end === Infinity ? -1 : td - r.end;
      if (imp > this.after) continue;
      const sp = Math.hypot(r.vx, r.vz) || 1, dir: V3 = [r.vx / sp, 0, r.vz / sp], side: V3 = [-dir[2], 0, dir[0]];
      const n = r.n, L = javLen(n), R = javRad(n);
      const head = this.at(r, fl), tip = add(head, dir, 0.3);
      const b: Shard = { r, n, sp, dir, side, tau, fl, imp, head, tip, floor: this.heightAt(head[0], head[2]), L, R };
      // the javelin in flight (and the instant it strikes)
      if (imp < 0.017) {
        if (mode === 0) this.placeJav(this.jav, this.nj++, b, L, R, R, fl * 9 + r.seed);
        else if (mode === 2) this.placeJav(this.arrow, this.na++, b, L * 0.8, R * 2.6, R * 0.7, 0);
        else this.sprite(b);
      }
      if (mode === 0) this.mist(b);
      else if (mode === 1) this.streak(b);
      else this.vapour(b);
      if (imp >= 0) this.burst(b, b.head, imp, r.seed, 1, lights);
      for (const h of r.through) if (td >= h.t) this.burst(b, [h.x, this.heightAt(h.x, h.z) + r.y, h.z], td - h.t, r.seed + h.who * 31, 0.5, lights);
    }
    for (const c of charges) this.charge(c, td);
    this.jav.count = Math.min(this.nj, MAX_JAV); this.jav.instanceMatrix.needsUpdate = true;
    this.arrow.count = Math.min(this.na, MAX_JAV); this.arrow.instanceMatrix.needsUpdate = true;
    for (let v = 0; v < 2; v++) { this.lit[v].count = Math.min(this.nl[v], MAX_CHUNKS); this.lit[v].instanceMatrix.needsUpdate = true; }
    for (const im of [this.jav, this.arrow]) im.geometry.getAttribute('aSeed').needsUpdate = true;
    this.P.end();
  }

  /** A javelin or arrowhead along b's flight: its tip at b.tip, `L` long, `wx` wide across, `wz` thick up, turned `roll`. */
  private placeJav(im: THREE.InstancedMesh, i: number, b: Shard, L: number, wx: number, wz: number, roll: number, at: V3 = b.tip, grow = 1): void {
    if (i >= MAX_JAV) return;
    const [dx, , dz] = b.dir;
    this.mb.makeBasis(this.bx.set(-dz, 0, dx), this.by.set(dx, 0, dz), this.bz.set(0, 1, 0));
    this.q.setFromAxisAngle(this.ax.set(0, 1, 0), roll);
    this.m.compose(this.v.set(0, 0, 0), this.q, this.s.set(wx * grow, L * grow, wz * grow)).premultiply(this.mb);
    this.m.setPosition(at[0] - dx * L * grow, at[1], at[2] - dz * L * grow);
    im.setMatrixAt(i, this.m);
    (im.geometry.getAttribute('aSeed') as THREE.InstancedBufferAttribute).setX(i, hash(b.r.seed * 0.37));
  }

  /** Mode 1's head: the painted shard javelin-long, a little wider than the mesh so its painted rim reads. */
  private sprite(b: Shard): void {
    // drawn narrower than its painted cell (a javelin's proportions); its back hidden until it has cleared the staff
    // never longer than the gap between two shards of a volley (32 u/s × 4 ticks = 2.13 u), so the three stay apart; more runes widen it instead
    const full = Math.min(b.L * 1.3, 2.1), back = add(b.tip, b.dir, -full);
    const cut = Math.max(0, 1 - (b.fl * b.sp + 0.5) / full);
    this.P.seg(back, b.tip, full * 0.33 + 0.03 * (b.n - 2), 1, b.r.seed, PK.sprite, 0, 0, cut);
  }

  /** Mode 0's breath: torn wisps along the line it flew, hanging where it passed, puffing out and sinking a little. */
  private mist(b: Shard): void {
    const kT = K.k.uKTrail.v;
    if (kT <= 0) return;
    const life = (0.22 + 0.04 * b.n) * kT, D = b.fl * b.sp, step = 0.42;
    const since = Math.max(0, b.imp);
    const i0 = Math.max(0, Math.floor((D - b.sp * (life - since)) / step) - 1), i1 = Math.floor(D / step);
    for (let i = i0; i <= i1; i++) {
      const s = (i + 0.5 * h2(b.r.seed, i)) * step;
      const sBack = D - b.L * 0.75 - s;   // the mist starts behind the javelin's widest part
      if (sBack < 0 || s < 0.4) continue;
      const age = (sBack / b.sp + since) / life;
      if (age >= 1) continue;
      const c = this.at(b.r, s / b.sp), off = (h2(b.r.seed, i + 50) - 0.5) * b.R * 2 * (0.4 + age);
      c[0] += b.side[0] * off; c[2] += b.side[2] * off; c[1] -= 0.18 * age * age + 0.05;
      const len = 0.75 + 0.25 * h2(b.r.seed, i + 9);
      const half = b.R * (0.7 + 2.6 * Math.sqrt(age)) * (0.8 + 0.4 * h2(b.r.seed, i + 3));
      this.P.seg(add(c, b.dir, -len * 0.5), add(c, b.dir, len * 0.5), half, 0.9 * Math.min(1, kT), b.r.seed + i, PK.mist, age, 0, 0, s);
      // a crystal glinting in the breath now and then
      if (h2(b.r.seed, i + 77) < 0.2) this.P.seg(add(c, b.side, (h2(b.r.seed, i + 5) - 0.5) * half), add(c, b.side, (h2(b.r.seed, i + 5) - 0.5) * half), 0.07, 1, b.r.seed * 3 + i, PK.glint, age);
    }
  }

  /** Mode 1's trail: one bright streak back along the line from the shard (gone a moment after it ends), and glints shed. */
  private streak(b: Shard): void {
    const kT = K.k.uKTrail.v;
    if (kT <= 0) return;
    const D = b.fl * b.sp, len = Math.min(D - b.L * 0.6, b.L * 1.1 * kT);
    const fade = b.imp < 0 ? 1 : Math.max(0, 1 - b.imp / 0.12);
    if (len > 0.1 && fade > 0) {
      const a = add(b.tip, b.dir, -b.L * 0.6 - (b.imp < 0 ? 0 : b.imp * b.sp * 0.5));
      this.P.seg(a, add(a, b.dir, -len), b.R * 1.1, 0.7 * fade, b.r.seed, PK.streak, 0);
    }
    // glints shed along the line, drifting on a little and falling
    // most die within about two body lengths; one in six hangs on a little as a chip
    const rate = 16 + 4 * b.n, k1 = Math.floor(b.fl * rate);
    for (let k = Math.max(0, Math.floor((b.tau - 0.4) * rate)); k <= k1; k++) {
      const life = h2(b.r.seed, k + 11) < 0.17 ? 0.4 : 0.13;
      const ts = (k + h2(b.r.seed, k)) / rate, age = (b.tau - ts) / life;
      if (ts > b.fl || age < 0 || age >= 1) continue;
      const p = this.at(b.r, ts), off = (h2(b.r.seed, k + 3) - 0.5) * b.R * 3, t = b.tau - ts;
      const c: V3 = [p[0] + b.side[0] * off + b.dir[0] * t * 2, p[1] - 0.5 * 3 * t * t, p[2] + b.side[2] * off + b.dir[2] * t * 2];
      this.P.seg(c, c, 0.06 + 0.04 * h2(b.r.seed, k + 7), 1, b.r.seed + k, PK.glint, age);
    }
  }

  /** Mode 2's trail: one continuous ribbon of vapour from behind the arrowhead back along its line, fixed in the world. */
  private vapour(b: Shard): void {
    const kT = K.k.uKTrail.v;
    if (kT <= 0) return;
    const life = 0.38, D = b.fl * b.sp, since = Math.max(0, b.imp);
    const back = Math.min(D, b.sp * Math.max(0, life - since)), start = b.L * 0.55;
    if (back - start < 0.1) return;
    const a = add(b.head, b.dir, -start + 0.3);
    this.P.seg(a, add(b.head, b.dir, -back + 0.3), b.R * (2.4 + 0.3 * b.n) * kT, 1, b.r.seed, PK.vapour, 0, b.sp, since - start / b.sp, D - start);
  }

  /**
   * A shard bursting at p, `t` s ago (`k` 1 its end, 0.5 passing through a body): the kept shatter's look (ice-bodies.ts)
   * made small and thrown on along the flight: clear chunks of lit ice (two or three big) carried on, tumbling, landing,
   * sliding to a stop and melting; glassy chips tumbling out and gone as they land; a little glitter hanging and twinkling
   * out; a glint of a flash for two frames. No cloud.
   */
  private burst(b: Shard, p: V3, t: number, seed: number, k: number, lights: SpellLights | null): void {
    const kb = K.k.uKBurst.v * k, n = b.n, floor = this.heightAt(p[0], p[2]);
    if (kb <= 0) return;
    if (t < 0.06) this.P.seg(p, p, (0.25 + 0.05 * n) * (0.6 + 0.4 * k), 0.6 * kb, seed, PK.flash, t / 0.06);
    if (t < 0.2 && lights) lights.add(p[0], p[1], p[2], 0x8fd8ff, (0.6 + 0.3 * n) * Math.exp(-t / 0.06) * K.k.uKLight.v * k, 1.5 + 0.2 * n);
    // chunks: lit clear ice, most carried on in a narrow cone along the flight, a few kicked wide
    const nChunks = Math.round((5 + 2 * n) * kb), nBig = n >= 5 ? 3 : 2;
    for (let i = 0; i < nChunks; i++) {
      const hh = (q: number) => h2(seed + i * 17, q);
      const big = i < nBig, v = i & 1;
      if (this.nl[v] >= MAX_CHUNKS) continue;
      const size = (big ? 0.2 + 0.08 * hh(5) : 0.08 + 0.07 * hh(5)) * (0.75 + 0.08 * n) * (0.7 + 0.3 * k);
      const wide = !big && hh(13) < 0.3;
      const ang = (hh(2) - 0.5) * (wide ? 2.4 : 0.9), spd = (big ? 3.5 + 3 * hh(3) : wide ? 2 + 3 * hh(3) : 4.5 + 5 * hh(3)) * (0.85 + 0.06 * n);
      const vy = (big ? 0.6 : 1) * (0.8 + 2.4 * hh(4));
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const ux = b.dir[0] * ca - b.dir[2] * sa, uz = b.dir[2] * ca + b.dir[0] * sa;
      const y0 = p[1] - floor;
      // time to the floor (y0 + vy t - G t^2 / 2 = rest), then sliding to a stop, resting, melting
      const rest = size * 0.32, tf = (vy + Math.sqrt(vy * vy + 2 * G * Math.max(0, y0 - rest))) / G;
      const drag = 2.5, reach = (s: number) => spd * (1 - Math.exp(-drag * s)) / drag;
      let d: number, y: number;
      if (t < tf) { d = reach(t); y = floor + y0 + vy * t - 0.5 * G * t * t; }
      else { const vh = spd * Math.exp(-drag * tf); d = reach(tf) + vh * (1 - Math.exp(-6 * (t - tf))) / 6; y = floor + rest; }
      const melt0 = tf + 0.3 + 0.3 * hh(1), left = t < melt0 ? 1 : Math.max(0, 1 - (t - melt0) / 0.7);
      if (left <= 0) continue;
      const spinR = (big ? 4 : 9) * (0.5 + hh(7)), turn = spinR * (Math.min(t, tf) + (t > tf ? (1 - Math.exp(-6 * (t - tf))) / 6 : 0));
      this.q.setFromAxisAngle(this.ax.set(hh(8) - 0.5, hh(9) - 0.5, hh(10) - 0.5).normalize(), turn + hh(11) * 6);
      this.m.compose(this.v.set(p[0] + ux * d, y - (1 - left) * rest, p[2] + uz * d), this.q, this.s.setScalar(size * (0.35 + 0.65 * left)));
      this.lit[v].setMatrixAt(this.nl[v]++, this.m);
    }
    // glassy chips: small teal-and-white diamonds tumbling out with the chunks, gone as they land
    const nChips = Math.round((6 + 3 * n) * kb);
    for (let i = 0; i < nChips; i++) {
      const hh = (q: number) => h2(seed + i * 23 + 3, q);
      const life = 0.45 + 0.3 * hh(1), q = t / life;
      if (q >= 1) continue;
      const ang = (hh(2) - 0.5) * 2.0, spd = 3 + 6 * hh(3);
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const ux = b.dir[0] * ca - b.dir[2] * sa, uz = b.dir[2] * ca + b.dir[0] * sa;
      const vy = 1 + 3 * hh(4), y = p[1] + vy * t - 0.5 * G * t * t;
      if (y < floor + 0.02) continue;
      const c: V3 = [p[0] + ux * spd * t, y, p[2] + uz * spd * t];
      const sz = 0.04 + 0.05 * hh(5), rot = t * (8 + 12 * hh(6)) + hh(7) * 6.28;
      const o: V3 = [Math.cos(rot) * sz, Math.sin(rot) * sz * 0.6, Math.sin(rot) * sz];
      this.P.seg(add(c, o, -0.5), add(c, o, 0.5), sz * 0.55, 1 - q * q, seed + i, PK.chip, q, 0, hh(8));
    }
    // glitter: diamond dust hanging where it broke and on along the line, settling and twinkling out
    const nGl = Math.round((2 + n) * kb);
    for (let i = 0; i < nGl; i++) {
      const hh = (q: number) => h2(seed + i * 29 + 7, q);
      const life = 0.8 + 0.6 * hh(1), age = t / life;
      if (age >= 1) continue;
      const along = 0.2 + 1.4 * hh(2), off = (hh(3) - 0.5) * 0.8;
      const c: V3 = [p[0] + b.dir[0] * along + b.side[0] * off, Math.max(floor + 0.08, p[1] + (hh(4) - 0.6) * 0.6 - 0.3 * t), p[2] + b.dir[2] * along + b.side[2] * off];
      this.P.seg(c, c, 0.05 + 0.03 * hh(5), 1, seed + i, PK.glint, age);
    }
  }

  /** A volley charging: three small javelins crystallising at the staff, fanned, with glints drawn in to them. */
  private charge(c: ChargeRec, td: number): void {
    const sc = this.byStream ? 0.4 : 1;   // in mode 3 the shards it throws are the stream's small ones
    const n = c.n, L = javLen(n) * (0.45 + 0.5 * c.k) * sc, R = javRad(n) * (0.7 + 0.5 * c.k) * sc;
    for (let q = 0; q < 3; q++) {
      const a = Math.atan2(c.az, c.ax) + (q - 1) * 0.38;
      const dir: V3 = [Math.cos(a), 0, Math.sin(a)];
      const tip: V3 = [c.x + dir[0] * L * 0.7, c.y + (q === 1 ? 0.06 : 0), c.z + dir[2] * L * 0.7];
      const fake = { r: { seed: c.seat * 7 + q } as MissileRec, dir, tip } as Shard;
      this.placeJav(this.jav, this.nj++, fake, L, R, R, td * 2 + q);
    }
    // glints spiralling in
    for (let i = 0; i < 10 + 2 * n; i++) {
      const ph = (td * 1.4 + h2(c.seat, i)) % 1, rr = (1 - ph) * (0.6 + 0.4 * h2(c.seat, i + 3)) * (0.8 + 0.2 * n * 0.3);
      const a = h2(c.seat, i + 5) * 6.28 + ph * 4;
      const p: V3 = [c.x + Math.cos(a) * rr, c.y + (h2(c.seat, i + 8) - 0.5) * 0.5 * (1 - ph), c.z + Math.sin(a) * rr];
      this.P.seg(p, p, 0.05 + 0.03 * h2(c.seat, i + 2), 0.8 * c.k + 0.2, c.seat * 13 + i, PK.glint, ph);
    }
  }

  reset(): void { /* drawn from the records alone */ }

  dispose(): void {
    this.P.dispose();
    for (const im of [this.jav, this.arrow]) { im.geometry.dispose(); (im.material as THREE.Material).dispose(); }
    for (const im of this.lit) im.geometry.dispose();
    (this.lit[0].material as THREE.Material).dispose();
  }
}
