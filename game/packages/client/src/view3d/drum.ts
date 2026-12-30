/**
 * The practice drum (sim drum.ts): the brass machine on its stone foot, four dark bronze arms turning on its cap with a
 * crossbar and two straw goblins on chains each, and the ring the straw sweeps. All of it is read from w.drum, so a
 * rollback needs nothing undone:
 *   - the arms turn by the state's angle, carried back by the speed to where `alpha` is between two steps
 *   - a knocked goblin is thrown on its back with its chain paid out, a folded arm drops its end to the ground
 *   - as it breaks loose the brass goes from gold to the violet of the court's lanterns, its light flickering on the
 *     ground, sparks and smoke out of it; it rocks on its foot, the arms jerk and dip, the chains fly out, and a goblin
 *     tears off at the old soldier (flungBy) and lies there
 *   - the danger lights on the ground only once the sergeant has said what to do; the brass splits open crack by crack, the
 *     drum shakes while it shudders, and a ring runs out from it as it bursts
 *   - stopped, it is a wreck: leaning, sooty, split, one arm bent, smoking (in the practice room till it starts over)
 * The drum and the goblin are models (yard-models.ts; tools/sprites-3d/drill_props.py), the arms and chains are made
 * here. Built the first time a drum world is drawn; the goblins and the chains' links are one instanced mesh each.
 */
import * as THREE from 'three';
import type { Glow } from './fx/lights';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DA, DRUM, DRUM_PHASE, DS, N_STRAW, STRAW_OUT, drumAt, drumLoose, drumStopped, flungBy, lineBegun, practiceDrum, type Flung, safeRadius, type World, SILENCE, T } from '@wizard-sim/sim';
import { smokeMesh } from '../world/kit-smoke';
import { drillModels } from './yard-models';
import { programKey } from '../world/program-key';

/** Heights (u): the drum's top (its model's, drill_props.py DRUM_H), and the arms, over everyone's heads. */
const TOP = 2.5, ARM_Y = 3.3;
/** How far out the arms reach, and a folded arm's droop (rad): its crossbar comes to rest just over the straw lying under it. */
const REACH: number = DRUM.ring, DROOP = Math.atan2(ARM_Y - 0.85, REACH);
/** A straw goblin hangs its feet this far off the ground (u), its ring this high up its model; lying down, this far off it. */
const HANG = 0.12, RING_AT = 1.5, LIE = 0.3;
/** u from one chain link to the next, and the most links a chain pays out. */
const LINK = 0.17, LINKS = 26;
/** The straw's own colour is taken down by this, or the yard's low sun burns its folds out. */
const STRAW_TONE = 0.8;
/** How bright the windows are while the drum is calm. */
const CALM_GLOW = 0.35;
/** s the dead drum's light takes to gutter out, and its level over that (0..1): down, up once, gone. */
const GUTTER_S = 0.45;
const gutter = (u: number): number => (u < 0.35 ? 0.55 - 1.4 * u : u < 0.6 ? 0.06 + 3.6 * (u - 0.35) : 0.96 * (1 - (u - 0.6) / 0.4));

/** What the overcharged brass goes to: the violet the court's lanterns burst in (view3d/teaching.ts). */
const HOT = new THREE.Color(0x8a24ff);

/** Its lit windows while nothing is wrong with it. */
const WARM = new THREE.Color(0xffa024);

/** What the shader below reads: `dead` takes the light out of the windows, `hot` turns all of it from gold to a glowing violet, `split` opens the cracks in it, `spent` blackens it (each 0..1). */
interface Wear { dead: { value: number }; hot: { value: number }; split: { value: number }; spent: { value: number } }

