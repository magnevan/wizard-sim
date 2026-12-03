/**
 * The Steam boulder (Earth's missile carrying Fire and Water: scalding steam). Earth gives the shape (a heavy ball the
 * sim's rock's size, flying dead straight at 25 u/s); Steam gives all of the material (spell-look.md ## Steam: cream lit,
 * cool grey in its rolls, a peach heat only where it's born, never blue). Spec and rounds:
 * docs/reference/spell-critiques/2026-12-03-steam-boulder.md.
 *
 * - **Flight:** a hot white-cored ball of steam and a long tail streaming straight back, as wide as the ball where it
 *   leaves it and tapering; the flight is too fast for steam to rise, so nothing climbs until after the hit. Boiling
 *   droplets flung off it.
 * - **Charge:** a ball of steam churning at the staff (ChargeRec).
 * - **Impact:** a scalding blast thrown ON the way the ball flew over the sim's splash (MissileRec.rings), one blast with
 *   a soft outer edge: white-hot on the end, a jet front running out to the reduced ring's far edge, a thinner low sheet
 *   to the outer ring's; droplets thrown on; then the steam billows up, rises and thins, and the stone is left damp.
 *
 * By `mode` (the structure, knob `3d.missile.steam.mode`):
 * 0. one ray-marched steam volume (head, tail and blast), self-shaded by a probe toward the light;
 * 1. painted puffs (the smoke flipbook in steam's tones) streaked along the line, round a glowing head;
 * 2. a white-hot head trailing thin threads of vapour, the blast a fan of threads over a low haze.
 *
 * Everything is a pure function of (td, the records): rollback and frozen frames draw the same.
 */
import * as THREE from 'three';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import type { ChargeRec, MissileLook, MissileRec } from './missile-look';
import { ringsOf } from './missile-fire';
import { hash, type V3 } from './lightning';
import { knobUniforms } from './knobs3d';
import { FIRE_TEX, SHEET_GLSL } from './fire-sheets';
import { HASH, NOISE } from './glsl';
import { premulMaterial } from './particles';
import { FX_U } from './stage';

const K = knobUniforms('3d.missile.steam', {
  uKMode: [0, { min: 0, max: 2, step: 1, help: 'the structure: 0 a ray-marched steam volume, 1 painted puffs streaked along the line, 2 a white-hot head trailing vapour threads' }],
  uKSize: [1, { min: 0.5, max: 1.6, help: 'the head against the sim rock\'s radius' }],
  uKTail: [1, { min: 0.3, max: 2.5, help: 'the tail\'s length' }],
  uKDrops: [1, { min: 0, max: 2, help: 'how many boiling droplets' }],
  uKLight: [1, { min: 0, max: 3, help: 'the warm light of the ball and its hit' }],
  uKRings: [0, { min: 0, max: 1, step: 1, help: 'debug: draw the sim\'s three splash rings on the floor after the hit' }],
});

const G = 9.8;
const MAX_VOL = 8;

// ---- mode 0: the steam volume ----------------------------------------------------------------------------------------

