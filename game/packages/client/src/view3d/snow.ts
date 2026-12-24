/**
 * The snow the harbor's cold brings into the academy's courtyard, from the moment the old soldier leans on the main gate
 * (sim main-gate.ts gateSnow): what lies there (world/snow.ts, through every material's uniforms), the flakes in the air,
 * and the wind that comes out along the road. Read from the world each frame, so a rollback or a checkpoint needs nothing undone.
 * The flakes are one mesh that goes along with the camera, the wind another at the gate; neither is drawn away from the snow.
 */
import * as THREE from 'three';
import { RING_PHASE, RS, T, ringPhase, drumAt, gateSnow, mainGateAt, YARD_FIRE, type World, roadBreaks, HARBOR_WAY } from '@wizard-sim/sim';
import { tag } from '../census';
import { turnLeaf } from '../world/kit-fence';
import { SNOW_GLSL, SNOW_U, SNOW_WAY } from '../world/snow';
import { NOISE_GLSL } from '../world/drift-shade';
import { yOf } from '../world/kit-render';
import { freeze } from './kit-batch';
import { sceneX, sceneZ } from './scene-map';

/** s for the cold to settle on what the open gate shows, how fast (u/s) it is seen to run on from there, and where that starts (u). */
const SETTLES = 1.7, RUNS = 26, FROM = 16;
/** How far (u) west of the gate the snow is at its thickest: the harbor stair. */
const THICKEST = 215;
/** The quay's outer edges from its stair's foot (u west, u south), and how high its planks lie (m). */
const QUAY = [22.7, 12.7, -12] as const;
/** The quarry is out of the cold: from the head of the haul road (u), where along the road it lies bare and where whole, and the same down the cliff south of the floor. */
const PIT = [3, 24, 8, 20] as const;
/** z (sim) north of which the courtyard's lawn has less and less. */
const NORTH = -12;
/** How far (u) east of the gate the camera looks at when none of the snow is in its picture any more: no pixel works it out from there on. */
const OUT = 75;
/** The thaw, from the moment that ice breaks up: s until it sets in at the road's foot, how fast (u/s) it runs out from there over the quay, s after which the rest goes with it, and how fast. */
const SETS_IN = 1.2, DRAWS = 3.7, QUAY_DONE = 20, REST = 70;
/** How much warmer the sun is round the road's foot once it is clear. */
const WARMER = 0.14;
/** How near (u) the camera is to the road's foot for the wet planks to be in its picture. */
const WET = 120;
/** s in which the flakes thin out to none, from the moment the ice over the haul road breaks up and the harbor's cold is over. */
const ENDS = 2.5;
/** Flakes, and the box (u) they fill round what the camera looks at. */
const FLAKES = 2000, BOX = [64, 15, 44] as const;
/** What the wind carries out through the gate: streaks and flakes; how far (u) it reaches. */
const STREAKS = 70, CHAFF = 170, WIND_REACH = 24;

/** How far (u) from the road's foot the snow is gone, `s` seconds after its ice began to break up. */
export const thawedTo = (s: number): number => Math.max(0, s - SETS_IN) * DRAWS + Math.max(0, s - QUAY_DONE) * REST;

const smooth = (u: number): number => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c); };
/** How hard the wind blows out of the gate, s seconds after the snow set in: a gust as it opens, then a steady draught. */
export const gustAt = (s: number): number => (s < 0 ? 0 : smooth(s / 1.2) * (0.4 + 0.6 * (1 - smooth((s - 6) / 6))));

const quads = (n: number, make: (k: number) => number[]): THREE.InstancedBufferGeometry => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n }, (_, k) => make(k)).flat()), 4));
  g.instanceCount = n;
  return g;
};
/** The same scatter every time: number n of flake k. */
const pick = (k: number, n: number): number => { const v = Math.sin(k * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); };

