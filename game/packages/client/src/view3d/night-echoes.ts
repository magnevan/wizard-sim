/**
 * The shadows that act out the night the stag was shot (sim night-echoes.ts): the bodies the game has of those people, as a pale veil that
 * thins out toward the ground, with no light on it and none of its own shadow. Look only: read from the clock each frame, so a late joiner
 * and a rollback see the same. why: design/2026-12-29-the-lamps
 */
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { DT, ECHO, echoWays, echoesNow, type Echo, type EchoWays, type EchoWho, type RoomDef, type World } from '@wizard-sim/sim';
import antlersUrl from '../../../../content/assets/animals/antlers.glb?url';
import stagUrl from '../../../../content/assets/animals/white-stag.glb?url';
import { instance, model, pose, type Inst, type LivePose } from '../art/model-pose';
import { modelLoader } from '../world/gltf';
import { BODY_SCALE } from './bodies';

/** The veil: its colour where it is seen flat on and at its edges, how much it covers there, and u above the ground from which all of it is there (as one lies on it, too). */
const VEIL = { flat: 0x7884c4, edge: 0xccd6fb, thin: 0.6, thick: 0.88, feet: 0.9, lying: 0.12 };
/** Who is whose body. */
const BODY: Readonly<Record<Exclude<EchoWho, 'stag'>, string>> = { hunter: 'old-soldier', goblin: 'raider-hooded', other: 'raider-goggles', keeper: 'innkeeper', last: 'farmhand' };
/** s in which one that is suddenly there comes up. */
const COMES_UP = 0.4;
/** u from what the camera looks at that they are drawn within. */
const NEAR = 42;
/** The stag: its size (stag.ts), and u of ground under one round of its walk. */
const STAG = { size: 0.85, step: 2.36 };
/** The stag shot: s until it rolls over and that takes, turns it rolls, u its middle is up as it stands and as it lies (as stag.ts's). */
const SIDE = { after: 0.4, takes: 0.45, roll: 0.2, up: 1.05, lies: 0.28 };
/** The bolt: s it flies, u long, and u it flies past the hunter's hands. */
const BOLT = { s: 0.2, long: 1.5, far: 7 };
/** The antlers over the first goblin's head: how large, and u from the ground. */
const HELD = { wide: 0.75, up: 1.95 };
/** The hunter's crossbow, u in front of him and from the ground, and s it takes to come up and go down, and s from the shot until it does. */
const BOW = { on: 0.8, up: 1.25, s: 0.7, size: 1.7, after: 1.5 };

type Ground = (x: number, y: number) => THREE.Vector3;
interface Uniforms { uK: { value: number }; uFoot: { value: number }; uFeet: { value: number }; uT: { value: number } }
interface Ghost { who: EchoWho; k: number; holder: THREE.Group; u: Uniforms; inst?: Inst; mixer?: THREE.AnimationMixer; clips?: Map<string, THREE.AnimationAction>; bow?: THREE.Object3D; bolt?: THREE.Object3D; lies?: THREE.Object3D; seen: number }

/** The veil's two materials: what lies in front first (seen by the depth alone, after everything solid and most of what is see-through, so that shows through it), then the veil on that. */
function veil(u: Uniforms): [THREE.Material, THREE.Material] {
  const first = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true }), m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uFlat: { value: new THREE.Color(VEIL.flat) }, uEdge: { value: new THREE.Color(VEIL.edge) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vEye, vOut;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz; vEye = mvPosition.xyz;\n#ifdef USE_SKINNING\nvOut = transformedNormal;\n#else\nvOut = normalMatrix * normal;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vEye, vOut; uniform float uK, uFoot, uFeet, uT; uniform vec3 uFlat, uEdge;')
      .replace('#include <color_fragment>', `
        vec3 n = normalize(vOut);
        float edge = pow(1.0 - abs(dot(n, normalize(vEye))), 1.7), up = vAt.y - uFoot;
        float wisp = 0.5 + 0.5 * sin(vAt.x * 3.1 + uT * 1.7 + sin(vAt.y * 2.3 - uT * 2.1) * 1.4) * sin(vAt.z * 2.7 - uT * 1.3);
        diffuseColor.rgb = mix(uFlat, uEdge, edge);
        diffuseColor.a = uK * mix(${VEIL.thin}, ${VEIL.thick}, edge) * smoothstep(0.0, uFeet, up - 0.38 * uFeet * wisp) * (0.8 + 0.2 * wisp);`);
  };
  m.customProgramCacheKey = () => 'night-echo';
  return [first, m];
}
/** Everything under `root` in the veil. */
function veiled(root: THREE.Object3D, u: Uniforms): void {
  const [first, m] = veil(u), all: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) all.push(o as THREE.Mesh); });
  for (const o of all) {
    o.material = m; o.castShadow = o.receiveShadow = false; o.frustumCulled = false; o.renderOrder = 6; o.raycast = () => {};
    const skin = o as THREE.SkinnedMesh, under = skin.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, first) : new THREE.Mesh(o.geometry, first);
    if (skin.isSkinnedMesh) (under as THREE.SkinnedMesh).bind(skin.skeleton, skin.bindMatrix);
    under.position.copy(o.position); under.quaternion.copy(o.quaternion); under.scale.copy(o.scale);
    under.frustumCulled = false; under.renderOrder = 5; under.raycast = () => {}; if (!skin.isSkinnedMesh) { under.position.set(0, 0, 0); under.quaternion.identity(); under.scale.setScalar(1); o.add(under); } else o.parent!.add(under);
  }
}
/** A crossbow, stock along +z. */
function crossbow(): THREE.Object3D {
  const g = new THREE.Group(), put = (geo: THREE.BufferGeometry): void => { g.add(new THREE.Mesh(geo)); };
  put(new THREE.BoxGeometry(0.12, 0.13, 1.15)); put(new THREE.TorusGeometry(0.62, 0.045, 5, 14, 2.1).rotateZ(Math.PI / 2 - 1.05).rotateX(Math.PI / 2).translate(0, 0.05, -0.1));
  return g;
}