const VOL_VERT = /* glsl */ `
uniform vec3 uP, uDir, uSide, uLo, uHi;
out vec3 vWorld;
void main() {
  vec3 l = mix(uLo, uHi, position * 0.5 + 0.5);
  vec3 wp = uP + uDir * l.x + vec3(0.0, l.y, 0.0) + uSide * l.z;
  vWorld = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const STEPS = 36;

const VOL_FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE}
uniform vec3 uP, uDir, uSide, uLo, uHi;
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar;
// uImp: s since it ended (-1 in flight); uChg: the charge 0..1 (-1 not charging); uR1, uR2, uR3: the splash's rings
uniform float uClock, uR, uTail, uImp, uChg, uFloorY, uSalt, uFlown, uR1, uR2, uR3;
uniform vec3 uHS;
uniform vec4 uT0, uT1;
in vec3 vWorld;
out vec4 fxColor;
// steam's colour by heat: 0 white-hot, 0.25 peach, 0.5 and on the cream of lit steam (the light probe greys it)
vec3 hotCol(float h) {
  vec3 w = vec3(1.8, 1.55, 1.2), p = vec3(1.45, 0.8, 0.48);
  return h < 0.25 ? mix(w, p, h / 0.25) : p;
}
// where the head's mass is at impact time i (frame units): pushed on a little, then lifting as the steam rises
vec3 headC(float i) { return vec3(0.45 * max(uR1, 0.3 * uR2) * (1.0 - exp(-i / 0.07)), 0.3 * i * i, 0.0); }
float burst(vec3 l, vec4 T, float R) {
  if (T.w < 0.5 || T.z > 0.9) return -3.0;
  float s = T.z;
  vec3 c = vec3(T.x + 0.8 * (1.0 - exp(-s / 0.1)), 0.15 + 0.4 * s, T.y);
  float Rb = R * (0.8 + 2.4 * min(s, 0.35));
  return (1.0 - length((l - c) / vec3(Rb * 1.7, Rb, Rb * 1.2))) * 1.2 - 2.6 * smoothstep(0.3, 0.85, s);
}
// the blast over the reduced ring (radius uR2, centred 0.3 of it on): laid behind a front that runs on from the end to
// the far edge, its leading edge a taller crest; then billowing up, rising and thinning
float gF = 0.0, gRr = 9.0, gLift = 0.0;
float blastB(vec3 l, float yF) {
  if (uImp < 0.0 || uR2 <= 0.0) return -3.0;
  float i = uImp, Rs = uR2;
  float rr = length(vec2(l.x - 0.3 * Rs, l.z)) / Rs;
  gF = Rs * (-0.3 + 1.6 * (1.0 - exp(-i / 0.08)));
  // a pulse, not a fill: each point is densest as the front reaches it and thins behind it (a moving back edge as well
  // as a moving nose), so the eye follows the throw rather than the footprint
  float xa = clamp((l.x / Rs + 0.3) / 1.6, 0.0, 0.995);
  float age = i + 0.08 * log(1.0 - xa);
  float pulse = 0.4 + 1.0 * exp(-max(age, 0.0) / 0.16);
  // its front: a broad fade in distance, broken by noise and swept back off the axis and with height, so no straight
  // cut edge stands up across the throw (a fade in arrival time is a few cm wide where the front slows)
  float brk = vnoise3(vec3(l.z * 1.3, yF * 1.3, uSalt + 3.0)) - 0.5;
  float fx = l.x - gF + 0.35 * abs(l.z) + 0.2 * max(yF, 0.0) + 0.45 * Rs * brk;
  float laid = smoothstep(0.3 * Rs + 0.2, -0.2 * Rs, fx);
  // the cloud stays where it burst and rises gently (at most about 0.35 u/s)
  gLift = 0.22 * i * smoothstep(0.2, 1.0, i);
  // the jet: a plume thrown on along the line from the end, widening forward like a fan, tallest at its running head
  float xr = clamp((l.x + 0.3 * Rs) / (1.6 * Rs), 0.0, 1.0);
  float rj = Rs * (0.15 + 0.33 * xr) * (1.0 + 0.45 * smoothstep(0.2, 1.2, i));
  float Hj = 1.4 * (0.5 + 0.17 * Rs) * (0.7 + 0.6 * xr) * (1.0 + 0.35 * smoothstep(0.1, 1.2, i));
  float yc = 0.55 * Hj + gLift;
  float jet = 1.0 - length(vec2(l.z / rj, (yF - yc) / Hj));
  // its head: a rolling billow at the front while it runs, climbing as it slows
  float bh = 1.3 * (0.4 + 0.13 * Rs) * (1.0 + 0.35 * smoothstep(0.1, 0.8, i));
  vec3 hc = vec3(gF - 0.6 * bh, 1.05 * bh + gLift, 0.0);
  float bill = (1.0 - length((vec3(l.x, yF, l.z) - hc) / vec3(bh * 1.1, bh, bh * 1.5))) * (1.0 - 0.6 * smoothstep(0.3, 0.9, i));
  // the low layer over the whole disc: thin, thinning outward, streaked on along the line
  float low = min((1.0 - rr) * 1.2, (1.0 - (yF - 0.5 * gLift) / (0.22 + 0.05 * Rs)) * 1.5) * 0.45 - 0.32 - 0.35 * smoothstep(0.3, 0.9, abs(l.z) / Rs);
  gRr = rr;
  float d = max(max(jet * 1.6 * pulse, bill * 1.5), low * pulse) + 0.25 * clamp(l.x / Rs, -0.5, 1.0) - 0.35 * (1.0 - exp(-max(age, 0.0) / 0.3));
  // nothing past the reduced ring's edge but a soft fringe (the outer sheet carries on from there)
  d -= 2.5 * smoothstep(0.95, 1.25, rr);
  return d - 3.0 * (1.0 - laid) - 1.0 * smoothstep(0.8, 1.8, i);
}
// the outer ring (radius uR3, centred 0.3 of it on): a thin low sheet of steam racing out behind a faster front, its
// edge on the ring's, thinning away with the body, not before it
float outerB(vec3 l, float yF) {
  if (uImp < 0.0 || uR3 <= uR2 + 0.05) return -3.0;
  float i = uImp, R3 = uR3;
  float rr = length(vec2(l.x - 0.3 * R3, l.z)) / R3;
  float ang = atan(l.z, l.x), reach = 1.0 - exp(-i / 0.09);
  float rE = length(l.xz), far = 0.3 * R3 * cos(ang) + sqrt(max(0.0, R3 * R3 - 0.09 * R3 * R3 * sin(ang) * sin(ang)));
  // a wash driven by arrival time: quicker in the forward sector, its arrival broken by broad seed-stable variation so
  // the edge is never traced all at once; each point densest as the wash reaches it, thinning behind
  float fwdK = 0.5 + 0.5 * cos(ang), tc = 0.09 * (1.25 - 0.5 * fwdK) * (1.0 + 0.5 * (vnoise3(vec3(ang * 2.2, uSalt, 1.0)) - 0.5));
  float q = clamp(rE / max(far, 0.01) / 1.02, 0.0, 0.995);
  float age = i + tc * log(1.0 - q), brk = vnoise3(vec3(l.xz / max(rE, 0.01) * 1.5, yF * 1.5 + uSalt + 5.0)) - 0.5;
  float laid = smoothstep(0.14, -0.1, rE / max(far, 0.01) - 1.02 * (1.0 - exp(-i / tc)) + 0.16 * brk), pulse = (0.5 + 0.8 * exp(-max(age, 0.0) / 0.18)) * (0.65 + 0.35 * fwdK);
  float H = 0.25 + 0.04 * R3 + 0.3 * smoothstep(0.2, 1.0, i);
  // mostly torn wisps (the noise breaks it), thinnest at the ring's edge
  return min(min((1.0 - rr) * 6.0, 0.1 + 0.6 * (1.0 - rr)), (1.0 - (yF - 0.3 * gLift) / H) * 1.2) * 0.75 * pulse - 0.38 + 0.2 * clamp(l.x / R3, -0.5, 1.0) - 3.0 * (1.0 - laid) - 1.0 * smoothstep(0.55, 1.5, i);
}
// density and heat at l (the ball's frame: x along its flight from the head, y up, z across); w the world point
float gBlast = 0.0, gN = 0.5, wH = 0.0;
vec3 npH = vec3(0.0);
// the steam's noise at p, its domain gently warped (slow: a fast warp reads as a whirl racing over it)
float steamN(vec3 p) {
  vec3 wq = p * 0.55 + 2.3 + vec3(0.7, 0.5, -0.6) * uClock;
  p += (vec3(vnoise3(wq), vnoise3(wq + 4.7), vnoise3(wq + 9.1)) - 0.5) * 1.6;
  return fbm3(p * 1.3);
}
vec2 gas(vec3 l, vec3 w) {
  gBlast = 0.0; wH = 0.0;
  float R = uR, base, s = 0.0, imp = max(uImp, 0.0), hit = step(0.0, uImp), tear, k = 0.0;
  vec3 np;
  if (uChg >= 0.0) {
    float Rc = R * (0.35 + 0.65 * uChg);
    base = (1.0 - length(l) / Rc) * 1.3;
    float a = uClock * 5.0, ca = cos(a), sa = sin(a);
    vec3 q = vec3(ca * l.x - sa * l.z, l.y, sa * l.x + ca * l.z);
    np = q * (3.2 / max(Rc, 0.2)) * 0.6 + vec3(0.0, 0.0, uClock * 1.5);
    tear = 1.3;
  } else {
    // the head: a ball, blunt in front, stretched back in flight; on the hit it is thrown out over the impact ring
    k = smoothstep(0.0, 0.05, imp) * hit;
    float Ri = mix(R, max(max(uR1, R), 0.3 * uR2), k) * (1.0 + 1.0 * min(imp, 0.3));
    vec3 hl = (l - headC(imp)) / vec3(Ri * mix(l.x > 0.0 ? uHS.x : uHS.y, 1.2, k), Ri * mix(uHS.z, 0.85, k), Ri * mix(uHS.z, 1.05, k));
    // (dense and little torn in flight: compressed steam, a solid-reading ball)
    float head = (1.0 - length(hl)) * mix(1.8, 1.5, k) - 2.8 * smoothstep(0.25, 0.6, imp);
    // the tail: as wide as the head where it leaves it, tapering, straight back (no rise: too fast for it), widening a
    // little where it is oldest; worn away once the ball has hit
    s = clamp(-l.x / max(uTail, 0.05), 0.0, 1.0);
    float rt = R * (1.0 * pow(1.0 - s, 1.1) + 0.05 + 0.25 * s * (1.0 - s));
    float tail = l.x > 0.0 ? -3.0 : (1.0 - length(l.yz) / rt) - 1.3 * smoothstep(0.6, 1.0, s) - 3.0 * step(uTail, -l.x) - 3.0 * smoothstep(uFlown - 0.8 * R, uFlown + 0.1, -l.x) - 3.0 * smoothstep(0.0, 0.35, imp);
    base = max(max(head, tail), max(burst(l, uT0, R), burst(l, uT1, R)));
    float bl = blastB(l, w.y - uFloorY), ou = outerB(l, w.y - uFloorY);
    float sb = max(bl, ou) + 0.12 * exp(-abs(bl - ou) * 8.0);
    if (sb > base) { base = sb; gBlast = 1.0; }
    // the tail's noise is fixed in the world (steam shed in the air stays where it was let go); the head's rides with
    // the ball and roils slowly, so nothing on the ball scrolls back at its speed
    if (gBlast > 0.5) {
      // one noise frame, moved only by time since the hit (never the absolute clock, and never a time-varying blend of
      // two frames: either sweeps the pattern): a short drift on along the line that dies out, then a slow climb
      np = vec3(l.x * 1.4 - 0.25 * (1.0 - exp(-imp / 0.12)), (l.y - gLift) * 1.7 - 0.2 * imp, l.z * 1.5) + uSalt;
    } else {
      np = vec3((l.x + uFlown) * 0.9, l.y * 3.6, l.z * 3.6) + vec3(0.0, 0.0, -uClock * 0.3) + uSalt;
      wH = uChg >= 0.0 ? 0.0 : smoothstep(-1.6 * R, -0.4 * R, l.x) * (1.0 - hit);
      npH = vec3(l.x * 1.6, l.y * 2.6, l.z * 2.6) + vec3(-uClock * 0.4, 0.0, uClock * 0.3) + uSalt + 7.0;
    }
    tear = gBlast > 0.5 ? 2.5 : mix(0.8, 2.4, s) + 0.8 * k;
  }
  if (base < -0.7) return vec2(0.0, 1.0);
  float n = wH > 0.99 ? steamN(npH) : wH < 0.01 ? steamN(np) : mix(steamN(np), steamN(npH), wH);
  gN = n;
  float d = base + (n - 0.5) * tear;
  if (d <= 0.0) return vec2(0.0, 1.0);
  // the blast thins away all over at once: a fade taken off the density would eat its thin low and forward fringe
  // first and leave the dense plume, so the cloud would seem to sweep back and up as it went; the plume's top and back
  // thin a little sooner than its low forward skirt, which the eye otherwise loses first
  if (gBlast > 0.5) d *= 1.0 - smoothstep(0.6, 1.6, imp + 0.15 * (w.y - uFloorY) - 0.05 * l.x);
  // heat: white-hot in the head's heart, peach round it, cream down the tail; the blast hot at first, cooling to cream
  float heat = uChg >= 0.0 ? 0.2 + 0.3 * (1.0 - clamp(d * 1.5, 0.0, 1.0)) : 0.12 + 0.28 * (1.0 - clamp(d * 1.2, 0.0, 1.0)) + 1.2 * smoothstep(0.0, 0.25, s);
  if (gBlast > 0.5) heat = 0.1 + 0.5 * (1.0 - clamp(d * 2.0, 0.0, 1.0)) + 2.0 * smoothstep(0.03, 0.35, imp);
  return vec2(d, heat);
}
void main() {
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro);
  vec3 lo = vec3(dot(ro - uP, uDir), ro.y - uP.y, dot(ro - uP, uSide)), ld = vec3(dot(rd, uDir), rd.y, dot(rd, uSide));
  vec3 inv = 1.0 / ld, t0 = (uLo - lo) * inv, t1 = (uHi - lo) * inv, tn = min(t0, t1);
  float tIn = max(max(max(tn.x, tn.y), tn.z), 0.0), tOut = length(vWorld - ro);
  vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  float sceneT = scene / max(dot(rd, fwd), 1e-3);
  // on the hit, march the whole box past a body's surface (a little lighter behind it), so the blast envelops whoever stands in it
  float tStop = uImp >= 0.0 ? tOut : min(tOut, sceneT);
  if (tStop <= tIn) discard;
  float dt = (tStop - tIn) / ${STEPS}.0;
  float t = tIn + dt * rnd(dot(floor(gl_FragCoord.xy), vec2(1.0, 517.0)), 3.0 + fract(uClock * 7.0));
  vec3 colr = vec3(0.0); float acc = 0.0, glow = 0.0, glowO = 0.0, hmin = 9.0;
  float imp = max(uImp, 0.0);
  vec3 hc = uChg >= 0.0 ? vec3(0.0) : headC(imp);
  float coreR = uChg >= 0.0 ? uR * (0.2 + 0.15 * uChg) : mix(uR * 0.5, max(uR1, uR) * 0.7, smoothstep(0.0, 0.04, imp));
  // (in flight the head is the ball piece's: no glow from the volume, which washed it out)
  float coreK = uChg >= 0.0 ? 0.5 + 0.4 * uChg : uImp < 0.0 ? 0.0 : exp(-imp / 0.07);
  // the light: high, a little left, from beyond the line (away from the camera), so rolls facing the camera shade grey
  vec3 lw = normalize(vec3(-0.35, 0.8, -0.55) * vec3(1.0, 1.0, sign(cameraPosition.z - uP.z + 1e-4)));
  vec3 L = vec3(dot(lw, uDir), lw.y, dot(lw, uSide));
  vec3 cream = vec3(1.04, 0.97, 0.87), grey = vec3(0.33, 0.32, 0.31);
  for (int i = 0; i < ${STEPS}; i++) {
    vec3 l = lo + ld * t, w = ro + rd * t;
    if (w.y > uFloorY) {
      vec3 cq = l - hc; cq.x *= l.x > hc.x ? 1.2 / uHS.x : 0.8 / uHS.y; cq.yz /= uHS.z;
      float cq2 = dot(cq, cq);
      glow += (1.0 - 0.6 * acc) * exp(-cq2 / (coreR * coreR)) * coreK * dt * 8.0;
      glowO += (1.0 - 0.7 * acc) * exp(-cq2 / (2.6 * coreR * coreR)) * coreK * dt * 4.0;
      hmin = min(hmin, sqrt(cq2) / uR);
      vec2 g = gas(l, w);
      if (g.x > 0.0) {
        float bl = gBlast, nn = gN;
        vec2 g2 = gas(l + L * 0.3, w + lw * 0.3);
        float facing = clamp((g.x - g2.x) * 4.0, -1.0, 1.0) * 0.5 + 0.5;
        // the rolls: lit where they face the light, grey in the troughs of the noise (a body, not a flat white fog)
        float lit = clamp(0.7 * facing - 0.45 * clamp(g2.x, 0.0, 1.0) + 1.6 * (nn - 0.4), 0.0, 1.0);
        vec3 c = mix(grey, cream, lit);
        c = mix(hotCol(g.y), c, smoothstep(0.15, 0.6, g.y));
        float a = (1.0 - exp(-g.x * mix(11.0, 7.0, bl) * dt)) * (t > sceneT ? 0.75 : 1.0);
        colr += (1.0 - acc) * a * c;
        acc += (1.0 - acc) * a;
        if (acc > 0.97) break;
      }
    }
    t += dt;
  }
  // the head's silhouette: a darker cool-grey rim where the ray only grazes the ball, so it reads on the pale sand
  float fk = uChg >= 0.0 ? 0.0 : 1.0 - smoothstep(0.0, 0.06, imp);
  float rimK = smoothstep(0.5, 0.85, hmin) * (1.0 - smoothstep(0.95, 1.25, hmin)) * fk;
  colr = mix(colr, vec3(0.26, 0.27, 0.29) * acc, 0.55 * rimK);
  // the heart: white-hot inside an orange-pink scalding glow
  glow = min(glow, 1.0); glowO = min(glowO, 1.0);
  colr += glowO * vec3(1.5, 0.62, 0.42) * (1.0 - 0.3 * acc) + glow * vec3(1.9, 1.6, 1.25) * (1.0 - 0.3 * acc);
  acc = max(acc, max(glow, glowO) * 0.85);
  // over a body in the blast, let a little of it show through (it stands in the steam, not under it)
  acc = min(acc, 0.94);
  // the damp the blast leaves on the stone, laid behind its front, drying from its edge
  float da = 0.0;
  if (uImp >= 0.0 && uR2 > 0.0 && ld.y < -1e-3) {
    float tF = (uFloorY - 0.02 - uP.y - lo.y) / ld.y;
    if (tF > tIn && tF < sceneT + 0.05 && tF < tOut) {
      vec3 l = lo + ld * tF;
      float rr = length(vec2(l.x - 0.3 * uR2, l.z)) / uR2;
      float laid = smoothstep(0.2 * uR2, -0.1 * uR2, l.x - gF);
      float dry = 1.0 - smoothstep(0.9, 3.0, imp + 1.2 * rr);
      float blot = fbm3(vec3(l.x * 1.6, uSalt, l.z * 1.6) + 5.0);
      da = smoothstep(1.05, 0.6, rr + 0.35 * (blot - 0.5)) * laid * dry * 0.3;
    }
  }
  colr += (1.0 - acc) * vec3(0.03, 0.026, 0.022) * da;
  acc += (1.0 - acc) * da;
  if (acc < 0.004) discard;
  fxColor = vec4(colr, acc);
}`;

