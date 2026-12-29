/**
 * The oath, drawn (sim doors.ts, oath-king.ts): the doors the dead carry, with the forks between them and the fire on them, King
 * Sverre's crown, Yrsa's plume, the gravestones her knights hold before them, and the dark behind his door. The bodies themselves are the
 * dead's own models (bodies.ts). Read from the world each frame.
 *
 * Which side is dangerous is told by its forks: on the front they are levelled and drawn back before they thrust, everywhere else
 * they stand upright. why: design/2026-12-29-doors-the-dead-carry
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARCH, DOORS, DOOR_IS, FORM, MAX_DOORS, OATH_PHASE, SIDES, carriesDoor, doorNow, doorsNow, fellNow, formNow, oathNow, oathSite, squareHalf, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { moodLit } from '../world/mood';
import { BodyBurn } from './fx/body-burn';
import type { Glow } from './fx/lights';
import { hash } from './fx/math';
import { MAX } from './fx/statuses';

type Ground = (x: number, y: number) => THREE.Vector3;
type At = readonly [number, number];
/** A door: u wide, high and thick, and u off the ground as it is carried. */
const WIDE = 2.24, HIGH = 2.4, THICK = 0.16, LIFT = 0.55;
/** Paint, worn down to the wood: each door comes from somebody's house. */
const PAINTS = ['#8a4638', '#4f747a', '#a5814f', '#66794f', '#7d5640', '#b7a683', '#56668a'].map((c) => new THREE.Color(c));
const CHAR = new THREE.Color('#1d1512'), WET = new THREE.Color('#3b4650'), GOLD = '#ffc53a', STONE = '#b9b4a6', PLUME = '#f6f1e4', BONE = '#e6dcc0', SOCKET = '#1a1210', FIRE = '#ff8a30';
/** Forks to a door, u long, and u up that they are held. */
const FORKS = 2, LONG = 4.2, HELD = 1.55;
/** s the doors of a fallen square lie there, the last of them sinking into the ground. */
const LIES = 9, SINKS = 1.5;
const TAU = Math.PI * 2;
const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
const vec4s = (): THREE.Vector4[] => Array.from({ length: MAX }, () => new THREE.Vector4());

/** What stands for a body of these kinds is drawn here alone. */
export const isDoor = (arch: number): boolean => arch === ARCH.door;
/** Whether body i stands behind a door it holds: those two are drawn with the door, as only their skulls, hands and feet show. On its way in, and once its door is gone, it is drawn as anybody. */
export const behindDoor = (w: World, i: number): boolean => { const k = w.oath && w.bodies.arch[i] === ARCH.skeleton ? carriesDoor(w, i) : -1; if (k < 0) return false; const is = doorNow(w, k)?.is; return is === DOOR_IS.up || is === DOOR_IS.flat; };
/** How much bigger than any other dead knight he is. */
export const KING_SIZE = 1.35;

