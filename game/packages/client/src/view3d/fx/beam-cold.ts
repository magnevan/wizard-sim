/**
 * Cold carried on Arcane's beam (Arcane + Cold: a freezing beam; it chills what it holds, and a frozen body shatters).
 * Round combo-5 (docs/reference/spell-critiques/2026-12-01-codex-beam-cold-2.md). Concept
 * docs/reference/spell-concepts/beams/beam-cold-1.jpg, idea 1 (a narrow pale-cyan beam with a white core, frost forming
 * along its edges and torn off as glittering flakes, cold mist sinking to the floor) with a rime line on the paving;
 * Cold's card in docs/systems/spell-look.md.
 *
 * The user on the combo-4 build (a hairline of light with frost feathers on fixed roots): "static ice crystals looks
 * ridiculous on a beam. Center just looks solid instead of any sort of interesting dynamic effect"; on the rod before
 * it: "a solid ice sword". So nothing on the beam is static and nothing is an ice object: the beam is freezing cold in
 * motion.
 *
 * - **The stream** (ColdVolume, ray-marched like the Fire beam's gas): one continuous jet of freezing vapour, white and
 *   pale cyan thinning to steel blue at its torn edges, its noise streaming out along it in helical streaks; crests of
 *   energy race out from the staff at 14 u/s (spaced unevenly, about every 1.7 u), the jet swelling with each crest and
 *   narrowing between, its core white where a crest passes and dark steel between. A cold star at the staff; a head of
 *   vapour leads it out at the launch; frost vapour wraps the body it holds, growing over a third of a second.
 * - **Particles:** frost torn off the jet's edge, carried along it, tumbling and sinking; a little sinking mist; at the
 *   hit, snow powder and a few slivers; at the launch, a burst of slivers and powder; mist off the staff.
 * - **Crystals** growing over what it holds, one after another, breaking off and falling when it lets go.
 * - **Rime** on the floor under the beam, spreading out from the staff, melting unevenly after.
 *
 * Round combo-5 built three structures (the vapour, a blizzard of particles round a thin core, pulses leaving frost
 * that is blown off), then the advisor's travelling gusts; this stream is where they converged. The knob
 * 3d.beam.cold.vapour = 0 draws the round-1 vapour instead (a constant-width column with pulses down a thin core).
 */
import * as THREE from 'three';
import { LINE_HEAD, PART_HEAD, type BeamFrame, type BeamLookDef, type BeamParts, type BeamPartsCtx } from './beam-core';
import { GroundStrip } from './beam-strip';
import { FIRE_TEX, SHEET_GLSL } from './fire-sheets';
import { HASH, NOISE } from './glsl';
import { knobUniforms } from './knobs3d';
import { ParticleBatch, premulMaterial, streamMotion } from './particles';
import { FX_U } from './stage';

/** The stream (1) or the round-1 vapour kept as the fallback (0); see the file's head. */
const K = knobUniforms('3d.beam.cold', {
  uKVapour: [1, { min: 0, max: 1, step: 1, help: '1: the stream (round combo-5); 0: its round-1 vapour, kept as the fallback' }],
});

// ---- the line: nothing (the volume below is the beam) ---------------------------------------------------------------

const LINE = /* glsl */ `${LINE_HEAD}
vec4 look(float along, float across, float len) { return vec4(0.0); }`;

// ---- the rime on the floor --------------------------------------------------------------------------------------------

const RIME = /* glsl */ `
uniform float uRimeAge, uRimeAfter, uRimeHit, uRimeW;
vec4 look(float along, float across, float len) {
  // it spreads out from the staff behind the beam, widening as it sets
  float front = uRimeAge * 9.0, behind = max(front - along, 0.0);
  float n = fbm3(vec3(along * 1.6, across * 1.6, 3.0)), n2 = fbm3(vec3(along * 5.0, across * 5.0, 8.0));
  float w = uRimeW * (0.6 + 0.6 * n) * smoothstep(0.0, 1.6, behind + 0.2);
  float lineM = smoothstep(w, w * 0.55, abs(across) + (n2 - 0.5) * 0.18) * step(along, front) * smoothstep(-0.3, 0.4, along) * smoothstep(len + 0.5, len - 0.2, along);
  // round what it holds, a patch of frost
  float dh = length(vec2(along - len, across)), hr = 0.65 * uRimeHit * (0.8 + 0.5 * n);
  float hitM = smoothstep(hr, hr * 0.5, dh + (n2 - 0.5) * 0.25);
  float m = max(lineM, hitM);
  // melting unevenly: thin parts first
  m *= 1.0 - smoothstep(0.0, 0.2, uRimeAfter * 1.4 - 0.55 * n - 0.3 * n2);
  if (m <= 0.001) return vec4(0.0);
  float vein = 1.0 - abs(fbm3(vec3(along * 7.0, across * 7.0, 1.0)) * 2.0 - 1.0);
  float veins = smoothstep(0.84, 0.97, vein);
  float rim = smoothstep(0.0, 0.25, m) - smoothstep(0.25, 0.7, m);
  vec3 film = mix(vec3(0.36, 0.5, 0.64), vec3(0.95, 1.0, 1.05), veins);
  film = mix(film, vec3(0.22, 0.32, 0.44), rim * 0.6);
  float a = m * (0.22 + 0.5 * veins);
  return vec4(film * a, a);
}`;

// ---- the volume -------------------------------------------------------------------------------------------------------

/** March steps through the beam's box. */
const STEPS = 34;
/** How fast the cold's front travels out (u/s). */
const FRONT_V = 28;

