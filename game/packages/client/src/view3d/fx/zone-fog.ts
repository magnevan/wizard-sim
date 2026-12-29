/**
 * Freezing fog (Cold, Place: the sim's ZONE.frost) in 3D: a low, slow cloud of cold mist lying over the zone's disc,
 * drifting and curling, white where it is thick and lit, cyan in its shade, its edge ragged; and under it the stone
 * frosted (a rime film with fine veins, cold.ts's rime). It rolls in when the zone appears and thins away over its last
 * half second. The same ray-marched gas as Fire's (body-burn.ts's set-up: one
 * instanced box per zone, the march stopping at the scene's depth), in mist instead of flame.
 *
 * The Steam cloud (Fire + Water, Place: ZONE.steam) is the same fog turned over (why: code/2026-11-30-steam-casts): taller
 * than a wizard and thick, since it hides whoever is in it, its noise rising instead of sinking, warm white with grey in its rolls (the spray's), a
 * faint warm light, and damp stone under it instead of rime (the card's line: steam rises where Cold's mist sinks).
 * The Steam veil (the aura) is that cloud carried round its wearer. why: design/2026-12-22-steam-thick-enough
 *
 * Its inputs are the sim's zones and a note of when each was first seen (sim time), so a frozen frame or a rewind draws
 * the same; a zone found after a gap (the view's first frame, a jump) is drawn already rolled in.
 */
import * as THREE from 'three';
import { veilLeft, veilReach, DT, MAX_ZONES, STRUCT, ZONE, steamVeil, WEARERS, wearersAbout, type World } from '@wizard-sim/sim';
import { DEPTH, HASH, MARCH, NOISE } from './glsl';
import { GroundDecal, type HeightAt } from './decal';
import { slopeRound } from './lean';
import { premulMaterial } from './particles';
import { FX_U } from './stage';
import type { SpellLights } from './lights';

/** Zones' fogs drawn at once, and with everybody's Steam veil. */
const MAX_FOGS = 8, MAX = MAX_FOGS + WEARERS;
/** March steps through each fog's box. */
const STEPS = 18;
/** Seconds a fog takes to roll in. */
const ROLL_IN = 0.5;
/** How much of what is in it steam covers at its thickest: a wizard inside stays a faint shape for whoever plays them, a little clearer in the veil, which is worn for STRUCT.auraTime. */
const COVER = { cloud: 0.88, veil: 0.8 };

const head = (steam: boolean): string => /* glsl */ `
#define STEAM ${steam ? 1 : 0}
${HASH}
${NOISE}
uniform vec4 uZ[${MAX}];    // x, floor y, z (sim y), radius
uniform vec4 uZ2[${MAX}];   // how much of it there is (0..1), seed, age (s), the most it covers (steam)
uniform vec2 uS[${MAX}];    // the slope it lies on, u up a u along x and z
uniform float uClock;
// worked out over level ground: how far the slope lifts what is o from fog i's middle
float hill(int i, vec2 o) { return dot(uS[i], o); }
#if STEAM
#define DENSE 5.0
float topOf(int i) { return 3.1 + 0.2 * uZ[i].w; }
float sideOf(int i) { return uZ[i].w * 1.35; }
#else
#define DENSE 4.0
float topOf(int i) { return 0.75 + 0.12 * uZ[i].w; }
float sideOf(int i) { return uZ[i].w + 0.8; }
#endif
`;

const vert = (steam: boolean): string => /* glsl */ `
${head(steam)}
out vec3 vWorld; flat out int vI;
void main() {
  vI = gl_InstanceID;
  vec4 Z = uZ[gl_InstanceID];
  vec3 c = vec3(Z.x, Z.y + topOf(gl_InstanceID) * 0.5 + 0.1, Z.z), h = vec3(sideOf(gl_InstanceID), topOf(gl_InstanceID) * 0.5 + 0.3, sideOf(gl_InstanceID));
  vec3 wp = c + position * h;
  wp.y += hill(gl_InstanceID, wp.xz - Z.xz);
  vWorld = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const frag = (steam: boolean): string => /* glsl */ `
