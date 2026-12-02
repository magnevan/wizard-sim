/**
 * Steam carried on Arcane's beam (Arcane + Fire + Water: a scalding beam), round combo-5. Concept
 * docs/reference/spell-concepts/beams/beam-steam-1.jpg. The user: "the key is that it should be a pretty concentrated jet
 * of steam, where the arcane power is keeping it shaped until it lands"; on combo-4: "it looks too slow, a cloud drifting
 * insted of a scalding spray"; "Steam looks kinda cool, but not like a beam, it's moving 10x too slow." Steam's card
 * (docs/systems/spell-look.md): cream and pale peach lit, cool grey in its rolls, buoyant, never blue, never Water.
 *
 * The body is a ray-marched volume in a box along the beam (as beam-fire.ts's is), lit from beyond the beam so the
 * rolls shade grey on the sides that face the camera. Its features race out at beam speed (uV, near the Fire beam's),
 * its front travels out like Fire's, and it forks round the body it hits. Phase 1 of combo-5 built three structures
 * (record: docs/reference/spell-critiques/2026-12-01-codex-beam-steam-2.md); the knob `3d.beam.steam.mode` keeps the
 * pick, 2 (a hot core jet with billows shearing off it), and the runner-up, 1 (a pressurised volume: combo-4's billows,
 * narrowed, streaked and sped up). The third, Arcane's containment (a channel pinched by travelling rings), was dropped.
 */
import * as THREE from 'three';
import { LINE_HEAD, PART_HEAD, type BeamFrame, type BeamLookDef, type BeamParts, type BeamPartsCtx } from './beam-core';
import { GroundStrip } from './beam-strip';
import { FIRE_TEX, SHEET_GLSL } from './fire-sheets';
import { HASH, NOISE } from './glsl';
import { knobUniforms } from './knobs3d';
import { ParticleBatch, premulMaterial, streamMotion } from './particles';
import { FX_U } from './stage';

/** The structure: 2 core and shearing billows (combo-5's pick), 1 the pressurised volume (its runner-up, kept to compare). */
const K = knobUniforms('3d.beam.steam', {
  uKMode: [2, { min: 1, max: 2, step: 1, help: 'structure: 2 core and shearing billows (the pick), 1 pressurised volume (the runner-up)' }],
});

// ---- the line: nothing (the jet is the volume below) ----------------------------------------------------------------

const LINE = /* glsl */ `${LINE_HEAD}
vec4 look(float along, float across, float len) { return vec4(0.0); }`;

// ---- the volume ----------------------------------------------------------------------------------------------------

