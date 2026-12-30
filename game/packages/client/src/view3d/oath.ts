/**
 * The oath, drawn (sim doors.ts, oath-king.ts, oath-sword.ts): the doors the dead carry, the forks in their carriers' hands and the fire or ice on
 * them, the gravestones the knights hold before them, the dark behind the king's door, and the ground under his blows and his hands
 * (oath-marks.ts). The king and Yrsa are in oath-people.ts, and the bodies themselves are the dead's own models (bodies.ts). Read from
 * the world each frame.
 *
 * Which door is dangerous is told by its fork: it comes down and is drawn back before it thrusts, and stands upright else. With
 * somebody inside the ring they all point inwards. why: design/2026-12-29-doors-the-dead-carry
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARCH, DOORS, DOOR_IS, FORM, MAX_DOORS, OATH_PHASE, doorsNow, fellNow, formNow, oathNow, oathSite, ringPlace, type World, taleEnded } from '@wizard-sim/sim';
import { tag } from '../census';
import { moodLit } from '../world/mood';
import { BodyBurn } from './fx/body-burn';
import type { Glow } from './fx/lights';
import { hash } from './fx/math';
import { MAX } from './fx/statuses';
import { OathMarks } from './oath-marks';
import { LEVELS, OathPeople, inColour } from './oath-people';
import { OathArmy } from './oath-army';
import { Thuds } from './oath-dust';
import { forkShape, stoneShape } from './oath-props';
import { OathSlab } from './oath-slab';
import { OathLandView } from './oath-land';

type Ground = (x: number, y: number) => THREE.Vector3;
type At = readonly [number, number];
/** A door: u wide, high and thick, and u off the ground as it is carried. */
const WIDE = 2.24, HIGH = 1.92, THICK = 0.14, LIFT = 0.22;
/** u up that its arch starts, and how broad its frame is. */
const SHOULDER = 1.3, FRAME = 0.17;
/** Paint, worn down to the wood: each door comes from somebody's house. */
export const PAINTS = ['#94453a', '#4c7683', '#6d8a4c', '#4f6794', '#a5493c', '#5c8068', '#b08a4a'].map((c) => new THREE.Color(c));
const CHAR = new THREE.Color('#1d1512'), WET = new THREE.Color('#3b4650'), ICED = new THREE.Color('#cfe4ec'), FIRE = '#ff8a30';
/** u from a fork's butt that it is held, outwards and inwards. */
const HELD = [1, 1.3] as const;
/** s the doors of a broken ring lie there, the last of them sinking into the ground. */
const LIES = 9, SINKS = 1.5;
const TAU = Math.PI * 2;
const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
const vec4s = (): THREE.Vector4[] => Array.from({ length: MAX }, () => new THREE.Vector4());