#include <packing>
${head(steam)}
${DEPTH}
${MARCH}
in vec3 vWorld; flat in int vI;
out vec4 fxColor;
// the mist at p: (density, height share, its noise)
vec3 fog(vec3 p, int i) {
  vec4 Z = uZ[i], Z2 = uZ2[i];
  float y = p.y - Z.y, H = topOf(i);
  if (y < 0.0 || y > H + 0.3) return vec3(0.0);
  vec2 o = p.xz - Z.xz;
  float rr = length(o) / Z.w;
  if (rr > 1.35) return vec3(0.0);
  // rolling in from the middle: its reach grows over ROLL_IN
  float reach = mix(0.35, 1.0, smoothstep(0.0, ${ROLL_IN.toFixed(2)}, Z2.z));
  // drifting, curling noise (slow: a fog, not a flame), and a ragged edge
  vec2 drift = vec2(0.22, 0.13) * uClock;
#if STEAM
  // steam wells up: the noise climbs (faster than frost's sinks), in soft columns that merge overhead
  vec3 q = vec3(p.xz * 1.1 + drift * 0.6 + Z2.y, y * 1.3 - uClock * 0.75);
#else
  vec3 q = vec3(p.xz * 1.3 + drift + Z2.y, y * 1.8 - uClock * 0.2);
#endif
  q.xy += (vec2(vnoise3(q * 0.5 + 3.1), vnoise3(q * 0.5 + 7.7)) - 0.5) * 1.4;
  float n = fbm3(q);
  float ragged = (fbm3(vec3(o * 1.3, Z2.y + 4.0)) - 0.5) * 0.45;
#if STEAM
  // it hides whoever stands in it (sim veil.ts), so it is thick right out to the zone's radius and up past a hat, domed:
  // the noise only carves its rolls, and tears wisps off the top and the rim
  float dome = 1.0 - smoothstep(0.62, 1.0, length(vec2((rr + ragged) / reach * 0.88, y / H)));
  float body = dome * 1.2 - 0.45;
#else
  float edge = 1.0 - smoothstep(0.55 * reach, 1.05 * reach, rr + ragged);
  // thick low, thinning upward; lumps of it rising higher where the noise is high
  float body = edge * (1.0 - y / H) * 1.0 - 0.42;
#endif
#if STEAM
  // rolls: rounded swells with creases between them, as the fluid's steam has (|noise| is sharp where it passes a half)
  float roll = 1.0 - abs(2.0 * vnoise3(q * 1.3 + 11.0) - 1.0);
  n = mix(n, 1.22 - roll, 0.38);   // (as thick as without the rolls: it has to hide who stands in it)
#endif
  float d = (body + (n - 0.5) * 1.9) * Z2.x;
#if STEAM
  d *= smoothstep(0.0, 0.15, dome);   // no stray puffs past the dome, where the box would cut them square
#endif
  return vec3(max(d, 0.0), y / H, n);
}
void main() {
  vec4 Z = uZ[vI];
  vec3 c = vec3(Z.x, Z.y + topOf(vI) * 0.5 + 0.1, Z.z), h = vec3(sideOf(vI), topOf(vI) * 0.5 + 0.3, sideOf(vI));
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro);
  float tOut = min(length(vWorld - ro), sceneDist(rd));
  ro.y -= hill(vI, ro.xz - Z.xz); rd.y -= hill(vI, rd.xz);
  float tIn = boxEntry(ro, rd, c - h, c + h);
  if (tOut <= tIn) discard;
  float dt = (tOut - tIn) / ${STEPS}.0;
  float t = tIn + dt * marchJitter();
  vec3 col = vec3(0.0); float acc = 0.0;
  for (int s = 0; s < ${STEPS}; s++) {
    vec3 g = fog(ro + rd * t, vI);
    if (g.x > 0.0) {
      float a = (1.0 - exp(-g.x * DENSE * dt)) * smoothstep(0.0, 0.25, g.x);
      // white and lit where it is thick and high, cyan in its shade and low (covering: light added over the pale stone
      // goes cream)
#if STEAM
      // warm white lit, grey in its rolls (the spray's colours): the dome's side toward the light, and the noise's bulges.
      // (no second fog() toward the light: it would double what the compiler has to inline)
      vec3 toP = (ro + rd * t - vec3(Z.x, Z.y, Z.z)) / vec3(Z.w, topOf(vI), Z.w);
      float lit = dot(normalize(toP + 1e-4), vec3(-0.5, 0.72, -0.42)) + (g.z - 0.5) * 4.0;
      vec3 fc = mix(vec3(0.42, 0.43, 0.49), vec3(1.16, 1.1, 1.01), smoothstep(-0.2, 1.15, lit));
#else
      vec3 fc = mix(vec3(0.14, 0.42, 0.95), vec3(1.35, 1.5, 1.62), smoothstep(0.15, 0.75, g.x * 1.2 + g.y * 0.35));
#endif
      col += (1.0 - acc) * a * fc;
      acc += (1.0 - acc) * a;
      if (acc > 0.97) break;
    }
    t += dt;
  }
  if (acc < 0.004) discard;