class SteamVol {
  readonly mesh: THREE.Mesh;
  readonly u = {
    ...FX_U,
    uP: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(1, 0, 0) }, uSide: { value: new THREE.Vector3(0, 0, 1) },
    uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() },
    uClock: { value: 0 }, uR: { value: 0.3 }, uTail: { value: 1 }, uImp: { value: -1 }, uChg: { value: -1 }, uFloorY: { value: 0 }, uSalt: { value: 0 }, uFlown: { value: 0 },
    uR1: { value: 0.5 }, uR2: { value: 0 }, uR3: { value: 0 }, uHS: { value: new THREE.Vector3(1, 1, 1) },
    uT0: { value: new THREE.Vector4() }, uT1: { value: new THREE.Vector4() },
  };
  constructor() {
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, vertexShader: VOL_VERT, fragmentShader: VOL_FRAG, side: THREE.BackSide }));
    m.depthTest = false;
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.visible = false;
    this.mesh.name = 'missile.steam.gas';
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

// ---- the pieces (droplets in every mode; puffs, glows and threads for modes 1 and 2) --------------------------------

const P = { glow: 0, thread: 1, puff: 2, drop: 3, ball: 4 } as const;
const LAYERS = 4;
const L_HAZE = 0, L_PUFF = 1, L_CORE = 2, L_DROP = 3;
const CAP = 1500;
const FLOATS = 14;

