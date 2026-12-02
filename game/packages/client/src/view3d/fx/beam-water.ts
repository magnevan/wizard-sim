/**
 * Water carried on Arcane's beam (Arcane + Water: a pressure jet that shoves), round combo-5. Concept
 * docs/reference/spell-concepts/beams/beam-water-1.jpg, idea 1 (the user: "1 looks most right"): a fire-hose jet of
 * translucent aqua water with a white caustic network over it, white breakup on its edges, a big splash thrown back
 * off what it hits, a wet shine under it. Water's card (docs/systems/spell-look.md): liquid, never gas, never purple,
 * never glowing; one continuous translucent sheet, dense blue middle, streaks along the flow, torn white breakup and
 * beads on its edges; the core faster than the edges; splashes thrown back from what it hits.
 *
 * The user on combo-4 (a shaded tube in the line strip): "center looks too much like an aqua rod". So combo-5 starts
 * from three different structures (record: docs/reference/spell-critiques/2026-12-01-codex-beam-water-2.md), chosen by
 * the knob `3d.beam.water.cand`:
 * - 0, the sheet: the approved spray's sheet (water-sheet.ts) narrowed into a held jet, drawn in the line strip:
 *   translucent, its patterns carried with the water, holes and torn edges, foam clumps, spray flecks off its sides.
 * - 1, the hose: a ray-marched volume of water (beam-fire.ts's technique) whose surface ripples and surges, with a
 *   white caustic network racing over it, torn white water at its surface, the core faster than the edges.
 * - 2, the slugs: Arcane's surges made visible: slugs of water racing down a thin continuous stream, each with a
 *   foaming front, bursting into spray where they land.
 * All three share the particles (beads and spray torn off the sides, the splash at the hit, the nozzle) and the wet floor.
 */
import * as THREE from 'three';
import { LINE_HEAD, PART_HEAD, type BeamFrame, type BeamLookDef, type BeamParts, type BeamPartsCtx } from './beam-core';
import { GroundStrip } from './beam-strip';
import { HASH, NOISE } from './glsl';
import { knobUniforms } from './knobs3d';
import { ParticleBatch, premulMaterial, streamMotion } from './particles';
import { FX_U } from './stage';

const K = knobUniforms('3d.beam.water', {
  uKCand: [1, { min: 0, max: 2, step: 1, help: 'structure: 0 the sheet (strip), 1 the hose (volume), 2 the slugs (volume)' }],
});

/** How fast the water's front travels out (u/s), as the Fire beam's: it lands about a fifth of a second in. */
const FRONT_V = 26;
/** The jet's flow speed (u/s) at n runes: the Fire beam's 12 + 1.5n and a little more (water under pressure). */
const flowV = (n: number) => 14 + 1.5 * n;
/** The jet's radius (u) at n runes: the Fire beam's. */
const widthW = (n: number) => 0.2 + 0.025 * n;

// ---- candidate 0: the sheet, in the line strip ----------------------------------------------------------------------

