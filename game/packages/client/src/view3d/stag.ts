/**
 * The white stag at the old stones, drawn (sim stag.ts): the herd and the wolves in their smoke (pelt.ts), the stones whole and broken,
 * the lamps with the light that wolves stay out of (town-lamps.ts), and the antlers on whoever has them, on the ground or back on its head.
 * The white one is smoke like the others while it runs; what stops it knocks the smoke off, and then it is seen for what it is.
 * All of it is read from the world, so a rollback and a late joiner see the same; only a dying wolf's fall runs on the view's clock.
 */
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { AI, ARCH, BODY, MOMENTS, CARTER, DEER, MAX_SEATS, WOLVES, holdsFire, wolvesNow, DEER_DOES, ROAD_DEER, carterDeer, carterNow, roadDeerNow, antlered, herdOut, inLamps, isDark, markerOf, KIND, MAX_BODIES, STAG, STAG_PHASE, THING, deerNow, glowsNow, stagPhase, stagRound, stagShare, stagT, stonesNow, thingOf, walking, windupOf, type World } from '@wizard-sim/sim';
import antlersUrl from '../../../../content/assets/animals/antlers.glb?url';
import brownUrl from '../../../../content/assets/animals/brown-stag.glb?url';
import doeUrl from '../../../../content/assets/animals/doe.glb?url';
import whiteUrl from '../../../../content/assets/animals/white-stag.glb?url';
import wolfUrl from '../../../../content/assets/animals/wolf.glb?url';
import { tag } from '../census';
import { modelLoader } from '../world/gltf';
import { kitModel } from '../world/kit-render';
import { MOOD_U, moodLit } from '../world/mood';
import { hash } from './fx/math';
import { Pelt, type PeltSpec } from './pelt';
import { BonePose, headShows, litAt, poseStag, shaken, stagActs, type StagActs } from './stag-moments';
import { STAG_AT } from '../scene-times';
import { LANTERN as FLAMES } from './lantern';
import { castsNow } from './lamp-shade';
import { TownLamps } from './town-lamps';

type Ground = (x: number, y: number) => THREE.Vector3;
/** m of ground under one round of a gait, at the model's own size (tools/kit/fit_wild.py's moves). */
const STEP: Readonly<Record<string, Record<string, number>>> = { white: { walk: 2.36, run: 6.52, charge: 6.99 }, brown: { walk: 1.83, run: 4.332, charge: 4.562 }, doe: { walk: 1.51, run: 3.565 }, wolf: { prowl: 1.166, run: 3.011 } };
/** How large each is drawn against its own size in metres made u. */
const SIZE: Readonly<Record<string, number>> = { white: 0.85, brown: 0.9, doe: 0.9, wolf: 1 };
/** s one move takes to go into the next, and the smoke to come off the stag, back on, and off the herd at the end. */
/** Their walk at its full swing is a parade: how much of it a slow one has, the rest of it standing, and so how much of its step. */
const AMBLE = 0.62;
/** How much larger or smaller one of the herd is than the next, at the most. */
const VARIES = 0.07;
const BLEND = 0.15, OFF = 0.3, ON = 1.1, CLEARS = 2.5, CLEARS_LIT = 1.1;
/** How silver the white one's smoke is: it is known by that among the others. */
const SILVER = 0.45;
/** s after its antlers are back that it gets up from its knees, and that takes. */
const KNEELS = 0.8, GETS_UP = 1.6;
/** On its side, seen from above, it lies there; on its folded knees alone, which is all its moves have, it looked as if it reared. Turns it rolls over, s from the crash until it does and that takes, u its middle is up as it stands and as it lies, and s in which it is on its feet again. */
const SIDE = { roll: 0.2, after: 0.4, takes: 0.45, up: 1.05, lies: 0.28, back: 0.55 };
/** u from a wizard's middle to a wolf's as it bites. */
const JAWS = 1.9;
/** Wolves: u/s from which they run, s a blow tears their smoke for and how much of it, s a dead one lies and sinks. */
const RUNS = 3.4, TORN = 0.35, TEARS = 0.5, LIES = 1.3, SINKS = 0.8;
/** The antlers: how large on somebody's back and how high there (u), and how much they shine of themselves, so they are found in the dark. */
const CARRIED = 0.75, BACK = 1.95, BEHIND = 0.5, SHINES = 0.3;
/** On the shaman's head: how large, and u from the ground. */
const WORN = { wide: 0.62, up: 1.62 } as const;
/** u from the camera's middle to that of the stones from which none of it is drawn. */
const FAR = 75;
/** The stones: × the model's own width and height, for one that breaks and one of the two that never do, and × that height for those nearest the camera, which would hide what lies behind them; s a broken one takes to fall; how much of the carved ones' pale light there is, and more of it as the stag's blow comes to them. */
const STONE = { wide: 1.15, tall: 1.5, old: { wide: 1.4, tall: 1.8 }, near: 0.72, falls: 0.45, light: 0.16, flares: 0.5 };
const LANTERN = { model: 'lantern-post', flame: FLAMES['dress.lantern-post'], light: STAG.light, pool: 0.13, core: 1.1 } as const;