#if STEAM
  fxColor = vec4(col, acc) * uZ2[vI].w;
#else
  fxColor = vec4(col * 0.9, acc * 0.9);
#endif
}`;

/** The frosted stone under every fog (one decal over all of them); under steam, damp darkened stone instead. */
const rime = (steam: boolean): string => /* glsl */ `
#define STEAM ${steam ? 1 : 0}
uniform vec4 uZ[${MAX}];
uniform vec4 uZ2[${MAX}];
uniform float uN;
vec4 decal(vec3 wp) {
  float k = 0.0;
  for (int i = 0; i < ${MAX}; i++) {
    if (float(i) >= uN) break;
    vec2 o = wp.xz - uZ[i].xz;
    float rr = length(o) / uZ[i].w, reach = mix(0.3, 1.0, smoothstep(0.0, ${ROLL_IN.toFixed(2)}, uZ2[i].z));
    float edge = 1.0 - smoothstep(0.7 * reach, 1.02 * reach, rr + (fbm3(vec3(o * 1.1, uZ2[i].y + 9.0)) - 0.5) * 0.4);
    k = max(k, edge * uZ2[i].x);
  }
  if (k <= 0.0) return vec4(0.0);
  float patchN = fbm3(vec3(wp.xz * 0.8, 11.0)), grain = vnoise3(vec3(wp.xz * 9.0, 3.0));
#if STEAM
  float damp = smoothstep(0.3, 0.6, patchN) * 0.5 + 0.5;
  return vec4(vec3(0.03, 0.028, 0.025) * k, 0.3 * damp * k);
#endif
  float v = 1.0 - abs(vnoise3(vec3(wp.xz * 1.6, 2.0)) * 2.0 - 1.0);
  float veins = smoothstep(0.955, 0.99, v) * smoothstep(0.35, 0.6, vnoise3(vec3(wp.xz * 0.9, 9.0)));
  float cov = smoothstep(0.35, 0.6, patchN + grain * 0.15);
  float a = (0.18 + 0.2 * cov + 0.05 * grain) * k;
  vec3 c = vec3(0.4, 0.75, 1.1) * 1.4 * (0.18 + 0.1 * cov) * k + vec3(1.0, 1.1, 1.2) * 1.4 * (0.12 * cov + 0.3 * veins) * k;
  return vec4(c, a);
}`;

export class ZoneFogs {
  readonly group = new THREE.Group();
  private readonly P = Array.from({ length: MAX }, () => new THREE.Vector4());
  private readonly P2 = Array.from({ length: MAX }, () => new THREE.Vector4());
  private readonly S = Array.from({ length: MAX }, () => new THREE.Vector2());
  private readonly U = { uS: { value: this.S }, uZ: { value: this.P }, uZ2: { value: this.P2 }, uClock: { value: 0 } };
  /** How many of them wet or frost the ground: the zones, not a veil on the move (its decal would be rebuilt every frame). */
  private readonly damp = { value: 0 };
  private geo: THREE.InstancedBufferGeometry;
  private readonly mesh: THREE.Mesh;
  private readonly rime: GroundDecal;
  /** Sim time each zone slot was first seen holding its current fog (keyed by slot, with where it is). */
  private seen = new Map<number, { t0: number; x: number; y: number }>();
  /** Sim time each body's Steam veil was first seen worn. */
  private readonly worn = new Map<number, number>();
  private lastT = -Infinity;

  /** `steam`: the Steam cloud (ZONE.steam) instead of Freezing fog (ZONE.frost). */
  constructor(heightAt: HeightAt, readonly steam = false) {
    this.geo = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry(2, 2, 2) as unknown as THREE.InstancedBufferGeometry);
    this.geo.instanceCount = 0;
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...this.U, ...FX_U }, vertexShader: vert(steam), fragmentShader: frag(steam), side: THREE.BackSide }));
    m.depthTest = false;
    this.mesh = new THREE.Mesh(this.geo, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.name = steam ? 'steamcloud.mist' : 'fog.mist';   // ?fxoff= (view3d/fx-off.ts)
    this.rime = new GroundDecal({ look: rime(steam), uniforms: { uZ: this.U.uZ, uZ2: this.U.uZ2, uN: this.damp }, order: -1 }, heightAt);
    this.rime.mesh.name = steam ? 'steamcloud.damp' : 'fog.rime';
    this.group.add(this.rime.mesh, this.mesh);
    this.group.name = steam ? 'steamcloud' : 'fog';
  }

  /** Forget when each fog appeared (a lab drawing another world). */
  reset(): void { this.seen.clear(); this.worn.clear(); this.lastT = -Infinity; }

  /** One frame at sim time t. `startAt`: when a cloud that waits (a boiled puddle's: boil.ts) starts to roll in, or null. */
  update(w: World, t: number, heightAt: HeightAt, lights: SpellLights | null, at?: (i: number) => [number, number], startAt?: (x: number, y: number) => number | null): void {
    const z = w.zones, watching = t >= this.lastT && t - this.lastT <= 0.25;
    this.lastT = t;
    let n = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    const put = (x: number, y: number, r: number, amount: number, seed: number, age: number, cover: number): void => {
      this.P[n].set(x, heightAt(x, y), y, r);
      this.S[n].set(...slopeRound(heightAt, x, y, r));
      this.P2[n].set(amount, seed, age, cover);
      if (lights) lights.add(x, heightAt(x, y) + 0.6, y, this.steam ? 0xffe2c4 : 0xbfe8ff, (this.steam ? 0.35 : 0.7) * amount, r + 1.5);
      n++;
    };
    for (let k = 0; k < MAX_ZONES && n < MAX_FOGS; k++) {
      if (z.type[k] !== (this.steam ? ZONE.steam : ZONE.frost)) { this.seen.delete(k); continue; }
      const x = z.x[k], y = z.y[k], r = z.r[k];
      let s = this.seen.get(k);
      if (!s || s.x !== x || s.y !== y || (s.t0 > t && startAt?.(x, y) !== s.t0)) { s = { t0: startAt?.(x, y) ?? (watching ? t : t - 9), x, y }; this.seen.set(k, s); }
      const age = t - s.t0, amount = Math.min(1, z.life[k] / 30) * Math.max(0, Math.min(1, age / 0.2 + 0.2));
      put(x, y, r, amount, (k * 37.7) % 23, age, COVER.cloud);
      x0 = Math.min(x0, x - r - 1); x1 = Math.max(x1, x + r + 1); z0 = Math.min(z0, y - r - 1); z1 = Math.max(z1, y + r + 1);
    }
    const zones = n;
    // the Steam veil: the same cloud, carried round its wearer, as wide as it scalds. A veil cast again while worn stays as thick.
    if (this.steam && at) {
      for (const s of this.worn.keys()) if (!steamVeil(w, s)) this.worn.delete(s);
      for (const s of wearersAbout(w)) {
        if (!steamVeil(w, s)) continue;
        if (!((this.worn.get(s) ?? NaN) <= t)) this.worn.set(s, watching ? t : t - 9);
        const [x, y] = at(s), age = t - this.worn.get(s)!;
        put(x, y, veilReach(w, s), Math.min(1, veilLeft(w, s) * DT * 2) * Math.min(1, age / 0.2 + 0.2), 5.3 + s * 4.1, age, COVER.veil * (STRUCT.auraRadius / veilReach(w, s)) ** 0.35);
      }
    }
    this.damp.value = zones; this.U.uClock.value = t;
    this.geo.instanceCount = n;
    this.group.visible = n > 0;
    this.rime.mesh.visible = zones > 0;
    if (zones) { this.rime.heightAt = heightAt; this.rime.cover({ x0, z0, x1, z1 }); }
  }

  dispose(): void { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); this.rime.dispose(); }
}