const LINE = /* glsl */ `${LINE_HEAD}
uniform float uKCand, uWHit, uWFront, uWAfterS, uWW, uWV;
vec4 look(float along, float across, float len) {
  if (uKCand > 0.5) return vec4(0.0);
  float V = uWV, side = abs(across), sg = across < 0.0 ? -1.0 : 1.0;
  // every pattern is carried with the water: the core at full speed, the edges slower
  float e = along - uClock * V, eE = along - uClock * V * 0.72;
  // the surges: a swell racing down the jet every 2 u (more than twice a frame's travel, so it never strobes backward)
  float sph = fract((along - uClock * V * 0.95) / 2.0);
  float surge = smoothstep(0.55, 0.85, sph) * (1.0 - smoothstep(0.85, 1.0, sph)) * smoothstep(0.4, 1.0, along);
  float hitZ = smoothstep(len - 0.5, len + 0.05, along) * uWHit;
  // the width: a narrow throat at the staff, the edges wobbling on their own (each side its own noise), opening at the hit
  float wob = vnoise3(vec3(eE * 1.7, sg * 5.0, uClock * 2.5));
  float hw = uWW * mix(0.45, 1.0, smoothstep(0.0, 0.7, along)) * (1.0 + 0.28 * (wob - 0.5) + 0.3 * surge + 0.8 * hitZ);
  float v = across / hw, av = abs(v);
  // on from the staff to its travelling front; after a release the back flies on out at the water's speed
  float front = smoothstep(uWFront + 0.15, uWFront - 0.1, along);
  float back = smoothstep(uWAfterS * V - 0.1, uWAfterS * V + 0.4, along) * (1.0 - smoothstep(0.25, 0.45, uWAfterS));
  float ends = smoothstep(-0.05, 0.12, along) * front * back * smoothstep(len + 0.35, len + 0.05, along);
  if (ends <= 0.001 || av > 1.9) return vec4(0.0);
  float f1 = vnoise3(vec3(e * 1.3, v * 2.2, 1.0)), f2 = vnoise3(vec3(e * 3.2, v * 5.0, 7.0));
  float flow = 0.65 * f1 + 0.35 * f2;
  vec3 c = vec3(0.0); float a = 0.0;
  if (av < 1.0) {
    float thick = 1.0 - v * v;
    // a translucent body: pale aqua at the sides, teal toward the middle, a deep blue core near the staff
    c = mix(vec3(0.36, 0.76, 0.88), vec3(0.06, 0.45, 0.6), smoothstep(0.1, 0.9, thick) * (0.6 + 0.5 * flow));
    c = mix(c, vec3(0.02, 0.24, 0.5), exp(-v * v * 6.0) * 0.55 * (1.0 - smoothstep(0.5, 3.0, along)));
    // the concept's caustic network: ridged noise carried with the water, white lines with clear gaps
    float rq = fbm3(vec3(e * 2.2, across * 6.0, uClock * 0.7));
    float net = smoothstep(0.9, 0.97, 1.0 - abs(rq * 2.0 - 1.0));
    // foam clumps, more at the edges, on the surges and at the hit
    float clump = vnoise3(vec3(eE * 2.6, v * 3.0 + f1, 13.0)) * 0.6 + vnoise3(vec3(eE * 6.0, v * 7.0, 17.0)) * 0.4;
    float foamAmt = 0.25 + 0.35 * smoothstep(0.5, 1.0, av) + 0.35 * surge + 0.6 * hitZ;
    float foam = smoothstep(1.0 - foamAmt, 1.08 - foamAmt, clump);
    c = mix(c, vec3(0.92, 0.98, 1.0), clamp(foam + net * 0.7, 0.0, 1.0));
    float alpha = mix(0.4, 0.88, smoothstep(0.0, 0.7, thick));
    alpha = mix(alpha, 0.95, foam);
    // holes where the floor shows through, more toward the edges, moving with the water
    float hole = vnoise3(vec3(eE * 3.5, v * 4.0, uClock * 1.5 + 83.0));
    float holeAmt = 0.15 + 0.35 * smoothstep(0.3, 1.0, av);
    alpha *= smoothstep(holeAmt - 0.05, holeAmt + 0.1, hole + foam * 0.4);
    // torn sides
    alpha *= 1.0 - smoothstep(0.62 + 0.3 * f1, 1.0, av);
    c *= alpha; a = alpha;
  }
  // spray flecks torn off the sides, racing along with the edges
  float fn = vnoise3(vec3(eE * 5.0, side * 12.0 - uClock * 4.0, uClock * 3.0 + sg * 3.0));
  float out1 = smoothstep(0.85, 1.0, av) * (1.0 - smoothstep(1.4 + 0.3 * hitZ, 1.85, av));
  float fleck = smoothstep(0.72 - 0.1 * (hitZ + surge), 0.84, fn) * out1;
  c += vec3(0.92, 0.98, 1.0) * fleck * 0.85 * (1.0 - a);
  a += fleck * 0.85 * (1.0 - a);
  return vec4(c, a) * ends;
}`;

// ---- candidates 1 and 2: the volume -----------------------------------------------------------------------------------

