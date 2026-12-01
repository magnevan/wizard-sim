/**
 * Steam carried on Arcane's beam (Arcane + Fire + Water: a scalding beam), round combo-3. Concept
 * docs/reference/spell-concepts/beams/beam-steam-1.jpg, idea 2 (the kettle beam) with idea 1's clear stretch at the staff:
 * nearly invisible right at the hands, like a kettle's spout, then a straight beam of dense warm-white steam rolling and
 * swelling as it goes, a peach heat in its core and Arcane's pulses kept as warm surges inside it. Steam's card
 * (docs/systems/spell-look.md): cream and pale peach lit, cool grey in its rolls, buoyant (it climbs; never frost mist,
 * never Water), a damp darkened floor, wisps lingering after release.
 *
 * The body is a volume, not a strip: a box round the beam whose pixels ray-march a density field (as fire-wave.ts's
 * ring does), lit from above so the rolls shade grey underneath. The line strip keeps only the spout's thin hot core.
 */
import * as THREE from 'three';
import { LINE_HEAD, PART_HEAD, type BeamFrame, type BeamLookDef, type BeamParts, type BeamPartsCtx } from './beam-core';
import { GroundStrip } from './beam-strip';
import { FIRE_TEX, SHEET_GLSL } from './fire-sheets';
import { HASH, NOISE } from './glsl';
import { ParticleBatch, premulMaterial, streamMotion } from './particles';
import { FX_U } from './stage';

// ---- the line: only the spout's hot core (the steam's body is the volume below) ------------------------------------

const LINE = /* glsl */ `${LINE_HEAD}
vec4 look(float along, float across, float len) {
  // the kettle's spout: a thin peach-white thread of heat leaving the staff, gone into the steam within a stride
  float sp = smoothstep(-0.06, 0.08, along) * exp(-max(along, 0.0) * 1.0) * step(along, len + 0.1);
  float w = 0.026 + 0.03 * max(along, 0.0);
  float core = exp(-(across * across) / (w * w)) * sp * uOnL;
  float glow = exp(-(across * across) / (0.01 + 0.015 * max(along, 0.0))) * sp * uOnL * 0.3;
  vec3 c = vec3(1.2, 0.95, 0.74) * core + vec3(1.0, 0.58, 0.38) * glow;
  return vec4(c, core * 0.45);
}`;

// ---- the volume ----------------------------------------------------------------------------------------------------

const VOL_STEPS = 26;

const VOL_COMMON = /* glsl */ `
uniform vec3 uA, uDir, uLo, uHi;
vec3 sideOf(vec3 d) { return vec3(-d.z, 0.0, d.x); }
`;

