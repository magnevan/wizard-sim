/**
 * Magic that goblins hold, drawn (sim enemy-magic.ts): a shaman's flat pane of clear green glass, and the portals
 * (portal.ts). The goblin himself is drawn with the others (bodies.ts); here he gets his staff.
 *
 * His glass is nothing like Shield's gold (fx/force-field.ts) on purpose: nobody should take it for a friend's.
 *
 * All of it is read from the world, but for what a tick leaves behind (a pane's end, a blow on one, a goblin stepping out), kept by tick
 * so a rewind takes it back.
 */
import * as THREE from 'three';
import { AI, ARCH, EV, HEX, KIND, MAX_BODIES, MAX_RIFTS, MAX_SEATS, MAX_WALLS, RIFT, T, hasTrade, isCoachDoor, isEnemyGlass, isVidar, plies, riftHeldBy, type World } from '@wizard-sim/sim';
import staffUrl from '../../../../content/assets/shaman/staff.glb?url';
import { liveMeta, model } from '../art/model-pose';
import { modelLoader } from '../world/gltf';
import type { Bodies3D } from './bodies';
import { SHAMAN } from './bodies-track';
import type { BodyFx } from './fx/infusion';
import { CasterLook, castPose, lanternPose, levelled } from './caster-look';
import { TickList } from './fx/tick-list';
import { HASH, STEP, Tear, flinch, nextOne, type Leaver } from './portal';

/** A pane of theirs that is drawn here: Vidar's Shield is a dome of its own (class-view.ts). */
const ofGlass = (w: World, k: number): boolean => isEnemyGlass(w, k) && !isCoachDoor(w, k) && !isVidar(w, w.walls.owner[k]);

type Ground = (x: number, y: number) => THREE.Vector3;

/** The pane, u: how tall and how thick, and s it takes to rise, to sink again when it is let go, and its shards to be gone. */
const PANE = { high: 2.9, thick: 0.13, rises: 0.22, sinks: 0.3, falls: 1.3 } as const;
/** One that is carried (sim trades.ts): u off the ground, rad it leans back to him, u its ends bend round him, u it bobs; and threads of light he holds it by. */
const CARRY = { up: 0.5, leans: 0.17, bends: 1.1, bobs: 0.07 } as const;
/** Where the threads end: on the boss in its middle, and on its rim (shares of its half width and half height). */
const HOLDS: readonly (readonly [number, number])[] = [[0, 0], [-0.66, 0.82], [0.66, 0.82], [-0.6, -0.86], [0.6, -0.86]];
const SHAMANS = 16, UP = new THREE.Vector3(0, 1, 0), FLAT = new THREE.Quaternion();
const TAU = Math.PI * 2;

