/**
 * The hurt at the freed well (sim patients.ts), drawn from w.inf alone, so a late joiner sees them right and a rollback
 * puts them back. They are bodies with their own models (patients-roster.ts); patientBodyFx poses them:
 *   - they limp in, sit down on the ground, and get to their feet once mended (the old soldier sits up on his stretcher)
 *   - a sinking one slumps from sitting to lying as their time runs out, and sits up again as they are healed
 * PatientsView adds what isn't a body:
 *   - the light round each sinking one: it draws in and goes dark as they slump, and swells green while they are healed;
 *     and the ring that beats round them, faster and hotter to the last
 *   - the shield and the bow two of them came with, laid down beside them
 *   - the old soldier's stretcher
 *   - the light of a tent whose line is cut clear, at its healing station and over its cots
 *   - the nurse who comes for whoever passed out, walks them to their cot, and them asleep in it, sitting up as a lit tent
 *     mends them
 */
import * as THREE from 'three';
import { ARCH, ARCHETYPES, OLD, PATIENT, PATIENTS, PT, T, TENTS, infirmaryScenePrefix, infirmaryWell, patientOf, stationOn, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { instance, litLook, model, pose, type Inst, type LivePose } from '../art/model-pose';
import { kitModel, yOf, type KitData } from '../world/kit-render';
import { BODY_SCALE } from './bodies';
import { patientModel } from './bodies-track';
import type { BodyFx } from './fx/infusion';
import { COT_HIPS, COT_TOP } from './townsfolk';

/** Times (s) in the `standup` clip, the same in every model: flat on the back, propped on the elbows, sitting up, on their feet, and its still end. */
const UP = { flat: 0.6, propped: 1.75, sit: 3.2, feet: 6.1, still: 6.6, end: 8.2 };
/** s to sit down on arriving, to get to their feet mended, and what the nurse needs to lift them. */
const SIT_S = 1.2, RISE_S = 1.5, LIFT_S = 1.6;
/** u the old soldier lies over the ground: his stretcher's canvas. */
const CANVAS = 1.3;
/** The nurse: u from the one she comes for, and how far off she is first seen. */
const BESIDE = 1.5, FROM = 7;
/** The light of a sinking one with all their time, with none left (a shadow by then), and while they are healed. */
const HURT_LIGHT = new THREE.Color(0xffe680).multiplyScalar(1.5), GONE_LIGHT = new THREE.Color(0x0a0816), HEAL_LIGHT = new THREE.Color(0x5fe08a);
/** Its reach (u), at first and at the end. */
const GLOW_R = 3.6, GONE_R = 1.9;
/** The ring: its reach (u), how much further each beat throws it, beats a second at first and at the end, and its colour then. */
const RING_R = 1.75, THROW = 0.4, BEATS = [0.9, 3.4] as const, RING_LIGHT = new THREE.Color(0xffc040).multiplyScalar(1.6), LAST_LIGHT = new THREE.Color(0xff3a10).multiplyScalar(2);
/** What they carry lies this far (u) to the side of them, away from the well. */
const LAID = 2.2;

const smooth = (u: number): number => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, u: number): number => a + (b - a) * u;
/** There and back between a and b over `s` seconds each way, eased. */
const sway = (a: number, b: number, s: number, t: number): number => mix(a, b, 0.5 - 0.5 * Math.cos((t / s) * Math.PI));

/** Has the yard's old soldier been brought to the well? Then he is no longer in the yard (townsfolk.ts). */
export const oldSoldierHere = (w: World): boolean => !!w.inf && w.inf.phase[OLD] !== PT.away;

/** How far gone patient k is: 0 sitting up, 1 lying flat, about to pass out. Healing brings them back up. */
export function slump(w: World, k: number): number {
  const p = PATIENTS[k], inf = w.inf!;
  if (!p.sinking) return 0;
  const from = PATIENT.sinkingHp, max = inf.slot[k] >= 0 ? w.bodies.maxHp[inf.slot[k]] : 1;
  const healed = Math.min(1, Math.max(0, (inf.health[k] / max - from) / (PATIENT.safe - from)));
  return (1 - inf.sink[k] / T(PATIENT.sink)) * (1 - healed);
}