const VOL_VERT = /* glsl */ `
${VOL_COMMON}
out vec3 vWorld;
void main() {
  vec3 l = mix(uLo, uHi, position * 0.5 + 0.5);
  vec3 wp = uA + uDir * l.x + vec3(0.0, l.y, 0.0) + sideOf(uDir) * l.z;
  vWorld = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const VOL_FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE}
${VOL_COMMON}
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar;
uniform float uLen, uClock, uAge, uOn, uAfter, uHit, uN, uSurgeSp, uSurgeV, uSurgeL, uFloorY;
in vec3 vWorld;
out vec4 fxColor;
// this pixel's beam, worked out once
float gL, gAf, gPulseK;
// density at local point q (x along the beam from the staff, y up from its line, z to its side); heat 0..1 out
float dens(vec3 q, out float heat) {
  float x = q.x, L = max(gL, 0.01), t01 = clamp(x / max(L, 1.0), 0.0, 1.0);
  // released: the whole cloud keeps climbing and spreading, shredding into wisps
  float rise = gAf * (0.35 + 0.9 * gAf);
  // the kettle's clear stretch, then billowing; swelling as it goes, more with more runes
  float spout = smoothstep(0.5, 1.65, x);
  // uneven swells rolling out along it (two unrelated rates, so they never chain into a row of puffs)
  float swell = 1.0 + 0.16 * sin(x * 2.4 - uClock * 3.2) + 0.09 * sin(x * 4.1 - uClock * 4.6 + 1.3);
  float R = (0.055 + 0.26 * sqrt(clamp(x / 4.0, 0.0, 1.0)) + 0.015 * uN * t01) * swell * (1.0 + 0.8 * gAf);
  // buoyant: the line itself drifts up a little toward the far end, and the cloud reaches further up than down
  float yc = 0.22 * t01 * t01 + rise + 0.1 * t01 * sin(x * 1.7 - uClock * 2.4);
  float dy = q.y - yc, ry = dy > 0.0 ? dy / (1.0 + 1.1 * t01 + 0.7 * gAf) : dy * 1.2;
  float r = length(vec2(ry, q.z)) / R;
  // each shape is (1 - its distance) less a fall-off where its mask is off, so nothing outside a shape can fill
  // released: what was the beam stays as a cloud, thinning (uOn has fallen to 0 by then)
  float bm = spout * smoothstep(L + 0.3, L - 0.2, x) * max(uOn, step(1e-4, gAf) * (1.0 - gAf));
  float beam = (1.0 - r) - (1.0 - bm) * 1.6;
  // buoyant rolls peeling up off the beam's top: cells carried out with the flow, most holding a column that leans back
  // as it climbs and grows taller the further it has travelled, so the steam visibly lifts off the line as it goes
  float pu = (x - uClock * 1.7) / 0.85, ci = floor(pu), cf = fract(pu) - 0.5;
  float ph = fxH3(vec3(ci, 3.0, 11.0)), ph2 = fxH3(vec3(ci, 5.0, 17.0));
  float topY = dy - R * 0.55;
  float H = (0.35 + 0.6 * ph2) * smoothstep(0.15, 0.85, t01) * (1.0 + 0.6 * gAf);
  float yr = clamp(topY / max(H, 0.05), 0.0, 1.0);
  float pcx = (ph - 0.5) * 0.35 - 0.22 * yr;
  float rc = 0.15 + 0.15 * yr + 0.04 * ph2;
  float pd = length(vec2((cf - pcx) * 0.85, q.z * (1.0 + 0.6 * yr) + 0.1 * (ph2 - 0.5) * yr));
  float pmk = smoothstep(-0.15, 0.05, topY) * (1.0 - smoothstep(H * 0.65, H, topY)) * step(0.3, ph) * bm;
  beam = max(beam, (1.0 - pd / rc) - (1.0 - pmk) * 1.6);
  // the hit: the jet splits round the body (a shell round its middle, thickest on the side facing the caster and
  // wrapping round its flanks), then curls up off the shoulders, so where it strikes stays visible
  vec3 h = q - vec3(L + 0.32, -0.3 + rise, 0.0);
  float rr = length(h.xz), hy = max(h.y, 0.0);
  float shellR = 0.44 + 0.16 * hy, shellW = 0.11 + 0.06 * hy;
  // a gap where it strikes the middle of the body, the steam favouring the flanks
  float flanks = mix(0.15, 1.0, smoothstep(0.05, 0.28, abs(h.z)));
  float front = 1.0 - smoothstep(0.15, 0.85, h.x + 0.1 * hy);
  float pm = smoothstep(-0.5, -0.12, h.y) * (1.0 - smoothstep(0.9, 1.8, h.y)) * front * flanks * uHit;
  float plume = (1.0 - abs(rr - shellR) / shellW) * 0.9 - (1.0 - pm) * 1.6;
  // the launch: a ball of steam puffing out of the staff in the first moments (the kettle's lid lifting)
  float la = uAge, lp = sqrt(clamp(la / 0.4, 0.0, 1.0));
  vec3 lc = vec3(0.65 + 1.05 * lp, 0.02 + 0.25 * lp, 0.0);
  float lm = (1.0 - smoothstep(0.12, 0.45, la)) * step(0.0, la);
  float launch = (1.0 - length((q - lc) * vec3(0.65, 1.0, 1.15)) / (0.05 + 0.24 * lp)) - (1.0 - lm) * 1.6;
  float base = max(max(beam, plume), launch);
  if (base < -0.45) { heat = 0.0; return 0.0; }
  // the noise flows out along the beam and up, and rolls round the beam's line (a lobe turns over as it travels)
  float ang = uClock * 1.6 - x * 0.55, cs = cos(ang), sn = sin(ang);
  vec2 yz = vec2(cs * dy - sn * q.z, sn * dy + cs * q.z);
  vec3 p = vec3(x * 1.6 - uClock * 3.6, yz.x * 1.7 - uClock * 0.7, yz.y * 1.7) * 1.45;
  p.y -= (plume > beam ? uClock * 3.5 : 0.0) + gAf * 2.0;
  vec3 wq = p * 0.45 + 2.3;
  p += (vec3(vnoise3(wq), vnoise3(wq + 4.7), 0.5) - 0.5) * 1.4;
  float n = fbm3(p);
  // broad, slow folds under the billows, pockets for the light to find
  float folds = vnoise3(p * 0.72 + vec3(8.3, 2.1, 5.7));
  float d = base * 1.2 + (n - 0.5) * 2.8 + (folds - 0.5) * 0.75 - 0.08 - 0.35 * gAf;
  heat = clamp(exp(-max(x - 0.65, 0.0) * 1.1) * 0.95 + 0.3 * max(launch, 0.0), 0.0, 1.0) * clamp(1.0 - r, 0.0, 1.0);
  return max(d, 0.0);
}
void main() {
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro);
  gL = uLen; gAf = uAfter;
  // the ray in the beam's frame (x along, y up, z side), then the slab test against the box
  vec3 sd = sideOf(uDir), o = ro - uA;
  vec3 lro = vec3(dot(o, uDir), o.y, dot(o, sd)), lrd = vec3(dot(rd, uDir), rd.y, dot(rd, sd));
  vec3 inv = 1.0 / lrd, t0 = (uLo - lro) * inv, t1 = (uHi - lro) * inv;
  vec3 tn = min(t0, t1);
  float tIn = max(max(max(tn.x, tn.y), tn.z), 0.0), tOut = length(vWorld - ro);
  // stop at the floor or whatever stands in the way
  vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  tOut = min(tOut, scene / max(dot(rd, fwd), 1e-3));
  if (tOut <= tIn) discard;
  float dt = (tOut - tIn) / ${VOL_STEPS}.0;
  float t = tIn + dt * fxH3(vec3(gl_FragCoord.xy, 7.0));
  vec3 col = vec3(0.0); float acc = 0.0;
  vec3 cream = vec3(1.06, 0.98, 0.86), grey = vec3(0.4, 0.4, 0.43), peach = vec3(1.15, 0.7, 0.46);
  for (int i = 0; i < ${VOL_STEPS}; i++) {
    vec3 q = lro + lrd * t;
    float heat, hh;
    float d = dens(q, heat);
    if (d > 0.0) {
      float a = 1.0 - exp(-d * 14.0 * dt);
      // lit from above: how much steam sits just over this point (the rolls' undersides go grey)
      // the light comes from high and to one side, so each roll has a lit flank and a shadowed one
      // facing: the density's slope toward the light (a one-sample normal), so each lobe's lit flank turns cream and its
      // far side grey; over: how much steam shadows it from further along the light
      // the light in the world: high, a little left, and from beyond the beam (away from the camera), so the sides of
      // the rolls that face the camera fall into grey and their tops stay cream, whatever way the beam points
      vec3 lw = normalize(vec3(-0.35, 0.8, -0.55) * vec3(1.0, 1.0, sign(cameraPosition.z - uA.z + 1e-4)));
      vec3 ld = vec3(dot(lw, uDir), lw.y, dot(lw, sd));
      float dl = dens(q + ld * 0.13, hh), over = dens(q + ld * 0.3, hh);
      float facing = clamp((d - dl) * 13.0, -1.0, 1.0) * 0.5 + 0.5;
      float lit = clamp(0.16 + 0.92 * facing - 0.5 * over, 0.0, 1.0);
      vec3 c = mix(grey, cream, lit);
      // Arcane's pulses, kept as warm surges inside the steam's core
      float ph = (q.x - uClock * uSurgeV) / uSurgeSp, f = fract(ph), Lp = min(uSurgeL / uSurgeSp, 0.9);
      float px = clamp((f - (1.0 - Lp)) / Lp, 0.0, 1.0);
      float pulse = smoothstep(0.0, 0.6, px) * (1.0 - smoothstep(0.6, 1.0, px)) * step(1.0 - Lp, f) * uOn;
      c = mix(c, peach, clamp(heat * (0.7 + 0.6 * pulse) + 0.12 * pulse, 0.0, 0.75));
      col += (1.0 - acc) * a * c;
      acc += (1.0 - acc) * a;
      if (acc > 0.97) break;
    }
    t += dt;
  }
  if (acc < 0.004) discard;
  fxColor = vec4(col, acc);
}`;

