/**
 * Fire carried on Arcane's beam (Arcane + Fire, round combo-3): a fire beam, not an Arcane beam with fire on it. Concept
 * docs/reference/spell-concepts/beams/beam-fire-1.jpg, ideas 1 and 3: a welding jet of flame with Arcane's pulses kept as
 * white-hot surges. Take 2 after the user's notes on the first draft ("both the initial launch and hit look very
 * uninspired. The flame ray looks too 2d and it's a bit too wide") put painted flame sprites round a flat band; the user:
 * "the small flames you added just look bad... beam still looks like a flat stretched texture. Maybe try shaderskills?"
 * Take 3: the jet is a ray-marched volume of burning gas (FireVolume), Fire's own material, with dark smoke rising off it.
 *
 * The model for the other carried elements (beam-steam.ts, beam-water.ts, beam-cold.ts, beam-lightning.ts): a BeamLookDef
 * with its colours (pal), its own line shader (LINE_HEAD + look()) and its parts.
 */
import * as THREE from 'three';
import { LINE_HEAD, PART_HEAD, type BeamFrame, type BeamLookDef, type BeamParts, type BeamPartsCtx } from './beam-core';
import { FIRE_TEX, SHEET_GLSL } from './fire-sheets';
import { HASH, NOISE } from './glsl';
import { ParticleBatch, premulMaterial, streamMotion } from './particles';
import { FX_U } from './stage';

// ---- the line -----------------------------------------------------------------------------------------------------

/** No line: the jet is the gas volume below (take 3). Takes 1 and 2 drew a flat flame band here. */
const LINE = /* glsl */ `${LINE_HEAD}
vec4 look(float along, float across, float len) { return vec4(0.0); }`;

// ---- Fire's parts (combo-3, the user on the first draft: "both the initial launch and hit look very uninspired. The
// flame ray looks too 2d and it's a bit too wide") --------------------------------------------------------------------

/** Dark smoke rising off the far half of the jet and off the hit, slow, swelling, the contrast the flames sit against. */
const FLAME_SMOKE = streamMotion(/* glsl */ `${PART_HEAD}
uniform float uFlameW;
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  float L = abs(A.w) - uLev.x;
  if (L < 0.8) return P0();
  float u0 = 0.45 + 0.6 * rnd(k, 61.0), d = uLev.x + min(u0, 1.0) * L;
  vec2 dir = vec2(cos(A.z), sin(A.z)), nn = vec2(-dir.y, dir.x);
  float sd = (rnd(k, 62.0) * 2.0 - 1.0) * 0.25 * uFlameW;
  Particle p = P0(); p.alive = true;
  p.pos = beamPt(A, d) + vec3(nn.x, 0.0, nn.y) * sd * (1.0 + 2.0 * age) + vec3(0.0, 0.25 + age * 1.6 + age * age * 0.6, 0.0);
  p.size = (0.3 + 0.25 * rnd(k, 63.0)) * (0.6 + 1.6 * age) * uFlameW;
  p.rot = rnd(k, 64.0) * 6.2832 + age * 0.6;
  p.col = vec4(age, 0.0, 0.0, smoothstep(0.0, 0.15, age) * (1.0 - smoothstep(0.55, 1.0, age)));
  p.data = vec4(rnd(k, 65.0), rnd(k, 66.0), 0.0, 0.0);
  return p;
}`);

/** The smoke: Fire's smoke flipbook, near black. */
const LOOK_FLAME_SMOKE = /* glsl */ `
uniform sampler2D uSheet;
${SHEET_GLSL}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  vec2 q = uv * 0.5 + 0.5; if (data.y > 0.5) q.x = 1.0 - q.x;
  float lum = flipbook(uSheet, q, 0.0, col.x, 4.0, 1.0).r, m = smoothstep(0.03, 0.7, lum);
  vec3 c = mix(vec3(0.01, 0.008, 0.008), vec3(0.05, 0.04, 0.035), smoothstep(0.4, 0.95, lum));
  float a = m * 0.38 * col.w;
  return vec4(c * a, a);
}`;

/** Fire's layers: births a second at n runes and life (s). */
const FLAME_RATE = {
  smoke: (n: number) => 12 + 3 * n, smokeLife: 1.5,
};