/** A patient's pose, as the body's own clip and its time (bodies.ts fx); null for anybody else. `alpha` is the way to the next step. */
export function patientBodyFx(w: World, i: number, alpha = 0): BodyFx | null {
  const k = patientOf(w, i);
  if (k < 0) return null;
  const inf = w.inf!, p = PATIENTS[k], ph = inf.phase[k], t = (inf.phaseT[k] + alpha) / 60, now = (w.clock[0] + alpha) / 60 + k * 1.7;
  const props = p.carries && !laidDown(w, k, t) ? [p.carries] : [];
  const play = (move: string, at: number, walk?: BodyFx['walk'], lift = 0): BodyFx => ({ lift, lean: 0, away: [1, 0], flash: 0, move, t: at, walk, props });
  const limp = (): BodyFx => {
    const clip = p.sinking ? 'hobble' : 'limp', dur = LIMP_S[clip];
    return play(clip, now % dur, 'legs');
  };
  if (k === OLD) {
    if (ph === PT.down) return play('groan', now % GROAN_S, undefined, CANVAS);
    const u = smooth(t / RISE_S);
    return u < 1 ? play('standup', mix(UP.propped, UP.sit, u), undefined, CANVAS) : play('standup', sway(UP.sit, UP.sit + 0.5, 2.4, t - RISE_S), undefined, CANVAS);
  }
  const low = mix(UP.sit, UP.propped, slump(w, k));
  switch (ph) {
    case PT.coming: case PT.led: return limp();
    case PT.toTent: return t < PATIENT.rise ? play('standup', mix(UP.sit, UP.feet, smooth(t / PATIENT.rise))) : limp();
    case PT.back: return { lift: 0, lean: 0, away: [1, 0], flash: 0, props };
    case PT.down: {
      const down = smooth(t / SIT_S), breath = 0.1 * Math.sin(now * 1.9);
      return play('standup', mix(UP.feet, low, down) + breath * down);
    }
    case PT.out: {
      const lift = smooth((t - (PATIENT.led - LIFT_S)) / LIFT_S);
      return play('standup', lift > 0 ? mix(UP.flat, UP.feet, lift) : mix(low, UP.flat, smooth(t / 0.7)));
    }
    default: {
      const u = smooth(t / RISE_S);
      // the bunch thank whoever healed them, and every other one sits down again, at ease
      const sat = smooth((t - PATIENT.thanks) / SIT_S);
      if (!p.sinking && k % 2 && sat > 0) return sat < 1 ? play('standup', mix(UP.feet, UP.sit, sat)) : play('floor', now % FLOOR_S);
      return u < 1 && (!p.sinking || inf.by[k] >= 0) ? play('standup', mix(UP.sit, UP.feet, u)) : play('standup', sway(UP.still, UP.end, 2.2, now), 'whole');
    }
  }
}
/** Is what patient k carries on the ground: from when they have sat down till they are getting up mended? `t` is s into their phase. */
function laidDown(w: World, k: number, t: number): boolean {
  const ph = w.inf!.phase[k];
  return ph === PT.down ? t > SIT_S * 0.6 : ph === PT.safe ? w.inf!.by[k] >= 0 && t < RISE_S * 0.6 : ph === PT.out || ph === PT.led || ph === PT.cot;
}
/** Beats so far of the ring round one whose time is gone by share u: ever faster. */
export const beats = (u: number): number => PATIENT.sink * (BEATS[0] * u + (BEATS[1] - BEATS[0]) * u * u / 2);

/** Lengths (s) of the clips that loop. */
const LIMP_S = { limp: 3.5, hobble: 8.66 }, GROAN_S = 2.16, FLOOR_S = 2.5;

const TINT = new THREE.Color();

interface Glow { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; r: number; o: number }
interface Actor { slug: string; inst: Inst; holder: THREE.Group }

export class PatientsView {
  private group = tag(new THREE.Group(), 'bodies');
  private glows: Glow[] = [];
  private nurses: (Actor | null)[] = PATIENTS.map(() => null);
  private rings: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
  private laid: (THREE.Object3D | null)[] = PATIENTS.map(() => null);
  private asleep: (Actor | null)[] = PATIENTS.map(() => null);
  private stretcher: THREE.Object3D | null = null;
  private cots: { data: KitData; at: (THREE.Vector4 | null)[] } | null = null;
  /** Each tent's lights (its station's, then its cots'), and how bright. */
  private tents = TENTS.at.map(() => ({ discs: [] as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[], lit: -1 }));
  private disc: { map: THREE.Texture; geo: THREE.PlaneGeometry };
  private last = 0;

