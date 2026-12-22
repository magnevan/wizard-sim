/**
 * The practice drum (sim drum.ts): the brass machine on its stone foot, four dark bronze arms turning on its cap with a
 * crossbar and two straw goblins on chains each, and the ring the straw sweeps. All of it is read from w.drum, so a
 * rollback needs nothing undone:
 *   - the arms turn by the state's angle, carried back by the speed to where `alpha` is between two steps
 *   - a knocked goblin is thrown on its back with its chain paid out, a folded arm drops its end to the ground
 *   - the ring lights once it is loose, with a dashed blue circle round the floor the straw can't reach; the windows
 *     burn brighter as cracks mount, the drum shakes while it shudders, and a ring runs out from it as it bursts
 * The drum and the goblin are models (yard-models.ts; tools/sprites-3d/drill_props.py), the arms and chains are made
 * here. Built the first time a drum world is drawn; the goblins and the chains' links are one instanced mesh each.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DA, DRUM, DRUM_PHASE, DS, N_STRAW, STRAW_OUT, drumAt, practiceDrum, safeRadius, type World, SILENCE, T } from '@wizard-sim/sim';
import { drillModels } from './yard-models';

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

/** Lets `dead` (0..1) take the colour out of a material's lit windows, those its emissive map marks. */
function darkenable(m: THREE.MeshStandardMaterial, dead: { value: number }): void {
  if (m.userData.darkenable) { (m.userData.darkenable as { dead: { value: number } }).dead = dead; return; }
  const box = (m.userData.darkenable = { dead });
  const before = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.uniforms.uDead = box.dead;
    s.fragmentShader = 'uniform float uDead;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  diffuseColor.rgb *= 1.0 - 0.95 * uDead * step(0.05, dot(texture2D(emissiveMap, vEmissiveMapUv).rgb, vec3(0.333)));');
  };
  m.customProgramCacheKey = () => `${key()}|darkenable`;
  m.needsUpdate = true;
}
const BURST_S = 0.45;
const SAFE_COL = 0x4aa8ff, SAFE_DASHES = 28;

export class DrumView {
  private group = new THREE.Group();
  private parent: THREE.Object3D;
  private hub = new THREE.Group();
  private drum = new THREE.Group();
  /** The drum's own material, once its model has loaded: the windows' light. */
  private windows: THREE.MeshStandardMaterial | null = null;
  private arms: THREE.Group[] = [];
  private straw: THREE.InstancedMesh | null = null;
  private links: THREE.InstancedMesh;
  private ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private safe = new THREE.Group();
  private wave: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly dead = { value: 0 };
  private glow = new THREE.PointLight(0x9a5cff, 0, 14, 1.5);
  /** Eased per arm (0 up, 1 folded) and per goblin (0 up, 1 knocked flat). */
  private fold = [0, 0, 0, 0];
  private flat = new Float64Array(N_STRAW);
  private last = 0;
  private bursts = 0;
  private burstAt = -9;
  private at = new THREE.Object3D();
  private hook = new THREE.Vector3();
  private eye = new THREE.Vector3();