/** What stands for a body of these kinds is drawn here alone. */
export const isDoor = (arch: number): boolean => arch === ARCH.door;
/** How high the door is `z` u from its middle: an arch from its shoulders up. */
const topAt = (z: number): number => SHOULDER + (HIGH - SHOULDER) * Math.sqrt(Math.max(0, 1 - (z / (WIDE / 2)) ** 2));
/** A flat piece with this outline (z, y), `thick` u through, its middle `x` u out. */
function slab(points: readonly (readonly [number, number])[], thick: number, x: number, colour: string, hole?: readonly (readonly [number, number])[]): THREE.BufferGeometry {
  const s = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(-z, y)));
  if (hole) s.holes.push(new THREE.Path(hole.map(([z, y]) => new THREE.Vector2(-z, y))));
  return inColour(new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2).rotateY(Math.PI / 2).translate(x, 0, 0), colour);
}
const across = (from: number, to: number, n: number): number[] => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
/** A door's boards under their arch, its foot in the origin and its outside to +x, white: each has its own paint. */
export function boardsShape(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], w = (WIDE - FRAME) / 6;
  for (let k = 0; k < 6; k++) {
    const z = (k - 3) * w, v = Math.round(255 * (0.74 + 0.26 * hash(k * 3.1))), low = 0.03 + hash(k * 7.7) * 0.07;
    parts.push(slab([[z + 0.018, low], [z + w - 0.018, low], ...across(z + w - 0.018, z + 0.018, 4).map((q) => [q, topAt(q) - FRAME * 0.4] as const)], THICK * (0.8 + 0.3 * hash(k * 5.3)), 0, `rgb(${v},${v},${v})`));
  }
  return mergeGeometries(parts)!;
}
/** What holds the boards together: a frame round the arch, iron straps with spearheads and a ring on the outside, and on the inside two battens and the leather strap an arm goes through. */
export function trimShape(): THREE.BufferGeometry {
  const iron = '#34333a', wood = '#7f7268', rim = across(WIDE / 2, -WIDE / 2, 16).map((z) => [z, topAt(z)] as const), k = 1 - FRAME / (WIDE / 2), out = THICK / 2 + 0.05;
  const parts = [slab([[-WIDE / 2, 0], [WIDE / 2, 0], ...rim], THICK + 0.12, 0, wood, [[-WIDE / 2 * k, FRAME * 0.7], ...rim.map(([z, y]) => [z * k, y - FRAME] as const).reverse(), [WIDE / 2 * k, FRAME * 0.7]])];
  for (const y of [0.42, SHOULDER - 0.06]) {
    parts.push(slab([[-WIDE / 2, y - 0.07], [WIDE * 0.2, y - 0.055], [WIDE * 0.24, y - 0.13], [WIDE * 0.36, y], [WIDE * 0.24, y + 0.13], [WIDE * 0.2, y + 0.055], [-WIDE / 2, y + 0.07]], 0.07, out + 0.03, iron));
    for (const z of [-0.42, -0.2, 0.04]) parts.push(inColour(new THREE.SphereGeometry(0.05, 6, 4).translate(out + 0.07, y, z * WIDE), '#6c6a70'));
    parts.push(inColour(new THREE.BoxGeometry(0.1, 0.2, WIDE * 0.84).translate(-out, y, 0), '#75604a'));
  }
  parts.push(inColour(new THREE.BoxGeometry(0.05, 0.2, 0.14).translate(out + 0.02, 0.86, WIDE * 0.31), iron), inColour(new THREE.TorusGeometry(0.13, 0.03, 5, 12).rotateY(Math.PI / 2).translate(out + 0.07, 0.78, WIDE * 0.31), iron));
  parts.push(inColour(new THREE.TorusGeometry(0.17, 0.035, 4, 10, Math.PI).rotateZ(Math.PI / 2).scale(1, 1, 3.2).translate(-out, 1.04, 0.36), '#5a3a26'));
  return mergeGeometries(parts)!;
}
/** The ice on a frozen door: what holds it to the ground, and what hangs off it; as the door stands, its outside to +x. */
function iceShape(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 9; k++) { const z = (k / 8 - 0.5) * WIDE * 1.08, h = 0.7 + hash(k * 2.3) * 0.75; parts.push(inColour(new THREE.ConeGeometry(0.2 + hash(k * 4.1) * 0.12, h, 5).rotateZ(-0.35 * hash(k * 1.7)).translate(0.16, h / 2, z), k % 3 ? '#b9dbe8' : '#e8f6fa')); }
  for (let k = 0; k < 6; k++) { const z = (k / 5 - 0.5) * WIDE * 0.92, h = 0.45 + hash(k * 5.9) * 0.6; parts.push(inColour(new THREE.ConeGeometry(0.1, h, 5).rotateX(Math.PI).translate(0.2, LIFT + HIGH - h / 2 + 0.05, z), '#d5edf4')); }
  parts.push(inColour(new THREE.BoxGeometry(0.34, 0.16, WIDE * 1.02).translate(0.02, LIFT + HIGH + 0.03, 0), '#eef8fb'));
  return mergeGeometries(parts)!;
}
interface Pose { x: number; y: number; face: number }