  constructor(private parent: THREE.Object3D) {
    this.group.name = 'patients';
    const map = softDisc(), hoop = new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.disc = { map, geo };
    for (let k = 0; k < PATIENTS.length; k++) {
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, color: HURT_LIGHT, transparent: true, opacity: 0, depthWrite: false }));
      mesh.visible = false;
      this.glows.push({ mesh, r: 0, o: 0 });
      const ring = new THREE.Mesh(hoop, new THREE.MeshBasicMaterial({ color: RING_LIGHT, transparent: true, depthWrite: false }));
      ring.visible = false;
      this.rings.push(ring);
      this.group.add(mesh, ring);
    }
  }

  /** Out of the scene while nobody is near: a hidden group's matrices would still be updated every frame. */
  hide(): void { this.group.removeFromParent(); }

  /** `at` is where body i is drawn, `ground` turns a sim point into the scene position of the ground there, `now` is the page's clock (s). */
  sync(w: World, alpha: number, now: number, at: (i: number) => readonly [number, number], ground: (x: number, y: number) => THREE.Vector3, data: KitData | undefined): void {
    const inf = w.inf!, well = infirmaryWell(w.def)!, dt = Math.min(0.1, Math.max(0, now - this.last));
    this.last = now;
    if (!this.group.parent) this.parent.add(this.group);
    if (!this.stretcher && (this.stretcher = kitModel('stretcher'))) {
      const [x, y] = PATIENTS[OLD].spot;
      this.stretcher.position.copy(ground(well.x + x, well.y + y));
      this.stretcher.rotation.y = Math.PI / 2;   // its length up the screen, as he lies
      this.group.add(this.stretcher);
    }
    if (data && data !== this.cots?.data) { this.cots = { data, at: cotsOf(w, data) }; this.lamps(w, data); }
    this.tents.forEach((tent, t) => {
      const on = stationOn(w, t) ? 1 : 0;
      tent.lit = tent.lit < 0 ? on : tent.lit + (on - tent.lit) * (1 - Math.exp(-dt * 2));
      tent.discs.forEach((d, n) => { d.visible = tent.lit > 0.02; d.material.opacity = tent.lit * ((n ? 0.5 : 0.75) + 0.12 * Math.sin(now * 1.8 - n * 0.7)); });
    });
    for (let k = 0; k < PATIENTS.length; k++) {
      const i = inf.slot[k], ph = inf.phase[k], p = PATIENTS[k];
      // the light round them
      const g = this.glows[k], lit = p.sinking && i >= 0 && ph === PT.down, healing = inf.heldT[k] > 0;
      const left = 1 - slump(w, k), wantR = mix(GONE_R, GLOW_R, left);
      const wantO = !lit ? 0 : healing ? 0.9 : 0.88 + 0.12 * Math.sin(now * mix(1.4, 4, left));
      const ease = lit && !g.mesh.visible ? 1 : 1 - Math.exp(-dt * 6);   // (at once for whoever comes upon them)
      g.r += (wantR - g.r) * ease; g.o += (wantO - g.o) * ease;
      g.mesh.visible = g.o > 0.01;
      if (g.mesh.visible) {
        if (i >= 0) { const [x, y] = at(i); g.mesh.position.copy(ground(x, y)); g.mesh.position.y += 0.06; }
        g.mesh.scale.setScalar(g.r); g.mesh.material.opacity = g.o;
        g.mesh.material.color.lerp(healing ? HEAL_LIGHT : TINT.lerpColors(GONE_LIGHT, HURT_LIGHT, smooth(left * 1.25)), ease);
      }
      if (p.sinking) this.ring(w, k, lit, healing, g.mesh.position);
      if (p.carries) this.lay(w, k, alpha, at, ground);
      if (p.sinking) { this.nurse(w, k, alpha, at, ground); this.sleeper(w, k, ph === PT.cot, now); }
    }
  }

  /** It beats till the moment they pass out; while they are healed it holds still, green. */
  private ring(w: World, k: number, on: boolean, healing: boolean, at: THREE.Vector3): void {
    const ring = this.rings[k], gone = 1 - w.inf!.sink[k] / T(PATIENT.sink), beat = beats(gone) % 1;
    ring.visible = on;
    if (!on) return;
    ring.position.copy(at); ring.position.y += 0.03;
    const thrown = healing ? 0 : Math.exp(-5 * beat);
    ring.scale.setScalar(RING_R + THROW * thrown);
    ring.material.opacity = healing ? 0.9 : 0.55 + 0.45 * thrown;
    if (healing) ring.material.color.copy(HEAL_LIGHT); else ring.material.color.lerpColors(RING_LIGHT, LAST_LIGHT, smooth(gone * 1.2));
  }

  /** The shield or bow beside whoever put it down; it stays there when they are led to a cot. */
  private lay(w: World, k: number, alpha: number, at: (i: number) => readonly [number, number], ground: (x: number, y: number) => THREE.Vector3): void {
    const inf = w.inf!, p = PATIENTS[k], i = inf.slot[k], had = this.laid[k];
    if (!laidDown(w, k, (inf.phaseT[k] + alpha) / 60)) { if (had) had.visible = false; return; }
    const it = had ?? (this.laid[k] = laidProp(p.model, p.carries!));
    if (!it) return; // no model yet
    if (!it.parent) this.group.add(it);
    if (it.visible && had && inf.phase[k] !== PT.down) return;
    it.visible = true;
    const well = infirmaryWell(w.def)!, side = Math.sign(p.spot[0]);
    const [x, y] = i >= 0 && inf.phase[k] !== PT.led ? at(i) : [well.x + p.spot[0], well.y + p.spot[1]];
    it.position.copy(ground(x + side * LAID, y - 0.3));
    it.rotation.y = side * 0.5;
  }

  /** She comes from the tents to whoever passed out, kneels, and walks at their side to the cot. */
  private nurse(w: World, k: number, alpha: number, at: (i: number) => readonly [number, number], ground: (x: number, y: number) => THREE.Vector3): void {
    const inf = w.inf!, i = inf.slot[k], ph = inf.phase[k], t = (inf.phaseT[k] + alpha) / 60;
    const on = i >= 0 && (ph === PT.out || ph === PT.led);
    const a = this.actor(this.nurses, k, on ? 'nurse' : null);
    if (!a) return;
    const [x, y] = at(i), [cx, cy] = PATIENTS[k].toCot![0], well = infirmaryWell(w.def)!, face = w.bodies.face[i] * Math.PI * 2;
    // she comes from the way they will go
    const d = Math.hypot(well.x + cx - PATIENTS[k].spot[0] - well.x, well.y + cy - PATIENTS[k].spot[1] - well.y) || 1;
    const ux = (cx - PATIENTS[k].spot[0]) / d, uy = (cy - PATIENTS[k].spot[1]) / d;
    let nx: number, ny: number, p: LivePose;
    const m = model('nurse')!, walk = m.meta.clips.walk, stride = (walk.stride ?? 1) * BODY_SCALE;
    if (ph === PT.out) {
      const u = Math.min(1, t / PATIENT.nurse), off = mix(FROM, BESIDE, u), up = smooth((t - (PATIENT.led - LIFT_S)) / LIFT_S);
      nx = x + ux * off; ny = y + uy * off;
      const f = Math.atan2(-uy, -ux);
      p = u < 1 ? { move: 'walk', t: ((((FROM - off) / stride) % 1) * walk.duration), face: f, flash: false }
        : { move: 'kneel', t: mix(KNEEL_DOWN, KNEEL_UP, up), face: f, flash: false, hl: 0.15 };
    } else {
      // at their left hand, in step with them
      const from = smooth(t / 0.8), sx = Math.sin(face) * BESIDE * 0.75, sy = -Math.cos(face) * BESIDE * 0.75;
      nx = x + mix(ux * BESIDE, sx, from); ny = y + mix(uy * BESIDE, sy, from);
      p = { move: 'walk', t: ((t * PATIENT.slow / stride) % 1) * walk.duration, face, flash: false, hl: 0.15 };
    }
    a.holder.position.copy(ground(nx, ny));
    a.holder.updateMatrixWorld(true);
    pose(a.inst, m, p, `patients nurse ${k}`);
  }

  /** The lights over tent t's station and cots, where the scene has them. */
  private lamps(w: World, data: KitData): void {
    const prefix = infirmaryScenePrefix(w.def);
    this.tents.forEach((tent, t) => {
      for (const d of tent.discs) { d.removeFromParent(); d.material.dispose(); }
      const { id } = TENTS.at[t], cots = [1, 2, 3, 4].map((n) => `cot-${id}-${n}`);
      tent.discs = [`heal-station-${id}`, ...cots].flatMap((src, n) => {
        const it = data.instances.find((c) => c.src === prefix + src);
        if (!it) return [];
        const d = new THREE.Mesh(this.disc.geo, new THREE.MeshBasicMaterial({ map: this.disc.map, color: HEAL_LIGHT, transparent: true, opacity: 0, depthWrite: false }));
        d.position.set(it.x, yOf(it.h) + 0.07, it.y); d.scale.setScalar(n ? 1.9 : TENTS.reach);
        this.group.add(d);
        return [d];
      });
    });
  }

  private sleeper(w: World, k: number, on: boolean, now: number): void {
    const cot = this.cots?.at[k], a = this.actor(this.asleep, k, on && cot ? patientModel(k) : null);
    if (!a || !cot) return;
    a.holder.position.set(cot.x, cot.y, cot.z);
    a.holder.updateMatrixWorld(true);
    const m = model(a.slug)!;
    const up = smooth((w.inf!.health[k] / ARCHETYPES[ARCH.patient].hp - 0.6) / 0.3);
    pose(a.inst, m, up > 0 ? { move: 'standup', t: mix(UP.flat, UP.sit, up), face: cot.w, flash: false } : { move: 'sleep', t: (now + k) % (m.meta.clips.sleep?.duration ?? 1), face: cot.w, flash: false });
  }

  /** The figure in `list` for patient k, in the scene while there is a model for it to show; null takes it out. */
  private actor(list: (Actor | null)[], k: number, slug: string | null): Actor | null {
    const m = slug ? model(slug) : null;
    if (!slug || !m) { list[k]?.holder.removeFromParent(); return null; }
    let a = list[k];
    if (!a) {
      const inst = instance(slug, m, litLook), holder = new THREE.Group();
      inst.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      holder.scale.setScalar(BODY_SCALE); holder.add(inst.root);
      a = list[k] = { slug, inst, holder };
    }
    if (!a.holder.parent) this.group.add(a.holder);
    return a;
  }
}
/** Times (s) in the nurse's `kneel`: down on one knee, and up again. */
const KNEEL_DOWN = 0.25, KNEEL_UP = 2.4;