// ---- the floor: damp, darkened stone under the steam, drying from its edge ------------------------------------------

const DAMP = /* glsl */ `
uniform float uClock, uOnD, uAfterD;
vec4 look(float along, float across, float len) {
  float t01 = clamp(along / max(len, 1.0), 0.0, 1.0);
  float w = (0.3 + 0.5 * t01) * (1.0 - 0.7 * uAfterD);
  float ends = smoothstep(0.3, 1.2, along) * smoothstep(len + 0.9, len - 0.1, along);
  float blot = vnoise3(vec3(along * 1.7, across * 2.4, 3.0)) * 0.6 + vnoise3(vec3(along * 4.1, across * 5.0, 9.0)) * 0.4;
  float k = exp(-(across * across) / (w * w)) * ends;
  float pool = exp(-((along - len) * (along - len) + across * across) / 0.6);
  float wet = smoothstep(0.25, 0.6, (k + pool * 0.8) * (0.6 + 0.8 * blot)) * uOnD * (1.0 - uAfterD);
  float a = wet * 0.3;
  return vec4(vec3(0.02, 0.015, 0.01) * a, a);
}`;

// ---- particles ---------------------------------------------------------------------------------------------------

/**
 * The scald at the hit: puffs bursting off the body all round it (spreading over it, never a stamp), thrown out a little
 * and back toward the caster, then climbing faster the longer they live and swelling, as steam does.
 */