const VOL_VERT = /* glsl */ `
uniform vec3 uA, uDir, uSide, uLo, uHi;
out vec3 vWorld;
void main() {
  vec3 l = mix(uLo, uHi, position * 0.5 + 0.5);
  vec3 wp = uA + uDir * l.x + vec3(0.0, l.y, 0.0) + uSide * l.z;
  vWorld = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

/**
 * Freezing vapour, ray-marched in the beam's frame (u along from the staff, y up from the beam, z across), as the Fire
 * beam's gas is. The vapour's cross-section turns as it flows out, so its noise draws helical streaks racing along; it is
 * dense and white in its middle, pale cyan, thinning to steel blue at its torn edges (the cold's soot, the dark that
 * reads on pale stone). uMode 1 (the stream): crests of energy ride out along it, the jet's width and its core's light
 * travelling with them. uMode 0 (the round-1 vapour): a constant column with a white core thread flickering down the
 * axis, brightened by pulses.
 */
const VOL_FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE}
uniform vec3 uA, uDir, uSide, uLo, uHi;
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar;
uniform float uClock, uAge, uLen, uOn, uAfter, uHit, uW, uV, uFloorY, uFront, uIgn, uPV, uHitAge, uMode, uGV, uGS;
in vec3 vWorld;
out vec4 fxColor;
// Cold's ramp: 0 dense (white) .. 1 thinnest (deep steel)
vec3 coldRamp(float h) {
  h = clamp(h, 0.0, 1.0);
  vec3 c0 = vec3(1.0, 1.03, 1.06), c1 = vec3(0.6, 0.86, 1.0), c2 = vec3(0.24, 0.5, 0.78), c3 = vec3(0.07, 0.18, 0.38), c4 = vec3(0.02, 0.05, 0.13);
  if (h < 0.25) return mix(c0, c1, h / 0.25);
  if (h < 0.5) return mix(c1, c2, (h - 0.25) / 0.25);
  if (h < 0.75) return mix(c2, c3, (h - 0.5) / 0.25);
  return mix(c3, c4, (h - 0.75) / 0.25);
}
float radiusAt(float u) { return uW * (0.3 + 0.7 * smoothstep(0.0, 0.9, u)); }
float gMist = 0.0, gBody = 0.0;
vec3 gas(vec3 l) {
  float u = l.x;
  vec2 c = vec2(l.y, l.z);
  float R = radiusAt(u), r = length(c);
  float inLen = smoothstep(-0.1, 0.05, u) * smoothstep(uFront + 0.2, uFront - 0.05, u);
  float cut = uAfter * (uLen + 1.0) - 0.3;
  float off = 1.6 * smoothstep(0.0, 0.5, cut - u) * step(1e-4, uAfter) + 1.8 * uAfter + 1.2 * (1.0 - uOn) * step(uAfter, 1e-4);
  float flow = u - uClock * uV;
  // the column, a little denser in a ring than on the axis, so the eye sees through its middle to the core
  float col = (1.0 - r / R) * (0.55 + 0.45 * smoothstep(0.0, 0.55, r / R)) - 3.0 * (1.0 - inLen) - off;

  // the stream (round 3): one continuous jet whose width travels: a swell wave racing out at uGV u/s every uGS u,
  // made irregular by noise, never thinning to a bare thread (round 2's separate gusts read as "separate shots on a
  // thread")
  float flowX = u - uAge * uGV;
  // (round 5: the crests' spacing wanders, so they aren't even puffs; still a function of flowX, so it rides along)
  float wave = 0.5 + 0.5 * cos(6.2831853 * (flowX / uGS + 0.45 * vnoise3(vec3(flowX * 0.35, 5.3, 0.0))));
  float swell = clamp(0.75 * wave + 0.35 * vnoise3(vec3(flowX * 1.1, 2.7, 0.0)), 0.0, 1.0);
  float Rg = R * mix(0.72, 1.25, swell);
  float colG = (1.0 - r / max(Rg, 0.02)) * 0.85 - 3.0 * (1.0 - inLen) - off;
  col = mix(col, colG, uMode);
  // (no veil of mist hanging under it: round 1 removed it, it read as a wide pale smear; the mist particles sink instead)
  float mist = -3.0;
  // the hit: frost over the body, thin and torn so the body shows
  float hu = u - uLen;
  // it grows over the body from the contact in a third of a second
  // (round 6 made the frost flare with each landing crest and capped it at 0.55 over the body; the judge (combo-5 close)
  // ranked it below round 5: "the overlapping white shards swallow the torso". Reverted to round 5.)
  vec3 hp = vec3((hu - 0.12) / 0.45, (l.y + 0.35) / 0.95, l.z / 0.42) / (0.45 + 0.55 * smoothstep(0.0, 0.35, uHitAge));
  float impact = mix(-3.0, (1.0 - length(hp)) * 1.5 - 1.6 * uAfter, uHit);
  // the ignition of the cold: when the front lands, a burst of freezing vapour over the body, gone in 0.35 s
  float ig = max(uIgn, 0.0);
  float burst = (1.0 - length(vec3(hu * 0.9, l.y + 0.1 - 0.4 * ig, l.z)) / (0.25 + 1.4 * min(ig, 0.25))) * 1.3 - 2.6 * smoothstep(0.15, 0.4, ig);
  burst = mix(-3.0, burst, step(0.0, uIgn));
  gBody = smoothstep(-0.15, 0.15, impact - col) * uHit;
  // the launch: a burst at the staff, then a knot of vapour churning there while it runs
  float age = max(uAge, 0.0);
  float launch = (1.0 - length(vec3(u - 0.1, l.y, l.z)) / (0.18 + 3.0 * min(age, 0.12))) - 3.0 * smoothstep(0.08, 0.28, age);
  float knot = (1.0 - length(vec3((u - 0.08) / 0.24, l.y / 0.14, l.z / 0.14))) * 0.8;
  float headR = uW * 1.7;
  float head = mix(-3.0, (1.0 - length(vec3(u - uFront + 0.5 * headR, l.y, l.z)) / headR) * 1.3, step(uFront, uLen - 0.01));
  float pop = max(max(launch * 1.2, knot * uOn), head) - 1.8 * uAfter;
  float base = max(max(max(col, impact), max(burst, pop)), mist);
  if (base < -0.75) return vec3(0.0, 1.0, 0.5);
  // the flow: the cross-section turning as it streams out, warped so its blobs tear into streaks
  float th = flow * 1.3 + uClock * 4.0;
  vec2 cr = mat2(cos(th), -sin(th), sin(th), cos(th)) * c;
  vec3 np = vec3(flow * 1.7, cr.x * 6.5, cr.y * 6.5);
  vec3 wq = np * 0.5 + 1.7;
  np += (vec3(vnoise3(wq), vnoise3(wq + 4.7), vnoise3(wq + 9.1)) - 0.5) * 1.5;
  float n = fbm3(np * 1.3);
  float tear = mix(0.7, 1.9, smoothstep(0.0, 0.8, u)) + 1.4 * smoothstep(-0.3, 0.1, hu) * uHit;
  float dM = mist;
  // (finishing round 7, the critic) the jet's own edge torn harder by the streaming noise, so each swell is ragged
  float rough = n - 0.5;
  // (the user on combo-5: the haze "spawns" above the ray, unnatural) the noise only erodes past the column's edge, so
  // no detached blob of vapour pops into being away from the jet; the torn edge stays attached to it
  float env = 1.0 - smoothstep(0.85, 1.3, r / max(mix(R, Rg, uMode), 0.02));
  float roughC = rough * mix(1.0, env, step(0.0, rough));
  float dMain = max(col + roughC * (tear + 0.7 * uMode), max(impact, max(burst, pop)) + rough * tear);
  gMist = step(dMain, dM);
  float d = max(dMain, dM);
  if (d <= 0.0) return vec3(0.0, 1.0, n);
  // pulses of freezing light racing down it: whiter bands
  float f = fract((u - uClock * uPV) / 1.6);
  float pulse = smoothstep(0.55, 0.85, f) * (1.0 - smoothstep(0.85, 1.0, f)) * smoothstep(0.3, 1.0, u) * inLen;
  float h = 1.0 - 0.85 * clamp(d * 1.2, 0.0, 1.0) - 0.4 * pulse + 0.25 * uAfter;
  h = mix(h, 0.45 + 0.3 * (1.0 - clamp(d * 2.0, 0.0, 1.0)), gMist);
  return vec3(d, h, n);
}
void main() {
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro);
  vec3 lo = vec3(dot(ro - uA, uDir), ro.y - uA.y, dot(ro - uA, uSide)), ld = vec3(dot(rd, uDir), rd.y, dot(rd, uSide));
  vec3 inv = 1.0 / ld, t0 = (uLo - lo) * inv, t1 = (uHi - lo) * inv, tn = min(t0, t1);
  float tIn = max(max(max(tn.x, tn.y), tn.z), 0.0), tOut = length(vWorld - ro);
  vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  float sceneT = scene / max(dot(rd, fwd), 1e-3);
  vec3 hitW = uA + uDir * uLen, ps = ro + rd * sceneT;
  float nearHit = (1.0 - smoothstep(0.5, 0.95, length((ps - hitW).xz))) * uHit;
  float onBody = nearHit * smoothstep(uFloorY + 0.05, uFloorY + 0.2, ps.y);
  tOut = min(tOut, sceneT + 0.4 * nearHit);
  if (tOut <= tIn) discard;
  float dt = (tOut - tIn) / ${STEPS}.0;
  float t = tIn + dt * rnd(dot(floor(gl_FragCoord.xy), vec2(1.0, 517.0)), 3.0 + fract(uClock * 7.0));
  vec3 colr = vec3(0.0); float acc = 0.0, glow = 0.0, starGlow = 0.0;
  for (int i = 0; i < ${STEPS}; i++) {
    vec3 l = lo + ld * t;
    if (l.y + uA.y > uFloorY) {
      vec3 g = gas(l);
      // the core: a thin white thread down the axis, flickering as the cold streams through it, swelling with pulses
      float radial = length(l.yz) / max(radiusAt(l.x), 0.001);
      float ph = fract((l.x - uClock * uPV) / 1.6);
      float pls = smoothstep(0.7, 0.82, ph) * (1.0 - smoothstep(0.86, 0.94, ph));
      float alongC = smoothstep(0.05, 0.3, l.x) * (1.0 - smoothstep(uFront - 0.1, uFront + 0.2, l.x)) * uOn;
      float fl = vnoise3(vec3((l.x - uClock * uV * 1.5) * 2.4, 0.0, uClock * 3.0));
      float core = (1.0 - smoothstep(0.0, mix(0.1, 0.24, pls), radial)) * alongC * (0.3 + 0.8 * fl * fl + 2.0 * pls);
      // the stream (round 3): a broad core of moving energy riding the same swell wave, broken by advected noise: white
      // where the energy is high, dark steel where it is low, so the light and dark both travel down the middle
      float flowC = l.x - uAge * uGV;
      float waveC = 0.5 + 0.5 * cos(6.2831853 * (flowC / uGS + 0.45 * vnoise3(vec3(flowC * 0.35, 5.3, 0.0))));
      // (finishing round 7) the core's light broken by the same streaming vapour noise that tears the edge
      float rag = g.z;
      float energy = clamp(0.48 * waveC + 1.15 * rag - 0.40, 0.0, 1.0);
      float aliveC = smoothstep(0.0, 0.12, l.x) * (1.0 - smoothstep(uFront - 0.1, uFront + 0.2, l.x)) * uOn;
      // (round 4 tried a fixed narrow thread inside it: the judge saw "a straight silver filament that looks much the
      // same across all seven hold frames"; back to round 3's moving core)
      float coreS = (1.0 - smoothstep(0.0, mix(0.24, 0.46, energy), radial)) * aliveC;
      core = mix(core, coreS * (0.12 + 1.5 * energy * energy), uMode);
      float coreDark = coreS * (1.0 - energy) * uMode;
      if (coreDark > 0.01) {
        float a = 1.0 - exp(-coreDark * 7.0 * dt);
        colr += (1.0 - acc) * a * vec3(0.06, 0.16, 0.32);
        acc += (1.0 - acc) * a;
      }
      // the staff's point: a cold star the beam pours out of, flaring at the launch
      float lAge = max(uAge, 0.0), boom = 1.0 - smoothstep(0.04, 0.3, lAge);
      float sR = mix(0.09, 0.12, uMode) * (1.0 + 0.2 * sin(uClock * 31.0) * sin(uClock * 12.1)) * (1.0 + 1.2 * boom);
      vec3 sp = l - vec3(0.08, 0.0, 0.0);
      float star = exp(-dot(sp, sp) / (sR * sR)) * max(uOn, boom * step(uAfter, 1e-4));
      // (the core's light is seen through the vapour, only a little dimmed by it)
      // (finishing round 7) the star has its own light budget, so the first swell can't swallow the nozzle
      glow += (1.0 - 0.3 * acc) * core * dt * 18.0;
      starGlow += (1.0 - 0.3 * acc) * star * mix(25.2, 24.0, uMode) * dt;
      if (g.x > 0.0) {
        float k = mix(mix(9.0, 4.0, gMist), 6.0, gBody);
        float a = 1.0 - exp(-g.x * k * dt);
        // the thinnest vapour only darkens a little (steel); denser vapour is pale and white
        vec3 em = coldRamp(g.y) * mix(0.35, 1.0, smoothstep(0.05, 0.4, g.x));
        colr += (1.0 - acc) * a * em;
        acc += (1.0 - acc) * a;
        if (acc > 0.97) break;
      }
    }
    t += dt;
  }
  glow = min(glow, 1.0); starGlow = min(starGlow, 0.8);
  colr += glow * vec3(0.85, 0.98, 1.1) + starGlow * vec3(0.72, 0.95, 1.2);
  acc = max(acc, min(glow + starGlow, 1.0));
  float cap = mix(0.95, 0.4, onBody);
  if (acc > cap) { colr *= cap / acc; acc = cap; }
  // (finishing round 8 tried a torn frost coat on the body's surface spreading from the contact, and shorter crystals
  // with no backward fan: the judge called it weak, "a puff covers the contact point with little readable spread", and
  // preferred round 7's "angular chips breaking off at the goblin". Reverted.)
  if (acc < 0.004) discard;
  fxColor = vec4(colr, acc);
}`;

