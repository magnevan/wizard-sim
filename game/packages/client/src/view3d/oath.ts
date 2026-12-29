/**
 * The oath, drawn (sim doors.ts, oath-king.ts, oath-sword.ts): the doors the dead carry, with a fork beside each and the fire or ice on
 * them, the gravestones the knights hold before them, the dark behind the king's door, and the ground under his blows and his hands
 * (oath-marks.ts). The king and Yrsa are in oath-people.ts, and the bodies themselves are the dead's own models (bodies.ts). Read from
 * the world each frame.
 *
 * Which door is dangerous is told by its fork: it comes down and is drawn back before it thrusts, and stands upright else. With
 * somebody inside the ring they all point inwards. why: design/2026-12-29-doors-the-dead-carry
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARCH, DOORS, DOOR_IS, FORM, MAX_DOORS, OATH_PHASE, doorsNow, fellNow, formNow, oathNow, oathSite, ringPlace, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { moodLit } from '../world/mood';
import { BodyBurn } from './fx/body-burn';
import type { Glow } from './fx/lights';
import { hash } from './fx/math';
import { MAX } from './fx/statuses';
import { OathMarks } from './oath-marks';
import { OathPeople, inColour } from './oath-people';

type Ground = (x: number, y: number) => THREE.Vector3;
type At = readonly [number, number];
/** A door: u wide, high and thick, and u off the ground as it is carried. */
const WIDE = 2.24, HIGH = 1.75, THICK = 0.16, LIFT = 0.22;
/** Paint, worn down to the wood: each door comes from somebody's house. */
const PAINTS = ['#8a4638', '#4f747a', '#a5814f', '#66794f', '#7d5640', '#b7a683', '#56668a'].map((c) => new THREE.Color(c));
const CHAR = new THREE.Color('#1d1512'), WET = new THREE.Color('#3b4650'), ICED = new THREE.Color('#cfe4ec'), STONE = '#b9b4a6', FIRE = '#ff8a30';
/** A fork: u long, and u up that it is held. */
const LONG = 4.2, HELD = 1.3;
/** s the doors of a broken ring lie there, the last of them sinking into the ground. */
const LIES = 9, SINKS = 1.5;
const TAU = Math.PI * 2;
const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
const vec4s = (): THREE.Vector4[] => Array.from({ length: MAX }, () => new THREE.Vector4());