const FLAKE_VERT = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uTime, uFalls; uniform vec3 uAt, uBox;
  varying vec2 vQ; varying float vA;
  ${NOISE_GLSL}
  ${SNOW_GLSL}
  void main() {
    float near = aSeed.w;   // big soft ones among many small
    vec3 v = vec3(2.6 + 1.6 * near, -(2.0 + 1.5 * near), 0.5);
    vec3 p = aSeed.xyz * uBox + v * uTime;
    p.x += 0.5 * sin(uTime * 1.1 + aSeed.x * 40.0); p.z += 0.4 * cos(uTime * 0.9 + aSeed.z * 40.0);
    vec3 o = uAt - uBox * vec3(0.5, 0.0, 0.5);
    p = o + mod(p - o, uBox);
    float thick = 0.55 + 0.45 * smoothstep(snEnds.x, snEnds.y, p.x), f = snowField(p);
    vec3 e = abs(p - (o + uBox * 0.5)) / (uBox * 0.5);
    vA = f * step(fract(aSeed.x * 91.7 + aSeed.z * 13.1) + 1e-4, thick * uFalls) * (1.0 - smoothstep(0.85, 1.0, max(e.x, e.z))) * mix(1.0, 0.7, near);
    vQ = position.xy;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    mv.xy += position.xy * (vA > 0.01 ? mix(0.05, 0.12, near * near) : 0.0);
    gl_Position = projectionMatrix * mv;
  }`;
const WIND_VERT = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uTime, uGust; uniform vec3 uGate;
  varying vec2 vQ; varying float vA;
  void main() {
    float streak = step(aSeed.w, 0.0), sp = streak > 0.5 ? 0.62 : 0.4 + 0.3 * aSeed.x;
    float t = uTime * sp + aSeed.y * 7.0, u = fract(t), turn = floor(t), lane = fract(aSeed.x + turn * 0.618) * 2.0 - 1.0;
    float x = -3.0 + (${WIND_REACH.toFixed(1)} + 3.0) * u * mix(0.6, 1.0, uGust);
    float wide = 2.9 + 0.17 * max(x, 0.0);
    vec3 p = uGate + vec3(x, 0.0, lane * wide + 0.35 * sin(u * 9.0 + aSeed.y * 20.0));
    p.y += streak > 0.5 ? 0.12 + 0.5 * aSeed.z : 0.15 + 1.9 * aSeed.z * (1.0 - 0.6 * u) + 0.25 * sin(u * 14.0 + aSeed.y * 30.0);
    vA = uGust * smoothstep(0.0, 0.15, u) * (1.0 - smoothstep(0.45, 1.0, u)) * (streak > 0.5 ? 0.3 + 0.3 * aSeed.z : 0.85);
    vQ = vec2(position.x, position.y);
    if (streak > 0.5) {   // lying along the wind, low over the paving
      p += vec3(position.x * (1.2 + 1.8 * aSeed.x), 0.0, position.y * (0.05 + 0.13 * aSeed.y * aSeed.y) + position.x * lane * 0.45);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    } else {
      vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += position.xy * mix(0.04, 0.1, aSeed.x);
      gl_Position = projectionMatrix * mv;
    }
  }`;