/** The vapour's volume: one draw (a box's back faces, placed along the beam by uniforms). */
class ColdVolume {
  readonly mesh: THREE.Mesh;
  readonly u = {
    ...FX_U,
    uA: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(1, 0, 0) }, uSide: { value: new THREE.Vector3(0, 0, 1) },
    uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() },
    uClock: { value: 0 }, uAge: { value: 0 }, uLen: { value: 0 }, uOn: { value: 0 }, uAfter: { value: 0 }, uHit: { value: 0 },
    uW: { value: 0.2 }, uV: { value: 14 }, uFloorY: { value: 0 }, uFront: { value: 0 }, uIgn: { value: -1 }, uPV: { value: 16 }, uHitAge: { value: 0 },
    uMode: { value: 1 }, uGV: { value: 14 }, uGS: { value: 1.7 },
  };
  constructor() {
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, vertexShader: VOL_VERT, fragmentShader: VOL_FRAG, side: THREE.BackSide }));
    m.depthTest = false;
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.name = 'arcane.cold.vapour';
  }
  update(f: BeamFrame): void {
    const u = this.u, dx = f.b.x - f.a.x, dz = f.b.z - f.a.z, L = Math.hypot(dx, dz);
    if (L > 1e-4) u.uDir.value.set(dx / L, 0, dz / L);
    u.uSide.value.set(-u.uDir.value.z, 0, u.uDir.value.x);
    u.uA.value.copy(f.a);
    u.uW.value = 0.17 + 0.02 * f.n; u.uLen.value = f.len; u.uClock.value = f.t; u.uAge.value = f.age; u.uOn.value = f.on; u.uAfter.value = Math.min(1, f.after * 3);
    const front = Math.min(f.len, Math.max(0, f.age) * FRONT_V), arrive = f.len / FRONT_V;
    u.uFront.value = f.after > 0 ? f.len : front;
    u.uIgn.value = f.hit && front >= f.len - 1e-3 ? f.age - arrive : -1;
    u.uHit.value = f.hit && front >= f.len - 1e-3 ? Math.min(1, f.hitOn * 1.5 + f.after) : 0;
    u.uV.value = 13 + 1.5 * f.n; u.uPV.value = 14 + 0.5 * f.n; u.uFloorY.value = f.groundY + 0.02;
    u.uHitAge.value = Math.max(0, u.uIgn.value);
    const below = f.a.y - f.groundY;
    u.uLo.value.set(-0.5, -below, -0.8); u.uHi.value.set(f.len + 0.7, 0.9, 0.8);
    this.mesh.visible = f.len > 0.01 && (f.on > 0 || f.after < 0.4);
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

// ---- snow powder streaming in the round-1 vapour (knob 0 only) -------------------------------------------------------

/** Snow and ice dust racing out along the beam in a tight spiral; at what it holds, it bursts over the body. */
const STREAM = streamMotion(/* glsl */ `${PART_HEAD}
uniform float uStreamV, uStreamR;
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(0.0);
  float L = abs(A.w) - uLev.x;
  if (L < 0.3) return P0();
  float tl = age * uLife, v = uStreamV * (0.8 + 0.45 * rnd(k, 71.0));
  float d = 0.05 + v * tl;
  vec2 dir = vec2(cos(A.z), sin(A.z)), nn = vec2(-dir.y, dir.x);
  float r = uStreamR * (0.12 + 0.88 * pow(rnd(k, 72.0), 1.4)) * (0.5 + 0.5 * smoothstep(0.0, 0.6, d));
  float th = rnd(k, 73.0) * 6.2832 + tl * (6.0 + 6.0 * rnd(k, 74.0)) * (rnd(k, 75.0) > 0.5 ? 1.0 : -1.0);
  vec3 off = vec3(nn.x, 0.0, nn.y) * cos(th) * r + vec3(0.0, sin(th) * r, 0.0);
  Particle p = P0(); p.alive = true;
  float fade = 1.0;
  if (A.w > 0.0 && d > L) {
    // at the hit: thrown off over the body, falling
    float th2 = (d - L) / v;
    if (th2 > 0.22) return P0();
    float ang = rnd(k, 76.0) * 6.2832;
    p.pos = beamPt(A, uLev.x + L - 0.1) + off + vec3(cos(ang) * 1.6, 0.6 + rnd(k, 77.0), sin(ang) * 1.6) * th2 * (1.0 + rnd(k, 78.0)) - vec3(dir.x, 4.0 * th2, dir.y) * th2;
    fade = 1.0 - th2 / 0.22;
  } else {
    if (d > L + 0.1) return P0();
    p.pos = beamPt(A, uLev.x + d) + off;
  }
  p.size = 0.018 + 0.03 * pow(rnd(k, 79.0), 2.0);
  p.aspect = 0.7;
  p.stretch = 0.022;
  p.col = vec4(age, rnd(k, 80.0), 0.0, smoothstep(0.0, 0.04, age) * fade);
  return p;
}`);

/** A grain of snow: white with a steel rim, now and then pale cyan. */
const LOOK_SNOW = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float r = length(uv);
  float m = 1.0 - smoothstep(0.45, 1.0, r);
  vec3 c = mix(vec3(0.16, 0.34, 0.58), vec3(1.0, 1.03, 1.06), 1.0 - smoothstep(0.15, 0.7, r));
  c = mix(c, vec3(0.55, 0.82, 1.0), step(0.6, col.y) * 0.6);
  float a = m * col.w * 0.95;
  return vec4(c * a, a);
}`;

// ---- shared particles ---------------------------------------------------------------------------------------------------

/** Frost torn off the beam's edge by the flow: carried along it, slowing, drifting out a little, tumbling and sinking. */
const TORN = streamMotion(/* glsl */ `${PART_HEAD}
uniform float uTornR, uTornV;
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  float L = abs(A.w) - uLev.x;
  if (L < 0.4) return P0();
  float d0 = 0.2 + rnd(k, 91.0) * (L - 0.3), tl = age * uLife;
  vec2 dir = vec2(cos(A.z), sin(A.z)), nn = vec2(-dir.y, dir.x);
  float th = rnd(k, 92.0) * 6.2832;
  float v = uTornV * (0.6 + 0.8 * rnd(k, 93.0)), run = v * (1.0 - exp(-tl * 2.5)) / 2.5;
  float d = min(d0 + run, L + 0.2);
  float out_ = uTornR + 0.2 * (1.0 - exp(-tl * 2.0));
  vec3 p = beamPt(A, uLev.x + d) + vec3(nn.x, 0.0, nn.y) * cos(th) * out_ + vec3(0.0, sin(th) * uTornR, 0.0);
  p.y -= tl * tl * 0.9 + tl * 0.3;
  float fl = uLev.z + 0.03, landed = step(p.y, fl);
  p.y = max(p.y, fl);
  Particle q = P0(); q.alive = true;
  q.pos = p;
  q.size = 0.028 + 0.028 * rnd(k, 94.0);
  q.rot = rnd(k, 95.0) * 6.2832 + tl * 9.0 * (1.0 - landed);
  float tw = pow(max(sin(tl * 11.0 + rnd(k, 96.0) * 40.0), 0.0), 8.0);
  q.col = vec4(age, mix(abs(sin(tl * 7.0 + rnd(k, 97.0) * 6.0)), 1.0, landed), tw, smoothstep(0.0, 0.05, age) * (1.0 - smoothstep(0.6, 1.0, age)));
  return q;
}`);

/** A flake: a white fleck with a steel rim so it reads on pale stone, now and then a glint. */
const LOOK_FLAKE = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float turn = 0.35 + 0.65 * col.y, r = length(vec2(uv.x, uv.y / turn));
  float m = 1.0 - smoothstep(0.5, 0.75, r);
  float star = col.z * max(exp(-abs(uv.x) * 14.0) , exp(-abs(uv.y) * 14.0)) * (1.0 - smoothstep(0.3, 1.0, length(uv)));
  vec3 c = mix(vec3(0.2, 0.36, 0.55), vec3(1.0, 1.05, 1.1), 1.0 - smoothstep(0.25, 0.6, r));
  float a = clamp(m * 0.9 + star, 0.0, 1.0) * col.w;
  return vec4((c + vec3(0.4) * star) * a, a);
}`;