const PVERT = /* glsl */ `
in vec3 aA, aB; in vec2 aC; in vec4 aW, aX;
out float vAlong, vAcross, vLen, vHalf, vViewZ;
out vec4 vW, vX; out vec3 vWp;
void main() {
  vec3 d = aB - aA; float len = length(d); vec3 dir = len > 1e-5 ? d / len : vec3(1.0, 0.0, 0.0);
  float H = aW.x;
  float along = mix(-H, len + H, aC.x);
  vec3 p = aA + dir * along;
  vec3 side = cross(dir, normalize(cameraPosition - p)); float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(0.0, 1.0, 0.0);
  vec3 wp = p + side * aC.y * H;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vAlong = along; vAcross = aC.y * H; vLen = len; vHalf = H; vViewZ = mv.z; vW = aW; vX = aX; vWp = wp;
  gl_Position = projectionMatrix * mv;
}`;

const PFRAG = /* glsl */ `
#include <packing>
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar, uT;
uniform sampler2D uSmoke;
${HASH}
${NOISE}
${SHEET_GLSL}
in float vAlong, vAcross, vLen, vHalf, vViewZ;
in vec4 vW, vX; in vec3 vWp;
out vec4 fxColor;
// 0 white-hot, 0.25 peach, 0.5 cream, 1 grey
vec3 steamCol(float h) {
  vec3 w = vec3(1.7, 1.5, 1.28), p = vec3(1.5, 0.72, 0.5), c = vec3(1.04, 0.97, 0.87), g = vec3(0.4, 0.4, 0.41);
  h = clamp(h, 0.0, 1.0);
  if (h < 0.25) return mix(w, p, h / 0.25);
  if (h < 0.5) return mix(p, c, (h - 0.25) / 0.25);
  return mix(c, g, (h - 0.5) / 0.5);
}
void main() {
  float kind = vX.x, age = vX.y, heat = vX.z, ex = vX.w;
  float k = vW.y, seed = vW.w, H = vHalf;
  vec4 c = vec4(0.0);
  if (kind > 1.5 && kind < 2.5) {
    // a painted puff laid along the piece, its front at a, trailing back to b: the flipbook's light shades it
    vec2 q = vec2(vAcross / H * 0.5 + 0.5, clamp((vAlong + H) / (vLen + 2.0 * H), 0.0, 1.0));
    if (fract(seed * 0.618) > 0.5) q.x = 1.0 - q.x;
    float lum = flipbook(uSmoke, q, 0.0, fract(age + seed * 0.07), 4.0, 1.0).r, m = smoothstep(0.04, 0.6, lum);
    vec3 col = mix(steamCol(0.95), steamCol(0.5), smoothstep(0.25, 0.85, lum));
    col = mix(steamCol(heat), col, smoothstep(0.15, 0.55, heat));
    float fade = smoothstep(0.0, 0.06, age) * (1.0 - smoothstep(0.7, 1.0, age));
    float a = m * fade * 0.8 * k;
    c = vec4(col * a, a);
  } else {
    float o = vAlong < 0.0 ? -vAlong : max(vAlong - vLen, 0.0);
    float r = length(vec2(vAcross, o)), s = r / H;
    if (s >= 1.0) discard;
    if (kind < 0.5) {
      // a soft glow or haze: heat's colour, ex the share that covers (alpha), the rest added light; a haze (ex > 1.5, covering ex - 1)
      // broken by noise so it never reads as a disc
      float g = max(0.0, (exp(-s * s * 3.0) - 0.05) / 0.95);
      vec3 col = steamCol(heat);
      if (ex > 1.5) {
        // rolls: grey in the noise's troughs, cream on its crests, the whole broken so it never reads as a disc
        float nz = fbm3(vec3(vWp.xz * 1.3, seed * 0.11 + uT * 0.6) + vec3(0.0, vWp.y * 0.8, 0.0));
        g *= smoothstep(0.12, 0.6, nz + 0.3 * (1.0 - s));
        col = mix(steamCol(0.95), col, smoothstep(0.4, 0.75, nz));
      }
      c.rgb = col * g * k;
      c.a = g * (ex > 1.5 ? ex - 1.0 : ex) * k;
    } else if (kind < 1.5) {
      // a thread of vapour: soft, cream in the middle, grey at its edge
      float g = max(0.0, (exp(-s * s * 2.2) - 0.1) / 0.9);
      float nz = vnoise3(vec3(vWp * 3.0 + seed + vec3(0.0, uT * 1.5, 0.0)));
      float tex = 0.7 + 0.5 * nz;
      vec3 col = mix(steamCol(heat), steamCol(0.9), max(smoothstep(0.35, 0.95, s), 0.6 * smoothstep(0.55, 0.25, nz)));
      float a = g * 0.75 * tex * k;
      c = vec4(col * a, a);
    } else if (kind > 3.5) {
      // the ball: compressed steam seen as a body (lit cream on top, cool grey on its grazing underside, its surface
      // roiling and streaming back), with one broad, off-centre opening in it onto the scalding heart: a bank of
      // orange-pink with a smaller warm-white patch overlapping it, big enough to read at the far camera
      float z = sqrt(max(0.0, 1.0 - s * s));
      vec2 pq = vec2((vAlong - 0.5 * vLen) / (0.5 * vLen + H), vAcross / H);
      float roil = fbm3(vec3(pq * 2.2 + vec2(uT * 0.5, 0.0), uT * 0.9 + seed));
      float edge = 1.0 - smoothstep(0.7 + 0.25 * (roil - 0.5), 1.0, s);
      float lum = clamp(0.1 + 0.8 * z + 0.6 * (roil - 0.5) - 0.35 * pq.y, 0.0, 1.0);
      vec3 steam = mix(vec3(0.17, 0.18, 0.21), vec3(1.04, 0.98, 0.9), lum);
      // the heat glows from within: a soft pink-white core toward the nose, seen most where the roiling steam is thinnest
      vec2 dq = (pq - vec2(-0.3, 0.0)) / vec2(0.75, 0.6);
      float g = exp(-dot(dq, dq) * 1.4) * clamp(0.8 + 0.9 * (0.5 - roil), 0.0, 1.0);
      steam = mix(steam, vec3(1.25, 0.34, 0.3), clamp(1.3 * g, 0.0, 0.95) * ex);
      steam = mix(steam, vec3(1.7, 1.5, 1.3), 0.8 * g * g * g * ex);
      float a = edge * k;
      c = vec4(steam * a, a);
    } else {
      // a boiling droplet: a fine bright streak, brightest at its head, with a thin dark rim so it reads on pale stone
      float v = vLen > 1e-4 ? clamp(vAlong / vLen, 0.0, 1.0) : 1.0;
      float head = 0.35 + 0.65 * v * v;
      float g = exp(-s * s * 6.0), rim = exp(-s * s * 2.0);
      c.rgb = (steamCol(heat) * g * 1.3 + vec3(0.12, 0.1, 0.09) * (rim - g)) * head * k;
      c.a = rim * 0.85 * head * k;
    }
  }
  if (c.a < 0.003 && c.r + c.g + c.b < 0.003) discard;
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  // haze and puffs over a body stay drawn over it a little way behind its surface (it stands in the steam)
  float soft = kind < 0.5 || (kind > 1.5 && kind < 2.5) ? 1.0 : 0.25;
  fxColor = c * clamp((scene + vViewZ + 0.8 * (soft - 0.25)) / 0.25, 0.0, 1.0);
}`;