/** Five boards, two battens and a slanting one on the outside, hinges and a ring; its foot in the origin and its outside to +x, the boards painted white (each door has its own colour) and the rest in its own. */
function doorShape(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], c = new THREE.Color();
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, colour: THREE.ColorRepresentation, turn = 0): void => {
    const g = new THREE.BoxGeometry(d, h, w).toNonIndexed().rotateX(turn).translate(x, y, z);
    c.set(colour);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
    parts.push(g);
  };
  for (let k = 0; k < 5; k++) { const v = 0.8 + 0.2 * hash(k * 3.1), top = hash(k * 7.7) * 0.12; box(WIDE / 5 - 0.03, HIGH - top, THICK, 0, (HIGH - top) / 2, (k - 2) * (WIDE / 5), new THREE.Color(v, v, v)); }
  const out = THICK / 2 + 0.05;
  for (const y of [0.45, HIGH - 0.5]) { box(WIDE - 0.1, 0.27, 0.12, out, y, 0, '#8d7a66'); box(WIDE * 0.55, 0.1, 0.05, out + 0.08, y, -WIDE * 0.2, '#2b2a2c'); }
  box(WIDE * 1.05, 0.22, 0.09, out, HIGH / 2, 0, '#7d6b58', 0.68);
  box(0.24, 0.24, 0.09, out + 0.05, HIGH * 0.5, WIDE * 0.34, '#2b2a2c');
  return mergeGeometries(parts)!;
}
/** Two of the dead behind their door, its outside to +x and the ground in the origin: their skulls over its edge and their shins to under it. The feet are apart (footShape), for they step. */
function carriersShape(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], c = new THREE.Color();
  const add = (g: THREE.BufferGeometry, colour: string): void => { const q = g.index ? g.toNonIndexed() : g; c.set(colour); q.deleteAttribute('uv'); q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3)); parts.push(q); };
  for (const z of [-DOORS.half, DOORS.half]) {
    const y = LIFT + HIGH + 0.2 + z * 0.1;
    add(new THREE.IcosahedronGeometry(0.36, 2).scale(1, 0.95, 0.88).translate(-0.3, y, z), BONE);
    add(new THREE.BoxGeometry(0.3, 0.2, 0.36).translate(-0.14, y - 0.3, z), BONE);
    for (const e of [-0.14, 0.14]) add(new THREE.IcosahedronGeometry(0.1, 1).translate(0.02, y + 0.01, z + e), SOCKET);
    add(new THREE.CylinderGeometry(0.08, 0.08, 2, 6).translate(-0.42, y - 1.3, z), BONE);
    for (let k = 0; k < 4; k++) add(new THREE.BoxGeometry(0.34, 0.09, 0.62 - k * 0.07).translate(-0.4, y - 0.68 - k * 0.24, z), BONE);
    add(new THREE.BoxGeometry(0.3, 0.2, 0.5).translate(-0.42, y - 1.85, z), BONE);
    for (const e of [-0.42, 0.42]) add(new THREE.BoxGeometry(0.3, 0.13, 0.2).translate(-0.02, LIFT + HIGH + 0.03, z + e), BONE);
  }
  return mergeGeometries(parts)!;
}
/** A bony shin and foot, its heel in the origin and its toes to +x. */
function footShape(): THREE.BufferGeometry {
  return mergeGeometries([new THREE.BoxGeometry(0.5, 0.13, 0.26).translate(0.14, 0.07, 0), new THREE.CylinderGeometry(0.075, 0.095, 0.8, 6).translate(-0.04, 0.45, 0)].map((g) => { const q = g.toNonIndexed(); q.deleteAttribute('uv'); return q; }))!;
}
/** A fork along +x, its butt in the origin. */
function forkShape(): THREE.BufferGeometry {
  const pole = new THREE.CylinderGeometry(0.05, 0.06, LONG - 0.7, 6).rotateZ(-Math.PI / 2).translate((LONG - 0.7) / 2, 0, 0).toNonIndexed(), parts: THREE.BufferGeometry[] = [pole];
  parts.push(new THREE.BoxGeometry(0.09, 0.09, 0.62).translate(LONG - 0.7, 0, 0).toNonIndexed());
  for (const z of [-0.27, 0, 0.27]) parts.push(new THREE.ConeGeometry(0.05, 0.8, 5).rotateZ(-Math.PI / 2).translate(LONG - 0.3, 0, z).toNonIndexed());
  const wood = new THREE.Color('#7a5a3a'), iron = new THREE.Color('#5c6068');
  parts.forEach((g, i) => { const c = i ? iron : wood; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, q) => [c.r, c.g, c.b][q % 3]), 3)); });
  return mergeGeometries(parts)!;
}
function crownShape(): THREE.BufferGeometry {
  const r = 0.44, parts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(r, r * 0.94, 0.26, 14, 1, true).toNonIndexed(), new THREE.TorusGeometry(r * 0.97, 0.055, 6, 14).rotateX(Math.PI / 2).translate(0, -0.12, 0).toNonIndexed()];
  // (seven points, as there are seven swords round the crown on the hillside)
  for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU; parts.push(new THREE.ConeGeometry(0.13, 0.42, 4).translate(Math.cos(a) * r, 0.3, Math.sin(a) * r).toNonIndexed(), new THREE.IcosahedronGeometry(0.075, 0).translate(Math.cos(a) * r, 0.53, Math.sin(a) * r)); }
  return mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g; }))!;
}
/** A gravestone, round at the top, its foot in the origin and its face to +x. */
function stoneShape(): THREE.BufferGeometry {
  const s = new THREE.Shape(), w = 0.72, h = 1.75;
  s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, h); s.absarc(0, h, w, 0, Math.PI, false); s.lineTo(-w, 0);
  return new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 8 }).translate(0, 0, -0.12).rotateY(Math.PI / 2);
}

interface Pose { x: number; y: number; face: number }