/** Cold mist sinking off the beam to the floor; it stays near the beam's width (the user on Fire's smoke: "10x wider"). */
const MIST = streamMotion(/* glsl */ `${PART_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  float L = abs(A.w) - uLev.x;
  if (L < 0.4) return P0();
  float d = uLev.x + 0.3 + rnd(k, 21.0) * (L - 0.3), tl = age * uLife;
  vec2 dir = vec2(cos(A.z), sin(A.z)), nn = vec2(-dir.y, dir.x);
  float sd = (rnd(k, 22.0) * 2.0 - 1.0) * 0.08;
  vec3 p = beamPt(A, d) + vec3(nn.x, 0.0, nn.y) * sd * (1.0 + 1.2 * age);
  p.y -= 1.2 * (1.0 - exp(-tl * 1.3));
  p.y = max(p.y, uLev.z + 0.1);
  Particle q = P0(); q.alive = true;
  q.pos = p;
  q.size = (0.09 + 0.05 * rnd(k, 23.0)) * (0.7 + 0.9 * age);
  q.rot = rnd(k, 24.0) * 6.2832 + age * 0.4;
  q.col = vec4(age, 1.0, 0.0, smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.5, 1.0, age)));
  q.data = vec4(rnd(k, 25.0), rnd(k, 26.0), 0.0, 0.0);
  return q;
}`);