/** s a lamp's light takes to come up, and how strong it is. */
const LIGHTS = 0.6, POWER = 9;
/** u from it within which a lamp that is out glows as its antlers do, so that it is seen in their light. */
const BESIDE = 6;

interface Model { scene: THREE.Object3D; clips: Record<string, THREE.AnimationClip>; scale: number; pelt?: PeltSpec }

/** One animal: its model, its moves and its smoke. */
class Beast {
  readonly root: THREE.Object3D;
  readonly pelt: Pelt;
  private readonly mixer: THREE.AnimationMixer;
  private on: THREE.AnimationAction | null = null;
  private still: THREE.AnimationAction | null = null;
  private readonly pose: BonePose;
  move = '';
  /** Of its own size, u a metre. */
  readonly scale: number;
  constructor(private readonly m: Model, private readonly kind: string, size = 1) {
    this.root = SkeletonUtils.clone(m.scene); this.scale = m.scale * SIZE[kind] * size; this.root.scale.setScalar(this.scale);
    this.root.traverse((o) => { o.raycast = () => {}; });
    this.mixer = new THREE.AnimationMixer(this.root); this.pose = new BonePose(this.root);
    this.pelt = new Pelt(this.root.getObjectByProperty('isSkinnedMesh', true) as THREE.SkinnedMesh, m.pelt!, kind === 'white' ? SILVER : 0, kind === 'wolf');
  }
  long(move: string): number { return this.m.clips[move].duration; }
  /** Goes over into a move. `speed` (u/s) sets a gait's pace; `secs` how long it takes to play once, held at its end; `over`: s it takes to go over. */
  play(move: string, { speed, secs, again, over = BLEND }: { speed?: number; secs?: number; again?: boolean; over?: number } = {}): void {
    if (move !== this.move || again) {
      const next = this.mixer.clipAction(this.m.clips[move]).reset();
      if (secs) { next.setLoop(THREE.LoopOnce, 1); next.clampWhenFinished = true; }
      else { next.setLoop(THREE.LoopRepeat, Infinity); if (this.on) next.time = Math.random() * next.getClip().duration; }
      if (this.on && this.on !== next) next.crossFadeFrom(this.on, over, false);
      this.on = next.setEffectiveWeight(move === 'walk' ? AMBLE : 1).play(); this.move = move;
      if (this.still && this.still !== next) this.still.stop();
      this.still = null;
      if (move === 'walk') { this.still = this.mixer.clipAction(this.m.clips.stand).reset().setLoop(THREE.LoopRepeat, Infinity).setEffectiveWeight(1 - AMBLE).play(); this.still.time = next.time; }
    }
    this.on!.timeScale = secs ? this.long(move) / secs : speed ? (speed * this.long(move)) / (STEP[this.kind][move] * (move === 'walk' ? AMBLE : 1) * this.scale) : 1;
  }
  get done(): boolean { return !!this.on && this.on.loop === THREE.LoopOnce && this.on.time >= this.on.getClip().duration - 1e-3; }
  /** `side`: how far it has rolled over, 0 on its feet to 1 (or -1, to the other side). */
  at(p: THREE.Vector3, face: number, side = 0): void {
    const roll = side * SIDE.roll * Math.PI * 2, yaw = Math.PI / 2 - face * Math.PI * 2, over = Math.sin(roll) * SIDE.up;
    this.root.position.copy(p); this.root.rotation.set(0, yaw, roll, 'YXZ');
    // (round its middle, which stays where it is and comes down)
    this.root.position.x += over * Math.cos(yaw); this.root.position.z -= over * Math.sin(yaw);
    this.root.position.y += SIDE.up + (SIDE.lies - SIDE.up) * Math.abs(side) - Math.cos(roll) * SIDE.up;
  }
  /** `acts`: over its move, what it does while everybody stands still (stag-moments.ts). */
  step(dt: number, go: number, smoke: number, shine = 0, acts?: StagActs): void { this.pose.undo(); this.mixer.update(dt); if (acts) poseStag(this.pose, acts); this.pelt.update(dt, go, smoke, shine); }
  dispose(): void { this.pelt.dispose(); this.root.traverse((o) => (o as THREE.SkinnedMesh).skeleton?.dispose()); this.root.removeFromParent(); }
}