class Pieces {
  readonly mesh: THREE.Mesh;
  readonly u: { uT: THREE.IUniform<number> };
  private a = new Float32Array(CAP * LAYERS * 4 * 3); private b = new Float32Array(CAP * LAYERS * 4 * 3);
  private w = new Float32Array(CAP * LAYERS * 4 * 4); private x = new Float32Array(CAP * LAYERS * 4 * 4);
  private lay = Array.from({ length: LAYERS }, () => new Float32Array(CAP * FLOATS));
  private cnt = new Array<number>(LAYERS).fill(0);
  constructor() {
    const N = CAP * LAYERS, g = new THREE.BufferGeometry(), c = new Float32Array(N * 4 * 2), idx = new Uint32Array(N * 6);
    for (let i = 0; i < N; i++) {
      c.set([0, -1, 1, -1, 1, 1, 0, 1], i * 8);
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 4 * 3), 3));
    g.setAttribute('aA', new THREE.BufferAttribute(this.a, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aB', new THREE.BufferAttribute(this.b, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aC', new THREE.BufferAttribute(c, 2));
    g.setAttribute('aW', new THREE.BufferAttribute(this.w, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aX', new THREE.BufferAttribute(this.x, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.u = { uT: { value: 0 } };
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...FX_U, ...this.u, uSmoke: { value: FIRE_TEX.smokeburn } }, vertexShader: PVERT, fragmentShader: PFRAG, side: THREE.DoubleSide }));
    m.depthTest = false;
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.name = 'missile.steam';
  }
  begin(): void { this.cnt.fill(0); }
  /** One piece: p to q (a dot if they meet), `half` its half-width, `k` its strength. */
  seg(layer: number, p: V3, q: V3, half: number, k: number, seed: number, kind: number, age: number, heat: number, ex: number): void {
    const n = this.cnt[layer];
    if (n >= CAP || k <= 0.003 || half <= 0) return;
    this.lay[layer].set([p[0], p[1], p[2], q[0], q[1], q[2], half, k, 0, seed % 1000, kind, age, heat, ex], n * FLOATS);
    this.cnt[layer] = n + 1;
  }
  end(): void {
    let o = 0;
    for (let l = 0; l < LAYERS; l++) {
      const src = this.lay[l];
      for (let i = 0; i < this.cnt[l]; i++, o++) {
        const f = i * FLOATS;
        for (let v = 0; v < 4; v++) {
          const j = o * 4 + v;
          this.a.set(src.subarray(f, f + 3), j * 3); this.b.set(src.subarray(f + 3, f + 6), j * 3);
          this.w.set(src.subarray(f + 6, f + 10), j * 4); this.x.set(src.subarray(f + 10, f + 14), j * 4);
        }
      }
    }
    const g = this.mesh.geometry;
    for (const k of ['aA', 'aB', 'aW', 'aX']) g.attributes[k].needsUpdate = true;
    g.setDrawRange(0, o * 6);
    this.mesh.visible = o > 0;
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

const smooth = (e0: number, e1: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const add = (p: V3, d: V3, s: number): V3 => [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s];

/** A ball's frame and timing at one moment. */
interface Ball {
  r: MissileRec; n: number; R: number; sp: number; dir: V3; side: V3;
  /** s since it left; s it flew (to the end, or now); s since it ended (-1 in flight). */
  tau: number; fl: number; imp: number;
  head: V3; tail: number; fy: number;
  rg: [number, number, number];
}

export class SteamBoulder implements MissileLook {
  readonly group = new THREE.Group();
  readonly after = 3.2;
  private B = new Pieces();
  private vols: SteamVol[] = [];
  private jolt = new THREE.Vector3();
  private hits: { t: number; n: number; ux: number; uz: number }[] = [];

  constructor(private heightAt: HeightAt) {
    this.group.add(this.B.mesh);
    for (let i = 0; i < MAX_VOL; i++) { const v = new SteamVol(); this.vols.push(v); this.group.add(v.mesh); }
  }

  private at(r: MissileRec, s: number): V3 {
    const x = r.x0 + r.vx * s, z = r.z0 + r.vz * s;
    return [x, this.heightAt(x, z) + r.y, z];
  }

  update(td: number, rocks: readonly MissileRec[], charges: readonly ChargeRec[], lights: SpellLights | null): void {
    const mode = Math.round(K.k.uKMode.v);
    this.B.begin(); this.B.u.uT.value = td;
    this.hits.length = 0;
    let vi = 0;
    for (const r of rocks) {
      const tau = td - r.t0;
      if (tau < 0) continue;
      const tEnd = r.end - r.t0, fl = Math.min(tau, tEnd), imp = r.end === Infinity ? -1 : td - r.end;
      if (imp > this.after) continue;
      const sp = Math.hypot(r.vx, r.vz) || 1, dir: V3 = [r.vx / sp, 0, r.vz / sp], side: V3 = [-dir[2], 0, dir[0]];
      const n = r.n, R = r.r * 0.95 * K.k.uKSize.v;
      const head = this.at(r, fl);
      // a long tail: every rock flies at the sim's one speed, so its length is set here, cut to the distance flown
      const tail = Math.min(sp * fl, (2.6 + 1.2 * n) * K.k.uKTail.v);
      const b: Ball = { r, n, R, sp, dir, side, tau, fl, imp, head, tail, fy: this.heightAt(head[0], head[2]), rg: ringsOf(r) };
      if (imp >= 0) this.hits.push({ t: r.end, n: b.rg[2], ux: dir[0], uz: dir[2] });
      if (mode === 0) { if (vi < MAX_VOL) this.volBall(this.vols[vi++], b, td); this.headGlow(b, td, false); }
      else if (mode === 1) this.puffBall(b, td);
      else this.threadBall(b, td);
      this.flightDrops(b);
      if (imp >= 0) this.blastDrops(b);
      if (imp >= 0 && K.k.uKRings.v > 0.5) this.ringLines(b);
      const Lk = K.k.uKLight.v;
      if (imp < 0) lights?.add(head[0], head[1], head[2], 0xffc8a0, (1.5 + 1.2 * n) * Lk, 3 + 0.6 * n);
      else if (imp < 0.8) {
        const [r1, r2, r3] = b.rg, f = add(head, dir, 0.3 * r2);
        if (imp < 0.3) lights?.add(head[0], head[1], head[2], 0xffe2c4, (6 + 8 * r1) * Math.exp(-imp / 0.07) * Lk, r1 + 2);
        lights?.add(f[0], f[1], f[2], 0xffd8b8, (2 + 1.5 * r3) * Math.exp(-imp / 0.3) * Lk, r3 + 1.5);
      }
    }
    for (const c of charges) {
      const dir: V3 = [c.ax, 0, c.az], R = c.r * 0.95 * K.k.uKSize.v, p: V3 = [c.x, c.y, c.z];
      if (mode === 0) { if (vi < MAX_VOL) this.volCharge(this.vols[vi++], p, dir, R, c, td); }
      else this.chargePieces(p, R, c, td);
      lights?.add(c.x, c.y, c.z, 0xffc8a0, (0.8 + 2.5 * c.k) * K.k.uKLight.v, 3);
    }
    for (let i = vi; i < MAX_VOL; i++) this.vols[i].mesh.visible = false;
    this.B.end();
  }

  /** Debug (knob rings): the sim's three rings as lines on the floor. */
  private ringLines(b: Ball): void {
    const { r, head, dir } = b, fy = b.fy + 0.04;
    b.rg.forEach((rad, i) => {
      const c = add(head, dir, i === 0 ? 0 : 0.3 * rad), M = 64;
      for (let s = 0; s < M; s++) {
        const a0 = (s / M) * 6.2832, a1 = ((s + 1) / M) * 6.2832;
        this.B.seg(L_DROP, [c[0] + Math.cos(a0) * rad, fy, c[2] + Math.sin(a0) * rad], [c[0] + Math.cos(a1) * rad, fy, c[2] + Math.sin(a1) * rad], 0.06, 1, r.seed + i * 100 + s, P.drop, 0, 0.2 + 0.3 * i, 0);
      }
    });
  }

  /** The direction off the flight (round the end, crowded forward: u in -1..1), and how far the outer ring is that way. */
  private ringRay(b: Ball, u: number, r3: number): { ud: V3; far: number } {
    const { dir, side } = b, phi = Math.sign(u) * Math.pow(Math.abs(u), 1.5) * Math.PI, c = Math.cos(phi), s = Math.sin(phi);
    const a = 0.3 * r3;
    return { ud: [dir[0] * c + side[0] * s, 0, dir[2] * c + side[2] * s], far: a * c + Math.sqrt(Math.max(0, r3 * r3 - a * a * s * s)) };
  }

  // ---- mode 0 ----

  private volBall(v: SteamVol, b: Ball, td: number): void {
    const u = v.u, { R, imp, head, dir, side, r } = b;
    const [r1, r2, r3] = b.rg;
    u.uR1.value = r1; u.uR2.value = r2; u.uR3.value = r3;
    if (imp >= 0) u.uHS.value.set(0.6, 0.9, 1.25);
    else { const k = smooth(0, 0.07, b.tau); u.uHS.value.set(0.8 + 0.15 * k, 0.8 + 1.0 * k, 1.15 - 0.27 * k); }
    u.uFlown.value = b.fl * b.sp;
    u.uP.value.set(head[0], head[1], head[2]); u.uDir.value.set(dir[0], 0, dir[2]); u.uSide.value.set(side[0], 0, side[2]);
    u.uR.value = R; u.uTail.value = Math.max(0.05, b.tail); u.uImp.value = imp; u.uChg.value = -1; u.uClock.value = td;
    u.uSalt.value = (r.seed % 97) * 0.37;
    u.uFloorY.value = b.fy + 0.02;
    let lox = -(Math.min(b.tail * 1.2, b.fl * b.sp) + R * 1.4);
    const T = [u.uT0.value, u.uT1.value];
    for (let i = 0; i < 2; i++) {
      const h = r.through[i];
      if (!h) { T[i].set(0, 0, 0, 0); continue; }
      const dx = h.x - head[0], dz = h.z - head[2], ua = dx * dir[0] + dz * dir[2], za = dx * side[0] + dz * side[2];
      T[i].set(ua, za, td - h.t, 1);
      lox = Math.min(lox, ua - R * 2);
    }
    const hit = imp >= 0, Ro = Math.max(r2, r3);
    if (hit) lox = Math.min(lox, -0.75 * Ro - R, -1.2 * r1 - R);
    const zw = hit ? Math.max(R * 3.6, Ro * 1.06, r1 * 1.3) : R * 2.2;
    u.uLo.value.set(lox, b.fy - head[1], -zw);
    // (on a hit the box clears the billow's running head: it reaches past the jet by about its own size)
    u.uHi.value.set(hit ? Math.max(1.4 * Ro + R, 1.6 * r1 + R, 1.3 * r2 + 1.3 * (0.52 + 0.17 * r2)) + 0.3 : R * 2.0, R * 2.2 + (hit ? 3.0 + 0.7 * r2 + r1 : 0), zw);
    v.mesh.visible = true;
  }

  private volCharge(v: SteamVol, p: V3, dir: V3, R: number, c: ChargeRec, td: number): void {
    const u = v.u;
    u.uP.value.set(p[0], p[1], p[2]); u.uDir.value.set(dir[0], 0, dir[2]); u.uSide.value.set(-dir[2], 0, dir[0]);
    u.uR.value = R; u.uTail.value = 0.05; u.uImp.value = -1; u.uChg.value = c.k; u.uClock.value = td; u.uSalt.value = c.seat * 3.1;
    u.uR2.value = 0; u.uR3.value = 0; u.uHS.value.set(1, 1, 1); u.uFlown.value = 0;
    u.uT0.value.set(0, 0, 0, 0); u.uT1.value.set(0, 0, 0, 0);
    const fy = this.heightAt(p[0], p[2]);
    u.uFloorY.value = fy + 0.02;
    u.uLo.value.set(-R * 1.4, Math.max(fy - p[1], -R * 1.4), -R * 1.4); u.uHi.value.set(R * 1.4, R * 1.6, R * 1.4);
    v.mesh.visible = true;
  }

  // ---- modes 1 and 2: the head ----

  /** The hot head: a ball of compressed steam round an orange-pink glow and a white-hot heart (gone in a flash on the hit). */
  private headGlow(b: Ball, td: number, puffs: boolean): void {
    const { r, R, dir, imp, head } = b;
    if (imp > 0.08) return;
    const k = imp < 0 ? 1 : 1 - imp / 0.08, st = smooth(0, 0.07, b.tau);
    // stretched back with speed (squashed round out of the charge); its warm light on what's round it
    const Rb = R * 1.45 * (1.1 - 0.15 * st), back = add(head, dir, -R * 0.9 * st);
    this.B.seg(L_HAZE, add(head, dir, R * 0.2), back, Rb * 1.8, 0.22 * k, r.seed, P.glow, 0, 0.26, 0.05);
    this.B.seg(L_CORE, add(head, dir, R * 0.1), back, Rb, k, r.seed, P.ball, 0, 0, 1);
    if (!puffs) return;
    // churning puffs on the head, renewed a dozen times a second
    const f = Math.floor(td * 12);
    for (let j = 0; j < 4; j++) {
      const sd = r.seed * 0.17 + j * 5.3 + f * 1.7, ang = hash(sd) * 6.2832;
      const o: V3 = [b.side[0] * Math.cos(ang) * R * 0.35, Math.sin(ang) * R * 0.3, b.side[2] * Math.cos(ang) * R * 0.35];
      const p = add(head, o, 1);
      this.B.seg(L_PUFF, add(p, dir, R * 0.4), add(p, dir, -R * 1.1), R * 0.85, 0.8 * k, sd, P.puff, hash(sd + 1), 0.45, 0);
    }
  }

  // ---- mode 1 ----

  private puffBall(b: Ball, td: number): void {
    const { r, n, R, sp, dir, side, tau, fl, imp } = b, up: V3 = [0, 1, 0];
    this.headGlow(b, td, true);
    // puffs shed off the head: born on it, keeping a tenth of its speed (so they lie where it passed), streaked back,
    // shrinking and greying down the tail; never rising
    const rate = 60 + 14 * n, keep = 0.1, life = b.tail / ((1 - keep) * sp) + 0.02;
    const k0 = Math.max(0, Math.floor((tau - life) * rate)), k1 = Math.floor(fl * rate);
    for (let k = k0; k <= k1; k++) {
      const ts = k / rate, a = tau - ts;
      if (a < 0 || a > life || ts > fl) continue;
      const q = a / life, sd = r.seed * 0.13 + k * 7.77;
      const ang = hash(sd) * 6.2832, rad = R * 0.45 * hash(sd + 1) * (1 + 0.6 * q);
      let p = this.at(r, ts);
      p = add(add(add(p, side, Math.cos(ang) * rad), up, Math.sin(ang) * rad * 0.6), dir, sp * keep * a);
      const len = R * (1.4 + 1.6 * (1 - q)) * (0.8 + 0.4 * hash(sd + 2)), half = R * (0.95 * Math.pow(1 - q, 1.1) + 0.1);
      const fade = (1 - smooth(0.6, 1, q)) * (imp < 0 ? 1 : Math.exp(-imp / 0.25));
      this.B.seg(L_PUFF, add(p, dir, R * 0.3), add(p, dir, -len), half, fade, sd, P.puff, (a * 1.5 + hash(sd + 3)) % 1, 0.3 + 0.6 * q, 0);
    }
    if (imp >= 0) this.puffBlast(b);
    for (const h of r.through) this.passPuffs(b, h);
  }

  /**
   * Mode 1's blast: puffs thrown from the end on along the flight to their own spots over the splash (crowded forward and
   * near the end, thinner out to the outer ring), streaked while they run, then swelling, rising and thinning.
   */
  private puffBlast(b: Ball): void {
    const { r, R, dir, imp, head, fy } = b, [r1, r2, r3] = b.rg;
    const m = Math.round(12 + 6 * r2 + 3 * r3);
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.71 + j * 13.1, t = imp - hash(sd) * 0.08, life = 1.0 + 0.6 * hash(sd + 1);
      if (t < 0 || t > life) continue;
      const q = t / life, outer = hash(sd + 7) < 0.3;
      const u0 = hash(sd + 3) * 2 - 1, { ud, far } = this.ringRay(b, Math.sign(u0) * Math.pow(Math.abs(u0), outer ? 1 : 1.5), outer ? r3 : r2 * 1.15);
      const f = outer ? 0.55 + 0.4 * hash(sd + 2) : 0.1 + 0.8 * Math.pow(hash(sd + 2), 1.2), out = f * far;
      const lift = 0.5 * smooth(0.2, 1.4, t) * (0.6 + t);
      const tgt: V3 = [head[0] + ud[0] * out, fy + 0.25 + 0.3 * hash(sd + 5) + lift, head[2] + ud[2] * out];
      const src: V3 = add(head, dir, -0.1 * r2 * hash(sd + 4));
      const dx = tgt[0] - src[0], dy = tgt[1] - src[1], dz = tgt[2] - src[2], dl = Math.hypot(dx, dy, dz) || 1;
      const vd: V3 = [dx / dl, dy / dl, dz / dl], e = 1 - Math.exp(-t / 0.09);
      const p = add(add(src, vd, dl * e), dir, 0.4 * t);
      const run = Math.exp(-t / 0.12), size = (outer ? 0.22 * r3 : 0.36 * r2) * (0.6 + 0.7 * smooth(0, 0.8, t)) + R * 0.2;
      const len = size * (0.4 + 2.2 * run);
      this.B.seg(outer ? L_HAZE : L_PUFF, add(p, dir, size * 0.3), add(p, vd, -len), size, (1 - smooth(0.55, 1, q)) * (outer ? 0.7 : 1), sd, P.puff, (t * 0.8 + hash(sd + 6)) % 1, 0.05 + 0.5 * smooth(0, 0.3, t) + 0.3 * q, 0);
    }
    if (imp < 0.25) {
      const g = add(head, dir, 0.3 * r1 * (1 - Math.exp(-imp / 0.08)));
      this.B.seg(L_CORE, g, g, Math.max(R * 1.6, r1 * 1.4) * (1 + 1.5 * imp), 0.8 * Math.exp(-imp / 0.07), r.seed, P.glow, 0, 0.05, 0.35);
    }
  }

  /** A charged ball going through a body: puffs torn forward round it. */
  private passPuffs(b: Ball, h: MissileRec['through'][number]): void {
    const { r, n, R, dir, side } = b, t0 = b.tau - (h.t - r.t0);
    if (t0 < 0 || t0 > 0.8) return;
    const p0: V3 = [h.x, this.heightAt(h.x, h.z) + r.y, h.z];
    for (let j = 0; j < 6 + 2 * n; j++) {
      const sd = r.seed * 0.37 + h.who * 11 + j * 9.3, t = t0 - hash(sd) * 0.04, life = 0.5 + 0.3 * hash(sd + 1);
      if (t < 0 || t > life) continue;
      const q = t / life, th = (hash(sd + 2) - 0.5) * 1.8;
      const vd: V3 = [dir[0] * Math.cos(th) + side[0] * Math.sin(th), (hash(sd + 3) - 0.2) * 0.6, dir[2] * Math.cos(th) + side[2] * Math.sin(th)];
      const p = add(add(p0, vd, 1.2 * (1 - Math.exp(-t / 0.1))), [0, 1, 0], 0.3 * t);
      this.B.seg(L_PUFF, add(p, vd, R * 0.2), add(p, vd, -R * 1.2), R * (0.6 + 0.5 * q), 1 - smooth(0.5, 1, q), sd, P.puff, q, 0.2 + 0.6 * q, 0);
    }
  }

  // ---- mode 2 ----

  private threadBall(b: Ball, td: number): void {
    const { r, n, R, sp, side, fl, imp } = b, up: V3 = [0, 1, 0];
    this.headGlow(b, td, false);
    const fade = imp < 0 ? 1 : Math.exp(-imp / 0.2);
    if (fade > 0.02) {
      // threads of vapour left where the ball passed (an afterimage, fixed in the world): offset round the line, pulled in
      // to nothing toward the tail's end, drifting a little wider as they age; never rising
      const m = 6 + 2 * n, Lt = b.tail / sp, M = 14;
      for (let j = 0; j < m; j++) {
        const th0 = hash(r.seed + j * 3.1) * 6.2832, rho0 = R * (0.2 + 0.65 * hash(r.seed + j * 3.7));
        let prev: V3 | null = null;
        for (let i = 0; i <= M; i++) {
          const dl = Lt * (i / M), tb = fl - dl;
          if (tb < 0) break;
          const q = i / M, base = this.at(r, tb);
          const th = th0 + tb * 3 + Math.sin(tb * 17 + j) * 0.5 * q;
          const rho = rho0 * Math.pow(1 - q, 0.8) + R * 0.35 * q * (1 - q);
          const p = add(add(base, side, Math.cos(th) * rho), up, Math.sin(th) * rho * 0.7);
          if (prev) this.B.seg(L_PUFF, prev, p, R * (0.38 * (1 - q) + 0.05), fade * (1 - 0.6 * q), r.seed + j, P.thread, 0, 0.35 + 0.6 * q, 0);
          prev = p;
        }
      }
    }
    if (imp >= 0) this.threadBlast(b);
  }

  /** Mode 2's blast: threads of steam flung on along the flight out over the splash, over a low haze that rises and thins. */
  private threadBlast(b: Ball): void {
    const { r, R, dir, imp, head, fy } = b, [r1, r2, r3] = b.rg;
    // streamers: crowded forward, each curling off its own way as it runs (no straight radial spikes), its running head
    // the widest part (steam expanding as it goes), slowing, then lifting and thinning
    const m = Math.round(8 + 3 * r2 + 1.5 * r3), N = 10;
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.53 + j * 17.3, life = 0.55 + 0.35 * hash(sd);
      if (imp > life) continue;
      const u0 = hash(sd + 1) * 2 - 1, { ud, far } = this.ringRay(b, Math.sign(u0) * Math.pow(Math.abs(u0), 2.2), r3);
      const sdir: V3 = [-ud[2], 0, ud[0]];
      const S = far * (0.55 + 0.4 * hash(sd + 3)), q = imp / life, el = 0.05 + 0.2 * hash(sd + 2);
      const curl = (hash(sd + 4) - 0.5) * 0.7, wob = 0.08 * S * (0.5 + hash(sd + 5));
      let prev: V3 | null = null;
      for (let i = 0; i <= N; i++) {
        const t = Math.max(0, imp - 0.16 * (i / N));
        const e = 1 - Math.exp(-t / 0.1);
        const side = curl * S * e * e + wob * Math.sin(e * 5 + hash(sd + 6) * 6.3 + imp * 3);
        const p: V3 = [head[0] + ud[0] * S * e + sdir[0] * side, fy + (head[1] - fy) * Math.exp(-t / 0.15) + el * S * e * (1 - e) + 0.5 * t * t, head[2] + ud[2] * S * e + sdir[2] * side];
        if (prev) {
          const w = (R * 0.3 + 0.13 * r2) * (0.35 + 0.9 * (1 - i / N)) * (1 + 0.6 * smooth(0, 0.5, imp)) * (1 - 0.3 * q);
          this.B.seg(L_PUFF, prev, p, w, 1 - smooth(0.5, 1, q), sd, P.thread, 0, 0.08 + 0.6 * q + 0.03 * i, 0);
        }
        prev = p;
      }
    }
    // the haze: soft broken patches laid behind the front along the blast's own rays (crowded forward), the reduced ring
    // densest, rising and thinning
    const mh = Math.round(8 + 3 * r2 + 1.5 * r3);
    for (let j = 0; j < mh; j++) {
      const sd = r.seed * 0.29 + j * 6.1, outer = j % 3 === 2, t = imp - 0.05 - 0.15 * hash(sd), life = 1.0 + 0.5 * hash(sd + 1);
      if (t < 0 || t > life) continue;
      const u0 = hash(sd + 2) * 2 - 1, { ud, far } = this.ringRay(b, Math.sign(u0) * Math.pow(Math.abs(u0), 1.5), outer ? r3 : r2);
      const out = far * (outer ? 0.6 : 0.2 + 0.5 * hash(sd + 3)) * (1 - Math.exp(-t / 0.1));
      const q = t / life, size = (outer ? 0.4 * r3 : 0.55 * r2) * (0.6 + 0.6 * smooth(0, 0.8, t));
      const p: V3 = [head[0] + ud[0] * out, fy + 0.3 + 0.5 * smooth(0.2, 1.4, t) * (0.6 + t), head[2] + ud[2] * out];
      this.B.seg(L_HAZE, add(p, ud, size * 0.35), add(p, ud, -size * 0.45), size, (1 - smooth(0.5, 1, q)) * (outer ? 0.5 : 0.85), sd, P.glow, q, 0.5 + 0.3 * q, 1.85);
    }
    if (imp < 0.25) {
      const g = add(head, dir, 0.3 * r1 * (1 - Math.exp(-imp / 0.08)));
      this.B.seg(L_CORE, g, g, Math.max(R * 1.6, r1 * 1.4) * (1 + 1.5 * imp), 0.8 * Math.exp(-imp / 0.07), r.seed, P.glow, 0, 0.05, 0.35);
    }
  }

  // ---- shared ----

  /** Boiling droplets flung off the head in flight: they lag it, fly out sideways and fall. */
  private flightDrops(b: Ball): void {
    const { r, n, R, sp, dir, side, tau, fl } = b;
    const rate = (8 + 3 * n) * K.k.uKDrops.v, life = 0.35;
    if (rate <= 0) return;
    for (let k = Math.max(0, Math.floor((tau - life) * rate)); k <= Math.floor(fl * rate); k++) {
      const ts = (k + 0.7 * hash(r.seed + k * 1.3)) / rate, sd = r.seed * 0.91 + k * 3.3, lf = life * (0.5 + 0.5 * hash(sd)), a = tau - ts;
      if (a < 0 || a > lf || ts > fl) continue;
      const ang = hash(sd + 1) * 6.2832, lat = 1.0 + 2.6 * hash(sd + 2), fwd = sp * (0.35 + 0.3 * hash(sd + 3));
      const v: V3 = [dir[0] * fwd + side[0] * Math.cos(ang) * lat, Math.sin(ang) * lat * 0.6 + 0.6, dir[2] * fwd + side[2] * Math.cos(ang) * lat];
      const p0 = add(this.at(r, ts), [Math.cos(ang) * side[0], Math.sin(ang) * 0.6, Math.cos(ang) * side[2]], R * 0.75);
      const pos = (t: number): V3 => [p0[0] + v[0] * t, p0[1] + v[1] * t - 0.5 * G * t * t, p0[2] + v[2] * t];
      const p1 = pos(a), pp = pos(Math.max(0, a - 0.018));
      if (p1[1] < this.heightAt(p1[0], p1[2])) continue;
      const qq = a / lf;
      this.B.seg(L_DROP, pp, p1, 0.025 + 0.012 * hash(sd + 4), 1 - smooth(0.7, 1, qq), sd, P.drop, qq, 0.1 + 0.4 * qq, 0);
    }
  }

  /** The blast's droplets: thrown on from the end over the splash in low arcs, gone where they land. */
  private blastDrops(b: Ball): void {
    const { r, imp, head, fy } = b, r3 = b.rg[2];
    const m = Math.round((6 + 4 * r3) * K.k.uKDrops.v);
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.63 + j * 7.9, t = imp - 0.05 * hash(sd);
      const tf = 0.16 + 0.2 * hash(sd + 1);
      if (t < 0 || t > tf) continue;
      const { ud, far } = this.ringRay(b, hash(sd + 3) * 2 - 1, r3);
      const dist = far * (0.3 + 0.7 * Math.sqrt(hash(sd + 4))), peak = 0.25 + 0.5 * hash(sd + 5);
      const pos = (s: number): V3 => {
        const k = Math.min(1, s / tf);
        return [head[0] + ud[0] * dist * k, fy + (head[1] - fy) * (1 - k) + 4 * peak * k * (1 - k), head[2] + ud[2] * dist * k];
      };
      this.B.seg(L_DROP, pos(Math.max(0, t - 0.02)), pos(t), 0.025 + 0.012 * hash(sd + 6), 1 - smooth(0.8, 1, t / tf), sd, P.drop, t / tf, 0.05 + 0.4 * (t / tf), 0);
    }
  }

  /** Modes 1 and 2 charging: a ball of steam churning at the staff, a white-hot heart in it. */
  private chargePieces(p: V3, R: number, c: ChargeRec, td: number): void {
    const Rc = R * (0.35 + 0.65 * c.k), sd = c.seat * 31.7;
    this.B.seg(L_PUFF, p, p, Rc * 1.2, 0.8, sd, P.glow, 0, 0.55, 0.7);
    this.B.seg(L_CORE, p, p, Rc * 0.6, 1, sd, P.glow, 0, 0.1, 0.5);
    for (let j = 0; j < 5 + c.n; j++) {
      const s2 = sd + j * 3.9, q = (td * 2.5 + hash(s2)) % 1, a = hash(s2 + 1) * 6.2832 + td * 4;
      const o: V3 = [Math.cos(a), 0.2, Math.sin(a)], b0 = add(p, o, Rc * 0.5), e = add(b0, o, Rc * 0.6);
      this.B.seg(L_PUFF, b0, e, Rc * 0.6 * (1 - 0.4 * q), 0.8, s2 + Math.floor(td * 2.5 + hash(s2)), P.puff, q, 0.4 + 0.3 * q, 0);
    }
  }

  shake(t: number): THREE.Vector3 | null {
    this.jolt.set(0, 0, 0);
    for (const h of this.hits) {
      const s = t - h.t;
      if (s < 0 || s > 0.3 || h.n < 2) continue;
      const a = Math.min(0.06, 0.014 * (h.n - 1.6)) * Math.exp(-s / 0.07) * Math.cos(s * 70);
      this.jolt.x += h.ux * a; this.jolt.z += h.uz * a;
    }
    return this.jolt;
  }

  reset(): void { this.B.begin(); this.B.end(); for (const v of this.vols) v.mesh.visible = false; this.hits.length = 0; }
  dispose(): void { this.B.dispose(); for (const v of this.vols) v.dispose(); }
}