/** Mist and snow powder: the smoke sheet's puffs, white where thick, steel-blue in their shade. */
const LOOK_MIST = /* glsl */ `
uniform sampler2D uSheet;
uniform float uMistK;
${SHEET_GLSL}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  vec2 q = uv * 0.5 + 0.5; if (data.y > 0.5) q.x = 1.0 - q.x;
  float lum = flipbook(uSheet, q, 0.0, col.x, 4.0, 1.0).r, m = smoothstep(0.05, 0.6, lum);
  vec3 c = mix(vec3(0.42, 0.58, 0.74), vec3(0.98, 1.03, 1.08), smoothstep(0.3, 0.85, lum));
  float a = m * col.w * uMistK;
  return vec4(c * a, a);
}`;

/** At the hit: slivers of ice thrown back off what it holds, falling. */
const HIT_GLINT = streamMotion(/* glsl */ `${PART_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  if (A.w <= 0.0 || ts < 0.08) return P0();
  float back = A.z + 3.14159265 + (rnd(k, 31.0) * 2.0 - 1.0) * 1.7, tl = age * uLife;
  float v = 0.5 + rnd(k, 32.0) * 1.0, up = 0.4 + rnd(k, 33.0) * 1.2;
  Particle p = P0(); p.alive = true;
  p.pos = beamPt(A, A.w - 0.1) + vec3(cos(back), 0.0, sin(back)) * v * tl + vec3(0.0, up * tl - 4.5 * tl * tl, 0.0);
  p.pos.y = max(p.pos.y, uLev.z + 0.03);
  p.size = 0.05 + 0.04 * rnd(k, 34.0);
  p.aspect = 0.45;
  p.stretch = 0.025;
  p.rot = rnd(k, 35.0) * 6.2832;
  p.col = vec4(age, 1.0, 0.0, 1.0 - smoothstep(0.6, 1.0, age));
  return p;
}`);