// ---- the volume (take 3) --------------------------------------------------------------------------------------------

/** March steps through the beam's box. */
const STEPS = 34;

/**
 * The jet as burning gas, ray-marched (take 3; the user on take 2: "the small flames you added just look bad. start point
 * of flame looks bad in steady state, beam still looks like a flat stretched texture"). The same gas and colour ramp as
 * Fire's ring, patch and burning bodies (fire-wave.ts), so Fire stays one material.
 *
 * A box lies along the beam from the staff to past the hit and up into the air; each pixel marches its ray through it
 * (stopping at the floor or a body, the world's depth) through a density field in the beam's own frame: u along it from
 * the staff, y up, z across.
 *
 * - **The column:** a narrow nozzle at the staff (a hand's width, white-yellow) flaring over the first half unit to the
 *   jet's body, widening a little toward the far end. Its centre rises slowly along it, since flame rises.
 * - **Licks:** 3D noise racing down it at the jet's speed and climbing as it goes, warped, eating the column's edge into
 *   tongues that tear off upward; thin parts only darken (smoke), dense parts glow.
 * - **Pulses:** hotter bands racing down it (Arcane's pulses, kept), so the jet throbs.
 * - **The hit:** the gas piles up against what stops it and spreads out across it, a flattened splash rising over the
 *   body, and burns hotter there.
 * - **The launch:** a fireball pops at the staff in the first fifth of a second and the column grows out of it.
 * - **Stopping:** the column is eaten from the staff outward, the far end and the splash burn out last.
 */