const VOL_STEPS = 30;
/** How fast the steam's front travels out (u/s), as the Fire beam's: it lands about a fifth of a second in. */
const FRONT_V = 26;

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
${K.glsl}
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar;
uniform float uLen, uClock, uAge, uOn, uAfter, uHit, uN, uW, uV, uFront, uIgn, uFloorY;
in vec3 vWorld;
out vec4 fxColor;
float gL, gAf;
// on from the staff to the travelling front; eaten from the staff outward once released
float alongMask(float x) {
  float m = smoothstep(-0.05, 0.12, x) * smoothstep(uFront + 0.3, uFront - 0.05, x);
  float cut = gAf * (gL + 1.2) - 0.2;
  return m * (1.0 - smoothstep(0.0, 0.5, cut - x) * step(1e-4, gAf)) * max(uOn, step(1e-4, gAf));
}
// the hit, shared by every structure: the jet strikes, fans sideways against the body, splits round it in a shell and
// climbs off its shoulders; as it lands, a puff bursts over it (the kettle boiling over)
float hitField(vec3 q) {
  // (combo-5 round 2: two lobes deflecting to either side with a gap on the axis, in place of a fan, a shell and a
  // burst that gathered into one rounded puff over the torso)
  vec3 h = q - vec3(gL, 0.0, 0.0);
  // leaning back a little as they climb, so the impact stays in front of the body
  float x = h.x + 0.12 + 0.12 * max(h.y, 0.0);
  vec3 lobe = vec3(x / 0.32, (h.y - 0.12) / 0.38, (abs(h.z) - 0.30) / 0.16);
  float split = (1.0 - length(lobe)) * 1.15;
  // the front arriving strengthens the same split for a moment
  float arrival = uIgn < 0.0 ? 0.0 : 1.0 - smoothstep(0.06, 0.25, uIgn);
  split += 0.28 * arrival;
  return mix(-3.0, split - 1.8 * gAf, uHit);
}
// the noise on the hit: billowing outward and up off the body, fast
float hitNoise(vec3 q) {
  vec3 h = q - vec3(gL, 0.0, 0.0);
  vec3 p = vec3(h.x * 2.4 - uClock * 2.0, h.y * 2.4 - uClock * 4.5, h.z * 2.4 + sign(h.z) * uClock * 1.5);
  vec3 wq = p * 0.45 + 2.3;
  p += (vec3(vnoise3(wq), vnoise3(wq + 4.7), 0.5) - 0.5) * 1.3;
  return fbm3(p);
}
// ---- 1: the pressurised volume (combo-4's billows, narrowed, streaked along the travel, racing at beam speed)
float dens1(vec3 q, out float heat, out float em) {
  float x = q.x, t01 = clamp(x / max(gL, 1.0), 0.0, 1.0);
  float fl = x - uClock * uV;
  float swell = 1.0 + 0.14 * sin(fl * 2.3) + 0.08 * sin(fl * 3.7 + 1.3);
  float R = uW * (0.5 + 0.5 * smoothstep(0.0, 1.5, x)) * (1.0 + 0.3 * t01) * swell * (1.0 + 0.4 * gAf);
  float yc = 0.08 * t01 + 0.25 * gAf;
  float dy = q.y - yc, ry = dy > 0.0 ? dy / (1.0 + 0.35 * t01) : dy * 1.15;
  float r = length(vec2(ry, q.z)) / R;
  float bm = smoothstep(0.1, 0.7, x) * alongMask(x);
  float beam = (1.0 - r) - (1.0 - bm) * 1.6;
  float hit = hitField(q);
  float base = max(beam, hit);
  em = 0.0;
  if (base < -0.45) { heat = 0.0; return 0.0; }
  float ang = uClock * 5.0 - x * 0.9, cs = cos(ang), sn = sin(ang);
  vec2 yz = vec2(cs * dy - sn * q.z, sn * dy + cs * q.z);
  vec3 p = vec3(fl * 0.8, yz.x * 2.6, yz.y * 2.6);
  vec3 wq = p * 0.45 + 2.3;
  p += (vec3(vnoise3(wq), vnoise3(wq + 4.7), 0.5) - 0.5) * 1.2;
  float n = mix(fbm3(p), hitNoise(q), smoothstep(-0.1, 0.1, hit - beam));
  float d = base * 1.25 + (n - 0.5) * 2.4 - 0.05 - 0.35 * gAf;
  heat = exp(-max(x - 0.3, 0.0) * 1.6) * clamp(1.0 - r, 0.0, 1.0);
  return max(d, 0.0);
}
// ---- 2: a hot core jet with billows shearing off it, rolling out behind at most of its speed
// the fork at the hit (mode 2; the advisor, combo-5): gL is the near edge of the body's collision circle, so the torso's
// centre is about 0.47 beyond it. The jet splits at a nose in front of it, runs round both flanks (z folded) past the
// shoulders, then curls up and a little inward. Each segment gives a signed envelope and the distance along the branch.
bool behindSurface = false;
vec2 steamSegment(vec3 p, vec3 a, vec3 b, vec2 radii, float start) {
  vec3 ab = b - a;
  float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0);
  float radius = mix(radii.x, radii.y, t);
  return vec2(1.0 - length(p - (a + t * ab)) / radius, start + t * length(ab));
}
vec2 steamFork(vec3 q) {
  vec3 p = vec3(q.x - gL, q.y, abs(q.z));
  if (uHit <= 0.0 || p.x < -0.4 || p.x > 0.9) return vec2(-3.0, 0.0);
  // (finishing round 4, the critic) a bigger, earlier split and a longer rising curl, so the fork reads at the game camera
  vec3 nose = vec3(-0.12, 0.04, 0.0), cheek = vec3(0.02, 0.08, 0.38), shoulder = vec3(0.38, 0.26, 0.56), tip = vec3(0.56, 0.94, 0.46);
  float s1 = length(cheek - nose), s2 = s1 + length(shoulder - cheek);
  vec2 lane = steamSegment(p, nose, cheek, vec2(0.22, 0.21), 0.0);
  vec2 flank = steamSegment(p, cheek, shoulder, vec2(0.21, 0.21), s1);
  vec2 curl = steamSegment(p, shoulder, tip, vec2(0.21, 0.13), s2);
  if (flank.x > lane.x) lane = flank;
  if (curl.x > lane.x) lane = curl;
  // on first contact the fork fills from the nose out to the shoulders
  float front = 8.0 * max(uIgn, 0.0);
  lane.x -= 2.5 * smoothstep(front, front + 0.16, lane.y);
  lane.x = mix(-3.0, 1.35 * lane.x + 0.18 - 2.2 * gAf, uHit);
  return lane;
}
float dens2(vec3 q, out float heat, out float em) {
  float x = q.x, t01 = clamp(x / max(gL, 1.0), 0.0, 1.0);
  float yc = 0.06 * t01 + 0.25 * gAf;
  float dy = q.y - yc;
  float am = alongMask(x);
  // while the front travels out its tip tapers to a point, so the launch reads as a jet thrown, not a blunt puff
  float launching = 1.0 - step(gL - 0.01, uFront);
  float tip = mix(1.0, mix(0.55, 1.0, smoothstep(0.0, 0.45, uFront - x)), launching);
  // the core: a narrow pressurised thread
  float Rk = uW * 0.46 * (1.0 + 0.5 * gAf) * tip;
  float rk = length(vec2(dy, q.z)) / Rk;
  float core = (1.0 - rk) * 1.2 - (1.0 - smoothstep(0.0, 0.3, x) * am) * 1.8;
  // the throat: a compact knot of hot steam where it leaves the staff, kicked wider as the beam starts (the advisor,
  // combo-5: its peach surface and a density floor below, so a trough in the racing noise never erases the source)
  float kick = 1.0 - smoothstep(0.04, 0.16, uAge);
  float mouthR = uW * (0.72 + 0.16 * kick);
  float throatR = length(vec3((x - 0.38) / 0.32, dy / mouthR, q.z / mouthR));
  core = max(core, 1.45 * (1.0 - throatR) - 1.8 * (1.0 - am));
  // the billows: two rows of cells carried out at 0.7 of the core's speed, each swelling and lifting off the core the
  // further it has gone, to one side or the other, as if sheared off it
  // (spaced wider than twice a 30 fps frame's travel, so the rows never strobe backward)
  float vb = uV * 0.7, sp = 1.15, pf = -3.0;
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    float u = (x - uClock * vb) / sp + fk * 0.5, ci = floor(u), cf = (fract(u) - 0.5) * sp;
    float ph = fxH3(vec3(ci, 3.0 + fk, 11.0)), ph2 = fxH3(vec3(ci, 5.0 + fk, 17.0));
    float cx = x - cf, a01 = smoothstep(0.2, 2.6, cx);
    float rb = uW * (0.3 + 0.62 * a01) * (0.8 + 0.4 * ph) * tip;
    float sd = ph2 > 0.5 ? 1.0 : -1.0;
    // stretched along the beam and kept close to the core, so the two rows overlap into one rolling jet rather than
    // separate balls riding on a thread (combo-5 round 1)
    vec3 c = vec3(-0.12 * a01 * sp, rb * (0.12 + 0.48 * a01), sd * rb * (0.08 + 0.38 * a01) * (fk > 0.5 ? 1.0 : 0.5));
    vec3 dl = vec3(cf, dy, q.z) - c;
    float dd = length(vec3(dl.x / 1.65, dl.y, dl.z)) / rb;
    float on = smoothstep(0.08, 0.4, cx) * am;
    pf = max(pf, (1.0 - dd) - (1.0 - on) * 1.6);
  }
  // the hit (the advisor, combo-5): the jet is spent into a fork round the body instead of running into it; past the
  // world's depth (the march looks a little behind the body there) only the fork is drawn
  float feed = 1.0 - uHit * smoothstep(gL - 0.08, gL + 0.12, x);
  if (behindSurface) feed = 0.0;
  core -= 4.0 * (1.0 - feed);
  pf -= 4.0 * (1.0 - feed);
  vec2 fork = steamFork(q);
  float hit = fork.x;
  float base = max(max(core, pf), hit);
  em = 0.0;
  if (base < -0.45) { heat = 0.0; return 0.0; }
  float n;
  if (hit > max(core, pf)) {
    // a crest travels along the cheek, round the flank, then up the curl
    float flow = fork.y - uClock * (0.32 * uV);
    vec3 p = vec3(flow * 3.2, q.y * 3.0, q.z * 3.0);
    n = 0.5 + 0.65 * (fbm3(p) - 0.5);
  }
  else if (core > pf) {
    // the core's noise: long streaks racing out faster than the billows
    vec3 p = vec3((x - uClock * uV * 1.3) * 0.55, dy * 4.0, q.z * 4.0);
    n = fbm3(p + (vnoise3(p * 0.5 + 2.3) - 0.5) * 0.8);
  } else {
    // the billows' noise rides with them, rolling over and climbing
    float ang = uClock * 3.0 - x * 1.2, cs = cos(ang), sn = sin(ang);
    vec2 yz = vec2(cs * dy - sn * q.z, sn * dy + cs * q.z);
    vec3 p = vec3((x - uClock * vb) * 2.4, yz.x * 2.4 - uClock * 1.6, yz.y * 2.4);
    vec3 wq = p * 0.45 + 2.3;
    p += (vec3(vnoise3(wq), vnoise3(wq + 4.7), 0.5) - 0.5) * 1.3;
    n = fbm3(p);
  }
  float d = base * 1.25 + (n - 0.5) * 2.3 - 0.05 - 0.35 * gAf;
  // pressure surges: a broad denser band racing from the staff into the hit (Arcane's pulses, worn as steam), one the
  // eye can follow from frame to frame
  float phase = fract((x - uClock * uV * 0.9) / 1.8);
  float pulse = smoothstep(0.25, 0.55, phase) * (1.0 - smoothstep(0.7, 0.95, phase));
  float shaft = smoothstep(0.02, 0.18, x) * (1.0 - smoothstep(gL - 0.35, gL, x)) * am * feed;
  d += 0.38 * pulse * shaft * (1.0 - smoothstep(0.7, 1.5, rk));
  heat = (1.0 - smoothstep(0.35, 1.25, rk)) * (1.0 - smoothstep(0.2, 0.9, x));
  float throat = (1.0 - smoothstep(0.72, 1.12, throatR)) * am * feed * (1.0 - smoothstep(0.0, 0.1, gAf));
  d = max(d, 1.35 * throat);
  heat = max(heat, throat);
  return max(d, 0.0);
}
float dens(vec3 q, out float heat, out float em) {
  if (uKMode < 1.5) return dens1(q, heat, em);
  return dens2(q, heat, em);
}
void main() {
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro);
  gL = uLen; gAf = uAfter;
  vec3 sd = sideOf(uDir), o = ro - uA;
  vec3 lro = vec3(dot(o, uDir), o.y, dot(o, sd)), lrd = vec3(dot(rd, uDir), rd.y, dot(rd, sd));
  vec3 inv = 1.0 / lrd, t0 = (uLo - lro) * inv, t1 = (uHi - lro) * inv;
  vec3 tn = min(t0, t1);
  float tIn = max(max(max(tn.x, tn.y), tn.z), 0.0), tOut = length(vWorld - ro);
  vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  // stop at the world's depth; by the hit (mode 2) look a little past the body, so the fork wraps round it, and keep the
  // steam over the body see-through (as beam-fire.ts does)
  float sceneT = scene / max(dot(rd, fwd), 1e-3);
  vec3 surface = lro + lrd * sceneT;
  float bodyPx = 0.0;
  if (uKMode >= 1.5) {
    float torsoDist = length(surface.xz - vec2(gL + 0.46, 0.0));
    bodyPx = uHit * (1.0 - smoothstep(0.48, 0.8, torsoDist)) * smoothstep(0.08, 0.28, surface.y - uFloorY);
  }
  tOut = min(tOut, sceneT + 0.58 * bodyPx);
  if (tOut <= tIn) discard;
  float dt = (tOut - tIn) / ${VOL_STEPS}.0;
  float t = tIn + dt * fxH3(vec3(gl_FragCoord.xy, 7.0 + floor(fract(uClock * 7.0) * 8.0)));
  vec3 col = vec3(0.0); float acc = 0.0;
  vec3 cream = vec3(1.06, 0.98, 0.86), grey = vec3(0.42, 0.41, 0.40), peach = vec3(1.2, 0.74, 0.5);
  // the light: high, a little left, and from beyond the beam (away from the camera), so the sides of the rolls facing
  // the camera fall into grey and their tops stay cream
  vec3 lw = normalize(vec3(-0.35, 0.8, -0.55) * vec3(1.0, 1.0, sign(cameraPosition.z - uA.z + 1e-4)));
  vec3 ld = vec3(dot(lw, uDir), lw.y, dot(lw, sd));
  for (int i = 0; i < ${VOL_STEPS}; i++) {
    vec3 q = lro + lrd * t;
    float heat, hh, em, ee;
    behindSurface = t > sceneT;
    float d = dens(q, heat, em);
    if (d > 0.0) {
      float a = 1.0 - exp(-d * 14.0 * dt);
      float dl = dens(q + ld * 0.11, hh, ee), over = dens(q + ld * 0.26, hh, ee);
      float facing = clamp((d - dl) * 13.0, -1.0, 1.0) * 0.5 + 0.5;
      float lit = clamp(0.16 + 0.92 * facing - 0.5 * over, 0.0, 1.0);
      vec3 c = mix(grey, cream, lit);
      c = mix(c, peach, clamp(heat * 1.15, 0.0, 0.85));
      col += (1.0 - acc) * a * c;
      acc += (1.0 - acc) * a;
      if (acc > 0.97) break;
    }
    t += dt;
  }
  float cap = mix(1.0, 0.38, bodyPx);
  if (acc > cap) { col *= cap / acc; acc = cap; }
  if (acc < 0.004) discard;
  fxColor = vec4(col, acc);
}`;

// ---- the floor: damp, darkened stone under the steam, drying from its edge ------------------------------------------

const DAMP = /* glsl */ `
uniform float uClock, uOnD, uAfterD;
vec4 look(float along, float across, float len) {
  float t01 = clamp(along / max(len, 1.0), 0.0, 1.0);
  float w = (0.25 + 0.3 * t01) * (1.0 - 0.35 * uAfterD);
  float ends = smoothstep(0.3, 1.2, along) * smoothstep(len + 0.9, len - 0.1, along);
  float blot = vnoise3(vec3(along * 1.7, across * 2.4, 3.0)) * 0.6 + vnoise3(vec3(along * 4.1, across * 5.0, 9.0)) * 0.4;
  float k = exp(-(across * across) / (w * w)) * ends;
  float pool = exp(-((along - len) * (along - len) + across * across) / 0.5);
  float wet = smoothstep(0.25, 0.6, (k + pool * 0.8) * (0.6 + 0.8 * blot)) * uOnD * (1.0 - smoothstep(0.5, 1.0, uAfterD));
  float a = wet * 0.45;
  return vec4(vec3(0.02, 0.015, 0.01) * a, a);
}`;

// ---- particles ---------------------------------------------------------------------------------------------------

/**
 * The scald at the hit: puffs thrown off the body all round it, fast at first (the jet's pressure), then climbing and
 * swelling as steam does; kept within about twice the beam's width.
 */
const SCALD = streamMotion(/* glsl */ `${PART_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  // (born only once the front has landed: it travels out at 26 u/s)
  if (A.w <= 0.0 || ts < max(0.0, A.w - uLev.x) / 26.0) return P0();
  // deflected to one side or the other of the body, then curling up off it
  float side = rnd(k, 21.0) < 0.5 ? -1.0 : 1.0;
  float t = age * uLife;
  vec2 dir = vec2(cos(A.z), sin(A.z)), nn = vec2(-dir.y, dir.x) * side;
  float outward = 0.28 + 0.14 * (1.0 - exp(-t * 9.0)), curl = 0.06 * sin(t * 7.0 + rnd(k, 22.0) * 2.0) * t;
  Particle p = P0(); p.alive = true;
  p.pos = beamPt(A, A.w - 0.12) + vec3(nn.x, 0.0, nn.y) * (outward + curl) + vec3(0.0, 0.08 + 0.65 * t, 0.0);
  p.pos.y = max(p.pos.y, uLev.z + 0.2);
  p.size = (0.1 + 0.06 * rnd(k, 24.0)) * (0.6 + 1.2 * (1.0 - pow(1.0 - age, 1.6)));
  p.rot = rnd(k, 25.0) * 6.2832 + age * (rnd(k, 26.0) > 0.5 ? 1.4 : -1.4);
  p.col = vec4(age, 0.0, 0.0, 1.0);
  p.data = vec4(rnd(k, 27.0), rnd(k, 28.0), 0.0, 0.0);
  return p;
}`);

/**
 * Wisps: thin curls lifting off the beam's far half and rising; born while it runs, they keep climbing for a moment
 * after the release (the card's residue), kept near the beam's line so nothing left behind is wider than it.
 */
const WISP = streamMotion(/* glsl */ `${PART_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  float L = abs(A.w) - uLev.x;
  if (L < 1.0) return P0();
  float t = age * uLife, u0 = 0.35 + 0.65 * rnd(k, 31.0), ph = rnd(k, 32.0) * 6.2832;
  vec2 dir = vec2(cos(A.z), sin(A.z)), nn = vec2(-dir.y, dir.x);
  float sd = (rnd(k, 33.0) * 2.0 - 1.0) * 0.12 + sin(t * 2.0 + ph) * 0.06 * t;
  Particle p = P0(); p.alive = true;
  // most born during a hit rise off the struck end (the card: steam curling off whoever it hit), the rest along the beam
  float d = A.w > 0.0 && rnd(k, 38.0) < 0.65 ? max(uLev.x, A.w - 0.08) : uLev.x + u0 * L + 0.4 * t;
  p.pos = beamPt(A, d) + vec3(nn.x, 0.0, nn.y) * sd + vec3(0.0, 0.25 + 0.5 * t, 0.0);
  p.size = 0.14 + 0.2 * age + 0.06 * rnd(k, 34.0);
  p.rot = ph + t * (rnd(k, 35.0) > 0.5 ? 0.8 : -0.8);
  p.col = vec4(age, 0.0, 0.0, smoothstep(0.0, 0.2, age) * (1.0 - smoothstep(0.4, 1.0, age)));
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
  vec3 c = mix(vec3(0.42, 0.41, 0.42), vec3(1.18, 1.1, 0.99), smoothstep(0.3, 0.9, lum + 0.15 * (1.0 - age)));
  c *= mix(vec3(1.0), vec3(1.15, 0.9, 0.75), 1.0 - smoothstep(0.0, 0.35, age));
  float cover = m * smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.45, 1.0, age)) * 0.35 * col.w;
  return vec4(c * cover, cover);
}`;

/** A wisp: the same puff, faint and warm white. */
const LOOK_WISP = /* glsl */ `
uniform sampler2D uSheet;
${SHEET_GLSL}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  vec2 q = uv * 0.5 + 0.5; if (data.y > 0.5) q.x = 1.0 - q.x;
  float lum = flipbook(uSheet, q, 0.0, 0.3 + 0.6 * col.x, 4.0, 1.0).r, m = smoothstep(0.05, 0.6, lum);
  vec3 c = mix(vec3(0.52, 0.52, 0.53), vec3(1.2, 1.14, 1.06), smoothstep(0.3, 0.8, lum));
  float a = m * 0.5 * col.w;
  return vec4(c * a, a);
}`;

/** Births a second at n runes, and life (s). */
const STEAM_RATE = {
  scald: (n: number) => 5 + n, scaldLife: 0.65,
  wisp: (n: number) => 4 + n, wispLife: 1.4,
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
      ...FX_U, ...K.u, uSeed: { value: ctx.seed },
      uA: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(1, 0, 0) }, uLo: { value: new THREE.Vector3(-1, -1, -1) }, uHi: { value: new THREE.Vector3(1, 1, 1) },
      uLen: { value: 1 }, uClock: L.uClock, uAge: { value: 0 }, uOn: { value: 0 }, uAfter: { value: 0 }, uHit: { value: 0 }, uN: { value: 1 },
      uW: { value: 0.3 }, uV: { value: 14 }, uFront: { value: 0 }, uIgn: { value: -1 }, uFloorY: { value: -1.35 },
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
    (V.uLo.value as THREE.Vector3).set(-0.5, Math.max(floorY, -0.9), -0.95);
    (V.uHi.value as THREE.Vector3).set(f.len + 0.9, 1.3 + 0.4 * f.after, 0.95);
    // steam is let go faster than Arcane's 1.6 s linger, as Fire's is
    const after = Math.min(1, f.after * 2.2);
    V.uLen.value = f.len; V.uAge.value = f.age; V.uOn.value = f.on; V.uAfter.value = after; V.uN.value = n; V.uFloorY.value = floorY;
    V.uW.value = 0.2 + 0.025 * n; V.uV.value = 14 + 1.5 * n;
    // the front travels out behind the sim's line, so the launch reads as steam thrown; it bursts on what it hits
    const front = Math.min(f.len, Math.max(0, f.age) * FRONT_V), arrive = f.len / FRONT_V, landed = front >= f.len - 1e-3;
    V.uFront.value = f.after > 0 ? f.len : front;
    V.uIgn.value = f.hit && landed ? f.age - arrive : -1;
    V.uHit.value = f.hit && landed ? Math.min(1, f.hitOn * 1.5 + f.after) : 0;
    this.vol.visible = f.len > 0.01 && after < 1;
    // the damp floor
    this.D.uOnD.value = Math.min(1, f.age / 0.4); this.D.uAfterD.value = f.after;
    this.damp.mesh.visible = f.len > 0.01;
    this.damp.set(f.a.x, f.a.z, f.b.x, f.b.z, 1.0, 1.0);
    // (kept after the release: streamMotion rebuilds birth times from the rate, so dropping it would erase the living
    // particles; uEnd stops new births, and SCALD births only where the aim recorded a hit)
    this.scald.u.uRate.value = STEAM_RATE.scald(n);
    this.wisps.u.uRate.value = STEAM_RATE.wisp(n);
  }

  dispose(): void { this.volMat.dispose(); this.vol.geometry.dispose(); this.damp.dispose(); this.scald.dispose(); this.wisps.dispose(); }
}

export const STEAM_BEAM: BeamLookDef = {
  name: 'steam',
  built: true,
  // Steam's card: warm white and pale peach, cool grey in the rolls, never blue; scalding droplets falling off it
  pal: {
    spH: [1.35, 1.25, 1.1], spC: [0.5, 0.5, 0.52],
    fl: [[0.32, 0.26, 0.24], [1.25, 0.8, 0.58], [1.45, 1.25, 1.05], [1.8, 1.7, 1.5], [0.5, 0.34, 0.26]],
    floor: [0.05, 0.035, 0.025], star: 0, grav: 4.0, shedLife: 0.45, shedK: 0.5, light: [0xffc8a0, 0xffd8b8], launch: 0.4,
  },
  line: LINE,
  parts: (ctx) => new SteamParts(ctx),
};