/** At the hit: snow powder spreading round the body and settling. */
const HIT_POWDER = streamMotion(/* glsl */ `${PART_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  if (A.w <= 0.0 || ts < 0.06) return P0();
  float th = rnd(k, 41.0) * 6.2832, el = rnd(k, 42.0) * 1.2 - 0.4, s = 1.0 - pow(1.0 - age, 2.2);
  vec3 dirv = vec3(cos(th) * cos(el), sin(el), sin(th) * cos(el));
  Particle p = P0(); p.alive = true;
  p.pos = beamPt(A, A.w - 0.1) + dirv * (0.15 + 0.45 * s) - vec3(0.0, 0.35 * age * age, 0.0);
  p.pos.y = max(p.pos.y, uLev.z + 0.12);
  p.size = (0.12 + 0.07 * rnd(k, 43.0)) * (0.6 + 1.1 * s);
  p.rot = rnd(k, 44.0) * 6.2832 + age * 0.5;
  p.col = vec4(age, 1.0, 0.0, smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.5, 1.0, age)));
  p.data = vec4(rnd(k, 45.0), rnd(k, 46.0), 0.0, 0.0);
  return p;
}`);

/** The launch: a burst of slivers out of the staff in a forward cone in the first 0.18 s. */
const LAUNCH_GLINT = streamMotion(/* glsl */ `${PART_HEAD}
Particle particle(float k, float age, float ts) {
  if (ts > 0.18) return P0();
  vec4 A = aimAt(uTime - ts);
  float a = A.z + (rnd(k, 51.0) * 2.0 - 1.0) * 1.1, el = (rnd(k, 52.0) - 0.35) * 1.1, tl = age * uLife;
  float v = 2.5 + 3.5 * rnd(k, 53.0), s = (1.0 - exp(-tl * 4.0)) / 4.0;
  Particle p = P0(); p.alive = true;
  p.pos = beamPt(A, uLev.x) + vec3(cos(a) * cos(el), sin(el), sin(a) * cos(el)) * v * s - vec3(0.0, 2.0 * tl * tl, 0.0);
  p.pos.y = max(p.pos.y, uLev.z + 0.03);
  p.size = 0.05 + 0.05 * rnd(k, 54.0);
  p.aspect = 0.45;
  p.stretch = 0.02;
  p.rot = rnd(k, 55.0) * 6.2832;
  p.col = vec4(age, 1.0, 0.0, 1.0 - smoothstep(0.55, 1.0, age));
  return p;
}`);

/** The staff: a ring of snow powder bursting out at the launch, then cold mist trickling off the staff tip and sinking. */
const STAFF_MIST = streamMotion(/* glsl */ `${PART_HEAD}
Particle particle(float k, float age, float ts) {
  float burst = step(ts, 0.16);
  if (burst < 0.5 && rnd(k, 61.0) > 0.18) return P0();
  vec4 A = aimAt(uTime - ts);
  vec2 dir = vec2(cos(A.z), sin(A.z)), nn = vec2(-dir.y, dir.x);
  float th = rnd(k, 62.0) * 6.2832, s = 1.0 - pow(1.0 - age, 2.5), tl = age * uLife;
  vec3 ring = vec3(nn.x, 0.0, nn.y) * cos(th) + vec3(0.0, sin(th), 0.0);
  Particle p = P0(); p.alive = true;
  p.pos = beamPt(A, uLev.x + 0.1) + ring * mix(0.08, 0.2 + 0.6 * s, burst) + vec3(dir.x, 0.0, dir.y) * mix(0.1, 0.4 * s, burst)
        - vec3(0.0, mix(0.9 * (1.0 - exp(-tl * 1.4)), 0.15 * age, burst), 0.0);
  p.pos.y = max(p.pos.y, uLev.z + 0.12);
  p.size = mix(0.1 * (0.7 + 1.0 * age), 0.14 * (0.6 + 1.1 * s), burst);
  p.rot = rnd(k, 63.0) * 6.2832 + age * 0.5;
  p.col = vec4(age, 1.0, 0.0, smoothstep(0.0, 0.06, age) * (1.0 - smoothstep(0.45, 1.0, age)) * mix(0.8, 1.0, burst));
  p.data = vec4(rnd(k, 64.0), rnd(k, 65.0), 0.0, 0.0);
  return p;
}`);

/** A sliver of ice: a glassy diamond, white down the middle, a steel edge. */
const LOOK_GLINT = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float m = 1.0 - (abs(uv.x) + abs(uv.y));
  if (m <= 0.0) return vec4(0.0);
  vec3 c = mix(vec3(0.15, 0.32, 0.52), vec3(1.0, 1.06, 1.12), smoothstep(0.15, 0.5, m));
  float a = smoothstep(0.0, 0.08, m) * 0.95 * col.w;
  return vec4(c * a, a);
}`;

/** Births a second at n runes, and lives (s). */
const RATE = {
  torn: (n: number) => 30 + 6 * n, tornLife: 1.0,
  mist: (n: number) => 10 + 2 * n, mistLife: 1.6,
  hitGlint: (n: number) => 3 + n, hitGlintLife: 0.65,
  hitPowder: (n: number) => 14 + 3 * n, hitPowderLife: 0.9,
  launch: 200, launchLife: 0.55,
  staff: 110, staffLife: 1.0,
  // snow powder streaming in the round-1 vapour (knob 0 only)
  stream: (n: number) => 0.25 * (380 + 50 * n), streamLife: 0.7,
};

// ---- crystals over what it holds --------------------------------------------------------------------------------------

/** A crystal: a long six-sided bipyramid, root at the origin, tip at y = 1. */
function crystalGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], ring: [number, number, number][] = [];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ring.push([Math.cos(a) * 0.2, 0.28, Math.sin(a) * 0.2]); }
  for (let i = 0; i < 6; i++) {
    const p = ring[i], q = ring[(i + 1) % 6];
    pos.push(0, 0, 0, ...q, ...p);
    pos.push(...p, ...q, 0, 1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  return g;
}

const CRYSTAL_VERT = /* glsl */ `
in float aK;
out vec3 vW; out float vK;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = w.xyz; vK = aK;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/** Ice: flat facets in three stepped toon bands (steel, pale cyan, white), a white rim toward the edges, glassy. */
const CRYSTAL_FRAG = /* glsl */ `
in vec3 vW; in float vK;
out vec4 fxColor;
void main() {
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 v = normalize(cameraPosition - vW);
  if (dot(n, v) < 0.0) n = -n;
  float d = dot(n, normalize(vec3(-0.45, 1.0, 0.35)));
  vec3 c = d > 0.82 ? vec3(0.95, 1.02, 1.08) : d > 0.3 ? vec3(0.26, 0.54, 0.76) : vec3(0.03, 0.09, 0.25);
  float fres = pow(1.0 - abs(dot(n, v)), 3.0);
  c = mix(c, vec3(0.95, 1.0, 1.05), fres * 0.3);
  float a = (0.8 + 0.15 * fres) * vK;
  fxColor = vec4(c * a, a);
}`;