/** What stands for a body of these kinds is drawn here alone. */
export const isDoor = (arch: number): boolean => arch === ARCH.door;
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
/** The ice on a frozen door: what holds it to the ground, and what hangs off it; as the door stands, its outside to +x. */
function iceShape(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 9; k++) { const z = (k / 8 - 0.5) * WIDE * 1.08, h = 0.7 + hash(k * 2.3) * 0.75; parts.push(inColour(new THREE.ConeGeometry(0.2 + hash(k * 4.1) * 0.12, h, 5).rotateZ(-0.35 * hash(k * 1.7)).translate(0.16, h / 2, z), k % 3 ? '#b9dbe8' : '#e8f6fa')); }
  for (let k = 0; k < 6; k++) { const z = (k / 5 - 0.5) * WIDE * 0.92, h = 0.45 + hash(k * 5.9) * 0.6; parts.push(inColour(new THREE.ConeGeometry(0.1, h, 5).rotateX(Math.PI).translate(0.2, LIFT + HIGH - h / 2 + 0.05, z), '#d5edf4')); }
  parts.push(inColour(new THREE.BoxGeometry(0.34, 0.16, WIDE * 1.02).translate(0.02, LIFT + HIGH + 0.03, 0), '#eef8fb'));
  return mergeGeometries(parts)!;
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
  /** Per door: where its fork is, 1 levelled outwards, 0 upright, -1 inwards; and when that was. */
  private readonly levels = new Float64Array(MAX_DOORS);
  private levelled = 0;

  constructor(private readonly parent: THREE.Object3D, fx: THREE.Object3D, private readonly glow: Glow) {
    this.group.name = 'oath';
    const lit = (o: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ roughness: 0.92, ...o }); moodLit(m); return m; };
    const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number): THREE.InstancedMesh => { const i = new THREE.InstancedMesh(g, m, n); i.castShadow = i.receiveShadow = true; i.frustumCulled = false; i.raycast = () => {}; i.count = 0; return i; };
    this.doors = many(doorShape(), lit({ vertexColors: true }), MAX_DOORS * 2); this.doors.setColorAt(0, CHAR);
    this.forks = many(forkShape(), lit({ vertexColors: true }), MAX_DOORS);
    this.stones = many(stoneShape(), lit({ color: STONE }), 6);
    this.ice = many(iceShape(), lit({ vertexColors: true, roughness: 0.3, emissive: '#24424e', emissiveIntensity: 0.6 }), MAX_DOORS);
    this.dark = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 3.1), new THREE.MeshBasicMaterial({ color: '#0b0709' }));
    this.dark.raycast = () => {};
    this.group.add(this.doors, this.forks, this.stones, this.ice, this.dark, this.people.group, this.marks.group); fx.add(this.burn.mesh);
  }
  hide(): void { this.group.removeFromParent(); this.burn.count = 0; }

  /** `headAt`: the top of body i's head as it is posed (bodies.ts). */
  sync(w: World, alpha: number, drawnAt: (i: number) => At, headAt: (i: number) => THREE.Vector3 | null, ground: Ground): void {
    if (!this.group.parent) this.parent.add(this.group);
    const all = doorsNow(w), t = (w.clock[0] + alpha) / 60, now = oathNow(w)!, o = this.o;
    if (this.tick !== w.clock[0]) { this.was = this.tick === w.clock[0] - 1 ? this.is : new Map(); this.is = new Map(all.map((d) => [d.k, { x: d.x, y: d.y, face: d.face }])); this.tick = w.clock[0]; }
    const inward = formNow(w, FORM.ring)?.inward ?? false, ease = 1 - Math.exp(-clamp(t - this.levelled, 0, 0.1) * 14); this.levelled = t;
    let n = 0, f = 0, burns = 0, iced = 0;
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
      o.updateMatrix(); this.doors.setMatrixAt(n, o.matrix); this.doors.setColorAt(n++, this.c);
      if (d.is === DOOR_IS.up && d.frozen) { o.rotation.set(0, -face, 0, 'YXZ'); o.position.set(g.x, g.y, g.z); o.updateMatrix(); this.ice.setMatrixAt(iced++, o.matrix); }
      if (d.burnt && burns + 3 <= MAX) {
        const big = clamp(d.burnt * 9) * (d.burnt > 0.9 ? 0.75 : 1);
        for (let k = 0; k < 3; k++) { const off = (k - 1) * WIDE * 0.32; this.gas.uP.value[burns].set(x - cy * off + cx * 0.12, g.y + 0.5 + (k % 2 ? 0.9 : 0.1), y + cx * off + cy * 0.12, (2.3 + (k % 2) * 0.8) * big); this.gas.uS.value[burns].set(1, 0, 0, 0); this.gas.uS2.value[burns].set(0, 0.62, d.k * 2.7 + k, 0); burns++; }
        light.add(g); lights++;
      }
      // its fork, at the edge by the carrier's right hand
      if (d.is !== DOOR_IS.up) { this.levels[d.k] = 0; continue; }
      const way = inward && d.form === FORM.ring ? -1 : 1, wants = d.frozen ? 0 : way < 0 ? -1 : d.fork ? 1 : 0, level = (this.levels[d.k] += (wants - this.levels[d.k]) * ease), back = d.fork <= 1 ? d.fork * 1.3 : -1.6 * Math.sin((d.fork - 1) * Math.PI);
      const off = WIDE / 2 + 0.16, px = g.x - cy * off, pz = g.z + cx * off, start = -(0.4 + (1.1 + back) * Math.abs(level)) * way, tilt = (Math.PI / 2 - 0.1) * (1 - Math.abs(level)) - 0.04 * Math.abs(level) + 0.04 * Math.sin(t * 2 + d.k * 2);
      o.position.set(px + cx * start, g.y + 0.3 + (HELD - 0.3) * Math.abs(level) + step, pz + cy * start); o.rotation.set(0, -face + (way < 0 && level < 0 ? Math.PI : 0), tilt, 'YXZ');
      o.updateMatrix(); this.forks.setMatrixAt(f++, o.matrix);
    }
    // the ring that broke: its doors flat on the chalk, outwards
    const fell = fellNow(w), age = fell ? fell.t / 60 : LIES;
    if (fell && age < LIES) {
      for (let k = 0; k < fell.n; k++) {
        if (!(fell.mask & (1 << k)) || n >= MAX_DOORS * 2) continue;
        const { x, y, face: looks } = ringPlace(fell.n, k, fell.x, fell.y, fell.a), skew = (hash(k * 5.3 + fell.n) - 0.5) * 0.5, g = ground(x, y);
        const down = clamp(age / 0.4) ** 2, sinks = clamp((age - (LIES - SINKS)) / SINKS) * 0.5;
        o.position.set(g.x, g.y + 0.1 - sinks, g.z); o.rotation.set(0, -looks * TAU - skew * down, -down * (Math.PI / 2 - 0.05), 'YXZ'); o.updateMatrix();
        this.doors.setMatrixAt(n, o.matrix); this.doors.setColorAt(n++, this.c.copy(PAINTS[((k + 5) * 3) % PAINTS.length]));
      }
    }
    this.doors.count = n; this.forks.count = f; this.ice.count = iced;
    this.ice.instanceMatrix.needsUpdate = this.doors.instanceMatrix.needsUpdate = this.forks.instanceMatrix.needsUpdate = true; if (this.doors.instanceColor) this.doors.instanceColor.needsUpdate = true;
    this.gas.uClock.value = t; this.burn.count = burns;
    if (lights) { light.divideScalar(lights); light.y += 3.4; this.glow(light, FIRE, (9 + 3 * lights) * (0.9 + 0.1 * Math.sin(t * 19)), 15, 1.5); }

    this.people.sync(w, alpha, drawnAt, headAt, ground); this.marks.sync(w, alpha, drawnAt, ground);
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
}