const VOL_VERT = /* glsl */ `
uniform vec3 uA, uDir, uSide, uLo, uHi;
out vec3 vWorld;
void main() {
  // the box in the beam's frame (u along, y up, z across), position -1..1 mapped onto uLo..uHi
  vec3 l = mix(uLo, uHi, position * 0.5 + 0.5);
  vec3 wp = uA + uDir * l.x + vec3(0.0, l.y, 0.0) + uSide * l.z;
  vWorld = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const VOL_FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE}
uniform vec3 uA, uDir, uSide, uLo, uHi;
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar;
uniform float uClock, uAge, uLen, uOn, uAfter, uHit, uW, uV, uSurgeSp, uFloorY;
in vec3 vWorld;
out vec4 fxColor;
// Fire's gas ramp (fire-wave.ts): 0 hottest .. 1 going out; saturated, so after the tone map the core stays yellow
vec3 gasRamp(float h) {
  h = clamp(h, 0.0, 1.0);
  vec3 c0 = vec3(3.2, 1.6, 0.08), c1 = vec3(2.5, 0.8, 0.03), c2 = vec3(1.6, 0.3, 0.012), c3 = vec3(0.7, 0.08, 0.01), c4 = vec3(0.12, 0.02, 0.01);
  if (h < 0.2) return mix(c0, c1, h / 0.2);
  if (h < 0.45) return mix(c1, c2, (h - 0.2) / 0.25);
  if (h < 0.7) return mix(c2, c3, (h - 0.45) / 0.25);
  return mix(c3, c4, (h - 0.7) / 0.3);
}
// the column's radius at u: the nozzle, flaring, a little wider toward the end
float radiusAt(float u) {
  float q = clamp(u / max(uLen, 0.5), 0.0, 1.0);
  return uW * (0.14 + 0.86 * smoothstep(0.0, 0.6, u)) * (0.95 + 0.4 * q);
}
// density (0..) and heat (0 hottest .. 1 cool) at a point of the beam's frame
vec2 gas(vec3 l) {
  float u = l.x, q = clamp(u / max(uLen, 0.5), 0.0, 1.0);
  // the centre rises a little along the jet; the gas lies over the floor, never under it
  float yc = 0.12 * q * q * uW * 4.0;
  vec2 c = vec2(l.y - yc, l.z);
  float R = radiusAt(u);
  // the column: on from the staff to the end, eaten from the staff outward once it stops
  float inLen = smoothstep(-0.12, 0.05, u) * smoothstep(uLen + 0.25, uLen - 0.05, u);
  float cut = uAfter * (uLen + 1.0) - 0.3;
  float col = (1.0 - length(c) / R) - 3.0 * (1.0 - inLen);
  col -= 1.6 * smoothstep(0.0, 0.5, cut - u) * step(1e-4, uAfter) + 1.6 * uAfter;
  col -= 1.2 * (1.0 - uOn) * step(uAfter, 1e-4);
  // the hit: gas piling up against what stops it, spread across it and rising over it
  float hu = u - uLen;
  vec3 hp = vec3(hu * 2.6, (l.y - 0.15) * 1.4, l.z * 1.1);
  // (no hit: far below zero, never 0, or the noise alone would fill the box)
  float splash = mix(-3.0, (1.0 - length(hp) / (0.42 + 0.12 * uW * 4.0)) * 1.25 - 1.8 * uAfter, uHit);
  // the launch: a fireball popping at the staff, gone in a fifth of a second
  float age = max(uAge, 0.0);
  float pop = 1.0 - length(vec3(u - 0.2, l.y, l.z)) / (0.15 + 2.2 * age);
  pop = min(pop, 0.8) * 1.2 - 2.2 * smoothstep(0.06, 0.22, age);
  float base = max(max(col, splash), pop);
  if (base < -0.7) return vec2(0.0, 1.0);
  // licks: noise racing down the jet and climbing, warped so its blobs tear into tongues
  vec3 np = vec3((u - uClock * uV) * 1.15, (l.y - uClock * 1.6) * 2.6, l.z * 2.6 + 0.0);
  vec3 wq = np * 0.55 + 2.3;
  np += (vec3(vnoise3(wq), vnoise3(wq + 4.7), vnoise3(wq + 9.1)) - 0.5) * 1.3;
  float n = fbm3(np * 1.4);
  // the nozzle stays whole (barely broken near the staff), the rest tears
  float tear = mix(0.6, 2.0, smoothstep(0.0, 1.2, u));
  float d = base + (n - 0.5) * tear;
  if (d <= 0.0) return vec2(0.0, 1.0);
  // pulses: hotter bands racing down it
  float f = fract((u - uClock * uV * 0.9) / uSurgeSp);
  float pulse = smoothstep(0.55, 0.85, f) * (1.0 - smoothstep(0.85, 1.0, f)) * smoothstep(0.3, 1.0, u) * inLen;
  // hot in the dense core, near the staff and at the hit; cooling outward, along and as it burns out
  float heat = 1.0 - clamp(d * 1.5, 0.0, 1.0) + 0.25 * q - 0.35 * pulse - 0.25 * smoothstep(0.6, 0.0, u) - 0.3 * max(splash, 0.0) + 0.45 * uAfter;
  return vec2(d, heat);
}
void main() {
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro);
  // into the beam's frame (it lies level, so only a turn about the vertical)
  vec3 lo = vec3(dot(ro - uA, uDir), ro.y - uA.y, dot(ro - uA, uSide)), ld = vec3(dot(rd, uDir), rd.y, dot(rd, uSide));
  vec3 inv = 1.0 / ld, t0 = (uLo - lo) * inv, t1 = (uHi - lo) * inv, tn = min(t0, t1);
  float tIn = max(max(max(tn.x, tn.y), tn.z), 0.0), tOut = length(vWorld - ro);
  vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  tOut = min(tOut, scene / max(dot(rd, fwd), 1e-3));
  if (tOut <= tIn) discard;
  float dt = (tOut - tIn) / ${STEPS}.0;
  float t = tIn + dt * rnd(dot(floor(gl_FragCoord.xy), vec2(1.0, 517.0)), 3.0 + fract(uClock * 7.0));
  vec3 colr = vec3(0.0); float acc = 0.0;
  for (int i = 0; i < ${STEPS}; i++) {
    vec3 l = lo + ld * t;
    if (l.y + uA.y > uFloorY) {
      vec2 g = gas(l);
      if (g.x > 0.0) {
        float a = 1.0 - exp(-g.x * 16.0 * dt);
        // the thinnest gas only darkens (smoke); denser gas glows
        vec3 em = gasRamp(g.y) * smoothstep(0.02, 0.22, g.x);
        colr += (1.0 - acc) * a * em;
        acc += (1.0 - acc) * a;
        if (acc > 0.98) break;
      }
    }
    t += dt;
  }
  if (acc < 0.004) discard;
  fxColor = vec4(colr, acc);
}`;