const SCALD = streamMotion(/* glsl */ `${PART_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  if (A.w <= 0.0 || ts < 0.06) return P0();
  float th = A.z + 3.14159265 + (rnd(k, 21.0) * 2.0 - 1.0) * 3.14159265;
  float t = age * uLife, out1 = (0.25 + 0.5 * rnd(k, 22.0)) * (1.0 - exp(-t * 4.0));
  Particle p = P0(); p.alive = true;
  p.pos = beamPt(A, A.w - 0.05) + vec3(cos(th), 0.0, sin(th)) * (0.36 + out1) + vec3(0.0, (rnd(k, 23.0) - 0.5) * 1.0 + 0.3 * t + 1.1 * t * t, 0.0);
  p.pos.y = max(p.pos.y, uLev.z + 0.2);
  p.size = (0.12 + 0.07 * rnd(k, 24.0)) * (0.6 + 1.4 * (1.0 - pow(1.0 - age, 1.6)));
  p.rot = rnd(k, 25.0) * 6.2832 + age * (rnd(k, 26.0) > 0.5 ? 0.9 : -0.9);
  p.col = vec4(age, 0.0, 0.0, 1.0);
  p.data = vec4(rnd(k, 27.0), rnd(k, 28.0), 0.0, 0.0);
  return p;
}`);

/**
 * Wisps: thin curls breaking off the top of the beam's far half and rising; born while it runs, they keep climbing and
 * drifting for a couple of seconds after the release (the card's residue).
 */