/** Crystals growing over what the beam holds, one after another, held until the hit ends, then breaking off. */
const N_HIT = 28;

const hash = (i: number, c: number, s: number): number => {
  let h = Math.imul(i * 374761393 + c * 668265263 + s * 2246822519, 3266489917) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

interface Broken { c: number; pos: THREE.Vector3; axis: THREE.Vector3; vel: THREE.Vector3; sc: THREE.Vector3; spin: THREE.Vector3 }

class ColdParts implements BeamParts {
  readonly group = new THREE.Group();
  private batches: ParticleBatch[] = [];
  private torn: ParticleBatch; private mist: ParticleBatch; private hitGlint: ParticleBatch; private hitPowder: ParticleBatch;
  private stream: ParticleBatch;
  private vapour = new ColdVolume();
  private CU = { uStreamV: { value: 16 }, uStreamR: { value: 0.13 }, uTornR: { value: 0.12 }, uTornV: { value: 6 } };

  private rime: GroundStrip;
  private RU = { uRimeAge: { value: 0 }, uRimeAfter: { value: 0 }, uRimeHit: { value: 0 }, uRimeW: { value: 0.3 } };
  private crystals: THREE.InstancedMesh;
  private aK: THREE.InstancedBufferAttribute;
  private broken: (Broken | null)[] = new Array(N_HIT).fill(null);
  private grown = new Array(N_HIT).fill(-1);
  private lastP = Array.from({ length: N_HIT }, () => new THREE.Vector3()); private lastAx = Array.from({ length: N_HIT }, () => new THREE.Vector3()); private lastS = Array.from({ length: N_HIT }, () => new THREE.Vector3());
  private endAge = Infinity; private hitT0 = -1; private hitEnd = Infinity; private hitSeen = false; private hitN = 0; private lastAge = 0;
  private heightAt: (x: number, z: number) => number;
  // scratch
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private q2 = new THREE.Quaternion(); private s = new THREE.Vector3();
  private p = new THREE.Vector3(); private ax = new THREE.Vector3(); private dir = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0); private tmp = new THREE.Vector3();

  constructor(ctx: BeamPartsCtx) {
    this.heightAt = ctx.heightAt;
    const sheet = { uSheet: { value: FIRE_TEX.smokeburn } };
    const batch = (motion: string, look: string, rate: number, life: number, order: number, sd: number, extra: Record<string, { value: unknown }> = {}) => {
      const b = new ParticleBatch({ motion, look, cap: Math.ceil(rate * life) + 2, order, soft: 0.3, uniforms: { ...ctx.U, ...this.CU, uRate: { value: rate }, uLife: { value: life }, ...extra } as Record<string, THREE.IUniform> });
      b.u.uSeed.value = ctx.seed + sd;
      this.group.add(b.mesh);
      this.batches.push(b);
      return b;
    };
    this.mist = batch(MIST, LOOK_MIST, RATE.mist(5), RATE.mistLife, 2, 1, { ...sheet, uMistK: { value: 0.16 } });
    batch(STAFF_MIST, LOOK_MIST, RATE.staff, RATE.staffLife, 2, 2, { ...sheet, uMistK: { value: 0.3 } });
    this.hitPowder = batch(HIT_POWDER, LOOK_MIST, RATE.hitPowder(5), RATE.hitPowderLife, 4, 3, { ...sheet, uMistK: { value: 0.45 } });
    this.torn = batch(TORN, LOOK_FLAKE, RATE.torn(5), RATE.tornLife, 5, 4);
    this.hitGlint = batch(HIT_GLINT, LOOK_GLINT, RATE.hitGlint(5), RATE.hitGlintLife, 5, 5);
    batch(LAUNCH_GLINT, LOOK_GLINT, RATE.launch, RATE.launchLife, 5, 6);
    this.stream = batch(STREAM, LOOK_SNOW, RATE.stream(5), RATE.streamLife, 5, 7);
    this.mist.mesh.name = 'arcane.cold.mist'; this.hitPowder.mesh.name = 'arcane.cold.hitpowder'; this.batches[1].mesh.name = 'arcane.cold.staffmist';
    this.stream.mesh.name = 'arcane.cold.stream'; this.torn.mesh.name = 'arcane.cold.torn';
    this.group.add(this.vapour.mesh);
    this.rime = new GroundStrip({ look: `${RIME}`, uniforms: this.RU as Record<string, THREE.IUniform>, order: -1 }, ctx.heightAt, 0.4);
    this.rime.mesh.name = 'arcane.cold.rime';
    this.group.add(this.rime.mesh);
    const geo = crystalGeometry();
    this.aK = new THREE.InstancedBufferAttribute(new Float32Array(N_HIT), 1);
    geo.setAttribute('aK', this.aK);
    const mat = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: CRYSTAL_VERT, fragmentShader: CRYSTAL_FRAG, side: THREE.DoubleSide }));
    this.crystals = new THREE.InstancedMesh(geo, mat, N_HIT);
    this.crystals.frustumCulled = false;
    this.crystals.renderOrder = 4;
    this.crystals.name = 'arcane.cold.crystals';
    this.group.add(this.crystals);
  }

  update(f: BeamFrame): void {
    // the stream (1, the default) or round 1's vapour (0)
    const n = f.n, age = f.age, stream = Math.round(K.k.uKVapour.v) === 1;
    const CU = this.CU;
    CU.uStreamV.value = 15 + 2 * n; CU.uTornR.value = stream ? 0.1 : 0.16; CU.uTornV.value = stream ? 6 : 8;
    this.vapour.u.uMode.value = stream ? 1 : 0; this.vapour.update(f);
    this.stream.mesh.visible = !stream;
    this.stream.u.uRate.value = RATE.stream(n);
    // the rates
    this.torn.u.uRate.value = RATE.torn(n) * (stream ? 0.4 : 0.8); this.mist.u.uRate.value = RATE.mist(n) * 0.25;
    this.hitGlint.u.uRate.value = f.hit ? RATE.hitGlint(n) : 1e-3; this.hitPowder.u.uRate.value = f.hit ? RATE.hitPowder(n) : 1e-3;
    // a new beam, or the clock went back: forget what broke
    if (age < this.lastAge - 0.02) { this.broken.fill(null); this.grown.fill(-1); this.endAge = Infinity; this.hitT0 = -1; this.hitEnd = Infinity; this.hitSeen = false; }
    this.lastAge = age;
    if (f.on < 1 && this.endAge === Infinity) this.endAge = age - (1 - f.on) * 0.14;
    if (f.on >= 1 && f.after <= 0) this.endAge = Infinity;
    if (f.hitOn > 0) { if (!this.hitSeen) { this.hitT0 = age; this.hitEnd = Infinity; this.hitSeen = true; this.hitN++; } }
    else if (this.hitSeen) { this.hitEnd = age; this.hitSeen = false; }
    // the rime
    this.RU.uRimeAge.value = age; this.RU.uRimeAfter.value = f.after; this.RU.uRimeW.value = 0.09 + 0.012 * n;
    this.RU.uRimeHit.value = this.hitT0 >= 0 ? smooth(0, 0.6, Math.min(age, this.hitEnd) - this.hitT0) : 0;
    this.rime.mesh.visible = f.len > 0.05;
    if (this.rime.mesh.visible) this.rime.set(f.a.x, f.a.z, f.b.x, f.b.z, 1.0 + 0.6 * this.RU.uRimeHit.value, 0.9);
    this.crystalsUpdate(f);
  }

  /** Where hit crystal i of cycle c sits: its root, its axis, its length; false if nothing is held. */
  private place(i: number, c: number, f: BeamFrame): boolean {
    const len = f.len;
    this.dir.subVectors(f.b, f.a); if (len > 1e-3) this.dir.divideScalar(len); else return false;
    if (!f.hit) return false;
    const sz = 0.8 + 0.1 * f.n;
    // over an upright ellipsoid a little below the contact, so the frost takes the body, not one point
    this.tmp.set(hash(i, c, 11) * 2 - 1, hash(i, c, 12) * 1.6 - 0.5, hash(i, c, 13) * 2 - 1).normalize();
    const rr = 0.6 + 0.4 * hash(i, c, 14);
    this.p.set(f.b.x + this.tmp.x * 0.4 * rr, f.b.y + this.tmp.y * 0.58 * rr - 0.28, f.b.z + this.tmp.z * 0.4 * rr);
    this.p.y = Math.max(this.p.y, this.heightAt(this.p.x, this.p.z) + 0.25);
    this.ax.copy(this.tmp).addScaledVector(this.dir, -0.9).normalize();
    this.s.setScalar((0.2 + 0.12 * hash(i, c, 16)) * sz);
    return true;
  }

  private crystalsUpdate(f: BeamFrame): void {
    const age = f.age;
    for (let i = 0; i < N_HIT; i++) {
      let k = 0;
      const c = this.hitN, tb = this.hitT0 + 0.03 * i;
      const tBreak = Math.min(this.endAge + 0.02, this.hitEnd);
      const born = this.hitT0 >= 0 && tb <= this.endAge && tb <= this.hitEnd;
      if (born && age >= tb) {
        if (age < tBreak) {
          if (this.place(i, c, f)) {
            this.s.multiplyScalar(Math.pow(smooth(tb, tb + 0.25, age), 0.7));
            this.s.x *= 1.1; this.s.z *= 1.1;
            this.q.setFromUnitVectors(this.up, this.ax);
            k = 1;
            this.broken[i] = null;
            this.grown[i] = c;
            this.lastP[i].copy(this.p); this.lastAx[i].copy(this.ax); this.lastS[i].copy(this.s);
          }
        } else {
          let b = this.broken[i];
          if ((!b || b.c !== c) && this.grown[i] === c) {
            const vel = new THREE.Vector3().copy(this.lastAx[i]).multiplyScalar(0.6 + 0.8 * hash(i, c, 21));
            const spin = new THREE.Vector3(hash(i, c, 22) - 0.5, hash(i, c, 23) - 0.5, hash(i, c, 24) - 0.5).normalize().multiplyScalar(6 + 8 * hash(i, c, 25));
            b = this.broken[i] = { c, pos: this.lastP[i].clone(), axis: this.lastAx[i].clone(), vel, sc: this.lastS[i].clone(), spin };
          }
          if (b && b.c === c) {
            const tf = age - tBreak;
            this.p.copy(b.pos).addScaledVector(b.vel, tf); this.p.y -= 4.9 * tf * tf;
            const fl = this.heightAt(this.p.x, this.p.z) + 0.03;
            let land = 1;
            if (this.p.y <= fl) {
              const tl = Math.sqrt(Math.max(0, (b.pos.y - fl) / 4.9));
              land = 1 - smooth(0, 0.12, tf - tl);
              this.p.y = fl;
            }
            if (land > 0) {
              this.q.setFromUnitVectors(this.up, b.axis);
              const w = b.spin.length() * Math.min(tf, 2);
              if (w > 0) { this.q2.setFromAxisAngle(this.tmp.copy(b.spin).normalize(), w); this.q.premultiply(this.q2); }
              this.s.copy(b.sc).multiplyScalar(land);
              k = 1;
            }
          }
        }
      }
      if (!k) { this.s.setScalar(0); this.p.set(0, -1000, 0); this.q.identity(); }
      this.m.compose(this.p, this.q, this.s);
      this.crystals.setMatrixAt(i, this.m);
      this.aK.setX(i, k);
    }
    this.crystals.instanceMatrix.needsUpdate = true;
    this.aK.needsUpdate = true;
  }

  dispose(): void {
    for (const b of this.batches) b.dispose();
    this.vapour.dispose();
    this.rime.dispose();
    this.crystals.geometry.dispose();
    (this.crystals.material as THREE.Material).dispose();
  }
}

export const COLD_BEAM: BeamLookDef = {
  name: 'cold',
  built: true,
  // Cold's card: white and pale cyan to deep steel blue, a dark steel line; flakes fall and settle
  pal: {
    spH: [1.3, 1.45, 1.55], spC: [0.35, 0.6, 0.9],
    fl: [[0.04, 0.1, 0.18], [0.5, 0.85, 1.15], [1.0, 1.25, 1.4], [1.5, 1.6, 1.7], [0.35, 0.7, 1.0]],
    floor: [0.12, 0.28, 0.5], star: 0, grav: 1.5, shedLife: 0.8, shedK: 0.6, light: [0xbfe6ff, 0x9fd4ff], launch: 0.45,
  },
  line: LINE,
  parts: (ctx) => new ColdParts(ctx),
};