const SOFT = /* glsl */ `
  varying vec2 vQ; varying float vA;
  void main() {
    float r = dot(vQ, vQ), a = vA * exp(-3.2 * r) * (1.0 - r);
    if (a < 0.01) discard;
    gl_FragColor = vec4(1.05, 1.3, 1.75, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** s the last of it takes to go once the party has Earth, if the harbor's thaw hasn't had it: the court they come back to is the golden one. */
const THAWS = 6;
const thawed = (w: World): number => (!w.ring || ringPhase(w) === RING_PHASE.whole ? 0 : ringPhase(w) !== RING_PHASE.hangs ? 1 : smooth(w.ring.state[RS.t] / T(THAWS)));

export class SnowView {
  private time = { value: 0 };
  private at = { value: new THREE.Vector3() };
  private gust = { value: 0 };
  /** How many of the flakes still fall, 0..1. */
  private falls = { value: 1 };
  private flakes: THREE.Mesh;
  private wind: THREE.Mesh;

  constructor(parent: THREE.Object3D, w: World) {
    const [gx, gy] = mainGateAt(w.def), [dx, dy] = drumAt(w), x = sceneX(gx), z = sceneZ(gy);
    SNOW_U.snK.value.set(0, 0, x, z);
    SNOW_U.snYard.value.set(sceneX(dx), sceneZ(dy), YARD_FIRE.rim);
    const foot = w.def.markers?.find((m) => m.id === 'quay-stair-foot');
    SNOW_U.snQuay.value.set(foot ? sceneX(foot.x - QUAY[0]) : 0, foot ? sceneZ(foot.y + QUAY[1]) : 0, foot ? yOf(QUAY[2]) : -1000);
    SNOW_U.snEnds.value.set(x, x - THICKEST, sceneZ(NORTH), 0);
    const road = w.def.markers?.find((m) => m.id === 'cliff-road-foot');
    SNOW_U.snThaw.value.set(road ? sceneX(road.x) : 0, road ? sceneZ(road.y) : 0, 0, 0);
    const pit = w.def.markers?.find((m) => m.id === 'quarry-mouth');
    if (pit) SNOW_U.snPit.value.set(sceneX(pit.x + PIT[0]), sceneX(pit.x + PIT[1]), sceneZ(pit.y + PIT[2]), sceneZ(pit.y + PIT[3]));
    // (from the quay to the main gate, without the corners that hardly turn)
    const to = HARBOR_WAY.findIndex((p) => p[0] >= gx - 3), turns = HARBOR_WAY.slice(0, to + 1).filter((p, k, all) => { const a = all[k - 1], b = all[k + 1]; return !a || !b || Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 0.5 * Math.hypot(b[0] - a[0], b[1] - a[1]); });
    if (turns.length > SNOW_WAY) throw new Error(`the trodden way has ${turns.length} corners, the snow's shader takes ${SNOW_WAY}`);
    const way = turns.map(([px, py]) => new THREE.Vector2(sceneX(px), sceneZ(py))), all = new THREE.Box2().setFromPoints(way).expandByScalar(4);
    SNOW_U.snWay.value.forEach((v, k) => v.copy(way[Math.min(k, way.length - 1)]));
    if (foot) SNOW_U.snWayBox.value.set(all.min.x, all.min.y, all.max.x, all.max.y); else SNOW_U.snWayBox.value.set(0, 0, -1, -1);
    const still = tag(new THREE.Group(), 'props');   // (neither moves: their shaders place them)
    const mesh = (geo: THREE.BufferGeometry, vertexShader: string, uniforms: Record<string, THREE.IUniform>): THREE.Mesh => {
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uTime: this.time, ...uniforms }, vertexShader, fragmentShader: SOFT, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      m.frustumCulled = false; m.visible = false; m.renderOrder = 4; m.raycast = () => undefined;
      still.add(tag(m, 'props'));
      return m;
    };
    this.flakes = mesh(quads(FLAKES, (k) => [pick(k, 1), pick(k, 2), pick(k, 3), pick(k, 4) ** 2]), FLAKE_VERT, { uAt: this.at, uFalls: this.falls, uBox: { value: new THREE.Vector3(...BOX) }, ...SNOW_U });
    this.wind = mesh(quads(STREAKS + CHAFF, (k) => [pick(k, 1), pick(k, 2), pick(k, 3), k < STREAKS ? 0 : 1]), WIND_VERT, { uGust: this.gust, uGate: { value: new THREE.Vector3(x, 0, z) } });
    parent.add(still); still.updateWorldMatrix(true, true); freeze(still);
  }

  /** `t`: the world's time (s); `target`: what the camera looks at. */
  sync(w: World, t: number, target: THREE.Vector3): void {
    turnLeaf(0, w.mainGate!.at[0]); turnLeaf(1, w.mainGate!.at[1]);
    const s = gateSnow(w), k = SNOW_U.snK.value, far = Math.hypot(target.x - k.z, target.z - k.w);
    k.x = s < 0 || target.x > k.z + OUT ? 0 : smooth((s + 0.15) / SETTLES) * (1 - thawed(w));
    k.y = FROM + RUNS * Math.max(0, s);
    this.gust.value = gustAt(s);
    SNOW_U.snEnds.value.w = s < 0 ? 0 : smooth(s / 7);
    this.time.value = t;
    this.at.value.copy(target);
    const broke = roadBreaks(w), thaw = SNOW_U.snThaw.value;
    thaw.z = thawedTo(broke); thaw.w = WARMER * smooth(broke / QUAY_DONE);
    // (all of it gone, only the quay is wet: nowhere else works anything out)
    if (thaw.z > THICKEST * 1.4 && Math.hypot(target.x - thaw.x, target.z - thaw.y) > WET) k.x = 0;
    this.falls.value = 1 - smooth(broke / ENDS);
    this.flakes.visible = s >= 0 && this.falls.value > 0 && k.x > 0 && target.x < k.z + BOX[0] / 2;
    this.wind.visible = s >= 0 && far < WIND_REACH + BOX[0] / 2;
  }

  /** Nothing of it is in this world. */
  hide(): void { SNOW_U.snK.value.x = 0; SNOW_U.snEnds.value.w = 0; SNOW_U.snThaw.value.z = SNOW_U.snThaw.value.w = 0; this.flakes.visible = this.wind.visible = false; }
}