interface Deer { b: Beast; x: number; y: number; vx: number; vy: number; does: number; smoke: number; share: number; hurt: number; side: number; /** Which side it lies on, 1 or -1. */ way: number }
/** One of the deer beside the roads (sim road-deer.ts). `idle`: s until it does something else where it stands. */
interface RoadOne { b: Beast; x: number; y: number; go: number; does: number; smoke: number; idle: number }
interface Wolf { b: Beast; x: number; y: number; face: number; go: number; hp: number; torn: number; smoke: number }
interface Stone { whole: THREE.Object3D; bits: THREE.Object3D[]; down: number; light: THREE.MeshStandardMaterial[]; glow: number }

export class StagView {
  private readonly group = tag(new THREE.Group(), 'props');
  private readonly beasts = tag(new THREE.Group(), 'bodies');
  private readonly models = new Map<string, Model>();
  private readonly deer: Deer[] = [];
  private readonly wolves = new Map<number, Wolf>();
  private readonly day: Wolf[] = [];
  private readonly torch: TownLamps;
  private readonly dead: (Wolf & { t: number })[] = [];
  private readonly road = new Map<number, RoadOne>();
  private readonly stones: Stone[] = [];
  private readonly lamps: TownLamps;
  private readonly antlers = new THREE.Group();
  private readonly light: number[] = [];
  private readonly shining: THREE.MeshStandardMaterial[] = [];
  /** The soft shade under the stag as it lies there: neither the moon nor the lamps throw one so close. */
  private readonly under = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { k: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 v; void main() { v = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float k; varying vec2 v; void main() { float a = 1.0 - smoothstep(0.25, 1.0, length(v)); gl_FragColor = vec4(0.0, 0.01, 0.02, a * k); }',
  }));
  private edges = 0;
  private cart = 0;
  private tick = -1; private t = -1;
  /** s that the stag's moments have run in all, while the world's clock stood; which is on, and s of it since the last frame. */
  private ran = 0; private acts: StagActs | undefined; private actsDt = 0;

  constructor(private readonly parent: THREE.Object3D) {
    this.group.name = 'stag'; this.group.add(this.beasts, this.antlers, this.under); this.under.visible = false; this.under.raycast = () => {};
    this.lamps = new TownLamps(this.group, LANTERN);
    this.torch = new TownLamps(this.group, { model: () => new THREE.Group(), flame: [0, 1.7, 0], light: WOLVES.light, pool: 0.5 });
    const load = (name: string, url: string): void => { void modelLoader().loadAsync(url).then((g) => {
      g.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = m.receiveShadow = true; moodLit(m.material as THREE.Material); } });
      this.models.set(name, { scene: g.scene, clips: Object.fromEntries(g.animations.map((c) => [c.name, c])), ...(g.asset.extras as { scale: number; pelt?: PeltSpec }) });
      if (name !== 'antlers') return;
      g.scene.traverse((o) => { const m = o as THREE.Mesh; o.raycast = () => {}; if (m.isMesh) { const mat = m.material as THREE.MeshStandardMaterial; mat.emissive.set(0xffffff); mat.emissiveMap = mat.map; mat.emissiveIntensity = SHINES; this.shining.push(mat); } });
      this.antlers.add(g.scene);
    }).catch((e) => console.warn(`no ${name} to draw`, e)); };
    load('white', whiteUrl); load('brown', brownUrl); load('doe', doeUrl); load('wolf', wolfUrl); load('antlers', antlersUrl);
  }

  hide(): void { if (this.group.parent) MOOD_U.mdGlows.value = 0; this.group.removeFromParent(); this.forget(); }

  /** Everything seen so far is of another game: the animals are made anew, and nobody dies of it. */
  private forget(road = true): void {
    if (this.t < 0) return;
    this.group.add(this.antlers); // (off the stag's head, which goes)
    for (const o of [...this.deer, ...this.wolves.values(), ...this.dead, ...(road ? [...this.road.values(), ...this.day] : [])]) o.b.dispose();
    this.deer.length = this.dead.length = this.light.length = 0; this.wolves.clear(); if (road) { this.road.clear(); this.day.length = 0; } this.under.visible = false; this.edges = 0; this.t = this.tick = -1;
    for (const o of this.stones) { o.whole.removeFromParent(); for (const m of o.bits) m.removeFromParent(); for (const m of o.light) m.dispose(); }
    this.stones.length = 0;
  }

  /** `eye`: where the camera looks. On a land the stones are only one place: from far off nothing of them is drawn but the antlers, wherever those have got to. */
  sync(w: World, alpha: number, drawnAt: (i: number) => readonly [number, number], ground: Ground, eye?: THREE.Vector3, more = 0): void {
    if (!this.group.parent) this.parent.add(this.group);
    // (a rollback goes back a few ticks, a new game all the way)
    if ((w.clock[0] + alpha) / 60 < this.t - 1) this.forget();
    const t = (w.clock[0] + alpha) / 60, dt = this.t < 0 || t < this.t ? 0 : Math.min(1, t - this.t);
    this.t = t;
    const acts = stagActs(w, more);
    this.actsDt = acts ? Math.max(0, acts.t - (this.acts?.name === acts.name ? this.acts.t : 0)) : 0; this.acts = acts; this.ran += this.actsDt;
    this.roadside(w, alpha, dt, ground); this.followers(w, alpha, dt, ground);
    const mid = markerOf(w.def, 'stag');
    const far = eye && mid && inLamps(w) ? ground(mid.x, mid.y).clone().sub(eye).setY(0).length() : 0;
    if (far > FAR) {
      if (this.stones.length || (this.deer.length && !walking(w))) { this.forget(false); this.t = t; }
      this.lamps.hide(); this.cartGlow(w, t, ground); this.torches(w, t, drawnAt, ground);
      this.pack(w, dt, drawnAt, ground);
      if (walking(w) && this.models.has('white') && this.models.has('brown')) this.herd(w, alpha, dt, ground);
      this.hang(w, t, drawnAt, ground);
      return;
    }
    // (how far a lamp's light goes matters once there are wolves)
    this.edges = Math.max(0, Math.min(1, this.edges + (stagPhase(w) === STAG_PHASE.fight && stagRound(w) > 0 ? dt : -dt)));
    // (on a land they burn from dusk on, as the herd comes)
    const burns = !inLamps(w) || isDark(w), glows = glowsNow(w).map((g) => ({ ...g, lit: g.lit && burns, heat: burns ? g.heat : 0, ember: burns }));
    // (as its antlers are back those that are out catch one after another, as the light comes to them)
    const him = deerNow(w, 0), lights = dt + this.actsDt;
    if (acts?.name === 'whole') glows.forEach((g, n) => { const d = Math.hypot(g.x - him.x, g.y - him.y); if (!litAt(acts, d)) g.lit = (this.light[n] ?? 0) > 0.5; if (!g.lit) g.heat = d < BESIDE ? Math.min(1, Math.max(0, (acts.t - STAG_AT.whole.glows) / 0.7)) : 0; });
    this.lamps.sync(glows, t + this.ran, ground, this.edges, castsNow(w, drawnAt, ground));
    glows.forEach((g, n) => {
      const l = (this.light[n] = Math.max(0, Math.min(1, (this.light[n] ?? +g.lit) + (g.lit ? lights : -lights) / LIGHTS))), at = ground(g.x, g.y), [x, y, z] = LANTERN.flame;
      MOOD_U.mdGlow.value[n].set(at.x + x, at.y + y, at.z + z, Math.max(l, 0.25 * g.heat) * POWER * (0.95 + 0.05 * Math.sin(t * 9 + n * 2.1) * Math.sin(t * 5.3 + n)));
    });
    MOOD_U.mdGlows.value = this.light.length;
    this.torches(w, t, drawnAt, ground);
    this.syncStones(w, t + this.ran, dt, ground);
    if (!this.models.has('white') || !this.models.has('brown') || !this.models.has('wolf')) return;
    if (herdOut(w)) this.herd(w, alpha, dt, ground); else if (this.deer.length) { this.group.add(this.antlers); for (const d of this.deer) d.b.dispose(); this.deer.length = 0; this.under.visible = false; }
    this.pack(w, dt, drawnAt, ground);
    this.hang(w, t, drawnAt, ground);
  }

  /** Bo's lamp (carter.ts) is far from the stones', and lights what stands round it as theirs do. */
  private cartGlow(w: World, t: number, ground: Ground): void {
    const c = isDark(w) ? carterNow(w) : undefined;
    this.cart = c ? Math.max(0, Math.min(1.2, this.cart + Math.max(-0.05, Math.min(0.05, c.k - this.cart)))) : 0;
    MOOD_U.mdGlows.value = this.cart > 0.01 ? 1 : 0;
    if (!c || this.cart <= 0.01) return;
    const at = ground(c.x, c.y); MOOD_U.mdGlow.value[0].set(at.x, at.y + 3, at.z, POWER * (0.35 + 0.65 * this.cart) * (0.95 + 0.05 * Math.sin(t * 9) * Math.sin(t * 5.3)));
  }

  private herd(w: World, alpha: number, dt: number, ground: Ground): void {
    const ticks = w.clock[0] - this.tick, phase = stagPhase(w), acts = this.acts, whole = acts?.name === 'whole', world = dt, at0 = deerNow(w, 0);
    for (let k = 0; k < STAG.herd; k++) {
      const n = deerNow(w, k);
      dt = world + (!k || whole ? this.actsDt : 0);
      let d = this.deer[k], made = false;
      if (!d) {
        d = this.deer[k] = { b: new Beast(this.models.get(k ? 'brown' : 'white')!, k ? 'brown' : 'white', k ? 1 + VARIES * (2 * hash(k * 7.3) - 1) : 1), x: n.x, y: n.y, vx: 0, vy: 0, does: -1, smoke: 1, share: 1, hurt: 0, side: 0, way: 1 };
        this.beasts.add(d.b.root); made = true;
      }
      if (ticks) {
        // (u a tick; one put elsewhere, as a round starts over, doesn't slide there)
        const far = Math.hypot(n.x - d.x, n.y - d.y), went = ticks > 0 && far < 0.4 * ticks;
        d.vx = went ? (n.x - d.x) / ticks : 0; d.vy = went ? (n.y - d.y) / ticks : 0; d.x = n.x; d.y = n.y;
      }
      const moves = n.does === DEER_DOES.runs || n.does === DEER_DOES.charges || n.does === DEER_DOES.lies || n.does === DEER_DOES.kneels, back = moves ? 1 - alpha : 0, speed = Math.hypot(d.vx, d.vy) * 60, fresh = n.does !== d.does, b = d.b;
      d.does = n.does;
      const share = stagShare(w), struck = !k && n.does === DEER_DOES.lies && share < d.share - 0.004; d.share = share; d.hurt = Math.max(0, d.hurt - dt);
      if (n.does === DEER_DOES.charges) b.play('charge', { speed: STAG.speed * BODY.pace });
      // (the herd has no pawing of its own: it starts up, head high)
      else if (n.does === DEER_DOES.paws) b.play(k ? 'alert' : 'paw', { secs: k ? 0.6 : STAG.paws, again: fresh });
      else if (n.does === DEER_DOES.lies) {
        if (fresh) b.play('crash', { secs: b.long('crash'), again: true });
        else if (struck && b.move !== 'crash' && d.hurt <= 0) { b.play('hurt', { secs: b.long('hurt'), again: true }); d.hurt = 0.7; }
        else if (b.move !== 'dazed' && b.done) b.play('dazed');
      } else if (n.does === DEER_DOES.rises) b.play('rise', { secs: STAG.rises, again: fresh });
      else if (n.does === DEER_DOES.kneels) {
        const up = phase !== STAG_PHASE.over ? -1 : whole ? this.acts!.t - STAG_AT.whole.up : stagT(w) / 60 - KNEELS;
        if (up > 0) { b.play('stand', { over: GETS_UP }); } else b.play('bow', { secs: b.long('bow'), again: fresh });
      } else if (speed > (walking(w) ? 6 : 1.2)) b.play('run', { speed }); else if (speed > 0.4) b.play('walk', { speed }); else b.play('stand');
      const clear = walking(w) || (k ? phase === STAG_PHASE.over && litAt(acts, Math.hypot(n.x - at0.x, n.y - at0.y)) : n.does === DEER_DOES.lies || n.does === DEER_DOES.kneels);
      // (its belly and legs to the camera, whichever way it ran)
      const over = n.does === DEER_DOES.lies && (n.t + alpha) / 60 > SIDE.after ? 1 : 0;
      if (over && (made || d.side === 0)) d.way = Math.cos(n.face * Math.PI * 2) < 0 ? 1 : -1;
      if (made) d.side = over; else d.side += Math.max(-dt / SIDE.back, Math.min(dt / SIDE.takes, over - d.side));
      const s = d.side * d.side * (3 - 2 * d.side);
      b.at(ground(n.x - d.vx * back, n.y - d.vy * back), n.face, s * d.way);
      if (!k) {
        this.under.visible = s > 0.01;
        this.under.position.copy(b.root.position).setY(ground(n.x, n.y).y + 0.2); this.under.rotation.y = b.root.rotation.y; this.under.scale.set(2.6, 1, 4.4);
        this.under.material.uniforms.k.value = 0.6 * s;
      }
      if (made) d.smoke = clear ? 0 : 1;
      d.smoke = Math.max(0, Math.min(1, d.smoke + (clear ? -dt / (k ? (whole ? CLEARS_LIT : CLEARS) : OFF) : dt / ON)));
      b.step(made ? n.t / 60 : dt, Math.min(1, speed / STAG.speed), k ? d.smoke : d.smoke * (1 - headShows(acts)), 0, k ? undefined : acts);
    }
    this.tick = w.clock[0];
  }

  /** The few beside a road: they graze, look up at whoever is near, and after dark, all smoke, throw up their heads and run. */
  private roadside(w: World, alpha: number, dt: number, ground: Ground): void {
    const his = carterDeer(w), now = his ? [...roadDeerNow(w), his] : roadDeerNow(w), seen = new Set<number>();
    for (const n of now) {
      const kind = n.n % DEER.each ? 'doe' : 'brown', m = this.models.get(kind);
      if (!m) continue;
      seen.add(n.n);
      let o = this.road.get(n.n);
      const made = !o;
      if (!o) { o = { b: new Beast(m, kind, 1 + VARIES * (2 * hash(n.n * 3.7) - 1)), x: n.x, y: n.y, go: 0, does: -1, smoke: +n.smoke, idle: 0 }; this.road.set(n.n, o); this.beasts.add(o.b.root); }
      const runs = (n.does === ROAD_DEER.charges ? (n === his ? CARTER.speed : DEER.speed) : n.does === ROAD_DEER.flees ? DEER.flees : 0) * BODY.pace, on = alpha * runs / 60, a = n.face * Math.PI * 2, fresh = n.does !== o.does;
      o.does = n.does; o.go = runs; o.idle -= dt; o.x = n.x + Math.cos(a) * on; o.y = n.y + Math.sin(a) * on;
      if (runs) o.b.play('run', { speed: runs });
      else if (n.does === ROAD_DEER.starts) o.b.play('alert', { secs: 0.6, again: fresh });
      else if (n.watched || n.smoke) { if (o.b.move !== 'alert' && o.b.move !== 'stand') o.b.play('alert', { secs: o.b.long('alert') }); else if (o.b.move === 'alert' && o.b.done) o.b.play('stand', { over: 0.6 }); o.idle = 2 + 2 * hash(n.n); }
      else if (o.idle <= 0 || fresh) { o.idle = 5 + 8 * Math.random(); o.b.play(Math.random() < 0.7 ? 'graze' : 'stand', { over: 0.6 }); }
      o.smoke = made ? +n.smoke : Math.max(0, Math.min(1, o.smoke + (n.smoke ? dt : -dt) / CLEARS));
      o.b.at(ground(o.x, o.y), n.face); o.b.step(dt, runs / STAG.speed, o.smoke);
    }
    for (const [n, o] of this.road) if (!seen.has(n)) { o.b.dispose(); this.road.delete(n); }
  }

  /** The wolves that are bodies: smoke at the stones, and the ones of the open road after dark (sim wolves.ts), who are none. */
  private pack(w: World, dt: number, drawnAt: (i: number) => readonly [number, number], ground: Ground): void {
    const b = w.bodies, m = this.models.get('wolf'), dark = +isDark(w);
    if (!m) return;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      const there = b.kind[i] === KIND.enemy && (b.arch[i] === ARCH.wolf || b.arch[i] === ARCH.greyWolf);
      let o = this.wolves.get(i);
      if (!there) { if (o) { this.wolves.delete(i); if (b.hp[i] <= 0) { o.b.play('die', { secs: o.b.long('die'), again: true }); this.dead.push({ ...o, t: 0 }); } else o.b.dispose(); } continue; }
      const [x, y] = this.offWizards(w, drawnAt(i), drawnAt), smoke = +(b.arch[i] === ARCH.wolf);
      if (!o) { o = this.wolf(m, x, y, b.face[i], smoke, i); o.hp = b.hp[i]; this.wolves.set(i, o); }
      const speed = dt > 0 ? Math.min(20, Math.hypot(x - o.x, y - o.y) / dt) : o.go;
      o.go += (speed - o.go) * Math.min(1, dt * 12);
      if (b.hp[i] < o.hp - 0.5) o.torn = 1;
      o.hp = b.hp[i]; o.torn = Math.max(0, o.torn - dt / TORN);
      const stopped = b.frozen[i] > 0;
      if (b.ai[i] === AI.windup) o.b.play('snap', { secs: windupOf(w, i) * 1.7 }); else this.gait(o);
      this.puts(o, x, y, b.face[i], dt, ground);
      // (frozen it stands still, with most of its smoke gone stiff)
      o.b.step(stopped ? 0 : dt, Math.min(1, o.go / 9), smoke * (stopped ? 0.55 : 1 - TEARS * o.torn), smoke ? 0 : dark);
    }
    for (const o of this.dead.slice()) {
      o.t += dt;
      const sink = Math.max(0, o.t - LIES) / SINKS;
      if (sink >= 1) { o.b.dispose(); this.dead.splice(this.dead.indexOf(o), 1); continue; }
      o.b.at(ground(o.x, o.y), o.face); o.b.root.position.y -= sink * sink * 1.6;
      o.b.step(dt, 0, o.smoke);
    }
  }
  private wolf(m: Model, x: number, y: number, face: number, smoke: number, n: number): Wolf { const o = { b: new Beast(m, 'wolf', 1 + 0.07 * (2 * hash(n * 5.1) - 1)), x, y, face, go: 0, hp: 0, torn: 0, smoke }; this.beasts.add(o.b.root); return o; }
  /** Where a wolf is drawn: no nearer to a wizard than its jaws reach, since its body is longer than it is round (the rules' is a circle). */
  private offWizards(w: World, [x, y]: readonly [number, number], drawnAt: (i: number) => readonly [number, number]): [number, number] {
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) { const [a, b] = drawnAt(s), d = Math.hypot(x - a, y - b); if (d < JAWS && d > 1e-3) return [a + ((x - a) / d) * JAWS, b + ((y - b) / d) * JAWS]; }
    return [x, y];
  }
  private gait(o: Wolf): void { if (o.go > RUNS) o.b.play('run', { speed: o.go }); else if (o.go > 0.4) o.b.play('prowl', { speed: o.go }); else o.b.play('stand'); }
  private puts(o: Wolf, x: number, y: number, face: number, dt: number, ground: Ground): void { let turn = face - o.face; turn -= Math.round(turn); o.face += turn * Math.min(1, dt * 12); o.x = x; o.y = y; o.b.at(ground(x, y), o.face); }

  /** The open road's wolves by day, who only go along with the party. */
  private followers(w: World, alpha: number, dt: number, ground: Ground): void {
    const now = wolvesNow(w), m = this.models.get('wolf');
    if (m) now.forEach((n, k) => {
      const o = (this.day[k] ??= this.wolf(m, n.x, n.y, n.face, 0, k)), on = (alpha * n.go) / 60, a = n.face * Math.PI * 2;
      o.go = n.go; this.gait(o); this.puts(o, n.x + Math.cos(a) * on, n.y + Math.sin(a) * on, n.face, dt, ground);
      o.b.step(dt, 0, 0, +isDark(w));
    });
    while (this.day.length > now.length) this.day.pop()!.b.dispose();
  }

  /** After dark: how far the light of a weapon with Fire in it goes, which those wolves stay out of. */
  private torches(w: World, t: number, drawnAt: (i: number) => readonly [number, number], ground: Ground): void {
    const on = isDark(w) && !!w.wolves;
    this.torch.sync(Array.from({ length: MAX_SEATS }, (_, s) => { if (!w.seats.active[s]) return null; const [x, y] = drawnAt(s); return { x, y, lit: on && holdsFire(w, s), heat: 0, ember: false }; }), t, ground);
    for (let s = 0; on && s < MAX_SEATS && MOOD_U.mdGlows.value < MOOD_U.mdGlow.value.length; s++) if (holdsFire(w, s)) { const p = ground(...drawnAt(s)); MOOD_U.mdGlow.value[MOOD_U.mdGlows.value++].set(p.x, p.y + 2, p.z, 0.6 * POWER * (0.95 + 0.05 * Math.sin(t * 9 + s) * Math.sin(t * 5.3))); }
  }

  private hang(w: World, t: number, drawnAt: (i: number) => readonly [number, number], ground: Ground): void {
    const a = this.antlers, th = thingOf(w, THING.antlers), stag = this.deer[0]?.b, worn = th?.fixed ? antlered(w) : -1;
    a.visible = !!th && (!th.fixed || worn >= 0 || (!!stag && stagPhase(w) === STAG_PHASE.over));
    if (!th || !a.visible) return;
    const scale = this.models.get('antlers')?.scale ?? 1, whole = this.acts?.name === 'whole' ? this.acts.t : -1;
    // (back on its head they light up, before it gets up)
    for (const m of this.shining) m.emissiveIntensity = SHINES + (whole < 0 ? 0 : 0.6 * Math.min(1, Math.max(0, (whole - STAG_AT.whole.glows) / 0.6)) * Math.min(1, Math.max(0, (MOMENTS.whole.s - whole) / 1.2)));
    if (worn >= 0) {
      // the goblins' shaman, who has tied them on
      const [x, y] = drawnAt(worn), f = w.bodies.face[worn] * Math.PI * 2;
      if (a.parent !== this.group) this.group.add(a);
      a.scale.setScalar(scale * WORN.wide); a.position.copy(ground(x, y)); a.position.y += WORN.up;
      a.rotation.set(-0.12, Math.PI / 2 - f, Math.sin(t * 2.3) * 0.05, 'YXZ');
      return;
    }
    if (th.fixed) {
      // on its head, where they were
      const bone = stag!.root.getObjectByName('antlers');
      if (!bone) return;
      if (a.parent !== bone) { bone.add(a); a.position.set(0, 0, 0); a.rotation.set(Math.PI / 2, 0, 0); a.scale.setScalar(1); }
      return;
    }
    if (a.parent !== this.group) this.group.add(a);
    if (th.by >= 0) {
      const [x, y] = drawnAt(th.by), f = w.bodies.face[th.by] * Math.PI * 2, walks = Math.hypot(w.bodies.vx[th.by], w.bodies.vy[th.by]) > 0.5;
      a.scale.setScalar(scale * CARRIED); a.position.copy(ground(x - Math.cos(f) * BEHIND, y - Math.sin(f) * BEHIND)); a.position.y += BACK;
      a.rotation.set(-0.35, Math.PI / 2 - f, Math.sin(t * (walks ? 11 : 2)) * (walks ? 0.06 : 0.015), 'YXZ');
    } else { a.scale.setScalar(scale * 0.8); a.position.copy(ground(th.x, th.y)); a.position.y += 0.15; a.rotation.set(-0.95, 0.5, 0.06, 'YXZ'); }
  }

  private syncStones(w: World, t: number, dt: number, ground: Ground): void {
    const him = deerNow(w, 0), strikes = this.acts?.name === 'strikes' ? this.acts : undefined;
    stonesNow(w).forEach((s, n) => {
      let o = this.stones[n];
      if (!o) {
        const whole = kitModel('standing-stone');
        if (!whole) return;
        const kind = s.old ? STONE.old : STONE, size = { wide: kind.wide, tall: kind.tall * (s.y - (markerOf(w.def, 'stag')?.y ?? 0) > 5 ? STONE.near : 1) }, bits = Array.from({ length: 6 }, (_, k) => { const m = kitModel('standing-stone')!, q = k ? 0.32 + 0.22 * hash(n * 7 + k) : 1; m.scale.set(size.wide * q, k ? size.tall * q * 0.7 : size.tall * 0.3, size.wide * q); return m; });
        whole.scale.set(size.wide, size.tall, size.wide);
        const light: THREE.MeshStandardMaterial[] = [];
        if (s.old) whole.traverse((m) => { const mesh = m as THREE.Mesh; if (mesh.isMesh) { const mat = (mesh.material = (mesh.material as THREE.MeshStandardMaterial).clone()); moodLit(mat); mat.emissive.set(0xbfd4ff); mat.emissiveMap = mat.map; light.push(mat); } });
        for (const m of [whole, ...bits]) { m.traverse((q) => { q.castShadow = q.receiveShadow = true; q.raycast = () => {}; }); this.group.add(m); }
        o = this.stones[n] = { whole, bits, down: s.broken ? 1 : 0, light, glow: 1 };
      }
      const at = ground(s.x, s.y), turn = hash(n + 3) * 0.5 - 0.25;
      // (shaken as the crack comes to it)
      const shake = shaken(this.acts, Math.hypot(s.x - him.x, s.y - him.y)) * (s.old ? 0.25 : 1);
      o.whole.position.copy(at); o.whole.rotation.set(Math.sin(t * 47 + n) * 0.035 * shake, turn, Math.sin(t * 39 + n * 2) * 0.045 * shake); o.whole.visible = !s.broken;
      o.down = s.broken ? Math.min(1, o.down + dt / STONE.falls) : 0;
      o.bits.forEach((m, k) => {
        m.visible = s.broken;
        if (!s.broken) return;
        const a = hash(n * 5 + k) * Math.PI * 2, out = k ? (0.9 + 1.5 * hash(n * 3 + k)) * Math.sqrt(o.down) : 0, up = k ? (1 - o.down) * (0.8 + k * 0.5) : 0;
        m.position.set(at.x + Math.cos(a) * out, at.y + up - (k ? 0.15 : 0), at.z + Math.sin(a) * out);
        m.rotation.set(k ? (1.1 + hash(k + n) * 0.6) * o.down : 0, a, k ? 0.3 * o.down : 0.08);
      });
      // the carving on the two that never break shines, and goes out on the one that won't stop it the next time
      o.glow += ((s.spent ? 0 : 1) - o.glow) * Math.min(1, dt * 3);
      const flares = strikes ? STONE.flares * shaken(strikes, Math.hypot(s.x - him.x, s.y - him.y)) ** 0.35 * Math.min(1, (MOMENTS.strikes.s - strikes.t) / 0.6) : 0;
      for (const m of o.light) m.emissiveIntensity = (STONE.light * o.glow + flares) * (0.85 + 0.15 * Math.sin(t * 1.7 + n));
    });
  }
}