/** The jet's volume: one draw (a box's back faces, placed along the beam by uniforms). */
class FireVolume {
  readonly mesh: THREE.Mesh;
  readonly u = {
    ...FX_U,
    uA: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(1, 0, 0) }, uSide: { value: new THREE.Vector3(0, 0, 1) },
    uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() },
    uClock: { value: 0 }, uAge: { value: 0 }, uLen: { value: 0 }, uOn: { value: 0 }, uAfter: { value: 0 }, uHit: { value: 0 },
    uW: { value: 0.25 }, uV: { value: 12 }, uSurgeSp: { value: 2.4 }, uFloorY: { value: 0 },
  };
  constructor() {
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, vertexShader: VOL_VERT, fragmentShader: VOL_FRAG, side: THREE.BackSide }));
    m.depthTest = false;   // the march stops at the world's depth itself
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.name = 'arcane.fire.gas';
  }
  update(f: BeamFrame): void {
    const u = this.u, dx = f.b.x - f.a.x, dz = f.b.z - f.a.z, L = Math.hypot(dx, dz);
    if (L > 1e-4) u.uDir.value.set(dx / L, 0, dz / L);
    u.uSide.value.set(-u.uDir.value.z, 0, u.uDir.value.x);
    u.uA.value.copy(f.a);
    const w = 0.2 + 0.025 * f.n;
    u.uW.value = w; u.uLen.value = f.len; u.uClock.value = f.t; u.uAge.value = f.age; u.uOn.value = f.on; u.uAfter.value = Math.min(1, f.after * 2.5);   // fire burns out faster than Arcane's 1.6 s linger
    u.uHit.value = f.hit ? Math.min(1, f.hitOn * 1.5 + f.after) : 0; u.uV.value = 12 + 1.5 * f.n; u.uFloorY.value = f.groundY + 0.02;
    // the box: from behind the staff to past the end, from the floor to well over the beam, a body's width across
    const below = f.a.y - f.groundY;
    u.uLo.value.set(-0.6, -below, -1.1); u.uHi.value.set(f.len + 0.9, 2.2, 1.1);
    this.mesh.visible = f.len > 0.01 && (f.on > 0 || f.after < 1);
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

class FireParts implements BeamParts {
  readonly group = new THREE.Group();
  private gas = new FireVolume();
  private flameSmoke: ParticleBatch;
  private FW = { uFlameW: { value: 1 } };

  constructor(ctx: BeamPartsCtx) {
    this.flameSmoke = new ParticleBatch({ motion: FLAME_SMOKE, look: LOOK_FLAME_SMOKE, cap: Math.ceil(FLAME_RATE.smoke(5) * FLAME_RATE.smokeLife) + 2, order: 2, soft: 0.3, uniforms: { ...ctx.U, ...this.FW, uRate: { value: 1 }, uLife: { value: FLAME_RATE.smokeLife }, uSheet: { value: FIRE_TEX.smokeburn } } });
    this.flameSmoke.u.uSeed.value = ctx.seed + 1;
    this.group.add(this.flameSmoke.mesh, this.gas.mesh);
  }

  update(f: BeamFrame): void {
    this.FW.uFlameW.value = 0.8 + 0.1 * f.n;
    this.flameSmoke.u.uRate.value = FLAME_RATE.smoke(f.n);
    this.gas.update(f);
  }

  dispose(): void { this.flameSmoke.dispose(); this.gas.dispose(); }
}

export const FIRE_BEAM: BeamLookDef = {
  name: 'fire',
  built: true,
  // Fire's card: white-yellow through orange to deep red, near-black soot; embers rise and live longer
  pal: {
    spH: [4.4, 2.9, 0.9], spC: [1.5, 0.22, 0.04],
    fl: [[0.22, 0.04, 0.02], [2.2, 0.55, 0.08], [3.6, 2.0, 0.5], [5.0, 4.5, 2.8], [1.4, 0.35, 0.05]],
    floor: [1.2, 0.38, 0.06], star: 0, grav: -0.8, shedLife: 0.9, shedK: 1.6, light: [0xffc070, 0xff7a2a], launch: 0.5,
  },
  line: LINE,
  parts: (ctx) => new FireParts(ctx),
};