export class OathView {
  private readonly group = tag(new THREE.Group(), 'props');
  private readonly doors: THREE.InstancedMesh;
  private readonly trims: THREE.InstancedMesh;
  private readonly forks: THREE.InstancedMesh;
  private readonly stones: THREE.InstancedMesh;
  private readonly ice: THREE.InstancedMesh;
  private readonly dark: THREE.Mesh;
  private readonly gas = { uP: { value: vec4s() }, uS: { value: vec4s() }, uS2: { value: vec4s() }, uClock: { value: 0 } };
  private readonly burn = new BodyBurn(MAX, this.gas);
  private readonly o = new THREE.Object3D();
  private readonly c = new THREE.Color();
  /** Each door's pose at the last two ticks, so that they glide between them as bodies do. */
  private was = new Map<number, Pose>();
  private is = new Map<number, Pose>();
  private tick = -1;
  private readonly people = new OathPeople();
  private readonly marks = new OathMarks();
  private readonly thuds = new Thuds();
  private readonly army = new OathArmy(this.thuds);
  private readonly slab = new OathSlab(this.thuds);
  private readonly land = new OathLandView();
  /** When LEVELS were last eased. */
  private levelled = 0;

  constructor(private readonly parent: THREE.Object3D, fx: THREE.Object3D, private readonly glow: Glow) {
    this.group.name = 'oath';
    const lit = (o: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ roughness: 0.92, ...o }); moodLit(m); return m; };
    const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number): THREE.InstancedMesh => { const i = new THREE.InstancedMesh(g, m, n); i.castShadow = i.receiveShadow = true; i.frustumCulled = false; i.raycast = () => {}; i.count = 0; return i; };
    this.doors = many(boardsShape(), lit({ vertexColors: true }), MAX_DOORS * 2); this.doors.setColorAt(0, CHAR);
    this.trims = many(trimShape(), lit({ vertexColors: true, roughness: 0.75 }), MAX_DOORS * 2); this.trims.setColorAt(0, CHAR);
    this.forks = many(forkShape(), lit({ vertexColors: true }), MAX_DOORS);
    this.stones = many(stoneShape(), lit({ vertexColors: true }), 6);
    this.ice = many(iceShape(), lit({ vertexColors: true, roughness: 0.3, emissive: '#24424e', emissiveIntensity: 0.6 }), MAX_DOORS);
    this.dark = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 3.1), new THREE.MeshBasicMaterial({ color: '#0b0709' }));
    this.dark.raycast = () => {};
    this.group.add(this.doors, this.trims, this.forks, this.stones, this.ice, this.dark, this.people.group, this.marks.group, this.thuds.group, this.army.group, this.slab.group, this.land.group); fx.add(this.burn.mesh);
  }
  hide(): void { this.group.removeFromParent(); this.burn.count = 0; }

  afterStep(w: World): void { this.land.afterStep(w); }
  /** `palm`: the middle of body i's right hand as it is posed, `held`: a thing it holds, and `bone`: one of its bones, if they are known. */
  sync(w: World, alpha: number, drawnAt: (i: number) => At, ground: Ground, palm: (i: number, left?: boolean) => THREE.Vector3 | null, held: (i: number, name: string) => THREE.Object3D | null, bone: (i: number, name: string) => THREE.Object3D | null): void {
    if (!this.group.parent) this.parent.add(this.group);
    const all = doorsNow(w), t = (w.clock[0] + alpha) / 60, now = oathNow(w)!, o = this.o;
    if (this.tick !== w.clock[0]) { this.was = this.tick === w.clock[0] - 1 ? this.is : new Map(); this.is = new Map(all.map((d) => [d.k, { x: d.x, y: d.y, face: d.face }])); this.tick = w.clock[0]; }
    const inward = formNow(w, FORM.ring)?.inward ?? false, ease = 1 - Math.exp(-clamp(t - this.levelled, 0, 0.1) * 14); this.levelled = t;
    let n = 0, f = 0, burns = 0, iced = 0;
    const put = (paint: THREE.Color, trim: THREE.Color): void => { o.updateMatrix(); this.doors.setMatrixAt(n, o.matrix); this.doors.setColorAt(n, paint); this.trims.setMatrixAt(n, o.matrix); this.trims.setColorAt(n++, trim); };
    const light = new THREE.Vector3(); let lights = 0;
    for (const d of all) {
      if (d.is === DOOR_IS.ash) continue;
      const a = this.was.get(d.k), turn = a ? ((d.face - a.face + 1.5) % 1) - 0.5 : 0, near = a && Math.hypot(d.x - a.x, d.y - a.y) < 1.5;
      const x = near ? a.x + (d.x - a.x) * alpha : d.x, y = near ? a.y + (d.y - a.y) * alpha : d.y, face = (near ? a.face + turn * alpha : d.face) * TAU, cx = Math.cos(face), cy = Math.sin(face), g = ground(x, y).clone(), step = !d.frozen && (d.is === DOOR_IS.up || d.is === DOOR_IS.comes) ? Math.abs(Math.sin(t * 5.2 + d.k * 1.9)) * 0.07 : 0;
      // knocked flat it falls back over whoever holds it, and is heaved up again in its last half second; on its way in it is carried overhead
      const fallen = d.is === DOOR_IS.flat ? Math.min(clamp(d.t / 14), clamp((DOORS.flat * 60 - d.t) / 28)) : 0;
      o.rotation.set(0, -face, 0, 'YXZ'); o.scale.setScalar(1);
      if (d.is === DOOR_IS.comes) { o.position.set(g.x - cx * HIGH / 2, g.y + 2.35 + step, g.z - cy * HIGH / 2); o.rotation.z = -Math.PI / 2 + 0.08; }
      else { o.position.set(g.x + cx * fallen * 0.5, g.y + LIFT * (1 - fallen) + 0.12 * fallen + step, g.z + cy * fallen * 0.5); o.rotation.z = -0.06 - fallen * 1.46 + 0.03 * Math.sin(t * 2.3 + d.k); }
      this.c.copy(PAINTS[(d.k * 3) % PAINTS.length]).lerp(CHAR, clamp(d.burnt * 1.25)); if (d.frozen) this.c.lerp(ICED, 0.72); else if (d.soaked) this.c.lerp(WET, 0.6);
      const paint = this.c.clone(); this.c.set('#ffffff').lerp(CHAR, clamp(d.burnt * 1.1)); if (d.frozen) this.c.lerp(ICED, 0.6); else if (d.soaked) this.c.lerp(WET, 0.45);
      put(paint, this.c);
      if (d.is === DOOR_IS.up && d.frozen) { o.rotation.set(0, -face, 0, 'YXZ'); o.position.set(g.x, g.y, g.z); o.updateMatrix(); this.ice.setMatrixAt(iced++, o.matrix); }
      if (d.burnt && burns + 3 <= MAX) {
        const big = clamp(d.burnt * 9) * (d.burnt > 0.9 ? 0.75 : 1);
        for (let k = 0; k < 3; k++) { const off = (k - 1) * WIDE * 0.32; this.gas.uP.value[burns].set(x - cy * off + cx * 0.12, g.y + 0.5 + (k % 2 ? 0.9 : 0.1), y + cx * off + cy * 0.12, (2.3 + (k % 2) * 0.8) * big); this.gas.uS.value[burns].set(1, 0, 0, 0); this.gas.uS2.value[burns].set(0, 0.62, d.k * 2.7 + k, 0); burns++; }
        light.add(g); lights++;
      }
      // its fork, in the carrier's right hand (oath-people.ts bears) and past the door's edge
      if (d.is !== DOOR_IS.up) { LEVELS[d.k] = 0; continue; }
      const wants = d.frozen ? 0 : inward && d.form === FORM.ring ? -1 : d.fork ? 1 : 0, level = (LEVELS[d.k] += (wants - LEVELS[d.k]) * ease), m = Math.abs(level), hand = d.who < 0 ? null : palm(d.who);
      if (!hand) continue;
      const tilt = (Math.PI / 2 - 0.1) * (1 - m) - 0.04 * m + 0.03 * Math.sin(t * 2 + d.k * 2);
      o.rotation.set(0, -face + (level < 0 ? Math.PI : 0), tilt, 'YXZ');
      o.position.copy(hand).addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(o.quaternion), -(level < 0 ? HELD[0] + (HELD[1] - HELD[0]) * m : HELD[0]));
      o.position.y = Math.max(o.position.y, g.y + 0.03);
      o.updateMatrix(); this.forks.setMatrixAt(f++, o.matrix);
    }
    // the ring that broke: its doors flat on the chalk, outwards
    const fell = fellNow(w), age = fell ? fell.t / 60 : LIES;
    if (fell && age < LIES) {
      for (let k = 0; k < fell.n; k++) {
        if (!(fell.mask & (1 << k)) || n >= MAX_DOORS * 2) continue;
        const { x, y, face: looks } = ringPlace(fell.n, k, fell.x, fell.y, fell.a), skew = (hash(k * 5.3 + fell.n) - 0.5) * 0.5, g = ground(x, y);
        const down = clamp(age / 0.4) ** 2, sinks = clamp((age - (LIES - SINKS)) / SINKS) * 0.5;
        o.position.set(g.x, g.y + 0.1 - sinks, g.z); o.rotation.set(0, -looks * TAU - skew * down, -down * (Math.PI / 2 - 0.05), 'YXZ');
        put(PAINTS[((k + 5) * 3) % PAINTS.length], this.c.set('#ffffff'));
      }
    }
    this.doors.count = this.trims.count = n; this.forks.count = f; this.ice.count = iced;
    this.ice.instanceMatrix.needsUpdate = this.trims.instanceMatrix.needsUpdate = this.doors.instanceMatrix.needsUpdate = this.forks.instanceMatrix.needsUpdate = true; for (const q of [this.doors, this.trims]) if (q.instanceColor) q.instanceColor.needsUpdate = true;
    this.gas.uClock.value = t; this.burn.count = burns;
    if (lights) { light.divideScalar(lights); light.y += 3.4; this.glow(light, FIRE, (9 + 3 * lights) * (0.9 + 0.1 * Math.sin(t * 19)), 15, 1.5); }

    this.people.sync(w, alpha, drawnAt, ground); this.marks.sync(w, alpha, drawnAt, ground, held);
    this.army.sync(w, alpha, drawnAt, ground, palm, now.king >= 0 && now.phase === OATH_PHASE.march ? held(now.king, 'slab') : null, bone); this.slab.sync(w, alpha, drawnAt, ground, held); this.thuds.sync(t); this.land.sync(w, alpha, drawnAt, ground, palm, bone);
    // (once it is over each stands his own in the ground beside him, away from Yrsa and clear of his blade)
    const over = now.phase === OATH_PHASE.ended && now.stage > 0;
    let s = 0;
    for (const i of now.allies) {
      if (i === now.yrsa) continue;
      const [x, y] = drawnAt(i), face = w.bodies.face[i] * TAU, push = now.shoves > 0 || now.winds > 0 ? 0.25 : 0, b = w.bodies;
      const side = over && now.yrsa >= 0 && (b.x[now.yrsa] - x) * -Math.sin(face) + (b.y[now.yrsa] - y) * Math.cos(face) > 0 ? -1 : 1, out = over ? -0.3 : 0.85 + push, off = over ? 1.6 * side : 0;
      const g = ground(x + Math.cos(face) * out - Math.sin(face) * off, y + Math.sin(face) * out + Math.cos(face) * off);
      o.position.set(g.x, g.y + (over ? -0.15 : 0.35), g.z); o.rotation.set(0, -face, over ? 0.06 : -0.1, 'YXZ'); o.scale.setScalar(1); o.updateMatrix(); this.stones.setMatrixAt(s++, o.matrix);
    }
    this.stones.count = s; this.stones.instanceMatrix.needsUpdate = true;
    const door = oathSite(w).barrow, g = ground(door.x, door.y);
    this.dark.position.set(g.x, g.y + 1.55, g.z - 1.55);
  }
}