const VOL_STEPS = 30;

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
uniform float uLen, uClock, uAge, uOn, uAfterS, uHit, uW, uV, uFront, uIgn, uFloorY;
in vec3 vWorld;
out vec4 fxColor;
bool behindSurface = false;
// on from the staff to the travelling front; once released the back flies on out at the water's speed
float alongMask(float x) {
  float m = smoothstep(-0.05, 0.1, x) * smoothstep(uFront + 0.2, uFront - 0.05, x);
  float cut = uAfterS * uV;
  return m * smoothstep(cut - 0.05, cut + 0.35, x) * (1.0 - smoothstep(0.25, 0.45, uAfterS));
}
// the surges (Arcane's pulses): 0..1 at x, one every 2 u racing at 0.95 of the flow
float surgeAt(float x) {
  float ph = fract((x - uClock * uV * 0.95) / 2.0);
  return smoothstep(0.5, 0.85, ph) * (1.0 - smoothstep(0.85, 1.0, ph));
}
// the splash where it hits: gL is the near edge of the body's collision circle (its centre about 0.47 u past it). The
// water smashes on the body's front and is thrown back toward the caster, up and round both flanks.
float splashField(vec3 q, float land) {
  vec3 h = q - vec3(uLen, 0.0, 0.0);
  float az = abs(h.z);
  // a sheet thrown back and up off the contact, wider as it goes back
  float back = clamp(-h.x, 0.0, 0.7);
  vec3 sp = vec3((h.x + 0.12) / (0.34 + 0.12 * land), (h.y - 0.1 - 0.5 * back) / (0.3 + 0.3 * back + 0.15 * land), az / (0.25 + 0.4 * back + 0.12 * land));
  float fan = (1.0 - length(sp)) * 1.2;
  // water wrapping round both flanks of the body and climbing them
  vec3 a0 = vec3(-0.02, 0.05, 0.12), b0 = vec3(0.42, 0.3, 0.5);
  vec3 p = vec3(h.x, h.y, az), ab = b0 - a0;
  float t = clamp(dot(p - a0, ab) / dot(ab, ab), 0.0, 1.0);
  float wrap = (1.0 - length(p - (a0 + t * ab)) / mix(0.17, 0.11, t)) * 1.1;
  return mix(-3.0, max(fan, wrap) - 2.5 * smoothstep(0.1, 0.4, uAfterS), uHit);
}
// density and foam (0 clear water .. 1 white) at a point of the beam's frame: x along from the staff, y up, z across
vec2 water(vec3 q) {
  float x = q.x, am = alongMask(x);
  // what's in the air after a release falls
  float dy = q.y + 3.0 * uAfterS * uAfterS;
  vec2 c = vec2(dy, q.z);
  float rr = length(c), ang = atan(c.x, c.y);
  float hitZ = smoothstep(uLen - 0.6, uLen, x) * uHit;
  float feed = 1.0 - uHit * smoothstep(uLen - 0.05, uLen + 0.15, x);
  if (behindSurface) feed = 0.0;
  float land = 0.0;
  { float fe = fract((uLen - uClock * uV * 0.95) / 2.0); land = smoothstep(0.55, 0.85, fe) * (1.0 - smoothstep(0.85, 1.0, fe)); }
  float body, R;
  float surge = surgeAt(x) * smoothstep(0.3, 1.0, x);
  if (uKCand < 1.5) {
    // the hose: a column whose surface ripples and surges, narrow at the staff
    R = uW * mix(0.45, 1.0, smoothstep(0.0, 0.7, x));
    float rip = vnoise3(vec3((x - uClock * uV * 0.8) * 2.2, ang * 1.3, uClock * 3.0));
    R *= 1.0 + 0.3 * (rip - 0.5) + 0.28 * surge + 0.35 * hitZ;
    body = 1.0 - rr / R;
  } else {
    // the slugs: a thin continuous stream with slugs of water racing down it, each a fat blunt-fronted body tapering
    // back into the stream, with a foaming collar at its front
    float Rs = uW * mix(0.35, 0.5, smoothstep(0.0, 0.7, x));
    float ph = fract((x - uClock * uV) / 2.2), lx = (ph - 0.62) * 2.2;   // u from the slug's middle (its front at +0.45)
    float slugOn = step(0.12, fxH3(vec3(floor((x - uClock * uV) / 2.2), 3.0, 7.0))) * smoothstep(0.2, 0.9, x);
    float prof = lx > 0.0 ? sqrt(max(0.0, 1.0 - pow(lx / 0.45, 2.0))) : exp(-lx * lx / 0.25);
    R = max(Rs, uW * 1.15 * prof * slugOn) * (1.0 + 0.3 * hitZ);
    float rip = vnoise3(vec3((x - uClock * uV) * 3.0, ang * 1.3, uClock * 3.0));
    R *= 1.0 + 0.22 * (rip - 0.5);
    body = 1.0 - rr / R;
    surge = slugOn * smoothstep(0.15, 0.4, lx) * (1.0 - smoothstep(0.42, 0.5, lx));   // the foaming front
  }
  body = body * 1.3 - (1.0 - am) * 3.0 - 4.0 * (1.0 - feed);
  float splash = splashField(q, land);
  float base = max(body, splash);
  // spray torn off the surface: a shell just outside it
  if (base < -0.8) return vec2(0.0);
  float radial = clamp(rr / max(R, 1e-3), 0.0, 2.0);
  // the noise carried with the water: the core faster than the edges (two frames, blended across the middle)
  vec3 pc = vec3((x - uClock * uV * 1.15) * 1.6, dy * 6.0, q.z * 6.0);
  vec3 pe = vec3((x - uClock * uV * 0.75) * 2.2, dy * 6.0, q.z * 6.0);
  float n;
  if (splash > body) {
    vec3 h = q - vec3(uLen, 0.0, 0.0);
    n = fbm3(vec3(h.x * 5.0 + uClock * 6.0, h.y * 5.0 - uClock * 7.0, h.z * 5.0 + sign(h.z) * uClock * 5.0));
  } else if (radial < 0.45) n = fbm3(pc);
  else if (radial > 0.65) n = fbm3(pe);
  else n = mix(fbm3(pc), fbm3(pe), (radial - 0.45) / 0.2);
  float tear = mix(0.5, 1.6, smoothstep(0.4, 1.1, radial)) + 1.2 * hitZ + 0.8 * step(body, splash);
  float d = base + (n - 0.5) * tear;
  // spray: high-frequency flecks in a shell outside the surface, racing with the edges
  float shell = smoothstep(-0.8, -0.15, body) * (1.0 - smoothstep(0.0, 0.1, body)) * am * feed;
  float fl = vnoise3(vec3((x - uClock * uV * 0.8) * 6.0, dy * 13.0, q.z * 13.0 + uClock * 2.0));
  float spray = smoothstep(0.74 - 0.12 * surge - 0.15 * hitZ, 0.86, fl) * shell;
  if (d <= 0.0 && spray <= 0.0) return vec2(0.0);
  // white where the surface breaks: near the surface where the noise is high, on the surges' fronts, at the hit
  float surf = 1.0 - smoothstep(0.0, 0.35, d);
  // the concept's caustic network: the ridges of the same noise, white lines with clear gaps on the surface
  float net = smoothstep(0.88, 0.96, 1.0 - abs(n * 2.0 - 1.0)) * surf;
  float foam = clamp(surf * smoothstep(0.58, 0.75, n) * (0.5 + 0.6 * smoothstep(0.5, 1.0, radial)) + 0.75 * net + 0.8 * surge * surf + 0.7 * hitZ * surf, 0.0, 1.0);
  if (splash > body) foam = max(foam, 0.55 + 0.45 * smoothstep(0.4, 0.7, n));
  if (d <= 0.0) return vec2(spray * 1.2, 1.0);
  return vec2(max(d, spray * 1.2), max(foam, step(d, spray * 1.2)));
}
void main() {
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro);
  vec3 sd = sideOf(uDir), o = ro - uA;
  vec3 lro = vec3(dot(o, uDir), o.y, dot(o, sd)), lrd = vec3(dot(rd, uDir), rd.y, dot(rd, sd));
  vec3 inv = 1.0 / lrd, t0 = (uLo - lro) * inv, t1 = (uHi - lro) * inv;
  vec3 tn = min(t0, t1);
  float tIn = max(max(max(tn.x, tn.y), tn.z), 0.0), tOut = length(vWorld - ro);
  vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  // stop at the world's depth; over the body look a little past it, so the water wrapping round it shows, and keep the
  // water over the body see-through (as beam-fire.ts does)
  float sceneT = scene / max(dot(rd, fwd), 1e-3);
  vec3 surface = lro + lrd * sceneT;
  float torsoDist = length(surface.xz - vec2(uLen + 0.46, 0.0));
  float bodyPx = uHit * (1.0 - smoothstep(0.48, 0.8, torsoDist)) * smoothstep(0.08, 0.28, surface.y - uFloorY);
  tOut = min(tOut, sceneT + 0.4 * bodyPx);
  if (tOut <= tIn) discard;
  float dt = (tOut - tIn) / ${VOL_STEPS}.0;
  float t = tIn + dt * fxH3(vec3(gl_FragCoord.xy, 7.0 + floor(fract(uClock * 7.0) * 8.0)));
  vec3 col = vec3(0.0); float acc = 0.0, depth = 0.0;
  vec3 pale = vec3(0.4, 0.8, 0.9), teal = vec3(0.04, 0.42, 0.56), deep = vec3(0.01, 0.2, 0.36), white = vec3(0.93, 0.99, 1.02);
  for (int i = 0; i < ${VOL_STEPS}; i++) {
    vec3 q = lro + lrd * t;
    behindSurface = t > sceneT;
    if (q.y > uFloorY) {
      vec2 w = water(q);
      if (w.x > 0.0) {
        // water absorbs: the further into it, the deeper the teal; foam scatters white and is opaque
        float a = 1.0 - exp(-w.x * mix(9.0, 22.0, w.y) * dt);
        depth += w.x * dt * (1.0 - w.y);
        vec3 c = mix(pale, teal, smoothstep(0.0, 0.12, depth));
        c = mix(c, deep, smoothstep(0.1, 0.3, depth));
        c = mix(c, white, w.y);
        col += (1.0 - acc) * a * c;
        acc += (1.0 - acc) * a;
        if (acc > 0.97) break;
      }
    }
    t += dt;
  }
  float cap = mix(1.0, 0.5, bodyPx);
  if (acc > cap) { col *= cap / acc; acc = cap; }
  if (acc < 0.004) discard;
  fxColor = vec4(col, acc);
}`;

// ---- the wet floor --------------------------------------------------------------------------------------------------

/** The wet line under the jet: the stone darkened along it and pooled under the hit, ragged at its edges, with faint glints. */
const WET = /* glsl */ `
uniform float uWet, uClock, uWetHit;
vec4 look(float along, float across, float len) {
  float n = vnoise3(vec3(along * 1.8, across * 3.0, 1.7)) * 0.6 + vnoise3(vec3(along * 5.0, across * 7.0, 4.1)) * 0.4;
  float w = 0.26 + 0.1 * vnoise3(vec3(along * 0.9, 2.0, 5.0));
  float band = exp(-across * across / (w * w)) * smoothstep(0.1, 0.6, along) * smoothstep(len + 0.6, len - 0.2, along);
  float dl = along - len, pool = uWetHit * exp(-(dl * dl * 1.2 + across * across) / 0.45);
  float wetShape = (band * 0.8 + pool * 1.3) * (0.35 + 1.0 * n);
  float m = smoothstep(0.3 + (1.0 - uWet) * 0.7, 0.42 + (1.0 - uWet) * 0.7, wetShape);
  float glint = smoothstep(0.72, 0.84, vnoise3(vec3(along * 9.0, across * 9.0, 2.0))) * m;
  float a = m * 0.4;
  return vec4(vec3(0.2, 0.17, 0.13) * a + vec3(0.28, 0.38, 0.4) * glint * 0.28 * a, a);
}`;

// ---- particles ------------------------------------------------------------------------------------------------------

/**
 * Beads and spray torn off the jet's sides: born along the jet where the water has reached, flung sideways and up,
 * carried along at part of the flow's speed, falling. Kept within about the beam's width either side.
 */
const SHED = streamMotion(/* glsl */ `${PART_HEAD}
uniform float uFoamK, uFlowV, uJetW;
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  float L = abs(A.w) - uLev.x;
  if (L < 0.6) return P0();
  float d0 = 0.3 + rnd(k, 1.0) * (L - 0.3);
  if (ts * ${FRONT_V}.0 < d0) return P0();   // the water hasn't got there yet
  float tt = age * uLife, sd = rnd(k, 2.0) < 0.5 ? -1.0 : 1.0;
  vec2 dir = vec2(cos(A.z), sin(A.z)), nn = vec2(-dir.y, dir.x) * sd;
  float va = uFlowV * (0.25 + 0.35 * rnd(k, 3.0)), vs = 0.6 + 1.2 * rnd(k, 4.0), vu = 0.2 + 1.3 * rnd(k, 5.0);
  float dd = min(d0 + va * tt, L + 0.1);
  vec3 pos = beamPt(A, uLev.x + dd) + vec3(nn.x, 0.0, nn.y) * (uJetW * 0.8 + vs * tt) + vec3(0.0, (rnd(k, 6.0) - 0.5) * uJetW + vu * tt - 7.0 * tt * tt, 0.0);
  if (pos.y < uLev.z + 0.02) return P0();
  Particle p = P0(); p.alive = true;
  p.pos = pos;
  if (uFoamK > 0.5) {
    p.size = (0.07 + 0.06 * rnd(k, 7.0)) * (1.0 + 0.6 * age);
    p.rot = (rnd(k, 8.0) - 0.5) * 3.0;
    p.col = vec4(age, 1.0, 0.0, 1.0);
    p.data = vec4(rnd(k, 9.0), rnd(k, 10.0), 0.0, 0.0);
  } else {
    p.size = 0.04 + 0.08 * pow(rnd(k, 11.0), 2.0);
    p.stretch = 0.05;
    p.col = vec4(0.0, 0.0, 0.0, smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.75, 1.0, age)));
  }
  return p;
}`);

/**
 * The splash where it hits: torn white water thrown back off the body's front, round its sides and up, falling. Born
 * only once the water's front has landed; kept going after a release so the living particles finish (uEnd stops births).
 */
const SPLASH_FOAM = streamMotion(/* glsl */ `${PART_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  if (A.w <= 0.0 || ts < max(0.0, A.w - uLev.x) / ${FRONT_V}.0) return P0();
  float tt = age * uLife;
  vec2 d = vec2(cos(A.z), sin(A.z)), nn = vec2(-d.y, d.x);
  float an = 3.14159265 + (rnd(k, 1.0) * 2.0 - 1.0) * 1.2;
  vec2 dir = d * cos(an) + nn * sin(an);
  float sp = (1.0 + 1.8 * rnd(k, 2.0)) * (0.85 + 0.05 * uN), up = 1.6 + 2.6 * rnd(k, 3.0);
  vec3 pos = beamPt(A, A.w + 0.05) + vec3(nn.x, 0.0, nn.y) * (rnd(k, 4.0) * 2.0 - 1.0) * 0.35 + vec3(0.0, (rnd(k, 5.0) - 0.3) * 0.35, 0.0)
           + vec3(dir.x * sp, up, dir.y * sp) * tt - vec3(0.0, 5.0 * tt * tt, 0.0);
  if (pos.y < uLev.z + 0.02) return P0();
  Particle p = P0(); p.alive = true;
  p.pos = pos;
  p.size = (0.15 + 0.015 * uN) * (0.8 + 0.6 * age);
  p.rot = (rnd(k, 6.0) - 0.5) * 3.0;
  p.col = vec4(age, 1.0, 0.0, 1.0);
  p.data = vec4(rnd(k, 7.0), rnd(k, 8.0), 0.0, 0.0);
  return p;
}`);

/** Droplets off the hit: thrown back faster and wider than the foam, round the body's sides, falling to the floor. */
const SPLASH_DROPS = streamMotion(/* glsl */ `${PART_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  if (A.w <= 0.0 || ts < max(0.0, A.w - uLev.x) / ${FRONT_V}.0) return P0();
  float tt = age * uLife;
  vec2 d = vec2(cos(A.z), sin(A.z)), nn = vec2(-d.y, d.x);
  float an = 3.14159265 + (rnd(k, 11.0) * 2.0 - 1.0) * 2.0;
  vec2 dir = d * cos(an) + nn * sin(an);
  float sp = (2.0 + 3.2 * rnd(k, 12.0)) * (0.85 + 0.06 * uN), up = 1.2 + 3.0 * rnd(k, 13.0);
  vec3 pos = beamPt(A, A.w + 0.05) + vec3(nn.x, 0.0, nn.y) * (rnd(k, 14.0) * 2.0 - 1.0) * 0.25 + vec3(dir.x * sp, up, dir.y * sp) * tt - vec3(0.0, 8.0 * tt * tt, 0.0);
  if (pos.y < uLev.z + 0.02) return P0();
  Particle p = P0(); p.alive = true;
  p.pos = pos;
  p.size = 0.05 + 0.11 * pow(rnd(k, 15.0), 3.0);
  p.stretch = 0.05;
  p.col = vec4(0.0, 0.0, 0.0, smoothstep(0.0, 0.06, age) * (1.0 - smoothstep(0.75, 1.0, age)));
  return p;
}`);

/**
 * The launch and the nozzle: in the first 0.12 s a burst of water and spray blown out of the staff in a cone, the hose
 * kicking on; after it, a little torn spray always breaking off round the staff while the jet runs.
 */
const NOZZLE = streamMotion(/* glsl */ `${PART_HEAD}
uniform float uFoamK;
Particle particle(float k, float age, float ts) {
  float burst = step(ts, 0.12);
  if (burst < 0.5 && rnd(k, 21.0) > 0.06) return P0();
  vec4 A = aimAt(uTime - ts);
  float tt = age * uLife;
  float an = A.z + (rnd(k, 22.0) * 2.0 - 1.0) * mix(0.25, 0.4, burst), el = (rnd(k, 23.0) - 0.35) * mix(0.6, 0.9, burst);
  float v = mix(1.0 + 1.5 * rnd(k, 24.0), 3.0 + 5.0 * rnd(k, 24.0), burst);
  vec3 pos = beamPt(A, uLev.x + 0.05) + vec3(cos(an), el, sin(an)) * v * tt - vec3(0.0, 5.0 * tt * tt, 0.0);
  if (pos.y < uLev.z + 0.02) return P0();
  Particle p = P0(); p.alive = true;
  p.pos = pos;
  if (uFoamK > 0.5) {
    p.size = mix(0.08, 0.13, burst) * (0.7 + 0.8 * age);
    p.rot = (rnd(k, 25.0) - 0.5) * 3.0;
    p.col = vec4(age, 1.0, 0.0, 1.0);
    p.data = vec4(rnd(k, 26.0), rnd(k, 27.0), 0.0, 0.0);
  } else {
    p.size = 0.05 + 0.1 * pow(rnd(k, 28.0), 3.0);
    p.stretch = 0.05;
    p.col = vec4(0.0, 0.0, 0.0, smoothstep(0.0, 0.06, age) * (1.0 - smoothstep(0.75, 1.0, age)));
  }
  return p;
}`);

/** Torn white water (the Water spray's LOOK_PUFF_WATER, fire.ts): a few ragged flecks and films with gaps, pale white-aqua. */
const LOOK_FOAM = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float age = col.x;
  vec2 q = vec2(uv.x * 0.8, uv.y * 1.6) + data.xy * 9.0;
  float n = vnoise3(vec3(q * 2.4, age * 3.0)) * 0.7 + vnoise3(vec3(q * 6.5, age * 5.0 + 2.0)) * 0.3;
  float oval = 1.0 - smoothstep(0.45, 1.0, length(uv));
  float mask = smoothstep(0.38, 0.53, n * (0.55 + 0.6 * oval)) * oval;
  float fade = smoothstep(0.0, 0.05, age) * (1.0 - smoothstep(0.7, 1.0, age));
  vec3 c = mix(vec3(0.5, 0.8, 0.9), vec3(0.98, 1.02, 1.04), smoothstep(0.48, 0.70, n));
  float cover = mask * fade * 0.9;
  return vec4(c * cover, cover);
}`;