/** Lets a material show `wear`: its lit windows are those its emissive map marks. */
function wearable(m: THREE.MeshStandardMaterial, wear: Wear): void {
  if (m.userData.wear) { Object.assign(m.userData.wear, wear); return; }
  const box = (m.userData.wear = { ...wear }), before = m.onBeforeCompile, key = programKey(m);
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    Object.assign(s.uniforms, { uDead: box.dead, uHot: box.hot, uSplit: box.split, uSpent: box.spent, uHue: { value: HOT }, uWarm: { value: WARM } });
    s.vertexShader = `varying vec3 vOnDrum;\n${s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vOnDrum = position;')}`;
    s.fragmentShader = `uniform float uDead, uHot, uSplit, uSpent;
uniform vec3 uHue, uWarm;
varying vec3 vOnDrum;
float jag(float n) { return fract(sin(n * 91.7) * 437.5) - 0.5; }
// how deep in a crack that runs up the side from y0 to y1 at the bearing a0 (0 is toward the camera), jagged by its seed
float crackAt(vec3 p, float a0, float seed, float y0, float y1, float open) {
  float k = p.y * 4.0 + seed, off = mix(jag(floor(k)), jag(floor(k) + 1.0), fract(k)) * 0.75;
  float ends = smoothstep(y0, y0 + 0.35, p.y) * (1.0 - smoothstep(y1 - 0.35, y1, p.y)), away = abs(atan(p.x, p.z) - a0 - off) * length(p.xz);
  return p.z < 0.0 ? 0.0 : 1.0 - smoothstep(0.5, 1.0, away / max(0.001, 0.1 * ends * open));
}
${s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  float pane = step(0.05, dot(texture2D(emissiveMap, vEmissiveMapUv).rgb, vec3(0.333))), glow = max(totalEmissiveRadiance.r, max(totalEmissiveRadiance.g, totalEmissiveRadiance.b));
  diffuseColor.rgb = mix(diffuseColor.rgb, uWarm * max(diffuseColor.r, diffuseColor.b), pane * (1.0 - uHot));
  totalEmissiveRadiance = mix(uWarm * glow, totalEmissiveRadiance, uHot);
  diffuseColor.rgb *= 1.0 - 0.95 * uDead * pane;
  float brass = dot(diffuseColor.rgb, vec3(0.333)), soot = 0.8 + 0.2 * sin(vOnDrum.x * 5.0 + sin(vOnDrum.y * 4.0) * 1.5) * sin(vOnDrum.z * 4.0 + vOnDrum.y * 3.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.15, 0.13) * (0.3 + 1.6 * brass), uSpent * soot);
  diffuseColor.rgb = mix(diffuseColor.rgb, uHue * (0.25 + brass), 0.9 * uHot);
  totalEmissiveRadiance += uHue * uHot * (0.15 + 1.6 * brass);
  float torn = max(crackAt(vOnDrum, -0.35, 3.0, 0.3, 2.45, min(1.0, uSplit * 2.0)), max(crackAt(vOnDrum, 0.5, 11.0, 0.1, 2.2, uSplit * 2.0 - 1.0), crackAt(vOnDrum, 0.1, 27.0, 0.9, 2.0, uSplit * 2.0 - 1.0)));
  diffuseColor.rgb *= 1.0 - 0.96 * torn;
  totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(1.0, 0.8, 1.0) * 2.2 * uHot * uHot, torn);`)}`;
  };
  m.customProgramCacheKey = () => `${key()}|wearable`;
  m.needsUpdate = true;
}
const BURST_S = 0.45;
/** The goblin that flies off: how high it arcs, and how far short of the old soldier it comes to lie (u). */
const ARC = 1.1, SHORT = 1.3, ASIDE = 1.3;
/** u the violet's light on the ground reaches. */
const POOL = 5;
/** How far it rocks on its foot (rad): breaking loose, running wild, and left leaning once it has stopped; which way it is left (x, z). */
const ROCK = { breaking: 0.17, wild: 0.06, left: 0.18 }, LEFT_TO = new THREE.Vector3(0.75, 0, 0.66);
/** How far the arms dip and jerk (rad): breaking loose, and wild, when what the straw touches has to look like it. */
const DIP = { breaking: 0.24, wild: 0.05 };
/** How far out the goblins' chains fly (rad), the same. */
const OUT = { breaking: 0.6, wild: 0.25 };
/** The arm that ends bent: u out it gives, how far it stands up to there (rad), and its fall from there. */
const BEND = { at: 2.6, up: 0.12, down: 1.06 };
/** Its sparks: how many, how long each spray lives (s), and s from one to the next: breaking loose, and wild. */
const SPARKS = 48, SPRAY_S = 0.65, SPRAYS = { breaking: 0.4, wild: 0.9 };
/** A wobble (about -1..1) with no beat to it. */
const jitter = (t: number, seed: number): number => 0.5 * Math.sin(t * 23 + seed * 1.7) + 0.3 * Math.sin(t * 37.3 + seed * 4.1) + 0.2 * Math.sin(t * 11.1 + seed * 2.9);

export class DrumView {
  private group = new THREE.Group();
  /** What rocks: the drum and the arms on it. */
  private machine = new THREE.Group();
  private parent: THREE.Object3D;
  private hub = new THREE.Group();
  private drum = new THREE.Group();
  /** The drum's own material, once its model has loaded: the windows' light. */
  private windows: THREE.MeshStandardMaterial | null = null;
  private arms: THREE.Group[] = [];
  private straw: THREE.InstancedMesh | null = null;
  private links: THREE.InstancedMesh;
  private ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private wave: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly wear: Wear = { dead: { value: 0 }, hot: { value: 0 }, split: { value: 0 }, spent: { value: 0 } };
  private readonly sparks: THREE.InstancedMesh;
  private readonly smoke = smokeMesh({ z: 0, r: 0.3, puffs: 14, life: 2.6, rise: 2.6, drift: 1.1, grow: 1.9, lit: '#a79fb0', shade: '#3d3744' }, 1 / 0.6, 3);
  /** A straight arm, and one bent for good. */
  private readonly beam = armGeometry();
  private readonly bent = bentArm(armGeometry());
  /** Its light on the ground round it. */
  private pool: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private lightAt = new THREE.Vector3();
  /** Eased per arm (0 up, 1 folded) and per goblin (0 up, 1 knocked flat). */
  private fold = [0, 0, 0, 0];
  private flat = new Float64Array(N_STRAW);
  private last = 0;
  private bursts = 0;
  private burstAt = -9;
  private at = new THREE.Object3D();
  private hook = new THREE.Vector3();
  private eye = new THREE.Vector3();
  private pull = new THREE.Vector3();
  private lean = new THREE.Quaternion();
  /** Per arm, as drawn now: its dip (rad) and its bearing (rad). */
  private dips = [0, 0, 0, 0];
  private turns = [0, 0, 0, 0];

  constructor(parent: THREE.Object3D, private readonly glow: Glow) {
    const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 });
    this.machine.add(this.drum, this.hub);
    this.group.add(this.machine);
    // the collar the arms turn on, down over the cap's boss
    this.hub.add(shadowed(new THREE.Mesh(collarGeometry(), metal)));
    for (let a = 0; a < 4; a++) {
      const arm = new THREE.Group(), tilt = new THREE.Group();
      tilt.add(shadowed(new THREE.Mesh(this.beam, metal)));
      tilt.position.y = ARM_Y;
      arm.add(tilt);
      this.arms.push(arm);
      this.hub.add(arm);
    }
    const link = new THREE.TorusGeometry(0.075, 0.026, 4, 8).scale(0.72, 1.35, 1);
    this.links = shadowed(new THREE.InstancedMesh(link, new THREE.MeshStandardMaterial({ color: 0x4b4642, roughness: 0.6, metalness: 0.3 }), (N_STRAW + 1) * LINKS));
    this.links.frustumCulled = false;
    this.links.count = 0;
    this.group.add(this.links);
    const ground = (inner: number, outer: number, color: number) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
      m.position.y = 0.04;
      this.group.add(m);
      return m;
    };
    // the band the straw can touch a wizard in
    const safe = safeRadius();
    this.ring = ground(safe, 2 * STRAW_OUT - safe, 0xffffff);
    this.wave = ground(0.9, 1, 0xc9a0ff);
    this.pool = new THREE.Mesh(poolGeometry(), new THREE.MeshBasicMaterial({ color: HOT, transparent: true, vertexColors: true, depthWrite: false, toneMapped: false }));
    this.pool.position.y = 0.055;
    this.group.add(this.pool);
    this.sparks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.12, 0.12), new THREE.MeshBasicMaterial({ toneMapped: false }), SPARKS);
    this.sparks.frustumCulled = false;
    for (let i = 0; i < SPARKS; i++) this.sparks.setColorAt(i, new THREE.Color(i % 3 ? 0xffd98a : 0xb060ff));
    this.smoke.position.y = TOP + 0.3;
    this.group.add(this.sparks, this.smoke);
    this.parent = parent;
  }

  /** Out of the scene while nobody is near: a hidden group's matrices would still be updated every frame. */
  hide(): void { this.group.removeFromParent(); }

  /** The drum's and the goblins' models, once they have loaded. */
  private dress(): void {
    const m = drillModels();
    if (!m || this.straw) return;
    this.windows = m.drum.material;
    this.windows.emissiveIntensity = CALM_GLOW;
    wearable(this.windows, this.wear);
    m.straw.material.color.setScalar(STRAW_TONE);
    this.drum.add(shadowed(new THREE.Mesh(m.drum.geometry, m.drum.material)));
    this.straw = shadowed(new THREE.InstancedMesh(m.straw.geometry, m.straw.material, N_STRAW));
    this.straw.frustumCulled = false;
    this.group.add(this.straw);
  }

  /** Links from a crossbar's end (`hook`) to a goblin's ring (`eye`), from slot n on; the next free slot. */
  private chain(n: number): number {
    const at = this.at, run = this.eye.distanceTo(this.hook), count = Math.min(LINKS, Math.max(1, Math.round(run / LINK)));
    at.quaternion.setFromUnitVectors(UP, DIR.copy(this.eye).sub(this.hook).normalize());
    const lie = LIES.copy(at.quaternion);
    for (let i = 0; i < count; i++) {
      at.position.lerpVectors(this.hook, this.eye, (i + 0.5) / count);
      at.quaternion.copy(lie);
      if (i & 1) at.quaternion.multiply(QUARTER); // every other link stands across the last
      at.scale.set(1, Math.max(1, run / count / LINK), 1);
      at.updateMatrix();
      this.links.setMatrixAt(n++, at.matrix);
    }
    at.scale.setScalar(1);
    return n;
  }

  /** The goblin that flew off, as instance k, `ticks` after: head over heels at the old soldier with its torn chain behind it, then off him in a heap to the side, clear of whoever kneels by him. The next free link. */
  private fly(f: Flung, k: number, ticks: number, n: number, ground: (x: number, y: number) => THREE.Vector3): number {
    const end = f.far - SHORT, u = Math.min(1, ((ticks / 60) * DRUM.fling) / end), at = this.at;
    const down = Math.max(0, ticks / 60 - end / DRUM.fling), off = Math.min(1, down / 0.35), bounce = Math.max(0, 0.45 * Math.sin(off * Math.PI));
    const p = ground(f.x + f.dx * (end * u - off * 0.3) + f.dy * off * ASIDE, f.y + f.dy * (end * u - off * 0.3) - f.dx * off * ASIDE).sub(this.group.position);
    at.position.copy(p); at.position.y += LIE + ARC * 4 * u * (1 - u) + (HANG + 0.5) * (1 - u) + bounce;
    at.rotation.set(0, -Math.atan2(f.dy, f.dx), 0);
    at.rotateZ(-u * (Math.PI * 2 + 1.5)); // once over, and down on its face
    at.updateMatrix();
    this.straw?.setMatrixAt(k, at.matrix);
    this.eye.set(0, RING_AT, 0).applyMatrix4(at.matrix);
    this.hook.set(this.eye.x - f.dx * 1.1, Math.max(p.y + 0.08, this.eye.y - 0.25), this.eye.z - f.dy * 1.1);
    return this.chain(n);
  }

  /** `ground` turns a sim point into the scene position of the ground there; `alpha` is the way to the next step. */
  sync(w: World, alpha: number, now: number, ground: (x: number, y: number) => THREE.Vector3): void {
    if (!this.group.parent) this.parent.add(this.group);
    const d = w.drum;
    this.group.visible = !!d;
    if (!d) return;
    this.dress();
    const st = d.state, phase = st[DS.phase], [cx, cy] = drumAt(w), t = now / 1000;
    const dt = Math.min(0.1, Math.max(0, t - this.last)), ease = 1 - Math.exp(-dt * 14);
    this.last = t;
    this.group.position.copy(ground(cx, cy));
    const angle = d.arm[DA.angle] - d.arm[DA.speed] * (1 - alpha), done = drumStopped(w), flung = flungBy(w);
    const loose = drumLoose(w), breaking = phase === DRUM_PHASE.breaking, age = (st[DS.t] + alpha) / 60, shudder = st[DS.shudder] > 0;
    // how far into going wrong it is: up as it breaks loose, and down to what it can keep up while it's wild
    const going = !loose ? 0 : breaking ? Math.min(1, age / 0.5) : 1, wild = loose && !breaking ? Math.min(1, age / 0.4) : 0;
    const of = (a: { breaking: number; wild: number }): number => going * (a.breaking + (a.wild - a.breaking) * wild);
    const rock = done ? ROCK.left : of(ROCK) * (shudder ? 2 : 1), dip = of(DIP), out = of(OUT);
    if (done) DIR.copy(LEFT_TO); else DIR.set(LEFT_TO.x * 0.6 + jitter(t * 0.7, 1), 0, LEFT_TO.z * 0.6 + jitter(t * 0.7, 5));
    this.lean.setFromAxisAngle(AXIS.crossVectors(UP, DIR).normalize(), rock * Math.min(1, DIR.length()));
    this.machine.quaternion.slerp(this.lean, 1 - Math.exp(-dt * (loose ? 40 : 10)));
    this.machine.updateMatrix();
    // once it has stopped, the arm that gives is the one nearest the camera
    let broken = -1;
    if (done) for (let a = 0; a < 4; a++) if (broken < 0 || Math.sin((angle + a * 0.25) * Math.PI * 2) > Math.sin((angle + broken * 0.25) * Math.PI * 2)) broken = a;
    for (let a = 0; a < 4; a++) {
      this.fold[a] += ((done || d.foldT[a] > 0 ? 1 : 0) - this.fold[a]) * ease;
      this.dips[a] = dip * jitter(t * 0.55, a * 3);
      const turn = (angle + a * 0.25) * Math.PI * 2 + dip * 0.35 * jitter(t * 0.8, 20 + a), tilt = this.arms[a].children[0];
      this.turns[a] = turn;
      this.arms[a].rotation.y = -turn; // sim y is scene z
      tilt.rotation.z = a === broken ? BEND.up * this.fold[a] : -DROOP * this.fold[a] - this.dips[a];
      (tilt.children[0] as THREE.Mesh).geometry = a === broken ? this.bent : this.beam;
    }
    let n = 0;
    for (let k = 0; k < N_STRAW; k++) {
      const a = k >> 1, turn = this.turns[a], c = Math.cos(turn), sn = Math.sin(turn), side = k & 1 ? DRUM.pairHalf : -DRUM.pairHalf;
      const droop = DROOP * this.fold[a], r = a === broken ? BENT_R : REACH * Math.cos(droop);
      this.hook.set(c * r - sn * side, (a === broken ? BENT_Y : ARM_Y - REACH * Math.sin(droop)) - 0.2, sn * r + c * side);
      // where the end of the arm is now, rocked and dipped, and so how far it takes the goblin with it
      this.pull.copy(this.hook);
      this.hook.y -= REACH * this.dips[a];
      this.hook.applyMatrix4(this.machine.matrix);
      this.pull.subVectors(this.hook, this.pull);
      if (flung?.k === k) {
        // what is left of its chain whips behind the arm; the rest went with it
        this.eye.set(this.hook.x + (sn * 0.9 + c * 0.5) * Math.min(1, out * 2), this.hook.y - 0.9 + 0.6 * Math.min(1, out * 2), this.hook.z + (sn * 0.5 - c * 0.9) * Math.min(1, out * 2));
        n = this.fly(flung, k, st[DS.flungT] + alpha, this.chain(n), ground);
        continue;
      }
      this.flat[k] += ((done || d.foldT[a] > 0 || d.downT[k] > 0 ? 1 : 0) - this.flat[k]) * ease;
      const flat = this.flat[k], up = 1 - flat, swing = out * up, far = r + RING_AT * Math.sin(swing);
      this.at.position.set(c * far - sn * side + this.pull.x * up, Math.max(0.03, HANG + this.pull.y + RING_AT * (1 - Math.cos(swing))) * up + LIE * flat, sn * far + c * side + this.pull.z * up);
      // knocked down: on its back, its feet where it hung and its head toward the drum, belly up to whoever struck it
      this.at.rotation.set(0, -turn, 0);
      this.at.rotateZ(flat * 1.5 + swing);
      this.at.updateMatrix();
      this.straw?.setMatrixAt(k, this.at.matrix);
      this.eye.set(0, RING_AT, 0).applyMatrix4(this.at.matrix);
      n = this.chain(n);
    }
    this.links.count = this.straw ? n : 0; // no chains hanging on nothing while the models load
    this.links.instanceMatrix.needsUpdate = true;
    if (this.straw) this.straw.instanceMatrix.needsUpdate = true;

    // nothing is marked on the ground while it goes wrong; the danger is, once she has said what to do
    const marked = loose && !breaking && (lineBegun(w, 'hitMiddle') || st[DS.fight] > T(1));
    this.ring.visible = marked || phase === DRUM_PHASE.calm;
    this.ring.material.color.setHex(marked ? 0xff7a3a : 0xffffff);
    this.ring.material.opacity = marked ? 0.3 + 0.06 * Math.sin(t * 6) : 0.07;

    // it goes from gold to violet as it breaks loose, burns there, and is burnt out the moment it stops
    const { hot, split, spent, dead } = this.wear, flicker = 0.5 + 0.5 * jitter(t, 40), want = breaking ? Math.min(1, age / DRUM.fastest) * (0.75 + 0.25 * flicker) : loose ? 0.8 + 0.2 * flicker : 0;
    hot.value += (want - hot.value) * (1 - Math.exp(-dt * (loose ? 14 : 8)));
    spent.value += ((done ? 1 : 0) - spent.value) * (phase === DRUM_PHASE.calm ? 1 : ease);
    // its light jumps about on the ground
    this.pool.visible = hot.value > 0.02;
    this.pool.material.opacity = (0.25 + 0.55 * flicker) * hot.value;
    const jump = Math.floor(t * 15);
    this.pool.rotation.y = jump * 2.4;
    this.pool.scale.setScalar(0.65 + 0.35 * ((jump * 0.618) % 1));
    this.smoke.visible = done || (loose && (!breaking || age > 0.4));
    this.smoke.scale.setScalar(done ? 0.8 : breaking ? Math.min(1, age / DRUM.fastest) : 1);
    // the windows burn with it, more with each crack; a shake as it breaks loose, and a fast pulse while it shudders
    const cracked = st[DS.need] ? Math.min(1, st[DS.cracks] / st[DS.need]) : 0;
    split.value = done ? 1 : loose ? Math.min(1, st[DS.cracks] ? 0.5 + 0.5 * cracked : 0) : 0;
    // in the yard of the world the dead drum's light holds until the armillary's silence, gutters once in it and is out for good
    const after = st[DS.split] / T(1) - SILENCE.at, dying = done && !practiceDrum(w);
    dead.value = done && (practiceDrum(w) || after >= GUTTER_S) ? 1 : 0;
    const violet = dying ? (after < 0 ? 0.55 : after < GUTTER_S ? gutter(after / GUTTER_S) : 0) : done ? Math.max(0, 1 - st[DS.split] / 90) : loose ? 0.12 + 0.75 * cracked : 0;
    if (this.windows) this.windows.emissiveIntensity = (done ? 0 : CALM_GLOW) + 1.8 * violet + (shudder ? 0.5 + 0.5 * Math.sin(t * 50) : 0);
    if (practiceDrum(w)) this.glow(this.lightAt.copy(this.group.position).setY(this.group.position.y + TOP + 0.6), 0x9a5cff, 6 * violet + (shudder ? 8 : 0), 14, 1.5);
    const shake = shudder ? 0.09 : 0.05 * going;
    this.drum.position.set(Math.sin(t * 90) * shake, 0, Math.cos(t * 77) * shake);
    this.drum.scale.setScalar(shudder ? 1 + 0.05 * Math.sin(t * 50) : 1);

    if (st[DS.bursts] > this.bursts) this.burstAt = t;
    this.bursts = st[DS.bursts];
    // sparks: spray after spray while it's loose, a great one as it bursts or stops, and a last few out of the wreck
    const every = breaking ? SPRAYS.breaking : SPRAYS.wild, stopped = st[DS.split] ? (st[DS.split] + alpha) / 60 : Infinity;
    if (t - this.burstAt < SPRAY_S) this.spray(t - this.burstAt, st[DS.bursts] * 7, 1.6);
    else if (loose) this.spray(age % every, Math.floor(age / every), breaking ? 1 : 0.7);
    else if (done && stopped < 8) this.spray(stopped < SPRAY_S ? stopped : stopped % 2.3, Math.floor(stopped / 2.3) + 3, stopped < SPRAY_S ? 1.6 : 0.4);
    else this.sparks.visible = false;
    const u = (t - this.burstAt) / BURST_S;
    this.wave.visible = u >= 0 && u < 1;
    if (this.wave.visible) {
      this.wave.scale.setScalar(DRUM.core + (DRUM.burstR + 0.8 - DRUM.core) * u);
      this.wave.material.opacity = 0.9 * (1 - u);
      this.wave.position.y = 0.3;
    }
  }

  /** A spray of sparks out of one side of the brass (by its `seed`), `since` s old, `power` of the usual. */
  private spray(since: number, seed: number, power: number): void {
    const u = since / SPRAY_S, at = this.at, from = seed * 2.4 + 1.2;
    this.sparks.visible = u >= 0 && u < 1;
    if (!this.sparks.visible) return;
    this.sparks.count = Math.min(SPARKS, Math.round(30 * power));
    for (let i = 0; i < this.sparks.count; i++) {
      const a = from + (((i * 0.618) % 1) - 0.5) * (power > 1 ? 6.28 : 1.8), v = (3 + 5 * ((i * 0.377) % 1)) * Math.min(1.3, power + 0.3), up = 3 + 4 * ((i * 0.755) % 1);
      const x = Math.cos(a), z = Math.sin(a), y = 1.4 + up * since - 8 * since * since;
      at.position.set(x * (DRUM.core + v * since), Math.max(0.08, y), z * (DRUM.core + v * since));
      at.rotation.set(0, -a, 0);
      at.rotateZ(y > 0.08 ? Math.atan2(up - 16 * since, v) : 0);
      at.scale.setScalar(1.2 * (1 - u));
      at.updateMatrix();
      this.sparks.setMatrixAt(i, at.matrix);
    }
    at.scale.setScalar(1);
    this.sparks.instanceMatrix.needsUpdate = true;
  }
}

const UP = new THREE.Vector3(0, 1, 0), DIR = new THREE.Vector3(), AXIS = new THREE.Vector3();
const LIES = new THREE.Quaternion();
const QUARTER = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2);

const shadowed = <M extends THREE.Mesh>(m: M): M => { m.castShadow = m.receiveShadow = true; return m; };

/** Light thrown out in uneven tongues, full in the middle and gone at its edge. */
function poolGeometry(): THREE.CircleGeometry {
  const g = new THREE.CircleGeometry(POOL, 48).rotateX(-Math.PI / 2) as THREE.CircleGeometry, c = new Float32Array(g.getAttribute('position').count * 4).fill(1);
  for (let i = 1; i < c.length / 4; i++) c[i * 4 + 3] = 0; // (its first point is the middle)
  const p = g.getAttribute('position');
  for (let i = 1; i < p.count; i++) { const k = 0.45 + 0.55 * Math.abs(Math.sin(((i - 1) % 48) * 1.9)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 4));
  return g;
}

/** The arms' dark bronze and its iron bands: only the drum itself, the thing to hit, is bright brass. */
const BRONZE = new THREE.Color(0x5e4630), IRON = new THREE.Color(0x35312f);

/** One colour over a whole piece, so an arm of many pieces is one mesh. */
function painted(g: THREE.BufferGeometry, c: THREE.Color): THREE.BufferGeometry {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

/** A round tube between two points, in as many `pieces` along it as it may be bent by. */
function tube(a: THREE.Vector3, b: THREE.Vector3, r: number, c: THREE.Color, r2 = r, pieces = 1): THREE.BufferGeometry {
  const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r2, r, d.length(), 16, pieces);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()));
  return painted(g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), c);
}

/** An arm, out along +x from the drum's middle at y 0: the tube with its bands, a stay under it, and the crossbar with a pulley at each end. */
function armGeometry(): THREE.BufferGeometry {
  const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z), half = DRUM.pairHalf, parts = [
    tube(v(0.3, 0), v(REACH - 0.1, 0), 0.14, BRONZE, 0.11, 14),
    tube(v(0.32, -0.62), v(1.9, -0.08), 0.06, IRON),
    ...[0.62, 1.9, 3.6, REACH - 0.45].map((x) => tube(v(x - 0.09, 0), v(x + 0.09, 0), 0.19, IRON)),
    tube(v(REACH, 0, -half - 0.12), v(REACH, 0, half + 0.12), 0.1, BRONZE),
    tube(v(REACH, 0, -0.2), v(REACH, 0, 0.2), 0.17, IRON),
    painted(new THREE.SphereGeometry(0.2, 12, 8).translate(REACH + 0.06, 0, 0), BRONZE),
  ];
  for (const s of [-1, 1]) {
    parts.push(tube(v(REACH - 0.09, 0, s * half), v(REACH + 0.09, 0, s * half), 0.2, BRONZE)); // the pulley the chain runs over
    parts.push(tube(v(REACH, 0, s * (half + 0.1)), v(REACH, 0, s * (half + 0.2)), 0.15, IRON));
  }
  return mergeGeometries(parts);
}

/** Where the end of the bent arm lies: u out, and up. */
const BENT_R = BEND.at * Math.cos(BEND.up) + (REACH - BEND.at) * Math.cos(BEND.down - BEND.up), BENT_Y = ARM_Y + BEND.at * Math.sin(BEND.up) - (REACH - BEND.at) * Math.sin(BEND.down - BEND.up);
/** An arm that has given at BEND.at, its outer part hanging from there. */
function bentArm(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.getAttribute('position'), c = Math.cos(BEND.down), s = Math.sin(BEND.down);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - BEND.at, y = p.getY(i);
    if (x > 0) p.setXY(i, BEND.at + x * c + y * s, y * c - x * s);
  }
  g.computeVertexNormals();
  return g;
}

/** The collar round the cap's boss that the arms are fixed to, in the hub's frame (y from the ground). */
function collarGeometry(): THREE.BufferGeometry {
  const at = (y: number) => new THREE.Vector3(0, y, 0);
  return mergeGeometries([
    tube(at(TOP - 0.12), at(TOP + 0.06), 0.5, IRON, 0.42),
    tube(at(TOP), at(ARM_Y + 0.22), 0.36, BRONZE, 0.34),
    tube(at(ARM_Y - 0.22), at(ARM_Y + 0.22), 0.42, IRON),
    tube(at(ARM_Y + 0.22), at(ARM_Y + 0.32), 0.46, BRONZE, 0.4),
    painted(new THREE.SphereGeometry(0.3, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, ARM_Y + 0.3, 0), BRONZE),
  ]);
}