export class NightEchoes {
  private readonly group = new THREE.Group();
  private readonly ghosts = new Map<string, Ghost>();
  /** Those that are over, to be used again: every round has the same ones. */
  private readonly spare: Ghost[] = [];
  private stag?: { scene: THREE.Object3D; clips: THREE.AnimationClip[]; scale: number };
  private antlers?: { scene: THREE.Object3D; scale: number };
  private asked = false;
  private of?: { def: RoomDef; ways: EchoWays | undefined };

  constructor(private readonly parent: THREE.Object3D) { this.group.name = 'night-echoes'; }
  hide(): void { if (this.group.parent) { this.group.removeFromParent(); for (const k of [...this.ghosts.keys()]) this.drop(k); for (const g of this.spare.splice(0)) this.dispose(g); } }

  private ask(): void {
    if (this.asked) return;
    this.asked = true;
    void modelLoader().loadAsync(stagUrl).then((g) => { this.stag = { scene: g.scene, clips: g.animations, scale: (g.asset.extras as { scale: number }).scale }; }).catch((e) => console.warn('no stag to draw', e));
    void modelLoader().loadAsync(antlersUrl).then((g) => { this.antlers = { scene: g.scene, scale: (g.asset.extras as { scale: number }).scale }; }).catch((e) => console.warn('no antlers to draw', e));
  }
  private drop(key: string): void { const g = this.ghosts.get(key)!; g.holder.removeFromParent(); this.ghosts.delete(key); this.spare.push(g); }
  private dispose(g: Ghost): void {
    g.holder.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) (m.material as THREE.Material).dispose(); (o as THREE.SkinnedMesh).skeleton?.dispose(); });
    g.bow?.traverse((o) => { if (g.who === 'hunter' && (o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
  }
  private make(e: Echo): Ghost | null {
    const again = this.spare.findIndex((g) => g.who === e.who);
    if (again >= 0) { const g = this.spare.splice(again, 1)[0]; g.k = 0; this.group.add(g.holder); this.ghosts.set(e.key, g); return g; }
    const u: Uniforms = { uK: { value: 0 }, uFoot: { value: 0 }, uFeet: { value: VEIL.feet }, uT: { value: 0 } }, holder = new THREE.Group(), g: Ghost = { who: e.who, k: 0, holder, u, seen: 0 };
    if (e.who === 'stag') {
      if (!this.stag || !this.antlers) return null;
      const root = SkeletonUtils.clone(this.stag.scene); root.scale.setScalar(this.stag.scale * STAG.size); g.lies = new THREE.Group(); g.lies.add(root); holder.add(g.lies);
      const a = this.antlers!.scene.clone(); a.position.set(0, 0, 0); a.rotation.set(Math.PI / 2, 0, 0); a.scale.setScalar(1); root.getObjectByName('antlers')?.add(a);   // (as stag.ts hangs them there)
      g.mixer = new THREE.AnimationMixer(root); g.clips = new Map(this.stag.clips.map((c) => [c.name, g.mixer!.clipAction(c)]));
    } else {
      const m = model(BODY[e.who]);
      if (!m || (e.who === 'goblin' && !this.antlers)) return null;
      g.inst = instance(BODY[e.who], m, 'original'); holder.add(g.inst.root); holder.scale.setScalar(BODY_SCALE);
      if (e.who === 'goblin') { const a = this.antlers!.scene.clone(); a.scale.setScalar((this.antlers!.scale * HELD.wide) / BODY_SCALE); a.position.y = HELD.up / BODY_SCALE; const turn = new THREE.Group(); turn.add(a); holder.add(turn); g.bow = turn; }
      if (e.who === 'hunter') { g.bow = crossbow(); g.bow.scale.setScalar(BOW.size / BODY_SCALE); g.bolt = new THREE.Mesh(new THREE.ConeGeometry(0.045, 1, 5).rotateX(Math.PI / 2).scale(1, 1, BOLT.long / BOW.size)); g.bow.add(g.bolt); holder.add(g.bow); }
    }
    veiled(holder, u);
    this.group.add(holder); this.ghosts.set(e.key, g);
    return g;
  }

  /** `eye`: what the camera looks at, in the sim's ground. */
  sync(w: World, alpha: number, ground: Ground, eye: { x: number; y: number }): void {
    if (this.of?.def !== w.def) { this.of = { def: w.def, ways: echoWays(w) }; for (const k of [...this.ghosts.keys()]) this.drop(k); }
    if (!this.of.ways) { this.hide(); return; }
    if (!this.group.parent) this.parent.add(this.group);
    const t = (w.clock[0] + alpha) * DT;
    for (const e of echoesNow(w, this.of.ways, t)) {
      if (Math.hypot(e.x - eye.x, e.y - eye.y) > NEAR) continue;
      this.ask();
      const g = this.ghosts.get(e.key) ?? this.make(e);
      if (!g) continue;
      g.k = Math.min(e.k, g.k + Math.max(0, Math.min(0.1, t - g.seen)) / COMES_UP); g.seen = t; g.holder.position.copy(ground(e.x, e.y)); g.u.uK.value = g.k; g.u.uT.value = t; g.u.uFoot.value = g.holder.position.y;
      const yaw = e.face * Math.PI * 2;
      if (g.mixer) this.beast(g, e, yaw); else this.person(g, e, yaw, t);
    }
    for (const [k, g] of [...this.ghosts]) if (g.seen !== t) this.drop(k);
  }
  private beast(g: Ghost, e: Echo, yaw: number): void {
    g.holder.rotation.y = Math.PI / 2 - yaw;
    const walk = g.clips!.get('walk')!, crash = g.clips!.get('crash')!, falls = e.does === 'falls', a = falls ? crash : walk, long = a.getClip().duration;
    (falls ? walk : crash).stop(); a.play(); a.paused = false;
    a.time = falls ? Math.min(long - 1e-3, e.t) : ((e.t * ECHO.walks) / (STAG.step * this.stag!.scale * STAG.size) * long) % long;
    g.mixer!.update(0);
    // (over onto its side, round its middle, as stag.ts has it)
    const over = falls ? THREE.MathUtils.smoothstep(e.t, SIDE.after, SIDE.after + SIDE.takes) : 0, roll = over * SIDE.roll * Math.PI * 2;
    g.lies!.rotation.z = roll; g.lies!.position.set(Math.sin(roll) * SIDE.up, SIDE.up + (SIDE.lies - SIDE.up) * over - Math.cos(roll) * SIDE.up, 0);
    g.u.uFeet.value = VEIL.feet + (VEIL.lying - VEIL.feet) * over;
  }
  private person(g: Ghost, e: Echo, yaw: number, t: number): void {
    const m = model(BODY[e.who as Exclude<EchoWho, 'stag'>])!, runs = e.does === 'runs', walks = e.does === 'walks', up = e.does === 'aims' ? Math.max(0, Math.min(1, e.t / BOW.s, (ECHO.comes - ECHO.aims + BOW.after - e.t) / BOW.s + 1)) : 0, clip = walks ? m.meta.clips.walk : m.meta.clips.run;
    const p: LivePose = walks ? { move: 'walk', t: ((e.t * ECHO.last) / ((clip.stride ?? 1.75) * BODY_SCALE) % 1) * clip.duration, face: yaw, flash: false } : runs ? { move: 'run', t: ((e.t * ECHO.runs) / ((clip.stride ?? 2.4) * BODY_SCALE) % 1) * clip.duration, face: yaw, flash: false } : { move: 'idle', t: t % m.meta.clips.idle.duration, face: yaw, flash: false };
    if (e.who === 'goblin') p.reach = [1, 1, 1.25, 0.35];
    if (e.who === 'keeper') p.reach = [0, 1, 0.5 + 0.35 * Math.sin(t * 11), 0.3];
    if (e.who === 'hunter') p.reach = [0.4 + 0.6 * up, 0.4 + 0.6 * up, -0.9 + 0.9 * up, 0.15];
    pose(g.inst!, m, { ...p, props: [] });
    if (g.bow) {
      g.bow.rotation.y = Math.PI / 2 - yaw;
      if (e.who === 'hunter') { const on = BOW.on * (0.75 + 0.25 * up) / BODY_SCALE; g.bow.position.set(Math.cos(yaw) * on, (BOW.up - 0.55 * (1 - up)) / BODY_SCALE, Math.sin(yaw) * on); g.bow.rotation.x = 0.7 * (1 - up); g.bow.rotation.order = 'YXZ'; }
      if (g.bolt) { const flies = (e.t - (ECHO.comes - ECHO.aims)) / BOLT.s; g.bolt.visible = e.does === 'aims' && flies > 0 && flies < 1; g.bolt.position.z = (BOLT.far * flies) / BOW.size; }
    }
  }
}