export class OathView {
  private readonly group = tag(new THREE.Group(), 'props');
  private readonly doors: THREE.InstancedMesh;
  private readonly forks: THREE.InstancedMesh;
  private readonly stones: THREE.InstancedMesh;
  private readonly carriers: THREE.InstancedMesh;
  private readonly feet: THREE.InstancedMesh;
  private readonly crown: THREE.Mesh;
  private readonly plume = new THREE.Group();
  private readonly dark: THREE.Mesh;
  private readonly gas = { uP: { value: vec4s() }, uS: { value: vec4s() }, uS2: { value: vec4s() }, uClock: { value: 0 } };
  private readonly burn = new BodyBurn(MAX, this.gas);
  private readonly o = new THREE.Object3D();
  private readonly c = new THREE.Color();
  /** Each door's pose at the last two ticks, so that they glide between them as bodies do. */
  private was = new Map<number, Pose>();
  private is = new Map<number, Pose>();
  private tick = -1;

  constructor(private readonly parent: THREE.Object3D, fx: THREE.Object3D, private readonly glow: Glow) {
    this.group.name = 'oath';
    const lit = (o: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ roughness: 0.92, ...o }); moodLit(m); return m; };
    const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number): THREE.InstancedMesh => { const i = new THREE.InstancedMesh(g, m, n); i.castShadow = i.receiveShadow = true; i.frustumCulled = false; i.raycast = () => {}; i.count = 0; return i; };
    this.doors = many(doorShape(), lit({ vertexColors: true }), MAX_DOORS * 2); this.doors.setColorAt(0, CHAR);
    this.forks = many(forkShape(), lit({ vertexColors: true }), MAX_DOORS * FORKS);
    this.stones = many(stoneShape(), lit({ color: STONE }), 6);
    this.carriers = many(carriersShape(), lit({ vertexColors: true }), MAX_DOORS);
    this.feet = many(footShape(), lit({ color: BONE }), MAX_DOORS * 4);
    this.crown = new THREE.Mesh(crownShape(), lit({ color: GOLD, metalness: 0.35, roughness: 0.35, emissive: '#7a4a00', emissiveIntensity: 0.55, side: THREE.DoubleSide }));
    const white = lit({ color: PLUME, emissive: '#5a564c', emissiveIntensity: 0.4 });
    for (let k = 0; k < 6; k++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24 - k * 0.018, 0), white); m.position.set(0.12 - k * 0.2, 0.3 + Math.sin(k * 0.62) * 0.34 - k * 0.035, 0); m.scale.set(1.25, 1.1, 0.62); m.castShadow = true; this.plume.add(m); }
    this.dark = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 3.1), new THREE.MeshBasicMaterial({ color: '#0b0709' }));
    for (const m of [this.crown, this.dark, ...this.plume.children as THREE.Mesh[]]) m.raycast = () => {};
    this.crown.castShadow = true;
    this.group.add(this.doors, this.carriers, this.feet, this.forks, this.stones, this.crown, this.plume, this.dark); fx.add(this.burn.mesh);
  }
  hide(): void { this.group.removeFromParent(); this.burn.count = 0; }

  /** `headAt`: the top of body i's head as it is posed (bodies.ts). */
  sync(w: World, alpha: number, drawnAt: (i: number) => At, headAt: (i: number) => THREE.Vector3 | null, ground: Ground): void {
    if (!this.group.parent) this.parent.add(this.group);
    const all = doorsNow(w), t = (w.clock[0] + alpha) / 60, now = oathNow(w)!, o = this.o;
    if (this.tick !== w.clock[0]) { this.was = this.tick === w.clock[0] - 1 ? this.is : new Map(); this.is = new Map(all.map((d) => [d.k, { x: d.x, y: d.y, face: d.face }])); this.tick = w.clock[0]; }
    const forms = [formNow(w, FORM.row), formNow(w, FORM.square)];
    let n = 0, f = 0, burns = 0, held = 0, feet = 0;
    const light = new THREE.Vector3(); let lights = 0;
    for (const d of all) {
      if (d.is === DOOR_IS.ash) continue;
      const a = this.was.get(d.k), turn = a ? ((d.face - a.face + 1.5) % 1) - 0.5 : 0, near = a && Math.hypot(d.x - a.x, d.y - a.y) < 1.5;
      const x = near ? a.x + (d.x - a.x) * alpha : d.x, y = near ? a.y + (d.y - a.y) * alpha : d.y, face = (near ? a.face + turn * alpha : d.face) * TAU, cx = Math.cos(face), cy = Math.sin(face), g = ground(x, y).clone(), step = d.is === DOOR_IS.up || d.is === DOOR_IS.comes ? Math.abs(Math.sin(t * 5.2 + d.k * 1.9)) * 0.07 : 0;
      // knocked flat it falls back over whoever holds it, and is heaved up again in its last half second; on its way in it is carried overhead
      const fallen = d.is === DOOR_IS.flat ? Math.min(clamp(d.t / 14), clamp((DOORS.flat * 60 - d.t) / 28)) : 0;
      o.rotation.set(0, -face, 0, 'YXZ'); o.scale.setScalar(1);
      if (d.is === DOOR_IS.comes) { o.position.set(g.x - cx * HIGH / 2, g.y + 2.35 + step, g.z - cy * HIGH / 2); o.rotation.z = -Math.PI / 2 + 0.08; }
      else { o.position.set(g.x + cx * fallen * 0.5, g.y + LIFT * (1 - fallen) + 0.12 * fallen + step, g.z + cy * fallen * 0.5); o.rotation.z = -0.06 - fallen * 1.46 + 0.03 * Math.sin(t * 2.3 + d.k); }
      this.c.copy(PAINTS[(d.k * 3) % PAINTS.length]).lerp(CHAR, clamp(d.burnt * 1.25)); if (d.soaked) this.c.lerp(WET, 0.6);
      o.updateMatrix(); this.doors.setMatrixAt(n, o.matrix); this.doors.setColorAt(n++, this.c);
      if (d.is === DOOR_IS.up) {
        o.rotation.set(0, -face, 0, 'YXZ'); o.position.set(g.x, g.y + step, g.z); o.updateMatrix(); this.carriers.setMatrixAt(held++, o.matrix);
        for (let k = 0; k < 4; k++) {
          const beat = t * 5.2 + d.k * 1.9 + (k % 2) * Math.PI, off = (k < 2 ? -1 : 1) * DOORS.half + (k % 2 ? 0.2 : -0.2), go = Math.sin(beat) * 0.16 - 0.06;
          o.position.set(g.x - cy * off + cx * go, g.y + Math.max(0, Math.cos(beat)) * 0.14, g.z + cx * off + cy * go); o.updateMatrix(); this.feet.setMatrixAt(feet++, o.matrix);
        }
      }
      if (d.burnt && burns + 3 <= MAX) {
        const big = clamp(d.burnt * 9) * (d.burnt > 0.9 ? 0.75 : 1);
        for (let k = 0; k < 3; k++) { const off = (k - 1) * WIDE * 0.32; this.gas.uP.value[burns].set(x - cy * off + cx * 0.12, g.y + 0.5 + (k % 2 ? 0.9 : 0.1), y + cx * off + cy * 0.12, (2.3 + (k % 2) * 0.8) * big); this.gas.uS.value[burns].set(1, 0, 0, 0); this.gas.uS2.value[burns].set(0, 0.62, d.k * 2.7 + k, 0); burns++; }
        light.add(g); lights++;
      }
      // forks: two between this door and the next
      const form = forms[d.form];
      if (d.is !== DOOR_IS.up || !form) continue;
      const front = Math.abs(((d.face - form.front + 2.5) % 1) - 0.5) < 0.1, back = front ? (form.fork <= 1 ? form.fork * 1.5 : -1.5 * Math.sin((form.fork - 1) * Math.PI)) : 0;
      for (let k = 0; k < FORKS; k++) {
        const off = (k ? 1 : -1) * (DOORS.wide / 2 - 0.13), px = g.x - cy * off, pz = g.z + cx * off, start = front ? -1.5 - back : -0.5;
        o.position.set(px + cx * start, g.y + (front ? HELD : 0.35) + step, pz + cy * start); o.rotation.set(0, -face, front ? -0.03 + 0.05 * Math.sin(t * 3 + d.k + k) : 1.38 + 0.05 * Math.sin(t * 2 + d.k * 2 + k), 'YXZ');
        o.updateMatrix(); this.forks.setMatrixAt(f++, o.matrix);
      }
    }
    // the square that fell open: its doors flat on the chalk, outwards
    const fell = fellNow(w), age = fell ? fell.t / 60 : LIES;
    if (fell && age < LIES) {
      const [hx, hy] = squareHalf(fell.n), sides = SIDES[fell.n];
      let k = 0;
      sides.forEach((count, side) => {
        for (let j = 0; j < count; j++, k++) {
          if (!(fell.mask & (1 << k)) || n >= MAX_DOORS * 2) continue;
          const face = (fell.a + side * 0.25) * TAU, out = side % 2 ? hy : hx, along = side % 2 ? hx : hy, off = (j - (count - 1) / 2) * ((2 * along) / count), skew = (hash(k * 5.3 + fell.n) - 0.5) * 0.5, x = fell.x + Math.cos(face) * out - Math.sin(face) * off, y = fell.y + Math.sin(face) * out + Math.cos(face) * off, g = ground(x, y);
          const down = clamp(age / 0.4) ** 2, sinks = clamp((age - (LIES - SINKS)) / SINKS) * 0.5;
          o.position.set(g.x, g.y + 0.1 - sinks, g.z); o.rotation.set(0, -face - skew * down, -down * (Math.PI / 2 - 0.05), 'YXZ'); o.updateMatrix();
          this.doors.setMatrixAt(n, o.matrix); this.doors.setColorAt(n++, this.c.copy(PAINTS[((k + 5) * 3) % PAINTS.length]));
        }
      });
    }
    this.doors.count = n; this.forks.count = f; this.carriers.count = held; this.feet.count = feet; this.carriers.instanceMatrix.needsUpdate = this.feet.instanceMatrix.needsUpdate = true; this.doors.instanceMatrix.needsUpdate = this.forks.instanceMatrix.needsUpdate = true; if (this.doors.instanceColor) this.doors.instanceColor.needsUpdate = true;
    this.gas.uClock.value = t; this.burn.count = burns;
    if (lights) { light.divideScalar(lights); light.y += 3.4; this.glow(light, FIRE, (9 + 3 * lights) * (0.9 + 0.1 * Math.sin(t * 19)), 15, 1.5); }

    this.wear(this.crown, now.king >= 0 ? headAt(now.king) : null, now.king >= 0 ? w.bodies.face[now.king] : 0, KING_SIZE, 0.62);
    this.wear(this.plume, now.yrsa >= 0 ? headAt(now.yrsa) : null, now.yrsa >= 0 ? w.bodies.face[now.yrsa] : 0, 1.25, -0.12);
    let s = 0;
    for (const i of now.allies) {
      if (i === now.yrsa) continue;
      const [x, y] = drawnAt(i), face = w.bodies.face[i] * TAU, g = ground(x, y), push = now.shoves > 0 || now.winds > 0 ? 0.25 : 0;
      o.position.set(g.x + Math.cos(face) * (0.85 + push), g.y + 0.35, g.z + Math.sin(face) * (0.85 + push)); o.rotation.set(0, -face, -0.1, 'YXZ'); o.scale.setScalar(1); o.updateMatrix(); this.stones.setMatrixAt(s++, o.matrix);
    }
    this.stones.count = s; this.stones.instanceMatrix.needsUpdate = true;
    const door = oathSite(w).barrow, g = ground(door.x, door.y);
    this.dark.position.set(g.x, g.y + 1.55, g.z - 1.55);
  }
  private wear(m: THREE.Object3D, at: THREE.Vector3 | null, face: number, size: number, up: number): void {
    m.visible = !!at;
    if (at) { m.position.set(at.x, at.y + up, at.z); m.rotation.set(0, -face * TAU, 0); m.scale.setScalar(size); }
  }
}