const PANE_VERT = /* glsl */ `
varying vec3 vAt; varying vec3 vN; varying vec3 vWorld;
uniform vec3 uSize; uniform float uBend;   // u its ends are bent back, when it is carried
void main() { vAt = position * uSize; vN = normal; vec4 p = modelMatrix * vec4(vAt + vec3(0., 0., uBend * 4. * position.x * position.x), 1.); vWorld = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
const PANE_FRAG = /* glsl */ `
varying vec3 vAt; varying vec3 vN; varying vec3 vWorld;
uniform vec3 uSize; uniform float uT, uHp, uSeed, uLive, uBend; uniform vec4 uHit;   // the last blow: along, up, s since, how hard
${HASH}
float cellEdge(vec2 p) {
  vec2 i = floor(p), f = fract(p); float a = 8., b = 8.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), r = g + h22(i + g) - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return sqrt(b) - sqrt(a);
}
void main() {
  vec3 deep = vec3(.07, .42, .27), pale = vec3(.42, .90, .66), white = vec3(.93, 1., .96), gold = vec3(1., .5, .07);
  vec2 q = vAt.xy, h = uSize.xy * .5; float up = vAt.y, held = step(.001, abs(uBend));
  // its cut edges, solid and green as thick glass is seen from the side
  if (abs(vN.z) < .5) { if (held > .5) discard; gl_FragColor = vec4(mix(deep, pale, .35 + .5 * smoothstep(-h.y, h.y, up)), .92 * uLive); }
  else {
    float d = min(h.x - abs(q.x), h.y - abs(q.y));
    if (held > .5) { vec2 o = abs(q) / h; d = (1. - pow(pow(o.x, 2.5) + pow(o.y, 2.3), .42)) * h.y; if (d <= 0.) discard; }   // the shape of a shield, not of a window
    float rim = 1. - smoothstep(0., .07, d), lip = exp(-d * 5.5);
    // broad slanting shines that slide as you walk past
    float s = q.x * .8 + q.y * .55 + uSeed + dot(cameraPosition.xz - vWorld.xz, vec2(.05, .03));
    float shine = smoothstep(.42, .5, fract(s * .33)) * (1. - smoothstep(.62, .66, fract(s * .33))) + .6 * smoothstep(.72, .74, fract(s * .33)) * (1. - smoothstep(.78, .8, fract(s * .33)));
    vec3 col = mix(deep, pale, .45 + .3 * lip); float a = .24 + .26 * lip;
    shine *= mix(1., .35, held); col = mix(col, white, shine * .65); a += shine * .2;
    col = mix(col, white, rim * .55); a = mix(a, .9, rim);
    if (held > .5) {   // one that is carried is clear, with golden lines: its rim, one within it, a boss where he holds it, and light that runs out from there
      float w = fwidth(d), m = length(q * vec2(.9, 1.)), run = pow(.5 + .5 * sin(d * 7. + uT * 4.), 8.);
      float line = smoothstep(0., w * 1.5, d) * (1. - smoothstep(.075, .075 + w * 1.5, d)), inner = 1. - smoothstep(.02, .02 + w * 1.5, abs(d - .3)), boss = 1. - smoothstep(.035, .035 + w * 1.5, abs(m - .2));
      col = mix(vec3(.74, .84, .82), white, shine * .8); a = .1 + .14 * lip + shine * .3;
      col = mix(col, gold, clamp(line + inner * .8 + boss + lip * .3 + run * .25, 0., 1.)); a = max(a + run * .05, max(line * .95, max(inner * (.4 + .4 * run), boss * .85)));
    }
    float hurt = 1. - uHp, r = distance(q, uHit.xy);
    if (hurt > .02) {
      float reach = .35 + 3.4 * hurt, e = min(cellEdge(q * 1.7 + uSeed), cellEdge(q * 3.3 + uSeed) * 1.5);
      float crack = (1. - smoothstep(.0, .055, e)) * (1. - smoothstep(reach * .6, reach, r + vnoise(q * 3.) * .5));
      col = mix(col, white, crack); a = max(a, crack * .95);
    }
    float hit = exp(-uHit.z * 7.) * uHit.w, ring = exp(-abs(r - uHit.z * 5.) * 9.) * exp(-uHit.z * 5.) * uHit.w;
    col = mix(col, white, clamp(hit * exp(-r * 1.6) + ring, 0., 1.)); a = min(1., a + hit * exp(-r * 1.6) * .8 + ring * .5);
    gl_FragColor = vec4(col, a * uLive);
  }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const SHADE_VERT = 'varying vec2 vUv; void main() { vUv = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const SHADE_FRAG = 'varying vec2 vUv; void main() { gl_FragColor = vec4(.05, .04, .08, .85 * (1. - smoothstep(.3, 1., length(vUv)))); }';

/** The pane in pieces: every corner of a shard carries its middle, so it can be thrown and turned whole. */
const SHARD_VERT = /* glsl */ `
attribute vec3 aMid; attribute vec4 aSeed;
uniform vec3 uSize; uniform float uAge; uniform vec2 uFrom;
varying float vA, vShade; varying vec2 vUv;
mat3 turn(vec3 k, float a) { float c = cos(a), s = sin(a); return mat3(c) + (1. - c) * outerProduct(k, k) + s * mat3(0., k.z, -k.y, -k.z, 0., k.x, k.y, -k.x, 0.); }
void main() {
  vec3 mid = aMid * uSize, off = position * uSize; vec2 away = mid.xy - uFrom; float r = length(away), t = max(0., uAge - r * .025);
  vec3 v = vec3(away / max(r, .2) * (1.4 + 2.2 * aSeed.x) + vec2(0., 1.6 * aSeed.y), (aSeed.z - .6) * 5.);
  float foot = -uSize.y * .5 + .06;
  vec3 p = mid + v * t - vec3(0., 5.5 * t * t, 0.);
  float land = step(p.y, foot); p.y = max(p.y, foot);
  mat3 m = turn(normalize(aSeed.xyz - .5 + vec3(.01)), t * (4. + 9. * aSeed.w));
  vec3 n = m * vec3(0., 0., 1.);
  p += m * off * (1. - .35 * smoothstep(.6, 1.3, uAge));
  vShade = abs(n.y) * .6 + aSeed.y * .4; vA = 1. - smoothstep(.75, ${PANE.falls.toFixed(2)}, uAge + aSeed.x * .25); vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`;
const SHARD_FRAG = /* glsl */ `
varying float vA, vShade; varying vec2 vUv; uniform float uGold;
void main() {
  float e = min(min(vUv.x, vUv.y), 1. - vUv.x - vUv.y), rim = 1. - smoothstep(.0, .07, e);
  vec3 col = mix(mix(vec3(.30, .66, .50), vec3(1., .74, .32), uGold), vec3(.93, 1., .96), clamp(vShade * .8 + rim * (1. - .6 * uGold), 0., 1.));
  gl_FragColor = vec4(col, vA * (.42 + .5 * rim + .25 * vShade));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** A pane of 1 x 1 (scaled in the shader) broken along an uneven grid, each cell in two. */
function shardGeometry(): THREE.BufferGeometry {
  const nx = 6, ny = 6, rnd = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
  const at = (i: number, j: number): [number, number] => [(i + (i && i < nx ? (rnd(i * 7 + j * 31) - 0.5) * 0.85 : 0)) / nx - 0.5, (j + (j && j < ny ? (rnd(i * 13 + j * 17 + 5) - 0.5) * 0.85 : 0)) / ny - 0.5];
  const P: number[] = [], M: number[] = [], S: number[] = [], U: number[] = [];
  let n = 0;
  const tri = (...c: [number, number][]) => {
    const mx = (c[0][0] + c[1][0] + c[2][0]) / 3, my = (c[0][1] + c[1][1] + c[2][1]) / 3, s = [rnd(++n), rnd(n + 0.3), rnd(n + 0.6), rnd(n + 0.9)];
    c.forEach(([x, y], k) => { P.push(x - mx, y - my, 0); M.push(mx, my, 0); S.push(...s); U.push(k === 0 ? 1 : 0, k === 1 ? 1 : 0); });
  };
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
    if ((i + j) % 2) { tri(a, b, c); tri(a, c, d); } else { tri(a, b, d); tri(b, c, d); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aMid', new THREE.Float32BufferAttribute(M, 3));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(S, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  return g;
}

const shader = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, more: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...more });

interface Blow { tick: number; owner: number; x: number; y: number; hard: number }
interface End { tick: number; x1: number; y1: number; x2: number; y2: number; side: number; broke: boolean; fromX: number; fromY: number }

/** On which side of pane k its caster carries it, 1 along its own z or -1; 0 for one that stands. */
function sideOf(w: World, k: number): number {
  const wl = w.walls, b = w.bodies, i = wl.owner[k], dx = wl.x2[k] - wl.x1[k], dy = wl.y2[k] - wl.y1[k];
  return hasTrade(w, i) ? Math.sign(dx * (b.y[i] - (wl.y1[k] + wl.y2[k]) / 2) - dy * (b.x[i] - (wl.x1[k] + wl.x2[k]) / 2)) || 1 : 0;
}

class Pane {
  readonly group = new THREE.Group(); /** On the ground below its middle. */ private readonly low = new THREE.Vector3();
  private readonly size = new THREE.Vector3(HEX.wide, PANE.high, PANE.thick);
  private readonly u = { uSize: { value: this.size }, uT: { value: 0 }, uHp: { value: 1 }, uSeed: { value: 0 }, uLive: { value: 1 }, uBend: { value: 0 }, uHit: { value: new THREE.Vector4(0, 0, 9, 0) } };
  private readonly s = { uSize: { value: this.size }, uAge: { value: 0 }, uFrom: { value: new THREE.Vector2() }, uGold: { value: 0 } };
  private readonly glass: THREE.Mesh;
  private readonly shards: THREE.Mesh;
  private readonly threads = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(HOLDS.length * 9), 3)), new THREE.MeshBasicMaterial({ color: '#ffb43c', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  /** Under one that is carried, so that it is seen to hang over the ground. */
  private readonly shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shader(SHADE_VERT, SHADE_FRAG, {}, { polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }));
  constructor(box: THREE.BufferGeometry, bits: THREE.BufferGeometry) {
    this.glass = new THREE.Mesh(box, shader(PANE_VERT, PANE_FRAG, this.u, { side: THREE.FrontSide }));
    this.shards = new THREE.Mesh(bits, shader(SHARD_VERT, SHARD_FRAG, this.s));
    for (const m of [this.shade, this.glass, this.shards, this.threads]) { m.frustumCulled = false; m.renderOrder = 3; this.group.add(m); }
  }
  /** Stands between two sim points, `up` of its height out of the ground. */
  private stand(x1: number, y1: number, x2: number, y2: number, up: number, ground: Ground): void {
    const a = ground(x1, y1).clone(), b = ground(x2, y2).clone();
    this.group.visible = true;
    this.size.set(Math.max(0.1, Math.hypot(b.x - a.x, b.z - a.z)), PANE.high * Math.max(0.01, up), PANE.thick);
    this.group.position.set((a.x + b.x) / 2, Math.min(a.y, b.y) + this.size.y / 2, (a.z + b.z) / 2);
    this.low.copy(this.group.position).setY(Math.min(a.y, b.y) + 0.2);
    this.group.rotation.set(0, -Math.atan2(b.z - a.z, b.x - a.x), 0, 'YXZ');
  }
  /** `tip`: where his hands or his staff hold it from, for one that is carried. */
  whole(w: World, k: number, t: number, hit: Blow | undefined, ground: Ground, tip?: THREE.Vector3): void {
    const wl = w.walls, age = t - wl.born[k] / 60, q = Math.min(1, age / PANE.rises);
    this.stand(wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k], q * (2 - q), ground);
    this.glass.visible = true; this.shards.visible = false;
    const side = sideOf(w, k); this.u.uBend.value = 0; this.threads.visible = !!tip && side !== 0;
    this.shade.visible = side !== 0; if (side) this.carried(w, wl.owner[k], side, t, tip);
    this.u.uT.value = t; this.u.uHp.value = wl.hp[k] / wl.maxHp[k]; this.u.uSeed.value = (wl.owner[k] * 1.7) % 5; this.u.uLive.value = 1;
    if (hit) this.u.uHit.value.set(along(wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k], hit.x, hit.y), 1.35 - this.size.y / 2, t - hit.tick / 60, hit.hard); else this.u.uHit.value.set(0, 0, 9, 0);
  }
  /** Off the ground, leaned back to whoever carries it, and bobbing with his steps; threads of light run to it from `tip`. */
  private carried(w: World, i: number, side: number, t: number, tip?: THREE.Vector3): void {
    const b = w.bodies, g = this.group, pace = Math.min(1, Math.hypot(b.vx[i], b.vy[i]) / 2);
    g.position.y += CARRY.up + 0.05 * Math.sin(t * 1.9) + CARRY.bobs * pace * Math.abs(Math.sin(t * 5.5));
    g.rotation.x = side * (CARRY.leans + 0.03 * pace * Math.sin(t * 5.5)); g.rotation.z = 0.02 * pace * Math.sin(t * 5.5 + 1);
    this.u.uBend.value = side * CARRY.bends;
    this.shade.scale.set(this.size.x * 0.95, 1, 2.1); g.updateMatrixWorld();
    this.shade.position.copy(g.worldToLocal(this.low.clone())); this.shade.quaternion.copy(g.quaternion).invert().multiply(FLAT.setFromAxisAngle(UP, g.rotation.y));
    if (!tip) return;
    const at = g.worldToLocal(tip.clone()), p = this.threads.geometry.attributes.position as THREE.BufferAttribute;
    const see = new THREE.Vector3(0, 0.77, 0.64).applyQuaternion(g.quaternion.clone().invert()), to = new THREE.Vector3(), wide = new THREE.Vector3(); // (as wide as they are, to the game's camera)
    HOLDS.forEach(([u, v], n) => {
      const thick = n ? 0.045 : 0.09; to.set(u * this.size.x / 2, v * this.size.y / 2, side * CARRY.bends * u * u);
      wide.subVectors(to, at).cross(see).setLength(thick);
      p.setXYZ(n * 3, at.x, at.y, at.z); p.setXYZ(n * 3 + 1, to.x - wide.x, to.y - wide.y, to.z - wide.z); p.setXYZ(n * 3 + 2, to.x + wide.x, to.y + wide.y, to.z + wide.z);
    });
    p.needsUpdate = true; (this.threads.material as THREE.MeshBasicMaterial).opacity = 0.4 + 0.12 * Math.sin(t * 7);
  }
  ended(e: End, t: number, ground: Ground): void {
    this.threads.visible = this.shade.visible = false; this.u.uBend.value = 0; this.s.uGold.value = Math.abs(e.side);
    const age = t - e.tick / 60;
    if (e.broke) {
      this.stand(e.x1, e.y1, e.x2, e.y2, 1, ground);
      this.glass.visible = false; this.shards.visible = true;
      this.s.uAge.value = age; this.s.uFrom.value.set(along(e.x1, e.y1, e.x2, e.y2, e.fromX, e.fromY), 1.35 - this.size.y / 2);
      return;
    }
    this.stand(e.x1, e.y1, e.x2, e.y2, e.side ? 1 : 1 - age / PANE.sinks, ground);
    if (e.side) { this.group.position.y += CARRY.up; this.group.rotation.x = e.side * CARRY.leans; this.u.uBend.value = e.side * CARRY.bends; } // (one that was carried fades in the air)
    this.glass.visible = true; this.shards.visible = false;
    this.u.uLive.value = 1 - age / PANE.sinks; this.u.uHit.value.set(0, 0, 9, 0);
  }
}
/** Where along the pane from (x1, y1) to (x2, y2) a sim point is, u from its middle. */
const along = (x1: number, y1: number, x2: number, y2: number, x: number, y: number): number => {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
  return Math.max(-L / 2, Math.min(L / 2, ((x - (x1 + x2) / 2) * dx + (y - (y1 + y2) / 2) * dy) / L));
};

/** The staff (tools/sprites-3d/shaman_staff.py): y runs up it from the grip to the crook. Fetched once and tried again until it comes. */
let staffModel: Promise<THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>> | null = null;
function loadStaff(use: (m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>) => void): void {
  const get = (): NonNullable<typeof staffModel> => modelLoader().loadAsync(staffUrl).then(({ scene }) => scene.getObjectByName('staff') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>)
    .catch((e) => { console.warn('the shamans have no staffs yet', e); return new Promise((r) => setTimeout(r, 5000)).then(get); });
  void (staffModel ??= get()).then(use);
}
/** s his clip for holding a portal open runs before it starts over. */
const HAUL_S = liveMeta(SHAMAN.model)?.clips.haul?.duration ?? 1;
/** A holder's strain: how often he throws his weight back (rad/s), how far that takes him (u) and tips him (rad), and u he is dragged in as his portal flinches. */
const STRAIN = { often: 2.6, back: 0.16, lean: 0.24, dragged: 0.9 } as const;
/** u from the grip to the middle of the crook. */
const CROOK = 1.18;

/** How he holds himself: a little bent, the staff up in one hand, the other out to the portal he holds, or as he casts (caster-look.ts); and a goblin stepping out of one starts from behind it. */
export function shamanBodyFx(w: World, i: number, alpha = 0): BodyFx | null {
  if (!w.magic || i < MAX_SEATS || w.bodies.kind[i] !== KIND.enemy || w.bodies.arch[i] !== ARCH.shaman) return null;
  const b = w.bodies, base: BodyFx = { lift: 0, lean: 0, away: [1, 0], flash: 0, props: [] };
  if (b.down[i] || b.frozen[i]) return base;
  if (b.stun[i]) return { ...base, stoop: 0.75, reach: [0.2, 0.5, -0.1] };
  const rift = riftHeldBy(w, i), holds = rift >= 0, sway = 0.07 * Math.sin(w.clock[0] / 11 + i), up = b.ai[i] === AI.windup ? Math.min(1, b.aiT[i] / T(0.6)) * 0.55 : 0;
  if (holds) {
    // he hauls: braced (his model's own clip) with an arm out to it, his weight thrown back again and again; and as it flinches it drags him a step in
    const now = (w.clock[0] + alpha) / 60, hurt = flinch(w, rift, w.clock[0] + alpha), m = w.magic, dx = m.x[rift] - b.x[i], dy = m.y[rift] - b.y[i], d = Math.hypot(dx, dy) || 1, heave = Math.max(0, Math.sin(now * STRAIN.often + i * 2.1)) ** 2;
    const drag = Math.min(STRAIN.dragged, d * 0.5) * hurt - STRAIN.back * heave * (1 - hurt);
    return { ...base, move: 'haul', t: (now + i * 0.9) % HAUL_S, reach: [0.95, 0.6, 0.75 + sway], off: [dx / d * drag, dy / d * drag], lean: STRAIN.lean * (0.45 + 0.55 * heave) * (1 - 2.2 * hurt), away: [-dx / d, -dy / d], stoop: 0.85 * hurt, flash: 0.7 * hurt };
  }
  const cast = castPose(w, i, base, alpha);
  if (cast) return cast;
  return { ...base, stoop: 0.18, reach: [0.25, 1, 0.45 + sway + up] };
}

const JOINTS = ['RightForeArm', 'RightHand'];
const AT = JOINTS.map(() => new THREE.Vector3()); // scratch, one a joint
const found = new WeakMap<THREE.Object3D, THREE.Object3D[] | null>();
/** The joints a shaman's staff hangs on, looked up once for each drawn body; null for a body without them. */
function jointsOf(root: THREE.Object3D): THREE.Object3D[] | null {
  let its = found.get(root);
  if (its === undefined) {
    const all = JOINTS.map((n) => root.getObjectByName(n));
    found.set(root, its = all.every((j) => j) ? all as THREE.Object3D[] : null);
  }
  return its;
}

/** The portal that somebody at sim (x, y) has just come out of: the nearest there is, or -1. (Whose he counts as, `from`, may be another's or none.) */
export function riftAt(w: World, x: number, y: number): number {
  const m = w.magic!; let best = -1, near = Infinity;
  for (let k = 0; k < MAX_RIFTS; k++) { const d = Math.hypot(m.x[k] - x, m.y[k] - y); if (m.st[k] !== RIFT.none && d < near) { near = d; best = k; } }
  return best;
}

export class EnemyMagicView {
  private readonly root = new THREE.Group();
  private readonly panes: Pane[] = [];
  private readonly tears: Tear[] = [];
  private readonly staffs: THREE.InstancedMesh;
  private readonly box = new THREE.BoxGeometry(1, 1, 1, 16);
  private readonly bits = shardGeometry();
  private readonly casters = new CasterLook();
  private readonly blows = new TickList<Blow>((r) => r, () => 20);
  private readonly ends = new TickList<End>((r) => r, (r) => (r.broke ? PANE.falls : PANE.sinks));
  /** Who has just come out: of which portal, after the one of which tick, from how far behind it (u), and which way (sim, a unit vector). */
  private readonly outs = new TickList<{ tick: number; who: number; rift: number; n: number; from: number; dx: number; dy: number }>((r) => r, () => STEP.s);
  /** The tick of every coming out, by portal. */
  private readonly exits = Array.from({ length: MAX_RIFTS }, () => new TickList<{ tick: number }>((r) => r, () => Infinity));
  /** Every pane as the last step left it, to know where one that went had stood. */
  private stood = new Map<number, { born: number; x1: number; y1: number; x2: number; y2: number; side: number }>();
  private spare: typeof this.stood = new Map();
  private last = 0;

  constructor(private parent: THREE.Object3D) {
    model(SHAMAN.model); // on its way before the first of them comes
    this.staffs = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial(), SHAMANS);
    this.staffs.castShadow = this.staffs.receiveShadow = true; this.staffs.frustumCulled = false; this.staffs.count = 0;
    loadStaff((m) => { this.staffs.geometry = m.geometry; this.staffs.material = m.material; this.root.add(this.staffs); });
    for (let k = 0; k < MAX_RIFTS; k++) { const t = new Tear(); this.tears.push(t); this.root.add(t.group, ...t.strands); }
    this.root.add(this.casters.group);
    parent.add(this.root);
  }

  hide(): void { this.root.removeFromParent(); }

  /** After each step, a replayed one too. */
  afterStep(w: World): void {
    if (!w.magic) return;
    const tick = w.clock[0], wl = w.walls;
    this.blows.rewind(tick - 1); this.ends.rewind(tick - 1); this.outs.rewind(tick - 1); for (const x of this.exits) x.rewind(tick - 1); // (a tick stepped again replaces what was kept of it)
    this.casters.afterStep(w);
    for (const e of w.events) {
      if (e.ev === EV.riftOut) {
        const rift = riftAt(w, e.x ?? 0, e.y ?? 0);
        if (rift < 0) continue;
        const a = w.magic.face[rift] * TAU, dx = Math.cos(a), dy = Math.sin(a), before = this.exits[rift].items.at(-1)?.tick ?? -1e6;
        this.exits[rift].push({ tick });
        this.outs.push({ tick, who: e.who, rift, n: before, from: Math.min(STEP.most, nextOne((tick - before) / 60)), dx, dy });
      }
      const was = e.ev === EV.wallHit ? this.stood.get(e.who) : undefined;
      if (was) this.blows.push({ tick, owner: e.who * 1e7 + was.born, x: e.x ?? 0, y: e.y ?? 0, hard: Math.min(1, 0.35 + (e.amount ?? 0) * 0.06) });
    }
    const now = this.spare;
    now.clear();
    for (let k = 0; k < MAX_WALLS; k++) if (ofGlass(w, k)) now.set(k, { born: wl.born[k], x1: wl.x1[k], y1: wl.y1[k], x2: wl.x2[k], y2: wl.y2[k], side: sideOf(w, k) });
    for (const [k, p] of this.stood) {
      if (now.get(k)?.born === p.born) continue;
      const mx = (p.x1 + p.x2) / 2, my = (p.y1 + p.y2) / 2, gone = w.events.find((e) => e.kind === 'burst' && (e.ev === EV.wallBreak || e.ev === EV.dismiss) && Math.hypot((e.x ?? 0) - mx, (e.y ?? 0) - my) < 1e-3);
      if (!gone) continue;
      const hit = this.blowOn(k, p.born);
      this.ends.push({ tick, x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2, side: p.side, broke: gone.ev === EV.wallBreak, fromX: hit?.x ?? mx, fromY: hit?.y ?? my });
    }
    this.spare = this.stood; this.stood = now;
    this.blows.prune(tick); this.ends.prune(tick); this.outs.prune(tick);
  }

  rewind(w: World): void {
    const tick = w.clock[0], wl = w.walls;
    this.blows.rewind(tick); this.ends.rewind(tick); this.outs.rewind(tick); for (const x of this.exits) x.rewind(tick); this.casters.rewind(tick);
    this.stood = new Map();
    if (w.magic) for (let k = 0; k < MAX_WALLS; k++) if (ofGlass(w, k)) this.stood.set(k, { born: wl.born[k], x1: wl.x1[k], y1: wl.y1[k], x2: wl.x2[k], y2: wl.y2[k], side: sideOf(w, k) });
  }

  private blowOn(k: number, born: number): Blow | undefined {
    const key = k * 1e7 + born, its = this.blows.items;
    for (let i = its.length - 1; i >= 0; i--) if (its[i].owner === key) return its[i];
    return undefined;
  }

  /** Of body i, on his way out of a portal, `at` ticks by the clock: how far back of where the sim has him he is drawn (u), how far behind the hole that is, and where along it. He sets out where the goblin behind the hole runs from (portal.ts). Null for anybody else. */
  private toGo(w: World, i: number, at: number): { out: { dx: number; dy: number; from: number; n: number; rift: number }; back: number; s: number; x: number } | null {
    const out = this.outs.items.find((o) => o.who === i), m = w.magic!, b = w.bodies;
    if (!out || !b.kind[i]) return null;
    const back = Math.max(0, 1 - Math.max(0, at - out.tick) / 60 / STEP.s) * (out.from + STEP.before), x = b.x[i] - m.x[out.rift], y = b.y[i] - m.y[out.rift];
    return { out, back, s: back - x * out.dx - y * out.dy, x: x * out.dy - y * out.dx };
  }
  /** Is body i still behind his portal? Then the goblin in the hole is him: his own body would stand in the court beside it. */
  behind(w: World, i: number, alpha: number): boolean { return (this.toGo(w, i, w.clock[0] + alpha)?.s ?? 0) > STEP.shows; }
  /** A goblin that has just come through is drawn from the portal on. */
  bodyFx(w: World, i: number, alpha: number): BodyFx | null {
    if (!w.magic) return null;
    const go = this.toGo(w, i, w.clock[0] + alpha);
    if (!go) return shamanBodyFx(w, i, alpha) ?? (w.bodies.arch[i] === ARCH.necromancer && !w.bodies.frozen[i] && !w.bodies.down[i] && w.bodies.kind[i] === KIND.enemy ? lanternPose(w, i, { lift: 0, lean: 0, away: [1, 0], flash: 0 }, alpha) : w.bodies.arch[i] === ARCH.cultPriest && plies(w, i) && !w.bodies.frozen[i] && !w.bodies.down[i] && !w.bodies.stun[i] ? castPose(w, i, { lift: 0, lean: 0, away: [1, 0], flash: 0 }, alpha) : null);
    return { lift: 0, off: [-go.out.dx * go.back, -go.out.dy * go.back], lean: 0, away: [1, 0], flash: 0 };
  }

  /** After the bodies are posed. `t` is the sim's clock (s). */
  sync(w: World, t: number, bodies: Bodies3D, cam: THREE.PerspectiveCamera, ground: Ground): void {
    const dt = Math.min(0.1, Math.max(0, t - this.last));
    this.last = t; this.root.visible = true;
    // out of the scene while there is none of it in the world: a hidden part is still walked every frame
    if (!this.any(w, bodies)) { this.root.removeFromParent(); return; }
    if (!this.root.parent) this.parent.add(this.root);
    const tips = this.dress(w, bodies, t * 60 - w.clock[0]);
    this.casters.sync(w, t, tips, ground);
    this.tears.forEach((r, k) => {
      const now: Leaver[] = this.outs.items.filter((o) => o.rift === k).flatMap((o) => { const go = this.toGo(w, o.who, t * 60); return go ? [{ s: go.s, x: go.x, from: o.from, n: o.n }] : []; });
      const last = this.exits[k].items.at(-1)?.tick ?? -1e6;
      r.sync(w, k, t, dt, tips, cam, ground, { n: last, since: Math.max(0, t - last / 60), now });
    });
    let n = 0;
    const next = (): Pane => { if (!this.panes[n]) { const p = new Pane(this.box, this.bits); this.panes.push(p); this.root.add(p.group); } return this.panes[n++]; };
    for (let k = 0; k < MAX_WALLS; k++) if (ofGlass(w, k)) next().whole(w, k, t, this.blowOn(k, w.walls.born[k]), ground, tips.get(w.walls.owner[k]));
    for (const e of this.ends.items) if (t >= e.tick / 60) next().ended(e, t, ground);
    for (; n < this.panes.length; n++) this.panes[n].group.visible = false;
  }

  private any(w: World, bodies: Bodies3D): boolean {
    if (this.ends.items.length || this.casters.busy || w.magic!.st.some((st) => st !== RIFT.none)) return true;
    for (const _ of bodies.drawn(w, ARCH.shaman)) return true;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.magic!.cast[i] || w.trades?.of[i] || plies(w, i)) return true; // (the necromancer in his last stand, and the cult's priests, who are no shamans)
    for (let k = 0; k < MAX_WALLS; k++) if (ofGlass(w, k)) return true;
    return false;
  }

  /** The staff in every shaman's hand, standing or fallen. Returns their crooks, by body. */
  private dress(w: World, bodies: Bodies3D, alpha: number): Map<number, THREE.Vector3> {
    const tips = new Map<number, THREE.Vector3>(), at = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    let n = 0;
    for (const d of bodies.drawn(w, ARCH.shaman)) {
      if (n >= SHAMANS) break;
      d.inst.root.updateWorldMatrix(true, true);
      const joints = jointsOf(d.inst.root);
      if (!joints) continue;
      const [elbow, hand] = joints.map((j, q) => j.getWorldPosition(AT[q]));
      const along = hand.clone().sub(elbow).normalize(), lean = along.clone().addScaledVector(UP, d.dead < 0 ? 2.4 : 0).normalize().lerp(new THREE.Vector3(Math.cos(d.face), 0.12, Math.sin(d.face)), d.dead < 0 ? 0.9 * levelled(w, d.who, alpha) : 0).normalize(), grip = hand.clone().addScaledVector(along, 0.1);
      this.staffs.setMatrixAt(n++, at.compose(grip, new THREE.Quaternion().setFromUnitVectors(UP, lean), one));
      if (d.dead < 0) tips.set(d.who, grip.addScaledVector(lean, CROOK));
    }
    this.staffs.count = n; this.staffs.instanceMatrix.needsUpdate = true;
    // (the necromancer casts out of his lantern)
    for (const d of bodies.drawn(w, ARCH.necromancer)) { const lamp = d.dead < 0 && (w.magic!.cast[d.who] || w.trades?.of[d.who]) ? bodies.heldAt(d.who, 'grave-lantern') : null; if (lamp) tips.set(d.who, lamp.clone()); }
    // (a priest out of his right hand)
    for (const d of bodies.drawn(w, ARCH.cultPriest)) { const hand = d.dead < 0 && plies(w, d.who) ? bodies.fists(d.who)?.[1] : null; if (hand) tips.set(d.who, hand.clone().addScaledVector(UP, 0.12)); }
    return tips;
  }
}