/** Where the view leans in each round: the share of the way there, how far out it pulls, and u north of the hollow's middle that it aims. The first goes `follows` of the king's own way from the middle. */
const VIEWS = {
  ring: { leans: 0.5, pull: 1.28, follows: 0.8 },
  // both blocks in it, the drummers at the barrow's foot and him on top of it: it stands still, so that the lanes are easy to judge
  army: { leans: 1, pull: 1.77, north: 14.6 },
  // and in on him while he is down among the levy
  down: { leans: 0.6, pull: 1.3 },
  // him and whoever he hammers at
  door: { leans: 0.65, pull: 1.1, south: 2.4 },
} as const;
/** Once a round is won, or all of them: the share of the way to Yrsa, and u south of her that it aims, so that she stands clear of the rune bar; and once she has sent them all home, u from her to the party's middle past which it lets go. */
const HERS = { leans: 0.9, south: 2, lets: 9 } as const;
/** u from the party that the view goes, at the most: they stay clear of the rune bar. */
const REACH = 17;
/** u from the king that the third round has the view, wherever he goes. */
const NEAR = 22;

/** The view while the king is fought: pulled out and leant so that what matters in the round is in it. */
export class OathLook {
  private k = 0;
  private readonly at = { x: 0, y: 0, leans: 0, pull: 1 };
  frame(w: World, cx: number, cy: number, dt: number): { x: number; y: number; pull: number } {
    const now = oathNow(w), e = 1 - Math.exp(-clamp(dt, 0, 0.1) * 1.4), a = this.at;
    if (!now) { this.k = 0; return { x: 0, y: 0, pull: 1 }; }
    const { mid, r } = oathSite(w), f = formNow(w, FORM.ring), b = w.bodies, P = OATH_PHASE, king = now.king, late = now.round === 3 && king >= 0, left = now.phase === P.ended && taleEnded(w) && now.yrsa >= 0 && Math.hypot(cx - b.x[now.yrsa], cy - b.y[now.yrsa]) > HERS.lets;
    const on = now.phase !== P.waits && !left && (late ? Math.hypot(cx - b.x[king], cy - b.y[king]) < NEAR : Math.hypot(cx - mid.x, cy - mid.y) < r + 6);
    const hers = (now.phase === P.won || now.phase === P.ended) && now.yrsa >= 0;
    const to = hers ? { x: b.x[now.yrsa], y: b.y[now.yrsa] + HERS.south, leans: HERS.leans, pull: VIEWS.ring.pull }
      : late ? { x: b.x[king], y: b.y[king] + VIEWS.door.south, ...VIEWS.door }
      : now.round === 2 && now.phase === P.down && now.stage === 1 ? { x: b.x[king], y: b.y[king], ...VIEWS.down }
      : now.round === 2 ? { x: mid.x, y: mid.y - VIEWS.army.north, ...VIEWS.army }
      : { x: mid.x + (f ? f.x - mid.x : 0) * VIEWS.ring.follows, y: mid.y + (f ? f.y - mid.y : 0) * VIEWS.ring.follows, ...VIEWS.ring };
    if (this.k < 0.01) Object.assign(a, { x: to.x, y: to.y, leans: to.leans, pull: to.pull });
    a.x += (to.x - a.x) * e; a.y += (to.y - a.y) * e; a.leans += (to.leans - a.leans) * e; a.pull += (to.pull - a.pull) * e;
    this.k += ((on ? 1 : 0) - this.k) * e;
    return { x: (a.x - cx) * a.leans * this.k, y: Math.max(-REACH, (a.y - cy) * a.leans) * this.k, pull: 1 + (a.pull - 1) * this.k };
  }
}