/** Each sinking patient's cot in the scene: where they lie, and (w) which way. */
function cotsOf(w: World, data: KitData): (THREE.Vector4 | null)[] {
  const prefix = infirmaryScenePrefix(w.def);
  return PATIENTS.map((p) => {
    const it = p.cot && data.instances.find((c) => c.src === prefix + p.cot);
    return it ? new THREE.Vector4(it.x + Math.cos(it.rot) * COT_HIPS, yOf(it.h) + COT_TOP, it.y + Math.sin(it.rot) * COT_HIPS, it.rot) : null;
  });
}

/** A model's prop by itself, lying flat on the ground with its face up. */
function laidProp(slug: string, name: string): THREE.Object3D | null {
  const m = model(slug), carrier = m && instance(slug, m, litLook).carriers.find((c) => c.name === name)?.node;
  if (!carrier) return null;
  carrier.updateWorldMatrix(true, true);
  const size = carrier.getWorldScale(new THREE.Vector3()).x * BODY_SCALE, out = new THREE.Group(), flat = new THREE.Group();
  carrier.removeFromParent();
  carrier.position.set(0, 0, 0); carrier.quaternion.identity(); carrier.scale.setScalar(size); carrier.visible = true;
  carrier.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  flat.add(carrier);
  // laid on its flat side: a prop thinnest along Z (tools/sprites-3d/props.py Y) has its face to -Z
  const thick = new THREE.Box3().setFromObject(flat).getSize(new THREE.Vector3());
  if (thick.z < thick.y) flat.rotation.x = Math.PI / 2;
  else flat.scale.y = 0.3; // the bow's strap, which goes round a chest, lies slack
  const box = new THREE.Box3().setFromObject(flat), mid = box.getCenter(new THREE.Vector3());
  flat.position.set(-mid.x, 0.03 - box.min.y, -mid.z);
  out.add(flat);
  return out;
}

/** A round light, bright in the middle and gone at the edge, with a faint rim. */
function softDisc(): THREE.DataTexture {
  const N = 64, px = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const r = Math.hypot(x + 0.5 - N / 2, y + 0.5 - N / 2) / (N / 2), a = r >= 1 ? 0 : 0.85 * (1 - r) ** 0.9 + 0.5 * Math.exp(-(((r - 0.88) / 0.05) ** 2));
    px.set([255, 255, 255, Math.round(255 * Math.min(1, a))], (y * N + x) * 4);
  }
  const tex = new THREE.DataTexture(px, N, N);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return tex;
}