const WISP = streamMotion(/* glsl */ `${PART_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  float L = abs(A.w) - uLev.x;
  if (L < 1.0) return P0();
  float t = age * uLife, u0 = 0.3 + 0.7 * rnd(k, 31.0), ph = rnd(k, 32.0) * 6.2832;
  vec2 dir = vec2(cos(A.z), sin(A.z)), nn = vec2(-dir.y, dir.x);
  float sd = (rnd(k, 33.0) * 2.0 - 1.0) * 0.3 + sin(t * 1.6 + ph) * 0.2 * t;
  Particle p = P0(); p.alive = true;
  p.pos = beamPt(A, uLev.x + u0 * L) + vec3(nn.x, 0.0, nn.y) * sd + vec3(0.0, 0.3 + 0.55 * t + 0.08 * t * t, 0.0);
  p.size = 0.22 + 0.45 * age + 0.15 * rnd(k, 34.0);
  p.rot = ph + t * (rnd(k, 35.0) > 0.5 ? 0.6 : -0.6);
  p.col = vec4(age, 0.0, 0.0, smoothstep(0.0, 0.2, age) * (1.0 - smoothstep(0.45, 1.0, age)));
  p.data = vec4(rnd(k, 36.0), rnd(k, 37.0), 0.0, 0.0);
  return p;
}`);

/** A puff of the scald: the smoke sheet's painted puff, warm white lit, grey in its rolls. */
const LOOK_PUFF = /* glsl */ `
uniform sampler2D uSheet;
${SHEET_GLSL}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float age = col.x;
  vec2 q = uv * 0.5 + 0.5; if (data.y > 0.5) q.x = 1.0 - q.x;
  float lum = flipbook(uSheet, q, 0.0, age, 4.0, 1.0).r, m = smoothstep(0.03, 0.6, lum);
  vec3 c = mix(vec3(0.38, 0.4, 0.46), vec3(1.18, 1.1, 0.99), smoothstep(0.3, 0.9, lum + 0.15 * (1.0 - age)));
  c *= mix(vec3(1.0), vec3(1.15, 0.9, 0.75), 1.0 - smoothstep(0.0, 0.35, age));
  float cover = m * smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.45, 1.0, age)) * 0.55 * col.w;
  return vec4(c * cover, cover);
}`;

/** A wisp: the same puff, faint and warm white. */
const LOOK_WISP = /* glsl */ `
uniform sampler2D uSheet;
${SHEET_GLSL}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  vec2 q = uv * 0.5 + 0.5; if (data.y > 0.5) q.x = 1.0 - q.x;
  float lum = flipbook(uSheet, q, 0.0, 0.3 + 0.6 * col.x, 4.0, 1.0).r, m = smoothstep(0.05, 0.6, lum);
  vec3 c = mix(vec3(0.5, 0.52, 0.58), vec3(1.2, 1.14, 1.06), smoothstep(0.3, 0.8, lum));
  float a = m * 0.6 * col.w;
  return vec4(c * a, a);
}`;

/** Births a second at n runes, and life (s). */
const STEAM_RATE = {
  scald: (n: number) => 6 + n, scaldLife: 1.3,
  wisp: (n: number) => 5 + 1.5 * n, wispLife: 2.4,
};

class SteamParts implements BeamParts {
  readonly group = new THREE.Group();
  private vol: THREE.Mesh;
  private volMat: THREE.ShaderMaterial;
  private V: Record<string, THREE.IUniform>;
  private damp: GroundStrip;
  private D = { uOnD: { value: 0 }, uAfterD: { value: 0 } };
  private scald: ParticleBatch;
  private wisps: ParticleBatch;
  private sheet = { value: null as THREE.Texture | null };

