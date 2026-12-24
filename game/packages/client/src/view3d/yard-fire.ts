/**
 * The guards' yard on fire, drawn (sim yard-fire.ts): the straw bales, dry, burning, and black and wet once they are out, with
 * flames as high as what is left of their fire; the burning straw a torchbearer carries over its head to the next one; and the old
 * soldier, a body with a model of his own, who beats at his bale with his coat (coat.ts), sits when he can't go on, and gets up again. Read from
 * w.yardFire, so a rollback needs nothing undone. The goblins are drawn with the other bodies; yardLeap has their way in.
 */
import * as THREE from 'three';
import { ARCH, YF_PHASE, yardFirePhase, BEAT, bramAtGate, bramBeat, BALES, KIND, MAX_BODIES, MAX_SEATS, YARD_FIRE, YF, baleAt, baleFire, bramBeats, bringsTo, drumAt, fireBram, yardFireLaid, T, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { kitModel } from '../world/kit-render';
import { smokeMesh, tintSmoke } from '../world/kit-smoke';
import { BodyBurn } from './fx/body-burn';
import type { BodyFx } from './fx/infusion';
import { MAX } from './fx/statuses';
import { BEAT_S, Coat } from './coat';
import { freeze } from './kit-batch';
import { UP, smooth, sway } from './patients';

/** The straw's size beside its kit model's, and how each stack is turned (radians): none quite square to the next. */
const SIZE = 0.82, TURNED = [0.12, -0.3, 0.5, -0.15, 0.35, -0.5, 0.2];
/** Its tongues of flame: u along, u up, u toward the camera, height, radius. */
const TONGUES = [[-0.6, 0.85, -0.1, 1.5, 0.5], [0.55, 0.8, -0.15, 1.6, 0.5], [0, 1.25, -0.1, 1.9, 0.55]] as const;
/** Bundles carried at once, and how high over the ground one is held. */
const CARRIED = 8, HELD = 1.95;
/** Burnt out, it has sunk. */
const SLUMPED = new THREE.Vector3(1.04, 0.7, 1.06);
const DRY = new THREE.Color(1, 1, 1), BURNT = new THREE.Color(0.2, 0.17, 0.15);
const vec4s = (): THREE.Vector4[] => Array.from({ length: MAX }, () => new THREE.Vector4());

/** s of the old soldier's `point` clip, and s he takes to go down. */
const POINT_S = 1.25, DOWN_S = 0.8;
/** s of his `push` clip, and the way he faces into the leaf he pushes (rad): it swings away from him. */
const PUSH_S = 1;
const gateWay = (w: World): number => Math.PI - (w.mainGate?.at[0] ?? 0) * (Math.PI / 2);
/** Smoke off the burning straw, and the steam off it once it is out: lit and shaded; s the steam takes to come, stay and thin to what is left. */
const SOOT = [new THREE.Color('#8d8078'), new THREE.Color('#3a3336')] as const, STEAM = [new THREE.Color(1.5, 1.55, 1.7), new THREE.Color(0.75, 0.86, 1.05)] as const;
const STEAMS = { comes: 1.2, thins: 40, left: 0.3 };
/** The straw his coat comes down on: its radius and top (u). */
const STACK = [1, 1.2] as const;
/** u from the middle of his straw that he can still beat at it: a torchbearer that shoves him doesn't stop him. */
const REACH = 2.9;
/** Is he beating at his bale, his coat in both hands? */
const beating = (w: World, i: number): boolean => { const [x, y] = baleAt(w, 0); return bramBeats(w) && w.yardFire!.state[YF.rising] === 0 && Math.hypot(w.bodies.x[i] - x, w.bodies.y[i] - y) < REACH; };
/** The old soldier's pose while he beats at the fire, sits hurt or gets up, and points on from the main gate; elsewhere he stands and walks as any body. */
export function yardFireBodyFx(w: World, i: number, alpha = 0): BodyFx | null {
  if (!yardFireLaid(w)) return null;
  if (fireBram(w) !== i) {
    const over = w.bodies.arch[i] === ARCH.torchbearer ? null : yardLeap(w, i, alpha); // (torchbearers.ts asks for its own)
    return over && { lift: over.up, off: [over.x, over.y], lean: 0, away: [1, 0], flash: 0 };
  }
  const st = w.yardFire!.state, now = (w.clock[0] + alpha) / 60;
  const play = (move: string, t: number): BodyFx => ({ lift: 0, lean: 0, away: [1, 0], flash: 0, props: [], move, t });
  if (st[YF.rising] > 0) return play('standup', UP.sit + (UP.feet - UP.sit) * smooth(1 - (st[YF.rising] - alpha) / T(YARD_FIRE.rises)));
  if (st[YF.sat] > 0) { const d = smooth((st[YF.sat] + alpha) / 60 / DOWN_S); return play('standup', d < 1 ? UP.feet + (UP.sit - UP.feet) * d : sway(UP.sit, UP.sit + 0.25, 2.2, now)); }
  const [beat, since] = bramBeat(w);
  if (beat === BEAT.push) return { ...play('push', now % PUSH_S), turn: gateWay(w) - w.bodies.face[i] * Math.PI * 2 };
  if (bramAtGate(w)) return play('point', now % POINT_S);
  if (beat === BEAT.wonder) return { lift: 0, lean: 0, away: [1, 0], flash: 0, props: [], glance: -0.5 * smooth(since / 0.8) };
  if (beating(w, i)) {   // turned to the straw, however he was shoved
    const [x, y] = baleAt(w, 0), b = w.bodies;
    return { ...play('beat', now % BEAT_S), turn: Math.atan2(y - b.y[i], x - b.x[i]) - b.face[i] * Math.PI * 2 };
  }
  if (yardFirePhase(w) === YF_PHASE.out) return beat === BEAT.breath ? { ...REST, ...winded(now, 1 - smooth((since - 2) / 0.5)) } : REST;
  // his own straw is out and the rest still burns: he gets his breath back, and points out the nearest fire
  if (!hisIsOut(w)) return REST;
  const turn = now % (PANTS + SHOWS), fire = turn < PANTS ? undefined : nearestFire(w, i);
  return fire === undefined ? { ...REST, ...winded(now, 1) } : { ...play('point', now % POINT_S), turn: fire - w.bodies.face[i] * Math.PI * 2 };
}
const REST: BodyFx = { lift: 0, lean: 0, away: [1, 0], flash: 0, props: [] };
/** s he stands bent over, coughing, and then s he points. */
const PANTS = 2.6, SHOWS = 2.5;
/** Bent over his knees and breathing hard, with a cough now and then, `k` of the way. */
function winded(now: number, k: number): Pick<BodyFx, 'stoop' | 'reach' | 'glance'> {
  const cough = Math.max(0, Math.sin(now * 2.4)) ** 6 * Math.sin(now * 26);
  return { stoop: k * (0.75 + 0.1 * Math.sin(now * 5) + 0.14 * cough), reach: [0.75 * k, 0.75 * k, -1.05, 0.35], glance: 0.12 * k * cough };
}
/** Is his own bale out while the fight goes on? */
const hisIsOut = (w: World): boolean => yardFirePhase(w) === YF_PHASE.fight && w.yardFire!.out[0] === 1;
/** The way (rad) from body i to the nearest bale that burns. */
function nearestFire(w: World, i: number): number | undefined {
  let best = Infinity, way: number | undefined;
  for (let k = 0; k < BALES.length; k++) {
    if (!baleFire(w, k)) continue;
    const [x, y] = baleAt(w, k), dx = x - w.bodies.x[i], dy = y - w.bodies.y[i], d = Math.hypot(dx, dy);
    if (d < best) { best = d; way = Math.atan2(dy, dx); }
  }
  return way;
}

/** How far attacker i has still to come over the wall: sim u further out, and u up; null once it has landed. */
export function yardLeap(w: World, i: number, alpha: number): { x: number; y: number; up: number } | null {
  const f = w.yardFire, came = f && yardFireLaid(w) ? f.came[i] : 0;
  if (!came) return null;
  const u = (w.clock[0] + alpha - came + 1) / T(YARD_FIRE.leap), [cx, cy] = drumAt(w), x = w.bodies.x[i] - cx, y = w.bodies.y[i] - cy, d = Math.hypot(x, y);
  if (u >= 1 || u < 0 || d < YARD_FIRE.rim - 3) return null;
  return { x: (x / d) * 2.6 * (1 - u), y: (y / d) * 2.6 * (1 - u), up: 2.4 * (1 - u * u) };
}

export class YardFireView {
  private group = tag(new THREE.Group(), 'props');
  /** What stands where it is: no frame looks for moves in it (whoever places a part of it updates that part's matrix). */
  private still = new THREE.Group();
  private gas = { uP: { value: vec4s() }, uS: { value: vec4s() }, uS2: { value: vec4s() }, uClock: { value: 0 } };
  private burn = new BodyBurn(MAX, this.gas);
  /** The kit's own straw, once it has loaded. */
  private bales: THREE.InstancedMesh | null = null;
  private bundles: THREE.InstancedMesh;
  private coat = new Coat();
  private glow: THREE.InstancedMesh;
  /** Over each stack. */
  private smoke: THREE.Mesh[] = [];
  /** How far each one's smoke has turned to steam (0 to 1), eased for the eye alone, and the time it was last drawn. */
  private wet = BALES.map(() => 0);
  private last = 0;
  /** His breath, once the cold is on him: a puff each 1.3 s, out ahead of him towards the gate. */
  private breath = smokeMesh({ z: 0, r: 0.11, puffs: 2, life: 2.6, rise: 0.4, drift: -1.1, grow: 0.95 }, 1, 5);
  private lit = new THREE.Color();
  private shade = new THREE.Color();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private col = new THREE.Color();

  constructor(parent: THREE.Object3D, fx: THREE.Object3D) {
    this.bundles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.2, 1.1, 8).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd9a93e, roughness: 1 }), CARRIED);
    // the fire's light on the ground round it: no lamp, which would build every shader again
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,150,50,1)'); r.addColorStop(1, 'rgba(255,90,20,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    this.glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.42 }), BALES.length);
    for (const o of [this.bundles, this.glow]) { o.frustumCulled = false; this.still.add(o); }
    this.bundles.castShadow = true;
    this.group.add(this.coat.mesh, this.still); this.still.add(this.breath);
    for (let k = 0; k < BALES.length; k++) { const s = smokeMesh({ z: 0, r: 0.5, puffs: 11, life: 5, rise: 4.8, drift: 2.6, grow: 3.4 }, 1, 11 + k); this.smoke.push(s); this.still.add(s); }
    tintSmoke(this.breath, this.lit.set('#ffffff'), this.shade.set('#dfe9f4'), 0.6);
    freeze(this.still);
    this.group.visible = false;
    this.group.matrixAutoUpdate = false;   // (or `still` would count as moved)
    parent.add(this.group);
    fx.add(this.burn.mesh);
  }

  /** Its straw, as soon as the kit's models are there: before anybody comes near, so that its shader is ready. */
  load(): void {
    if (this.bales) return;
    let found: THREE.Mesh | null = null;
    const kit = kitModel('straw-bales');
    kit?.updateMatrixWorld(true);
    kit?.traverse((o) => { if ((o as THREE.Mesh).isMesh) found ??= o as THREE.Mesh; });
    if (!found) return;
    const m = found as THREE.Mesh;
    this.bales = new THREE.InstancedMesh(m.geometry.clone().applyMatrix4(m.matrixWorld).scale(SIZE, SIZE, SIZE), m.material, BALES.length);
    this.bales.frustumCulled = false; this.bales.castShadow = this.bales.receiveShadow = true;
    for (let k = 0; k < BALES.length; k++) this.bales.setColorAt(k, DRY);
    this.still.add(this.bales);
  }

  hide(): void { this.group.visible = false; this.burn.count = 0; this.coat.hide(); }

  sync(w: World, t: number, drawnAt: (i: number) => [number, number], ground: (x: number, y: number) => THREE.Vector3, fistsOf: (i: number) => [THREE.Vector3, THREE.Vector3] | null): void {
    const { uP, uS, uS2, uClock } = this.gas, f = w.yardFire!, one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    let n = 0;
    // (the effects are drawn in sim u; the world's scene is set off from it by `ground`)
    const tongue = (x: number, y: number, z: number, high: number, r: number, k: number): void => {
      uP.value[n].set(x, y, z, high); uS.value[n].set(k, 0, 0, 0); uS2.value[n].set(0, r, n * 2.7, 0); n++;
    };
    this.group.visible = true;
    uClock.value = t;
    const since = yardFirePhase(w) === YF_PHASE.out ? f.state[YF.t] / 60 : 0;   // s since the last of it was out
    for (let k = 0; k < BALES.length; k++) {
      const [x, y] = baleAt(w, k), at = ground(x, y), fire = baleFire(w, k), a = TURNED[k], c = Math.cos(a), s = Math.sin(a), out = f.out[k] === 1;
      this.q.setFromAxisAngle(up, a);
      this.bales?.setMatrixAt(k, this.m.compose(at, this.q, out ? SLUMPED : one));
      this.bales?.setColorAt(k, out ? BURNT : this.col.copy(DRY).lerp(BURNT, fire ? 0.35 : 0));
      const dt = Math.min(1, Math.max(0, t - this.last)), steam = (this.wet[k] = out ? Math.min(1, this.wet[k] + dt / STEAMS.comes) : 0);
      this.smoke[k].position.set(at.x, at.y + 0.9, at.z); this.smoke[k].updateWorldMatrix(false, false);
      tintSmoke(this.smoke[k], this.lit.copy(SOOT[0]).lerp(STEAM[0], steam), this.shade.copy(SOOT[1]).lerp(STEAM[1], steam),
        out ? 0.85 - (0.85 - STEAMS.left) * smooth((since - 8) / STEAMS.thins) : fire ? 0.35 + 0.4 * fire : 0);
      const wide = fire ? (6.5 + 0.3 * Math.sin(t * 11 + k)) * (0.6 + 0.4 * fire) : 0;
      this.glow.setMatrixAt(k, this.m.makeScale(wide, 1, wide).setPosition(at.x, at.y + 0.06, at.z));
      if (fire) for (const [dx, dy, dz, high, r] of TONGUES) tongue(x + c * dx + s * dz, at.y + dy, y - s * dx + c * dz, high * (0.35 + 0.65 * fire), r, Math.max(0.25, fire));
    }
    this.last = t;
    const bram = fireBram(w), fists = bram >= 0 ? fistsOf(bram) : null;
    if (fists) {
      const [bx, by] = baleAt(w, 0), straw = ground(bx, by), at = ground(...drawnAt(bram)), blow = beating(w, bram), a = w.bodies.face[bram] * Math.PI * 2;
      const ahead = blow ? straw.clone().sub(at).setY(0).normalize() : new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      this.coat.sync(t, fists[0], fists[1], blow ? t % BEAT_S : null, ahead, at.y, { x: straw.x, z: straw.z, r: STACK[0], top: straw.y + STACK[1] * (f.out[0] ? SLUMPED.y : 1) });
    } else this.coat.hide();
    this.breath.visible = bram >= 0 && bramBeat(w)[0] >= BEAT.wonder;
    if (this.breath.visible) { const at = ground(...drawnAt(bram)), a = w.bodies.face[bram] * Math.PI * 2; this.breath.position.set(at.x + Math.cos(a) * 0.55, at.y + 1.55, at.z + Math.sin(a) * 0.55); this.breath.updateWorldMatrix(false, false); }
    let held = 0;
    for (let i = MAX_SEATS; i < MAX_BODIES && held < CARRIED; i++) {
      if (w.bodies.kind[i] !== KIND.enemy || bringsTo(w, i) < 0) continue;
      const [x, y] = drawnAt(i), at = ground(x, y);
      at.y += HELD + 0.06 * Math.sin(t * 14 + i);
      this.q.setFromAxisAngle(up, Math.PI / 2 - w.bodies.face[i] * Math.PI * 2);
      this.bundles.setMatrixAt(held++, this.m.compose(at, this.q, one));
      tongue(x, at.y, y, 1.1, 0.42, 1);
    }
    this.bundles.count = held;
    this.burn.count = n;
    this.bundles.instanceMatrix.needsUpdate = this.glow.instanceMatrix.needsUpdate = true;
    if (this.bales) this.bales.instanceMatrix.needsUpdate = this.bales.instanceColor!.needsUpdate = true;
  }
}