/** The view while the round is fought: pulled out so that the ring and the way it goes are both in it, and leant to between the hollow's middle and the king. */
export class OathLook {
  private k = 0;
  private readonly at = { x: 0, y: 0 };
  frame(w: World, cx: number, cy: number, dt: number): { x: number; y: number; pull: number } {
    const now = oathNow(w), e = 1 - Math.exp(-clamp(dt, 0, 0.1) * 1.4);
    if (!now) { this.k = 0; return { x: 0, y: 0, pull: 1 }; }
    const { mid, r } = oathSite(w), f = formNow(w, FORM.ring), on = now.phase !== OATH_PHASE.waits && Math.hypot(cx - mid.x, cy - mid.y) < r + 6;
    this.k += ((on ? 1 : 0) - this.k) * e;
    this.at.x += ((f ? f.x - mid.x : 0) - this.at.x) * e; this.at.y += ((f ? f.y - mid.y : 0) - this.at.y) * e;
    return { x: (mid.x + this.at.x * GOES - cx) * LEANS * this.k, y: (mid.y + this.at.y * GOES - cy) * LEANS * this.k, pull: 1 + (PULLS - 1) * this.k };
  }
}
/** The share of the way there that the view leans, how far out it pulls, and how much of the king's way from the middle it goes with him. */
const LEANS = 0.5, PULLS = 1.28, GOES = 0.8;