  constructor(ctx: BeamPartsCtx) {
    const L = ctx.L as Record<string, THREE.IUniform>;
    this.V = {
      ...FX_U, uSeed: { value: ctx.seed },
      uA: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(1, 0, 0) }, uLo: { value: new THREE.Vector3(-1, -1, -1) }, uHi: { value: new THREE.Vector3(1, 1, 1) },
      uLen: { value: 1 }, uClock: L.uClock, uAge: { value: 0 }, uOn: { value: 0 }, uAfter: { value: 0 }, uHit: { value: 0 }, uN: { value: 1 },
      uSurgeSp: L.uSurgeSp, uSurgeV: L.uSurgeV, uSurgeL: L.uSurgeL, uFloorY: { value: -1.35 },
    };
    this.volMat = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.V, vertexShader: VOL_VERT, fragmentShader: VOL_FRAG, side: THREE.BackSide }));
    this.volMat.depthTest = false;   // the march stops at the world's depth itself
    this.vol = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), this.volMat);
    this.vol.frustumCulled = false;
    this.vol.renderOrder = 4;
    this.vol.name = 'arcane.steam.vol';
    this.damp = new GroundStrip({ look: DAMP, uniforms: { ...this.D, uClock: L.uClock } }, ctx.heightAt);
    this.damp.mesh.renderOrder = -2;
    this.damp.mesh.name = 'arcane.steam.damp';
    const batch = (motion: string, look: string, rate: number, life: number, order: number, sd: number, name: string) => {
      const b = new ParticleBatch({ motion, look, cap: Math.ceil(rate * life) + 2, order, soft: 0.3, uniforms: { ...ctx.U, uRate: { value: 1 }, uLife: { value: life }, uSheet: this.sheet } });
      b.u.uSeed.value = ctx.seed + sd;
      b.mesh.name = name;
      return b;
    };
    this.wisps = batch(WISP, LOOK_WISP, STEAM_RATE.wisp(5), STEAM_RATE.wispLife, 2, 1, 'arcane.steam.wisps');
    this.scald = batch(SCALD, LOOK_PUFF, STEAM_RATE.scald(5), STEAM_RATE.scaldLife, 5, 2, 'arcane.steam.scald');
    this.group.add(this.damp.mesh, this.wisps.mesh, this.vol, this.scald.mesh);
  }

  update(f: BeamFrame): void {
    const n = f.n, V = this.V;
    this.sheet.value = FIRE_TEX.smokeburn;
    const dir = (V.uDir.value as THREE.Vector3).subVectors(f.b, f.a);
    if (dir.lengthSq() > 1e-8) dir.y = 0;
    if (dir.lengthSq() > 1e-8) dir.normalize(); else dir.set(1, 0, 0);
    (V.uA.value as THREE.Vector3).copy(f.a);
    const floorY = f.groundY - f.a.y;
    (V.uLo.value as THREE.Vector3).set(-0.6, Math.max(floorY, -0.9), -1.15);
    (V.uHi.value as THREE.Vector3).set(f.len + 1.0, 1.4 + 1.6 * f.after, 1.15);
    V.uLen.value = f.len; V.uAge.value = f.age; V.uOn.value = f.on; V.uAfter.value = f.after; V.uHit.value = f.hit ? Math.max(f.hitOn, f.after > 0 ? 1 - f.after : 0) : 0; V.uN.value = n; V.uFloorY.value = floorY;
    this.vol.visible = f.len > 0.01 && f.after < 1;
    // the damp floor
    this.D.uOnD.value = Math.min(1, f.age / 0.4); this.D.uAfterD.value = f.after;
    this.damp.mesh.visible = f.len > 0.01;
    this.damp.set(f.a.x, f.a.z, f.b.x, f.b.z, 1.2, 1.0);
    this.scald.u.uRate.value = f.hit ? STEAM_RATE.scald(n) : 1e-3;
    this.wisps.u.uRate.value = STEAM_RATE.wisp(n);
  }

  dispose(): void { this.volMat.dispose(); this.vol.geometry.dispose(); this.damp.dispose(); this.scald.dispose(); this.wisps.dispose(); }
}

export const STEAM_BEAM: BeamLookDef = {
  name: 'steam',
  built: true,
  // Steam's card: warm white and pale peach, cool grey in the rolls, never blue; scalding droplets falling off it
  pal: {
    spH: [1.35, 1.25, 1.1], spC: [0.5, 0.5, 0.55],
    fl: [[0.32, 0.26, 0.24], [1.25, 0.8, 0.58], [1.45, 1.25, 1.05], [1.8, 1.7, 1.5], [0.5, 0.34, 0.26]],
    floor: [0.05, 0.035, 0.025], star: 0, grav: 4.0, shedLife: 0.45, shedK: 0.5, light: [0xffc8a0, 0xffd8b8], launch: 0.4,
  },
  line: LINE,
  parts: (ctx) => new SteamParts(ctx),
};