/** A droplet (the Water spray's LOOK_BEAD, fire.ts): a crisp bounded drop with a small glint, not a glowing mote. */
const LOOK_DROP = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  uv /= 0.4;
  float r = length(uv);
  if (r > 1.2) return vec4(0.0);
  float aa = max(fwidth(r), 0.002);
  float mask = 1.0 - smoothstep(1.0 - aa, 1.0, r);
  vec2 g = uv - vec2(-0.25, 0.3);
  float glint = exp(-dot(g, g) * 65.0);
  vec3 c = mix(vec3(0.4, 0.75, 0.9), vec3(1.4, 1.5, 1.55), glint);
  float alpha = mask * col.w * 0.92;
  return vec4(c * alpha, alpha);
}`;

/** Water's layers: births a second at n runes and life (s). */
const RATE = {
  foam: (n: number) => 22 + 4 * n, foamLife: 0.45,
  drops: (n: number) => 90 + 15 * n, dropsLife: 0.55,
  nozzle: 200, nozzleLife: 0.35,
  shedDrops: (n: number) => 110 + 15 * n, shedFoam: (n: number) => 40 + 6 * n, shedLife: 0.3,
};

class WaterParts implements BeamParts {
  readonly group = new THREE.Group();
  private foam: ParticleBatch;
  private drops: ParticleBatch;
  private nozFoam: ParticleBatch;
  private nozDrops: ParticleBatch;
  private shedDrops: ParticleBatch;
  private shedFoam: ParticleBatch;
  private wet: GroundStrip;
  private W = { uWet: { value: 0 }, uWetHit: { value: 0 }, uClock: { value: 0 } };
  private S = { uFlowV: { value: 18 }, uJetW: { value: 0.27 } };
  /** The line's own uniforms (not in the shared L), hooked onto this look's line material. */
  private LW = { uWHit: { value: 0 }, uWFront: { value: 0 }, uWAfterS: { value: 0 }, uWW: { value: 0.27 }, uWV: { value: 18 } };
  private hooked = false;
  private vol: THREE.Mesh;
  private volMat: THREE.ShaderMaterial;
  private V: Record<string, THREE.IUniform>;

  constructor(ctx: BeamPartsCtx) {
    const batch = (motion: string, look: string, rate: number, life: number, order: number, sd: number, extra: Record<string, { value: unknown }> = {}) => {
      const b = new ParticleBatch({ motion, look, cap: Math.ceil(rate * life) + 2, order, soft: 0.2, uniforms: { ...ctx.U, ...extra, uRate: { value: rate }, uLife: { value: life } } });
      b.u.uSeed.value = ctx.seed + sd;
      this.group.add(b.mesh);
      return b;
    };
    const L = ctx.L as Record<string, THREE.IUniform>;
    this.V = {
      ...FX_U, ...K.u, uSeed: { value: ctx.seed },
      uA: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(1, 0, 0) }, uLo: { value: new THREE.Vector3(-1, -1, -1) }, uHi: { value: new THREE.Vector3(1, 1, 1) },
      uLen: { value: 1 }, uClock: L.uClock, uAge: { value: 0 }, uOn: { value: 0 }, uAfterS: { value: 0 }, uHit: { value: 0 },
      uW: { value: 0.27 }, uV: { value: 18 }, uFront: { value: 0 }, uIgn: { value: -1 }, uFloorY: { value: -1.35 },
    };
    this.volMat = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.V, vertexShader: VOL_VERT, fragmentShader: VOL_FRAG, side: THREE.BackSide }));
    this.volMat.depthTest = false;   // the march stops at the world's depth itself
    this.vol = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), this.volMat);
    this.vol.frustumCulled = false;
    this.vol.renderOrder = 4;
    this.vol.name = 'arcane.water.vol';
    this.wet = new GroundStrip({ look: WET, uniforms: this.W }, ctx.heightAt);
    this.wet.mesh.name = 'arcane.water.wet';
    this.group.add(this.wet.mesh);
    this.shedDrops = batch(SHED, LOOK_DROP, RATE.shedDrops(5), RATE.shedLife, 5, 5, { ...this.S, uFoamK: { value: 0 } });
    this.shedFoam = batch(SHED, LOOK_FOAM, RATE.shedFoam(5), RATE.shedLife, 5, 6, { ...this.S, uFoamK: { value: 1 } });
    this.group.add(this.vol);
    this.foam = batch(SPLASH_FOAM, LOOK_FOAM, RATE.foam(5), RATE.foamLife, 5, 1);
    this.drops = batch(SPLASH_DROPS, LOOK_DROP, RATE.drops(5), RATE.dropsLife, 5, 2);
    this.nozFoam = batch(NOZZLE, LOOK_FOAM, RATE.nozzle, RATE.nozzleLife, 5, 3, { uFoamK: { value: 1 } });
    this.nozDrops = batch(NOZZLE, LOOK_DROP, RATE.nozzle, RATE.nozzleLife, 5, 4, { uFoamK: { value: 0 } });
  }

  update(f: BeamFrame): void {
    const n = f.n, V = this.V;
    const flow = flowV(n), w = widthW(n), afterS = f.after * 1.6;
    // the water's front travels out behind the sim's line (which reaches in 0.1 s), so the launch reads as water thrown
    const front = Math.min(f.len, Math.max(0, f.age) * FRONT_V), arrive = f.len / FRONT_V, landed = front >= f.len - 1e-3;
    const hit = f.hit && landed ? Math.min(1, f.hitOn * 1.5 + f.after) : 0;
    // the line (candidate 0): hand it our uniforms; it's a sibling mesh the host built just before these parts
    if (!this.hooked) {
      const line = this.group.parent?.getObjectByName('arcane.water.line') as THREE.Mesh | undefined;
      const mat = line?.material as THREE.ShaderMaterial | undefined;
      if (mat?.uniforms) { Object.assign(mat.uniforms, this.LW, K.u); mat.needsUpdate = true; this.hooked = true; }
    }
    const LW = this.LW;
    LW.uWHit.value = hit; LW.uWFront.value = f.after > 0 ? f.len : front; LW.uWAfterS.value = afterS; LW.uWW.value = w; LW.uWV.value = flow;
    // the volume (candidates 1 and 2)
    const dir = (V.uDir.value as THREE.Vector3).subVectors(f.b, f.a);
    if (dir.lengthSq() > 1e-8) dir.y = 0;
    if (dir.lengthSq() > 1e-8) dir.normalize(); else dir.set(1, 0, 0);
    (V.uA.value as THREE.Vector3).copy(f.a);
    const floorY = f.groundY - f.a.y;
    (V.uLo.value as THREE.Vector3).set(-0.4, Math.max(floorY, -1.2), -1.0);
    (V.uHi.value as THREE.Vector3).set(f.len + 1.0, 1.4, 1.0);
    V.uLen.value = f.len; V.uAge.value = f.age; V.uOn.value = f.on; V.uAfterS.value = afterS; V.uFloorY.value = floorY;
    V.uW.value = w; V.uV.value = flow;
    V.uFront.value = f.after > 0 ? f.len : front;
    V.uIgn.value = f.hit && landed ? f.age - arrive : -1;
    V.uHit.value = hit;
    this.vol.visible = K.k.uKCand.v > 0.5 && f.len > 0.01 && afterS < 0.5;
    // the particles (kept running after the release: streamMotion rebuilds birth times from the rate, so dropping it
    // would erase the living particles; uEnd stops new births)
    this.S.uFlowV.value = flow; this.S.uJetW.value = w;
    this.shedDrops.u.uRate.value = RATE.shedDrops(n);
    this.shedFoam.u.uRate.value = RATE.shedFoam(n);
    this.foam.u.uRate.value = RATE.foam(n);
    this.drops.u.uRate.value = RATE.drops(n);
    // the wet line soaks in as the jet runs and dries off over the linger once it stops
    this.W.uClock.value = f.t;
    this.W.uWet.value = Math.min(1, f.age / 0.3) * (1 - THREE.MathUtils.smoothstep(f.after, 0, 0.35));
    this.W.uWetHit.value = f.hit ? 1 : this.W.uWetHit.value * 0.95;
    this.wet.mesh.visible = f.len > 0.05 && this.W.uWet.value > 0.01;
    this.wet.set(f.a.x, f.a.z, f.b.x, f.b.z, 0.9, 1.0);
  }

  dispose(): void {
    this.foam.dispose(); this.drops.dispose(); this.nozFoam.dispose(); this.nozDrops.dispose(); this.shedDrops.dispose(); this.shedFoam.dispose();
    this.wet.dispose(); this.volMat.dispose(); this.vol.geometry.dispose();
  }
}

export const WATER_BEAM: BeamLookDef = {
  name: 'water',
  built: true,
  // Water's card: white foam, pale aqua, deep teal; no glow, no star; the shed sparks are drops falling ~0.5 s
  pal: {
    spH: [1.1, 1.2, 1.25], spC: [0.3, 0.65, 0.8],
    fl: [[0.03, 0.2, 0.28], [0.45, 0.8, 0.9], [0.85, 1.0, 1.05], [1.05, 1.1, 1.12], [0.25, 0.45, 0.5]],
    floor: [0, 0, 0], star: 0, grav: 9.0, shedLife: 0.5, shedK: 1.4, light: [0x6fa8b8, 0x8fc4d0], launch: 0.4,
  },
  line: LINE,
  parts: (ctx) => new WaterParts(ctx),
};