/** The view while the round is fought: pulled out so that the square and the way it goes are both in it, and leant to between the hollow's middle and the king. */
export class OathLook {
  private k = 0;
  private readonly at = { x: 0, y: 0 };
  frame(w: World, cx: number, cy: number, dt: number): { x: number; y: number; pull: number } {
    const now = oathNow(w), e = 1 - Math.exp(-clamp(dt, 0, 0.1) * 1.4);
    if (!now) { this.k = 0; return { x: 0, y: 0, pull: 1 }; }
    const { mid, r } = oathSite(w), f = formNow(w, FORM.square), on = now.phase !== OATH_PHASE.waits && Math.hypot(cx - mid.x, cy - mid.y) < r + 6;
    this.k += ((on ? 1 : 0) - this.k) * e;
    this.at.x += ((f ? f.x - mid.x : 0) - this.at.x) * e; this.at.y += ((f ? f.y - mid.y : 0) - this.at.y) * e;
    return { x: (mid.x + this.at.x * GOES - cx) * LEANS * this.k, y: (mid.y + this.at.y * GOES - cy) * LEANS * this.k, pull: 1 + (PULLS - 1) * this.k };
  }
}
/** The share of the way there that the view leans, how far out it pulls, and how much of the king's way from the middle it goes with him. */
const LEANS = 0.5, PULLS = 1.28, GOES = 0.8;