  constructor(parent: THREE.Object3D) {
    const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 });
    this.glow.position.y = TOP + 0.6;
    this.group.add(this.drum, this.glow, this.hub);
    // the collar the arms turn on, down over the cap's boss
    this.hub.add(shadowed(new THREE.Mesh(collarGeometry(), metal)));
    const beam = armGeometry();
    for (let a = 0; a < 4; a++) {
      const arm = new THREE.Group(), tilt = new THREE.Group();
      tilt.add(shadowed(new THREE.Mesh(beam, metal)));
      tilt.position.y = ARM_Y;
      arm.add(tilt);
      this.arms.push(arm);
      this.hub.add(arm);
    }
    const link = new THREE.TorusGeometry(0.075, 0.026, 4, 8).scale(0.72, 1.35, 1);
    this.links = shadowed(new THREE.InstancedMesh(link, new THREE.MeshStandardMaterial({ color: 0x4b4642, roughness: 0.6, metalness: 0.3 }), N_STRAW * LINKS));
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
    // where the straw can't reach: a faint blue floor and a dashed edge, a little inside the danger
    const blue = (g: THREE.BufferGeometry, opacity: number, y: number) => {
      const m = new THREE.Mesh(g.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: SAFE_COL, transparent: true, opacity, depthWrite: false }));
      m.position.y = y;
      this.safe.add(m);
    };
    const edge = safe - 0.2;
    blue(new THREE.RingGeometry(DRUM.core + 0.15, edge - 0.22, 72), 0.14, 0.045);
    for (let k = 0; k < SAFE_DASHES; k++) blue(new THREE.RingGeometry(edge - 0.22, edge, 4, 1, (k / SAFE_DASHES) * Math.PI * 2, (0.6 / SAFE_DASHES) * Math.PI * 2), 0.9, 0.05);
    this.group.add(this.safe);
    this.wave = ground(0.9, 1, 0xc9a0ff);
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
    darkenable(this.windows, this.dead);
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

  /** `ground` turns a sim point into the scene position of the ground there; `alpha` is the way to the next step. */
  sync(w: World, alpha: number, now: number, ground: (x: number, y: number) => THREE.Vector3): void {
    if (!this.group.parent) this.parent.add(this.group);
    const d = w.drum;
    this.group.visible = !!d;
    if (!d) return;
    this.dress();
    this.glow.visible = practiceDrum(w); // no extra light in a world of several places: it would cost the whole map
    const st = d.state, phase = st[DS.phase], [cx, cy] = drumAt(w), t = now / 1000;
    const dt = Math.min(0.1, Math.max(0, t - this.last)), ease = 1 - Math.exp(-dt * 14);
    this.last = t;
    this.group.position.copy(ground(cx, cy));
    const angle = d.arm[DA.angle] - d.arm[DA.speed] * (1 - alpha), done = phase === DRUM_PHASE.done;
    for (let a = 0; a < 4; a++) {
      this.fold[a] += ((done || d.foldT[a] > 0 ? 1 : 0) - this.fold[a]) * ease;
      const turn = (angle + a * 0.25) * Math.PI * 2;
      this.arms[a].rotation.y = -turn; // sim y is scene z
      this.arms[a].children[0].rotation.z = -DROOP * this.fold[a];
    }
    let n = 0;
    for (let k = 0; k < N_STRAW; k++) {
      const a = k >> 1, f = this.fold[a], turn = (angle + a * 0.25) * Math.PI * 2, c = Math.cos(turn), s = Math.sin(turn);
      this.flat[k] += ((done || d.foldT[a] > 0 || d.downT[k] > 0 ? 1 : 0) - this.flat[k]) * ease;
      const side = k & 1 ? DRUM.pairHalf : -DRUM.pairHalf, droop = DROOP * f, r = REACH * Math.cos(droop), flat = this.flat[k];
      this.at.position.set(c * r - s * side, HANG + (LIE - HANG) * flat, s * r + c * side);
      // knocked down: on its back, its feet where it hung and its head toward the drum, belly up to whoever struck it
      this.at.rotation.set(0, -turn, 0);
      this.at.rotateZ(flat * 1.5);
      this.at.updateMatrix();
      this.straw?.setMatrixAt(k, this.at.matrix);
      this.eye.set(0, RING_AT, 0).applyMatrix4(this.at.matrix);
      this.hook.set(c * r - s * side, ARM_Y - REACH * Math.sin(droop) - 0.2, s * r + c * side);
      n = this.chain(n);
    }
    this.links.count = this.straw ? n : 0; // no chains hanging on nothing while the models load
    this.links.instanceMatrix.needsUpdate = true;
    if (this.straw) this.straw.instanceMatrix.needsUpdate = true;

    const loose = phase === DRUM_PHASE.still || phase === DRUM_PHASE.wild || phase === DRUM_PHASE.brake;
    this.ring.material.color.setHex(loose ? 0xff7a3a : 0xffffff);
    this.ring.material.opacity = loose ? 0.3 + 0.06 * Math.sin(t * 6) : 0.07;
    this.safe.visible = loose;

    // violet: a little once it is loose, more with each crack; a fast pulse and a shake while it shudders
    const cracked = st[DS.need] ? Math.min(1, st[DS.cracks] / st[DS.need]) : 0;
    const shudder = st[DS.shudder] > 0;
    // in the yard of the world the dead drum's light holds until the armillary's silence, gutters once in it and is out for good
    const after = st[DS.t] / T(1) - SILENCE.at, dying = done && !practiceDrum(w);
    this.dead.value = dying && after >= GUTTER_S ? 1 : 0;
    const violet = dying ? (after < 0 ? 0.55 : after < GUTTER_S ? gutter(after / GUTTER_S) : 0) : phase === DRUM_PHASE.done ? Math.max(0, 1 - st[DS.t] / 90) : loose ? 0.12 + 0.75 * cracked : 0;
    if (this.windows) this.windows.emissiveIntensity = (done ? 0 : CALM_GLOW) + 1.8 * violet + (shudder ? 0.5 + 0.5 * Math.sin(t * 50) : 0);
    this.glow.intensity = 6 * violet + (shudder ? 8 : 0);
    this.drum.position.set(shudder ? Math.sin(t * 90) * 0.09 : 0, 0, shudder ? Math.cos(t * 77) * 0.09 : 0);
    this.drum.scale.setScalar(shudder ? 1 + 0.05 * Math.sin(t * 50) : 1);

    if (st[DS.bursts] > this.bursts) this.burstAt = t;
    this.bursts = st[DS.bursts];
    const u = (t - this.burstAt) / BURST_S;
    this.wave.visible = u >= 0 && u < 1;
    if (this.wave.visible) {
      this.wave.scale.setScalar(DRUM.core + (DRUM.burstR + 0.8 - DRUM.core) * u);
      this.wave.material.opacity = 0.9 * (1 - u);
      this.wave.position.y = 0.3;
    }
  }
}

const UP = new THREE.Vector3(0, 1, 0), DIR = new THREE.Vector3();
const LIES = new THREE.Quaternion();
const QUARTER = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2);

const shadowed = <M extends THREE.Mesh>(m: M): M => { m.castShadow = m.receiveShadow = true; return m; };

/** The arms' dark bronze and its iron bands: only the drum itself, the thing to hit, is bright brass. */
const BRONZE = new THREE.Color(0x5e4630), IRON = new THREE.Color(0x35312f);

/** One colour over a whole piece, so an arm of many pieces is one mesh. */
function painted(g: THREE.BufferGeometry, c: THREE.Color): THREE.BufferGeometry {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

/** A round tube between two points. */
function tube(a: THREE.Vector3, b: THREE.Vector3, r: number, c: THREE.Color, r2 = r): THREE.BufferGeometry {
  const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r2, r, d.length(), 16);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()));
  return painted(g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), c);
}

/** An arm, out along +x from the drum's middle at y 0: the tube with its bands, a stay under it, and the crossbar with a pulley at each end. */
function armGeometry(): THREE.BufferGeometry {
  const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z), half = DRUM.pairHalf, parts = [
    tube(v(0.3, 0), v(REACH - 0.1, 0), 0.14, BRONZE, 0.11),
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
